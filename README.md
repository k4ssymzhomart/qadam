# Qadam

**Qadam** («Қадам», "step") is a mobile-first web app for schools in Kazakhstan. Students join volunteer actions in one tap, publish projects and research, form hackathon teams and collect certificates that anybody can check. Teachers review and confirm. Admissions committees browse verified portfolios of the students who agreed to it.

Live: **https://qadam-gamma-seven.vercel.app** · Languages: Russian, Kazakh, English · Pilot: BINOM School

## What it does

| Who | Can |
|---|---|
| Student | join actions with a waitlist, show a personal QR code, collect confirmed hours, hand in projects and research with files, find a team, take part in hackathons, download certificates and a portfolio |
| Volunteer coordinator | a student with a time-limited right: marks attendance and scans coupons |
| Teacher | creates actions and hackathons, confirms attendance, reviews works, gives awards |
| Deputy head | also confirms teachers and students, handles complaints, sees the numbers of the school |
| Admissions committee | searches students who opened their profile, reads verified portfolios, keeps a shortlist, checks certificates |
| Guest | sees public works under pseudonyms and checks a certificate by its code |

On the launch day a QR code on the big screen leads to a short sign-up. Every student gets one coupon for the school buffet, and five volunteers scan the coupons with their phones. One coupon works once.

Everything is built around minors' privacy: real names stay inside the school, public pages show pseudonyms, no personal page is indexed, and the database itself decides who may read which row.

## Run it locally

You need Node.js 24, pnpm and Docker.

```bash
pnpm install
pnpm db:start        # local Supabase with all migrations and sample data
cp .env.example .env.local
pnpm dev
```

`pnpm exec supabase status` prints the local address and keys for `.env.local`. The sample accounts and their password are in [`supabase/seed.sql`](supabase/seed.sql); they exist only on your computer. `/dev/ui` shows the component gallery.

| Command | What it does |
|---|---|
| `pnpm lint` · `pnpm typecheck` · `pnpm test` | before every commit |
| `pnpm db:reset` · `pnpm db:test` | rebuild the local database, run its tests |
| `pnpm smoke:rls` | acts as each role through the real API |
| `pnpm test:e2e` | browser tests (phone Chrome, phone Safari, desktop) |
| `pnpm i18n:check` | missing or unused texts |

## How it is built

Next.js 16 (App Router, TypeScript strict) · Tailwind CSS 4 · Supabase: Postgres with row-level security, Auth, Storage · next-intl · grammY for Telegram · pdf-lib for certificates · Vercel.

```
src/app/            pages, grouped by role: (public) (auth) (app) (verify)
src/features/       one folder per domain: queries, server actions, components
src/components/ui/  the design system
messages/           all texts: ru (source), kk, en
supabase/           migrations, sample data, database tests
tests/              unit tests and browser tests
scripts/            checks, first setup of a hosted project, launch-day tools
```

## Documents

- [`docs/06-owner-setup.md`](docs/06-owner-setup.md): what the owner sets up once (Google sign-in, e-mail, secrets, first school, Telegram)
- [`docs/04-launch-runbook.md`](docs/04-launch-runbook.md): the launch day, minute by minute
- [`docs/00-requirements.md`](docs/00-requirements.md) … [`docs/05-traceability.md`](docs/05-traceability.md): requirements, behaviour, design, architecture, traceability
- [`PROGRESS.md`](PROGRESS.md): what each phase built, its decisions and known gaps
- [`AGENTS.md`](AGENTS.md) and [`prompts/`](prompts): the rules and the seven build prompts this app was made with; [`prompts/README.md`](prompts/README.md) explains how they were used
