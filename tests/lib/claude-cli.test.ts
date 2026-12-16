// Unit tests for the Claude Code CLI wrapper, using tests/helpers/fake-claude.mjs instead of the real CLI.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  buildArgs,
  childEnv,
  ClaudeNotInstalledError,
  ClaudeNotLoggedInError,
  ClaudeOutputError,
  ClaudeTimeoutError,
  ClaudeUsageLimitError,
  configFromEnv,
  createClaudeRunner,
  type ClaudeRunnerConfig,
} from "@/lib/ai/claude-cli";

const fakeBin = path.resolve(import.meta.dirname, "../helpers/fake-claude.mjs");
let workDir: string;
let recordFile: string;

function config(overrides: Partial<ClaudeRunnerConfig> = {}): ClaudeRunnerConfig {
  return { bin: fakeBin, model: "opus", effort: "low", timeoutMs: 15_000, maxConcurrent: 2, ...overrides };
}
const request = { prompt: "Hello", systemPrompt: "You are the onboarding assistant." };
const record = () => JSON.parse(readFileSync(recordFile, "utf8")) as { argv: string[]; stdin: string; cwd: string; env: Record<string, string> };

beforeEach(() => {
  workDir = mkdtempSync(path.join(tmpdir(), "claude-cli-test-"));
  recordFile = path.join(workDir, "record.json");
  process.env.FAKE_CLAUDE_RECORD = recordFile;
  process.env.FAKE_CLAUDE_SCENARIO = "ok";
  delete process.env.FAKE_CLAUDE_LOG;
});
afterEach(() => {
  rmSync(workDir, { recursive: true, force: true });
  delete process.env.FAKE_CLAUDE_RECORD;
  delete process.env.FAKE_CLAUDE_SCENARIO;
  delete process.env.FAKE_CLAUDE_LOG;
  delete process.env.ANTHROPIC_API_KEY;
});

describe("command line", () => {
  it("runs print mode with JSON output, no tools, safe mode and no saved session", async () => {
    await createClaudeRunner(config())(request);
    const { argv } = record();
    expect(argv.slice(0, 2)).toEqual(["-p", "--output-format"]);
    expect(argv[argv.indexOf("--output-format") + 1]).toBe("json");
    expect(argv[argv.indexOf("--tools") + 1]).toBe(""); // no tools at all
    expect(argv).toContain("--safe-mode");
    expect(argv).toContain("--no-session-persistence");
  });

  it("passes model, effort and system prompt", async () => {
    await createClaudeRunner(config({ model: "sonnet", effort: "medium" }))(request);
    const { argv } = record();
    expect(argv[argv.indexOf("--model") + 1]).toBe("sonnet");
    expect(argv[argv.indexOf("--effort") + 1]).toBe("medium");
    expect(argv[argv.indexOf("--system-prompt") + 1]).toBe("You are the onboarding assistant.");
  });

  it("lets a single request override model and effort", () => {
    const argv = buildArgs({ ...request, model: "haiku", effort: "high" }, config());
    expect(argv[argv.indexOf("--model") + 1]).toBe("haiku");
    expect(argv[argv.indexOf("--effort") + 1]).toBe("high");
  });

  it("sends the JSON schema only when one is given", () => {
    expect(buildArgs(request, config())).not.toContain("--json-schema");
    const schema = { type: "object", properties: { a: { type: "string" } } };
    const argv = buildArgs({ ...request, jsonSchema: schema }, config());
    expect(JSON.parse(argv[argv.indexOf("--json-schema") + 1])).toEqual(schema);
  });

  it("runs in an empty temporary folder, not the project, and removes it afterwards", async () => {
    await createClaudeRunner(config())(request);
    const { cwd } = record();
    expect(path.resolve(cwd)).not.toBe(path.resolve(process.cwd()));
    expect(path.basename(cwd)).toMatch(/^onboarding-claude-/);
    expect(existsSync(cwd)).toBe(false);
  });
});

describe("prompt and environment", () => {
  it("sends the prompt on stdin, not as an argument", async () => {
    await createClaudeRunner(config())({ ...request, prompt: "secret question text" });
    const { argv, stdin } = record();
    expect(stdin).toBe("secret question text");
    expect(argv.join(" ")).not.toContain("secret question text");
  });

  it("keeps Japanese text intact", async () => {
    const prompt = "住民登録は何日以内にすればいいですか？「在留カード」";
    await createClaudeRunner(config())({ ...request, prompt });
    expect(record().stdin).toBe(prompt);
  });

  it("handles a 100 KB prompt (larger than the Windows command-line limit)", async () => {
    const prompt = "社内規程。".repeat(20_000);
    const result = await createClaudeRunner(config())({ ...request, prompt });
    expect(record().stdin).toBe(prompt);
    expect(result.text).toBe(`echo:${prompt.length}`);
  });

  it("never passes an API key or auth token to Claude Code", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-should-not-leak";
    await createClaudeRunner(config())(request);
    const { env } = record();
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.ANTHROPIC_AUTH_TOKEN).toBeUndefined();
    expect(env.ANTHROPIC_PROFILE).toBeUndefined();
  });

  it("childEnv removes only the billing-related variables", () => {
    const env = childEnv({ PATH: "x", ANTHROPIC_API_KEY: "k", ANTHROPIC_AUTH_TOKEN: "t", ANTHROPIC_PROFILE: "p", OTHER: "y" });
    expect(env).toEqual({ PATH: "x", OTHER: "y" });
  });
});

describe("results", () => {
  it("returns the text result and session id", async () => {
    const result = await createClaudeRunner(config())(request);
    expect(result.text).toBe("echo:5");
    expect(result.sessionId).toBe("fake-session");
    expect(result.structured).toBeUndefined();
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("returns structured output when a schema is used", async () => {
    process.env.FAKE_CLAUDE_SCENARIO = "structured";
    const result = await createClaudeRunner(config())({ ...request, jsonSchema: { type: "object" } });
    expect(result.structured).toEqual({ answer: "hi" });
  });

  it("errors when a schema was requested but no structured output came back", async () => {
    await expect(createClaudeRunner(config())({ ...request, jsonSchema: { type: "object" } })).rejects.toBeInstanceOf(ClaudeOutputError);
  });
});

describe("errors", () => {
  it("is_error: true → ClaudeOutputError with Claude's message", async () => {
    process.env.FAKE_CLAUDE_SCENARIO = "is_error";
    await expect(createClaudeRunner(config())(request)).rejects.toThrow(ClaudeOutputError);
    await expect(createClaudeRunner(config())(request)).rejects.toThrow(/Something broke/);
  });

  it("not logged in → ClaudeNotLoggedInError telling the user how to log in", async () => {
    process.env.FAKE_CLAUDE_SCENARIO = "not_logged_in";
    const err = await createClaudeRunner(config())(request).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ClaudeNotLoggedInError);
    expect((err as Error).message).toMatch(/\/login/);
  });

  it("HTTP 401 → ClaudeNotLoggedInError", async () => {
    process.env.FAKE_CLAUDE_SCENARIO = "http_401";
    await expect(createClaudeRunner(config())(request)).rejects.toBeInstanceOf(ClaudeNotLoggedInError);
  });

  it("usage limit (429) → ClaudeUsageLimitError", async () => {
    process.env.FAKE_CLAUDE_SCENARIO = "usage_limit";
    await expect(createClaudeRunner(config())(request)).rejects.toBeInstanceOf(ClaudeUsageLimitError);
  });

  it("crash with no JSON → ClaudeOutputError including stderr", async () => {
    process.env.FAKE_CLAUDE_SCENARIO = "crash";
    await expect(createClaudeRunner(config())(request)).rejects.toThrow(/fatal: something went wrong/);
  });

  it("output that isn't JSON → ClaudeOutputError", async () => {
    process.env.FAKE_CLAUDE_SCENARIO = "garbage";
    await expect(createClaudeRunner(config())(request)).rejects.toBeInstanceOf(ClaudeOutputError);
  });

  it("missing program → ClaudeNotInstalledError", async () => {
    const run = createClaudeRunner(config({ bin: path.join(workDir, "no-such-claude.exe") }));
    await expect(run(request)).rejects.toBeInstanceOf(ClaudeNotInstalledError);
  });

  it("stops a call that takes too long → ClaudeTimeoutError", async () => {
    process.env.FAKE_CLAUDE_SCENARIO = "sleep";
    const started = Date.now();
    await expect(createClaudeRunner(config({ timeoutMs: 500 }))(request)).rejects.toBeInstanceOf(ClaudeTimeoutError);
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});

describe("concurrency limit", () => {
  it("never runs more than maxConcurrent processes at once", async () => {
    process.env.FAKE_CLAUDE_SCENARIO = "slow";
    process.env.FAKE_CLAUDE_LOG = path.join(workDir, "events.log");
    delete process.env.FAKE_CLAUDE_RECORD;
    const run = createClaudeRunner(config({ maxConcurrent: 2 }));
    await Promise.all([run(request), run(request), run(request), run(request)]);

    const events = readFileSync(process.env.FAKE_CLAUDE_LOG, "utf8")
      .trim()
      .split("\n")
      .map((line) => {
        const [kind, time] = line.split(" ");
        return { kind, time: Number(time) };
      })
      .sort((a, b) => a.time - b.time || (a.kind === "end" ? -1 : 1));
    let running = 0;
    let peak = 0;
    for (const e of events) {
      running += e.kind === "start" ? 1 : -1;
      peak = Math.max(peak, running);
    }
    expect(events.filter((e) => e.kind === "start")).toHaveLength(4);
    expect(peak).toBeLessThanOrEqual(2);
  });

  it("keeps working after a failed call (the slot is released)", async () => {
    const run = createClaudeRunner(config({ maxConcurrent: 1 }));
    process.env.FAKE_CLAUDE_SCENARIO = "crash";
    await expect(run(request)).rejects.toThrow();
    process.env.FAKE_CLAUDE_SCENARIO = "ok";
    await expect(run(request)).resolves.toMatchObject({ text: "echo:5" });
  });
});

describe("configFromEnv", () => {
  it("defaults to the claude program, opus, low effort, 120 s timeout, 2 at a time", () => {
    expect(configFromEnv({})).toEqual({ bin: "claude", model: "opus", effort: "low", timeoutMs: 120_000, maxConcurrent: 2 });
  });

  it("reads overrides", () => {
    expect(
      configFromEnv({ CLAUDE_BIN: "C:\\tools\\claude.exe", CLAUDE_MODEL: "sonnet", CLAUDE_EFFORT: "high", CLAUDE_TIMEOUT_MS: "5000", CLAUDE_MAX_CONCURRENT: "4" }),
    ).toEqual({ bin: "C:\\tools\\claude.exe", model: "sonnet", effort: "high", timeoutMs: 5000, maxConcurrent: 4 });
  });

  it("rejects an unknown effort level", () => {
    expect(() => configFromEnv({ CLAUDE_EFFORT: "extreme" })).toThrow(/CLAUDE_EFFORT/);
  });
});
