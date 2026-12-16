// Stand-in for the `claude` CLI in unit tests (selected with CLAUDE_BIN). It records what it received
// to FAKE_CLAUDE_RECORD (a JSON file) and behaves according to FAKE_CLAUDE_SCENARIO.
import { appendFileSync, writeFileSync } from "node:fs";

const scenario = process.env.FAKE_CLAUDE_SCENARIO ?? "ok";
let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (stdin += d));
process.stdin.on("end", async () => {
  if (process.env.FAKE_CLAUDE_RECORD) {
    writeFileSync(
      process.env.FAKE_CLAUDE_RECORD,
      JSON.stringify({ argv: process.argv.slice(2), stdin, cwd: process.cwd(), env: { ...process.env } }),
    );
  }
  if (process.env.FAKE_CLAUDE_LOG) appendFileSync(process.env.FAKE_CLAUDE_LOG, `start ${Date.now()}\n`);

  const result = (extra) =>
    JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "ok", session_id: "fake-session", ...extra });

  switch (scenario) {
    case "ok":
      process.stdout.write(result({ result: `echo:${stdin.length}` }));
      break;
    case "structured":
      process.stdout.write(result({ result: '{"answer":"hi"}', structured_output: { answer: "hi" } }));
      break;
    case "is_error":
      process.stdout.write(result({ subtype: "error_during_execution", is_error: true, result: "Something broke" }));
      process.exitCode = 1;
      break;
    case "not_logged_in":
      process.stdout.write(result({ is_error: true, result: "Not logged in · Please run /login", api_error_status: null }));
      process.exitCode = 1;
      break;
    case "http_401":
      process.stdout.write(result({ is_error: true, result: "API Error", api_error_status: 401 }));
      process.exitCode = 1;
      break;
    case "usage_limit":
      process.stdout.write(result({ is_error: true, result: "Claude usage limit reached", api_error_status: 429 }));
      process.exitCode = 1;
      break;
    case "crash":
      process.stderr.write("fatal: something went wrong");
      process.exitCode = 2;
      break;
    case "garbage":
      process.stdout.write("this is not json");
      break;
    case "sleep":
      await new Promise((r) => setTimeout(r, 10_000));
      process.stdout.write(result({}));
      break;
    case "slow":
      await new Promise((r) => setTimeout(r, 300));
      process.stdout.write(result({}));
      if (process.env.FAKE_CLAUDE_LOG) appendFileSync(process.env.FAKE_CLAUDE_LOG, `end ${Date.now()}\n`);
      break;
    default:
      process.stderr.write(`unknown scenario ${scenario}`);
      process.exitCode = 3;
  }
});
