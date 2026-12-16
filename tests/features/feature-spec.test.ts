// Acceptance spec for the v1 features that are NOT built yet (every case is `todo`).
// As each feature is built, turn its todos into real tests against the code in src/ and delete them here.
// Built so far: HR employee tracker, checklist templates, sign-in, and the employee portal (own
// checklist, guides in EN/JA). Tests: tests/db/*.test.ts, tests/lib/access-guard.test.ts,
// tests/e2e/hr-tracker.e2e.mjs.
import { describe, it } from "vitest";

describe("Auth & roles (remaining)", () => {
  it.todo("Employee cannot read another employee's conversations (when chat exists)");
});

describe("Guides (remaining)", () => {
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
