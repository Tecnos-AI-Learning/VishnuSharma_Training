// Acceptance spec for the v1 features that are NOT built yet (every case is `todo`).
// As each feature is built, turn its todos into real tests against the code in src/ and delete them here.
// Built so far: HR employee tracker, checklist templates, sign-in, the employee portal (own
// checklist, guides in EN/JA), the assistant chat with escalation records, and HR document upload
// (PDF/DOCX/MD/TXT, searched by the chat).
// Tests: tests/db/*.test.ts, tests/lib/*.test.ts, tests/e2e/hr-tracker.e2e.mjs, tests/setup/chat-live.test.ts.
import { describe, it } from "vitest";

describe("Guides (remaining)", () => {
  it.todo("HR can edit an article and mark it reviewed");
  it.todo("hires can search the guides by keyword (the search exists for the assistant: src/lib/knowledge/search.ts)");
});

describe("Document retrieval (remaining)", () => {
  // Upload, extraction, chunking and search of documents: tests/db/documents.test.ts, tests/lib/documents-extract.test.ts, e2e.
  it.todo("an English question finds a Japanese-only document, and vice versa (cross-language search)");
});

describe("AI chat (remaining)", () => {
  // Built and tested in tests/db/chat.test.ts, tests/db/documents.test.ts, tests/lib/search.test.ts, the e2e run and the live test.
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
