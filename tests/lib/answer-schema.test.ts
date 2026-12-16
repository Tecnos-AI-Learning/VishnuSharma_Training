import { describe, it, expect } from "vitest";
import { z } from "zod";
import {
  AnswerSchema,
  answerJsonSchema,
  formatSources,
  normalizeForMatch,
  parseAnswer,
  verifyQuotes,
  type Source,
} from "@/lib/ai/answer-schema";

const sources: Source[] = [
  { id: "S1", title: "Leave Policy", text: "New employees receive 10 days of paid leave after 6 months of service.", documentId: "doc-1" },
  { id: "S2", title: "住所の届出", text: "引っ越してから14日以内に、住んでいる市区町村の役所で住所を届け出る必要があります。", articleId: "art-1" },
  { id: "S3", title: "Ｆｕｌｌ-width", text: "Submit form ＡＢＣ－１２３ to HR by the 5th." },
];

describe("verifyQuotes", () => {
  it("keeps a quote copied exactly from its source", () => {
    const v = verifyQuotes({ quotes: [{ source: "S1", quote: "10 days of paid leave after 6 months of service" }] }, sources);
    expect(v).toHaveLength(1);
    expect(v[0].source.documentId).toBe("doc-1");
  });

  it("keeps a Japanese quote", () => {
    const v = verifyQuotes({ quotes: [{ source: "S2", quote: "引っ越してから14日以内に" }] }, sources);
    expect(v).toHaveLength(1);
  });

  it("drops an invented quote", () => {
    expect(verifyQuotes({ quotes: [{ source: "S1", quote: "employees receive 20 days of paid leave" }] }, sources)).toEqual([]);
  });

  it("drops a quote attributed to the wrong source", () => {
    expect(verifyQuotes({ quotes: [{ source: "S2", quote: "10 days of paid leave after 6 months" }] }, sources)).toEqual([]);
  });

  it("drops a quote from an unknown source id", () => {
    expect(verifyQuotes({ quotes: [{ source: "S9", quote: "10 days of paid leave after 6 months" }] }, sources)).toEqual([]);
  });

  it("accepts source ids written as [S1]", () => {
    expect(verifyQuotes({ quotes: [{ source: "[S1]", quote: "10 days of paid leave" }] }, sources)).toHaveLength(1);
  });

  it("ignores differences in spacing, line breaks and letter case", () => {
    const v = verifyQuotes({ quotes: [{ source: "S1", quote: "new EMPLOYEES receive\n 10  days of paid leave" }] }, sources);
    expect(v).toHaveLength(1);
  });

  it("matches full-width and half-width characters", () => {
    expect(verifyQuotes({ quotes: [{ source: "S3", quote: "Submit form ABC-123 to HR" }] }, sources)).toHaveLength(1);
  });

  it("drops quotes too short to prove anything", () => {
    expect(verifyQuotes({ quotes: [{ source: "S1", quote: "days" }] }, sources)).toEqual([]);
  });

  it("removes duplicate quotes", () => {
    const q = { source: "S1", quote: "10 days of paid leave" };
    expect(verifyQuotes({ quotes: [q, { ...q }] }, sources)).toHaveLength(1);
  });
});

describe("normalizeForMatch", () => {
  it("unifies typographic quotes and dashes", () => {
    expect(normalizeForMatch("“Don’t” — wait")).toBe(normalizeForMatch('"Don\'t" - wait'));
  });
});

describe("parseAnswer", () => {
  const valid = {
    answer: "You get 10 days.",
    quotes: [{ source: "S1", quote: "10 days of paid leave" }],
    escalate: { needed: false, reason: "none", summary: "" },
  };

  it("accepts a well-formed answer", () => {
    expect(parseAnswer(valid)).toEqual(valid);
  });

  it.each([
    ["missing answer", { ...valid, answer: undefined }],
    ["empty answer", { ...valid, answer: "" }],
    ["quotes not an array", { ...valid, quotes: "S1" }],
    ["unknown escalation reason", { ...valid, escalate: { needed: true, reason: "weather", summary: "x" } }],
    ["not an object", "just text"],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(() => parseAnswer(value)).toThrow(/expected format/);
  });
});

describe("JSON schema and zod schema agree", () => {
  it("require the same fields", () => {
    const zodJson = z.toJSONSchema(AnswerSchema) as { required: string[]; properties: Record<string, unknown> };
    expect([...zodJson.required].sort()).toEqual([...answerJsonSchema.required].sort());
    expect(Object.keys(zodJson.properties).sort()).toEqual(Object.keys(answerJsonSchema.properties).sort());
  });

  it("allow the same escalation reasons", () => {
    expect(AnswerSchema.shape.escalate.shape.reason.options).toEqual([...answerJsonSchema.properties.escalate.properties.reason.enum]);
  });
});

describe("formatSources", () => {
  it("labels each source with its id and title", () => {
    const text = formatSources(sources.slice(0, 2));
    expect(text).toContain("[S1] Leave Policy");
    expect(text).toContain("[S2] 住所の届出");
    expect(text.indexOf("[S1]")).toBeLessThan(text.indexOf("[S2]"));
  });
});
