// Turns an uploaded file (PDF, Word .docx, Markdown, plain text) into clean text the assistant can search.
// Runs on this PC only. The original file is not kept; only the extracted text is stored.
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** Fewer letters than this means there's no real text, e.g. a scanned PDF. */
const MIN_LETTERS = 20;

export type DocKind = "pdf" | "docx" | "md" | "txt";

export const KIND_LABEL: Record<DocKind, string> = { pdf: "PDF", docx: "Word", md: "Markdown", txt: "Text" };
export const KIND_MIME: Record<DocKind, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  md: "text/markdown",
  txt: "text/plain",
};
export const ACCEPT_ATTR = ".pdf,.docx,.md,.markdown,.txt";

export type UnreadableReason = "empty" | "too_large" | "unsupported" | "old_word" | "corrupt" | "no_text";

/** Shown to HR as is, so each message says what to do next. */
export const UNREADABLE_MESSAGE: Record<UnreadableReason, string> = {
  empty: "The file is empty.",
  too_large: "The file is larger than 10 MB. Split it into smaller files, or upload the Word version.",
  unsupported: "This file type isn't supported. Upload a PDF, Word (.docx), Markdown (.md) or text (.txt) file.",
  old_word: "Old Word files (.doc) aren't supported. Open it in Word and save it as .docx, then upload that.",
  corrupt: "The file couldn't be opened. It may be damaged, password-protected, or not really the type its name says.",
  no_text:
    "No text could be read from this file. It's probably a scanned PDF (pictures of pages). Upload the original Word file, or a PDF exported from it.",
};

export class UnreadableDocumentError extends Error {
  constructor(public readonly reason: UnreadableReason) {
    super(UNREADABLE_MESSAGE[reason]);
    this.name = "UnreadableDocumentError";
  }
}

/** Works out the file type from its name, and checks the content really is that type. */
export function detectKind(filename: string, bytes: Uint8Array): DocKind {
  const ext = /\.([a-z0-9]+)$/i.exec(filename.trim())?.[1]?.toLowerCase();
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  const isPdf = starts([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
  const isZip = starts([0x50, 0x4b, 0x03, 0x04]); // PK.. (a .docx is a zip)
  switch (ext) {
    case "pdf":
      if (!isPdf) throw new UnreadableDocumentError("corrupt");
      return "pdf";
    case "docx":
      if (!isZip) throw new UnreadableDocumentError("corrupt");
      return "docx";
    case "doc":
      throw new UnreadableDocumentError("old_word");
    case "md":
    case "markdown":
    case "txt":
      if (isPdf || isZip || bytes.subarray(0, 8000).includes(0)) throw new UnreadableDocumentError("corrupt");
      return ext === "txt" ? "txt" : "md";
    default:
      throw new UnreadableDocumentError("unsupported");
  }
}

/** UTF-8 (with or without BOM); falls back to Shift_JIS, which older Japanese text files often use. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes); // the decoder drops a BOM itself
  } catch {
    try {
      return new TextDecoder("shift_jis", { fatal: true }).decode(bytes);
    } catch {
      throw new UnreadableDocumentError("corrupt");
    }
  }
}

// Kana, CJK ideographs, compatibility ideographs, full-width forms.
const CJK_CHAR = "[\\u3040-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff\\uff00-\\uffef]";
const CJK_LINE_BREAK = new RegExp(`(${CJK_CHAR})\\n(?=${CJK_CHAR})`, "g");

/**
 * Tidies extracted text: unifies line endings, drops control characters, trims line ends and
 * collapses runs of blank lines. With `joinCjkLines` (PDFs only, where line breaks come from the page
 * layout) it also rejoins Japanese lines broken mid-sentence; Markdown, text and Word line breaks are
 * the author's own, e.g. after a heading, so they are kept.
 */
export function cleanText(raw: string, { joinCjkLines = false } = {}): string {
  let text = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\t/g, " ")
    .replace(/[ \u00a0\u3000]+$/gm, "");
  if (joinCjkLines) text = text.replace(CJK_LINE_BREAK, "$1");
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

function letterCount(text: string): number {
  return (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
}

/**
 * True when the text is probably unreadable even though the file opened: lots of replacement or
 * private-use characters (fonts without a text mapping), or mostly symbols instead of letters.
 */
export function looksGarbled(text: string): boolean {
  const visible = text.replace(/\s/g, "");
  if (!visible.length) return false;
  const bad = (visible.match(/[\uFFFD\uE000-\uF8FF]/g) ?? []).length;
  return bad / visible.length > 0.02 || letterCount(visible) / visible.length < 0.5;
}

async function rawText(kind: DocKind, bytes: Uint8Array): Promise<string> {
  if (kind === "md" || kind === "txt") return decodeText(bytes);
  try {
    if (kind === "docx") return (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
    const parser = new PDFParse({ data: new Uint8Array(bytes) });
    try {
      const result = await parser.getText({ pageJoiner: "" });
      return result.pages.map((p) => p.text).join("\n\n");
    } finally {
      await parser.destroy();
    }
  } catch {
    throw new UnreadableDocumentError("corrupt");
  }
}

export interface Extracted {
  kind: DocKind;
  text: string;
  garbled: boolean;
}

/** Reads the text out of an uploaded file. Throws UnreadableDocumentError with a message for HR. */
export async function extractDocument(filename: string, bytes: Uint8Array): Promise<Extracted> {
  if (bytes.length === 0) throw new UnreadableDocumentError("empty");
  if (bytes.length > MAX_UPLOAD_BYTES) throw new UnreadableDocumentError("too_large");
  const kind = detectKind(filename, bytes);
  const text = cleanText(await rawText(kind, bytes), { joinCjkLines: kind === "pdf" });
  if (letterCount(text) < MIN_LETTERS) throw new UnreadableDocumentError("no_text");
  return { kind, text, garbled: looksGarbled(text) };
}
