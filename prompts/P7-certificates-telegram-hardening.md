# P7 · Certificates, Telegram bot and launch hardening

> The last phase turns verified work into proof and makes the pilot safe to run. Day 6: official certificate PDFs (pdf-lib + fontkit, Inter with every Kazakh letter, the school confirmation and partner seals from `partners`, a unique `QDM-XXXX-XXXX` code and a QR to the public, privacy-aware `/verify/[code]`), cached in the `certificates` bucket; hackathon results with automatic `hackathon` and `award` certificates (Δ7 `finish_hackathon`), manual awards, revocation and corrections; the grammY Telegram bot (webhook with a secret token, `/start <token>` linking from `/me/settings`, `/qr`, `/events`, `/coupon`, the coupon photo for L2), the notification fan-out after every notifying action, preferences, reminders, digests and the scheduled jobs. Day 7: hardening for the presentation: Playwright critical paths for every role, the RLS capability matrix, accessibility and Lighthouse, a performance budget, the noindex review, a security review, first-party error monitoring, backups, keep-alive, the production deploy, the docs/04 field rehearsal and a final handover.
> **Depends on:** P6 merged (P3–P5 merged; §1 says what to do where a piece is missing). **Unlocks:** the pilot launch (docs/04) and Stage 2. **Time box:** ~16 focused hours (TZ days 6–7).
> **Delivers requirements:** F4.1, F4.2, F4.3, F5.2 (Telegram channel), F6.1, F6.2, F6.3, L2 (Telegram delivery), G2, S4, S5, D6, D7. **Touches:** G3 (metrics review), P2.1–P2.5 (readiness), F3.3, FLOW2–FLOW4, G4, U1, N1, N3, N5, N6, N8, N9.

## 0. Ground rules for the agent

- **Reading (AGENTS.md › Reading budget):** read this prompt completely first (in parts), then `PROGRESS.md`. Then read each cited doc section or SQL file below when the step that needs it starts; after a context compaction, re-open them. Copy SQL marked "write exactly this" from this file, never from memory.
  1. `docs/03-architecture.md` §0.3, §1.3, §1.5, §3.1–§3.10, §4.1–§4.3 (Telegram), §6.3 (rows 3, 4, 22–25), §6.7 **Δ7**, §7.3–§7.7, §8.4, §8.6 (`set_hackathon_status`, `submit_hackathon_materials`), §8.7, §8.10, §8.12–§8.13, §9.1–§9.2, §9.4–§9.5, §10.3–§10.6, §11.4, §12 (all), §13 (all), §14 (all), §16.5, §17.1–§17.2, §18 (all), §19 (all), §20 (all), §21.
  2. `docs/01-product-blueprint.md` §3.3 (blocks A, D, M), §4.2 (rows `/verify`, `/me/certificates`, `/me/settings`, `/admin`, `/admin/partners`), §5 J-05, J-10, J-11, J-13, §6.4 (US-PRIV-04, -06), §6.7 (US-NOTIF-02–04), §6.10 (US-HACK-05), §6.17–§6.20, §7.8, §7.12, §7.14, §8.2–§8.3, §8.7, §8.11, §9.3–§9.4, §10, §11.5, §11.9, §11.11, §12, §13.
  3. `docs/02-design-system.md` §2.14, §3.6, §4.6 (Certificates, Verify, Notifications, Settings rows), §4.9, §4.10, §5.4.1–§5.4.7, §5.4.14, §5.5.3, §5.5.8, §5.5.15, §5.6.8, §5.6.14–§5.6.17, §5.7.6, §5.7.7, §5.7.11, §5.7.12, §7.8 (the `/me/qr` Telegram button), §7.13, §7.14, §7.15, §7.16, §7.30, §7.31, §7.33, §7.34, §8, §9.
  4. `docs/04-launch-runbook.md` §4.5 (`launch.coupon.telegram`), §5.14, §7.3–§7.6, §8.1–§8.7 (load tests and the production smoke), §9, §10, §11, §12.3.
  5. The tested SQL you build on: `supabase/migrations/20261215001000_rpc_certificates_coupons.sql` (`private.issue_certificate`, `issue_award_certificate`, `revoke_certificate`, `verify_certificate`), `…000700_rpc_identity.sql` (`create_telegram_link_token`, `consume_telegram_link_token`, `telegram_user_context`, `export_my_data`, `prepare_account_deletion`), `…000400_helpers.sql` (`private.notify`), `…000900_rpc_works_teams.sql` (hackathon RPCs), `…000600_rls.sql` (certificates, notifications, `telegram_links`, `profile_private`), `…001200_storage.sql`, `…001300_api_surface.sql`, the Δ1–Δ6 files of P1–P6 (P3's Δ3 `adjust_hours`, whose ledger arithmetic `reissue_certificate` mirrors), `supabase/seed.sql` and every file in `supabase/tests/`.
  6. `PROGRESS.md` (read right after this prompt): what P1–P6 actually built, their Decisions (they bind this phase) and every item handed to P7. Resume from the first unticked item of `PROGRESS.md` › P7. If there is no P7 section yet, add `## P7 · Certificates, Telegram bot and launch hardening` with the §10 checklist unticked and every item earlier phases handed to P7 (P1 §11 «Later phases», P2 §3 «Out of scope», P3–P6 §11; AGENTS.md › Progress log).
- Verify library APIs against current docs (Context7 or official docs) before writing code; versions are pinned in docs/03 §2. Verify at least: grammY 1.48 (`Bot` with `botInfo`, `bot.chatType('private')`, `ctx.match`, `webhookCallback(bot, 'std/http', { secretToken })`, `Api`, `InputFile`, `InlineKeyboard.url`, `GrammyError.error_code`, `bot.api.config.use`, `setMyCommands(commands, { language_code })`, `bot.handleUpdate`) and `@grammyjs/auto-retry` 2.0.2 (`autoRetry({ maxRetryAttempts, maxDelaySeconds })`); pdf-lib 1.17.1 + `@pdf-lib/fontkit` 1.1.1 (`registerFontkit`, `embedFont(bytes, { subset: false })`, `widthOfTextAtSize`, `embedPng`/`embedJpg`, `drawImage`, `setLanguage`); `subset-font` 2.10.0; next-intl 4.17.3 `createTranslator`/`createFormatter` outside React and `t.has`; supabase-js storage `download`, `list`, `remove`, `upload({ upsert, contentType, cacheControl })`, `createSignedUrls`, `auth.admin.deleteUser`; Next 16 `after()`, `RouteContext`, `maxDuration`, `runtime`, `instrumentation.ts` `onRequestError`; Vercel Schedules in `vercel.json` (Beta: `schedules.<name>.{schedule, path, requestMethod}`; path schedules POST by default); `@axe-core/playwright`; Lighthouse ≥ 12 (no PWA category: installability is checked in DevTools › Application › Manifest). Write every result into `PROGRESS.md`.
- Work in small, reviewable commits on branch `p7-certificates-telegram-hardening`, conventional messages citing IDs (`feat(certificates): cached PDF route [F4.2][F4.3][S5]`); run `pnpm lint && pnpm typecheck && pnpm test` before each commit.
- Never commit secrets; read env from `.env.local` (template `.env.example`); hosted scripts read the owner's git-ignored `.env.staging.local` / `.env.prod.local` (P1). Never create `.env.production.local`: Next.js loads it into every local production build (`next build`, `next start`, Playwright's `pnpm build && pnpm start`), above `.env.local`. `SUPABASE_SECRET_KEY` is imported only by `src/lib/supabase/admin.ts`; in P7 its importers are the Telegram webhook and fan-out, the certificate PDF cache, `/api/cron/tick` and its jobs, the revoke/reissue actions (cache deletion), the `sendCouponToTelegram` action, P1's `track.ts`, P2's admin email confirmation and `scripts/` (docs/03 §1.3).
- **STOP and ask the owner when:** you need `TELEGRAM_BOT_TOKEN` (the owner creates the bot with @BotFather, docs/03 §4.3) or the production values of `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOT_INFO`, `CRON_SECRET`; the official BINOM and BI Group seal files or the written permission to print them are needed (docs/01 §14 Q8; default: BINOM confirmation only, BI Group seal off); a migration must be pushed to staging or production (each push needs its own go, AGENTS.md › Release); `scripts/set-webhook.mts` is about to run (a Telegram webhook change; first ask the owner to add `NEXT_PUBLIC_SITE_URL` = the production URL, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` to `.env.prod.local`); the staging load tests are about to run (they need the owner's staging access, `.env.staging.local`, §9.5 step 4); the production smoke with synthetic users (docs/04 §8.6) is about to run; Supabase Auth limits change on a hosted project (owner task, docs/03 §4.4); the owner rejects an item of the hardening migration of §5.3 (it is one isolated file; drop the item with its assertions, for item 1 also the CAP-A7 rows of `720`, and record the residual risk).
- Mobile-first: check every phone screen at 390×844 first, then 768 and 1440. The certificate PDF is checked in a desktop and a phone PDF viewer.
- Follow docs/02 exactly (tokens, components, Split rule, 3D art from `public/art/*.webp`, decorative art `alt=""`). No new colours, fonts or radii. PDF and canvas code read colours from `src/config/tokens.ts`.
- **Invariants (break one and the pilot is unsafe):** `flushTelegram()` returns before claiming anything when `TELEGRAM_BOT_TOKEN` is missing (a claim marks rows `sent`); Telegram texts are plain text (no `parse_mode`), never contain a mark, an email, a legal name of a student or a token; the PDF route reads the row with the viewer's client first (RLS decides) and only then touches the secret key; a GET never issues, revokes or redeems; every SQL permission test is null-safe (docs/03 §7.6).
- **Doc discrepancies already resolved here (do not stop for these; record each in `PROGRESS.md` › Decisions):**
  1. US-NOTIF-02 (docs/01, owns behaviour) lists seven Telegram types; docs/02 §7.31 draws four toggles. Seven student groups ship (§5.6); the four drawn rows keep docs/02's copy, the other three use the same `Toggle` row.
  2. CAP-A7 and US-QA-01 require that teachers never read students' email or phone and that the RLS suite asserts it; the tested `profile_private` grant lets own-school staff read every column (docs/03 §7.3). The hardening migration (§5.3 item 1) narrows SELECT to all columns except `email` and `phone` (narrowing only; owners read their email from the Auth session and everything from `export_my_data()`).
  3. docs/01 §7.4, §7.12, J-10 and US-CERT-04 ask for "revoke and reissue" corrections; the tested SQL cannot reissue (one certificate per signup, defence or hackathon slot). The hardening migration adds `reissue_certificate` (§5.3 item 4).
  4. docs/02 §7.16 draws a rate-limited verify state; docs/01 CAP-D6 and §13 keep `/verify` without a rate limit in the MVP. No limiter is built; the state renders only when Supabase answers HTTP 429.
  5. docs/03 §12.7 gates `staff_nudges` at ≥ 09:00 yet says that without the 15-minute Schedule "everything runs except `reminders_2h`"; the morning cron fires 08:00–08:59. Gate it at ≥ 08:00 (end of quiet hours).
  6. US-CERT-06 mentions "a title and a date"; `issue_award_certificate` has no date parameter (docs/03 §8.7 wins on contracts). The certificate date is the issue date; the help text says so.
  7. docs/01 N-08 and N-23 need `hours` and the grant's `title` + `expires_at`: P3's Δ3 already writes `{code, title, kind, hours}` into the `certificate.issued` payload (P3 §5.3, kept by P5 §5.2) and adds `title` + `expires_at` to `coordinator.granted` (P3 §5.5 G2; asserted in `021`). The Telegram renderer reads them from the payload; `loadEnrichment` (§5.7) falls back to the certificate row by `code`, or to the grant row, only for rows written before Δ3 (normally none reach Telegram: rows older than 48 h are skipped). No migration.
  8. Storage policy `certificates_read` still admits committees through `private.can_view_certificate_owner` after Δ5; US-CERT-02 says committees never get certificate PDFs. The hardening migration redefines the helper (§5.3 item 2).
  9. docs/03 §12.7 says `prepare_account_deletion`'s `certificates[]` list is emptied by its own step 1; the fixed SQL now returns the cached prefixes. The deletion job removes both the returned prefixes and everything under `certificates/<user_id>/`.
  10. Copy: «Скопировать ссылку для проверки» (docs/01 key `certificates.copyLink`) beats docs/02's «Скопировать ссылку проверки»; «Купона нет.» (docs/01 US-TG-03) beats docs/03 §13.3's «Купона пока нет»; «Связать Telegram» (docs/01 §11.5, docs/02) beats docs/03 §13.4's «Подключить Telegram».
  11. F6.2 says "instant … new volunteer movements"; docs/01 §10.1 rule 4 and docs/03 §12.5 item 8 deliberately batch `initiative.new`, `team.recruiting` and `hackathon.registration_open` into one evening «Для тебя» message (daily cap for minors). Keep the batch; every other kind is instant.
  12. docs/01 §7.8 says showcase hackathons show "after finishing, results by team name only", and P4 handed "team size and results on the guest hackathon sheet" to P7; the tested `showcase_hackathons` returns neither and Δ7 does not mention it. The hardening migration (§5.3 item 5) adds `min_team_size`, `max_team_size` and `results` (places 1–3 by team name, only when `finished`) to the same guest function; nothing else becomes visible to guests.
  13. The template's "Hand-off to P{n+1}" becomes "Hand-off to the pilot launch and Stage 2".
  14. docs/03 §9.5 and §12.7 (unless already back-ported) define orphans as `work-files` objects "without a `work_files` row", but P4 §5.4 stores work covers as `<work_id>/<uuid>.jpg` objects referenced only by `works.cover_path` and handed their exemption to P7. The `orphans` task keeps every object referenced by `work_files.storage_path` or `works.cover_path` (§5.9) and has a unit test for it (§9.1).
  15. After confirmation the school_admin gets two hours corrections that both write `hours_ledger`: P3's «Изменить часы» (`adjust_hours`, a corrected total) and P7's «Исправить грамоту» (`reissue_certificate`). `reissue_certificate` books the difference against what the ledger already holds for the signup, exactly like `adjust_hours`, and updates `initiative_signups.hours`, so the two never double-count (`710`); on rows with an issued certificate the UI offers only «Исправить грамоту» (§6), so certificate and ledger stay in step.
  16. docs/03 §13.1 runs `set-webhook.mts` with `--env-file=.env.production.local`; P1 set up `.env.prod.local`, and Next.js would load a `.env.production.local` into every local production build. The script runs with `--env-file=.env.prod.local` (§9.5 step 3).
- **Suggested commit sequence:** (1) Δ7 + hardening migrations, pgTAP, types, smoke; (2) PDF fonts and renderer + unit tests; (3) PDF route, `/me/certificates` actions, `/verify`, committee verify sheet; (4) partners admin, awards, revoke/reinstate/reissue, hackathon results; (5) Telegram config, render, fan-out, webhook, commands, linking UI, preferences, coupon button, «Открыть в Telegram» on `/me/qr`; (6) cron tick and jobs, `vercel.json`; (7) medals, share card, data-export file links; (8) error monitoring, admin health; (9) Playwright critical paths, axe, SEO, perf, security review, backups; (10) staging and production pushes (AGENTS.md › Release), staging load tests if still pending, webhook, smoke, rehearsal support, `PROGRESS.md` handover.
- **If the time box runs out**, cut in this order and record each cut as a known gap (never cut anything else): US-ENG-03 share card → US-ENG-02 medals → US-NOTIF-04 digests → the Should part of US-TG-04 (staff nudges) → the reissue UI (revoke and reinstate stay; P3's «Изменить часы» then stays on certificated rows) → data-export file links.

## 1. Where we are

**From P1 (certain):** Next 16 PWA scaffold, tokens, UI primitives in `src/components/ui/`, shells (`AppShell`, `TabBar`, `Rail`, `PublicTopBar`), `public/sw.js`, `public/offline.html`, i18n without routing (`messages/{ru,kk,en}.json`, `kk.review.md`, `src/i18n/client-namespaces.ts`, `pnpm i18n:check` with `scripts/i18n-dynamic.json`), Supabase clients and proxy, `src/lib/errors.ts` + `src/lib/error-keys.ts`, `src/lib/dates.ts` (server formatters, `Asia/Almaty`), analytics (`src/features/analytics/events.ts` registry, `track(event, props, ctx)`, `trackClientEvent`, Δ1 `analytics_events`), `next.config.ts` headers (noindex everywhere except `/`, `/privacy`, `/terms`; `/me*` and `/coupon/*` no-store), `robots.ts`, `sitemap.ts`, `/api/cron/tick` skeleton (bearer check + keep-alive only), `vercel.json` with the two daily crons, CI, Playwright config (Mobile Chrome, Mobile Safari, Desktop Chrome; `pnpm build && pnpm start`).
**From P2:** auth, onboarding (finish screen `onb-done`), route guards (`getViewer`, `requireViewer`, `requireRole`, `staffGate`; its ruling C7: a wrong role sees `NoAccessScreen` in its own shell, `requireRole` only where a redirect is intended), `/me` skeleton, `/me/settings` (Аккаунт, Язык, Приватность, Данные; no Уведомления section, no Telegram rows: P7), «Скачать мои данные» via `exportMyData` (JSON without file links: P7), account-deletion request/cancel (the daily job: P7), teacher pending screen (`teacher-pending`), `/teacher/school` (teachers, students, coordinators), `/admin` bento with the admin-only email queue (`auth.admin.listUsers`), `/admin/invites`, `/admin/schools`, Δ2, `tests/e2e/fixtures/users.ts` (fresh users via the secret key). Staff screens never select `email`, `phone`, `birth_year`.
**From P6 (certain):** Δ6; `/go/[slug]`, `/me/coupon` with a reserved slot under the card for «Получить купон в Telegram» (P7 adds the key `launch.coupon.telegram` and the button), `/coupon/[token]`, `/scan` coupon mode, `/admin/campaigns*`; `coupon.issued` rows for every coupon; `campaigns.initiative_id` (coordinators' hours); `tests/e2e/launch.spec.ts`; the load-test kit and `docs/launch-kit/`; e2e hooks gated on `NEXT_PUBLIC_E2E === '1'`.
**From P3–P5 (check `PROGRESS.md`; reuse what exists, build what is missing):**

| Piece | Owner | If it exists | If it is missing |
|---|---|---|---|
| `src/features/notifications/telegram-fanout.ts` exporting a no-op `flushTelegram()`, called through `after(flushTelegram)` in notifying actions | P2/P3 | implement it in place (§5.7) | create it, then add `after(flushTelegram)` per the coverage test (§9.1) |
| Bell, `/notifications`, `NotificationItem`, `notifications.<kind>.title/body` copy and the in-app renderer `renderNotification(kind, payload, t, format)` → `{ art, title, body }` in `src/features/notifications/kinds.ts` | P3 | extend that renderer with the Telegram channel (§5.6); keep its art mapping | build per docs/02 §5.7.12, §7.30 |
| `qrcode` + `src/lib/qr.ts` (`renderQrSvg`, `renderQrPng`), `QRCard`, `CelebrationScreen` (incl. «Твоя первая грамота!» once per device), `usePolling` | P3 | reuse | build per docs/03 §17.2, docs/02 §5.7.7, §5.4.14, docs/03 §12.4 |
| Certificate rows from `confirm_attendance`; `/me/certificates` | P3 (list) | reuse | — (P3 is a prerequisite) |
| `PartnerSeals`, `VerifiedBadge`, `FileDrop`; `/hackathons/[id]` organiser panel (`organiser-panel`, `organiser-team`) up to `judging`, `setHackathonStatus` refusing `finished`; the student view in `finished` («Открыть грамоту» / «Смотреть итоги» with ranks) | P4 | add the organiser's results picker and finish (§6) | build per docs/02 §5.6.14, §5.6.17, §5.5.15, §7.13 |
| `CertificateCard` (`src/components/certificates/certificate-card.tsx`, `certificate-card` + `data-id`), the detail `Sheet` (`certificate-sheet`, `certificates.sheetTitle.<kind>`, partner names as `Tag`s, no PDF), defence rows with `snapshot.defended_on`, committee portfolio with certificate codes, `DataTable`, `StatTile` (P2's minimal versions, extended by P5) | P5 | add the P7 actions and seal images (§6) | build per docs/02 §5.7.6, §7.15, §7.22 |
| `pdf-lib`, `@pdf-lib/fontkit`, `subset-font`, `scripts/make-pdf-fonts.mjs`, `assets/fonts/Inter-{Regular,SemiBold,Bold}.pdf.ttf`, `src/lib/pdf/fonts.ts`, `outputFileTracingIncludes` for `/api/export/**` | P5 (portfolio PDF) | reuse; add the `/api/certificates/**` include and copy `brand/logo/png/qadam-logo@4x.png` to `assets/pdf/qadam-logo.png` | add per docs/03 §14.4 at the pinned versions (§5.8) |
| `(verify)` layout (committee shell with tab 3, `PublicShell` otherwise), the minimal `/verify` form (`verify-code-input`, `verify-submit`, `goToCertificate`) and `normalizeCertificateCode` in `src/features/certificates/code.ts` | P5 | keep them; build `/verify/[code]`, the explainer and the committee's recent checks | create them per docs/03 §3.2, §5.13 and §5.5 |

**Database today:** the 14 tested migrations plus Δ1–Δ6; the pgTAP suite green (P3 added `021`, P4 `031`, P2 `090`–`092`, P5 `095`, P6 `041`); `private.notify` already queues `telegram_status = 'pending'` for users with a linked, unblocked, unmuted Telegram, so before P7 every row is `skipped`. `certificates`, `partners`, `school_partners`, `telegram_links`, `telegram_link_tokens` exist with RLS; the `certificates` (private, PDF, 5 MB) and `partner-assets` (public, PNG/JPEG, 1 MB) buckets exist.

**What P7 adds:** Δ7 `20261220000100_jobs_notifications.sql` and the hardening migration `20261220000200_p7_hardening.sql`; pgTAP `700`, `710`, `720`; the certificate PDF pipeline and `/api/certificates/[code]/pdf`; `/verify`, `/verify/[code]`; `/admin/partners`; awards, revocation, reissue and hackathon results; the Telegram bot (`/api/telegram/webhook`, `src/features/telegram/*`), fan-out, preferences, Telegram entry points; the cron tick with every docs/03 §12.7 task and the 15-minute Schedule; medals, share card, export file links; error monitoring and the admin health card; the hardening suites, backups, production deploy, rehearsal and handover.

## 2. Outcome

A human can, at the end of this phase:
1. As `aru` on `/me/certificates`, open the volunteer certificate, tap «Скачать PDF» and get an A4 landscape PDF with her legal name, the action, 2 hours, the date, «Подтверждено: Школа BINOM» with the confirming teacher, the BINOM seal (when uploaded), the code and a QR; switch to Қазақша and get the KK PDF with every Kazakh letter; scan the QR with a phone camera and land on «Сертификат действителен · Аружан С.».
2. As a guest, type `qdm 7f3k9x2m` on `/verify` and see the canonical result page; type an unknown code and see «Сертификат не найден»; as the committee member, open Аружан's portfolio and check a code in a sheet.
3. As `admin` on `/admin/partners`, upload the BI Group seal, switch it on for BINOM's certificates and activate FC «Астана»; a newly issued certificate carries the new seal, older ones keep their snapshot.
4. As the organiser, put the seeded hackathon in `judging`, pick 1st place and tap «Завершить и выдать грамоты»: every member of every team with final materials gets a `hackathon` certificate, the winners also an `award` with «1 место»; a second tap issues nothing; a guest on `/explore` now sees «1 место — Smart Astana» and nothing about the people.
5. As `aru`, tap «Связать Telegram» in settings, press Start in the bot and get «Готово, Аружан С.!» in her language; `/qr`, `/events` and `/coupon` answer, and «Открыть в Telegram» on `/me/qr` opens the bot chat; a teacher reviews her work and the bot sends «Работа «…» проверена.» within seconds (outside 22:00–08:00); muting «Проверка работ» stops it.
6. As `zavuch`, issue a manual award, revoke a wrong certificate with a reason (verify shows «Сертификат отозван»), and correct a certificate's hours within 7 days (new code, old one revoked; the hours ledger and the signup follow, and a correction is never counted twice).
7. As the operator, see on `/admin` when each scheduled task last ran, the Telegram queue and the server errors of the last 24 h; CI shows the pgTAP, RLS smoke, Playwright (3 projects) and axe suites green; the staging load tests LT-1…LT-4 have passed docs/04 §8.7 and are recorded; production runs the frozen deployment; the docs/04 §9 rehearsal sheet is filled and the go/no-go is decided.

## 3. Scope

### In scope
- Δ7 exactly as docs/03 §6.7 (`private.job_runs`, `claim_job`, `enqueue_notifications`, `claim_telegram_batch`, `finish_hackathon`) and the five-item hardening migration; pgTAP `700`, `710`, `720`; `scripts/rls-smoke.ts` additions; `pnpm db:types`.
- Certificate PDFs for all five kinds (`participation`, `volunteer_hours`, `project_defense`, `hackathon`, `award`), fonts, seals from the snapshot, QR, cache in `certificates/<recipient_id>/<code>/<lang>.pdf`, revocation cleanup; `/verify/[code]` and the rest of `/verify`; P7 actions on `/me/certificates` (PDF, copy link, QR); the committee verify sheet (J-11 step 2).
- `/admin/partners` (CRUD, seal and logo upload, active flag, order, «На грамотах» per school); the organiser's results picker and finish; team size and finished results on the guest hackathon sheet (P4 hand-off); manual awards; revoke, reinstate, reissue.
- Telegram: webhook, linking, commands, coupon delivery, fan-out, merged messages, preferences, Telegram entry points (settings, `/notifications` promo, onboarding finish, teacher pending screen, `/me/coupon`, the white «Открыть в Telegram» under the QR on `/me/qr`, docs/02 §7.8, P3 hand-off), `scripts/set-webhook.mts`.
- The cron tick: `keepalive`, `telegram_flush`, `retention` (only without `pg_cron`), `account_deletion`, `orphans` (keeps `works.cover_path` objects), `staff_nudges`, `evening` (reminders, «Для тебя», `team.recruiting`), `reminders_2h`, `digest`; `vercel.json` Schedule.
- Medals and share card on `/me`; signed file links in the data export.
- Hardening: error monitoring (`instrumentation.ts`, client error reporting), `/admin` health card, Playwright critical paths, axe, SEO/noindex suite, Lighthouse and the performance budget, security review, advisors, backups with a restore drill, keep-alive check, the staging load tests P6 left pending (LT-1…LT-4, docs/04 §8.3–§8.6), production deploy, rehearsal support, metrics snippets, `PROGRESS.md` handover.

### Out of scope (owner)
- A yearly or milestone `volunteer_hours` certificate, a private hours goal (Stage 2; docs/03 R9, US-CERT-07, US-ENG-01).
- Jury, criteria, scores and ratings (P2.1); anything about hackathon results beyond places 1–3 by team name.
- Telegram sign-in or a Mini App; web push; a per-client `/verify` limiter (Stage 2, docs/01 §13).
- A script CSP with nonces (docs/03 §18.9), third-party error or analytics services (first-party only for minors).
- A custom domain and Brevo (post-MVP, docs/03 R22).

## 4. User stories

### Epic A · Certificates (F4.1–F4.3, S5, D6)

**P7-S1 · Download an official PDF** (US-CERT-02; P7 part of US-CERT-01) · Must · F4.1, F4.2, F4.3, S5, D6
As Аружан I want a PDF with the school's confirmation, partner seals, my name, the code and a QR so that it is accepted as proof.
- **Given** my issued certificate, **when** I tap «Скачать PDF», **then** `GET /api/certificates/<code>/pdf?lang=<my locale>` returns 200 `application/pdf` (< 300 KB, A4 landscape) with the kind title, my legal full name (`recipient_name`), the body line for the kind (title, hours for `volunteer_hours`, «1 место» for a placed award), the issue date in my language (Asia/Almaty), «Подтверждено: {school}» with the signatory's name and title, up to four seals from the snapshot (school partner first), a 104 pt QR to `/verify/<code>`, the code and the verify URL as text; no mark anywhere.
- **Given** the KK version, **when** it renders, **then** «Әлем · Қадам · Ұстаз · Үміт · Іскер» and Ә Ғ Қ Ң Ө Ұ Ү Һ І appear (acceptance render).
- **Given** a second request, **then** the cached `certificates/<recipient_id>/<code>/<lang>.pdf` streams and `certificates.pdf_path` holds `<recipient_id>/<code>/`.
- **Given** another student's code, a committee member or a signed-out browser, **then** 404, 404, or a 303 to `/login?next=…` (HTML) / 401 (fetch); **given** a revoked certificate, **then** 410.

**P7-S2 · Verify a certificate** (US-CERT-03) · Must · F4.3
As Динара I want to type or scan a code and see whether it is real so that fakes are caught.
- **Given** `/verify`, **when** anyone types a code (case, missing dashes or prefix, `O→0`, `I/L→1` accepted), **then** they land on `/verify/QDM-XXXX-XXXX`; a non-canonical URL redirects to the canonical one.
- **Given** a valid code, **then** «Сертификат действителен», kind, title, holder «Имя Ф.» (never the surname), hours, date, issuer (school), signatory, partner seals and «Проверено {date}, {time} (Астана)» show; revoked → «Сертификат отозван» + date (+ «Отозван по запросу владельца»); unknown → «Сертификат не найден» with the code field; HTTP 429 from Supabase → «Слишком много проверок. Подождите минуту.».
- **Given** any verify page, **then** it sends `noindex`, its title and Open Graph carry no name or code, and `certificate_verified` (`result`, `source`) is tracked without the code.
- **Given** the committee shell, **then** `/verify` lists the last 10 checks (device only, `qadam:verify:recent`) and `/committee/students/[id]` offers «Проверить грамоту» per certificate, opening the result in a `Sheet` (J-11).

**P7-S3 · Partners and seals without code changes** (US-CERT-05) · Must · F4.2, P2.3
As the admin I want to add partners and seals so that FC «Астана» or «Барыс Арена» can join later.
- **Given** `/admin/partners`, **when** I add or edit a partner (slug, names RU/KK/EN, kind, website, order, active) and upload a seal or logo (PNG or JPEG ≤ 1 MB, browser → `partner-assets/<slug>/seal.<ext>`), **then** it is saved and appears in the initiative and hackathon builders' partner lists while active.
- **Given** «На грамотах · Школа BINOM» on, **when** a certificate is issued, **then** its snapshot includes the partner and its seal prints; issued certificates keep their snapshot (note under the form).
- **Given** a non-admin, **then** `/admin/partners` shows the no-access state and every write fails in the database.

**P7-S4 · Finish a hackathon with results and certificates** (US-HACK-05; Δ7) · Should · F3.3, F4.1, P2.1
As the organiser I want to publish places and issue certificates in one action so that teamwork counts.
- **Given** `judging`, **when** I pick up to three teams with final materials for places 1–3 and confirm «Завершить и выдать грамоты», **then** `finish_hackathon` sets `finished`, stores `hackathon_teams.rank`, issues a `hackathon` certificate to every member of every team with a final submission and an `award` (snapshot `place`) to members of placed teams, each exactly once; members get N-20; the toast says «Грамоты выданы: {n}».
- **Given** a repeat with the same places, **then** nothing new is issued; different places after finishing → `invalid_transition` («Итоги уже опубликованы»).
- **Given** `finished`, **then** members and staff see «Итоги» with places by team name (P4's student view), a student with a certificate gets «Открыть грамоту», and the guest hackathon sheet on `/explore` shows places 1–3 by team name only plus the team size (docs/01 §7.8; `showcase_hackathons` item 5 of §5.3).

**P7-S5 · Award a certificate by hand** (US-CERT-06) · Should · F4.1
As a teacher I want to issue an award so that achievements outside the platform still count.
- **Given** «Выдать награду» (teacher inbox; school_admin also in the student sheet), **when** I pick a verified student of my school and enter a title of 3–200 characters, **then** `issue_award_certificate(p_user_id, p_title)` issues an `award` dated today and the student gets N-20; a double tap returns the same code (server guard, §5.5).

**P7-S6 · Revoke, reinstate and correct** (US-CERT-04) · Should · F4.3
As Айдос I want to revoke or correct a wrong certificate so that verification stays honest.
- **Given** a certificate, **when** the school's school_admin (or its issuing teacher) revokes it with a reason (≥ 3 characters), **then** `/verify` shows «Сертификат отозван», the holder gets N-19 and the cached PDFs are deleted.
- **Given** a revoked certificate whose holder still exists and which was not replaced, **when** a school_admin taps «Восстановить», **then** it verifies as valid again.
- **Given** an issued certificate under 7 days old, **when** a school_admin taps «Исправить грамоту» with a reason and new hours or title, **then** `reissue_certificate` revokes it, issues a new code from the same source, books in `hours_ledger` the difference between the new hours and what the ledger already holds for that signup (an earlier «Изменить часы» is never counted twice) and sets the signup's hours; after 7 days → «Исправлять грамоту можно в течение 7 дней после выдачи.».
- **Given** a confirmed row with an issued certificate, **then** the school_admin changes its hours only through «Исправить грамоту»; P3's «Изменить часы» is hidden on that row (it stays for rows without an issued certificate).

### Epic B · Telegram (G2, S4, F6.1–F6.3, F5.2, L2)

**P7-S7 · Link my Telegram** (US-TG-01) · Must · F6.1, G2, S4
As a student I want to connect Telegram in one tap so that I get updates where I already am.
- **Given** settings › Telegram (also the `/notifications` promo, the onboarding finish screen, the teacher pending screen, `/me/coupon` and `/me/qr` while unlinked), **when** I tap «Связать Telegram» (on `/me/qr` the button reads «Открыть в Telegram»), **then** `create_telegram_link_token()` returns a 32-character token, the bot opens at `https://t.me/<bot>?start=<token>` (desktop: the same link as a QR), and the page polls until «Telegram связан · @username» (10 minutes max).
- **Given** Start in the bot, **then** the webhook calls `consume_telegram_link_token`, greets me by display name in my language and, if I hold a live coupon, sends it; the duplicate `telegram.linked` row is marked `sent`.
- **Given** a Telegram already linked to another account → «Этот Telegram уже связан с другим аккаунтом.»; an expired or used token → the token message; «Отвязать» (confirm) or `/unlink` removes the link.

**P7-S8 · Instant Telegram notifications** (US-TG-02) · Must · F6.2, F5.2, D6
As a student I want new statuses, reviews and application decisions in Telegram so that I react quickly.
- **Given** I am linked and the kind is on, **when** a notifying action commits outside quiet hours, **then** `after(flushTelegram)` claims the row and the bot sends one plain-text message in my language with one «Открыть» button to the screen, within 10 s; several rows for me in one batch merge into one message; `coupon.issued` and `report.new` are always sent alone.
- **Given** 22:00–08:00 Asia/Almaty, **then** rows wait for the first morning tick, except `report.new` with reason `bullying`; reminders whose event started and rows older than 48 h are dropped.
- **Given** I blocked the bot, **when** a send fails with Telegram error 403, **then** my link becomes `is_blocked`, the row `failed`, and in-app notifications continue.

**P7-S9 · /qr, /events, /coupon and coupon delivery** (US-TG-03) · Must · F6.3, L2
As a student I want my QR, my events and my coupon in the bot so that I do not open the site at the door.
- **Given** I am linked, **when** I send `/qr`, **then** the bot replies with my participant QR image (`protect_content: true`); `/events` lists my next 5 signups with date, time and place (waitlist marked) and one «Открыть» button each; `/coupon` sends my live coupon as a QR photo with prize, backup code and place plus «Открыть купон», or «Купона нет.», or the redeemed time.
- **Given** a coupon is issued to a linked student, **then** the fan-out sends the same photo (N-21); **given** `/me/coupon` and no link, **then** «Получить купон в Telegram» starts linking and the bot sends the coupon right after Start; when linked, the button sends it again.
- **Given** `/me/qr` (P3's page), **then** a white «Открыть в Telegram» (`me-qr-telegram`) shows under the QR (docs/02 §7.8): when I am linked it opens the bot chat `https://t.me/<bot>` with the hint «В чате с ботом отправь /qr.» under the button, and `/qr` answers there; when I am not linked it starts the P7-S7 linking flow (`startTelegramLink`); it is hidden when the bot is not configured (`telegramBot()` is null).
- **Given** any unlinked chat or unknown command, **then** the bot answers with the `/start` welcome and a button to `/me/settings`; group chats are ignored.

**P7-S10 · Choose what reaches me** (US-NOTIF-02) · Must · F5.2, N9
As a student I want to switch notification types on and off so that I am not spammed.
- **Given** settings › Уведомления, **when** I toggle «Присылать в Telegram» or a group (Новые акции · Мои записи · Напоминания · Проверка работ · Заявки в команду · Грамоты · Воскресная подборка), **then** `profile_private.notification_prefs` is saved (toast «Сохранено») and applies from the next event (also to rows already queued); in-app notifications stay on; «Тихие часы: 22:00–08:00. Сообщения в Telegram придут утром.» is a fact, not a toggle.
- **Given** a teacher or school_admin, **then** the section shows the Telegram switch and «Воскресная сводка для учителя»; committee and admin see the Telegram switch only.

**P7-S11 · Reminders and staff nudges** (US-NOTIF-03, US-TG-04, N-06, N-30–N-38) · Should · F5.2, F6.2
As a student I want reminders, and as a teacher I want waiting work and lists in Telegram so that nothing is forgotten.
- **Given** I am registered, **when** it is 18:00 the day before or 2 h before the start (15-minute Schedule), **then** I get N-06 in-app and in Telegram with the place and «Открыть» → `/me/qr`; a reminder that would land in quiet hours is not created.
- **Given** staff, **when** the daily `staff_nudges` task runs (≥ 08:00), **then** one aggregated row per recipient and kind is created for `review.overdue`, `confirm.pending`, `proposal.pending`, `membership.requested`, `consent.requested` (and `hours.dispute` escalation), and more than 3 new works an hour reach a teacher as one merged message.

**P7-S12 · Weekly digests** (US-NOTIF-04, N-27, N-41) · Should · G3, F5.2
- **Given** Sunday ≥ 18:00 and the digest on, **then** each linked student gets one message of up to 5 lines (new actions for my interests, my status changes, open roles for my skills) with «Открыть {brand}», and each linked teacher «На проверке: {n} · Списки ждут подтверждения: {m}»; nothing is sent when nothing is new; no notification rows are written.

### Epic C · Engagement and privacy

**P7-S13 · Milestone medals** (US-ENG-02) · Should · G3
- **Given** a milestone of docs/01 §9.3 is reached, **when** I open `/me`, **then** `MedalGrid` shows it unlocked with one `CelebrationScreen` (device flag `qadam:medals:seen`), locked medals faint, and «Следующая: 25 часов» as a plain fact; medals appear nowhere else.

**P7-S14 · Share my portfolio card** (US-ENG-03) · Should · G3
- **Given** `/me` «Поделиться карточкой», **when** I pick «Для истории» (1080×1920) or «Для поста» (1080×1080), **then** a violet card is drawn on a canvas with the logo, the term («Осень 2026»), «24 часа волонтёрства.», four numbers (Часы · Акции · Работы · Грамоты), my first name only (school only with «Показать школу»), and opens the share sheet where `navigator.canShare({ files })` allows, else downloads; `share_card_created` is tracked.

**P7-S15 · Download my data with file links** (US-PRIV-06) · Should · N9, F5.4
- **Given** «Скачать мои данные» (P2), **then** the JSON also lists my work files with signed links valid 10 minutes (`files_signed`), the export stays limited to 5 a day and audited, and `export_created` (`format: json`, `scope: my_data`) is tracked.

**P7-S16 · Account deletion job** (US-PRIV-04, P7 part) · Should · N9
- **Given** a deletion request older than 7 days, **when** the daily job runs, **then** `prepare_account_deletion` runs, every returned Storage path and everything under `certificates/<user_id>/` is removed, `auth.admin.deleteUser` deletes the account (FKs cascade), and the certificates verify as «Отозван по запросу владельца».

### Epic D · Hardening and launch (D7)

**P7-S17 · Prove students' data is protected** (US-QA-01) · Must · N6, N8, N9
- **Given** CI, **then** `supabase/tests/720-capability-matrix.sql` asserts guest × CAP-A5–A7, CAP-B7, CAP-C4, CAP-C5; student × CAP-B7, CAP-C6, CAP-A7; teacher × CAP-A7; committee × students without opt-in, marks and comments, and passes with every earlier file; `pnpm smoke:rls` passes with the P7 checks; `pnpm db:advisors` reports only the accepted lints (docs/03 §7.5).

**P7-S18 · Accessible and fast** (US-QA-02) · Must · N1, N3, U1
- **Given** axe on every route of §9.3, **then** no `critical` or `serious` violation; 44 px targets, focus order, AA contrast and `prefers-reduced-motion` hold on portal, Home, feed, builder, scanner, review and verify.
- **Given** Lighthouse mobile on `/`, `/go/<slug>` and `/verify/<code>`, **then** LCP ≤ 2.5 s, CLS ≤ 0.1 and accessibility ≥ 95 (scores recorded in `PROGRESS.md`); `/go` first-load transfer is recorded against the 150 KB target; DevTools › Application › Manifest still shows the app installable.

**P7-S19 · Critical paths pass end to end** (US-QA-03) · Must · D7
- **Given** Playwright at 390×844 (iPhone 14, WebKit), Pixel 7 and 1440×900, **then** J-01 (password path), J-05, J-06, J-09, J-10, J-11, the launch path of J-13 and the P7 paths (certificate PDF, verify, hackathon finish, Telegram linking UI, partners admin) pass on seeded data; onboarding ≤ 45 s and `/go` → coupon ≤ 30 s with a pre-authenticated session.

**P7-S20 · Operate on free tiers** (docs/03 §20) · Must · G4, D7
- **Given** a server error, **then** a `server_error` event (route pattern, type, digest; no PII) is stored and `/admin` shows the 24 h count; client crashes report `client_error`.
- **Given** production, **then** `keepalive` runs at least twice a day (crons) and every 15 minutes with the Schedule, visible in the admin health card; a dump plus a local restore drill exists; migrations, env, webhook and smoke are done per §9.5.

**P7-S21 · Rehearse and decide go/no-go** (US-QA-04, US-LCH-11 dry run) · Must · D7, L1–L6
- **Given** `PROGRESS.md` lists any of LT-1…LT-4 as pending, **when** the rehearsal is prepared, **then** (with the owner's staging access) `scripts/launch/seed-load.ts`, `k6 run tests/load/*.js` and `tests/load/assert*.sql` run on staging until LT-1 passes 3 of 3 runs and LT-2, LT-3, LT-4 pass docs/04 §8.7; the numbers go into `PROGRESS.md`; `cleanup-load.ts` runs afterwards; a failing P0 gate (LT-1, LT-2, LT-3) blocks the switch to live.
- **Given** the D7 rehearsal of docs/04 §9 (5 coordinators, about 20 testers, test mode), **then** the §9.6 sheet is filled, every P0 is fixed before the 18:00 freeze, the production smoke (docs/04 §8.6) passes (and passes again after the P0 fixes, docs/04 §7.4), and the operator switches to live per docs/04 §7.4 on the owner's go.

**P7-S22 · Metrics review and handover** · Must · G3, P2.1–P2.5
- **Given** `PROGRESS.md`, **then** it holds the final state, the metrics SQL of §9.8, every docs/01 §12 event mapped to its emitter, the Stage-2 readiness of docs/03 §1.5, open owner questions and the operations checklist.

## 5. Data and backend

### 5.1 Migrations and order
- Two new files, after every existing one: `supabase/migrations/20261220000100_jobs_notifications.sql` (Δ7, nothing more) and `supabase/migrations/20261220000200_p7_hardening.sql` (the five gaps; reasons in the file header and `PROGRESS.md`). If any existing file sorts after `20261220000100`, keep the names and bump the timestamps past the last file.
- Tests: `supabase/tests/700-jobs-notifications.sql`, `710-p7-hardening.sql`, `720-capability-matrix.sql` (earlier phases use `021`, `031`, `041`, `090`–`092`, `095`; if a 7xx name exists, take the next free 7xx number).
- Both migrations below passed on PGlite (PostgreSQL 19 and 17.5 stand-ins) in the chained dry run of all phases (the 14 tested files, Δ1–Δ7 and this hardening file; in timestamp order and in the run order P1, P2, P6, P3, P4, P5, P7), with every earlier test file still green: `700` 30/30, `710` 21/21, `720` 19/19. Run them on the real local stack with Δ1–Δ6: all must pass. If `060` creates `storage.objects` rows differently after P1's platform fixes, copy that technique into `710`.
- Then `pnpm db:types`, `pnpm db:advisors`, and add `correction_window_closed` to `src/lib/error-keys.ts`. Item 5 changes the `showcase_hackathons` return type: regenerate types and check P4's `/explore` hackathon sheet still compiles (it gains `min_team_size`, `max_team_size`, `results`).
- docs/03 already describes the hardening file and the other P7 facts (§6.7 "P7 hardening", §7.3–§7.5, §7.7, §8.7, §8.9, §8.10, §8.12–§8.13, §9.1–§9.2, §9.5, §12.6–§12.7, §13.1, §13.3–§13.4). After the run, correct any of these facts that changed while building (names, columns, error keys, times, commands) and list each correction in `PROGRESS.md`; edit nothing else in `docs/`. If one of them is still missing from docs/03 (the back-port not applied), append it there as a row marked "P7 addition".

### 5.2 Δ7 · `20261220000100_jobs_notifications.sql` (write exactly this)

```sql
-- Δ7 · P7 · scheduled jobs, Telegram batch claiming, hackathon finish (docs/03 §6.7 Δ7) [F5.2, F6.2, F4.1]

-- 1. Scheduled-task bookkeeping (§12.7) ------------------------------------------------------------
create table private.job_runs (
  task text primary key check (task ~ '^[a-z0-9_]{1,40}$'),
  last_run_at timestamptz not null
);
alter table private.job_runs enable row level security;   -- test 001: every private table has RLS; no policies, no grants

-- True at most once per p_every: repeated or overlapping scheduler ticks are harmless.
create or replace function public.claim_job(p_task text, p_every interval)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_claimed boolean;
begin
  if p_task is null or p_task !~ '^[a-z0-9_]{1,40}$' or p_every is null or p_every <= interval '0' then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  insert into private.job_runs as j (task, last_run_at) values (p_task, now())
  on conflict (task) do update set last_run_at = excluded.last_run_at
    where j.last_run_at <= now() - p_every
  returning true into v_claimed;
  return coalesce(v_claimed, false);
end $$;

-- 2. Job-created notifications reuse private.notify (Telegram eligibility and mutes live in one place) -----
create or replace function public.enqueue_notifications(p_user_ids uuid[], p_kind text, p_payload jsonb, p_link text)
returns int language plpgsql security definer set search_path = ''
as $$
declare v_n int := 0; r record;
begin
  if p_kind is null or p_kind !~ '^[a-z_]+\.[a-z_]+$'
     or (p_payload is not null and jsonb_typeof(p_payload) <> 'object')
     or (p_link is not null and (p_link !~ '^/' or char_length(p_link) > 300)) then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  for r in select distinct t.uid from unnest(coalesce(p_user_ids, '{}'::uuid[])) as t(uid)
           join public.profiles p on p.id = t.uid loop
    perform private.notify(r.uid, p_kind, coalesce(p_payload, '{}'::jsonb), p_link);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- 3. Telegram claim (§12.5). The clock can be pinned for tests with `set local qadam.now = '<timestamptz>'`.
create or replace function private.telegram_now()
returns timestamptz language sql stable set search_path = ''
as $$ select coalesce(nullif(current_setting('qadam.now', true), '')::timestamptz, now()) $$;

create or replace function private.is_quiet_hours(p_at timestamptz)
returns boolean language sql stable set search_path = ''
as $$ select extract(hour from (p_at at time zone 'Asia/Almaty')) >= 22 or extract(hour from (p_at at time zone 'Asia/Almaty')) < 8 $$;

create or replace function public.claim_telegram_batch(p_limit int default 50)
returns table (notification_id uuid, user_id uuid, kind text, payload jsonb, link text, chat_id bigint, locale text,
               role public.app_role)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_now timestamptz := private.telegram_now();
  v_quiet boolean := private.is_quiet_hours(private.telegram_now());
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  -- a) Pending rows that must never reach Telegram become 'skipped'.
  update public.notifications n set telegram_status = 'skipped'
  where n.id in (
    select x.id
    from public.notifications x
    left join public.telegram_links tl on tl.user_id = x.user_id
    left join public.profile_private pp on pp.user_id = x.user_id
    where x.telegram_status = 'pending'
      and (x.created_at < v_now - interval '48 hours'                                   -- stale news
        or x.kind in ('report.resolved', 'hours.dispute')                               -- in-app only (§12.2)
        or (x.kind = 'initiative.reminder' and x.payload ->> 'starts_at' ~ '^\d{4}-\d{2}-\d{2}'
            and (x.payload ->> 'starts_at')::timestamptz <= v_now)                      -- the event already started
        or tl.user_id is null or tl.is_blocked                                          -- unlinked or blocked since
        or coalesce(pp.notification_prefs ->> 'telegram', 'true') = 'false'             -- Telegram switched off since
        or coalesce(pp.notification_prefs -> 'telegram_muted', '[]'::jsonb) ? x.kind)   -- kind muted since
    for update of x skip locked);

  -- b) Claim: oldest first; concurrent flushes never take the same row.
  return query
  with picked as (
    select n.id
    from public.notifications n
    where n.telegram_status = 'pending'
      and n.kind not in ('initiative.new', 'team.recruiting', 'hackathon.registration_open',
                         'membership.requested', 'consent.requested')           -- the daily batch task sends these
      and (not v_quiet or (n.kind = 'report.new' and n.payload ->> 'reason' = 'bullying'))
      and not (n.kind = 'work.submitted' and (
            select count(*) from public.notifications s
            where s.user_id = n.user_id and s.kind = 'work.submitted' and s.telegram_status = 'sent'
              and s.telegram_sent_at > v_now - interval '1 hour') >= 3)          -- over 3 an hour: wait, then go out merged
    order by n.created_at
    limit v_limit
    for update of n skip locked
  ), claimed as (
    update public.notifications n set telegram_status = 'sent', telegram_sent_at = v_now
    from picked p
    where n.id = p.id
    returning n.id, n.user_id, n.kind, n.payload, n.link, n.created_at
  )
  select c.id, c.user_id, c.kind, c.payload, c.link, tl.chat_id, pr.locale, pr.role
  from claimed c
  join public.telegram_links tl on tl.user_id = c.user_id
  join public.profiles pr on pr.id = c.user_id
  order by c.user_id, c.created_at;
end $$;

-- 4. Finish a hackathon: places 1–3, hackathon + award certificates (US-HACK-05) ----------------------
-- p_places = {"1": "<team_id>", "2": "<team_id>", "3": "<team_id>"}; every key optional; a placed team must be
-- registered for this hackathon with a final submission. Idempotent: a repeat with the same places issues nothing.
create or replace function public.finish_hackathon(p_hackathon_id uuid, p_places jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_h public.hackathons;
  v_places jsonb := '{}'::jsonb;
  v_stored jsonb;
  v_team uuid;
  v_extra uuid[];
  v_before int;
  v_after int;
  v_cert public.certificates;
  r record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_h from public.hackathons where id = p_hackathon_id for update;
  if not found then raise exception 'hackathon_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_staff_of(v_h.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_h.status not in ('judging', 'finished') then raise exception 'invalid_transition' using errcode = 'P0001'; end if;

  if p_places is not null and jsonb_typeof(p_places) <> 'object' then raise exception 'invalid_input' using errcode = '22023'; end if;
  for r in select e.key, e.value from jsonb_each(coalesce(p_places, '{}'::jsonb)) e loop
    if r.key not in ('1', '2', '3') or jsonb_typeof(r.value) <> 'string' then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    v_team := private.try_uuid(r.value #>> '{}');
    if v_team is null
       or exists (select 1 from jsonb_each_text(v_places) x where x.value = v_team::text)      -- one place per team
       or not exists (select 1 from public.hackathon_teams ht
                      where ht.hackathon_id = v_h.id and ht.team_id = v_team and ht.submitted_at is not null) then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    v_places := v_places || jsonb_build_object(r.key, v_team::text);
  end loop;

  select coalesce(jsonb_object_agg(ht.rank::text, ht.team_id::text), '{}'::jsonb) into v_stored
  from public.hackathon_teams ht where ht.hackathon_id = v_h.id and ht.rank is not null;
  if v_h.status = 'finished' and v_stored <> '{}'::jsonb and v_stored <> v_places then
    raise exception 'invalid_transition' using errcode = 'P0001';                              -- results are final
  end if;

  select count(*) into v_before from public.certificates c where c.hackathon_id = v_h.id;
  if v_stored is distinct from v_places then
    update public.hackathon_teams set rank = null where hackathon_id = v_h.id and rank is not null;
    update public.hackathon_teams ht set rank = e.key::smallint
    from jsonb_each_text(v_places) e
    where ht.hackathon_id = v_h.id and ht.team_id = e.value::uuid;
  end if;
  if v_h.status = 'judging' then
    update public.hackathons set status = 'finished' where id = v_h.id;                      -- guard: judging -> finished
  end if;

  v_extra := case when v_h.partner_id is null then '{}'::uuid[] else array[v_h.partner_id] end;
  for r in select distinct tm.user_id
           from public.hackathon_teams ht
           join public.team_members tm on tm.team_id = ht.team_id
           join public.profiles p on p.id = tm.user_id and p.role = 'student'
           where ht.hackathon_id = v_h.id and ht.submitted_at is not null loop
    perform private.issue_certificate('hackathon', r.user_id, v_h.school_id, v_h.title, v_uid,
      p_hackathon => v_h.id, p_extra_partners => v_extra);
  end loop;
  for r in select distinct on (tm.user_id) tm.user_id, ht.rank
           from public.hackathon_teams ht
           join public.team_members tm on tm.team_id = ht.team_id
           join public.profiles p on p.id = tm.user_id and p.role = 'student'
           where ht.hackathon_id = v_h.id and ht.rank between 1 and 3
           order by tm.user_id, ht.rank loop
    v_cert := private.issue_certificate('award', r.user_id, v_h.school_id, v_h.title, v_uid,
      p_hackathon => v_h.id, p_extra_partners => v_extra);
    if not (v_cert.snapshot ? 'place') then
      update public.certificates set snapshot = snapshot || jsonb_build_object('place', r.rank) where id = v_cert.id;
    end if;
  end loop;
  select count(*) into v_after from public.certificates c where c.hackathon_id = v_h.id;

  if v_h.status = 'judging' or v_after > v_before or v_stored is distinct from v_places then
    perform private.audit('hackathon.status', 'hackathons', v_h.id::text, v_h.school_id,
      jsonb_build_object('from', v_h.status, 'to', 'finished', 'places', v_places, 'issued', v_after - v_before));
  end if;
  return jsonb_build_object('status', 'finished', 'places', v_places, 'certificates', v_after, 'issued', v_after - v_before);
end $$;

-- 5. Grants (§7.5, §7.7): server-only jobs for the secret key; finish_hackathon for signed-in staff ------
revoke execute on function public.claim_job(text, interval), public.enqueue_notifications(uuid[], text, jsonb, text),
  public.claim_telegram_batch(int), public.finish_hackathon(uuid, jsonb),
  private.telegram_now(), private.is_quiet_hours(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_job(text, interval), public.enqueue_notifications(uuid[], text, jsonb, text),
  public.claim_telegram_batch(int) to service_role;
grant execute on function public.finish_hackathon(uuid, jsonb) to authenticated, service_role;
```

Notes: the award certificate's `title` is the hackathon title; the place lives in `snapshot.place` and is rendered localised («1 место» · «1-орын» · "Place 1"). `set_hackathon_status` is unchanged; the panel never calls it with `finished`, and `finish_hackathon` also completes a hackathon finished without ranks.

### 5.3 Hardening · `20261220000200_p7_hardening.sql` (write exactly this)

```sql
-- P7 hardening: five gaps found while building P7 (not in docs/03 §6.7; each recorded in PROGRESS.md)

-- 1. CAP-A7 (docs/01 §3.3, §8.3; US-QA-01): students' email and phone are never readable through the Data API.
--    The owner sees their own email from the Auth session and everything in export_my_data(); staff keep legal names.
--    From now on profile_private uses column-level SELECT grants: a new column needs its own `grant select (col)`.
do $$
declare v_cols text;
begin
  select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_cols
  from pg_attribute a
  where a.attrelid = 'public.profile_private'::regclass and a.attnum > 0 and not a.attisdropped
    and a.attname not in ('email', 'phone');
  execute 'revoke select on public.profile_private from authenticated';
  execute format('grant select (%s) on public.profile_private to authenticated', v_cols);
end $$;

-- 2. US-CERT-02: cached certificate PDFs (bucket `certificates`) open only for the holder, staff of the holder's
--    school and admin. Committees verify on /verify; Δ5 removed their certificates_select branch, this helper kept it.
create or replace function private.can_view_certificate_owner(p_recipient_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(p_recipient_id = (select auth.uid()), false)
      or (select private.is_admin())
      or exists (select 1 from public.profiles p where p.id = p_recipient_id and p.school_id = (select private.staff_school_id()))
$$;

-- 3. Admin health card (docs/01 §4.2 `/admin` "health"; docs/04 §7.4 and GO-A06 keep-alive check).
create or replace function public.admin_health()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not coalesce(private.is_admin(), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'server_time', now(),
    'jobs', coalesce((select jsonb_object_agg(j.task, j.last_run_at) from private.job_runs j), '{}'::jsonb),
    'telegram', jsonb_build_object(
      'linked', (select count(*) from public.telegram_links t where not t.is_blocked),
      'blocked', (select count(*) from public.telegram_links t where t.is_blocked),
      'pending', (select count(*) from public.notifications n where n.telegram_status = 'pending'),
      'failed_24h', (select count(*) from public.notifications n
                     where n.telegram_status = 'failed' and n.created_at > now() - interval '24 hours'),
      'last_bot_activity', (select max(t.last_interaction_at) from public.telegram_links t)),
    'errors_24h', (select count(*) from public.analytics_events e
                   where e.event in ('server_error', 'client_error') and e.created_at > now() - interval '24 hours'),
    'storage_bytes', (select coalesce(sum(f.size_bytes), 0) from public.work_files f));
end $$;

-- 4. US-CERT-04 corrections (docs/01 §7.4, §7.12, J-10 step 6): the school's school_admin (admin: any time) replaces a
--    wrong certificate within 7 days. The old row is revoked and releases its idempotency keys (signup, defence,
--    hackathon) so the same source carries the new certificate. New hours are a corrected total, as in P3's
--    adjust_hours: the ledger gets the difference to what it already holds for that signup (confirmation row plus any
--    adjustments, so an earlier adjust_hours is never counted twice) and the signup's hours follow.
create or replace function public.reissue_certificate(p_code text, p_reason text, p_hours numeric default null,
  p_title text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_c public.certificates;
  v_new public.certificates;
  v_kind public.certificate_kind;
  v_hours numeric;
  v_delta numeric;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_c from public.certificates where code = private.normalize_certificate_code(p_code) for update;
  if not found then raise exception 'certificate_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_c.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_c.status <> 'issued' or v_c.recipient_id is null then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if not private.is_admin() and v_c.issued_at < now() - interval '7 days' then
    raise exception 'correction_window_closed' using errcode = 'P0001';
  end if;
  if coalesce(char_length(btrim(p_reason)), 0) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  if p_title is not null and char_length(btrim(p_title)) not between 3 and 200 then
    raise exception 'title_required' using errcode = '22023';
  end if;
  v_kind := v_c.kind;
  v_hours := v_c.hours;
  if p_hours is not null then
    if v_c.kind not in ('volunteer_hours', 'participation') then raise exception 'invalid_input' using errcode = '22023'; end if;
    if p_hours < 0 or p_hours > 24 then raise exception 'invalid_hours' using errcode = '22023'; end if;
    v_hours := case when p_hours > 0 then round(p_hours, 1) end;
    v_kind := case when p_hours > 0 then 'volunteer_hours'::public.certificate_kind else 'participation'::public.certificate_kind end;  -- R9
  end if;

  update public.certificates set status = 'revoked', revoked_at = now(), revoked_by = v_uid,
    revoke_reason = left('reissued: ' || btrim(p_reason), 500), pdf_path = null,
    signup_id = null, hackathon_id = null,
    work_id = case when kind = 'project_defense' then null else work_id end
  where id = v_c.id;
  v_new := private.issue_certificate(v_kind, v_c.recipient_id, v_c.school_id, coalesce(btrim(p_title), v_c.title), v_uid,
    p_initiative => v_c.initiative_id, p_signup => v_c.signup_id, p_work => v_c.work_id, p_review => v_c.review_id,
    p_hackathon => v_c.hackathon_id, p_hours => v_hours, p_grade => v_c.grade, p_extra_partners => v_c.partner_ids);
  if v_c.snapshot ? 'place' then
    update public.certificates set snapshot = snapshot || jsonb_build_object('place', v_c.snapshot -> 'place') where id = v_new.id;
  end if;

  v_delta := 0;
  if p_hours is not null and v_c.signup_id is not null then
    select coalesce(v_hours, 0) - coalesce(sum(h.hours), 0) into v_delta
    from public.hours_ledger h
    where h.user_id = v_c.recipient_id and h.initiative_id = v_c.initiative_id;   -- what is booked, as adjust_hours reads it
    if v_delta <> 0 then
      insert into public.hours_ledger (user_id, school_id, initiative_id, signup_id, hours, kind, note, approved_by)
      values (v_c.recipient_id, v_c.school_id, v_c.initiative_id, null, v_delta, 'adjustment',
              left('certificate ' || v_new.code || ': ' || btrim(p_reason), 500), v_uid);
    end if;
    update public.initiative_signups set hours = coalesce(v_hours, 0) where id = v_c.signup_id;
  end if;

  perform private.notify(v_c.recipient_id, 'certificate.revoked',
    jsonb_build_object('code', v_c.code, 'title', v_c.title, 'replaced_by', v_new.code), '/me/certificates');
  perform private.audit('certificate.reissue', 'certificates', v_new.id::text, v_c.school_id,
    jsonb_build_object('old', v_c.code, 'new', v_new.code, 'reason', left(p_reason, 500), 'hours_delta', v_delta));
  return v_new.code;
end $$;

-- 5. docs/01 §7.8 (P4 hand-off): the guest hackathon sheet shows team size and, once finished, places by team name only.
drop function public.showcase_hackathons(int);
create function public.showcase_hackathons(p_limit int default 12)
returns table (id uuid, title text, summary text, status public.hackathon_status, starts_at timestamptz, ends_at timestamptz,
               registration_closes_at timestamptz, partner jsonb, school jsonb, cover_path text, teams_count int,
               min_team_size smallint, max_team_size smallint, results jsonb)
language sql stable security definer set search_path = ''
as $$
  select h.id, h.title, h.summary, h.status, h.starts_at, h.ends_at, h.registration_closes_at,
         (select jsonb_build_object('slug', pa.slug, 'name_ru', pa.name_ru, 'logo_path', pa.logo_path)
          from public.partners pa where pa.id = h.partner_id and pa.is_active),
         jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en), h.cover_path,
         (select count(*)::int from public.hackathon_teams ht where ht.hackathon_id = h.id),
         h.min_team_size, h.max_team_size,
         case when h.status = 'finished' then
           (select coalesce(jsonb_agg(jsonb_build_object('place', ht.rank, 'team', t.name) order by ht.rank), '[]'::jsonb)
            from public.hackathon_teams ht join public.teams t on t.id = ht.team_id
            where ht.hackathon_id = h.id and ht.rank between 1 and 3) end
  from public.hackathons h join public.schools s on s.id = h.school_id
  where h.visibility = 'public'
  order by (h.status in ('announced', 'registration_open', 'in_progress')) desc, h.starts_at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;

revoke execute on function public.admin_health(), public.reissue_certificate(text, text, numeric, text),
  public.showcase_hackathons(int) from public, anon;
grant execute on function public.admin_health(), public.reissue_certificate(text, text, numeric, text) to authenticated, service_role;
grant execute on function public.showcase_hackathons(int) to anon, authenticated, service_role;
```

Before pushing item 1, sweep the app: `rg -n -A8 "profile_private" src scripts tests | rg -n "email|phone|'\*'|\"\*\"|\.select\(\)"` (`-A8` catches a `.select(…)` on the lines after `.from('profile_private')`). Own email → the Auth user (`getUser()` / claims); admin lists → the existing admin client; tests that read `email`/`phone` as `authenticated` → assert `42501` or use `export_my_data()` (never weaken an assertion). A revoked row whose `revoke_reason` starts with `reissued:` is never reinstated (the UI hides «Восстановить» and the action refuses it). Item 4 treats `p_hours` as the corrected total for the signup, like P3's `adjust_hours`; `null` keeps the hours and touches neither the ledger nor the signup, so the «Исправить грамоту» sheet sends `hours` only when the school_admin changed them (§6). Item 5 shows guests only team names of places 1–3 and the two team-size numbers, as docs/01 §7.8 decides; render the results on P4's `/explore` hackathon sheet («Итоги: 1 место — {team}», `hackathons.results.*`).

### 5.4 pgTAP (write exactly these; then run the whole suite)

`supabase/tests/700-jobs-notifications.sql`:

```sql
-- Δ7 (docs/03 §6.7): claim_job, enqueue_notifications, claim_telegram_batch, finish_hackathon.
begin;
select plan(30);

-- 1. Server-only functions
select ok(not has_function_privilege('authenticated', 'public.claim_telegram_batch(int)', 'execute'), 'authenticated cannot claim Telegram rows');
select ok(not has_function_privilege('anon', 'public.claim_telegram_batch(int)', 'execute'), 'guests cannot claim Telegram rows');
select ok(not has_function_privilege('authenticated', 'public.claim_job(text, interval)', 'execute'), 'authenticated cannot claim jobs');
select ok(not has_function_privilege('authenticated', 'public.enqueue_notifications(uuid[], text, jsonb, text)', 'execute'),
          'authenticated cannot enqueue notifications');
select ok(has_function_privilege('service_role', 'public.claim_telegram_batch(int)', 'execute'), 'the secret key can claim');

-- 2. claim_job: at most once per period
select tests.authenticate_as_service_role();
select is(public.claim_job('test_task', interval '1 hour'), true, 'first claim runs the task');
select is(public.claim_job('test_task', interval '1 hour'), false, 'a second tick in the same period is a no-op');
reset role;
update private.job_runs set last_run_at = now() - interval '2 hours' where task = 'test_task';
select tests.authenticate_as_service_role();
select is(public.claim_job('test_task', interval '1 hour'), true, 'runs again once the period has passed');
select throws_ok($$ select public.claim_job('Bad Task!', interval '1 hour') $$, '22023', 'invalid_input', 'task names are validated');

-- 3. enqueue_notifications goes through private.notify (Telegram only for linked users)
reset role;
insert into public.telegram_links (user_id, telegram_user_id, chat_id) values
  ('10000000-0000-4000-a000-000000000005', 7000000005, 7000000005),   -- aru (student)
  ('10000000-0000-4000-a000-000000000002', 7000000002, 7000000002),   -- zavuch (school_admin)
  ('10000000-0000-4000-a000-000000000003', 7000000003, 7000000003);   -- teacher
select tests.authenticate_as_service_role();
select is(public.enqueue_notifications(
            array['10000000-0000-4000-a000-000000000005', '10000000-0000-4000-a000-000000000007',
                  '00000000-0000-4000-a000-00000000dead']::uuid[],
            'initiative.reminder', jsonb_build_object('title', 'Субботник', 'starts_at', (((now() at time zone 'Asia/Almaty')::date + 1) + time '09:00') at time zone 'Asia/Almaty'), '/me/qr'),   -- relative to the pinned clock, never the wall clock
          2, 'one row per existing user; unknown ids are ignored');
reset role;
select results_eq($$ select telegram_status from public.notifications
                     where kind = 'initiative.reminder' and user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array['pending'], 'linked user: queued for Telegram');
select results_eq($$ select telegram_status from public.notifications
                     where kind = 'initiative.reminder' and user_id = '10000000-0000-4000-a000-000000000007' $$,
                  array['skipped'], 'unlinked user: in-app only');

-- 4. claim_telegram_batch: quiet hours, batched kinds, in-app-only kinds, staleness, throttle
do $$
begin
  perform private.notify('10000000-0000-4000-a000-000000000005', 'signup.registered', '{"title": "Субботник"}', '/volunteer');
  perform private.notify('10000000-0000-4000-a000-000000000005', 'initiative.new', '{"title": "Сбор книг"}', '/volunteer');
  perform private.notify('10000000-0000-4000-a000-000000000005', 'report.resolved', '{}', null);
  perform private.notify('10000000-0000-4000-a000-000000000002', 'report.new', '{"reason": "bullying"}', '/teacher/school?view=reports');
  perform private.notify('10000000-0000-4000-a000-000000000002', 'report.new', '{"reason": "spam"}', '/teacher/school?view=reports');
end $$;
select set_config('qadam.now', (((now() at time zone 'Asia/Almaty')::date + time '23:30') at time zone 'Asia/Almaty')::text, true);
select tests.authenticate_as_service_role();
select results_eq($$ select kind || ':' || coalesce(payload ->> 'reason', '') from public.claim_telegram_batch(50) $$,
                  array['report.new:bullying'], 'quiet hours: only a bullying report goes out');
reset role;
select set_config('qadam.now', (((now() at time zone 'Asia/Almaty')::date + time '12:00') at time zone 'Asia/Almaty')::text, true);
select tests.authenticate_as_service_role();
select results_eq($$ select kind from public.claim_telegram_batch(50) order by kind $$,
                  array['initiative.reminder', 'report.new', 'signup.registered'],
                  'daytime: transactional rows go out; batched kinds wait for the daily task');
select results_eq($$ select count(*)::int from public.claim_telegram_batch(50) $$, array[0], 'claimed rows are never returned twice');
reset role;
select results_eq($$ select telegram_status from public.notifications
                     where kind = 'initiative.new' and user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array['pending'], 'batched kind stays pending for the daily task');
select results_eq($$ select telegram_status from public.notifications
                     where kind = 'report.resolved' and user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array['skipped'], 'in-app-only kind is marked skipped');
insert into public.notifications (user_id, kind, payload, link, telegram_status, created_at)
values ('10000000-0000-4000-a000-000000000005', 'signup.promoted', '{"title": "Старое"}', '/volunteer', 'pending', now() - interval '3 days');
select private.notify('10000000-0000-4000-a000-000000000005', 'initiative.reminder',
  jsonb_build_object('title', 'Прошло', 'starts_at', current_setting('qadam.now')::timestamptz - interval '1 hour'), '/me/qr');
insert into public.notifications (user_id, kind, payload, telegram_status, telegram_sent_at)
select '10000000-0000-4000-a000-000000000003', 'work.submitted', '{"title": "W"}', 'sent',
       current_setting('qadam.now')::timestamptz - interval '10 minutes'
from generate_series(1, 3);
select private.notify('10000000-0000-4000-a000-000000000003', 'work.submitted', '{"title": "W4"}', '/teacher/reviews');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int from public.claim_telegram_batch(50) $$, array[0],
                  'stale rows, expired reminders and a 4th new work within the hour are not sent now');
reset role;
select results_eq($$ select count(*)::int from public.notifications
                     where user_id = '10000000-0000-4000-a000-000000000005' and telegram_status = 'skipped'
                       and (kind = 'signup.promoted' or payload ->> 'title' = 'Прошло') $$,
                  array[2], 'stale row and expired reminder are marked skipped');
select set_config('qadam.now', (((now() at time zone 'Asia/Almaty')::date + time '13:30') at time zone 'Asia/Almaty')::text, true);
select tests.authenticate_as_service_role();
select results_eq($$ select kind from public.claim_telegram_batch(50) $$, array['work.submitted'],
                  'the held work notification goes out in the next hour');

-- 5. finish_hackathon (US-HACK-05)
select tests.authenticate_as('timur');
select lives_ok($$ select public.submit_hackathon_materials('40000000-0000-4000-a000-000000000001',
                    '30000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-000000000006') $$,
                'team lead submits final materials');
select tests.authenticate_as('zavuch');
select public.set_hackathon_status('40000000-0000-4000-a000-000000000001', 'in_progress');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001', '{}') $$, 'P0001', 'invalid_transition',
                 'finishing needs the judging status');
select public.set_hackathon_status('40000000-0000-4000-a000-000000000001', 'judging');
select tests.authenticate_as('aru');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001', '{}') $$, '42501', null,
                 'students cannot finish a hackathon');
select tests.authenticate_as('teacher_pending');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001', '{}') $$, '42501', null,
                 'a pending teacher has no staff powers (NULL-gotcha regression)');
select tests.authenticate_as('zavuch');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001',
                    '{"1": "30000000-0000-4000-a000-000000000002"}') $$, '22023', 'invalid_input',
                 'a place needs a registered team with a final submission');
select results_eq($$ select (public.finish_hackathon('40000000-0000-4000-a000-000000000001',
                      '{"1": "30000000-0000-4000-a000-000000000001"}') ->> 'issued')::int $$,
                  array[6], 'finish issues 3 hackathon + 3 award certificates');
select results_eq($$ select h.status::text || ':' || ht.rank from public.hackathons h
                     join public.hackathon_teams ht on ht.hackathon_id = h.id
                     where h.id = '40000000-0000-4000-a000-000000000001' and ht.team_id = '30000000-0000-4000-a000-000000000001' $$,
                  array['finished:1'], 'status finished, place 1 stored');
select results_eq($$ select count(*)::int from public.certificates
                     where hackathon_id = '40000000-0000-4000-a000-000000000001' and kind = 'award' and snapshot ->> 'place' = '1' $$,
                  array[3], 'award certificates carry the place in the snapshot');
select results_eq($$ select (public.finish_hackathon('40000000-0000-4000-a000-000000000001',
                      '{"1": "30000000-0000-4000-a000-000000000001"}') ->> 'issued')::int $$,
                  array[0], 'finishing twice issues nothing new');
select throws_ok($$ select public.finish_hackathon('40000000-0000-4000-a000-000000000001', '{}') $$, 'P0001', 'invalid_transition',
                 'results cannot change after finishing');
select * from finish();
rollback;
```

`supabase/tests/710-p7-hardening.sql`:

```sql
-- P7 hardening migration: contact columns, certificate PDF cache, admin_health, reissue_certificate, guest results.
begin;
select plan(21);
select set_config('t.cert', (select code from public.certificates
                             where recipient_id = '10000000-0000-4000-a000-000000000005' and kind = 'volunteer_hours'), true);
select set_config('t.signup', (select signup_id::text from public.certificates
                               where recipient_id = '10000000-0000-4000-a000-000000000005' and kind = 'volunteer_hours'), true);

-- 1. CAP-A7: email and phone are not readable through the Data API, legal names stay readable for staff (CAP-A6)
select tests.authenticate_as('teacher');
select throws_ok($$ select email from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                 '42501', null, 'teacher cannot read a student''s email');
select throws_ok($$ select phone from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                 '42501', null, 'teacher cannot read a student''s phone');
select results_eq($$ select full_name from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array['Сейткали Аружан'], 'teacher still reads the legal name');
select tests.authenticate_as('aru');
select results_eq($$ select (public.export_my_data() -> 'private') ? 'email' $$, array[true],
                  'the student still gets her own email in the data export');
select lives_ok($$ update public.profile_private set notification_prefs = '{"telegram": false, "telegram_muted": []}'
                   where user_id = auth.uid() $$, 'owner still updates her own settings');

-- 2. Cached certificate PDFs: holder, own-school staff and admin only
reset role;
insert into storage.objects (bucket_id, name) values
  ('certificates', '10000000-0000-4000-a000-000000000005/' || current_setting('t.cert') || '/ru.pdf');
select tests.authenticate_as('committee');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'certificates' $$, array[0],
                  'committee cannot open cached certificate PDFs');
select tests.authenticate_as('dana');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'certificates' $$, array[0],
                  'a schoolmate cannot open them');
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'certificates' $$, array[1], 'the holder can');
select tests.authenticate_as('teacher');
select results_eq($$ select count(*)::int from storage.objects where bucket_id = 'certificates' $$, array[1], 'own-school staff can');

-- 3. admin_health
select throws_ok($$ select public.admin_health() $$, '42501', null, 'admin_health is admin-only');
select tests.authenticate_as('admin');
select results_eq($$ select public.admin_health() ?& array['jobs', 'telegram', 'errors_24h', 'server_time'] $$, array[true],
                  'admin gets the health keys');

-- 4. reissue_certificate (US-CERT-04)
select tests.authenticate_as('teacher');
select throws_ok($$ select public.reissue_certificate(current_setting('t.cert'), 'Неверные часы', 2.5) $$, '42501', null,
                 'only the school''s school_admin (or admin) reissues');
select tests.authenticate_as('zavuch');
select set_config('t.new', public.reissue_certificate(current_setting('t.cert'), 'Неверные часы', 2.5), true);
select results_eq($$ select status::text || ':' || coalesce(revoked_reason, '') from public.verify_certificate(current_setting('t.cert')) $$,
                  array['revoked:revoked'], 'the old code verifies as revoked');
select results_eq($$ select status::text || ':' || hours from public.verify_certificate(current_setting('t.new')) $$,
                  array['issued:2.5'], 'the new code is valid with the corrected hours');
select results_eq($$ select sum(hours) from public.hours_ledger where user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array[2.5::numeric], 'the hours ledger follows the correction');
select results_eq($$ select hours from public.initiative_signups where id = current_setting('t.signup')::uuid $$,
                  array[2.5::numeric], 'the signup carries the corrected hours');
select throws_ok($$ select public.reissue_certificate(current_setting('t.cert'), 'Ещё раз') $$, 'P0001', 'invalid_transition',
                 'a revoked certificate cannot be reissued again');
select lives_ok($$ select public.adjust_hours(current_setting('t.signup')::uuid, 3, 'По заявлению ученицы') $$,
                'P3''s adjust_hours books a later correction (2.5 → 3)');
select set_config('t.new2', public.reissue_certificate(current_setting('t.new'), 'Часы по заявлению', 3), true);
select results_eq($$ select sum(hours) from public.hours_ledger where user_id = '10000000-0000-4000-a000-000000000005' $$,
                  array[3::numeric], 'reissuing with the hours adjust_hours already booked adds nothing (no double count)');
-- 5. Guest hackathon sheet: team size; places by team name only once finished
select tests.clear_authentication();
select results_eq($$ select min_team_size || '-' || max_team_size || ':' || (results is null)::text from public.showcase_hackathons()
                     where id = '40000000-0000-4000-a000-000000000001' $$, array['2-4:true'], 'guests see team size, no results before finishing');
reset role;
update public.hackathons set status = 'in_progress' where id = '40000000-0000-4000-a000-000000000001';
update public.hackathons set status = 'judging' where id = '40000000-0000-4000-a000-000000000001';
update public.hackathons set status = 'finished' where id = '40000000-0000-4000-a000-000000000001';
update public.hackathon_teams set rank = 1 where team_id = '30000000-0000-4000-a000-000000000001';
select tests.clear_authentication();
select results_eq($$ select results from public.showcase_hackathons() where id = '40000000-0000-4000-a000-000000000001' $$,
                  array['[{"team": "Smart Astana", "place": 1}]'::jsonb], 'after finishing guests see places by team name only');
select * from finish();
rollback;
```

`supabase/tests/720-capability-matrix.sql` (US-QA-01; the three rows marked Δ5 depend on P5's migration):

```sql
-- US-QA-01: every denied cell of docs/01 §3.3 that involves student data, asserted per role.
begin;
select plan(19);

-- Guest × CAP-A5, A6, A7, B7, C4, C5
select tests.clear_authentication();
select throws_ok($$ select id from public.profiles $$, '42501', null, 'guest × CAP-A5: no student cards');
select throws_ok($$ select full_name from public.profile_private $$, '42501', null, 'guest × CAP-A6: no legal names');
select throws_ok($$ select user_id from public.profile_private $$, '42501', null, 'guest × CAP-A7: no contacts');
select throws_ok($$ select user_id from public.initiative_signups $$, '42501', null, 'guest × CAP-B7: no participant lists');
select throws_ok($$ select id from public.works $$, '42501', null, 'guest × CAP-C4: no works table');
select throws_ok($$ select id from public.work_files $$, '42501', null, 'guest × CAP-C5: no file rows');
select results_eq($$ select count(*)::int from public.global_search('Аружан') where section = 'profiles' $$, array[0],
                  'guest × CAP-A5: search never returns people');

-- Student × CAP-B7, CAP-C6, CAP-A7
select tests.authenticate_as('dana');
select results_eq($$ select count(*)::int from public.initiative_signups where user_id <> auth.uid() $$, array[0],
                  'student × CAP-B7: only her own signups');
select results_eq($$ select count(*)::int from public.work_reviews where work_id = '50000000-0000-4000-a000-000000000001' $$, array[0],
                  'student × CAP-C6: no reviews (marks, comments) of another student''s work');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 5::smallint, 'ok') $$,
                 '42501', null, 'student × CAP-C6: cannot review');
select throws_ok($$ select email from public.profile_private where user_id = auth.uid() $$, '42501', null,
                 'student × CAP-A7: contacts only via the Auth session and the data export');

-- Teacher × CAP-A7
select tests.authenticate_as('teacher');
select throws_ok($$ select email, phone from public.profile_private where user_id = '10000000-0000-4000-a000-000000000005' $$,
                 '42501', null, 'teacher × CAP-A7: no student email or phone');

-- Committee × students without opt-in, marks and comments
select tests.authenticate_as('committee');
select results_eq($$ select count(*)::int from public.profiles where role = 'student' and not committee_visible $$, array[0],
                  'committee × no opt-in: invisible cards');
select throws_ok($$ select public.committee_student_detail('10000000-0000-4000-a000-000000000007') $$, 'P0002', null,
                 'committee × no opt-in: no portfolio');
select results_eq($$ select count(*)::int from public.work_reviews $$, array[0], 'committee × comments: no review rows');
select results_eq($$ select count(*)::int from public.works $$, array[0], 'committee × works: masked RPCs only (Δ5)');
select results_eq($$ select count(*)::int from public.certificates $$, array[0], 'committee × certificates: masked RPCs only (Δ5)');
select results_eq($$ select jsonb_path_exists(public.committee_student_detail('10000000-0000-4000-a000-000000000005'), '$.works[*].grade')
                       or jsonb_path_exists(public.committee_student_detail('10000000-0000-4000-a000-000000000005'), '$.certificates[*].grade') $$,
                  array[false], 'committee × marks: no grade anywhere in the portfolio (Δ5)');
select results_eq($$ select count(*)::int from public.profile_private where user_id <> auth.uid() $$, array[0],
                  'committee × PII: never reads profile_private directly');
select * from finish();
rollback;
```

If P3's seed change (Δ3 item 13) or a later seed edit changes a seeded fact these tests read (aru's 2 h `volunteer_hours` certificate and its signup, confirmed at seed time so `adjust_hours` and `reissue_certificate` are inside their 7 days; hackathon `40000000-…0001` in `registration_open`, team `30000000-…0001` with timur, aru and s1, work `50000000-…0006` owned by that team), adjust the expected value, never the intent.

**`scripts/rls-smoke.ts` additions:** an `authenticated` call to `claim_telegram_batch` returns an error and claims nothing; `g.serikovna` selecting `email` from `profile_private` gets `42501`; after the admin client uploads a dummy PDF to `certificates/<aru>/<code>/ru.pdf`, the committee client's `storage.from('certificates').download(path)` fails and `aru`'s succeeds; `aru` calling `finish_hackathon` gets `42501`.

### 5.5 Server actions and route handlers (docs/03 §3.6 contract: zod first, authorise inside, one RPC, `ActionResult`, `dbError`, `refresh()`, `after(flushTelegram)` when the RPC notifies)

| Action / route | File | Input (zod) | Calls | Notes and errors |
|---|---|---|---|---|
| `GET /api/certificates/[code]/pdf` | `src/app/api/certificates/[code]/pdf/route.ts` | `code` (normalised), `lang?` ∈ ru/kk/en | viewer's client `certificates` select → secret-key Storage | sketch below; 404/410/401/303 |
| `getVerifyQrSvg` | `src/features/certificates/actions.ts` | `code` | none (renders `renderQrSvg(siteOrigin + '/verify/' + code)`) | requires a viewer who can read the row |
| `verifyCode` | same | `code` | `verify_certificate` | for the committee sheet; same view model as the page |
| `issueAward` | same | `userId` uuid, `title` 3–200 trimmed | `issue_award_certificate(p_user_id, p_title)` | guard: if the caller issued an `award` with the same recipient and title in the last 2 minutes (RLS read), return that code; `certificate_issued {kind: 'award'}`; `after(flushTelegram)` |
| `revokeCertificate` | same | `code`, `reason` 3–500 | `revoke_certificate(p_code, p_reason)` | then secret-key `list` + `remove` of `<recipient_id>/<code>/`; `after(flushTelegram)` |
| `reinstateCertificate` | same | `code` | `revoke_certificate(p_code, null, true)` | refuse when `revoke_reason` starts with `reissued:` (`errors.forbidden`) |
| `reissueCertificate` | same | `code`, `reason` 3–500, `hours?` 0–24 step 0.5, `title?` 3–200 | `reissue_certificate` | `hours` = the corrected total, sent only when the school_admin changed it (omitted → hours, ledger and signup stay); cache cleanup as revoke; `correction_window_closed`; `after(flushTelegram)` |
| `searchSchoolStudents` | same | `q` 2–60 | viewer's client: verified students of the school by display name or legal name, 10 rows | staff only (RLS); used by the award sheet |
| `finishHackathon` | `src/features/hackathons/actions.ts` | `hackathonId`, `places` = `{ '1'?: uuid, '2'?: uuid, '3'?: uuid }`, distinct values | `finish_hackathon` | toast count from `issued`; `invalid_transition` → «Итоги уже опубликованы»; `after(flushTelegram)` |
| `createPartner`, `updatePartner`, `setPartnerAsset`, `setSchoolPartner` | `src/features/admin/actions.ts` | slug `^[a-z0-9-]{2,40}$`, names (ru 2–160, kk/en ≤ 160), kind enum, website `https://…`, sort 0–999, active; asset `kind` seal/logo + path `<slug>/(seal|logo).(png|jpg)` | direct writes under admin RLS (`partners`, `school_partners` upsert/delete) | `requireViewer()` + an `isAdmin` pre-check → `errors.forbidden` (P2 C7: no redirects from actions; RLS decides); the file itself goes browser → Storage first |
| `startTelegramLink` | `src/features/telegram/actions.ts` | — | `create_telegram_link_token()` | returns `{ url: 'https://t.me/<bot>?start=<token>', qrSvg, expiresAt }`; hidden when the bot is not configured |
| `unlinkTelegram` | same | — | delete own `telegram_links` row (RLS) | |
| `saveNotificationPrefs` | same | `{ telegram: boolean, muted: Kind[] }`, kinds ⊆ the groups of §5.6 | update own `profile_private.notification_prefs` | toast «Сохранено» |
| `sendCouponToTelegram` | same | `slug` | secret key: own coupon + campaign → `sendCouponPhoto` | linked users only; client disables the button 30 s |
| `exportMyData` (P2) | P2's file (domain `privacy`) | — | `export_my_data()` + `createSignedUrls(paths, 600)` with the viewer's client | adds `files_signed[]`; `export_created {format: 'json', scope: 'my_data'}` |
| `reportClientError` | `src/features/analytics/actions.ts` | `digest?` ≤ 64, `route` ≤ 120, `name` ≤ 60 | `track('client_error', …)` | no message text |
| `POST /api/telegram/webhook` | `src/app/api/telegram/webhook/route.ts` | Telegram update | secret-key handlers (§5.7) | 404 when the bot env is missing; 401 on a wrong secret (grammY) |
| `GET`/`POST /api/cron/tick` | `src/app/api/cron/tick/route.ts` | bearer | tasks (§5.9) | 401 first; JSON summary |

Normalise codes with one shared function, unit-tested with the SQL vectors: P5's `normalizeCertificateCode` (create it exactly like this if it is missing).

```ts
// src/features/certificates/code.ts — mirrors private.normalize_certificate_code
export function normalizeCertificateCode(input: string): string | null {
  const v = input.replace(/[^A-Za-z0-9]/g, '').toUpperCase().replace(/[ILO]/g, (c) => (c === 'O' ? '0' : '1'))
  if (/^QDM[0-9A-HJKMNP-TV-Z]{8}$/.test(v)) return `QDM-${v.slice(3, 7)}-${v.slice(7, 11)}`
  if (/^[0-9A-HJKMNP-TV-Z]{8}$/.test(v)) return `QDM-${v.slice(0, 4)}-${v.slice(4, 8)}`
  return null
}
```

PDF route (the viewer's RLS decides before the secret key is touched):

```ts
// src/app/api/certificates/[code]/pdf/route.ts
export const runtime = 'nodejs'
export const maxDuration = 30
const H = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }
export async function GET(req: Request, ctx: RouteContext<'/api/certificates/[code]/pdf'>) {
  const code = normalizeCertificateCode((await ctx.params).code)
  if (!code) return new Response('Not found', { status: 404, headers: H })
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims) return req.headers.get('accept')?.includes('text/html')
    ? Response.redirect(new URL(`/login?next=${encodeURIComponent(new URL(req.url).pathname)}`, req.url), 303)
    : new Response('Unauthorized', { status: 401, headers: H })
  const { data: c } = await supabase.from('certificates')
    .select('id, code, kind, status, recipient_id, title, recipient_name, hours, snapshot, issued_at, pdf_path')
    .eq('code', code).maybeSingle()                           // holder, own-school staff, admin (Δ5: no committee)
  if (!c) return new Response('Not found', { status: 404, headers: H })
  if (c.status === 'revoked' || !c.recipient_id) return new Response('Gone', { status: 410, headers: H })
  const lang = await resolvePdfLocale(new URL(req.url).searchParams.get('lang'), supabase, auth.claims.sub)
  const admin = createAdminClient()
  const path = `${c.recipient_id}/${c.code}/${lang}.pdf`
  let bytes = c.pdf_path ? await downloadOrNull(admin, path) : null
  if (!bytes) {
    bytes = await renderCertificatePdf({ ...toPdfInput(c), lang, verifyUrl: `${siteOrigin()}/verify/${c.code}` })
    await uploadQuietly(admin, path, bytes)                  // upsert, contentType application/pdf; log and continue on failure
    if (!c.pdf_path) await admin.from('certificates').update({ pdf_path: `${c.recipient_id}/${c.code}/` }).eq('id', c.id)
  }
  return new Response(Buffer.from(bytes), { headers: { ...H, 'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename="${c.code}.pdf"` } })
}
```

`resolvePdfLocale`: `?lang=` when valid, else the `NEXT_LOCALE` cookie, else `profiles.locale`, else `ru`. `siteOrigin()` = `NEXT_PUBLIC_SITE_URL` (production) or `getSiteUrl()` on previews.

### 5.6 Notification groups and copy rendering

```ts
// src/features/telegram/groups.ts — single source for settings, preferences validation and tests
export const STUDENT_GROUPS = {
  forYou: ['initiative.new', 'team.recruiting', 'hackathon.registration_open'],
  mySignups: ['signup.registered', 'signup.waitlisted', 'signup.promoted', 'initiative.changed', 'initiative.cancelled',
    'initiative.approved', 'initiative.returned'],
  reminders: ['initiative.reminder'],
  reviews: ['work.reviewed', 'work.needs_revision', 'work.hidden'],
  teams: ['team.application_new', 'team.application_decided', 'hackathon.registered'],
  certificates: ['certificate.issued', 'certificate.revoked'],
  digest: ['digest.weekly'],
} as const
export const STAFF_GROUPS = { staffDigest: ['digest.teacher'] } as const
export const ALWAYS_TELEGRAM = ['coupon.issued', 'coordinator.granted', 'membership.verified', 'consent.recorded', 'telegram.linked',
  'teacher.verification_requested', 'teacher.verified', 'teacher.status_changed', 'role.changed', 'work.submitted',
  'review.overdue', 'confirm.pending', 'proposal.pending', 'initiative.proposed', 'membership.requested', 'consent.requested',
  'report.new'] as const
export const IN_APP_ONLY = ['report.resolved', 'hours.dispute'] as const
```

A group toggle writes or removes all its kinds in `telegram_muted`; `telegram: false` mutes everything. A unit test proves that the union equals the docs/03 §12.2 kinds (minus the reserved `coupon.redeemed`) with no duplicates.

P3's `renderNotification(kind, payload, t, format)` in `src/features/notifications/kinds.ts` stays the single renderer for the bell and Telegram: give it a `channel: 'in_app' | 'telegram'` option that reads `notifications.<kind_with_underscore>.title/body` (in-app) or `telegram.<kind_with_underscore>` (Telegram, same text as the in-app body unless §7 says otherwise) and keep it pure. Values: `starts_at` → `date` and `time` via `src/lib/dates.ts`; `location` → `place` (null → «онлайн»); `status` → `decision` for `team.application_decided`; `reason` of `report.new` → `common.report.reason.<code>` (P4 §7 split `common.report.reasons` into per-reason keys; P5 §6.2.16 renders them); `hours` of `certificate.issued` and `title` + `expires_at` of `coordinator.granted` come from the payload (§0 item 7); `grade` is never used. If an ICU argument of the chosen message is missing, render the `.title` instead and log the kind once. Translators come from `createTranslator({ locale, messages, timeZone: 'Asia/Almaty' })` with the three message files imported statically (no request context needed in jobs).

### 5.7 Telegram pipeline

- **Config** `src/features/telegram/config.ts` (server-only): `telegramBot()` → `{ username }` from `TELEGRAM_BOT_INFO` (null when missing, invalid or `replace_me_bot`; UI entry points hide then); `telegramSendingEnabled()` = `TELEGRAM_BOT_TOKEN` set. `api.ts`: one `new Api(token)` with `api.config.use(autoRetry({ maxRetryAttempts: 3, maxDelaySeconds: 10 }))`.
- **Fan-out** `src/features/notifications/telegram-fanout.ts`:

```ts
export async function flushTelegram({ budgetMs = 240_000 } = {}): Promise<{ sent: number; failed: number }> {
  if (!telegramSendingEnabled()) return { sent: 0, failed: 0 }          // never claim what cannot be sent
  const db = createAdminClient(), api = telegramApi(), t0 = Date.now()
  let sent = 0, failed = 0
  while (Date.now() - t0 < budgetMs) {
    const { data, error } = await db.rpc('claim_telegram_batch', { p_limit: 50 })
    if (error || !data?.length) break
    const enrich = await loadEnrichment(db, data)                        // fallback only: rows without payload.hours / payload.title (written before Δ3)
    for (const msg of groupForSending(data)) {                           // per user; coupon.issued and report.new alone
      try { await deliver(api, db, msg, enrich); sent += msg.rows.length }
      catch (e) {
        failed += msg.rows.length
        await db.from('notifications').update({ telegram_status: 'failed' }).in('id', msg.rows.map((r) => r.notification_id))
        if (e instanceof GrammyError && e.error_code === 403) await db.from('telegram_links').update({ is_blocked: true }).eq('user_id', msg.userId)
      }
      await sleep(40)                                                    // ≈ 25 messages/s (docs/03 §12.5)
    }
  }
  return { sent, failed }
}
```

  `deliver`: one row → `renderNotification(…, { channel: 'telegram' })` + one `InlineKeyboard().url(t('telegram.open'), site + link + '?src=tg&nk=<kind>')` (`&` when the link has a query); two or more rows → `telegram.merged.title` + up to five «• …» lines + `telegram.merged.more` and one button to `/notifications?src=tg&nk=merged`; `coupon.issued` → `sendCouponPhoto`. Plain text, no `parse_mode`, ≤ 3,500 characters. Never log chat ids, names or payload text; log notification ids and Telegram error codes.
- **Coupon photo** `src/features/telegram/coupon.ts`: secret key reads the user's coupon for the campaign (`token`, `short_code`, `status`, `is_test`) and the campaign (`slug`, `prize_label`, `redeem_location`, `redeem_ends_at`); active and not ended → `sendPhoto(chatId, new InputFile(await renderQrPng(site + '/coupon/' + token, 512, 2), 'coupon.png'), { caption, protect_content: true, reply_markup })`, caption = prize in the locale + «Код: XXXX-XXXX» + place (+ «ТЕСТ» for test coupons), button «Открыть купон» → `/me/coupon?c=<slug>`; redeemed → `telegram.coupon.redeemed`; void or ended → `telegram.coupon.void`.
- **Webhook** (lazy bot so the build never needs the token):

```ts
// src/app/api/telegram/webhook/route.ts
export const runtime = 'nodejs'
export const maxDuration = 30
let handle: ((req: Request) => Promise<Response>) | undefined
export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_BOT_INFO || !secret) return new Response(null, { status: 404 })
  handle ??= webhookCallback(createBot(productionDeps()), 'std/http', { secretToken: secret })
  return handle(req)
}
```

  `src/features/telegram/bot.ts`: `createBot(deps)` = `new Bot(token, { botInfo: JSON.parse(TELEGRAM_BOT_INFO) })` + autoRetry + `registerCommands(bot, deps)`. `commands.ts` registers on `bot.chatType('private')`: `start`, `qr`, `events`, `coupon`, `help`, `unlink`, and `on('message')` → help (linked) or the welcome (unlinked). `deps` (`TelegramDeps`, injected for tests): `consumeLinkToken`, `userContext` (`telegram_user_context`), `couponDetails`, `markLinkedNotificationSent`, `unlink`, `track`. Handlers finish well inside 10 s; no flush in the webhook.
- **`/start <token>`** (`ctx.match` matches `^[A-Za-z0-9_-]{32}$`): `consume_telegram_link_token(token, from.id, chat.id, from.username)` → error message `token_invalid` → `telegram.link.tokenInvalid`, `telegram_already_linked` → `telegram.alreadyLinked`; success → `userContext` → reply `telegram.link.done` in the profile locale, mark the user's pending `telegram.linked` row `sent`, track `telegram_linked`, send the live coupon if `context.coupon` is active. `/start` without a token (or an unlinked chat): `telegram.start.welcome` with a URL button to `/me/settings`, language from `from.language_code` (`kk`, `ru`, `en`, else `ru`).
- **`scripts/set-webhook.mts`** (docs/03 §13.1): `setWebhook(site + '/api/telegram/webhook', { secret_token, drop_pending_updates: true, allowed_updates: ['message', 'callback_query'] })`, `setMyCommands` for `ru` (default, no language code), `kk` and `en` from `telegram.commands.*`, then prints `getWebhookInfo()` and `getMe()` (copy into `TELEGRAM_BOT_INFO`).

### 5.8 Certificate PDF (`src/lib/pdf/certificate.ts`, server-only)

- **Fonts:** `scripts/make-pdf-fonts.mjs` exactly as docs/03 §14.4 from `assets/fonts/src/Inter[opsz,wght].ttf` (Google Fonts `ofl/inter`, commit `assets/fonts/src/OFL.txt`); output `assets/fonts/Inter-{Regular,SemiBold,Bold}.pdf.ttf` committed; `src/lib/pdf/fonts.ts` reads them once per instance; `next.config.ts` `outputFileTracingIncludes['/api/certificates/**'] = ['./assets/fonts/*.pdf.ttf', './assets/pdf/**']`. If the acceptance render shows a missing Kazakh glyph, switch to the static TTFs of `rsms/inter` v4.1 and record it.
- **Input:** `{ code, kind, title, recipientName, hours, issuedAt, snapshot: { school, partners[], signatory, place?, defended_on? }, lang, verifyUrl }`. The type has no grade field (R6).
- **Layout** (A4 landscape 841.89 × 595.28 pt, origin bottom-left, margin 48, colours from `src/config/tokens.ts`; adjust by ≤ 8 pt for balance):

| Element | Spec |
|---|---|
| Top band | violet rectangle, full width, 10 pt, at the top edge |
| Logo | `assets/pdf/qadam-logo.png` 26 pt tall at (48, 521) |
| School | snapshot school name in `lang` (fallback `ru`), Regular 11 `muted`, right-aligned at x = 793.89, y = 530 |
| Kind title | `certificates.pdf.kind.<kind>`, Bold 32 `ink`, centred, y = 430 |
| Lead | `certificates.pdf.lead`, Regular 12 `muted`, centred, y = 398 |
| Holder | `recipient_name`, SemiBold 28 shrinking to 18 to fit 640, centred, y = 358 |
| Place (awards with `snapshot.place`) | `certificates.place`, SemiBold 16 `violetPress`, centred, y = 326 (body moves down 26) |
| Body | `certificates.pdf.body.<kind>` with `{title}` and `{hours}` (ICU plural), Regular 14, line height 19, wrapped at 600 and each line centred, from y = 322, max 4 lines (ellipsis) |
| Date | `certificates.pdf.date` with the issue date server-formatted in `lang` (`project_defense` with `snapshot.defended_on`: `certificates.pdf.defendedOn` with that date), Regular 11 `muted`, centred, y = 226 |
| Confirmation | `certificates.confirmedBy` (SemiBold 11) at (48, 150); signatory name (Regular 11) at (48, 134); title (Regular 10 `muted`) at (48, 120); skip empty lines |
| Seals | up to 4 snapshot partners with a `seal_path`, 56 pt tall (max 90 wide), gap 16, centred on x = 420.9, bottom y = 48; PNG/JPEG sniffed by magic bytes (`89 50 4E 47` / `FF D8 FF`); fetched from the public `partner-assets` URL with a 3 s timeout, cached in module memory 10 minutes; a missing or failing seal is skipped |
| QR | `renderQrPng(verifyUrl, 440, 1)` drawn 104 × 104 at (689.89, 48) |
| Code and URL | code SemiBold 12 right-aligned at x = 677.89, y = 120; `certificates.pdf.verifyAt` with the URL, Regular 9 `muted`, right-aligned, wrapped at 230, from y = 104 |

- Metadata: ``setTitle(`${brand.name} ${code}`)``, `setLanguage(lang === 'kk' ? 'kk-KZ' : lang === 'en' ? 'en' : 'ru-RU')`, `setCreator(brand.name)` (`brand` from `src/config/brand.ts`); no person in metadata. Pure helpers `wrapLines(text, font, size, maxWidth)` and `fitSize(text, font, max, min, width)` are unit-tested.
- Cache: `certificates/<recipient_id>/<code>/<lang>.pdf` (upsert); revoke and reissue delete the prefix; after any layout fix run `scripts/purge-certificate-cache.ts` (secret key: remove every object in the bucket, set `pdf_path = null`) and record it.

### 5.9 Scheduled tasks (`/api/cron/tick`)

Route: `runtime = 'nodejs'`, `maxDuration = 300`, `GET` and `POST` share one handler (Schedules POST by default); 401 unless `CRON_SECRET` is set and `Authorization` equals `Bearer ${CRON_SECRET}`. Each task runs only when `claim_job(task, every)` returns true and its gate holds (local time Asia/Almaty via a pure, tested `almatyClock(now)`, added next to P3's helpers in `src/lib/almaty.ts`); a failing task is logged and the next one runs; the response lists `ran`, `skipped`, `failed`. Order: `keepalive`, `telegram_flush`, `account_deletion`, `retention`, `orphans`, `staff_nudges`, `evening`, `reminders_2h`, `digest`, then `telegram_flush` again (budget 60 s).

| Task | `claim_job` interval · gate | Does |
|---|---|---|
| `keepalive` | 1 minute · always | `admin.from('schools').select('id').limit(1)` |
| `telegram_flush` | 1 minute · not quiet | `flushTelegram({ budgetMs: 120_000 })` |
| `account_deletion` | 20 hours · always | profiles with `profile_private.deletion_requested_at < now() − 7 days` (secret key): `prepare_account_deletion(id)` → `remove` returned `work-files`, `avatars` and `certificates` paths and everything under `certificates/<id>/` (`list` recursively) → `auth.admin.deleteUser(id)` |
| `retention` | 20 hours · only if P1 recorded that `pg_cron` is unavailable (`RETENTION_IN_TICK` constant in `src/features/admin/tick-config.ts`) | `rpc('run_retention')` |
| `orphans` | 20 hours · always | `work-files`: with the secret key, load every `work_files.storage_path` and every non-null `works.cover_path`; list the root folders, then each folder; delete objects older than 24 h whose path is in neither set (Storage API only). Covers are separate `<work_id>/<uuid>.jpg` objects referenced by `works.cover_path`, not `work_files` rows (P4 §5.4); keep the selection a pure, tested function (§9.1) |
| `staff_nudges` | 20 hours · ≥ 08:00 | per recipient, one row per kind via `enqueue_notifications`: `review.overdue` `{count, days}` (submitted > 3 days → reviewer, else school_admins; > 7 days → school_admins too), link `/teacher/reviews`; `confirm.pending` `{initiative_id, title, days}` (published, ended > 24 h, attended rows unconfirmed → curator = `approved_by` for student proposals else `created_by`; > 7 days → school_admins), link `/teacher/initiatives/<id>`; `proposal.pending` `{count}` (pending_approval, `updated_at` > 3 days → preferred curator if verified staff, else school_admins), link `/teacher/initiatives?seg=pending`; `membership.requested` `{count}` (students with `school_verified_at` and `membership_declined_at` null), `consent.requested` `{count}` (`consent_requested_at` in the last 24 h and no consent), both → school_admins, link `/teacher/school?view=students`; `hours.dispute` rows 7–8 days old with `payload.initiative_id` → copied to that school's school_admins. Then send the batched staff kinds now (below) |
| `evening` | 20 hours · 18:00–21:59 | `initiative.reminder` `{initiative_id, title, starts_at, location, window: 'day_before'}` for tomorrow's published initiatives → registered students, link `/me/qr`; `team.recruiting` `{team_id, team, role}` for open roles created in the last 24 h → verified students of the team's school (not members) whose `skills` contain the lower-cased role title, link `/teams/<id>`; then the students' «Для тебя» batch |
| `reminders_2h` | 10 minutes · not quiet | published initiatives starting in [now + 2 h, now + 2 h 15 min) → registered students without a `2h` reminder for it, `window: '2h'` |
| `digest` | 6 days · Sunday 18:00–21:59 | `digest.weekly` and `digest.teacher` per §4 P7-S12, Telegram only (no rows), linked users whose prefs allow it |

Batched kinds (`initiative.new`, `team.recruiting`, `hackathon.registration_open`, `membership.requested`, `consent.requested`) are never returned by `claim_telegram_batch`. `sendBatchedRows(kinds)` (secret key) loads pending rows of those kinds (≤ 48 h), groups them per user, claims each group with `update … set telegram_status = 'sent', telegram_sent_at = now() where id in (…) and telegram_status = 'pending'` (`.select('id')`), sends only what it claimed (students: one `telegram.forYou` message with the count and a button to the single item or `/volunteer`; staff: the rendered row), and marks failures as the fan-out does.

`vercel.json` (keep the two daily crons as the safety net):

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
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

If the Hobby deployment rejects `schedules`, configure the 15-minute Schedule in the dashboard per Vercel's docs, or ship without it (then `reminders_2h` never runs; record it). `CRON_SECRET` must be at least 16 random characters.

### 5.10 Analytics and error monitoring
- Add to `src/features/analytics/events.ts`: `server_error` `{ route ≤ 120, route_type: render|route|action|proxy, digest? }`, `client_error` `{ route ≤ 120, name ≤ 60, digest? }` (also in `CLIENT_EVENTS`), and `json` in `export_created.format`. Emit `certificate_verified`, `telegram_linked`, `notification_opened {channel: 'telegram'}` (a client hook reads `src=tg&nk=<kind>`, tracks, then strips the params with `history.replaceState`), `share_card_created`, `certificate_issued {kind}` from the P7 actions.
- `src/instrumentation.ts`: `export const onRequestError: Instrumentation.onRequestError` → when `process.env.NEXT_RUNTIME === 'nodejs'`, dynamically import `src/features/analytics/errors.ts` and track `server_error` with `context.routePath` (a file path pattern, never the request URL), `context.routeType` and the digest; at most 30 writes per minute per instance, then `console.error` only. `app/error.tsx` and `app/global-error.tsx` call `reportClientError({ digest, route: usePathname-derived pattern })` once.

## 6. Screens, routes and components

| Route / surface | Files | Data | States | Primary · components · art · test ids |
|---|---|---|---|---|
| `/me/certificates` (P3/P5 → P7) | P5's sheet + `src/components/certificates/certificate-actions.tsx` | own `certificates` rows (incl. `snapshot.place`) | P3/P5 states stay (empty, list, revoked pill, the first-certificate celebration); revoked → no PDF button | in `certificate-sheet`: ink «Скачать PDF» (`href` the PDF route with `lang`), soft «Скопировать ссылку для проверки» (toast «Ссылка скопирована»), ghost «Показать QR» (`Dialog` + `QRCard` with the server SVG from `getVerifyQrSvg`); `PartnerSeals` with seal images replaces the name `Tag`s; «1 место» for placed awards; the sheet's preview is the `CertificateCard` thumbnail at full width (no PDF rasterising) · `certificate-card` + `data-id` (P5), `certificate-pdf`, `certificate-copy-link`, `certificate-show-qr` |
| `/verify` (P5 → P7) | `src/app/(verify)/verify/page.tsx` | — | P5's form; committee: last 10 checks | keep P5's `CodeField mask="certificate"` + ink «Проверить» (`goToCertificate`); add a `?code=` GET fallback that redirects, the `TextLink` «Как это работает» (explainer sheet) and the committee's recent checks · `verify-code-input`, `verify-submit` (P5), `verify-recent` |
| `/verify/[code]` | `src/app/(verify)/verify/[code]/page.tsx` + `src/components/certificates/verify-result.tsx` | `verify_certificate` (server client) | valid (`medal-check`, success pill), revoked (`lock`, danger pill, date, owner-request line), not found (`cloud`, code field), rate-limited (`hourglass`), load error (retry) | `ListRow variant="summary"` facts: Кому, Часы (volunteer_hours), Дата, Выдала, Подтверждение, Партнёры (`PartnerSeals`), Код; «Проверено {date}, {time} (Астана)»; ink «Проверить другой»; `TextLink` «Что такое {brand}?» → `/`; desktop `SplitLayout panel="half"` (committee `fixed`); `generateMetadata`: title «Проверка сертификата · {brand}», no name, `robots: { index: false, follow: false }` · `verify-result` + `data-status` = `valid` · `revoked` · `not_found` · `rate_limited` · `error` |
| `/committee/students/[id]` (P5 → P7) | add `src/components/certificates/verify-sheet.tsx` | `verifyCode` | as `/verify/[code]` | soft «Проверить грамоту» per certificate row → `Sheet` with `VerifyResult`; writes `qadam:verify:recent` · `committee-verify` |
| `/hackathons/[id]` organiser panel (P4 → P7) | `src/components/hackathons/results-panel.tsx` inside P4's `organiser-panel` | `hackathon_teams` (+ team names) of the hackathon | `judging`: «Итоги» with three `SelectField`s (only teams with final materials; others listed as «нет материалов»; a team once), none submitted → `Notice` «Ни одна команда не сдала материалы — грамоты не выдаются.»; `finished`: read-only places | ink «Завершить и выдать грамоты» (`hackathons.finish`) → `ConfirmSheet` → `finishHackathon`; P4's student view in `finished` stays; art `target` on the results row · `organiser-place-1..3`, `organiser-finish`, `organiser-results` |
| `/explore` hackathon sheet (P4 → P7) | P4's sheet | `showcase_hackathons` (§5.3 item 5) | before `finished`: team size line; `finished`: «Итоги» places 1–3 by team name | no action · `hackathon-results` |
| `/teacher` inbox (P5 → P7) | `src/components/certificates/award-sheet.tsx` | `searchSchoolStudents`; the caller's last 10 `award` certificates (`issued_by` = me, RLS staff read) | idle, searching, no results, issued | soft row «Выдать награду» → `Sheet`: student `SearchField`, title `TextField` with help «Например: «За лучший доклад на школьной конференции». Дата грамоты — день выдачи.», ink «Выдать»; below, «Выданные вами награды» with the certificate row menu (the teacher's own revoke path, CAP-D5) · `award-open`, `award-student`, `award-title`, `award-submit`, `award-mine` |
| `/teacher/initiatives/[id]` (P3/P5 → P7) | row `Menu` on confirmed rows | rows + certificate codes | — | «Открыть проверку» (`/verify/<code>`), «Отозвать грамоту» (issuer or school_admin; `ConfirmSheet` with required reason `TextArea`), «Исправить грамоту» (school_admin, ≤ 7 days; `Sheet` with hours `Stepper` step 0.5 prefilled with the row's current hours as P3's list shows them, title, reason; hours sent only when changed), «Восстановить» (school_admin; hidden for `reissued:` rows); on a row with an issued certificate P3's «Изменить часы» is hidden, so hours change only through «Исправить грамоту» (§0 item 15) · `certificate-menu`, `certificate-revoke`, `certificate-reissue`, `certificate-reinstate` |
| `/teacher/school?view=students` student sheet (P2 → P7) | block «Грамоты» | the student's certificates (RLS staff) | — | the same row menu + «Выдать награду» prefilled · `school-student-certs` |
| `/admin/partners` | `src/app/(app)/(admin)/admin/partners/page.tsx` (requires `isAdmin` like P2's admin pages; a school_admin sees `NoAccessScreen` in their shell) | `partners`, `school_partners`, `schools` | list (`DataTable` ≥ 1200, list on mobile), empty, saving, upload error | ink «Добавить партнёра» → `Dialog` form; per partner: seal and logo thumbnails (`?v=<updated_at>`), `FileDrop` (PNG/JPEG ≤ 1 MB, magic-byte check, `cacheControl: '300'`, upsert to `<slug>/seal.<ext>`), «Активен» `Toggle`, «На грамотах · {school}» `Toggle` per active school, order; note «Новые грамоты получат эту печать. Выданные грамоты не меняются.» · `partners-add`, `partner-row` + `data-id`, `partner-seal-upload`, `partner-active`, `partner-on-certs` |
| `/admin` health card (P2 → P7) | `src/components/admin/health-card.tsx` | `admin_health()` + Telegram `getWebhookInfo()` (bot token, 3 s timeout) | ok / warning (amber) / unavailable | jobs with last run (warning: `keepalive` > 26 h, a daily task > 26 h), Telegram linked/pending/failed 24 h, last bot activity, webhook pending updates and last error date, errors 24 h (warning > 20), storage (warning ≥ 700 MB) · `admin-health` |
| `/me/settings` (P2 → P7) | sections Уведомления + Telegram row | own `telegram_links`, `notification_prefs` | not configured (rows hidden), not linked, waiting (polls own link every 3 s, 10 min; link + QR for desktop), linked («Telegram связан · @user», «Отвязать» `ConfirmSheet`) | group `Toggle`s per §5.6 (art per docs/02 §4.6 Settings row), footnote `settings.quietHours`; «Скачать мои данные» now includes file links · `settings-telegram-connect`, `settings-telegram-status`, `settings-telegram-unlink`, `settings-notif-<group>`, `settings-telegram-master` |
| Telegram entry points | `src/features/telegram/components/telegram-link-button.tsx` | — | hidden without `telegramBot()` | `/notifications` `PromoCard` (art `phone`, hides once linked); onboarding finish ghost «Связать Telegram»; teacher pending ink «Связать Telegram»; `/me/coupon` soft `launch.coupon.telegram` («Получить купон в Telegram»; linked → sends now, toast «Отправили в Telegram»); `/me/qr` white «Открыть в Telegram» (row below) · `tg-link-button` |
| `/me/qr` (P3 → P7) | P3's page + the same link button | own `telegram_links` row | hidden without `telegramBot()`; not linked; linked | white «Открыть в Telegram» (`volunteer.qr.openTelegram`, docs/02 §7.8: the primary pill on violet) under the QR, above P3's ghost «Обновить код»: linked → opens `https://t.me/<bot>` with `volunteer.qr.telegramHint` under the button (`/qr` answers there); not linked → `startTelegramLink` (P7-S7 flow) · `me-qr-telegram` |
| `/me` (P2 → P7) | `src/components/profile/medal-grid.tsx` (docs/02 §5.0.1), `src/components/profile/share-card.tsx`, `src/features/profile/medals.ts` | own facts: `hours_totals`, confirmed signups, own/team works, team sizes, hackathon submissions, certificates; school-year hours from 1 Sep (P3's `schoolYearStart`) | — | «Медали» `MedalGrid` (3 columns mobile, 5 desktop); row «Поделиться карточкой» → `Sheet` (format choice, «Показать школу», preview, share/download); canvas uses `--font-inter` after `document.fonts.load` · `medal` + `data-key`, `share-open`, `share-story`, `share-post` |
| `/api/telegram/webhook`, `/api/cron/tick`, `/api/certificates/[code]/pdf` | §5.5–§5.9 | — | 401/404/410 per §5 | — |

Client namespaces: when a P7 client component calls `useTranslations('<ns>')` for a namespace not yet listed in `src/i18n/client-namespaces.ts` (likely `certificates`, `verify`, `telegram` for the settings UI and the link button, `admin` for the partners form), append `<ns>` there in the same commit, or pass the strings from a server component (AGENTS.md › i18n); add `telegram.`, `certificates.pdf.`, `certificates.kind.`, `home.medal.`, `settings.notifications.group.`, `notifications.` to `scripts/i18n-dynamic.json` if missing.

## 7. Copy (i18n)

Add RU first, then EN and KK; every KK line goes to `messages/kk.review.md` (⚑ = draft). The product name is always `{brand}` (pass `brand.name` from `src/config/brand.ts`; AGENTS.md › i18n), also in the reused strings below. Existing keys to reuse verbatim: `certificates.download`, `certificates.copyLink`, `certificates.confirmedBy`, `certificates.kind.*`, `certificates.empty`, `certificates.emptyBody`, `verify.title`, `verify.submit`, `verify.another`, `verify.how`, `verify.valid`, `verify.revoked`, `verify.revokedOwner`, `verify.notFound` (docs/01 §11.9); `settings.export`, `settings.quietHours`, `settings.telegram.connect`, `settings.telegram.connected`, `settings.telegram.unlink`, `telegram.alreadyLinked`, `home.medals`, `home.shareCard` (§11.5); `telegram.open`, `telegram.forYou`, `notifications.*.body` of §11.11; `hackathons.finish` (§11.8); docs/02 §7.8 («Открыть в Telegram»), §7.15, §7.16, §7.30, §7.31 strings; `launch.coupon.telegram` = «Получить купон в Telegram» · «Купонды Telegram-да алу» · "Get it in Telegram" (docs/04 §4.5). `telegram.<kind>` keys copy the in-app body text of each kind.

| Key | RU | KK ⚑ | EN |
|---|---|---|---|
| `telegram.start.welcome` | Это бот {brand}. Чтобы получать уведомления, свяжите Telegram в приложении: Профиль › Настройки. | Бұл — {brand} боты. Хабарламаларды алу үшін Telegram-ды қолданбада байланыстырыңыз: Профиль › Баптаулар. | This is the {brand} bot. To get notifications, connect Telegram in the app: Profile › Settings. |
| `telegram.start.settingsButton` | Открыть настройки | Баптауларды ашу | Open settings |
| `telegram.link.done` | Готово, {name}! Уведомления {brand} будут приходить сюда. | Дайын, {name}! {brand} хабарламалары осында келеді. | Done, {name}! {brand} notifications will arrive here. |
| `telegram.link.tokenInvalid` | Ссылка устарела или уже использована. Нажмите «Связать Telegram» в настройках {brand} ещё раз. | Сілтеменің мерзімі өтті немесе ол пайдаланылған. {brand} баптауларында «Telegram-ды байланыстыру» батырмасын қайта басыңыз. | This link has expired or was already used. Tap “Connect Telegram” in {brand} settings again. |
| `telegram.help` | Команды: /qr — QR участника · /events — ближайшие акции · /coupon — купон в буфет · /unlink — отвязать Telegram | Командалар: /qr — қатысушы QR-коды · /events — жақын акциялар · /coupon — буфет купоны · /unlink — Telegram-ды ажырату | Commands: /qr — participant QR · /events — upcoming actions · /coupon — buffet coupon · /unlink — disconnect Telegram |
| `telegram.qr.caption` | `{role, select, student {Твой QR участника. Покажи его организатору.} other {QR участника. Покажите его организатору.}}` | `{role, select, student {Сенің қатысушы QR-кодың. Оны ұйымдастырушыға көрсет.} other {Қатысушы QR-коды. Оны ұйымдастырушыға көрсетіңіз.}}` | Your participant QR. Show it to the organiser. |
| `telegram.events.title` · `.waitlisted` · `.online` · `.empty` | Ближайшие акции: · лист ожидания · онлайн · Записей пока нет. Акции — в {brand}. | Жақын акциялар: · күту тізімі · онлайн · Әзірге жазылу жоқ. Акциялар — {brand}-да. | Upcoming actions: · waitlist · online · No signups yet. Find actions in {brand}. |
| `telegram.events.line` | {date}, {time} · {title} · {place} | {date}, {time} · {title} · {place} | {date}, {time} · {title} · {place} |
| `telegram.coupon.caption` | {prize}↵Код: {code}↵Где: {place} | {prize}↵Код: {code}↵Қайда: {place} | {prize}↵Code: {code}↵Where: {place} |
| `telegram.coupon.open` · `.none` · `.test` | Открыть купон · Купона нет. · ТЕСТ | Купонды ашу · Купон жоқ. · ТЕСТ | Open coupon · No coupon. · TEST |
| `telegram.coupon.redeemed` · `.void` | Купон уже использован: {time}. · Купон недействителен. Подойди к организаторам. | Купон пайдаланылған: {time}. · Купон жарамсыз. Ұйымдастырушыларға жүгін. | Coupon already used: {time}. · This coupon is not valid. Talk to the organisers. |
| `telegram.unlink.done` | Telegram отвязан. Уведомления сюда больше не придут. | Telegram ажыратылды. Хабарламалар бұдан былай осында келмейді. | Telegram disconnected. Notifications will no longer arrive here. |
| `telegram.merged.title` · `.more` | Новое в {brand}: {n} · и ещё {n} | {brand}-дағы жаңалық: {n} · тағы {n} | New in {brand}: {n} · and {n} more |
| `telegram.digest.title` · `.open` | На этой неделе в {brand}: · Открыть {brand} | Осы аптада {brand}-да: · {brand}-ды ашу | This week on {brand}: · Open {brand} |
| `telegram.digest.newForYou` | `{n, plural, one {# новая акция для тебя} few {# новые акции для тебя} many {# новых акций для тебя} other {# новой акции для тебя}}` | саған {n} жаңа акция | `{n, plural, one {# new action for you} other {# new actions for you}}` |
| `telegram.digest.teamRole` · `.teacher` | В команду «{team}» нужен {role} · На проверке: {reviews} · Списки ждут подтверждения: {lists} | «{team}» командасына {role} керек · Тексеруде: {reviews} · Растауды күтетін тізімдер: {lists} | Team “{team}” needs a {role} · To review: {reviews} · Lists to confirm: {lists} |
| `telegram.commands.qr` · `.events` · `.coupon` · `.help` · `.unlink` | Мой QR участника · Мои ближайшие акции · Купон в буфет · Помощь · Отвязать Telegram | Қатысушы QR-кодым · Жақын акцияларым · Буфет купоны · Көмек · Telegram-ды ажырату | My participant QR · My upcoming actions · Buffet coupon · Help · Disconnect Telegram |
| `settings.telegram.connectedAs` · `.openTelegram` | Связан: @{username} · Открыть Telegram | Байланысқан: @{username} · Telegram-ды ашу | Connected: @{username} · Open Telegram |
| `settings.telegram.waiting` | `{role, select, student {Открой Telegram и нажми «Start». Ссылка действует 10 минут.} other {Откройте Telegram и нажмите «Start». Ссылка действует 10 минут.}}` | `{role, select, student {Telegram-ды ашып, «Start» батырмасын бас. Сілтеме 10 минут жарамды.} other {Telegram-ды ашып, «Start» батырмасын басыңыз. Сілтеме 10 минут жарамды.}}` | Open Telegram and tap “Start”. The link works for 10 minutes. |
| `settings.telegram.scanHint` | Нет Telegram на этом устройстве? Отсканируйте код телефоном. | Бұл құрылғыда Telegram жоқ па? Кодты телефонмен сканерлеңіз. | No Telegram on this device? Scan the code with your phone. |
| `settings.telegram.unlinkTitle` · `.unlinkBody` | Отвязать Telegram? · Уведомления останутся в приложении. | Telegram-ды ажырату керек пе? · Хабарламалар қолданбада қалады. | Disconnect Telegram? · Notifications stay in the app. |
| `settings.notifications.telegramOn` | Присылать в Telegram | Telegram-ға жіберу | Send to Telegram |
| `settings.notifications.group.forYou` · `.reminders` · `.reviews` · `.teams` | Новые акции · Напоминания · Проверка работ · Заявки в команду (docs/02) | Жаңа акциялар · Еске салулар · Жұмыстарды тексеру · Командаға өтінімдер | New actions · Reminders · Work reviews · Team applications |
| `settings.notifications.group.mySignups` · `.certificates` · `.digest` · `.staffDigest` | Мои записи · Грамоты · Воскресная подборка · Воскресная сводка для учителя | Менің жазылуларым · Мадақтамалар · Жексенбілік шолу · Мұғалімге жексенбілік шолу | My signups · Certificates · Sunday digest · Sunday summary for teachers |
| `settings.telegram.sentToTelegram` | Отправили в Telegram | Telegram-ға жіберілді | Sent to Telegram |
| `volunteer.qr.openTelegram` · `.telegramHint` | Открыть в Telegram (docs/02 §7.8) · В чате с ботом отправь /qr. | Telegram-да ашу · Бот чатында /qr жібер. | Open in Telegram · In the bot chat, send /qr. |
| `certificates.showQr` · `.linkCopied` · `.firstTitle` · `.open` | Показать QR · Ссылка скопирована · Твоя первая грамота! · Открыть (docs/02) | QR көрсету · Сілтеме көшірілді · Алғашқы мадақтамаң! · Ашу | Show QR · Link copied · Your first certificate! · Open |
| `certificates.revokedPill` · `.place` · `.qrAlt` | Сертификат отозван · {place} место · QR-код проверки грамоты | Сертификат кері қайтарылды · {place}-орын · Мадақтаманы тексеру QR-коды | Certificate revoked · Place {place} · Certificate verification QR code |
| `certificates.pdf.kind.participation` · `.volunteer_hours` · `.project_defense` · `.hackathon` · `.award` | Грамота за участие · Сертификат волонтёра · Сертификат о защите проекта · Сертификат участника хакатона · Грамота | Қатысқаны үшін мадақтама · Волонтер сертификаты · Жоба қорғау сертификаты · Хакатон қатысушысының сертификаты · Мадақтама | Certificate of participation · Volunteer certificate · Certificate of project defence · Hackathon participant certificate · Award |
| `certificates.pdf.lead` · `.date` · `.defendedOn` · `.verifyAt` | Настоящим подтверждается, что · Дата выдачи: {date} · Дата защиты: {date} · Проверить подлинность: {url} | Осымен расталады: · Берілген күні: {date} · Қорғау күні: {date} · Түпнұсқалығын тексеру: {url} | This certifies that · Issued on {date} · Defended on {date} · Verify at {url} |
| `certificates.pdf.body.participation` | за участие в волонтёрской акции «{title}» | «{title}» волонтерлік акциясына қатысқаны үшін | for taking part in the volunteer action “{title}” |
| `certificates.pdf.body.volunteer_hours` | `за {hours, plural, one {# час} few {# часа} many {# часов} other {# часа}} волонтёрской работы в акции «{title}»` | «{title}» акциясындағы {hours} сағат волонтерлік жұмысы үшін | `for {hours, plural, one {# hour} other {# hours}} of volunteer work in “{title}”` |
| `certificates.pdf.body.project_defense` · `.hackathon` | за успешную защиту работы «{title}» · за участие в хакатоне «{title}» и сдачу финального решения | «{title}» жұмысын сәтті қорғағаны үшін · «{title}» хакатонына қатысып, қорытынды шешімін тапсырғаны үшін | for successfully defending the work “{title}” · for taking part in the hackathon “{title}” and submitting a final solution |
| `certificates.pdf.body.award` | {title} | {title} | {title} |
| `certificates.staff.award` · `.awardTitle` · `.awardHelp` · `.awardSubmit` · `.awardDone` | Выдать награду · Название награды · Например: «За лучший доклад на школьной конференции». Дата грамоты — день выдачи. · Выдать · Награда выдана: {code} | Марапат беру · Марапат атауы · Мысалы: «Мектеп конференциясындағы үздік баяндама үшін». Мадақтама күні — берілген күн. · Беру · Марапат берілді: {code} | Give an award · Award title · For example: “For the best talk at the school conference”. The certificate is dated the day it is issued. · Give · Award issued: {code} |
| `certificates.staff.revoke` · `.revokeTitle` · `.revokeBody` · `.reason` | Отозвать грамоту · Отозвать грамоту? · Проверка покажет «Сертификат отозван». Ученик получит уведомление. · Причина | Мадақтаманы кері қайтару · Мадақтаманы кері қайтару керек пе? · Тексеру «Сертификат кері қайтарылды» деп көрсетеді. Оқушыға хабарлама келеді. · Себебі | Revoke certificate · Revoke this certificate? · Verification will show “Certificate revoked”. The student is notified. · Reason |
| `certificates.staff.reinstate` · `.reissue` · `.reissueBody` · `.hours` · `.reissueDone` · `.openVerify` | Восстановить · Исправить грамоту · Старая грамота будет отозвана, ученик получит новую с новым кодом. · Часы · Новая грамота: {code} · Открыть проверку | Қалпына келтіру · Мадақтаманы түзету · Ескі мадақтама кері қайтарылады, оқушы жаңа кодпен жаңасын алады. · Сағат · Жаңа мадақтама: {code} · Тексеруді ашу | Reinstate · Correct certificate · The old certificate is revoked and the student gets a new one with a new code. · Hours · New certificate: {code} · Open verification |
| `certificates.staff.studentSearch` · `.myAwards` | Имя или фамилия ученика · Выданные вами награды | Оқушының аты не тегі · Сіз берген марапаттар | Student's first or last name · Awards you issued |
| `verify.notFoundTitle` · `.rateLimited` · `.checkedAt` · `.whatIsQadam` | Сертификат не найден · Слишком много проверок. Подождите минуту. · Проверено {date}, {time} (Астана) · Что такое {brand}? (docs/02) | Сертификат табылмады · Тексеру тым көп. Бір минут күтіңіз. · Тексерілді: {date}, {time} (Астана) · {brand} деген не? | Certificate not found · Too many checks. Wait a minute. · Checked {date}, {time} (Astana) · What is {brand}? |
| `verify.field.holder` · `.hours` · `.date` · `.issuer` · `.signatory` · `.partners` · `.code` | Кому · Часы · Дата · Выдала · Подтверждение · Партнёры · Код | Кімге · Сағат · Күні · Берген · Растаған · Серіктестер · Код | Holder · Hours · Date · Issued by · Confirmed by · Partners · Code |
| `verify.howBody` · `.recent` · `.check` | У каждой грамоты {brand} есть уникальный код. Введите его, чтобы увидеть, кто и когда её выдал. · Последние проверки · Проверить грамоту | Әр {brand} мадақтамасының бірегей коды бар. Оны кім және қашан бергенін көру үшін кодты енгізіңіз. · Соңғы тексерулер · Мадақтаманы тексеру | Every {brand} certificate has a unique code. Enter it to see who issued it and when. · Recent checks · Check certificate |
| `hackathons.results.title` · `.place` · `.noSubmission` · `.empty` | Итоги · {place} место · нет материалов · Ни одна команда не сдала материалы — грамоты не выдаются. | Қорытынды · {place}-орын · материал жоқ · Ешбір команда материал тапсырмады — мадақтама берілмейді. | Results · Place {place} · no materials · No team submitted materials, so no certificates are issued. |
| `hackathons.results.confirmTitle` · `.confirmBody` · `.done` · `.final` · `.openCertificate` · `.see` | Завершить хакатон? · Участники команд с финальными материалами получат грамоты, призёры — награды. Итоги нельзя изменить. · Грамоты выданы: {n} · Итоги уже опубликованы · Открыть грамоту · Смотреть итоги | Хакатонды аяқтау керек пе? · Қорытынды материал тапсырған командалар мадақтама, жүлдегерлер марапат алады. Қорытындыны өзгертуге болмайды. · Мадақтамалар берілді: {n} · Қорытынды жарияланған · Мадақтаманы ашу · Қорытындыны көру | Finish the hackathon? · Members of teams with final materials get certificates, winners get awards. Results cannot be changed. · Certificates issued: {n} · Results are already published · Open certificate · See results |
| `admin.partners.title` · `.add` · `.slug` · `.nameRu` · `.nameKk` · `.nameEn` · `.kind` · `.website` · `.order` · `.active` | Партнёры · Добавить партнёра · Короткое имя (латиницей) · Название (RU) · Название (KK) · Название (EN) · Тип · Сайт (https://) · Порядок · Активен | Серіктестер · Серіктес қосу · Қысқа атауы (латынша) · Атауы (RU) · Атауы (KK) · Атауы (EN) · Түрі · Сайт (https://) · Реті · Белсенді | Partners · Add partner · Short name (Latin) · Name (RU) · Name (KK) · Name (EN) · Type · Website (https://) · Order · Active |
| `admin.partners.kind.school` · `.company` · `.sports_club` · `.venue` · `.other` | Школа · Компания · Спортклуб · Площадка · Другое | Мектеп · Компания · Спорт клубы · Алаң · Басқа | School · Company · Sports club · Venue · Other |
| `admin.partners.seal` · `.logo` · `.onCertificates` · `.snapshotNote` · `.badFile` | Печать (PNG или JPEG, до 1 МБ) · Логотип (PNG или JPEG, до 1 МБ) · На грамотах · {school} · Новые грамоты получат эту печать. Выданные грамоты не меняются. · Нужен PNG или JPEG до 1 МБ. | Мөр (PNG не JPEG, 1 МБ-қа дейін) · Логотип (PNG не JPEG, 1 МБ-қа дейін) · Мадақтамаларда · {school} · Жаңа мадақтамаларда осы мөр болады. Берілген мадақтамалар өзгермейді. · 1 МБ-қа дейінгі PNG не JPEG керек. | Seal (PNG or JPEG, up to 1 MB) · Logo (PNG or JPEG, up to 1 MB) · On certificates · {school} · New certificates get this seal. Issued certificates do not change. · Use a PNG or JPEG up to 1 MB. |
| `admin.health.title` · `.jobs` · `.lastRun` · `.never` · `.telegram` · `.webhook` · `.errors` · `.storage` | Состояние · Задачи по расписанию · {task}: {time} · ещё не запускалась · Telegram: связано {linked}, в очереди {pending}, ошибок за сутки {failed} · Вебхук: в очереди {pending}, последняя ошибка {time} · Ошибок сервера за сутки: {n} · Файлы: {size} | Жағдайы · Кесте бойынша тапсырмалар · {task}: {time} · әлі іске қосылмаған · Telegram: байланысқан {linked}, кезекте {pending}, тәулікте қате {failed} · Вебхук: кезекте {pending}, соңғы қате {time} · Тәуліктегі сервер қателері: {n} · Файлдар: {size} | Health · Scheduled tasks · {task}: {time} · not run yet · Telegram: linked {linked}, queued {pending}, failed in 24 h {failed} · Webhook: queued {pending}, last error {time} · Server errors in 24 h: {n} · Files: {size} |
| `home.medal.firstStep` · `.hours10` · `.hours25` · `.hours50` · `.hours100` · `.sent` · `.reviewed` · `.inTeam` · `.hackathon` · `.firstCertificate` | the ten RU names of docs/02 §4.9 in this order (Первый шаг … Первая грамота) | docs/02 §4.9 KK column | docs/02 §4.9 EN column |
| `home.medalNext` | Следующая: {name} | Келесісі: {name} | Next: {name} |
| `home.share.story` · `.post` · `.showSchool` · `.download` · `.done` | Для истории · Для поста · Показать школу · Скачать · Карточка сохранена | Сторис үшін · Пост үшін · Мектепті көрсету · Жүктеу · Карточка сақталды | For a story · For a post · Show my school · Download · Card saved |
| `home.share.headline` | `{hours, plural, one {# час волонтёрства.} few {# часа волонтёрства.} many {# часов волонтёрства.} other {# часа волонтёрства.}}` | {hours} сағат волонтерлік. | `{hours, plural, one {# hour of volunteering.} other {# hours of volunteering.}}` |
| `home.share.labels` · `home.share.autumn` · `.spring` · `.summer` | Часы · Акции · Работы · Грамоты · Осень {year} · Весна {year} · Лето {year} | Сағат · Акциялар · Жұмыстар · Мадақтамалар · {year} күзі · {year} көктемі · {year} жазы | Hours · Actions · Works · Certificates · Autumn {year} · Spring {year} · Summer {year} |
| `notifications.certificate_revoked.title/body` | Грамота отозвана · Грамота «{title}» отозвана. | Мадақтама кері қайтарылды · «{title}» мадақтамасы кері қайтарылды. | Certificate revoked · Certificate “{title}” was revoked. |
| `notifications.initiative_reminder.title` · `review_overdue.title/body` | Напоминание · Работы ждут проверки · Ждут проверки дольше {days} дней: {count}. | Еске салу · Жұмыстар тексеруді күтуде · {days} күннен астам тексеруді күтуде: {count}. | Reminder · Work waiting for review · Waiting longer than {days} days: {count}. |
| `notifications.confirm_pending.title` · `proposal_pending.title/body` | Подтвердите участников · Предложения ждут решения · Предложения учеников ждут решения: {count}. | Қатысушыларды растаңыз · Ұсыныстар шешімді күтуде · Оқушылардың ұсыныстары шешімді күтуде: {count}. | Confirm participants · Proposals waiting · Student proposals waiting for a decision: {count}. |
| `notifications.membership_requested.title/body` · `consent_requested.title/body` | Ученики ждут подтверждения · Ученики ждут подтверждения школы: {count}. · Согласие родителей · Просят отметить согласие родителей: {count}. | Оқушылар растауды күтуде · Мектеп растауын күтетін оқушылар: {count}. · Ата-ана келісімі · Ата-ана келісімін белгілеуді сұрайды: {count}. | Students waiting · Students waiting for school confirmation: {count}. · Parental consent · Asking to record parental consent: {count}. |
| `notifications.team_recruiting.title/body` | В команду нужен человек · В команду «{team}» нужен {role}. | Командаға адам керек · «{team}» командасына {role} керек. | A team needs someone · Team “{team}” needs a {role}. |
| `errors.correction_window_closed` | Исправлять грамоту можно в течение 7 дней после выдачи. | Мадақтаманы берілгеннен кейін 7 күн ішінде ғана түзетуге болады. | A certificate can be corrected within 7 days of issue. |

(↵ = a line break inside the message.) Notification art for the new kinds (docs/02 §4.6): reminder `alarm`, `review.overdue` `document`, `confirm.pending` `clipboard`, `proposal.pending` `megaphone`, `membership.requested` `gradcap`, `consent.requested` `scales`, `team.recruiting` `blocks`, `certificate.revoked` `rosette`.

## 8. Security, privacy and performance checklist for this phase

- [ ] **RLS and grants:** new functions revoked from `public`/`anon`; Δ7 jobs granted to `service_role` only; `private.job_runs` has RLS and no grants; test `001` still green (guest allowlist unchanged).
- [ ] **NULL gotcha:** `finish_hackathon` and `reissue_certificate` use `private.is_staff_of` / `private.is_school_admin_of`; `700`/`710` assert a student and a pending teacher get `42501`.
- [ ] **PII (N6, N9):** the only new guest-visible data are team names of places 1–3 and team sizes (§5.3 item 5); `/verify` shows «Имя Ф.» only; titles, Open Graph and analytics never carry a name or a code; PDFs carry the legal name and are served only to holder, own-school staff and admin with `private, no-store` + `noindex`; staff can no longer select `email`/`phone`; Telegram texts name people by display name only, contain no mark and no payload `grade`; no chat id, name or payload text in logs.
- [ ] **Secrets:** `rg -n "SUPABASE_SECRET_KEY|createAdminClient" src` → only the importers listed in §0; `rg -n "NEXT_PUBLIC_" src` → only `SITE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `E2E`; `git log -p | rg -n "sb_secret_|[0-9]{8,10}:[A-Za-z0-9_-]{30,}"` → nothing; `.env*` ignored; no `.env.production.local` exists (§0).
- [ ] **Inputs:** zod on every action; codes normalised; places distinct; partner uploads type- and size-checked before Storage (bucket limits enforce again).
- [ ] **Webhook and cron:** wrong or missing secret → 401 (`curl`); webhook answers 404 when the bot env is missing; no long work in the webhook.
- [ ] **XSS:** the only `dangerouslySetInnerHTML` is server-generated QR SVG (`rg -n dangerouslySetInnerHTML src`); partner logos are PNG/JPEG only; user links keep `rel="noopener noreferrer nofollow ugc"`.
- [ ] **Indexing:** the §9.3 SEO suite passes; `robots.txt` and the sitemap unchanged.
- [ ] **Advisors:** `pnpm db:advisors` locally and `pnpm exec supabase db advisors --remote=$SUPABASE_PROJECT_REF --level info` on staging (§9.5 step 3) → only docs/03 §7.5's accepted lints (new signed-in RPCs fall under 0029).
- [ ] **Dependencies:** `pnpm audit --prod` reviewed (record high/critical with a decision); P7 adds only docs/03 §2 packages (`grammy`, `@grammyjs/auto-retry`, `pdf-lib`, `@pdf-lib/fontkit`, `subset-font`, `@axe-core/playwright`) at their pins.
- [ ] **Performance budget:** LCP ≤ 2.5 s and CLS ≤ 0.1 (Lighthouse mobile) on `/`, `/go/<slug>`, `/verify/<code>`; `/go` first load ≤ 150 KB target recorded with the breakdown (fix what is cheap: no scanner or PDF code on `/go`, a picked message subset for its client provider); every route's first-load JS from `next build` recorded, anything over 200 KB explained; art WebP ≤ 60 KB each; certificate PDF < 300 KB; PDF route p95 < 2 s uncached and < 500 ms cached; Telegram fan-out of 500 students < 30 s.
- [ ] **Free tiers:** fan-out paced at 25 msg/s; ticks ≤ 96 per day (Schedules 5,000/month); PDFs cached; no image optimiser; storage warning at 700 MB in the health card.

## 9. Tests and verification

### 9.1 Unit (Vitest; Node environment for server modules via `// @vitest-environment node`)
- `certificates/code.test.ts`: `qdm 7f3k-9x2m`, `QDM7F3K9X2M`, `7F3K9X2M` → `QDM-7F3K-9X2M`; `O→0`, `I/L→1`; `QDM-UUUU-UUUU` and 7 characters → null.
- `pdf/certificate.test.ts`: renders every kind in `ru`, `kk`, `en` with «Әлем · Қадам · Ұстаз · Үміт · Іскер» in the title → bytes start with `%PDF`, size < 300 KB, one page of 841.89 × 595.28 (reload with pdf-lib); a failing seal fetch is skipped; `wrapLines` and `fitSize` edge cases; no grade can be passed (type test).
- `telegram/render.test.ts`: every kind of §5.6 renders in all three locales without a leftover `{`; missing arguments fall back to `.title`; `team.application_decided` uses `decision`; `certificate.issued` takes `hours` from the payload; `report.new` shows the `common.report.reason.<code>` label; `work.reviewed` text contains no digit from the payload `grade`; merged message with 7 rows shows 5 lines + «и ещё 2»; buttons carry `src=tg&nk=`.
- `telegram/commands.test.ts`: `createBot(fakeDeps)` with an API transformer recording calls (`bot.api.config.use`) and `bot.handleUpdate(update)`: `/start <valid>` → greeting + marks `telegram.linked` + coupon photo when a live coupon exists; `token_invalid` and `telegram_already_linked` texts; unlinked `/qr` → welcome; `/events` → 5 lines with buttons; `/coupon` none/redeemed/active; group chat → no call.
- `telegram/fanout.test.ts`: no token → no claim; 403 → `is_blocked` + `failed`; pacing called between messages (fake timers).
- `telegram/groups.test.ts`: groups ∪ always ∪ in-app-only = docs/03 §12.2 kinds, no duplicates.
- `telegram/flush-coverage.test.ts`: every file under `src/features/**/actions.ts` and `src/app/**/route.ts` that calls a notifying RPC (`complete_onboarding`, `set_teacher_status`, `set_user_role`, `verify_student_membership`, `submit_school_join_code`, `record_guardian_consent`, `grant_coordinator`, `set_initiative_status`, `join_initiative`, `leave_initiative`, `confirm_attendance`, `submit_work`, `review_work`, `moderate_work`, `apply_to_team`, `decide_application`, `register_hackathon_team`, `set_hackathon_status`, `issue_launch_coupon`, `issue_award_certificate`, `revoke_certificate`, `reissue_certificate`, `finish_hackathon`, and inserts into `reports`) also contains `after(flushTelegram`.
- `jobs/clock.test.ts`: `almatyClock` quiet hours (21:59 no, 22:00 yes, 07:59 yes, 08:00 no), gates (staff ≥ 08:00, evening 18:00–21:59, Sunday digest), reminder window maths.
- `jobs/orphans.test.ts` (the pure selection of §5.9): an object referenced only by `works.cover_path` survives; an object referenced by `work_files.storage_path` survives; an unreferenced object older than 24 h is removed; an unreferenced object younger than 24 h survives.
- `profile/medals.test.ts`: each docs/01 §9.3 trigger, `next` medal, no medal from signups alone.
- `hackathons/places.test.ts`: zod rejects duplicate teams, keys outside 1–3, non-uuid values.

### 9.2 Database
`pnpm db:reset && pnpm db:test`: every file green, including `700` (30), `710` (21), `720` (19) and everything from P1–P6. `pnpm smoke:rls` with the §5.4 additions. `pnpm db:advisors` locally, then `pnpm exec supabase db advisors --remote=$SUPABASE_PROJECT_REF --level info` on staging after the push of §9.5 step 3 → accepted lints only (the command does not fail on its own: compare with docs/03 §7.5); paste the output into `PROGRESS.md`.

### 9.3 Playwright (projects Mobile Chrome, Mobile Safari iPhone 14 390×844, Desktop Chrome 1440×900; `NEXT_PUBLIC_E2E=1`; e2e env: fake `TELEGRAM_BOT_INFO` `{"id":1,"is_bot":true,"first_name":"Qadam","username":"qadam_e2e_bot"}`, `TELEGRAM_WEBHOOK_SECRET=e2e-secret`, `TELEGRAM_BOT_TOKEN=123456:E2E` (no test triggers a send); codes and ids read in fixtures with the secret key; state-changing specs use fresh users from `tests/e2e/fixtures/users.ts`)
- `tests/e2e/critical/` (US-QA-03): `j01-onboarding.spec.ts` (password path, measures ≤ 45 s), `j05-join.spec.ts`, `j06-work.spec.ts` (PDF upload), `j09-review.spec.ts`, `j10-confirm.spec.ts` (curator confirms → «Грамоты выданы»), `j11-committee.spec.ts` (search → portfolio → `committee-verify` sheet valid → shortlist → XLSX download), and P6's `tests/e2e/launch.spec.ts` re-run (pre-authenticated `/go/launch` → coupon ≤ 30 s → scan green via `window.__qadamScan` → second coordinator red).
- `tests/e2e/p7/certificates.spec.ts`: `aru` opens `certificate-card` → `certificate-pdf` response 200 `application/pdf` > 10 KB with `X-Robots-Tag` noindex; the same URL as `dana` → 404; signed out → redirect to `/login?next=`; `certificate-copy-link` → `/verify/<code>` shows `data-status="valid"` and «Аружан С.» without «Сейткали»; `verify-code-input` with `qdm` + a lowercase code redirects; unknown code → `data-status="not_found"`; `zavuch` revokes a fresh certificate → `data-status="revoked"`; its PDF → 410.
- `tests/e2e/p7/hackathon.spec.ts`: a fresh hackathon in `judging` with one submitted team (fixtures) → `organiser-place-1` → `organiser-finish` → toast count; second click → no new certificates (count via fixture); signed out, the `/explore` sheet shows `hackathon-results` with the team name.
- `tests/e2e/p7/telegram.spec.ts`: `POST /api/telegram/webhook` without the header → 401; settings `settings-telegram-connect` → the link matches `^https://t\.me/qadam_e2e_bot\?start=[A-Za-z0-9_-]{32}$`; a fixture inserts the `telegram_links` row → `settings-telegram-status` shows connected within 5 s; `/me/qr` then shows `me-qr-telegram` linking to `https://t.me/qadam_e2e_bot` (for an unlinked fresh student it starts linking with the same link format); group toggle saves (`notification_prefs` read by fixture); unlink removes the row.
- `tests/e2e/p7/partners.spec.ts`: admin adds a partner, uploads a PNG seal fixture, toggles «На грамотах»; a student gets 403 state.
- `tests/e2e/p7/a11y.spec.ts`: `new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()` → zero `critical`/`serious` on: guest `/`, `/explore`, a public work, `/verify`, `/verify/<code>`, `/go/launch`, `/coupon/<token>`, `/privacy`, `/login`, `/signup`; `aru` `/home`, `/volunteer`, `/volunteer/<id>`, `/projects`, `/projects/new`, `/projects/<id>`, `/hackathons/<id>`, `/me`, `/me/qr`, `/me/coupon`, `/me/certificates`, `/me/settings`, `/notifications`, `/search`; `timur` `/scan` (pre-camera state); `teacher` `/teacher`, `/teacher/reviews`, `/teacher/reviews/<id>`, `/teacher/initiatives/<id>`; `zavuch` `/teacher/school?view=students`; `committee` `/committee`, `/committee/students/<aru>`, `/committee/shortlist`; `admin` `/admin`, `/admin/partners`, `/admin/campaigns/launch`. Also emulate `reducedMotion: 'reduce'` once and check no animation class runs on `CelebrationScreen`.
- `tests/e2e/p7/seo.spec.ts`: `/`, `/privacy`, `/terms` have no `X-Robots-Tag` noindex and an index meta; `/explore`, `/verify`, `/verify/<code>`, `/go/launch`, `/coupon/<token>`, `/login`, `/signup` have both the header and the meta; `/robots.txt` disallow list equals docs/03 §18.6; `/sitemap.xml` lists exactly 3 URLs; `/me/qr` and `/coupon/x` send `private` + `no-store` and `no-referrer`.

### 9.4 Lighthouse and performance
Run `pnpm dlx lighthouse@<install-day> <url> --preset=perf --form-factor=mobile --output=json --output-path=docs/screens/P7/lh-<page>.json` against the production URL for `/`, `/go/<slug>` and `/verify/<code>` (three runs each, record the median), and `pnpm dlx lighthouse@<install-day> <url> --only-categories=accessibility --form-factor=mobile --output=json --output-path=docs/screens/P7/lh-a11y-<page>.json` for the same three URLs (score ≥ 95 each; record the scores in `PROGRESS.md`); record `next build` first-load sizes; check installability in Chrome DevTools › Application › Manifest; time 5 cold and 5 cached PDF downloads.

### 9.5 Operations, deploy and rehearsal (agent + owner)
1. **Backups:** `scripts/backup-db.sh` (run with the owner): read `pnpm exec supabase db dump --help` (CLI v3) and, with the production ref passed explicitly (`set -a; source .env.prod.local; set +a`, then `--remote=$SUPABASE_PROJECT_REF` or the connection flag the help names; never the linked project), write three files to `~/qadam-backups/<date>/` (roles, schema, data with `--use-copy --data-only` if available), encrypt (`gpg -c` or a password-protected archive), never inside the repo (`backups/` in `.gitignore`). **Restore drill:** `pnpm exec supabase db reset --no-seed` (schema from the migrations, no seed rows); load only the data dump, decrypted to a temporary folder outside the repo, with `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -f <data dump>`; if it stops on a duplicate key in a table the migrations already fill (`storage.buckets`, `private.status_transitions`, `private.blocked_email_domains`), start again from `db reset --no-seed`, truncate that table before the load and record it. Run three counts (profiles, certificates, notifications) and record them next to the same counts on production; delete the decrypted copy. The roles and schema dumps are for restoring into a new hosted project. Storage objects are not in the dump (docs/03 §20.6); keep the original seal PNGs in a private folder.
2. **Keep-alive:** after deploy, `/admin` health shows `keepalive` updated within the last 15 minutes (Schedule) or since the last cron; T−2 and T−1 days the owner opens the Supabase dashboard and confirms "Active" (docs/03 §20.6).
3. **Production deploy** (AGENTS.md › Release; docs/03 §20.3–§20.7), in this order: (a) on the owner's go for staging, with every command below prefixed by `set -a; source .env.staging.local; set +a;` in the same command line (shell state does not persist between tool calls): `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF`; `pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run` and show the owner the target ref and the pending files (only `20261220000100_jobs_notifications.sql` and `20261220000200_p7_hardening.sql`; `--include-all` only if the dry run lists an earlier-timestamped file); re-run with `--yes`; `migration list` again; the staging advisors of §9.2. (b) Check the PR's Vercel preview (qadam-staging) at 390×844. (c) On the owner's go for production: the same commands, each prefixed by `set -a; source .env.prod.local; set +a;`. (d) Vercel Production env: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_INFO`, `TELEGRAM_WEBHOOK_SECRET`, `CRON_SECRET` (≥ 16 chars), unchanged others (Preview keeps Telegram unset). (e) The owner merges, which deploys production. (f) On the owner's go for the webhook change: `node --env-file=.env.prod.local scripts/set-webhook.mts` (the owner has added `NEXT_PUBLIC_SITE_URL`, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` there; never a `.env.production.local`); `getWebhookInfo` shows the URL with no last error. (g) Production smoke: `/`, sign in, a PDF download, `/verify/<real code>`, linking with a real phone, a notification arriving in Telegram, `curl` 401 checks, `curl -I` headers.
4. **Load tests and rehearsal (docs/04 §8–§9):** (a) if `PROGRESS.md` lists any of LT-1…LT-4 as pending (P6 §10), run them on staging with the owner's go and staging access, with the kit's exact commands (P6 §5.10, `docs/launch-kit/README.md`): `pnpm exec tsx --env-file=.env.staging.local scripts/launch/seed-load.ts <redeem|claim> --target=staging --confirm-ref=<staging ref>`, then the `k6 run tests/load/*.js` and `psql … -f tests/load/assert*.sql` lines it prints, then `scripts/launch/cleanup-load.ts` with the same env and guards after every run; repeat until LT-1 passes 3 of 3 runs and LT-2, LT-3, LT-4 pass docs/04 §8.7; record the numbers in `PROGRESS.md`; a failing P0 gate (LT-1, LT-2, LT-3) blocks the switch to live. (b) Before the rehearsal, run the docs/04 §8.6 production smoke with the owner's explicit go, after the operator has prepared campaign `binom` as P6 §5.10 requires: `pnpm exec tsx --env-file=.env.prod.local scripts/launch/seed-load.ts smoke --campaign=binom --target=prod --confirm-ref=<prod ref>`, the printed `k6 run` and `psql` lines (expect 30 redeemed, 20 `already_used`), then `cleanup-load.ts --campaign=binom` with the same env and guards; re-run it after the rehearsal's P0 fixes (docs/04 §7.4). (c) During the rehearsal, the agent triages bugs P0/P1/P2 (docs/04 §9.7) and fixes P0s before the 18:00 freeze with a re-run of the affected drills; the owner and operator fill §9.6, switch test → live per §7.4, rehearse the §11 two-minute demo with its fallbacks (the 30 s recording of §7.4) and run §10. The agent never switches modes or windows.

### 9.6 Manual QA script (phone at 390×844 first, then desktop 1440)
1. **Guest:** `/verify` → type `qdm7f3k9x2m` style code of a seeded certificate → canonical URL, valid card, «Аружан С.», no surname; view source: `noindex`, no name in `<title>`/OG. Unknown code → not found.
2. **Student `aru`:** `/me/certificates` → sheet → «Скачать PDF» (RU), switch to Қазақша → PDF (check Ә Ғ Қ Ң Ө Ұ Ү Һ І), English → PDF; «Скопировать ссылку для проверки» → paste in a private window → valid; «Показать QR» → scan with another phone → verify page.
3. **Student, Telegram (production bot; Telegram is production-only, docs/03 §4.2, and production has no seed users):** a real student test account on production (the owner's Google test account, onboarded at BINOM with the join code) does the following (the steps were written for `aru`): settings → «Связать Telegram» → Start → greeting in her language; `/qr` (image, forwarding disabled), `/events`, `/coupon`; `/me/qr` → «Открыть в Telegram» opens the bot chat (hint shown), and as an unlinked fresh student it starts linking; mute «Проверка работ»; teacher reviews her work → nothing in Telegram; unmute → next review arrives; settings shows «Telegram связан · @…»; «Отвязать» → bot stops.
4. **Student `aru`, profile:** medals visible, one celebration only; «Поделиться карточкой» story and post, with and without «Показать школу»; share sheet on the phone; «Скачать мои данные» JSON includes `files_signed`.
5. **Coordinator `timur` (local stack after `pnpm db:reset`):** submits the hackathon materials as team lead and later sees «Открыть грамоту» on `/hackathons/[id]`.
6. **Teacher `g.serikovna`:** `/teacher` → «Выдать награду» → aru → title → toast with code; double tap → same code; in «Выданные вами награды» revoke it with a reason → verify shows revoked, aru gets N-19; «Исправить грамоту» and «Восстановить» are not offered to her; on `/teacher/initiatives/[I3]` (curated by `zavuch`) she sees no certificate menu.
7. **School admin `zavuch`:** «Исправить грамоту» on aru's certificate (2 → 2.5 h) → new code, old revoked, aru's hours 2.5 (ledger and row); «Изменить часы» is not offered on that row; «Восстановить» hidden for it; `/hackathons/[H1]` → judging → 1st place → finish → toast 6; tap again → «Грамоты выданы: 0»; student sheet lists certificates.
8. **Committee:** `/committee/students/[aru]` → «Проверить грамоту» → sheet valid; `/verify` lists recent checks; aru's PDF URL → 404.
9. **Admin:** `/admin/partners` → upload BI Group seal, «На грамотах · Школа BINOM» on → issue a new award → PDF shows two seals, older PDFs unchanged; activate FC «Астана» → visible in the hackathon builder; `/admin` health: tasks, Telegram counts, webhook, errors, storage.
10. **Ops:** `curl` tick and webhook without secrets → 401; force an error on a preview page → `errors_24h` increments; Lighthouse and axe results saved; screenshots of every new screen at 390 and 1440 in `docs/screens/P7/`.

### 9.7 Commands that must pass
`pnpm lint && pnpm typecheck && pnpm test && pnpm i18n:check && pnpm build` · `pnpm db:reset && pnpm db:test` · `pnpm db:advisors` (accepted lints only) · `pnpm smoke:rls` · `pnpm test:e2e` (all three projects) · CI green on the PR.

### 9.8 Metrics snippets for `PROGRESS.md` (owner, SQL editor; G3)
```sql
-- WVC per school and ISO week (docs/01 §1.5.1): confirmed attendances + first «Проверено» + hackathon final submissions
with c as (
  select i.school_id, s.confirmed_at as at from public.initiative_signups s
  join public.initiatives i on i.id = s.initiative_id where s.confirmed_at is not null
  union all
  select w.school_id, min(r.created_at) from public.work_reviews r join public.works w on w.id = r.work_id
  where r.decision = 'reviewed' group by w.id, w.school_id
  union all
  select h.school_id, ht.submitted_at from public.hackathon_teams ht join public.hackathons h on h.id = ht.hackathon_id
  where ht.submitted_at is not null)
select school_id, date_trunc('week', at at time zone 'Asia/Almaty')::date as week, count(*) as wvc
from c group by 1, 2 order by 2 desc, 1;
```
Also record: student DAU and MAU from `activity_days`; Telegram adoption (`telegram_links` ÷ verified students); `certificate_verified` by `source`; `share_card_created`; `server_error` per day. Map every docs/01 §12 event to the file that emits it (missing ones listed as gaps).

## 10. Definition of done

- [ ] **F4.1:** hackathon finish issues `hackathon` + `award` certificates exactly once (guests see places 1–3 by team name afterwards); manual awards work; confirmation and defence certificates (P3, P5) get PDFs.
- [ ] **F4.2:** PDFs show «Подтверждено: {school}» with the signatory and the snapshot's partner seals; `/admin/partners` adds partners and seals with no code change (FC «Астана», «Барыс Арена» activatable).
- [ ] **F4.3:** every certificate has a code and a QR; `/verify` and `/verify/[code]` work for everyone, privacy-aware, `noindex`; revocation shows on verify; reissue within 7 days, with hours booked against the ledger total (no double count after «Изменить часы», `710`).
- [ ] **S5:** pdf-lib + fontkit with committed Inter subsets; the KK acceptance render passes; PDFs cached and cleaned on revoke.
- [ ] **G2, S4:** the grammY bot runs on `/api/telegram/webhook` (Vercel) with the secret token; commands set in RU, KK, EN.
- [ ] **F6.1:** linking from settings (and the other entry points) works; one Telegram per account; unlink both ways.
- [ ] **F6.2, F5.2:** linked users receive instant Telegram messages for statuses, reviews and application decisions, batched «Для тебя» in the evening, quiet hours respected, preferences honoured, blocked bots detected.
- [ ] **F6.3:** `/qr` and `/events` answer; the white «Открыть в Telegram» on `/me/qr` opens the bot (or starts linking); **L2:** the coupon photo arrives on issue and via `/coupon` and «Получить купон в Telegram».
- [ ] **D6:** certificate generator with BINOM / BI Group templates and the Telegram bot are live in production.
- [ ] **D7:** Playwright critical paths green on three projects; RLS matrix `720`, `700`, `710` and every earlier pgTAP file green; `pnpm smoke:rls` green; advisors clean; axe zero critical/serious; Lighthouse and the performance budget recorded; the security checklist of §8 ticked; staging LT-1 (3 of 3), LT-2, LT-3, LT-4 pass docs/04 §8.7 (P6's results or a P7 re-run) and are recorded; production smoke passed; the docs/04 §9 rehearsal held with §9.6 filled, P0s fixed, go/no-go decided.
- [ ] Δ7 and `20261220000200_p7_hardening.sql` pushed to staging (dry run shown to the owner, `migration list` confirms) and, on the owner's go, to production before the merge (AGENTS.md › Release; §9.5 step 3).
- [ ] US-NOTIF-03/-04, US-TG-04, US-ENG-02/-03, US-PRIV-04 (job), US-PRIV-06 (links), US-CERT-04 delivered or recorded as cuts per §0.
- [ ] Error monitoring stores `server_error` / `client_error`; the `/admin` health card shows tasks, Telegram, webhook, errors and storage; keep-alive visible; a backup and a restore drill recorded; the `orphans` task keeps `works.cover_path` objects (`jobs/orphans.test.ts`).
- [ ] **G3 (touch):** events of docs/01 §12 mapped; metrics snippets in `PROGRESS.md`. **P2.1–P2.5 (touch):** readiness notes in the handover.
- [ ] Lighthouse mobile accessibility ≥ 95 on `/`, `/go/<slug>` and `/verify/<code>` (scores recorded in `PROGRESS.md`); DevTools › Application › Manifest still shows the app installable; `pnpm i18n:check` green; KK lines in `kk.review.md`.
- [ ] Screenshots of `/me/certificates`, the PDF (RU and KK), `/verify` (valid, revoked, not found), `/admin/partners`, the hackathon results, settings Telegram states, `/me/qr` with «Открыть в Telegram», the bot chat, `/me` medals and share card, the health card, at 390 and 1440, in `docs/screens/P7/`.
- [ ] `PROGRESS.md` updated: what was built, decisions (the §0 list, the hardening migration and its five reasons, the PGlite-validated SQL), known gaps (the `/verify` limiter, anything cut), how to demo (§2), and the handover of §11.

## 11. Hand-off to the pilot launch and Stage 2

- **Launch:** the operator follows docs/04 §7.4–§7.6 and §10 on the frozen production deployment (ID in `PROGRESS.md`); the coordinators' shift is confirmed by the curator after the event and their `volunteer_hours` certificates download as PDFs; Telegram coupon delivery is optional for students (the card stays primary); revert the Supabase Auth event limits after the event (docs/03 §4.4); export CSV and stats the same day (logs keep 1 day).
- **Operations:** dumps before and after the event; rotate a leaked key in Supabase and Vercel at once and re-run `node --env-file=.env.prod.local scripts/set-webhook.mts` after rotating the bot token or webhook secret (update `.env.prod.local` first); the health card is the daily check; `scripts/purge-certificate-cache.ts` after any PDF layout fix.
- **Stage 2 readiness (docs/03 §1.5, docs/01 §13):** P2.1 jury: `hackathon_teams.score`, `rank` and `finish_hackathon` stay; add criteria/jury tables and a scoring RPC. P2.2 analytics: `analytics_events` (now with error events), `activity_days`, `stats()`, `admin_health()`, the WVC snippet; add aggregate views. P2.3 partners: `/admin/partners` and snapshots need no schema change. P2.4 AI: no student file leaves the platform without a school-approved provider and opt-in. P2.5 native: every rule lives in RPCs and server actions.
- **Owner decisions still open:** seal files and permission (Q8), native KK review (Q13), data residency and consent wording (Q6), deployment ownership (Q3), retention periods (§8.11), strict Telegram mode (Q15), a yearly hours certificate (Stage 2), and confirmation of the five hardening items (§0 items 2, 3, 8, 12 and the admin health card).
- **New rules for future work:** `profile_private` uses column-level SELECT grants (grant every new column explicitly); job-created notifications go through `enqueue_notifications`; the `orphans` task keeps every object referenced by `work_files.storage_path` or `works.cover_path` (a new Storage reference column joins that set); hours on a row with an issued certificate change only through `reissue_certificate`, which books against the ledger total like `adjust_hours`; Telegram copy lives at `telegram.<kind>`; batched kinds are sent only by the daily tasks; `showcase_hackathons` now returns `min_team_size`, `max_team_size`, `results`.
