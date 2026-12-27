# Qadam · planning pack

> The README of the planning pack from which the app was built in December 2026, kept as it was. Paths are relative to the root of the repository. The app itself is described in [`../README.md`](../README.md).

**Qadam** («Қадам», "step") is the working name for the school platform for volunteering, projects and research described in the technical specification of 10 December 2026. This folder is everything a coding agent needs to build the 7-day MVP: requirements with IDs, a product blueprint, the design system carried over from the Fammy Figma file, the architecture, the launch-day runbook, a new logo, 74 exported 3D icons, and **seven build prompts**, one per phase.

Open `docs/board/index.html` in a browser for the one-page overview (roles, app map, build plan, launch flow, design, logo).

---

## How to use it

### 1. One-time setup (about an hour, by a human)
| Account | What you need from it | Free tier note |
|---|---|---|
| GitHub | an empty repository | |
| Supabase | two Free projects in Frankfurt, `qadam-prod` and `qadam-staging`: URL, publishable and secret keys, database password, and one personal access token. P1's first STOP lists the remaining settings and the two git-ignored env files you create | free projects pause after a period of inactivity; see docs/03 §20 for the keep-alive |
| Google Cloud | an OAuth client (web) for "Sign in with Google", the main way students sign up | **publish the consent screen to "In production" on Day 1**: "Testing" allows only 100 listed test users. Basic sign-in scopes need no Google review |
| Vercel | a project linked to the GitHub repo; its free address `https://<project>.vercel.app` is the app's address and the presenter QR target | Hobby plan; no custom domain needed for the MVP |
| Telegram | a bot token from @BotFather | needed from P7 |
| Gmail (for staff email) | a dedicated Gmail account with 2-step verification and an app password, set as Supabase's custom SMTP | about 500 emails a day; only teachers, committee and password resets use email. Admins can also confirm staff accounts by hand. Switch to Brevo once you own a domain |
Local tools (required): Node.js 24.x, pnpm, Git, Docker Desktop (every phase tests against the local Supabase stack; only P1 can fall back to CI), the PostgreSQL client `psql` and `jq`. From P6: k6 (`brew install k6`). For P7 backups: gpg. The Supabase CLI comes with the project (P1 pins it), so the agent calls it as `pnpm exec supabase`.

### 2. Run the seven prompts in order
1. Open this folder in your coding agent (Claude Code, Codex CLI, or Cursor in Agent mode). It reads `AGENTS.md` automatically; Claude Code reads `CLAUDE.md`, which imports it. Start a **fresh session for each phase**.
2. Do not paste the prompt (each is 12–20k words, and pasted text gets summarised away during a long session). Type instead:
   > Read AGENTS.md, then PROGRESS.md if it exists, then prompts/P1-foundation.md from its first line to its last (it is long: read it in parts). Execute it. Before each step, re-open that step's section of the prompt and the doc sections it cites. Keep the P1 checklist in PROGRESS.md current after every commit, and stop at every STOP point.
3. If a session runs out of context or is interrupted, open a new one and type: «Continue P1: read AGENTS.md, PROGRESS.md and prompts/P1-foundation.md completely (in parts), then resume from the first unticked item of PROGRESS.md › P1.»
4. Answer the STOP points as they come (AGENTS.md › Release: «go» for staging → the agent checks the pull request's preview → «go» for production). When the agent reports done, go through the prompt's **Definition of done** and its manual QA script yourself, check CI, then merge the pull request. P1 and P7 list a few checks that run after your merge (P1 §0.4 step 12; P7 §9.5 step 3).
5. Run P2 … P7 the same way, changing the file name. `PROGRESS.md` carries what exists and what each phase decided.

| Prompt | TZ day | What you have at the end |
|---|---|---|
| `P1-foundation.md` | Day 1 | Next.js PWA shell, design tokens and UI kit, RU / KK / EN switcher, database v1 with RLS and seed data, the portal screen, a deployed preview |
| `P2-auth-roles-onboarding.md` | Day 2 | Google sign-in (email as a fallback), role entries, onboarding, school membership, teacher verification, committee invites, guest mode, privacy settings |
| `P3-volunteering.md` | Day 3 | Volunteer feed with filters, one-click join with waitlist, my QR, attendance by hand or by scan, confirmed hours and certificate records, in-app notifications |
| `P4-projects-research-teams.md` | Day 3 | Work builder with files, review statuses, team calls and applications, hackathons, the guest showcase |
| `P5-teacher-committee-search.md` | Day 4 | Teacher inbox, review and defences, committee search and verified portfolio, global search, stats, PDF / CSV / XLSX export |
| `P6-launch-qr-buffet.md` | Day 5 | The QR + buffet pilot: presenter screen, quick sign-up, one coupon per account, coordinator scanner, exactly-once redemption, load test |
| `P7-certificates-telegram-hardening.md` | Days 6–7 | PDF certificates with BINOM / BI Group seals and a verification code, Telegram bot, end-to-end tests, security and accessibility pass, rehearsal |

**If the presentation is close:** P6 depends only on P1 and P2. Run it third, then continue with P3.

### 3. Before the presentation
Follow `docs/04-launch-runbook.md`: the T-3 / T-1 / T-1 h checklists, the load test, and the field rehearsal with the five volunteers.

---

## What's in the folder
```
README.md                     this file
AGENTS.md / CLAUDE.md         standing rules for the coding agent
docs/00-requirements.md       every requirement from the spec, with IDs (G, U, ROLE, FLOW, F, L, N, S, D, P2)
docs/01-product-blueprint.md  personas, roles and permissions, app map, journeys, user stories, policies, copy deck
docs/02-design-system.md      Fammy tokens and components, screen specs, 3D icon map, accessibility
docs/03-architecture.md       stack and pinned versions, repo layout, schema, RLS, RPCs, PWA, i18n, Telegram, PDFs
docs/04-launch-runbook.md     the QR + buffet pilot, minute by minute, with failure modes and rehearsal
docs/05-traceability.md       requirement → prompt → user story → test
docs/board/index.html         one-page visual overview
prompts/P1 … P7               the seven build prompts
supabase/migrations/          14 SQL migrations: the whole schema, RLS, every RPC, storage, retention
supabase/seed.sql             demo data: BINOM school, partners, one account per role, sample content
supabase/tests/               10 pgTAP test files (privacy, volunteering, reviews, coupons, escalation…)
scripts/rls-smoke.ts          "act as each role" smoke test through the real API
brand/                        logo, alternates, app icons, favicon, Reps pattern (see brand/README.md)
assets/art/                   74 3D icons exported from the Fammy Figma file (512 px PNG) + manifest.json
```
The SQL passed all 87 of its own test assertions on in-memory PostgreSQL (PGlite) with stand-ins for Supabase's auth and storage. P1 runs it on real Supabase first and fixes anything platform-specific before anything else is built.

## Decisions already made (change them before P1 if you disagree)
- **Name**: Qadam, a working name. It lives in one config file, so renaming is cheap. Check the trademark and domain first.
- **Sign-in**: Google is the main path and the only one offered to students at the launch. Email (6-digit code or password) exists for staff and committee and as a fallback. *(Owner decision, 14 Dec.)*
- **Address**: no domain yet, so the app lives at the free `https://<project>.vercel.app`; the presenter QR points there. A custom domain is a post-MVP step. *(Owner decision, 14 Dec.)*
- **Backend**: Supabase, because the spec asks for row-level security (N8).
- **Languages**: Russian is the source language; Kazakh strings are drafted and marked for native review.
- **Roles**: student, teacher, deputy principal (school admin), committee, platform admin. The volunteer-coordinator is a time-limited grant on a student account, not a separate account.
- **Privacy for minors**: guests see pseudonyms only, works become public only after a teacher has reviewed them, committees see only students who opted in, and no personal page is indexed by search engines.
- **Design**: the Fammy system unchanged (violet #5B52FF, ink actions, Inter, 3D clay icons). The only added colours are an AA-safe grey for secondary text and the success / danger / warning set for scan results and notices.
