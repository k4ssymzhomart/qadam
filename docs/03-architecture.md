# 03 · Architecture

Qadam («Қадам», "step"): the school platform for volunteering, projects and research, built around a verified portfolio (G5, G6). Pilot: BINOM school (Astana). This document is the technical reference for the seven build prompts (`prompts/P1…P7`, U4), which cite it by section number. It fixes the stack and pinned versions, the repository layout, environment and accounts, auth and roles, the data model and access model, every RPC, storage, i18n, PWA, notifications, Telegram, certificates, search, export, QR, security, testing, deployment and free-tier limits.

Date: 14 Dec 2026 (Asia/Almaty). Audience: the coding agent and the owner. Requirement IDs come from `docs/00-requirements.md`.

---

## §0 Read me first

### §0.1 Sources of truth and precedence

1. **Requirements:** `docs/00-requirements.md` (IDs G, U, ROLE, FLOW, F, L, N, S, D, P2.x).
2. **Names:** this document publishes the canonical names of tables, columns, enums, RPCs, routes, files, environment variables and notification kinds. `docs/01` owns product behaviour, `docs/02` the visual system, `docs/04` the launch-day operation and the launch module's SQL bodies (`docs/04` §5).
3. **Executable schema:** the tested SQL already in the repo:
   - 14 migrations `supabase/migrations/20261215000100_foundation.sql` … `20261215001400_retention.sql`;
   - `supabase/seed.sql` (local only);
   - 10 pgTAP files in `supabase/tests/` (87 assertions).
   They were validated on PostgreSQL 17.5 (PGlite) with stand-ins for `auth`, `storage`, `cron` and the Basejump helpers. **They have not run on real Supabase yet**: the first task of P1 is `pnpm db:reset && pnpm db:test && pnpm db:advisors` on the local stack (§19.3).
4. **What exists today vs what is planned:** where this document and the SQL differ, the SQL describes today and §6.7 lists every planned change as a numbered **phase delta (Δ1–Δ7)** with the phase that applies it (plus P2's Δ2 companion file and P7's hardening file). Do not paste SQL from this document; write each delta as a new migration file.
5. **Migration immutability:** never edit a migration that has been applied to any hosted project. Until P1's first `db push`, the 14 files may be corrected in place only for platform errors found by `supabase db reset` or the first push (for example the `pg_cron` lines, §20.3).
6. For a **name**, this document wins. For **behaviour**, `docs/01` wins unless §0.3, the running phase prompt's resolved-conflicts list or an earlier phase's entry in `PROGRESS.md` › Decisions records a decision. For copy wording, `docs/01` §11 wins over `docs/02` tables (P1 §0.5 item 3); launch copy comes from `docs/04` §4. Stop and ask the owner only when none of these settles it (AGENTS.md).

### §0.2 Legend

| Mark | Meaning |
|---|---|
| Δn | phase delta n (§6.7): a migration the named phase adds |
| [UNVERIFIED] | not checked against current docs or a real device; verify (Context7 or official docs) before relying on it |
| [V] | verified fact from the stack research (14 Dec 2026) |
| P1…P7 | build phase (one prompt each) |
| P7 addition | a fact that the plan did not name, read from the finished database and app at the end of P7; also where it describes an earlier phase |
| `0300` etc. | short form of `supabase/migrations/2026121500<nnnn>_*.sql` (e.g. `0300` = `20261215000300_tables.sql`) |

### §0.3 Reconciliations recorded here

| # | Topic | Inputs that disagreed | Decision |
|---|---|---|---|
| R1 | Launch RPC names | launch research proposed `claim_campaign_coupon`; tested SQL and the orchestrator's final ruling use `issue_launch_coupon` | **`issue_launch_coupon(p_campaign_slug)`** and **`redeem_coupon(p_token)`** (tested names). No `claim_campaign_coupon`, no `p_scan_id`. Lost-response retries are handled by `redeemed_by_me` (Δ6) |
| R2 | Who may scan coupons | SQL lets school-scope grants and any verified teacher scan; `docs/04` §5.7 adds the school's `school_admin` | orchestrator ruling: **campaign-scope coordinators only, plus `admin` for testing**; teachers and school_admins do not scan (Δ6) |
| R3 | Campaign configuration | SQL lets `school_admin` insert/update campaigns | configure = `admin` only; operate (start, pause, stop, probe, void, stats) = `admin` + the school's `school_admin` through RPCs (Δ6) |
| R4 | Attribution column | ruling text says `profiles.signup_campaign_id`; SQL has `profile_private.signup_campaign_id` | keep **`profile_private.signup_campaign_id`** (tested triggers read it; schoolmates cannot see attribution) |
| R5 | Coupon token at rest | stack research: store only `sha256(token)` | keep the tested plain `coupons.token`: the holder must re-render the QR on any device; RLS limits reads to the holder and `admin`; staff screens never receive tokens |
| R6 | Marks and committees | SQL returns `grade` to committees | marks are hidden from committees and the public (Δ5) |
| R7 | Grades 5–8 on public surfaces | SQL shows the `name` label publicly | public surfaces show the pseudonym for grades ≤ 8 and for students without a grade (fail-closed) even when `author_display = 'name'` (Δ4, `public_author_label`) |
| R8 | Who confirms attendance | SQL: any verified teacher of the school | the curator (staff creator or approving teacher), the school's `school_admin`, or `admin` (Δ3) |
| R9 | Certificate kind at confirmation | `docs/01` §7.12: `participation` at confirmation, `volunteer_hours` as a yearly summary | keep the tested behaviour: confirmation issues `volunteer_hours` when hours > 0, else `participation` (one verifiable certificate per event; tests 010/020/070 rely on it). The yearly summary is Stage 2 |
| R10 | Retention | SQL: `coupon_scans` 180 days after the scan | 90 days after the campaign's `redeem_ends_at` (Δ6); analytics events 180 days (Δ1); `audit_log` 365 days (unchanged). The function is `public.run_retention()` |
| R11 | Analytics storage | not in SQL | `analytics_events`, written only by server code (Δ1) |
| R12 | Telegram link token | stack research: 47-char `lnk_…` token | keep the tested 32-char token (24 random bytes, base64url), within Telegram's 64-char `/start` limit |
| R13 | Package manager | stack examples use npm | **pnpm** (repo `AGENTS.md`); commit `pnpm-lock.yaml` |
| R14 | Offline page | stack research precaches the `/offline` route | static **`public/offline.html`** (works without JS chunks); `/offline` rewrites to it (§11.4) |
| R15 | 3D art delivery | `docs/02` §4.2 draft: original PNGs | orchestrator ruling: **WebP**. `scripts/convert-art.mjs` (sharp) converts `assets/art/*.png` → `public/art/<name>.webp` (512 px, quality ≈ 80); `Art` renders `next/image` with `unoptimized` (no Vercel image transformations, §3.4) |
| R16 | robots.txt | data research: never disallow noindex pages; ruling: disallow app routes | both: signed-in app routes are disallowed; public non-indexable pages stay crawlable and send `noindex` (§18.6) |
| R17 | Auth error landing | official example uses `/auth/auth-code-error` | `/login?error=<code>` (keeps the canonical route map) |
| R18 | Redirect parameter | `docs/01`/`docs/02` say `returnTo`; Supabase snippets and `docs/04` say `next` | **`next`** everywhere (`/login?next=/go/binom`) |
| R19 | Class letter («9 «Б»») | launch and design drafts show it | not stored (data minimisation, N9): grade only |
| R20 | Email at the launch and SMTP | research: email code as launch fallback, Brevo SMTP | owner decision: **Google is the only student sign-up at `/go`**; no domain yet → **Gmail SMTP** (app password) as Supabase custom SMTP for staff, committee and password resets; Brevo once a domain exists (§4.4) |
| R21 | Realtime | outline: optional | not used in the MVP: polling only (§12.4) |
| R22 | Domain | — | owner decision: no custom domain; `https://<project>.vercel.app` everywhere until post-MVP |
| R23 | Domain components folder | `docs/02` §5: `src/components/<area>/` | presentational components live in `src/components/<area>/` (docs/02); data-bound logic in `src/features/<domain>/` (§3.3) |
| R24 | `/go` order of steps | launch research: Google first, profile after | orchestrator ruling: the profile step (first name, last name, grade, terms) comes **before** the Google redirect. `signInWithOAuth` cannot carry user metadata, so the form is kept in a 15-minute httpOnly cookie and `/auth/callback` completes onboarding through `complete_onboarding(…, p_campaign_slug)`, which does what the tested trigger does for email sign-ups (§5.15) |
| R25 | Birth year | data research: optional onboarding field | orchestrator ruling: no birth-year question. `profile_private.birth_year` stays null, so every student counts as a possible minor and committee opt-in needs recorded guardian consent while the school requires it (`set_committee_visibility`) |
| R26 | Who changes a student's grade | `docs/01` §7.14 and the `docs/02` §7.3 helper let the student edit it in settings; the tested grant allows it, yet R7, committee opt-in from grade 9 (CAP-A8, US-PRIV-03), Δ3 grade limits and the coupon holder check all trust it | the student declares the grade once at onboarding; afterwards only verified staff of the school or `admin` change it (`set_student_grade`, Δ2). Settings show it read-only: «Класс меняет учитель школы.» · «Сыныбыңды мектеп мұғалімі өзгертеді.» · "A teacher at your school updates your grade." `docs/01` §7.14 and the `docs/02` §7.3 helper follow this |
| R27 | In-app browser detection | launch research: the `inapp-spy` package; `docs/04` §3.6: first-party rules | first-party `src/features/launch/inapp.ts` (`inAppStatus`, `chromeIntentUrl`; rules `docs/04` §3.6, unit tests `docs/04` §8.2), shared by `/`, `/login`, `/signup` and `/go/[slug]`; no dependency |
| R28 | Curator and school_admin cells of `docs/01` §3.3 | tested SQL: any verified teacher of the school edits and cancels initiatives, reads participant lists, marks attendance, grants initiative-scope coordinators, records guardian consent, hides works and resolves reports | `docs/01` §3.3 and §3.4 rule 1 win: initiative edits and status changes (except approving or returning a proposal), participant lists, attendance and initiative-scope grants need `private.can_curate_initiative` (Δ3: the creating or approving teacher while verified staff, the school's school_admin, admin); guardian consent (Δ2), work moderation and reports (Δ5) need the school's school_admin or admin |
| R29 | Avatars | tested SQL: photo uploads for adults and for schools with `allow_student_photos` | research ruling and `docs/01` US-AUTH-13, §8.9: **no photo upload for any role** in the MVP; presets or initials only. The `avatars` bucket, `profiles.avatar_path` and `schools.allow_student_photos` stay dormant for Stage 2; Δ2 closes the upload path |
| R30 | Initiative and hackathon covers | tested SQL: staff upload cover photos to `initiative-covers`; `docs/01` §8.9 kept them | `docs/02` §1.4 rule 3 and §7.19 win: **no cover photos in the MVP**. The category art is the picture of an initiative, a partner or art tile the picture of a hackathon; `initiatives.cover_path` and `hackathons.cover_path` stay null. Δ3 closes the upload path (drops the `covers_insert`/`covers_update` storage policies, revokes the `cover_path` column grants); the bucket stays dormant for Stage 2 |

---

## §1 System overview

### §1.1 Diagram

```mermaid
flowchart LR
  subgraph Device["Phone / laptop · installed PWA or browser tab"]
    UI["React 19 client components"]
    SW["public/sw.js · app shell + static assets"]
    LS["localStorage · saved coupon + participant QR"]
    CAM["Camera → barcode-detector (zxing WASM)"]
  end
  subgraph Vercel["Vercel Hobby · functions in fra1"]
    PX["src/proxy.ts · session refresh"]
    RSC["Server Components · reads through RLS"]
    SA["Server Actions · zod → RPC · after()"]
    RH["Route Handlers · /api/certificates · /api/export · /api/telegram/webhook · /api/cron/tick"]
    SCH["Vercel Cron + Schedules"]
  end
  subgraph Supabase["Supabase Free · eu-central-1"]
    AUTH["Auth · Google · email code · password"]
    REST["Data API (PostgREST)"]
    PG[("Postgres 17 · RLS · RPC · pg_cron")]
    ST["Storage · 5 buckets"]
  end
  GOOG["Google OAuth"]
  SMTP["Gmail SMTP (Brevo later)"]
  TG["Telegram Bot API"]
  UI -->|"HTTPS pages, form POSTs"| PX
  PX --> RSC
  UI --> SA
  RSC -->|"publishable key + user JWT"| REST
  SA -->|"publishable key + user JWT"| REST
  RH -->|"user JWT, or secret key (server-only jobs)"| REST
  REST --> PG
  UI -->|"direct: uploads"| ST
  UI -->|"direct: scanner RPCs, polling"| REST
  UI <-->|"PKCE redirect"| GOOG
  GOOG --> AUTH
  AUTH --> PG
  AUTH -->|"confirmation, reset"| SMTP
  TG -->|"webhook + secret header"| RH
  SA -->|"after(): sendMessage, sendPhoto"| TG
  RH --> TG
  SCH -->|"Bearer CRON_SECRET"| RH
```

### §1.2 Who calls what

| Path | Caller → callee | Key | Used for |
|---|---|---|---|
| Page render | Server Component → PostgREST | publishable key + session cookie (user JWT) | all reads; RLS decides rows |
| Mutation | Server Action → RPC (or a direct insert/update the column grants allow) | publishable + user JWT | every write; then `after()` for Telegram |
| Upload | browser → Storage | publishable + user JWT | work files and work covers only (Vercel caps request bodies at 4.5 MB [V]); no avatar uploads (R29) and no initiative or hackathon cover uploads (R30) in the MVP |
| Scanner | browser → `redeem_coupon`, `mark_attendance` | publishable + user JWT | one network hop, no cold start (L4 "instant") |
| Polling | browser → PostgREST | publishable + user JWT | bell count, coupon status, live campaign counters |
| Telegram in | Telegram → `/api/telegram/webhook` | `X-Telegram-Bot-Api-Secret-Token` | bot commands, account linking |
| Server jobs | Route Handlers → PostgREST | **secret key** | Telegram fan-out, PDF cache writes, scheduled tasks, account deletion, hosted seeding |

### §1.3 Runtime principles

1. **The database is the authority** (N8). RLS on every table, actor checks inside every RPC, a transition guard on every status column. UI and proxy checks are conveniences.
2. **Writes go through Server Actions** that validate with zod and call one RPC. The browser talks to Supabase directly only for uploads, the scanner and polling.
3. **The secret key** (`SUPABASE_SECRET_KEY`) is imported only by `src/lib/supabase/admin.ts`, which imports `server-only`, and is used only by: the Telegram webhook and fan-out, certificate PDF caching and the certificate revoke/reissue cache cleanup, `/api/cron/tick`, the account-deletion job, admin email confirmation, analytics `track()` (the Δ1 table is service-role only), the coupon-to-Telegram action (`sendCouponToTelegram`, P7) and `scripts/*`.
4. **Every page is dynamic.** The locale cookie and the session cookie are read on every request [V], and Cache Components stay off. Nothing authenticated is cached by the CDN or the service worker.
5. **Regions:** Supabase `eu-central-1` (Frankfurt), Vercel functions `fra1`. Astana latency is [UNVERIFIED]; measure on D7.
6. **Time:** store `timestamptz`; render in `Asia/Almaty` (UTC+05:00 [V]) on the server.
7. **No custom domain** in the MVP: `https://<project>.vercel.app` (R22).
8. **Free tiers only, 0 ₸** (G4): every limit that shapes a decision is in §21.
9. **Mobile first** (G1, N1, N3): one responsive Next.js app installed as a PWA (U1); layouts are checked at 390 × 844, then 768 and 1440 (docs/02 owns the visual system, U2, and the logo, U3).

### §1.4 Who builds what

| Phase | TZ day | Architecture pieces |
|---|---|---|
| P1 | D1 | scaffold (§2.5), repo layout (§3), env and accounts (§4), Supabase clients and proxy (§5.2, §5.12), schema v1 from the 14 migrations + Δ1 (§6), i18n (§10), PWA (§11), analytics plumbing, `/api/cron/tick` skeleton, CI (§19.7), first Vercel deploy (§20) |
| P2 | D2 | auth flows and route guards (§5), onboarding, teacher verification, committee invites, membership, coordinator grants, privacy settings, Δ2 and its companion file |
| P3 | D3 | volunteering RPC wiring (FLOW2 volunteer half), participant QR, attendance scanner (§17.7), notifications bell (§12.3), Δ3 |
| P4 | D3 | works builder and uploads (§9; FLOW2 projects half), teams, hackathons, showcase, Δ4 |
| P5 | D4 | review (FLOW3), committee search and portfolio (FLOW4), global search (§15), export (§16), stats, moderation, Δ5 |
| P6 | D5 | launch module per `docs/04` §5 (Δ6), scanner (§17), load test (§19.6) |
| P7 | D6–D7 | certificates PDF and verify (§14), Telegram bot and fan-out (§12.5, §13), scheduled jobs, Δ7 and the hardening migration (§6.7), hardening (§18, §19), D7 field rehearsal (docs/04) |

### §1.5 Stage-2 readiness (P2.1–P2.5)

| Stage-2 item | What the MVP already provides | What Stage 2 adds |
|---|---|---|
| P2.1 jury and ratings | `hackathon_teams.rank`, `score`; `hackathon_status` has `judging`; Δ7 `finish_hackathon` | criteria and jury tables, a scoring RPC |
| P2.2 advanced analytics and report export | `analytics_events` (Δ1), `activity_days`, `stats()`, export helpers (§16) | aggregate views, an administration export route |
| P2.3 new partners | `partners` + `school_partners` + seal paths; FC «Астана» and «Барыс Арена» seeded inactive | activate rows and upload seals in `/admin/partners`: no schema change |
| P2.4 AI formatting assistant | `works.body`, `work_files`, a server-only action layer | a Route Handler that calls an LLM on a draft (no student data leaves without consent) |
| P2.5 native app | RPC-first API with RLS, publishable keys, PWA | a React Native client on the same RPCs |

---

## §2 Pinned versions and packages

Pin exact versions (no `^`) for the 7-day build. Versions marked [V] were read from the npm registry on 14 Dec 2026 by the stack research. Never upgrade a major during the build. The stack follows the spec's recommendation: S1 Next.js + Tailwind CSS on Vercel; S2 Supabase (chosen because N8 asks for RLS); S3 `qrcode` for generation and `barcode-detector` instead of the suggested `html5-qrcode` for scanning (justified deviation, §2.4); S4 Telegram Bot API through a Vercel webhook (grammY); S5 `pdf-lib` with seal templates.

### §2.1 Runtime and toolchain

| Item | Pin | Note |
|---|---|---|
| Node.js | **24.x LTS** | `"engines": { "node": "24.x" }` and the Vercel project setting; Vercel's default is 26.x [V]. Vitest 5 needs Node ≥ 24.15 [V] |
| Package manager | **pnpm** | pin with `corepack use pnpm@<version installed on day 1>` (writes `packageManager` in `package.json`); commit `pnpm-lock.yaml`. pnpm 11+ blocks dependency build scripts and fails the install (`strictDepBuilds: true`) unless they are approved in `pnpm-workspace.yaml` → `allowBuilds:` (`supabase: true` for the CLI binary its postinstall downloads, `sharp: true`, plus an explicit entry for every other package `pnpm ignored-builds` lists); pnpm 10.x lists the allowed ones under `onlyBuiltDependencies:` in the same file. Never in `package.json` (pnpm 11 no longer reads its `pnpm` field), never `strictDepBuilds: false`; prove it with a clean `pnpm install --frozen-lockfile` |
| Next.js | 16.5.1 [V] | App Router, Turbopack default for dev and build [V] |
| React / React DOM | 19.3.1 [V] | |
| TypeScript | **5.9.3** [V] | not 7.x: `eslint-config-next@16.5.1` peers `typescript <6.1.0` [V] |
| Supabase CLI | 3.6.0 [V] | v3: local by default; hosted commands need `--remote` (and `--yes` unattended) [V] |
| PostgreSQL | 17 (Supabase) | validated on 17.5 |
| k6 | v2.4.0 binary [V] | `brew install k6`; the npm package `k6` is a placeholder [V] |

### §2.2 `dependencies`

| Package | Pin | Purpose | Phase |
|---|---|---|---|
| `next` | 16.5.1 [V] | framework | P1 |
| `react`, `react-dom` | 19.3.1 [V] | UI | P1 |
| `next-intl` | 4.17.3 [V] | i18n without routing (§10) | P1 |
| `@supabase/supabase-js` | 2.120.0 [V] | Supabase client (Node ≥ 22) | P1 |
| `@supabase/ssr` | 0.12.7 [V] | cookie sessions for Next | P1 |
| `server-only` | 0.0.1 [V] | guards server modules | P1 |
| `zod` | 4.6.7 [V] | input validation (§3.7) | P1 |
| `clsx`, `tailwind-merge` | 2.1.1, 3.7.3 [V] | class composition (tailwind-merge v3 = Tailwind v4 line) | P1 |
| `lucide-react` | the version on install day [UNVERIFIED: chosen by docs/02, not in the stack research] | 2 px line glyphs | P1 |
| `qrcode` | 1.5.4 [V] | QR generation (§17.2) | P3 |
| `barcode-detector` | 3.2.6 [V] (brings `zxing-wasm@3.1.9`) | QR scanning ponyfill (§17.4) | P3 |
| `compressorjs` | 1.4.0 [V] | client image compression, strips EXIF (§9.3) | P4 |
| `write-excel-file` | 4.1.17 [V] | XLSX export (§16.3) | P5 |
| `pdf-lib`, `@pdf-lib/fontkit` | 1.17.1, 1.1.1 [V] | certificates and PDF export (§14). Unmaintained since 2021; drop-in fallback `@cantoo/pdf-lib@2.11.1` + `@cantoo/fontkit@2.0.12` (import-path change only) [V] | P5/P7 |
| `grammy`, `@grammyjs/auto-retry` | 1.48.0, 2.0.2 [V] | Telegram bot (§13). Bot API 10.5 support in 1.48 is [UNVERIFIED] | P7 |

### §2.3 `devDependencies`

| Package | Pin | Purpose |
|---|---|---|
| `typescript` | 5.9.3 [V] | |
| `@types/react` / `@types/node` / `@types/qrcode` | 19.3.3 / 24.19.5 / 1.5.6 [V] | `@types/react-dom`: the version create-next-app installs |
| `eslint` / `eslint-config-next` | 10.17.0 / 16.5.1 [V] | `next lint` is removed: run `eslint .` [V] |
| `tailwindcss` / `@tailwindcss/postcss` / `postcss` | 4.3.5 / 4.3.5 / 8.5.35 [V] | CSS-first `@theme` (tokens in docs/02 §2) |
| `supabase` | 3.6.0 [V] | CLI |
| `vitest` / `@vitejs/plugin-react` / `jsdom` | 5.1.2 / 6.3.1 / 31.3.0 [V] | unit tests |
| `@testing-library/react` / `vite-tsconfig-paths` | 16.3.3 / 6.1.1 [V] | `@testing-library/dom`: latest compatible |
| `@playwright/test` | 1.66.0 [V] | e2e |
| `@axe-core/playwright` | install-day version [UNVERIFIED] | accessibility checks (docs/02 test plan) |
| `subset-font` | 2.10.0 [V] | one-off PDF font script (§14.4) |
| `tsx` | install-day version [UNVERIFIED] | runs `scripts/*.ts` (the RLS smoke test says "run with tsx") |
| `sharp` | install-day version [UNVERIFIED] | `scripts/convert-art.mjs` (PNG → WebP, one-off) |

### §2.4 Decided against

| Package / feature | Why not |
|---|---|
| `html5-qrcode` | maintenance mode, 376 KB, JS decoder [V]. Justified deviation from S3 (S3 only recommends) |
| `@serwist/next`, `next-pwa` | webpack plugins; a webpack config fails `next build` under Turbopack [V] |
| `@serwist/turbopack` | not needed: the hand-written `public/sw.js` covers U1 (upgrade path only) |
| `exceljs`, SheetJS `xlsx` | audit noise / CDN tarball [V]; `write-excel-file` instead |
| `browser-image-compression` | unmaintained, loads a worker from jsDelivr [V] |
| `inapp-spy` | first-party detection in `src/features/launch/inapp.ts` instead (R27): `docs/04` §3.6 user-agent rules, unit-tested (`docs/04` §8.2), no dependency |
| `@vercel/analytics`, any third-party tracker | first-party analytics only (UX research, minors) |
| Supabase Realtime client channels | 200 concurrent connections on Free [V]; polling instead (§12.4) |
| `react-hook-form`, SWR, React Query, date-fns | native forms + `useActionState`, a small `usePolling` hook, Intl via next-intl |
| `@grammyjs/transformer-throttler` | manual pacing (§12.5) is enough at pilot volume |
| Custom Access Token Hook | stale claims, sign-in single point of failure (§7.2) |

### §2.5 Scaffold (P1)

The repo root already holds `docs/`, `brand/`, `assets/`, `scripts/`, `supabase/`, `AGENTS.md`, `CLAUDE.md`, `README.md`. create-next-app refuses a non-empty folder, so scaffold in a temporary folder and move the files in:

```bash
pnpm dlx create-next-app@16.5.1 qadam-tmp --ts --tailwind --eslint --app --src-dir \
  --import-alias "@/*" --use-pnpm --no-react-compiler --no-cache-components --yes
# move everything except README.md and AGENTS.md from qadam-tmp/ into the repo root; keep the repo's README.md and AGENTS.md
```

- Flags verified in create-next-app 16.5.1's published code: `--ts --tailwind --eslint --app --src-dir --import-alias --no-react-compiler --no-cache-components --yes` [V]. `--use-pnpm` is the pnpm sibling of the verified `--use-npm` [UNVERIFIED wording; if rejected, scaffold with `--use-npm`, delete `package-lock.json`, run `pnpm import` or `pnpm install`].
- `--agents-md` is not used: the repo's `AGENTS.md` already points the agent to `node_modules/next/dist/docs/`.
- Then pin every version from §2.2–§2.3 with `pnpm add -E` / `pnpm add -DE`.

### §2.6 `package.json` scripts and engines

```json
{
  "engines": { "node": "24.x" },
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "typecheck": "next typegen && tsc --noEmit",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "db:start": "supabase start",
    "db:reset": "supabase db reset",
    "db:test": "supabase test db",
    "db:advisors": "supabase db advisors --level info",
    "db:types": "supabase gen types typescript > src/lib/supabase/types.ts",
    "smoke:rls": "tsx --env-file=.env.local scripts/rls-smoke.ts",
    "i18n:check": "node scripts/i18n-check.mjs",
    "postinstall": "node scripts/copy-zxing-wasm.mjs"
  }
}
```

- `supabase gen types typescript` reads the local database in CLI v3; `--remote=<ref>` targets a hosted one [V]. Scripts call the pinned devDependency; outside a script, call the CLI as `pnpm exec supabase …` (AGENTS.md).
- `typecheck` runs `next typegen` first: the global route helpers (`PageProps`, `LayoutProps`, `RouteContext`, §21.3 item 4) and `next-env.d.ts` exist only after `next dev`, `next build` or `next typegen`, so a plain `tsc --noEmit` on a fresh CI checkout fails (Next 16 CLI docs).
- `db:advisors` passes `--level info` because the default `warn` level hides the INFO lints §7.5 expects (0008 among them); the command never fails on its own, so compare its output with §7.5 by hand. CI adds `--fail-on error` (§19.7).
- `next build` type-checks the whole tsconfig project, tests included: a broken test breaks the deploy [V].
- `tsx --env-file` support is [UNVERIFIED]; fallback: `node --env-file=.env.local --import tsx scripts/rls-smoke.ts`.

---

## §3 Repository layout and conventions

### §3.1 Tree

```text
/
├─ AGENTS.md · CLAUDE.md · README.md · PROGRESS.md (created in P1)
├─ docs/                      00–06 (06: the owner's setup, P7 addition) + board/ · launch-kit/ · screens/
├─ prompts/                   P1…P7
├─ brand/                     logo, icons, pattern (source files, docs/02 §3)
├─ assets/
│  ├─ art/                    74 Fammy 3D PNGs + manifest.json (source; converted to public/art/*.webp)
│  ├─ fonts/                  Inter-Regular.pdf.ttf · Inter-SemiBold.pdf.ttf · Inter-Bold.pdf.ttf (generated, committed)
│  │  └─ src/                 Inter[opsz,wght].ttf (input of scripts/make-pdf-fonts.mjs; never deployed)
│  └─ pdf/                    qadam-logo.png (certificate header, from brand/logo/png/qadam-logo@4x.png)
├─ public/
│  ├─ art/                    <name>.webp, same names as assets/art (generated by scripts/convert-art.mjs, committed)
│  ├─ brand/                  qadam-mark.svg · qadam-logo.svg · qadam-logo-white.svg · qadam-reps-tile.svg · qadam-reps-block.svg
│  ├─ icons/                  icon-192.png · icon-512.png · icon-maskable-512.png · apple-touch-icon-180.png · favicon-48.png · favicon.svg
│  ├─ vendor/zxing/<ver>/     zxing_reader.wasm (postinstall copy, git-ignored)
│  ├─ sw.js                   service worker (§11.3)
│  └─ offline.html            static trilingual offline page (§11.4)
├─ messages/                  ru.json (source) · kk.json · en.json · kk.review.md
├─ src/
│  ├─ app/                    routes (§3.2) + manifest.ts · robots.ts · sitemap.ts · globals.css · fonts.ts
│  ├─ components/
│  │  ├─ ui/                  design-system primitives, one per file: <kebab-name>.tsx (docs/02 §5)
│  │  ├─ shell/               AppHeader, TabBar, Rail, PublicTopBar, LanguageSwitcher, NotificationBell
│  │  ├─ pwa/                 RegisterSW, InstallPrompt, OfflineBanner
│  │  └─ <area>/              presentational domain components: volunteer/, works/, launch/, qr/, certificates/ …
│  ├─ features/<domain>/      data-bound logic (§3.3)
│  ├─ lib/
│  │  ├─ supabase/            server.ts · client.ts · admin.ts · proxy.ts · types.ts (generated)
│  │  ├─ auth/                viewer.ts (getViewer, requireViewer, requireOnboarded, requireRole, staffGate; P2) · routes.ts (roleHome, safeNext)
│  │  ├─ errors.ts            ActionResult, DB/Auth error → i18n key (§3.8)
│  │  ├─ site-url.ts          getSiteUrl() (§4.2)
│  │  ├─ dates.ts             server-side formatting helpers (§10.4)
│  │  ├─ qr.ts                renderQrSvg, renderQrPng (§17.2)
│  │  ├─ pdf/                 fonts.ts · certificate.ts · portfolio.ts (§14, §16.4)
│  │  │                       layout.ts · certificate-words.ts · seals.ts · certificate-cache.ts (P7 addition)
│  │  ├─ csv.ts · xlsx.ts     export helpers (§16)
│  │  └─ polling.ts           usePolling (client)
│  ├─ i18n/                   request.ts · locales.ts
│  ├─ config/                 brand.ts · nav.ts · art.ts · tokens.ts · limits.ts · categories.ts (12 keys, docs/02 §4.8) · subjects.ts (teacher subjects, docs/01 J-02)
│  ├─ instrumentation.ts      errors of the server as events (§18.8; P7 addition)
│  └─ proxy.ts                session refresh (§5.12)
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/             the 14 tested files + Δ1–Δ7, the Δ2 companion, two fix files of P2 and the P7 hardening file (§6.7)
│  ├─ seed.sql                local only
│  └─ tests/                  pgTAP (§19.3)
├─ scripts/                   rls-smoke.ts · set-webhook.mts · make-pdf-fonts.mjs · convert-art.mjs · copy-zxing-wasm.mjs · i18n-check.mjs
│                             seed-hosted.ts · launch/seed-load.ts · launch/cleanup-load.ts
│                             backup-db.sh (§20.3) · purge-certificate-cache.ts (§14.5) (P7 addition)
├─ tests/
│  ├─ unit/                   Vitest (*.test.ts, *.test.tsx)
│  ├─ e2e/                    Playwright specs + fixtures
│  └─ load/                   k6 scripts (redeem.js, claim.js, auth-burst.js, poll-soak.js) + assert.sql, assert-claim.sql (P6 §5.10)
└─ next.config.ts · vercel.json · tsconfig.json · eslint.config.mjs · postcss.config.mjs
   vitest.config.mts · playwright.config.ts · package.json · pnpm-lock.yaml · .env.example
```

### §3.2 Route groups

Route groups change folders, not URLs. Every URL below is canonical (decisions.md + the four accepted additions `/volunteer/new`, `/search`, `/verify`, `/admin/campaigns`). Guards: §5.13.

| Folder under `src/app/` | URLs | Shell |
|---|---|---|
| `(public)/` | `/` · `/explore` · `/explore/works/[id]` · `/explore/initiatives/[id]` · `/go/[slug]` · `/coupon/[token]` · `/privacy` · `/terms` | `PublicTopBar` (no tab bar) |
| `(verify)/` | `/verify` · `/verify/[code]` | the committee `AppShell` with tab 3 «Проверить» active when `getViewer()` returns a committee member with a live seat (`docs/01` §4.1, §4.4; `docs/02` §6.3, §7.16); `PublicTopBar` for everyone else |
| `(auth)/` | `/login` · `/signup` | focused auth layout |
| `auth/` (route handlers) | `/auth/callback` · `/auth/confirm` | none |
| `(app)/onboarding/` | `/onboarding` | focused (no tabs) |
| `(app)/(student)/` | `/home` · `/volunteer` · `/volunteer/new` · `/volunteer/[id]` · `/projects` · `/projects/new` · `/projects/[id]` · `/projects/[id]/edit` · `/teams/[id]` | student `TabBar` / `Rail` |
| `(app)/(teacher)/teacher/` | `/teacher` · `/teacher/initiatives` · `/teacher/initiatives/new` · `/teacher/initiatives/[id]` · `/teacher/reviews` · `/teacher/reviews/[workId]` · `/teacher/hackathons` · `/teacher/school` | teacher shell |
| `(app)/(committee)/committee/` | `/committee` · `/committee/students/[id]` · `/committee/shortlist` | committee shell |
| `(app)/(admin)/admin/` | `/admin` · `/admin/schools` · `/admin/partners` · `/admin/invites` · `/admin/campaigns` · `/admin/campaigns/[slug]` · `/admin/campaigns/[slug]/screen` | admin shell for `admin`; the teacher shell for a `school_admin` on the campaign pages (§5.13); the presenter screen is full-bleed |
| `(app)/` shared | `/me` · `/me/qr` · `/me/coupon` · `/me/certificates` · `/me/settings` · `/notifications` · `/search` · `/scan` · `/hackathons` · `/hackathons/[id]` | the caller's role shell |
| `api/` | `/api/telegram/webhook` · `/api/certificates/[code]/pdf` · `/api/export/…` (§16.1) · `/api/cron/tick` (addition) | — |
| root files | `manifest.ts` → `/manifest.webmanifest` [UNVERIFIED path] · `robots.ts` · `sitemap.ts` | — |

`/offline` is served by a rewrite to `public/offline.html` (§11.4). `/me/qr` and `/me/coupon` are focused screens (no tab bar).

- **Hackathons** live in the shared group, so one folder serves the students and the organiser (`docs/01` §4.1, §4.2, US-HACK-04/05; `docs/02` §7.13, §7.34): `/hackathons` is the student list (staff are redirected to `/teacher/hackathons`), `/hackathons/[id]` renders the student view or the organiser panel by viewer (§5.13). In the student shell `/hackathons*` lights «Проекты»; in the staff shell `src/config/nav.ts` adds `/hackathons/*` to the «События» match. `/teacher/hackathons` rows open `/hackathons/[id]`.
- **`/verify`** stays public for guests and every other role; the `(verify)` layout only picks the shell, the pages are the same and stay `noindex`. The committee's «last 10 checks» list is device-only (`localStorage` key `qadam:verify:recent`) and is cleared on sign-out with the other `qadam:*` keys (§5.14).
- **`/teacher/school` views:** `?view=teachers|students|coordinators|reports|stats|campaigns`. «Кампании» · «Науқандар» · "Campaigns" (`campaigns`, school_admin; never «Акции», which means volunteer initiatives) lists the school's campaigns and links to `/admin/campaigns` and `/admin/campaigns/[slug]` (`docs/04` §4.10); `docs/01` §4.2 and `docs/02` §7.34 carry the matching view.

### §3.3 Feature modules (`src/features/<domain>/`)

Domains: `auth`, `onboarding`, `profile`, `privacy`, `volunteer`, `attendance`, `works`, `teams`, `hackathons`, `reviews`, `committee`, `search`, `certificates`, `notifications`, `telegram`, `launch`, `admin`, `analytics`, `export`, `stats`; P7 addition: `explore`, `reports`, `jobs` (the scheduled tasks, §12.7).

| File | Contents |
|---|---|
| `actions.ts` | `'use server'` Server Actions, one per user intent (§3.6) |
| `queries.ts` | `import 'server-only'`; data loaders for Server Components (take a Supabase client, return typed rows) |
| `schemas.ts` | zod schemas shared by forms and actions |
| `*.ts` helpers | pure logic that unit tests cover (e.g. `launch/state.ts`, `launch/parse-code.ts`, `launch/inapp.ts`, `volunteer/feed-filters.ts`) |
| `components/` | data-bound client containers (forms, pollers). Presentational pieces come from `src/components/<area>/` |

Rules: a Server Component page calls `queries.ts`; a client component never imports `queries.ts` or `src/lib/supabase/admin.ts`; cross-domain imports go through a domain's `index.ts`.

### §3.4 Static assets

| Asset | Source → served | Rule |
|---|---|---|
| 3D art | `assets/art/*.png` → `public/art/<name>.webp` by `scripts/convert-art.mjs` (sharp; 512 px, quality ≈ 80; `rings` keeps 1200 px) run once in P1, output committed | `Art` (docs/02 §4.2) renders `next/image` with `unoptimized`, exact `width`/`height`; the registry `src/config/art.ts` builds paths as `/art/<name>.webp` (the four `tab-*-off` files included). The service worker caches `/art/` cache-first. Never run anything through the Vercel optimizer (5,000 transformations/month on Hobby [V]); `images.unoptimized: true` in `next.config.ts` makes that impossible by accident |
| Brand | `brand/logo/*.svg`, `brand/pattern/*.svg` → `public/brand/` | `Logo`/`Mark` draw the mark inline (docs/02 §3) |
| App icons | `brand/icons/png/*` → `public/icons/` | manifest and `<link rel="icon">` (§11.2) |
| PDF fonts | `assets/fonts/*.pdf.ttf` | read by `/api/certificates/**` and `/api/export/**`; shipped with the functions via `outputFileTracingIncludes` (§14.4) |
| zxing WASM | `node_modules/zxing-wasm/dist/reader/zxing_reader.wasm` → `public/vendor/zxing/<ZXING_WASM_VERSION>/` | copied by `scripts/copy-zxing-wasm.mjs` on postinstall; git-ignored; versioned path keeps glue and binary matched [V] |

### §3.5 Naming conventions (code)

| Thing | Convention | Example |
|---|---|---|
| Files and folders | kebab-case | `event-card.tsx`, `parse-code.ts` |
| React components | PascalCase, one per file | `EventCard`, `ScannerView` |
| Hooks | `useX` | `useQrScanner`, `usePolling` |
| Server Actions | verb + object, camelCase | `joinInitiative`, `submitWork`, `startGoogle` |
| DB access | snake_case names exactly as in SQL | `supabase.rpc('join_initiative', { p_initiative_id })` |
| Route segments | lowercase, canonical | `/teacher/reviews/[workId]` |
| i18n namespaces | camelCase feature names; keys camelCase, nested | `volunteer.join.cta`, `errors.initiative_full` |
| Env vars | `NEXT_PUBLIC_*` only for values safe in the browser | §4.1 |
| Storage paths | first folder = the entity that owns access | §9.1 |
| `data-testid` | kebab-case `<area>-<element>[-<qualifier>]` | §3.9 |

### §3.6 Server Actions contract

Every mutation is a Server Action with this shape. Authorise inside every action: a proxy matcher that skips a path also skips its actions [V].

```ts
// src/features/volunteer/actions.ts
'use server'
import { after } from 'next/server'
import { refresh } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { requireViewer } from '@/lib/auth/viewer'
import { dbError, type ActionResult } from '@/lib/errors'
import { flushTelegram } from '@/features/notifications/telegram-fanout'

const JoinInput = z.object({ initiativeId: z.string().uuid() })

export async function joinInitiative(
  input: z.input<typeof JoinInput>,
): Promise<ActionResult<{ status: 'registered' | 'waitlisted'; position: number | null }>> {
  const parsed = JoinInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: { key: 'errors.invalid_input' } }
  await requireViewer()                                   // redirects to /login when signed out
  const supabase = await createClient()
  const { data, error } = await supabase
    .rpc('join_initiative', { p_initiative_id: parsed.data.initiativeId })
    .single()
  if (error) return { ok: false, error: dbError(error) }
  after(flushTelegram)                                    // RPC may have queued notifications (§12.5)
  refresh()                                               // re-render the current route [V]
  return { ok: true, data: { status: data.status, position: data.waitlist_position } }
}
```

Rules:
1. Input: one plain object (or `FormData` parsed by the schema). Never trust a client-supplied `user_id`, `school_id`, `role` or status: the RPC derives them from `auth.uid()`.
2. Output: `ActionResult<T>`; never throw for expected failures. `redirect()` only for navigation.
3. After a mutation that can notify: `after(flushTelegram)` (§12.5). `after()` runs even if the action redirects or throws [V].
4. `refresh()` re-renders the route; `redirect()` navigates. No `revalidatePath` caching games: pages are dynamic.
5. Body limit: 1 MB [V]. Files never pass through actions (§9.3).
6. Built-in CSRF protection (Origin vs Host) [V]; do not set `allowedOrigins`.
7. Forms use React 19 `useActionState` and work before hydration where the flow is on the launch path (`/go`, `/me/coupon`).

### §3.7 Validation (zod)

- One schema per action input in `schemas.ts`; the same schema drives client-side hints.
- Mirror DB limits from `src/config/limits.ts` (e.g. title 3–120, summary ≤ 280, file ≤ 20 MB) so users see the message before the DB rejects.
- Stricter product rules that the DB does not enforce live here (e.g. pseudonym 3–20 characters with a banned-word list, application message ≤ 300 characters without URLs, emails or phone numbers; docs/01 §7).
- Normalise before sending: trim strings, lower-case emails, map Crockford `O→0`, `I/L→1` in codes.

### §3.8 Errors

The SQL raises machine keys as the exception message with an SQLSTATE: `42501` forbidden, `P0002` not found, `22023` bad input, `P0001` business rule, `PT429` rate limited (PostgREST → HTTP 429 mapping is [UNVERIFIED]: match the message `rate_limited`). The full key list is §8.13.

```ts
// src/lib/errors.ts
import type { PostgrestError, AuthError } from '@supabase/supabase-js'
export type AppError = { key: string; field?: string }
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: AppError }

import { DB_ERROR_KEYS } from './error-keys'          // generated list from §8.13

export function dbError(e: PostgrestError): AppError {
  if (DB_ERROR_KEYS.has(e.message)) return { key: `errors.${e.message}` }
  if (e.code === '42501') return { key: 'errors.forbidden' }
  if (e.code === 'PT429') return { key: 'errors.rate_limited' }
  return { key: 'errors.generic' }                     // log e.code + e.message server-side, never PII
}
export function authError(e: AuthError): AppError {
  return { key: `auth.errors.${e.code ?? 'generic'}` } // over_email_send_rate_limit, otp_expired, flow_state_not_found …
}
```

Every key has RU/KK/EN copy in `messages/*.json` under `errors.*` and `auth.errors.*`; `pnpm i18n:check` fails on a missing one. Unknown errors show `errors.generic` with a «Повторить» action.

### §3.9 `data-testid`

- Every interactive element and every state container on a phase's main flow gets one; Playwright selects only by `data-testid` or role + accessible name.
- Format: kebab-case `<area>-<element>[-<qualifier>]`: `portal-role-teacher`, `volunteer-join-button`, `scan-result-redeemed`, `coupon-card-status`.
- List items: a stable test id plus `data-id="<uuid>"` (`data-testid="initiative-card" data-id="…"`).
- Never translate or derive test ids from copy.

### §3.10 Data access rules

1. Server Components and Server Actions: `createClient()` from `src/lib/supabase/server.ts`, one per request (never a module global) [V].
2. Client components: `createClient()` from `src/lib/supabase/client.ts` (publishable key) only for uploads, scanner RPCs, polling and auth calls that must run in the browser.
3. `src/lib/supabase/admin.ts` (secret key) only in the modules listed in §1.3.
4. Types: `pnpm db:types` after every migration; pass `Database` to the client factories so RPC arguments and return rows are typed.
5. Select explicit columns, never `*`, on tables with column-level grants (§7.5).

---

## §4 Environment variables and external accounts

### §4.1 `.env.example`

```bash
# Qadam · environment template. Copy to .env.local. Never commit .env* files.

# ── App ────────────────────────────────────────────────────────────────────────
# Origin of the production deployment. No custom domain in the MVP (owner decision):
#   production: https://<project>.vercel.app · previews derive their origin in src/lib/site-url.ts
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# Test builds only, never on Vercel: Playwright's webServer build sets 1 to register the scanner test hook (§19.5).
NEXT_PUBLIC_E2E=

# ── Supabase (Dashboard → Project Settings → API Keys; local: `supabase status`) ──
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_replace_me
# Server only. Bypasses RLS. Never NEXT_PUBLIC_, never imported outside src/lib/supabase/admin.ts and scripts/.
SUPABASE_SECRET_KEY=sb_secret_replace_me

# ── Telegram (P7; @BotFather). Production only. ──
TELEGRAM_BOT_TOKEN=
# getMe() result as one-line JSON (skips getMe on every cold start); must contain "username".
TELEGRAM_BOT_INFO={"id":0,"is_bot":true,"first_name":"Qadam","username":"replace_me_bot"}
# 1–256 characters of A–Z a–z 0–9 _ - ; generate with: openssl rand -hex 32
TELEGRAM_WEBHOOK_SECRET=

# ── Scheduled jobs and analytics ──
# Vercel sends "Authorization: Bearer $CRON_SECRET" to cron targets. openssl rand -hex 32
CRON_SECRET=
# HMAC key that turns user ids into analytics actor keys (§18.8). openssl rand -hex 32
ANALYTICS_SECRET=

# ── Local scripts only (never on Vercel) ──
# scripts/rls-smoke.ts reads exactly these names (plus SUPABASE_SECRET_KEY above):
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_PUBLISHABLE_KEY=sb_publishable_replace_me
# Must equal the placeholder on line 4 of supabase/seed.sql:
SEED_PASSWORD=CHANGE-ME-local-only
# Management API (auth rate-limit script, §4.4) and hosted CLI commands. Hosted values live in the owner's
# git-ignored .env.staging.local / .env.prod.local (one per project, sourced per command: AGENTS.md › Release, §20.3):
SUPABASE_ACCESS_TOKEN=
SUPABASE_PROJECT_REF=
```

### §4.2 Where each variable lives

| Variable | Local `.env.local` | Vercel Production | Vercel Preview |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | `https://<project>.vercel.app` | unset (derived) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | local stack | `qadam-prod` project | `qadam-staging` project (§20.1) |
| `TELEGRAM_*` | optional (bot via a tunnel is not needed; test in production) | set, all three at once (P7 addition: while one is missing the webhook answers 404) | unset: the UI hides «Связать Telegram» when `TELEGRAM_BOT_INFO` is missing |
| `CRON_SECRET` | any value (call `/api/cron/tick` by hand) | set | unset (crons target production) |
| `ANALYTICS_SECRET` | set | set | set (different value) |
| `NEXT_PUBLIC_E2E` | unset (Playwright's `webServer.env` sets `1` for its own build) | never | never |
| script-only variables | set | never | never |

```ts
// src/lib/site-url.ts — server-only. VERCEL_ENV / VERCEL_BRANCH_URL / VERCEL_URL are Vercel system variables [UNVERIFIED names: check Vercel docs]
import 'server-only'
export function getSiteUrl(): string {
  if (process.env.VERCEL_ENV === 'preview') return `https://${process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL}`
  return process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
}
```

QR codes printed or projected (presenter screen, the `?print=1` poster) use `getSiteUrl()`: the canonical `NEXT_PUBLIC_SITE_URL` in production, the preview's own branch URL on a preview, where the phone QA runs (P6). Print posters from production only.

OAuth `redirectTo` never comes from `getSiteUrl()`: `startGoogle` and `startLaunchGoogle` build it from the request's own origin (§5.3), because the PKCE verifier cookie is host-only and a preview answers on several hosts (branch alias, deployment URL). `getSiteUrl()` serves QR codes, email links, Telegram links and the presenter screen.

### §4.3 External accounts (owner, about one hour on Day 1)

**Supabase**
1. Create `qadam-prod` in **Frankfurt (eu-central-1)**; store the database password in a password manager. Create `qadam-staging` the same way for Vercel previews (Free allows 2 active projects [V]). If the second slot is taken, previews point at `qadam-prod` with Telegram unset, and every migration is rehearsed on the local stack first.
2. API keys: use the publishable (`sb_publishable_…`) and secret (`sb_secret_…`) keys; never the legacy `anon`/`service_role` JWT keys (deprecated in early 2027) [V]. Send keys in the `apikey` header, never as a Bearer token [V].
3. JWT Signing Keys: if the project still uses the legacy HS256 secret, migrate to an ECC (P-256) key so `getClaims()` verifies locally without a network call [V]. Whether new projects default to asymmetric keys is [UNVERIFIED].
4. Data API: exposed schemas = `public` only (never `private`); keep `pg_graphql` disabled.
5. Auth settings: §4.4.

**Google Cloud** (Google is the main sign-in, owner decision)
1. OAuth consent screen: External, app name «Qadam», support email, scopes `openid`, `email`, `profile` only. **Publish to "In production" on Day 1**: "Testing" caps the audience at 100 test users [V]. Identity-only scopes need no verification; the app name and logo may stay hidden until brand verification, and the screen shows `<ref>.supabase.co` → `/go` carries a one-line FAQ explaining it [V, owner decision].
2. Credentials → OAuth client ID → Web application; authorised redirect URI `https://<ref>.supabase.co/auth/v1/callback`, one entry per Supabase project (prod and staging) [V].
3. Paste the client ID and secret into Supabase → Auth → Providers → Google (each project).

**Telegram** (P7)
1. @BotFather → `/newbot`; display name «Qadam»; username ending in `bot` (e.g. `qadam_school_bot`).
2. Token → `TELEGRAM_BOT_TOKEN` (Vercel Production only). `/setjoingroups` → Disable. Description and about text in RU; userpic from `brand/icons/png/icon-512.png`.
3. Commands and the webhook are set by `scripts/set-webhook.mts` (§13.1), never by hand.

**Vercel**
1. Hobby team; the GitHub repository must sit in a **personal** account (Hobby cannot connect organisation repos) [V].
2. Import the repo; Node.js 24.x; function region `fra1` (§20.2).
3. Environment variables per §4.2. Keep the default Deployment Protection on previews; the webhook and crons target production.
4. Hobby is for personal, non-commercial use [V]: the owner decides who owns the deployment (open question, §21.4).

**Email** (R20)
1. Now: a dedicated Gmail account with 2-step verification and an **app password**, entered as Supabase custom SMTP: host `smtp.gmail.com`, port 587, user = the Gmail address, password = the app password, sender name «Qadam». Daily capacity about 500 recipients and suspension risk are [UNVERIFIED]. It serves staff and committee confirmations and password resets; students sign up with Google.
2. Fallback for staff whose mail does not arrive: `/admin` confirms the account with the service role (`auth.admin.updateUserById(id, { email_confirm: true })` [UNVERIFIED API shape: check Context7]); audited.
3. Post-MVP, with a domain: Brevo free (300/day) with SPF, DKIM and DMARC [V]; switch the SMTP settings only. Built-in Supabase email is unusable: 2/hour and only to project team members [V].

### §4.4 Supabase Auth settings

| Setting | Value | Phase |
|---|---|---|
| Site URL | `https://<project>.vercel.app` (staging: its own preview alias) | P1 |
| Redirect allow-list | `https://<project>.vercel.app/**`, `https://<project>-*-<team-slug>.vercel.app/**`, `http://localhost:3000/**`. `**` also matches query strings; a URL not on the list silently falls back to the Site URL [V]. Covers `/auth/callback`, `/auth/confirm` and every `next` value | P1 |
| Providers | Google on; Email on | P1–P2 |
| Confirm email | on | P1 |
| Email OTP | 6 digits, 3,600 s expiry, 60 s between sends per user (defaults) [V] | P2 |
| Minimum password length | 8 | P2 |
| Custom SMTP | Gmail (§4.3). Enabling it in the dashboard sets the email limit to 30/hour [V]; set 100/hour | P1 |
| Templates «Confirm signup» and «Magic link» | §5.5 (code + link in one body) | P2 |
| Template «Reset password» | link `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next={{ .RedirectTo }}` | P2 |
| Rate limits, defaults (restored after the event) | sign-ups/sign-ins 30 per 5 min per IP, verify 30 per 5 min per IP, token 150 per 5 min per IP (burst 30) [V] | — |
| Rate limits, build and event window (set on Day 1 on both projects and read back, `docs/04` §3.4 and §7.1; revert after the event) | sign-ups/sign-ins ≥ 1,500 / 5 min; token (password, refresh, **PKCE exchange**) ≥ 3,000 / 5 min; verify ≥ 1,500 / 5 min; emails 100/h. A whole school shares one NAT IP, and Google callbacks exchange codes from Vercel's egress IPs [V]. Proposed values; Free maximums [UNVERIFIED]. Read the current config first: `GET https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/config/auth`, then `PATCH` the `rate_limit_*` fields [UNVERIFIED field names] | P1 (owner) |

Per-IP buckets hold at most 30 requests whatever the rate, so every client retries HTTP 429 with 1.5–3 s jittered back-off, up to 3 times. Tokens issued together expire together about an hour later (default JWT expiry 3,600 s), so the refresh burst arrives then [V]; the raised token limit covers it.

---

## §5 Auth and roles

### §5.1 Sign-in methods [F1.1, FLOW1, N7]

| Method | Offered on | Notes |
|---|---|---|
| **Google** (OAuth, PKCE) | `/`, `/login`, `/signup`; the **only** student sign-up on `/go/[slug]` (owner decision) | Google-verified email counts as a confirmed account (L2). Google blocks embedded in-app browsers with `403 disallowed_useragent` [V]: `inAppStatus(navigator.userAgent)` from `src/features/launch/inapp.ts` (client only, the `docs/04` §3.6 rules, R27; per-app markers [UNVERIFIED], recorded on the D7 device matrix) runs on `/`, `/login`, `/signup` and `/go/[slug]`; when it reports `blocksGoogle`, the open-in-browser sheet (`docs/04` §4.3: «Открыть в Chrome» via `chromeIntentUrl` on Android, menu steps on iOS, «Скопировать ссылку») replaces the Google button |
| **Email 6-digit code** (OTP) | `/`, `/login`, `/signup` (never `/go`; owner decision) | works inside in-app browsers; needs SMTP |
| **Email + password** | `/`, `/login`, `/signup` | confirmation by the 6-digit code or the link; password reset |
| Telegram | never a sign-in method in the MVP | linked after sign-up (§13.4) |

Passwords are hashed by Supabase Auth (bcrypt) and never touch our tables (N7).

### §5.2 Supabase clients

```ts
// src/lib/supabase/server.ts — Server Components, Server Actions, Route Handlers (official example [V])
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from './types'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() { return cookieStore.getAll() },
      setAll(cookiesToSet) {
        try { cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)) }
        catch { /* called from a Server Component: the proxy refreshes sessions */ }
      },
    },
  })
}
```

```ts
// src/lib/supabase/client.ts — browser
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from './types'
export const createClient = () =>
  createBrowserClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)
```

```ts
// src/lib/supabase/admin.ts — secret key, server-only modules listed in §1.3
import 'server-only'
import { createClient } from '@supabase/supabase-js'
import type { Database } from './types'
export const createAdminClient = () =>
  createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
```

| Call | Network | Use |
|---|---|---|
| `auth.getClaims()` | none with asymmetric signing keys (cached JWKS) [V] | proxy, layouts, actions: `data.claims.sub` |
| `auth.getUser()` | always calls Auth [V] | when the user record must be fresh (e.g. reading `user_metadata` after Google) |
| `auth.getSession()` | none, unverified [V] | **never** for server-side decisions |

### §5.3 Google sign-in (PKCE)

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant V as Next.js (Vercel)
  participant A as Supabase Auth
  participant G as Google
  B->>V: POST server action startGoogle(next)
  V->>A: signInWithOAuth(google, redirectTo = <request origin>/auth/callback?next=…)
  A-->>V: data.url (PKCE verifier stored in a cookie)
  V-->>B: 303 → Google account chooser
  B->>G: choose account
  G-->>A: callback
  A-->>B: 303 → /auth/callback?code=…&next=…
  B->>V: GET /auth/callback
  V->>A: exchangeCodeForSession(code)
  V-->>B: 303 → next (session cookies set) → layout routes by role / onboarding
```

```ts
// src/features/auth/actions.ts
'use server'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { safeNext } from '@/lib/auth/routes'

export async function startGoogle(formData: FormData) {
  const next = safeNext(formData.get('next'))                     // same-origin path or '/'
  const h = await headers()                                       // the request's own origin, never getSiteUrl() (§4.2):
  const origin = h.get('origin') ?? `https://${h.get('x-forwarded-host') ?? h.get('host')}`   // the PKCE cookie is host-only
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  })
  if (error) redirect(`/login?error=oauth_start`)
  redirect(data.url)
}
```

```ts
// src/app/auth/callback/route.ts (official pattern [V]; errors go to /login (R17), except next=/go/… → the campaign page with ?auth_error=)
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { safeNext } from '@/lib/auth/routes'
import { completePendingLaunchProfile } from '@/features/launch/complete-profile'
import { syncLocaleCookie } from '@/features/auth/locale'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = safeNext(searchParams.get('next'))
  const launch = next.startsWith('/go/')
  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      if (launch) await completePendingLaunchProfile(supabase, next)   // §5.15; always deletes qadam_launch, uses it only when /go/${slug} === next; never throws
      await syncLocaleCookie(supabase)                                  // NEXT_LOCALE from profiles.locale when the cookie is missing (§10.1)
      const host = request.headers.get('x-forwarded-host')
      const base = process.env.NODE_ENV !== 'development' && host ? `https://${host}` : origin
      return NextResponse.redirect(`${base}${next}`)
    }
    if (launch) {                                                       // launch: stay on the campaign page (docs/04 §3.6)
      const pkce = ['pkce_code_verifier_not_found', 'flow_state_not_found', 'flow_state_expired', 'bad_code_verifier'].includes(error.code ?? '')
      return NextResponse.redirect(`${origin}${next}?auth_error=${pkce ? 'other_browser' : 'google'}`)
    }
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.code ?? 'auth_callback')}`)
  }
  if (launch) return NextResponse.redirect(`${origin}${next}?auth_error=google`)   // no code: cancelled on Google
  const cancelled = searchParams.get('error') === 'access_denied'                 // provider cancel forwarded by Auth [UNVERIFIED]
  return NextResponse.redirect(`${origin}/login?error=${cancelled ? 'access_denied' : 'auth_callback'}`)
}
```

- `safeNext(v)`: returns `v` only if it is a string that starts with `/` and not `//` (and is not `/auth/…`); otherwise `/`.
- `startGoogle` (and P6's `startLaunchGoogle`) take the callback origin from the request (`origin` header, else `x-forwarded-host` / `host`), never from `getSiteUrl()`: the PKCE verifier cookie is host-only, and a preview answers on both its branch alias and its deployment URL; the §4.4 allow-list `https://<project>-*-<team-slug>.vercel.app/**` covers both.
- With `next=/go/<slug>` every failure returns to the campaign page: `?auth_error=other_browser` (PKCE handoff broken) or `?auth_error=google` (other errors, or no `code` because the student cancelled); `docs/04` §3.6 and §4.2 own the notices and the recovery rule.
- Otherwise `pkce_code_verifier_not_found` (no verifier cookie in this browser: supabase-js fails before any request), `flow_state_not_found`, `flow_state_expired` or `bad_code_verifier` (started in one browser, finished in another) → `/login` shows «Вход начался в другом браузере. Начните заново здесь» with a Google button (launch research; `authError()` maps all four codes to `auth.errors.flow_state_not_found`, P2). A provider cancel without a code (`error=access_denied`) → `/login?error=access_denied` «Вход отменён.»; anything else → `auth_callback`.
- The portal role segment travels in `next`: «Учитель» → `next=/onboarding?role=teacher`.
- Installed iOS home-screen apps do not share cookies with Safari [V]: the user signs in again inside the app. The OAuth round trip inside a standalone app is [UNVERIFIED]: P2 tests it on an iPhone.
- Outside the launch flow, Google metadata (`full_name`, `given_name`, `family_name`) prefills `profile_private.first_name/last_name` through the tested trigger `private.handle_new_user` (0500). Names never come from the email address.

### §5.4 Email code (OTP)

1. `/`, `/login` or `/signup` → email field → Server Action `sendEmailCode({ email, next, role })` → `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo, data: { locale } } })` on `/`, `/login` and `/signup` alike (one panel, no account enumeration: `docs/01` §4.10; P2 C10) [V launch research]. From P6 the action first calls `email_domain_allowed(email)` and refuses disposable domains with `errors.email_domain_blocked` before any email is sent (§8.8).
2. Code screen: `CodeField` with `autocomplete="one-time-code"`, `inputmode="numeric"`, 6 digits, auto-submit → `verifyEmailCode(email, token)` → `supabase.auth.verifyOtp({ email, token, type: 'email' })` [V launch research] → session → `roleHome`.
3. A new or unconfirmed address receives the «Confirm signup» template; a confirmed one «Magic link»; both carry `{{ .Token }}` [V launch research], so both templates use the same body (§5.5).
4. «Отправить ещё раз» after 60 s (per-user cooldown [V]).
5. Errors (`authError`, §3.8): `over_email_send_rate_limit`, `over_request_rate_limit`, `otp_expired`, `email_address_invalid` [V launch research].

### §5.5 Email + password, confirmation, password reset

```ts
// sign-up (Server Action)
await supabase.auth.signUp({ email, password,
  options: { emailRedirectTo: `${getSiteUrl()}/onboarding${role ? `?role=${role}` : ''}` } })   // RedirectTo [V]
```

The «Confirm signup» link points to `/auth/confirm` with a `token_hash`, which works in any browser (the default PKCE link works only in the browser that signed up) [V]:

```ts
// src/app/auth/confirm/route.ts (official pattern [V]; errors go to /login)
import { type EmailOtpType } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { searchParams, origin, host } = new URL(request.url)
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const target = URL.parse(searchParams.get('next') ?? '/', origin)
  const next = target && ['http:', 'https:'].includes(target.protocol) && target.host === host && !target.pathname.startsWith('//')
    ? `${target.pathname}${target.search}${target.hash}` : '/'
  if (token_hash && type) {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({ type, token_hash })
    if (!error) redirect(next)
  }
  redirect('/login?error=confirm_link')
}
```

Email templates (Dashboard → Auth → Email Templates; KK lines need native review). One body for «Confirm signup» and «Magic link»:

```html
<!-- Subject: Код Qadam: {{ .Token }}   (the code shows in the lock-screen notification) -->
<h2 style="font-family:Inter,Arial,sans-serif">Код для входа: {{ .Token }}</h2>
<p>Введите эти 6 цифр на странице Qadam. Код действует 1 час.</p>
<p>Qadam-ға кіру коды: <b>{{ .Token }}</b></p>
<p>Your Qadam sign-in code: <b>{{ .Token }}</b></p>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}">Войти по ссылке</a></p>
<p style="color:#66666E;font-size:13px">Если вы не запрашивали код, просто удалите это письмо.</p>
```

- After `signUp`, the check-email screen also offers «Ввести код из письма» → `verifyOtp({ email, token, type: 'email' })`.
- From P6, `signUpWithPassword` (like `sendEmailCode`, §5.4) calls `email_domain_allowed(email)` first (§8.8).
- Password reset: `supabase.auth.resetPasswordForEmail(email, { redirectTo: `${getSiteUrl()}/me/settings?section=password` })`; the «Reset password» template links to `/auth/confirm?…&type=recovery&next={{ .RedirectTo }}`; `/me/settings?section=password` calls `supabase.auth.updateUser({ password })` [UNVERIFIED signatures: check Context7].
- Template customisation on new Free projects may be limited (changelog, June 2026) [UNVERIFIED]; if blocked, keep the default wording and rely on the code entry screen.

### §5.6 Role entries and onboarding [ROLE1–ROLE4, FLOW1, F1.1]

Portal `/` (FLOW1): role segment «Ученик» · «Учитель» · «Комиссия», the auth form (Google, then email), «Зарегистрироваться» → `/signup?role=…`, «Войти как посетитель» → `/explore` (ROLE1: no account, masked RPCs only).

After any sign-in the `(app)` layout routes by `roleHome(viewer)` (§5.13). `profiles.onboarded_at is null` → `/onboarding?role=<hint>`. Onboarding ends with **one** call to `complete_onboarding` (§8.2), which sets the role once; `school_admin` and `admin` are never self-assigned (`role_not_allowed`).

| Role | Collected (docs/01 owns the screens) | `complete_onboarding` arguments | Result |
|---|---|---|---|
| student | first and last name (prefilled from Google), school (auto-skipped while BINOM is the only active school), grade (DB 1–12; UI offers 5–11, open question; self-declared here, later changed only by staff, R26), school join code (optional), terms + privacy version. **No birth-year question** (R25) | `p_role => 'student', p_first_name, p_last_name, p_school_id, p_grade, p_join_code, p_locale, p_accept_terms => true, p_privacy_version` (`p_birth_year` stays null) | onboarded; membership verified via `join_code`, `email_domain` or `campaign`, otherwise limited mode (§5.9) |
| teacher | `docs/01` J-02: legal name (last, first, patronymic optional) + terms; «Как к вам обращаются ученики?» (free text, prefilled first name + patronymic, e.g. «Гүлнара апай»); school; «Что вы ведёте?» (subject chips); «Ваша роль в школе» (Учитель · Завуч) | `p_role => 'teacher', …, p_patronymic, p_display_name, p_subjects, p_request_school_admin` (Δ2); `p_staff_title` stays optional (settings) | `teacher_status = 'pending'`; the school's school_admins get `teacher.verification_requested` (every `admin` when the school has none, Δ2); «Завуч» sets `profile_private.school_admin_requested_at`, which `/admin` lists (US-ADM-05, §5.11) |
| committee | invite code `KOM-XXXX-XXXX` (typed on `/signup?role=committee`, kept on the device, checked at onboarding step 1 by `check_committee_invite`), first and last name, optional position, terms | `p_role => 'committee', …, p_invite_code, p_staff_title` (the position) | `committee_members` row (`position` = `p_staff_title`, Δ2); `role = 'committee'` |

Display names (set by SQL): students «Аружан С.» (first name + surname initial, derived from `profile_private`, not editable: trigger `display_name_is_derived`); teachers the answer to «Как к вам обращаются ученики?» (`p_display_name`, Δ2; default first name + patronymic, «Гульнара Сериковна»), editable later in settings; committee members first + last name. Teacher subjects are keys from `src/config/subjects.ts` stored in `profiles.subjects` (Δ2) and shown on the teacher's card (US-AUTH-13). `p_locale` comes from the `NEXT_LOCALE` cookie. Guardian consent for minors is recorded by the school's school_admin, not by the student (§5.9).

### §5.7 Teacher verification [ROLE3]

1. A pending teacher sees the pending state on `/teacher` («Ждём подтверждения школы»); RLS gives them their own profile and public content only (`private.staff_school_id()` is null until verified).
2. The school's `school_admin` opens `/teacher/school` › Учителя and calls `set_teacher_status(p_user_id, 'verified' | 'rejected', p_reason)`. The teacher is notified (`teacher.verified` / `teacher.status_changed`).
3. Rejected → `reapply_teacher(p_school_id)` (3 per day). Leaving staff → `set_teacher_status(…, 'revoked')`; revoking a `school_admin` demotes them to `teacher` (admin only).
4. Approval and revocation take effect on the next request: roles are read from tables, not JWT claims (§7.2).

### §5.8 Committee invites [ROLE4]

1. `/admin/invites` → `create_committee_invite(p_institution_name, p_max_uses, p_valid_days)` returns `KOM-XXXX-XXXX` **once** (stored as sha256; `code_hint` = last 4 characters).
2. The committee member enters the code on `/signup?role=committee` (format check only; kept on the device); onboarding step 1 shows «Приёмная комиссия: {institution}» from `check_committee_invite` (Δ2 companion); `complete_onboarding` validates and counts it (shared limiter, 10 calls per hour per user).
3. `revoke_committee_member(p_user_id)` ends access and deletes their shortlists.
4. A committee member sees only students with `committee_visible = true` and only verified items (§7.4, Δ5).
5. `revoke_committee_invite(p_invite_id)` withdraws an unused code (US-ADM-06; Δ2 companion).

### §5.9 Student school membership [N9]

| Proof | How | `profiles.school_verified_via` |
|---|---|---|
| School join code | onboarding field, or later `submit_school_join_code(p_join_code)` (Δ2); the `school_admin` rotates the code with `rotate_school_join_code` (6 Crockford characters, shown once, sha256 at rest) | `join_code` |
| Email domain | confirmed email whose domain is in `schools.email_domains` (Google Workspace, open question) | `email_domain` |
| Campaign link | sign-up through `/go/[slug]` while the campaign is live and inside its registration window | `campaign` |
| Staff | `verify_student_membership(p_user_id, true)` by a verified teacher of the school or admin | `staff` |

Unverified students («limited mode») see public surfaces and their own data only; a banner offers the join code. Staff revoke membership, or decline an unverified student («Не наш ученик»), with `verify_student_membership(p_user_id, false)`: it clears `committee_visible`, revokes coordinator grants and sets `profile_private.membership_declined_at`, which takes the student out of the staff queue until any later verification clears it (Δ2). Guardian consent (`record_guardian_consent`) is recorded by the school's school_admin or `admin` (Δ2, CAP-A13); committee opt-in needs it while the student may be a minor, and needs grade ≥ 9 (Δ2, §8.3). The onboarding grade is self-declared: staff see it on every student row and correct it with `set_student_grade` (Δ2, R26); a public name also needs a reviewed work, so a teacher sees the author before anything is public.

### §5.10 Coordinator grants [ROLE5, L3]

| Scope | Granted by | Covers | Typical expiry |
|---|---|---|---|
| `initiative` | a curator of the initiative (Δ3 `private.can_curate_initiative`: the creating or approving teacher, the school's school_admin) or `admin`; the approval sheet's «Дать организатору статус координатора» calls it right after the approval, when the approver is already curator | attendance and the participant list for that initiative | the day after the event |
| `school` | the school's `school_admin` | attendance for every initiative of the school; **not** campaign coupons (R2) | end of term |
| `campaign` | the school's `school_admin`, `admin` | coupon redemption for that campaign (L3); the only way a person other than `admin` scans coupons (R2) | `redeem_ends_at + 2 h` |

`grant_coordinator(p_user_id, p_scope, p_scope_id, p_expires_at, p_note)` needs a verified student of the same school; repeating it extends the grant. `revoke_coordinator(p_grant_id)` takes effect on the next scan. The UI never adds a tab: Home shows «Открыть сканер» while a grant is live, Profile has a «Сканер» row, and the manifest has a «Сканер» shortcut (§11.1).

### §5.11 Admin bootstrap

1. `scripts/seed-hosted.ts` (P1, secret key) creates the admin account with `auth.admin.createUser({ email, password, email_confirm: true })`, sets `profiles.role = 'admin'` and `onboarded_at`, upserts the school and partners, then signs in as the admin and calls `rotate_school_join_code` to print the first join code.
2. The admin verifies the first teacher of BINOM (`set_teacher_status`) and promotes them with `set_user_role(p_user_id, 'school_admin')`.
3. Staff whose confirmation email does not arrive are confirmed from `/admin` (service role, §4.3).
4. `/admin` lists pending «Завуч» requests (teachers with `profile_private.school_admin_requested_at`, Δ2; US-ADM-05): «Назначить завучем» · «Завуч етіп тағайындау» · "Make deputy principal" → `set_user_role(p_user_id, 'school_admin')` (verify a still-pending teacher first with `set_teacher_status`); «Отклонить» · «Қабылдамау» · "Decline" → `set_user_role(p_user_id, 'teacher')`. Both clear the request (KK drafts go to `messages/kk.review.md`).

### §5.12 `src/proxy.ts`: session refresh only

Next 16 renamed middleware to **proxy**: `src/proxy.ts`, Node.js runtime only, no `runtime` option (setting it throws), constant matcher [V]. The proxy refreshes the Supabase session and redirects signed-out visitors away from app routes. It is **not** the authorisation layer: layouts, Server Actions, Route Handlers and RLS decide (research ruling).

```ts
// src/proxy.ts
import type { NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'
export async function proxy(request: NextRequest) { return updateSession(request) }
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|robots.txt|sitemap.xml|offline.html|icons/|art/|brand/|vendor/|api/telegram/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|wasm|ttf|woff2?)$).*)',
  ],
}
```

```ts
// src/lib/supabase/proxy.ts (official code [V] + Qadam's public prefixes)
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PUBLIC = ['/', '/explore', '/verify', '/go', '/coupon', '/login', '/signup', '/auth', '/privacy', '/terms', '/offline', '/dev', '/api']
const isPublic = (p: string) => PUBLIC.some((x) => p === x || (x !== '/' && p.startsWith(x + '/')))

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() { return request.cookies.getAll() },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v))   // Cache-Control: private, no-store … [V]
      },
    },
  })
  // No code between createServerClient and getClaims() (random sign-outs otherwise) [V].
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims && !isPublic(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search)
    const redirect = NextResponse.redirect(url)
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))                 // keep refreshed cookies
    return redirect
  }
  return response                                                                      // unchanged (official guidance)
}
```

- `/api/*` is "public" for the proxy: Route Handlers answer `401` themselves instead of redirecting.
- `/dev/*` (the UI gallery) is public for the proxy; every `/dev` page answers 404 in production (P1).
- The auth cookie is `sb-<project_ref>-auth-token` (chunked) [V].
- Server Actions are POSTs to the page route; authorise inside each one [V].

### §5.13 Viewer and route guards

```ts
// src/lib/auth/viewer.ts — server-only; React cache() = one profile read per request
export type Viewer = {
  id: string
  role: 'student' | 'teacher' | 'school_admin' | 'committee' | 'admin'
  schoolId: string | null
  onboarded: boolean
  teacherStatus: 'none' | 'pending' | 'verified' | 'rejected' | 'revoked'
  isStudentMember: boolean   // student + onboarded + school_verified_at (private.member_school_id())
  isStaff: boolean           // teacher | school_admin with teacher_status = 'verified'
  isSchoolAdmin: boolean
  isCommittee: boolean       // committee + committee_members.revoked_at is null
  isAdmin: boolean
  locale: 'ru' | 'kk' | 'en'
  displayName: string
  avatarPreset: string | null
  liveGrants: { scope: 'school' | 'initiative' | 'campaign'; id: string; expiresAt: string | null }[]
  grade: number | null                         // P2
  schoolVerifiedVia: 'join_code' | 'campaign' | 'email_domain' | 'staff' | null   // P2
  membershipDeclined: boolean                  // P2: profile_private.membership_declined_at is not null
  deletionRequestedAt: string | null           // P2: profile_private.deletion_requested_at
  institution: string | null                   // P2: committee_members.institution_name
  committeeSeatRevoked: boolean                // P2: committee row with revoked_at
}
export const getViewer: () => Promise<Viewer | null>            // getClaims() → profiles + own profile_private + committee_members + own live coordinator_grants
export async function requireViewer(): Promise<Viewer>          // signed out → redirect('/login?next=…')
export async function requireRole(...roles: Viewer['role'][]): Promise<Viewer>   // wrong role → redirect(roleHome); used only for intended redirects (/hackathons for staff)
export function roleHome(v: Viewer): string                     // see table
// P2 adds requireOnboarded({ roleHint }) (not onboarded → /onboarding?role=<hint>) and staffGate(viewer) (non-verified staff →
// NoAccessScreen reason="teacherPending"). A wrong role never redirects: the group layout renders NoAccessScreen
// (src/components/shell/no-access-screen.tsx, reason "wrongRole") in the viewer's own shell (docs/01 §4.3, US-AUTH-09; P2 C7).
```

| Route group | Proxy | Layout guard | Notes |
|---|---|---|---|
| `(public)` | refresh only | none | ROLE1 browsing; masked RPCs |
| `(verify)` (`/verify`, `/verify/[code]`) | refresh only (public) | none; the layout calls `getViewer()` only to pick the shell | `viewer?.isCommittee` → the committee `AppShell` (tab bar / rail, tab 3 active, «last 10 checks»); otherwise `PublicTopBar` (§3.2) |
| `(auth)` | refresh only | signed in and onboarded → a valid `next` wins, else `redirect(roleHome)`; signed in and not onboarded → `/onboarding?role=<hint>` | |
| `(app)` (all below) | signed out → `/login?next=` | `requireViewer()`; `deletionRequestedAt` set → `DeletionPendingScreen` instead of the children; renders P1's `ActivityPing` once for onboarded viewers (P2, US-FND-07); not onboarded → `/onboarding` (except `/onboarding` and `/me/settings`) | |
| `(app)/(student)` | | `requireOnboarded({ roleHint: 'student' })`; another role → `NoAccessScreen` (reason `wrongRole`) in the viewer's own shell (`docs/01` §4.3, US-AUTH-09) | limited mode renders with a membership banner; actions still fail in the DB |
| `(app)/(teacher)` | | `requireOnboarded({ roleHint: 'teacher' })`; a role other than teacher or school_admin → `wrongRole`; `/teacher` shows the pending, rejected and revoked states; every other `/teacher/*` page calls `staffGate(viewer)` (`NoAccessScreen`, reason `teacherPending`); `/teacher/school` without `isSchoolAdmin` → reason `schoolAdminOnly` | |
| `(app)/(committee)` | | `requireOnboarded({ roleHint: 'committee' })`; another role → `wrongRole`; seat revoked → «Доступ отозван» screen | |
| `(app)/(admin)` | | layout: `requireOnboarded()`; a role other than admin or school_admin → `wrongRole`; `/admin`, `/admin/schools`, `/admin/invites` and `/admin/partners` need `isAdmin` (`NoAccessScreen` otherwise); on `/admin/campaigns`, `/admin/campaigns/[slug]` and `/admin/campaigns/[slug]/screen` a `school_admin` passes only for their own school (the list filters `school_id = viewer.schoolId`, because non-draft rows of every school are readable; the detail pages compare the campaign's `school_id`) | a school_admin arrives from `/teacher/school?view=campaigns` («Кампании», §3.2), sees these pages inside the teacher shell and runs, never configures: no «Новая кампания», no settings, no danger zone (R3, `docs/04` §4.10) |
| shared `/me/**`, `/notifications`, `/search` | | `requireOnboarded()`; `/me/settings` uses `requireViewer()` only (password reset and language before onboarding) | role-specific sections |
| `/hackathons` | | `requireRole('student')`; `teacher`, `school_admin` → `redirect('/teacher/hackathons')` | student shell, tab 3 |
| `/hackathons/[id]` | | `requireViewer()`; the row is read through RLS (invisible → 404 inside the caller's shell). Students: the student view (actions need membership). Verified staff of the hackathon's school and `admin`: the student view plus the **organiser panel**: registered teams with members and submission time, materials download (signed URLs, §9.4), the status button through a confirm sheet (`announced → registration_open → in_progress → judging`; labels `docs/02` §7.34), places 1–3 and «Завершить и выдать грамоты» (`judging → finished`, Δ7) (CAP-C12, US-HACK-04/05). Anyone else who can read the row (committee, other schools' students on a public hackathon): the announcement without actions | panel writes: `set_hackathon_status`, Δ7 `finish_hackathon` (both check the same staff rule); staff shell lights «События» |
| `/scan` | | `requireViewer()`; coupon mode: a live campaign-scope grant for a live campaign, or `admin` (testing) (R2); attendance mode `?initiative=<id>`: an initiative- or school-scope grant covering it (student organisers, §17.7). Without parameters, in this order: a live campaign-scope grant, or `admin` while any campaign is live (test or live mode) → coupon mode, plus a secondary link to P3's attendance picker when the viewer also has attendance targets today; otherwise attendance targets today (live initiative- or school-scope grants) → `redirect('/scan?initiative=<id>')` (one) or P3's target picker (several); otherwise the no-permission state (P3, P6) | the no-permission state renders before the camera starts |

`roleHome`: not onboarded → `/onboarding`; `student` → `/home`; `teacher`, `school_admin` → `/teacher`; `committee` → `/committee`; `admin` → `/admin`. A valid `next` wins.

### §5.14 Sign-out and sessions

- `signOut()` action → `supabase.auth.signOut({ scope: 'local' })` (supabase-js defaults to `global`, which would end every device; P2 C1) → client `clearOfflineCaches()` (removes every `qadam:*` key from `localStorage` and `sessionStorage`: saved coupon, participant QR, launch state; keeps the device preferences `qadam-pref:*`; `/login` mounts it with `keepPrefixes: ['qadam:go:']`, so a signed-out launch visit keeps its attribution) → `/`.
- «Выйти на всех устройствах» (shared family phones) → `supabase.auth.signOut({ scope: 'global' })`: `global` is the supabase-js default, passed explicitly here (checked in P2; fallback `local`).
- Deleting a user does not revoke issued access tokens; they expire within the JWT lifetime (1 h) (data research).
- Sessions live in server-set cookies refreshed by the proxy. iOS can expire script-writable storage after 7 days without interaction [UNVERIFIED for standalone apps], which is one more reason not to keep sessions in `localStorage`.

### §5.15 Launch sign-up path (R24; `docs/04` §3.8 owns screens and copy)

Students sign up at the launch with **Google only** (owner decision); the email-code path is hidden on `/go`. The profile step comes **before** the Google redirect (orchestrator ruling).

```mermaid
sequenceDiagram
  autonumber
  participant P as Student phone
  participant V as Next.js
  participant A as Supabase Auth
  participant D as Postgres
  P->>V: GET /go/binom (presenter QR)
  V->>D: select listed columns from campaigns where slug = 'binom' (anon reads non-draft rows; Δ6 column list)
  V-->>P: landing + profile form (first name, last name, grade 5–11, terms)
  P->>V: POST startLaunchGoogle(slug, form)
  V->>V: zod, then httpOnly cookie qadam_launch with slug, names, grade, locale, privacy version (15 min)
  V->>A: signInWithOAuth(google, redirectTo …/auth/callback?next=/go/binom)
  V-->>P: 303 → Google → back to /auth/callback
  P->>V: GET /auth/callback?code=…
  V->>A: exchangeCodeForSession(code)
  V->>D: rpc complete_onboarding(p_role 'student', names, p_grade, p_campaign_slug, p_accept_terms true, …) from the cookie
  Note over D: school from the campaign · school_verified_via = 'campaign' · signup_campaign_id · coupon issued
  V->>V: delete cookie qadam_launch
  V-->>P: 303 /go/binom → holds a coupon → 303 /me/coupon?c=binom
```

1. `/go/[slug]` (Server Component, dynamic, `noindex`) reads the campaign and computes `deriveCampaignState` (`src/features/launch/state.ts`).
2. Signed out: the profile form plus one ink «Продолжить с Google» (one form, one submit). Inside a Google-blocking in-app browser the open-in-browser sheet replaces the button (`inAppStatus` from `src/features/launch/inapp.ts`, the same module as `/login` and `/signup`, R27). A ghost «Уже есть аккаунт? Войти» → `/login?next=/go/<slug>`.
3. `startLaunchGoogle` stores the validated form in the httpOnly, `Secure`, `SameSite=Lax` cookie `qadam_launch` (15 minutes; no email, nothing else; written only through P2's `encodeLaunchCookie`) and redirects to Google with `redirectTo` built from the request's own origin, like `startGoogle` (§5.3). The OAuth sign-in options carry no user metadata (`redirectTo`, `scopes`, `queryParams` only [UNVERIFIED in the stack research; check Context7]); even if they did, an existing account ignores new metadata, so the cookie is the path, and the tested trigger's metadata path stays for email sign-ups only.
4. `/auth/callback`, after a successful exchange and when `next` starts with `/go/`, calls `completePendingLaunchProfile(supabase, next)` (`src/features/launch/complete-profile.ts`): it always deletes the cookie, drops a cookie whose slug differs from `next` (`docs/04` §3.8), and calls `complete_onboarding(…, p_campaign_slug, p_school_id)` while `profiles.onboarded_at` is null (an already-onboarded account skips it). Errors are not fatal: `/go/[slug]` re-renders the matching state.
5. `/go/[slug]` with a session: holds a coupon → `/me/coupon?c=<slug>`; not onboarded (cookie expired) → the profile form → `completeLaunchProfile`; onboarded → `<ClaimNow/>` auto-submits `claimNow` → `issue_launch_coupon(slug)` (idempotent fetch or a refusal key, §8.8).
6. A GET never claims or redeems (prefetch and link previews must stay harmless).

---

## §6 Data model

The schema source of truth is the tested SQL in `supabase/` (§0.1). This section maps it; it never replaces it. Schemas: `public` (exposed through the Data API with explicit grants) and `private` (never exposed: helpers, secrets, internal tables). Extensions `pg_trgm` and `pgcrypto` live in schema `extensions`.

### §6.1 Files

| File | Contents |
|---|---|
| `20261215000100_foundation.sql` | extensions; schema `private`; default privileges revoked (new functions are not executable by `PUBLIC`, new tables not granted to `anon`/`authenticated`); utilities `private.text_array_to_text`, `normalize_tags`, `random_base32` (Crockford), `random_token` (base64url), `sha256_hex`, `canonical_email`, `try_uuid`, `escape_like`, `prefix_tsquery`, `normalize_certificate_code`, `set_updated_at` |
| `20261215000200_types.sql` | 13 canonical enums + 4 accepted additions (§6.4) |
| `20261215000300_tables.sql` | every table, constraint and index (RLS is switched on in 0600 before any grant) |
| `20261215000400_helpers.sql` | identity helpers, visibility predicates, label builders, `private.notify`, `private.audit`, `private.check_rate_limit`, `private.work_file_usage` |
| `20261215000500_triggers.sql` | `updated_at` triggers; `auth.users` → `profiles` + `profile_private` (and the L1/L2 campaign fast path); derived labels; signup counters; upload quotas; team guards; report routing; the `private.status_transitions` rows + generic transition guard |
| `20261215000600_rls.sql` | RLS on every table in `public` and `private`; grants; policies; three `security_invoker` views |
| `20261215000700_rpc_identity.sql` | onboarding, teacher verification, roles, membership, join codes, coordinator grants, committee invites, consent, participant token, Telegram linking and context, export, deletion, profile views, activity |
| `20261215000800_rpc_volunteering.sql` | waitlist promotion, initiative status, join, leave, attendance, confirmation |
| `20261215000900_rpc_works_teams.sql` | submit, withdraw, review, visibility, moderation; team applications and ownership; hackathon registration, materials, status |
| `20261215001000_rpc_certificates_coupons.sql` | certificate issue (internal), awards, revoke, verify; coupon issue (internal), `issue_launch_coupon`, `redeem_coupon`, `coupon_public_info`, `void_coupon`, `campaign_live_stats` |
| `20261215001100_rpc_read_search.sql` | guest showcase RPCs, school feed, `get_work`, `global_search`, committee search and portfolio, `stats` |
| `20261215001200_storage.sql` | five buckets and `storage.objects` policies (§9) |
| `20261215001300_api_surface.sql` | the only place that grants EXECUTE: helpers, 9 guest RPCs, signed-in RPCs, service-only RPCs |
| `20261215001400_retention.sql` | `public.run_retention()` + a `pg_cron` schedule (02:15 Asia/Almaty) |

### §6.2 ERD

Identity, school and platform tables (`school_secrets` and `participant_tokens` live in schema `private`):

```mermaid
erDiagram
  schools ||--o{ profiles : "school_id"
  schools ||--o| school_secrets : "join code hash"
  schools ||--o{ school_partners : "school_id"
  partners ||--o{ school_partners : "seals on certificates"
  profiles ||--|| profile_private : "PII, pseudonym, consent"
  profiles ||--o| committee_members : "committee seat"
  committee_invites ||--o{ committee_members : "invite_id"
  profiles ||--o{ coordinator_grants : "user_id"
  schools ||--o{ coordinator_grants : "scope school"
  profiles ||--o| participant_tokens : "personal QR"
  profiles ||--o| telegram_links : "one Telegram account"
  profiles ||--o{ telegram_link_tokens : "one-time start tokens"
  profiles ||--o{ notifications : "user_id"
  profiles ||--o{ activity_days : "DAU"
  profiles ||--o{ audit_log : "actor_id"
  profiles ||--o{ shortlists : "owner_id and student_id"
  profiles ||--o{ reports : "reporter_id"
```

Volunteering, works, teams, hackathons and certificates:

```mermaid
erDiagram
  schools ||--o{ initiatives : "school_id"
  profiles ||--o{ initiatives : "created_by"
  initiatives ||--o{ initiative_signups : "initiative_id"
  profiles ||--o{ initiative_signups : "user_id"
  initiative_signups ||--o| hours_ledger : "signup_id unique"
  initiatives ||--o{ coordinator_grants : "scope initiative"
  schools ||--o{ hackathons : "school_id"
  partners ||--o{ hackathons : "partner_id"
  hackathons ||--o{ hackathon_teams : "hackathon_id"
  teams ||--o| hackathon_teams : "one hackathon per team"
  profiles ||--o{ teams : "owner_id"
  teams ||--o{ team_roles : "roles needed"
  teams ||--o{ team_members : "team_id"
  profiles ||--o{ team_members : "user_id"
  teams ||--o{ team_applications : "team_id"
  team_roles ||--o{ team_applications : "team_role_id"
  profiles ||--o{ works : "author_id"
  teams ||--o{ works : "team project"
  works ||--o{ work_files : "work_id"
  works ||--o{ work_reviews : "review rounds"
  works ||--o| hackathon_teams : "submission_work_id"
  profiles ||--o{ certificates : "recipient_id, null after deletion"
  initiative_signups ||--o| certificates : "signup_id unique"
  works ||--o{ certificates : "project_defense"
  work_reviews ||--o{ certificates : "review_id"
  hackathons ||--o{ certificates : "hackathon and award"
```

Launch module (`coupon_claim_keys` lives in schema `private`):

```mermaid
erDiagram
  schools ||--o{ campaigns : "school_id"
  campaigns ||--o{ coupons : "campaign_id"
  profiles ||--o{ coupons : "user_id, one per campaign"
  coupons ||--o{ coupon_scans : "every scan attempt"
  profiles ||--o{ coupon_scans : "scanned_by"
  campaigns ||--o{ coupon_claim_keys : "dedupe keys"
  campaigns ||--o{ coordinator_grants : "scope campaign"
  campaigns ||--o{ profile_private : "signup_campaign_id"
```

### §6.3 Table catalogue

"Writes" names who changes rows; "RPC" means only through SECURITY DEFINER functions. Policies in detail: §7.4. Column grants: §7.5. Phase = the phase whose screens own the table (P1 creates them all).

| # | Table | Purpose [IDs] | Key columns | Phase | Writes | Read (summary) | File |
|---|---|---|---|---|---|---|---|
| 1 | `schools` | tenant root [G5] | `slug`, `name_ru/kk/en`, `city`, `email_domains[]`, `require_guardian_consent` (true), `allow_public_indexing` (false), `allow_student_photos` (false; dormant, R29), `is_active` | P1/P2 | admin | anon + authenticated (active rows) | 0300 |
| 2 | `private.school_secrets` | join-code hash [N9] | `school_id` PK, `join_code_hash`, `rotated_at` | P2 | RPC | none | 0300 |
| 3 | `partners` | organisations whose logo and seal appear on certificates [F4.2, P2.3] | `slug`, `name_*`, `kind`, `logo_path`, `seal_path` (bucket `partner-assets`), `website_url`, `is_active`, `sort_order` | P7 | admin | anon + authenticated (active) | 0300 |
| 4 | `school_partners` | which partner seals a school prints [F4.2] | PK (`school_id`, `partner_id`), `on_certificates`, `sort_order` | P7 | admin | everyone | 0300 |
| 5 | `profiles` | the school-visible card; role [ROLE1–5, F1.2] | `id` = `auth.users.id`, `role`, `school_id`, `school_verified_at/via`, `teacher_status`, `staff_title`, `display_name` (derived for students; chosen by teachers, Δ2), `avatar_preset`, `avatar_path` (dormant: never written in the MVP, R29), `grade` 1–12 (onboarding, then staff only, R26), `locale`, `bio`, `skills[]`, `interests[]` (the 12 category keys), Δ2 `subjects[]` (teachers), `committee_visible`, `onboarded_at`, `last_active_on`, `search_tsv` | P2 | trigger on sign-up; own card columns (Δ2: not `grade`, not `avatar_path`); RPC for role, school, grade, verification, opt-in | self, verified members of the school, own-school staff, committee (opted-in students), admin (P7 addition: `last_active_on` and `updated_at` are readable by nobody through the Data API, §7.5) | 0300 |
| 6 | `profile_private` | PII and privacy settings [N5, N6, N9] | `user_id` PK, `first_name`, `last_name`, `patronymic`, `full_name` (generated «Фамилия Имя Отчество»), `email` (mirror of `auth.users`), `phone`, `birth_year`, `pseudonym` (unique, case-insensitive), `author_display_default`, `notification_prefs` jsonb, `guardian_*`, `signup_campaign_id`, `terms_accepted_at`, `privacy_version`, `deletion_requested_at`, Δ2 `consent_requested_at`, Δ2 `school_admin_requested_at`, Δ2 `membership_declined_at` | P2 | own columns; RPC/trigger for consent, campaign, deletion, email | self, verified staff of the school, admin (P7 hardening: `email`, `phone`, `guardian_name` and `guardian_contact` are readable by nobody through the Data API, §7.5; P7 addition: the school_admin and admin get the parent's two from `student_guardian`, §8.3) | 0300 |
| 7 | `committee_invites` | admin-issued codes [ROLE4] | `code_hash` (sha256 of `KOM-XXXX-XXXX`), `code_hint`, `institution_name`, `max_uses`, `used_count`, `expires_at`, `revoked_at` | P2 | RPC | admin | 0300 |
| 8 | `committee_members` | one committee seat per user [ROLE4] | `user_id` PK, `invite_id`, `institution_name`, `position`, `verified_at`, `revoked_at` | P2 | RPC | self, admin | 0300 |
| 9 | `coordinator_grants` | ROLE5 status on a student [ROLE5, L3] | `user_id`, `scope`, exactly one of `school_id` / `initiative_id` / `campaign_id`, `scope_id` (generated), `granted_by`, `expires_at`, `revoked_at`, `note` | P2 | RPC | self, own-school staff, admin | 0300 |
| 10 | `initiatives` | volunteer actions [F2.1] | `school_id`, `created_by`, `proposed_by_student`, `organizer_label` (Δ3: null for student proposals), `title`, `summary`, `description`, `format`, `status`, `visibility`, `starts_at`, `ends_at`, `signup_deadline`, `location`, `online_url`, `capacity` (null = unlimited), `waitlist_enabled`, `hours_awarded`, `cover_path`, `tags[]`, `partner_ids[]`, `approved_by/at`, `registered_count`, `waitlist_count`, `search_tsv` (+ Δ3: `preferred_curator_id`, `grade_min/max`, `category`, `off_campus`, `adult_on_site`, `organized_by_school`, `curator_label`) | P3 | the student proposer while draft/pending; staff today, Δ3 curators and staff deciding a pending proposal (no status column); RPC for status | organiser, own-school staff, grant holders; members (published/completed/cancelled, school/public); any signed-in user (public + published/completed) | 0300 |
| 11 | `initiative_signups` | one row per student per initiative [F2.2, F2.3] | unique (`initiative_id`, `user_id`), `status`, `registered_at` (queue key), `attended_at`, `attendance_method`, `attendance_marked_by`, `confirmed_at/by`, `hours` (per-row override, Δ3 `set_signup_hours`), Δ3 `disputed_at`, `dispute_message` (≤ 300; readable through the table grant, never writable) | P3 | RPC | self, coordinators of the initiative (Δ3: curators and grant holders only; other teachers see counts) | 0300 |
| 12 | `hours_ledger` | confirmed hours, append-only [F1.2, F5.3] | `user_id`, `school_id`, `initiative_id`, `signup_id` (unique), `hours`, `kind` (`initiative`/`adjustment`), `note`, `approved_by` | P3 | RPC | self, own-school staff, committee (opted-in), admin | 0300 |
| 13 | `hackathons` | announcements [F3.3] | `school_id`, `partner_id`, `title`, `summary`, `description`, `status`, `visibility`, `registration_opens_at/closes_at`, `starts_at`, `ends_at`, `submission_deadline`, `min/max_team_size`, `max_teams`, `cover_path`, `tags[]`, `search_tsv` | P4 | staff (no status); RPC for status | staff, members (school/public), signed-in (public) | 0300 |
| 14 | `teams` | team calls [F3.2] | `school_id`, `owner_id`, `hackathon_id`, `name`, `description`, `is_recruiting`, `visibility`, `search_tsv` | P4 | verified student (insert), lead (update), owner/admin (delete) | members, school members (school/public), own-school staff, admin | 0300 |
| 15 | `team_roles` | roles needed [F3.2] | `team_id`, `title`, `description`, `slots`, `filled_count`, `is_open`, `sort_order` | P4 | lead | as its team | 0300 |
| 16 | `team_members` | membership [F3.2] | PK (`team_id`, `user_id`), `team_role_id`, `role_title`, `is_lead`, `joined_at` | P4 | trigger (owner) and RPC (insert); lead (update); self or lead (delete) | as its team | 0300 |
| 17 | `team_applications` | «Подать заявку в команду» [F3.2] | `team_id`, `team_role_id`, `applicant_id`, `message`, `status`, `decided_by/at`; one pending per team and applicant | P4 | RPC | applicant, team leads, own-school staff, admin | 0300 |
| 18 | `hackathon_teams` | registration and final materials [F3.3, P2.1] | `hackathon_id`, `team_id` (unique), `registered_by`, `submission_work_id`, `submitted_at`, `rank`, `score` (jury: Stage 2) | P4 | RPC; lead may delete while registration is open | members of visible teams, school members/staff, admin | 0300 |
| 19 | `works` | projects and research [F3.1, F3.4, N5] | `type`, `author_id`, `school_id`, `team_id`, `hackathon_id`, `reviewer_id`, `title`, `summary`, `body`, `subject`, `tags[]`, `links` jsonb (≤ 10, `http(s)://`), `status`, `visibility`, `author_display`, `author_label`, `cover_path`, `submitted_at`, `reviewed_at`, `last_grade`, `defended_at`, `revision_count`, `is_hidden`, `search_tsv` (+ Δ4, Δ5; P7 addition: `works_cover_path_ck`, `cover_path` starts with `<work_id>/`) | P4/P5 | author/team in `draft`/`needs_revision` (no status); RPC for status, visibility, moderation | privileged readers via RLS (author, team, own-school staff for non-drafts, admin; committee until Δ5); everyone else via masked RPCs | 0300 |
| 20 | `work_files` | file metadata [F3.1, N4] | `work_id`, `uploaded_by`, `storage_path` (unique, starts with `<work_id>/`), `file_name`, `mime_type` (N4 list), `size_bytes` ≤ 20 MB, `sort_order` | P4 | `private.can_edit_work` | as its work | 0300 |
| 21 | `work_reviews` | review rounds [F3.4, F4.1] | `work_id`, `reviewer_id`, `decision` (`needs_revision`/`reviewed`), `grade` 1–5 (required when reviewed), `comment` (required for needs_revision), `defended_at` | P5 | RPC | author, team, own-school staff, admin | 0300 |
| 22 | `certificates` | verified certificates [F4.1–F4.3] | `code` `QDM-XXXX-XXXX` (unique), `kind`, `status`, `recipient_id` (null after deletion), `school_id`, `issued_by`, `initiative_id`, `signup_id` (unique), `work_id`, `review_id`, `hackathon_id`, `title`, `recipient_name` (snapshot), `hours`, `grade`, `partner_ids[]`, `snapshot` jsonb, `pdf_path`, `issued_at`, `revoked_*` | rows P3 (confirmation), P5 (defence), P7 (hackathon, award); PDFs P7 | RPC | recipient, own-school staff, admin (committee until Δ5); `verify_certificate` for everyone | 0300 |
| 23 | `notifications` | bell + Telegram queue [F5.2, F6.2] | `user_id`, `kind` (`area.event`), `payload` jsonb, `link` (path), `read_at`, `telegram_status` (`skipped`/`pending`/`sent`/`failed`), `telegram_sent_at` | P3/P7 | `private.notify` (inside RPCs); owner updates `read_at` or deletes | owner | 0300 |
| 24 | `telegram_links` | one Telegram per account, one account per Telegram [F6.1, L6] | `user_id` PK, `telegram_user_id` (unique), `chat_id`, `username`, `linked_at`, `last_interaction_at`, `is_blocked` | P7 | service-role RPC (insert); owner (delete) | owner | 0300 |
| 25 | `telegram_link_tokens` | one-time `/start` tokens [F6.1] | `token_hash` PK, `user_id`, `expires_at` (10 min), `consumed_at`, `consumed_by_telegram_user_id` | P7 | RPC | none | 0300 |
| 26 | `campaigns` | launch campaigns [L1–L6] | `slug` (`/go/[slug]`), `school_id`, `title`, `description`, `prize_label` {ru,kk,en}, `status`, `registration_starts/ends_at`, `redeem_starts/ends_at`, `max_coupons`, `issued_count`, `redeemed_count`, `eligible_roles[]` ({student}), `require_telegram` (+ Δ6) | P6 | admin (Δ6; school_admin today); status switches via RPC (Δ6) | anon + authenticated (non-draft; Δ6: listed columns only, never `description` or `created_by`); drafts: admin, the school's school_admin | 0300 |
| 27 | `coupons` | one coupon per account per campaign [L2, L4–L6] | unique (`campaign_id`, `user_id`), `token` (22 chars, 128-bit), `status`, `issued_at`, `redeemed_at`, `redeemed_by` (volunteer ID), `voided_*` (+ Δ6) | P6 | RPC | holder, admin (tokens never reach staff screens) | 0300 |
| 28 | `coupon_scans` | every scan attempt [L4, L5] | `id` identity, `campaign_id`, `coupon_id`, `scanned_by`, `result`, `token_prefix` (unknown input only), `scanned_at` (+ Δ6) | P6 | `redeem_coupon` | own scans, the school's school_admin, admin | 0300 |
| 29 | `private.coupon_claim_keys` | cross-identity dedupe that survives account deletion [L6] | PK (`campaign_id`, `key_hash` = sha256 of `email:<canonical>` or `tg:<id>`), `coupon_id`, `key_kind`, `is_test` (Δ6: the reset removes test keys, also after account deletion) | P6 | RPC | none | 0300 |
| 30 | `shortlists` | committee shortlist [FLOW4] | unique (`owner_id`, `student_id`), `note` | P5 | owner (committee), only opted-in students | owner | 0300 |
| 31 | `reports` | «Пожаловаться» moderation reports [N9] | `reporter_id`, `target_type`, `target_id`, `school_id` (trigger), `reason`, `details`, `status`, `resolution_note`, `resolved_by/at` | P5 | reporter (insert); own-school staff/admin (status, note; Δ5: the school's school_admin or admin) | reporter, own-school staff, admin (Δ5: reporter, the school's school_admin, admin) | 0300 |
| 32 | `audit_log` | append-only audit [N8, N9] | `id` identity, `actor_id`, `actor_role`, `action` (`area.verb`), `target_table`, `target_id`, `school_id`, `details` | P1 | `private.audit` only | admin; school_admin (own school); students see committee views of themselves via `my_profile_views` | 0300 |
| 33 | `activity_days` | DAU: one row per user per Almaty day [G3] | PK (`user_id`, `day`), `role`, `school_id` | P1 | `touch_activity` | none (aggregates via `stats`) | 0300 |
| 34 | `private.participant_tokens` | personal attendance QR token [F2.3, F6.3] | `user_id` PK, `token` (22 chars, unique), `rotated_at` | P3 | RPC | none | 0300 |
| 35 | `private.rate_limits` | fixed-window per-user limiter | PK (`user_id`, `action`, `window_start`), `hits` | P1 | `private.check_rate_limit` | none | 0300 |
| 36 | `private.status_transitions` | allowed transitions per status machine | PK (`machine`, `from_status`, `to_status`), `allowed_actors` (documentation) | P1 | migration | none | 0300/0500 |
| 37 | `analytics_events` (Δ1) | first-party analytics [G3] | `event`, `actor_key` (HMAC), `role`, `school_id`, `props`, `created_at` | P1 | server code (secret key) | service role only | Δ1 |

Data minimisation built into the schema (N9): no class letter, no address, no national ID (ИИН), birth year instead of a date of birth, phone optional (staff-only in the tested SQL; readable by nobody through the Data API after P7 hardening), avatar presets or initials for every role (no photo uploads, R29), names never derived from email addresses, work files stored under neutral object names (§9.3).

### §6.4 Enums

| Enum | Values | Used by |
|---|---|---|
| `app_role` | `student` · `teacher` · `school_admin` · `committee` · `admin` | `profiles.role`, `audit_log.actor_role`, `activity_days.role`, `campaigns.eligible_roles` |
| `initiative_format` | `offline` · `online` · `hybrid` | `initiatives.format` |
| `initiative_status` | `draft` · `pending_approval` · `published` · `cancelled` · `completed` | `initiatives.status` |
| `signup_status` | `registered` · `waitlisted` · `cancelled` · `attended` · `no_show` | `initiative_signups.status` |
| `work_type` | `project` · `research` | `works.type` |
| `work_status` | `draft` · `submitted` («На проверке») · `needs_revision` («Нужна доработка») · `reviewed` («Проверено») | `works.status`, `work_reviews.decision` |
| `visibility` | `private` · `school` · `public` | initiatives, hackathons, teams, works |
| `author_display` | `name` · `pseudonym` · `anonymous` | `works.author_display`, `profile_private.author_display_default` |
| `application_status` | `pending` · `accepted` · `declined` · `withdrawn` | `team_applications.status` |
| `hackathon_status` | `announced` · `registration_open` · `in_progress` · `judging` · `finished` | `hackathons.status` |
| `certificate_kind` | `participation` · `volunteer_hours` · `project_defense` · `hackathon` · `award` | `certificates.kind` |
| `coupon_status` | `active` · `redeemed` · `void` | `coupons.status` |
| `scan_result` | `redeemed` · `already_used` · `invalid` · `not_authorized` · `campaign_closed` | `coupon_scans.result` |
| `teacher_status` (addition) | `none` · `pending` · `verified` · `rejected` · `revoked` | `profiles.teacher_status` |
| `coordinator_scope` (addition) | `school` · `initiative` · `campaign` | `coordinator_grants.scope` |
| `certificate_status` (addition) | `issued` · `revoked` | `certificates.status` |
| `campaign_status` (addition) | `draft` · `live` · `closed` | `campaigns.status` |
| `campaign_mode` (Δ6) | `test` · `live` | `campaigns.mode` (data mode; independent of `status`) |

CHECK-constrained text values (not enums):

| Column | Values |
|---|---|
| `partners.kind` | `school` · `company` · `sports_club` · `venue` · `other` |
| `profiles.school_verified_via` | `join_code` · `campaign` · `email_domain` · `staff` |
| `profiles.locale` | `ru` · `kk` · `en` |
| `profile_private.guardian_consent_method` | `school_form` · `parent_online` (reserved) · `adult_self` |
| `initiative_signups.attendance_method` | `manual` · `qr` · `walk_in` |
| `hours_ledger.kind` | `initiative` · `adjustment` (adjustments may be negative) |
| `works.links[]` | objects `{url, label, kind}` with `kind` ∈ `video` · `repo` · `other` (convention); the check enforces ≤ 10 items and `url` matching `^https?://` |
| `work_files.mime_type` | `application/pdf`, DOCX, PPTX, XLSX (OOXML types), `image/jpeg`, `image/png`, `image/webp` (N4) |
| `notifications.telegram_status` | `skipped` · `pending` · `sent` · `failed` |
| `notifications.kind` | regex `^[a-z_]+\.[a-z_]+$` (catalogue §12.2) |
| `reports.target_type` | `work` · `initiative` · `team` · `hackathon` · `profile` |
| `reports.reason` | `inappropriate` · `personal_data` · `bullying` · `plagiarism` · `spam` · `other` |
| `reports.status` | `open` · `resolved` · `dismissed` |
| `audit_log.action` | regex `^[a-z_]+(\.[a-z_]+)+$` (list §8.12) |
| `private.coupon_claim_keys.key_kind` | `email` · `telegram` |
| Δ3 `initiatives.category` | `ecology` · `helping` · `animals` · `science` · `it` · `sport` · `art` · `media` · `health` · `education` · `city` · `business` (`docs/02` §4.8; default `helping`); `profiles.interests` holds the same keys (zod, `src/config/categories.ts`) |
| Δ5 `works.hidden_reason` | `reports` · `moderation` |
| Δ6 `coupons.entry_source` · `coupon_scans.input_kind` · `coupon_scans.reason` | `screen`/`poster`/`link`/`inapp` · `token`/`short`/`unknown` · `unknown_code`/`void`/`no_grant`/`wrong_campaign`/`self_redeem`/`stopped`/`not_started`/`ended` |

### §6.5 Status machines

Three layers (0500, 0600): (1) clients cannot write status columns (column grants); (2) each RPC checks who may trigger the change; (3) the AFTER UPDATE trigger `private.enforce_status_transition()` rejects any transition missing from `private.status_transitions` with `invalid_transition` (P0001), even for `service_role`. Same-status updates are not transitions (recording a defence on a reviewed work).

| Machine (column) | Allowed transitions · who · RPC |
|---|---|
| work (`works.status`) | draft→submitted, needs_revision→submitted · author or team member · `submit_work`; submitted→draft · author/team · `withdraw_work`; submitted→needs_revision, submitted→reviewed, reviewed→needs_revision (reopen) · verified staff of the school · `review_work` |
| signup (`initiative_signups.status`) | (insert)→registered/waitlisted · `join_initiative`; registered→cancelled, waitlisted→cancelled · self · `leave_initiative`; cancelled→registered/waitlisted · self · `join_initiative`; waitlisted→registered · system · `private.promote_waitlist`; registered→attended/no_show, attended↔no_show (before confirmation) · coordinators · `mark_attendance`; confirmation freezes the row (`confirmed_at`) |
| application | pending→accepted/declined · team lead · `decide_application`; pending→withdrawn · applicant · `withdraw_application` |
| coupon | (insert)→active · `private.issue_coupon`; active→redeemed · a scanner of the campaign who is not the holder · `redeem_coupon`; active→void · school_admin/admin · `void_coupon`; void→active · admin · `void_coupon(…, p_reinstate => true)`; redeemed is terminal |
| certificate | (insert)→issued · `private.issue_certificate`; issued→revoked · issuer, school_admin, admin, or system on account deletion · `revoke_certificate`, `prepare_account_deletion`; revoked→issued · school_admin/admin · `revoke_certificate(…, p_reinstate => true)`, never one that was replaced by `reissue_certificate` or whose hours were corrected since (P7 addition) |
| teacher (`profiles.teacher_status`) | none→pending · self · `complete_onboarding`; pending→verified/rejected, verified↔revoked · the school's school_admin or admin · `set_teacher_status`; rejected→pending · self · `reapply_teacher` |
| initiative | draft→pending_approval · student organiser; pending_approval→published (approval; the approver becomes curator) and pending_approval→draft (return) · any verified staff of the school; pending_approval→draft (withdraw) · organiser; draft→published · verified staff (Δ3: a curator); draft/pending_approval→cancelled · organiser or staff (Δ3: organiser or a curator); published→cancelled · organiser or staff (Δ3: a curator only); published→completed · after `ends_at` (Δ3: also by full confirmation; a curator) · all through `set_initiative_status` |
| hackathon | announced→registration_open→in_progress→judging→finished · staff of the school · `set_hackathon_status` (Δ7: `finish_hackathon`) |
| campaign | draft→live, live→closed · the school's school_admin or admin; closed→live · admin (Δ6: through `staff_set_campaign_switches`) |

### §6.6 Naming conventions (database)

- **Tables:** snake_case, plural (`initiative_signups`). 1:1 extensions are keyed by `user_id` (`profile_private`, `telegram_links`).
- **Keys:** `id uuid default gen_random_uuid()`; append-only logs use `bigint generated always as identity` (`coupon_scans`, `audit_log`); join tables use composite PKs.
- **Foreign keys:** `<entity>_id` with an explicit `on delete` (cascade for owned rows, set null for actor columns, restrict for schools); every FK is indexed.
- **Time:** `*_at timestamptz`; Almaty calendar days as `date` (`activity_days.day`).
- **Booleans:** `is_*`, `allow_*`, `require_*`, `*_enabled`. **Counters:** `*_count`, maintained by triggers/RPCs only.
- **Search:** generated `search_tsv tsvector` with the `simple` configuration + GIN; trigram GIN on titles.
- **Viewer-safe labels:** `*_label` columns computed by triggers or the status RPC (`author_label`, `organizer_label`, Δ3 `curator_label`, Δ4 `public_author_label`); never client-writable.
- **Functions:** public RPCs are `verb_object` (`join_initiative`); helpers and internals live in `private`; every SECURITY DEFINER function pins `search_path = ''` and schema-qualifies names (asserted by test 001).
- **Constraints and objects:** checks `<table>_<what>_ck`, uniques `<table>_<what>_uq`, indexes `<table>_<cols>_idx`, policies `<table>_<operation>[_<qualifier>]`, triggers `<table>_<purpose>`.
- **Errors:** snake_case machine keys as the exception message + SQLSTATE (§8.13).
- **Migration files:** `YYYYMMDDHHMMSS_<name>.sql`, strictly increasing; one file per phase delta.

### §6.7 Phase deltas (rulings and product rules not yet in the SQL)

Each delta is one new migration written by the named phase, with its pgTAP updates (P2 adds one companion file and P7 one hardening file; both are listed below). Keep the file order; if you create files with `supabase migration new`, the timestamp must sort after the previous file. Every new table ships with RLS and explicit grants; every new function is revoked from `public`/`anon` and granted explicitly (§7.7).

**Δ1 · P1 · `20261215001500_analytics_events.sql`** [G3]
1. `public.analytics_events (id bigint identity pk, event text not null check (event ~ '^[a-z_]+$'), actor_key text, role public.app_role, school_id uuid references public.schools on delete set null, props jsonb not null default '{}' check (jsonb_typeof(props) = 'object'), created_at timestamptz not null default now())`; indexes `(event, created_at)`, `(school_id, created_at)`. RLS on, no policies; grants to `service_role` only (table and its identity sequence).
2. `create or replace function public.run_retention()`: the 0014 body plus `delete from public.analytics_events where created_at < now() - interval '180 days'`.
3. Tests: `supabase/tests/080-analytics.sql` (anon and authenticated get `42501` on select and insert). Also add `supabase/tests/005-platform.sql` (no migration): `pg_trgm` installed; `lower('ӘҒҚҢӨҰҮҺІЁ') = 'әғқңөұүһіё'`; `to_tsvector('simple','Қадам') @@ to_tsquery('simple','қадам')` (hosted projects may run a C-locale; stack research).

**Δ2 · P2 · `20261216000100_membership_consent.sql`** [N9, N5, ROLE2, ROLE3; R26, R28, R29]
1. `submit_school_join_code(p_join_code text) returns boolean`: an onboarded student with `school_id` set and no verification; sha256 compare with `private.school_secrets`; shares the `complete_onboarding` limiter (10/h); sets `school_verified_at`, `school_verified_via = 'join_code'`; notifies `membership.verified`; audits `membership.verify`. A wrong code returns `false` and is not raised: a raise would roll back the shared limiter row, so the 10/h limit would never trigger (P2 C2). The UI maps `false` to `errors.join_code_invalid`. Errors `not_a_student`, `already_verified`, `rate_limited`.
2. `record_guardian_consent`: callable only by the student's school_admin (`private.is_school_admin_of`) or `admin` (CAP-A13, R28); also notifies the student `consent.recorded` when consent is granted.
3. `profile_private.consent_requested_at timestamptz` + `request_guardian_consent() returns timestamptz` (student; once per 7 days, else `rate_limited`); the daily job batches `consent.requested` to the school's school_admins (§12.7).
4. Grade (R26, N9): `revoke update (grade) on public.profiles from authenticated`. `set_student_grade(p_user_id uuid, p_grade smallint) returns smallint`: verified staff of the student's school (`private.is_staff_of`) or `admin`; `not_a_student`, `forbidden`, `invalid_input` outside 1–12; idempotent; audited `profile.grade` with old and new values; a new grade below 9 also sets `committee_visible = false` (the existing `profiles_after_update` trigger clears shortlists), and Δ4's label refresh follows the grade. `set_committee_visibility(true)` raises `grade_too_low` (P0001) when the grade is null or below 9 (CAP-A8, US-PRIV-03), checked before the consent gate.
5. Teacher onboarding (`docs/01` J-02, US-ADM-05, US-AUTH-13): `profiles.subjects text[] not null default '{}'` (keys from `src/config/subjects.ts`, at most 15; added to the `profiles` UPDATE grant) and `profile_private.school_admin_requested_at timestamptz`. `complete_onboarding` gains `p_display_name text = null`, `p_subjects text[] = null` and `p_request_school_admin boolean = false`, read only in the teacher branch: display name = `btrim(p_display_name)` (1–60 characters, else `name_required`) or first name + patronymic as today; subjects through `private.normalize_tags`; the request sets `school_admin_requested_at = now()`. A longer argument list is a new overload, so the migration drops the 0700 function, creates the new one and re-grants EXECUTE to `authenticated` (named-argument calls such as test 040's keep working). `set_user_role` clears `school_admin_requested_at` on every call, and `p_role => 'teacher'` on a teacher with a pending request declines it instead of raising `role_change_not_supported`. The recreated `complete_onboarding` also stores the committee branch's `p_staff_title` as `committee_members.position` (≤ 120 characters). When the school has no verified school_admin, it notifies every `admin` with `teacher.verification_requested` (link `/admin`). The payload `name` is the display name (P2 C8).
6. Avatars dormant (R29): `create or replace function private.can_upload_avatar()` with a body that returns `false` (the `avatars` bucket and its 1200 policies stay; Stage 2 restores the 0400 body); `revoke update (avatar_path) on public.profiles from authenticated`. The MVP has no avatar-upload UI or code path.
7. «Не наш ученик» (`docs/01` US-ADM-03, `docs/02` §7.34): `profile_private.membership_declined_at timestamptz`. `verify_student_membership(p_user_id, false)` always sets it to `now()` (on a verified student it also revokes as before) and audits `membership.decline`; no notification row. The staff queue «Ждут подтверждения» lists students with `school_verified_at is null and membership_declined_at is null`. Any later verification (`submit_school_join_code`, staff, email domain, campaign) clears it. While it is set, the student's «Подтверди школу» card shows the declined copy (`docs/02` §7.5).
8. Tests: an unverified student verifies with the seed code `BINOM1`; a wrong code fails; a verified student gets `already_verified`; `erasyl` updating his own `grade` gets `42501`; a student calling `set_student_grade` gets `42501`; `teacher` moving `aru` (grade 9, opted in) to grade 8 turns her `committee_visible` off, and her `set_committee_visibility(true)` then raises `grade_too_low`; `teacher` (not school_admin) gets `42501` from `record_guardian_consent` and `zavuch` succeeds; a teacher onboarding with `p_display_name => 'Гүлнара апай'` gets that display name and a pending request; `private.can_upload_avatar()` is false for `admin`.

**Δ2 companion · P2 · `20261216000200_identity_gaps.sql`** (US-AUTH-07, US-ADM-06; P2 C3, C4). `check_committee_invite(p_invite_code text) returns text`: signed in and not onboarded; shares the `complete_onboarding` limiter; returns the institution for a valid, unrevoked, unexpired, not-used-up code and null otherwise (never raised for a bad code, for the reason of item 1). `revoke_committee_invite(p_invite_id uuid) returns void`: admin only; sets `revoked_at` (idempotent); error `invite_invalid`; audited `committee.invite_revoke`. Both are revoked from `public`/`anon` and granted to `authenticated` and `service_role`; test 001's guest allowlist stays at 9.

**Δ3 · P3 · `20261225000100_volunteering_rules.sql`** [F2.1–F2.3, F1.2, N9; docs/01 §3.3, §7.1–§7.4; R8, R28]
1. New `initiatives` columns: `preferred_curator_id uuid` (→ `profiles`, on delete set null); `grade_min smallint`, `grade_max smallint` (1–12, `grade_min <= grade_max`); `category text not null default 'helping'` checked against the 12 `docs/02` §4.8 keys (card and hero art; US-VOL-02, US-VOL-06, J-14); `off_campus boolean not null default false` (place «вне школы»); `adult_on_site boolean not null default false` («Взрослый будет на месте»); `organized_by_school boolean not null default false` («Организатор: школа»: cards show the school's name instead of the teacher's; F2.1 "from the school", US-VOL-06); `curator_label text` (≤ 160 characters, never granted). All except `curator_label` join the insert/update column grants.
2. Labels and guarded flags: `private.compute_organizer_label` returns null for students, so `organizer_label` is null on every `proposed_by_student` row (the migration backfills existing rows; the 0500 recompute paths keep it null). `set_initiative_status` writes `curator_label` (the approver's `display_name`) together with `approved_by`; `profiles_after_update` refreshes it when that teacher's display name changes. The card reads «Предложил ученик · куратор {curator_label}» (`docs/01` J-14, §7.1; `docs/02` §5.7.1, §7.6) and never names the student on any surface. In `private.initiatives_before_write`, a student actor cannot change `adult_on_site` or `organized_by_school` (kept at the stored value, false on insert), and `organized_by_school = true` is accepted only from the school's school_admin or `admin` (`forbidden`).
3. Curators (R28): `private.can_curate_initiative(p_initiative_id uuid) returns boolean` = `admin`, the school's school_admin, or verified staff of the school who is `created_by` or `approved_by`, written null-safe (§7.6) and granted like the other policy helpers. `private.coordinated_initiative_ids()` is redefined as the curated initiatives plus live initiative- and school-scope grants (the bare organiser and whole-school staff branches go), so `mark_attendance` and the `initiative_signups_select` policy narrow to curators, grant holders and `admin` without text changes (CAP-B7–B9). Policies: `initiatives_select` gains explicit `created_by = auth.uid()` and `school_id = private.staff_school_id()` branches, so visibility stays as today (staff still see every initiative of their school, the proposer sees their drafts); `initiatives_update` = the student proposer while `draft` or `pending_approval`, or `private.can_curate_initiative(id)`, or verified staff of the school while the row is `pending_approval` (deciding); `initiatives_delete` = drafts the caller created or curates. `grant_coordinator` and `revoke_coordinator` with initiative scope need `private.can_curate_initiative` (CAP-A14).
4. `set_initiative_status`: `→ pending_approval` organiser only, at most 2 pending proposals per student (`too_many_proposals`), notifies the preferred curator (if verified staff of the school), else the school's school_admins: `initiative.proposed`. Approving (`pending_approval → published`) or returning (`→ draft`) a proposal: any verified staff of the school; the approver becomes curator. Every other staff transition (publishing a draft, cancelling, completing): `private.can_curate_initiative`. The student organiser cancels only while `draft` or `pending_approval`. `→ published` raises `adult_on_site_required` (P0001) when `off_campus and format <> 'online' and not adult_on_site` (`docs/01` §7.1, US-VOL-06). The approval sheet first updates `adult_on_site` (allowed while `pending_approval`), then calls the RPC, then (optional toggle) `grant_coordinator(…, 'initiative', …)`.
5. Trigger `initiatives_after_change` (AFTER UPDATE of `starts_at`, `ends_at`, `location`, `online_url` while `published`): notifies registered and waitlisted students `initiative.changed`.
6. `private.promote_waitlist`: no automatic promotion within 2 h of `starts_at`.
7. `mark_attendance`: the window opens 1 h (not 2 h) before `starts_at`; `cannot_mark_self` (P0001) when the target is the caller.
8. `confirm_attendance`: `private.can_curate_initiative` (R8); only after `ends_at` (`initiative_not_finished`); a full-list confirmation (`p_signup_ids is null`) also turns remaining `registered` rows into `no_show` and the initiative into `completed`; hours are capped at 8 per student per Almaty day (the result gains `capped boolean`). Certificate kinds stay as tested (R9). The confirm sheet passes `p_hours => null`, so per-row hours from item 9 win over `hours_awarded`.
9. `set_signup_hours(p_signup_id uuid, p_hours numeric, p_reason text) returns numeric` (Must; CAP-B11, US-VOL-13, J-10 step 4): a curator of the signup's initiative (so also the school's school_admin and `admin`), only while `confirmed_at` is null (`signup_already_confirmed`, P0001; later corrections go through `adjust_hours`); 0–24 (`invalid_hours`); reason of at least 3 characters (`reason_required`); writes `initiative_signups.hours`, which `confirm_attendance` already reads through `coalesce(p_hours, signup.hours, hours_awarded)`; audited `hours.set` with the reason. It backs the `AttendanceRow` menu «Изменить часы» (`docs/02` §5.7.17, §7.20).
10. Should: `adjust_hours(p_signup_id uuid, p_hours numeric, p_note text)` (the school's school_admin, within 7 days of confirmation, takes the corrected total for the signup (0–24) and writes the difference as one `adjustment` row with `signup_id = null` (`hours_ledger.signup_id` is unique), note required, audited `hours.adjust`) and `dispute_hours(p_signup_id uuid, p_message text)` (the student, once per signup; message 3–300 characters (`reason_required`), stored on the signup (item 14, G4), never in the payload; notifies the curator `hours.dispute`).
11. Reads: `initiative_feed` is dropped and recreated (`security_invoker = true`, select re-granted) with `category`, `organized_by_school`, `adult_on_site`, `curator_label` and `matches_interests` (`category = any(` the caller's `profiles.interests` `)`); Home «Для тебя» and the feed's default order sort by `matches_interests desc, starts_at` (US-VOL-02). `showcase_initiatives` (its `returns table` changes, so `drop function` + `create`, EXECUTE re-granted to `anon`, `authenticated`; test 001's allowlist is unchanged) and `showcase_initiative` add `category`, `organized_by_school`, `adult_on_site` and `curator_label`.
12. Covers dormant (R30): `drop policy covers_insert on storage.objects` and `drop policy covers_update on storage.objects`; `revoke insert (cover_path), update (cover_path) on public.initiatives, public.hackathons from authenticated`. Tests: a teacher's `update initiatives set cover_path = …` gets `42501`; a `storage.objects` insert into `initiative-covers` by a teacher is denied.
13. Tests: in `020-volunteering.sql` the confirming caller becomes `zavuch`, and a non-curator teacher gets `42501` from `confirm_attendance`, `mark_attendance` and `set_signup_hours` and 0 rows from `initiative_signups`; grade-limit, self-marking, no-show-on-confirm and `adult_on_site_required` assertions; `set_signup_hours` then `confirm_attendance(p_hours => null)` books the per-row hours; a guest's `showcase_initiatives` row for an approved public student proposal has `organizer_label` null and `curator_label` = the approver's display name. Update `supabase/seed.sql` in the same change: the I3 attendance and confirmation block acts as `zavuch` (I3's creator and approver) instead of `g.serikovna`, otherwise `supabase db reset` fails on the seed.
14. P3 gap fills (prompts/P3 §5.5; listed under Decisions in `PROGRESS.md`):
    - G1: `set_initiative_status(→ cancelled)` sets every `registered` and `waitlisted` signup to `cancelled` after N-05 (`docs/01` §7.3).
    - G2: payloads carry what the copy needs: `signup.registered` and `signup.waitlisted` + `position`; `initiative.approved` + `name` (the approver's display name); `certificate.issued` + `hours` (the `private.issue_certificate` payload is `{code, title, kind, hours}`; every later redefinition keeps it); `coordinator.granted` + `scope`, `scope_id`, `title`, `expires_at`.
    - G3: `initiative_feed` + `waitlist_enabled`, `grade_min`, `grade_max`, `off_campus`, `my_confirmed_at`, `my_waitlist_position`; EXECUTE on `private.waitlist_position` goes to `authenticated`.
    - G4: `initiative_signups.disputed_at timestamptz` and `dispute_message text` (≤ 300), readable through the table grant and never writable.
    - G5: `mark_attendance` returns `invalid_token` with no identity when the target is not a verified student of the initiative's school.

**Δ4 · P4 · `20261225000200_works_teams_rules.sql`** [N5, N9, F3.2; R7]
1. `works.public_author_label text`: equals `author_label`, except that for `author_display = 'name'` and an author in grade ≤ 8 or without a grade (fail-closed, R7) it is the author's pseudonym. Maintained by `private.works_before_write`; recomputed when `profiles.grade`, `profiles.display_name` or `profile_private.pseudonym` change: the triggers `profiles_refresh_work_labels` (grade, display name) and `profile_private_refresh_work_labels` (pseudonym) call `private.refresh_work_public_labels`, built on the helpers `private.public_name_allowed` and `private.compute_public_author_label`. `showcase_works`, `showcase_work` and the guest branch of `global_search` return it in their `author_label` output column; `get_work` and the signed-in `works` branch of `global_search` return it too whenever the viewer is not privileged and not a verified member of the work's school (committee members without the student's opt-in, other schools), because those viewers read the work only as a public one.
2. `private.team_members_guard`: a team without a hackathon has at most 8 members (`team_full`).
3. `apply_to_team`: at most 5 pending applications per student (`too_many_applications`).
4. File names (N5, N6, N9): objects are stored as `<work_id>/<uuid>.<ext>` (§9.3), so `storage_path` carries no name. Every file object in `showcase_work` and `get_work` gains `position` (1-based, by `sort_order`). `showcase_work` returns `file_name` only when `public_author_label` is the author's display name (`author_display = 'name'` and a known grade ≥ 9); the non-privileged branch of `get_work` only when `author_display = 'name'` for schoolmates, and by the `showcase_work` rule for viewers outside the school; otherwise `file_name` is null and the UI renders a neutral label from `position` and `mime_type`: «Файл {n} · {type}» · «Файл {n} · {type}» · "File {n} · {type}" (e.g. «Файл 1 · PDF»). The author, team, staff and `admin` keep the real `file_name`.
5. Tests: a grade-7 `name` work shows the pseudonym in `showcase_works` and the name in `school_works`; a guest's `showcase_work` for a pseudonymous work and a schoolmate's `get_work` for an anonymous one return `file_name` null for every file.
6. Gap fills (prompts/P4 §5.1). G1: `apply_to_team` adds `role` (the role title) to the `team.application_new` payload (N-15). G2: `private.team_members_guard` decrements the leaver's `team_roles.filled_count` and reopens the role (US-TEAM-04). G3: `private.works_before_write` lets only the author change `author_display` (`only_author_changes_signature`) and `team_id` (`forbidden`).

**Δ5 · P5 · `20261225000300_committee_moderation.sql`** [ROLE4, F1.3, F5.1, N9; R6, R28]
1. Marks hidden from committees: `committee_student_detail` drops `grade` from `works[]` and `certificates[]`, adds `reviewer` (display name of the deciding teacher) per work and `hours_by_initiative[]` (`title`, `ends_at`, `hours`); `get_work` returns `last_grade` only to the author, team and staff; the `works_select` and `certificates_select` policies lose their committee branch (committees read works and certificates only through the audited and masked RPCs). Committee reads of `hours_ledger` stay.
2. Moderation (docs/01 §7.9): new columns `works.public_hold boolean not null default false`, `works.hidden_reason text`. Trigger `reports_after_insert`: 10 reports per user per day (`rate_limited`), no reports on own content (`cannot_report_own`), notifies the school's school_admins `report.new`; a work target gets `public_hold = true` at once; three distinct open reporters, or one `personal_data` report by verified staff, set `is_hidden = true` with `hidden_reason = 'reports'`. On a status change the reporter gets `report.resolved`; `dismissed` clears `public_hold` and a `reports` hide. `moderate_work` sets `hidden_reason = 'moderation'`. Showcase RPCs, the public branch of `global_search` and `private.can_view_work` for viewers outside the work's school (signed URLs, `get_work`) exclude `public_hold` works; members of the school and opted-in committees keep reading them until the school decides (US-MOD-01; P5).
3. Search (CAP-E6, US-SRCH-01; `docs/02` §7.34): `global_search` returns the `profiles` section only to verified staff, committee members with a live seat and `admin`; a member student gets no people (students still read schoolmates' cards through `profiles` RLS where a screen shows them: teams, applicants, works signed by name; CAP-A5).
4. School_admin-only moderation (CAP-C3, CAP-M2, R28): `moderate_work` needs the work school's school_admin or `admin`; `reports_select` = the reporter's own rows, the school's school_admin, `admin` (report details are for school_admins only, `docs/01` §7.9); `reports_update` = the school's school_admin or `admin`.
5. Defence date (`docs/01` US-TCH-04, `docs/02` §5.7.16): `review_work` gains `p_defended_on date = null` (a longer argument list is a new overload: drop the 0900 function, create the new one, re-grant EXECUTE to `authenticated`). With `p_defended => true`, `works.defended_at` = `p_defended_on` at 12:00 `Asia/Almaty` (default: today); a date after today or before the work's first submission raises `invalid_input`; the certificate snapshot carries the date. Test: a defence dated tomorrow fails with `invalid_input`; one dated yesterday sets `defended_at` to yesterday.
6. Tests: the committee gets 0 rows from `works` and `certificates`; `committee_student_detail` contains no `grade`; report auto-hold; the 11th report in a day fails; a member student (`aru`) gets 0 `profiles` rows from `global_search('Тимур')` while `teacher` gets one; `teacher` gets `42501` from `moderate_work`, reads only own reports and updates 0 `reports` rows; `zavuch` resolves a report.

**Δ6 · P6 · `20261225000400_launch.sql`** [L1–L6, ROLE5, D5, D7; R1–R3, R10]. **`docs/04` §5 holds the SQL bodies**; this list fixes the names:
1. Enum `campaign_mode`; `campaigns.mode` (default `test`), `live_since`, `issuance_paused`, `redeem_location` jsonb {ru,kk,en}, `initiative_id` (the coordinators' initiative, for their hours).
2. `coupons.short_code` (8 Crockford characters, unique across campaigns, shown `XXXX-XXXX`), `is_test`, `time_to_coupon_ms`, `entry_source`.
3. `coupon_scans.reason`, `input_kind`, `self_repeat`, `is_test`, `server_ms`, `client_latency_ms`; partial unique index `coupon_scans_one_redeemed (coupon_id) where result = 'redeemed'`; on `coupons` the index `coupons_campaign_redeemer_idx (campaign_id, redeemed_by) where status = 'redeemed'` (P7 addition).
4. `private.blocked_email_domains`, `private.gen_short_code()`, `private.can_scan_campaign(p_campaign_id)` = a live campaign-scope grant **or** `admin` (R2: the school_admin and teacher branches of the `docs/04` §5.7 draft are dropped); `private.coordinated_campaign_ids()` rewritten on top of it, so `coupon_public_info` and `campaign_live_stats` follow the same rule (`campaign_live_stats` additionally admits the school's school_admin for counters).
5. `private.issue_coupon` (P6 version): honours `issuance_paused`, requires the campaign's school (`not_eligible`; P7 addition: also for a student whom the school has declined and not verified since), blocks disposable domains (`email_domain_blocked`), writes `short_code` and `is_test`.
6. `redeem_coupon(p_token text)` keeps name and parameter; result `(result, reason, redeemed_at, seconds_since_redeemed, redeemed_by_me, redeemed_by_name, holder_first_name, holder_grade, campaign_title, campaign_id, is_test, scan_ref)`; accepts a URL, a bare token or a backup code (`redeem_coupon_short` limiter, 30/min); counters move only when `coupons.is_test = (campaigns.mode = 'test')`.
7. New RPCs (§8.8): `email_domain_allowed`, `report_scan_latency`, `report_time_to_coupon`, `staff_set_campaign_switches`, `staff_issue_probe_coupon`, `staff_find_coupons`, `staff_export_campaign`, `admin_set_campaign_mode`, `admin_reset_campaign_test_data`. `void_coupon` and `campaign_live_stats` keep their signatures with P6 bodies (voiding needs a reason of ≥ 3 characters, `reason_required`; a test-mode probe at the cap raises `out_of_stock`; P7 addition: outside a running campaign it raises `campaign_closed`).
8. Campaign INSERT/UPDATE policies: `admin` only; audit trigger `campaign.create` / `campaign.update`.
9. `run_retention()` (`create or replace` with the full Δ1 body): `coupon_scans` rows deleted 90 days after their campaign's `redeem_ends_at` instead of 180 days after the scan (P7 addition: and never sooner than 90 days after the scan itself, which alone counts when the campaign has no end).
10. Campaign reads (N6; `docs/04` §5.2 defines `description` as admin notes): `revoke select on public.campaigns from anon, authenticated`, then `grant select (id, slug, school_id, title, prize_label, status, registration_starts_at, registration_ends_at, redeem_starts_at, redeem_ends_at, max_coupons, issued_count, redeem_location, issuance_paused, mode) on public.campaigns to anon`; `authenticated` gets the same list plus `redeemed_count`, `eligible_roles`, `require_telegram`, `initiative_id`, `live_since`, `created_at`, `updated_at`. `description` and `created_by` are readable by nobody through the Data API (no MVP screen shows them; the `docs/04` §7.2 form has no description field); the insert/update grants stay as tested. Keep `id`, `school_id` and `status` in both lists: the `campaigns_select`, `coordinator_grants_select` and `coupon_scans_select` policies read them as the caller. Clients select explicit columns (§3.10).
11. Re-apply grants after recreating functions. Tests: `001-schema-security.sql` (guest allowlist grows to 10 with `email_domain_allowed`), `040-launch-coupons.sql` (new result columns; a school-scope grant gets `not_authorized`; `anon` selecting `description` gets `42501`, selecting the listed columns of `launch` works), the new `041-launch-p6.sql` (every DB-C, DB-R and DB-A case of `docs/04` §8.2), `scripts/rls-smoke.ts` (assert `redeemed_by_me` on a retry).

**Δ7 · P7 · `20261225000500_jobs_notifications.sql`** [F5.2, F6.2, F4.1]
1. `claim_telegram_batch(p_limit int default 50) returns table (notification_id uuid, user_id uuid, kind text, payload jsonb, link text, chat_id bigint, locale text, role public.app_role)`, service role only: picks `telegram_status = 'pending'` rows oldest first with `for update skip locked`; skips the batched kinds `initiative.new`, `team.recruiting`, `hackathon.registration_open`, `membership.requested`, `consent.requested` (the daily batch task sends those, §12.5); during quiet hours 22:00–08:00 Asia/Almaty returns only `report.new` rows whose reason is `bullying`; marks rows older than 48 h `skipped`; marks the returned rows `sent` with `telegram_sent_at = now()` (the sender corrects that, §12.5 item 6). P7 addition: `p_limit` is kept between 1 and 200, and the rows come ordered by person and time. It also marks as `skipped`: `report.resolved` and `hours.dispute` (in-app only); `initiative.reminder` rows whose event already started; rows of users who have since unlinked, blocked the bot, turned Telegram off or muted the kind. `work.submitted` waits while 3 were already sent to that user in the last hour, then goes out merged. Helpers: `private.telegram_now()` (honours `set local qadam.now` in tests) and `private.is_quiet_hours(timestamptz)`.
2. `private.job_runs (task text primary key, last_run_at timestamptz not null)` + `claim_job(p_task text, p_every interval) returns boolean` (service role): true at most once per period, so repeated scheduler ticks are harmless (§12.7). P7 addition: `invalid_input` for a name outside `^[a-z0-9_]{1,40}$` or a period that is not positive.
3. `enqueue_notifications(p_user_ids uuid[], p_kind text, p_payload jsonb, p_link text) returns int` (service role): calls `private.notify` for each user, so scheduled jobs reuse the Telegram-eligibility and mute rules. P7 addition: each existing person once, their number is the answer; `invalid_input` for a kind that is not `area.event`, a payload that is no object, or a link that does not start with `/` or is longer than 300 characters.
4. `finish_hackathon(p_hackathon_id uuid, p_places jsonb)` (staff of the school, admin): `judging → finished`; sets `hackathon_teams.rank` for places 1–3; issues `hackathon` certificates to members of teams with a final submission and `award` certificates for places 1–3 (idempotent through `certificates_hackathon_uq`). P7 addition: `p_places` = `{"1": team_id, "2": …, "3": …}`, each optional; a placed team has handed in and holds one place (`invalid_input`). Returns `{status, places, certificates, issued}`: all certificates of the hackathon and those of this call. Before `judging`, and with other places once places are recorded for a finished one, it raises `invalid_transition`. Only students whom the team's school still confirms get certificates (G1). The snapshot of an `award` holds `place`. Audited `hackathon.status`.
5. Tests (`700-jobs-notifications.sql`): `authenticated` cannot execute 1–3; the quiet-hours and batched-kind filters; `finish_hackathon` twice issues nothing new.

**P7 hardening · P7 · `20261225000600_p7_hardening.sql`** (prompts/P7 §5.3; tests `710-p7-hardening.sql`, `711-p7-gaps.sql`, `720-capability-matrix.sql`):
1. `profile_private` SELECT for `authenticated` becomes a column list without `email` and `phone` (CAP-A7, US-QA-01) and without `guardian_name` and `guardian_contact` (P7 addition, G2): owners read their email from the Auth session and everything from `export_my_data()`; staff keep legal names; the school_admin of the student's school and `admin` read the parent's name and contact through the new `student_guardian(p_user_id uuid)` (§8.3). Every new `profile_private` column needs its own `grant select (col)` (§7.7).
2. `private.can_view_certificate_owner` = the holder, verified staff of the holder's school, or `admin`; committees never get PDFs (US-CERT-02; Δ5 had removed only their `certificates_select` branch).
3. `admin_health()` → jsonb, admin only (granted to `authenticated`, checked inside): server time, last job runs, the Telegram queue, `errors_24h`, storage bytes (`/admin` health card).
4. `reissue_certificate(p_code text, p_reason text, p_hours numeric = null, p_title text = null)` → text: the school's school_admin within 7 days of issue, `admin` any time. It revokes the old row with `revoke_reason` 'reissued: …', releases the old row's idempotency keys (signup, defence, hackathon), issues the replacement and books any hours difference as an `adjustment` row, computed like `adjust_hours` from what the ledger already holds for the signup, and copies the corrected total to `initiative_signups.hours`. Error `correction_window_closed`; audited `certificate.reissue`. A row revoked as `reissued:` is never reinstated; P7 addition: `revoke_certificate` itself refuses that (`invalid_transition`, G6), as it does a second revocation and the return of a certificate whose hours were corrected since (G9). `reissue_certificate` also replaces a revoked certificate that has no replacement yet (G9), takes the hours from the ledger when `p_hours` is missing, and keeps `place` and `defended_on` of the snapshot (G5).
5. `showcase_hackathons` adds `min_team_size`, `max_team_size` and `results` (places 1–3 by team name, only when `finished`; `docs/01` §7.8); its return type changes, so the function is dropped and recreated with EXECUTE for `anon`, `authenticated`, `service_role` (test 001's allowlist is unchanged). P7 addition: `results` = `[{place, team}]`, null before the finish; a hackathon whose `registration_open` is outside its window comes back as `announced` (G4).
6. P7 addition (G3, N9): `profiles` SELECT for `authenticated` becomes a column list without `last_active_on` and `updated_at`: when a person was here last is no part of the card. Every new `profiles` column needs its own `grant select (col)` (§7.7).
7. P7 addition (G7, N5): trigger `teams_before_rename` keeps the name of a team from the start of its hackathon on (`team_frozen`; not for `admin`), because guests read the names on places 1–3.
8. P7 addition (G8): `issue_award_certificate` answers the same award (issuer, student, title; no hackathon) within two minutes with the first code instead of a second award.
9. P7 addition (G10, US-PRIV-04): check `works_cover_path_ck`: `works.cover_path` is null or starts with `<work_id>/`, because the deletion of an account removes covers with the secret key. Paths elsewhere were set to null.
10. P7 addition (G11, US-CERT-04): `adjust_hours` refuses with `invalid_transition` while a certificate of the signup is valid; the hours are then corrected together with it (`reissue_certificate`). `adjust_hours`, `reissue_certificate` and the return of a revoked certificate hold the row of the signup, so two people at once cannot leave different numbers on the certificate and in the ledger.

Product rules deliberately **not** enforced in the database in the MVP (app-level or Stage 2): pseudonym banned words and 3–20 length (zod; DB allows 2–32), application message rules (zod), application expiry after 14 days (Stage 2), a curator exceeding capacity for walk-ins (raise `capacity` first: `initiatives_capacity_ck` forbids overflow), the yearly `volunteer_hours` summary certificate (Stage 2, R9).

### §6.8 Views (all `security_invoker = true`, select granted to `authenticated`)

| View | Columns | Inherits RLS of |
|---|---|---|
| `initiative_feed` | `id`, `school_id`, `title`, `summary`, `format`, `status`, `visibility`, `starts_at`, `ends_at`, `signup_deadline`, `location`, `capacity`, `registered_count`, `waitlist_count`, `hours_awarded`, `cover_path`, `tags`, `organizer_label`, `proposed_by_student`, `spots_left`, `is_full`, `my_signup_status` (+ Δ3 `category`, `organized_by_school`, `adult_on_site`, `curator_label`, `matches_interests`; + P3 gap G3: `waitlist_enabled`, `grade_min`, `grade_max`, `off_campus`, `my_confirmed_at`, `my_waitlist_position`) | `initiatives`, `initiative_signups` |
| `hours_totals` | `user_id`, `total_hours`, `confirmed_events`, `last_entry_at` | `hours_ledger` |
| `team_calls` | `id`, `school_id`, `owner_id`, `name`, `description`, `hackathon_id`, `created_at`, `open_roles`, `open_role_titles` (recruiting teams only) | `teams`, `team_roles` |

The student feed (F2.1) filters `initiative_feed` by date range (`starts_at`), `format` and places (`is_full`, `spots_left`); after Δ3 also by organiser («Кто организует»: Школа = `organized_by_school`, Ученики = `proposed_by_student`, Учителя = neither) and `category`, and orders «Для тебя» by `matches_interests desc, starts_at` (US-VOL-02). Cards render the school's name (from `schools`, readable by everyone) when `organized_by_school`, «Предложил ученик · куратор {curator_label}» when `proposed_by_student`, else `organizer_label`; «Взрослый будет на месте» shows when `adult_on_site`.

### §6.9 Seed data

**Local (`supabase/seed.sql`, runs on `supabase db reset`; never on a hosted project).** Password placeholder `CHANGE-ME-local-only` set on line 4 (`SEED_PASSWORD` must match). Users are inserted into `auth.users` with a `test_identifier` for the Basejump helpers.

| Group | Rows |
|---|---|
| School | BINOM (`slug` `binom`, Астана), join code `BINOM1` (hashed) |
| Partners | BINOM, BI Group (active, on certificates); FC «Астана», «Барыс Арена» (inactive: future partners, P2.3) |
| Staff | `admin@qadam.test` (admin) · `zavuch@binom.test` (school_admin «Айдос Маратович») · `g.serikovna@binom.test` (verified teacher) · `new.teacher@binom.test` (pending) |
| Students | `aru` (grade 9, verified, guardian consent, committee opt-in, pseudonym «Star-9») · `timur` (10; campaign + school coordinator) · `dana` (11) · `erasyl` (7, unverified) · `vol2`–`vol5` (campaign coordinators) · `s1`–`s4` · `stranger` (signed up, not onboarded) |
| Committee | `admissions@demo-university.test` (Demo University, invite `KOM-DEMO-0001`) |
| Volunteering | a full 3-seat initiative with a waitlist, a public online one, a past one with attendance and one confirmation, a draft, a student proposal pending approval |
| Projects | hackathon «BINOM × BI Group Smart City Hack» (registration open), 2 teams with roles and an application, 6 works in every status (one public reviewed pseudonymous, one anonymous team work with a defence → 3 `project_defense` certificates) |
| Launch | campaign `launch` (live, 300 coupons), 5 campaign grants, 3 coupons (one redeemed with an `already_used` repeat, one voided) |

**Hosted (`scripts/seed-hosted.ts`, P1; secret key).** Upserts the school (with `name_kk`/`name_en`), the four partners and `school_partners`; creates the admin account; signs in as the admin to call `rotate_school_join_code`; prints the admin password and the join code once. `--demo` (staging only) also creates demo teachers and students through the Admin API and onboards them with `complete_onboarding`. Partner logos and seals are uploaded later from `/admin/partners`. Load-test users are created by `scripts/launch/seed-load.ts` (Admin API, `email_confirm: true`, `@example.com` addresses, owner decision) and removed by `scripts/launch/cleanup-load.ts`.

---

## §7 Access model

### §7.1 Role resolution (private schema helpers)

Roles are read from tables on every request by `stable security definer` helpers in schema `private` (0400), wrapped as `(select private.fn())` in policies so Postgres evaluates each once per statement. The JWT carries no app role.

| Actor | Condition (read from tables) | Helper |
|---|---|---|
| Guest | no session (`anon`) | — |
| Limited user | signed in, but not onboarded; or a student without `school_verified_at`; or a teacher with `teacher_status <> 'verified'`; or a committee member whose seat is revoked | (all helpers null/false) |
| Student (member) | `role = 'student'`, `onboarded_at` and `school_verified_at` set | `private.member_school_id()`, `private.is_student()` |
| Coordinator | a member student with a live row in `coordinator_grants` (`revoked_at is null`, `expires_at` null or future) | `private.coordinated_initiative_ids()` (Δ3: curated initiatives + live grants), `private.coordinated_campaign_ids()` |
| Teacher (staff) | `role in ('teacher','school_admin')` and `teacher_status = 'verified'` | `private.staff_school_id()`, `private.is_staff_of(school_id)` |
| School admin (завуч) | `role = 'school_admin'` (always verified: CHECK) | `private.school_admin_school_id()`, `private.is_school_admin_of(school_id)` |
| Committee | `role = 'committee'` and an un-revoked `committee_members` row | `private.is_committee()`, `private.committee_visible_student_ids()` |
| Admin | `role = 'admin'` (seeded, never self-assigned) | `private.is_admin()` |

Other helpers: `private.my_role()`, `my_team_ids()`, `my_led_team_ids()` (owner or `is_lead`), `staff_visible_user_ids()` (every profile of the staff member's school), `can_upload_avatar()` (Δ2: always false, R29), `can_manage_initiative(id)` (cover uploads), Δ3 `can_curate_initiative(id)` (the creating or approving teacher while verified staff of the school, the school's school_admin, admin; R28), `can_view_work(id)` (the single rule for works, their files and Storage), `can_edit_work(id)` (author or team member while `draft`/`needs_revision`), `can_view_certificate_owner(recipient_id)` (P7 hardening: the holder, verified staff of the holder's school, admin; never committees). Label builders: `student_display_name(first, last)`, `compute_author_label(author_id, display)`, `compute_organizer_label(user_id)`.

### §7.2 No Custom Access Token Hook

The hook is available on Free [V], but the MVP does not use it:
1. JWT claims stay stale until the token refreshes (up to 1 h) [V]: wrong for "revoke this volunteer's scanner now" and "teacher approved, publish now".
2. A failing hook blocks every sign-in [V]: unacceptable on launch day.
3. School-scoped checks need table reads anyway; `user_metadata` must never drive authorisation.

Next.js route guards read the caller's profile once per request (`getViewer`, React `cache()`, §5.13). Stage 2 may add the hook only for a non-authoritative routing hint; RLS would still ignore it.

### §7.3 Two-tier read model [N5, N6, N9, ROLE1]

`author_display` (N5) cannot be enforced by row policies alone: whoever can read a `works` row can read `author_id`. So:

| Data | Privileged path: base table + RLS | Masked path: allowlisted SECURITY DEFINER RPCs |
|---|---|---|
| Works | author, team, own-school staff (not drafts), admin; committee until Δ5 | `showcase_works`, `showcase_work` (everyone: reviewed + public), `school_works`, `get_work` (members: reviewed + school/public; author masked by `author_display`) |
| Work files | as works (`work_files` RLS) | file lists inside `showcase_work` / `get_work` (Δ4: a neutral «Файл 1 · PDF» label instead of the file name unless the work is signed by name); downloads through signed URLs allowed by `private.can_view_work()` (§9.4); object paths carry no names (§9.3) |
| Initiatives | organiser, coordinators, staff, admin; members of the school; any signed-in user for public + published | `showcase_initiatives`, `showcase_initiative` (everyone) |
| Hackathons | staff, members, signed-in users (public) | `showcase_hackathons` (everyone) |
| Profiles | self, verified members of the same school (card), own-school staff, opted-in students for committees, admin (P7 addition: never `last_active_on` and `updated_at`) | `committee_search`, `committee_student_detail` (audited), `global_search` (people only for staff, committee and admin, Δ5) |
| PII (`profile_private`) | self, own-school verified staff, admin (P7 hardening: `email`, `phone`, `guardian_name` and `guardian_contact` are readable by nobody through the Data API; P7 addition: the school_admin and admin get the parent's two from `student_guardian`) | legal name for committees only in `committee_student_detail` (audited) |
| Certificates | recipient, own-school staff, admin; committee until Δ5; cached PDFs (P7 hardening): holder, staff of the holder's school, admin, no committee | `verify_certificate(code)` for everyone |

Guests never read base tables except `schools`, `partners`, `school_partners` and non-draft `campaigns` (Δ6: listed columns only). Views are `security_invoker` and never widen access (test 001).

### §7.4 RLS matrix

S select · I insert · U update · D delete · RPC = only through SECURITY DEFINER functions · "=" same as the column on the left · "–" none (tables without a grant answer `42501`, others return zero rows). Deltas are marked Δn.

| Table | Guest | Limited¹ | Student² | + Coordinator | Teacher³ | + School admin | Committee | Admin |
|---|---|---|---|---|---|---|---|---|
| `schools`, `partners` | S active | S active | S active | = | S active | = | S active | S all · I U D |
| `school_partners` | S | S | S | = | S | = | S | S I U D |
| `profiles` | – | S own · U own⁴ | S own + verified members of the school · U own⁴ | = | S whole school (incl. pending) · U own | = | S opted-in verified students · U own | S all · U own; role changes RPC |
| `profile_private`⁸ | – | S U own⁵ | S U own⁵ | = | S school · U own | = | S U own (students: RPC, audited) | S all · U own |
| `committee_invites` | – | – | – | – | – | – | – | S · RPC |
| `committee_members` | – | – | – | – | – | – | S own | S · RPC |
| `coordinator_grants` | – | S own | S own | = | S grants of the school · RPC (initiative scope; Δ3: curator only) | RPC (school, campaign scope) | – | S · RPC |
| `initiatives` | RPC | S public published | S school (published, completed, cancelled; school/public) + public · I draft · U own (draft, pending, published⁶) · D own drafts | + S coordinated | S school, any status · I · U school · D drafts · status RPC (Δ3: U and D curated⁷, U also pending proposals while deciding) | S school · I · U D school · status RPC | S public published | S I U D |
| `initiative_signups` | – | S own | S own · writes RPC | + S coordinated | S school (Δ3: curated only⁷) | S school | – | S |
| `hours_ledger` | – | S own | S own | = | S school | = | S opted-in | S |
| `hackathons` | RPC | S public | S school/public | = | S school + public · I U · D announced · status RPC | = | S public | S I U D |
| `teams` | – | S own | S own + school (school/public) · I · U lead · D owner | = | S school | = | – | S · D |
| `team_roles` | – | as `teams` | as `teams` · I U D lead | = | as `teams` | = | – | as `teams` |
| `team_members` | – | as `teams` | as `teams` · U lead · D self or lead · I RPC/trigger | = | as `teams` | = | – | as `teams` |
| `team_applications` | – | S own | S own + led teams · writes RPC | = | S school | = | – | S |
| `hackathon_teams` | – | S own | S visible teams + school hackathons · D lead while registration open · I U RPC | = | S school | = | – | S |
| `works` | RPC | S own | S own/team · I draft · U own/team in draft, needs_revision · D own · schoolmates RPC | = | S school (not drafts) · review + moderation RPC | = | S opted-in reviewed school/public; **Δ5: RPC only** | S · D |
| `work_files` | RPC | as `works` | as `works` · I U D while editable | = | as `works` | = | as `works` (Δ5: RPC only) | S · D |
| `work_reviews` | – | – | S own/team works | = | S school · writes RPC | = | – | S |
| `certificates` | RPC verify | S own | S own | = | S school · issue/revoke RPC | + reinstate RPC | S opted-in issued; **Δ5: RPC only** | S |
| `notifications` | – | S · U `read_at` · D own | = | = | = | = | = | = |
| `telegram_links` | – | S D own | S D own | = | S D own | = | S D own | S D own |
| `telegram_link_tokens` | – | RPC | RPC | = | RPC | = | RPC | RPC |
| `campaigns` | S non-draft (Δ6: column list) | S non-draft | S non-draft | = | S non-draft | S own school incl. draft · I U today; **Δ6: switches RPC only** | S non-draft | S I U (Δ6: S without `description`, `created_by`) |
| `coupons` | – | S own | S own · writes RPC | redeem RPC (Δ6: campaign scope) | – | void RPC | – | S |
| `coupon_scans` | – | – | – | S own scans | – | S school's campaigns | – | S |
| `shortlists` | – | – | – | – | – | – | S I U D own (opted-in students) | – |
| `reports` | – | S own · I | S own · I | = | S U school (Δ5: S own · I) | S U school | S own · I | S U |
| `audit_log` | – | – | own committee views via `my_profile_views` | = | – | S school | – | S |
| `activity_days` | – | RPC | RPC | = | RPC | = | RPC | RPC |
| `analytics_events` (Δ1) | – | – | – | – | – | – | – | service role |
| `private.*` | – | – | – | – | – | – | – | functions only |

¹ Limited: §7.1. Pending teachers and unverified students see only their own profile (test 010).
² Student: onboarded and school-verified (`private.member_school_id()`).
³ Teacher: `teacher`/`school_admin` with `teacher_status = 'verified'`.
⁴ Own card columns only (§7.5); students cannot change `display_name` (trigger `display_name_is_derived`); Δ2 revokes `grade` (staff use `set_student_grade`, R26) and `avatar_path` (R29).
⁵ Own columns only (§7.5); `birth_year` is locked once set (trigger `birth_year_locked`).
⁶ Δ3: a student proposer edits only while `draft` or `pending_approval`.
⁷ Δ3 `private.can_curate_initiative`: the creating or approving teacher (while verified staff), the school's school_admin, admin. Other teachers keep reading every initiative of the school with its counts, not its participant list (R28).
⁸ P7 hardening: the rows stay as shown, but the SELECT grant becomes a column list without `email`, `phone`, `guardian_name` and `guardian_contact`, so nobody reads those four columns through the Data API (owners: the Auth session and `export_my_data()`; P7 addition: the parent's name and contact for the school_admin and admin: `student_guardian`, §8.3).

The service role bypasses RLS but still needs privileges: 0600 grants it everything on `public` tables and sequences. Storage policies: §9.2.

### §7.5 Grants

New tables are **not** exposed to the Data API automatically (new projects since 2026-05-30, all projects since 2026-10-30): without a grant, supabase-js returns `42501 permission denied` [V]. 0100 also revokes default EXECUTE and table privileges, so every object is granted explicitly.

Writable columns for `authenticated` (everything else is select-only or RPC-only; status columns are never granted):

| Table | INSERT columns | UPDATE columns | DELETE |
|---|---|---|---|
| `schools`, `partners`, `school_partners` | all (RLS: admin) | all (RLS: admin) | yes (RLS: admin) |
| `profiles` | — (trigger) | `display_name`, `avatar_preset`, `avatar_path` (Δ2: revoked, R29), `grade` (Δ2: revoked, R26), `locale`, `bio`, `skills`, `interests`, `staff_title` (+ Δ2 `subjects`) | — |
| `profile_private` | — (trigger) | `first_name`, `last_name`, `patronymic`, `phone`, `birth_year`, `pseudonym`, `author_display_default`, `notification_prefs`, `guardian_name`, `guardian_contact` | — |
| `initiatives` | `school_id`, `title`, `summary`, `description`, `format`, `visibility`, `starts_at`, `ends_at`, `signup_deadline`, `location`, `online_url`, `capacity`, `waitlist_enabled`, `hours_awarded`, `cover_path`, `tags`, `partner_ids` (+ Δ3 `preferred_curator_id`, `grade_min`, `grade_max`, `category`, `off_campus`, `adult_on_site`, `organized_by_school`; the trigger guards the last two) | the same without `school_id` | yes |
| `hackathons` | `school_id`, `partner_id`, `title`, `summary`, `description`, `visibility`, `registration_opens_at`, `registration_closes_at`, `starts_at`, `ends_at`, `submission_deadline`, `min_team_size`, `max_team_size`, `max_teams`, `cover_path`, `tags` | the same without `school_id` | yes |
| `teams` | `name`, `description`, `is_recruiting`, `visibility` | same | yes |
| `team_roles` | `team_id`, `title`, `description`, `slots`, `is_open`, `sort_order` | the same without `team_id` | yes |
| `team_members` | — (RPC/trigger) | `team_role_id`, `role_title` | yes |
| `works` | `type`, `title`, `summary`, `body`, `subject`, `tags`, `links`, `visibility`, `author_display`, `cover_path`, `team_id`, `hackathon_id` | same | yes |
| `work_files` | `work_id`, `storage_path`, `file_name`, `mime_type`, `size_bytes`, `sort_order` | `file_name`, `sort_order` | yes |
| `notifications` | — | `read_at` | yes |
| `telegram_links` | — (service role) | — | yes |
| `campaigns` | `slug`, `school_id`, `title`, `description`, `prize_label`, `status`, `registration_starts_at`, `registration_ends_at`, `redeem_starts_at`, `redeem_ends_at`, `max_coupons`, `eligible_roles`, `require_telegram` (+ Δ6 `redeem_location`, `initiative_id`) | the same without `slug`, `school_id` | — |
| `shortlists` | `student_id`, `note` | `note` | yes |
| `reports` | `target_type`, `target_id`, `reason`, `details` | `status`, `resolution_note` (RLS, Δ5: the school's school_admin or admin) | — |

SELECT on `profile_private` for `authenticated`: every column except `email`, `phone`, `guardian_name` and `guardian_contact` (P7 hardening, a column list); grant each new column explicitly (§7.7).

SELECT on `profiles` for `authenticated`: every column except `last_active_on` and `updated_at` (P7 addition, a column list); a new column without its own grant answers `42501` here too (§7.7).

Select-only for `authenticated`: `committee_invites`, `committee_members`, `coordinator_grants`, `initiative_signups`, `hours_ledger`, `team_applications`, `hackathon_teams` (+ delete), `work_reviews`, `certificates`, `coupons`, `coupon_scans`, `audit_log`, the three views. No grants: `telegram_link_tokens`, `activity_days`, `analytics_events`, everything in `private`. `anon` may select only `schools`, `partners`, `school_partners` and `campaigns`; Δ6 turns both `campaigns` select grants into column lists (§6.7 Δ6 item 10) without `description` and `created_by`.

EXECUTE (granted only in `20261215001300_api_surface.sql`; every delta re-grants its own functions):

| Grantee | Functions |
|---|---|
| `anon`, `authenticated` | the private helpers used inside policies and generated columns (not callable: `private` is not exposed); exactly **9 guest RPCs**: `showcase_works`, `showcase_work`, `showcase_initiatives`, `showcase_initiative`, `showcase_hackathons`, `verify_certificate`, `coupon_public_info`, `global_search`, `stats` (test 001 asserts the set; Δ6 adds `email_domain_allowed` and updates the test) |
| `authenticated` | every signed-in RPC in §8.2–§8.9 (+ P7 hardening `admin_health`, admin-checked inside, §8.10) |
| `service_role` | everything; the server-only RPCs `consume_telegram_link_token`, `telegram_user_context`, `prepare_account_deletion`, `run_retention` (+ Δ7 `claim_telegram_batch`, `claim_job`, `enqueue_notifications`) are granted to nobody else |

Expected `pnpm db:advisors` findings (`supabase db advisors --level info`; the default `warn` level hides the INFO lints; accept, do not "fix"): 0028 for the guest RPCs, 0029 for the signed-in RPCs, 0008 (RLS on, no policy) for `telegram_link_tokens`, `activity_days` (and Δ1 `analytics_events`), 0006 on `storage.objects`. Anything else (0013 RLS disabled, 0010 security-definer view, 0011 mutable `search_path`, a 0028/0029 on an unlisted function) is a bug and fails the P7 checklist (data research).

### §7.6 The NULL-check gotcha

Helpers such as `private.staff_school_id()` return NULL for non-staff, so a comparison with them is NULL, `not NULL` is NULL, and **`IF NULL` does not raise**. The pgTAP suite found this in 13 RPCs (a student could confirm attendance, review works, self-publish a proposal, issue awards); all are fixed and covered by `050-escalation.sql`. RLS policies are not affected (NULL denies there).

```sql
-- WRONG: for a student this is IF NULL, which does not raise
if not (private.is_admin() or v_i.school_id = private.staff_school_id()) then raise exception 'forbidden'; end if;

-- RIGHT: null-safe predicates
if not (private.is_admin() or private.is_staff_of(v_i.school_id)) then
  raise exception 'forbidden' using errcode = '42501';
end if;
-- any other comparison that may be NULL: wrap it
if not coalesce(v_i.created_by = v_uid, false) then … end if;
```

Rules for every RPC: use `private.is_staff_of()` / `private.is_school_admin_of()`; wrap every other comparison in `coalesce(…, false)` or use `is distinct from` / `is not true`; `x is null or x not in (…)` for set checks; coalesce nullable boolean parameters at the top (`p_present := coalesce(p_present, true)`); add a pgTAP test where a student calls the RPC and gets `42501`.

### §7.7 Checklist for every new table or function

1. **Table:** `enable row level security` in the same migration; explicit `grant`s to `anon` / `authenticated` / `service_role` (and the identity sequence); column-level grants for writable columns; one policy per operation using `(select auth.uid())` and `(select private.fn())`. A new column of `profile_private` or of `profiles` (P7 addition) also gets `grant select (col) on public.<table> to authenticated` unless it is contact data or says when a person was here (P7 hardening: both tables use column-level SELECT; without the grant the column answers `42501`).
2. **Status column:** never granted; add rows to `private.status_transitions`; attach `private.enforce_status_transition('<machine>', '<column>')`.
3. **Function:** `security definer` only when needed; `set search_path = ''`; schema-qualified names; check `(select auth.uid())` first; null-safe predicates (§7.6); idempotent when it "does X"; `private.check_rate_limit` for user-triggered writes; side effects through `private.notify` and `private.audit`; errors as machine keys with an SQLSTATE (§8.13).
4. **Grants:** `revoke execute on function … from public, anon;` then grant to `authenticated` (or `service_role`). A new guest function needs an explicit owner decision and an update of test 001.
5. **Tests:** one pgTAP file per delta: the allowed path, a denied path (`42501`), idempotency, and a NULL-gotcha regression.
6. Run `pnpm db:reset && pnpm db:test`, `pnpm db:advisors` (compare with §7.5), then `pnpm db:types`.

---

## §8 RPC catalogue

Signatures as created in the SQL (`= …` marks defaults). "Caller" is enforced inside the function; EXECUTE grants are in §7.5. Bodies are in the migration files; never paste them into prompts.

### §8.1 Contract

- `security definer`, `set search_path = ''`, schema-qualified names, the caller checked first.
- Errors: `raise exception '<machine_key>' using errcode = '<SQLSTATE>'`: `42501` forbidden, `P0002` not found, `22023` bad input, `P0001` business rule, `PT429` rate limited. The client maps the message to copy (§3.8, §8.13).
- **Idempotency:** every "do X" RPC returns the existing result when X is already done (double taps, retries on school Wi-Fi).
- **Notifications:** RPCs write `notifications` rows through `private.notify` and mark them `pending` for Telegram when the user linked Telegram and did not mute the kind. Call notifying RPCs from Server Actions so `after()` can flush Telegram (§12.5).
- **Rate limits:** `private.check_rate_limit(action, max, window_seconds)` per user (§8.12).
- **Calling:** `supabase.rpc('name', { p_arg: value })`; table-returning RPCs return arrays (use `.single()` when one row is expected).

### §8.2 Identity and onboarding (0700)

| RPC → returns | Caller | Behaviour | Errors |
|---|---|---|---|
| `complete_onboarding(p_role app_role, p_first_name text, p_last_name text, p_school_id uuid = null, p_grade smallint = null, p_birth_year smallint = null, p_locale text = null, p_join_code text = null, p_campaign_slug text = null, p_invite_code text = null, p_staff_title text = null, p_patronymic text = null, p_accept_terms boolean = false, p_privacy_version text = null)` → `profiles` | signed in, not onboarded | sets the role once. **student:** school from a live campaign slug (inside its registration window), else `p_school_id`; grade 1–12 required; membership via `campaign`, `join_code` or `email_domain` (confirmed email on `schools.email_domains`). **teacher:** `teacher_status = 'pending'`, display name = first name + patronymic (Δ2: `p_display_name` when given; `p_subjects` → `profiles.subjects`; `p_request_school_admin` → `profile_private.school_admin_requested_at`; the function is dropped and recreated with these three defaulted parameters), notifies the school's school_admins `teacher.verification_requested` (every admin when the school has none). **committee:** validates and counts the invite, creates `committee_members` (`position` = `p_staff_title`). Writes names, terms and `author_display_default` (students `pseudonym`, others `name`) to `profile_private`; sets `onboarded_at` and `locale`; audits `onboarding.complete`; with a campaign it calls `private.try_issue_signup_coupon`. 10 calls/hour | `not_authenticated`, `profile_missing`, `already_onboarded`, `terms_required`, `name_required`, `invalid_birth_year`, `school_required`, `grade_required`, `invite_invalid`, `role_not_allowed`, `rate_limited` |
| `reapply_teacher(p_school_id uuid = null)` → `teacher_status` | rejected teacher | rejected → pending, optional school change; 3/day; audited | `forbidden`, `rate_limited` |
| `set_teacher_status(p_user_id uuid, p_status teacher_status, p_reason text = null)` → `teacher_status` | admin; the teacher's school_admin (not for school_admin targets, never self) | `verified`, `rejected`, `revoked`; non-verified demotes `school_admin` → `teacher`; notifies `teacher.verified` / `teacher.status_changed`; audited | `not_authenticated`, `not_a_teacher`, `forbidden`, `invalid_status`, `invalid_transition` |
| `set_user_role(p_user_id uuid, p_role app_role)` → `app_role` | admin | verified teacher → `school_admin`, or `school_admin` → `teacher` only; notifies `role.changed`; audited. Δ2: clears `profile_private.school_admin_requested_at` on every call; `teacher` on a teacher with a pending «Завуч» request declines it (§5.11) | `forbidden`, `user_not_found`, `role_change_not_supported` |
| `verify_student_membership(p_user_id uuid, p_verified boolean = true)` → boolean | verified staff of the student's school, admin | verify (via `staff` unless already verified; notifies `membership.verified` the first time) or revoke/decline (clears verification and `committee_visible`, revokes coordinator grants; Δ2 sets `profile_private.membership_declined_at`); audited | `not_a_student`, `forbidden` |
| `rotate_school_join_code(p_school_id uuid)` → text (6 characters, shown once) | the school's school_admin, admin | stores sha256 in `private.school_secrets`; audited | `forbidden` |
| Δ2 `submit_school_join_code(p_join_code text)` → boolean | onboarded, unverified student | §6.7 Δ2: `true` = verified; `false` = wrong code (UI copy `errors.join_code_invalid`) | `not_a_student`, `already_verified`, `rate_limited` |
| Δ2 `set_student_grade(p_user_id uuid, p_grade smallint)` → smallint | verified staff of the student's school, admin | the only way to change a grade after onboarding (R26); grade 1–12; below 9 also turns committee visibility off; idempotent; audited `profile.grade`. UI: `/teacher/school?view=students` row action «Изменить класс» · «Сыныпты өзгерту» · "Change grade" | `not_authenticated`, `not_a_student`, `forbidden`, `invalid_input` |

### §8.3 Coordinator grants, committee, consent (0700)

| RPC → returns | Caller | Behaviour | Errors |
|---|---|---|---|
| `grant_coordinator(p_user_id uuid, p_scope coordinator_scope, p_scope_id uuid, p_expires_at timestamptz = null, p_note text = null)` → uuid | initiative scope: staff of the initiative's school (Δ3: a curator, `private.can_curate_initiative`); school and campaign scope: the school's school_admin; admin | target must be a verified student of the same school; upsert extends `expires_at`; new grants notify `coordinator.granted` (link `/scan`); audited | `not_authenticated`, `target_must_be_verified_student`, `scope_not_found`, `forbidden`, `target_other_school` |
| `revoke_coordinator(p_grant_id uuid)` → void | admin, the granter, the school's school_admin, or (initiative scope) staff of the school (Δ3: a curator of that initiative) | sets `revoked_at`; audited | `grant_not_found`, `forbidden` |
| `create_committee_invite(p_institution_name text, p_max_uses int = 1, p_valid_days int = 30)` → text `KOM-XXXX-XXXX` (once) | admin | uses clamped 1–100, days 1–365; sha256 at rest; audited | `forbidden` |
| `revoke_committee_member(p_user_id uuid)` → void | admin | revokes the seat, deletes their shortlists; audited | `forbidden` |
| Δ2 companion `check_committee_invite(p_invite_code text)` → text or null | signed in, not onboarded | the institution for a valid code (sha256 of the upper-cased, trimmed `KOM-…` string), else null (never raised); shares the `complete_onboarding` limiter | `not_authenticated`, `already_onboarded`, `rate_limited` |
| Δ2 companion `revoke_committee_invite(p_invite_id uuid)` → void | admin | sets `revoked_at` (idempotent); audited `committee.invite_revoke` | `forbidden`, `invite_invalid` |
| `set_committee_visibility(p_visible boolean)` → boolean | verified student | opt-in needs grade ≥ 9 (Δ2; CAP-A8, US-PRIV-03) and recorded guardian consent while the school requires it and the student may be a minor (birth year unknown, or under 19 this calendar year); opt-out deletes committee shortlists (trigger); audited | `invalid_input`, `only_verified_students`, `guardian_consent_required` (Δ2 `grade_too_low`) |
| `record_guardian_consent(p_user_id uuid, p_granted boolean, p_method text = 'school_form', p_guardian_name text = null, p_guardian_contact text = null)` → boolean | verified staff of the student's school, admin (Δ2: the school's school_admin or admin only, CAP-A13) | method `school_form` · `parent_online` · `adult_self`; withdrawal turns committee visibility off; audited `consent.record` / `consent.withdraw` (Δ2: notifies `consent.recorded`) | `not_a_student`, `forbidden`, `invalid_input`, `invalid_method` |
| Δ2 `request_guardian_consent()` → timestamptz | student | sets `profile_private.consent_requested_at`; once per 7 days | `rate_limited` |
| P7 addition `student_guardian(p_user_id uuid)` → table (`guardian_name`, `guardian_contact`) | the school_admin of the student's school, admin | the only way to these two columns (§7.5); no row for anybody else and for a person who is no student | — |

### §8.4 Tokens, Telegram, privacy, activity (0700)

| RPC → returns | Caller | Behaviour | Errors |
|---|---|---|---|
| `get_my_participant_token()` → text `qadam:p:<22 characters>` | self | creates the token on first use. The payload is not a URL on purpose (a phone camera shows text only) | `not_authenticated` |
| `rotate_participant_token()` → text | self | new token («Обновить код»); 10/day | `not_authenticated`, `rate_limited` |
| `create_telegram_link_token()` → text (32 characters) | self | deletes the caller's unconsumed tokens, stores sha256, valid 10 minutes, single use; 5 per 10 minutes. The client opens `https://t.me/<bot>?start=<token>` | `not_authenticated`, `rate_limited` |
| `consume_telegram_link_token(p_token text, p_telegram_user_id bigint, p_chat_id bigint, p_username text = null)` → uuid (the user id) | **service role** (webhook) | one Telegram per account and one account per Telegram; unblocks a re-link; notifies `telegram.linked`; audited | `token_invalid`, `telegram_already_linked` |
| `telegram_user_context(p_telegram_user_id bigint)` → jsonb or null | **service role** | `{user_id, display_name, locale, role, participant_qr, upcoming[{initiative_id, title, starts_at, location, status}], coupon{token, status, campaign, redeemed_at}}` for a linked, unblocked user; touches `last_interaction_at` | — |
| `export_my_data()` → jsonb (`qadam-export-v1`) | self | profile, private data, signups, hours, works, files, reviews (without reviewer ids), certificates, teams, applications, coupons, notifications, Telegram, grants, reports, committee views; 5/day; audited | `not_authenticated`, `rate_limited` |
| `request_account_deletion()` → timestamptz | self | flags the account (7-day undo, §18.5); audited | `not_authenticated` |
| `cancel_account_deletion()` → void | self | clears the flag; audited | `not_authenticated` |
| `prepare_account_deletion(p_user_id uuid)` → jsonb `{work-files[], certificates[], avatars[]}` | **service role** (daily job) | revokes and name-scrubs certificates (`owner_request`), hands owned teams to the longest-standing member (or deletes them), moves team works to the team owner, returns Storage paths to delete; audited | — |
| `my_profile_views(p_limit int = 50)` → table (`viewed_at`, `institution`) | self | committee portfolio opens of the caller (UX: «Кто смотрел мой профиль») | — |
| `touch_activity()` → void | signed in | one `activity_days` row per Almaty day; updates `last_active_on`. Called once a day per browser by P1's client `ActivityPing`, which P2 mounts once in `(app)/layout.tsx` for onboarded viewers (US-FND-07) | — |

### §8.5 Volunteering (0800)

| RPC → returns | Caller | Behaviour | Errors |
|---|---|---|---|
| `set_initiative_status(p_initiative_id uuid, p_status initiative_status, p_reason text = null, p_hours numeric = null)` → `initiative_status` | organiser (`created_by`); verified staff of the school; admin. Δ3: approving or returning a proposal stays open to any verified staff of the school; publishing a draft, cancelling and completing need a curator; the student organiser cancels only while `draft`/`pending_approval` | `pending_approval`: organiser only; `published`: staff only (approval sets `approved_by/at`, `p_hours` sets `hours_awarded`); `completed`: after `ends_at`. Notifies `initiative.new` (verified students of the school, unless private), `initiative.approved` (student proposer), `initiative.cancelled` (registered + waitlisted), `initiative.returned` (proposer, when staff returns it to draft). Audited. Δ3: 2 pending proposals max, `initiative.proposed`; cancelling also cancels registered and waitlisted signups (G1) | `not_authenticated`, `initiative_not_found`, `forbidden`, `approval_required`, `not_finished_yet`, `invalid_hours`, `invalid_transition` (Δ3 `too_many_proposals`, `adult_on_site_required`) |
| `join_initiative(p_initiative_id uuid)` → table (`signup_id uuid`, `status signup_status`, `waitlist_position int`) | verified student of the initiative's school | published, before `coalesce(signup_deadline, starts_at)`; the initiative row lock makes capacity exact; waitlist when full and enabled; idempotent; re-join after cancelling; 30/min. Notifies `signup.registered` / `signup.waitlisted` (F2.2) | `not_authenticated`, `only_verified_students`, `initiative_not_found`, `initiative_not_open`, `signup_closed`, `initiative_full`, `rate_limited` (Δ3 `grade_out_of_range`) |
| `leave_initiative(p_initiative_id uuid)` → table (`status signup_status`, `promoted int`) | self | before `starts_at`, only from registered/waitlisted; idempotent; leaving a registered place promotes the waitlist FIFO (`signup.promoted`) | `not_authenticated`, `initiative_not_found`, `cannot_leave_after_attendance`, `event_started` |
| `mark_attendance(p_initiative_id uuid, p_user_id uuid = null, p_participant_token text = null, p_present boolean = true, p_allow_walk_in boolean = false)` → table (`result text`, `signup_id uuid`, `user_id uuid`, `display_name text`, `avatar_preset text`, `grade smallint`, `status signup_status`) | today: organiser, verified staff of the school, admin, coordinators with an initiative or school grant; Δ3: curators (`private.can_curate_initiative`), admin and grant holders only (through the redefined `private.coordinated_initiative_ids()`) | manual (`p_user_id`) or QR (`p_participant_token`, accepts `qadam:p:<token>`); window from `starts_at − 2 h` (Δ3: 1 h), QR until `ends_at + 6 h`, manual until `ends_at + 14 days`. `result`: `marked` · `already_marked` · `already_confirmed` · `not_registered` · `invalid_token`. Walk-in (`p_allow_walk_in`): a student of the school while places remain. Returns name, avatar and grade so the marker can check the face. 240/min. Δ3 (G5): non-verified or other-school targets return `invalid_token` with no identity | `not_authenticated`, `forbidden`, `initiative_not_active`, `too_early`, `qr_window_closed`, `attendance_window_closed`, `user_required`, `rate_limited` (Δ3 `cannot_mark_self`) |
| `confirm_attendance(p_initiative_id uuid, p_signup_ids uuid[] = null, p_hours numeric = null)` → table (`signup_id uuid`, `user_id uuid`, `hours numeric`, `certificate_code text`) | today: verified staff of the school, admin; Δ3: curator, the school's school_admin, admin | confirms attended, unconfirmed signups (all, or the listed ones): `confirmed_at/by`, hours = `coalesce(p_hours, signup.hours, hours_awarded)`, an `hours_ledger` row when hours > 0 (idempotent by signup), a certificate (`volunteer_hours` when hours > 0, else `participation`) with the initiative's partners; notifies `certificate.issued`; audited (FLOW3, F4.1). Δ3: after `ends_at`, no-shows and `completed` on full confirmation, 8 h/day cap (`capped`); the UI passes `p_hours => null`, so per-row hours from `set_signup_hours` win | `not_authenticated`, `initiative_not_found`, `forbidden`, `initiative_not_started`, `invalid_hours` (Δ3 `initiative_not_finished`) |
| Δ3 `set_signup_hours(p_signup_id uuid, p_hours numeric, p_reason text)` → numeric (Must) | a curator of the initiative (incl. the school's school_admin, admin) | before confirmation only; 0–24; reason required; writes `initiative_signups.hours`; audited `hours.set`. Backs «Изменить часы» on `/teacher/initiatives/[id]` (CAP-B11, US-VOL-13, J-10) | `not_authenticated`, `forbidden`, `invalid_hours`, `reason_required`, `signup_already_confirmed` |
| Δ3 `adjust_hours(p_signup_id uuid, p_hours numeric, p_note text)` → void (Should) | the school's school_admin, within 7 days | `p_hours` = the corrected total for the signup (0–24); the difference becomes one `adjustment` row in `hours_ledger` (`signup_id` null); audited `hours.adjust`; P7 addition (G11): not while a certificate of the signup is valid | `not_authenticated`, `forbidden`, `reason_required`, `invalid_hours`, `invalid_transition` |
| Δ3 `dispute_hours(p_signup_id uuid, p_message text)` → void (Should) | the student of that signup | message 3–300 characters, stored on the signup (`disputed_at`, `dispute_message`), never in the payload; notifies the curator `hours.dispute`; once per signup | `forbidden`, `already_reported`, `reason_required` |

### §8.6 Works, teams, hackathons (0900)

| RPC → returns | Caller | Behaviour | Errors |
|---|---|---|---|
| `submit_work(p_work_id uuid, p_reviewer_id uuid = null)` → `work_status` | author or team member while `draft`/`needs_revision` | needs ≥ 100 characters across summary + body and ≥ 1 file or link; optional reviewer = verified staff of the school; `revision_count + 1` on resubmission; notifies the reviewer, else the school's school_admins: `work.submitted`; 20/hour | `not_authenticated`, `forbidden`, `description_too_short`, `file_or_link_required`, `reviewer_invalid`, `rate_limited`, `invalid_transition` |
| `withdraw_work(p_work_id uuid)` → `work_status` (`draft`) | author or team member | only from `submitted` | `not_authenticated`, `forbidden`, `not_withdrawable` |
| `review_work(p_work_id uuid, p_decision work_status, p_grade smallint = null, p_comment text = null, p_defended boolean = false, p_defended_on date = null)` (Δ5 adds `p_defended_on`) → table (`status work_status`, `review_id uuid`, `certificate_codes text[]`) | verified staff of the school, admin | from `submitted`; or `reviewed → reviewed` to record a defence later; or `reviewed → needs_revision` (reopen). `reviewed` needs a grade 1–5 (also when a defence is recorded later on a reviewed work; the UI resends the stored `last_grade`, P5), `needs_revision` a comment. A defence issues `project_defense` certificates to the author and team members. Notifies `work.reviewed` / `work.needs_revision`; audited (F3.4, F4.1) | `not_authenticated`, `work_not_found`, `forbidden`, `invalid_decision`, `not_reviewable`, `grade_required`, `comment_required` |
| `set_work_visibility(p_work_id uuid, p_visibility visibility = null, p_author_display author_display = null)` → void | author or team (visibility); author only (signature); any status | N5; audited. `public` shows on the showcase only once reviewed | `not_authenticated`, `forbidden`, `only_author_changes_signature` |
| `moderate_work(p_work_id uuid, p_hidden boolean, p_reason text = null)` → void | verified staff of the school, admin (Δ5: the school's school_admin or admin only; CAP-C3, CAP-M2) | sets `is_hidden`; notifies `work.hidden`; audited `work.hide` / `work.unhide` (Δ5 `hidden_reason`) | `work_not_found`, `forbidden` |
| `apply_to_team(p_team_id uuid, p_team_role_id uuid = null, p_message text = null)` → uuid | verified student of the team's school | team recruiting and not private; not a member; role open; one pending per team (idempotent); 20/hour; notifies leads `team.application_new` (Δ4: 5 pending max; the payload carries `role`, N-15) | `only_verified_students`, `team_not_found`, `team_not_recruiting`, `already_member`, `role_not_open`, `rate_limited` (Δ4 `too_many_applications`) |
| `withdraw_application(p_application_id uuid)` → `application_status` | applicant | pending → withdrawn; idempotent | `forbidden` |
| `decide_application(p_application_id uuid, p_accept boolean)` → `application_status` | team lead or owner | idempotent; accept inserts the member, fills the role slot and closes a full role; hackathon guards apply; notifies `team.application_decided` | `application_not_found`, `forbidden`, `role_full`, `team_full`, `already_in_another_team_for_hackathon` |
| `transfer_team_ownership(p_team_id uuid, p_new_owner uuid)` → void | owner | the new owner must be a member; lead flags move | `forbidden`, `new_owner_must_be_member` |
| `register_hackathon_team(p_hackathon_id uuid, p_team_id uuid)` → uuid | team lead | `registration_open` and inside the window; same school unless the hackathon is public; team size within min–max; `max_teams`; no member in another team of the hackathon; idempotent; notifies members `hackathon.registered` | `forbidden`, `hackathon_not_found`, `registration_closed`, `hackathon_not_open_to_team`, `team_already_registered`, `team_size_out_of_range`, `hackathon_full`, `member_in_another_team` |
| `submit_hackathon_materials(p_hackathon_id uuid, p_team_id uuid, p_work_id uuid)` → void | team lead | hackathon `registration_open`/`in_progress`, before `submission_deadline`; the work belongs to the team; sets `submission_work_id`, `submitted_at`, `works.hackathon_id` (F3.3) | `forbidden`, `submission_closed`, `work_must_belong_to_team`, `team_not_registered` |
| `set_hackathon_status(p_hackathon_id uuid, p_status hackathon_status)` → `hackathon_status` | verified staff of the school, admin | forward only (trigger); `registration_open` notifies verified students `hackathon.registration_open`; audited | `hackathon_not_found`, `forbidden`, `invalid_transition` |
| Δ7 `finish_hackathon(p_hackathon_id uuid, p_places jsonb)` → jsonb (`status`, `places`, `certificates`, `issued`) | verified staff of the school, admin | §6.7 Δ7 | `not_authenticated`, `hackathon_not_found`, `forbidden`, `invalid_transition`, `invalid_input` |

Direct table writes (no RPC) the column grants allow: create/edit a work (`works` insert/update while editable), add file rows (`work_files`), create a team and its roles, leave a team (`team_members` delete), create and edit initiatives (the proposer while draft/pending; staff, Δ3 curators) and hackathons (staff), shortlist edits, report inserts, report resolution (Δ5: school_admin), `notifications.read_at`.

### §8.7 Certificates (1000)

| RPC → returns | Caller | Behaviour | Errors |
|---|---|---|---|
| `issue_award_certificate(p_user_id uuid, p_title text, p_kind certificate_kind = 'award', p_hackathon_id uuid = null)` → text (code) | verified staff of the student's school, admin | kind `award` or `hackathon`; title ≥ 3 characters; adds the hackathon's partner; audited `certificate.award`; P7 addition (G8): the same award without a hackathon (issuer, student, title) within two minutes returns the first code instead of a second award | `invalid_kind`, `not_a_student`, `forbidden`, `title_required` |
| `revoke_certificate(p_code text, p_reason text = null, p_reinstate boolean = false)` → `certificate_status` | revoke: admin, the school's school_admin, or the issuing staff member; reinstate: admin, school_admin (not after account deletion) | reason required to revoke; clears `pdf_path` (the server deletes the cached files, §14.5); notifies `certificate.revoked`; audited; P7 addition: `invalid_transition` for revoking one that is revoked already and for reinstating one that is valid, was replaced (G6) or whose hours were corrected since (G9) | `certificate_not_found`, `forbidden`, `invalid_transition`, `reason_required`, `recipient_deleted` |
| P7 hardening `reissue_certificate(p_code text, p_reason text, p_hours numeric = null, p_title text = null)` → text (the new code) | the certificate school's school_admin within 7 days of issue; admin any time | revokes the old row (`revoke_reason` 'reissued: …', `pdf_path` cleared) and releases its idempotency keys, issues the replacement; `p_hours` (`volunteer_hours`/`participation` only, 0–24) is the corrected total: the kind follows R9, the difference to what the ledger already holds for the signup becomes one `adjustment` row and `initiative_signups.hours` follows; notifies `certificate.revoked` (with `replaced_by`); audited `certificate.reissue`; the Server Action deletes the old cached PDFs (§14.5); P7 addition: `invalid_transition` only when nobody holds it or it was replaced already, so a revoked one can still be replaced (G9); without `p_hours` a certificate of a confirmed action takes what the ledger holds; `place` and `defended_on` go along (G5); a new title has 3–200 characters | `not_authenticated`, `certificate_not_found`, `forbidden`, `invalid_transition`, `correction_window_closed`, `reason_required`, `title_required`, `invalid_input`, `invalid_hours` |
| `verify_certificate(p_code text)` → table (`code`, `status`, `kind`, `title`, `holder`, `school jsonb`, `partners jsonb`, `signatory jsonb`, `issued_at`, `hours`, `revoked_at`, `revoked_reason`) | everyone | the code is normalised (case, missing dashes or prefix, `I/L→1`, `O→0`); `holder` = «Аружан С.» only while issued; `revoked_reason` `owner_request` or `revoked`; empty = not found (F4.3) | — |

`private.issue_certificate(...)` (internal) is idempotent per signup, per (work, recipient) for defences and per (hackathon, recipient, kind); it snapshots the school name {ru, kk, en}, the partners (the school's `on_certificates` partners + extra), the signatory (the issuer's full name and title) and the holder's short name; codes `QDM-XXXX-XXXX` retry on collision.

### §8.8 Launch module (1000; Δ6 per `docs/04` §5)

| RPC → returns | Caller | Behaviour | Errors |
|---|---|---|---|
| `issue_launch_coupon(p_campaign_slug text)` → table (`coupon_id uuid`, `token text`, `status coupon_status`, `redeemed_at timestamptz`) | signed in | explicit, idempotent claim → `private.issue_coupon`: campaign live and inside its registration window; onboarded; role in `eligible_roles`; confirmed account (`email_confirmed_at` or a verified Google identity, L2); `require_telegram` strict mode; stock (`max_coupons`) under the campaign row lock; claim keys of every email on every identity (canonical Gmail) and the linked Telegram id (L6); notifies `coupon.issued`; audited. 20 per 10 minutes. Δ6: campaign's school only, `issuance_paused`, blocked domains, `short_code`, `is_test` | `not_authenticated`, `campaign_not_found`, `campaign_closed`, `not_eligible`, `account_not_confirmed`, `telegram_required`, `out_of_stock`, `duplicate_identity`, `rate_limited` (Δ6 `email_domain_blocked`) |
| `redeem_coupon(p_token text)` → today table (`result scan_result`, `redeemed_at`, `holder_first_name`, `campaign_title`, `campaign_id`); Δ6 table (`result`, `reason`, `redeemed_at`, `seconds_since_redeemed`, `redeemed_by_me`, `redeemed_by_name`, `holder_first_name`, `holder_grade`, `campaign_title`, `campaign_id`, `is_test`, `scan_ref`) | a scanner of the coupon's campaign who is not the holder (Δ6: campaign-scope grant or admin) | accepts the raw token or `…/coupon/<token>` (Δ6: also the `XXXX-XXXX` backup code); the coupon row lock serialises concurrent scans: the first returns `redeemed` (sets `redeemed_at`, `redeemed_by` = volunteer ID, L4), every later one `already_used` with the original time (L5); `invalid` (unknown or void), `not_authorized` (no scope or own coupon, no holder data), `campaign_closed` (outside the redeem window); every attempt logged in `coupon_scans`. 120/min (Δ6: + `redeem_coupon_short` 30/min). Retry rule: `already_used` + `redeemed_by_me` + under 60 s → green «Уже выдано тобой в {время}» | `not_authenticated`, `rate_limited` |
| `coupon_public_info(p_token text)` → table (`campaign_title`, `prize_label jsonb`, `status`, `redeemed_at`, `is_mine`, `can_redeem`) | everyone | what `/coupon/[token]` shows; status and time only for the holder or a scanner of that campaign; **never redeems** (a GET is harmless) | — |
| `void_coupon(p_coupon_id uuid, p_reason text = null, p_reinstate boolean = false)` → `coupon_status` | void: the campaign school's school_admin, admin; reinstate: admin | void returns the unit to stock; audited (Δ6: counting rule; voiding needs a reason of ≥ 3 characters, P6; reinstating fails at the cap) | `coupon_not_found`, `forbidden`, `invalid_transition` (Δ6 `reason_required`, `out_of_stock`) |
| `campaign_live_stats(p_campaign_id uuid)` → jsonb or null | scanners of the campaign, the school's school_admin, admin | `{status, issued, redeemed, max, active, scans_5m, by_result_5m, my_redeemed}` (Δ6 adds mode, new accounts, latency and per-coordinator keys: `docs/04` §12; P7 addition: scanners get only `issued`, `redeemed`, `server_time`, `my_redeemed`, `blocked_repeats` and `per_coordinator` without ids). Polled: presenter every 2 s, coordinator every 10 s (§12.4) | — |

Δ6 additions (names fixed here; bodies in `docs/04` §5.6–§5.8, §5.13):

| RPC | Caller | Purpose |
|---|---|---|
| `email_domain_allowed(p_email text)` → boolean | anon, authenticated | false for disposable domains in `private.blocked_email_domains`; called first by P2's `sendEmailCode` (on `/`, `/login` and `/signup`) and `signUpWithPassword`, before any email is sent (P6) |
| `report_scan_latency(p_scan_ref bigint, p_ms integer)` → void | the scanner who owns the row | client decode-to-colour time, once (0–60,000) |
| `report_time_to_coupon(p_coupon_id uuid, p_ms integer, p_src text)` → void | the holder | time from the first `/go` visit to the coupon, once; `entry_source` (P7 addition: outside 1,000–1,800,000 ms nothing is stored; another source than the four of §6.4 raises `invalid_input`) |
| `staff_set_campaign_switches(p_campaign_id uuid, p_issuance_paused boolean = null, p_status campaign_status = null)` → jsonb | the school's school_admin, admin | start, pause/resume issuing, stop; reopen by admin only; audited `campaign.switch` |
| `staff_issue_probe_coupon(p_campaign_id uuid)` → table (`coupon_id`, `token`, `short_code`) | the school's school_admin, admin | test coupon for the caller (`is_test`), replaces their previous probe, skips eligibility; counts only in test mode, so a test-mode probe at the cap raises `out_of_stock` (`campaigns_stock_ck`); only while the campaign runs, else `campaign_closed` (P7 addition) |
| `staff_find_coupons(p_campaign_id uuid, p_query text)` → jsonb | the school's school_admin, admin | help desk lookup by name, backup code or email prefix (≥ 3 characters); never tokens or emails; audited `coupon.find` |
| `staff_export_campaign(p_campaign_id uuid)` → table | the school's school_admin, admin | rows for `/api/export/campaigns/[slug]` (no names, emails or tokens); audited `campaign.export` |
| `admin_set_campaign_mode(p_campaign_id uuid, p_mode campaign_mode)` → jsonb | admin | `test → live` resets test data in the same transaction and sets `live_since`; `live → test` refused while live coupons exist (`live_data_exists`); audited `campaign.mode_live` and `campaign.switch` (P7 addition) |
| `admin_reset_campaign_test_data(p_campaign_id uuid)` → jsonb | admin | deletes test scans, test coupons and their claim keys; recomputes counters; audited `campaign.reset_test` |

Coordinators earn volunteer hours for the launch shift through the normal path (an initiative linked by `campaigns.initiative_id`, attendance and the curator's confirmation); no special RPC.

### §8.9 Masked reads, search, committee, stats (1100)

| RPC → returns | Caller | Behaviour | Errors |
|---|---|---|---|
| `showcase_works(p_query text = null, p_type work_type = null, p_subject text = null, p_tag text = null, p_school_id uuid = null, p_limit int = 24, p_offset int = 0)` → table (`id`, `type`, `title`, `summary`, `subject`, `tags`, `cover_path`, `author_display`, `author_label`, `school jsonb`, `reviewed_at`, `defended boolean`) | everyone | reviewed + public + not hidden; never `author_id`, grades or PII; anonymous → `author_label` null; prefix full-text + `ILIKE` search; `limit` ≤ 60 (Δ4: young authors' label; Δ5: excludes `public_hold`) | — |
| `showcase_work(p_work_id uuid)` → jsonb or null | everyone | one public work with `body`, `links`, `files[]` (`file_name`, `mime_type`, `size_bytes`, `storage_path`; Δ4: + `position`, and `file_name` null unless the public label is the author's name) | — |
| `showcase_initiatives(p_from timestamptz = null, p_to timestamptz = null, p_format initiative_format = null, p_has_spots boolean = null, p_school_id uuid = null, p_query text = null, p_limit int = 24, p_offset int = 0)` → table (`id`, `title`, `summary`, `format`, `status`, `starts_at`, `ends_at`, `location`, `capacity`, `registered_count`, `spots_left`, `organizer_label`, `school jsonb`, `cover_path`, `tags`; + Δ3 `category`, `organized_by_school`, `adult_on_site`, `curator_label`) | everyone | published/completed + public; upcoming first; Δ3: `organizer_label` is null for student proposals (UI «Предложил ученик · куратор {curator_label}») | — |
| `showcase_initiative(p_initiative_id uuid)` → jsonb or null | everyone | + `description`, `signup_deadline`, `hours_awarded`, `partners[]` (+ the Δ3 keys above); no participant names, never a student organiser | — |
| `showcase_hackathons(p_limit int = 12)` → table (`id`, `title`, `summary`, `status`, `starts_at`, `ends_at`, `registration_closes_at`, `partner jsonb`, `school jsonb`, `cover_path`, `teams_count`; + P7 hardening `min_team_size`, `max_team_size`, `results jsonb`) | everyone | public hackathons; active first; P7 hardening: `results` = places 1–3 by team name (`[{place, team}]`), only when `finished` (`docs/01` §7.8); P7 addition (G4): `registration_open` outside its window comes back as `announced` | — |
| `school_works(p_query text = null, p_type work_type = null, p_tag text = null, p_limit int = 24, p_offset int = 0)` → table (`id`, `type`, `title`, `summary`, `subject`, `tags`, `cover_path`, `author_display`, `author_label`, `author_id`, `team_id`, `visibility`, `reviewed_at`) | signed in (rows only for verified members) | reviewed school/public works of the caller's school; `author_id` and `team_id` only when `author_display = 'name'` | — |
| `get_work(p_work_id uuid)` → jsonb or null | signed in | allowed by `private.can_view_work`; privileged viewers get the real author and `last_grade` (Δ5: author, team, staff only), team and staff get `reviews[]`; everyone gets `is_mine`, `can_edit`, `files[]` (Δ4: schoolmates get `file_name` only for works signed by name, else null + `position`) | — |
| `global_search(p_query text, p_sections text[] = null, p_limit int = 10)` → table (`section`, `id`, `title`, `subtitle`, `url`, `rank real`) | everyone | sections `initiatives`, `works`, `hackathons`, `teams`, `profiles`; ≥ 2 characters; each section applies the caller's visibility; guests never get profiles; profiles today also reach member students, Δ5: only verified staff, committee and admin (CAP-E6, US-SRCH-01); teams only for members/admin; profile URLs only for committees (§15.1) | — |
| `committee_search(p_query text = null, p_skills text[] = null, p_topics text[] = null, p_school_id uuid = null, p_grade_min smallint = null, p_grade_max smallint = null, p_min_hours numeric = null, p_certificate_kinds certificate_kind[] = null, p_work_type work_type = null, p_limit int = 20, p_offset int = 0)` → table (`student_id`, `display_name`, `grade`, `school_id`, `school jsonb`, `avatar_preset`, `skills`, `interests`, `research_count`, `project_count`, `certificates_count`, `hours_total`, `rank`) | committee, admin | opted-in verified students with ≥ 1 verified item; filters per §15.3; `limit` ≤ 50 | `forbidden` |
| `committee_student_detail(p_student_id uuid)` → jsonb | committee, admin | audited `committee.view_student` with the institution (the student sees it); legal `full_name`, grade, school, skills, interests, hours, confirmed events, reviewed school/public works, issued certificates (Δ5: no grades; reviewer; hours by initiative); 300/hour | `forbidden`, `student_not_found`, `rate_limited` |
| `stats(p_school_id uuid = null)` → jsonb | everyone (coarse); staff of that school and admin get more | `students`, `teachers`, `initiatives`, `participants`, `volunteer_hours`, `projects`, `research`, `certificates`, `hackathons`; staff add `dau`, `wau`, `mau`, `pending_reviews`, `pending_teachers`, `unverified_students`, `pending_proposals`, `open_reports` (F5.3, G3). The portal shows a counter only when it is ≥ 10, in P5's desktop-only strip (≥ 1200 px, `docs/02` §7.1; P2's `/` calls no `stats()`) | — |

### §8.10 Service-only and scheduled

| RPC | Caller | Purpose |
|---|---|---|
| `run_retention()` → jsonb (deleted counts) | service role; `pg_cron` daily at 21:15 UTC = 02:15 Almaty (0014) | notifications (read > 90 days, any > 180 days), expired link tokens (> 1 day), rate-limit windows (> 2 days), claim keys (30 days after a closed campaign), `coupon_scans` (180 days; Δ6: 90 days after `redeem_ends_at` and after the scan), `activity_days` (> 400 days), `audit_log` (> 365 days), Δ1 `analytics_events` (> 180 days) |
| `consume_telegram_link_token`, `telegram_user_context`, `prepare_account_deletion` | service role | §8.4 |
| Δ7 `claim_telegram_batch(p_limit int = 50)` → table | service role | 1–200 rows (P7 addition); §6.7 Δ7, §12.5 |
| Δ7 `claim_job(p_task text, p_every interval)` → boolean | service role | idempotent scheduled tasks, §12.7; `invalid_input` (P7 addition) |
| Δ7 `enqueue_notifications(p_user_ids uuid[], p_kind text, p_payload jsonb, p_link text)` → int (people told) | service role | job-created notifications through `private.notify`, §12.7; `invalid_input` (P7 addition) |
| P7 hardening `admin_health()` → jsonb | admin (granted to `authenticated`, checked inside: `forbidden`) | the `/admin` health card: server time, last job runs (`private.job_runs`), Telegram queue (linked, blocked, pending, failed in 24 h, last bot activity), `errors_24h` (analytics `server_error` / `client_error`), `storage_bytes` |

### §8.11 Internal functions (`private`, not callable through the API)

Identity and visibility helpers (§7.1); `private.notify(user_id, kind, payload, link)`; `private.audit(action, target_table, target_id, school_id, details, actor)`; `private.check_rate_limit(action, max, window_seconds)`; `private.work_file_usage(work_id, uploader)`; `private.promote_waitlist(initiative_id)`; `private.waitlist_position(signup_id)`; `private.issue_certificate(...)`; `private.issue_coupon(user_id, campaign_id)`; `private.try_issue_signup_coupon(user_id)` (swallows errors: a trigger on `auth.users` must never fail sign-in); P7 addition: `private.telegram_now()` and `private.is_quiet_hours(timestamptz)` (Δ7); trigger functions `handle_new_user`, `handle_auth_user_updated`, `profiles_before_write`, `profiles_after_update`, `profile_private_before_write`, `profile_private_after_write`, `initiatives_before_write`, `initiatives_after_capacity`, `signups_recount`, `works_before_write`, `teams_before_insert`, `teams_after_insert`, `team_members_guard`, `work_files_before_insert`, `hackathons_before_write`, `hackathon_teams_after_delete`, `reports_before_write`, `shortlists_before_insert`, `enforce_status_transition`, `set_updated_at`, `teams_before_rename` (P7 addition; raises `team_frozen`); utilities from 0100.

### §8.12 Rate-limit buckets and audit actions

Per-user buckets (`private.check_rate_limit`, fixed window): `join_initiative` 30/60 s · `complete_onboarding` 10/3,600 s (also slows join-code and invite-code guessing; Δ2 and `check_committee_invite` share it) · `apply_to_team` 20/3,600 s · `submit_work` 20/3,600 s · `telegram_link_token` 5/600 s · `export_my_data` 5/86,400 s · `issue_launch_coupon` 20/600 s · `redeem_coupon` 120/60 s · `mark_attendance` 240/60 s · `committee_student_detail` 300/3,600 s · `reapply_teacher` 3/86,400 s · `rotate_participant_token` 10/86,400 s · Δ5 `report` 10/86,400 s · Δ6 `redeem_coupon_short` 30/60 s. Anonymous RPCs have no SQL-side limit; they rely on code entropy (certificate codes 40 bits, coupon tokens 128 bits).

Audit actions (`audit_log.action`): `onboarding.complete`, `teacher.status`, `teacher.reapply`, `role.change`, `membership.verify`, `membership.revoke`, `membership.decline` (Δ2), `school.join_code_rotate`, `coordinator.grant`, `coordinator.revoke`, `committee.invite_create`, `committee.revoke`, `committee.opt_in`, `committee.opt_out`, `committee.view_student`, `consent.record`, `consent.withdraw`, `telegram.link`, `privacy.export`, `privacy.deletion_request`, `privacy.deletion_cancel`, `privacy.deletion_prepare`, `initiative.status`, `attendance.confirm`, `work.review`, `work.visibility`, `work.hide`, `work.unhide`, `hackathon.status`, `certificate.award`, `certificate.revoke`, `certificate.reinstate`, `coupon.issue`, `coupon.void`, `coupon.reinstate`; deltas add `profile.grade` (Δ2), `committee.invite_revoke` (Δ2 companion), `hours.set`, `hours.adjust` (Δ3), `admin.email_confirm` (app, §4.3), `coupon.probe`, `coupon.find`, `campaign.create`, `campaign.update`, `campaign.switch`, `campaign.mode_live`, `campaign.reset_test`, `campaign.export` (Δ6), `certificate.reissue` (P7 hardening). Redemptions are logged in `coupon_scans`, not in `audit_log`. Notification kinds: §12.2.

### §8.13 Error keys

Every key below needs copy under `errors.<key>` in `messages/{ru,kk,en}.json`.

| SQLSTATE | Keys |
|---|---|
| `42501` forbidden | `not_authenticated`, `forbidden`, `approval_required`, `only_verified_students`, `not_a_verified_student`, `not_a_verified_member`, `display_name_is_derived`, `birth_year_locked`, `only_author_changes_signature`, `role_not_allowed` |
| `P0002` not found | `application_not_found`, `campaign_not_found`, `certificate_not_found`, `coupon_not_found`, `grant_not_found`, `hackathon_not_found`, `initiative_not_found`, `recipient_not_found`, `scope_not_found`, `student_not_found`, `team_not_found`, `user_not_found`, `work_not_found` |
| `22023` bad input | `invalid_birth_year`, `invalid_decision`, `invalid_hours`, `invalid_input`, `invalid_kind`, `invalid_method`, `invalid_status`, `name_required`, `title_required`, `user_required` |
| `P0001` business rule | `account_not_confirmed`, `already_in_another_team_for_hackathon`, `already_member`, `already_onboarded`, `attendance_window_closed`, `campaign_closed`, `cannot_leave_after_attendance`, `comment_required`, `description_too_short`, `duplicate_identity`, `event_started`, `file_or_link_required`, `grade_required`, `guardian_consent_required`, `hackathon_full`, `hackathon_not_open_to_team`, `initiative_full`, `initiative_not_active`, `initiative_not_open`, `initiative_not_started`, `invalid_transition`, `invite_invalid`, `member_in_another_team`, `new_owner_must_be_member`, `not_a_student`, `not_a_teacher`, `not_eligible`, `not_finished_yet`, `not_reviewable`, `not_withdrawable`, `out_of_stock`, `owner_cannot_leave`, `profile_missing`, `qr_window_closed`, `reason_required`, `recipient_deleted`, `registration_closed`, `reviewer_invalid`, `role_change_not_supported`, `role_full`, `role_not_open`, `school_required`, `signup_closed`, `storage_quota_exceeded`, `submission_closed`, `target_must_be_verified_student`, `target_other_school`, `team_already_registered`, `team_full`, `team_not_recruiting`, `team_not_registered`, `team_size_out_of_range`, `telegram_already_linked`, `telegram_required`, `terms_required`, `token_invalid`, `too_early`, `too_many_files`, `work_must_belong_to_team` |
| `PT429` | `rate_limited` |
| Deltas | Δ2 `already_verified`, `grade_too_low`, `join_code_invalid` (copy only: the UI shows it when `submit_school_join_code` returns `false`; never raised) · Δ3 `grade_out_of_range`, `too_many_proposals`, `cannot_mark_self`, `initiative_not_finished`, `already_reported`, `adult_on_site_required`, `signup_already_confirmed` · Δ4 `too_many_applications`, `team_frozen` (P0001; P7 addition) · Δ5 `cannot_report_own`, `work_changed` (P0001; P7 addition) · Δ6 `email_domain_blocked`, `live_data_exists` · P7 hardening `correction_window_closed` (P0001) |

`mark_attendance` returns result values instead of errors for scan outcomes (`marked`, `already_marked`, `already_confirmed`, `not_registered`, `invalid_token`); `redeem_coupon` returns `scan_result` values (Δ6 adds `reason`). Both map to `attendance.result.*` and `scan.result.*` copy.

---

## §9 Storage [N4]

### §9.1 Buckets (1200)

| Bucket | Public | Max file | MIME (N4) | Path (first folder decides access) | Read | Write |
|---|---|---|---|---|---|---|
| `avatars` | yes | 1 MB | jpeg, png, webp | `<user_id>/<uuid>.<ext>` | public URL | **dormant (R29):** the MVP has no avatar-upload UI or code path; every role picks a preset or initials (`docs/02` §4.9, US-AUTH-13). Δ2 makes `private.can_upload_avatar()` return false, so the 1200 policies admit nobody until Stage 2 |
| `initiative-covers` | yes | 2 MB | jpeg, png, webp | `<initiative_id>/<uuid>.<ext>` | public URL | **dormant (R30):** no cover upload in the MVP; Δ3 drops the insert/update policies; category art is the picture |
| `work-files` | **no** | **20 MB** | pdf, docx, pptx, xlsx, jpeg, png, webp | `<work_id>/<uuid>.<ext>` (no name in the path: N5, N6) | `private.can_view_work` → signed URL | `private.can_edit_work` (author or team member while `draft`/`needs_revision`) |
| `certificates` | **no** | 5 MB | pdf | `<recipient_id>/<code>/<lang>.pdf` (§14.5) | `private.can_view_certificate_owner` (P7 hardening: holder, staff of the holder's school, admin; no committee); in practice the server reads with the secret key | server only (secret key) |
| `partner-assets` | yes | 1 MB | png, jpeg (pdf-lib embeds PNG/JPG only; no SVG: XSS risk) | `<partner_slug>/logo-<uuid>.<png or jpg>`, `<partner_slug>/seal-<uuid>.<png or jpg>` (P7 addition: a new name with every upload, so issued certificates keep the seal their snapshot names) | public URL | admin |

Free plan: 50 MB maximum per file and 1 GB of storage in total [V]; all bucket limits sit below that, hence 20 MB per work file and the per-student quota. Video and repositories are links only (N4, `works.links`). Seals in the public `partner-assets` bucket are downloadable by anyone; authenticity rests on the certificate code (F4.3), not on the seal image.

### §9.2 Policies (1200)

`storage.objects` policies per bucket: `avatars_insert/update/select_own/delete` (own folder + `can_upload_avatar`; select is needed for upsert, public URLs skip RLS; dormant after Δ2, R29); `covers_insert/update/select/delete` (insert/update dropped by Δ3, R30; `can_manage_initiative(try_uuid(folder[1]))`); `work_files_read` (`anon` + `authenticated`, `can_view_work(folder[1])`), `work_files_insert/update` (`can_edit_work`), `work_files_delete` (`can_edit_work` or admin); `certificates_read` (`can_view_certificate_owner(folder[1])`; P7 hardening: holder, staff of the holder's school, admin; no committee); `partner_assets_*` (admin). Test 060 covers the work-file matrix (guest: public reviewed only; schoolmate: school + public, never drafts; author: own drafts; no uploads into others' works).

### §9.3 Upload flow (browser → Storage) [F3.1]

Vercel caps request bodies at 4.5 MB and Server Actions at 1 MB [V], so files never pass through Next.

1. The work exists first (a `draft` row inserted by `saveWorkDraft`).
2. Images: `compress(file)` with `compressorjs` (max side 1920 px, quality 0.8, `retainExif: false` strips GPS/EXIF: N9; output JPEG because Safari cannot encode WebP) [V], always with `strict: false`: the default `strict: true` returns the untouched original, EXIF and GPS included, whenever the re-encode comes out larger (P4). The cover is a second 1280 px pass, stored as `<work_id>/<uuid>.jpg` and referenced by `works.cover_path`, not as a `work_files` row; the check `works_cover_path_ck` takes no other folder (P7 addition).
3. Path `<work_id>/<crypto.randomUUID()>.<ext>`: `ext` comes from the MIME type (`pdf`, `docx`, `pptx`, `xlsx`, `jpg`, `png`, `webp`), never from the original name, which students often make their own name (N5, N6, N9). The original stays in `work_files.file_name`; guests and schoolmates receive it only for works signed by name (guests: only when the author has a known grade of 9 or above; Δ4) and otherwise see «Файл 1 · PDF». The author, team and staff always see the original.
4. `supabase.storage.from('work-files').upload(path, file, { contentType: file.type, upsert: false })` [V]. Standard uploads are recommended up to 6 MB [V]; files of 6–20 MB use the same call (resumable TUS uploads are Stage 2), and the UI shows «Большой файл — загрузка займёт время».
5. Insert the `work_files` row (`work_id`, `storage_path`, `file_name`, `mime_type`, `size_bytes`, `sort_order`). RLS re-checks `can_edit_work`; CHECKs enforce the path prefix, MIME and size; the trigger enforces 20 files per work (`too_many_files`) and 100 MB per student (`storage_quota_exceeded`). If the insert fails, the client deletes the uploaded object.
6. HEIC files are refused with their own reason (not in N4; iOS usually hands over a JPEG). A decode error refuses the photo («не получилось обработать фото»): the unstripped original would keep EXIF/GPS (N9).
7. Pseudonymous and anonymous works require the checkbox «В файлах нет моей фамилии» (docs/01 §7.5): file contents (document properties such as the PDF/DOCX author field included) are the one place masking cannot reach; names and paths are covered by step 3 and Δ4.

There is no initiative or hackathon cover upload (R30) and no avatar upload (R29) in the MVP.

### §9.4 Downloads

- **Private `work-files`:** signed URLs created on the server with the viewer's own client (RLS decides through `can_view_work`; for guests the server client runs as `anon`, which the policy allows for reviewed public works): `createSignedUrl(path, 600)` for a file (10 minutes), `createSignedUrls(paths, 3600)` for a page of covers [UNVERIFIED method names in the stack research: check Context7].
- **Download names:** the object name is `<uuid>.<ext>` (§9.3). Masked viewers download it under the neutral label; the author, team and staff get the original `file_name` through the signed URL's download option (`createSignedUrl(path, 600, { download: fileName })` [UNVERIFIED option shape: check Context7]).
- **Public buckets:** `getPublicUrl(path)`.
- **`certificates`:** only through `/api/certificates/[code]/pdf` (§14).
- Files are served from the Storage domain, never inlined into our HTML.

### §9.5 Quotas and housekeeping

| Limit | Value | Enforced by |
|---|---|---|
| per work file | 20 MB | bucket limit + `work_files.size_bytes` CHECK |
| files per work | 20 | trigger `work_files_before_insert` |
| per student | 100 MB | same trigger (sum of `size_bytes` by uploader) |
| project total | 1 GB (Free) | `/admin` shows `sum(work_files.size_bytes)` and warns at 700 MB |
| orphans | `work-files` objects older than 24 h referenced neither by `work_files.storage_path` nor by `works.cover_path` (work covers are separate objects, §9.3) | daily job (§12.7), through the Storage API, never SQL deletes on `storage.objects`; the selection is a pure, unit-tested function (P7); nothing goes while `work_files` has no row at all, as in a database that is being restored (P7 addition) |

---

## §10 i18n [N2]

### §10.1 Locales and resolution

| Locale | Label | Role |
|---|---|---|
| `ru` | Русский | default and source of truth |
| `kk` | Қазақша | ISO code `kk` (never `kz`); every string drafted and flagged for native review |
| `en` | English | complete |

No locale prefix in URLs (decisions.md). Resolution order: the `NEXT_LOCALE` cookie → the profile (`profiles.locale`, copied into the cookie at sign-in and onboarding when the cookie is missing) → `Accept-Language` (`ru-KZ` → `ru`, `kk-KZ` → `kk`, the common wrong tag `kz` → `kk`) → `ru`. next-intl 4.17.3 runs **without i18n routing** [V].

### §10.2 Files

```ts
// next.config.ts — the plugin finds src/i18n/request.ts [V]
import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'
const nextConfig: NextConfig = { images: { unoptimized: true } /* + headers, rewrites, outputFileTracingIncludes: §11, §14, §18 */ }
export default createNextIntlPlugin()(nextConfig)
```

```ts
// src/i18n/request.ts [V]
import { getRequestConfig } from 'next-intl/server'
import { cookies, headers } from 'next/headers'
export const locales = ['ru', 'kk', 'en'] as const
export type Locale = (typeof locales)[number]
const isLocale = (v?: string): v is Locale => !!v && (locales as readonly string[]).includes(v)
function fromAcceptLanguage(h: string | null): Locale | undefined {
  for (const part of h?.split(',') ?? []) {
    const base = part.split(';')[0].trim().toLowerCase().split('-')[0]
    const mapped = base === 'kz' ? 'kk' : base
    if (isLocale(mapped)) return mapped
  }
}
const fromCookieOrHeader = (cookie: string | undefined, acceptLanguage: string | null): Locale =>
  isLocale(cookie) ? cookie : fromAcceptLanguage(acceptLanguage) ?? 'ru'
export default getRequestConfig(async ({ locale: requested }) => {
  const locale: Locale = isLocale(requested)
    ? requested                                                         // explicit getTranslations({ locale }) / getFormatter({ locale })
    : fromCookieOrHeader((await cookies()).get('NEXT_LOCALE')?.value, (await headers()).get('accept-language'))
  return { locale, timeZone: 'Asia/Almaty', messages: (await import(`../../messages/${locale}.json`)).default }
})
```

An explicit `locale` passed to `getTranslations` / `getFormatter` always wins: next-intl hands it to `getRequestConfig` and uses whatever locale the function returns, so ignoring the argument would silently return the cookie language (P5's per-locale category labels and P6's bilingual presenter screen rely on it; P1 §5.6 item 8).

The root layout renders `<html lang={locale}>` and `<NextIntlClientProvider>`, which inherits locale, messages and time zone from `request.ts` in v4 [V]; pass a picked subset of messages to shrink the client payload on heavy pages. Reading cookies makes every page dynamic, which is intended (§1.3). Type safety: `declare module 'next-intl' { interface AppConfig { Locale: Locale; Messages: typeof import('../messages/ru.json') } }` [V].

Fonts: `next/font/google` Inter with `subsets: ['latin', 'cyrillic', 'cyrillic-ext']`, `display: 'swap'`, `variable: '--font-inter'` (Ә Ғ Қ Ң Ө Ү Һ are in `cyrillic-ext`; ₸ in `latin-ext`, loaded on demand) [V]. P1 acceptance check: render «Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі ₸ №» at 400/500/600/700 (glyph coverage [UNVERIFIED]).

### §10.3 Message files

- `messages/ru.json` (source), `messages/kk.json`, `messages/en.json`, one nested object per namespace: `common`, `ui` (built-in component microcopy, `docs/02` §8.9), `nav`, `portal`, `auth`, `onboarding`, `home`, `volunteer`, `attendance`, `projects`, `teams`, `hackathons`, `teacher`, `committee`, `admin`, `launch`, `scan`, `certificates`, `verify`, `notifications`, `telegram`, `settings`, `privacy`, `search`, `explore`, `pwa`, `errors`, `auth.errors`, `categories` (the 12 category labels, P2), `stats` and `export` (P5).
- `messages/kk.review.md`: every new or changed KK key with its RU source, for the native-speaker review (AGENTS.md).
- Add a key to `ru.json` first, then `en.json` and `kk.json`; never hard-code UI strings.
- Notification copy: `notifications.<kind with "." replaced by "_">.title/body`; Telegram copy: `telegram.<same>`; error copy: `errors.<key>` (§8.13).
- ICU plurals: RU `one/few/many/other` (`other` covers fractions such as 1,5 часа), KK `one/other`, EN `one/other` [V]:

```json
{ "hours": "{count, plural, one {# час} few {# часа} many {# часов} other {# часа}}" }
{ "hours": "{count, plural, one {# сағат} other {# сағат}}" }
{ "hours": "{count, plural, one {# hour} other {# hours}}" }
```

### §10.4 Dates and numbers

- Format on the **server**: `getFormatter()` / `getTranslations()` in Server Components with `timeZone: 'Asia/Almaty'` (UTC+05:00 since 2024-03-01) [V]. Node 24 on Vercel formats `kk` fully («2026 ж. 14 желтоқсан, дүйсенбі») [V]; some embedded Chromium builds silently fall back to English for `kk` [V].
- Client components receive preformatted strings, or check `new Intl.DateTimeFormat('kk', { month: 'long' }).format(new Date(2026, 0, 15)) === 'қаңтар'` before formatting `kk` locally and fall back to server strings otherwise.
- 24-hour time, digits for numbers, `dateStyle: 'medium'` for dates, relative time for «5 мин назад» via the formatter.

### §10.5 Language switcher

`LanguageSwitcher` (docs/02 §5.3.6) calls a Server Action:

```ts
'use server'
import { cookies } from 'next/headers'
import { refresh } from 'next/cache'
export async function setLocale(locale: 'ru' | 'kk' | 'en') {
  (await cookies()).set('NEXT_LOCALE', locale, { path: '/', maxAge: 31536000, sameSite: 'lax' })
  // signed in: update profiles.locale (used by Telegram, PDFs, the digest)
  refresh()
}
```

### §10.6 Other channels

| Channel | Language |
|---|---|
| Telegram messages | the recipient's `profiles.locale`; unlinked chats use Telegram's `language_code` mapped to `kk`/`ru`/`en`, else `ru`. Load messages with next-intl's core translator outside React (`createTranslator` from `next-intl`, or `getTranslations({ locale, namespace })` from `next-intl/server`) [UNVERIFIED API: check Context7] |
| Certificate PDF | the viewer's interface locale at download (docs/01 §7.12), `?lang=` override (§14.3) |
| Exports | the requester's locale for headers; data as stored |
| Auth emails | one trilingual template (Supabase templates are project-wide, §5.5) |

### §10.7 Checks

`pnpm i18n:check` (`scripts/i18n-check.mjs`) fails when `kk.json` or `en.json` lack a key of `ru.json`, when a key is unused in `src/`, or when a §8.13 error key has no copy. CI runs it.

---

## §11 PWA [U1]

### §11.1 Manifest

```ts
// src/app/manifest.ts — a special Route Handler, served at /manifest.webmanifest and linked automatically [UNVERIFIED path]
import type { MetadataRoute } from 'next'
import { brand } from '@/config/brand'
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: brand.name, short_name: brand.name, lang: 'ru', dir: 'ltr',
    description: 'Волонтёрство, проекты и ресерчи школы. Каждое достижение подтверждает учитель.',   // docs/02 §3.4
    start_url: '/', scope: '/', display: 'standalone',
    background_color: '#5B52FF',      // violet splash (research ruling)
    theme_color: '#FFFFFF',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Мой QR', url: '/me/qr', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Сканер', url: '/scan', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  }
}
```

- `themeColor` goes in `export const viewport: Viewport`, not in `metadata` [V]. The root layout exports only `generateMetadata()` (never also `metadata`: Next forbids both in one segment; §18.6), and it returns `icons` (`/icons/favicon.svg`, `/icons/favicon-48.png`, apple `/icons/apple-touch-icon-180.png`) and `appleWebApp: { capable: true, title: 'Qadam', statusBarStyle: 'default' }` (light status bar, research ruling) [UNVERIFIED key names: check the bundled Next docs].
- `start_url` is the portal: `/` redirects signed-in, onboarded users to `roleHome` (§5.13).
- The «Сканер» shortcut opens `/scan`, which shows a no-permission state to people without a live grant.

### §11.2 Icons (from `brand/`)

| File in `public/icons/` | Source | Use |
|---|---|---|
| `icon-192.png`, `icon-512.png` | `brand/icons/png/icon-192.png`, `icon-512.png` | manifest `any` |
| `icon-maskable-512.png` | `brand/icons/png/icon-maskable-512.png` | manifest `maskable` (mark inside the 40 % safe circle) |
| `apple-touch-icon-180.png` | `brand/icons/png/apple-touch-icon-180.png` | iOS home screen |
| `favicon.svg`, `favicon-48.png` | `brand/icons/favicon.svg`, `brand/icons/png/favicon-48.png` | browser tab (the SVG switches to white bars in dark mode) |

### §11.3 Service worker (`public/sw.js`)

Hand-written (no Serwist: webpack plugins break Turbopack builds) [V]. App shell and static assets only; **never** authenticated data.

```js
// public/sw.js — served at /sw.js, scope '/'. Bump VERSION whenever precached files change.
const VERSION = 'qdm-v1', SHELL = `${VERSION}-shell`, STATIC = `${VERSION}-static`
const OFFLINE = '/offline.html'
const PRECACHE = [OFFLINE, '/icons/icon-192.png', '/icons/icon-512.png', '/brand/qadam-mark.svg']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!k.startsWith(VERSION)) await caches.delete(k)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return                       // Supabase, Google, Telegram: untouched
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return
  if (req.headers.has('RSC') || url.searchParams.has('_rsc')) return    // per-user RSC payloads: never cache
  if (req.mode === 'navigate') {                                        // network only, offline fallback
    e.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE)) || Response.error()))
    return
  }
  if (/^\/(_next\/static|icons|art|brand|vendor)\//.test(url.pathname)) { // immutable or versioned: cache first
    e.respondWith(caches.open(STATIC).then(async (c) => {
      const hit = await c.match(req); if (hit) return hit
      const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res
    }))
  }
})
```

- Registration: `src/components/pwa/register-sw.tsx` (client, mounted once in the root layout): in production only, `navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })` [V].
- `next.config.ts` → `headers()` for `/sw.js`: `Content-Type: application/javascript; charset=utf-8`, `Cache-Control: no-cache, no-store, must-revalidate` [V].
- The zxing WASM (~959 KB) is cached on the first `/scan` visit through the `/vendor/` rule; coordinators open `/scan` once on good Wi-Fi before the event (docs/04).

### §11.4 Offline page and offline QR

- `public/offline.html`: static, trilingual («Нет соединения» / «Байланыс жоқ» / "You're offline"), inline CSS with the brand tokens, no framework, works even when no JS chunk is cached. `next.config.ts` rewrites `/offline` → `/offline.html` so the canonical route exists (a rewrite to a public file is [UNVERIFIED]; fallback: link `/offline.html` directly).
- Its inline script reads `localStorage` and, when present, shows the saved coupon and participant QR by injecting the stored SVG (only strings that start with `<svg`; all other values set with `textContent`).
- Writers (research ruling: localStorage, not the service-worker cache):
  - `/me/coupon` → `qadam:coupon:v1:<slug>` = `{ token, short_code, prize_label, redeem_location, redeem_ends_at, holder: { first_name, grade }, status, qr_svg, saved_at }` (docs/04 §5.10);
  - `/me/qr` → `qadam:qr:v1` = `{ payload, display_name, qr_svg, saved_at }`.
- Online pages render from the server; offline they render from these keys with the `OfflineBanner` «Нет интернета — показан сохранённый код». Sign-out clears every `qadam:*` key (§5.14). The scanner never works offline (§17.6).

### §11.5 Install prompts

| Platform | Behaviour |
|---|---|
| Chromium (Android, desktop) | capture `beforeinstallprompt` (prevent default, keep the event); `InstallPrompt` (docs/02 §5.4.8) appears after a meaningful moment (first join, first submit, or as the `/me` row that P2 places, key `pwa.install`, US-FND-01), never on `/go`, `/scan`, `/me/coupon`; «Установить» calls `prompt()`; a dismissal hides it for 14 days (`qadam:install:dismissed_at`) |
| iOS Safari | no `beforeinstallprompt` [V]: a sheet with «Поделиться → На экран «Домой»» when not standalone (`matchMedia('(display-mode: standalone)').matches` or `navigator.standalone`) [V]. iOS 26 opens home-screen sites as web apps by default [V] |
| Installed (any) | hide install UI; CSS variant `standalone:` (`@custom-variant standalone { @media (display-mode: standalone) { @slot; } }`) [V] |

### §11.6 iOS caveats

- Home-screen apps do not share cookies or storage with Safari: users sign in again inside the app [V].
- Camera permission may be re-prompted in standalone mode (WebKit bugs) [V reports, current behaviour UNVERIFIED]: coordinators scan in a Safari tab (`docs/02` §5.7.9 notice); keep `/scan` on one route with no hash changes.
- Web Push needs an installed app on iOS 16.4+; out of MVP scope: Telegram covers push (F5.2) [V].
- Screen Wake Lock: Safari 16.4+, home-screen apps from iOS 18.4 [V launch research].

---

## §12 Notifications pipeline [F5.2, F6.2]

### §12.1 Flow

```mermaid
flowchart LR
  RPC["RPC (join, review, confirm …)"] -->|"private.notify"| N[("notifications row<br/>telegram_status pending or skipped")]
  JOB["/api/cron/tick tasks"] -->|"Δ7 enqueue_notifications"| N
  N -->|"bell: polling 30 s"| BELL["NotificationBell + /notifications"]
  SA["Server Action"] -->|"after(flushTelegram)"| FAN["flushTelegram()"]
  JOB --> FAN
  FAN -->|"Δ7 claim_telegram_batch"| N
  FAN -->|"grammY sendMessage / sendPhoto"| TG["Telegram"]
```

`private.notify(user_id, kind, payload, link)` inserts the row and sets `telegram_status = 'pending'` only when the user has a linked, unblocked Telegram account, `notification_prefs.telegram` is not `false` and the kind is not in `notification_prefs.telegram_muted`; otherwise `skipped`. Before P7 nobody has linked Telegram, so every row is in-app only.

### §12.2 Kinds

Names are canonical here; behaviour, timing and copy belong to `docs/01` §10 (row ids N-nn). "Producer" is where the row is written; † = added after the tested SQL.

| Kind | Producer | Recipients | Link | Telegram | docs/01 |
|---|---|---|---|---|---|
| `signup.registered` / `signup.waitlisted` | `join_initiative` | the student | `/volunteer/[id]` | yes | N-01/02 |
| `signup.promoted` | `private.promote_waitlist` | the student | `/volunteer/[id]` | yes | N-03 |
| `initiative.changed` † | Δ3 trigger `initiatives_after_change` | registered + waitlisted | `/volunteer/[id]` | yes | N-04 |
| `initiative.cancelled` | `set_initiative_status` | registered + waitlisted | `/volunteer/[id]` | yes | N-05 |
| `initiative.reminder` † | job (18:00 the day before; 2 h before only with 15-minute ticks) | registered | `/me/qr` | yes | N-06 |
| `initiative.new` | `set_initiative_status(→ published)` | verified students of the school | `/volunteer/[id]` | daily merged message (cap) | N-07 |
| `certificate.issued` | `private.issue_certificate` (confirmation, defence, award, Δ7 hackathon finish) | holder | `/me/certificates` | yes | N-08, N-20 (N-08 is delivered as this kind: every confirmation issues a certificate; there is no separate `hours.confirmed`) |
| `initiative.approved` / `initiative.returned` | `set_initiative_status` | the proposer | `/volunteer/[id]` | yes | N-09/10 |
| `work.reviewed` / `work.needs_revision` | `review_work` | author + team | `/projects/[id]` | yes | N-11/12 |
| `work.hidden` | `moderate_work` | author | `/projects/[id]` | yes | N-13 |
| `team.recruiting` † (Should) | job, daily batch by matching skills | students of the school | `/teams/[id]` | daily merged message | N-14 |
| `team.application_new` / `team.application_decided` | `apply_to_team` / `decide_application` | leads / applicant | `/teams/[id]` | yes | N-15/16 |
| `hackathon.registered` | `register_hackathon_team` | team members | `/hackathons/[id]` | yes | N-17 |
| `hackathon.registration_open` | `set_hackathon_status` | verified students of the school | `/hackathons/[id]` | daily merged message | N-18 |
| `certificate.revoked` | `revoke_certificate`, `reissue_certificate` (P7 addition) | holder | `/me/certificates` | yes | N-19 |
| `coupon.issued` | `private.issue_coupon` | the student | `/me/coupon` | photo of the QR + backup code | N-21 |
| `coupon.redeemed` † | not built in the MVP (the coupon card polls); reserved | — | — | — | N-22 |
| `coordinator.granted` | `grant_coordinator` | the student | `/scan` | yes | N-23 |
| `membership.verified` | `verify_student_membership`, Δ2 `submit_school_join_code` | the student | `/home` | yes | N-24 |
| `consent.recorded` † | Δ2 `record_guardian_consent` | the student | `/me/settings?section=privacy` | yes | N-25 |
| `report.resolved` † | Δ5 trigger on `reports` status | reporter | — | no | N-26 |
| `digest.weekly` † | job, Sunday 18:00; Telegram only (no row) | students with the digest on | `/home` | yes | N-27 |
| `telegram.linked` | `consume_telegram_link_token` | the user | `/me/settings` | yes | N-28 |
| `hours.dispute` † (Should) | Δ3 `dispute_hours` | curator; after 7 days the school_admin (job) | `/teacher/initiatives/[id]` | no | N-29 |
| `teacher.verification_requested` | `complete_onboarding(teacher)` | the school's school_admins; every admin when the school has none (link `/admin`, Δ2) | `/teacher/school?view=teachers` | yes | N-30 |
| `teacher.verified` / `teacher.status_changed` | `set_teacher_status` | the teacher | `/teacher` | yes | N-31 |
| `membership.requested` † | job, daily batch | school_admins | `/teacher/school?view=students` | yes | N-32 |
| `consent.requested` † | job, daily batch (Δ2 `consent_requested_at`) | school_admins | `/teacher/school?view=students` | yes | N-33 |
| `initiative.proposed` † | Δ3 `set_initiative_status(→ pending_approval)` | preferred curator, else school_admins | `/teacher/initiatives?seg=pending` | yes | N-34 |
| `work.submitted` | `submit_work` | chosen reviewer, else school_admins | `/teacher/reviews/[workId]` | yes (merged when > 3 an hour) | N-35 |
| `review.overdue` † | job, daily | reviewer after 3 days; school_admins after 7 | `/teacher/reviews` | yes | N-36 |
| `confirm.pending` † | job, daily | curator after 24 h; school_admins after 7 days | `/teacher/initiatives/[id]` | yes | N-37 |
| `proposal.pending` † | job, daily | preferred curator or school_admins after 3 days | `/teacher/initiatives?seg=pending` | yes | N-38 |
| `report.new` † | Δ5 trigger `reports_after_insert` | the school's school_admins | `/teacher/school?view=reports` | yes; `bullying` ignores quiet hours | N-39 |
| `role.changed` | `set_user_role` | the user | `/teacher` | yes | N-40 |
| `digest.teacher` † | job, Sunday 18:00; Telegram only (no row) | teachers with pending items | `/teacher` | yes | N-41 |

Payloads carry ids, titles and the values their copy needs, never emails, legal names or student free text; UI and Telegram templates render them as plain text. Payload keys used by templates: `position` (N-02), `name` (display names: N-09, N-30), `hours` (N-08), `title` and `expires_at` (N-23) (Δ3 G2), `role` (N-15, Δ4); P7 addition: `initiative_id`, `title`, `starts_at`, `location`, `window` (`day_before` or `2h`; N-06), `team_id`, `team`, `role` (N-14), `code`, `title`, after a correction `replaced_by` (N-19), `count` (N-32, N-33, N-38), `count`, `days` (N-36), `initiative_id`, `title`, `days` (N-37). A dispute message stays on the signup row, never in the `hours.dispute` payload (Δ3 G4).

### §12.3 Bell and page

- `NotificationBell` (header on mobile tab roots, rail footer on desktop): unread count from the browser client, `select('id', { count: 'exact', head: true }).is('read_at', null)`, refreshed every 30 s while visible, on focus and after navigation (docs/01 §10.1). Badge shows a dot; the page shows «9+» above nine.
- `/notifications` (Server Component): last 50 rows; opening the page marks unread rows read (Server Action updating `read_at`); each item links to `link`; empty state per docs/02.

### §12.4 Realtime: not used

Free Realtime allows 200 concurrent connections [V]; a launch hall exceeds it. Every live number polls:

| Surface | Interval |
|---|---|
| bell | 30 s while visible + on focus |
| coupon card `/me/coupon` | 4 s for 3 minutes after opening or refocus, then 15 s; stops on `redeemed`/`void` |
| presenter screen | `campaign_live_stats` every 2 s |
| scanner counters | `campaign_live_stats` every 10 s |
| teacher inbox, attendance list | on focus and after each action |

`usePolling(fn, intervalMs, { pauseWhenHidden: true })` in `src/lib/polling.ts` implements all of them.

### §12.5 Telegram fan-out

1. Every Server Action whose RPC may notify ends with `after(flushTelegram)` [V: runs after the response, even after `redirect()`, up to the function's max duration, 300 s on Hobby].
2. `flushTelegram()` (`src/features/notifications/telegram-fanout.ts`, server-only, secret key) loops `claim_telegram_batch(50)` (Δ7) until it returns nothing or 240 s have passed (P7 addition: 120 s inside a tick, 60 s at its end). Before Δ7 (P3–P6) it is a no-op; P7 addition: so it is without `TELEGRAM_BOT_TOKEN`, because a claim marks rows as sent.
3. Rendering: `telegram.<kind>` copy in the recipient's locale with payload values; one inline button «Открыть» → `${NEXT_PUBLIC_SITE_URL}${link}` with `?src=tg&nk=<kind>` (signed-out users land on `/login?next=…`). Several rows for one user in a batch merge into one message. P7 addition: that message has five lines at most and leads to `/notifications`; `coupon.issued` and `report.new` always go alone; plain text without `parse_mode`; an address that somebody else has typed and no member of the staff has approved is never passed on: the title of the notification stands alone then.
4. `coupon.issued`: `sendPhoto` with a PNG of `https://<project>.vercel.app/coupon/<token>` (`renderQrPng`, §17.2; the token read with the secret key), caption = prize + backup code, `protect_content: true` (stops forwarding, not screenshots) [V].
5. Pacing: 40 ms between messages (about 25/s; Telegram allows about 30/s overall and 1/s per chat) [V]; `@grammyjs/auto-retry` honours `retry_after` on 429 (P7 addition: up to 10 s, three times; three messages are on their way at once).
6. Errors: `403` "bot was blocked" → `telegram_links.is_blocked = true` and the row `failed` (only the code counts, not the text); other errors → `failed`. Nothing is retried except by the next flush or tick for rows still `pending`. P7 addition: claimed rows count as `failed` until they are sent, so nothing is called sent that never left; what certainly did not leave (a longer pause on `429`, `401`, `404`, no connection) goes back to `pending` and ends the run; a `5xx` or a lost answer ends the run too, stays `failed` and is never sent twice.
7. Quiet hours 22:00–08:00 Asia/Almaty for everyone (docs/01 §10.1) are applied by `claim_telegram_batch`, except `report.new` with reason `bullying`; rows created at night wait for the first morning tick.
8. Batched kinds (`initiative.new`, `team.recruiting`, `hackathon.registration_open`, `membership.requested`, `consent.requested`) are excluded from `claim_telegram_batch`; the daily batch task sends one merged message per user (students: at most one «Для тебя: …» message a day; P7 addition: on Sunday after the digest, for those who got none) and marks them `sent`.

### §12.6 Preferences

`profile_private.notification_prefs` (default `{"telegram": true, "telegram_muted": []}`): `/me/settings` toggles Telegram on/off and mutes kinds by group; the digest switch is stored as the muted kind `digest.weekly`. In-app rows are always written (docs/01 §10.1).

Groups (single source: `src/features/telegram/groups.ts`, P7 §5.6; a group toggle writes or removes all its kinds in `telegram_muted`, `telegram: false` mutes everything): students `forYou` (`initiative.new`, `team.recruiting`, `hackathon.registration_open`), `mySignups`, `reminders`, `reviews`, `teams`, `certificates`, `digest`; staff `staffDigest` (`digest.teacher`). Always on: `coupon.issued`, the staff queues and account events (`coordinator.granted`, `membership.verified`, `consent.recorded`, `telegram.linked`, `teacher.*`, `role.changed`, `work.submitted`, `review.overdue`, `confirm.pending`, `proposal.pending`, `initiative.proposed`, `membership.requested`, `consent.requested`, `report.new`). In-app only: `report.resolved` and `hours.dispute`. A unit test proves that the union equals the §12.2 kinds minus the reserved `coupon.redeemed`.

### §12.7 Scheduled jobs

One idempotent endpoint, `/api/cron/tick` (Route Handler, secret key, `Authorization: Bearer $CRON_SECRET` checked first, `maxDuration = 300`). Each task runs only when `claim_job(task, every)` (Δ7) returns true; before Δ7 the P1 skeleton runs only the keep-alive.

| Task | At most once in (P7 addition) | When (Asia/Almaty) | Does |
|---|---|---|---|
| `keepalive` | 1 minute | every tick | one cheap PostgREST query (keeps the Free project active, §20.6) |
| `telegram_flush` | 1 minute | every tick outside quiet hours | `flushTelegram()` for rows an `after()` missed |
| `retention` | 20 hours | daily | `run_retention()` only if `pg_cron` is unavailable (§20.6): `RETENTION_IN_TICK` in `src/features/admin/tick-config.ts`, `false` today |
| `account_deletion` | 20 hours | daily | users with `deletion_requested_at` older than 7 days: `prepare_account_deletion` → remove returned paths, the covers in the folders of their works and **everything under `certificates/<user_id>/`** and `avatars/<user_id>/` (the function returns the cached certificate PDF paths it collected before clearing `pdf_path`; the job removes both) → `auth.admin.deleteUser(id)`, which ends every session too; an `admin` is never deleted, and an account whose files could not all be removed waits for the next run (P7 addition) |
| `orphans` | 20 hours | daily | delete `work-files` objects older than 24 h referenced neither by `work_files.storage_path` nor by `works.cover_path` (work covers are separate objects, §9.3; a pure, unit-tested selection, P7) |
| `staff_nudges` | 20 hours | daily ≥ 08:00 and before 22:00 (end of quiet hours; the morning cron fires 08:00–08:59) | `review.overdue`, `confirm.pending`, `proposal.pending`, `hours.dispute` escalation, `membership.requested`, `consent.requested` |
| `evening` | 20 hours | daily ≥ 18:00 and before 22:00 | `initiative.reminder` for tomorrow; `team.recruiting`; students' merged daily message (§12.5 item 8) |
| `reminders_2h` | 10 minutes | every tick outside quiet hours | events starting in 1:30–2:15 h, so a late tick loses nobody (needs 15-minute ticks); P7 addition: none for a start before 10:00, whose reminder would fall into the quiet hours, and none for who joined less than 2 h before |
| `digest` | 6 days | Sunday ≥ 18:00 and before 22:00 | `digest.weekly`, `digest.teacher` (Telegram only; skipped when nothing is new) |

P7 addition: a tick asks the clock first and `claim_job` second, starts no task later than 200 s after its beginning, gives a failed one a second try and flushes Telegram once more at the end. The endpoint answers 401 without the secret, else `{ ok, ran, skipped, failed }`: 200, or 500 (and a `server_error` event) when a task has failed.

Triggers: a Vercel **Schedule** every 15 minutes (Beta; Hobby allows 15-minute schedules and 5,000 runs per billing period [V]) is the primary scheduler, declared in `vercel.json` as `schedules.tick = { schedule: '*/15 * * * *', path: '/api/cron/tick', requestMethod: 'GET' }` (§20.2; Schedules POST by default, so the route answers GET and POST alike; if the Hobby deployment rejects the key, configure it in the dashboard or ship without it and record that `reminders_2h` is off); two legacy **Cron Jobs** in `vercel.json` are the safety net and always exist: `0 3 * * *` (08:00 Almaty) and `0 13 * * *` (18:00 Almaty). Hobby crons run once a day and fire anywhere within the scheduled hour; more frequent expressions fail the deployment [V]. Without the Schedule, everything runs except `reminders_2h` (docs/01 §10.1 fallback).

Δ7 adds `enqueue_notifications(p_user_ids uuid[], p_kind text, p_payload jsonb, p_link text)` (service role) so jobs reuse `private.notify` (Telegram eligibility, mutes) instead of re-implementing it.

---

## §13 Telegram bot [G2, S4, F6.1–F6.3, L2]

### §13.1 Setup

- grammY 1.48.0 behind a Route Handler webhook; adapter `'std/http'` (standard `Request` → `Response`; `'next-js'` is for the Pages Router) [V]. The adapter checks `X-Telegram-Bot-Api-Secret-Token` and answers 401 on a mismatch [V].
- `scripts/set-webhook.mts` (run once against production, after the owner's go: `node --env-file=.env.prod.local scripts/set-webhook.mts`, with `NEXT_PUBLIC_SITE_URL` = the production URL, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` added to the owner's `.env.prod.local`; never create `.env.production.local`, which Next.js would load into every local production build, P7):

```ts
import { Bot } from 'grammy'
const bot = new Bot(process.env.TELEGRAM_BOT_TOKEN!)
await bot.api.setWebhook(`${process.env.NEXT_PUBLIC_SITE_URL}/api/telegram/webhook`, {
  secret_token: process.env.TELEGRAM_WEBHOOK_SECRET!,   // 1–256 chars, A-Z a-z 0-9 _ - [V]
  drop_pending_updates: true,
  allowed_updates: ['message', 'callback_query'],
})
// setMyCommands for ru (default), kk, en with language_code [UNVERIFIED parameter shape: check Context7]
console.log(await bot.api.getWebhookInfo(), await bot.api.getMe())   // copy getMe() JSON into TELEGRAM_BOT_INFO
```

- As built (P7 addition) the script first checks the three values (a public `https` address without a slash at the end, a secret of 16–256 characters), then sets the webhook and the menu `/qr`, `/events`, `/coupon`, `/help`, `/unlink` in ru, kk and en, and ends with the one line for `TELEGRAM_BOT_INFO`.
- The webhook lives on the production URL only (previews are behind Deployment Protection) [V].

### §13.2 Webhook route

```ts
// src/app/api/telegram/webhook/route.ts
import { Bot, webhookCallback } from 'grammy'
import { registerCommands } from '@/features/telegram/commands'
export const maxDuration = 30
const bot = new Bot(process.env.TELEGRAM_BOT_TOKEN!, { botInfo: JSON.parse(process.env.TELEGRAM_BOT_INFO!) }) // no getMe per cold start [V]
registerCommands(bot)               // private chats only; every handler uses the secret-key client
export const POST = webhookCallback(bot, 'std/http', { secretToken: process.env.TELEGRAM_WEBHOOK_SECRET! })
```

The proxy matcher excludes `/api/telegram/webhook` (no session needed, §5.12). Handlers finish well within grammY's 10 s webhook timeout [V]; long work never runs in the webhook. P7 addition: the bot is made with the first message, so a build needs no token; the route answers 404 while one of the three variables is missing, 401 to a wrong secret and otherwise always 200, or Telegram would send the same message again and again.

### §13.3 Commands

| Command | Behaviour | Data |
|---|---|---|
| `/start <token>` | links the account (§13.4); replies in the user's locale; then sends the live coupon if one exists | `consume_telegram_link_token` |
| `/start` (no token) | `telegram.start.welcome` («Это бот {brand}. Чтобы получать уведомления, свяжите Telegram в приложении: Профиль › Настройки.», P7) with a URL button to `/me/settings`; language from `from.language_code`; a person who is linked gets the `/help` text (P7 addition) | — |
| `/qr` | the participant QR as a photo (`qadam:p:<token>`), `protect_content: true` [F6.3] | `telegram_user_context` → `participant_qr` |
| `/events` | the next five (P7 addition) registered/waitlisted initiatives (title, time, place) with one «Открыть» button each [F6.3] | `telegram_user_context` → `upcoming` |
| `/coupon` | the live coupon as a QR photo + backup code + «Открыть купон», or «Купона нет.» (`telegram.coupon.none`) [L2] | `telegram_user_context` → `coupon` (+ `short_code` after Δ6) |
| `/help` | the command list | — |
| `/unlink` | deletes the link (secret key) | `telegram_links` |

Unlinked users get the `/start` answer for any command. P7 addition: any other message is answered like `/help`, and who writes to the bot again gets messages again (`is_blocked` is lifted). Group chats are ignored. The bot never shows other students' data; people are named by display name only.

### §13.4 Linking flow [F6.1, L6]

```mermaid
sequenceDiagram
  participant U as User (Qadam, /me/settings)
  participant V as Next.js
  participant D as Postgres
  participant T as Telegram
  U->>V: «Связать Telegram» (Server Action)
  V->>D: rpc create_telegram_link_token() → 32-char token (sha256 stored, 10 min, single use)
  V-->>U: open t.me/BOT_USERNAME?start=TOKEN
  U->>T: Start
  T->>V: POST /api/telegram/webhook (secret header), message /start TOKEN
  V->>D: rpc consume_telegram_link_token(token, from.id, chat.id, from.username) [secret key]
  D-->>V: user_id (or token_invalid / telegram_already_linked)
  V->>T: «Готово, {name}! Уведомления {brand} будут приходить сюда.» (telegram.link.done)
```

- The token fits the deep-link payload rule (≤ 64 characters of `A-Z a-z 0-9 _ -`) [V].
- One Telegram per account and one account per Telegram (`telegram_links` keys); a linked Telegram id also becomes a coupon claim key (L6).
- `/me/settings` shows the linked `@username` and «Отвязать» (deletes the row through RLS).

### §13.5 Coupon delivery (L2 Telegram channel, P7)

`coupon.issued` fan-out sends the QR photo with the backup code and an «Открыть купон» button; `/coupon` resends it, and so does «Получить купон в Telegram» on `/me/coupon` (`sendCouponToTelegram`; P7 addition). The card in the app stays the primary place (works offline, §11.4).

### §13.6 Limits

| Limit | Value |
|---|---|
| per chat | about 1 message/s; short bursts tolerated, then 429 [V] |
| overall | about 30 messages/s [V] |
| deep-link payload | ≤ 64 characters, `A-Z a-z 0-9 _ -` [V] |
| webhook handler | answer within 10 s (grammY default) [V] |
| photo upload | 10 MB [UNVERIFIED] (our PNGs are a few KB) |

---

## §14 Certificates [F4.1–F4.3, S5]

### §14.1 Issuance

| Kind | Issued when | RPC | Phase |
|---|---|---|---|
| `volunteer_hours` / `participation` | the curator confirms attendance (hours > 0 / 0 h) | `confirm_attendance` (R9) | rows from P3; PDF in P7 |
| `project_defense` | a teacher records a defence | `review_work(…, p_defended => true)` | rows P5; PDF P7 |
| `hackathon` / `award` | the organiser finishes a hackathon (places 1–3 → `award`) | Δ7 `finish_hackathon` | P7 |
| `award` (manual) | a teacher gives an award | `issue_award_certificate` | P7 |

Rows are created automatically and idempotently (F4.1); PDFs are rendered on demand (§14.3). Each row freezes a `snapshot` (school names, partners with seal paths, signatory, holder short name) so later edits never change an issued certificate.

### §14.2 Code and verification [F4.3]

- Code `QDM-XXXX-XXXX` (Crockford base32, 40 bits; unique; retried on collision). Verify URL `https://<project>.vercel.app/verify/QDM-XXXX-XXXX`.
- `/verify` (public, `noindex`): a code field (case-insensitive; missing dashes and prefix accepted; `I/L→1`, `O→0`) → redirects to `/verify/[code]`.
- `/verify/[code]` (public Server Component, `noindex`, Open Graph without names): calls `verify_certificate(code)` and shows status, kind, title, holder «Аружан С.», school, partner logos (public URLs), signatory, date, hours; revoked → «Сертификат отозван» + date (+ «по запросу владельца» for `owner_request`); not found → «Сертификат не найден». Emits the analytics event `certificate_verified` (no code, no name).

### §14.3 PDF route

`GET /api/certificates/[code]/pdf?lang=ru|kk|en` (Route Handler, Node runtime, `maxDuration = 30`):

1. Requires a session; loads the row with the **viewer's** client (RLS: recipient, own-school staff, admin) → 404 when invisible; 410 when `status = 'revoked'`. P7 addition: signed out, a browser goes to `/login?next=…` (303) and a program gets 401; 404 for a malformed code; 410 without a recipient too; 503 when the database or the fonts do not answer, 500 for anything else that goes wrong.
2. `lang` defaults to the viewer's locale (docs/01 §7.12; P7 addition: the cookie `NEXT_LOCALE`, else `profiles.locale`, else `ru`).
3. Serves the cached file when it exists (§14.5), else renders and caches (P7 addition: not when a seal did not load in time).
4. Response headers: `Content-Type: application/pdf`, `Content-Disposition: inline; filename="<code>.pdf"`, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex, nofollow` [V]. Response bodies are capped at 4.5 MB [V]; a certificate is well under 1 MB.

Layout (A4 landscape, 841.89 × 595.28 pt; `src/lib/pdf/certificate.ts`):

| Area | Content |
|---|---|
| top-left | Qadam logo (`assets/pdf/qadam-logo.png`) and the school name from the snapshot in `lang` |
| centre | kind title (`certificates.pdf.kind.<kind>` in `lang`), the holder's **legal full name** (`recipient_name`), the certificate `title`, hours for `volunteer_hours`, the issue date (server-formatted, Asia/Almaty, `lang`) |
| bottom-left | signatory name and title (snapshot) |
| bottom row | up to 4 seals: the school confirmation and the snapshot's partners (PNG/JPEG from `partner-assets`, fetched by public URL, cached in module memory; a missing seal is skipped; P7 addition: 3 s each, kept for 10 minutes, and the last ones are left out when the file would exceed 4,000,000 bytes) [F4.2] |
| bottom-right | QR (104 pt) to the verify URL + the code + the URL in text [F4.3] |

Marks are never printed (R6). pdf-lib calls used: `PDFDocument.create`, `registerFontkit`, `embedFont(bytes, { subset: false })`, `addPage`, `drawText` (with `maxWidth`, `lineHeight`), `embedPng`, `drawImage`, `save` [V]. Return `new Response(Buffer.from(bytes), …)` (TS 5.7+ typings may reject `Uint8Array` as `BodyInit`) [UNVERIFIED for 5.9.3].

### §14.4 Fonts

pdf-lib's own subsetting is unreliable for some fonts [V], so fonts are prepared once and embedded with `subset: false`:

```js
// scripts/make-pdf-fonts.mjs (dev-time, one-off) [V subset-font 2.10.0]
import { readFile, writeFile } from 'node:fs/promises'
import subsetFont from 'subset-font'
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i)).join('')
const CHARS = range(0x20, 0x7e) + range(0xa0, 0x17f) + range(0x400, 0x4ff) + '№₸«»—–…·•’“”'
const vf = await readFile('assets/fonts/src/Inter[opsz,wght].ttf')            // Google Fonts ofl/inter, SIL OFL
for (const [name, wght] of [['Regular', 400], ['SemiBold', 600], ['Bold', 700]]) {
  const out = await subsetFont(vf, CHARS, { targetFormat: 'sfnt', variationAxes: { wght, opsz: 14 } })
  await writeFile(`assets/fonts/Inter-${name}.pdf.ttf`, out)
}
```

- Ship them with the functions: `outputFileTracingIncludes: { '/api/certificates/**': ['./assets/fonts/*.pdf.ttf', './assets/pdf/**'], '/api/export/**': ['./assets/fonts/*.pdf.ttf', './assets/pdf/**'] }` [V].
- Instancing a variable font then embedding it works (P7 addition): P7's acceptance render prints «Әлем · Қадам · Ұстаз · Үміт · Іскер» and every Kazakh letter. The static TTFs from `rsms/inter` v4.1 [V] were not needed.
- Fallback library if pdf-lib breaks: `@cantoo/pdf-lib` (import path change only) [V].

### §14.5 Caching and revocation

- Cache path `certificates/<recipient_id>/<code>/<lang>.pdf`, written with the secret key (`upload(path, bytes, { contentType: 'application/pdf', upsert: true })`); `certificates.pdf_path` stores the folder prefix `<recipient_id>/<code>/` ("a rendering exists").
- Later requests download the cached file with the secret key and stream it.
- Revocation and reissue: the Server Actions that call `revoke_certificate` and P7 hardening's `reissue_certificate` delete every object under the old prefix (Storage `list` + `remove`); both RPCs already clear `pdf_path`.
- Account deletion removes `certificates/<user_id>/` entirely (§12.7).
- P7 addition: a preview (`VERCEL_ENV=preview`) neither reads nor keeps a file, because its QR carries its own address. After a change of something that is printed on every certificate, `scripts/purge-certificate-cache.ts --target=prod` removes the kept files; the next download draws new ones.

---

## §15 Search and committee filters [F5.1, F1.3, FLOW4]

### §15.1 Global search

- `/search` (signed in, focused overlay) and the desktop top-bar field (Ctrl/⌘ K) call `global_search(p_query, p_sections, 10)` through a Server Action, debounced 250 ms, from 2 characters.
- Sections `initiatives`, `works`, `hackathons`, `teams`, `profiles`, each with the caller's visibility (§8.9). URLs come from the RPC: guests get `/explore/…`, signed-in users `/volunteer/[id]`, `/projects/[id]`, `/hackathons/[id]`, `/teams/[id]`; profile rows carry a URL only for committees (`/committee/students/[id]`); staff see the card text without a link. Staff and committees cannot open student routes, so the app maps each result's href per role in `src/features/search/result-href.ts` (no SQL change, P5). **People («Люди») only for verified staff, committee and admin; staff results also list teachers** (Δ5; CAP-E6, US-SRCH-01, `docs/02` §7.34): students get school items, never people, so search cannot enumerate schoolmates (N9); their schoolmates' cards still appear where a screen shows them (teams, applicants, works signed by name; CAP-A5). Guests never get profiles (N6).
- Guests search inside `/explore` (§15.2). The query text is never logged or sent to analytics (`search_performed` carries counts only).

### §15.2 Guest showcase `/explore` [ROLE1]

Chips «Все · Проекты · Ресерчи · Волонтёрство» map to `showcase_works(p_type => 'project' | 'research')` and `showcase_initiatives(…)`; the search box passes `p_query`; 24 items per page (`p_offset`); public hackathons come from `showcase_hackathons`. Work covers live in the private `work-files` bucket and are shown through short-lived signed URLs (§9.4). Lists show works and initiatives, never people (docs/01 §7.10): a student proposal reads «Предложил ученик · куратор {curator_label}», a school-run action shows the school's name (Δ3), and work files show neutral labels unless the work is signed by name (Δ4).

### §15.3 Committee search

`/committee` calls `committee_search` (committee or admin; opted-in, school-verified students with at least one verified item). UI filter → parameter:

| Filter (docs/01) | Parameter | Matching |
|---|---|---|
| search field (topic, skill, name) | `p_query` | prefix full-text on the profile (name A, skills/interests B, bio D) and on the student's reviewed works; `ILIKE` on name and titles |
| направление / темы исследований | `p_topics text[]` | overlap with `interests`, verified works' `tags`, or `subject` |
| навыки | `p_skills text[]` | overlap with `skills` (normalised lower-case) |
| подтверждённые достижения | `p_certificate_kinds certificate_kind[]` | at least one issued certificate of those kinds |
| класс | `p_grade_min`, `p_grade_max` | grade range (UI 9–11) |
| школа | `p_school_id` | |
| часы | `p_min_hours` | confirmed hours ≥ 10 / 25 / 50 |
| тип работ | `p_work_type` | at least one verified work of that type |

- Order: relevance (`rank`), then certificates, hours and name. Sorting by hours or recency is Stage 2 (P2.2). Page size 20 (maximum 50).
- `committee_search` returns no total: lists show the loaded count, with «{n}+» when another page exists (P5).
- Result rows show the display name («Аружан С.»), grade, school, avatar preset, counts and top skills. The legal full name appears only on the audited detail page (`committee_student_detail`, §8.9), which writes `committee.view_student` (the student sees it in «Кто смотрел мой профиль»).
- Shortlist: direct inserts/deletes on `shortlists` (RLS allows only opted-in students); `/committee/shortlist` lists them; opting out deletes them (trigger).

### §15.4 Indexes and language behaviour

- Generated `search_tsv` columns with the `simple` configuration (no stemming, no stop words; right for mixed RU/KK/EN) and GIN indexes on profiles, initiatives, hackathons, teams and works; trigram GIN indexes on titles and display names accelerate `ILIKE` [V].
- `private.prefix_tsquery` turns «эко суб» into `'эко':* & 'суб':*` for type-ahead.
- No typo tolerance in the MVP (TZ F5.1 does not require it): a misspelled word may return nothing; the trigram indexes only speed up `ILIKE`. Typo-tolerant search is Stage 2 (`docs/01` §13).
- Kazakh letters have no Unicode decomposition, so `unaccent` is useless and not installed [V]. `ё` and `е` are not folded (known limitation).
- Hosted projects may run a C locale where `lower()` does not fold non-ASCII letters [V report]: Δ1's `005-platform.sql` checks `lower()` and FTS on Kazakh text in both environments; if it fails, P1 stops and asks before changing collations.
- No external search service.

---

## §16 Export [F5.4, FLOW4]

### §16.1 Endpoints

Route Handlers check the session and role first, read data with the viewer's client (RLS) or the audited RPCs, and never include emails, phones, tokens or marks.

| Route | Who | Formats | Data | Audit |
|---|---|---|---|---|
| `/api/export/portfolio?format=pdf\|xlsx` | student (own) | PDF, XLSX | own `hours_totals`, confirmed signups, reviewed works, issued certificates | analytics `export_created` |
| `/api/export/students/[id]?format=pdf` | committee, admin | PDF with the watermark «Выгружено: {вуз}, {дата}» | `committee_student_detail` | audited by the RPC |
| `/api/export/shortlist?format=csv\|xlsx` | committee | CSV, XLSX | own `shortlists` + `committee_student_detail` per student (≤ 50) | audited per student |
| `/api/export/initiatives/[id]/participants?format=csv\|xlsx` | the initiative's curator, the school's school_admin, admin (Δ3 `initiative_signups` RLS; CAP-E5) | CSV, XLSX | `initiative_signups` + names (staff may read `profile_private`) | analytics |
| `/api/export/campaigns/[slug]?format=csv` | the school's school_admin, admin | CSV | Δ6 `staff_export_campaign` (no names, emails or tokens) | audited by the RPC |

Statistics export for administrations is Stage 2 (P2.2). The student's full JSON export is `export_my_data()` from `/me/settings` (§8.4).

### §16.2 CSV

```ts
// src/lib/csv.ts [V]
const FORMULA = /^[=+\-@\t\r]/                          // CSV formula-injection guard
export function toCsv<T extends Record<string, unknown>>(rows: T[], cols: { key: keyof T; header: string }[], sep = ','): string {
  const esc = (v: unknown) => {
    let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v)
    if (FORMULA.test(s)) s = `'${s}`
    return /[",\r\n]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + [cols.map((c) => esc(c.header)).join(sep), ...rows.map((r) => cols.map((c) => esc(r[c.key])).join(sep))].join('\r\n')
}
```

The BOM makes Excel read UTF-8 Cyrillic. Excel with RU/KK regional settings may expect `;` [UNVERIFIED], so the UI offers XLSX first for people and CSV for machines.

### §16.3 XLSX

`write-excel-file` 4.1.17: `import writeExcelFile from 'write-excel-file/node'` and `await writeExcelFile(objects, { columns, sheet: 'Ученики' }).toBuffer()`; columns `{ header, value: (o) => …, type: String | Number | Date | Boolean, width }`; sheet names ≤ 31 characters [V]. Dates are written as Date values with Asia/Almaty applied before export.

### §16.4 PDF portfolio

`src/lib/pdf/portfolio.ts` reuses the certificate fonts (§14.4): A4 portrait; header (display name or legal name for the owner and committee, grade, school, generated date); confirmed hours summary and per initiative; reviewed works (title, type, subject, review date, «Защищено»); issued certificates (code, kind, title, date, verify URL). No marks. `drawText` with `maxWidth`, manual page breaks when `y` falls below the margin; committee exports draw a light diagonal watermark.

### §16.5 Headers and limits

`Content-Type` per format; `Content-Disposition: attachment; filename="students.csv"; filename*=UTF-8''<encoded Cyrillic name>`; `Cache-Control: private, no-store`; `X-Robots-Tag: noindex, nofollow`. Function responses are capped at 4.5 MB unless streamed [V]: participants ≤ 5,000 rows, shortlists ≤ 50 students.

---

## §17 QR generation and scanning [S3, F2.3, F6.3, L2–L5]

### §17.1 Payloads

| QR | Payload | ECC / quiet zone | Rendered by |
|---|---|---|---|
| Participant (F2.3, F6.3) | `qadam:p:<22-character token>`: not a URL on purpose (a phone camera shows text and opens nothing) | M / 4 modules | `/me/qr` (server SVG, offline copy), Telegram `/qr` (PNG) |
| Coupon (L2) | `https://<project>.vercel.app/coupon/<token>` + backup code `XXXX-XXXX` (Δ6) | M / 4 | `/me/coupon` (server SVG, offline copy), Telegram (PNG) |
| Presenter screen (L1) | `https://<project>.vercel.app/go/<slug>` (no query string: sparser code) | M / 4 | `/admin/campaigns/[slug]/screen` |
| Poster | `…/go/<slug>?src=poster` | M / 4 | printable page |
| Certificate (F4.3) | `https://<project>.vercel.app/verify/<code>` | M / 1 inside a white box | PDF |

Ink `#0B0B0F` modules on white; never violet modules (contrast). The QR is never the protection: single use is enforced by the database (L5).

### §17.2 Generation (`qrcode` 1.5.4)

```ts
// src/lib/qr.ts
import 'server-only'
import QRCode from 'qrcode'
const base = { errorCorrectionLevel: 'M' as const, color: { dark: '#0B0B0FFF', light: '#FFFFFFFF' } }
export const renderQrSvg = (text: string, margin = 4): Promise<string> =>
  QRCode.toString(text, { ...base, type: 'svg', margin })                    // trusted inline SVG [V]
export const renderQrPng = (text: string, width = 512, margin = 2): Promise<Buffer> =>
  QRCode.toBuffer(text, { ...base, type: 'png', width, margin })             // pdf-lib, Telegram sendPhoto [V]
```

`margin` defaults to 4 modules and `width` applies only above the symbol size [V]. In the browser `toString` also returns SVG [V] (not needed in the MVP: offline pages reuse the stored server SVG).

### §17.3 Component contracts

| Component (docs/02) | Contract |
|---|---|
| `QRCard` §5.7.7 | props `value`, `code`, `holder?`, `state` (`active`/`used`/`offlineCached`/`loading`), `size`, `usedAt?`, plus `svg?`: the pre-rendered SVG string. A server wrapper renders `svg` with `renderQrSvg(value)`; offline renders pass the stored SVG. Never generates a QR from untrusted text |
| `CouponCard` §5.7.8 | client; polls the coupon status (§12.4), keeps the offline copy (§11.4), requests a Wake Lock while active |
| `ScannerView` §5.7.9 | client; props `mode: 'coupon' \| 'attendance'`, `title`, `onDecode(text)`, `paused`, `counters?`; wraps `useQrScanner`; loads the decoder lazily |
| `ScanResult` §5.7.10 | client; full-screen result for `scan_result` (+ Δ6 `reason`, `redeemed_by_me`); one haptic per result; `role="alert"` |

### §17.4 Scanner engine (`useQrScanner`)

`barcode-detector` 3.2.6: native `BarcodeDetector` where `getSupportedFormats()` includes `qr_code` (Chrome on Android and macOS), else the ponyfill with ZXing-C++ WASM, self-hosted [V]. iOS Safari runs the ponyfill (native flag status [UNVERIFIED]).

```tsx
// src/components/qr/use-qr-scanner.ts (sketch; full version in the stack research)
'use client'
type Detector = { detect(src: HTMLVideoElement): Promise<Array<{ rawValue: string }>> }
async function createDetector(): Promise<Detector> {
  const g = globalThis as any
  if ('BarcodeDetector' in g) {
    try { if ((await g.BarcodeDetector.getSupportedFormats()).includes('qr_code')) return new g.BarcodeDetector({ formats: ['qr_code'] }) } catch {}
  }
  const { BarcodeDetector, prepareZXingModule, ZXING_WASM_VERSION } = await import('barcode-detector/ponyfill')
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) =>
    path.endsWith('.wasm') ? `/vendor/zxing/${ZXING_WASM_VERSION}/${path}` : prefix + path } })     // [V]
  return new BarcodeDetector({ formats: ['qr_code'] })
}
// useQrScanner({ onDecode, paused, dedupeMs = 4000 }):
//  getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })
//  <video playsInline muted autoPlay>; decode every 120 ms (~8 fps); drop the same text within dedupeMs;
//  torch via track.applyConstraints({ advanced: [{ torch }] }) only when getCapabilities().torch (state kept in React; iOS 18 misreports) [V];
//  errors NotAllowedError | NotFoundError | NotReadableError → explainer / denied / no camera states;
//  cleanup: stop every track on unmount; never change the URL hash on /scan (iOS re-prompts) [V].
```

`scripts/copy-zxing-wasm.mjs` copies `node_modules/zxing-wasm/dist/reader/zxing_reader.wasm` to `public/vendor/zxing/<ZXING_WASM_VERSION>/` on postinstall [V].

### §17.5 Parsing (shared; the server re-parses)

`parseScanPayload(text)` (`src/components/qr/parse-scan-payload.ts`) returns one of: `{ kind: 'coupon', value }` (`…/coupon/<22>` URL, bare 22-character token, or an 8-character Crockford backup code with `O→0`, `I/L→1`; the coupon rules are `docs/04` §5.3 `parseCouponCode`), `{ kind: 'participant', value }` (`^qadam:p:[A-Za-z0-9_-]{22}$`), `{ kind: 'registration' }` (`/go/<slug>` URL), or `null`. Coupon mode accepts only `coupon`; attendance mode only `participant`; anything else shows a local screen without a network call.

### §17.6 Coupon mode (`/scan`) [L3–L5]

1. Guard before the camera starts (§5.13); counters from `campaign_live_stats` every 10 s.
2. Offline (`navigator.onLine === false`) → full-screen «Нет сети — сканер на паузе»; no offline queue (a queue would allow double redemption).
3. Decode → parse → skip the same value for 4 s → `supabase.rpc('redeem_coupon', { p_token })` from the **browser** client (one hop, no Vercel cold start).
4. «Проверяем…» after 300 ms, «Сервер отвечает медленно…» after 4 s; 3 tries with an 8 s timeout and 0.5/1/2 s back-off using the same input; an expired JWT → `supabase.auth.refreshSession()` and retry; all tries failed → «Нет ответа от сервера» with «Повторить». Never an optimistic green.
5. Render `ScanResult`; `already_used` + `redeemed_by_me` + under 60 s → green «Уже выдано тобой в {время}» (Δ6, ruling).
6. Fire-and-forget `report_scan_latency` (Δ6). Screen Wake Lock while visible.

### §17.7 Attendance mode [F2.3, ROLE5]

- Curators (the creating or approving teacher) and the school's school_admin: inside `/teacher/initiatives/[id]` (inline `ScannerView mode="attendance"`, results as toasts and list rows; rows carry «Изменить часы» → Δ3 `set_signup_hours`). Other teachers see that page without the participant list and the scanner (Δ3, CAP-B7–B9). Student organisers and coordinators with an initiative or school grant: `/scan?initiative=<id>` (same component and list).
- `supabase.rpc('mark_attendance', { p_initiative_id, p_participant_token: text })` from the browser client; the row shows the returned name, avatar and grade so the marker checks the face.
- `not_registered` offers «Добавить как пришедшего» (`p_allow_walk_in: true`) while places remain; manual ticks (`p_user_id`) are the fallback list; offline pauses the scanner.

---

## §18 Security and privacy controls

### §18.1 N5: pseudonym and anonymity

`works.author_display` per work (`name` · `pseudonym` · `anonymous`), default `pseudonym` for every student (`profile_private.author_display_default`); the pseudonym lives in `profile_private` so schoolmates cannot link it to a person; non-privileged viewers see only `author_label` (anonymous → null, UI «Автор скрыт»); grades ≤ 8 and students without a grade (fail-closed) always appear under the pseudonym on public surfaces (Δ4, R7); file names and paths never reveal the author of a pseudonymous or anonymous work (§9.3, Δ4); a student organiser is never named on an initiative (Δ3); signature and visibility can change in any status (`set_work_visibility`); the files checkbox (§9.3).

### §18.2 N6: personal data hidden and not indexed

PII only in `profile_private` (no anon grant, no committee policy; after P7 hardening its `email`, `phone`, `guardian_name` and `guardian_contact` columns are readable by nobody through the Data API); guests never receive user ids (masked RPCs return labels); student display names are derived («Аружан С.»); no names or pseudonyms in `<title>`, Open Graph tags or URLs (`/explore/works/<uuid>`); `noindex` everywhere except `/`, `/privacy`, `/terms` (§18.6); PDFs and exports carry `X-Robots-Tag: noindex`; `/coupon/*` and `/me`, `/me/*` send `Referrer-Policy: no-referrer` and `Cache-Control: private, no-store` (§18.9, US-FND-05).

### §18.3 N7: passwords

Supabase Auth stores bcrypt hashes in `auth.users`; our tables never hold passwords; minimum length 8; resets through the `token_hash` link (§5.5); passwords never appear in logs or analytics.

### §18.4 N8: access control in the database

RLS on every table in `public` and `private` (test 001); explicit grants; column grants keep status and identity columns out of reach; the transition guard rejects illegal states even for the service role; every SECURITY DEFINER function pins `search_path = ''` (test 001); `private` is not exposed; views are `security_invoker`; advisors run in P1 and P7 (§7.5); the NULL gotcha rules (§7.6).

### §18.5 N9: protection of minors

| Control | Where |
|---|---|
| School membership before seeing schoolmates | `private.member_school_id()`, §5.9 |
| Avatar presets or initials for every role; no photo upload path | R29; Δ2 `private.can_upload_avatar()` = false |
| Derived display names, no names from emails | triggers in 0500 |
| Pseudonym by default, grades ≤ 8 (and students without a grade) never by name in public; neutral file names; no student organiser names | §18.1, Δ3, Δ4 |
| Students' email and phone never readable through the Data API, staff included; nor the parent's name and contact, which only the school_admin and admin get from `student_guardian` (P7 addition, G2) | P7 hardening (CAP-A7) |
| When a person was here last (`profiles.last_active_on`, `updated_at`) readable by nobody through the Data API | P7 addition (G3) |
| The grade (which gates the rules above) changes only through staff | R26, Δ2 `set_student_grade` |
| Committee sees only opted-in students (grade ≥ 9), with guardian consent while possibly a minor, recorded by the school_admin | `set_committee_visibility`, `record_guardian_consent`, R25, Δ2 |
| Search never lists people to students | Δ5 `global_search` |
| Marks and teacher comments private to the student, team and staff | Δ5, UX research |
| No direct messages, no public person pages, showcase lists works only | product scope (docs/01) |
| Reports, instant showcase hold, moderation | `reports`, Δ5, `moderate_work` |
| Telegram quiet hours 22:00–08:00 | §12.5 |
| Data minimisation (no class letter, address, ИИН, birth date; EXIF stripped) | §6.3, §9.3 |
| Transparency: «Кто смотрел мой профиль» | `my_profile_views` |
| Export and deletion with a 7-day undo; certificates revoked and name-scrubbed, not deleted | §8.4, §12.7 |
| Kazakhstan personal-data law (consent, data residency in Frankfurt) | open question for the school (§21.4); the schema supports stricter answers through `schools` flags and `run_retention()` |

### §18.6 Indexing (R16)

```ts
// src/app/layout.tsx — default for every route; the root layout exports only generateMetadata(), never also `metadata`
// (Next forbids both in one segment), and it also returns the §11.1 icons and appleWebApp fields
export async function generateMetadata(): Promise<Metadata> {
  return { robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } } /* + §11.1 */ }
}
// src/app/(public)/page.tsx, privacy/page.tsx, terms/page.tsx override: robots: { index: true, follow: true }
```

```ts
// src/app/robots.ts — disallow only signed-in app routes; public noindex pages stay crawlable so crawlers read noindex
import type { MetadataRoute } from 'next'
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/home', '/volunteer', '/projects', '/teams', '/hackathons', '/me', '/notifications',
      '/search', '/scan', '/onboarding', '/teacher', '/committee', '/admin', '/api/'] },
    sitemap: `${process.env.NEXT_PUBLIC_SITE_URL}/sitemap.xml`,
  }
}
```

- `src/app/sitemap.ts` lists `/`, `/privacy`, `/terms` only.
- `X-Robots-Tag: noindex, nofollow` header on every route except those three (next.config `headers()`), so non-HTML responses are covered too [V: `robots.txt` only stops crawling; `noindex` keeps pages out of indexes].
- `schools.allow_public_indexing` (false) is reserved: `/explore` stays `noindex` in the MVP.

### §18.7 Rate limiting

| Layer | Limit |
|---|---|
| Supabase Auth (per IP) | raised on Day 1 for the build and the event window, reverted after the event (§4.4) |
| Database (per user) | `private.check_rate_limit` buckets (§8.12), `rate_limited` / PT429 |
| Anonymous RPCs | no SQL limit; code entropy (40-bit certificate codes, 128-bit coupon tokens, 30-bit join codes guarded by the onboarding limiter) |
| Vercel | Firewall rules only if abuse appears (availability on Hobby [UNVERIFIED]) |
| CAPTCHA | off (adds friction at the launch); Supabase Auth supports hCaptcha/Turnstile if bots appear [UNVERIFIED details] |

### §18.8 Audit and analytics

- `audit_log`: append-only, written only by `private.audit()` (actions §8.12); readable by admin and the school's school_admin; students see committee views of themselves (`my_profile_views`). Redemptions live in `coupon_scans`.
- `analytics_events` (Δ1): written only by `src/features/analytics/track.ts` (server-only, secret key) from Server Actions and a `trackClientEvent` action that validates the event name and property keys against the whitelist in docs/01 §12. Common properties: `role`, `school_id`, `grade_band` (`5-6` / `7-8` / `9-11`), `locale`, `standalone`, `platform`. `actor_key` = HMAC-SHA256(user id, `ANALYTICS_SECRET`). Never names, emails, phones, birth years, free text, search queries, file names, IP addresses, tokens or certificate codes. Guests: anonymous counts only. G3 metrics (DAU/WAU/MAU, weekly verified contributions per school) come from `stats()` and `activity_days`; no third-party trackers. P7 addition: `platform` and `locale` are read from the request. `server_error` (`src/instrumentation.ts`: pattern of the route, kind, digest) and `client_error` (the error pages: route, name of the error, digest) hold no message and no address; at most 30 a minute per instance are stored, and of `client_error` 200 an hour altogether.

### §18.9 HTTP headers (`next.config.ts` → `headers()`)

| Routes | Headers |
|---|---|
| all | `X-Content-Type-Options: nosniff` · `Referrer-Policy: strict-origin-when-cross-origin` · `Permissions-Policy: camera=(self), microphone=(), geolocation=()` · `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'` |
| all except `/`, `/privacy`, `/terms` | `X-Robots-Tag: noindex, nofollow` |
| `/coupon/:token*` | `Referrer-Policy: no-referrer` · `Cache-Control: private, no-store` |
| `/me` and `/me/:path*` | `Referrer-Policy: no-referrer` · `Cache-Control: private, no-store` (US-FND-05, `docs/01` §8.7: `/me/qr` and `/me/coupon` render tokens) |
| `/sw.js` | §11.3 |

Order in `headers()`: the "all" entry first, the route entries after it, so the later `Referrer-Policy` wins for `/coupon` and `/me` [UNVERIFIED precedence: read the bundled Next `headers` doc]. If Next overwrites a `Cache-Control` set in `next.config.ts` for pages [UNVERIFIED], its own value for dynamic pages (`private, no-cache, no-store` [UNVERIFIED]) still meets the requirement, and every page here is dynamic. P1's acceptance check: `curl -I` on a preview shows `Referrer-Policy: no-referrer` and a `Cache-Control` containing `private` and `no-store` for `/me/qr` and `/coupon/<token>`.

A full script CSP with nonces is not in the MVP: it risks breaking the OAuth redirects and the WASM scanner on launch day. Mitigations: React escaping, no user HTML, the only `dangerouslySetInnerHTML` is server-generated QR SVG, user links render with `rel="noopener noreferrer nofollow ugc"` and only `http(s)` schemes.

### §18.10 Secrets

- `SUPABASE_SECRET_KEY` only in `src/lib/supabase/admin.ts` (imports `server-only`) and `scripts/`; a browser User-Agent gets HTTP 401 with it anyway [V].
- `TELEGRAM_WEBHOOK_SECRET` and `CRON_SECRET` are compared before any work; mismatches answer 401 (P7 addition: 404 from the webhook while no bot is configured).
- `.env*` files are git-ignored; secrets live in Vercel environment variables per environment (§4.2); a leaked key is rotated in the Supabase dashboard and Vercel at once.

---

## §19 Testing strategy

### §19.1 Layers

| Layer | Tool | Where | Covers | Runs |
|---|---|---|---|---|
| Unit | Vitest 5 + jsdom + Testing Library | `tests/unit/**` | parsers (`parseScanPayload`, `parseCouponCode`, `safeNext`), `inAppStatus` and `chromeIntentUrl` (`docs/04` §8.2 vectors), `deriveCampaignState`, error mapping, CSV escaping, zod schemas, i18n plural rules, client components | every commit, CI |
| Database | pgTAP via `supabase test db` | `supabase/tests/*.sql` | RLS per role, RPC actors, status machines, NULL gotcha, storage policies, deletion | every migration, CI |
| API smoke | `scripts/rls-smoke.ts` (supabase-js against the local stack) | `scripts/` | the role matrix through PostgREST with real JWTs, concurrency races | P2, P6, P7 |
| End to end | Playwright 1.66 | `tests/e2e/**` | each phase's main flow on mobile and desktop; axe accessibility checks (P7) | per phase, before release |
| Load | k6 v2.4 | `tests/load/**` | coupon redemption burst, join race | P6, D7 |
| Field | humans | docs/04 §9 | the D7 rehearsal with five coordinators and the buffet | D7 |

### §19.2 Vitest

`vitest.config.mts`: `defineConfig({ plugins: [tsconfigPaths(), react()], test: { environment: 'jsdom', include: ['tests/unit/**/*.test.{ts,tsx}'] } })` [V]. Async Server Components are not supported by Vitest: cover them end to end [V]. Node ≥ 24.15 [V].

### §19.3 pgTAP and RLS

1. **The hook is installed:** `supabase/tests/000-setup-tests-hooks.sql` already holds the official dbdev + Basejump `supabase_test_helpers` 0.0.6 install block (it provides `tests.create_supabase_user`, `tests.authenticate_as`, `tests.clear_authentication`, `tests.authenticate_as_service_role`, `tests.rls_enabled`) and the EXECUTE re-grants on the test tooling that the 0100 default-privilege revoke would otherwise block (research-notes, SQL status). Do not edit it. It needs a **local** stack (`supabase start`) with network access to `api.database.dev`; never run it against a hosted project.
2. **P1 first:** `pnpm db:reset && pnpm db:test`: 10 files, 87 assertions must pass on the real local stack before anything else in P1. Each file runs in its own rolled-back transaction [V]; the hook's grants commit on purpose.
3. Existing files (assertions): `001-schema-security` (6) RLS everywhere, pinned `search_path`, guest allowlist, invoker views, deletion helper server-only · `010-privacy` (22) per-role visibility · `020-volunteering` (11) waitlist, idempotency, FIFO, capacity, confirmation · `030-works-review` (8) status writes blocked, revision cycle, transition guard, feed masking · `040-launch-coupons` (9) idempotent issue, exactly-once, every scan logged, Gmail alias dedupe · `045-launch-signup-trigger` (4) campaign sign-up via metadata, coupon on confirmation · `050-escalation` (12) self-promotion, consent faking, NULL-check regressions · `060-storage` (5) work-file matrix · `070-account-deletion` (9) handover, scrub, claim keys survive.
4. Every delta adds a file (`005-platform`, `080-analytics`, then one per phase; P7 addition: `700-jobs-notifications`, `710-p7-hardening`, `711-p7-gaps`, `720-capability-matrix`) with an allowed path, a denied path (`42501`), idempotency and a NULL-gotcha regression (§7.7). docs/01's capability matrix: one assertion per denied cell that involves student data (guest × profiles/PII/works/files, student × other students' PII and reviews, committee × non-opted-in students).
5. `pnpm db:advisors` (`--level info`) after the suite; only the expected lints (§7.5).

### §19.4 RLS smoke test

`pnpm smoke:rls` against `supabase start` after `pnpm db:reset`, with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (from `supabase status`) and `SEED_PASSWORD`. It checks the role matrix (guest `42501` on `profiles`/`profile_private`, schoolmate/teacher/committee visibility), no self-promotion, a 40-way join race on a 10-seat initiative (exactly 10 registered, 30 waitlisted), 10 parallel taps by one student (one signup), 10 parallel coupon claims (one token) and 20 parallel scans by 5 coordinators (exactly 1 `redeemed`, 19 `already_used`). Raise the local auth limits first in `supabase/config.toml` (`[auth.rate_limit]`; key names [UNVERIFIED] for CLI v3). Δ6 adds a lost-response retry check (`redeemed_by_me`).

### §19.5 Playwright

- `playwright.config.ts`: `webServer: { command: 'pnpm build && pnpm start', url: 'http://localhost:3000', timeout: 300_000, reuseExistingServer: !process.env.CI, env: { NEXT_PUBLIC_E2E: '1', … } }` against the seeded local stack; projects **Mobile Chrome** (Pixel 7), **Mobile Safari** (iPhone 14, WebKit) and **Desktop Chrome** (1440 × 900) [V: WebKit project for iOS-like checks]. Stop any running `pnpm dev` / `pnpm start` before `pnpm test:e2e`: a reused server was built without the test flag.
- Sign-in fixtures: one `storageState` per seeded role (`aru`, `timur`, `teacher`, `zavuch`, `committee`, `admin`) created through the password form.
- Google OAuth and real cameras are not automated: Google is tested on a phone in P2; scanner flows inject decoded text through a test-only hook (`window.__qadamScan(text)`, registered only when `NEXT_PUBLIC_E2E === '1'`, which only the Playwright build sets, never Vercel; P3, P6) into `ScannerView`.
- Main flows per phase: P1 portal + language switch + offline page; P2 sign-up → onboarding (each role), teacher verification, committee invite, guest browse; P3 join/waitlist/leave, attendance by scan, confirmation → certificate row; P4 work builder with a file, team application, hackathon registration, showcase; P5 review cycle, committee search → portfolio → export, global search; P6 `/go` (with a pre-authenticated session) → coupon → scan green → scan red (`tests/e2e/launch.spec.ts`; P7 re-runs and extends it); P7 certificate PDF download + `/verify`, Telegram link page, axe on every route.
- Selectors: `data-testid` and accessible roles only (§3.9).

### §19.6 Load test (k6)

```js
// tests/load/redeem.js — k6 run -e SUPABASE_URL=… -e KEY=sb_publishable_… -e JWT=<coordinator access token> tests/load/redeem.js
import http from 'k6/http'
import { check } from 'k6'
import { SharedArray } from 'k6/data'
import exec from 'k6/execution'
const tokens = new SharedArray('tokens', () => JSON.parse(open('./tokens.json')))     // 300 claimed coupon tokens
export const options = {
  scenarios: { burst: { executor: 'shared-iterations', vus: 300, iterations: 300, maxDuration: '60s' } },
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<800'] },
}
export default function () {
  const res = http.post(`${__ENV.SUPABASE_URL}/rest/v1/rpc/redeem_coupon`, JSON.stringify({ p_token: tokens[exec.scenario.iterationInTest] }),
    { headers: { apikey: __ENV.KEY, Authorization: `Bearer ${__ENV.JWT}`, 'Content-Type': 'application/json' } })
  check(res, { '200': (r) => r.status === 200 })
}
// Pass 1: 300 'redeemed'. Pass 2 (same tokens): 300 'already_used'. Then SQL: redeemed coupons = 300 and no coupon has two 'redeemed' scans.
```

- `shared-iterations`, `SharedArray` and `k6/execution` are verified for k6 2.4 [V]; `exec.scenario.iterationInTest` is confirmed by the launch research and [UNVERIFIED] in the stack research.
- Run against `qadam-staging` with synthetic users created by `scripts/launch/seed-load.ts` (Admin API, `email_confirm: true`, `@example.com`; owner decision) and removed by `scripts/launch/cleanup-load.ts`. Raise the per-user `redeem_coupon` bucket only for the test account or spread scans over several coordinator JWTs (120/min per user).
- Pass criteria and the go/no-go thresholds (p50 ≤ 600 ms, p95 ≤ 1,500 ms decode-to-colour on phones) are owned by docs/04 §8.

### §19.7 CI (GitHub Actions)

- On every PR: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm i18n:check`, `pnpm build`.
- Database job: `supabase/setup-cli` (installs CLI v3) [V], `supabase start` (Docker on the Ubuntu runner), `supabase db reset`, `supabase test db`, `supabase db advisors --level info --fail-on error` (prints the list; compare it with §7.5), `pnpm smoke:rls`.
- Playwright: on demand (`workflow_dispatch`) and before each phase merge, in an e2e job with its own seeded local stack.

---

## §20 Deployment

### §20.1 Environments

| Environment | Next.js | Supabase | Telegram | Crons |
|---|---|---|---|---|
| Local | `pnpm dev` | `supabase start` (CLI v3, Docker) + `seed.sql` | off | call `/api/cron/tick` by hand |
| Preview | Vercel preview per PR | `qadam-staging` (demo data via `seed-hosted.ts --demo`) | off | none |
| Production | Vercel production (`main`) at `https://<project>.vercel.app` | `qadam-prod` (real users; admin + reference data via `seed-hosted.ts`) | webhook set | Schedules + crons |

Branches: `main` = production; one branch per phase → PR → staging push → preview check on a phone → production push → the owner merges (§20.3, AGENTS.md › Release).

### §20.2 Vercel configuration

```json
{
  "regions": ["fra1"],
  "crons": [
    { "path": "/api/cron/tick?slot=morning", "schedule": "0 3 * * *" },
    { "path": "/api/cron/tick?slot=evening", "schedule": "0 13 * * *" }
  ],
  "schedules": {
    "tick": { "schedule": "*/15 * * * *", "path": "/api/cron/tick", "requestMethod": "GET" }
  }
}
```

- `regions` in `vercel.json` [UNVERIFIED for Hobby]; if ignored, set the function region in Project Settings → Functions. Default is `iad1` (US East) [V].
- Node.js 24.x in Project Settings and `engines` [V]. Crons are UTC, once a day on Hobby, firing within the scheduled hour; Vercel sends `Authorization: Bearer $CRON_SECRET` [V].
- The 15-minute Schedule (Beta) is P7's `schedules.tick` entry (Schedules POST by default; `requestMethod` pins GET, and the route answers both). If the Hobby deployment rejects `schedules`, configure it in the dashboard per Vercel's Schedules docs, or ship without it and record that `reminders_2h` is off (§12.7). The two crons stay as the safety net.
- Hobby: 100 deployments/day, one concurrent build, 45-minute build limit [V].

### §20.3 Migrations

1. Local: `pnpm exec supabase migration new <name>` (timestamp after the last file) → write SQL → `pnpm db:reset && pnpm db:test` → `pnpm db:advisors` → `pnpm db:types` → commit.
2. Before the merge (AGENTS.md › Release; merging deploys production code, §20.1): with the owner's go for staging, `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run`, show the owner the target and the pending files, re-run with `--yes`, confirm with `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF`; check the PR preview at 390 × 844 (it uses `qadam-staging`); with the owner's go for production, the same commands with `.env.prod.local`; only then does the owner merge. `--include-all` only when an earlier-timestamped migration is pending (P6 run before P3–P5). CLI v3 targets the local stack unless `--remote` names a project [V] and refuses hosted writes from agents without `--yes`; never rely on `supabase link` (read `pnpm exec supabase db push --help` first).
3. The first push (P1) applies the 14 tested files plus Δ1 after the local suite is green. If `create extension pg_cron` fails on the hosted Free project ([UNVERIFIED] availability), delete the two `pg_cron` lines from `20261215001400_retention.sql` before that first push (it has never been applied) and rely on the `retention` task (§12.7).
4. Never edit an applied migration; never run `seed.sql` on a hosted project (placeholder password, test users).
5. Before any risky push and before/after the launch: a dump stored encrypted outside the repo (it contains personal data): `scripts/backup-db.sh --remote=$SUPABASE_PROJECT_REF` with the env file sourced (P7 addition: roles, schema and data, each encrypted with a passphrase and opened once to check it, in `~/qadam-backups/<date>/`; the way back stands at the top of the script).

### §20.4 Seeding

Local: `seed.sql` on every `db reset` (§6.9). Hosted: `scripts/seed-hosted.ts` (reference data + admin; `--demo` on staging only). Production receives no demo users; load-test users go to staging.

### §20.5 Telegram webhook

Set once on production after the P7 deploy with `scripts/set-webhook.mts` (§13.1); re-run after rotating `TELEGRAM_WEBHOOK_SECRET` or the bot token. Previews never receive webhooks.

### §20.6 Keep-alive and backups

- Free projects pause after about 7 days of low activity [V]; whether REST traffic counts as activity is [UNVERIFIED]. The tick's `keepalive` query runs at least twice a day (crons) and every 15 minutes with the Schedule.
- T−2 days and T−1 day before the presentation: open the Supabase dashboard and confirm the project is Active; if it paused, restore it the day before, never on the day.
- Free has no automatic backups [V]: dump before and after the launch (§20.3); Storage objects are not in the dump (work files stay in the bucket).
- Free logs keep 1 day [V]: export anything needed for the post-event report the same day.

### §20.7 Release checklist (every phase)

1. `pnpm lint && pnpm typecheck && pnpm test && pnpm i18n:check && pnpm build` green.
2. `pnpm db:test` green; advisors show only expected lints; types regenerated.
3. Migrations pushed to staging (`--dry-run`, then `--yes`), preview checked at 390 × 844, then production, all before the owner merges (§20.3, AGENTS.md › Release).
4. `PROGRESS.md` updated (what was built, decisions, known gaps, how to demo).
5. Production deploy verified (`/`, sign-in, the phase's main flow); Telegram webhook untouched unless P7.

---

## §21 Free-tier limits and top gotchas

### §21.1 Limits

| Service | Limit | Consequence for Qadam |
|---|---|---|
| Supabase Free | 500 MB database; **1 GB storage**; **50 MB max file**; 5 GB egress (+ 5 GB cached); 50,000 MAU; 2 active projects [V] | 20 MB/file, 100 MB/student, 700 MB warning (§9.5) |
| Supabase Free | Realtime: 200 concurrent connections, 2 M messages/month [V] | no Realtime; polling (§12.4) |
| Supabase Free | pauses after ~7 idle days; **no backups**; 1-day logs; Nano compute (60 direct connections, pooler 200 clients) [V] | keep-alive, dumps (§20.6) |
| Supabase Auth | built-in email 2/hour, team members only; custom SMTP 30/hour after enabling (adjustable); sign-ups/sign-ins and verify 30 per 5 min per IP; token (incl. PKCE) 150 per 5 min per IP; buckets of 30 [V] | Gmail SMTP for staff; Google for students; raise limits for the event (§4.4) |
| Supabase Data API | new tables not exposed without grants (2026) [V] | explicit grants in every migration (§7.5) |
| Vercel Hobby | request and response bodies 4.5 MB; function max 300 s; 1 M invocations; 4 CPU-hours active CPU; 5,000 image transformations; 100 GB fast data transfer [V] | direct uploads; no image optimisation; light PDFs |
| Vercel Hobby | crons once per day (±59 min, UTC); Schedules (Beta) every 15 min, 5,000 runs per billing period [V] | §12.7 |
| Vercel Hobby | repo in a personal account; personal, non-commercial use; over-limit teams can be paused for ~30 days [V] | ownership open question (§21.4) |
| Telegram | ~30 msg/s overall, ~1 msg/s per chat; deep-link payload ≤ 64 chars [V] | 25 msg/s pacing, merged messages (§12.5) |
| Google OAuth | "Testing" consent screen: 100 test users; blocked in in-app browsers [V] | publish on Day 1; open-in-browser sheet |
| Gmail SMTP | ~500 recipients/day, suspension risk [UNVERIFIED] | staff and resets only; Brevo (300/day) once a domain exists |

### §21.2 Pilot budget

| Item | Expected | Headroom |
|---|---|---|
| Students at the launch | 150–400 (owner to confirm) | Auth limits raised; Realtime unused; coupon RPC load-tested at 300 concurrent |
| Storage | ~5 MB per active student | 1 GB / 100 MB cap ⇒ at most 10 students at the cap; watch the warning |
| Telegram fan-out of a new initiative | 500 students | ~20 s at 25 msg/s inside one `after()` (≤ 240 s budget) |
| PDF renders | a few hundred in the pilot | a fraction of the 4 CPU-hours |
| Emails | staff and committee only | far below Gmail's daily cap |

### §21.3 Top gotchas

1. **Grants.** New tables and functions are invisible or not executable until granted; the client sees `42501`. Every migration grants explicitly; functions are revoked from `public`/`anon` first (§7.5, §7.7).
2. **The NULL check.** `if not (is_admin() or school_id = staff_school_id())` is NULL for non-staff and does not raise. Use `private.is_staff_of()`, `coalesce(…, false)`, `is distinct from` (§7.6).
3. **Proxy, not middleware.** `src/proxy.ts`, Node runtime, constant matcher; return the Supabase response unchanged; authorise inside every Server Action and Route Handler (§5.12).
4. **Async request APIs.** `await cookies()`, `await headers()`, `await params`, `await searchParams`; `PageProps` / `LayoutProps` / `RouteContext`; a new Supabase server client per request [V].
5. **Auth calls.** `getClaims()` for server decisions, `getUser()` when the record must be fresh, never `getSession()` on the server [V].
6. **Turbopack builds.** No webpack plugins (`@serwist/next`, `next-pwa`); the hand-written `public/sw.js` never caches `/api`, `/auth`, RSC requests or Supabase traffic [V].
7. **TypeScript 5.9.3**, not 7.x; `next build` type-checks tests too [V].
8. **Kazakh.** Inter subsets `latin` + `cyrillic` + `cyrillic-ext`; PDFs embed pre-subset TTFs with `subset: false`; dates formatted on the server; plurals RU one/few/many/other, KK one/other; check `lower()` on Cyrillic in hosted and local databases [V].
9. **Launch-day auth.** One school = one NAT IP; Google callbacks exchange codes from Vercel IPs; raise sign-up, verify and token limits, keep Google primary, retry 429 with jitter, and expect the refresh burst one hour later (§4.4).
10. **Google consent screen** published "In production" on Day 1, or only 100 test users can sign in [V].
11. **In-app browsers** block Google: detect with the first-party `src/features/launch/inapp.ts` (no package, R27) and show the open-in-Safari/Chrome sheet (§5.1).
12. **iOS standalone apps** keep their own cookies: sign in again after installing; scan coupons in a Safari tab (§11.6).
13. **Scanner.** Self-host the zxing WASM; `<video playsInline muted autoPlay>`; stop tracks on unmount; no hash changes; never an offline queue; the database guarantees exactly-once (§17).
14. **Never let a GET redeem or claim.** Link previews and prefetch hit `/coupon/[token]` and `/go/[slug]` (§5.15, §8.8).
15. **Trigger on `auth.users`.** `private.try_issue_signup_coupon` swallows errors on purpose: an exception there would fail every sign-in. Never remove the handler; always call `issue_launch_coupon` afterwards (§8.8).
16. **Payload caps.** 4.5 MB request/response on Vercel, 1 MB for Server Actions: files go browser → Storage (§9.3).
17. **Images.** No Vercel image optimisation (5,000/month): pre-converted WebP art, `unoptimized` everywhere (§3.4).
18. **Free project pausing and no backups:** keep-alive, dashboard check at T−2/T−1, dumps (§20.6).
19. **Supabase CLI v3:** hosted commands need an explicit `--remote=<project-ref>` (and `--yes`), never a `supabase link` (§20.3); `[inbucket]` became `[local_smtp]` in `config.toml`; type generation reads the local database by default [V].
20. **The pgTAP hook needs the network.** `000-setup-tests-hooks.sql` already installs dbdev and the Basejump helpers 0.0.6; it runs only on a local stack that can reach `api.database.dev`. P1 starts with `pnpm db:reset && pnpm db:test` (87 assertions) and `pnpm db:advisors` (§19.3).

### §21.4 Open items that affect the architecture (owner / tutor)

| # | Item | Default until answered |
|---|---|---|
| 1 | Custom domain (needed for Brevo email and a shorter presenter QR) | `https://<project>.vercel.app`, Gmail SMTP |
| 2 | Does BINOM use Google Workspace? (`schools.email_domains` auto-verifies students) | join code + campaign link |
| 3 | Who owns the Vercel deployment (Hobby = personal, non-commercial) | the student owner's personal account |
| 4 | Data residency: is storing minors' data in Frankfurt acceptable; guardian consent wording | proceed with the pilot; school confirms |
| 5 | Second free Supabase slot available for staging? | previews use `qadam-prod` with Telegram off; migrations rehearsed locally |
| 6 | `pg_cron` on the hosted Free project | the daily `retention` task |
| 7 | JWT signing keys asymmetric on the new project? | migrate to ECC P-256 in P1 |
| 8 | Maximum Free values for Auth rate limits | test in the dashboard on Day 1 |
| 9 | Official seal files and permission (BINOM, BI Group); who signs certificates | BINOM only; the confirming teacher as signatory (tested snapshot) |
| 10 | Grade range in the UI: 5–11 or 7–11 | 5–11 (database allows 1–12) |
| 11 | Inter glyph coverage for all Kazakh letters in PDFs | answered (P7 addition): the P7 acceptance render shows every letter |
| 12 | Retention periods (scans 90 days after the campaign, analytics 180 days, audit 1 year) | as listed (R10) |
