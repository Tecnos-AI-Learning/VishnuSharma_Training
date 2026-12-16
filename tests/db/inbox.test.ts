// The HR inbox against a throwaway database: listing, replying, closing, and the reply reaching the hire.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { ClaudeRequest, ClaudeRunner } from "@/lib/ai/claude-cli";
import { askAssistant, getConversation, listConversations } from "@/lib/chat";
import { NotFoundError } from "@/lib/employees";
import {
  countOpenEscalations,
  formatJst,
  getInboxItem,
  InvalidReplyError,
  listInbox,
  MAX_REPLY_CHARS,
  parseInboxFilter,
  replyToEscalation,
  setEscalationStatus,
} from "@/lib/inbox";
import { createTestDb, type TestDb } from "../helpers/test-db";

let testDb: TestDb;
let db: PrismaClient;
let hr: { id: string; name: string };
let ana: string;
let minh: string;

/** A fake Claude that passes every question to HR as a visa question, and records each request. */
function escalatingRunner() {
  const calls: ClaudeRequest[] = [];
  const runner: ClaudeRunner = async (req) => {
    calls.push(req);
    const structured = { answer: "I've passed this to HR.", quotes: [], escalate: { needed: true, reason: "visa", summary: "Hire asks about their visa." } };
    return { text: JSON.stringify(structured), structured, durationMs: 1 };
  };
  return { runner, calls };
}

async function escalate(employeeId: string, question: string, conversationId?: string) {
  const { runner } = escalatingRunner();
  const r = await askAssistant(db, runner, { employeeId, question, conversationId });
  const e = await db.escalation.findFirstOrThrow({ where: { conversationId: r.conversationId }, orderBy: { createdAt: "desc" } });
  return { conversationId: r.conversationId, escalationId: e.id };
}

beforeAll(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  hr = await db.user.findUniqueOrThrow({ where: { email: "hr@example.com" }, select: { id: true, name: true } });
  ana = (await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" } })).id;
  minh = (await db.employee.findUniqueOrThrow({ where: { email: "minh.tran@example.com" } })).id;
}, 120_000);
afterAll(async () => testDb?.cleanup());

describe("the inbox list", () => {
  it("lists open questions sent to this HR user, oldest first, with the hire's actual question", async () => {
    const a = await escalate(ana, "Can I change my visa to a different type?");
    const m = await escalate(minh, "My residence card expires soon, what do I do?");
    const open = await listInbox(db, hr.id, "OPEN");
    const ids = open.map((e) => e.id);
    expect(ids.indexOf(a.escalationId)).toBeLessThan(ids.indexOf(m.escalationId));
    expect(open.find((e) => e.id === a.escalationId)).toMatchObject({
      employee: { fullName: "Ana Souza" },
      reason: "visa",
      question: "Can I change my visa to a different type?",
      summary: "Hire asks about their visa.",
      replied: false,
    });
    expect(await countOpenEscalations(db, hr.id)).toBe(open.length);
  });

  it("filters by Open / Closed / All", async () => {
    const { escalationId } = await escalate(ana, "Question that will be closed about my visa");
    await setEscalationStatus(db, escalationId, hr.id, "CLOSED");
    expect((await listInbox(db, hr.id, "OPEN")).some((e) => e.id === escalationId)).toBe(false);
    expect((await listInbox(db, hr.id, "CLOSED")).some((e) => e.id === escalationId)).toBe(true);
    expect((await listInbox(db, hr.id, "ALL")).some((e) => e.id === escalationId)).toBe(true);
    expect(parseInboxFilter("CLOSED")).toBe("CLOSED");
    expect(parseInboxFilter("nonsense")).toBe("OPEN");
    expect(parseInboxFilter(undefined)).toBe("OPEN");
  });

  it("shows which question in a longer conversation was passed on", async () => {
    const first = await escalate(ana, "First visa question in this chat");
    const second = await escalate(ana, "Second visa question in the same chat", first.conversationId);
    expect((await getInboxItem(db, first.escalationId, hr.id))?.question).toBe("First visa question in this chat");
    expect((await getInboxItem(db, second.escalationId, hr.id))?.question).toBe("Second visa question in the same chat");
  });
});

describe("replying", () => {
  it("puts the reply in the hire's chat with HR's name, and keeps the question open", async () => {
    const { conversationId, escalationId } = await escalate(ana, "Can my spouse work on a dependent visa?");
    await replyToEscalation(db, escalationId, { text: "  Yes, with permission. I'll send you the form.  ", authorId: hr.id });

    const convo = await getConversation(db, ana, conversationId);
    const last = convo?.messages.at(-1);
    expect(last).toMatchObject({ role: "HR", content: "Yes, with permission. I'll send you the form.", authorName: hr.name });

    const item = await getInboxItem(db, escalationId, hr.id);
    expect(item).toMatchObject({ status: "OPEN", hrReply: "Yes, with permission. I'll send you the form." });
    expect((await listInbox(db, hr.id, "OPEN")).find((e) => e.id === escalationId)?.replied).toBe(true);
    expect((await listConversations(db, ana)).find((c) => c.id === conversationId)?.hrReplied).toBe(true);
  });

  it("'send and close' closes it; a second reply is still allowed", async () => {
    const { conversationId, escalationId } = await escalate(ana, "Is my visa renewal handled by the company?");
    await replyToEscalation(db, escalationId, { text: "Yes, we handle it. Bring your passport on Monday.", authorId: hr.id, close: true });
    const item = await getInboxItem(db, escalationId, hr.id);
    expect(item?.status).toBe("CLOSED");
    expect(item?.closedAt).toBeInstanceOf(Date);
    await replyToEscalation(db, escalationId, { text: "Correction: Tuesday.", authorId: hr.id });
    const msgs = (await getConversation(db, ana, conversationId))?.messages.filter((m) => m.role === "HR").map((m) => m.content);
    expect(msgs).toEqual(["Yes, we handle it. Bring your passport on Monday.", "Correction: Tuesday."]);
  });

  it("refuses empty and over-long replies, and unknown questions", async () => {
    const { escalationId } = await escalate(ana, "Another visa question");
    await expect(replyToEscalation(db, escalationId, { text: "   ", authorId: hr.id })).rejects.toBeInstanceOf(InvalidReplyError);
    await expect(replyToEscalation(db, escalationId, { text: "x".repeat(MAX_REPLY_CHARS + 1), authorId: hr.id })).rejects.toBeInstanceOf(InvalidReplyError);
    await expect(replyToEscalation(db, "nope", { text: "hi", authorId: hr.id })).rejects.toBeInstanceOf(NotFoundError);
    await expect(setEscalationStatus(db, "nope", hr.id, "CLOSED")).rejects.toBeInstanceOf(NotFoundError);
    expect((await getInboxItem(db, escalationId, hr.id))?.hrReply).toBeNull();
  });

  it("only the hire who asked sees the reply", async () => {
    const { conversationId, escalationId } = await escalate(ana, "Private visa question");
    await replyToEscalation(db, escalationId, { text: "Private answer for Ana.", authorId: hr.id });
    expect(await getConversation(db, minh, conversationId)).toBeNull();
    expect((await listConversations(db, minh)).some((c) => c.id === conversationId)).toBe(false);
  });

  it("the assistant sees HR's reply as context in follow-up questions", async () => {
    const { conversationId, escalationId } = await escalate(ana, "When is my visa interview?");
    await replyToEscalation(db, escalationId, { text: "Your interview is on 10 January at 10:00.", authorId: hr.id });
    const { runner, calls } = escalatingRunner();
    await askAssistant(db, runner, { employeeId: ana, conversationId, question: "What should I bring to it?" });
    expect(calls[0].prompt).toContain("HR (a person): Your interview is on 10 January at 10:00.");
    expect(calls[0].systemPrompt).toMatch(/HR \(a person\)/);
    // Asking again means the latest message is no longer HR's.
    expect((await listConversations(db, ana)).find((c) => c.id === conversationId)?.hrReplied).toBe(false);
  });

  it("reopening clears the closed time", async () => {
    const { escalationId } = await escalate(ana, "Reopen me, visa question");
    await setEscalationStatus(db, escalationId, hr.id, "CLOSED");
    await setEscalationStatus(db, escalationId, hr.id, "OPEN");
    expect(await getInboxItem(db, escalationId, hr.id)).toMatchObject({ status: "OPEN", closedAt: null });
  });
});

describe("formatJst", () => {
  it("shows Japan time", () => {
    expect(formatJst(new Date("2026-12-16T15:30:00Z"))).toBe("2026-12-17 00:30");
  });
});
