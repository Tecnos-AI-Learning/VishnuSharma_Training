# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

An HR-facing platform for onboarding international employees in Japan. HR tracks each new hire's onboarding checklist, and hires get an AI assistant (Claude) that answers questions about company procedures, Japanese admin procedures (resident registration, My Number, insurance, pension, bank, etc.), workplace culture and daily life, in English or Japanese.

**Current state:** built so far: the database (schema, migrations, starter content, demo data), the checklist rules (`src/lib/checklist.ts`), the Claude CLI wrapper, and the **HR employee tracker** (`/hr/employees`: list with search, status and overdue filters, CSV export, add/edit hire with automatic checklist creation and re-sync, archive, task status buttons), and **checklist templates** (`/hr/templates`: add, edit, reorder with ↑/↓, activate and deactivate; `src/lib/templates.ts`). Template changes affect new hires; existing tasks are copies. A template's `key` is generated from its English title and never changes. The seed creates templates only and never overwrites them, so HR edits survive `db:seed`.

Also built: **sign-in** and the **employee portal** (`/me`). The portal shows the hire's own checklist, where they can start, finish and reopen their tasks (only HR can skip), and the guides (`/me/guides`) in English or Japanese, with a language switch. The portal's interface text is in `src/lib/portal-text.ts`; the app-wide EN/JA step will move it to next-intl.

The **assistant chat** (`/me/chat`, `src/lib/chat.ts`) works like this:
1. Search the guides for the question plus the previous question (`src/lib/knowledge/search.ts`). The search is in memory: guides are split at their `##` headings and ranked with BM25. English is matched on words, ignoring accents; Japanese on overlapping 2-character pieces, with pieces that are mostly hiragana counting less.
2. Send the top 6 sections as [S1]..[S6] sources, with the hire's details and the last 6 messages, through `runClaude` (the `claude -p` CLI).
3. Keep only the quotes that `verifyQuotes` finds in their source.
4. Store the question and answer in one transaction, plus an `Escalation` when Claude asks to hand over to HR.

**Company documents** (`/hr/documents`, `src/lib/documents/`):
- HR uploads PDF, Word (.docx), Markdown or text files up to 10 MB. `extract.ts` reads the text on this PC (pdf-parse, mammoth; UTF-8 with a Shift_JIS fallback). It refuses scanned PDFs (no text), old `.doc` files, wrong types and damaged files, each with a message telling HR what to do instead.
- Only the extracted text is stored (`Document.text`); the original file is not kept. `store.ts` splits the text with `splitSections` into `Chunk` rows, and `getKnowledgeIndex` adds those to the guide sections. Replacing a document swaps its chunks in one transaction, and deleting it cascades, so the chat sees changes immediately (the index cache key includes document count and latest `updatedAt`).
- Japanese line breaks are rejoined only for PDFs, where they come from the page layout. Elsewhere they're the author's, and rejoining them would merge Markdown headings into the text.
- `looksGarbled` flags text with replacement or private-use characters, or mostly symbols; the page then shows "Check the text". The document page previews every section, so HR can see what the assistant will read.
- Document sources go to Claude as `Company document: <title>`, and the system prompt tells it to prefer them over the guides. Citations then carry `documentId` instead of `slug`; hires see the quote and the document's title, never a link to the file.
- Search is per language: a document only matches questions in its own language. Cross-language search is a todo in the feature spec.
- `next.config.ts` raises the server-action body limit and the proxy's `proxyClientMaxBodySize` to 11 MB, and keeps pdf-parse and mammoth out of the bundle (`serverExternalPackages`).

**HR team and per-person questions** (`/hr/team`, `src/lib/hr-team.ts`). There is no shared HR list:
- Every hire has a required HR contact (`Employee.hrContactId`, chosen on the hire form; `createEmployee`/`updateEmployee` throw `UnknownHrContactError` unless it's an HR user). The demo hires' contact is hr@example.com.
- Every question has one assignee (`Escalation.assigneeId`). The assistant's hand-overs and "Send this answer to HR" go to the hire's contact (`hrForHire`, which falls back to the longest-standing HR user if the contact is missing). A message the hire writes to HR goes to the person they pick in the composer (form field `hrId`, validated as an HR user, else their contact). The picker starts on whoever the conversation was last sent to (`getConversation().hrId`).
- An open question is per person: writing again to the same person joins it, writing to someone else opens one for them.
- Every inbox function takes the signed-in HR user's id; someone else's question looks like a missing one (list, count, detail, reply, close/reopen). The hire's page in the tracker shows only your own questions. `forwardEscalation` hands a question to a colleague and reopens it.
- `/hr/team` lists HR users (active hires, open questions), adds colleagues (email unique across all users), and makes one-time sign-in links only for colleagues without a password (a link resets the password, so it can't be used to take over a colleague's account).
- The migration `hr_assignment` backfilled existing hires with the first HR user and existing questions with their hire's contact.

**HR inbox** (`/hr/inbox`, "Questions for you", `src/lib/inbox.ts`):
- Lists the signed-in HR user's own questions: Open (oldest first), Closed or All. The HR nav shows their open count.
- The detail page shows Claude's summary and the whole conversation. HR replies with "Send and close" or "Send and keep open", or closes and reopens without replying.
- A reply is a `Message` with role `HR` and `authorId` (the HR user), added to the hire's conversation; the escalation's `hrReply` holds the latest one.
- The hire sees replies in the chat with the HR person's name. The chat sidebar and `/me` flag conversations whose latest message is from HR (no read tracking).
- HR replies go into the conversation history sent to Claude, labelled "HR (a person)", and the system prompt tells Claude not to contradict them.
- Hires can also write to HR themselves (`sendToHr`, `sendAnswerToHr` in `src/lib/chat.ts`):
  - The composer has a "Send to: Assistant / HR" switch (form field `to`) and, for HR, a picker of HR people (`hrId`). A message to HR is stored with `Message.sentToHr` and never sent to Claude. It opens an escalation with reason `requested`, or `follow_up` if HR has replied in that conversation before, unless one is already open there. In that case HR sees "New message" in the inbox instead.
  - "Not enough? Send this to HR" under an assistant answer creates a `requested` escalation with the answer's timestamp, so the "passed to HR" note appears under it. Repeat clicks do nothing.
  - `defaultRecipient`: the switch starts on HR when the conversation's latest message is from HR or is the hire's own message to HR.

Other chat rules:
- Escalations get the same timestamp as their answer, which is how the chat places the "passed to HR" note.
- Each hire can ask 30 questions an hour (in memory).
- Failures save nothing and show the hire a plain message; the details go to the server log.
- The e2e run points `CLAUDE_BIN` at `tests/helpers/fake-claude.mjs` (scenario `assistant`). `npm run test:live` exercises the real chat (`tests/setup/chat-live.test.ts`).

How features are built:
- Data logic lives in `src/lib/*.ts` (employees, templates, portal, sessions). Every function takes `db` as a parameter, so `tests/db/*.test.ts` run it against a throwaway DB (`tests/helpers/test-db.ts`).
- Pages and server actions in `src/app/` are thin wrappers around it.
- Pages that read data put the reading component inside `<Suspense>`. Cache Components makes that mandatory for cookies, params and the database.

Sign-in:
- **Sessions:** a random token in the httpOnly `oa_session` cookie. Only its SHA-256 hash is stored, in the `Session` table, valid 14 days.
- **Passwords:** scrypt (`src/lib/passwords.ts`).
- **No default passwords.** HR creates one-time sign-in links for hires on the hire's page (`SetupToken`, 7 days, single use; a new link cancels older ones). HR's own first link comes from `npm run auth:link -- hr@example.com`.
- **Archived hires** can't sign in, and their existing sessions stop working immediately.
- **Failed sign-ins** are limited per email in memory (5 per 15 minutes).

Access rules:
- `src/proxy.ts` only redirects requests without a session cookie to `/login`. The real check is in each page and action:
  - `await requireHr()` (or `const user = await requireHr()`) first in every HR action, route handler and data-reading page.
  - `await requireEmployee()` first in every `/me` action and page.
  - Both live in `src/lib/auth.ts` and redirect to `/login`, or to the user's own home if they have the wrong role.
  - `tests/lib/access-guard.test.ts` fails if any server action or route in `src/app` lacks its guard. The public sign-in actions in `src/app/(auth)/actions.ts` are listed there explicitly.
- Employee data functions take the `employeeId` from `requireEmployee()`, never from the request. Another hire's task looks the same as a missing one.
- A redirect from inside `<Suspense>` arrives as a `<meta http-equiv="refresh">` with HTTP 200, not a 307. The e2e checks test for that.
- The app is bound to 127.0.0.1, and cookies are not `Secure`: it is served over plain http locally.

The remaining v1 features are `it.todo` entries in `tests/features/feature-spec.test.ts`. That file is the source of truth for what v1 must do: turn its todos into real tests as each feature is built.

## Commands

```powershell
npm run dev          # dev server on http://127.0.0.1:3000 (bound to this PC only)
npm run auth:link -- hr@example.com   # print a one-time link to set that account's password (HR's first sign-in)
npm run test:e2e     # builds, starts the app on 127.0.0.1:3100 against a copy of dev.db (passwords cleared), signs in, submits real forms, stops it
npm run build        # production build (also typechecks)
npm run typecheck    # generates the route types (next typegen), then tsc --noEmit
npm run lint         # eslint
npm test             # vitest run: all tests; live Claude tests are skipped
npm run test:live    # live tests against the real logged-in `claude` CLI (uses the Team account's Claude usage)

npx vitest run tests/setup/document-parsing.test.ts   # one file
npx vitest run -t "keeps Japanese text intact"        # one test by name

npm run db:migrate   # after editing prisma/schema.prisma: creates + applies a migration
npm run db:seed      # load starter content and demo data (idempotent)
npm run db:reset     # wipe prisma/dev.db, re-apply migrations, re-seed
npm run db:studio    # browse the database in a web UI
```

First-time setup: copy `.env.example` to `.env` (DATABASE_URL, read by both the Prisma CLI and the app), then `npm install` (its `postinstall` runs `prisma generate`), then `npm run db:reset`, then `npm run auth:link -- hr@example.com` and open the printed link to set the HR password.

Windows / PowerShell environment. Node and Git were installed via winget, so a shell opened before the install may not have them on PATH. Minimum Node is 20.15 (`engines`): the test helpers use `zlib.crc32`, and `vitest.config.mts` uses `import.meta.dirname`.

## Stack and versions to respect

- **Next.js 16 (App Router, Turbopack)** with `cacheComponents` and `partialPrefetching` enabled in `next.config.ts`. It differs from older Next.js: read `node_modules/next/dist/docs/` before writing Next code (see AGENTS.md).
- **Prisma 7.10.1 + SQLite**. Keep `prisma`, `@prisma/client` and `@prisma/adapter-better-sqlite3` on the same version; a test enforces the first two. npm once pulled a Prisma 8 RC, and the CLI advertises 8.0.0-rc as an update, so pin explicitly. `npm audit` flags `effect` (a dev-only dependency of the Prisma CLI); it's a known, accepted issue. Prisma 7 specifics:
  - The CLI config file is `prisma7.config.ts` (this version's default name). It holds the datasource URL and the seed command (`tsx prisma/seed.ts`).
  - The client is generated into `src/generated/prisma/` (gitignored). Import it from `@/generated/prisma/client`, and enums from `@/generated/prisma/enums`, never from `@prisma/client`.
  - The client needs a driver adapter: always get one from `createPrismaClient()` / `getDb()` in `src/lib/db.ts`.
  - `prisma init` installs AI "skills" into `.claude/skills`, `.agents/` and `.windsurf/`. They were removed on purpose; don't re-run init.
- **zod v4** (`z.email()`, `z.iso.date()`, not the v3 `z.string().email()` style).
- **pdf-parse v2**: class API `new PDFParse({ data }).getText()`, then `destroy()`. Not the v1 `pdf(buffer)` function.
- **mammoth** for DOCX text, **next-intl** for EN/JA UI.
- Path alias `@/*` → `src/*` (tsconfig and vitest config).

## Tests

- `tests/setup/`: environment and library checks. `claude-cli-live.test.ts` is gated by `RUN_LIVE_CLAUDE=1`, which `scripts/test-live.mjs` sets cross-platform.
- `tests/lib/claude-cli.test.ts` never runs the real CLI: it points `CLAUDE_BIN` at `tests/helpers/fake-claude.mjs`, which records argv/stdin/env and plays a scenario chosen by `FAKE_CLAUDE_SCENARIO`. Add a scenario there for any new CLI behaviour.
- `tests/helpers/fixtures.ts`: `makePdf()` / `makeDocx()` build real PDF/DOCX buffers in memory (a hand-written STORE-only zip), so no binary fixtures are committed.
- `tests/lib/`: unit tests for the pure logic in `src/lib/`.
- `tests/db/seed.test.ts`: runs `prisma migrate deploy` plus the real seed against a throwaway `prisma/test-<pid>.db`, then checks content rules. For example, every `ADMIN_PROCEDURE` article needs `## Steps` / `## What to bring` / `## Useful Japanese` in English and `## 手順` / `## 必要なもの` in Japanese. New DB-backed tests should follow this pattern, not touch `dev.db`.
- `tests/features/`: the v1 acceptance spec (todos).

## Data model essentials (`prisma/schema.prisma`)

- **Dates are calendar days stored as midnight UTC.** Use `src/lib/dates.ts` (`parseDateOnly`, `addDays`, `formatDateOnly`). "Today" for deadlines is `todayInJapan()`, not `new Date()`.
- **Templates are copied into Tasks** when a hire's checklist is built (`buildTasks`). Tasks keep their own title/description/category, so template edits never change existing tasks; `Task.templateId` is set to null if the template is deleted. `@@unique([employeeId, templateId])` prevents duplicate tasks.
- Due date = start date, or move-in date for `offsetFrom: MOVE_IN_DATE` (falling back to start date), + `offsetDays`. `requiresDependents` templates only apply to hires with `hasDependents`.
- Task status changes go through `applyStatusChange` (it sets and clears `completedAt`). SKIPPED tasks are excluded from `progressPercent` and are never overdue.
- Articles have `titleEn/bodyEn` and `titleJa/bodyJa` (Markdown), and `reviewed` (starts false; content needs HR/legal review). `Chunk` rows (from a Document or an Article) are what retrieval will search; FTS5 isn't set up yet. FTS5 virtual tables are unknown to Prisma, so plan how they coexist with `migrate dev` drift detection before adding them.
- Deleting an Employee cascades to their tasks, conversations, messages and escalations.
- Starter content lives in `prisma/seed-data/` (articles, templates, fictional demo hires) and is upserted by slug/key/email. Re-seeding never overwrites a hire's task progress.

## Planned architecture (v1)

Decisions already made; follow them unless the user changes them:

- **Two roles:** `HR` (tracker, checklist templates, knowledge base, escalation inbox, analytics) and `EMPLOYEE` (own checklist, guides, chat). Route groups `src/app/(hr)/` and `src/app/(employee)/`.
- **Checklist generation:** when a hire is created, tasks are created from `ChecklistTemplate`s with due date = start date + offset in days. Templates can be conditional (e.g. dependents). Tasks are copied, so editing a template doesn't change existing hires' tasks.
- **Knowledge:** curated Japan articles (seeded, EN/JA) plus HR-uploaded documents, chunked and searched with the in-memory BM25 index in `src/lib/knowledge/search.ts`. FTS5 was the original plan; the in-memory index is enough at this size. No embeddings in v1.
- **AI runs through the Claude Code CLI, never the Anthropic API.** This is an organisation rule: no `@anthropic-ai/sdk`, no `ANTHROPIC_API_KEY`, no Console account. The app is local-only and uses the machine's logged-in `claude` (claude.ai Team account). Every AI call goes through `runClaude()` in `src/lib/ai/claude-cli.ts`, which:
  - runs `claude -p --output-format json --tools "" --safe-mode --no-session-persistence` with `--system-prompt`, optional `--json-schema`, model and effort;
  - sends the prompt on **stdin** (it's too long for Windows command lines);
  - runs from an empty temp dir and strips `ANTHROPIC_API_KEY` / `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_PROFILE` from the child's env;
  - limits concurrency, times calls out, and throws typed `ClaudeError` subclasses.

  Keep tools off: chat text comes from employees and must never be able to run commands or read files. `--bare` can't be used, because it ignores the OAuth login. When testing `claude` flags by hand, use Node rather than PowerShell 5.1, which strips the inner quotes from JSON arguments.
- **Chat is one CLI call per turn, not an agent:** retrieve the top-k chunks, build the prompt with `buildUserPrompt()` (`src/lib/ai/assistant-prompt.ts`, with sources numbered `[S1]..[Sn]`), and call with `answerJsonSchema`. Validate the result with `parseAnswer()` (zod), and show only quotes that pass `verifyQuotes()`; the CLI has no citations API, so this check is what keeps citations honest. `escalate.needed` in the answer creates an HR Escalation. There's no token streaming in v1.
- Build order: Prisma schema + seed → HR tracker & templates → employee checklist → KB + uploads/FTS → chat + citations + escalation → HR inbox & analytics → EN/JA localisation.
