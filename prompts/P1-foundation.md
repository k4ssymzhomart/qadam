# P1 · Foundation: scaffold, design system, PWA shell, i18n, database v1

> P1 turns the planning pack into a running, installable Qadam on free tiers: a Next.js 16 PWA with the Fammy design system and the whole generic UI kit (reviewable at `/dev/ui`), role shells (style-B tab bar, 88 px rail, public top bar), RU / KK / EN without URL prefixes, the portal screen (UI only), the noindex baseline, first-party analytics plumbing, and database v1: the 14 tested migrations, the seed and the pgTAP suite proven on a real Supabase stack, plus phase delta Δ1 (`analytics_events`), then pushed to two hosted projects in Frankfurt, with a Vercel preview and CI. Every later phase assembles screens from this kit on top of these RPCs, so P1 is where "it runs on real Supabase" and "it looks like Fammy" get settled once.
> **Depends on:** the planning pack in the repo (`docs/`, `brand/`, `assets/art/`, `supabase/`, `scripts/rls-smoke.ts`) and the owner's account checklist (§0.3, STOP A). **Unlocks:** P2 (and P6 once P2 is merged). **Time box:** ~10 focused hours (TZ day 1).
> **Delivers requirements:** G1, G4, U1, U2, U3, N1, N2 (switcher + tri-lingual skeleton), N3, N8 (RLS on every v1 table), S1, S2, D1 · prepares FLOW1 (portal UI, not wired), N6 (noindex baseline), G3 (analytics plumbing), N4 (buckets verified).

## 0. Ground rules for the agent

### 0.1 Read first, in this order
Start with items 1 and 8: `AGENTS.md`, `PROGRESS.md` if it exists, then this prompt completely, first (in parts). Then read each cited doc section or SQL file of items 2–7 when the step that needs it starts; after a context compaction, re-open them (and this prompt's section for that step) instead of working from memory.
1. `AGENTS.md` (standing rules; not repeated here).
2. `docs/00-requirements.md` (all).
3. `docs/03-architecture.md` §0, §1.3–§1.4, §2, §3, §4, §5.2, §5.12, §6.1, §6.7 (Δ1 only), §6.9, §7.5–§7.7, §8.13, §9.1, §10, §11, §12.7 (tick skeleton only), §18.2, §18.6–§18.10, §19, §20, §21.
4. `docs/02-design-system.md` §0–§6 in full, §7.0, §7.1, §7.33, §7.34 (the `/privacy`, `/terms` row), §8.1–§8.4, §8.6, §8.9, §9, §10.
5. `docs/01-product-blueprint.md` §4, §6.2 (US-FND-01…08), §8.2–§8.4, §8.7, §8.10–§8.11, §8.13, §11.1–§11.3, §11.12, §12.
6. `docs/04-launch-runbook.md` §3.3–§3.4, §5.14, §7.1.
7. The SQL you will run: the headers of all 14 files in `supabase/migrations/`, all of `20261215001300_api_surface.sql` and `20261215001400_retention.sql`, `supabase/tests/000-setup-tests-hooks.sql`, `001-schema-security.sql`, lines 1–30 of `supabase/seed.sql`, and `scripts/rls-smoke.ts`.
8. This prompt end to end, first (in parts). If `PROGRESS.md` or `package.json` already exists you are resuming: read `PROGRESS.md` and resume from the first unticked item of `PROGRESS.md` › P1 (§0.4 step 1 creates that checklist); never re-scaffold over existing work.

### 0.2 Rules
- Verify every library API against current docs before writing code (Context7 or official docs; after install, Next.js ships version-matched docs in `node_modules/next/dist/docs/`). Pin exact versions from docs/03 §2 (`pnpm add -E` / `-DE`); never upgrade a major. Every docs item marked [UNVERIFIED] that you touch is checked and the result written to `PROGRESS.md`.
- Small conventional commits citing IDs (sequence in §0.4); run `pnpm lint && pnpm typecheck && pnpm test` before each commit once those scripts exist; tick the matching item of `PROGRESS.md` › P1 in the commit that completes it.
- Never commit secrets: `.env*` (except `.env.example`) and `.secrets/` are git-ignored from the first commit (§0.4 step 1). Env values come from `.env.local` (local) and the owner's `.env.staging.local` / `.env.prod.local` (hosted scripts).
- Call the Supabase CLI as `pnpm exec supabase …` or through a pnpm script (`pnpm db:advisors` etc.), never as a global binary. Every hosted CLI command names its project with `--remote=$SUPABASE_PROJECT_REF` sourced from the matching env file in the same command line; never `supabase link`, never a bare `--remote`; `--dry-run` first, `--yes` only after the owner's go for that project (AGENTS.md Release, §5.5).
- STOP and ask the owner: when a secret or account is needed (§0.3); before the first `git push`; before any write to a hosted database (STOP B staging, STOP C production, §5.5); when the hosted Kazakh case-folding check fails (§5.5); when docs contradict each other beyond §0.5; when a free-tier limit would be exceeded.
- Mobile first: check every screen at 390 × 844, then 768 × 1024 and 1440 × 900. Tap targets ≥ 44 px.
- Follow docs/02 exactly: tokens, components, the Split rule, one ink action per screen, 3D art only from `public/art/` through `Art`. No new colours, fonts, radii or shadows.
- Never edit an applied migration. Until the first push, the 14 files may be corrected in place only for platform errors found by `pnpm db:reset` or that push (docs/03 §0.1 rule 5), never by weakening a test. `supabase/seed.sql` and `supabase/tests/000-setup-tests-hooks.sql` run only on a local stack (yours or the CI runner), never on a hosted project.
- Re-read docs/03 §21.3 items 1, 3–8, 17, 19 and 20 before you start; they are the traps of this phase.

### 0.3 STOP A · the owner's one-time account setup (about 75 minutes)
Post this checklist to the owner first, then keep working on the local steps of §0.4. Run no hosted step (push, `seed-hosted`, Vercel) until the matching block is ticked. You never see or store the Gmail app password, the Google client secret or a database password in the repo or the chat.

- [ ] **Local tools:** Node 24.x, Git, Docker Desktop running (`docker info` works). If Docker cannot run on this machine, say so: database verification then runs on the GitHub Actions runner (§5.2 step 5).
- [ ] **GitHub** (a personal account: Vercel Hobby cannot import organisation repositories): an empty private repository `qadam` without README. Send the agent its URL; the agent pushes only after you write "push".
- [ ] **Supabase** (Free): projects `qadam-prod` and `qadam-staging`, region **Frankfurt (eu-central-1)**, database passwords in your password manager. If the second free slot is taken, tell the agent (previews then use `qadam-prod`, docs/03 §4.3). For each project:
  - API Keys: the `sb_publishable_…` and `sb_secret_…` keys (never the legacy `anon` / `service_role` JWTs).
  - JWT Keys: if the current key is the legacy HS256 secret, create an ECC (P-256) standby key and rotate to it.
  - Data API: exposed schemas = `public` only. Database → Extensions: disable `pg_graphql`.
  - Authentication → URL Configuration: Site URL `https://<project>.vercel.app` on prod (staging: the preview alias you test most; update later). Redirect allow-list on both: `https://<project>.vercel.app/**`, `https://<project>-*-<team-slug>.vercel.app/**`, `http://localhost:3000/**`.
  - Authentication → Providers: Email on, "Confirm email" on.
  - Authentication → Emails → SMTP settings: custom SMTP = the Gmail account below (`smtp.gmail.com`, port 587, user = the Gmail address, password = its app password, sender name «Qadam»), at least on prod.
  - Authentication → Rate Limits (docs/04 §3.4): emails 100 per hour; sign-ups and sign-ins 1,500 per 5 min; verifications 1,500 per 5 min; token refreshes 3,000 per 5 min. If a value is refused, set the highest accepted and tell the agent.
  - Account → Access Tokens: one personal access token (CLI and read-back only).
  - Create `.env.staging.local` and `.env.prod.local` at the repo root (git-ignored from the agent's first commit, §0.4 step 1), each with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `SUPABASE_ACCESS_TOKEN`, `ADMIN_EMAIL` (the platform admin's mailbox).
- [ ] **Gmail** (sender): a dedicated account (not personal, not a school mailbox) with 2-step verification and an app password, entered only in Supabase SMTP.
- [ ] **Google Cloud** (used from P2; do it today because "Testing" caps sign-ins at 100 users): consent screen External, app «Qadam», scopes `openid email profile`, **published "In production"**; an OAuth client (Web) with redirect URIs `https://<prod-ref>.supabase.co/auth/v1/callback` and `https://<staging-ref>.supabase.co/auth/v1/callback`; client ID and secret pasted into Supabase → Authentication → Providers → Google on both projects.
- [ ] **Vercel** (Hobby, after the agent pushes branch `p1-foundation`): import the repository; Node.js 24.x; Functions region `fra1` if `vercel.json` `regions` is ignored; environment variables per docs/03 §4.2. Production: prod `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SITE_URL=https://<project>.vercel.app`, `CRON_SECRET`, `ANALYTICS_SECRET` (both `openssl rand -hex 32`). Preview: the staging keys and a different `ANALYTICS_SECRET`; no `NEXT_PUBLIC_SITE_URL`, no `CRON_SECRET`. Keep Deployment Protection on. Send the agent the project name and team slug.

### 0.4 Order of work and commits
1. Post STOP A. If the repo has no history: first write a minimal `.gitignore` (`.env*`, `!.env.example`, `.secrets/`, `node_modules/`, `.next/`, `supabase/.temp/`, `supabase/.branches/`); then `git init -b main`, run `git status --ignored` and confirm that every `.env*.local` file present is listed as ignored; add the pack by name (`git add .gitignore AGENTS.md CLAUDE.md README.md docs brand assets prompts scripts supabase`, not `git add -A`) and commit `chore: import planning pack`; create branch `p1-foundation`. Then create `PROGRESS.md` with a `## P1 · Foundation` section holding the §10 checklist copied unticked and an empty Decisions list → `docs(progress): start P1`.
2. Scaffold and tooling (§5.6 items 1–4) → `chore(scaffold): next 16, pnpm, strict ts, eslint, prettier, vitest, playwright [S1]`.
3. Local database (§5.2–§5.4), types → `feat(db): supabase config, platform fixes, Δ1 analytics_events + tests [N8, S2, G3]`.
4. i18n core, tokens, fonts, brand files, art → `feat(i18n): next-intl without routing, ru/kk/en [N2]`, `feat(design): tokens, Inter, brand, art webp [U2, U3]`.
5. UI kit and `/dev/ui` → `feat(ui): generic kit and gallery [U2, N3, D1]`.
6. Shells and navigation → `feat(shell): app, focused and public shells, nav per role [G1, N1]`.
7. Portal, legal and error pages → `feat(portal): portal UI, legal drafts [FLOW1, N3]`.
8. PWA and headers → `feat(pwa): manifest, sw, offline, install prompt [U1]`, `feat(seo): noindex baseline [N6]`.
9. Analytics, tick, `vercel.json`, `seed-hosted` → `feat(analytics): track, activity ping, portal_viewed [G3]`, `chore(ops): cron tick, seed-hosted [G4]`.
10. Tests and CI → `test: unit, e2e, screenshots`, `ci: app, database and e2e jobs [S1, S2]`.
11. "push" from the owner → push `p1-foundation`, open the pull request → CI green → STOP B (staging push, §5.5) → check the PR's Vercel preview at 390 × 844 (it uses `qadam-staging`) → STOP C (production push, §5.5 step 7).
12. `PROGRESS.md` › P1 completed (built, decisions, gaps, demo, measurements, the §11 hand-off), screenshots, §10 ticked → `docs(progress): P1 [D1]`; then the owner merges; after the production deploy run §9.4 step 12 and report the result (the next phase records it under P1 in `PROGRESS.md`).

### 0.5 Doc conflicts already resolved for this phase (apply them; record each in `PROGRESS.md` › Decisions)
1. **No Docker locally:** never fall back to a hosted project, because docs/03 §19.3 and §20.3 forbid the pgTAP hook and `seed.sql` there. The fallback stack is the GitHub Actions runner (Docker available); hosted projects receive migrations only.
2. **Auth rate limits:** docs/04 §3.4 and §7.1 (build days 1–2) win over docs/03 §4.4 ("set T−1 day"): set them now on both projects and read them back; reverting after the event stays a post-event step (docs/03 §4.4).
3. **Copy:** docs/01 §11 keys and wording win over docs/02 tables (e.g. `auth.orEmail` «или по почте» where docs/02 shows «или», `nav.shortlist` KK «Іріктелгендер ⚑»). `auth.getCode` is «Получить код на почту» · «Поштаға код алу» · "Get a code by email" in both docs (the owner's ruling; P2 keeps this label). Strings that exist only in docs/02 (status screens, `ui`, install prompt, public top bar) come from docs/02 under the keys in §7.
4. **Header:** mobile tab-root header = logo + bell + language switcher (docs/01 §4.5); the search icon is an optional prop (docs/02 §5.3.1 lists it). From 768 px the bell and the switcher live only in the rail footer (docs/02 §6.4, docs/01 §4.6).
5. **Manifest:** docs/02 §3.4 description and `brand.name`; shortcut icons `/icons/icon-192.png` (docs/03 §11.1), because docs/02's WebP shortcut icons are UNVERIFIED for install checks.
6. **`StatusPill`:** tone and glyph from docs/02 §8.6; the label is a required prop passed by the caller, because each phase owns its status copy keys (docs/01 §11.7 `projects.status.*` etc.). P1 adds no status keys.
7. **Proxy:** `'/dev'` joins the public prefixes of docs/03 §5.12; every `/dev/*` page answers 404 in production.
8. **Root metadata:** docs/02 §3.4 and docs/03 §18.6 show `export const metadata` in `src/app/layout.tsx`, but Next forbids it beside `generateMetadata` in one segment: the root layout exports only `generateMetadata()`, carrying those fields (§6.1).
9. **Explicit locale:** `src/i18n/request.ts` honours an explicit `locale` (`getTranslations({ locale })`) before docs/03 §10.2's cookie / `Accept-Language` resolution (§5.6 item 8); P5 and P6 rely on it.
10. **Scripts and pnpm:** `package.json` scripts = docs/03 §2.6 with `typecheck` = `next typegen && tsc --noEmit`, plus `format` and `db:advisors`; build approvals live in `pnpm-workspace.yaml` (pnpm 11 no longer reads the `pnpm` field that docs/03 §2.1 names), never in `package.json` (§5.6 item 2).
11. **Hosted pushes:** AGENTS.md Release replaces docs/03 §20.3 item 2 (`supabase link`, bare `--remote --yes`, push after the merge): explicit `--remote=$SUPABASE_PROJECT_REF`, `--dry-run` first, staging, then the preview, then production, all before the merge (§5.5).
12. **Advisors:** `supabase db advisors` hides INFO lints (0008 among them) at its default `--level warn` and never fails at the default `--fail-on none`: run `pnpm db:advisors` (`--level info`) and compare it with the docs/03 §7.5 list by hand; CI adds `--fail-on error`.

## 1. Where we are
The repository holds the planning pack only:
- `docs/00…04` (+ `docs/board/`), `AGENTS.md`, `CLAUDE.md` (imports `AGENTS.md`), `README.md`, `prompts/P1…P7`: leave them untouched.
- `brand/` (logo, app icons, Reps pattern; `brand/README.md`) and `assets/art/` (74 Fammy 3D PNGs + `manifest.json`).
- `supabase/migrations/`: 14 tested files, `20261215000100_foundation.sql` … `20261215001400_retention.sql`, holding every table, enum, helper, trigger, RLS policy, grant and RPC for all seven phases, plus storage buckets, the API surface and retention. `supabase/seed.sql` (local only: BINOM school with join code `BINOM1`, four partners, one account per role with `test_identifier`s, initiatives, works, a hackathon, the live `launch` campaign). `supabase/tests/`: 10 pgTAP files, 87 assertions, green on PGlite with stand-ins and **never run on real Supabase**. `scripts/rls-smoke.ts`.
- Missing: `package.json`, `src/`, `public/`, `messages/`, `supabase/config.toml`, `PROGRESS.md`, git history.

P1 adds the app skeleton and tooling, the design system with the generic kit and its gallery, the shells, i18n, the portal UI and legal drafts, the PWA, the noindex baseline, analytics plumbing, Δ1, database v1 verified locally and on two hosted projects, a Vercel preview, CI and `PROGRESS.md`. Nobody can sign in yet: that is P2.

## 2. Outcome
At the end of P1 the owner can:
1. Run `pnpm dev`, open `/` at 390 px: the portal in Russian. Switch to «Қазақша», then «English» from the hero: the URL stays `/`, `<html lang>` changes, a reload keeps the choice.
2. Pick «Учитель» or «Комиссия» and watch the helper line change; reveal the password field; tap «Продолжить с Google» and get the toast «Вход откроется совсем скоро.» (sign-in comes in P2).
3. Widen to 768 (top bar + violet hero card) and 1440 (Split layout, `stairs` at 420 on violet).
4. Browse `/dev/ui` (every kit component and state), `/dev/ui/shells?role=teacher&path=/teacher/reviews` (four tabs, «Проверка» on a violet tile; the rail from 768), `/dev/ui/art`, `/dev/ui/type`.
5. Install the app from Chrome on Android (or open the iPhone "how to install" sheet), switch to airplane mode and see the trilingual offline page.
6. Run `pnpm db:reset && pnpm db:test` (12 files, 98 assertions), `pnpm db:advisors` (only the expected lints of docs/03 §7.5) and `pnpm smoke:rls` («rls-smoke: all checks passed»).
7. Open the Vercel preview on a phone (staging database) and, after the merge, `https://<project>.vercel.app`; `curl -I` shows `X-Robots-Tag: noindex, nofollow` on `/explore` and none on `/`, `/privacy`, `/terms`.
8. See both CI jobs green on the P1 pull request.

## 3. Scope

### In scope
- Scaffold and tooling, theme, Inter, brand files, art → WebP (§5.6, §5.7, §6.4).
- The generic kit (every docs/02 §5.0.1 row whose phase is P1), its gallery, the three shells, five layouts and `src/config/nav.ts` for all five roles (§6.3, §6.4).
- i18n without routing, all namespaces, switcher, server dates, `pnpm i18n:check`, pseudo-locale check (§5.6, §7).
- `/` (UI only), `/privacy`, `/terms` (drafts), root `not-found` / `error` / `global-error` (§6.2, §6.6).
- PWA and the N6 baseline (§5.6 item 5, §6.5).
- Supabase: local verification, platform fixes, Δ1 + tests `005`/`080`, types, clients and proxy, staging and production pushes, `seed-hosted`, hosted checks (§5.2–§5.6).
- Analytics plumbing with `portal_viewed` live, the tick skeleton, `vercel.json`, error keys and copy, CI, the preview, `PROGRESS.md`, screenshots (§5.6, §9.5).

### Out of scope (and which later phase owns it)
- Sign-in, sign-up, `/login`, `/signup`, `/auth/*`, onboarding, `getViewer` and guards, `safeNext` / `roleHome`, the `(app)` and `(auth)` route groups, the signed-in redirect on `/`, in-app browser detection, email templates, OTP and password settings → **P2**.
- Bell data and popover, `usePolling`, `CelebrationScreen`, `EventCard`, `QRCard`, `FilterBar`, the scanner → P3 · `CodeField` and minimal `StatTile`, `DataTable` → P2 · `FileDrop`, `FileRow`, `VerifiedBadge`, `StatusTimeline`, `PartnerSeals`, `/explore` → P4 · the `StatTile`/`DataTable` extensions, the portal counter strip (`stats()`) → P5 · `LiveCounter`, coupon UI → P6 · `MedalGrid`, `/verify`, PDFs, Telegram, the 15-minute Schedule and the other tick tasks, the axe audit → P7.
- Phase deltas Δ2–Δ7 → P2–P7. Implement none of them.

## 4. User stories

### Epic A · Look, brand and kit

**P1-S1 · US-FND-08 · Look like Fammy, carry the Qadam logo** · Must · U2, U3, N3
As the owner I want the product to follow the Fammy system with the new logo so that it feels finished from day one.
- **Given** `src/app/globals.css`, **When** the app builds, **Then** it equals docs/02 §2.13 verbatim, `src/config/tokens.ts` equals §2.14, and Tailwind defaults (`text-sm`, `rounded-lg`, `bg-gray-100`, `sm:`) emit no CSS.
- **Given** any kit component, **When** it renders, **Then** it uses only §2 tokens, 3D art only through `Art` + `src/config/art.ts`, line icons only through `Glyph`; semantic colours appear only as field-error borders and glyphs and as toast status glyphs (full semantic fills are reserved for `ScanResult`, P6).
- **Given** `brand.name` changes in `src/config/brand.ts`, **When** the app rebuilds, **Then** the wordmark, `<title>`, manifest `name`/`short_name` and every message naming the product (through `{brand}`) change; no message file contains «Qadam» or «Қадам» literally (unit test).
- **Given** the shells, **Then** the mark appears in the mobile tab-root header, at the rail top (24 px), in the portal hero (light tone) and as favicon and app icons copied from `brand/icons/`.
- **Given** `node scripts/convert-art.mjs`, **Then** `public/art/` holds 74 WebP files with the source names, 512 px max (`rings` 1200, 384 px sources stay 384); the total size and `stairs.webp` (≤ 80 KB) are in `PROGRESS.md`.

**P1-S2 · US-FND-03 · Navigate with my role's tab bar** · Must · G1, N1, U2
As any signed-in user I want four tabs that match my role so that I always know where I am.
- **Given** a role among `student`, `teacher`, `school_admin`, `committee`, `admin` below 768 px, **When** `AppShell` renders (P1: `/dev/ui/shells?role=…&path=…`), **Then** exactly the four tabs of docs/02 §6.3 show in order with the docs/02 §4.7 art, labels from `nav.*`; the active tab is a violet tile with the full-colour icon and `aria-current="page"`; inactive tabs use the `-off` file or `art-off`.
- **Given** 768 px or wider, **Then** the TabBar is gone and the 88 px Rail shows the same places (1–3 at the top, «Профиль» pinned to the bottom with `Avatar`, bell and compact `LanguageSwitcher` in the footer) plus the rail-only extras (school_admin «Школа»; admin «Партнёры», «Инвайты»); the active place is a lilac tile.
- **Given** `FocusedShell`, **Then** neither TabBar nor Rail renders.
- **Given** the active-tab table in §9.1, **When** `activeNavKey` runs, **Then** every row matches.
- **Given** 390 × 844, 768 × 1024 and 1440 × 900, **Then** nothing scrolls sideways and every interactive element is at least 44 × 44, directly or through the hit-area extension (§6.4).

**P1-S3 · Component gallery for the build** · Must · U2, N3, D1
As the owner and every later phase I want each P1 component of docs/02 §5.0.1 rendered in all its states so that screens are assembled from tested parts and the tutor can review the look on Day 1.
- **Given** `/dev/ui` locally or on a preview, **Then** each component has a section `data-testid="gallery-<kebab-name>"` showing default, focus-visible, disabled, loading and error states where it has them, on white and on violet where both apply.
- **Given** `VERCEL_ENV=production`, **When** any `/dev/*` URL is requested, **Then** it answers 404.
- **Given** `/dev/ui/art`, **Then** every `ArtName` renders at 64 on white and, unless `unsafe`, on violet with its class label; `sneaker` with `art-off` sits beside `tab-home-off` at 28 (docs/02 §4.5 rule 5).
- **Given** `/dev/ui/type`, **Then** the full type scale renders, and «Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі ₸ №» renders in Inter at 400, 500, 600 and 700 without fallback glyphs (screenshot saved).
- **Given** the D1 review, **Then** docs/02 §7.1, §7.6, §7.14, §7.25 plus the `docs/screens/P1/` screenshots form the Day-1 mock-up set for the tutor.

### Epic B · Portal and public pages

**P1-S4 · US-FND-04 · See a calm first screen** · Must · FLOW1 (UI), N3, N2
As a first-time visitor I want a calm start page so that I understand what Qadam is and how to get in.
- **Given** I am signed out at 390 px, **When** `/` opens, **Then** I see, top to bottom: the compact violet hero (`stairs` 124, light `Logo`, inline `LanguageSwitcher`), the `h1` `portal.headline`, the lead, the segment «Ученик · Учитель · Комиссия» (default «Ученик», else the last role picked on this device), the auth panel in docs/01 §4.10 order (ink `GoogleButton` → «или по почте» → email field + soft «Получить код на почту» → ghost «Войти с паролем»), «Нет аккаунта?» + soft `md` «Зарегистрироваться» linking to `/signup?role=<segment>`, `TextLink` «Войти как посетитель» → `/explore`, the footer.
- **Given** «Учитель», **Then** `shield` 24 + `portal.teacherHelper` shows; **given** «Комиссия», `key` 24 + `portal.committeeHelper` + `TextLink` «У меня есть код» → `/signup?role=committee`; «Ученик» shows no helper line.
- **Given** «Войти с паролем», **Then** a password field (`autocomplete="current-password"`, show/hide), soft «Войти» and ghost «Забыли пароль?» replace the code button; the ghost toggles back.
- **Given** P1 (auth not wired), **When** I submit Google, the code or the password, **Then** the neutral toast `portal.soon` appears and nothing navigates.
- **Given** I am offline, **Then** `OfflineBanner` shows and the auth controls are `aria-disabled`.
- **Given** the installed app (`display-mode: standalone`), **Then** a `Notice tone="info"` with `auth.installedSignIn` sits above the panel.
- **Given** 768–1199 px, **Then** `PublicTopBar` (logo `md`, compact switcher, no CTA) + a 280 px violet hero card with `stairs` 212 + the column `max-w-column`; **given** ≥ 1200 px, `PublicTopBar` (links «Витрина», «Проверить грамоту», inline switcher, no CTA) + `SplitLayout panel="half"` (`stairs` 420, supports `gradcap` and `medal-check` at 96), headline `text-title-xl`.
- **Given** any width, **Then** exactly one ink element is visible (the `GoogleButton`) and the page works at 360 px without sideways scroll.
- **Given** the portal mounts, **Then** one anonymous `portal_viewed` event `{ segment }` is stored per browser session (G3).
- The redirect of signed-in users to their role home (AC 2 of US-FND-04) ships in P2 (§11).

**P1-S5 · US-FND-05 · Keep children's pages out of search engines** · Must · N6, N9
As a parent I want student content invisible to search engines so that my child cannot be found by name online.
- **Given** any route except `/`, `/privacy`, `/terms`, **When** it is served, **Then** it carries `noindex, nofollow` as a robots meta tag and as an `X-Robots-Tag` header; those three are `index, follow`.
- **Given** `/robots.txt`, **Then** it disallows exactly the docs/03 §18.6 list (`/home` … `/admin`, `/api/`) and points to the sitemap; `/explore`, `/verify`, `/go`, `/coupon` stay crawlable; `/sitemap.xml` lists `/`, `/privacy`, `/terms` only.
- **Given** any page, **Then** `<title>` and Open Graph tags never contain user data; `/me`, `/me/*`, `/coupon/*` answer with `Referrer-Policy: no-referrer` and a `Cache-Control` containing `private` and `no-store`.
- **Given** `/privacy` and `/terms`, **Then** they show the draft legal text in RU / KK / EN (`PublicShell`, `max-w-reading`, headings `text-heading`), the privacy page includes the «Кто что видит» table (Гость · Школа · Комиссия), and both show «Редакция: {version}».

### Epic C · Language

**P1-S6 · US-FND-02 · Read everything in my language** · Must · N2 (D2 skeleton)
As Ерасыл I want the whole interface in Kazakh so that I understand every step.
- **Given** any screen, **When** I pick «Қазақша» in either switcher variant, **Then** every UI string switches without a URL change, `<html lang="kk">`, the cookie `NEXT_LOCALE=kk` (path `/`, one year, `SameSite=Lax`) survives a reload, and a signed-in user's `profiles.locale` is updated too (implemented now, exercised from P2).
- **Given** no cookie, **Then** `Accept-Language` decides (`kk-KZ` → kk, `ru-KZ` → ru, `kz` → kk), else ru.
- **Given** a key missing in KK or EN, **Then** the RU string renders (never a raw key), development logs the key once, and `pnpm i18n:check` fails CI.
- **Given** a date, **Then** it comes from `src/lib/dates.ts` on the server (`Asia/Almaty`, `en` → `en-GB`, 24-hour); `toLocaleDateString` appears nowhere in `src/` (unit test).
- **Given** the pseudo-locale (dev cookie `qadam_pseudo=1`), **Then** strings grow by 30 % and buttons, pills and segments keep their text inside at 320, 390, 768 and 1440 px; tab labels with the real KK strings stay on one line.
- **Given** the message files, **Then** all namespaces of docs/03 §10.3 exist in ru, kk and en, and `messages/kk.review.md` lists every KK string P1 added.

### Epic D · PWA

**P1-S7 · US-FND-01 · Install and open like an app** · Must · U1, G1, N1
As a student I want to add Qadam to my home screen so that it opens full-screen like an app.
- **Given** a supported mobile browser, **When** I open Qadam, **Then** `/manifest.webmanifest` serves `name`/`short_name` from `brand.name`, the three brand icons, `start_url` `/`, `display` standalone, `background_color` #5B52FF, `theme_color` #FFFFFF, shortcuts «Мой QR» → `/me/qr` and «Сканер» → `/scan`; Chrome DevTools › Application › Manifest shows no installability errors.
- **Given** production, **Then** `public/sw.js` is registered with scope `/`; navigations are network-only with the offline fallback; `/_next/static`, `/icons`, `/art`, `/brand`, `/vendor` are cache-first; `/api/*`, `/auth/*`, RSC requests, non-GET and cross-origin requests are never cached.
- **Given** no network, **When** I open an uncached page or `/offline`, **Then** the static trilingual offline page renders; its «Показать мой QR» / «Показать купон» buttons appear only when `qadam:qr:v1` / `qadam:coupon:v1:<slug>` exist in `localStorage`.
- **Given** Chromium fires `beforeinstallprompt`, **Then** `InstallPrompt` shows «Установить», which calls `prompt()`; **given** iOS (not standalone), «Как установить» opens a `Sheet` with the two steps and `pwa.iosSignInAgain`; it never shows when standalone, for 14 days after «Скрыть», or on `/go`, `/scan`, `/me/coupon` and focused flows. P1 shows it in `/dev/ui`; P2 places it on `/me` (§11).
- **Given** the installed app opens on `/`, **Then** the portal explains that the app needs its own sign-in (P1-S4).

### Epic E · Platform, data and delivery

**P1-S8 · US-FND-06 (part 1) · Database v1 verified on real Supabase** · Must · N8, S2, N4
As the owner I want the tested SQL proven on the real platform so that every later phase builds on a working base.
- **Given** a clean checkout and a running local stack (or the CI database job), **When** `pnpm db:reset && pnpm db:test` runs, **Then** 15 migrations and the seed apply cleanly and 12 pgTAP files pass with 98 assertions (the 87 existing + `005` 3 + `080` 8).
- **Given** `pnpm db:advisors` (`--level info`; it never fails on its own), **Then** its output, pasted into `PROGRESS.md`, holds only the expected lints of docs/03 §7.5 (0028 on the 9 guest RPCs, 0029 on signed-in RPCs, 0008 on `telegram_link_tokens`, `activity_days`, `analytics_events`, 0006 on `storage.objects`).
- **Given** `pnpm smoke:rls`, **Then** it prints «rls-smoke: all checks passed».
- **Given** test `001`, **Then** RLS is on for every table in `public` and `private`, `analytics_events` included (N8).
- **Given** a platform error, **Then** the fix was made in place before the first push and logged in `PROGRESS.md`; no assertion was weakened.
- **Given** the five buckets (N4), **Then** they exist with the docs/03 §9.1 limits locally and on both hosted projects.

**P1-S9 · US-FND-06 (part 2) · Hosted projects, preview and CI on free tiers** · Must · G4, S1, S2, D1
As the owner I want the project running on Vercel Hobby and Supabase Free in Frankfurt so that P2 starts on a real deployment at 0 ₸.
- **Given** STOP A is done, **Then** `qadam-staging` and `qadam-prod` show the same 15 applied migrations (pushed per AGENTS.md Release before the merge), no `seed.sql`, the hosted check row of §5.5 (Kazakh folding true, `tables_without_rls` 0, 5 buckets), only expected advisor lints, and reference data + admin from `scripts/seed-hosted.ts` (staging also `--demo`).
- **Given** Auth, **Then** Site URL and the redirect allow-list are set, Email and "Confirm email" are on, a test email sent through Gmail SMTP arrives, the `rate_limit_*` values are read back into `PROGRESS.md`, and the JWKS endpoint lists an EC key.
- **Given** Vercel, **Then** the `p1-foundation` preview builds on Node 24.x with functions in `fra1` against staging; after the merge production runs against prod; `vercel.json` declares the two daily crons; `/api/cron/tick` answers 401 without the bearer and `{ ok: true }` with it.
- **Given** a pull request, **Then** the CI app job (install, lint, typecheck, unit, `i18n:check`, build) and database job (start, reset, pgTAP, advisors with `--fail-on error`, smoke) are green; the e2e job (its own seeded local stack) runs on `workflow_dispatch`.
- **Given** the stack, **Then** every service runs on its free plan with no card on file (recorded in `PROGRESS.md`), `src/lib/supabase/types.ts` is generated and committed, and `PROGRESS.md` exists (D1).

**P1-S10 · US-FND-07 · Count what matters from day one** · Should · G3
As the owner I want first-party analytics wired into the shell so that G3 metrics exist from the first real user.
- **Given** a signed-in user (from P2), **When** the day's first app screen renders, **Then** `ActivityPing` calls `pingActivity` once per Almaty day per browser: `touch_activity()` keeps one `activity_days` row per user per day (pgTAP-verified) and `app_opened` is tracked.
- **Given** any event, **When** it is tracked, **Then** it passes the docs/01 §12.2 whitelist (unknown names dropped, unknown properties stripped, none of the §12.1 forbidden fields), the common properties are added on the server, `actor_key` = HMAC-SHA256(user id, `ANALYTICS_SECRET`); guests produce only `portal_viewed` without any identifier.
- **Given** `analytics_events`, **Then** only the service role reads and writes it (`080`), and `run_retention()` deletes rows older than 180 days.

## 5. Data and backend

### 5.1 Existing SQL (do not recreate)
The 14 files are the executable schema; docs/03 §6.1 maps them and docs/03 §8 lists every RPC. Re-create no table, enum, function or policy that exists. P1 writes exactly one migration, Δ1. Δ2–Δ7 belong to later phases.

### 5.2 Bring up and verify on a real stack (first database task)
1. `pnpm exec supabase init` at the repo root creates `supabase/config.toml` without touching `migrations/`, `seed.sql` or `tests/` (refuse any other overwrite; decline editor-settings prompts or use the non-interactive flags `--help` lists). Set: `project_id = "qadam"`; `[db] major_version = 17`; `[db.seed] enabled = true`, `sql_paths = ["./seed.sql"]`; `[api] schemas = ["public"]`; `[auth] site_url = "http://localhost:3000"`, `additional_redirect_urls = ["http://localhost:3000/**"]`; `[auth.email] enable_confirmations = true`; `[auth.rate_limit] sign_in_sign_ups = 1000`, `token_refresh = 3000`, `token_verifications = 1000`, `email_sent = 100` (the smoke test signs in about 50 users from one IP); `[realtime] enabled = false` (docs/03 R21); `[analytics] enabled = false`. Check every key against the comments of the generated file.
2. `pnpm db:start`; copy from `pnpm exec supabase status` into `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SEED_PASSWORD=CHANGE-ME-local-only`, plus `NEXT_PUBLIC_SITE_URL=http://localhost:3000` and any values for `ANALYTICS_SECRET` and `CRON_SECRET`.
3. `pnpm db:reset` → `pnpm db:test` → `pnpm db:advisors` → `pnpm smoke:rls`. All four pass on the 14 files before you write Δ1 (`pnpm db:advisors` cannot fail by itself: compare its output with the docs/03 §7.5 list and paste it into `PROGRESS.md`).
4. Known platform risks. Fix in place (before the first push only), re-run step 3, log each fix in `PROGRESS.md` (file, line, before → after, why):
   - `20261215001400_retention.sql`: if `create extension if not exists pg_cron;` fails, use Supabase's documented `create extension if not exists pg_cron with schema pg_catalog;`. If the hosted Free project has no pg_cron at the first push, delete the extension and `cron.schedule` lines (docs/03 §20.3 rule 3); P7's `retention` task replaces them.
   - `pg_trgm` already installed in another schema breaks the `extensions.gin_trgm_ops` indexes: move it with `alter extension pg_trgm set schema extensions`.
   - `seed.sql` inserts straight into `auth.users` / `auth.identities`; if a column moved in the local Auth schema, fix the seed (local only; keep it runnable on a fresh database).
   - `scripts/rls-smoke.ts` uses top-level await, which tsx rejects for `.ts` files in a package without `"type": "module"`. If so, wrap the body in `async function main() { … }` and `main().catch((e) => { console.error(e); process.exit(1) })` without touching any assertion.
   - Anything else (ownership, grants, storage policies): fix the SQL, never the test. If a test itself looks platform-wrong, STOP and ask.
5. **No Docker?** The CI database job (§9.5) is your stack: once the owner says "push", push the branch and read its logs (pgTAP, advisors, smoke, generated types artifact). Never run `seed.sql` or the hook on `qadam-staging` or `qadam-prod`.

### 5.3 Δ1 · `supabase/migrations/20261215001500_analytics_events.sql`
Implements docs/03 §6.7 Δ1 (and §18.8). Create the file with exactly this content:

```sql
-- Δ1 (P1) · docs/03 §6.7 · first-party analytics [G3]; written only by server code with the secret key (docs/03 §18.8).
create table public.analytics_events (
  id bigint generated always as identity primary key,
  event text not null constraint analytics_events_event_ck check (event ~ '^[a-z_]+$'),
  actor_key text,                                   -- HMAC-SHA256(user id, ANALYTICS_SECRET); null for guests
  role public.app_role,
  school_id uuid references public.schools (id) on delete set null,
  props jsonb not null default '{}'::jsonb constraint analytics_events_props_ck check (jsonb_typeof(props) = 'object'),
  created_at timestamptz not null default now()
);
create index analytics_events_event_created_at_idx on public.analytics_events (event, created_at);
create index analytics_events_school_id_created_at_idx on public.analytics_events (school_id, created_at);
comment on table public.analytics_events is
  'G3 product analytics. No names, emails, free text, tokens or codes (docs/01 §12.1). Service role only.';

alter table public.analytics_events enable row level security;   -- no policies on purpose (lint 0008 expected)
revoke all on table public.analytics_events from public, anon, authenticated;
grant select, insert, delete on table public.analytics_events to service_role;
grant usage, select on sequence public.analytics_events_id_seq to service_role;

-- run_retention(): the 0014 body unchanged plus analytics events after 180 days (docs/03 R10)
create or replace function public.run_retention()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v jsonb := '{}'::jsonb; n int;
begin
  delete from public.notifications
  where (read_at is not null and created_at < now() - interval '90 days') or created_at < now() - interval '180 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('notifications', n);
  delete from public.telegram_link_tokens where expires_at < now() - interval '1 day';
  get diagnostics n = row_count; v := v || jsonb_build_object('telegram_link_tokens', n);
  delete from private.rate_limits where window_start < now() - interval '2 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('rate_limits', n);
  delete from private.coupon_claim_keys k using public.campaigns c
  where c.id = k.campaign_id and c.status = 'closed' and coalesce(c.redeem_ends_at, c.updated_at) < now() - interval '30 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('coupon_claim_keys', n);
  delete from public.coupon_scans where scanned_at < now() - interval '180 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('coupon_scans', n);
  delete from public.activity_days where day < (now() at time zone 'Asia/Almaty')::date - 400;
  get diagnostics n = row_count; v := v || jsonb_build_object('activity_days', n);
  delete from public.audit_log where created_at < now() - interval '365 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('audit_log', n);
  delete from public.analytics_events where created_at < now() - interval '180 days';
  get diagnostics n = row_count; v := v || jsonb_build_object('analytics_events', n);
  return v;
end $$;
revoke execute on function public.run_retention() from public, anon, authenticated;
grant execute on function public.run_retention() to service_role;
```
Confirm the identity sequence name with `select pg_get_serial_sequence('public.analytics_events', 'id')` before relying on it.

### 5.4 New pgTAP files
`supabase/tests/005-platform.sql` (no migration):
```sql
begin;
select plan(3);
select ok(exists (select 1 from pg_extension where extname = 'pg_trgm'), 'pg_trgm is installed');
select is(lower('ӘҒҚҢӨҰҮҺІЁ'), 'әғқңөұүһіё', 'lower() folds Kazakh and Russian capitals');
select ok(to_tsvector('simple', 'Қадам') @@ to_tsquery('simple', 'қадам'), 'simple full-text search ignores case in Kazakh');
select * from finish();
rollback;
```
`supabase/tests/080-analytics.sql`:
```sql
begin;
select plan(8);
select tests.clear_authentication();
select throws_ok($$ select count(*) from public.analytics_events $$, '42501', null, 'guests cannot read analytics');
select throws_ok($$ insert into public.analytics_events (event) values ('portal_viewed') $$, '42501', null, 'guests cannot write analytics');
select tests.authenticate_as('aru');
select throws_ok($$ select count(*) from public.analytics_events $$, '42501', null, 'students cannot read analytics');
select throws_ok($$ insert into public.analytics_events (event) values ('app_opened') $$, '42501', null, 'students cannot write analytics');
select public.touch_activity();
select public.touch_activity();
select tests.authenticate_as_service_role();
select is((select count(*)::int from public.activity_days
           where user_id = '10000000-0000-4000-a000-000000000005' and day = (now() at time zone 'Asia/Almaty')::date),
          1, 'touch_activity keeps one row per user per Almaty day');
select lives_ok($$ insert into public.analytics_events (event, props) values ('portal_viewed', '{"segment": "student"}') $$,
                'the service role writes events');
select throws_ok($$ insert into public.analytics_events (event) values ('Bad-Name') $$, '23514', null, 'event names are snake_case');
insert into public.analytics_events (event, created_at) values ('app_opened', now() - interval '181 days');
select is((public.run_retention() ->> 'analytics_events')::int, 1, 'run_retention deletes events older than 180 days');
select * from finish();
rollback;
```
After P1: 12 files, 98 assertions. Then `pnpm db:types` and commit `src/lib/supabase/types.ts` (if the CLI asks for a target, check `pnpm exec supabase gen types --help`).

### 5.5 Hosted projects (STOP B, STOP C)
1. **STOP B.** Show the owner the green local (or CI) results, the platform-fix log and the 15 files. On "go" (read `pnpm exec supabase db push --help` first): `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run` (sourcing gives the CLI `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`; source in the same command line as every hosted call, because shell state may not persist); show the owner the target line and the 15 pending files; re-run with `--yes` in place of `--dry-run`; confirm with `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF`: 15 applied. Do not run `supabase link`; if the checkout is linked anyway, it must point to `qadam-staging` (record the link state in `PROGRESS.md`).
2. **Hosted check** on staging (psql with the session pooler string, or the owner in Dashboard → SQL Editor); paste the row into `PROGRESS.md`:
   ```sql
   select
     (select datcollate from pg_database where datname = current_database()) as db_collate,
     (select datctype from pg_database where datname = current_database()) as db_ctype,
     lower('ӘҒҚҢӨҰҮҺІЁ') = 'әғқңөұүһіё' as kk_lower_ok,
     to_tsvector('simple', 'Қадам') @@ to_tsquery('simple', 'қадам') as kk_fts_ok,
     exists (select 1 from pg_extension where extname = 'pg_trgm') as trgm_ok,
     exists (select 1 from pg_extension where extname = 'pg_cron') as cron_ok,
     (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and not c.relrowsecurity) as tables_without_rls,
     (select count(*) from storage.buckets
       where id in ('avatars', 'initiative-covers', 'work-files', 'certificates', 'partner-assets')) as buckets,
     (select count(*) from supabase_migrations.schema_migrations) as migrations;
   ```
   Expected: both Kazakh checks true, `trgm_ok` true, `tables_without_rls` 0, `buckets` 5 (limits per docs/03 §9.1), `migrations` 15, `cron_ok` true unless the pg_cron lines were removed. A false Kazakh check: STOP and ask (docs/03 §15.4); never change collations yourself.
3. `pnpm exec supabase db advisors --remote=$SUPABASE_PROJECT_REF --level info` (env sourced as in step 1): expected lints only; paste them into `PROGRESS.md`.
4. `scripts/seed-hosted.ts --target=staging --demo` (§5.7; the passwords go to `.secrets/staging-passwords.txt`).
5. Read back Auth limits (only `rate_limit_*` keys reach the terminal and `PROGRESS.md`):
   `curl -s "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/config/auth" -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" | jq 'with_entries(select(.key|startswith("rate_limit_")))'`.
   JWKS: `curl -s https://<ref>.supabase.co/auth/v1/.well-known/jwks.json` lists a key with `"kty":"EC"`.
6. The owner proves Gmail SMTP: Dashboard → Authentication → Users → their own test user → "Send password recovery"; the mail arrives.
7. **STOP C.** First check the pull request's Vercel preview at 390 × 844 (it uses `qadam-staging`: §9.4 steps 1–4 and 14). With the owner's go for production: repeat steps 1–3 and 5 with `.env.prod.local` sourced in place of `.env.staging.local`, so `--remote=$SUPABASE_PROJECT_REF` names `qadam-prod` (`--dry-run`, show the target, then `--yes`, `migration list`; never re-link), then `scripts/seed-hosted.ts --target=prod` (never `--demo`; §5.7 says who runs it). Only then does the owner merge P1; after the production deploy run §9.4 step 12.

### 5.6 Project scaffold, configuration and server code
1. **Scaffold** per docs/03 §2.5 into `qadam-tmp/`; move in `package.json`, the lockfile, `pnpm-workspace.yaml` (if the scaffold wrote one), `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `next-env.d.ts`, `src/`; merge its `.gitignore` into the one from §0.4 step 1; delete the default SVGs in `public/`; never move `README.md`, `AGENTS.md`, `CLAUDE.md` or the temp `.git`; delete `qadam-tmp/`.
2. **package.json:** `engines` and `scripts` as docs/03 §2.6 with `"typecheck": "next typegen && tsc --noEmit"`, plus `"format": "prettier --write ."` and `"db:advisors": "supabase db advisors --level info"` (§0.5 item 10); `corepack use pnpm@<installed>` (record `pnpm --version` in `PROGRESS.md`). Build approvals live in `pnpm-workspace.yaml` at the repo root (create it, or extend the one moved in from `qadam-tmp/`), never in `package.json`: on pnpm ≥ 11 `allowBuilds:` with `supabase: true`, `sharp: true` and an explicit `true`/`false` for every other package that `pnpm install` / `pnpm ignored-builds` reports (typically `esbuild`, `unrs-resolver`, `@tailwindcss/oxide`); on pnpm 10.x the allowed ones under `onlyBuiltDependencies:`. Never set `strictDepBuilds: false`. Commit the file and prove it with a clean install (`rm -rf node_modules && pnpm install --frozen-lockfile`). Pin the P1 packages of docs/03 §2.2–§2.3: `next`, `react`, `react-dom`, `next-intl`, `@supabase/supabase-js`, `@supabase/ssr`, `server-only`, `zod`, `clsx`, `tailwind-merge`, `lucide-react`; dev: `typescript@5.9.3`, the `@types/*`, `eslint`, `eslint-config-next`, `tailwindcss`, `@tailwindcss/postcss`, `postcss`, `supabase`, `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/dom`, `vite-tsconfig-paths`, `@playwright/test`, `tsx`, `sharp`; additions `prettier`, `eslint-config-prettier` (versions recorded in `PROGRESS.md`). Later-phase packages are not installed now. The `postinstall` script runs `scripts/copy-zxing-wasm.mjs`, which is a no-op until P3 (§5.7).
3. **TypeScript, lint, format:** keep Next's tsconfig with `"strict": true` and add `"noUncheckedIndexedAccess": true`. ESLint flat config = Next core-web-vitals + TypeScript + Prettier compatibility; ignore `public/**`, `supabase/**`, `.next/**`, `test-results/**`, `playwright-report/**`. Prettier: `semi: false`, `singleQuote: true`, `printWidth: 120`.
4. **Ignore and env files:** extend the `.gitignore` from §0.4 step 1 (`.env*` with `!.env.example`, `.secrets/`, `supabase/.temp`, `supabase/.branches` stay) with the Next defaults, `/public/vendor/`, `test-results/`, `playwright-report/`, `.vercel`. `.env.example` = docs/03 §4.1 verbatim.
5. **`next.config.ts`:** wrapped in `createNextIntlPlugin()`; `images: { unoptimized: true }`; `rewrites`: `/offline` → `/offline.html`; `headers()` in this order (a later entry overrides an earlier one for the same header): (a) `/:path*` → the docs/03 §18.9 "all" row; (b) `X-Robots-Tag: noindex, nofollow` on every path except `/`, `/privacy`, `/terms` (a negative-lookahead source such as `/:path((?!privacy$|terms$).+)`, proven by the §9.3 requests); (c) `/coupon/:token*`, `/me`, `/me/:path*` → `Referrer-Policy: no-referrer`, `Cache-Control: private, no-store`; (d) `/sw.js` → docs/03 §11.3.
6. **Supabase clients:** `src/lib/supabase/server.ts`, `client.ts`, `admin.ts` verbatim from docs/03 §5.2; `src/lib/supabase/proxy.ts` and `src/proxy.ts` verbatim from docs/03 §5.12 with `'/dev'` added to `PUBLIC`. If the proxy's redirect for `/me/qr` lacks the (c) headers, set them on that redirect too.
7. **Lib:** `src/lib/site-url.ts` (docs/03 §4.2; confirm the Vercel system variable names); `src/lib/errors.ts` (docs/03 §3.8); `src/lib/error-keys.ts` exporting `DB_ERROR_KEYS = new Set<string>([…])` with every key of docs/03 §8.13, base and Δ rows, transcribed exactly; `src/lib/cn.ts` (`clsx` + `tailwind-merge`).
8. **i18n:** `src/i18n/locales.ts` (pure: `locales`, `Locale`, `defaultLocale = 'ru'`, `isLocale`, `fromAcceptLanguage`, `resolveLocale(cookie, acceptLanguage)`, `localeLabels` with self-names «Русский», «Қазақша», «English» and short «Рус», «Қаз», «Eng»); `src/i18n/request.ts` (docs/03 §10.2 as `getRequestConfig(async ({ locale: requested }) => …)`: when `isLocale(requested)`, use it (explicit `getTranslations({ locale })` / `getFormatter({ locale })` calls: P5's per-locale category labels and P6's bilingual presenter screen rely on this, §0.5 item 9); otherwise `resolveLocale(cookie, acceptLanguage)`; the RU merge and the pseudo-locale below apply in both branches; messages = `ru.json` deep-merged under the active locale so a missing key renders RU; in development log missing KK/EN keys once per process; when `VERCEL_ENV !== 'production'` and cookie `qadam_pseudo=1`, return `pseudo()` of the merged KK messages); `src/i18n/pseudo.ts` (append `'Ә'.repeat(Math.ceil(0.3 × length))` to every string; for ICU strings append after the final `}` so the syntax stays valid); `src/i18n/client-namespaces.ts` (namespaces the root `NextIntlClientProvider` receives: `common`, `ui`, `nav`, `pwa`, `errors`, `portal`, `auth`; a client component that calls `useTranslations('<ns>')` for an unlisted namespace appends `<ns>` here in the same commit, in P1 and every later phase); the `AppConfig` augmentation of docs/03 §10.2. `onError`/`getMessageFallback` are not inherited by client providers (next-intl v4), which is why the RU merge does the fallback.
9. **`setLocale`** in `src/features/profile/actions.ts` (docs/03 §10.5): zod `z.enum(locales)`; cookie `NEXT_LOCALE` (path `/`, one year, `sameSite: 'lax'`, **not** httpOnly, because `offline.html` reads it); if `getClaims()` returns a user, update own `profiles.locale` (ignore errors); `refresh()`.
10. **`src/lib/dates.ts`** (`import 'server-only'`): `formatCardDateTime`, `formatOverline`, `formatDate`, `formatDateWithYear`, `formatShortDate`, `formatTime`, `formatWeekdayShort`, `formatRelative`, `formatNumber`, each `(value, locale)`, per the docs/02 §8.4 table: `timeZone: 'Asia/Almaty'`, `hourCycle: 'h23'`, `en` → `en-GB`, Intl output unchanged.
11. **Analytics** (`src/features/analytics/`):
    - `events.ts`: `EVENTS` = the 27 events of docs/01 §12.2, each a zod object of exactly its listed properties (enums for listed values, booleans, `z.number().int()` for `round`, `team_size`, `roles_count`, `skipped_steps`, `filters_count`; `*_bucket` = `z.string().regex(/^\d+(-\d+|\+)?$/)`; `campaign_id` uuid); `CLIENT_EVENTS` = `portal_viewed`, `app_opened`, `onboarding_completed`, `search_performed`, `notification_opened`, `share_card_created`.
    - `track.ts` (`import 'server-only'`; the one importer of `admin.ts` beyond the docs/03 §1.3 list, per §18.8): `track(event, props, ctx)`. Unknown event → return; props parsed (unknown keys stripped, invalid → event dropped); common properties added on the server: `role` and `school_id` (columns), `grade_band` (students: `5-6`, `7-8`, `9-11`), `locale`, `platform` (`ios` / `android` / `desktop` / `other` from the user agent), `standalone` (client events only); `actor_key` = HMAC-SHA256 hex of the user id with `ANALYTICS_SECRET`, null for guests; the insert runs in `after()`; with `SUPABASE_SECRET_KEY` or `ANALYTICS_SECRET` missing it does nothing (warn in development).
    - `actions.ts`: `trackClientEvent(name, props, standalone)` (names outside `CLIENT_EVENTS` rejected, payload ≤ 1 KB, works signed out) and `pingActivity()` (no session → return; `supabase.rpc('touch_activity')` with the user's own client; then `track('app_opened', {})` with role, school and grade read from the caller's own `profiles` row).
    - `components/activity-ping.tsx` (client): once per Almaty day per browser (`localStorage` `qadam:activity:v1` = `YYYY-MM-DD` from `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Almaty' })`), calls `pingActivity`. P2 mounts it.
    - `components/portal-viewed.tsx` (client): once per session (`sessionStorage` `qadam:portal:viewed`), `trackClientEvent('portal_viewed', { segment })`.
12. **Tick:** `src/app/api/cron/tick/route.ts` (docs/03 §12.7 skeleton): `export const maxDuration = 300`; 401 unless `CRON_SECRET` is set **and** `Authorization` equals `Bearer ${CRON_SECRET}`; `keepalive` = `createAdminClient().from('schools').select('id').limit(1)`; responds `{ ok, tasks: { keepalive: 'ok' | 'failed' } }`. `vercel.json` = docs/03 §20.2.

### 5.7 Scripts
- **`scripts/convert-art.mjs`** (run once; output committed):
  ```js
  import { readdir, mkdir, stat } from 'node:fs/promises'
  import sharp from 'sharp'
  await mkdir('public/art', { recursive: true })
  let total = 0, count = 0
  for (const file of (await readdir('assets/art')).filter((f) => f.endsWith('.png')).sort()) {
    const name = file.slice(0, -4), size = name === 'rings' ? 1200 : 512, out = `public/art/${name}.webp`
    await sharp(`assets/art/${file}`).resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(out)
    total += (await stat(out)).size; count++
  }
  console.log(`convert-art: ${count} files, ${(total / 1024).toFixed(0)} KB`)   // expect 74
  ```
- **`scripts/copy-zxing-wasm.mjs`:** if `node_modules/zxing-wasm/package.json` is missing, print «zxing-wasm not installed yet (P3)» and exit 0; otherwise copy `node_modules/zxing-wasm/dist/reader/zxing_reader.wasm` to `public/vendor/zxing/<version>/` (docs/03 §3.4, §17.4).
- **`scripts/i18n-check.mjs`** (exit 1 on any failure, print each problem): (1) ru, kk and en have identical key sets; (2) every key of `src/lib/error-keys.ts` has `errors.<key>` in `ru.json`; (3) a key is unused unless a file under `src/` contains the full key as a quoted string, or, for some split of its path into namespace + rest, one file contains both quoted parts (this covers `useTranslations('portal')` + `t('headline')`), or it starts with a prefix listed in `scripts/i18n-dynamic.json` (P1: `errors.`, `auth.errors.`, `nav.`, `common.role.`, `common.localeIn.`, `ui.`; a component that iterates keys adds its prefix there); (4) warn (no failure) for KK keys missing from `messages/kk.review.md`.
- **`scripts/seed-hosted.ts`** (docs/03 §5.11, §6.9). Run `pnpm exec tsx --env-file=.env.staging.local scripts/seed-hosted.ts --target=staging [--demo]` (prod: `.env.prod.local`, `--target=prod`). Write it without top-level await. It refuses a localhost `SUPABASE_URL`, a missing `--target`, and `--demo` with `--target=prod`; it prints the target URL and waits for `yes` unless `--yes` (pass it only after the owner's go for that project). Idempotent: upsert school `binom` (names, city as in `seed.sql`), the four partners (as in `seed.sql`, `logo_path`/`seal_path` null), `school_partners` (BINOM, BI Group on certificates); create the admin from `ADMIN_EMAIL` if absent (`auth.admin.createUser` with a random 20-character password, `email_confirm: true`, metadata first/last name «Qadam» «Admin»), set `role = 'admin'`, `display_name`, `onboarded_at`. Steps that need an admin session (the RPCs check `auth.uid()`) sign in as the admin with the publishable key: in the run that creates the admin with the new password, later with `ADMIN_PASSWORD` from the env file (the owner adds it after the first run), otherwise they are skipped with a message. Admin-session steps: `rotate_school_join_code(p_school_id)` (only in the run that creates the admin; later rotations happen in the app) and `--demo`. Append the generated admin password (and the `--demo` passwords) to the git-ignored `.secrets/<target>-passwords.txt` (create `.secrets/` if missing, file mode 600) and print only that path and the join code; the owner copies the admin password from there into the env file's `ADMIN_PASSWORD`. For `--target=prod` the owner runs the command in their own terminal, or the agent runs it and never opens the file. `--demo` (staging only): synthetic `@example.com` users with `email_confirm: true` and random passwords (written to the same file): a school_admin and a teacher (`complete_onboarding` as teacher, then the admin's `set_teacher_status` and `set_user_role`), three students in grades 7, 9 and 10 (`complete_onboarding` with the join code), one committee member (admin's `create_committee_invite`, then `complete_onboarding` with `p_invite_code`). Read the signatures in `20261215000700_rpc_identity.sql`; skip users that exist.

## 6. Screens, routes and components

### 6.1 Route map
| Route | File | Shell | Notes |
|---|---|---|---|
| `/` | `src/app/(public)/page.tsx` | `PublicShell` (top bar from 768) | portal §6.2; `robots: index, follow` |
| `/privacy`, `/terms` | `src/app/(public)/privacy/page.tsx`, `terms/page.tsx` | `PublicShell` | §6.6; indexable |
| `/offline` | rewrite → `public/offline.html` | static | §6.5 |
| `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml` | `src/app/manifest.ts`, `robots.ts`, `sitemap.ts` | — | §6.5; docs/03 §18.6 |
| `/sw.js` | `public/sw.js` | — | §6.5 |
| `/api/cron/tick` | §5.6 item 12 | — | — |
| `/dev/ui`, `/dev/ui/shells`, `/dev/ui/art`, `/dev/ui/type` | `src/app/dev/…` (own layout with links and a locale switcher) | — | `notFound()` when `VERCEL_ENV === 'production'` |
| 404, errors | `src/app/not-found.tsx`, `error.tsx`, `global-error.tsx` | `PublicShell` (global-error bare) | §6.6 |

Root layout `src/app/layout.tsx`: `<html lang={locale} className={inter.variable}>`, `NextIntlClientProvider` with the picked namespaces, `RegisterSW`, `InstallProvider`. `export const viewport` per docs/02 §3.4. Metadata comes only from `export async function generateMetadata()` (no `metadata` const: Next forbids both exports in one segment, §0.5 item 8), returning `applicationName: brand.name`, the docs/02 §3.4 `icons`, `appleWebApp: { capable: true, title: brand.name, statusBarStyle: 'default' }` (docs/03 §11.1), the docs/03 §18.6 default `robots`, `title: brand.name` and `description` = `portal.lead` in the active locale. No other route-group layout than `(public)` exists in P1.

### 6.2 Portal `/` (archetype A, docs/02 §7.1)
- **Files:** `src/app/(public)/page.tsx` (server: hero, words, footer) and `src/features/auth/components/auth-panel.tsx` (client: segment, helper line, Google, email, password mode, sign-up row; optional props `onGoogle`, `onEmailCode`, `onPassword`, absent in P1, so each submit shows the `portal.soon` toast). The segment persists in `localStorage` `qadam:portal:role`. `PortalViewed` mounts beside it.
- **Layout per width:** below 768 `HeroBlock size="compact"` (`stairs` 124, `priority`) whose `header` holds `Logo tone="light" size="sm"` and `LanguageSwitcher variant="inline" tone="onViolet"`; no `PublicTopBar` (`PublicShell topBar="fromTablet"`). 768–1199 white `PublicTopBar` + the 280 px hero card (`stairs` 212) + `max-w-column`. ≥ 1200 white `PublicTopBar` with links + `SplitLayout panel="half"` starting below the bar (`stairs` 420, supports `gradcap`, `medal-check`).
- **States:** default · teacher / committee helper · password mode · submit → `portal.soon` toast · offline → `OfflineBanner`, controls `aria-disabled` · standalone → `Notice tone="info"` `auth.installedSignIn` (`hidden standalone:block`) · render error → root `error.tsx`. Signed-in redirect: P2.
- **Test ids:** `portal-hero`, `portal-headline`, `portal-role-student`, `portal-role-teacher`, `portal-role-committee`, `portal-helper`, `portal-have-code`, `portal-google`, `portal-email`, `portal-get-code`, `portal-password-toggle`, `portal-password`, `portal-sign-in`, `portal-forgot`, `portal-signup`, `portal-guest`, `portal-installed-notice`, `lang-switcher`, `lang-option-ru|kk|en`.

### 6.3 Shells and navigation
- **`src/config/nav.ts`:** `NavRole = 'student' | 'teacher' | 'school_admin' | 'committee' | 'admin'`; per role `tabs` (exactly 4) and `railExtras`; item `{ key, href, label, art, match }` with `label` = a `nav.*` message key; routes, "lights on" rules and art from docs/02 §6.3 and §4.7, plus docs/03 §3.2 (`/hackathons/*` lights «События» for staff, «Проекты» for students). `activeNavKey(role, pathname, surface: 'tabbar' | 'rail')` returns the key or `null`.
- **`AppShell({ role, profile, pathname?, badges?, children })`** (`src/components/shell/app-shell.tsx`): `SkipLink` → `OfflineBanner` → `<main id="main">` (bottom padding `var(--tabbar-h)` below 768, `md:pl-rail`) → `TabBar` (< 768, `pathname` defaults to `usePathname()`) → `Rail` (≥ 768) → `Toaster`. Pages render their own `AppHeader`. `profile = { name, preset }` feeds the rail `Avatar`.
- **`AppHeader`** (docs/02 §5.3.1 + §0.5 item 4): `root` on mobile = `Logo size="sm"` left, bell (`IconButton` → `/notifications`, label `ui.notifications`, `ui.notificationsNew` with the badge) and compact switcher right, optional `showSearch`; from 768 the root bar drops logo, bell and switcher and keeps the title block (`text-title lg:text-title-xl`) with an optional `desktopActions` slot. `pushed` and `focused` per spec.
- **`Rail`:** `Mark` 24 at the top linking to the role's first tab; footer `Avatar` 32 + `nav.profile`, bell, compact switcher.
- **`FocusedShell`:** no navigation; `AppHeader variant="focused"` + optional `ActionBar`. **`PublicShell({ topBar: 'always' | 'fromTablet', cta })`:** `PublicTopBar`, `<main>`, footer per docs/02 §6.9 («Конфиденциальность» · «Условия» · «Проверить грамоту» · inline switcher · «Пилот в BINOM School»).
- **`/dev/ui/shells?role=&path=&variant=root|pushed|focused`:** the shell with sample content; `path` feeds `pathname`.
- **Test ids:** `tabbar`, `tab-<key>`, `tab-label`, `rail`, `rail-<key>`, `app-header`, `skip-link`, `offline-banner`.
- Links to routes of later phases (`/notifications`, `/explore`, `/verify`, `/login`, `/signup`) are expected to 404 until those phases ship.

### 6.4 The UI kit
Build every docs/02 §5.0.1 row whose phase is P1, to its section: `Logo`, `Mark`, `Art`, `Glyph`, `RepsPattern`, `HeroBlock`, `VisuallyHidden`, `SkipLink`, `Button`, `IconButton`, `TextLink`, `GoogleButton` (UI), `AppHeader`, `ActionBar`, `TabBar`, `Rail`, `PublicTopBar`, `LanguageSwitcher`, `SegmentedControl`, `StepProgress`, `Sheet`, `Dialog`, `ConfirmSheet`, `Menu`, `Toast` (+ `useToast`, `Toaster`), `Notice`, `PromoCard`, `InstallPrompt`, `OfflineBanner`, `Skeleton`, `Spinner`, `EmptyState`, `StatusScreen`, `TextField`, `TextArea`, `SearchField`, `SelectField`, `DateTimeField`, `Stepper`, `Toggle`, `Checkbox`, `OptionRow`, `ChoiceTile`, `NumberTile`, `Chip`, `ChipGroup`, `ErrorSummary`, `Card`, `ListRow`, `SettingsSection`, `SectionHeader`, `SummaryCard`, `ActivityStrip`, `Ring`, `ProgressBar`, `Tag`, `StatusPill`, `Avatar`, `AvatarStack`, `AppShell`, `FocusedShell`, `PublicShell`, `SplitLayout`, `BentoGrid`, `DetailLayout`, `MasterDetail`, `MomentLayout`.
- Files and conventions per docs/02 §5.0 (one component per kebab-case file in `src/components/ui|shell|pwa/`, `src/components/ui/index.ts` re-exports, server-compatible unless marked client, `...rest` pass-through incl. `data-testid`, `className` for layout only, `min-h-*` never fixed heights, `data-surface` on coloured containers, `assertArtOnViolet` in violet containers). `Button` sets `data-variant`.
- **Hit area:** a visual under 44 px gets `relative before:absolute before:left-1/2 before:top-1/2 before:size-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']` (export it as `HIT_AREA` from `src/components/ui/hit-area.ts`).
- **Config verbatim:** `src/config/art.ts` (docs/02 §4.2), `brand.ts` (§3.2), `tokens.ts` (§2.14); `src/app/fonts.ts` (§2.5); `src/app/globals.css` (§2.13). Brand files copied per the docs/02 §3.1 table into `public/icons/` and `public/brand/`.
- **Specifics:** `Glyph` maps every docs/02 §5.1.3 name to one lucide icon in a single file. For `Art`, confirm in the bundled Next 16 `Image` docs which props give eager loading and high fetch priority. `Sheet` and `Dialog` use native `<dialog>` + `showModal()`; `Sheet` renders as `Dialog` from 768. `StatusPill` = §0.5 item 6. `StatusScreen` kinds `offline`, `error`, `notFound`, `noAccess` with the docs/02 §7.33 art and the §7 keys; `pending` takes `title`/`body` props (P2 adds its copy). `GoogleButton` = docs/02 §5.2.4 with Google's official multicolour "G" as inline SVG and an `onClick` prop. Built-in microcopy comes from `ui.*` only.
- **Gallery:** sample content inside `src/app/dev/**` may be hard-coded (dev-only, 404 in production); everything else follows "no hard-coded strings". The gallery has a locale switcher and a pseudo-locale toggle (sets or clears `qadam_pseudo`).

### 6.5 PWA
- **Manifest** `src/app/manifest.ts`: docs/03 §11.1 shape, `name`/`short_name` from `brand.name`, the docs/02 §3.4 description, `purpose: 'any'` on the two `any` icons, shortcuts with `/icons/icon-192.png`.
- **`public/sw.js`:** docs/03 §11.3 verbatim; `PRECACHE` adds `/brand/qadam-reps-tile.svg` and `/art/cloud.webp` (docs/02 §3.1). `RegisterSW` (`src/components/pwa/register-sw.tsx`): production only, `updateViaCache: 'none'`.
- **`public/offline.html`:** docs/02 §7.33 (static page) + docs/03 §11.4: inline CSS with the §2.14 hex values and a system font stack, the violet 148 tile (`/brand/qadam-reps-tile.svg` + `/art/cloud.webp` at 96), inline RU / KK / EN copy picked from the `NEXT_LOCALE` cookie, then `navigator.language`, then ru; a soft button per existing `qadam:qr:v1` / `qadam:coupon:v1:<slug>` key; a tap expands a white card with the stored SVG (injected only when the string starts with `<svg`; every other value through `textContent`); «Повторить» reloads. Test ids `offline-title`, `offline-retry`, `offline-show-qr`, `offline-show-coupon`, `offline-card`.
- **`src/components/pwa/offline-storage.ts`:** `qrKey()`, `couponKey(slug)` and `clearOfflineCaches()` (removes every `qadam:` key; P2's sign-out calls it).
- **`InstallProvider` + `InstallPrompt`** (`src/components/pwa/`): docs/02 §5.4.8 + docs/03 §11.5. The provider in the root layout captures `beforeinstallprompt` early; standalone = `matchMedia('(display-mode: standalone)')` or `navigator.standalone`; iOS = iPhone/iPad/iPod user agent, or Macintosh with `maxTouchPoints > 1`; hidden on `/go`, `/scan`, `/me/coupon` and in focused flows; dismissal stored 14 days in `qadam:install:dismissed_at`. Test ids `install-prompt`, `install-action`, `install-ios-sheet`.
- **`OfflineBanner`:** `online`/`offline` events through a shared `useOnline()` hook, also used by forms.

### 6.6 Legal, error and dev pages
- **`/privacy`** (`privacy.policy.*`), sections: who is responsible (the school as data operator, Qadam as the pilot platform) · what we store (docs/01 §8.2 in plain words) · «Кто что видит» table, rows legal name, display name, pseudonym, grade, school, email and phone, marks and comments, confirmed hours, certificates, works in review; columns Гость · Школа · Комиссия (opt-in), derived from docs/01 §8.3 · what we never do (photos of students, ads or trackers, contact by committees, indexing of personal pages) · how long we keep data (docs/01 §8.11) · your controls (docs/01 §8.10) · where data lives (Supabase and Vercel in Frankfurt; the open question of docs/01 §8.13) · contact (the school administration).
- **`/terms`** (`privacy.terms.*`), sections: who Qadam is for · one account per person and keeping sign-in private · rules (own work, no bullying, no other people's personal data, reports) · teacher verification and certificates (code check, revocation) · publication (public only after review; pseudonym by default) · pilot limits (free, no availability promise) · changes (versioned).
- `src/config/legal.ts` exports `PRIVACY_VERSION = '2026-12-15-draft'` (shown as «Редакция: …»; P2 passes it to `complete_onboarding`).
- `not-found.tsx`: `StatusScreen kind="notFound"` in `PublicShell` with `common.home` → `/`. `error.tsx`: `StatusScreen kind="error"` with `reset` on `common.retry`. `global-error.tsx`: its own `<html>`, a trilingual one-line message and a retry button (the only allowed hard-coded copy besides `offline.html`; list it in the Cyrillic allowlist of §9.1).

## 7. Copy (i18n)
- `messages/ru.json` (source), `kk.json`, `en.json` contain every namespace of docs/03 §10.3 (empty objects where P1 adds nothing). `messages/kk.review.md` is a table «key · RU · KK · ⚑» of every KK string P1 adds. RU first, then EN and KK.
- Messages never contain the product name: write `{brand}` and pass `brand.name`.
- **Copied verbatim from the docs:** `ui.*` (all rows of docs/02 §8.9) · `nav.*` and `common.role.*` (docs/01 §11.2) · `portal.headline`, `portal.lead`, `portal.teacherHelper`, `portal.committeeHelper`, `portal.privacy`, `portal.terms`, `auth.google`, `auth.orEmail`, `auth.email`, `auth.getCode` (value per §0.5 item 3), `auth.withPassword`, `auth.password`, `auth.signIn`, `auth.signUp`, `auth.guest`, `auth.forgot`, `auth.installedSignIn` (docs/01 §11.3) · `errors.offline`, `errors.offlineBody`, `errors.load`, `errors.generic`, `errors.noAccess`, `errors.notFound`, `common.retry`, `common.home` (docs/01 §11.12).
- **New keys:**

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `portal.roleLegend` | Кто вы? | Сіз кімсіз? | Who are you? |
| `portal.haveCode` | У меня есть код | Менде код бар | I have a code |
| `portal.soon` (P2 deletes it) | Вход откроется совсем скоро. | Кіру жақында ашылады. ⚑ | Sign-in opens very soon. |
| `auth.noAccount` | Нет аккаунта? | Аккаунтыңыз жоқ па? | No account yet? |
| `auth.errors.generic` | Не получилось войти. Попробуйте ещё раз. | Кіру мүмкін болмады. Қайталап көріңіз. ⚑ | Couldn't sign you in. Try again. |
| `common.showcase` | Витрина | Витрина ⚑ | Showcase |
| `common.verify` | Проверить грамоту | Мадақтаманы тексеру ⚑ | Verify a certificate |
| `common.cabinet` | В кабинет | Кабинетке өту ⚑ | Open my account |
| `common.pilot` | Пилот в BINOM School | BINOM School-дағы пилот ⚑ | Piloting at BINOM School |
| `common.localeIn.ru` · `.kk` · `.en` | Русский · Казахский · Английский | Орысша · Қазақша · Ағылшынша ⚑ | Russian · Kazakh · English |
| `ui.notifications` | Уведомления | Хабарландырулар ⚑ | Notifications |
| `pwa.promptTitle` | Поставь {brand} на главный экран | {brand} қосымшасын басты экранға қой ⚑ | Add {brand} to your home screen |
| `pwa.promptBody` | Откроется как приложение. | Қосымша сияқты ашылады. | It opens like an app. |
| `pwa.installAction` | Установить | Орнату | Install |
| `pwa.howTo` | Как установить | Қалай орнату керек | How to install |
| `pwa.iosStepShare` | Нажми «Поделиться» в панели браузера. | Браузер панеліндегі «Бөлісу» түймесін бас. ⚑ | Tap Share in the browser bar. |
| `pwa.iosStepAdd` | Выбери «На экран „Домой"». | «Басты экран» тармағын таңда. ⚑ | Choose Add to Home Screen. |
| `pwa.iosSignInAgain` | После установки войди ещё раз: приложение не видит вход из Safari. | Орнатқаннан кейін қайта кір: қосымша Safari-дегі кіруді көрмейді. | Sign in again after installing: the app doesn't share Safari's sign-in. |
| `errors.serverTitle` | Что-то пошло не так. | Бірдеңе дұрыс болмады. | Something went wrong. |
| `errors.serverBody` | Мы уже знаем об этом. Повторите попытку через минуту. | Біз бұл туралы білеміз. Бір минуттан кейін қайталаңыз. | We already know about it. Try again in a minute. |
| `errors.notFoundBody` | Возможно, ссылка устарела. | Мүмкін, сілтеменің мерзімі өткен. | The link may be out of date. |

- **`errors.<key>` for every docs/03 §8.13 key:** first-draft copy in «вы», one or two short sentences saying what happened and what to do (docs/02 §8.7), no blame, never revealing whether an account exists, all KK marked ⚑. The phase that shows an error may refine its wording later (one key, one place).
- **Legal copy** (`privacy.policy.*`, `privacy.terms.*`): RU drafted first in plain «вы» language, then EN, then KK (all ⚑), the product name only as `{brand}`; `PROGRESS.md` lists it as awaiting the school's sign-off.

## 8. Security, privacy and performance checklist for this phase
- [ ] **RLS (N8):** every table incl. `analytics_events` (no policies, service role only): tests `001` + `080`; hosted `tables_without_rls = 0`.
- [ ] **Secrets:** the secret key only in `src/lib/supabase/admin.ts` (imports `server-only`), `track.ts` and `scripts/`; nothing secret behind `NEXT_PUBLIC_`; Gmail, DB, Google and access-token secrets never in the repo, chat or logs (the read-back prints `rate_limit_*` only); unit test enforces the boundary.
- [ ] **PII (N6, N9):** analytics stores no names, emails, phones, free text, file names, IPs, tokens, codes or token URLs; HMAC actor keys; guests anonymous. `trackClientEvent` is anonymous by design (whitelist + 1 KB cap); its abuse risk goes to Known gaps.
- [ ] **Indexing (N6):** default `noindex`, three indexable pages, `X-Robots-Tag`, robots and sitemap per docs/03 §18.6, no user data in titles or Open Graph tags, `/me*` and `/coupon/*` headers, docs/03 §18.9 headers everywhere.
- [ ] **Caching:** the service worker never stores `/api`, `/auth`, RSC, non-GET or cross-origin responses (e2e).
- [ ] **Input:** `setLocale` and `trackClientEvent` validate with zod; the tick compares the bearer before any work.
- [ ] **Minors (N9):** no photo upload path; `Avatar` = presets or initials; no names in URLs.
- [ ] **Performance:** WebP total and `stairs.webp` (≤ 80 KB) recorded; `images.unoptimized`; Inter subsets only; portal client islands = auth panel, switcher, analytics beacon; Lighthouse mobile accessibility ≥ 95 on `/` (scores recorded in `PROGRESS.md`); DevTools › Application › Manifest shows the app installable.
- [ ] **Accessibility:** the docs/02 §9 items the kit owns (visible focus, skip link first, landmarks, one `h1`, 44 px, visible labels, live regions, `lang` on language names, reduced motion, no zoom lock).

## 9. Tests and verification

### 9.1 Unit (Vitest, `tests/unit/`)
Setup: `vitest.config.mts` per docs/03 §19.2 with an alias `server-only` → `tests/unit/stubs/empty.ts`; `tests/unit/setup.ts` stubs `matchMedia` and `HTMLDialogElement` `showModal`/`close` when jsdom lacks them; `tests/unit/render.tsx` wraps components in `NextIntlClientProvider` with `ru.json`.
- `art.test.ts`: 70 names + 4 `-off` files, each with a file in `public/art/`; `onViolet`; `assertArtOnViolet` throws in development for `badge` at 28 and `bell` at 40, passes for `bell` at 64; `artSrc('tab-home', true)` = `/art/tab-home-off.webp`; `usesOffFilter('sneaker', true)` is true.
- `nav.test.ts` (`activeNavKey`): student `/home` → home · `/volunteer/1` → volunteer · `/teams/1`, `/hackathons/1` → projects · `/me/settings` → profile · `/notifications`, `/search` → null; teacher `/teacher` → inbox · `/teacher/initiatives/new`, `/teacher/hackathons`, `/hackathons/1` → events · `/teacher/reviews/1` → reviews; school_admin `/teacher/school?view=stats` → profile on `tabbar`, school on `rail`; committee `/committee/students/1` → search · `/verify/QDM-…` → verify; admin `/admin` → overview · `/admin/invites` → schools on `tabbar`, invites on `rail`.
- `locales.test.ts`: `kk-KZ,ru;q=0.9` → kk, `kz` → kk, `en-US` → en, `de` → ru; a valid cookie beats the header.
- `request.test.ts` (mock `next/headers` with cookie `NEXT_LOCALE=ru`, and `next-intl/server` with `getRequestConfig: (fn) => fn`): called with `{ locale: 'kk' }` the config returns locale `kk` and KK `common` strings; called without one, or with an invalid one, it returns `ru`.
- `messages.test.ts`: identical key sets; the RU merge fills a removed KK key; no literal «Qadam» / «Қадам» in any message; `createTranslator` renders `pwa.promptTitle` and `ui.step` from `pseudo()` messages without throwing.
- `plural.test.ts`: the docs/03 §10.3 `hours` patterns through `createTranslator`: RU 1 → «1 час», 2 → «2 часа», 5 → «5 часов», 1.5 → «1,5 часа»; KK and EN one/other.
- `dates.test.ts`: 2026-12-14 10:00 Almaty → RU «14 декабря», KK «14 желтоқсан», EN «14 December», time «10:00» in all three, `formatDateWithYear` EN «14 December 2026».
- `errors.test.ts`: a known message → `errors.<key>`; unknown `42501` → `errors.forbidden`; `PT429` → `errors.rate_limited`; anything else → `errors.generic`; `authError` → `auth.errors.<code>` or `auth.errors.generic`.
- `analytics.test.ts`: unknown event dropped; unknown property stripped; a free-text value fails; `actor_key` deterministic and ≠ the id; platform parsing; grade bands; the once-per-Almaty-day rule of `ActivityPing`.
- `components.test.tsx`: `Button` loading (label kept, `aria-busy`, spinner); `IconButton` renders `aria-label`; `SegmentedControl` radio semantics and arrow keys; `Toggle` `role="switch"` + `aria-checked`; `StepProgress` aria values; `TabBar` marks the active tab with `aria-current`; `LanguageSwitcher` calls `setLocale('kk')` (mocked); `Art` renders `alt=""`; `StatusPill` maps `work_status/needs_revision` to the warning tone and `pencil`.
- `boundaries.test.ts`: `SUPABASE_SECRET_KEY` appears only in the allowed files; no `'use client'` file imports `@/lib/supabase/admin` or a `server-only` module; no Cyrillic in `src/**/*.tsx` outside `src/app/dev/**`, `src/app/global-error.tsx`, `src/i18n/locales.ts`, `src/config/brand.ts`; `toLocaleDateString` absent from `src/`.
- `seo.test.ts`: `manifest()` fields; `robots()` disallow list equals docs/03 §18.6; `sitemap()` returns three URLs.

### 9.2 Database
- `pnpm db:reset && pnpm db:test`: 12 files, 98 assertions.
- `pnpm db:advisors`: expected lints only, compared with docs/03 §7.5 by hand (the command never fails on its own; list pasted into `PROGRESS.md`).
- `pnpm smoke:rls`: «rls-smoke: all checks passed».
- Hosted: §5.5 checks on both projects.

### 9.3 End to end (Playwright, `tests/e2e/`)
Config per docs/03 §19.5 (Mobile Chrome Pixel 7, Mobile Safari iPhone 14, Desktop Chrome 1440 × 900) with `webServer: { command: 'pnpm build && pnpm start', url: 'http://localhost:3000', timeout: 300_000, reuseExistingServer: !process.env.CI, env: { NEXT_PUBLIC_E2E: '1' } }`: the default 60 s timeout also has to cover `next build` and can run out on a cold runner; `env` holds the build-time test flags (P3 and P6 gate their scan hooks on `NEXT_PUBLIC_E2E`; later phases add theirs here, never on Vercel). The config loads `.env.local` into `process.env` when the file exists (`process.loadEnvFile`), so fixtures and the server read the same values. Stop `pnpm dev` before a run, or the reused server lacks `env`. P1 specs need no database. Selectors: `data-testid` or role + accessible name only.
- `portal.spec.ts`: headline, lead, segment and panel present; teacher and committee helper lines; committee «У меня есть код» → `/signup?role=committee`; sign-up href follows the segment; guest link `/explore`; password toggle; Google submit shows `portal.soon`; exactly one visible `[data-variant="ink"]`; no sideways scroll at 360.
- `i18n.spec.ts`: inline switcher (390) and compact switcher (768) switch to kk and en; `html[lang]`, headline text, unchanged URL, cookie, persistence after reload; a fresh context with locale `kk-KZ` renders KK; the «Қазақша» option carries `lang="kk"`.
- `pwa.spec.ts` (Chromium only): the manifest JSON matches P1-S7; wait for `navigator.serviceWorker.controller`; `caches.match('/offline.html')` hits; `context.setOffline(true)` then navigating to `/explore` returns the offline page (`response.fromServiceWorker()` true, `offline-title` visible); with `localStorage['qadam:qr:v1']` holding `{ qr_svg: '<svg …>' }`, `offline-show-qr` appears and expands an SVG; cache entries contain no `/api/`, `/auth/` or `_rsc` URLs.
- `install.spec.ts`: Pixel: dispatch a synthetic `beforeinstallprompt` on `/dev/ui` → `install-action` visible; iPhone: `install-prompt` shows «Как установить» → `install-ios-sheet` with both steps.
- `seo.spec.ts` (`request` API): `X-Robots-Tag` absent on `/`, `/privacy`, `/terms`, present on `/explore` and `/dev/ui`; `request.get('/me/qr', { maxRedirects: 0 })` answers 307 with a `location` ending in `/login?next=%2Fme%2Fqr`, `Referrer-Policy: no-referrer` and a `Cache-Control` containing `private` and `no-store` (a followed redirect would test `/login` instead); `/coupon/x` (public, no redirect) carries the same two headers; `/sw.js` has the no-cache header; `robots.txt` and `sitemap.xml` bodies; meta robots `index` on `/`, `noindex` on a 404.
- `shells.spec.ts`: for each role at 390 the four tabs, the active tab per a sample path, `tab-label` text from `nav.*`; at 768 and 1440 the rail with its extras; `variant=focused` shows no tab bar; every visible interactive element is ≥ 44 × 44 or has a 44 px `::before`.
- `overflow.spec.ts`: at 320, 390, 768, 1440 on `/`, `/dev/ui` and each `/dev/ui/shells` role, in real KK (hard failures) and with `qadam_pseudo=1` (results recorded in `PROGRESS.md`): `scrollWidth ≤ innerWidth`; buttons, pills and segments have `scrollWidth ≤ clientWidth`; `tab-label` stays one line.
- `screens.spec.ts` (`@screens`, run on demand): writes `docs/screens/P1/` — `portal-390-ru.png`, `portal-390-kk.png`, `portal-390-en.png`, `portal-768-ru.png`, `portal-1440-ru.png`, `shell-student-390.png`, `shell-teacher-1440.png`, `shell-school-admin-1440.png`, `shell-committee-390.png`, `shell-admin-1440.png`, `gallery-1440.png`, `art-sheet.png`, `type-kk-glyphs.png`, `offline-390.png`, `install-ios-390.png`, `privacy-390.png`.

### 9.4 Manual QA script
Guest on phones (the preview URL; Android Chrome and iPhone Safari):
1. Open `/`: violet hero with stairs, one black Google button, segment on «Ученик», no sideways scroll.
2. Tap «Учитель», then «Комиссия»: the helper line and the «Зарегистрироваться» target change; reload: the last segment stays.
3. Switch to «Қазақша», reload, switch to «English»: whole page, URL `/` unchanged.
4. «Войти с паролем»: password field with show/hide; tap Google: toast «Вход откроется совсем скоро.».
5. Android: install from the browser menu; open from the home screen: standalone, white status bar, violet splash; the portal shows the "sign in again in the app" notice.
6. iPhone: `/dev/ui` › InstallPrompt › «Как установить»: the sheet with both steps.
7. Airplane mode, open an unvisited page: the offline page in the chosen language; «Повторить» works once back online.
8. `/privacy` and `/terms` in all three languages; the «Кто что видит» table is readable at 390.
Desktop (Chrome):
9. 768 and 1440 on `/`: top bar, hero card, then Split with supports; Tab moves focus visibly from the skip link through the form; the focus ring is never hidden.
10. `/dev/ui`: every section, focus states, disabled and loading; Sheet ↔ Dialog switch at 768; the toast position; pseudo-locale on.
Role shells (student, teacher, school_admin, committee, admin; real sign-in arrives in P2):
11. `/dev/ui/shells?role=<role>&path=<tab href>` at 390, 768, 1440 for each role and each tab: the right tab lights up, rail extras appear for school_admin and admin, «Профиль» sits at the rail bottom.
Owner / admin (operations):
12. Production after the merge: `/` loads on `https://<project>.vercel.app`; `curl -I` on `/`, `/privacy`, `/explore`, `/me/qr`, `/coupon/x` shows the §5.6 item 5 headers; the response's `x-vercel-id` or the deployment's Functions tab shows `fra1`; `/api/cron/tick` → 401 without the bearer; `/dev/ui` → 404.
13. Supabase (both projects): 15 migrations, the hosted check row, advisors, `rate_limit_*` read-back, JWKS EC key, the Gmail test email; staging has demo users; prod has only the admin.
14. After visiting the staging preview's portal: a `portal_viewed` row exists in `analytics_events` (SQL editor) with no identifier.
15. GitHub: both CI jobs green on the PR.

### 9.5 CI and commands
`.github/workflows/ci.yml`, outline only (write real steps and verify each action's current version):
```yaml
on: { pull_request: {}, push: { branches: [main] }, workflow_dispatch: {} }
jobs:
  app:      # Node 24 + pnpm (version from packageManager); placeholder NEXT_PUBLIC_* env for the build
    steps: [checkout, pnpm/action-setup, setup-node 24 (pnpm cache), pnpm install --frozen-lockfile,
            pnpm lint, pnpm typecheck, pnpm test, pnpm i18n:check, pnpm build]
  db:       # Docker on ubuntu-latest; also the fallback stack of §5.2 step 5
    steps: [checkout, pnpm/action-setup, setup-node 24 (pnpm cache), supabase/setup-cli (version 3.6.0),
            supabase start (exclude studio, imgproxy, edge-runtime, logflare, vector if the CLI accepts it),
            supabase db reset, supabase test db, supabase db advisors --level info --fail-on error (prints the list),
            write .env.local from `supabase status -o env` (API URL, publishable, secret keys) + SEED_PASSWORD,
            pnpm install --frozen-lockfile, pnpm smoke:rls, pnpm db:types (upload as artifact)]
  e2e:      # only on workflow_dispatch; from P2 on every spec needs the seeded local stack (docs/03 §19.7)
    steps: [checkout, pnpm/action-setup, setup-node 24 (pnpm cache), supabase/setup-cli (version 3.6.0),
            supabase start (same excludes as db), supabase db reset, write .env.local with every key of §5.2 step 2
            (values from `supabase status -o env`, placeholder ANALYTICS_SECRET and CRON_SECRET), pnpm install
            --frozen-lockfile, pnpm exec playwright install --with-deps, pnpm test:e2e, upload playwright-report]
```
Commands that must pass locally before the PR: `pnpm lint && pnpm typecheck && pnpm test && pnpm i18n:check && pnpm build`, `pnpm db:reset && pnpm db:test`, `pnpm db:advisors` (compared by hand), `pnpm smoke:rls`, `pnpm test:e2e`.

## 10. Definition of done
- [ ] P1-S1…P1-S10 acceptance criteria pass, except the three hand-offs named in §11 (signed-in redirect on `/`, `InstallPrompt` on `/me`, mounting `ActivityPing`).
- [ ] **G1, N1:** 390 / 768 / 1440 without sideways scroll and with 44 px targets (`shells.spec.ts`, `overflow.spec.ts`, `portal.spec.ts` green).
- [ ] **G4:** Vercel Hobby, Supabase Free, Gmail, GitHub free; no card on file; listed in `PROGRESS.md`.
- [ ] **U1:** installable (DevTools shows no manifest errors), `pwa.spec.ts` and `install.spec.ts` green, installed on one real Android phone and the iOS sheet checked on a real iPhone.
- [ ] **U2:** `globals.css` and `tokens.ts` verbatim; every P1 row of docs/02 §5.0.1 built and shown in `/dev/ui`; the owner reviewed the gallery.
- [ ] **U3:** `Logo`/`Mark` from the brand geometry, brand icons in place, the `brand.name` rename test green.
- [ ] **N2:** switcher in the portal hero, the public top bar, the app header and the rail; `pnpm i18n:check` green; every namespace present; `kk.review.md` complete.
- [ ] **N3:** the portal has one ink action and works at 360 px; Lighthouse mobile accessibility ≥ 95 on `/` (scores recorded in `PROGRESS.md`); DevTools › Application › Manifest still shows the app installable.
- [ ] **N8:** test `001` green with `analytics_events`; hosted `tables_without_rls = 0` on both projects.
- [ ] **S1:** Next 16.5.1 + Tailwind 4.3.5 pinned exactly, deployed on Vercel Hobby (preview on staging; production follows the owner's merge, checked in §9.4 step 12 and recorded under P1 by P2).
- [ ] **S2:** local stack + `qadam-staging` + `qadam-prod` in Frankfurt with 15/15 migrations; `src/lib/supabase/types.ts` generated and committed.
- [ ] **Staging push (STOP B):** after the owner's go, `pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF` with `.env.staging.local` (`--dry-run` shown to the owner, then `--yes`); `migration list --remote=…` shows 15; no `supabase link` used; the PR preview checked at 390 × 844.
- [ ] **Production push before the merge (STOP C):** the same with `.env.prod.local` after the owner's second go, then `seed-hosted --target=prod`; only then the owner merges.
- [ ] **D1:** STOP A ticked; the Day-1 mock-up set saved in `docs/screens/P1/`; `PROGRESS.md` created.
- [ ] **FLOW1 (UI)** portal per P1-S4; **N6** baseline verified with `curl -I` on the PR preview (`X-Robots-Tag` on `/explore`, none on `/`, `/privacy`, `/terms`); the production re-check is §9.4 step 12 after the merge, recorded under P1 by P2; **G3** `portal_viewed` rows on staging and Δ1 live; **N4** five buckets verified locally and on both projects.
- [ ] Database: 98/98 assertions, expected advisor lints only, smoke passed (local or CI), platform fixes logged.
- [ ] Commands of §9.5 green; both CI jobs green on the PR.
- [ ] `PROGRESS.md` › P1: what was built; decisions (§0.5, platform fixes, deviations: `/dev` public prefix, `StatusPill` labels, Prettier added, error copy drafts); known gaps (legal text awaits the school, anonymous analytics endpoint, links to later-phase routes 404); how to demo (§2); measurements (WebP total and `stairs.webp`, Lighthouse scores, `rate_limit_*` read-back, hosted check rows, advisors lists, versions of Node, pnpm, CLI, every [UNVERIFIED] item resolved); the §11 hand-off copied.
- [ ] The screenshots of §9.3 `screens.spec.ts` are in `docs/screens/P1/`.
- [ ] No secret in git history (`git log -p` holds no `sb_secret_` value other than the `.env.example` placeholder; `git ls-files` lists no `.env*.local` file and nothing under `.secrets/`).

## 11. Hand-off to P2
P2 can rely on:
- `PublicShell`, `FocusedShell`, `AppShell({ role, profile })`, the five layouts and the whole P1 kit (`/dev/ui` shows usage); `src/config/nav.ts` for all roles; `GoogleButton` (UI); `auth-panel.tsx` with `onGoogle`, `onEmailCode`, `onPassword` props.
- next-intl without routing, `setLocale` (already writes `profiles.locale` for signed-in users), the RU fallback, `src/lib/dates.ts`, `pnpm i18n:check` with `scripts/i18n-dynamic.json`.
- Supabase clients, `src/proxy.ts` (signed-out visitors of app routes go to `/login?next=…`), `src/lib/errors.ts` + `error-keys.ts` with copy for every docs/03 §8.13 key, `src/lib/site-url.ts`, generated types, `PRIVACY_VERSION`, `clearOfflineCaches()`.
- Database v1 + Δ1 on the local stack, `qadam-staging` (demo accounts from `seed-hosted --demo`, passwords in the git-ignored `.secrets/staging-passwords.txt`) and `qadam-prod` (admin + BINOM join code); Auth URL configuration, Email + confirmation, Gmail SMTP and rate limits set; Google provider configured by the owner (STOP A).
- CI with app and database jobs and the e2e job (`workflow_dispatch`, its own seeded local stack); `playwright.config.ts` with `webServer.env` for build-time test flags and `.env.local` loading; `pnpm db:advisors`; the Vercel project with Preview → staging and Production → prod.

P2 must pick up:
1. Wire the portal: replace the three `portal.soon` handlers with `startGoogle` and the email flows, delete `portal.soon`, add the signed-in redirect to `roleHome` (US-FND-04 AC 2), reuse the standalone `auth.installedSignIn` notice on `/login`.
2. Create the `(auth)` and `(app)` route groups with `getViewer`/guards; render `AppShell` with `viewer.role` and the profile; mount `ActivityPing` in the `(app)` layout for onboarded viewers (US-FND-07 AC 1).
3. Place `InstallPrompt` on `/me` with the docs/01 `pwa.install` row (US-FND-01 AC 1, Profile part).
4. Copy `profiles.locale` into `NEXT_LOCALE` at sign-in and onboarding when the cookie is missing (docs/03 §10.1); call `clearOfflineCaches()` on sign-out.
5. Write Δ2 as `20261216000100_membership_consent.sql` (the next migration after `20261215001500_analytics_events.sql`) with its pgTAP file; keep `pnpm db:test` green.
6. Email templates, OTP length and expiry, minimum password length (docs/03 §4.4 "P2" rows); test Google sign-in on a real iPhone, including the installed app.
7. Build `CodeField` and minimal `StatTile` and `DataTable` (P1 left them; P5 extends the last two).

Later phases: P3 makes `zxing-wasm` resolvable from the root for `scripts/copy-zxing-wasm.mjs` (pnpm keeps transitive packages out of the root `node_modules`); P5 alone adds the portal counter strip (≥ 1200 px, docs/02 §7.1) through `stats()`; P7 adds the tick tasks, the 15-minute Schedule and the axe audit.
