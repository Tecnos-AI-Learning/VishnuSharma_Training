// The structured answer the onboarding assistant must return, plus the check that keeps citations honest.
// Claude Code's CLI has no citations API, so sources are given as [S1]..[Sn] in the prompt, Claude
// returns quotes it used, and verifyQuotes() keeps only quotes that really appear in that source.
import { z } from "zod";

/** JSON Schema passed to `claude -p --json-schema`. Keep in sync with AnswerSchema below. */
export const answerJsonSchema = {
  type: "object",
  properties: {
    answer: { type: "string", description: "The reply to the employee, in the language they wrote in. Markdown allowed." },
    quotes: {
      type: "array",
      description: "Exact sentences copied word-for-word from the sources that support the answer. Empty if none.",
      items: {
        type: "object",
        properties: {
          source: { type: "string", description: 'Source id, e.g. "S1"' },
          quote: { type: "string", description: "Text copied exactly from that source" },
        },
        required: ["source", "quote"],
        additionalProperties: false,
      },
    },
    escalate: {
      type: "object",
      description: "Set needed=true for visa/immigration, pay, harassment, medical or anything the sources can't answer.",
      properties: {
        needed: { type: "boolean" },
        reason: { type: "string", enum: ["visa", "pay", "harassment", "medical", "not_in_sources", "other", "none"] },
        summary: { type: "string", description: "One or two sentences for HR, in English. Empty if not needed." },
      },
      required: ["needed", "reason", "summary"],
      additionalProperties: false,
    },
  },
  required: ["answer", "quotes", "escalate"],
  additionalProperties: false,
} as const;

export const AnswerSchema = z.object({
  answer: z.string().min(1),
  quotes: z.array(z.object({ source: z.string(), quote: z.string() })),
  escalate: z.object({
    needed: z.boolean(),
    reason: z.enum(["visa", "pay", "harassment", "medical", "not_in_sources", "other", "none"]),
    summary: z.string(),
  }),
});
export type Answer = z.infer<typeof AnswerSchema>;

/** A source shown to Claude as [id]. */
export interface Source {
  id: string;
  title: string;
  text: string;
  documentId?: string;
  articleId?: string;
}

export interface VerifiedQuote {
  source: Source;
  quote: string;
}

/**
 * Normalises text for comparison: Unicode NFKC (full-width ↔ half-width letters and digits),
 * typographic quotes and dashes, collapsed whitespace, lower case.
 */
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Minimum quote length worth showing; very short "quotes" (e.g. "Yes") prove nothing. */
const MIN_QUOTE_CHARS = 8;

/** Keeps only quotes that appear in the source they name. Drops invented, altered, or unknown-source quotes. */
export function verifyQuotes(answer: Pick<Answer, "quotes">, sources: Source[]): VerifiedQuote[] {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const verified: VerifiedQuote[] = [];
  for (const { source: id, quote } of answer.quotes) {
    const source = byId.get(id.replace(/^\[|\]$/g, "").trim());
    const q = normalizeForMatch(quote);
    if (!source || q.length < MIN_QUOTE_CHARS) continue;
    if (!normalizeForMatch(source.text).includes(q)) continue;
    const key = `${source.id}|${q}`;
    if (seen.has(key)) continue;
    seen.add(key);
    verified.push({ source, quote: quote.trim() });
  }
  return verified;
}

/** Validates Claude's structured output. Throws a readable error if it doesn't match. */
export function parseAnswer(structured: unknown): Answer {
  const result = AnswerSchema.safeParse(structured);
  if (!result.success) throw new Error(`Claude's answer did not match the expected format: ${result.error.message}`);
  return result.data;
}

/** Formats sources as the [S1]..[Sn] block placed in the prompt. */
export function formatSources(sources: Source[]): string {
  return sources.map((s) => `[${s.id}] ${s.title}\n${s.text}`).join("\n\n---\n\n");
}
