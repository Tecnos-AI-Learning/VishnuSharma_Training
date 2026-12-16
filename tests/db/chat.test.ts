// The assistant's chat logic against a throwaway database, with a fake Claude (no real AI calls).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { ClaudeRequest, ClaudeRunner } from "@/lib/ai/claude-cli";
import { ClaudeNotLoggedInError } from "@/lib/ai/claude-cli";
import { askAssistant, getConversation, InvalidQuestionError, listConversations, listEscalations, parseCitations } from "@/lib/chat";
import { NotFoundError } from "@/lib/employees";
import { WindowLimiter } from "@/lib/rate-limit";
import { createTestDb, type TestDb } from "../helpers/test-db";

let testDb: TestDb;
let db: PrismaClient;
let ana: string;
let minh: string;

/** Text of source `id` ("S1") in a prompt built by buildUserPrompt. */
function sourceText(prompt: string, id: string): string {
  const m = new RegExp(`\\[${id}\\] [^\\n]*\\n([\\s\\S]*?)(?:\\n\\n---\\n\\n|\\n</sources>)`).exec(prompt);
  return m?.[1] ?? "";
}

/** A fake Claude: quotes the first sentence of S1, plus whatever `extra` adds. Records every request. */
function fakeRunner(extra: (req: ClaudeRequest) => Partial<{ answer: string; quotes: { source: string; quote: string }[]; escalate: object }> = () => ({})) {
  const calls: ClaudeRequest[] = [];
  const runner: ClaudeRunner = async (req) => {
    calls.push(req);
    const s1 = sourceText(req.prompt, "S1");
    const firstLine = s1.split("\n").find((l) => l.trim().length > 20)?.trim() ?? "";
    const structured = {
      answer: "Here is what to do.",
      quotes: firstLine ? [{ source: "S1", quote: firstLine }] : [],
      escalate: { needed: false, reason: "none", summary: "" },
      ...extra(req),
    };
    return { text: JSON.stringify(structured), structured, durationMs: 5 };
  };
  return { runner, calls };
}

beforeAll(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  ana = (await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" } })).id;
  minh = (await db.employee.findUniqueOrThrow({ where: { email: "minh.tran@example.com" } })).id;
}, 120_000);
afterAll(async () => testDb?.cleanup());

describe("asking a question", () => {
  it("sends Claude the matching guide sections and the hire's context, with the answer format and no tools", async () => {
    const { runner, calls } = fakeRunner();
    await askAssistant(db, runner, { employeeId: ana, question: "Where do I register my address after moving in?" });
    const req = calls[0];
    expect(req.jsonSchema).toBeDefined();
    expect(req.systemPrompt).toMatch(/onboarding assistant/);
    expect(req.prompt).toContain("[S1] Registering your address");
    expect(req.prompt).toContain("Name: Ana Souza");
    expect(req.prompt).toContain("Lives in: Shinjuku-ku, Tokyo");
    expect(req.prompt).toMatch(/<question>\nWhere do I register my address after moving in\?\n<\/question>/);
  });

  it("stores the question and answer in a new conversation, with verified quotes linked to the guide", async () => {
    const { runner } = fakeRunner();
    const r = await askAssistant(db, runner, { employeeId: ana, question: "How do I get a My Number card?" });
    expect(r.citations.length).toBe(1);
    expect(r.citations[0].slug).toBe("my-number");
    const c = await getConversation(db, ana, r.conversationId);
    expect(c?.title).toBe("How do I get a My Number card?");
    expect(c?.messages.map((m) => m.role)).toEqual(["USER", "ASSISTANT"]);
    expect(c?.messages[1].citations).toEqual(r.citations);
  });

  it("drops quotes that aren't really in the sources", async () => {
    const { runner } = fakeRunner(() => ({
      quotes: [
        { source: "S1", quote: "The ward office gives every new resident 50,000 yen." },
        { source: "S9", quote: "This source does not exist at all." },
      ],
    }));
    const r = await askAssistant(db, runner, { employeeId: ana, question: "Do I get money when I register my address?" });
    expect(r.citations).toEqual([]);
  });

  it("answers Japanese questions from the Japanese guide text", async () => {
    const { runner, calls } = fakeRunner();
    const r = await askAssistant(db, runner, { employeeId: minh, question: "転入届はどこに出せばいいですか？" });
    expect(calls[0].prompt).toContain("住所の届出（転入届）");
    expect(r.citations[0]?.slug).toBe("resident-registration");
  });

  it("sends earlier messages and finds the topic for a follow-up question", async () => {
    const first = fakeRunner();
    const r1 = await askAssistant(db, first.runner, { employeeId: ana, question: "How do I open a bank account?" });
    const second = fakeRunner();
    await askAssistant(db, second.runner, { employeeId: ana, conversationId: r1.conversationId, question: "What should I bring?" });
    const prompt = second.calls[0].prompt;
    expect(prompt).toContain("<conversation>\nEmployee: How do I open a bank account?\n\nAssistant: Here is what to do.\n</conversation>");
    expect(prompt).toMatch(/\[S1\] [^\n]*(bank|Bank)/);
    const c = await getConversation(db, ana, r1.conversationId);
    expect(c?.messages).toHaveLength(4);
  });

  it("hands visa questions to HR", async () => {
    const { runner } = fakeRunner(() => ({
      answer: "HR will follow up about your visa.",
      escalate: { needed: true, reason: "visa", summary: "Ana asks whether she can change visa type." },
    }));
    const r = await askAssistant(db, runner, { employeeId: ana, question: "Can I change my visa to a different type?" });
    expect(r.escalated).toEqual({ reason: "visa" });
    const list = await listEscalations(db, ana);
    expect(list[0]).toMatchObject({ reason: "visa", summary: "Ana asks whether she can change visa type.", status: "OPEN", conversationId: r.conversationId });
    const conv = await getConversation(db, ana, r.conversationId);
    expect(conv?.escalations).toHaveLength(1);
    expect(conv?.messages.map((m) => m.escalated)).toEqual([false, true]);
  });

  it("uses the question as the HR summary when Claude leaves it empty", async () => {
    const { runner } = fakeRunner(() => ({ escalate: { needed: true, reason: "pay", summary: "" } }));
    await askAssistant(db, runner, { employeeId: minh, question: "When is my first salary paid?" });
    expect((await listEscalations(db, minh))[0].summary).toBe("When is my first salary paid?");
  });

  it("ignores needed=true with reason none", async () => {
    const { runner } = fakeRunner(() => ({ escalate: { needed: true, reason: "none", summary: "x" } }));
    const before = await db.escalation.count();
    const r = await askAssistant(db, runner, { employeeId: ana, question: "Where is the ward office?" });
    expect(r.escalated).toBeNull();
    expect(await db.escalation.count()).toBe(before);
  });
});

describe("failures", () => {
  it("stores nothing when Claude fails, and passes the error on", async () => {
    const before = await Promise.all([db.conversation.count(), db.message.count()]);
    const runner: ClaudeRunner = async () => {
      throw new ClaudeNotLoggedInError("Not logged in");
    };
    await expect(askAssistant(db, runner, { employeeId: ana, question: "Hello?" })).rejects.toBeInstanceOf(ClaudeNotLoggedInError);
    expect(await Promise.all([db.conversation.count(), db.message.count()])).toEqual(before);
  });

  it("rejects an answer in the wrong format and stores nothing", async () => {
    const before = await db.message.count();
    const runner: ClaudeRunner = async () => ({ text: "hi", structured: { answer: "" }, durationMs: 1 });
    await expect(askAssistant(db, runner, { employeeId: ana, question: "Hello?" })).rejects.toThrow(/expected format/);
    expect(await db.message.count()).toBe(before);
  });

  it("rejects empty and over-long questions before calling Claude", async () => {
    const { runner, calls } = fakeRunner();
    await expect(askAssistant(db, runner, { employeeId: ana, question: "   " })).rejects.toBeInstanceOf(InvalidQuestionError);
    await expect(askAssistant(db, runner, { employeeId: ana, question: "x".repeat(2001) })).rejects.toBeInstanceOf(InvalidQuestionError);
    expect(calls).toHaveLength(0);
  });
});

describe("privacy between hires", () => {
  it("one hire can't read or continue another hire's conversation", async () => {
    const { runner, calls } = fakeRunner();
    const r = await askAssistant(db, runner, { employeeId: ana, question: "Private question about my housing" });
    expect(await getConversation(db, minh, r.conversationId)).toBeNull();
    await expect(askAssistant(db, runner, { employeeId: minh, conversationId: r.conversationId, question: "hi" })).rejects.toBeInstanceOf(NotFoundError);
    expect(calls).toHaveLength(1);
    expect((await listConversations(db, minh)).map((c) => c.id)).not.toContain(r.conversationId);
  });

  it("lists a hire's own conversations, newest first", async () => {
    const list = await listConversations(db, ana);
    const times = list.map((c) => c.updatedAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });
});

describe("helpers", () => {
  it("reads stored citations defensively", () => {
    expect(parseCitations(null)).toEqual([]);
    expect(parseCitations("not json")).toEqual([]);
    expect(parseCitations('{"a":1}')).toEqual([]);
    expect(parseCitations('[{"slug":"x","title":"T","quote":"Q"},{"slug":1}]')).toEqual([{ slug: "x", title: "T", quote: "Q" }]);
  });

  it("limits questions per hire within a time window and can give one back", () => {
    const l = new WindowLimiter(2, 1000);
    expect(l.take("a", 0)).toBe(0);
    expect(l.take("a", 10)).toBe(0);
    expect(l.take("a", 20)).toBe(980);
    expect(l.take("b", 20)).toBe(0);
    expect(l.take("a", 1001)).toBe(0);
    l.refund("a");
    expect(l.take("a", 1002)).toBe(0);
  });
});
