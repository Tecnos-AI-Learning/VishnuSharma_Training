// The only place the app talks to Claude: it runs the locally installed, logged-in Claude Code CLI
// (`claude -p`). No Anthropic SDK and no API key: usage goes through the machine's claude.ai login.
//
// Every call runs with no tools, safe mode (no CLAUDE.md, skills, plugins, hooks or MCP servers),
// no saved session, and an empty temporary working directory, so a chat message can never make
// Claude read files or run commands on this PC.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export class ClaudeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
/** The `claude` program can't be found. */
export class ClaudeNotInstalledError extends ClaudeError {}
/** Claude Code isn't logged in, or its login has expired. */
export class ClaudeNotLoggedInError extends ClaudeError {}
/** The account's usage limit (or a rate limit) was reached. */
export class ClaudeUsageLimitError extends ClaudeError {}
/** The call took longer than the timeout and was stopped. */
export class ClaudeTimeoutError extends ClaudeError {}
/** Claude Code failed or returned something we couldn't use. */
export class ClaudeOutputError extends ClaudeError {}

/** Variables that would make the CLI bill an API key instead of using the claude.ai login. */
export const STRIPPED_ENV_VARS = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE"] as const;

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface ClaudeRequest {
  /** The user-side prompt. Sent on stdin, so it can be long and contain any characters. */
  prompt: string;
  /** Replaces Claude Code's own system prompt. */
  systemPrompt: string;
  /** When given, Claude must answer with JSON matching this schema (returned as `structured`). */
  jsonSchema?: object;
  model?: string;
  effort?: Effort;
  timeoutMs?: number;
}

export interface ClaudeResult {
  text: string;
  structured?: unknown;
  sessionId?: string;
  durationMs: number;
}

export interface ClaudeRunnerConfig {
  /** Path to the `claude` program. A .js/.mjs file is run with Node (used by tests). */
  bin: string;
  model: string;
  effort: Effort;
  timeoutMs: number;
  maxConcurrent: number;
}

const EFFORTS: Effort[] = ["low", "medium", "high", "xhigh", "max"];

type Env = Record<string, string | undefined>;

export function configFromEnv(env: Env = process.env): ClaudeRunnerConfig {
  const effort = (env.CLAUDE_EFFORT ?? "low") as Effort;
  if (!EFFORTS.includes(effort)) throw new ClaudeError(`CLAUDE_EFFORT must be one of ${EFFORTS.join(", ")}`);
  return {
    bin: env.CLAUDE_BIN || "claude",
    model: env.CLAUDE_MODEL || "opus",
    effort,
    timeoutMs: Number(env.CLAUDE_TIMEOUT_MS) || 120_000,
    maxConcurrent: Number(env.CLAUDE_MAX_CONCURRENT) || 2,
  };
}

/** Builds the CLI arguments. Exported for tests. */
export function buildArgs(req: ClaudeRequest, config: ClaudeRunnerConfig): string[] {
  const args = [
    "-p",
    "--output-format", "json",
    "--tools", "",
    "--safe-mode",
    "--no-session-persistence",
    "--model", req.model ?? config.model,
    "--effort", req.effort ?? config.effort,
    "--system-prompt", req.systemPrompt,
  ];
  if (req.jsonSchema) args.push("--json-schema", JSON.stringify(req.jsonSchema));
  return args;
}

/** A copy of `env` without the variables that would switch the CLI to API-key billing. */
export function childEnv(env: Env = process.env): Env {
  const copy = { ...env };
  for (const key of STRIPPED_ENV_VARS) delete copy[key];
  return copy;
}

const LOGIN_HINT = "Claude Code is not logged in on this computer. Run `claude` in a terminal and use /login.";

function classifyFailure(message: string, apiStatus?: number): ClaudeError {
  const m = message.toLowerCase();
  if (apiStatus === 401 || apiStatus === 403 || /not logged in|please run \/login|invalid api key|oauth token has expired|authentication/.test(m)) {
    return new ClaudeNotLoggedInError(`${LOGIN_HINT} (${message.trim().slice(0, 200)})`);
  }
  if (apiStatus === 429 || /usage limit|rate limit|limit reached/.test(m)) {
    return new ClaudeUsageLimitError(`Claude usage limit reached. Try again later. (${message.trim().slice(0, 200)})`);
  }
  return new ClaudeOutputError(`Claude Code failed: ${message.trim().slice(0, 500) || "no output"}`);
}

interface CliJson {
  type?: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  structured_output?: unknown;
  session_id?: string;
  api_error_status?: number | null;
}

/** Interprets the CLI's exit code and output. Exported for tests. */
export function parseCliOutput(stdout: string, stderr: string, exitCode: number | null, wantStructured: boolean): Omit<ClaudeResult, "durationMs"> {
  let json: CliJson | undefined;
  try {
    json = JSON.parse(stdout) as CliJson;
  } catch {
    json = undefined;
  }

  if (!json || typeof json !== "object") {
    throw classifyFailure(stderr || stdout || `exit code ${exitCode}`);
  }
  if (json.is_error || exitCode !== 0 || json.subtype !== "success") {
    throw classifyFailure(`${json.result ?? ""} ${stderr}`.trim() || `${json.subtype ?? "error"} (exit ${exitCode})`, json.api_error_status ?? undefined);
  }
  if (typeof json.result !== "string") throw new ClaudeOutputError("Claude Code returned no result text");
  if (wantStructured && (json.structured_output === undefined || json.structured_output === null)) {
    throw new ClaudeOutputError("Claude Code returned no structured output for the JSON schema");
  }
  return { text: json.result, structured: json.structured_output ?? undefined, sessionId: json.session_id };
}

/** Limits how many `claude` processes run at once; extra calls wait their turn. */
class Semaphore {
  private active = 0;
  private waiting: (() => void)[] = [];
  constructor(private readonly max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((resolve) => this.waiting.push(resolve));
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.waiting.shift()?.();
    }
  }
}

function spawnClaude(req: ClaudeRequest, config: ClaudeRunnerConfig): Promise<ClaudeResult> {
  const started = Date.now();
  const timeoutMs = req.timeoutMs ?? config.timeoutMs;
  const args = buildArgs(req, config);
  const viaNode = /\.(m?js|cjs)$/i.test(config.bin);
  const command = viaNode ? process.execPath : config.bin;
  const fullArgs = viaNode ? [config.bin, ...args] : args;
  const cwd = mkdtempSync(path.join(tmpdir(), "onboarding-claude-"));

  // Windows won't delete a folder a running process is using, so the temp folder is removed only
  // after the process has exited ("close"/"error"), never at timeout time. Failures to delete are ignored.
  const cleanup = () => {
    try {
      rmSync(cwd, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {
      // A leftover empty temp folder is harmless.
    }
  };

  return new Promise<ClaudeResult>((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const child = spawn(command, fullArgs, { cwd, env: childEnv() as NodeJS.ProcessEnv, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const timer = setTimeout(() => {
      child.kill();
      finish(() => reject(new ClaudeTimeoutError(`Claude did not answer within ${Math.round(timeoutMs / 1000)} seconds`)));
    }, timeoutMs);

    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", (err: NodeJS.ErrnoException) => {
      cleanup();
      finish(() =>
        reject(
          err.code === "ENOENT"
            ? new ClaudeNotInstalledError(`Claude Code ("${config.bin}") was not found. Install it, or set CLAUDE_BIN to its path.`)
            : new ClaudeOutputError(`Could not start Claude Code: ${err.message}`),
        ),
      );
    });
    child.on("close", (code) => {
      cleanup();
      finish(() => {
        try {
          resolve({ ...parseCliOutput(stdout, stderr, code, Boolean(req.jsonSchema)), durationMs: Date.now() - started });
        } catch (err) {
          reject(err);
        }
      });
    });
    // The child may exit before reading stdin (e.g. a bad flag); that's reported via close, not here.
    child.stdin.on("error", () => {});
    child.stdin.end(req.prompt, "utf8");
  });
}

export type ClaudeRunner = (req: ClaudeRequest) => Promise<ClaudeResult>;

/** Creates a runner with its own settings and concurrency limit. */
export function createClaudeRunner(config: ClaudeRunnerConfig = configFromEnv()): ClaudeRunner {
  const limit = new Semaphore(Math.max(1, config.maxConcurrent));
  return (req) => limit.run(() => spawnClaude(req, config));
}

let defaultRunner: ClaudeRunner | undefined;

/** Runs Claude Code with settings from the environment (CLAUDE_BIN, CLAUDE_MODEL, CLAUDE_EFFORT, ...). */
export function runClaude(req: ClaudeRequest): Promise<ClaudeResult> {
  defaultRunner ??= createClaudeRunner();
  return defaultRunner(req);
}
