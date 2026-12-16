// End-to-end smoke test: starts the production build on 127.0.0.1:3100 against a throwaway copy of
// prisma/dev.db (dev.db itself is never changed), runs tests/e2e/hr-tracker.e2e.mjs, then stops the server.
// Run with `npm run test:e2e` (which builds first). Needs a seeded dev.db (`npm run db:seed`).
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3100;
const BASE = `http://127.0.0.1:${PORT}`;
const devDb = path.join(root, "prisma/dev.db");
const e2eDb = path.join(root, "prisma/e2e.db");

if (!existsSync(devDb)) {
  console.error("prisma/dev.db not found. Run `npm run db:migrate` and `npm run db:seed` first.");
  process.exit(1);
}
const removeDb = () => ["", "-journal", "-wal", "-shm"].forEach((s) => rmSync(e2eDb + s, { force: true }));
removeDb();
copyFileSync(devDb, e2eDb);

// Start every run signed out, with no uploaded documents and no chats or questions for HR,
// whatever was done in dev.db.
const sqlite = new Database(e2eDb);
sqlite.exec(
  'UPDATE "User" SET "passwordHash" = NULL; DELETE FROM "Session"; DELETE FROM "SetupToken"; ' +
    'DELETE FROM "Chunk" WHERE "documentId" IS NOT NULL; DELETE FROM "Document"; ' +
    'DELETE FROM "Escalation"; DELETE FROM "Message"; DELETE FROM "Conversation";',
);
sqlite.close();

// The HR sign-in link, made the same way a person would: `npm run auth:link -- hr@example.com`.
const linkRun = spawnSync(process.execPath, [path.join(root, "node_modules/tsx/dist/cli.mjs"), "scripts/auth-link.ts", "hr@example.com"], {
  cwd: root,
  env: { ...process.env, DATABASE_URL: "file:./prisma/e2e.db", APP_URL: BASE },
  encoding: "utf8",
});
const hrLink = linkRun.stdout.match(/https?:\/\/\S+\/welcome\/\S+/)?.[0];
if (!hrLink) {
  console.error(`Could not create the HR sign-in link:\n${linkRun.stdout}\n${linkRun.stderr}`);
  removeDb();
  process.exit(1);
}

const server = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(PORT)], {
  cwd: root,
  env: {
    ...process.env,
    DATABASE_URL: "file:./prisma/e2e.db",
    // The assistant uses a stand-in for the `claude` CLI, so the e2e run costs no Claude usage.
    // `npm run test:live` covers the real CLI.
    CLAUDE_BIN: path.join(root, "tests/helpers/fake-claude.mjs"),
    FAKE_CLAUDE_SCENARIO: "assistant",
  },
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));

function stopServer() {
  if (server.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  else server.kill("SIGTERM");
}

let code = 1;
try {
  const deadline = Date.now() + 30_000;
  for (;;) {
    try {
      await fetch(`${BASE}/hr`, { redirect: "manual" });
      break;
    } catch {
      if (Date.now() > deadline || server.exitCode !== null) throw new Error(`Server did not start:\n${serverLog}`);
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  // Not spawnSync: blocking here would stop us reading the server's output, its pipe would fill up,
  // and the server would freeze mid-request.
  code = await new Promise((resolve) => {
    const run = spawn(process.execPath, [path.join(root, "tests/e2e/hr-tracker.e2e.mjs")], {
      stdio: "inherit",
      env: { ...process.env, BASE, E2E_HR_LINK: hrLink },
    });
    run.on("close", (status) => resolve(status ?? 1));
  });
  if (code !== 0 && process.env.E2E_DEBUG) console.error(`--- server log ---\n${serverLog.slice(-4000)}`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
} finally {
  stopServer();
  await new Promise((r) => setTimeout(r, 500));
  removeDb();
}
process.exit(code);
