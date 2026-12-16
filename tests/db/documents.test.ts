// Company documents against a throwaway database: upload, replace, delete, and the assistant using them.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { ClaudeRequest, ClaudeRunner } from "@/lib/ai/claude-cli";
import { askAssistant, getConversation } from "@/lib/chat";
import { UnreadableDocumentError } from "@/lib/documents/extract";
import { createDocument, deleteDocument, getDocument, listDocuments, renameDocument, replaceDocument } from "@/lib/documents/store";
import { NotFoundError } from "@/lib/employees";
import { getKnowledgeIndex } from "@/lib/knowledge/search";
import { makeDocx, makePdf } from "../helpers/fixtures";
import { createTestDb, type TestDb } from "../helpers/test-db";

let testDb: TestDb;
let db: PrismaClient;
let hrId: string;
let ana: string;

const utf8 = (s: string) => new TextEncoder().encode(s);
const LEAVE_V1 = "Paid leave: new employees receive 10 days of paid annual leave after six months of service.";
const LEAVE_V2 = "Paid leave: new employees receive 12 days of paid annual leave after three months of service.";
const LEAVE_JA = "有給休暇は入社6か月後に10日付与されます。申請は社内システムから上長に行ってください。";

/** A fake Claude that quotes the first long line of S1 and records each request. */
function fakeRunner() {
  const calls: ClaudeRequest[] = [];
  const runner: ClaudeRunner = async (req) => {
    calls.push(req);
    const s1 = /\[S1\] [^\n]*\n([\s\S]*?)(?:\n\n---\n\n|\n<\/sources>)/.exec(req.prompt)?.[1] ?? "";
    const line = s1.split("\n").find((l) => l.trim().length > 20)?.trim() ?? "";
    const structured = {
      answer: "Here is the policy.",
      quotes: line ? [{ source: "S1", quote: line }] : [],
      escalate: { needed: false, reason: "none", summary: "" },
    };
    return { text: JSON.stringify(structured), structured, durationMs: 1 };
  };
  return { runner, calls };
}

const upload = (filename: string, bytes: Uint8Array, extra: { title?: string; language?: "auto" | "en" | "ja" } = {}) =>
  createDocument(db, { filename, bytes, language: extra.language ?? "auto", title: extra.title, uploadedById: hrId });

beforeAll(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  hrId = (await db.user.findUniqueOrThrow({ where: { email: "hr@example.com" } })).id;
  ana = (await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" } })).id;
}, 120_000);
afterAll(async () => testDb?.cleanup());

describe("uploading", () => {
  it("stores a PDF's text and sections, titled from the file name", async () => {
    const r = await upload("Leave_policy.pdf", makePdf(LEAVE_V1));
    expect(r).toMatchObject({ title: "Leave policy", language: "en", garbled: false, sections: 1 });
    const doc = await getDocument(db, r.id);
    expect(doc).toMatchObject({ filename: "Leave_policy.pdf", mimeType: "application/pdf", uploadedById: hrId });
    expect(doc?.text).toContain(LEAVE_V1);
    expect(doc?.chunks[0].text).toContain(LEAVE_V1);
    await deleteDocument(db, r.id);
  });

  it("keeps Markdown headings as section headings, and uses the title HR typed", async () => {
    const r = await upload("handbook.md", utf8(`# Handbook\n\n## Leave\n${LEAVE_V1}\n\n## Commuting\nSubmit your pass receipt to HR by the 5th of each month.`), {
      title: "  Employee   handbook ",
    });
    const doc = await getDocument(db, r.id);
    expect(doc?.title).toBe("Employee handbook");
    expect(doc?.chunks.map((c) => c.heading)).toEqual([null, "Leave", "Commuting"]);
    await deleteDocument(db, r.id);
  });

  it("detects Japanese, or uses the language HR picked", async () => {
    const ja = await upload("就業規則.docx", makeDocx(["休暇", LEAVE_JA]));
    expect(ja.language).toBe("ja");
    expect((await db.chunk.findFirstOrThrow({ where: { documentId: ja.id } })).language).toBe("ja");
    const forced = await upload("mixed.txt", utf8(`${LEAVE_V1} 有給休暇`), { language: "ja" });
    expect(forced.language).toBe("ja");
    await deleteDocument(db, ja.id);
    await deleteDocument(db, forced.id);
  });

  it("stores nothing when the file can't be read", async () => {
    const before = await db.document.count();
    await expect(upload("scan.pdf", makePdf(""))).rejects.toBeInstanceOf(UnreadableDocumentError);
    await expect(upload("old.doc", utf8("whatever"))).rejects.toThrow(/\.docx/);
    // Headings only: letters, but nothing under them to quote.
    await expect(upload("outline.md", utf8("## Paid leave and holidays\n## Commuting allowance rules"))).rejects.toBeInstanceOf(UnreadableDocumentError);
    expect(await db.document.count()).toBe(before);
  });

  it("lists documents with section counts, uploader and status", async () => {
    const r = await upload("leave.txt", utf8(LEAVE_V1));
    const row = (await listDocuments(db)).find((d) => d.id === r.id);
    expect(row).toMatchObject({ title: "leave", sections: 1, garbled: false, uploadedBy: { name: expect.any(String) } });
    expect(row).not.toHaveProperty("text");
    await deleteDocument(db, r.id);
  });
});

describe("replacing, renaming and deleting", () => {
  it("swaps the text and sections and keeps the title unless a new one is given", async () => {
    const r = await upload("leave.md", utf8(LEAVE_V1), { title: "Leave policy" });
    const kept = await replaceDocument(db, r.id, { filename: "leave-v2.md", bytes: utf8(LEAVE_V2), language: "auto", title: " ", uploadedById: hrId });
    expect(kept.title).toBe("Leave policy");
    const doc = await getDocument(db, r.id);
    expect(doc?.filename).toBe("leave-v2.md");
    expect(doc?.chunks.map((c) => c.text)).toEqual([LEAVE_V2]);
    expect(await db.chunk.count({ where: { documentId: r.id } })).toBe(1);

    const renamed = await replaceDocument(db, r.id, { filename: "leave-v3.md", bytes: utf8(LEAVE_V1), language: "auto", title: "Leave policy 2027", uploadedById: hrId });
    expect(renamed.title).toBe("Leave policy 2027");
    await renameDocument(db, r.id, "Leave rules");
    expect((await getDocument(db, r.id))?.title).toBe("Leave rules");
    await deleteDocument(db, r.id);
  });

  it("keeps the old version when the new file can't be read", async () => {
    const r = await upload("leave.md", utf8(LEAVE_V1));
    await expect(
      replaceDocument(db, r.id, { filename: "scan.pdf", bytes: makePdf(""), language: "auto", uploadedById: hrId }),
    ).rejects.toBeInstanceOf(UnreadableDocumentError);
    expect((await getDocument(db, r.id))?.chunks.map((c) => c.text)).toEqual([LEAVE_V1]);
    await deleteDocument(db, r.id);
  });

  it("deleting removes the sections too; unknown ids are NotFound", async () => {
    const r = await upload("leave.md", utf8(LEAVE_V1));
    await deleteDocument(db, r.id);
    expect(await db.chunk.count({ where: { documentId: r.id } })).toBe(0);
    await expect(deleteDocument(db, r.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(replaceDocument(db, "nope", { filename: "a.md", bytes: utf8(LEAVE_V1), language: "auto", uploadedById: hrId })).rejects.toBeInstanceOf(NotFoundError);
    await expect(renameDocument(db, "nope", "x")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("the assistant and documents", () => {
  it("finds a document straight after upload, and stops after delete", async () => {
    const r = await upload("leave.md", utf8(LEAVE_V1), { title: "Leave policy" });
    let hits = (await getKnowledgeIndex(db)).search("how many days of paid annual leave do new employees get", { limit: 3 });
    expect(hits[0].section).toMatchObject({ documentId: r.id, articleTitle: "Leave policy" });

    await replaceDocument(db, r.id, { filename: "leave.md", bytes: utf8(LEAVE_V2), language: "auto", uploadedById: hrId });
    hits = (await getKnowledgeIndex(db)).search("how many days of paid annual leave do new employees get", { limit: 3 });
    expect(hits[0].section.text).toBe(LEAVE_V2);

    await deleteDocument(db, r.id);
    hits = (await getKnowledgeIndex(db)).search("how many days of paid annual leave do new employees get", { limit: 6 });
    expect(hits.some((h) => h.section.documentId === r.id)).toBe(false);
  });

  it("sends the document to Claude as a company document and shows the quote without a guide link", async () => {
    const r = await upload("leave.md", utf8(LEAVE_V1), { title: "Leave policy" });
    const { runner, calls } = fakeRunner();
    const res = await askAssistant(db, runner, { employeeId: ana, question: "How many days of paid annual leave do new employees get?" });
    expect(calls[0].prompt).toContain("[S1] Company document: Leave policy");
    expect(calls[0].systemPrompt).toMatch(/Company document/);
    expect(res.citations[0]).toEqual({ documentId: r.id, title: "Leave policy", quote: LEAVE_V1 });

    // Stored and read back the same way; the old guide citations still parse.
    const convo = await getConversation(db, ana, res.conversationId);
    expect(convo?.messages.at(-1)?.citations[0]).toMatchObject({ documentId: r.id, quote: LEAVE_V1 });
    await deleteDocument(db, r.id);
  });

  it("answers Japanese questions from a Japanese document", async () => {
    const r = await upload("就業規則.md", utf8(`## 有給休暇\n${LEAVE_JA}`), { title: "就業規則" });
    expect(r.sections).toBe(1);
    const { runner, calls } = fakeRunner();
    const res = await askAssistant(db, runner, { employeeId: ana, question: "有給休暇は何日もらえますか？" });
    expect(calls[0].prompt).toContain("[S1] Company document: 就業規則 › 有給休暇");
    expect(res.citations[0]).toMatchObject({ documentId: r.id, quote: LEAVE_JA });
    await deleteDocument(db, r.id);
  });

  it("still answers from the guides when no document matches", async () => {
    const r = await upload("leave.md", utf8(LEAVE_V1));
    const { runner } = fakeRunner();
    const res = await askAssistant(db, runner, { employeeId: ana, question: "Where do I register my address after moving in?" });
    expect(res.citations[0]?.slug).toBe("resident-registration");
    await deleteDocument(db, r.id);
  });
});
