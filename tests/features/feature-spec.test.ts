// Acceptance spec for the v1 features that are NOT built yet (every case is `todo`).
// As each feature is built, turn its todos into real tests against the code in src/ and delete them here.
// Built so far: HR employee tracker and checklist templates (tests/db/employees.test.ts,
// tests/db/templates.test.ts, tests/e2e/hr-tracker.e2e.mjs).
import { describe, it } from "vitest";

describe("Auth & roles", () => {
  it.todo("HR user can sign in and reach the HR pages (replace the body of requireHr() in src/lib/auth.ts)");
  it.todo("Employee user can sign in and reach only their own checklist and chat");
  it.todo("Employee cannot open /hr routes or call HR server actions (redirect or 403)");
  it.todo("Employee cannot read another employee's tasks or conversations");
});

describe("Checklist tasks (employee UI)", () => {
  // HR template management is built: tests/db/templates.test.ts and the e2e checks.
  it.todo("hire can change their own task's status (HR already can: changeTaskStatusAction)");
});

describe("Guides (UI)", () => {
  // Content is covered by tests/db/seed.test.ts.
  it.todo("hire can browse procedure, culture and daily-life articles in their language");
  it.todo("a task shows a link to its guide article");
  it.todo("unreviewed articles show a 'not yet checked by HR' notice");
  it.todo("HR can edit an article and mark it reviewed");
  it.todo("articles are searchable by keyword");
});

describe("Document upload & retrieval", () => {
  it.todo("HR uploads PDF, DOCX and MD; text is extracted and stored");
  it.todo("rejects unsupported file types and files over the size limit");
  it.todo("splits text into overlapping chunks under the size limit");
  it.todo("keyword search (FTS5) returns the chunk containing the answer in the top k");
  it.todo("search works for Japanese queries");
  it.todo("deleting a document removes its chunks from search");
});

describe("AI chat (via runClaude + answerJsonSchema; CLI wrapper covered by tests/lib/claude-cli.test.ts)", () => {
  it.todo("shows a 'thinking…' state while waiting, then the answer (no token streaming in v1)");
  it.todo("puts retrieved chunks in the prompt as [S1]..[Sn] sources via buildUserPrompt");
  it.todo("shows only quotes that pass verifyQuotes, linked to their document or article");
  it.todo("includes the hire's location, start date and open checklist tasks in the prompt");
  it.todo("says it doesn't know instead of inventing an answer when no source matches");
  it.todo("shows a friendly message for each ClaudeError (not installed, not logged in, usage limit, timeout, bad output)");
  it.todo("saves every conversation turn, with verified citations as JSON");
});

describe("Escalation to HR", () => {
  it.todo("an answer with escalate.needed (visa, pay, harassment, medical, not_in_sources) creates an Escalation");
  it.todo("an escalation creates a ticket in the HR inbox with reason and summary");
  it.todo("HR reply appears in the hire's chat");
  it.todo("HR can close a ticket");
});

describe("Analytics", () => {
  it.todo("lists the most frequent questions");
  it.todo("lists unanswered / escalated questions as knowledge-base gaps");
});

describe("Localisation", () => {
  it.todo("UI switches between English and Japanese");
  it.todo("every English message key has a Japanese translation");
});
