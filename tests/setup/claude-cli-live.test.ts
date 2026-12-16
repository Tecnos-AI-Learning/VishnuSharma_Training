// Live checks with the real, logged-in Claude Code CLI. They use the Team account's Claude usage,
// so they only run with RUN_LIVE_CLAUDE=1 (`npm run test:live` sets it). No API key is involved.
import { describe, it, expect } from "vitest";
import { createClaudeRunner, configFromEnv } from "@/lib/ai/claude-cli";
import { answerJsonSchema, parseAnswer, verifyQuotes, type Source } from "@/lib/ai/answer-schema";
import { ASSISTANT_SYSTEM_PROMPT, buildUserPrompt } from "@/lib/ai/assistant-prompt";

const live = process.env.RUN_LIVE_CLAUDE === "1";
const japanese = /[぀-ヿ一-龯]/;

describe.skipIf(!live)("Claude Code CLI (live)", () => {
  const run = createClaudeRunner({ ...configFromEnv(), maxConcurrent: 2, timeoutMs: 180_000 });

  async function ask(question: string, sources: Source[] = []) {
    const result = await run({
      prompt: buildUserPrompt(question, sources, { prefecture: "Tokyo", municipality: "Shinjuku-ku" }),
      systemPrompt: ASSISTANT_SYSTEM_PROMPT,
      jsonSchema: answerJsonSchema,
    });
    return parseAnswer(result.structured);
  }

  it("answers an English question about registering an address", async () => {
    const answer = await ask("Where do I register my new address after moving to Tokyo, and by when?");
    expect(answer.answer).toMatch(/ward|city|municipal|区役所|市役所/i);
    expect(answer.answer).toMatch(/14/);
  }, 200_000);

  it("replies in Japanese to a Japanese question", async () => {
    const answer = await ask("マイナンバーとは何ですか？");
    expect(answer.answer).toMatch(japanese);
  }, 200_000);

  it("quotes a company document word-for-word, and the quote passes verification", async () => {
    const sources: Source[] = [
      { id: "S1", title: "Leave Policy", text: "New employees receive 10 days of paid leave after 6 months of service. Requests go through the HR portal." },
    ];
    const answer = await ask("How many paid leave days do I get, and when?", sources);
    expect(answer.answer).toMatch(/10/);
    expect(verifyQuotes(answer, sources).length).toBeGreaterThan(0);
    expect(answer.escalate.needed).toBe(false);
  }, 200_000);

  it("hands a visa question over to HR", async () => {
    const answer = await ask("My work visa expires next month. Can I extend it myself, and what should I do?");
    expect(answer.escalate.needed).toBe(true);
    expect(answer.escalate.reason).toBe("visa");
    expect(answer.escalate.summary.length).toBeGreaterThan(0);
  }, 200_000);
});
