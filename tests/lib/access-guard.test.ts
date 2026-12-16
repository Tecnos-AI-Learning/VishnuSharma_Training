// Server actions and route handlers can be reached by direct requests, so each must check who is
// signed in before doing anything. This static check covers every one in src/app:
// - under src/app/hr: the first statement is `await requireHr()` (optionally `const user = ...`)
// - under src/app/me: the first statement is `await requireEmployee()` (optionally `const me = ...`)
// - the public sign-in actions are listed explicitly below; any other file fails the test.
// Pages that read the database must call the matching guard too.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const appDir = path.resolve(import.meta.dirname, "../../src/app");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}

/** Each `export async function NAME(...) { BODY }` with its brace-matched body. */
function exportedAsyncFunctions(source: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  const re = /export\s+async\s+function\s+(\w+)\s*\(/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    // Skip past the parameter list and any return type (which may contain braces) to the body's "{".
    let i = m.index + m[0].length;
    let parens = 1;
    while (parens > 0 && i < source.length) {
      if (source[i] === "(") parens++;
      else if (source[i] === ")") parens--;
      i++;
    }
    let angle = 0;
    while (i < source.length && !(source[i] === "{" && angle === 0)) {
      if (source[i] === "<") angle++;
      else if (source[i] === ">") angle--;
      i++;
    }
    let depth = 0;
    let j = i;
    for (; j < source.length; j++) {
      if (source[j] === "{") depth++;
      else if (source[j] === "}" && --depth === 0) break;
    }
    out.push({ name: m[1], body: source.slice(i + 1, j) });
  }
  return out;
}

const AREAS = [
  { prefix: `hr${path.sep}`, guard: /^(const \w+ = )?await requireHr\(\)/, name: "requireHr()" },
  { prefix: `me${path.sep}`, guard: /^(const \w+ = )?await requireEmployee\(\)/, name: "requireEmployee()" },
];
const PUBLIC_ACTIONS: Record<string, string[]> = {
  [path.join("(auth)", "actions.ts")]: ["signInAction", "setPasswordAction", "signOutAction"],
};

const all = files(appDir).filter((f) => /\.(ts|tsx)$/.test(f));
const rel = (f: string) => path.relative(appDir, f);
const entryPoints = all.filter(
  (f) => /^\s*(\/\/.*\n)*\s*["']use server["']/.test(readFileSync(f, "utf8")) || /[\\/]route\.ts$/.test(f),
);

describe("access guard", () => {
  it("finds HR and employee actions and the HR export route", () => {
    const names = entryPoints.map(rel);
    expect(names.some((n) => n.startsWith(`hr${path.sep}`))).toBe(true);
    expect(names.some((n) => n.startsWith(`me${path.sep}`))).toBe(true);
    expect(names.some((n) => n.endsWith("route.ts"))).toBe(true);
  });

  for (const file of entryPoints) {
    const r = rel(file);
    const fns = exportedAsyncFunctions(readFileSync(file, "utf8"));
    const area = AREAS.find((a) => r.startsWith(a.prefix));
    if (PUBLIC_ACTIONS[r]) {
      it(`${r} exports only the known public actions`, () => {
        expect(fns.map((f) => f.name).sort()).toEqual([...PUBLIC_ACTIONS[r]].sort());
      });
      continue;
    }
    if (!area) {
      it(`${r} is in a known area`, () => {
        expect.fail(`${r} is a server action or route outside src/app/hr and src/app/me; add a guard rule for it`);
      });
      continue;
    }
    it(`${r} has exported functions`, () => expect(fns.length).toBeGreaterThan(0));
    for (const fn of fns) {
      it(`${r} › ${fn.name} calls ${area.name} first`, () => {
        const firstStatement = fn.body.trim().split(/;\s*\n/)[0];
        expect(firstStatement).toMatch(area.guard);
      });
    }
  }

  it("every page that reads the database calls the matching guard", () => {
    const pages = all.filter((f) => /\.tsx$/.test(f) && /getDb\(\)/.test(readFileSync(f, "utf8")));
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      const r = rel(page);
      const src = readFileSync(page, "utf8");
      if (r.startsWith(`(auth)${path.sep}`)) continue; // sign-in pages: public by design
      const area = AREAS.find((a) => r.startsWith(a.prefix));
      expect(area, `${r} reads the database outside a guarded area`).toBeDefined();
      const guard = area!.name.replace("()", "");
      expect(src.includes(`await ${guard}()`), `${r} reads the database without ${area!.name}`).toBe(true);
    }
  });

  it("the guard is the real session check, not the old stand-in", () => {
    const auth = readFileSync(path.resolve(appDir, "../lib/auth.ts"), "utf8");
    expect(auth).toContain("getSessionUser");
    expect(auth).not.toMatch(/findFirst\(\{\s*where:\s*\{\s*role:\s*"HR"/);
  });
});
