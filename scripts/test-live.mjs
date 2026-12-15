// Runs the live Claude API tests with RUN_LIVE_CLAUDE=1 set (works on Windows, macOS and Linux).
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// vitest's CLI entry (its "bin"); not reachable via require.resolve because of its "exports" map.
const vitest = fileURLToPath(new URL("../node_modules/vitest/vitest.mjs", import.meta.url));

const result = spawnSync(process.execPath, [vitest, "run", "tests/setup/claude-live.test.ts", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, RUN_LIVE_CLAUDE: "1" },
});
process.exit(result.status ?? 1);
