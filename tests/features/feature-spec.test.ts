// Acceptance spec for the v1 features that are NOT built yet (every case is `todo`).
// As each feature is built, turn its todos into real tests against the code in src/ and delete them here.
// Built so far: HR employee tracker, checklist templates, sign-in, the employee portal (own
// checklist, guides in EN/JA) and the assistant chat over the guides, with escalation records.
// Tests: tests/db/*.test.ts, tests/lib/*.test.ts, tests/e2e/hr-tracker.e2e.mjs, tests/setup/chat-live.test.ts.
import { describe, it } from "vitest";

describe("Guides (remaining)", () => {
  it.todo("HR can edit an article and mark it reviewed");
  it.todo("hires can search the guides by keyword (the search exists for the assistant: src/lib/knowledge/search.ts)");
});

describe("Document upload & retrieval", () => {
  it.todo("HR uploads PDF, DOCX and MD; text is extracted and stored");
  it.todo("rejects unsupported file types and files over the size limit");
  it.todo("splits text into overlapping chunks under the size limit");
  it.todo("keyword search (FTS5) returns the chunk containing the answer in the top k");
  it.todo("search works for Japanese queries");
  it.todo("deleting a document removes its chunks from search");
});

describe("AI chat (remaining)", () => {
  // Built and tested in tests/db/chat.test.ts, tests/lib/search.test.ts, the e2e run and the live test.
  it.todo("answers from uploaded company documents as well as the guides (after document upload)");
  it.todo("says it doesn't know instead of inventing an answer when no source matches (live check)");
  it.todo("askAction shows the right message for each ClaudeError (not installed, not logged in, usage limit, timeout, bad output)");
});

describe("Escalation to HR (remaining)", () => {
  // Escalations are created and listed on the HR hire page (tests/db/chat.test.ts, e2e).
  it.todo("an HR inbox lists open escalations across all hires");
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
