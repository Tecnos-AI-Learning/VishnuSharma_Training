// End-to-end smoke test: starts the production build on 127.0.0.1:3100 against a throwaway copy of
// prisma/dev.db (dev.db itself is never changed), runs tests/e2e/hr-tracker.e2e.mjs, then stops the server.
// Run with `npm run test:e2e` (which builds first). Needs a seeded dev.db (`npm run db:seed`).
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

const server = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(PORT)], {
  cwd: root,
  env: { ...process.env, DATABASE_URL: "file:./prisma/e2e.db" },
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
  const run = spawnSync(process.execPath, [path.join(root, "tests/e2e/hr-tracker.e2e.mjs")], {
    stdio: "inherit",
    env: { ...process.env, BASE },
  });
  code = run.status ?? 1;
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
} finally {
  stopServer();
  await new Promise((r) => setTimeout(r, 500));
  removeDb();
}
process.exit(code);
