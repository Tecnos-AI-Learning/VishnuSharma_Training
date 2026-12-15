// Phase 0 checks: the runtime and every library the platform depends on are installed and usable.
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const installedVersion = (name: string) =>
  JSON.parse(readFileSync(path.join(root, "node_modules", name, "package.json"), "utf8")).version as string;

describe("runtime", () => {
  it("runs on Node.js 20 or newer", () => {
    const major = Number(process.versions.node.split(".")[0]);
    expect(major).toBeGreaterThanOrEqual(20);
  });

  it("has git available for version control", () => {
    const out = execFileSync("git", ["--version"], { encoding: "utf8" });
    expect(out).toMatch(/git version \d+\.\d+/);
  });

  it("is inside a git repository", () => {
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
  it("Anthropic SDK constructs a client without network access", async () => {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({ apiKey: "test-key-not-used" });
    expect(typeof client.messages.create).toBe("function");
    expect(typeof client.messages.stream).toBe("function");
    expect(typeof client.beta.messages.create).toBe("function");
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
