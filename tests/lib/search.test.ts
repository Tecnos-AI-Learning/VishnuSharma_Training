import { describe, it, expect } from "vitest";
import { detectLang, SectionIndex, sectionsOf, termWeight, tokenize } from "@/lib/knowledge/search";
import { articles } from "../../prisma/seed-data/articles";

const withIds = articles.map((a) => ({ ...a, id: `id-${a.slug}` }));
const index = new SectionIndex(withIds.flatMap((a) => [...sectionsOf(a, "en"), ...sectionsOf(a, "ja")]));
const top = (q: string, lang?: "en" | "ja") => index.search(q, { limit: 3, lang }).map((h) => h.section.slug);

describe("tokenize", () => {
  it("keeps meaningful English words, drops stopwords, strips plurals", () => {
    expect(tokenize("Where do I register my address?")).toEqual(["register", "address"]);
    expect(tokenize("Bank accounts and cards")).toEqual(["bank", "account", "card"]);
  });

  it("splits Japanese into 2-character pieces and treats full-width letters as normal", () => {
    expect(tokenize("転入届")).toEqual(["転入", "入届"]);
    expect(tokenize("ＡＴＭ")).toEqual(["atm"]);
  });

  it("ignores accents and joins hyphenated words", () => {
    expect(tokenize("Hō-ren-sō")).toEqual(["ho", "ren", "horenso"]);
    expect(tokenize("Hōkoku")).toEqual(["hokoku"]);
  });
});

describe("detectLang", () => {
  it("recognises Japanese and English questions", () => {
    expect(detectLang("マイナンバーカードはどこで受け取りますか？")).toBe("ja");
    expect(detectLang("How do I get my My Number card?")).toBe("en");
    expect(detectLang("What is 転入届?")).toBe("ja");
  });
});

describe("guide sections", () => {
  it("splits an article at its ## headings, keeping the intro", () => {
    const reg = sectionsOf(withIds.find((a) => a.slug === "resident-registration")!, "en");
    expect(reg.map((s) => s.heading)).toEqual([null, "Steps", "What to bring", "Useful Japanese"]);
    expect(reg[1].text).toMatch(/^1\. Find the office/);
    expect(new Set(reg.map((s) => s.key)).size).toBe(reg.length);
  });

  it("keeps every section under the size limit", () => {
    for (const a of withIds) for (const s of [...sectionsOf(a, "en"), ...sectionsOf(a, "ja")]) expect(s.text.length).toBeLessThanOrEqual(1500);
  });
});

describe("search", () => {
  it.each([
    ["Where do I register my address after moving?", "resident-registration"],
    ["How do I get a My Number card?", "my-number"],
    ["Which day do I put out burnable garbage?", "garbage-separation"],
    ["How do I open a bank account?", "bank-account"],
    ["What does horenso mean?", "horenso"],
    ["Do I need a personal seal (hanko)?", "personal-seal"],
  ])("English: %s → %s", (q, slug) => {
    expect(top(q, "en")).toContain(slug);
  });

  it.each([
    ["転入届はどこに出せばいいですか？", "resident-registration"],
    ["マイナンバーカードの受け取り方", "my-number"],
    ["ごみの分別がわかりません", "garbage-separation"],
    ["銀行口座を開設したい", "bank-account"],
  ])("Japanese: %s → %s", (q, slug) => {
    expect(top(q, "ja")).toContain(slug);
  });

  it("isn't fooled by shared Japanese grammar endings", () => {
    // The tax guide contains 「…出せばいいですか？」; the topic words (転入届) must win.
    expect(index.search("転入届はどこに出せばいいですか？", { limit: 1, lang: "ja" })[0].section.slug).toBe("resident-registration");
    expect(index.search("年末調整の書類はいつまでに出せばいいですか", { limit: 1, lang: "ja" })[0].section.slug).toBe("income-and-resident-tax");
    expect(termWeight("転入")).toBe(1);
    expect(termWeight("に出")).toBe(0.4);
    expect(termWeight("です")).toBe(0.2);
    expect(termWeight("bank")).toBe(1);
  });

  it("prefers the reader's language", () => {
    expect(index.search("My Number マイナンバー", { limit: 1, lang: "ja" })[0].section.lang).toBe("ja");
    expect(index.search("My Number マイナンバー", { limit: 1, lang: "en" })[0].section.lang).toBe("en");
  });

  it("returns nothing for questions with no searchable words", () => {
    expect(index.search("?? !!")).toEqual([]);
    expect(index.search("the of and")).toEqual([]);
  });
});
