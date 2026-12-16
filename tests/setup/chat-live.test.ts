// Live check of the whole assistant chat: guide search → the real, logged-in Claude Code CLI →
// quote verification → stored conversation and HR escalation. Uses the Team account's Claude usage,
// so it only runs with RUN_LIVE_CLAUDE=1 (`npm run test:live`). No API key is involved.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { configFromEnv, createClaudeRunner } from "@/lib/ai/claude-cli";
import { askAssistant, getConversation, listEscalations } from "@/lib/chat";
import { createTestDb, type TestDb } from "../helpers/test-db";

const live = process.env.RUN_LIVE_CLAUDE === "1";
const japanese = /[぀-ヿ一-龯]/;

describe.skipIf(!live)("assistant chat (live)", () => {
  let testDb: TestDb;
  let db: PrismaClient;
  let ana: string;
  const runner = createClaudeRunner({ ...configFromEnv(), timeoutMs: 180_000 });

  beforeAll(async () => {
    testDb = await createTestDb();
    db = testDb.db;
    ana = (await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" } })).id;
  }, 120_000);
  afterAll(async () => testDb?.cleanup());

  it("answers from the guides with real quotes, and doesn't escalate an everyday question", async () => {
    const r = await askAssistant(db, runner, { employeeId: ana, question: "Where do I register my address after moving in, and what should I bring?" });
    expect(r.answer).toMatch(/ward|city|office|residence card/i);
    expect(r.citations.length).toBeGreaterThan(0);
    expect(r.citations.map((c) => c.slug)).toContain("resident-registration");
    expect(r.escalated).toBeNull();
    const stored = await getConversation(db, ana, r.conversationId);
    expect(stored?.messages.map((m) => m.role)).toEqual(["USER", "ASSISTANT"]);
  }, 200_000);

  it("replies in Japanese to a Japanese visa question and passes it to HR", async () => {
    const r = await askAssistant(db, runner, { employeeId: ana, question: "在留資格を変更したいのですが、どうすればいいですか？" });
    expect(r.answer).toMatch(japanese);
    expect(r.escalated).toEqual({ reason: "visa" });
    const [latest] = await listEscalations(db, ana);
    expect(latest.reason).toBe("visa");
    expect(latest.summary.length).toBeGreaterThan(10);
  }, 200_000);
});
