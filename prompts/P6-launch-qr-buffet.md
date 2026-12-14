# P6 · Launch module: QR coupons and the volunteer scanner

> This phase builds the launch-day pilot of spec §5: a shared QR on the projector opens a one-form, Google-only registration; every confirmed student account automatically gets exactly one single-use buffet coupon (static QR + typed backup code, readable offline); five pre-assigned student coordinators redeem coupons with a built-in web scanner that shows a full-screen green «Купон действителен — выдать позицию» exactly once and a red «Уже использован» with the time on every repeat. It also ships the admin tools that run the day (campaign setup, test mode, probe coupon, live counters, help-desk search, CSV export), the presenter screen, the load-test kit with pass criteria and the rehearsal kit. The launch is the MVP's public moment: if it fails in front of the school, nothing else matters.
> **Depends on:** P5 merged, or at minimum P1 + P2 (phase map: P6 needs only those; §1 says what to build when P3–P5 are missing). **Unlocks:** P7. **Time box:** ~10 focused hours (TZ day 5).
> **Delivers requirements:** L1, L2 (web channel), L3, L4, L5, L6, ROLE5 (campaign scanner), D5. **Prepares:** D7 (load test + rehearsal kit). **Touches:** F1.1, F5.3, G3, N6, N8, N9, S3, U1.

## 0. Ground rules for the agent

- **Read first:** `AGENTS.md` and `PROGRESS.md` (what P1–P5 actually built, their decisions and their hand-offs to P6; item 6). Read this prompt completely first (in parts). Then read each cited doc section or SQL file of items 1–5 when the step that needs it starts; after a context compaction, re-open them (and this prompt's section for that step) instead of working from memory.
  1. `docs/04-launch-runbook.md` §0, §1.5–§1.6, §3, §4, §5 (all), §6.1 (the "Build" rows), §8, §9.3–§9.5, §12. docs/04 owns the launch behaviour, the launch copy and the launch SQL bodies.
  2. `docs/03-architecture.md` §0.3 (R1–R5, R10, R16–R18, R20, R22, R24, R27), §1.3, §3.3, §3.6–§3.10, §4.2, §5.2, §5.3, §5.10, §5.12–§5.15, §6.7 **Δ6**, §7.4–§7.7, §8.8, §8.12–§8.13, §11.3–§11.4, §12.4, §16.1–§16.2, §17, §18.6–§18.9, §19.3–§19.6, §20.3, §21.3.
  3. `docs/02-design-system.md` §2.3, §4.10, §5.4.1–§5.4.6, §5.5.3, §5.5.12, §5.6.18, §5.7.7–§5.7.10, §6.12, §7.24–§7.29, §8.4, §8.6.
  4. `docs/01-product-blueprint.md` §3.3 (block L), §4.2.1, §4.7, §6.16 (US-LCH-01–14), §7.13, §12.2 (events 23, 24).
  5. The tested SQL you build on: `supabase/migrations/20261215001000_rpc_certificates_coupons.sql` (every coupon function), `…000300_tables.sql` (`campaigns`, `coupons`, `coupon_scans`, `coordinator_grants`, `private.coupon_claim_keys`), `…000400_helpers.sql` (`private.coordinated_campaign_ids`, `is_admin`, `is_school_admin_of`), `…000500_triggers.sql` (`private.try_issue_signup_coupon`, status transitions), `…000600_rls.sql` §11, `…000700_rpc_identity.sql` (`complete_onboarding`, `grant_coordinator`, `revoke_coordinator`), `…001300_api_surface.sql`, `…001400_retention.sql`, P1's Δ1 file and P2's Δ2 file; tests `001`, `040`, `045`; the launch block at the end of `supabase/seed.sql`; `scripts/rls-smoke.ts`.
  6. `PROGRESS.md` › P6: when the phase starts, add `## P6 · Launch module` with the §10 checklist (unticked) and every item P1–P5 handed to P6; tick each item, with its decisions, in the commit that completes it. A new session resumes from the first unticked item of `PROGRESS.md` › P6 (AGENTS.md › Progress log).
- Verify library APIs against current docs (Context7 or official docs) before writing code; versions are pinned in docs/03 §2. Verify at least: `@supabase/ssr` cookie handling and `signInWithOAuth` options; supabase-js `rpc(...).abortSignal()`; Next 16 `cookies()` and `headers()` in Server Actions and Route Handlers, `redirect`, `useActionState`, the route `viewport` export; next-intl `getTranslations({ locale, namespace })` and `createTranslator`; `qrcode@1.5.4` `toString`; `barcode-detector@3.2.6` ponyfill and `prepareZXingModule`; the Screen Wake Lock API; zod 4 (`z.coerce`, `z.literal`); k6 2.4 `exec.scenario.iterationInTest`; `auth.admin.createUser`; `pnpm exec supabase db push --help` (`--remote`, `--dry-run`, `--yes`, `--include-all`). Do not upgrade majors.
- Work on a branch `p6-<slug>` (e.g. `p6-launch`) with a pull request (AGENTS.md › Release), in small, reviewable commits with conventional messages citing IDs (`feat(launch): exactly-once redeem RPC [L4][L5]`); run `pnpm lint && pnpm typecheck && pnpm test` before each commit and `pnpm db:reset && pnpm db:test` after SQL changes. Call the Supabase CLI as `pnpm exec supabase …` or a pnpm script (`pnpm db:advisors`), never as a global binary.
- Never commit secrets; read env from `.env.local` (template `.env.example`); hosted scripts read the owner's `.env.staging.local` / `.env.prod.local` (P1). `SUPABASE_SECRET_KEY` appears only in `src/lib/supabase/admin.ts` and `scripts/` (here: `scripts/launch/*`). `tests/load/.out/` holds access tokens: add it to `.gitignore` in your first commit.
- **STOP and ask the owner when:** before any write to a hosted Supabase project: the Δ6 push to qadam-staging, then to qadam-prod (the Release items of §10; AGENTS.md › Release), and every hosted run of `seed-load.ts` or `cleanup-load.ts` (§5.10); you need staging credentials (`.env.staging.local`); `k6` v2.4.0 is not installed (the npm package `k6` is a placeholder; ask the owner to `brew install k6`); a load script would touch production (P6 never runs one there: the T−1 day smoke of docs/04 §8.6 is P7's, with the owner's explicit go); Supabase Auth rate limits must change on a hosted project (owner task, docs/04 §3.4); docs contradict each other in a way not listed below.
- Mobile-first: check every phone screen at 390×844 first, then 768 and 1440. The presenter screen is checked at 1280×720 and 1920×1080.
- Follow docs/02 exactly (tokens, components, Split rule, 3D art from `public/art/*.webp`, decorative art `alt=""`). No new colours, fonts or radii; the semantic solids (success `#0A7A6E`, danger `#CC1F45`, warning `#A35200`) appear only on `ScanResult`.
- **Launch invariants (break one and the launch fails):** a GET never claims or redeems (`/go`, `/coupon/[token]`, prefetches, link previews); the scanner never shows an optimistic green and never queues offline; never remove the exception handler in `private.try_issue_signup_coupon`; every permission test in SQL is null-safe (`private.is_admin()`, `private.is_school_admin_of()`, `coalesce(…, false)`; docs/03 §7.6); every new function is revoked from `public`/`anon` and granted explicitly; every client query on `campaigns` selects explicit columns (Δ6 turns the select grants into column lists, so `select('*')` fails with `42501`).
- **Doc discrepancies already resolved here (do not stop for these):**
  1. Back-ported, no action: `completePendingLaunchProfile(supabase, next)` takes `next`, so a cookie whose `slug` differs from `next` is dropped (docs/04 §3.8; docs/03 §5.3 now agrees).
  2. Back-ported, no action: docs/04 §5.7 ships `v_mine := coalesce(v_coupon.redeemed_by = v_uid, false);`. Keep it: without it a scan of a coupon whose redeeming coordinator was deleted breaks the `self_repeat boolean not null` insert with `23502`.
  3. Back-ported, no action: docs/04 §4.9 no longer defines `launch.home.scannerCta` / `launch.home.couponCta`; the Home pill uses `home.cta.scanner` / `home.cta.coupon` (docs/01 §11.5).
  4. docs/02 §7.24–§7.25 word a few launch strings differently (the FAQ line, the «Подтверди почту» state). docs/04 §4 wins: docs/02 §7.25 and docs/01 §11.10 defer to it.
  5. Back-ported, no action: docs/04 §5.14 lists `tests/e2e/launch.spec.ts` under P6 (a Playwright path per phase, AGENTS.md); P7 re-runs and extends it.
  6. Back-ported, no action: docs/04 §5.13 now says a test-mode probe at the cap raises `out_of_stock` (`campaigns_stock_ck`).
  7. The task name "QrScanner" is `ScannerView` + `useQrScanner` (docs/02 §5.7.9, docs/03 §17). Use the canonical names.
  8. docs/03 §19.5 says the e2e scan hook is "compiled out of production builds", but Playwright runs `pnpm build && pnpm start`: gate the hook on `NEXT_PUBLIC_E2E === '1'`, set only by the Playwright build, never on Vercel. If P3 has not added it yet, put `NEXT_PUBLIC_E2E: '1'` in the `env` of P1's `webServer` (`command: 'pnpm build && pnpm start'`, `reuseExistingServer: !process.env.CI`) and add the variable to `.env.example`, commented "test builds only, never on Vercel"; stop any running `pnpm dev`/`pnpm start` before `pnpm test:e2e`, or the reused server has no hook.
  9. The tested `void_coupon` accepts a null reason; docs/04 §4.10 and US-LCH-09 require one: the P6 body requires ≥ 3 characters (`reason_required`).
  10. docs/03 §5.13 makes the `(admin)` layout `requireRole('admin', 'school_admin')` with per-page `requireRole('admin')`, which redirects; P2 settled this as C7 (a wrong role sees `NoAccessScreen` in its own shell) and built the layout that way. Keep P2's `(admin)` layout and its `isAdmin` page checks; only the three campaign pages add the school_admin branch (§6, Guard).
  11. `/scan` without parameters: docs/03 §5.13 and docs/04 §4.7 show the no-permission state to everyone without a campaign grant, while P3 redirects attendance-only coordinators from there. Coupon mode for a live campaign-scope grant (or `admin` while a campaign is live, in test or live mode), with a secondary link to attendance when P3's `getLiveScanTargets(viewer)` is non-empty; else P3's redirect or picker; else the no-grant state (§6). `ScannerView` takes P3's `labels` prop, which docs/02 §5.7.9 omits.
  12. docs/03 §8.8 and docs/04 §5.8 limit `email_domain_allowed` to the email-code sign-up (docs/03 §5.4's `/signup` mode); P2 (C10) creates accounts from `sendEmailCode` on `/`, `/login` and `/signup` and from `signUpWithPassword`: the check runs first in both actions on all three screens (§5.5).
  13. docs/03 §4.2 says projected QR codes always use `NEXT_PUBLIC_SITE_URL`, never a preview URL, but previews have no `NEXT_PUBLIC_SITE_URL` (P1) and the phone QA runs on the preview (§9): the presenter QR and the `?print=1` poster use `getSiteUrl()`, which returns the canonical `NEXT_PUBLIC_SITE_URL` in production and the preview's own branch URL on a preview. Print posters from production only.
  14. docs/03 §5.3 and docs/04 §3.8 build the OAuth `redirectTo` from `getSiteUrl()`; the PKCE verifier cookie is host-only and a preview has several hosts, so `startLaunchGoogle` (like P2's `startGoogle`) builds it from the request's own origin (§5.8). `getSiteUrl()` stays for QR codes, emails, Telegram links and the presenter screen.
  15. docs/03 §5.3 and docs/04 §3.6 map "started in another browser" to `flow_state_not_found` / `bad_code_verifier` only; a browser without the verifier cookie gets `pkce_code_verifier_not_found`: the callback checks the four codes of §5.8.
  16. docs/04 §8.3 hard-codes LT-1's counts (300 / 130 / 30) in `redeem.js` and `assert.sql`, but §8.6 runs the same scripts for the production smoke (30 tokens, a herd of 5): both read their expected counts from `tests/load/.out/meta.json`, and `seed-load.ts` gets a `smoke` mode and explicit target guards (§5.10).
  17. docs/04 §4.10 words the admin campaign strings «Новая акция», «Остановить акцию», «Возобновить акцию»; the admin view calls launch campaigns «Кампании» · «Науқандар» · "Campaigns" (docs/01 §11.2 `nav.campaigns`, docs/02 §6.3), and «акция» means a volunteer initiative: admin strings say «кампания» (§7 item 1). Student and coordinator strings keep the docs/04 wording.
- **Suggested commit sequence:** (1) Δ6 migration + pgTAP + seed + smoke; (2) pure modules + Vitest; (3) `/go` + actions + callback verification; (4) `/me/coupon` + `/coupon/[token]`; (5) scanner (`ScannerView`, `ScanResult`, `/scan`); (6) admin list, campaign page, presenter screen, CSV export; (7) load-test kit + rehearsal kit; (8) Playwright, manual QA, screenshots, `PROGRESS.md`.

## 1. Where we are

**From P1 (certain):** Next 16 scaffold; design tokens incl. the semantic set; UI primitives in `src/components/ui/` (`Button`, `TextField`, `Checkbox`, `NumberTile`, `Sheet`, `Dialog`, `ConfirmSheet`, `Notice`, `Tag`, `StatusPill`, `Toast`, `Spinner`, `Skeleton`, `EmptyState`, `StatusScreen`, `ListRow`, `ProgressBar`, `SummaryCard`, `HeroBlock`, `Art`, `Logo`, `IconButton`; check which exist; `LiveCounter` is P6's to build per docs/02 §5.6.18); shells (`PublicShell`/`PublicTopBar`, `FocusedShell`, `AppShell`, `TabBar`, `Rail`, `LanguageSwitcher`); i18n without URL prefixes; Supabase clients (`src/lib/supabase/{server,client,admin}.ts`), `src/proxy.ts` with `/go` and `/coupon` public; schema v1 (the 14 tested migrations) + Δ1 applied; PWA manifest with the «Сканер» shortcut, `public/sw.js` caching `/vendor/` cache-first, `public/offline.html` that injects a saved coupon from `localStorage` keys `qadam:coupon:v1:*`; `X-Robots-Tag`, `Referrer-Policy` and `Cache-Control` headers for `/go`, `/coupon/*`, `/me/*` (docs/03 §18.9); `robots.ts` disallowing `/scan`, `/me`, `/admin`; `src/lib/site-url.ts` (`getSiteUrl()`), `src/lib/errors.ts` (`dbError`, `ActionResult`), `src/lib/dates.ts` (server-only formatters), analytics `src/features/analytics/` (`EVENTS` with all 27 docs/01 §12.2 events, server-only `track()`, `trackClientEvent` limited to `CLIENT_EVENTS`), `scripts/copy-zxing-wasm.mjs` (a no-op until `zxing-wasm` resolves from the root). The seed has campaign `launch` (live, 300 coupons; after Δ6 it is in `mode = 'test'`), 5 campaign grants (`timur`, `vol2`–`vol5`; `timur` also holds a school-scope grant), coupons for `aru` (active), `dana` (redeemed + an `already_used` repeat) and `s1` (void).

**From P2 (certain; verify each against docs/04 §5.14 and fix gaps):** Google sign-in (`startGoogle`), email code and email + password on `/`, `/login` and `/signup` (never on `/go`), `/auth/callback` with the launch error branch (`?auth_error=other_browser|google`) and `completePendingLaunchProfile(supabase, next)` in `src/features/launch/complete-profile.ts` (with `LAUNCH_COOKIE`, `LaunchCookie`, `encodeLaunchCookie`, `decodeLaunchCookie`), which reads the `qadam_launch` cookie and calls `complete_onboarding(…, p_campaign_slug, p_school_id)`; first-party in-app detection `src/features/launch/inapp.ts` (`inAppStatus(ua)` → `{ inApp, blocksGoogle, os, app }`, `chromeIntentUrl`) and `InAppSheet` (`src/features/auth/components`); `formatGrade(grade, locale)` (`src/lib/grade.ts`, key `common.gradeLabel`); `PRIVACY_VERSION` (`src/config/legal.ts`); `clearOfflineCaches()` (removes `qadam:*` from local and session storage, keeps `qadam-pref:*`; `/login` keeps `qadam:go:*`); `getViewer()` with `liveGrants`, `requireViewer`, `requireRole`, `roleHome`, `safeNext`; Δ2 (which dropped and recreated `complete_onboarding` with three extra defaulted parameters: named-argument calls keep working); the `(admin)` layout (admits `admin` and `school_admin`; any other role gets `NoAccessScreen reason="wrongRole"` in its own shell, P2 C7) and the `/admin` home, `/admin/schools`, `/admin/invites`, each with an `isAdmin` check that renders `NoAccessScreen`; minimal `CodeField`, `StatTile` and `DataTable`; the coordinator-grant UI in `/teacher/school?view=coordinators`.

**From P3–P5 (check `PROGRESS.md`; build what is missing, reuse what exists):**

| Piece | Owner | If it exists | If it is missing |
|---|---|---|---|
| `qrcode@1.5.4`, `@types/qrcode@1.5.6`, `src/lib/qr.ts` (`renderQrSvg`, `renderQrPng`) | P3 | reuse | add per docs/03 §17.2 at the pinned versions |
| `barcode-detector@3.2.6` with `zxing-wasm` resolvable from the root (P1's postinstall copies the WASM only then; pin `zxing-wasm@3.1.9` as a direct dependency if needed), `src/components/qr/use-qr-scanner.ts`, `parse-scan-payload.ts`, `ScannerView` (attendance mode, `labels` prop), the e2e hook `window.__qadamScan` | P3 | add `mode="coupon"` (full screen) to the existing component and pass every coupon string through its `labels` prop (`launch.scan.*`); keep attendance untouched | build per docs/03 §17.3–§17.5 and docs/02 §5.7.9 with the props contract for both modes, including P3's `labels` object (strings come from the caller; docs/02 omits it) and the `mode` switch, so that P3 adds attendance mode without editing coupon code; implement only coupon mode and leave attendance to P3 |
| `QRCard`, `usePolling` (`src/lib/polling.ts`) | P3 | reuse | build per docs/02 §5.7.7 and docs/03 §12.4 |
| `StatTile`, `DataTable` | P2 (minimal), P5 (extended) | reuse; extend only what the campaign page needs | build per docs/02 §5.6.3, §5.7.15 |
| `/scan` route | P3 (`?initiative=` attendance mode; the no-parameter redirect or picker for attendance-only coordinators) | add coupon mode for viewers with a live campaign-scope grant or `admin` (§6); keep P3's no-parameter branch for everyone else (attendance targets today → `redirect('/scan?initiative=<id>')` or P3's picker) | create it with coupon mode; leave the `?initiative=` branch as a no-permission state for P3 |
| Home pill: `pickHomePill` (`src/features/profile/home-pill.ts`) with rule 1 «Открыть сканер» (art `pegboard`), the Profile «Сканер» row, `FinishProfileCard` | P2 | add **rule 2** (docs/01 §4.2.1: an active coupon of a live campaign before `redeem_ends_at` → «Открыть купон» → `/me/coupon?c=<slug>`, art `gift`) by extending the pill's input, as P2's hand-off asks; rule 1 also holds for a live campaign-scope grant of a live campaign, next to P3's attendance targets (P3 §11). Link precedence: when rule 1 holds through both a campaign grant and attendance targets today, keep P3's link rule (exactly one attendance target → `/scan?initiative=<id>`, otherwise `/scan`, where coupon mode and its secondary attendance link take over); a campaign grant alone links `/scan`. Add a `pickHomePill` unit case for `timur` (seed: live grant on `launch` plus an attendance grant on I6) so P3's Playwright path A2 stays green | add all of it (keys in §7) |
| `src/lib/csv.ts` (`toCsv`) | P5 | reuse | add per docs/03 §16.2 |
| `/teacher/school?view=campaigns` | P6 (P2's hub leaves this chip to P6) | verify | add the chip «Кампании» · «Науқандар» · "Campaigns" (docs/02 §7.34) and a list of the school's campaigns linking to `/admin/campaigns/[slug]` |
| `DateTimeField`, `CodeField`, `SearchField`, `Toggle`, `PartnerSeals` | P2–P5 | reuse; add `mask="coupon"` to `CodeField` if absent | build per docs/02 §5 |

**What P6 adds:** the Δ6 migration; `/go/[slug]`, `/me/coupon`, `/coupon/[token]`, `/scan` (coupon mode), `/admin/campaigns`, `/admin/campaigns/[slug]`, `/admin/campaigns/[slug]/screen`, `/api/export/campaigns/[slug]`; `CouponCard`, `ScanResult`, `LiveCounter`, coupon-mode `ScannerView`; `src/features/launch/*`; the load-test kit; the rehearsal kit.

**Migration order note:** keep the canonical file name `20261219000100_launch_p6.sql` even if P3–P5 have not run. Their later files (`20261217…`, `20261218…`) then sort before an already-pushed Δ6; each of those phases pushes them per AGENTS.md › Release with `--include-all` added: `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --include-all --dry-run`, then `--yes`, then `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF`, and the same with `.env.prod.local` (check the flags with `pnpm exec supabase db push --help`). Write this into the `PROGRESS.md` hand-off.

## 2. Outcome

A human can, at the end of this phase:
1. As `admin` on `/admin/campaigns`, create campaign `binom` («Новая кампания»: test mode, draft), fill item, place, windows and stock, link the coordinators' initiative, start it, grant 5 + 1 coordinators.
2. Project `/admin/campaigns/binom/screen`: a giant QR to `/go/binom`, the URL, three live counters, the «Тестовый режим» pill; press F, Q, C.
3. Scan the QR with a phone camera in Safari or Chrome (steps 2–5 on the pull request's preview against qadam-staging; §9 "Where to run"): fill first name, last name, grade, consent → «Продолжить с Google» → account chooser → land on `/me/coupon` with the QR, the backup code «7K2F-9QX3» and «Айгерим · 9 класс». Open the same link inside Instagram or Telegram and get the open-in-browser sheet instead of the form.
4. As a coordinator on another phone, open `/scan`, allow the camera, scan the coupon → full-screen green; scan it again from a second coordinator → red with the time and the scanner's name; the first coordinator rescans within 60 s → green «Уже выдано тобой в 12:40». The student's card flips to «Купон использован» within 4 s.
5. Turn on airplane mode on the scanner phone → «Нет сети — сканер на паузе»; type the backup code with an O instead of a 0 → green; scan the buffet's payment QR sticker → red «Код не найден» without a network call.
6. On the admin page: create a probe coupon (first scan green, the rest red), find a coupon by name, void it with a reason, export the CSV, download the stats JSON; «Перевести в боевой режим» deletes test data and zeroes the counters.
7. Run `pnpm exec tsx --env-file=.env.local scripts/launch/seed-load.ts redeem`, then `k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/redeem.js` (docs/04 §8.3), then `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v cid=… -v herd=… -v scanners=… -v coupons=… -v scans=… -v self=… -f tests/load/assert.sql` (values from `tests/load/.out/meta.json`; the seed script prints both command lines, §5.10), and see every threshold and every SQL row pass; open `docs/launch-kit/print.html` and print the cards.

## 3. Scope

### In scope
- Δ6 migration `supabase/migrations/20261219000100_launch_p6.sql` with all eleven items of docs/03 §6.7 Δ6; pgTAP updates (`001`, `040`) and the new `041-launch-p6.sql`; seed and `scripts/rls-smoke.ts` updates.
- `/go/[slug]` state machine with `startLaunchGoogle`, `completeLaunchProfile`, `claimNow`; wiring of P2's `completePendingLaunchProfile()`, launch error branch and in-app detection (verify, complete if missing).
- Automatic, idempotent issuance (one per account per campaign), `/me/coupon` with every docs/04 §4.5 state, polling, offline copy, Wake Lock; `/coupon/[token]`.
- `/scan` coupon mode: grant check, campaign picker, camera states, decoder, de-duplication, manual entry, full-screen results with haptics and optional sound, torch, retries, offline pause, «Моя смена», connection chip; Home and Profile entries.
- `/admin/campaigns` (list + «Новая кампания»), `/admin/campaigns/[slug]` (status, settings, coordinators, probe, live stats, find/void, danger zone, export), `/admin/campaigns/[slug]/screen` (+ `?print=1` poster, Should), `/api/export/campaigns/[slug]`.
- The `email_domain_allowed` check in P2's `sendEmailCode` (on `/`, `/login` and `/signup`) and `signUpWithPassword` (§5.5).
- Analytics events `coupon_issued`, `coupon_scan` (docs/01 §12.2).
- Load-test kit (docs/04 §8): seed (with the `smoke` mode P7 runs on production at T−1 day), cleanup, k6 scripts, assert SQL, local dry run; staging runs when the owner provides access.
- Rehearsal kit `docs/launch-kit/` (docs/04 §2.7, §6.2, §9).

### Out of scope (and which phase owns it)
- «Получить купон в Telegram», the bot's coupon photo, Telegram claim keys in practice, strict Telegram mode with real links → **P7** (`launch.coupon.telegram` is added by P7 with the button).
- PDFs of the coordinators' `volunteer_hours` certificates → **P7**; attendance and confirmation of the coordinators' initiative → **P3** (`confirm_attendance`).
- The `retention` cron fallback task → **P7**; the final hardened Playwright run with axe, the D7 field rehearsal itself and the go/no-go run → **P7** (P6 hands over the kit).
- Raising hosted Auth rate limits, Google consent-screen publishing, Gmail SMTP → **owner operations** (docs/04 §3.4, §7.1).
- Rotating QR, Realtime counters, device caps, help-desk account creation, Telegram login, client `scan_id` idempotency → **not in the MVP** (docs/04 LR-15, §5.15).

## 4. User stories

### Epic A · Campaign setup and running (admin, school_admin)

**P6-S1 · Create and configure a campaign** (US-LCH-01) · Must · L1, L2, L3
As the platform admin I want a campaign with its item, place, windows and stock so that the launch runs itself.
- **Given** I am `admin` on `/admin/campaigns`, **When** I submit «Новая кампания» with slug, school, title, prize RU/KK/EN, place RU/KK/EN, registration and redeem windows, stock and the coordinators' initiative, **Then** a `campaigns` row exists with `status = 'draft'` and `mode = 'test'`, `audit_log` has `campaign.create`, and I land on `/admin/campaigns/[slug]`.
- **Given** a taken slug, a window that ends before it starts, or a stock below `issued_count`, **When** I save, **Then** the matching field error shows (§7) and nothing changes.
- **Given** I am the school's `school_admin`, **When** I open the list or a campaign of my school, **Then** I see no «Новая кампания», no «Настройки», no «Опасная зона»; campaigns of other schools are not listed and their pages show `NoAccessScreen` (never a redirect); a direct `insert`/`update` on `campaigns` with my JWT is refused (R3).

**P6-S2 · Assign the coordinators** (US-LCH-01) · Must · L3, ROLE5
As the admin or the school's school_admin I want to give 5 students and 1 reserve a campaign-scope coordinator status so that only they can scan.
- **Given** «Добавить координатора», **When** I pick a verified student of the campaign's school, **Then** `grant_coordinator(p_user_id, 'campaign', campaign_id, redeem_ends_at + 2 h, note)` creates or extends the grant, the student is notified (`coordinator.granted`), and the row shows display name, grade, last scan time and redemption count.
- **Given** «Отозвать», **When** I confirm, **Then** `revoke_coordinator` ends the grant and that student's next scan returns `not_authorized` / `no_grant`.
- **Given** fewer than 6 live grants, **Then** the card shows «Нужно 5 координаторов и 1 запасной.».

**P6-S3 · Start, pause, resume, stop, reopen** · Must · L1, L2, L4
As the operator I want plain switches so that I control issuing and scanning in one tap.
- **Given** a draft campaign, **When** «Запустить» is confirmed, **Then** `staff_set_campaign_switches(p_status => 'live')` makes `/go/[slug]` open.
- **Given** a live campaign, **When** «Пауза выдачи» is confirmed, **Then** claims return `campaign_closed` and `/go` shows «Выдача на паузе» while scans still redeem; «Возобновить выдачу» restores issuing.
- **Given** «Остановить кампанию» is confirmed, **Then** the status is `closed`, claims and scans return `campaign_closed` (`stopped`); only `admin` sees «Возобновить кампанию», and a school_admin calling it gets `forbidden`.
- **Then** every switch writes `campaign.switch` with old and new values.

**P6-S4 · Rehearse on the real system: test mode, probe, reset, go live** (US-LCH-13) · Must · D7, L4
As the admin I want to rehearse without polluting the live numbers.
- **Given** `mode = 'test'`, **Then** every new coupon and scan has `is_test = true`, and `/go`, the coupon card, the presenter screen and scan results carry the test marking («Тестовый режим», «Тестовый купон», «ТЕСТ»).
- **Given** «Создать тестовый купон», **When** coordinators scan it, **Then** the first scan is green and every other red; re-issuing deletes my previous probe and its scans; in live mode a probe never moves `issued_count` or `redeemed_count`.
- **Given** «Перевести в боевой режим» confirmed with the counts it deletes, **Then** test coupons, test scans and their claim keys are gone, counters are recomputed, `live_since = now()`, accounts stay; `live → test` while live coupons exist is refused (`live_data_exists`).
- **Given** «Сбросить тестовые данные», **Then** only `is_test` rows are deleted, and a rehearsal tester can claim a real coupon after the switch to live.

**P6-S5 · Watch live and handle exceptions** (US-LCH-09, CAP-L6, CAP-L7) · Must (find, void, export) / Should (journal) · L4, L5, F5.3
As the operator I want live numbers and help-desk tools so that I resolve disputes on the spot.
- **Given** the campaign page, **Then** the docs/04 §12.2 metrics refresh every 5 s from `campaign_live_stats`, «Скачать статистику (JSON)» saves the latest payload, and (Should) «Последние сканы» lists the last 20 scans: time, result pill, coordinator, never holder data.
- **Given** «Найти купон» with ≥ 3 characters, **Then** up to 20 rows show first name + surname initial, grade, backup code, status, issue and redemption time and the redeeming coordinator, never a token or an email; the search is audited without its text.
- **Given** «Аннулировать» with a reason of ≥ 3 characters, **Then** `void_coupon` voids an active coupon, returns the unit to stock when it counted, and the holder's card shows «Купон аннулирован»; `admin` can «Восстановить», which fails at the cap with `out_of_stock`.
- **Given** «Экспорт CSV», **Then** `/api/export/campaigns/[slug]?format=csv` returns the `staff_export_campaign` rows (no names, emails or tokens) with `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`.

### Epic B · Presenter screen

**P6-S6 · A giant QR with live counters** (US-LCH-02) · Must · L1
As the presenter I want a projector page so that the hall registers while I talk.
- **Given** `/admin/campaigns/[slug]/screen` as `admin` or the school's school_admin, **Then** a server-rendered QR of `${getSiteUrl()}/go/<slug>` (ink on white, ECC M, quiet zone 4, no query string; production encodes the canonical `NEXT_PUBLIC_SITE_URL`, a preview its own branch URL, §0 item 13) fills ≥ 65 % of the viewport height with that URL's host and path under it (`<project>.vercel.app/go/<slug>` in production), and the counters «Зарегистрировались», «Купонов выдано» (+ «{n} осталось» and a bar), «Погашено в буфете» refresh every 2 s; no name ever appears.
- **Given** the keys F, Q, C, **Then** fullscreen, QR-only and hide-counters toggle.
- **Given** no successful poll for 10 s, **Then** an amber dot and «Нет связи — цифры могут отставать» show; the QR stays.
- **Given** a rise in `redeemed` or `blocked_repeats`, **Then** toasts «+1 погашен» / «Повтор заблокирован» appear bottom-right (≤ 3, 2 s each).
- **Given** the states not started, paused, out of stock, issuing ended, stopped, test, **Then** the docs/04 §4.1 / docs/02 §7.29 variant shows.
- (Should) **Given** `?print=1`, **Then** an A4 poster renders with the QR of `/go/<slug>?src=poster`.

### Epic C · Registration and the coupon (student)

**P6-S7 · One form, then Google** (US-LCH-03) · Must · L1, F1.1
As a student in the hall I want a short form so that I get my coupon before the talk ends.
- **Given** `/go/[slug]` signed out in Safari or Chrome on an open campaign, **Then** the landing shows the form (first name, last name, grade tiles 5–11, the school row fixed by the campaign, consent) with one ink «Продолжить с Google», the FAQ line, ghost «Уже есть аккаунт? Войти» → `/login?next=/go/<slug>` and «Я учитель» → `/signup?role=teacher`; it works before hydration.
- **Given** a valid form, **When** I submit, **Then** `startLaunchGoogle` sets the 15-minute httpOnly cookie `qadam_launch` and redirects to Google; after the account chooser `/auth/callback` runs `completePendingLaunchProfile()` → `complete_onboarding(…, p_campaign_slug, p_school_id)`, deletes the cookie, and `/go/[slug]` forwards me to `/me/coupon?c=<slug>` (median ≤ 30 s from the scan, measured on D7).
- **Given** missing fields or no consent, **Then** «Заполни имя, фамилию и выбери класс.» / «Чтобы продолжить, отметь согласие.» show under the fields and focus moves to the first error.
- **Given** the cookie expired, or I came from `/login` without onboarding, **Then** the same fields show as «Последний шаг» with «Получить купон» (`completeLaunchProfile`), prefilled from `profile_private`.
- **Given** the states not_started, paused, out_of_stock, issuing_ended, stopped, not_found, **Then** the docs/04 §4.2 variant shows and sign-up still works where docs/04 says so.

**P6-S8 · In-app browsers and failed Google sign-ins** · Must · L1
As a student who opened a forwarded link I want to be moved to a real browser so that Google works.
- **Given** `inAppStatus(navigator.userAgent).blocksGoogle`, **Then** the form, the Google button and the FAQ line disappear and the open-in-browser sheet opens at once: Android ink «Открыть в Chrome» (`chromeIntentUrl`, `src=inapp`), iOS the step line, soft «Скопировать ссылку»; closing it leaves soft «Открыть в браузере» above «Уже есть аккаунт? Войти».
- **Given** `?auth_error=other_browser`, **Then** the `Notice` «Вход начался в другом браузере. Начни заново здесь.» with «Начать заново» shows above the form; **given** `?auth_error=google`, **Then** «Вход через Google не завершился…» with «Открыть в браузере».
- **Given** `sessionStorage['qadam:google_started_at']` younger than 3 minutes, no session and no `auth_error`, **Then** the `google` notice shows (recovery rule).
- **Then** no email path appears anywhere on `/go`.

**P6-S9 · Exactly one coupon, automatically** (US-LCH-04, US-LCH-08) · Must · L2, L6
As a student I want my coupon as soon as my account is confirmed so that I can go to the buffet, and as the admin I want one coupon per person.
- **Given** a confirmed account (`email_confirmed_at`, or a Google identity with `email_verified = true`) onboarded through the campaign inside the registration window with stock left, **Then** exactly one `active` coupon exists with a 22-character token and an 8-character backup code, `issued_count` grew by 1, claim keys are written and `coupon.issued` is notified.
- **Given** any repetition (callback, `claimNow`, `/me/coupon`, a double tap), **Then** the same coupon comes back.
- **Given** an email whose canonical form (Gmail dots, `+tags`) already holds a coupon, a disposable domain, another school, a teacher, an unconfirmed email, exhausted stock or a closed window, **Then** no coupon is created and the docs/04 §4.5 refusal state shows.
- **Then** a GET never issues a coupon.

**P6-S10 · The coupon card, even offline** (US-LCH-05) · Must · L2, L5, U1
As a student I want a clear coupon that works in the basement queue so that the volunteer scans it in a second.
- **Given** an active coupon, **When** I open `/me/coupon`, **Then** the violet card shows the server-rendered QR (≥ 240 px), «XXXX-XXXX», «{имя} · {класс}», the live clock with «● Активен» and «Действует до {time} · {location}», and the screen stays awake.
- **Given** it is redeemed while open, **When** the next poll returns (4 s for 3 minutes after opening or refocus, then 15 s; paused while hidden), **Then** the card flips to «Купон использован · Погашен сегодня в {time}» (300 ms; instant under reduced motion) and vibrates 60 ms where supported.
- **Given** I viewed it online once, **When** the network drops or the app opens offline (`/offline.html`), **Then** the saved copy renders with «Нет интернета — показан сохранённый купон».
- **Given** `serverNow > redeem_ends_at`, **Then** «Акция завершена», whatever the device clock says.
- **Then** every docs/04 §4.5 state renders with its copy and action.

**P6-S11 · A harmless page for a normal camera** (US-LCH-12) · Must · L4, L5, N6
As anyone who scans a coupon with a phone camera I want a harmless page so that nothing happens by accident.
- **Given** anyone opens `/coupon/[token]`, **Then** it never redeems; a stranger sees «Это купон {brand}» + «Погасить его может только волонтёр-координатор у буфета.» without status, time or owner; responses carry `noindex`, `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`.
- **Given** the holder, **Then** a redirect to `/me/coupon?c=<slug>`.
- **Given** a coordinator of that campaign, **Then** «Погасить купон?» with ink «Погасить» runs the same redemption and full-screen result as `/scan`; a redeemed coupon shows the red result from status and time without an RPC; a void one «Купон аннулирован».

### Epic D · Scanner (coordinator, ROLE5)

**P6-S12 · The scanner opens only with a campaign grant** (US-LCH-10) · Must · L3, ROLE5
As Тимур I want the scanner in my student account while my grant is live so that I can work my lane.
- **Given** no live campaign-scope grant and no attendance target today (a school-scope grant without today's actions, a teacher, a school_admin without a grant), **When** I open `/scan`, **Then** art `lock`, «Сканер только для координаторов» and ink «На главную» show before the camera starts; **given** attendance targets today but no campaign grant, P3's redirect to `/scan?initiative=<id>` or its «Выбери акцию» picker applies.
- **Given** one live grant, **Then** that campaign is selected; several → «Выбери акцию»; `/scan?c=<slug>` preselects; `admin` may scan any live campaign (testing); a coordinator who also has attendance targets today gets a secondary link to them.
- **Given** the camera is not yet allowed, **Then** the explainer with «Разрешить» and «Ввести код вручную»; denied → iPhone and Android steps + «Попробовать снова»; no camera or busy → their messages; the torch button shows only when the track reports `torch`.
- **Given** a live grant, **Then** Home's ink pill reads «Открыть сканер» and Profile shows the «Сканер» row with «Ты координатор акции «{title}» до {time}».

**P6-S13 · Green on the first scan** (US-LCH-06) · Must · L4
As Тимур I want a green full screen when a coupon is valid so that I hand over the item without thinking.
- **Given** an active coupon inside the redeem window, **When** I scan it, **Then** one `redeem_coupon` call sets `redeemed`, `redeemed_at` and `redeemed_by` = my id, writes one `coupon_scans` row, and the green «Купон действителен — выдать позицию» with the prize and «{time} · {имя}, {класс}» shows (decode → colour p95 ≤ 1.5 s); it returns to the camera after 2.5 s or a tap; one 60 ms vibration.
- **Given** two coordinators scan the same coupon at the same moment, **Then** exactly one sees green and the other red.
- **Then** green appears only after the RPC returned `redeemed`.

**P6-S14 · Red on any repeat, green after a lost response** (US-LCH-06, US-LCH-07) · Must · L5, L4
- **Given** a redeemed coupon (or its screenshot) scanned by another coordinator, **Then** red «Уже использован» + «Погашен в {time}» + «Сканер: {coordinator}» stays until «Понятно»; no holder data.
- **Given** I redeemed it under 60 s ago and scan it again (lost response, retry), **Then** green «Уже выдано тобой в {time}» with the holder line, waiting for a tap; the scan row has `self_repeat = true` and is not counted as a blocked repeat.
- **Given** the same parsed value within 4 s of the last handled one, **Then** it is ignored without a network call.

**P6-S15 · Plain failure screens** (US-LCH-10) · Must · L3, L4, L5
- **Given** an unknown code → «Код не найден»; the `/go` QR → «Это QR регистрации, а не купон.» (no network call); a void coupon → «Купон аннулирован»; `campaign_closed` → amber with the time or «Организатор остановил акцию.»; `not_authorized` → amber with `no_grant` («На главную»), `wrong_campaign` or `self_redeem` copy; `rate_limited` → «Слишком много проверок»; any `is_test` result → «ТЕСТ» pill.
- **Given** `navigator.onLine === false`, **Then** a full-screen «Нет сети — сканер на паузе», no queue, automatic resume.
- **Given** a slow server, **Then** «Проверяем…» after 300 ms, «Сервер отвечает медленно…» after 4 s; after 3 failed attempts (8 s each, JWT refresh on expiry) the «Нет ответа от сервера» sheet: never green, never red.

**P6-S16 · Manual code entry** (US-LCH-10) · Must · L3
- **Given** «Ввести код вручную», **When** I type `7k2f-9qxo`, **Then** the field shows «7K2F-9QX0» (dash after 4, O→0, I/L→1, U rejected) and «Проверить» redeems through the same path.
- **Given** more than 30 typed codes in a minute, **Then** «Слишком много проверок».

**P6-S17 · «Моя смена»** (CAP-L7) · Should · L3, ROLE5
- **Given** the bottom panel, **Then** «Выдано: {issued} · ты: {mine}» refreshes every 10 s, and «Моя смена» shows my redemptions (big number), total, issued, repeats blocked, the team (name + count) and this session's recent scans; nothing about holders is fetched.

### Epic E · Readiness

**P6-S18 · Database guarantees proven** · Must · D5, L2–L6, ROLE5, N8
- **Given** the Δ6 migration, **When** `pnpm db:reset && pnpm db:test` run, **Then** all pre-existing assertions pass, `001` asserts the 10-function guest allowlist, `040` asserts the new result columns, the school-scope refusal and the column grants, `041-launch-p6.sql` covers docs/04 §8.2 DB-C/DB-R/DB-A, and `pnpm smoke:rls` asserts `redeemed_by_me` on a retry.

**P6-S19 · Load-test kit with pass criteria** (US-LCH-11) · Must · D7
- **Given** `scripts/launch/seed-load.ts`, `tests/load/*.js` and `tests/load/assert*.sql`, **When** LT-1…LT-4 run on staging, **Then** they are judged by docs/04 §8.7: LT-1 300 redeemed / 130 `used_other` / 30 `used_self` / 0 unexpected, p95 < 800 ms and all 8 SQL rows `t`, in 3 of 3 runs; LT-2 exactly `max_coupons` coupons and nobody with two; LT-3 300/300 sign-ins, no final 429, p95 < 2 s; LT-4 REST p95 < 500 ms, page p95 < 1.5 s; `cleanup-load.ts` removes every synthetic user and campaign.
- **Given** `seed-load.ts smoke --campaign=<slug>` on a live campaign in test mode without coupons, **When** `redeem.js` and `assert.sql` run with the values from `meta.json`, **Then** 30 redeemed / 20 `used_other` / 0 `used_self` / 0 unexpected and every SQL row `t`; `cleanup-load.ts --campaign=<slug>` removes only the synthetic users and their rows and recomputes the campaign's counters, never deleting or editing the campaign otherwise (docs/04 §8.6, run on production by P7).

**P6-S20 · Rehearsal kit** (US-LCH-11) · Must · D7
- **Given** `docs/launch-kit/`, **Then** the operator has printable coordinator, buffet and presenter cards, 5 lane posters, 5 paper-mode lane sheets, 20 tester cards, the measurement sheet and a one-page checklist index pointing to docs/04 §7, §9, §10; the A4 `/go` poster comes from `?print=1`.

**P6-S21 · Finish the profile later** (US-LCH-14) · Should · N3
- **Given** I signed up through `/go` (`profile_private.signup_campaign_id` set) and skipped the optional onboarding steps (interests, signature, visibility), **When** I open Home after the event, **Then** P2's `FinishProfileCard` («Закончи профиль — 30 секунд») shows and opens those steps; until then the defaults apply (pseudonym, school only). If P2 keys the card only on its own onboarding marker, extend the condition to launch accounts with empty `interests`; reuse the component, never build a second card.

## 5. Data and backend

### 5.1 Migration `supabase/migrations/20261219000100_launch_p6.sql` (Δ6)

Write it in this order. Where docs/04 holds the SQL, paste it verbatim; the rest is below.

1. `private.gen_short_code()`: docs/04 §5.3, verbatim.
2. Enum, columns, backfill, constraints, indexes and `private.blocked_email_domains`: the docs/04 §5.2 block, verbatim; then `alter table private.blocked_email_domains enable row level security;` (test 001 checks private tables) and insert the 20 starter domains listed above that block. No grants on the table.
3. `private.can_scan_campaign(uuid)` and the rewritten `private.coordinated_campaign_ids()`: docs/04 §5.7, verbatim (admin + live campaign-scope grant only, R2). `coupon_public_info` keeps its tested body and now follows this rule.
4. `private.issue_coupon`: docs/04 §5.6, verbatim (`issuance_paused`, the campaign's school, blocked domains, `short_code` with retry, `is_test`).
5. `redeem_coupon`: docs/04 §5.7 (drop + create + grants), verbatim. It already contains `v_mine := coalesce(v_coupon.redeemed_by = v_uid, false);`: keep it (§0 item 2).
6. `void_coupon` and `campaign_live_stats` with P6 bodies (same signatures), the nine new RPCs, campaign policies, column grants and the audit trigger, `run_retention()`, and EXECUTE grants: the SQL below.

The counting rule (docs/04 §5.1) drives every counter: a coupon counts toward `issued_count` and `redeemed_count` iff `coupons.is_test = (campaigns.mode = 'test')`; `issued_count` counts non-void counted coupons.

Validation status: this exact assembly (docs/04 blocks + the SQL below, `run_retention` built on the 0014 body because Δ1 was not in the repo yet) was run on PGlite (Postgres 19, with auth/storage stand-ins) after the 14 tested migrations: the migration applies, the seed runs, the 87 existing assertions stay green with the `001` edit, and a 65-assertion smoke of the new behaviour passed (redeem, repeat by me / by another, typed code, school-scope refusal, self redeem, wrong campaign, closed window, void/reinstate, probe and its counters, stats subset, find, export, switches, mode switch and reset, telemetry, Google-identity confirmation, disposable domain, audit trigger, column grants). Without the `v_mine` correction a scan of a coupon whose redeeming coordinator was deleted fails with `23502`. Real Supabase is still the judge: `pnpm db:reset && pnpm db:test`.

```sql
-- void_coupon (P6 body): reason required, counting rule, lock order coupon → campaign (docs/04 §5.7 item 6)
create or replace function public.void_coupon(p_coupon_id uuid, p_reason text default null, p_reinstate boolean default false)
returns public.coupon_status language plpgsql security definer set search_path = ''
as $$
declare v_coupon public.coupons; v_c public.campaigns; v_counted boolean;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  p_reinstate := coalesce(p_reinstate, false);
  select * into v_coupon from public.coupons where id = p_coupon_id for update;
  if not found then raise exception 'coupon_not_found' using errcode = 'P0002'; end if;
  select * into v_c from public.campaigns where id = v_coupon.campaign_id for update;
  if not (private.is_admin() or (not p_reinstate and private.is_school_admin_of(v_c.school_id))) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_counted := v_coupon.is_test = (v_c.mode = 'test');
  if p_reinstate then
    if v_coupon.status <> 'void' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
    if v_counted and v_c.max_coupons is not null and v_c.issued_count >= v_c.max_coupons then
      raise exception 'out_of_stock' using errcode = 'P0001';
    end if;
    update public.coupons set status = 'active', voided_at = null, voided_by = null, void_reason = null where id = p_coupon_id;
    if v_counted then update public.campaigns set issued_count = issued_count + 1 where id = v_c.id; end if;
  else
    if v_coupon.status <> 'active' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
    if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
    update public.coupons set status = 'void', voided_at = now(), voided_by = (select auth.uid()),
      void_reason = left(btrim(p_reason), 300) where id = p_coupon_id;
    if v_counted then update public.campaigns set issued_count = issued_count - 1 where id = v_c.id; end if;
  end if;
  perform private.audit(case when p_reinstate then 'coupon.reinstate' else 'coupon.void' end, 'coupons', p_coupon_id::text,
    v_c.school_id, jsonb_build_object('reason', left(btrim(p_reason), 300), 'is_test', v_coupon.is_test));
  return case when p_reinstate then 'active'::public.coupon_status else 'void'::public.coupon_status end;
end $$;

-- campaign_live_stats (P6 body, same signature). Full payload: admin + the school's school_admin (the tested counters
-- branch, not a scan right). Scanners get only the docs/04 §12.2 subset. Everyone else: null.
create or replace function public.campaign_live_stats(p_campaign_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_c public.campaigns; v_full boolean; v_t boolean; v_out jsonb;
begin
  if v_uid is null then return null; end if;
  select * into v_c from public.campaigns c where c.id = p_campaign_id;
  if not found then return null; end if;
  v_full := private.is_admin() or private.is_school_admin_of(v_c.school_id);
  if not (v_full or coalesce(private.can_scan_campaign(v_c.id), false)) then return null; end if;
  v_t := v_c.mode = 'test';                                    -- the is_test value that counts (§5.1)
  v_out := jsonb_build_object(
    'issued', v_c.issued_count, 'redeemed', v_c.redeemed_count, 'server_time', now(),
    'my_redeemed', (select count(*) from public.coupon_scans s where s.campaign_id = v_c.id and s.scanned_by = v_uid
                    and s.result = 'redeemed' and s.is_test = v_t),
    'blocked_repeats', (select count(*) from public.coupon_scans s where s.campaign_id = v_c.id
                        and s.result = 'already_used' and not s.self_repeat and s.is_test = v_t),
    'per_coordinator', (select coalesce(jsonb_agg(jsonb_build_object('name', p.display_name, 'redeemed', x.n)
                          || case when v_full then jsonb_build_object('user_id', x.scanned_by, 'last_scan_at', x.last_at)
                                  else '{}'::jsonb end order by x.n desc), '[]'::jsonb)
                        from (select s.scanned_by, count(*) filter (where s.result = 'redeemed') as n, max(s.scanned_at) as last_at
                              from public.coupon_scans s
                              where s.campaign_id = v_c.id and s.is_test = v_t and s.scanned_by is not null
                              group by s.scanned_by) x
                        join public.profiles p on p.id = x.scanned_by));
  if not v_full then return v_out; end if;
  return v_out || jsonb_build_object(
    'status', v_c.status, 'mode', v_c.mode, 'max', v_c.max_coupons,
    'state', case when v_c.status = 'draft' then 'not_found' when v_c.status = 'closed' then 'stopped'
                  when v_c.registration_starts_at is not null and now() < v_c.registration_starts_at then 'not_started'
                  when v_c.registration_ends_at is not null and now() >= v_c.registration_ends_at then 'issuing_ended'
                  when v_c.issuance_paused then 'paused'
                  when v_c.max_coupons is not null and v_c.issued_count >= v_c.max_coupons then 'out_of_stock'
                  else 'open' end,
    'remaining', case when v_c.max_coupons is not null then greatest(v_c.max_coupons - v_c.issued_count, 0) end,
    'active', (select count(*) from public.coupons x where x.campaign_id = v_c.id and x.status = 'active' and x.is_test = v_t),
    'new_accounts', (select count(*) from public.profile_private pp join auth.users u on u.id = pp.user_id
                     where pp.signup_campaign_id = v_c.id
                       and (v_t or u.created_at >= coalesce(v_c.live_since, '-infinity'::timestamptz))),
    'scans_5m', (select count(*) from public.coupon_scans s where s.campaign_id = v_c.id and s.is_test = v_t
                 and s.scanned_at > now() - interval '5 minutes'),
    'by_result_5m', (select coalesce(jsonb_object_agg(q.r, q.n), '{}'::jsonb) from (
                       select s.result::text as r, count(*) as n from public.coupon_scans s
                       where s.campaign_id = v_c.id and s.is_test = v_t and s.scanned_at > now() - interval '5 minutes'
                       group by s.result) q),
    'unknown_codes', (select count(*) from public.coupon_scans s where s.campaign_id = v_c.id and s.is_test = v_t
                      and s.result = 'invalid'),
    'scan_ms_p50', (select percentile_cont(0.5) within group (order by s.client_latency_ms) from public.coupon_scans s
                    where s.campaign_id = v_c.id and s.is_test = v_t and s.client_latency_ms is not null),
    'scan_ms_p95', (select percentile_cont(0.95) within group (order by s.client_latency_ms) from public.coupon_scans s
                    where s.campaign_id = v_c.id and s.is_test = v_t and s.client_latency_ms is not null),
    'time_to_coupon_ms_p50', (select percentile_cont(0.5) within group (order by x.time_to_coupon_ms) from public.coupons x
                              where x.campaign_id = v_c.id and x.is_test = v_t and x.time_to_coupon_ms is not null),
    'redeemed_last_5m', (select count(*) from public.coupons x where x.campaign_id = v_c.id and x.is_test = v_t
                         and x.status = 'redeemed' and x.redeemed_at > now() - interval '5 minutes'),
    'by_provider', (select coalesce(jsonb_object_agg(q.provider, q.n), '{}'::jsonb) from (
                      select coalesce((select i.provider from auth.identities i where i.user_id = x.user_id
                                       order by i.created_at limit 1), 'unknown') as provider, count(*) as n
                      from public.coupons x where x.campaign_id = v_c.id and x.is_test = v_t group by 1) q),
    'by_source', (select coalesce(jsonb_object_agg(q.src, q.n), '{}'::jsonb) from (
                    select coalesce(x.entry_source, 'unknown') as src, count(*) as n from public.coupons x
                    where x.campaign_id = v_c.id and x.is_test = v_t group by 1) q),
    'issued_per_minute', (select coalesce(jsonb_agg(jsonb_build_object('minute', q.m, 'n', q.n) order by q.m), '[]'::jsonb)
                          from (select date_trunc('minute', x.issued_at) as m, count(*) as n from public.coupons x
                                where x.campaign_id = v_c.id and x.is_test = v_t and x.issued_at > now() - interval '30 minutes'
                                group by 1) q));
end $$;
```

```sql
create or replace function public.email_domain_allowed(p_email text)
returns boolean language sql stable security definer set search_path = ''
as $$ select not exists (select 1 from private.blocked_email_domains d
                         where d.domain = split_part(private.canonical_email(p_email), '@', 2)) $$;

create or replace function public.report_scan_latency(p_scan_ref bigint, p_ms integer)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_ms is null or p_ms not between 0 and 60000 then raise exception 'invalid_input' using errcode = '22023'; end if;
  update public.coupon_scans set client_latency_ms = p_ms
   where id = p_scan_ref and scanned_by = (select auth.uid()) and client_latency_ms is null;     -- own row, once
end $$;

create or replace function public.report_time_to_coupon(p_coupon_id uuid, p_ms integer, p_src text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_src is null or p_src not in ('screen', 'poster', 'link', 'inapp') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if p_ms is null or p_ms not between 1000 and 1800000 then return; end if;                     -- telemetry: ignore outliers
  update public.coupons set time_to_coupon_ms = p_ms, entry_source = p_src
   where id = p_coupon_id and user_id = (select auth.uid()) and time_to_coupon_ms is null;      -- owner, once
end $$;

create or replace function public.staff_set_campaign_switches(p_campaign_id uuid, p_issuance_paused boolean default null,
  p_status public.campaign_status default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_old public.campaigns; v_new public.campaigns;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_status is null and p_issuance_paused is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select * into v_old from public.campaigns where id = p_campaign_id for update;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_old.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status is not null and p_status is distinct from v_old.status then
    if v_old.status = 'closed' and not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;  -- reopen
    update public.campaigns set status = p_status where id = p_campaign_id;      -- the transition trigger refuses the rest
  end if;
  if p_issuance_paused is not null and p_issuance_paused is distinct from v_old.issuance_paused then
    update public.campaigns set issuance_paused = p_issuance_paused where id = p_campaign_id;
  end if;
  select * into v_new from public.campaigns where id = p_campaign_id;
  perform private.audit('campaign.switch', 'campaigns', p_campaign_id::text, v_old.school_id,
    jsonb_build_object('old', jsonb_build_object('status', v_old.status, 'issuance_paused', v_old.issuance_paused),
                       'new', jsonb_build_object('status', v_new.status, 'issuance_paused', v_new.issuance_paused)));
  return jsonb_build_object('status', v_new.status, 'issuance_paused', v_new.issuance_paused);
end $$;

create or replace function public.staff_issue_probe_coupon(p_campaign_id uuid)
returns table (coupon_id uuid, token text, short_code text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v_uid uuid := (select auth.uid()); v_c public.campaigns; v_old public.coupons; v_new public.coupons; v_try int := 0;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_c from public.campaigns where id = p_campaign_id for update;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_c.status <> 'live' then raise exception 'campaign_closed' using errcode = 'P0001'; end if;
  -- Staff never hold a regular coupon (eligible_roles = {student}): the caller's is_test coupon here is their probe.
  select * into v_old from public.coupons c where c.campaign_id = p_campaign_id and c.user_id = v_uid and c.is_test;
  if found then
    delete from public.coupon_scans s where s.coupon_id = v_old.id;
    delete from public.coupons c where c.id = v_old.id;
    if v_c.mode = 'test' then                                                    -- it counted (§5.1)
      update public.campaigns set
        issued_count = issued_count - case when v_old.status <> 'void' then 1 else 0 end,
        redeemed_count = redeemed_count - case when v_old.status = 'redeemed' then 1 else 0 end
      where id = p_campaign_id returning * into v_c;
    end if;
  end if;
  if v_c.mode = 'test' and v_c.max_coupons is not null and v_c.issued_count >= v_c.max_coupons then
    raise exception 'out_of_stock' using errcode = 'P0001';                      -- campaigns_stock_ck would refuse the count
  end if;
  loop
    begin
      insert into public.coupons (campaign_id, user_id, token, short_code, is_test)
      values (p_campaign_id, v_uid, private.random_token(16), private.gen_short_code(), true) returning * into v_new;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 3 then raise; end if;
    end;
  end loop;
  if v_c.mode = 'test' then update public.campaigns set issued_count = issued_count + 1 where id = p_campaign_id; end if;
  perform private.audit('coupon.probe', 'coupons', v_new.id::text, v_c.school_id, jsonb_build_object('mode', v_c.mode));
  return query select v_new.id, v_new.token, v_new.short_code;
end $$;

create or replace function public.admin_reset_campaign_test_data(p_campaign_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_c public.campaigns; v_keys int; v_scans int; v_coupons int;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_c from public.campaigns where id = p_campaign_id for update;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  delete from private.coupon_claim_keys k
   where k.campaign_id = p_campaign_id and k.is_test;   -- test keys, also those whose coupon went with a deleted account (docs/04 §5.2)
  get diagnostics v_keys = row_count;
  delete from public.coupon_scans s where s.campaign_id = p_campaign_id and s.is_test;
  get diagnostics v_scans = row_count;
  delete from public.coupons c where c.campaign_id = p_campaign_id and c.is_test;
  get diagnostics v_coupons = row_count;
  update public.campaigns c set                                                -- recount (§5.1)
    issued_count = (select count(*) from public.coupons x
                     where x.campaign_id = c.id and x.status <> 'void' and x.is_test = (c.mode = 'test')),
    redeemed_count = (select count(*) from public.coupons x
                       where x.campaign_id = c.id and x.status = 'redeemed' and x.is_test = (c.mode = 'test'))
  where c.id = p_campaign_id;
  perform private.audit('campaign.reset_test', 'campaigns', p_campaign_id::text, v_c.school_id,
    jsonb_build_object('coupons', v_coupons, 'scans', v_scans, 'claim_keys', v_keys));
  return jsonb_build_object('coupons', v_coupons, 'scans', v_scans, 'claim_keys', v_keys);
end $$;

create or replace function public.admin_set_campaign_mode(p_campaign_id uuid, p_mode public.campaign_mode)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_c public.campaigns; v_reset jsonb := '{}'::jsonb;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_mode is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select * into v_c from public.campaigns where id = p_campaign_id for update;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if v_c.mode = p_mode then return jsonb_build_object('mode', p_mode, 'changed', false); end if;   -- idempotent
  if p_mode = 'live' then
    v_reset := public.admin_reset_campaign_test_data(p_campaign_id);            -- same transaction
    update public.campaigns set mode = 'live', live_since = now() where id = p_campaign_id;
    perform private.audit('campaign.mode_live', 'campaigns', p_campaign_id::text, v_c.school_id, v_reset);
  else
    if exists (select 1 from public.coupons c where c.campaign_id = p_campaign_id and not c.is_test) then
      raise exception 'live_data_exists' using errcode = 'P0001';
    end if;
    update public.campaigns c set mode = 'test', live_since = null,
      issued_count = (select count(*) from public.coupons x where x.campaign_id = c.id and x.status <> 'void' and x.is_test),
      redeemed_count = (select count(*) from public.coupons x where x.campaign_id = c.id and x.status = 'redeemed' and x.is_test)
    where c.id = p_campaign_id;
    perform private.audit('campaign.switch', 'campaigns', p_campaign_id::text, v_c.school_id,
      jsonb_build_object('old', jsonb_build_object('mode', 'live'), 'new', jsonb_build_object('mode', 'test')));
  end if;
  return jsonb_build_object('mode', p_mode, 'changed', true) || v_reset;
end $$;

create or replace function public.staff_find_coupons(p_campaign_id uuid, p_query text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_c public.campaigns; v_q text := btrim(coalesce(p_query, '')); v_like text; v_short text; v_rows jsonb;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_c from public.campaigns where id = p_campaign_id;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(v_q) < 3 then raise exception 'invalid_input' using errcode = '22023'; end if;
  v_like := private.escape_like(lower(left(v_q, 60))) || '%';
  v_short := translate(upper(regexp_replace(v_q, '[[:space:]-]', '', 'g')), 'OIL', '011');
  select coalesce(jsonb_agg(to_jsonb(r) order by r.issued_at desc), '[]'::jsonb) into v_rows from (
    select k.id as coupon_id, pp.first_name, upper(left(pp.last_name, 1)) as last_initial, p.grade, k.short_code,
           k.status, k.is_test, k.issued_at, k.redeemed_at, rp.display_name as redeemed_by_name
    from public.coupons k
    join public.profiles p on p.id = k.user_id
    left join public.profile_private pp on pp.user_id = k.user_id
    left join public.profiles rp on rp.id = k.redeemed_by
    where k.campaign_id = p_campaign_id
      and (lower(pp.first_name) like v_like or lower(pp.last_name) like v_like
           or lower(pp.first_name || ' ' || coalesce(pp.last_name, '')) like v_like
           or (v_short ~ '^[0-9A-HJKMNP-TV-Z]{3,8}$' and k.short_code like v_short || '%')
           or exists (select 1 from auth.users u where u.id = k.user_id and lower(u.email) like v_like))
    order by k.issued_at desc limit 20) r;                                     -- never tokens, never emails
  perform private.audit('coupon.find', 'campaigns', p_campaign_id::text, v_c.school_id, '{}'::jsonb);   -- never the query
  return v_rows;
end $$;

create or replace function public.staff_export_campaign(p_campaign_id uuid)
returns table (short_code text, status public.coupon_status, is_test boolean, issued_at timestamptz, redeemed_at timestamptz,
               coordinator text, holder_grade smallint, entry_source text, time_to_coupon_ms integer)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare v_c public.campaigns;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_c from public.campaigns c where c.id = p_campaign_id;
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.audit('campaign.export', 'campaigns', p_campaign_id::text, v_c.school_id, '{}'::jsonb);
  return query
    select k.short_code, k.status, k.is_test, k.issued_at, k.redeemed_at, rp.display_name, p.grade, k.entry_source,
           k.time_to_coupon_ms
    from public.coupons k join public.profiles p on p.id = k.user_id left join public.profiles rp on rp.id = k.redeemed_by
    where k.campaign_id = p_campaign_id order by k.issued_at;
end $$;
```

```sql
-- Δ6 item 8: configure = admin only (R3). campaigns_select stays as tested.
drop policy campaigns_insert on public.campaigns;
drop policy campaigns_update on public.campaigns;
create policy campaigns_insert on public.campaigns for insert to authenticated with check ((select private.is_admin()));
create policy campaigns_update on public.campaigns for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Δ6 item 10: column-level reads (never description, created_by) + the two new writable columns.
revoke select on public.campaigns from anon, authenticated;
grant select (id, slug, school_id, title, prize_label, status, registration_starts_at, registration_ends_at,
              redeem_starts_at, redeem_ends_at, max_coupons, issued_count, redeem_location, issuance_paused, mode)
  on public.campaigns to anon;
grant select (id, slug, school_id, title, prize_label, status, registration_starts_at, registration_ends_at,
              redeem_starts_at, redeem_ends_at, max_coupons, issued_count, redeem_location, issuance_paused, mode,
              redeemed_count, eligible_roles, require_telegram, initiative_id, live_since, created_at, updated_at)
  on public.campaigns to authenticated;
grant insert (redeem_location, initiative_id), update (redeem_location, initiative_id) on public.campaigns to authenticated;

-- Δ6 item 8: audit settings edits (switches and mode changes are audited by their RPCs).
create or replace function private.campaigns_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_cols text[];
begin
  if tg_op = 'INSERT' then
    perform private.audit('campaign.create', 'campaigns', new.id::text, new.school_id,
      jsonb_build_object('slug', new.slug, 'status', new.status, 'mode', new.mode));
  else
    select coalesce(array_agg(n.key order by n.key), '{}') into v_cols
    from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o on o.key = n.key
    where n.value is distinct from o.value
      and n.key not in ('updated_at', 'issued_count', 'redeemed_count', 'status', 'issuance_paused', 'mode', 'live_since');
    if cardinality(v_cols) > 0 then
      perform private.audit('campaign.update', 'campaigns', new.id::text, new.school_id, jsonb_build_object('columns', v_cols));
    end if;
  end if;
  return null;
end $$;
create trigger campaigns_audit
  after insert or update of title, description, prize_label, redeem_location, registration_starts_at, registration_ends_at,
    redeem_starts_at, redeem_ends_at, max_coupons, eligible_roles, require_telegram, initiative_id
  on public.campaigns for each row execute function private.campaigns_audit();
```

**`run_retention()` (Δ6 item 9):** `create or replace` with the full body from P1's `20261215001500_analytics_events.sql` (the 0014 body plus the `analytics_events` delete), replacing only the `coupon_scans` statement with the one below; keep the `coupon_scans` key in the returned jsonb and the existing grants (service role only).

```sql
delete from public.coupon_scans s
 where s.scanned_at < now() - interval '90 days'
   and coalesce((select c.redeem_ends_at from public.campaigns c where c.id = s.campaign_id), s.scanned_at)
       < now() - interval '90 days';
```

```sql
-- EXECUTE (docs/03 §7.5, §7.7). Recreated redeem_coupon is re-granted here too.
revoke execute on function
  public.email_domain_allowed(text), public.report_scan_latency(bigint, integer), public.report_time_to_coupon(uuid, integer, text),
  public.staff_set_campaign_switches(uuid, boolean, public.campaign_status), public.staff_issue_probe_coupon(uuid),
  public.staff_find_coupons(uuid, text), public.staff_export_campaign(uuid),
  public.admin_set_campaign_mode(uuid, public.campaign_mode), public.admin_reset_campaign_test_data(uuid),
  public.redeem_coupon(text)
from public, anon;
grant execute on function public.email_domain_allowed(text) to anon, authenticated;     -- guest allowlist: 10 (test 001)
grant execute on function
  public.report_scan_latency(bigint, integer), public.report_time_to_coupon(uuid, integer, text),
  public.staff_set_campaign_switches(uuid, boolean, public.campaign_status), public.staff_issue_probe_coupon(uuid),
  public.staff_find_coupons(uuid, text), public.staff_export_campaign(uuid),
  public.admin_set_campaign_mode(uuid, public.campaign_mode), public.admin_reset_campaign_test_data(uuid),
  public.redeem_coupon(text)
to authenticated;
grant execute on function private.can_scan_campaign(uuid) to anon, authenticated;        -- policy-helper convention (0013 §2)
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;
```

After writing: `pnpm db:reset && pnpm db:test`, `pnpm db:advisors` (expected lints only: 0028 for `email_domain_allowed`, 0029 for the signed-in RPCs; docs/03 §7.5; it never fails by itself, so compare by hand and paste the output into `PROGRESS.md`), `pnpm db:types`. Hosted pushes follow AGENTS.md › Release, each after the owner's go (the Release items of §10): `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run`, show the owner the target and the pending files, re-run with `--yes`, confirm with `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF`, then `pnpm exec supabase db advisors --remote=$SUPABASE_PROJECT_REF --level info`; check the preview; after a second go, the same with `.env.prod.local`, before the owner merges. Add `--include-all` only when the dry run reports a pending migration older than the remote's latest (not expected for Δ6; the phases that run after an early P6 need it, see the migration order note in §1). Never `supabase link`, never a bare `--remote`.

### 5.2 Seed (`supabase/seed.sql`)
- Add `redeem_location` to the `launch` campaign insert: `'{"ru": "Буфет, 1 этаж", "kk": "Буфет, 1-қабат", "en": "Buffet, 1st floor"}'`. Leave `mode` at its default `test` (local demos and the e2e spec expect the test ribbon). Everything else stays; `pnpm db:reset` must pass on a fresh database. The campaign windows are relative to reset time: reset before demos and e2e runs older than a day.

### 5.3 pgTAP
- `001-schema-security.sql`: the guest allowlist becomes 10 names (add `email_domain_allowed`).
- `040-launch-coupons.sql` (Δ6 item 11; update `plan()`): vol2's first redeem also returns `holder_grade = 9` and `redeemed_by_me = true`; vol2's immediate repeat returns `already_used` with `redeemed_by_me = true` and `seconds_since_redeemed < 60`; a scan by `vol3` returns `already_used`, `redeemed_by_me = false`, `holder_first_name` null and `redeemed_by_name` = vol2's display name; a student with only a school-scope grant (grant one to `s2` as `zavuch` inside the test) scanning a fresh active coupon of `s3` gets `not_authorized` and the coupon stays active; as `anon`, `select description from public.campaigns` throws `42501` while selecting the listed columns of `launch` returns 1 row. Keep the existing "every attempt is logged" count correct for vol2.
- New `041-launch-p6.sql`: every DB-C, DB-R and DB-A case of docs/04 §8.2, except DB-C13 (covered by the unchanged `045`) and DB-R17 (optional, needs `dblink`). Add: a test-mode probe at the cap raises `out_of_stock`; `void_coupon` without a reason raises `reason_required`; reinstate at the cap raises `out_of_stock`; `report_scan_latency` changes only the caller's own row and only once; `report_time_to_coupon` only the owner's coupon and only once; `staff_find_coupons` rows have no `token` or `email` key; `campaign_live_stats` for a coordinator has exactly the keys `issued, redeemed, my_redeemed, blocked_repeats, per_coordinator, server_time`; NULL-gotcha regressions: a plain student calling each `staff_*` and `admin_*` RPC gets `42501`; `anon` cannot execute any of them; a school_admin's direct `update public.campaigns set max_coupons = …` changes 0 rows and `update … set mode = …` throws `42501`. Use the Basejump helpers (`tests.authenticate_as`, `tests.create_supabase_user`, `tests.authenticate_as_service_role`, `tests.clear_authentication`) and seed identifiers; for DB-C03 insert an `auth.identities` row with `provider = 'google'` and `identity_data` `{"email_verified": true}` as `postgres` (`reset role`), as the seed does.

### 5.4 `scripts/rls-smoke.ts`
After the 20-scan race, the coordinator who got `redeemed` scans again: assert `already_used` with `redeemed_by_me === true`; another coordinator: `redeemed_by_me === false` (docs/03 §19.4, Δ6 item 11).

### 5.5 Server Actions (`src/features/launch/actions.ts`, contract docs/03 §3.6)

Every action validates with zod (`src/features/launch/schemas.ts`), authorises inside, calls one RPC (or one column-granted write), returns `ActionResult` or `redirect()`s, and ends with `after(flushTelegram)` when the RPC can notify (`issue_launch_coupon`, `complete_onboarding`, `grant_coordinator`). Map DB errors with `dbError`; launch refusal keys map to the docs/04 §4.5 states, not to toasts.

| Action | Input (zod) | Calls | Success | Errors → UI |
|---|---|---|---|---|
| `startLaunchGoogle(slug, prev, formData)` | `first_name`, `last_name` trimmed 1–60; `grade` 5–11; `accept_terms === true`; `slug` `^[a-z0-9-]{2,40}$` | sets cookie `qadam_launch`, then `signInWithOAuth` (§5.8) | `redirect(data.url)` | field errors `launch.profile.errRequired` / `errConsent`; OAuth start error → `redirect('/go/' + slug + '?auth_error=google')` |
| `completeLaunchProfile(slug, prev, formData)` | same as above | `complete_onboarding({ p_role: 'student', p_first_name, p_last_name, p_grade, p_campaign_slug: slug, p_school_id: <campaign school>, p_accept_terms: true, p_privacy_version, p_locale })` (skip when already onboarded; treat `already_onboarded` as success), then `issue_launch_coupon({ p_campaign_slug: slug })` | `redirect('/me/coupon?c=' + slug)` | refusal key → state; `name_required`/`grade_required` → field errors; `rate_limited` → the rate state |
| `claimNow(slug)` | slug | `issue_launch_coupon` | `redirect('/me/coupon?c=' + slug)` | refusal key → state; network/5xx → `{ retry: true }` (client retries) |
| `reportCouponTiming({ couponId, ms, src })` | uuid; int; enum | `report_time_to_coupon`, then `track('coupon_issued', { campaign_id, provider, time_to_coupon_bucket })`: `provider` = `google` when the account's first identity is Google, else `email_code` (password and code share Supabase's `email` provider); bucket in seconds `0-30`, `30-60`, `60-120`, `120+` (P1's `*_bucket` regex) | `{ ok: true }` | ignore errors (telemetry) |
| `trackCouponScan({ result, redeemedByMe, latencyMs })` (signed in) | `scan_result` enum; boolean; int 0–60000 | `track('coupon_scan', { result, redeemed_by_me, latency_ms_bucket })`, bucket `0-600`, `600-1500`, `1500+`; never a token or code (do not widen P1's `CLIENT_EVENTS`: docs/01 marks this event server-emitted) | `{ ok: true }` | ignore errors (telemetry) |
| `createCampaign(formData)` (admin) | slug, school_id, title 3–120, `prize_label` / `redeem_location` `{ru 1–80, kk ≤ 80, en ≤ 80}`, four datetimes (Asia/Almaty → ISO `+05:00`, ends after starts), `max_coupons` 1–100000, `eligible_roles` ⊆ `{student, teacher}` (default `{student}`), `require_telegram`, `initiative_id?` | `insert` into `campaigns` (column grants; status `draft`, mode by default) | `redirect('/admin/campaigns/' + slug)` | `23505` on slug → `launch.admin.errSlugTaken`; window → `errWindow` |
| `updateCampaign(id, formData)` (admin) | same without slug and school | `update campaigns` (column grants only) | `refresh()` | `23514` (`campaigns_stock_ck`) → `errMaxBelowIssued` |
| `setCampaignSwitches({ campaignId, status?, issuancePaused? })` | — | `staff_set_campaign_switches` | `refresh()` | `forbidden`, `invalid_transition` → toast with `errors.*` |
| `grantCampaignCoordinator({ campaignId, userId })` | — | `grant_coordinator(p_user_id, 'campaign', p_scope_id, redeem_ends_at + 2 h, 'Буфет')` | `refresh()` | `target_must_be_verified_student`, `target_other_school`, `forbidden` |
| `revokeCampaignCoordinator({ grantId })` | — | `revoke_coordinator` | `refresh()` | `forbidden` |
| `issueProbeCoupon({ campaignId })` | — | `staff_issue_probe_coupon`, then `renderQrSvg(getSiteUrl() + '/coupon/' + token)` | `{ svg, shortCode }` | `campaign_closed`, `out_of_stock` |
| `findCoupons({ campaignId, query })` | 3–60 chars | `staff_find_coupons` | rows | `invalid_input` |
| `voidCoupon({ couponId, reason?, reinstate })` | reason 3–300 when voiding | `void_coupon` | `refresh()` | `reason_required`, `out_of_stock`, `invalid_transition` |
| `setCampaignMode({ campaignId, mode })` / `resetCampaignTestData({ campaignId })` (admin) | — | `admin_set_campaign_mode` / `admin_reset_campaign_test_data` | the returned counts → toast | `live_data_exists` |

`p_privacy_version` is P2's `PRIVACY_VERSION` (`src/config/legal.ts`); never hard-code a second value. Call `email_domain_allowed(email)` first in P2's `sendEmailCode` on all three screens (`/`, `/login` and `/signup` each create accounts, P2 C10) and in `signUpWithPassword`; refuse with `errors.email_domain_blocked` before any email is sent (§0 item 12).

### 5.6 Browser-side Supabase calls (the only allowed direct calls, docs/03 §1.3)
- `redeem_coupon` and `report_scan_latency` (scanner, `/coupon/[token]` «Погасить»).
- Polling: `coupons.select('status, redeemed_at').eq('id', id)` (card); `campaign_live_stats` (presenter 2 s, admin 5 s, coordinator 10 s; `src/features/launch/config.ts`).

### 5.7 Route handler `src/app/api/export/campaigns/[slug]/route.ts`
GET `?format=csv` only. `getClaims()`; 401 when signed out. Load the campaign by slug through RLS (explicit columns); `admin`, or `school_admin` of `campaign.school_id`, else 403. Rows from `staff_export_campaign` with the caller's client; `toCsv` (docs/03 §16.2, BOM, formula guard) with localized headers; headers per docs/03 §16.5: `Content-Disposition: attachment; filename="campaign-<slug>.csv"`, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex, nofollow`.

### 5.8 The launch cookie and the callback

P2 owns the cookie codec in `src/features/launch/complete-profile.ts` (server-only): `LAUNCH_COOKIE = 'qadam_launch'`, the zod `LaunchCookie` (`slug`, `first_name`, `last_name`, `grade` 5–11, `locale`, `privacy_version`), `encodeLaunchCookie` (base64url JSON) and `decodeLaunchCookie`. `startLaunchGoogle` writes **only** through `encodeLaunchCookie`, so the reader in `/auth/callback` always understands it. If P2's file lacks any of these, add them there with exactly that shape.

```ts
// src/features/launch/schemas.ts — the form (FormData: accept_terms === 'on' → true before parsing)
export const LaunchProfileInput = z.object({
  first_name: z.string().trim().min(1).max(60),
  last_name: z.string().trim().min(1).max(60),
  grade: z.coerce.number().int().min(5).max(11),
  accept_terms: z.literal(true),
})

// startLaunchGoogle (src/features/launch/actions.ts), after validation — no email, nothing else in the cookie:
import { cookies, headers } from 'next/headers'
import { LAUNCH_COOKIE, encodeLaunchCookie } from './complete-profile'
import { PRIVACY_VERSION } from '@/config/legal'
const { accept_terms: _accepted, ...profile } = parsed.data
;(await cookies()).set(LAUNCH_COOKIE, encodeLaunchCookie({ slug, ...profile, locale, privacy_version: PRIVACY_VERSION }), {
  httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 900 })
// redirectTo from the request's own origin, as P2's startGoogle: the PKCE verifier cookie is host-only (§0 item 14)
const h = await headers()
const origin = h.get('origin') ?? `https://${h.get('x-forwarded-host') ?? h.get('host')}`
const { data, error } = await (await createClient()).auth.signInWithOAuth({
  provider: 'google',
  options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(`/go/${slug}`)}` } })
if (error || !data?.url) redirect(`/go/${slug}?auth_error=google`)
redirect(data.url)
```

`completePendingLaunchProfile(supabase, next)` (P2's file and signature; verify, complete if missing): read `qadam_launch`, **always** delete it; ignore it when undecodable, expired or when `/go/${slug}` differs from `next`; when `profiles.onboarded_at` is null, call `complete_onboarding` exactly as `completeLaunchProfile` does; never throw (log `{ scope, code }` only, never names). `/auth/callback` must keep docs/03 §5.3's launch branch: failures with `next=/go/…` go to `/go/<slug>?auth_error=other_browser` (`['pkce_code_verifier_not_found', 'flow_state_not_found', 'flow_state_expired', 'bad_code_verifier'].includes(error.code ?? '')`; §0 item 15) or `?auth_error=google` (other errors, missing `code`), never `/login`.

### 5.9 Pure modules (unit-tested, no React)
- `src/features/launch/parse-code.ts`: `parseCouponCode`, `isRegistrationQr` (docs/04 §5.3, verbatim). `parseScanPayload` (docs/03 §17.5) delegates coupon parsing to it.
- `src/features/launch/scan-contract.ts`: `ScanResult`, `ScanReason`, `RedeemRow`, `ResultScreen`, `screenFor` (docs/04 §5.9, verbatim).
- `src/features/launch/state.ts`: `deriveCampaignState(campaign, now)` (docs/04 §5.1 order) and `couponViewState(coupon | null, campaign, serverNow)`: with a coupon → `redeemed` | `void` | `ended` (active and `serverNow ≥ redeem_ends_at`) | `active`; without → `not_started` | `issuing` (open) | `out_of_stock` | `paused` | `issuing_ended` (also stopped) | `not_found`. Refusal states come from RPC keys, not from this function.
- `src/features/launch/redeem.ts`: `redeemWithRetry(supabase, value)`: 3 attempts, 8 s timeout each (`AbortController` + `.abortSignal()`), waits from `RETRY_BACKOFF_MS = [500, 1000, 2000]` between attempts (3 attempts use the first two), same value every time; `status === 401` or `PGRST301` → `supabase.auth.refreshSession()` before the next attempt (refresh failure → `/login?next=/scan`); message `rate_limited` → `{ kind: 'rateLimited' }` at once; all failed → `{ kind: 'timeout' }`; success → `{ kind: 'row', row, ms }`.
- `src/components/qr/use-qr-scanner.ts` exports a pure `createDeduper(ms)` used by the hook (`dedupeMs = 4000`).
- `src/features/launch/time.ts`: `formatClock(iso)` = HH:MM in `Asia/Almaty`, `hourCycle: 'h23'` (digits only, safe on the client; docs/04 §0.3).
- `src/features/launch/inapp.ts` (P2): `inAppStatus`, `chromeIntentUrl`; add any docs/04 §8.2 vector its tests miss.
- `src/features/launch/config.ts`: every interval and threshold of docs/04 (polls 2/5/10 s, card 4 s for 180 s then 15 s, dedupe 4 s, timeout 8 s, checking 300 ms, slow 4 s, auto-return 2.5 s, given-by-you 60 s, cookie 900 s, Google recovery 180 s).

### 5.10 Load-test kit (docs/04 §8)
- `scripts/launch/seed-load.ts <redeem|claim|smoke>`, three targets: local `pnpm exec tsx --env-file=.env.local scripts/launch/seed-load.ts redeem` (refuses unless `SUPABASE_URL` is local); staging `pnpm exec tsx --env-file=.env.staging.local scripts/launch/seed-load.ts redeem --target=staging --confirm-ref=<staging ref>`; production, `smoke` only: `pnpm exec tsx --env-file=.env.prod.local scripts/launch/seed-load.ts smoke --campaign=binom --target=prod --confirm-ref=<prod ref>`. A hosted run refuses unless `--confirm-ref` equals the project ref in `SUPABASE_URL`; `redeem` and `claim` refuse `--target=prod`; like P1's `seed-hosted.ts`, it prints the target URL and waits for `yes`. `redeem` and `claim` create campaign `load-<base36 time>` directly with the secret key (`live`, `test`, windows now − 1 h … now + 2 h; `max_coupons` 1000 for `redeem`, 250 for `claim`); users via `auth.admin.createUser({ email, password, email_confirm: true })` (`load-coord-N`, `load-holder-NNN`, `load-claim-NNN` `@example.com`); makes them onboarded, school-verified students with secret-key updates of `profiles` and `profile_private` (never through the campaign, so no coupons appear); inserts the 5 campaign grants directly into `coordinator_grants`; for `redeem` inserts 300 coupons directly (`randomBytes(16).toString('base64url')`, Crockford short code from 5 random bytes, `is_test: true`) and sets `issued_count = 300`. `smoke` (docs/04 §8.6) works inside the existing campaign `--campaign=<slug>` and refuses unless it is `live`, in mode `test`, with its redeem window open now, `max_coupons` null or ≥ 30 and no coupons or scans yet (the operator first saves the stats JSON, runs «Сбросить тестовые данные», raises «Сколько купонов» and opens «Приём в буфете» around now); it creates 5 `load-coord-N` and 30 `load-holder-NNN` users the same way (students of the campaign's school), their 5 campaign grants (expiring in 2 h) and 30 test coupons (`issued_count = 30`); items: 5 herd tokens scanned by all 5 scanners first, then 25 pool tokens once each (no duplicates, no retries; the docs/04 §8.3 input mix). Every mode signs in the 5 scanners for JWTs, writes `tests/load/.out/{items,scanners,meta}.json` per docs/04 §8.3 item 4 with `meta.expect = { redeemed, used_other, used_self, scan_rows }` (`redeem` 300 / 130 / 30 / 460, `smoke` 30 / 20 / 0 / 50) and prints the exact `k6 run` and `psql … -f tests/load/assert.sql` command lines for this seed. If the Admin API rejects `@example.com`, record it in `PROGRESS.md` and ask the owner.
- `tests/load/redeem.js` + `tests/load/assert.sql`: docs/04 §8.3, verbatim except the expected counts (§0 item 16): `redeem.js` builds its `count==` thresholds from `meta.expect` (read with `open('./.out/meta.json')` in the init context); `assert.sql` takes `-v coupons=… -v scans=… -v self=…` in place of 300 (rows A and H), 460 (C) and 30 (G) and expects `cardinality(:'herd'::text[])` herd coupons in row E. Keep the documented `per-vu-iterations` fallback if `iterationInTest` is rejected.
- `tests/load/auth-burst.js` (LT-3, docs/04 §8.5: 300 password sign-ins, `constant-arrival-rate` 5/s for 60 s, 429 → 1.5–3 s jittered retry ×3, saves tokens to `.out/claim-tokens.json`), `tests/load/claim.js` + `tests/load/assert-claim.sql` (LT-2, §8.4), `tests/load/poll-soak.js` (LT-4, §8.6).
- `scripts/launch/cleanup-load.ts` (the same `--target` / `--confirm-ref` guards): deletes every `load-*@example.com` user (`auth.admin.deleteUser`, cascades) and every `load-*` campaign (secret key; cascades coupons, scans, grants, claim keys). With `--campaign=<slug>` it touches only that campaign: first the `coupon_scans` rows its `load-*` users made there (deleting the users would only null `scanned_by`), then those users (their coupons and grants cascade), then it recounts the campaign's `issued_count` and `redeemed_count` by the counting rule (§5.1); it never deletes or otherwise edits the campaign.
- Run LT-1 and LT-2 locally now as a script check (raise the local limits in `supabase/config.toml` `[auth.rate_limit]` first; key names per CLI v3), and `smoke --campaign=launch` once (after «Сбросить тестовые данные» on `/admin/campaigns/launch` as `admin`; `pnpm db:reset` afterwards) so the command P7 runs on production is tested; the P0 gates run on staging when the owner provides access. Record every run (date, environment, k6 summary, SQL rows) in `PROGRESS.md`.

### 5.11 Rehearsal kit (`docs/launch-kit/`, operations material, not deployed)
- `print.html`: one static page (inline CSS with the brand tokens and Inter with a system fallback, `@page` A4, page breaks; no framework, no network) holding, in Russian and verbatim from docs/04: 6 coordinator cards, 2 buffet cards and 1 presenter cue card (§2.7, A6, four per A4 sheet); 5 lane posters «Покажи QR из Qadam → получи позицию» with lane numbers 1–5 (§1.7); 5 paper-mode lane sheets with the columns «№ · Код (8 символов) · Имя · Время · Отметка после ввода» (§6.2); 20 tester cards T1–T20 (§9.3); the measurement sheet (§9.6) and the drill list DR-01…DR-13 (§9.4) with blank result columns. A tiny inline script replaces `<domain>` with the `?domain=` query value (default `qadam.vercel.app`).
- `README.md`: one page that points to docs/04 §7.3–§7.6, §9 and §10 instead of copying them, plus the exact commands, local, staging and the production smoke (§5.10): `seed-load.ts`, each `k6 run`, `psql … -f tests/load/assert*.sql`, `cleanup-load.ts`, the rate-limit read-back `curl` of docs/04 §3.4, and where results go (`PROGRESS.md`). The A4 `/go` poster comes from `/admin/campaigns/<slug>/screen?print=1`.

## 6. Screens, routes and components

Shared rules (docs/04 §4.0): focused flows without the tab bar for `/go`, `/me/coupon`, `/coupon/[token]`, `/scan`; `LanguageSwitcher` on `/go` and the presenter screen; time from database timestamps in `Asia/Almaty`; month names formatted on the server; ICU plurals; scan results `role="alert"` with focus on their button; tap targets ≥ 44 px; under `prefers-reduced-motion` counters jump and the card flips instantly. Test ids follow docs/03 §3.9; the ones named below are required.

**`src/app/(public)/go/[slug]/page.tsx`** · Server Component, dynamic, `noindex`; preconnect to the Supabase origin; no third-party scripts.
- Data: `campaigns` (the anon column list + `schools(name_ru, name_kk, name_en)`), `deriveCampaignState`, `supabase.auth.getUser()`; signed in → own coupon for the campaign (RLS) and `profiles.onboarded_at`, `profile_private.first_name/last_name`. A GET never issues.
- Branches (docs/04 §3.8, §4.2): signed out → landing (`HeroBlock size="compact"` art `gift`, `Logo`, `LanguageSwitcher`; eyebrow `Tag`, title, body, remaining `Tag` when `max_coupons` is set, the form, ink `GoogleButton` as the form's only submit, the FAQ line, ghost «Уже есть аккаунт? Войти», «Как это работает» rows with `nametag`, `key`, `gift` at 40, `PartnerSeals` with a text fallback until P7 uploads seals, `TextLink` «Я учитель»); holds a coupon → `redirect('/me/coupon?c=' + slug)`; not onboarded → «Последний шаг» (art `nametag`, ink «Получить купон»); onboarded, no coupon → `<ClaimNow/>`; refusal → `CouponStateView`. State variants per docs/04 §4.2 (`hourglass` for ended/stopped, `out_of_stock` → ink «Зарегистрироваться» → `/signup?role=student`). Test mode → `warning-soft` ribbon. Signed in → `launch.go.signedInAs` with P2's sign-out.
- Form: native inputs so it works before hydration: `TextField` `first_name` (`autocomplete="given-name"`), `last_name` (`family-name`) with the hint, `NumberTile size="sm"` 5–11 as native radios `name="grade"`, the school `ListRow` with ghost «Я не из {school}» → `/signup`, `Checkbox name="accept_terms"` whose {terms}/{privacy} links are real `href`s enhanced to open P2's legal `Sheet`. `useActionState(startLaunchGoogle.bind(null, slug))`; pending label «Открываем Google…», after 10 s «Сеть медленная — не закрывай страницу.»; the client submit handler writes `sessionStorage['qadam:google_started_at']`.
- Client islands: `InAppGate` (P2's `inAppStatus`; when `blocksGoogle`, hide the form and open P2's sheet with `launch.inapp.*` copy and `{app}` or `appFallback`); `AuthNotice` (`?auth_error` + recovery rule); `GoAttribution` (first visit: `localStorage['qadam:go:<slug>'] = { src, t0 }`, `src` from `?src=` ∈ `screen` (default) | `poster` | `link` | `inapp`).
- `<ClaimNow/>`: a `<form action={claimNow}>` with a visible fallback button; auto-`requestSubmit()` once on mount; «Готовим купон…»; on `{ retry: true }` retries with 1.5–3 s jitter up to 3 times showing «Много желающих — ещё пара секунд…», then `ui.retry`; for `not_started` it counts down from the server time and submits once at zero.
- Weight: ≤ 150 KB transferred on first load (Lighthouse "Slow 4G", record it); the `gift` image ≤ 25 KB (if `public/art/gift.webp` is larger, add a 256 px `gift-256.webp` through `scripts/convert-art.mjs` and use it only here).
- Desktop: `SplitLayout panel="half"` with `gift` 420 and supports `mug`, `cake`.
- Test ids: `go-landing`, `go-form`, `go-first-name`, `go-last-name`, `go-grade-<n>`, `go-consent`, `go-google-submit`, `go-have-account`, `go-test-ribbon`, `go-auth-notice`, `go-inapp-sheet`, `go-last-step`, `go-claiming`, `go-state` (`data-state`).

**`src/app/(app)/me/coupon/page.tsx`** · Server Component, focused, `MomentLayout` on violet; `requireViewer()`.
- Data: the campaign for `?c=` (else the newest coupon of a live campaign; none at all → `redirect('/home')`), the own coupon (`id, token, short_code, status, issued_at, redeemed_at, is_test, campaign_id`), `profile_private.first_name`, `profiles.grade`; QR via `renderQrSvg(getSiteUrl() + '/coupon/' + token)`; times formatted on the server; `serverNow`.
- No coupon and state `issuing`/`not_started` → `<ClaimNow/>`; other states → `CouponStateView` (docs/04 §4.5 table; its actions are white `Button`s, the primary on violet per docs/02 §1.2 and §7.25; art `party` redeemed, `hourglass` time states, `lock` refusals and void).
- `CouponCard` (client, docs/02 §5.7.8): `QRCard` 264 (≥ 240) with `launch.coupon.qrAlt`, the backup code `XXXX-XXXX` (`tabular-nums tracking-code`), holder line `launch.coupon.holder` (`{grade}` from `formatGrade`), live clock (server offset, 1 s tick), «● Активен» chip, valid-until line, «ТЕСТ» ribbon in test mode, footnotes (`activeBody`, `singleUse`, `saved`, `brightness`, `anyDevice`), ghost «Не ты? Выйти». Behaviour per docs/04 §5.10 items 3–8: polling via `usePolling` (pause hidden, stop on redeemed/void), flip + `navigator.vibrate?.(60)`, `ended` from the server offset, `localStorage['qadam:coupon:v1:<slug>']` written after every successful render with exactly the docs/03 §11.4 shape, offline banner on failed polls, Wake Lock while visible and active (re-acquire on `visibilitychange`), `reportCouponTiming` once when `qadam:go:<slug>` exists (then delete that key). Verify `public/offline.html` renders this key's `qr_svg` (only strings that start with `<svg`).
- Test ids: `coupon-card`, `coupon-card-status` (`data-status`), `coupon-qr`, `coupon-short-code`, `coupon-holder`, `coupon-offline-banner`, `coupon-state` (`data-state`).

**`src/app/(public)/coupon/[token]/page.tsx`** · Server Component, `noindex`, headers from P1 (verify with `curl -I`).
- Data: `coupon_public_info(p_token)`. `is_mine` → own coupon row by token through RLS (`coupons.select('campaign_id, campaigns(slug)')`) → `redirect('/me/coupon?c=' + slug)`. `can_redeem` → «Погасить купон?» + coordinator body + ink «Погасить» (client: `redeemWithRetry` → `ScanResult`) + ghost «Открыть сканер» → `/scan?c=…`. A scanner of the campaign with `status = 'redeemed'` → `ScanResult` `used` with the time (no coordinator line, no RPC); `void` → `ScanResult` `void`. Everyone else → centred card, art `gift`, «Это купон {brand}» + body + `about`; no rows → «Купон не найден…».
- Test ids: `coupon-info`, `coupon-info-redeem`, `coupon-info-not-found`.

**`src/app/(app)/scan/page.tsx`** · `requireViewer()`; `export const viewport = { themeColor: '#0B0B0F' }`; focused; no hash routing.
- Server (§0 item 11): live campaign-scope grants from `getViewer().liveGrants` + their campaigns (explicit columns, `status = 'live'`); `admin` → every live campaign (in test or live mode). Without `?initiative=`:
  - At least one campaign → coupon mode: one campaign (or a valid `?c=`) is selected; several and no valid `?c=` → picker (`ListRow` per campaign, subtitle `launch.home.coordCard`). When P3's `getLiveScanTargets(viewer)` (`src/features/profile/queries.ts`) is also non-empty, the picker and the explainer carry a secondary `TextLink` labelled `attendance.mark` («Отметить участников», docs/01 §11.6): one target → `/scan?initiative=<id>`; several → P3's `ScanTargetPicker` in a `Sheet` (if P3 runs after P6, P3 adds this link).
  - No campaign but `getLiveScanTargets(viewer)` non-empty → P3's branch, untouched: one target `redirect('/scan?initiative=<id>')`, several P3's «Выбери акцию» picker (`ScanTargetPicker`, test id `scan-target-picker`).
  - Otherwise → no-grant state (art `lock`, ink «На главную» → `roleHome`).
  `?initiative=` belongs to P3's attendance mode. If P3 has not run, there are no attendance branches and `?initiative=` shows the no-grant state (§1).
- Client container (`CouponScanner`): `ScannerView mode="coupon"` (docs/02 §5.7.9) with its strings passed through P3's `labels` prop (`launch.scan.*`): explainer (violet tile 148 with art `pegboard` 96 per docs/02 §7.26; docs/04 §4.0 names `phone`, but docs/02 owns the art map) → `getUserMedia` per docs/04 §5.9 rule 1; denied/no camera/busy states; iOS tip `launch.scan.camIosTip` on iOS and as a `Notice` in standalone mode; decode every 120 ms via `useQrScanner` (native `BarcodeDetector` when it supports `qr_code`, else the lazily loaded ponyfill from `/vendor/zxing/<ZXING_WASM_VERSION>/`); pause decoding while a result, sheet or manual entry is open; `parseCouponCode` / `isRegistrationQr` locally (no network for non-coupons); `createDeduper(4000)`; offline → full-screen pause; `redeemWithRetry` with «Проверяем…» after 300 ms and «Сервер отвечает медленно…» after 4 s; timeout → `Sheet` «Нет ответа от сервера» (ink «Повторить», ghost «Отмена»); `ScanResult` from `screenFor(row)`; one haptic (`60` / `[80, 60, 80]`); optional WebAudio beep (off by default); fire-and-forget `report_scan_latency(scan_ref, decode→render ms)` and the `trackCouponScan` action (§5.5); Wake Lock while visible; torch only when `track.getCapabilities?.().torch === true` (state in React); connection chip «{ms} мс» (green < 600, amber < 1500, red otherwise or after a failure); bottom panel counters from `campaign_live_stats` every 10 s plus a local `mine` increment on green; settings `Sheet` (`Toggle` sound, `Toggle` auto-return) in `localStorage['qadam-pref:scan']` (a device preference that survives sign-out, P2's `qadam-pref:*` rule); «Моя смена» `Sheet` (`SummaryCard`, `ProgressBar`, «Команда» `ListRow`s with lilac initials, «Последние сканы» from memory with `StatusPill`s, ink «К сканеру»).
- Manual entry: `Sheet` with `CodeField mask="coupon"` (`autoCapitalize="characters"`, `autoComplete="off"`, `spellCheck={false}`, `maxLength={9}`, dash after 4, O→0, I/L→1, U rejected) and ink «Проверить».
- e2e hook: when `process.env.NEXT_PUBLIC_E2E === '1'`, register `window.__qadamScan(text)` that feeds the decode handler even when the camera is not running.
- Desktop (≥ 1200 px with a fine pointer): «Сканер работает на телефоне» + `QRCard` of `${getSiteUrl()}/scan`.
- `ScanResult` (`src/components/qr/scan-result.tsx`, docs/02 §5.0.1, §5.7.10): one solid fill, white glyph 120, `text-title-xl` headline, details, one white `lg` button, no pattern, no transition; valid auto-returns after 2.5 s with the countdown ring unless auto-return is off; copy keys referenced statically (a `switch`), so `pnpm i18n:check` sees them.
- Test ids: `scan-no-grant`, `scan-picker`, `scan-explainer`, `scan-manual-open`, `scan-manual-input`, `scan-manual-submit`, `scan-counters`, `scan-checking`, `scan-timeout-sheet`, `scan-offline`, `scan-result-<screen>` (`valid`, `given-by-you`, `used`, `unknown`, `registration-qr`, `void`, `closed`, `no-access`, `slow-down`), `scan-result-button`, `scan-test-pill`, `scan-shift-sheet`.

**`src/app/(app)/(admin)/admin/campaigns/page.tsx`** · admin: every campaign; school_admin: `school_id = viewer.schoolId` (non-draft rows of every school are readable, so filter in the query). `DataTable` on desktop, `ListRow`s on mobile: title, slug, school, status and mode `StatusPill`s (docs/02 §8.6), state, `issued/max`. `EmptyState` when none. «Новая кампания» (admin only) opens a `Sheet`/`Dialog` with the §7.2 fields → `createCampaign`. Test ids `campaign-new`, `campaign-row` (`data-id`).

**`src/app/(app)/(admin)/admin/campaigns/[slug]/page.tsx`** · `BentoGrid` on mist (docs/02 §7.28; mobile stacks the cards in this order):
1. «Статус» (violet hero): mode and status pills, state label, the `/go` link, white «Открыть экран презентации», soft switches by state, each behind a `ConfirmSheet` (pause, stop with docs/04 copy; start, resume, reopen with the §7 keys) → `setCampaignSwitches`.
2. «Живая статистика»: `LiveCounter`s (`aria-live="polite"`) for `new_accounts`, `issued` of `max`, `redeemed`, `blocked_repeats`, scans per minute (`scans_5m / 5`), `scan_ms_p95`; `StatTile`s for redemption rate, `unknown_codes`, `time_to_coupon_ms_p50`, `redeemed_last_5m / 5`, `by_provider`, `by_source`; an `issued_per_minute` sparkline (`role="img"` with an `aria-label` stating the numbers); (Should) «Последние сканы»: the last 20 `coupon_scans` rows through RLS (`id, scanned_at, result, reason, scanned_by, is_test`) + coordinator display names. Poll 5 s.
3. «Координаторы»: campaign-scope grants (RLS) + `profiles` (display name, grade) + `per_coordinator` (last scan, count); «Отозвать»; «Добавить координатора» (`SearchField` over the school's verified students: `profiles.select('id, display_name, grade')` filtered by school, `role = 'student'`, `school_verified_at` not null, `display_name ilike`) → `grantCampaignCoordinator`; helper when < 6 live grants.
4. «Проверка перед стартом»: «Создать тестовый купон» → `QRCard` with the probe SVG and code + `probeBody`.
5. «Найти купон»: `SearchField` (≥ 3 chars) → rows (first name + initial, grade, code, status pill, times, coordinator) with «Аннулировать» (`ConfirmSheet` with a reason `TextField`) and, for `admin` on void rows, «Восстановить».
6. «Настройки» (admin only): the §7.2 fields → `updateCampaign`; slug, school and mode are not editable here.
7. «Опасная зона» (admin only): «Перевести в боевой режим» and «Сбросить тестовые данные», each behind a `ConfirmSheet` showing the counts it deletes (`count: 'exact', head: true` on `is_test` coupons and scans).
8. «Экспорт»: «Экспорт CSV» (link to the route handler) and «Скачать статистику (JSON)» (client Blob of the latest payload, `campaign-<slug>-stats-<HHMM>.json`).
- Test ids: `campaign-status`, `campaign-switch-<start|pause|resume|stop|reopen>`, `campaign-live-stats`, `campaign-coordinators`, `campaign-add-coordinator`, `campaign-probe`, `campaign-find`, `campaign-find-row` (`data-id`), `campaign-settings`, `campaign-danger`, `campaign-export-csv`, `campaign-export-json`.
- Guard (§0 item 10): keep P2's `(admin)` layout as it is: it admits `admin` and `school_admin`, and every other role gets `NoAccessScreen reason="wrongRole"` in its own shell (P2 §5.5, C7). Keep P2's `isAdmin` checks on `/admin`, `/admin/schools`, `/admin/invites` (P7's `/admin/partners` follows them): they render `NoAccessScreen` and never redirect. Only the three campaign pages (`/admin/campaigns`, `/admin/campaigns/[slug]`, `…/screen`) add a school_admin branch: their own school → the page in the viewer's own shell (the teacher shell) without the admin-only parts; another school's campaign → `NoAccessScreen`. No `requireRole` here (it redirects).

**`src/app/(app)/(admin)/admin/campaigns/[slug]/screen/page.tsx`** · admin or the school's school_admin. Render as a fixed full-viewport surface above the shell (`fixed inset-0 z-(--z-fullscreen)`, `data-presenter` so `html:has([data-presenter])` scales the root font), so the admin layout needs no change. Server: QR SVG of `${getSiteUrl()}/go/<slug>` (`margin: 4`, ECC M; production encodes the canonical `NEXT_PUBLIC_SITE_URL`, a preview its own branch URL so the phone QA of §9 can run there; §0 item 13), the campaign row, and every headline in the active locale plus the second school language (ru → kk, kk → ru, en → ru) via `getTranslations({ locale, namespace: 'launch.screen' })` (P1's `src/i18n/request.ts` uses the explicitly requested locale when it is valid; check it renders the second language before building on it). Client: poll `campaign_live_stats` every 2 s while visible; layout and states per docs/02 §7.29 and docs/04 §4.1 (`RepsPattern` left half, white QR tile ≥ 65vh, URL in `text-title-l`, `urlHint`, `wifiHint`; right half: `Logo`, `PartnerSeals`, test pill or «LIVE», `text-display-xl` headline, second-language line, sub-line, three `LiveCounter size="title-xl"` with `aria-live` off, the bar with «{n} осталось», footer); toasts from deltas; stale indicator after 10 s; keys F/Q/C (`cameraHint` under the QR in Q mode). `?print=1` (Should): A4 `@page` poster with the `?src=poster` QR (print it from production only). Test ids `presenter-screen`, `presenter-qr`, `presenter-counter-registered|issued|redeemed`, `presenter-stale`, `presenter-state` (`data-state`).

**Entries:** Home pill rule 2, rule 1 for campaign grants and, if missing, the rest of rule 1 and the Profile «Сканер» row (§1 table); P2's `FinishProfileCard` for launch accounts (P6-S21); `/teacher/school?view=campaigns` if missing.

## 7. Copy (i18n)

Add RU first, then EN and KK; every KK string goes to `messages/kk.review.md` with its RU source. Students are «ты», staff «вы»; past tense gender-neutral. Messages never contain the product name: write «Qadam»/«Қадам» from the docs as `{brand}` (AGENTS.md › i18n). Client components see only the namespaces in `src/i18n/client-namespaces.ts`: append `launch` there in the commit that adds the first client component calling `useTranslations('launch.…')` (`CouponCard`, `CouponScanner`, `ScanResult`, the presenter and admin islands); the `/go` islands may take their strings as props from the server page instead, if `launch` in the root provider would push `/go` past its 150 KB budget.

1. **Every `launch.*` key in docs/04 §4.1–§4.10, verbatim** (`launch.screen`, `launch.go`, `launch.inapp`, `launch.profile`, `launch.coupon`, `launch.couponInfo`, `launch.scan`, `launch.result`, `launch.shift`, `launch.home.coordCard`, `launch.admin`), **except** `launch.home.scannerCta`, `launch.home.couponCta` (the Home pill uses `home.cta.scanner` / `home.cta.coupon`) and `launch.coupon.telegram` (P7 adds it with its button). Copy RU, KK and EN exactly as the docs/04 tables give them; the L4 and L5 headlines are kept word for word. One wording change (§0 item 17): admin strings call a launch campaign «кампания», never «акция»: `launch.admin.newCampaign` «Новая кампания» · «Жаңа науқан» ⚑ · "New campaign"; `launch.admin.stop` «Остановить кампанию» · «Науқанды тоқтату» ⚑ · "Stop the campaign"; `launch.admin.stopTitle` «Остановить кампанию?» · «Науқанды тоқтату керек пе?» ⚑ · "Stop the campaign?"; `launch.admin.reopen` «Возобновить кампанию» · «Науқанды қайта бастау» ⚑ · "Reopen the campaign". Student and coordinator strings keep «акция» («Акция завершена», `launch.home.coordCard`, `launch.result.*`).
2. **Error copy** (`errors.*`, docs/03 §8.13 Δ6; shown on the shared «вы» screens `/`, `/login` and `/signup`, while students on the launch screens see the `launch.coupon.blocked*` state instead): `email_domain_blocked` «Временные почтовые ящики не подходят. Войдите через Google или укажите свою почту.» · «Уақытша пошта жәшіктері жарамайды. Google арқылы кіріңіз немесе өз поштаңызды көрсетіңіз.» ⚑ · "Temporary inboxes aren't accepted. Sign in with Google or use your own email."; `live_data_exists` «Есть боевые купоны — вернуть тестовый режим нельзя.» · «Нақты купондар бар — тест режиміне қайту мүмкін емес.» ⚑ · "Live coupons exist — you can't switch back to test mode."
3. **New keys** (RU · KK ⚑ · EN):

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `launch.coupon.qrAlt` | QR-код купона | Купонның QR-коды | Coupon QR code |
| `launch.coupon.active` | Активен | Белсенді | Active |
| `launch.screen.qrAlt` | QR-код для регистрации | Тіркелуге арналған QR-код | Sign-up QR code |
| `launch.scan.settings` | Настройки | Баптаулар | Settings |
| `launch.scan.autoReturn` | Автопереход к камере | Камераға автоматты оралу | Return to camera automatically |
| `launch.scan.desktopBody` | Открой эту страницу на телефоне | Бұл бетті телефоннан аш | Open this page on your phone |
| `launch.admin.listTitle` · `.empty` | Кампании · Кампаний пока нет. | Науқандар · Әзірге науқан жоқ. ⚑ | Campaigns · No campaigns yet. |
| `launch.admin.cardStatus` · `.cardStats` · `.cardCoordinators` · `.cardProbe` · `.cardSettings` · `.cardDanger` · `.cardExport` | Статус · Живая статистика · Координаторы · Проверка перед стартом · Настройки · Опасная зона · Экспорт | Күйі · Тікелей статистика · Үйлестірушілер · Бастау алдындағы тексеру · Баптаулар · Қауіпті аймақ · Экспорт | Status · Live statistics · Coordinators · Pre-start check · Settings · Danger zone · Export |
| `launch.admin.stateOpen` · `.stateNotStarted` | Выдача идёт · Ещё не началась | Купон беріліп жатыр · Әлі басталған жоқ | Issuing · Not started yet |
| `launch.admin.goUrl` | Ссылка для учеников | Оқушыларға арналған сілтеме | Student link |
| `launch.admin.fieldSlug` · `.fieldTitle` | Адрес ссылки (/go/…) · Название | Сілтеме мекенжайы (/go/…) · Атауы | Link address (/go/…) · Title |
| `launch.admin.fieldPrize` · `.fieldLocation` | Что выдаём (RU · KK · EN) · Где выдаём (RU · KK · EN) | Не беріледі (RU · KK · EN) · Қайда беріледі (RU · KK · EN) | Item (RU · KK · EN) · Where (RU · KK · EN) |
| `launch.admin.fieldRegistration` · `.fieldRedeem` | Выдача купонов: с — по · Приём в буфете: с — по | Купон беру: басы — соңы · Буфетте қабылдау: басы — соңы | Coupon issuing: from — to · Redemption: from — to |
| `launch.admin.fieldStock` · `.fieldStockHint` | Сколько купонов · Порций в буфете минус 5 %. | Купон саны · Буфеттегі порция саны минус 5 %. | Number of coupons · Buffet units minus 5%. |
| `launch.admin.fieldRoles` · `.fieldTelegram` · `.fieldInitiative` | Кто может получить · Только с Telegram · Акция координаторов (часы) | Кім ала алады · Тек Telegram арқылы · Үйлестірушілер акциясы (сағаттар) | Who can get one · Telegram only · Coordinators' action (hours) |
| `launch.admin.create` · `.save` | Создать · Сохранить | Құру · Сақтау | Create · Save |
| `launch.admin.errSlugTaken` · `.errWindow` · `.errMaxBelowIssued` | Такой адрес уже занят. · Окончание должно быть позже начала. · Нельзя меньше уже выданных: {issued}. | Бұл мекенжай бос емес. · Аяқталуы басталуынан кейін болуы керек. · Берілгеннен аз болмайды: {issued}. | That address is taken. · The end must be after the start. · Can't be lower than already issued: {issued}. |
| `launch.admin.startTitle` · `.startBody` | Запустить кампанию? · Ссылка /go/{slug} откроется для учеников. | Науқанды іске қосу керек пе? ⚑ · /go/{slug} сілтемесі оқушыларға ашылады. | Start the campaign? · The /go/{slug} link opens for students. |
| `launch.admin.resumeTitle` · `.reopenTitle` · `.reopenBody` | Возобновить выдачу купонов? · Возобновить кампанию? · Выдача и сканер снова заработают в окнах кампании. | Купон беруді жалғастыру керек пе? · Науқанды қайта бастау керек пе? ⚑ · Купон беру мен сканер науқан уақытында қайта жұмыс істейді. ⚑ | Resume issuing coupons? · Reopen the campaign? · Issuing and scanning work again within the windows. |
| `launch.admin.voidCta` · `.voidReason` · `.reinstate` | Аннулировать · Причина · Восстановить | Жою · Себебі · Қалпына келтіру | Cancel coupon · Reason · Reinstate |
| `launch.admin.studentSearch` · `.lastScan` | Найти ученика · Последний скан: {time} | Оқушыны табу · Соңғы сканерлеу: {time} | Find a student · Last scan: {time} |
| `launch.admin.scansCount` | {n, plural, one {# скан} few {# скана} many {# сканов} other {# скана}} | {n, plural, other {# сканерлеу}} | {n, plural, one {# scan} other {# scans}} |
| `launch.stats.registered` · `.issued` · `.remaining` · `.redeemed` | Регистраций · Выдано купонов · {n} из {max} · Осталось · Погашено | Тіркелулер · Берілген купондар · {max} ішінен {n} · Қалды · Өтелді | Sign-ups · Coupons issued · {n} of {max} · Left · Redeemed |
| `launch.stats.rate` · `.blocked` · `.unknown` | Дошли до буфета · Повторов заблокировано · Неизвестных кодов | Буфетке жеткендер · Бұғатталған қайталаулар · Белгісіз кодтар | Reached the buffet · Repeats blocked · Unknown codes |
| `launch.stats.latency` · `.ttc` · `.throughput` · `.scansPerMin` | Проверка купона p50 / p95 · От QR до купона · Погашений в минуту · Сканов в минуту | Купонды тексеру p50 / p95 · QR-дан купонға дейін · Минутына өтеу · Минутына сканерлеу | Coupon check p50 / p95 · QR to coupon · Redemptions per minute · Scans per minute |
| `launch.stats.provider` · `.source` · `.curve` | Google / почта · Откуда пришли · Выдача по минутам | Google / пошта · Қайдан келді · Минут бойынша беру | Google / email · Where they came from · Issued per minute |

Home pill rule 2: its title is docs/02 §7.5's «Твой купон в буфет готов» · «Буфет купоның дайын» · "Your buffet coupon is ready", stored next to P2's rule-1 title key and named the same way; the button is `home.cta.coupon` (docs/01 §11.5). The grade in holder lines comes from P2's `formatGrade` (`common.gradeLabel`). The bell's `coupon.issued` kind (N-21) is registered by P3 in `src/features/notifications/kinds.ts` with its `notifications.coupon_issued.*` copy (docs/01 §11.11); P6 does not register it again (if P3 has not run yet, P3 adds it together with the bell). The printed kit (`docs/launch-kit/`) is an operations document in Russian (docs/04 §2.7), not UI, so it is exempt from the messages files.

## 8. Security, privacy and performance checklist for this phase

- [ ] RLS: campaign INSERT/UPDATE admin only; `campaigns` select by column lists (no `description`, `created_by`); `coupons` readable by owner and admin only; `coupon_scans` by own scans, the school's school_admin, admin; `private.blocked_email_domains` RLS on, no grants. Every client query on `campaigns` names its columns.
- [ ] Functions: all `security definer`, `set search_path = ''`, `auth.uid()` first, null-safe permission tests, machine-key errors; revoked from `public`/`anon`; guest allowlist exactly 10 (test 001); `redeem_coupon` re-granted after the recreate.
- [ ] Scanning rights: only live campaign-scope grants and `admin` (R2); school-scope grants, teachers and school_admins get `not_authorized`; nobody redeems their own coupon.
- [ ] Exactly once: row lock in `redeem_coupon`, `coupon_scans_one_redeemed`, the transition trigger, no optimistic green, no offline queue (LT-1 proves it).
- [ ] PII (N6, N9): holder first name + grade only on the two green screens; no holder data in `coupon_scans`; counts only on the presenter screen; CSV and find results without tokens and emails; tokens never in analytics, logs or URLs other than the coupon QR; `qadam_launch` holds a minor's names ≤ 15 min, httpOnly, never logged, deleted by the callback; error logs carry codes only; no class letters, no birth year.
- [ ] Indexing and caching: `/go` and `/coupon/*` `noindex` (meta + `X-Robots-Tag`) and crawlable; `/coupon/*` `private, no-store` + `no-referrer`; `/scan`, `/me`, `/admin` disallowed in `robots.txt`; nothing authenticated in the service worker.
- [ ] GET safety: `/go`, `/coupon/[token]` and every page GET are side-effect free (link previews, prefetch).
- [ ] Rate limits: `issue_launch_coupon` 20/10 min, `redeem_coupon` 120/min, `redeem_coupon_short` 30/min; the scanner's slow-down screen; Auth limits raised by the owner before D7 (read back per docs/04 §3.4).
- [ ] Secret key only in `scripts/launch/*`; `tests/load/.out/` git-ignored; synthetic users only `@example.com`; hosted runs only with `--target` + a matching `--confirm-ref`; P6 runs no load script on production (the T−1 smoke is P7's, `smoke` mode only).
- [ ] Bundle: no third-party scripts on `/go`; `/go` ≤ 150 KB first load, `gift` ≤ 25 KB; the zxing WASM loads only on `/scan`; `qrcode` runs only on the server (offline renders reuse the stored SVG).
- [ ] P2's `(admin)` layout and `isAdmin` checks stay; a school_admin hitting `/admin` sees the no-access screen (never a redirect), and another school's campaign pages render `NoAccessScreen`.
- [ ] Two-screen rule supported by design: the presenter page renders no personal data even with admin rights.

## 9. Tests and verification

**Unit (Vitest, `tests/unit/launch/*.test.ts`):** every row of docs/04 §8.2: `parseCouponCode` + `isRegistrationQr` (the §5.3 vectors); `screenFor` (every result × reason, `redeemed_by_me` at 59 s and 61 s, the `rate_limited` error); `couponViewState` (active, redeemed, ended, void, not started; a device clock 2 h off changes nothing); `deriveCampaignState` (all 7 states and their order); `inAppStatus` (Instagram iOS/Android, Facebook, TikTok, Telegram Android WebView `; wv)`, Safari iOS, Chrome iOS `CriOS`, Chrome Android, Samsung Internet, Safari-UA SFSafariViewController); `chromeIntentUrl` (format, `src=inapp`, encoded fallback); `pickHomePill` with rule 2 (rule 1 still wins when both hold; a redeemed, void or ended coupon does not trigger it); `createDeduper` (same code < 4 s ignored, other code passes, same code after 4 s passes); `redeemWithRetry` mocked (same value each try, refresh on 401, 3 failures → timeout, never a row); i18n (every `launch.*` key exists in all three files; ICU plurals parse); `LaunchProfileInput`, and a cookie written by `startLaunchGoogle`'s encoder that `decodeLaunchCookie` reads back (P2 already tests `formatGrade` and the codec round trip).

**Database:** `pnpm db:reset && pnpm db:test` green (the original 87 assertions + the edits + `041`); `pnpm db:advisors` shows only expected lints; `pnpm smoke:rls` green.

**Playwright (`tests/e2e/launch.spec.ts`, Mobile Chrome + Mobile Safari + Desktop Chrome; run after `pnpm db:reset`; P1's `webServer` builds with `NEXT_PUBLIC_E2E: '1'` in its `env`, §0 item 8; Google is not automated):**
1. Signed out, `/go/launch`: `go-form`, `go-google-submit`, `go-test-ribbon` visible; submitting empty shows both errors; no email field anywhere.
2. As seeded `s2` (onboarded, no coupon; add its `storageState` fixture): `/go/launch` → `go-claiming` → URL `/me/coupon?c=launch`; `coupon-card-status` `data-status="active"`; read `coupon-short-code`.
3. As `vol2`: `/scan?c=launch` → `window.__qadamScan(code)` → `scan-result-valid` with the holder line; `scan-result-button`; wait 4.5 s (the 4 s de-duplication), scan again (still < 60 s) → `scan-result-given-by-you`.
4. As `timur`: scan the same code → `scan-result-used` with «Сканер:»; `__qadamScan('https://pay.kaspi.kz/x')` → `scan-result-unknown`; `__qadamScan('<origin>/go/launch')` → `scan-result-registration-qr`.
5. As `s2`: `/me/coupon?c=launch` shows `data-status="redeemed"` within 5 s.
6. As `aru` (no grant): `/scan` → `scan-no-grant`. Anonymous `/coupon/AAAAAAAAAAAAAAAAAAAAAA` (well-formed, unknown) → `coupon-info-not-found`, and the response carries `x-robots-tag: noindex` and `cache-control` with `no-store` (the status-free card for a real token is covered by `coupon_public_info` in pgTAP and by manual QA).
7. As `admin`: `/admin/campaigns/launch/screen` → `presenter-qr` and three counters; the page text contains no seeded student name. As `zavuch`: `/admin` shows `no-access`; `/admin/campaigns/launch` shows no `campaign-settings` card.

**Load (local now, staging when given access):** §5.10; record results. **Lighthouse:** mobile (Slow 4G) on `/go/<slug>`: accessibility ≥ 95, transfer size and LCP recorded in `PROGRESS.md`; DevTools › Application › Manifest still shows the app installable.

**Where to run the manual QA.** Phones cannot reach `http://localhost:3000`, and Google cannot return a phone there. Run the script on the pull request's Vercel preview against qadam-staging, after Δ6 is pushed there (AGENTS.md › Release steps 1–2; §5.1): `getSiteUrl()` gives the presenter QR the preview's own branch URL (production keeps the canonical one; §0 item 13), `startLaunchGoogle` builds `redirectTo` from the request's origin, and P1's staging Auth allow-list already holds the preview pattern `https://<project>-*-<team-slug>.vercel.app/**` (if Google sign-in is not enabled on qadam-staging, STOP and ask the owner). Test phones must pass Vercel Deployment Protection (signed in to Vercel, or opened once through the deployment's share link). Alternatively, with the owner's go, run the phone steps on production once Δ2–Δ6 are on qadam-prod and the owner has merged, with the campaign in test mode.

**Manual QA script** (390×844 phones first, then 768 and 1440):
1. *Admin, laptop:* create `binom-test` via «Новая кампания» (try a taken slug and an inverted window first) → start → grant 6 coordinators → open the presenter screen in a second window; press F, Q, C; kill the network for 15 s: stale notice, QR stays.
2. *Student, iPhone Safari (Google signed in):* scan the projector QR with the Camera app → form → submit empty (errors) → fill → Google → coupon; time it; brightness tip visible; lock the phone for 30 s, unlock: card still live.
3. *Student, Android Chrome (Google not signed in):* «Использовать другой аккаунт» path; then airplane mode → reload → `/offline.html` shows the saved coupon.
4. *Student, link in Instagram DM and in Telegram:* the sheet replaces the form; Android «Открыть в Chrome» works or the manual steps show; «Скопировать ссылку» copies.
5. *Student, Google cancelled:* tap «Отмена» on Google → `/go/…?auth_error=google` notice; start in Safari and finish in Chrome → `other_browser` notice.
6. *Existing student:* «Уже есть аккаунт? Войти» → `/login?next=/go/binom-test` → back on `/go` the coupon is fetched automatically.
7. *Coordinator, Android:* camera explainer → allow → scan (green, auto-return), torch on/off, second coordinator red, own coupon «Свой купон погасить нельзя…», airplane mode pause and auto-resume, typed code with O and lower case, 31 typed codes (slow-down), «Моя смена».
8. *Coordinator, iPhone Safari:* deny the camera → steps → allow in website settings → «Попробовать снова»; iPhone Camera app on a coupon → `/coupon/…` → «Погасить» → green.
9. *School_admin:* reach the campaign from `/teacher/school?view=campaigns`; pause/resume/stop works, no settings/danger zone, reopen absent; `/scan` without a grant → no-grant state.
10. *Teacher:* `/go` «Я учитель» → `/signup?role=teacher`; a teacher signed in on `/go` gets «Купоны — только для учеников…».
11. *Admin:* probe (C1 green, others red), find by first name and by code, void with reason (holder sees «Купон аннулирован»), reinstate, export CSV (open in a spreadsheet: Cyrillic intact, no names), download stats JSON, «Перевести в боевой режим» (counts shown, counters reset), try `live → test` (refused).
12. *Desktop 1440:* `/scan` shows the phone QR; `/go` split layout; presenter at 1280×720 and 1920×1080 (QR ≥ 65vh).

**Commands that must pass:** `pnpm lint && pnpm typecheck && pnpm test && pnpm i18n:check && pnpm build`; `pnpm db:reset && pnpm db:test`; `pnpm db:advisors`; `pnpm db:types` (committed diff); `pnpm smoke:rls`; `pnpm test:e2e tests/e2e/launch.spec.ts`; local `k6 run … tests/load/redeem.js` + `psql … -f tests/load/assert.sql` for `redeem` and for `smoke` (the command lines `seed-load.ts` prints, §5.10).

## 10. Definition of done

- [ ] **L1:** the presenter screen shows the giant QR to `/go/<slug>` with live counters, and `/go/[slug]` is the one-form, Google-only registration with in-app handling and `?auth_error` notices (P6-S6, S7, S8).
- [ ] **L2 (web):** a confirmed account gets its coupon automatically after the callback, idempotently, visible on `/me/coupon` with every docs/04 §4.5 state, offline copy and Wake Lock (P6-S9, S10).
- [ ] **L3 / ROLE5:** only live campaign-scope coordinators (and `admin`) open the built-in scanner; 5 + 1 grants are managed from the campaign page; Home and Profile entries exist (P6-S2, S12, S16, S17).
- [ ] **L4:** the first scan shows the exact green «Купон действителен — выдать позицию» and records `redeemed_at` + `redeemed_by` atomically with a `coupon_scans` row (P6-S13).
- [ ] **L5:** every repeat or screenshot shows the exact red «Уже использован» with the time and the scanner; a lost response shows green «Уже выдано тобой в {time}» (P6-S14, S15).
- [ ] **L6:** one coupon per account, claim keys across emails (Gmail canonical) survive deletion, disposable domains refused (P6-S9; `041` DB-C07/C08).
- [ ] **D5:** all P6 stories' acceptance criteria pass; `041-launch-p6.sql`, the edited `001`/`040`, `045` and the smoke test are green (P6-S18).
- [ ] **D7 (prepared):** load-test kit runs locally with every threshold green (`redeem`, `claim` and one `smoke` run); staging LT-1 3/3, LT-2, LT-3, LT-4 recorded or listed as pending owner access; `docs/launch-kit/` complete (P6-S19, S20).
- [ ] Admin tools work: create, switches, test mode, probe, reset, go live, find, void/reinstate, CSV, stats JSON (P6-S1, S3, S4, S5).
- [ ] Unit, DB, smoke and Playwright suites green; advisors clean except expected lints; types regenerated.
- [ ] Staging (AGENTS.md › Release steps 1–2; STOP for the owner's go first): `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run`, show the owner the target and the pending files, re-run with `--yes`, confirm with `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF` (`--include-all` only per §5.1); hosted advisors show only expected lints; the pull request's preview is checked at 390 × 844 and the manual QA (§9) runs there.
- [ ] Production (Release step 3, after a second go from the owner): the same commands with `.env.prod.local` (qadam-prod), before the owner merges (step 4); never seed, test hooks or load scripts there in P6.
- [ ] `curl -I` on a preview: `/coupon/<token>` has `Referrer-Policy: no-referrer` and `Cache-Control` with `private` and `no-store`; `/go/<slug>` has `X-Robots-Tag: noindex`.
- [ ] Lighthouse mobile accessibility ≥ 95 on `/go/<slug>` (scores recorded in `PROGRESS.md`); DevTools › Application › Manifest still shows the app installable; `/go` transfer size and LCP recorded (target ≤ 150 KB).
- [ ] KK strings listed in `messages/kk.review.md`; `pnpm i18n:check` green.
- [ ] Screenshots in `docs/screens/P6/`: go-landing (390), go-inapp-sheet, go-last-step, coupon-active, coupon-redeemed, coupon-offline, coupon-info, scan-explainer, scan-camera, scan-result-valid, -given-by-you, -used, -unknown, -closed, -no-access, scan-offline, scan-shift, presenter-1920, presenter-out-of-stock, admin-campaign-1440, admin-campaigns-list.
- [ ] `PROGRESS.md` updated: what was built, decisions (the seventeen resolved discrepancies of §0), known gaps (e.g. students who sign up before `registration_starts_at` are onboarded without campaign membership; per-app in-app markers still UNVERIFIED until the D7 device matrix; the ink Google button's branding check), load-test results, the `--include-all` note, and how to demo (§2); and the §11 hand-off copied (AGENTS.md › Progress log).

## 11. Hand-off to P7

P7 can rely on: the Δ6 schema and RPCs; `coupon.issued` notification rows written for every coupon (Telegram fan-out picks them up once Δ7 and linking exist; `telegram_user_context` already returns the coupon); `/me/coupon` with a reserved slot under the card for «Получить купон в Telegram» (P7 adds `launch.coupon.telegram` and the deep-link flow); `campaigns.initiative_id` linking the coordinators' initiative, whose confirmation (P3 `confirm_attendance`) yields `volunteer_hours` certificate rows that P7 renders as PDFs; `require_telegram` strict mode already enforced in `private.issue_coupon` (needs P7 linking to be usable); `tests/e2e/launch.spec.ts` for P7's hardened run with axe; the load-test kit and `docs/launch-kit/` for the D7 rehearsal (docs/04 §9) and the go/no-go (§10).

P7 must pick up: the D7 field rehearsal and measurement sheet; staging LT-1 3/3 if still pending; the production smoke at T−1 day (docs/04 §8.6), with the owner's explicit go: `pnpm exec tsx --env-file=.env.prod.local scripts/launch/seed-load.ts smoke --campaign=binom --target=prod --confirm-ref=<prod ref>`, then the `k6 run … tests/load/redeem.js` and `psql … -f tests/load/assert.sql` lines it prints (30 redeemed, 20 `used_other`), then `pnpm exec tsx --env-file=.env.prod.local scripts/launch/cleanup-load.ts --campaign=binom --target=prod --confirm-ref=<prod ref>`, followed by the switch to live; the `retention` cron fallback if `pg_cron` is unavailable; confirming the in-app markers and iOS camera/Wake Lock behaviour on the device matrix; any later phase that pushes migrations older than Δ6 adds `--include-all` to its AGENTS.md › Release push (`pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --include-all`, `--dry-run` first), once per project.
