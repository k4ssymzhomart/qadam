# AGENTS.md · Qadam

Standing instructions for any coding agent working in this repository (Claude Code reads `CLAUDE.md`, which imports this file; Codex and Cursor read this file directly). The phase prompts in `prompts/` assume these rules and do not repeat them.

## What we are building
**Qadam** («Қадам», "step"): a mobile-first PWA where school students in Kazakhstan join volunteer actions in one click, publish projects and research, form hackathon teams and collect **verified** certificates; teachers review and confirm; admissions committees browse verified portfolios. Pilot: BINOM school. MVP in 7 days on free tiers (0 ₸).

## Source of truth
1. `docs/00-requirements.md`: requirement IDs (G, U, ROLE, FLOW, F, L, N, S, D). Cite them in commits and PRs.
2. Each doc owns one domain (docs/03 §0.1):
   - `docs/03-architecture.md`: **names** (tables, columns, enums, RPCs, routes, env vars, notification kinds), stack and pinned versions, repo layout, schema, RLS, rulings R1–R30 (§0.3) and the phase deltas Δ1–Δ7 (§6.7). The tested SQL in `supabase/` describes today's database.
   - `docs/01-product-blueprint.md`: **behaviour**, roles, policies, user stories and copy (keys and wording in §11).
   - `docs/02-design-system.md`: tokens, components and screen layouts; its copy tables count only for strings docs/01 §11 lacks. **No new colours, fonts, radii or shadows.**
   - `docs/04-launch-runbook.md`: launch behaviour, launch copy and the launch SQL bodies.
3. The phase prompt you are running (`prompts/P1…P7`, in order) is the owner's instruction for that phase. Its rulings (the "conflicts resolved" / decisions lists, gap fills such as C1… or G1…, Stage-2 cuts) override docs/01–04 where they differ: apply them without stopping and record each under Decisions in `PROGRESS.md`. Recorded decisions of earlier phases bind later phases; a later prompt's explicit ruling on the same point wins.
When two sources disagree on a point that neither the running prompt nor `PROGRESS.md` › Decisions settles, stop and ask the owner; do not pick silently.

**Reading budget.** A prompt is long (12–20k words) and cites more doc text than one context window holds. Read `AGENTS.md`, `PROGRESS.md` and the whole prompt first, in parts. Then read each cited doc section or SQL file when the step that needs it starts. After a context compaction, re-open the prompt section and its sources instead of working from memory. Copy SQL marked "verbatim" from the prompt file, never from memory.

## Stack (do not swap without asking)
Next.js 16 App Router + TypeScript strict · Tailwind CSS v4 (CSS-first `@theme`) · Supabase (Postgres + RLS + Auth + Storage) via `@supabase/ssr` · next-intl (ru default, kk, en; no locale prefix in URLs) · grammY (Telegram webhook) · pdf-lib + fontkit · qrcode · Vitest + Playwright · pnpm · Vercel.
Check every library API against current docs (Context7 or the official docs) before using it. Next.js ships version-matched docs in `node_modules/next/dist/docs/`.

## Commands
`pnpm dev` · `pnpm build` · `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm test:e2e` · `pnpm db:start` · `pnpm db:reset` (local Supabase: migrations + seed) · `pnpm db:test` (pgTAP) · `pnpm db:advisors` · `pnpm db:types` (regenerate `src/lib/supabase/types.ts`) · `pnpm smoke:rls` · `pnpm i18n:check` (missing or unused keys).
The Supabase CLI is a pinned devDependency: call it as `pnpm exec supabase …`, never as a global binary.
Before every commit: `pnpm lint && pnpm typecheck && pnpm test` (and `pnpm db:reset && pnpm db:test` when SQL changed).

## Non-negotiable rules
- **Security**: every table has RLS enabled with explicit policies; never expose `profile_private` or any email, phone or exact identifier to guests or other students (N6, N9). The service-role / secret key is only used in server code that needs it (webhooks, PDF rendering, admin jobs), never in the browser. Validate every input with zod on the server.
- **Privacy**: public surfaces show `display_name` or pseudonym according to `author_display`; personal pages send `noindex`; nothing personal goes into URLs or analytics events.
- **Uploads** go from the browser straight to Supabase Storage (Vercel function bodies are capped at ~4.5 MB). Allowed types per N4.
- **i18n**: no hard-coded UI strings. Add keys to `messages/ru.json` first, then `en.json` and `kk.json` (mark new KK strings in `messages/kk.review.md` for native review). Use Intl for dates and numbers with time zone `Asia/Almaty`. Messages never contain the product name: when you copy a string from the docs, even "verbatim", write «Qadam»/«Қадам» as `{brand}` and pass `brand.name` from `src/config/brand.ts`. Client components only see the namespaces listed in `src/i18n/client-namespaces.ts`: when you add a client component that calls `useTranslations('<ns>')`, append `<ns>` there in the same commit (or pass the strings from a server component).
- **Design**: follow the Split rule (pictures on violet, words on white, one ink action per screen). Use the components in `src/components/ui`; extend them rather than restyling inline. 3D art comes from `public/art/*.webp` (converted from `assets/art/*.png` by `scripts/convert-art.mjs` in P1); decorative art gets `alt=""`. Respect `prefers-reduced-motion`.
- **Mobile first**: check every screen at 390 × 844, then 768 and 1440. Tap targets ≥ 44 px.
- **Data**: schema changes only through new files in `supabase/migrations/`; never edit an applied migration. Keep `supabase/seed.sql` runnable on a fresh database.
- **Testing**: each phase adds Vitest units for logic, RLS checks for new tables, and a Playwright path for its main flow. Use `data-testid` for selectors.
- **Commits**: small, conventional (`feat(volunteer): one-click join [F2.2]`). Never commit `.env*` files or secrets.
- **Progress log**: when a phase starts, add a `## P{n} · <title>` section to `PROGRESS.md` holding the prompt's §10 checklist (unticked) and every item earlier phases handed to this phase. Tick an item, and record its decisions, in the commit that completes it. At the end, add what was built, decisions taken, known gaps and how to demo it, and copy the prompt's §11 hand-off. A new session reads `PROGRESS.md` first and resumes from the first unticked item of the current phase.

## Release (every phase)
Work on a branch `p{n}-<slug>` and open a pull request. When the local suite is green:
1. The owner says go for staging → `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run`; show the owner the target and the pending files; re-run it with `--yes`; confirm with `set -a; source .env.staging.local; set +a; pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF`. Source the env file in the same command line as every hosted command: shell state does not persist between tool calls. Use `--include-all` only when an earlier-timestamped migration is pending (P6 run before P3–P5).
2. Check the pull request's Vercel preview (it uses qadam-staging) at 390 × 844.
3. The owner says go for production → the same commands with `.env.prod.local`.
4. Only then does the owner merge (merging deploys production code).
Never rely on `supabase link` for a hosted command: always pass the project ref explicitly. Never run `seed.sql` or test hooks against production; the only load script allowed there is the docs/04 §8.6 production smoke (campaign in test mode, `--confirm-ref`, the owner's go).

## Stop and ask the owner when
a secret or third-party account is needed · before any write to a hosted Supabase project (migration push, hosted seed, load or cleanup scripts) or any Telegram webhook change · a destructive operation would hit a shared or production database · requirements or docs conflict on a point the running prompt does not settle · a free-tier limit would be exceeded · a change would widen what guests, students or committees can see, unless the running prompt records that exact change as resolved.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
