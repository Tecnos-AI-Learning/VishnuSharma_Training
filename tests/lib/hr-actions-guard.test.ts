// Every HR server action and route handler must call requireHr() before doing anything, because they
// can be reached by direct requests. Every HR page component that reads the database must too.
// This static check catches a forgotten guard; the login step will rely on it.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const hrDir = path.resolve(import.meta.dirname, "../../src/app/hr");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}

/** Returns each `export async function NAME(...) { BODY }` with its body (brace-matched). */
function exportedAsyncFunctions(source: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  const re = /export\s+async\s+function\s+(\w+)\s*\(/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    let i = source.indexOf("{", source.indexOf(")", m.index));
    // Skip a return-type annotation like ): Promise<{ a: b }> by finding the "{" that follows ") ... {" at depth 0 of <>.
    const sig = source.slice(m.index, i);
    if ((sig.match(/</g) ?? []).length > (sig.match(/>/g) ?? []).length) i = source.indexOf("{", source.indexOf(">", i));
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

const all = files(hrDir).filter((f) => /\.(ts|tsx)$/.test(f));
const serverActionFiles = all.filter((f) => /^\s*["']use server["']/.test(readFileSync(f, "utf8")));
const routeFiles = all.filter((f) => /[\\/]route\.ts$/.test(f));
const rel = (f: string) => path.relative(hrDir, f);

describe("HR access guard", () => {
  it("finds the HR server actions and route handlers", () => {
    expect(serverActionFiles.length).toBeGreaterThan(0);
    expect(routeFiles.length).toBeGreaterThan(0);
  });

  for (const file of [...serverActionFiles, ...routeFiles]) {
    const fns = exportedAsyncFunctions(readFileSync(file, "utf8"));
    for (const fn of fns) {
      it(`${rel(file)} › ${fn.name} calls requireHr() first`, () => {
        const firstStatement = fn.body.trim().split(/;\s*\n/)[0];
        expect(firstStatement).toMatch(/^await requireHr\(\)/);
      });
    }
  }

  it("every HR page that reads the database calls requireHr()", () => {
    const pages = all.filter((f) => /\.tsx$/.test(f) && /getDb\(\)/.test(readFileSync(f, "utf8")));
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      const src = readFileSync(page, "utf8");
      const dbCalls = (src.match(/getDb\(\)/g) ?? []).length;
      const guards = (src.match(/await requireHr\(\)/g) ?? []).length;
      expect(guards, `${rel(page)} reads the database without requireHr()`).toBeGreaterThanOrEqual(Math.min(1, dbCalls));
    }
  });
});
