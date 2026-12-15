# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

An HR-facing platform for onboarding international employees in Japan. HR tracks each new hire's onboarding checklist, and hires get an AI assistant (Claude) that answers questions about company procedures, Japanese admin procedures (resident registration, My Number, insurance, pension, bank, etc.), workplace culture and daily life, in English or Japanese.

**Current state:** only the scaffold and test suite exist. `src/app/` is still the create-next-app starter. The v1 features are specified as `it.todo` entries in `tests/features/feature-spec.test.ts`. That file is the source of truth for what v1 must do: turn its todos into real tests as each feature is built.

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
```

Windows / PowerShell environment. Node and Git were installed via winget, so a shell opened before the install may not have them on PATH. Minimum Node is 20.15 (`engines`): the test helpers use `zlib.crc32`, and `vitest.config.mts` uses `import.meta.dirname`.

## Stack and versions to respect

- **Next.js 16 (App Router, Turbopack)** with `cacheComponents` and `partialPrefetching` enabled in `next.config.ts`. It differs from older Next.js: read `node_modules/next/dist/docs/` before writing Next code (see AGENTS.md).
- **Prisma 7.10.1 + SQLite**. Keep `prisma` and `@prisma/client` on the same version; a test enforces this. npm once pulled a Prisma 8 RC, so pin explicitly when changing them. `npm audit` flags `effect` (a dev-only dependency of the Prisma CLI); it's a known, accepted issue.
- **zod v4** (`z.email()`, `z.iso.date()`, not the v3 `z.string().email()` style).
- **pdf-parse v2**: class API `new PDFParse({ data }).getText()`, then `destroy()`. Not the v1 `pdf(buffer)` function.
- **mammoth** for DOCX text, **next-intl** for EN/JA UI.
- Path alias `@/*` → `src/*` (tsconfig and vitest config).

## Tests

- `tests/setup/`: environment and library checks that run now. `claude-live.test.ts` is gated by `RUN_LIVE_CLAUDE=1`, which `scripts/test-live.mjs` sets cross-platform. Without credentials these tests fail with `CredentialsError` before any API call.
- `tests/helpers/fixtures.ts`: `makePdf()` / `makeDocx()` build real PDF/DOCX buffers in memory (a hand-written STORE-only zip), so no binary fixtures are committed.
- `tests/features/`: the v1 acceptance spec (todos).

## Planned architecture (v1)

Decisions already made; follow them unless the user changes them:

- **Two roles:** `HR` (tracker, checklist templates, knowledge base, escalation inbox, analytics) and `EMPLOYEE` (own checklist, guides, chat). Route groups `src/app/(hr)/` and `src/app/(employee)/`.
- **Checklist generation:** when a hire is created, tasks are created from `ChecklistTemplate`s with due date = start date + offset in days. Templates can be conditional (e.g. dependents). Tasks are copied, so editing a template doesn't change existing hires' tasks.
- **Knowledge:** curated Japan articles (seeded, EN/JA) plus HR-uploaded PDF/DOCX/MD documents. These are chunked and indexed with **SQLite FTS5** keyword search. No embeddings in v1.
- **AI chat is a single-call workflow, not an agent:** for each turn, retrieve the top-k chunks, then make one streaming Messages API call with chunks as `document` blocks with `citations: {enabled: true}`. The system prompt includes the hire's profile and open tasks. A single custom tool, `escalate_to_hr(reason, summary)` (`strict: true`, `tool_choice: auto`), creates an HR inbox ticket for visa, pay, harassment or medical questions.
- **Claude API conventions:** model `claude-opus-5-5`; `thinking` adaptive or omitted (`disabled` and `budget_tokens` return a 400 on this model); set `output_config.effort` explicitly (its default is `medium`); forced `tool_choice` `any`/`tool` returns a 400; no assistant prefill; check `stop_reason` (including `"refusal"`) before reading content; use SDK types (`Anthropic.Messages.*`) instead of redefining them.
- Build order: Prisma schema + seed → HR tracker & templates → employee checklist → KB + uploads/FTS → chat + citations + escalation → HR inbox & analytics → EN/JA localisation.
