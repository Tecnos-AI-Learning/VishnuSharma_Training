// Company documents HR uploads for the assistant: create, replace, delete, list.
// The extracted text is split into Chunk rows, which the chat search (src/lib/knowledge/search.ts) reads.
import type { PrismaClient } from "@/generated/prisma/client";
import { NotFoundError } from "@/lib/employees";
import { detectLang, splitSections } from "@/lib/knowledge/search";
import { extractDocument, KIND_MIME, looksGarbled, UnreadableDocumentError, type DocKind } from "./extract";

export const MAX_TITLE_CHARS = 200;
export type LanguageChoice = "auto" | "en" | "ja";

export interface UploadInput {
  filename: string;
  bytes: Uint8Array;
  /** Blank → made from the file name. */
  title?: string;
  language: LanguageChoice;
  uploadedById: string;
}

export interface UploadResult {
  id: string;
  title: string;
  sections: number;
  language: "en" | "ja";
  /** The text came out but looks wrong; HR should check the preview. */
  garbled: boolean;
}

/** "Leave_policy-2026.pdf" → "Leave policy 2026". */
export function titleFromFilename(filename: string): string {
  const base = filename.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");
  return base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_TITLE_CHARS) || "Untitled document";
}

function cleanTitle(title: string | undefined, filename: string): string {
  const t = (title ?? "").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, MAX_TITLE_CHARS) : titleFromFilename(filename);
}

function safeFilename(filename: string): string {
  return filename.replace(/^.*[\\/]/, "").slice(0, 255);
}

/** Japanese for Japanese-majority text, unless HR picked a language. */
function resolveLanguage(choice: LanguageChoice, text: string): "en" | "ja" {
  return choice === "auto" ? detectLang(text.slice(0, 5000)) : choice;
}

function chunkRows(text: string) {
  return splitSections(text).map((s, ordinal) => ({ ordinal, heading: s.heading, text: s.text }));
}

async function prepare(input: Omit<UploadInput, "uploadedById">) {
  const { kind, text, garbled } = await extractDocument(input.filename, input.bytes);
  const language = resolveLanguage(input.language, text);
  const chunks = chunkRows(text);
  // E.g. a Markdown file that is only headings: nothing for the assistant to quote.
  if (chunks.length === 0) throw new UnreadableDocumentError("no_text");
  return { kind, text, garbled, language, chunks };
}

function fileFields(kind: DocKind, input: { filename: string; bytes: Uint8Array }) {
  return { filename: safeFilename(input.filename), mimeType: KIND_MIME[kind], sizeBytes: input.bytes.length };
}

/** Reads the file and stores its text and sections. Throws UnreadableDocumentError if it has no usable text. */
export async function createDocument(db: PrismaClient, input: UploadInput): Promise<UploadResult> {
  const p = await prepare(input);
  const title = cleanTitle(input.title, input.filename);
  const doc = await db.document.create({
    data: {
      title,
      ...fileFields(p.kind, input),
      text: p.text,
      language: p.language,
      uploadedById: input.uploadedById,
      chunks: { create: p.chunks.map((c) => ({ ...c, language: p.language })) },
    },
  });
  return { id: doc.id, title, sections: p.chunks.length, language: p.language, garbled: p.garbled };
}

/**
 * Swaps in a new version of a document's file. The old text and sections are replaced in one
 * transaction, so the assistant never sees a half-updated document. A blank title keeps the old one.
 */
export async function replaceDocument(db: PrismaClient, id: string, input: UploadInput): Promise<UploadResult> {
  const existing = await db.document.findUnique({ where: { id }, select: { title: true } });
  if (!existing) throw new NotFoundError("Document");
  const p = await prepare(input);
  const title = input.title?.trim() ? cleanTitle(input.title, input.filename) : existing.title;
  await db.$transaction([
    db.chunk.deleteMany({ where: { documentId: id } }),
    db.document.update({
      where: { id },
      data: {
        title,
        ...fileFields(p.kind, input),
        text: p.text,
        language: p.language,
        uploadedById: input.uploadedById,
        chunks: { create: p.chunks.map((c) => ({ ...c, language: p.language })) },
      },
    }),
  ]);
  return { id, title, sections: p.chunks.length, language: p.language, garbled: p.garbled };
}

export async function renameDocument(db: PrismaClient, id: string, title: string) {
  const t = title.replace(/\s+/g, " ").trim();
  if (!t) throw new Error("Title can't be blank.");
  const found = await db.document.updateMany({ where: { id }, data: { title: t.slice(0, MAX_TITLE_CHARS) } });
  if (found.count === 0) throw new NotFoundError("Document");
}

/** Removes the document and its sections (cascade). The assistant stops using it straight away. */
export async function deleteDocument(db: PrismaClient, id: string) {
  const found = await db.document.deleteMany({ where: { id } });
  if (found.count === 0) throw new NotFoundError("Document");
}

export async function listDocuments(db: PrismaClient) {
  const docs = await db.document.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      language: true,
      text: true,
      createdAt: true,
      updatedAt: true,
      uploadedBy: { select: { name: true } },
      _count: { select: { chunks: true } },
    },
  });
  return docs.map(({ text, _count, ...d }) => ({
    ...d,
    sections: _count.chunks,
    characters: text.length,
    garbled: looksGarbled(text),
  }));
}

export async function getDocument(db: PrismaClient, id: string) {
  const doc = await db.document.findUnique({
    where: { id },
    include: {
      uploadedBy: { select: { name: true } },
      chunks: { orderBy: { ordinal: "asc" }, select: { ordinal: true, heading: true, text: true } },
    },
  });
  return doc ? { ...doc, garbled: looksGarbled(doc.text) } : null;
}

export function kindOfMime(mimeType: string): DocKind {
  const entry = Object.entries(KIND_MIME).find(([, m]) => m === mimeType);
  return (entry?.[0] as DocKind | undefined) ?? "txt";
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
