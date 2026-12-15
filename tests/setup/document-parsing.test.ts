// The "document-grounded answers" feature depends on extracting text from HR uploads.
// These tests prove the PDF and DOCX parsers work on this machine before we build on them.
import { describe, it, expect } from "vitest";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { makeDocx, makePdf } from "../helpers/fixtures";

describe("PDF text extraction (pdf-parse)", () => {
  it("extracts text from a company policy PDF", async () => {
    const parser = new PDFParse({ data: makePdf("Paid leave: 10 days in the first year") });
    try {
      const result = await parser.getText();
      expect(result.text).toContain("Paid leave: 10 days in the first year");
    } finally {
      await parser.destroy();
    }
  });

  it("rejects a file that is not a PDF", async () => {
    const parser = new PDFParse({ data: Buffer.from("this is not a pdf") });
    try {
      await expect(parser.getText()).rejects.toThrow();
    } finally {
      await parser.destroy();
    }
  });
});

describe("DOCX text extraction (mammoth)", () => {
  it("extracts every paragraph from a policy document", async () => {
    const buffer = makeDocx(["Commuting allowance", "Submit your teiki pass receipt to HR by the 5th."]);
    const { value } = await mammoth.extractRawText({ buffer });
    expect(value).toContain("Commuting allowance");
    expect(value).toContain("Submit your teiki pass receipt to HR by the 5th.");
  });

  it("keeps Japanese text intact", async () => {
    const buffer = makeDocx(["住民登録は14日以内に区役所で行ってください。", "マイナンバーカード"]);
    const { value } = await mammoth.extractRawText({ buffer });
    expect(value).toContain("住民登録は14日以内に区役所で行ってください。");
    expect(value).toContain("マイナンバーカード");
  });

  it("escapes markup characters correctly", async () => {
    const { value } = await mammoth.extractRawText({ buffer: makeDocx(["Q&A <draft>"]) });
    expect(value).toContain("Q&A <draft>");
  });

  it("rejects a corrupt file", async () => {
    await expect(mammoth.extractRawText({ buffer: Buffer.from("not a zip") })).rejects.toThrow();
  });
});
