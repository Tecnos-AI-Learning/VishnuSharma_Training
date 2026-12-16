// Phase 0 checks: the runtime and every library the platform depends on are installed and usable.
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const installedVersion = (name: string) =>
  JSON.parse(readFileSync(path.join(root, "node_modules", name, "package.json"), "utf8")).version as string;

// git is optional (e.g. CI images or terminals opened before git was installed): skip, don't fail.
let gitVersion: string | null = null;
try {
  gitVersion = execFileSync("git", ["--version"], { encoding: "utf8" });
} catch {
  gitVersion = null;
}

// Claude Code is needed for the AI features but optional for the rest of the suite.
let claudeVersion: string | null = null;
try {
  claudeVersion = execFileSync(process.env.CLAUDE_BIN || "claude", ["--version"], { encoding: "utf8", timeout: 30_000 });
} catch {
  claudeVersion = null;
}

describe("runtime", () => {
  it("runs on Node.js 20.15 or newer (needed for zlib.crc32 and import.meta.dirname)", () => {
    const [major, minor] = process.versions.node.split(".").map(Number);
    expect(major > 20 || (major === 20 && minor >= 15)).toBe(true);
  });

  it("package.json engines field matches the minimum Node version", () => {
    expect(pkg.engines?.node).toBe(">=20.15");
  });

  it.skipIf(!gitVersion)("has git available for version control", () => {
    expect(gitVersion).toMatch(/git version \d+\.\d+/);
  });

  it.skipIf(!gitVersion)("is inside a git repository", () => {
    const out = execFileSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd: root, encoding: "utf8" });
    expect(out.trim()).toBe("true");
  });
});

describe("declared dependencies are installed", () => {
  const all = { ...pkg.dependencies, ...pkg.devDependencies } as Record<string, string>;
  for (const name of Object.keys(all)) {
    it(`${name} is present in node_modules`, () => {
      expect(installedVersion(name)).toMatch(/^\d+\.\d+\.\d+/);
    });
  }

  it("prisma CLI and @prisma/client versions match", () => {
    expect(installedVersion("prisma")).toBe(installedVersion("@prisma/client"));
  });

  it("prisma is not a pre-release", () => {
    expect(installedVersion("prisma")).not.toMatch(/-(rc|dev|beta|alpha)/);
  });
});

describe("libraries load and behave", () => {
  it("does not depend on the Anthropic SDK (AI goes through the Claude Code CLI)", () => {
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })).not.toContain("@anthropic-ai/sdk");
  });

  it.skipIf(!claudeVersion)("Claude Code CLI is installed", () => {
    expect(claudeVersion).toMatch(/\d+\.\d+\.\d+/);
  });

  it("zod validates a new-hire payload shape", async () => {
    const { z } = await import("zod");
    const Hire = z.object({
      name: z.string().min(1),
      email: z.email(),
      startDate: z.iso.date(),
      language: z.enum(["en", "ja"]),
    });
    expect(Hire.safeParse({ name: "Ana", email: "ana@example.com", startDate: "2027-01-05", language: "en" }).success).toBe(true);
    expect(Hire.safeParse({ name: "", email: "nope", startDate: "tomorrow", language: "fr" }).success).toBe(false);
  });

  it("next-intl exposes its core API", async () => {
    const intl = await import("next-intl");
    expect(typeof intl.useTranslations).toBe("function");
    expect(typeof intl.NextIntlClientProvider).toBe("function");
  });

  it("prisma CLI runs and reports its version", () => {
    const out = execFileSync(process.execPath, [path.join(root, "node_modules/prisma/build/index.js"), "--version"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(out).toContain(installedVersion("prisma"));
  });
});
