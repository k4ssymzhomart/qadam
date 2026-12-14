# PROGRESS · Qadam

A new session reads this file first and resumes from the first unticked item of the current phase (AGENTS.md › Progress log).

## P1 · Foundation

Prompt: `prompts/P1-foundation.md` · branch `p1-foundation` · started 2026-12-15.

### Definition of done (P1 §10)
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

### Work order (P1 §0.4)
- [x] 1. STOP A posted to the owner; `.gitignore`, `git init -b main`, `chore: import planning pack`, branch `p1-foundation`, this file.
- [x] 2. Scaffold and tooling (§5.6 items 1–4).
- [x] 3. Local database (§5.2–§5.4), types.
- [ ] 4. i18n core, tokens, fonts, brand files, art.
- [ ] 5. UI kit and `/dev/ui`.
- [ ] 6. Shells and navigation.
- [ ] 7. Portal, legal and error pages.
- [ ] 8. PWA and headers.
- [ ] 9. Analytics, tick, `vercel.json`, `seed-hosted`.
- [ ] 10. Tests and CI.
- [ ] 11. "push" from the owner → push, pull request, CI green → STOP B (staging) → preview at 390 × 844 → STOP C (production).
- [ ] 12. `PROGRESS.md` › P1 completed, screenshots, §10 ticked; the owner merges; §9.4 step 12 after the production deploy.

### STOP A · owner's account setup (P1 §0.3)
Posted 2026-12-15. The agent runs no hosted step until the matching block is ticked.
- [ ] Local tools: Node 24.x (v24.16.0), Git, Docker Desktop running (`docker info`).
- [ ] GitHub: empty private repository `qadam`; URL sent; "push" given.
- [ ] Supabase: `qadam-prod` and `qadam-staging` in Frankfurt, keys, JWT ECC key, Data API `public` only, `pg_graphql` off, URL configuration, Email + "Confirm email", Gmail SMTP, rate limits, access token, `.env.staging.local` and `.env.prod.local` written.
- [ ] Gmail: dedicated sender with an app password (entered only in Supabase SMTP).
- [ ] Google Cloud: consent screen "In production", Web OAuth client, Google provider on both projects.
- [ ] Vercel: repository imported, Node 24.x, `fra1`, Production and Preview env vars, Deployment Protection on; project name and team slug sent.

### Decisions
- **Tailwind integration (S1):** create-next-app 16.5.1 now scaffolds Tailwind through `@tailwindcss/turbopack` (a `turbopack.rules` loader in `next.config.ts`, no PostCSS config). docs/03 §2.3 and P1 §5.6 item 2 pin `@tailwindcss/postcss` 4.3.5 + `postcss` 8.5.35 and list `postcss.config.mjs`, so the loader rule and `@tailwindcss/turbopack` were dropped for `postcss.config.mjs` (Next's built-in PostCSS support under Turbopack).
- **pnpm 10.34.6 (§0.5 item 10):** the installed pnpm is 10.x, so build approvals use `onlyBuiltDependencies` (allowed: `esbuild`, `sharp`, `supabase`) and `ignoredBuiltDependencies` (refused: `@parcel/watcher`, `@swc/core`, `unrs-resolver`) in `pnpm-workspace.yaml`; nothing in `package.json`, no `strictDepBuilds: false`. `pnpm ignored-builds` reports none; `supabase` 3.6.0 and `sharp` 0.35.6 ship no install hook today.
- **ESLint 10 peer warnings:** `eslint-config-next` 16.5.1 brings `eslint-plugin-import`, `-jsx-a11y` and `-react` whose peer ranges stop at ESLint 9; ESLint 10.17.0 is the pinned version (docs/03 §2.3) and the one create-next-app installs. Accepted: lint runs clean.
- **Prettier added (§5.6 item 3):** `semi: false`, `singleQuote: true`, `printWidth: 120`; `.prettierignore` keeps every `*.md`, `docs/`, `prompts/`, `brand/`, `assets/`, `supabase/`, generated files and the planning pack's `scripts/rls-smoke.ts` untouched.
- **`supabase/config.jsonc`, not `config.toml` (§5.2 step 1):** Supabase CLI 3.6.0 `init` writes `supabase/config.jsonc` (its `init --force` even removes a `config.toml`). Every key P1 names was set at the same path in JSONC and checked against the generated comments: `project_id` "qadam", `db.major_version` 17, `db.seed` on with `./seed.sql`, `api.schemas` ["public"], `auth.site_url` http://localhost:3000, `auth.additional_redirect_urls` ["http://localhost:3000/**"], `auth.email.enable_confirmations` true, `auth.rate_limit` sign_in_sign_ups 1000 / token_refresh 3000 / token_verifications 1000 / email_sent 100, `realtime.enabled` false, `analytics.enabled` false (the top-level Logflare block). **Later phases:** wherever a prompt says `supabase/config.toml` `[a.b] key`, edit `supabase/config.jsonc` → `"a": { "b": { "key": … } }`.
- **Local stack excludes:** `pnpm db:start -x imgproxy,edge-runtime,logflare,vector` (nothing in the MVP uses them); Studio and Mailpit stay. The CLI's offer of its experimental "new local stack" was not taken (it rewrites `config.jsonc`).
- **Test `006-rls-insert-returning.sql` added (3 assertions):** the regression test for the platform fix below, so `pnpm db:test` = **13 files, 101 assertions** (P1's 12 / 98 plus this file). Written first and seen failing (RED 3/3), green after the fix.
- **Advisors vs docs/03 §7.5 (compared by hand, §0.5 item 12):** no bug lint (0013, 0010, 0011, or 0028/0029 on an unlisted function). Differences, all accepted: (1) 0028/0029 do not appear locally at all, neither in `supabase db advisors` nor in `supabase issues` (not in the CLI 3.6.0 local lint set); the hosted run at STOP B shows whether they fire there. (2) 0006 on `storage.objects` does not appear locally. (3) 0008 also lists the five `private` tables with RLS on and no policy (`coupon_claim_keys`, `participant_tokens`, `rate_limits`, `school_secrets`, `status_transitions`): by design, reached only through SECURITY DEFINER functions; `private` is not exposed. (4) 0014 `extension_in_public` (WARN) for `supabase-dbdev` and `basejump-supabase_test_helpers`: installed by the pgTAP hook, local test database only. (5) 48 × 0005 `unused_index` (INFO, performance) on a fresh database. CI's `--fail-on error` passes (highest level WARN).
- **i18n core (§5.6 items 7–10):** `request.ts` honours an explicit locale first, else the cookie / `Accept-Language`; RU is deep-merged under every locale so a missing key renders RU; development logs missing KK/EN keys once per process; the pseudo-locale (`qadam_pseudo=1`, never when `VERCEL_ENV=production`) serves the merged KK messages stretched by 30 % and reports locale `kk`.
- **Messages naming the product:** «Qadam» is never literal; `portal.committeeHelper` and `pwa.promptTitle` take `{brand}`. The unit test checks Latin «Qadam» in any case and the capitalised whole word «Қадам»: lower-case «қадам» is the everyday Kazakh word for "step" (`portal.headline`, `ui.step`) and stays.
- **Extra `ui` keys** (component microcopy that docs/02 names without a key): `ui.logoHome` (§3.3 link label), `ui.tabNew` (§5.3.3 badge name), `ui.filters` (§5.5.13), `ui.found` (§5.5.4), `ui.ringValue` (§5.6.4), `ui.membersShown` (§5.6.13), `ui.dayConfirmed` / `ui.dayPlanned` / `ui.dayNone` (§5.6.6). KK drafts listed in `messages/kk.review.md`.
- **Copy precedence (§0.5 item 3):** docs/01 §11.12 wording wins for `errors.offline` «Нет сети» and `errors.notFound` «Страница не найдена» (docs/02 §7.33 adds a period) and `common.home` "Go home" (docs/02: "Go to home").
- **`vite-tsconfig-paths` kept:** Vite 8 prints that `resolve.tsconfigPaths` now exists natively; docs/03 §19.2 pins the plugin, so it stays (notice only).

### Platform and tooling fixes (file · line · before → after · why)
- `scripts/rls-smoke.ts` (§5.2 step 4, predicted): tsx compiles `.ts` to CJS in this package (no `"type": "module"`), which rejects top-level await (`Transform failed … Top-level await is currently not supported with the "cjs" output format`). Before line 25 `async function main() {` was inserted and after the last line `}` + `main().catch((e) => { console.error(e); process.exit(1) })`; the body is not re-indented and no assertion changed.
- `supabase/migrations/20261215000600_rls.sql`, policies `initiatives_select` and `teams_select` (found by `pnpm smoke:rls` on the real local stack: `42501 new row violates row-level security policy for table "initiatives"` when the verified teacher runs `.insert(…).select('id')`). Root cause: supabase-js sends INSERT … RETURNING, and Postgres checks the new row against the SELECT policies **before the row exists**; a creator's new draft initiative was visible only through `id in (select private.coordinated_initiative_ids())`, a helper that reads the same table with the statement's snapshot, so it never sees the new row (reproduced in plain SQL: the insert passes without RETURNING and fails with it). The same holds for a student's new `private` team (owner membership is added by an AFTER trigger). Before → after: `initiatives_select` gains the direct row predicates `created_by = (select auth.uid()) or school_id = (select private.staff_school_id()) or (select private.is_admin())` in front of the helper call; `teams_select` gains `owner_id = (select auth.uid())` in front of `id in (select private.my_team_ids())`. Both are exactly the rows the helpers already return (the owner is always a member: a trigger adds them and `team_members_guard` keeps the owner in the team), so nothing becomes more visible. The other client-insertable tables already have direct predicates (`works`, `hackathons`, `campaigns`, `shortlists`, `reports`, `schools`, `partners`) or reference another table (`team_roles`, `work_files`). Covered by test 006; the 87 existing assertions are unchanged and green.
- `scripts/rls-smoke.ts` lines 64, 68, 72: `racers[0].rpc` → `racers[0]!.rpc`, `racers[1].rpc` → `racers[1]!.rpc`, `vols[i % 5].rpc` → `vols[i % 5]!.rpc`. P1 §5.6 item 3 turns on `noUncheckedIndexedAccess` and `next build` type-checks the whole project (docs/03 §2.6), so the three index reads failed `tsc`. Type assertions only; no assertion or runtime behaviour changed.

### Database results (local stack, 2026-12-15)
Stack: `supabase start` (CLI 3.6.0) with postgres 17.12.0.006, gotrue v2.199.0, postgrest v16.7, storage-api v1.106.5, studio 2026.12.07, mailpit v1.31.3, kong 2.8.1.
- **Baseline on the 14 files** (before Δ1, after the two fixes above): `pnpm db:reset` ✓ · `pnpm db:test` 11 files, 90 assertions (the 87 + test 006) ✓ · `pnpm db:advisors` compared ✓ · `pnpm smoke:rls` «rls-smoke: all checks passed» ✓. Before the fixes: 10 files / 87 assertions green, smoke failing as described.
- **With Δ1:** `pnpm db:reset` applies 15 migrations and the seed ✓ · `pnpm db:test` **13 files, 101 assertions, PASS** ✓ · `pnpm smoke:rls` «rls-smoke: all checks passed» ✓ · `pg_get_serial_sequence('public.analytics_events', 'id')` = `public.analytics_events_id_seq` ✓.
- `supabase test db` ends with «failed to disable pgTAP: … cannot drop extension pgtap because other objects depend on it» (the Basejump helpers depend on it) and still exits 0; pg_tle warns «only superusers can specify extension versions, ignoring version "0.0.6"» and installs the helpers' default version. Both are CLI/tooling notices; the suite passes.
- **Local check row** (the §5.5 query): `db_collate` en_US.UTF-8 · `db_ctype` en_US.UTF-8 · `kk_lower_ok` t · `kk_fts_ok` t · `trgm_ok` t · `cron_ok` t (`create extension if not exists pg_cron` works locally; pg_cron lands in `pg_catalog`; job `qadam-retention` `15 21 * * *`) · `tables_without_rls` 0 · `buckets` 5 · `migrations` 15.
- **Buckets (N4)** match docs/03 §9.1: `avatars` public 1 MiB jpeg/png/webp · `initiative-covers` public 2 MiB jpeg/png/webp · `work-files` private 20 MiB pdf/docx/pptx/xlsx/jpeg/png/webp · `certificates` private 5 MiB pdf · `partner-assets` public 1 MiB png/jpeg.
- **`pnpm db:advisors` (`--level info`, with Δ1):** `extension_in_public` [WARN] × 2 (`public.supabase-dbdev`, `public.basejump-supabase_test_helpers`) · `rls_enabled_no_policy` [INFO] × 8 (`public.activity_days`, `public.analytics_events`, `public.telegram_link_tokens`, `private.coupon_claim_keys`, `private.participant_tokens`, `private.rate_limits`, `private.school_secrets`, `private.status_transitions`) · `unused_index` [INFO] × 48. Comparison with §7.5 under Decisions.
- `src/lib/supabase/types.ts` generated by `pnpm db:types` (1,441 lines, unformatted generator output, kept out of Prettier) and committed.

### Measurements
- **Art (§5.7, P1-S1):** `node scripts/convert-art.mjs` → 74 WebP files, **1,290 KB** in total (the PNG sources weigh about 10 MB); `stairs.webp` **11.0 KB** (11,298 bytes; limit 80 KB). Sizes: 63 files at 512 px, the 10 sources at 384 px stay 384 (`badge`, `blocks`, `gift`, `hourglass`, `lightbulb`, `lock`, `party`, `shield`, `streak`, `trophy`), `rings` 1200 px.

### Versions (install day, 2026-12-15)
Node 24.16.0 · pnpm 10.34.6 (`packageManager`) · Supabase CLI 3.6.0 (devDependency) · Docker 29.5.3.
Pinned as documented: next 16.5.1, react / react-dom 19.3.1, next-intl 4.17.3, @supabase/supabase-js 2.120.0, @supabase/ssr 0.12.7, server-only 0.0.1, zod 4.6.7, clsx 2.1.1, tailwind-merge 3.7.3; typescript 5.9.3, @types/react 19.3.3, @types/node 24.19.5, eslint 10.17.0, eslint-config-next 16.5.1, tailwindcss / @tailwindcss/postcss 4.3.5, postcss 8.5.35, supabase 3.6.0, vitest 5.1.2, @vitejs/plugin-react 6.3.1, jsdom 31.3.0, @testing-library/react 16.3.3, vite-tsconfig-paths 6.1.1, @playwright/test 1.66.0.
Install-day choices: lucide-react 1.91.0, @types/react-dom 19.3.0 (create-next-app's), @testing-library/dom 10.4.2, tsx 4.23.16, sharp 0.35.6, prettier 3.10.3, eslint-config-prettier 10.2.0.

### [UNVERIFIED] items resolved
- docs/03 §2.5 `--use-pnpm`: accepted by create-next-app 16.5.1 (scaffold installed with pnpm 10.34.6).
- docs/03 §2.2 `lucide-react` version: 1.91.0 on install day.
- docs/03 §2.3 `tsx`, `sharp`: 4.23.16 and 0.35.6 on install day.
- docs/03 §2.6 `tsx --env-file`: works with tsx 4.23.16 (`pnpm smoke:rls` reads `.env.local`).
- docs/03 §19.4 `[auth.rate_limit]` key names for CLI v3: `email_sent`, `token_refresh`, `sign_in_sign_ups`, `token_verifications` exist under `auth.rate_limit` in the generated `config.jsonc`.
- docs/02 §3.4 / docs/03 §11.1 `appleWebApp` keys (`capable`, `title`, `statusBarStyle`) and `viewportFit: 'cover'`: present in the bundled Next 16.5.1 docs (`generate-metadata.md`, `generate-viewport.md`).
- docs/02 §2.5 Inter glyph coverage: checked in `/dev/ui/type` (P1-S3, screenshot `type-kk-glyphs.png`).
- docs/03 §14.2 / R21 local `realtime` and `analytics` switches: `"realtime": { "enabled" }` and top-level `"analytics": { "enabled" }` in `config.jsonc`.
