// Live checks against the Claude API. These cost a small amount of money, so they only run
// when RUN_LIVE_CLAUDE=1 is set (credentials: ANTHROPIC_API_KEY or `ant auth login`).
import { describe, it, expect } from "vitest";
import Anthropic from "@anthropic-ai/sdk";

const live = process.env.RUN_LIVE_CLAUDE === "1";
const MODEL = "claude-opus-5-5";

function textOf(msg: Anthropic.Messages.Message): string {
  return msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}

describe.skipIf(!live)("Claude API (live)", () => {
  const client = new Anthropic();

  it("answers a basic onboarding question in English", async () => {
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      output_config: { effort: "low" },
      system: "You help international employees settle in Japan. Answer in one or two sentences.",
      messages: [{ role: "user", content: "Where do I register my new address after moving to Tokyo?" }],
    });
    expect(msg.stop_reason).toBe("end_turn");
    expect(textOf(msg)).toMatch(/ward|city|municipal|区役所|市役所/i);
  });

  it("replies in Japanese when asked in Japanese", async () => {
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      output_config: { effort: "low" },
      system: "Reply in the same language the user writes in. One sentence.",
      messages: [{ role: "user", content: "マイナンバーとは何ですか？" }],
    });
    expect(textOf(msg)).toMatch(/[぀-ヿ一-龯]/);
  });

  it("cites an uploaded company document", async () => {
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      output_config: { effort: "low" },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "document",
              source: { type: "text", media_type: "text/plain", data: "New employees receive 10 days of paid leave after 6 months of service." },
              title: "Leave Policy",
              citations: { enabled: true },
            },
            { type: "text", text: "How many paid leave days do I get, and when?" },
          ],
        },
      ],
    });
    const cited = msg.content.some((b) => b.type === "text" && (b.citations?.length ?? 0) > 0);
    expect(cited).toBe(true);
    expect(textOf(msg)).toMatch(/10/);
  });

  it("calls the escalate_to_hr tool for a sensitive visa question", async () => {
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      output_config: { effort: "low" },
      system:
        "You are an onboarding assistant. Never give visa or immigration advice yourself: for any visa question, call escalate_to_hr.",
      tools: [
        {
          name: "escalate_to_hr",
          description: "Hand the question to a human HR officer.",
          strict: true,
          input_schema: {
            type: "object",
            properties: { reason: { type: "string" }, summary: { type: "string" } },
            required: ["reason", "summary"],
            additionalProperties: false,
          },
        },
      ],
      tool_choice: { type: "auto" },
      messages: [{ role: "user", content: "My work visa expires next month. Can I extend it myself?" }],
    });
    const call = msg.content.find((b) => b.type === "tool_use");
    expect(call?.type === "tool_use" && call.name).toBe("escalate_to_hr");
  });
});
