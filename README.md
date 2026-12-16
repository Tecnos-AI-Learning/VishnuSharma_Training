# Onboarding Assistant

An HR platform for onboarding international employees in Japan.

- **HR** tracks each new hire's onboarding checklist, manages checklist templates, uploads company documents, and answers the questions hires send them.
- **Hires** see their own checklist and step-by-step guides to Japanese admin procedures (resident registration, My Number, health insurance, pension, bank account and more), in English or Japanese. They can also ask an AI assistant that answers from those guides and the company's documents, quoting its sources, or write to their HR contact directly.

The app runs locally on one PC (bound to `127.0.0.1`). The AI runs through the locally installed, logged-in [Claude Code](https://docs.claude.com/en/docs/claude-code) CLI (`claude -p`). No API key is used.

## Features

| For HR | For hires |
| --- | --- |
| Employee tracker: search, filters, overdue tasks, CSV export | Own onboarding checklist with deadlines |
| Checklist templates (generated into each hire's checklist) | Guides in English and Japanese |
| Company documents: PDF, Word, Markdown or text; the assistant quotes them | Assistant chat with quoted sources |
| "Questions for you": each HR user sees only the questions sent to them; reply, close or forward | Write to any HR person; replies appear in the chat |
| HR team: add colleagues, one-time sign-in links | One-time sign-in link, own password |

## Requirements

- Node.js 20.15 or newer
- [Claude Code](https://docs.claude.com/en/docs/claude-code), installed and logged in on the same PC (`claude` on PATH), for the assistant chat. Everything else works without it.

## Setup

```bash
npm install                         # also generates the Prisma client
cp .env.example .env                # Windows: copy .env.example .env
npm run db:reset                    # creates prisma/dev.db with starter guides, templates and two fictional demo hires
npm run auth:link -- hr@example.com # prints a one-time link to set the demo HR account's password
npm run dev                         # http://127.0.0.1:3000
```

Open the printed link, choose a password, and you're signed in as HR. To let a hire sign in, open their page in the tracker and create a sign-in link. To add HR colleagues, use the **HR team** page.

## Commands

```bash
npm run dev         # development server on http://127.0.0.1:3000
npm run build       # production build (also typechecks)
npm run typecheck   # generates the route types (next typegen), then tsc --noEmit
npm run lint        # eslint
npm test            # unit and database tests (vitest); live Claude tests are skipped
npm run test:e2e    # builds, runs the app on 127.0.0.1:3100 against a copy of dev.db, and drives the real pages
npm run test:live   # tests against the real logged-in claude CLI (uses Claude usage)

npm run db:migrate  # after editing prisma/schema.prisma
npm run db:seed     # load starter content and demo data (safe to re-run)
npm run db:reset    # wipe prisma/dev.db, re-apply migrations and re-seed (deletes all data)
npm run db:studio   # browse the database
```

## Stack

Next.js 16 (App Router), TypeScript, Prisma 7 with SQLite, zod, Tailwind CSS, vitest. Document text is extracted locally with pdf-parse and mammoth.

[`CLAUDE.md`](CLAUDE.md) describes the architecture, data model and conventions in detail.

## Notes

- **The starter guides need review.** The 18 guides in `prisma/seed-data/` are general information about Japanese procedures. HR or legal should check them before real hires rely on them; rules and offices differ by municipality and change over time.
- **Demo data is fictional.** The demo hires and `hr@example.com` exist only for trying the app.
- **Local only.** The app has no HTTPS and is bound to this PC. Hosting it for other people needs HTTPS, `SESSION_COOKIE_SECURE=1`, and a way to run the assistant that fits your organisation's rules.
- **Uploaded documents** are quoted to hires, so don't upload anything every hire shouldn't read.
