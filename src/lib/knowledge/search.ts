// Finds the guide sections most relevant to a question, for the assistant's numbered sources.
// Guides are split into sections at their "## " headings; sections are ranked with BM25.
// Japanese has no spaces between words, so Japanese text is indexed as overlapping 2-character
// pieces (bigrams); English is indexed as lower-case words. Runs in memory: the corpus is small.
import type { PrismaClient } from "@/generated/prisma/client";

export type Lang = "en" | "ja";

export interface Section {
  /** Unique within the index, e.g. "resident-registration:en:2". */
  key: string;
  articleId: string;
  slug: string;
  lang: Lang;
  articleTitle: string;
  heading: string | null;
  text: string;
}

export interface ArticleLike {
  id: string;
  slug: string;
  titleEn: string;
  titleJa: string;
  bodyEn: string;
  bodyJa: string;
}

const MAX_SECTION_CHARS = 1500;

/** Splits one language of an article into sections at "## " headings (long sections at paragraphs). */
export function sectionsOf(article: ArticleLike, lang: Lang): Section[] {
  const title = lang === "ja" ? article.titleJa : article.titleEn;
  const body = (lang === "ja" ? article.bodyJa : article.bodyEn).replace(/\r\n?/g, "\n");
  const raw: { heading: string | null; text: string }[] = [];
  let current: { heading: string | null; lines: string[] } = { heading: null, lines: [] };
  for (const line of body.split("\n")) {
    const h = /^##+\s+(.*)$/.exec(line.trim());
    if (h) {
      raw.push({ heading: current.heading, text: current.lines.join("\n").trim() });
      current = { heading: h[1].trim(), lines: [] };
    } else current.lines.push(line);
  }
  raw.push({ heading: current.heading, text: current.lines.join("\n").trim() });

  const out: Section[] = [];
  for (const s of raw.filter((r) => r.text)) {
    for (const piece of splitLong(s.text)) {
      out.push({
        key: `${article.slug}:${lang}:${out.length}`,
        articleId: article.id,
        slug: article.slug,
        lang,
        articleTitle: title,
        heading: s.heading,
        text: piece,
      });
    }
  }
  return out;
}

function splitLong(text: string): string[] {
  if (text.length <= MAX_SECTION_CHARS) return [text];
  const pieces: string[] = [];
  let buf = "";
  for (const para of text.split(/\n{2,}/)) {
    if (buf && buf.length + para.length + 2 > MAX_SECTION_CHARS) {
      pieces.push(buf);
      buf = "";
    }
    buf = buf ? `${buf}\n\n${para}` : para;
  }
  if (buf) pieces.push(buf);
  return pieces;
}

const STOPWORDS = new Set(
  "a an and are as at be by can do does for from have how i if in is it its me my of on or our should so that the this to what when where which who why will with you your".split(" "),
);
const CJK = /[぀-ヿ㐀-鿿豈-﫿ｦ-ﾟ]/;

/** Lower-case English words (light plural stripping) and Japanese bigrams. */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const normalized = text.normalize("NFKC").toLowerCase();
  // Runs of Japanese characters → bigrams (a single character stays as itself).
  for (const m of normalized.matchAll(/[぀-ヿ㐀-鿿豈-﫿ｦ-ﾟ]+/g)) {
    const chars = [...m[0]];
    if (chars.length === 1) tokens.push(chars[0]);
    for (let i = 0; i + 1 < chars.length; i++) tokens.push(chars[i] + chars[i + 1]);
  }
  // English: ignore accents (Hō-ren-sō → ho-ren-so), and also index hyphenated words joined up.
  const latin = normalized.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const words = [...latin.matchAll(/[a-z0-9]+/g)].map((m) => m[0]);
  for (const m of latin.matchAll(/[a-z0-9]+(?:-[a-z0-9]+)+/g)) words.push(m[0].replace(/-/g, ""));
  for (let w of words) {
    if (w.length < 2 || STOPWORDS.has(w)) continue;
    if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
    else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
    tokens.push(w);
  }
  return tokens;
}

export function detectLang(text: string): Lang {
  const cjk = [...text].filter((c) => CJK.test(c)).length;
  return cjk >= 2 || cjk / Math.max(1, text.replace(/\s/g, "").length) > 0.2 ? "ja" : "en";
}

/**
 * How much a Japanese piece says about the topic. Kanji and katakana carry meaning (転入, カード);
 * hiragana is mostly grammar (です, すか, に出). So: no hiragana → 1, one hiragana character → 0.4,
 * all hiragana → 0.2. Hiragana still counts a little, because some nouns are written in it (ごみ).
 */
export function termWeight(token: string): number {
  const chars = [...token];
  const hiragana = chars.filter((c) => /[぀-ゟ]/.test(c)).length;
  if (hiragana === 0) return 1;
  return hiragana === chars.length ? 0.2 : 0.4;
}

export interface SearchHit {
  section: Section;
  score: number;
}

/** BM25 over sections. Section text plus its article title and heading are indexed. */
export class SectionIndex {
  private docs: { section: Section; tf: Map<string, number>; len: number }[];
  private df = new Map<string, number>();
  private avgLen: number;

  constructor(sections: Section[]) {
    this.docs = sections.map((section) => {
      const tokens = tokenize(`${section.articleTitle} ${section.articleTitle} ${section.heading ?? ""} ${section.text}`);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      return { section, tf, len: tokens.length };
    });
    this.avgLen = this.docs.reduce((s, d) => s + d.len, 0) / Math.max(1, this.docs.length);
  }

  get size() {
    return this.docs.length;
  }

  search(query: string, { limit = 6, lang }: { limit?: number; lang?: Lang } = {}): SearchHit[] {
    const terms = [...new Set(tokenize(query))];
    if (!terms.length) return [];
    const k1 = 1.2;
    const b = 0.75;
    const n = this.docs.length;
    const hits: SearchHit[] = [];
    for (const d of this.docs) {
      let score = 0;
      for (const t of terms) {
        const f = d.tf.get(t);
        if (!f) continue;
        const idf = Math.log(1 + (n - (this.df.get(t) ?? 0) + 0.5) / ((this.df.get(t) ?? 0) + 0.5));
        score += termWeight(t) * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / this.avgLen)));
      }
      // Prefer the reader's language when both versions match.
      if (score > 0 && lang && d.section.lang === lang) score *= 1.15;
      if (score > 0) hits.push({ section: d.section, score });
    }
    return hits.sort((a, z) => z.score - a.score).slice(0, limit);
  }
}

// Cache the index; rebuild when any article changes (count or latest update time).
let cached: { signature: string; index: SectionIndex } | undefined;

export async function getGuideIndex(db: PrismaClient): Promise<SectionIndex> {
  const stats = await db.article.aggregate({ _count: true, _max: { updatedAt: true } });
  const signature = `${stats._count}:${stats._max.updatedAt?.toISOString() ?? ""}`;
  if (cached?.signature === signature) return cached.index;
  const articles = await db.article.findMany({
    select: { id: true, slug: true, titleEn: true, titleJa: true, bodyEn: true, bodyJa: true },
    orderBy: { sortOrder: "asc" },
  });
  const index = new SectionIndex(articles.flatMap((a) => [...sectionsOf(a, "en"), ...sectionsOf(a, "ja")]));
  cached = { signature, index };
  return index;
}
