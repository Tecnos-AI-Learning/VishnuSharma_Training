// Hires writing to HR themselves: "Ask HR", "Send this answer to HR", and follow-ups after HR replies.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { ClaudeRequest, ClaudeRunner } from "@/lib/ai/claude-cli";
import { askAssistant, defaultRecipient, getConversation, sendAnswerToHr, sendToHr } from "@/lib/chat";
import { NotFoundError } from "@/lib/employees";
import { getInboxItem, listInbox, replyToEscalation, sentByHire } from "@/lib/inbox";
import { createTestDb, type TestDb } from "../helpers/test-db";

let testDb: TestDb;
let db: PrismaClient;
let hrId: string;
let ana: string;
let minh: string;

/** A fake Claude that answers without escalating, and records each request. */
function answeringRunner() {
  const calls: ClaudeRequest[] = [];
  const runner: ClaudeRunner = async (req) => {
    calls.push(req);
    const structured = { answer: "Here is a general answer.", quotes: [], escalate: { needed: false, reason: "none", summary: "" } };
    return { text: JSON.stringify(structured), structured, durationMs: 1 };
  };
  return { runner, calls };
}

const escalationsOf = (conversationId: string) => db.escalation.findMany({ where: { conversationId }, orderBy: { createdAt: "asc" } });

beforeAll(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  hrId = (await db.user.findUniqueOrThrow({ where: { email: "hr@example.com" } })).id;
  ana = (await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" } })).id;
  minh = (await db.employee.findUniqueOrThrow({ where: { email: "minh.tran@example.com" } })).id;
}, 120_000);
afterAll(async () => testDb?.cleanup());

describe("Ask HR (a message straight to HR)", () => {
  it("starts a conversation, puts the question in the HR inbox, and never calls Claude", async () => {
    const { conversationId, openedQuestion } = await sendToHr(db, { employeeId: ana, text: "  Can I take two days off next week for a family event?  " });
    expect(openedQuestion).toBe(true);
    const convo = await getConversation(db, ana, conversationId);
    expect(convo?.title).toBe("Can I take two days off next week for a family event?");
    expect(convo?.messages).toHaveLength(1);
    expect(convo?.messages[0]).toMatchObject({ role: "USER", sentToHr: true });
    expect(convo?.defaultTo).toBe("hr");

    const [e] = await escalationsOf(conversationId);
    expect(e).toMatchObject({ reason: "requested", status: "OPEN", summary: "Can I take two days off next week for a family event?" });
    expect(sentByHire(e.reason)).toBe(true);
    expect((await getInboxItem(db, e.id, hrId))?.question).toBe("Can I take two days off next week for a family event?");
  });

  it("further messages join the open question instead of opening new ones, and HR sees 'new message'", async () => {
    const { conversationId } = await sendToHr(db, { employeeId: ana, text: "Who do I give my new bank details to?" });
    const [e] = await escalationsOf(conversationId);
    expect((await listInbox(db, hrId, "OPEN")).find((x) => x.id === e.id)?.newMessage).toBe(false);

    const again = await sendToHr(db, { employeeId: ana, conversationId, text: "It's for my salary payments." });
    expect(again.openedQuestion).toBe(false);
    expect(await escalationsOf(conversationId)).toHaveLength(1);
    expect((await listInbox(db, hrId, "OPEN")).find((x) => x.id === e.id)?.newMessage).toBe(true);

    await replyToEscalation(db, e.id, { text: "Send them to payroll@example.com.", authorId: hrId });
    const row = (await listInbox(db, hrId, "OPEN")).find((x) => x.id === e.id);
    expect(row).toMatchObject({ newMessage: false, replied: true });
  });

  it("refuses empty or too-long messages and other hires' conversations", async () => {
    await expect(sendToHr(db, { employeeId: ana, text: "   " })).rejects.toThrow(/Type a question/);
    await expect(sendToHr(db, { employeeId: ana, text: "x".repeat(2001) })).rejects.toThrow(/at most/);
    const minhs = await sendToHr(db, { employeeId: minh, text: "Minh's private question to HR" });
    await expect(sendToHr(db, { employeeId: ana, conversationId: minhs.conversationId, text: "sneaky" })).rejects.toBeInstanceOf(NotFoundError);
    expect((await getConversation(db, minh, minhs.conversationId))?.messages).toHaveLength(1);
  });
});

describe("follow-ups after HR replies", () => {
  it("the next message defaults to HR; after HR closed the question, a follow-up opens a new one", async () => {
    const { runner } = answeringRunner();
    const asked = await askAssistant(db, runner, { employeeId: ana, question: "How does the commuting allowance work?" });
    expect((await getConversation(db, ana, asked.conversationId))?.defaultTo).toBe("assistant");

    const { conversationId } = await sendToHr(db, { employeeId: ana, conversationId: asked.conversationId, text: "My route changed, what do I do?" });
    const [first] = await escalationsOf(conversationId);
    await replyToEscalation(db, first.id, { text: "Fill in the route form and send it to me.", authorId: hrId, close: true });
    expect((await getConversation(db, ana, conversationId))?.defaultTo).toBe("hr");

    await sendToHr(db, { employeeId: ana, conversationId, text: "Where do I find the route form?" });
    const all = await escalationsOf(conversationId);
    expect(all.map((e) => [e.reason, e.status])).toEqual([
      ["requested", "CLOSED"],
      ["follow_up", "OPEN"],
    ]);
    expect((await getInboxItem(db, all[1].id, hrId))?.question).toBe("Where do I find the route form?");
  });

  it("the assistant sees messages to HR as context, marked as such", async () => {
    const { conversationId } = await sendToHr(db, { employeeId: ana, text: "I lost my residence card." });
    const { runner, calls } = answeringRunner();
    await askAssistant(db, runner, { employeeId: ana, conversationId, question: "Where is the nearest police box?" });
    expect(calls[0].prompt).toContain("Employee: (to HR) I lost my residence card.");
    expect((await getConversation(db, ana, conversationId))?.defaultTo).toBe("assistant");
  });

  it("defaultRecipient follows the last message", () => {
    expect(defaultRecipient([])).toBe("assistant");
    expect(defaultRecipient([{ role: "USER", sentToHr: false }, { role: "ASSISTANT", sentToHr: false }])).toBe("assistant");
    expect(defaultRecipient([{ role: "ASSISTANT", sentToHr: false }, { role: "HR", sentToHr: false }])).toBe("hr");
    expect(defaultRecipient([{ role: "USER", sentToHr: true }])).toBe("hr");
  });
});

describe("Send this answer to HR", () => {
  it("passes the question and answer to HR and marks that answer as passed on", async () => {
    const { runner } = answeringRunner();
    const r = await askAssistant(db, runner, { employeeId: ana, question: "Can I work from home on Fridays?" });
    const answer = (await getConversation(db, ana, r.conversationId))!.messages.find((m) => m.role === "ASSISTANT")!;
    expect(answer.escalated).toBe(false);

    expect(await sendAnswerToHr(db, { employeeId: ana, messageId: answer.id })).toMatchObject({ alreadySent: false });
    const after = await getConversation(db, ana, r.conversationId);
    expect(after?.messages.find((m) => m.id === answer.id)?.escalated).toBe(true);

    const [e] = await escalationsOf(r.conversationId);
    expect(e.reason).toBe("requested");
    expect(e.summary).toContain("Can I work from home on Fridays?");
    expect((await getInboxItem(db, e.id, hrId))?.question).toBe("Can I work from home on Fridays?");

    // A second click doesn't create a duplicate.
    expect(await sendAnswerToHr(db, { employeeId: ana, messageId: answer.id })).toMatchObject({ alreadySent: true });
    expect(await escalationsOf(r.conversationId)).toHaveLength(1);
  });

  it("only works on the hire's own assistant answers", async () => {
    const { runner } = answeringRunner();
    const r = await askAssistant(db, runner, { employeeId: ana, question: "What time does the office open?" });
    const msgs = (await getConversation(db, ana, r.conversationId))!.messages;
    const answer = msgs.find((m) => m.role === "ASSISTANT")!;
    const question = msgs.find((m) => m.role === "USER")!;
    await expect(sendAnswerToHr(db, { employeeId: minh, messageId: answer.id })).rejects.toBeInstanceOf(NotFoundError);
    await expect(sendAnswerToHr(db, { employeeId: ana, messageId: question.id })).rejects.toBeInstanceOf(NotFoundError);
    await expect(sendAnswerToHr(db, { employeeId: ana, messageId: "nope" })).rejects.toBeInstanceOf(NotFoundError);
    expect(await escalationsOf(r.conversationId)).toHaveLength(0);
  });
});
