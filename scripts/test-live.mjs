// Runs the live Claude Code CLI tests with RUN_LIVE_CLAUDE=1 set (works on Windows, macOS and Linux).
// They use the logged-in `claude` CLI (claude.ai account), never an API key.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// vitest's CLI entry (its "bin"); not reachable via require.resolve because of its "exports" map.
const vitest = fileURLToPath(new URL("../node_modules/vitest/vitest.mjs", import.meta.url));

const files = ["tests/setup/claude-cli-live.test.ts", "tests/setup/chat-live.test.ts"];
const result = spawnSync(process.execPath, [vitest, "run", ...files, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, RUN_LIVE_CLAUDE: "1" },
});
process.exit(result.status ?? 1);
