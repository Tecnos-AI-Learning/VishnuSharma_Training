# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

An HR-facing platform for onboarding international employees in Japan. HR tracks each new hire's onboarding checklist, and hires get an AI assistant (Claude) that answers questions about company procedures, Japanese admin procedures (resident registration, My Number, insurance, pension, bank, etc.), workplace culture and daily life, in English or Japanese.

**Current state:** the database (schema, migrations, starter content, demo data) and the checklist rules (`src/lib/checklist.ts`) are built. There is no UI yet: `src/app/` is still the create-next-app starter. The remaining v1 features are `it.todo` entries in `tests/features/feature-spec.test.ts`. That file is the source of truth for what v1 must do: turn its todos into real tests as each feature is built.

## Commands

```powershell
npm run dev          # dev server on http://localhost:3000
npm run build        # production build (also typechecks)
npm run typecheck    # tsc --noEmit
npm run lint         # eslint
npm test             # vitest run: all tests; live Claude tests are skipped
npm run test:live    # live Claude API tests only (needs ANTHROPIC_API_KEY; costs money)

npx vitest run tests/setup/document-parsing.test.ts   # one file
npx vitest run -t "keeps Japanese text intact"        # one test by name

npm run db:migrate   # after editing prisma/schema.prisma: creates + applies a migration
npm run db:seed      # load starter content and demo data (idempotent)
npm run db:reset     # wipe prisma/dev.db, re-apply migrations, re-seed
npm run db:studio    # browse the database in a web UI
```

First-time setup: copy `.env.example` to `.env` (DATABASE_URL, read by both the Prisma CLI and the app), then `npm install` (its `postinstall` runs `prisma generate`), then `npm run db:reset`.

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

- `tests/setup/`: environment and library checks that run now. `claude-live.test.ts` is gated by `RUN_LIVE_CLAUDE=1`, which `scripts/test-live.mjs` sets cross-platform. Without credentials these tests fail with `CredentialsError` before any API call.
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
- **Knowledge:** curated Japan articles (seeded, EN/JA) plus HR-uploaded PDF/DOCX/MD documents. These are chunked and indexed with **SQLite FTS5** keyword search. No embeddings in v1.
- **AI chat is a single-call workflow, not an agent:** for each turn, retrieve the top-k chunks, then make one streaming Messages API call with chunks as `document` blocks with `citations: {enabled: true}`. The system prompt includes the hire's profile and open tasks. A single custom tool, `escalate_to_hr(reason, summary)` (`strict: true`, `tool_choice: auto`), creates an HR inbox ticket for visa, pay, harassment or medical questions.
- **Claude API conventions:** model `claude-opus-5-5`; `thinking` adaptive or omitted (`disabled` and `budget_tokens` return a 400 on this model); set `output_config.effort` explicitly (its default is `medium`); forced `tool_choice` `any`/`tool` returns a 400; no assistant prefill; check `stop_reason` (including `"refusal"`) before reading content; use SDK types (`Anthropic.Messages.*`) instead of redefining them.
- Build order: Prisma schema + seed → HR tracker & templates → employee checklist → KB + uploads/FTS → chat + citations + escalation → HR inbox & analytics → EN/JA localisation.
