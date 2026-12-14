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
- [ ] 3. Local database (§5.2–§5.4), types.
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
- **`vite-tsconfig-paths` kept:** Vite 8 prints that `resolve.tsconfigPaths` now exists natively; docs/03 §19.2 pins the plugin, so it stays (notice only).

### Platform and tooling fixes (file · line · before → after · why)
- `scripts/rls-smoke.ts` lines 64, 68, 72: `racers[0].rpc` → `racers[0]!.rpc`, `racers[1].rpc` → `racers[1]!.rpc`, `vols[i % 5].rpc` → `vols[i % 5]!.rpc`. P1 §5.6 item 3 turns on `noUncheckedIndexedAccess` and `next build` type-checks the whole project (docs/03 §2.6), so the three index reads failed `tsc`. Type assertions only; no assertion or runtime behaviour changed.

### Versions (install day, 2026-12-15)
Node 24.16.0 · pnpm 10.34.6 (`packageManager`) · Supabase CLI 3.6.0 (devDependency) · Docker 29.5.3.
Pinned as documented: next 16.5.1, react / react-dom 19.3.1, next-intl 4.17.3, @supabase/supabase-js 2.120.0, @supabase/ssr 0.12.7, server-only 0.0.1, zod 4.6.7, clsx 2.1.1, tailwind-merge 3.7.3; typescript 5.9.3, @types/react 19.3.3, @types/node 24.19.5, eslint 10.17.0, eslint-config-next 16.5.1, tailwindcss / @tailwindcss/postcss 4.3.5, postcss 8.5.35, supabase 3.6.0, vitest 5.1.2, @vitejs/plugin-react 6.3.1, jsdom 31.3.0, @testing-library/react 16.3.3, vite-tsconfig-paths 6.1.1, @playwright/test 1.66.0.
Install-day choices: lucide-react 1.91.0, @types/react-dom 19.3.0 (create-next-app's), @testing-library/dom 10.4.2, tsx 4.23.16, sharp 0.35.6, prettier 3.10.3, eslint-config-prettier 10.2.0.

### [UNVERIFIED] items resolved
- docs/03 §2.5 `--use-pnpm`: accepted by create-next-app 16.5.1 (scaffold installed with pnpm 10.34.6).
- docs/03 §2.2 `lucide-react` version: 1.91.0 on install day.
- docs/03 §2.3 `tsx`, `sharp`: 4.23.16 and 0.35.6 on install day.
