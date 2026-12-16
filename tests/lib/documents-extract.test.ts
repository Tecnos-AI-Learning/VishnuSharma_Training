// Reading uploaded files: type checks, text clean-up, and the "couldn't read" cases HR is told about.
import { describe, expect, it } from "vitest";
import {
  cleanText,
  decodeText,
  detectKind,
  extractDocument,
  looksGarbled,
  MAX_UPLOAD_BYTES,
  UnreadableDocumentError,
} from "@/lib/documents/extract";
import { titleFromFilename } from "@/lib/documents/store";
import { MAX_SECTION_CHARS, splitSections } from "@/lib/knowledge/search";
import { makeDocx, makePdf } from "../helpers/fixtures";

const utf8 = (s: string) => new TextEncoder().encode(s);
const POLICY = "Paid leave: new employees receive 10 days of paid annual leave after six months of service.";

async function reason(filename: string, bytes: Uint8Array) {
  try {
    await extractDocument(filename, bytes);
    return "read";
  } catch (err) {
    if (err instanceof UnreadableDocumentError) return err.reason;
    throw err;
  }
}

describe("detectKind", () => {
  it("accepts PDF, Word, Markdown and text files by name and content", () => {
    expect(detectKind("Policy.PDF", makePdf("x"))).toBe("pdf");
    expect(detectKind("policy.docx", makeDocx(["x"]))).toBe("docx");
    expect(detectKind("notes.md", utf8("# Hi"))).toBe("md");
    expect(detectKind("notes.markdown", utf8("# Hi"))).toBe("md");
    expect(detectKind("notes.txt", utf8("hi"))).toBe("txt");
  });

  it("explains old .doc files and unsupported types", () => {
    expect(() => detectKind("old.doc", utf8("x"))).toThrow(/save it as \.docx/);
    expect(() => detectKind("sheet.xlsx", makeDocx(["x"]))).toThrow(/isn't supported/);
    expect(() => detectKind("no-extension", utf8("x"))).toThrow(/isn't supported/);
  });

  it("rejects a file whose content doesn't match its name", () => {
    expect(() => detectKind("fake.pdf", utf8("hello"))).toThrow(UnreadableDocumentError);
    expect(() => detectKind("fake.docx", makePdf("x"))).toThrow(UnreadableDocumentError);
    expect(() => detectKind("renamed.txt", makePdf("x"))).toThrow(UnreadableDocumentError);
    expect(() => detectKind("binary.txt", new Uint8Array([104, 105, 0, 1, 2]))).toThrow(UnreadableDocumentError);
  });
});

describe("decodeText", () => {
  it("reads UTF-8 and drops a byte-order mark", () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8("住民登録")]))).toBe("住民登録");
  });

  it("falls back to Shift_JIS for older Japanese text files", () => {
    // 日本語 in Shift_JIS
    expect(decodeText(new Uint8Array([0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea]))).toBe("日本語");
  });
});

describe("cleanText", () => {
  it("for PDFs, rejoins Japanese lines broken mid-sentence, but keeps English line breaks", () => {
    const pdf = { joinCjkLines: true };
    expect(cleanText("住民登録は14日以内に\n区役所で行ってください。", pdf)).toBe("住民登録は14日以内に区役所で行ってください。");
    expect(cleanText("提出してください。\n次に", pdf)).toBe("提出してください。\n次に");
    expect(cleanText("First line\nSecond line", pdf)).toBe("First line\nSecond line");
  });

  it("keeps the author's Japanese line breaks in other files, e.g. after a Markdown heading", () => {
    expect(cleanText("## 有給休暇\n有給休暇は10日です。")).toBe("## 有給休暇\n有給休暇は10日です。");
  });

  it("removes control characters, trailing spaces and extra blank lines", () => {
    expect(cleanText("a\u0000b  \r\n\r\n\r\n\r\nc\t d")).toBe("ab\n\nc  d");
  });
});

describe("looksGarbled", () => {
  it("passes normal English and Japanese text", () => {
    expect(looksGarbled(POLICY)).toBe(false);
    expect(looksGarbled("有給休暇は入社6か月後に10日付与されます。申請は上長に行ってください。")).toBe(false);
  });

  it("flags replacement characters, private-use glyphs and symbol soup", () => {
    expect(looksGarbled("Paid leave \uFFFD\uFFFD\uFFFD\uFFFD days")).toBe(true);
    expect(looksGarbled("\uE001\uE002\uE003 abc def ghi")).toBe(true);
    expect(looksGarbled("#$%&!*() []{} <>?/ ~^ #$%& abc")).toBe(true);
  });
});

describe("extractDocument", () => {
  it("reads a PDF", async () => {
    const r = await extractDocument("leave.pdf", makePdf(POLICY));
    expect(r).toMatchObject({ kind: "pdf", garbled: false });
    expect(r.text).toContain(POLICY);
  });

  it("reads a Word file paragraph by paragraph", async () => {
    const r = await extractDocument("commuting.docx", makeDocx(["Commuting allowance", "Submit your teiki pass receipt to HR by the 5th."]));
    expect(r.kind).toBe("docx");
    expect(r.text).toMatch(/Commuting allowance\s+Submit your teiki pass receipt/);
  });

  it("reads Markdown and Japanese text as they are", async () => {
    const md = await extractDocument("rules.md", utf8(`# Rules\n\n## Leave\n\n${POLICY}`));
    expect(md.text).toContain("## Leave");
    const ja = await extractDocument("規程.txt", utf8("有給休暇は入社6か月後に10日付与されます。申請は上長に行ってください。"));
    expect(ja.text).toContain("10日付与されます");
  });

  it("says why a file can't be used", async () => {
    expect(await reason("empty.pdf", new Uint8Array(0))).toBe("empty");
    expect(await reason("huge.txt", new Uint8Array(MAX_UPLOAD_BYTES + 1))).toBe("too_large");
    expect(await reason("broken.pdf", utf8("%PDF-1.4 this is not really a pdf"))).toBe("corrupt");
    expect(await reason("broken.docx", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))).toBe("corrupt");
    // A PDF whose pages have no text layer, like a scan.
    expect(await reason("scan.pdf", makePdf(""))).toBe("no_text");
    expect(await reason("dots.txt", utf8(". . . 1 2 3 - - -"))).toBe("no_text");
  });

  it("explains scanned PDFs in words HR can act on", async () => {
    await expect(extractDocument("scan.pdf", makePdf(""))).rejects.toThrow(/scanned PDF.*Word file/);
  });
});

describe("splitSections (documents without headings)", () => {
  it("splits long PDF-style text with no blank lines into pieces within the limit, losing nothing", () => {
    const line = "Employees must submit the commuting allowance form with their pass receipt.";
    const text = Array.from({ length: 120 }, (_, i) => `${i + 1}. ${line}`).join("\n");
    const parts = splitSections(text);
    expect(parts.length).toBeGreaterThan(3);
    for (const p of parts) expect(p.text.length).toBeLessThanOrEqual(MAX_SECTION_CHARS);
    expect(parts.map((p) => p.text).join("\n")).toBe(text);
  });

  it("cuts one enormous unbroken line, e.g. Japanese without punctuation", () => {
    const parts = splitSections("あ".repeat(MAX_SECTION_CHARS * 2 + 10));
    expect(parts.map((p) => [...p.text].length)).toEqual([MAX_SECTION_CHARS, MAX_SECTION_CHARS, 10]);
  });

  it("uses Markdown headings when the document has them", () => {
    expect(splitSections(`Intro\n\n## Leave\n${POLICY}\n\n## Commuting\nForms by the 5th.`)).toEqual([
      { heading: null, text: "Intro" },
      { heading: "Leave", text: POLICY },
      { heading: "Commuting", text: "Forms by the 5th." },
    ]);
  });
});

describe("titleFromFilename", () => {
  it("turns a file name into a readable title", () => {
    expect(titleFromFilename("Leave_policy-2026.pdf")).toBe("Leave policy 2026");
    expect(titleFromFilename("C:\\fakepath\\就業規則.docx")).toBe("就業規則");
    expect(titleFromFilename(".pdf")).toBe("Untitled document");
  });
});
