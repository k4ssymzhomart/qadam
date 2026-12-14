# P3 · Volunteering: initiatives, one-click join, attendance, hours

> This phase ships the volunteering loop that the whole MVP pitch rests on: teachers, the school and students publish volunteer actions; students find them in a filterable feed and join with one tap (atomic, with a waitlist, notified in-app); organisers mark attendance by hand or by scanning each student's personal QR; the curator confirms the list, which books volunteer hours and issues one verifiable certificate row per participant. It also lays shared foundations that P4–P7 reuse: the camera scanner engine (`ScannerView`, `useQrScanner`, `parseScanPayload`), `QRCard`, the notification bell and `/notifications`, the hours history in the profile and the minimal `/me/certificates` list. The database rules for all of this already exist as tested RPCs; P3 adds the phase delta Δ3 (curators, grade limits, labels, hours rules) and builds the UI on top.
> **Depends on:** P2 merged (P1 before it). **Unlocks:** P4 (Day 3, second half); P5 surfaces the confirmation in the teacher inbox; P6 adds coupon mode to the scanner; P7 renders the certificate PDFs. **Time box:** ~7 focused hours (TZ day 3, first half).
> **Delivers requirements:** F2.1, F2.2, F2.3, FLOW2 (volunteer half), F1.2 (hours history), D3 (volunteering half: publish, feed, one-click join). Touches: ROLE5 (attendance scanning), F5.2 (in-app notifications), F6.3 (participant QR on the web), F4.1 (certificate rows from `confirm_attendance`, minimal list), S3, N1, N6, N8, N9.

## 0. Ground rules for the agent

- **Reading (AGENTS.md › Reading budget):** read this prompt completely first (in parts), then `PROGRESS.md` and the current repo. Then read each cited doc section or SQL file when the step that needs it starts; after a context compaction, re-open them. The sources:
  1. `docs/00-requirements.md`: F2.1–F2.3, F1.2, FLOW2, FLOW3, ROLE5, F4.1, F5.2, F6.3, D3.
  2. `docs/03-architecture.md`: §0.3 (R8, R9, R28, R30), §3.3–§3.10, §5.10, §5.13, **§6.7 Δ3**, §6.8, §7.4–§7.7, §8.4 (participant token), §8.5, §8.7, §8.12–§8.13, §10.3–§10.4, §11.3–§11.4, §12.1–§12.5, §14.1, **§17**, §18.1–§18.5, §18.8–§18.9, §19.3–§19.5.
  3. `docs/01-product-blueprint.md`: §3.3 tables B (CAP-B1–B14) and CAP-A14, CAP-D1; §4.2 (rows for every route below) and §4.2.1; §4.3, §4.7, §4.8; journeys J-05, J-10, J-12, J-14; §6.6 (US-VOL-01–18), US-NOTIF-01, US-CERT-01; §7.1–§7.4, §7.12; §8.4–§8.5; §10.1–§10.3 (N-01–N-10, N-23, N-29, N-34); §11.5, §11.6, §11.11, §11.12; §12.2 events 7–11, 18, 26.
  4. `docs/02-design-system.md`: §1, §4.6, §4.8, §5.0, §5.4.12–§5.4.14, §5.6.2, §5.6.6, §5.7.1, §5.7.7, §5.7.9, §5.7.12–§5.7.14, §5.7.17, §6.7, §6.10, §7.5–§7.8, §7.14, §7.15, §7.19, §7.20, §7.26 (no-permission and picker parts), §7.30, §7.33, §8.4, §8.6.
  5. `docs/04-launch-runbook.md` §5.3 (`parseCouponCode`), §5.14 (P3 row), §7.6 (coordinators' hours).
  6. The migrations, seed and pgTAP files that §1, §5 and §9.2 name (`supabase/migrations/*`, `supabase/seed.sql`, `supabase/tests/*`), when §5 starts.
- **Resume rule:** when P3 starts, add `## P3 · Volunteering` to `PROGRESS.md` with the §10 checklist (unticked) and every item P1 and P2 handed to P3; tick each item, and record its decisions, in the commit that completes it. A new session resumes from the first unticked item of `PROGRESS.md` › P3.
- `AGENTS.md` applies in full (RLS, zod, i18n RU → EN → KK with `messages/kk.review.md`, Split rule, mobile first, `data-testid`, small conventional commits citing IDs, `PROGRESS.md`). It is not repeated here.
- Verify library APIs against current docs (Context7 or the docs bundled in `node_modules/next/dist/docs/`) before writing code. Versions are pinned in docs/03 §2; P3 adds `qrcode@1.5.4`, `barcode-detector@3.2.6`, `zxing-wasm@3.1.9` and `@types/qrcode@1.5.6` with `pnpm add -E` / `pnpm add -DE` if they are not installed yet. `zxing-wasm@3.1.9` is the exact version `barcode-detector@3.2.6` depends on; as a direct dependency it lands in the root `node_modules`, where P1's postinstall `scripts/copy-zxing-wasm.mjs` looks for it (pnpm does not hoist transitive packages). Do not upgrade majors.
- Commit in small steps on branch `p3-volunteering` (AGENTS.md › Release); run `pnpm lint && pnpm typecheck && pnpm test` before each commit and `pnpm db:reset && pnpm db:test` before each commit that touches `supabase/`. Suggested sequence: (1) Δ3 migration + seed + pgTAP; (2) pure modules + Vitest; (3) QR + scanner engine; (4) feed, detail, join; (5) builder, proposals, approval; (6) attendance + confirmation; (7) notifications; (8) home, profile, certificates; (9) Playwright, QA, screenshots, `PROGRESS.md`.
- No secret or third-party account is needed in this phase. Read env from `.env.local` (hosted pushes source `.env.staging.local` / `.env.prod.local`, §5.1); never commit `.env*`.
- **STOP and ask the owner:** before each hosted migration push (staging, then production; §5.1); when a test written by P1 or P2 fails because of a Δ3 rule and fixing it would change what that phase delivered; when the docs contradict each other beyond the decisions below.
- Check every screen at 390 × 844, then 768 and 1440. Follow docs/02 exactly: tokens, components, the Split rule, one ink action per screen, art from `public/art/*.webp` through `Art` (decorative `alt=""`). No new colours, fonts, radii or shadows.
- **Decisions already taken (record them in `PROGRESS.md`, do not re-open):**
  1. The task's "QrScanner" is the canonical trio `ScannerView` + `useQrScanner` + `parseScanPayload` (docs/02 §5.0.1, docs/03 §17).
  2. The participant QR's "signed token" is the tested opaque token `qadam:p:<22 characters>` from `get_my_participant_token()` (128 random bits stored in `private.participant_tokens`, rotatable, resolved only on the server; docs/03 §8.4, §17.1). No HMAC signing.
  3. Feed filter values follow docs/02 §7.6 (Места: Любые · Есть свободные · 10 и больше; Кто организует: Учителя · Школа · Ученики), which matches docs/03 §6.8; docs/01 US-VOL-01's «от 5» and its two-value organiser list are superseded.
  4. No personal hours goal: docs/01 US-ENG-01 makes it Stage 2, so docs/02 §7.5's «Поставить цель» is not built.
  5. The join toast `volunteer.joinedToast` is «Ты в списке. Напомним за день.» · «Сен тізімдесің. Бір күн бұрын еске саламыз.» · "You're in. We'll remind you a day before." (docs/02 §5.7.1, §7.7; docs/01 §11.6 and J-05 carry the same text). This value wins over any copy that still says «…и за 2 часа»: the 2-hour reminder exists only with 15-minute schedules (docs/03 §12.7).
  6. `/me/certificates` ships as a minimal list now (docs/01 §4.2 route table: P3 / P5 / P7), although docs/02 §7.15 labels the full screen P7.
  7. `/scan` without parameters decides in this order (§6): a live campaign-scope grant, or `admin` while any campaign has status `live` (in test or live mode) → P6's coupon mode, with a secondary link to P3's attendance picker when the viewer also has attendance targets today; otherwise attendance targets today → `redirect('/scan?initiative=<id>')` (one) or the picker «Выбери акцию» (several); otherwise the no-permission state (docs/03 §5.13). P3 adds attendance mode at `/scan?initiative=<id>`.
  8. School year = 1 September 00:00 to 31 August 24:00, Asia/Almaty.
  9. Edit and repeat flows use query parameters on canonical routes (`/teacher/initiatives/[id]?mode=edit`, `/teacher/initiatives/new?from=<id>`, `/volunteer/new?edit=<id>`). No new routes.
  10. The Playwright scan hook is gated on `process.env.NEXT_PUBLIC_E2E === '1'`, set only by the Playwright build (the same rule P6 uses); add the variable, commented "test builds only, never on Vercel", to `.env.example`.
  11. P3 writes the in-app copy of, and registers in `kinds.ts`, every kind P2 already writes, including `teacher.status_changed` (N-31) and `role.changed` (N-40), whose bodies docs/01 §11.11 lacks (new strings in §7), and also `coupon.issued` (N-21: `private.issue_coupon` writes it and the seed holds such rows), although docs/01 §10.2 lists N-21 under P6; P6 does not register it again.
  12. `zxing-wasm@3.1.9` is a direct exact dependency (docs/03 §2.2 names it only as what `barcode-detector@3.2.6` brings), so that P1's postinstall finds it in the root `node_modules` and copies the WASM (§6).

## 1. Where we are

**From P1 (verify each item; build only what is missing):** Next.js 16.5.1 with pnpm, TypeScript strict, Tailwind v4 tokens (docs/02 §2.13); next-intl without routing (`messages/{ru,kk,en}.json`, `pnpm i18n:check`); every component docs/02 §5.0.1 marks P1 (the generic kit in `src/components/ui/`, including `SummaryCard`, `ActivityStrip`, `Ring`, `ProgressBar`, `Stepper`, `ChoiceTile`, `SegmentedControl`, `ConfirmSheet`); shells (`AppShell`, `FocusedShell`, `AppHeader` with a static bell slot, `TabBar`, `Rail`, `ActionBar`, `DetailLayout`, `SplitLayout`, `MomentLayout`); `Art` + `src/config/art.ts`; `src/config/categories.ts` (12 keys, docs/02 §4.8; create it if absent); PWA (`src/app/manifest.ts` with the «Мой QR» and «Сканер» shortcuts, `public/sw.js`, `public/offline.html` reading `qadam:*` keys); Supabase clients `src/lib/supabase/{server,client,admin}.ts` + generated `types.ts`; `src/lib/errors.ts` (`ActionResult`, `dbError`) and `src/lib/error-keys.ts` (every docs/03 §8.13 key incl. Δ rows, with copy); `src/lib/dates.ts` (`server-only`: `formatCardDateTime`, `formatOverline`, `formatDate`, `formatDateWithYear`, `formatShortDate`, `formatTime`, `formatWeekdayShort`, `formatRelative`, `formatNumber`); analytics `track()` / `trackClientEvent` (`EVENTS`, `CLIENT_EVENTS`) and Δ1; `scripts/i18n-check.mjs` with `scripts/i18n-dynamic.json`; a boundary test that forbids Cyrillic literals in `src/**/*.tsx`; the 14 tested migrations + Δ1 applied locally, seed loaded, 87+ pgTAP assertions green; CI. P1 left `usePolling` to P3: create `src/lib/polling.ts` (`usePolling(fn, intervalMs, { pauseWhenHidden: true })`, docs/03 §12.4) if it is still missing.

**From P2:** sign-in (Google, email code, password), `src/proxy.ts`, `getViewer()` / `requireViewer()` / `requireRole()` / `roleHome()` with `liveGrants`, `isStudentMember`, `isStaff`, `isSchoolAdmin`, `grade`; `staffGate(viewer)`, which **every new `/teacher/*` page calls**; `NoAccessScreen` (`src/components/shell/no-access-screen.tsx`); `formatGrade()` (`src/lib/grade.ts`); onboarding (students declare a grade; interests are category keys); teacher verification; `ConfirmSchoolCard` and `ConfirmSchoolSheet` (exported from `src/features/onboarding`; `submit_school_join_code`, Δ2); `pickHomePill` (`src/features/profile/home-pill.ts`, rules 1, 4, 7); `/me` skeleton and `/me/settings`; `/teacher/school` with school- and campaign-scope coordinator grants; sign-out calling `clearOfflineCaches()`; Playwright sign-in fixtures per seeded role; `20261216000100_membership_consent.sql` (Δ2) with its tests.

**Database that P3 builds on (already tested; read the files, never re-create these objects):**
- Tables `initiatives`, `initiative_signups`, `hours_ledger`, `certificates`, `notifications`, `coordinator_grants`, `private.participant_tokens` (0300); views `initiative_feed`, `hours_totals` (0600); the signup and initiative status machines (0500).
- RPCs: `set_initiative_status`, `join_initiative`, `leave_initiative`, `mark_attendance`, `confirm_attendance` (0800); `get_my_participant_token`, `rotate_participant_token`, `grant_coordinator`, `revoke_coordinator` (0700); `private.issue_certificate` (1000); `showcase_initiatives`, `showcase_initiative` (1100). Signatures: docs/03 §8.3–§8.5, §8.9.
- Seed (docs/03 §6.9): I1 `20000000-…-0001` full 3-seat (teacher `g.serikovna`; aru, dana, s1 registered, s2 waitlisted); I2 public online, unlimited; I3 past (created and approved by `zavuch`; aru confirmed, dana attended, s3 no-show); I4 dana's pending proposal; I5 a draft. `timur` holds a school-scope and a campaign-scope grant.

**If P6 already ran** (the owner may run it right after P2): `src/components/qr/*`, `/scan` (coupon mode), `src/lib/qr.ts`, `QRCard`, `scripts/copy-zxing-wasm.mjs`, `src/features/launch/parse-code.ts` and `20261219000100_launch_p6.sql` exist. Extend them as described here; never duplicate or rewrite coupon mode.

**What P3 adds:** the Δ3 migration and tests; `/volunteer`, `/volunteer/[id]`, `/volunteer/new`; `/teacher/initiatives`, `/teacher/initiatives/new`, `/teacher/initiatives/[id]`; `/me/qr`; `/scan` attendance mode; `/notifications` and the live bell; hours and certificates on `/home`, `/me`, `/me/certificates`; `EventCard`, `AttendanceRow`, `FilterBar`, `FilterSheet`, `QRCard`, `ScannerView` (attendance mode), `NotificationItem`, `CelebrationScreen`.

## 2. Outcome

At the end of P3 a human can run this demo on a phone (after `pnpm db:reset`):
1. As **s4**: open «Волонтёрство», tap «Онлайн» + «Есть места», join the online reading marathon in one tap; the card flips to «В списке», a toast appears, the bell gets a dot and `/notifications` shows «Ты в списке». Join the full clean-up and see «Место в очереди: 2».
2. As **aru**: propose an action at `/volunteer/new` → «Акция у учителя на согласовании.»
3. As **teacher** (`g.serikovna`): «События» › «Ждут одобрения» → «Одобрить» with «Дать организатору статус координатора»; aru's card now reads «Предложил ученик · куратор Гульнара Сериковна».
4. As **aru**: open `/me/qr`, turn on airplane mode, reload: the saved QR still shows («Показан сохранённый код»).
5. As **teacher**: open the library action happening now, switch to «Сканер», scan aru's QR (row turns «✓ Отмечено», counter moves), scan s4 («Нет в списке. Добавить?» → added as a walk-in).
6. As **timur** (school-scope coordinator): Home shows «Открыть сканер» → `/scan?initiative=…` → mark s1; scanning his own QR is refused.
7. As **teacher**: open yesterday's yard clean-up → «Подтвердить список (2)» → «Список подтверждён · выдано грамот: 2».
8. As **aru**: `/me` shows «+3 ч · Подтверждено» in «Часы волонтёрства», the hours card counts it, and `/me/certificates` lists the certificate with its `QDM-XXXX-XXXX` code.

## 3. Scope

### In scope
- Δ3 (`20261217000100_volunteering_rules.sql`) exactly as docs/03 §6.7 lists it, plus the P3 gap fills of §5.5, seed changes, pgTAP.
- Feed with quick chips, filter sheet, search box, «Все» / «Мои»; initiative detail with the full join state machine; optimistic one-click join, waitlist, cancel, leave the waitlist, overlap warning, grade limits, limited mode.
- Builder for teachers and the school (published immediately), student proposals (`pending_approval`), approval and return with reasons, edit, repeat, cancel with a reason, delete drafts, initiative-scope coordinator grants by the curator.
- Participant QR (`/me/qr`) with offline copy and rotation; `QRCard`; `src/lib/qr.ts`.
- Attendance board for curators (`/teacher/initiatives/[id]`) and grant holders (`/scan?initiative=<id>`): list, waitlist, scanner, manual ticks, walk-ins (with «Добавить место и отметить» for curators), mark everyone, per-row hours, confirmation; school_admin corrections within 7 days; student hours disputes.
- Shared scanner engine with the attendance layout; the coupon layout's props contract (implementation P6).
- Notification bell (polling) and `/notifications`; copy for every kind P3 emits, every kind P2 already writes, and `coupon.issued` (§0 item 11).
- Hours on `/home` and `/me`, Home pill rules 1 (attendance grants) and 3, «Ближайшее», «Для тебя», the activity strip, the `/me/certificates` list, celebrations «first join» and «first certificate».
- Analytics events 7–11, 18 and 26 (in-app opens).

### Out of scope (and which later phase owns it)
- `/explore` initiative cards and `/explore/initiatives/[id]` for guests → **P4** (P3 only extends the two showcase RPCs).
- Teacher inbox cards («Подтвердите участников», «Предложения учеников»), DataTable on desktop, XLSX participant export → **P5**. Certificate detail sheet → **P5**.
- Coupon mode, `ScanResult`, «Моя смена», campaign grants on Home → **P6**.
- Certificate PDFs, `/verify`, QR and copy-link on certificates, Telegram fan-out and copy, reminders N-06, scheduled nudges N-37/N-38 and the hours-dispute escalation after 7 days, «Открыть в Telegram» on `/me/qr` → **P7**.
- «Пожаловаться» on initiatives (report sheet) → **P4/P5** (leave the «···» menu slot).
- Yearly hours certificate, hours goal → Stage 2.

## 4. User stories

Story IDs map to docs/01 (US-…). Priority: **must** / **should**.

### Epic A · Find actions (F2.1)

**P3-S1 · Filter the feed** (US-VOL-01) · must · F2.1
As a student I want to filter actions by date, format and free places and search them so that I find one that fits my week.
- Given published initiatives of my school, When I tap «Эта неделя» and «Есть места», Then only initiatives starting this week (Monday 00:00 to Sunday 24:00, Asia/Almaty) with free places or no capacity remain, and the URL holds `?when=week&spots=free`.
- Given the filter sheet, When I choose Дата (Сегодня · Эта неделя · Этот месяц · Выбрать даты), Формат (Офлайн · Онлайн · Гибрид), Места (Любые · Есть свободные · 10 и больше), Кто организует (Учителя · Школа · Ученики) and categories, Then «Показать {n}» shows the live count, the feed updates, active filters appear as chips, and Back restores them.
- Given I type «суб» in the search box, When 250 ms pass, Then only initiatives whose title or summary contain it remain (`?q=суб`).
- Given no matches, Then the section empty state «Ничего не нашли.» with soft «Сбросить фильтры» shows (docs/02 §7.33 row 3).

**P3-S2 · Actions for my interests first** (US-VOL-02) · should · F2.1, FLOW2
As Аружан I want actions in my categories first so that I do not scroll past others.
- Given my interests include `ecology`, When I open «Все» or Home «Для тебя», Then initiatives with `matches_interests = true` come first inside each date group, then by `starts_at`; Home «Для тебя» shows at most 3 not-yet-joined matches and hides when there are none.

**P3-S3 · See everything before joining** (US-VOL-16) · must · F2.1, F2.2
As a student I want one page with all details so that I know what I sign up for.
- Given `/volunteer/[id]`, Then I see the category art hero, date and time range, place (or «Ссылка появится после записи.» for online actions until I join), format, hours, places `Ring` «14 из 20», the organiser line (school name / «Предложил ученик · куратор {name}» / teacher), «О деле», grade limits and the cancellation rule; never a participant list.
- Given the action overlaps one of my registrations, When I tap «Записаться», Then `ConfirmSheet` «В это время у тебя уже есть «{title}».» offers «Всё равно записаться».
- Given my grade is outside the limits, Then the action shows «Для {from}–{to} классов» and no join button; the server also refuses (`grade_out_of_range`).
- Given an id I may not read, Then a 404 renders inside my shell.

### Epic B · Join in one tap (F2.2)

**P3-S4 · Join in one tap** (US-VOL-03) · must · F2.2, FLOW2, F5.2
As a student I want to join with one tap so that I do not fill in forms.
- Given a published initiative of my school with free places and my grade allowed, When I tap «Записаться» on the card or the detail page, Then the button shows a spinner for at most 300 ms and becomes «В списке», a toast «Ты в списке. Напомним за день.» offers «Отменить» for 6 s, the places counter drops by one after refresh, and a `signup.registered` row exists for me (N-01; the bell shows a dot within 30 s or on the next navigation).
- Given 40 students tap for the last places at once, Then exactly `capacity` are `registered` and the rest `waitlisted` (`scripts/rls-smoke.ts` race passes); a student whose optimistic «В списке» became `waitlisted` sees «Места закончились — ты в листе ожидания.».
- Given my membership is unconfirmed, When I tap the card button «Подтверди школу, чтобы записаться», Then P2's `ConfirmSchoolSheet` (exported from `src/features/onboarding`) opens and nothing is written.
- Given a double tap or a retry, Then one signup row exists (idempotent RPC).

**P3-S5 · Wait for a place** (US-VOL-04) · must · F2.2
- Given a full initiative with the waitlist on, When I tap «В лист ожидания», Then I am `waitlisted`, see «Место в очереди: {n}», and after a reload the position comes from `initiative_feed.my_waitlist_position`; the N-02 payload carries `position`.
- Given a registered student cancels more than 2 h before the start, Then the first in the queue becomes `registered` and gets N-03; within 2 h of the start nobody is promoted automatically (Δ3 item 6).

**P3-S6 · Cancel my spot or leave the queue** (US-VOL-05) · must · F2.2
- Given I am registered and the event has not started, When I confirm `ConfirmSheet` «Отменить запись?» / «Место отдадим следующему в очереди.», Then my signup is `cancelled`, the queue moves (P3-S5), and no penalty is recorded.
- Given I am waitlisted, Then ghost «Выйти из очереди» does the same without a promotion.
- Given the event started, Then no cancel action is offered (`event_started` if forced).
- Given I cancelled, When I tap «Записаться» again, Then I join again (at the end of the queue when full).

### Epic C · Publish and curate (F2.1)

**P3-S7 · Publish an action** (US-VOL-06) · must · F2.1, FLOW3
As Гульнара I want to publish an action with date, format, places and hours so that students can join.
- Given the builder `/teacher/initiatives/new`, When I fill title, description, category, format, date, start, «Часов за участие» (= duration and credited hours), place (в школе / вне школы) or meeting link, and optionally capacity («Без ограничения»), waitlist, grades, «Где видно» (Школа / Школа и витрина), partner and up to 3 coordinators, and tap «Опубликовать», Then the initiative is `published` with me as curator (`approved_by`, `curator_label`), appears in the school feed, verified students get `initiative.new` in-app, and each chosen coordinator gets an initiative-scope grant until the end of the day after the event (Asia/Almaty).
- Given «вне школы» with a non-online format, When «Взрослый будет на месте» is not ticked, Then publishing fails with the field error from `adult_on_site_required` and the draft is kept.
- Given I am the school_admin, When I tick «Организатор: школа», Then cards show the school's name; a plain teacher never sees that control and the database refuses it (`forbidden`).
- Given «Сохранить черновик», Then the row stays `draft`, visible to staff of the school only.

**P3-S8 · Propose my own action** (US-VOL-07) · should · F2.1
- Given `/volunteer/new`, When I send title, description, category, format, date, start, duration, place or link, optional capacity, grades and «Куратор (необязательно)», Then it is `pending_approval`, I see the `MomentLayout` «Акция у учителя на согласовании.», the preferred curator (if a verified teacher of my school) or else the school_admins get `initiative.proposed` (N-34).
- Given I already have 2 pending proposals, Then sending a third fails with `too_many_proposals` and stays a draft.
- Given a teacher returned it, When I open it, Then I see the reason (from my `initiative.returned` notification) and «Исправить и отправить снова» → `/volunteer/new?edit=<id>`.
- Given my proposal on any surface, Then my name never appears: `organizer_label` is null and cards read «Предложил ученик · куратор {curator_label}».

**P3-S9 · Approve or return a proposal** (US-VOL-08) · should · F2.1, ROLE5
- Given «События» › «Ждут одобрения», When any verified teacher of the school taps «Одобрить» (with «Взрослый будет на месте» for off-campus actions and «Часов за участие»), Then the action is `published` with that teacher as curator, the student gets N-09 with the curator's name, and with «Дать организатору статус координатора» on the student gets an initiative-scope grant.
- Given «Вернуть с комментарием», When I pick «Нужен взрослый на месте» · «Небезопасное место» · «Мало деталей» · «Пересекается с уроками» or write a reason (≥ 3 characters), Then it returns to `draft` and the student gets N-10 with the reason.
- (The 3-day reminder N-38 is a P7 scheduled job.)

**P3-S10 · Change or cancel an action** (US-VOL-15) · should · F2.1, F5.2
- Given a published initiative with participants, When the curator changes date, time or place, Then the form warns «Участники получат уведомление об изменении.», every registered and waitlisted student gets N-04 (`initiative.changed`, Δ3 trigger) and spots are kept.
- Given «Отменить акцию» with a required reason, When the curator confirms, Then the initiative is `cancelled`, every registered and waitlisted signup becomes `cancelled`, everyone gets N-05 with the reason, and the page shows «Акция отменена».
- Given a teacher who is not the curator, Then edit and cancel are not offered and the database refuses them.

### Epic D · Participant QR (F2.3, F6.3)

**P3-S11 · Show my participant QR** (US-VOL-09) · must · F2.3, F6.3
- Given I am a signed-in student, When I open `/me/qr`, Then a 240 px QR (ink on white, quiet zone 4, ECC M) encodes `qadam:p:<token>` (never my id or name), with «Аружан С. · 9 класс» under it and, when I have an event today, «{title} · сегодня, {time}».
- Given I viewed it once online, When I open `/me/qr` offline, Then `public/offline.html` (served by the service worker) shows the same QR from `localStorage['qadam:qr:v1']` with «Показан сохранённый код».
- Given «Обновить код» confirmed, Then `rotate_participant_token()` runs, the page re-renders, the old token returns `invalid_token` everywhere and the local copy is replaced.

### Epic E · Attendance (F2.3, ROLE5)

**P3-S12 · Mark attendance from a list** (US-VOL-10) · must · F2.3
- Given my initiative, from 1 h before the start until 14 days after the end, When I tick a participant, Then the signup becomes `attended` (method `manual`, marker, time) and «Отмечено {n} из {total}» updates; «Убрать отметку» before confirmation reverts it to `no_show`.
- Given the search field, When I type part of a name, Then rows filter at once (teachers search legal names, coordinators display names).
- Given it is earlier than 1 h before the start, Then ticks fail with «too_early» copy and the bar shows «Отметить участников» only from the window.

**P3-S13 · Mark attendance by scanning** (US-VOL-11) · must · F2.3, S3
- Given scan mode, When I scan a registered participant, Then the row turns «✓ Отмечено» with the time within 1 s on 4G and a short vibration where supported.
- Given a schoolmate who is not registered → «Нет в списке. Добавить?»; a student of another school, an unverified account, a coupon or any other QR → «Код не подходит» (other QR types are rejected on the phone with no network call); an already marked one → «Отметка уже есть: {time}»; the same QR within 4 s is ignored.
- Given no network, Then the scanner pauses with «Нет сети — сканер на паузе» and resumes by itself.

**P3-S14 · Add a walk-in** (US-VOL-12) · should · F2.3
- Given «Добавить без записи» (or «Добавить» on an unknown scan) while places remain, Then the student becomes `attended` with method `walk_in`.
- Given the initiative is full and I am the curator or the school_admin, Then the sheet «Добавить место и отметить» raises `capacity` by one and marks the student (no waitlist promotion happens within 2 h of the start); a coordinator sees «Мест нет — попроси куратора добавить место.».

**P3-S15 · Scan as a student coordinator** (US-VOL-17) · must · ROLE5, F2.3
- Given an initiative- or school-scope grant live today, When I open Home, Then the ink pill reads «Открыть сканер» and leads to `/scan?initiative=<id>` (a «Выбери акцию» picker when several initiatives are in their window today).
- Given I scan participants, Then results behave as P3-S13 and each mark records me; I cannot mark myself (`cannot_mark_self`), confirm the list or change hours (no such controls; the database refuses).
- Given no live grant, Then `/scan?initiative=<id>` shows «Сканер только для координаторов» before any camera starts.

**P3-S16 · Curators manage coordinators** (CAP-A14, Δ3 item 3) · must · ROLE5
- Given I curate an initiative, When I open «Назначить координатора» and pick a verified student of my school, Then `grant_coordinator(…, 'initiative', …)` creates a grant until the end of the day after the event, the student gets N-23 naming the initiative, and I can «Отозвать» it.
- Given a teacher who does not curate the initiative, Then the database refuses the grant (`forbidden`).

### Epic F · Confirmation, hours, certificates (FLOW3 part, F1.2, F4.1)

**P3-S17 · Confirm the participant list** (US-VOL-13, US-CERT-01) · must · F2.3, F4.1, FLOW2
- Given the event has ended, When the curator (or the school_admin) taps «Подтвердить список ({n})» and «Подтвердить и выдать грамоты» in the summary sheet, Then in one transaction (`confirm_attendance(p_initiative_id, null, null)`) every attended signup gets its hours (per-row hours win, at most 8 h per student per Almaty day), an `hours_ledger` row when hours > 0 and exactly one certificate (`volunteer_hours` when hours > 0, else `participation`; R9), unmarked registrations become `no_show`, the initiative becomes `completed`, each attendee gets N-08 (payload with `kind`, `title`, `hours`), and the page shows «Список подтверждён · выдано грамот: {n}» (plus «У {n} участников часы ограничены: не больше 8 ч в день.» when capped).
- Given it is before `ends_at`, Then the confirm bar is not shown and the RPC refuses (`initiative_not_finished`).
- Given a double tap, Then nothing is duplicated; the confirmed list is read-only for everyone except the school_admin (P3-S21).
- Given a teacher who is not the curator, Then the page shows «Вы не куратор этой акции…» without the participant list.

**P3-S18 · Change one participant's hours** (CAP-B11, Δ3 item 9) · must · F1.2
- Given an unconfirmed row, When the curator picks «Изменить часы» and enters 0–24 h with a reason of at least 3 characters, Then `set_signup_hours` stores it and confirmation books it; after confirmation the same action fails with `signup_already_confirmed`.

**P3-S19 · See my volunteer hours** (US-VOL-14) · must · F1.2
- Given confirmed and unconfirmed attendances, When I open `/me`, Then «Часы волонтёрства» shows the school-year total, the lifetime total and one row per initiative with date, title, hours, curator and «Подтверждено» or the pill «Ждёт подтверждения»; pending hours never count in totals.
- Given the hours card on Home, Then confirmed hours of this school year show with pending hours as a separate lilac segment «Ждёт подтверждения: {hours} ч»; a new student sees «Первая акция — и здесь появятся часы.».

**P3-S20 · See my certificates** (US-CERT-01, P3 part) · must · F4.1
- Given confirmations issued certificates to me, When I open `/me/certificates`, Then a list shows kind, title, date and the code `QDM-XXXX-XXXX` (revoked ones with «Отозван»); with none, the empty state of docs/02 §7.33 row 7; the first visit with at least one certificate shows «Твоя первая грамота!» once per device.

**P3-S21 · Report and correct hours** (US-VOL-18, Δ3 item 10) · should · F1.2
- Given a confirmed row on `/me`, When I tap «Сообщить об ошибке» and send 3–300 characters, Then `dispute_hours` stores the message on my signup, the curator (else the school_admins) gets N-29, and the row shows «Сообщение отправлено»; a second report fails with `already_reported`.
- Given the school_admin opens a confirmed list within 7 days, When they «Изменить часы» with a note, Then `adjust_hours` writes an `adjustment` ledger row and updates the row's hours; the certificate keeps its original snapshot (revoking is P7's UI).

### Epic G · Notifications (F5.2, web part)

**P3-S22 · Bell and notification list** (US-NOTIF-01) · must · F5.2
- Given a notification for me, When it is created, Then the bell shows a dot after the next refresh (every 30 s while visible, on focus, on navigation; no Realtime), and `/notifications` lists it grouped «Сегодня / Вчера / Раньше» with art by kind, title, body, time and a deep link.
- Given I open `/notifications`, Then the rows I see are marked read (their unread styling stays for this visit); «Отметить все прочитанными» marks every row; «Непрочитанные» filters to rows that were unread when the page opened.
- Given a kind without copy yet (later phases), Then the generic title «Новое уведомление» renders instead of a raw key.

### Epic H · Rules and privacy

**P3-S23 · Δ3 database rules** · must · N8, R8, R28, R30
- Given the Δ3 migration, When `pnpm db:reset && pnpm db:test` runs, Then every file passes, including the updated `020-volunteering.sql` (15 assertions) and the new `021-volunteering-rules.sql` (63 assertions), and `pnpm db:advisors` shows only the expected lints (docs/03 §7.5).

**P3-S24 · Participants' privacy** · must · N6, N9
- Given any student-facing or public surface, Then no participant names appear, a student organiser is never named, legal names appear only to verified staff of the school (attendance rows), the meeting link appears only to registered participants and staff, and analytics events carry no titles, names or tokens.

**P3-S25 · The volunteer half of FLOW2** · must · FLOW2, F2.1, F2.2, F2.3, F4.1, F1.2
- Given a verified student, When they go tab «Волонтёрство» → join → show `/me/qr` at the event → get scanned → the curator confirms, Then «Участие подтверждено · +{n} ч» shows on the detail page with soft «Открыть грамоту» (→ `/me/certificates`), the hours appear in `/me`, and the certificate is in the list: the Playwright paths V1 and A1–A3 (§9.4) prove it.

## 5. Data and backend

### 5.1 Migration rules

- One new file: `supabase/migrations/20261217000100_volunteering_rules.sql` (canonical Δ3 name). Header comment: «Δ3 · P3 · volunteering rules», the requirement IDs, and that lines marked "P3 gap" are listed in `PROGRESS.md`.
- **Start every redefined function from its latest definition, not from the 0800 file.** Before editing, run `grep -ln "function <schema>.<name>" supabase/migrations/*.sql` and copy the body from the newest file that defines it (P2's Δ2 or an earlier fix may have changed it). Change only what §5.2–§5.4 say.
- Do not edit applied migrations. Hosted pushes follow AGENTS.md › Release, only after the local suite is green, from branch `p3-volunteering` with its pull request open: on the owner's go, `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run` (show the owner the target and the pending files), then the same command with `--yes`, then `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF`; check the pull request's Vercel preview at 390 × 844; on the owner's second go, the same three commands with `.env.prod.local`; the owner merges only after that. If `20261219000100_launch_p6.sql` (P6) is already on the hosted project, Δ3 sorts before it: add `--include-all` to the dry run and to the push (check the flag with `pnpm exec supabase db push --help`).
- The SQL below was validated on PostgreSQL 17.5 and 19 (PGlite with the repo's Supabase stand-ins) together with the seed and pgTAP files of §5.6 and §9.2: 154 assertions green. Re-verify on the local Supabase stack (`pnpm db:reset && pnpm db:test`, then `pnpm db:advisors`, then `pnpm db:types`).
- NULL-check gotcha (docs/03 §7.6): every `if` uses `private.is_staff_of()`, `private.is_school_admin_of()`, `private.can_curate_initiative()` or `coalesce(…, false)` / `is distinct from`. Keep it that way in anything you add.

### 5.2 Δ3 SQL, part 1 (verbatim): columns, covers, labels, curators, policies

```sql
-- 1. New initiative columns ------------------------------------------------------------------------------
alter table public.initiatives
  add column preferred_curator_id uuid references public.profiles (id) on delete set null,
  add column grade_min smallint constraint initiatives_grade_min_ck check (grade_min between 1 and 12),
  add column grade_max smallint constraint initiatives_grade_max_ck check (grade_max between 1 and 12),
  add column category text not null default 'helping' constraint initiatives_category_ck check (category in
    ('ecology', 'helping', 'animals', 'science', 'it', 'sport', 'art', 'media', 'health', 'education', 'city', 'business')),
  add column off_campus boolean not null default false,
  add column adult_on_site boolean not null default false,
  add column organized_by_school boolean not null default false,
  add column curator_label text constraint initiatives_curator_label_ck check (char_length(curator_label) <= 160);
alter table public.initiatives
  add constraint initiatives_grades_ck check (grade_min is null or grade_max is null or grade_min <= grade_max);
create index initiatives_preferred_curator_idx on public.initiatives (preferred_curator_id);
grant insert (preferred_curator_id, grade_min, grade_max, category, off_campus, adult_on_site, organized_by_school)
  on public.initiatives to authenticated;
grant update (preferred_curator_id, grade_min, grade_max, category, off_campus, adult_on_site, organized_by_school)
  on public.initiatives to authenticated;                       -- curator_label: never granted (set by RPC/trigger)

-- P3 gap (US-VOL-18): state for dispute_hours (item 10). Readable through the existing table grant; never writable.
alter table public.initiative_signups
  add column disputed_at timestamptz,
  add column dispute_message text constraint initiative_signups_dispute_message_ck check (char_length(dispute_message) <= 300);

-- 12. Covers dormant (R30) ---------------------------------------------------------------------------------
drop policy covers_insert on storage.objects;
drop policy covers_update on storage.objects;
revoke insert (cover_path), update (cover_path) on public.initiatives, public.hackathons from authenticated;

-- 2. Labels: a student organiser is never named ----------------------------------------------------------------
create or replace function private.compute_organizer_label(p_user_id uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select case when p.role in ('teacher', 'school_admin', 'admin')
              then left(p.display_name || coalesce(', ' || p.staff_title, ''), 160) end   -- students: null (Δ3)
  from public.profiles p where p.id = p_user_id
$$;
update public.initiatives set organizer_label = null where proposed_by_student and organizer_label is not null;

-- 3. Curators (R8, R28) ------------------------------------------------------------------------------------------
create or replace function private.can_curate_initiative(p_initiative_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select (select private.is_admin())
        or private.is_school_admin_of(i.school_id)
        or (private.is_staff_of(i.school_id)
            and (coalesce(i.created_by = (select auth.uid()), false) or coalesce(i.approved_by = (select auth.uid()), false)))
    from public.initiatives i where i.id = p_initiative_id), false)
$$;

-- Curated initiatives + live initiative/school grants (the bare organiser and whole-school staff branches are gone).
create or replace function private.coordinated_initiative_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select i.id from public.initiatives i
  where (select private.is_admin())
     or i.school_id = (select private.school_admin_school_id())
     or (i.school_id = (select private.staff_school_id())
         and (i.created_by = (select auth.uid()) or i.approved_by = (select auth.uid())))
     or exists (
       select 1 from public.coordinator_grants g
       where g.user_id = (select auth.uid()) and g.revoked_at is null
         and (g.expires_at is null or g.expires_at > now())
         and ((g.scope = 'initiative' and g.initiative_id = i.id) or (g.scope = 'school' and g.school_id = i.school_id)))
$$;

drop policy initiatives_select on public.initiatives;
create policy initiatives_select on public.initiatives for select to authenticated using (
  created_by = (select auth.uid())                                                     -- the proposer sees their drafts
  or school_id = (select private.staff_school_id())                                    -- staff: every initiative of the school
  or id in (select private.coordinated_initiative_ids())                               -- curators, grant holders, admin
  or (school_id = (select private.member_school_id())
      and status in ('published', 'completed', 'cancelled') and visibility in ('school', 'public'))
  or (visibility = 'public' and status in ('published', 'completed'))
);
drop policy initiatives_update on public.initiatives;
create policy initiatives_update on public.initiatives for update to authenticated
  using ((created_by = (select auth.uid()) and proposed_by_student and status in ('draft', 'pending_approval'))
         or private.can_curate_initiative(id)
         or (status = 'pending_approval' and school_id = (select private.staff_school_id())))
  with check ((created_by = (select auth.uid()) and proposed_by_student and status in ('draft', 'pending_approval'))
         or private.can_curate_initiative(id)
         or (status = 'pending_approval' and school_id = (select private.staff_school_id())));
drop policy initiatives_delete on public.initiatives;
create policy initiatives_delete on public.initiatives for delete to authenticated using (
  status = 'draft' and (created_by = (select auth.uid()) or private.can_curate_initiative(id)));
```

`initiative_signups_select` needs no text change: it already reads `private.coordinated_initiative_ids()`, so participant lists narrow to curators, grant holders and `admin` (CAP-B7–B9).

### 5.3 Δ3 SQL, part 2: exact edits to existing functions, then the rewritten and new ones

Apply these edits with `create or replace` on the latest body (§5.1):

| Function | Edit |
|---|---|
| `private.initiatives_before_write()` (stays SECURITY INVOKER; call only helpers granted to `authenticated`: `is_admin`, `school_admin_school_id`, never `is_school_admin_of`) | after the `if new.proposed_by_student then … end if;` block and before `elsif tg_op = 'INSERT'`, insert the block below |
| `private.profiles_after_update()` | inside the `display_name`/`staff_title` branch add: `update public.initiatives i set curator_label = left(new.display_name, 160) where i.approved_by = new.id and i.curator_label is distinct from left(new.display_name, 160);` |
| `private.promote_waitlist(uuid)` | `v_i.starts_at <= now()` → `v_i.starts_at <= now() + interval '2 hours'` (item 6) |
| `public.grant_coordinator(…)` | declare `v_title text`; initiative branch: `select i.school_id, i.title into v_school, v_title from public.initiatives i where i.id = p_scope_id; v_allowed := private.can_curate_initiative(p_scope_id);`; campaign branch: `select c.school_id, c.title into v_school, v_title …`; `v_target.school_id <> v_school` → `is distinct from`; notify payload `jsonb_build_object('scope', p_scope, 'scope_id', p_scope_id, 'title', v_title, 'expires_at', p_expires_at)` (P3 gap: N-23 copy) |
| `public.revoke_coordinator(uuid)` | `(v_g.scope = 'initiative' and private.is_staff_of(v_school))` → `(v_g.scope = 'initiative' and private.can_curate_initiative(v_g.initiative_id))` |
| `public.join_initiative(uuid)` | declare `v_grade smallint`; right after the idempotent `return query … return;` block insert the grade check below; add `'position', private.waitlist_position(v_s.id)` to the `signup.registered/waitlisted` payload (P3 gap: N-02 copy) |
| `public.mark_attendance(…)` | `interval '2 hours'` → `interval '1 hour'` in the `too_early` check (item 7); right after `if v_target is null then raise exception 'user_required' …` insert the two checks below; the walk-in branch's own `exists (… p.school_id = v_i.school_id)` test becomes redundant and may go |
| `private.issue_certificate(…)` | only the notify payload changes: `jsonb_build_object('code', v_cert.code, 'title', v_cert.title, 'kind', p_kind, 'hours', v_cert.hours)` (P3 gap: N-08 copy needs the hours) |
| `public.showcase_initiatives(…)` | `drop function public.showcase_initiatives(timestamptz, timestamptz, public.initiative_format, boolean, uuid, text, int, int);` then `create function` with the same arguments and body, appending `category text, organized_by_school boolean, adult_on_site boolean, curator_label text` to `returns table` and `i.category, i.organized_by_school, i.adult_on_site, i.curator_label` to the select list (item 11; grants in part 3) |
| `public.showcase_initiative(uuid)` | add the keys `'category', i.category, 'organized_by_school', i.organized_by_school, 'adult_on_site', i.adult_on_site, 'curator_label', i.curator_label` |

```sql
-- initiatives_before_write: inserted block (Δ3 item 2)
    if v_role = 'student' then        -- Δ3: students never set the adult flag or the school-organiser flag
      new.adult_on_site := case when tg_op = 'INSERT' then false else old.adult_on_site end;
      new.organized_by_school := case when tg_op = 'INSERT' then false else old.organized_by_school end;
    elsif new.organized_by_school and (tg_op = 'INSERT' or not old.organized_by_school)
          and not (private.is_admin() or coalesce(new.school_id = private.school_admin_school_id(), false)) then
      raise exception 'forbidden' using errcode = '42501';      -- «Организатор: школа» = school_admin or admin
    end if;

-- join_initiative: inserted grade check (Δ3 item 1, error grade_out_of_range)
  if v_i.grade_min is not null or v_i.grade_max is not null then
    select p.grade into v_grade from public.profiles p where p.id = v_uid;
    if v_grade is null or v_grade < coalesce(v_i.grade_min, 1) or v_grade > coalesce(v_i.grade_max, 12) then
      raise exception 'grade_out_of_range' using errcode = 'P0001';
    end if;
  end if;

-- mark_attendance: inserted checks (Δ3 item 7; P3 gap N9/US-VOL-11: outsiders and unverified accounts leak no identity)
  if v_target = v_uid then raise exception 'cannot_mark_self' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = v_target and p.role = 'student'
                 and p.school_id = v_i.school_id and p.school_verified_at is not null) then
    return query select 'invalid_token'::text, null::uuid, null::uuid, null::text, null::text, null::smallint, null::public.signup_status;
    return;
  end if;
```

`set_initiative_status` changes in many places, so it is given whole (items 4 and 2, plus the P3 gaps: cancelling cancels every signup per docs/01 §7.3, and N-09 carries the curator's name):

```sql
create or replace function public.set_initiative_status(p_initiative_id uuid, p_status public.initiative_status,
  p_reason text default null, p_hours numeric default null)
returns public.initiative_status language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_i public.initiatives;
  v_staff boolean;
  v_curator boolean;
  v_owner boolean;
  v_name text;
  v_payload jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found then raise exception 'initiative_not_found' using errcode = 'P0002'; end if;
  v_staff := private.is_admin() or private.is_staff_of(v_i.school_id);
  v_curator := private.can_curate_initiative(v_i.id);
  v_owner := coalesce(v_i.created_by = v_uid, false);
  if not (v_staff or v_owner) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status = v_i.status then return p_status; end if;
  if p_status = 'published' and not v_staff then raise exception 'approval_required' using errcode = '42501'; end if;
  if p_hours is not null and (p_hours < 0 or p_hours > 24) then raise exception 'invalid_hours' using errcode = '22023'; end if;

  if p_status = 'pending_approval' then                                  -- the organiser submits a proposal
    if not v_owner then raise exception 'forbidden' using errcode = '42501'; end if;
    if (select count(*) from public.initiatives o
        where o.created_by = v_uid and o.status = 'pending_approval' and o.id <> v_i.id) >= 2 then
      raise exception 'too_many_proposals' using errcode = 'P0001';
    end if;
  elsif p_status = 'published' then
    if v_i.status <> 'pending_approval' and not v_curator then          -- approving a proposal: any verified staff
      raise exception 'forbidden' using errcode = '42501';             -- publishing a draft: a curator
    end if;
    if v_i.off_campus and v_i.format <> 'online' and not v_i.adult_on_site then
      raise exception 'adult_on_site_required' using errcode = 'P0001';
    end if;
  elsif p_status = 'cancelled' then
    if not (v_curator or (v_owner and v_i.status in ('draft', 'pending_approval'))) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  elsif p_status = 'completed' then
    if not v_curator then raise exception 'forbidden' using errcode = '42501'; end if;
    if now() < v_i.ends_at then raise exception 'not_finished_yet' using errcode = 'P0001'; end if;
  end if;                                                                 -- 'draft': owner withdraws or staff returns

  if p_status = 'published' then
    select p.display_name into v_name from public.profiles p where p.id = v_uid;
  end if;
  update public.initiatives set
    status = p_status,
    approved_by = case when p_status = 'published' then v_uid else approved_by end,
    approved_at = case when p_status = 'published' then now() else approved_at end,
    curator_label = case when p_status = 'published' then left(v_name, 160) else curator_label end,
    hours_awarded = case when p_status = 'published' and p_hours is not null then p_hours else hours_awarded end
  where id = p_initiative_id;                                          -- transition checked by trigger

  v_payload := jsonb_build_object('initiative_id', v_i.id, 'title', v_i.title, 'starts_at', v_i.starts_at);
  if p_status = 'pending_approval' then                                  -- N-34
    if exists (select 1 from public.profiles p where p.id = v_i.preferred_curator_id and p.school_id = v_i.school_id
               and p.role in ('teacher', 'school_admin') and p.teacher_status = 'verified') then
      perform private.notify(v_i.preferred_curator_id, 'initiative.proposed', v_payload, '/teacher/initiatives?seg=pending');
    else
      perform private.notify(p.id, 'initiative.proposed', v_payload, '/teacher/initiatives?seg=pending')
      from public.profiles p where p.school_id = v_i.school_id and p.role = 'school_admin' and p.teacher_status = 'verified';
    end if;
  elsif p_status = 'published' then
    if v_i.visibility <> 'private' then                                  -- N-07 to verified students
      perform private.notify(p.id, 'initiative.new', v_payload, '/volunteer/' || v_i.id)
      from public.profiles p
      where p.school_id = v_i.school_id and p.role = 'student' and p.school_verified_at is not null
        and p.id is distinct from v_i.created_by;
    end if;
    if v_i.proposed_by_student then                                      -- N-09 (P3 gap: curator name for the copy)
      perform private.notify(v_i.created_by, 'initiative.approved', v_payload || jsonb_build_object('name', v_name),
        '/volunteer/' || v_i.id);
    end if;
  elsif p_status = 'cancelled' then                                      -- N-05, then every signup is cancelled
    perform private.notify(s.user_id, 'initiative.cancelled', v_payload || jsonb_build_object('reason', left(p_reason, 300)),
      '/volunteer/' || v_i.id)
    from public.initiative_signups s where s.initiative_id = v_i.id and s.status in ('registered', 'waitlisted');
    update public.initiative_signups s set status = 'cancelled', status_changed_at = now()   -- P3 gap (docs/01 §7.3)
    where s.initiative_id = v_i.id and s.status in ('registered', 'waitlisted');
  elsif p_status = 'draft' and v_i.status = 'pending_approval' and not v_owner then           -- N-10
    perform private.notify(v_i.created_by, 'initiative.returned', v_payload || jsonb_build_object('reason', left(p_reason, 300)),
      '/volunteer/' || v_i.id);
  end if;
  perform private.audit('initiative.status', 'initiatives', v_i.id::text, v_i.school_id,
    jsonb_build_object('from', v_i.status, 'to', p_status, 'reason', left(p_reason, 300)));
  return p_status;
end $$;
```

Confirmation and the hours RPCs (items 8–10; `confirm_attendance` gains the `capped` column, so it is dropped and recreated):

```sql
-- 8. Confirmation: curators only, after the end, no-shows + completed on a full list, 8 h per student per Almaty day
drop function public.confirm_attendance(uuid, uuid[], numeric);
create function public.confirm_attendance(p_initiative_id uuid, p_signup_ids uuid[] default null, p_hours numeric default null)
returns table (signup_id uuid, user_id uuid, hours numeric, certificate_code text, capped boolean)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_i public.initiatives;
  v_day date;
  v_hours numeric;
  v_booked numeric;
  v_capped boolean;
  v_cert public.certificates;
  v_count int := 0;
  v_no_show int := 0;
  r record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_i from public.initiatives where id = p_initiative_id for update;
  if not found then raise exception 'initiative_not_found' using errcode = 'P0002'; end if;
  if not private.can_curate_initiative(v_i.id) then raise exception 'forbidden' using errcode = '42501'; end if;   -- R8
  if v_i.status not in ('published', 'completed') then raise exception 'initiative_not_started' using errcode = 'P0001'; end if;
  if now() < v_i.ends_at then raise exception 'initiative_not_finished' using errcode = 'P0001'; end if;
  if p_hours is not null and (p_hours < 0 or p_hours > 24) then raise exception 'invalid_hours' using errcode = '22023'; end if;
  v_day := (v_i.starts_at at time zone 'Asia/Almaty')::date;

  for r in select s.* from public.initiative_signups s
           where s.initiative_id = p_initiative_id and s.status = 'attended' and s.confirmed_at is null
             and (p_signup_ids is null or s.id = any (p_signup_ids))
           order by s.attended_at
           for update loop
    v_hours := coalesce(p_hours, r.hours, v_i.hours_awarded);
    select coalesce(sum(h.hours), 0) into v_booked
    from public.hours_ledger h join public.initiatives oi on oi.id = h.initiative_id
    where h.user_id = r.user_id and h.kind = 'initiative' and (oi.starts_at at time zone 'Asia/Almaty')::date = v_day;
    v_capped := v_hours > greatest(8 - v_booked, 0);
    if v_capped then v_hours := greatest(8 - v_booked, 0); end if;
    update public.initiative_signups set confirmed_at = now(), confirmed_by = v_uid, hours = v_hours where id = r.id;
    if v_hours > 0 then
      insert into public.hours_ledger (user_id, school_id, initiative_id, signup_id, hours, kind, approved_by)
      values (r.user_id, v_i.school_id, v_i.id, r.id, v_hours, 'initiative', v_uid)
      on conflict (signup_id) do nothing;
    end if;
    v_cert := private.issue_certificate(
      case when v_hours > 0 then 'volunteer_hours'::public.certificate_kind else 'participation'::public.certificate_kind end,
      r.user_id, v_i.school_id, v_i.title, v_uid,
      p_initiative => v_i.id, p_signup => r.id, p_hours => v_hours, p_extra_partners => v_i.partner_ids);
    v_count := v_count + 1;
    signup_id := r.id; user_id := r.user_id; hours := v_hours; certificate_code := v_cert.code; capped := v_capped;
    return next;
  end loop;

  if p_signup_ids is null then                                            -- full list: no-shows, then completed
    update public.initiative_signups s set status = 'no_show', status_changed_at = now()
    where s.initiative_id = v_i.id and s.status = 'registered';
    get diagnostics v_no_show = row_count;
    update public.initiatives i set status = 'completed' where i.id = v_i.id and i.status = 'published';
  end if;
  perform private.audit('attendance.confirm', 'initiatives', v_i.id::text, v_i.school_id,
    jsonb_build_object('signup_ids', p_signup_ids, 'hours', p_hours, 'confirmed', v_count, 'no_show', v_no_show));
end $$;

-- 9. Per-row hours before confirmation (Must) -----------------------------------------------------------------------
create function public.set_signup_hours(p_signup_id uuid, p_hours numeric, p_reason text)
returns numeric language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_s public.initiative_signups; v_school uuid;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_s from public.initiative_signups where id = p_signup_id for update;
  if not found or not private.can_curate_initiative(v_s.initiative_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_s.confirmed_at is not null then raise exception 'signup_already_confirmed' using errcode = 'P0001'; end if;
  if p_hours is null or p_hours < 0 or p_hours > 24 then raise exception 'invalid_hours' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  update public.initiative_signups set hours = round(p_hours, 1) where id = p_signup_id;
  select i.school_id into v_school from public.initiatives i where i.id = v_s.initiative_id;
  perform private.audit('hours.set', 'initiative_signups', p_signup_id::text, v_school,
    jsonb_build_object('user_id', v_s.user_id, 'from', v_s.hours, 'to', round(p_hours, 1), 'reason', left(btrim(p_reason), 300)));
  return round(p_hours, 1);
end $$;

-- 10. Should: corrections after confirmation (school_admin, 7 days) and disputes (student, once per signup) ----------
create function public.adjust_hours(p_signup_id uuid, p_hours numeric, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_s public.initiative_signups;
  v_i public.initiatives;
  v_current numeric;
  v_delta numeric;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_s from public.initiative_signups where id = p_signup_id for update;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_i from public.initiatives where id = v_s.initiative_id;
  if not (private.is_admin() or private.is_school_admin_of(v_i.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_s.confirmed_at is null or v_s.confirmed_at < now() - interval '7 days' then
    raise exception 'forbidden' using errcode = '42501';                 -- unconfirmed rows use set_signup_hours
  end if;
  if p_hours is null or p_hours < 0 or p_hours > 24 then raise exception 'invalid_hours' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_note)), 0) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  select coalesce(sum(h.hours), 0) into v_current from public.hours_ledger h
  where h.user_id = v_s.user_id and h.initiative_id = v_s.initiative_id;   -- the confirmation row + earlier adjustments
  v_delta := round(p_hours, 1) - v_current;
  if v_delta <> 0 then
    insert into public.hours_ledger (user_id, school_id, initiative_id, signup_id, hours, kind, note, approved_by)
    values (v_s.user_id, v_i.school_id, v_i.id, null, v_delta, 'adjustment', left(btrim(p_note), 500), v_uid);
    update public.initiative_signups set hours = round(p_hours, 1) where id = p_signup_id;
  end if;
  perform private.audit('hours.adjust', 'initiative_signups', p_signup_id::text, v_i.school_id,
    jsonb_build_object('user_id', v_s.user_id, 'from', v_current, 'to', round(p_hours, 1), 'note', left(btrim(p_note), 300)));
end $$;

create function public.dispute_hours(p_signup_id uuid, p_message text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_s public.initiative_signups;
  v_i public.initiatives;
  v_curator uuid;
  v_payload jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_s from public.initiative_signups where id = p_signup_id for update;
  if not found or v_s.user_id is distinct from v_uid or v_s.confirmed_at is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_s.disputed_at is not null then raise exception 'already_reported' using errcode = 'P0001'; end if;
  if coalesce(char_length(btrim(p_message)), 0) < 3 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  update public.initiative_signups set disputed_at = now(), dispute_message = left(btrim(p_message), 300) where id = p_signup_id;
  select * into v_i from public.initiatives where id = v_s.initiative_id;
  v_payload := jsonb_build_object('initiative_id', v_i.id, 'signup_id', v_s.id, 'title', v_i.title);   -- no free text in payloads
  select p.id into v_curator from public.profiles p
  where p.id = coalesce(v_i.approved_by, v_i.created_by) and p.school_id = v_i.school_id
    and p.role in ('teacher', 'school_admin') and p.teacher_status = 'verified';
  if v_curator is not null then
    perform private.notify(v_curator, 'hours.dispute', v_payload, '/teacher/initiatives/' || v_i.id);
  else
    perform private.notify(p.id, 'hours.dispute', v_payload, '/teacher/initiatives/' || v_i.id)
    from public.profiles p where p.school_id = v_i.school_id and p.role = 'school_admin' and p.teacher_status = 'verified';
  end if;
end $$;
```

### 5.4 Δ3 SQL, part 3 (verbatim): change trigger, feed view, grants

```sql
-- 5. Date, time or place changed on a published initiative → N-04 to registered and waitlisted students ------------
create or replace function private.initiatives_after_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'published' and (new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at
      or new.location is distinct from old.location or new.online_url is distinct from old.online_url) then
    perform private.notify(s.user_id, 'initiative.changed',
      jsonb_build_object('initiative_id', new.id, 'title', new.title, 'starts_at', new.starts_at, 'old_starts_at', old.starts_at,
        'ends_at', new.ends_at, 'location', new.location, 'old_location', old.location,
        'changed', to_jsonb(array_remove(array[
          case when new.starts_at is distinct from old.starts_at then 'starts_at' end,
          case when new.ends_at is distinct from old.ends_at then 'ends_at' end,
          case when new.location is distinct from old.location then 'location' end,
          case when new.online_url is distinct from old.online_url then 'online_url' end], null))),
      '/volunteer/' || new.id)
    from public.initiative_signups s where s.initiative_id = new.id and s.status in ('registered', 'waitlisted');
  end if;
  return null;
end $$;
create trigger initiatives_after_change after update of starts_at, ends_at, location, online_url on public.initiatives
  for each row execute function private.initiatives_after_change();

-- 11. Reads ------------------------------------------------------------------------------------------------------------
drop view public.initiative_feed;
create view public.initiative_feed with (security_invoker = true) as
select i.id, i.school_id, i.title, i.summary, i.format, i.status, i.visibility, i.starts_at, i.ends_at, i.signup_deadline,
       i.location, i.capacity, i.registered_count, i.waitlist_count, i.hours_awarded, i.cover_path, i.tags,
       i.organizer_label, i.proposed_by_student,
       case when i.capacity is null then null else greatest(i.capacity - i.registered_count, 0) end as spots_left,
       (i.capacity is not null and i.registered_count >= i.capacity) as is_full,
       s.status as my_signup_status,
       i.category, i.organized_by_school, i.adult_on_site, i.curator_label,                                    -- Δ3
       i.category = any (coalesce((select p.interests from public.profiles p where p.id = (select auth.uid())), '{}'::text[]))
         as matches_interests,                                                                                 -- Δ3
       i.waitlist_enabled, i.grade_min, i.grade_max, i.off_campus,                                             -- P3 gap
       s.confirmed_at as my_confirmed_at,                                                                      -- P3 gap
       case when s.status = 'waitlisted' then private.waitlist_position(s.id) end as my_waitlist_position     -- P3 gap
from public.initiatives i
left join public.initiative_signups s on s.initiative_id = i.id and s.user_id = (select auth.uid());
grant select on public.initiative_feed to authenticated;

-- (showcase_initiatives / showcase_initiative per the §5.3 table, then private.issue_certificate per the same table)

-- Grants (§7.7): new and recreated functions start with no EXECUTE (0100 default privileges) ------------------------
grant execute on function private.can_curate_initiative(uuid) to anon, authenticated;        -- used inside RLS policies
grant execute on function private.waitlist_position(uuid) to authenticated;                  -- used inside initiative_feed
revoke execute on function public.confirm_attendance(uuid, uuid[], numeric) from public, anon;
revoke execute on function public.set_signup_hours(uuid, numeric, text) from public, anon;
revoke execute on function public.adjust_hours(uuid, numeric, text) from public, anon;
revoke execute on function public.dispute_hours(uuid, text) from public, anon;
grant execute on function public.confirm_attendance(uuid, uuid[], numeric), public.set_signup_hours(uuid, numeric, text),
  public.adjust_hours(uuid, numeric, text), public.dispute_hours(uuid, text) to authenticated, service_role;
revoke execute on function public.showcase_initiatives(timestamptz, timestamptz, public.initiative_format, boolean, uuid, text, int, int) from public;
grant execute on function public.showcase_initiatives(timestamptz, timestamptz, public.initiative_format, boolean, uuid, text, int, int)
  to anon, authenticated, service_role;
grant execute on function private.can_curate_initiative(uuid), private.initiatives_after_change() to service_role;
```

Order inside the file: part 1 → the §5.3 edits for `initiatives_before_write`, `profiles_after_update`, `promote_waitlist`, `grant_coordinator`, `revoke_coordinator` → `set_initiative_status` → `join_initiative`, `mark_attendance` → confirmation and hours RPCs → the change trigger → the feed view → the showcase RPCs → `issue_certificate` → grants. Test 001's guest allowlist stays at 9 functions, 10 if P6 already ran (`email_domain_allowed`): `showcase_initiatives` is re-granted and nothing new goes to `anon` in `public`.

### 5.5 P3 gap fills (docs/03 is silent; docs/01 or the copy deck requires them)

| # | Gap | Why | Where |
|---|---|---|---|
| G1 | cancelling an initiative cancels its registered and waitlisted signups | docs/01 §7.3, US-VOL-15 | `set_initiative_status` |
| G2 | notification payloads gain the values their copy needs: `position` (N-02), `name` (N-09), `hours` (N-08), `title` + `expires_at` (N-23) | docs/01 §11.11 templates | `join_initiative`, `set_initiative_status`, `issue_certificate`, `grant_coordinator` |
| G3 | `initiative_feed` adds `waitlist_enabled`, `grade_min`, `grade_max`, `off_campus`, `my_confirmed_at`, `my_waitlist_position` | `EventCard` states and «Место в очереди: {n}» after a reload; students cannot count other signups under RLS | the view + `grant execute` on `private.waitlist_position` |
| G4 | `initiative_signups.disputed_at`, `dispute_message` | `dispute_hours` must be once per signup; free text stays out of notification payloads | part 1, `dispute_hours` |
| G5 | `mark_attendance` returns `invalid_token` with no identity for anyone who is not a verified student of the initiative's school | US-VOL-11 («Код не подходит»), N9 (no schoolmate data from a scan; limited-mode accounts cannot become walk-ins) | `mark_attendance` |

List G1–G5 under "Decisions" in `PROGRESS.md`. `adjust_hours` takes the **corrected total** for the signup (0–24) and writes the difference as one `adjustment` row (adjustments carry `signup_id = null`, because `hours_ledger.signup_id` is unique); certificates keep their snapshot.

### 5.6 Seed (`supabase/seed.sql`)

1. Δ3 item 13: in the I3 block, `select pg_temp.act_as('10000000-0000-4000-a000-000000000003');` becomes `select pg_temp.act_as('10000000-0000-4000-a000-000000000002');   -- Δ3: zavuch created and approved I3, so only a curator marks and confirms`.
2. Directly after the I3 block (before «Teams and hackathon») add exactly:

```sql
-- P3 (Δ3) demo data: categories, interests as category keys, an initiative happening now (I6) and one that ended
-- yesterday with marks but no confirmation (I7), and fixed participant tokens so e2e tests can inject scans.
update public.initiatives set category = 'ecology'
where id in ('20000000-0000-4000-a000-000000000001', '20000000-0000-4000-a000-000000000003', '20000000-0000-4000-a000-000000000004');
update public.initiatives set category = 'education'
where id in ('20000000-0000-4000-a000-000000000002', '20000000-0000-4000-a000-000000000005');
update public.profiles set interests = array['ecology', 'science'] where id = '10000000-0000-4000-a000-000000000005';
insert into public.initiatives (id, school_id, created_by, title, summary, description, format, status, visibility, starts_at, ends_at,
                                location, capacity, hours_awarded, category, tags, approved_by, approved_at) values
  ('20000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
   'Помощь в школьной библиотеке', 'Расставляем новые книги по полкам', 'Разбираем коробки с книгами и подписываем полки. Возьми хорошее настроение.',
   'offline', 'published', 'school', now() - interval '30 minutes', now() + interval '2 hours', 'Школьная библиотека, 2 этаж',
   10, 2, 'education', array['книги'], '10000000-0000-4000-a000-000000000003', now() - interval '2 days'),
  ('20000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000003',
   'Уборка школьного двора', 'Осенний субботник у школы', 'Собираем листья и мусор. Перчатки и мешки дадим.',
   'offline', 'published', 'school', now() - interval '1 day 3 hours', now() - interval '1 day', 'Школьный двор',
   15, 3, 'ecology', array['экология'], '10000000-0000-4000-a000-000000000003', now() - interval '5 days');
insert into public.initiative_signups (initiative_id, user_id, status, registered_at) values
  ('20000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000005', 'registered', now() - interval '1 day'),
  ('20000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000015', 'registered', now() - interval '1 day'),
  ('20000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000016', 'registered', now() - interval '1 day'),
  ('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000005', 'registered', now() - interval '3 days'),
  ('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000015', 'registered', now() - interval '3 days'),
  ('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000018', 'registered', now() - interval '3 days');
insert into private.participant_tokens (user_id, token) values
  ('10000000-0000-4000-a000-000000000005', 'seedAruParticipant0001'),
  ('10000000-0000-4000-a000-000000000015', 'seedS1xParticipant0001'),
  ('10000000-0000-4000-a000-000000000016', 'seedS2xParticipant0001'),
  ('10000000-0000-4000-a000-000000000018', 'seedS4xParticipant0001'),
  ('10000000-0000-4000-a000-000000000006', 'seedTimParticipant0001');
select pg_temp.act_as('10000000-0000-4000-a000-000000000003');   -- the curator marks I7; s4 stays registered (no-show at confirmation)
select public.mark_attendance('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000005');
select public.mark_attendance('20000000-0000-4000-a000-000000000007', '10000000-0000-4000-a000-000000000015');
```

Do not confirm any new attendance for `aru` in the seed: tests 010 and 070 expect exactly one `volunteer_hours` certificate for her. I6 and I7 are relative to reset time, so run `pnpm db:reset` right before `pnpm test:e2e`. If P2 changed the seed, apply these edits on top of its version.

### 5.7 Server Actions, queries and browser calls

All actions follow docs/03 §3.6: `'use server'`, zod `safeParse` first, `requireViewer()` (or `requireRole`), one RPC or one column-granted write, `ActionResult<T>`, `dbError()` mapping, `after(flushTelegram)` when the RPC can notify (`flushTelegram` lives in `src/features/notifications/telegram-fanout.ts`; create it as a no-op `export async function flushTelegram() {}` if P1/P2 did not), `refresh()` after mutations. Direct `update`/`delete` calls end with `.select('id')`; zero rows means RLS refused → `{ ok: false, error: { key: 'errors.forbidden' } }`. Never send `user_id`, `school_id`, `created_by` or a status from the client.

| Action (file) | Input (zod, `schemas.ts`) | Calls | Returns · notable errors | Side effects |
|---|---|---|---|---|
| `joinInitiative` (`volunteer/actions.ts`) | `{ initiativeId: uuid, entry: 'feed'\|'detail'\|'home' }` | `rpc('join_initiative').single()` | `{ status, position }` · `only_verified_students` (UI opens the school sheet), `grade_out_of_range`, `initiative_full`, `signup_closed`, `initiative_not_open`, `rate_limited` | flush; `track('initiative_joined', { result, entry })` |
| `leaveInitiative` | `{ initiativeId }` | `rpc('leave_initiative').single()` | `{ promoted }` · `event_started`, `cannot_leave_after_attendance` | flush; `track('signup_cancelled', { by: 'student', hours_before_start_bucket })` |
| `saveInitiative` | `InitiativeInput & { id?: uuid, intent: 'draft'\|'publish'\|'submit' }` | insert or update `initiatives` (explicit columns) → for `publish`/`submit` only: `set_initiative_status(id, 'published'\|'pending_approval')` → on publish, `grant_coordinator(…)` per chosen coordinator | `{ id, status }`; on a failed status change keep the draft and return `{ ok: false, error, draftId }` · `adult_on_site_required` (field `adultOnSite`), `too_many_proposals`, `invalid_input` | flush; `track('initiative_published', { format, origin, capacity_bucket, visibility })` on publish |
| `decideProposal` | `{ initiativeId, decision: 'approve'\|'return', reason?: 3–300, hours?: 0–24 step 0.5, adultOnSite?: boolean, grantOrganizer: boolean }` (reason required for return) | approve: `update initiatives set adult_on_site` (when given) → `set_initiative_status(id, 'published', null, hours)` → optional `grant_coordinator(created_by, 'initiative', id, expires)`; return: `set_initiative_status(id, 'draft', reason)` | `{ status }` · `adult_on_site_required`, `invalid_transition` (someone decided first: show «Уже решено» toast and refresh) | flush; track `initiative_published` with `origin: 'student_proposal'` |
| `cancelInitiative` | `{ initiativeId, reason: 3–300 }` | `set_initiative_status(id, 'cancelled', reason)` | — · `forbidden` | flush; `track('signup_cancelled', { by: 'organiser' })` |
| `deleteDraft` | `{ initiativeId }` | `delete … where id and status = 'draft'` `.select('id')` | — | redirect to the list |
| `grantInitiativeCoordinator`, `revokeCoordinatorGrant` | `{ initiativeId, userId, expiresAt? }` / `{ grantId }` | `grant_coordinator(user, 'initiative', id, expires)` / `revoke_coordinator` | `target_must_be_verified_student`, `target_other_school`, `forbidden` | flush |
| `disputeHours` | `{ signupId, message: 3–300 }` | `dispute_hours` | `already_reported`, `forbidden` | flush |
| `rotateParticipantToken` (`volunteer/actions.ts`) | — | `rotate_participant_token` | `rate_limited` | refresh |
| `confirmAttendance` (`attendance/actions.ts`) | `{ initiativeId }` | `rpc('confirm_attendance', { p_initiative_id, p_signup_ids: null, p_hours: null })` | `{ issued, capped }` · `initiative_not_finished`, `forbidden` | flush; `track('participants_confirmed', …)` + one `track('certificate_issued', { kind })` per row |
| `setSignupHours` | `{ signupId, hours: 0–24 step 0.5, reason: 3–300 }` | `set_signup_hours` | `{ hours }` · `signup_already_confirmed`, `invalid_hours`, `reason_required` | — |
| `adjustHours` | `{ signupId, hours, note: 3–300 }` | `adjust_hours` | `forbidden` | — |
| `raiseCapacity` | `{ initiativeId }` | read `capacity`; `update({ capacity: n + 1 }).eq('id', id).eq('capacity', n).select('id')`, one retry | `{ capacity }` | — |
| `markNotificationsRead` (`notifications/actions.ts`) | `{ ids?: uuid[] (≤ 100) }` (none = all) | `update notifications set read_at = now() where read_at is null [and id in ids]` | — | — |

`InitiativeInput` (shared by the builder and the proposal form; limits mirror the DB, docs/03 §3.7): `title` 3–120 (trimmed); `description` 10–5000; `category` ∈ `src/config/categories.ts`; `format` ∈ offline/online/hybrid; `date` (YYYY-MM-DD) + `startTime` (HH:MM) → `starts_at` in Asia/Almaty, at least 15 minutes in the future for new rows; `durationHours` 0.5–12 step 0.5 → `ends_at = starts_at + duration` and, for staff, `hours_awarded = durationHours`; `location` required unless `format = 'online'` (≤ 200); `onlineUrl` required for online and hybrid, `^https://`; `offCampus` (hidden for online); `adultOnSite` (staff); `capacity` null or 1–5000 and never below the current `registered_count` on edit; `waitlistEnabled` (hidden when unlimited); `gradeMin`/`gradeMax` 5–11 with min ≤ max; `visibility` school/public (staff; students always `school`); `partnerId` (staff, active partners); `preferredCuratorId` (students: verified teachers of the school); `coordinatorIds` ≤ 3 (staff: verified students of the school); `organizedBySchool` (school_admin/admin only). `summary` is derived: the description cut at a word boundary to ≤ 280 characters.

**Queries** (`queries.ts`, `import 'server-only'`, explicit columns, the server client):
- `volunteer/queries.ts`: `getFeed(filters, viewer)` and `getMine(viewer)` on `initiative_feed`; `getInitiativeDetail(id)` (base row + my feed row + my signup + certificate code by `signup_id` + active partners); `getMyProposals()`; `getReturnReason(id)` (my latest `initiative.returned` notification for that id); `getHomeLists()` («Ближайшее» ≤ 3, «Для тебя» ≤ 3, this week's strip); `getTeacherInitiatives(viewer)` (curated by me; all of the school for a school_admin; split into mine / pending / past); `getSchoolStudents()` (staff and grant holders: verified students of the school for coordinator and walk-in pickers).
- `attendance/queries.ts`: `getAttendanceBoard(id, viewer)`: initiative header, signups embedded with `profiles!initiative_signups_user_id_fkey(display_name, grade, avatar_preset)` (confirm the FK name in the generated types; three FKs point at `profiles`), legal names from `profile_private` (`first_name, last_name`) only when `viewer.isStaff`, live initiative grants with grantee names, `canCurate` (= `private.can_curate_initiative` semantics: creator/approver while verified staff, school_admin, admin).
- `profile/queries.ts`: `getHoursSummary()` and `getHoursHistory()` (own attended signups embedded with `initiatives(title, starts_at, curator_label, organizer_label, hours_awarded)`, own `hours_ledger` rows, own certificates for fallback titles); `getLiveScanTargets(viewer)` (initiatives covered by `viewer.liveGrants` of scope initiative/school whose window `starts_at − 1 h … ends_at + 6 h` contains now).
- `certificates/queries.ts`: `getMyCertificates()` (`id, code, kind, title, issued_at, hours, status`).
- `notifications/queries.ts`: `getNotifications(limit 50)` (`id, kind, payload, link, read_at, created_at`).

**Browser calls** (client components, `createClient()` from `src/lib/supabase/client.ts`, docs/03 §1.2): `mark_attendance` for scans, ticks, unticks, walk-ins and «Отметить всех» (sequential), followed by `trackClientEvent('attendance_marked', { method, actor })` on `marked` (add `attendance_marked` to P1's `CLIENT_EVENTS`); the bell's unread count. Server-side events 7–9, 11 and 18 use `track()`; check that P1's `EVENTS` schemas match the properties used here; buckets: counts `0 · 1-5 · 6-20 · 21-50 · 51+`, hours `0 · 1-10 · 11-50 · 51+`, lag `<24 · 24-72 · 72+`, hours before start `<2 · 2-24 · 24+`.

### 5.8 Pure modules (unit-tested)

- `src/lib/almaty.ts` (new, pure, no `server-only`, so client code may import it; rendered dates keep using P1's `src/lib/dates.ts` formatters): `ALMATY_OFFSET_MIN = 300`, `almatyDayStart(d)`, `almatyWeekRange(d)` (Monday 00:00 → next Monday 00:00), `almatyMonthRange(d)`, `schoolYearStart(d)` (1 September 00:00 Almaty).
- `src/features/volunteer/feed-filters.ts` (isomorphic): `parseFeedFilters(searchParams)`, `serializeFeedFilters()`, `sanitizeSearch(q)` (strip `%_,()*\:.`, collapse spaces, ≤ 60 characters); `src/features/volunteer/feed-query.ts` (`server-only`): `applyFeedFilters(query, filters, now)` (PostgREST filters on `initiative_feed`: `status = published`, `ends_at ≥ now` for «Все»; places `free` → `or(capacity.is.null,spots_left.gt.0)`, `10` → `or(capacity.is.null,spots_left.gte.10)`; organiser `school` → `organized_by_school`, `students` → `proposed_by_student`, `teachers` → neither; search → `or(title.ilike.%q%,summary.ilike.%q%)`).
- `src/features/volunteer/join-state.ts`: `deriveJoinState({ initiative, mine, viewer, now })` → `open | waitlist | full | unconfirmed | registered | waitlisted | pending | confirmed | cancelled | ineligible | past | closed | ownPending | ownDraft` (precedence in that list read right to left: own proposal, cancelled, confirmed, pending, my registration, past, unconfirmed, ineligible, closed, full/waitlist, open) and `toEventCardViewer()` for docs/02 §5.7.1.
- `src/features/volunteer/overlap.ts` (`findOverlap`), `src/features/volunteer/ics.ts` (`buildIcs`, no personal data), `src/features/volunteer/organiser-line.ts` (school name · «Предложил ученик · куратор {curator_label}» · `organizer_label`).
- `src/features/attendance/feedback.ts`: `attendanceFeedback(rowOrError)` → `{ tone, key, values }` for `marked`, `already_marked`, `already_confirmed`, `not_registered`, `invalid_token`, local `wrong_code`, and errors `cannot_mark_self`, `too_early`, `qr_window_closed`, `attendance_window_closed`, `initiative_not_active`, `forbidden`, `rate_limited`.
- `src/features/profile/hours.ts` (`summarizeHours`). Extend P2's `pickHomePill` in `src/features/profile/home-pill.ts` (docs/01 §4.2.1 order) by widening its input: P3 adds rule 3 (`eventSoon`: a registration with `starts_at − 3 h ≤ now < ends_at`) and refines rule 1 for initiative/school grants (condition: `getLiveScanTargets()` is non-empty; link `/scan?initiative=<id>` for one target, else `/scan`); campaign grants keep P2's condition until P6, P4 inserts rules 5–6, P6 rule 2.
- `src/features/notifications/kinds.ts`: `renderNotification(kind, payload, t, format)` → `{ art, title, body }` (art per docs/02 §4.6; fallback copy for unknown kinds; `initiative.changed` builds `{change}` from `payload.changed`).
- `src/components/qr/parse-scan-payload.ts` (docs/03 §17.5): participant `^qadam:p:[A-Za-z0-9_-]{22}$` first, then coupon through `parseCouponCode` from `src/features/launch/parse-code.ts` (create that file verbatim from docs/04 §5.3 if P6 has not), then `isRegistrationQr`, else `null`.

## 6. Screens, routes and components

Every route renders inside the caller's shell, sends `noindex` (P1 default) and has `loading.tsx` skeletons with final shapes and an `error.tsx` with `StatusScreen kind="error"`. Every `/teacher/*` page calls P2's `staffGate(viewer)`; wrong roles and pending teachers get P2's `NoAccessScreen`. Grades render through `formatGrade()`. Offline: P1's `OfflineBanner`; actions show the toast `ui.offlineAction`. Lists use `data-testid` + `data-id` (docs/03 §3.9).

**`/volunteer`** · `src/app/(app)/(student)/volunteer/page.tsx` (server) + `src/features/volunteer/components/feed-controls.tsx` (client) · docs/02 §7.6.
- Data: `getFeed(parseFeedFilters(await searchParams))`; school names for «Организатор: школа». Server formats every date and passes strings to `EventCard`.
- Header (root): soft `IconButton` «+» «Предложить акцию» → `/volunteer/new` (limited mode: opens the school sheet), search icon → `/search` (P5), bell, language. `SegmentedControl` «Все · Мои» (`?seg=mine`). `FilterBar` chips: Фильтры (n) · Эта неделя · Офлайн · Онлайн · Есть места; `SearchField` «Найти акцию» (`?q=`, debounced 250 ms). `FilterSheet` per P3-S1 with «Показать {n}» (count query with `head: true`).
- «Все»: groups «Сегодня» / «Эта неделя» / «Позже»; `EventCard variant="feed"`; 30 per page with «Показать ещё» (`?n=`), then «Это всё на сегодня». «Мои»: «Мои предложения» (own drafts and pending), «Скоро» (registered and waitlisted upcoming, plus organiser-cancelled future ones with «Отменена»), «Ждут подтверждения», «Прошли».
- States: empty → docs/02 §7.33 row 1 (art `megaphone`, ink «Предложить акцию»); «Мои» empty → row 2 (`sneaker`); filtered empty → row 3; limited mode → P2's `ConfirmSchoolCard` above the list and every card in `unconfirmed`.
- Desktop: 280 filter column, 2 card columns (3 at ≥ 1440).
- Test ids: `volunteer-feed`, `volunteer-search`, `volunteer-filter-trigger`, `volunteer-chip-week|offline|online|spots`, `volunteer-segment-mine`, `initiative-card`, `volunteer-propose`.

**`EventCard`** · `src/components/volunteer/event-card.tsx` (client) · docs/02 §5.7.1 exactly: category art tile (§4.8), date overline, title link, `Tag`s format and «+{n} ч», places («{taken} из {capacity} мест» or «Осталось {n} места» at ≤ 3), organiser line, right-side action by `viewer` state; `none` + full + waitlist off → «Мест нет». Join is optimistic through `JoinButton` (`useOptimistic` + `joinInitiative`): spinner ≤ 300 ms, then the pill; toast with «Отменить» (6 s, calls `leaveInitiative`); rollback + error toast on failure; server `waitlisted` after an optimistic `registered` → toast `volunteer.raceWaitlisted`. First successful join ever on this device → `CelebrationScreen` art `sneaker` once (`localStorage['qadam:celebrated:first_join']`). Test ids `volunteer-join-button`, `volunteer-status-pill`.

**`/volunteer/[id]`** · `src/app/(app)/(student)/volunteer/[id]/page.tsx` (server) + `join-panel.tsx` (client) · docs/02 §7.7.
- Data: `getInitiativeDetail(id)`; invisible → `notFound()`. `deriveJoinState` picks the words block of the docs/02 §7.7 table (open · unconfirmed · full + waitlist · registered (ink «Мой QR на событие» → `/me/qr`, ghost «Отменить запись» with `ConfirmSheet`) · waitlisted · attended unconfirmed · confirmed (soft «Открыть грамоту» → `/me/certificates`) · cancelled (`Notice` danger + reason from my `initiative.cancelled` notification when present) · grade-limited · past · closed («Запись закрыта») · own pending · own draft/returned (reason + «Исправить и отправить снова», ghost «Удалить черновик»)).
- Facts: place with «Скопировать адрес»; online link only for registered participants and staff; places `Ring` 60; curator line («Куратор: {name}» = `curator_label ?? organizer_label`, or «Организатор: {school}»); «О деле» = description; grade limits. «···» `Menu`: «Добавить в календарь» (`.ics`), «Поделиться ссылкой» (`navigator.share` or copy `/volunteer/[id]`); leave a slot for P4/P5's «Пожаловаться».
- Overlap: before joining, `findOverlap` with my upcoming registrations → `ConfirmSheet` `volunteer.overlap` + «Всё равно записаться».
- Desktop: `DetailLayout` (hero card art 212, main 720, sticky aside 360 with pills, the ink button, `Ring` 76, hours).
- Test ids: `initiative-detail`, `volunteer-join-button`, `volunteer-waitlist-button`, `volunteer-cancel-button`, `volunteer-cancel-confirm`, `volunteer-leave-queue`, `volunteer-wait-position`, `volunteer-qr-button`, `volunteer-grade-limit`, `volunteer-overlap-sheet`, `volunteer-certificate-link`.

**`/volunteer/new`** (+ `?edit=<id>`) · `src/app/(app)/(student)/volunteer/new/page.tsx` + `src/features/volunteer/components/initiative-form.tsx` (client, `useActionState`) · docs/02 §7.19 student variant: «ты», no coordinators, partner or visibility; «Длительность, ч» instead of «Часов за участие»; «Куратор (необязательно)» (`SelectField` of verified teachers); `Notice` info «Учитель школы проверит акцию и станет куратором.»; ink «Отправить учителю», ghost «Сохранить черновик»; X with a discard sheet. Success → `MomentLayout` art `hourglass` «Акция у учителя на согласовании.». Limited mode → school sheet instead of the form. Test ids `initiative-form`, `initiative-form-<field>`, `initiative-form-submit`, `initiative-form-draft`, `proposal-sent`.

**`/teacher/initiatives`** · `src/app/(app)/(teacher)/teacher/initiatives/page.tsx` · docs/02 §7.34: segments «Волонтёрство · Хакатоны» (→ `/teacher/hackathons`, P4); inline ink `md` «Создать акцию»; sections «Мои акции» (`StatusPill` per docs/02 §8.6, «28 / 30», badge «Подтвердить список» when ended with unconfirmed attended rows), «Ждут одобрения» (`?seg=pending` scrolls here; rows with soft «Одобрить» and ghost «Вернуть с комментарием»), «Прошедшие» (with «Повторить» → `new?from=<id>`). Approve `Sheet`: art `megaphone`, body, «Часов за участие» `Stepper` (default = duration), «Взрослый будет на месте» `Checkbox` (only when off campus and not online; required), `Toggle` «Дать организатору статус координатора», ink «Одобрить». Return `Sheet`: reason `ChipGroup` + `TextArea`, ink «Вернуть с комментарием». Empty: docs/02 §7.33 row 10. Test ids `teacher-initiatives-mine|pending|past`, `proposal-approve`, `proposal-return`, `approve-sheet`, `approve-adult`, `approve-grant-toggle`, `approve-confirm`, `return-sheet`.

**`/teacher/initiatives/new`** (+ `?from=<id>`) · the shared `InitiativeForm` in staff mode (docs/02 §7.19): all fields, «Где видно», «Координаторы» (≤ 3), «Партнёр», «Организатор: школа» (school_admin/admin only), live `EventCard variant="preview"` («Так увидят ученики»), ink «Опубликовать», ghost «Сохранить черновик». Desktop: 640 form + sticky 360 preview.

**`/teacher/initiatives/[id]`** (+ `?mode=edit`, `?seg=list|queue|scan`) · server page + `src/features/attendance/components/attendance-board.tsx` (client) · docs/02 §7.20.
- Header: title · date, `StatusPill`, «Записались {n} · Отмечено {m}» (`Ring`). «···» for curators: «Изменить» (`?mode=edit`, form prefilled; the change notice when time/place change and participants exist), «Повторить», «Назначить координатора» (sheet: student picker, «До» default = end of the day after `ends_at`; current grants with «Отозвать»), «Отменить акцию» (sheet with required reason), «Удалить черновик» (drafts).
- Curator or school_admin: segments «Список» (search, `AttendanceRow`s, «Добавить без записи», «Отметить всех» with `ConfirmSheet`), «Очередь» (waitlisted, read-only, with a note that promotion stops 2 h before the start), «Сканер» (inline `ScannerView mode="attendance"` 1:1, counter «Отмечено {n} из {total}», last 5 results). `ActionBar` by time: before `ends_at` ink «Отметить участников» (phone: opens «Сканер»; desktop: focuses search); from `ends_at` ink «Подтвердить список ({n})» → `ConfirmSheet` art `clipboard` with the docs/02 §7.20 copy (+ «Часы изменены: {n}» when per-row hours exist) → «Подтвердить и выдать грамоты» → `Notice` success. After confirmation: read-only, «Грамоты выданы: {n}»; the school_admin keeps «Изменить часы» for 7 days (`adjustHours`); rows with a dispute show the student's message to curators.
- Not a curator (verified staff of the school): header + counts + `Notice` «Вы не куратор этой акции…»; no rows, no scanner. Pending/rejected teachers are handled by P2's guard.
- Unmarked state before the window: ticks disabled with `errors.too_early` copy as helper.
- Empty (no signups): docs/02 §7.33 row 12 with «Скопировать ссылку».
- Desktop: wide list; ≥ 1200 the «Сканер» segment shows «Сканирование — с телефона.» instead of the camera (P5 moves the desktop list into P2's `DataTable`).
- Test ids: `attendance-board`, `attendance-segment-list|queue|scan`, `attendance-search`, `attendance-row` (+ `data-id` signup id), `attendance-toggle`, `attendance-row-menu`, `attendance-hours-sheet`, `attendance-walkin`, `attendance-add-capacity`, `attendance-mark-all`, `attendance-counter`, `attendance-scanner`, `attendance-last-results`, `attendance-confirm`, `attendance-confirm-sheet`, `attendance-confirm-submit`, `attendance-confirmed-notice`, `attendance-not-curator`, `coordinator-sheet`, `cancel-sheet`.

**`AttendanceRow`** · `src/components/volunteer/attendance-row.tsx` (client) · docs/02 §5.7.17: `Avatar` 40, name (legal name «{first} {last}» for staff, `display_name` for coordinators) + «{grade} класс», toggle `Chip` «Отметить» / «✓ Отмечено» (optimistic, rollback toast) with the scan time, «···» «Изменить часы» (curators, before confirmation; school_admin after, ≤ 7 days) and «Убрать отметку»; hours shown when they differ from `hours_awarded`.

**`/scan`** · `src/app/(app)/scan/page.tsx` (`FocusedShell`, X → Home).
- `?initiative=<id>`: allowed when `viewer.liveGrants` holds an initiative grant for it or a school grant for its school and the initiative is readable; renders `AttendanceBoard` in coordinator mode (scanner segment first; list and queue; no confirm, no hours, no capacity raise; walk-ins only while places remain). Outside the marking window the board stays read-only with the `errors.too_early` or `errors.attendance_window_closed` copy and no camera. Without a covering grant: the no-permission state before any camera (docs/02 §7.26: art `lock`, «Сканер только для координаторов», body, ink «На главную»; `scan-no-grant`).
- No parameters, in this order (§0 item 7): (1) a live campaign-scope grant, or `admin` while any campaign has status `live` (in test or live mode) → P6's coupon mode (once P6 exists), whose secondary link reaches the attendance picker when the viewer also has attendance targets today (one target → `/scan?initiative=<id>`; several → `ScanTargetPicker` in a `Sheet`); if P6 already ran, add that link to its screen, labelled `attendance.mark` («Отметить участников», docs/01 §11.6), and change nothing else there; (2) otherwise, when `getLiveScanTargets()` is non-empty → one target: `redirect('/scan?initiative=<id>')`; several: the picker «Выбери акцию» (`ScanTargetPicker`, `src/features/attendance/components/scan-target-picker.tsx`, `ListRow`s, `scan-target-picker`, so it never collides with P6's campaign `scan-picker`); (3) otherwise the no-permission state above. `?c=` is P6's.
- Teachers who open `/scan` see the no-permission state (they scan inside `/teacher/initiatives/[id]`).

**`ScannerView` + `useQrScanner`** · `src/components/qr/scanner-view.tsx`, `use-qr-scanner.ts` (client) · docs/03 §17.3–§17.4, docs/02 §5.7.9: props `mode: 'coupon' | 'attendance'`, `title`, `onDecode`, `paused`, `counters?`, plus a `labels` object (strings come from the caller: attendance uses `scan.*`/`attendance.*`, coupon mode P6's `launch.scan.*`). Engine: native `BarcodeDetector` when it lists `qr_code`, else the lazily imported `barcode-detector/ponyfill` with `prepareZXingModule({ overrides: { locateFile } })` pointing at `/vendor/zxing/${ZXING_WASM_VERSION}/` (verified API); `getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })`; `<video playsInline muted autoPlay>`; decode every 120 ms; drop the same text for 4 s; torch only when the track reports it; stop all tracks on unmount; no hash changes. States: explainer before the first start (art `pegboard`, `scan-explainer`), denied (per-OS steps), no camera («Отметь участников по списку»), busy, starting, checking (> 300 ms), offline pause overlay (`scan-offline`), iOS standalone `Notice`. Attendance layout: inline square viewfinder, results reported to the caller (toasts + rows), `navigator.vibrate?.(30)` on `marked`. Leave the coupon layout to P6 (if P6 built it, do not touch it). E2E hook: when `process.env.NEXT_PUBLIC_E2E === '1'`, `window.__qadamScan = (text) => handleDecode(text)` works even without a camera.
- `scripts/copy-zxing-wasm.mjs` + `"postinstall"` (docs/03 §2.6, §3.4): P1 created both, looking only in the root `node_modules/zxing-wasm`, which works now that `zxing-wasm@3.1.9` is a direct dependency (§0). Keep that lookup and add a fallback for when it fails: resolve `zxing-wasm` **from `barcode-detector`'s own location** (`zxing-wasm` does not export `./package.json`: resolve the entry with `createRequire` and walk up to the package root). Copy `dist/reader/zxing_reader.wasm` to `public/vendor/zxing/<zxing-wasm version>/`, print the copied path, and still exit 0 when the package is not installed; `public/vendor/` stays git-ignored. After `pnpm install`, confirm that `public/vendor/zxing/3.1.9/zxing_reader.wasm` exists and that the ponyfill's `ZXING_WASM_VERSION` is `3.1.9` (the folder `locateFile` requests); Playwright Z1 (§9.4) and manual QA step 4 (§9.5) check it. P6 only reuses this script.

**`/me/qr`** · `src/app/(app)/me/qr/page.tsx` (server; students only, others → `/me`) · docs/02 §7.8: `FocusedShell` + `MomentLayout`; `get_my_participant_token()` → `renderQrSvg(payload)` (`src/lib/qr.ts`, docs/03 §17.2, `import 'server-only'`) → ``QRCard size={240} svg={svg} holder={`${displayName} · ${formatGrade(grade, locale)}`}``; lines «Покажи QR организатору на входе.», today's event chip, «Сделай экран ярче — QR считается быстрее.»; ghost «Обновить код» → `ConfirmSheet` «Обновить QR-код?» / «Старый код перестанет работать.» → `rotateParticipantToken`. Client `QrOfflineCache` writes `localStorage['qadam:qr:v1'] = { payload, display_name, qr_svg, saved_at }` after every render. Desktop: the same column on violet + «Открой эту страницу на телефоне». Headers `no-referrer` + `no-store` come from P1 (`/me/:path*`). Test ids `participant-qr`, `participant-qr-holder`, `participant-qr-rotate`.

**`QRCard`** · `src/components/qr/qr-card.tsx` · docs/02 §5.7.7 (states `active`, `used`, `offlineCached`, `loading`; renders only the trusted server SVG; alt «QR-код участника»).

**`public/offline.html`** (extend P1's static page, docs/02 §7.33, docs/03 §11.4): P1's `offline-show-qr` button already expands `offline-card` from `qadam:qr:v1` (SVG injected only when it starts with `<svg`, everything else via `textContent`); add that, when `location.pathname === '/me/qr'` and the key exists, the card opens immediately with «Мой QR участника», the stored `display_name` and «Показан сохранённый код» (RU/KK/EN inline, picked like the rest of the page).

**`/notifications`** · `src/app/(app)/notifications/page.tsx` (server) + `mark-seen.tsx` (client) · docs/02 §7.30: «Уведомления», segments «Все · Непрочитанные» (`?seg=unread`), groups «Сегодня / Вчера / Раньше» (Almaty), `NotificationItem` rows (`src/components/notifications/notification-item.tsx`, docs/02 §5.7.12) rendered through `kinds.ts`; on mount `markNotificationsRead(ids of unread rows shown)`; ghost «Отметить все прочитанными»; a tap navigates to `link` and fires `trackClientEvent('notification_opened', { channel: 'in_app', type: kind })`; empty: docs/02 §7.33 row 8. The Telegram `PromoCard` waits for P7. Test ids `notifications-list`, `notification-item`, `notifications-mark-all`, `notifications-segment-unread`.

**`NotificationBell`** · `src/components/shell/notification-bell.tsx` (client), mounted in `AppHeader` (root variant) and the `Rail` footer for every signed-in role: unread count via `select('id', { count: 'exact', head: true }).is('read_at', null)` with `usePolling(…, 30_000, { pauseWhenHidden: true })`, plus refresh on focus and on `usePathname()` change; 8 px dot, `aria-label` `ui.notificationsNew` when unread; links to `/notifications` (the desktop popover of docs/02 §7.30 is a should). Test ids `notification-bell`, `notification-bell-dot`.

**`/home`** (extend) · docs/02 §7.5: `pickHomePill` (rule 1 → `home.cta.scanner`, title `home.pill.scannerTitle`, art `pegboard`, link `/scan?initiative=<id>` or `/scan`; rule 3 → `home.cta.qr`, title «Скоро: {title}», category art, `/me/qr`; rule 7 → `home.cta.find`; keep P2's `ConfirmSchoolCard` and `FinishProfileCard`); `ActivityStrip` «На этой неделе: {n}» (days with my registrations and attendances, Mon–Sun Almaty); `SummaryCard` (school-year confirmed hours, pending lilac segment, Акции · Работы · Грамоты; no goal); «Ближайшее» compact `EventCard`s + «Все ›» → `/volunteer?seg=mine`; «Для тебя». Test ids `home-pill`, `home-hours-card`, `home-soon`, `home-for-you`.

**`/me`** (extend) · docs/02 §7.14: `Tag` «Координатор» while a grant is live; `SummaryCard`; «Часы волонтёрства» (last 5 rows + «Все ›» → `?hours=all`; row art `stopwatch` 28, date, title, «+{n} ч», «Подтверждено» or the pending pill, curator; menu «Сообщить об ошибке» on confirmed rows → dispute `Sheet` (`TextArea` ≤ 300, ink «Отправить»), then «Сообщение отправлено»); «Грамоты · {n}» row → `/me/certificates`; «Сканер» row while a grant is live. Test ids `me-hours-list`, `hours-row`, `hours-report-error`, `dispute-sheet`, `me-certificates-row`, `me-scanner-row`.

**`/me/certificates`** · `src/app/(app)/me/certificates/page.tsx` (server, pushed): «Грамоты»; `ListRow`s with kind art 28 (`medal-check`, `medal-heart`, `medal-star`, `trophy`, `rosette` per docs/02 §4.6), title, «{kind label} · {date}», the code in `tabular-nums tracking-code`; `StatusPill` «Отозван» for revoked; empty: row 7 (art `rosette`, ink «Найти акцию»); first visit with ≥ 1 certificate → `CelebrationScreen` art `rosette` «Твоя первая грамота!» once per device. Test ids `certificates-list`, `certificate-row`.

**`CelebrationScreen`** · `src/components/ui/celebration-screen.tsx` (client) · docs/02 §5.4.14. **`FilterBar` / `FilterSheet`** · `src/components/ui/filter-bar.tsx`, `filter-sheet.tsx` · docs/02 §5.7.13–§5.7.14.

## 7. Copy (i18n)

Add RU first, then EN and KK; list every new KK string in `messages/kk.review.md`. Never hard-code UI text (P1's boundary test rejects Cyrillic literals in `src/**/*.tsx`); dates come from P1's server formatters. Keys a component builds dynamically go into `scripts/i18n-dynamic.json` or stay literal. Client components only receive the namespaces listed in `src/i18n/client-namespaces.ts`: P3's client components (`feed-controls`, `EventCard`/`JoinButton`, `join-panel`, `InitiativeForm`, the approve and return sheets, `AttendanceBoard`, `AttendanceRow`, the dispute sheet, `mark-seen`, the celebrations) use `volunteer`, `teacher`, `attendance`, `scan`, `home`, `notifications` and `certificates`; append each one the file does not list yet in the commit that adds the first client component using it (or pass the strings from the server component).

**Keys taken from the docs (use the key names and RU/KK/EN cells exactly):**
- docs/01 §11.6: every `volunteer.*`, `teacher.initiatives.*`, `attendance.*` and `scan.*` key of the table.
- docs/01 §11.5: `home.cta.*`, `home.soon`, `home.forYou`, `home.hours.title|pending|empty|reportError`, `home.certificates`, `home.scanner`.
- docs/01 §11.11: `notifications.<kind>.body` for the kinds P1–P3 write: `signup.*`, `initiative.*`, `certificate.issued`, plus P2's `coordinator.granted`, `membership.verified`, `consent.recorded`, `teacher.verification_requested`, `teacher.verified`, `teacher.status_changed`, `role.changed` (the last two have no docs row: new strings below), and `coupon.issued` (N-21, §0 item 11). Keep P2's keys if it added them; register them all in `kinds.ts`, art per docs/02 §4.6 (`coupon.issued` → `gift`, `teacher.verified` → `medal-check`; the map has no row for `teacher.status_changed` and `role.changed`: use `lock` and `clipboard`). P4 (team, hackathon, `work.submitted`) and P5 (`work.*` reviews, `report.*`) register their own kinds; until then such rows (the seed holds a few) render with the fallback title. Keep the kind → key map in `kinds.ts` as string literals so `pnpm i18n:check` sees every key.
- docs/01 §11.12: `volunteer.empty`, `notifications.empty`, `errors.offline`, `errors.load`, `errors.generic`, `common.retry`.
- docs/02 tables → keys: §7.5 → `home.pill.*`, `home.week`, `home.hoursCard.*`; §7.6 → `volunteer.feed.*` (segments, chips, sheet labels, groups, places text, organiser line); §7.7 → `volunteer.detail.*`; §7.8 → `volunteer.qr.*` (`title`, `showOrganizer`, `brightness`, `savedOnPhone`, `renew`, `renewConfirm*`, `openOnPhone`); §7.15 → `certificates.title`, `certificates.kind.<kind>`; §7.19 → `volunteer.form.*` (shared labels) and `teacher.initiatives.form.*` (staff-only); §7.20 → `attendance.board.*`; §7.26 → `scan.coordOnly*`, `scan.pick`, `scan.camera.*` (generic lines); §7.30 → `notifications.page.*` and the short titles; §7.33 rows 1–3, 7, 8, 10, 12 → `<namespace>.empty*`; §8.6 → `volunteer.status.<signup_status>`, `volunteer.initiativeStatus.<initiative_status>`, `certificates.status.<status>`.

**New strings (not in the docs).** P1 already wrote copy for every docs/03 §8.13 key, Δ rows included; keep P1's text for the seven `errors.*` rows below when it exists and use these only for missing keys.

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `errors.grade_out_of_range` | Эта акция для других классов. | Бұл акция басқа сыныптарға арналған. | This action is for other grades. |
| `errors.too_many_proposals` | У тебя уже 2 акции ждут одобрения. Дождись решения учителя. | Сенің 2 акцияң мақұлдауды күтіп тұр. Мұғалімнің шешімін күт. | You already have 2 actions waiting for approval. Wait for a teacher's decision. |
| `errors.cannot_mark_self` | Себя отметить нельзя — попроси другого организатора. | Өзіңді белгілей алмайсың — басқа ұйымдастырушыдан сұра. | You can't mark yourself — ask another organiser. |
| `errors.initiative_not_finished` | Подтвердить список можно после окончания акции. | Тізімді акция аяқталғаннан кейін растауға болады. | You can confirm the list after the action ends. |
| `errors.already_reported` | Сообщение об ошибке уже отправлено. | Қате туралы хабар жіберілген. | You've already reported this. |
| `errors.adult_on_site_required` | Отметьте «Взрослый будет на месте» — акция проходит вне школы. | «Орында ересек адам болады» деп белгілеңіз — акция мектептен тыс өтеді. | Tick “An adult will be on site” — this action is off campus. |
| `errors.signup_already_confirmed` | Список уже подтверждён — часы меняет завуч. | Тізім расталған — сағатты оқу ісінің меңгерушісі өзгертеді. ⚑ | The list is already confirmed — the deputy principal changes hours now. |
| `volunteer.feed.search` | Найти акцию | Акция іздеу | Search actions |
| `volunteer.feed.myProposals` | Мои предложения | Менің ұсыныстарым | My proposals |
| `volunteer.closed` | Запись закрыта | Жазылу жабылды | Sign-up closed |
| `volunteer.raceWaitlisted` | Места закончились — ты в листе ожидания. | Орын бітті — сен күту тізіміндесің. | No spots left — you're on the waitlist. |
| `volunteer.organiserSchool` | Организатор: {school} | Ұйымдастырушы: {school} | Organiser: {school} |
| `volunteer.detail.linkAfterJoin` | Ссылка появится после записи. | Сілтеме жазылғаннан кейін көрінеді. | The link appears once you join. |
| `volunteer.detail.returned` | Учитель вернул акцию: {reason} | Мұғалім акцияны қайтарды: {reason} | A teacher returned it: {reason} |
| `volunteer.detail.deleteDraft` · `…Confirm` | Удалить черновик · Удалить черновик? Это нельзя отменить. | Нобайды жою · Нобайды жоясың ба? Мұны қайтару мүмкін емес. | Delete draft · Delete the draft? This can't be undone. |
| `volunteer.form.place` · `placeSchool` · `placeOff` · `onlineUrl` · `duration` | Где · В школе · Вне школы · Ссылка на встречу · Длительность, ч | Қайда · Мектепте · Мектептен тыс · Кездесу сілтемесі · Ұзақтығы, сағ | Where · At school · Off campus · Meeting link · Duration, h |
| `volunteer.form.errors.location` · `url` · `capacity` · `future` | Нужно место проведения · Ссылка должна начинаться с https:// · Мест не меньше, чем уже записалось: {n} · Выберите дату и время в будущем | Өткізу орны керек · Сілтеме https:// деп басталуы керек · Орын саны жазылғандардан аз болмауы керек: {n} · Болашақтағы күн мен уақытты таңдаңыз | A place is required · The link must start with https:// · At least {n} spots: that many have joined · Pick a future date and time |
| `volunteer.form.changeNotice` | Участники получат уведомление об изменении. | Қатысушыларға өзгеріс туралы хабарлама барады. | Participants will be notified of the change. |
| `volunteer.qr.todayEvent` | {title} · сегодня, {time} | {title} · бүгін, {time} | {title} · today, {time} |
| `volunteer.celebrate.firstJoin*` | Первая акция — ты в деле! · В день акции покажи свой QR организатору. · Понятно | Алғашқы акция — сен істесің! ⚑ · Акция күні QR-кодыңды ұйымдастырушыға көрсет. · Түсінікті | Your first action — you're in! · Show your QR to the organiser on the day. · Got it |
| `teacher.initiatives.sections.mine` · `pending` · `past` | Мои акции · Ждут одобрения · Прошедшие | Менің акцияларым · Мақұлдауды күтуде · Өткендер | My actions · Awaiting approval · Past |
| `teacher.initiatives.approveTitle` · `approveBody` · `grantToggle` | Одобрить акцию? · Вы станете куратором и подтвердите участников после акции. · Дать организатору статус координатора | Акцияны мақұлдайсыз ба? · Сіз жетекші боласыз және акциядан кейін қатысушыларды растайсыз. · Ұйымдастырушыға үйлестіруші мәртебесін беру ⚑ | Approve this action? · You become the curator and confirm participants afterwards. · Make the organiser a coordinator |
| `teacher.initiatives.reasons.*` · `ownComment` | Нужен взрослый на месте · Небезопасное место · Мало деталей · Пересекается с уроками · Свой комментарий | Орында ересек адам керек · Қауіпті орын · Мәлімет аз · Сабақпен сәйкес келеді ⚑ · Өз пікіріңіз | An adult must be on site · Unsafe place · Not enough details · Clashes with lessons · Your comment |
| `teacher.initiatives.decided` | Уже решено другим учителем. | Басқа мұғалім шешім қабылдап қойған. | Another teacher has already decided. |
| `teacher.initiatives.cancelTitle` · `cancelBody` · `reason` · `cancelConfirm` | Отменить акцию? · Записи отменятся, участники получат уведомление с причиной. · Причина · Отменить акцию | Акцияны тоқтатасыз ба? · Жазылулар тоқтатылады, қатысушыларға себебі көрсетілген хабарлама барады. · Себебі · Акцияны тоқтату | Cancel this action? · Signups are cancelled and participants get a notice with the reason. · Reason · Cancel the action |
| `teacher.initiatives.edit` · `coordinatorBody` · `revoke` | Изменить · Координатор отмечает участников этой акции до {date}. · Отозвать | Өзгерту · Үйлестіруші осы акцияның қатысушыларын {date} дейін белгілейді. · Қайтарып алу | Edit · The coordinator marks attendance for this action until {date}. · Revoke |
| `attendance.notCurator` | Вы не куратор этой акции. Список участников видят куратор и завуч. | Сіз бұл акцияның жетекшісі емессіз. Қатысушылар тізімін жетекші мен оқу ісінің меңгерушісі көреді. ⚑ | You're not this action's curator. Only the curator and the deputy principal see the participants. |
| `attendance.markedToast` · `alreadyConfirmed` · `full` | {name} — на месте · Участие уже подтверждено · Мест нет — попроси куратора добавить место. | {name} — келді · Қатысу расталған · Орын жоқ — жетекшіден орын қосуды сұра. | {name} — present · Participation already confirmed · No spots left — ask the curator to add one. |
| `attendance.scanHint` · `cameraBody` · `noCamera` | Наведи камеру на QR участника · Камера нужна только для считывания QR участников. Видео не сохраняется и никуда не отправляется. · Камера не найдена. Отметь участников по списку. | Камераны қатысушының QR-ына бағытта · Камера тек қатысушылардың QR-ын оқу үшін керек. Бейне сақталмайды және ешқайда жіберілмейді. · Камера табылмады. Қатысушыларды тізім бойынша белгіле. | Point the camera at the participant's QR · The camera only reads participants' QR codes. Nothing is recorded or sent. · No camera found. Mark people from the list. |
| `attendance.capped` · `hoursChanged` · `markAllConfirm` | У {n} участников часы ограничены: не больше 8 ч в день. · Часы изменены: {n} · Отметить всех записавшихся? | {n} қатысушының сағаты шектелді: күніне 8 сағаттан артық емес. · Сағаты өзгертілгендер: {n} · Жазылғандардың барлығын белгілейсіз бе? | {n} participants were capped at 8 h a day. · Hours changed: {n} · Mark everyone who signed up? |
| `attendance.hoursSheet.hours` · `reason` · `save` | Часы · Причина · Сохранить | Сағат · Себебі · Сақтау | Hours · Reason · Save |
| `scan.nothingToday` · `scan.pausedBody` | Сегодня нет акций для отметки. · Включи интернет — сканер продолжит сам. | Бүгін белгілейтін акция жоқ. · Интернетті қос — сканер өзі жалғасады. | No actions to mark today. · Turn on the internet — the scanner resumes by itself. |
| `home.hours.schoolYear` · `lifetime` | За учебный год · Всего: {hours} ч | Оқу жылында · Барлығы: {hours} сағ | This school year · All time: {hours} h |
| `home.hours.disputeTitle` · `disputeBody` · `send` · `sent` | Что не так с часами? · Куратор получит сообщение. · Отправить · Сообщение отправлено | Сағатта не дұрыс емес? · Жетекшіге хабарлама барады. · Жіберу · Хабарлама жіберілді | What's wrong with the hours? · Your curator gets a message. · Send · Message sent |
| `notifications.signup_waitlisted.title` · `initiative_cancelled.title` · `initiative_approved.title` · `initiative_returned.title` | Лист ожидания · Акция отменена · Акцию одобрили · Акцию вернули | Күту тізімі · Акция тоқтатылды ⚑ · Акция мақұлданды · Акция қайтарылды | Waitlist · Action cancelled · Action approved · Action returned |
| `notifications.initiative_new.body` | Новая акция: «{title}», {date}. | Жаңа акция: «{title}», {date}. | New action: “{title}”, {date}. |
| `notifications.initiative_proposed.title` · `.body` | Новое предложение · Ученик предложил «{title}». Проверьте и решите. | Жаңа ұсыныс · Оқушы «{title}» ұсынды. Тексеріп, шешім қабылдаңыз. | New proposal · A student proposed “{title}”. Review and decide. |
| `notifications.hours_dispute.title` · `.body` | Вопрос по часам · Ученик сообщил об ошибке в часах за «{title}». | Сағат туралы сұрақ · Оқушы «{title}» үшін сағаттағы қате туралы хабарлады. | Hours question · A student reported an hours mistake for “{title}”. |
| `notifications.teacher_status_changed.title` · `.body` | Статус аккаунта · `{status, select, rejected {Школа не подтвердила аккаунт: {reason}} revoked {Доступ отозван: {reason}} other {Статус аккаунта изменён.}}` | Аккаунт мәртебесі ⚑ · `{status, select, rejected {Мектеп аккаунтты растамады: {reason}} revoked {Рұқсат қайтарып алынды: {reason}} other {Аккаунт мәртебесі өзгерді.}}` ⚑ | Account status · `{status, select, rejected {Your school didn't confirm the account: {reason}} revoked {Access revoked: {reason}} other {Your account status changed.}}` |
| `notifications.role_changed.title` · `.body` | Права изменены · `{role, select, school_admin {Вам открыты права завуча.} other {Права завуча сняты.}}` | Құқықтар өзгерді ⚑ · `{role, select, school_admin {Сізге директор орынбасарының құқықтары берілді.} other {Директор орынбасарының құқықтары алынды.}}` ⚑ | Rights changed · `{role, select, school_admin {You now have deputy principal rights.} other {Your deputy principal rights were removed.}}` |
| `notifications.membership_verified.title` · `consent_recorded.title` · `teacher_verification_requested.title` | Школа подтверждена · Согласие родителей · Новый учитель | Мектеп расталды ⚑ · Ата-ана келісімі ⚑ · Жаңа мұғалім ⚑ | School confirmed · Parental consent · New teacher |
| `notifications.fallback.title` | Новое уведомление | Жаңа хабарлама | New notification |

The other notification titles come from docs/02 §7.30 («Ты в списке», «Освободилось место», «Акция изменилась», «Новая акция», «Новая грамота», «Ты координатор», «Аккаунт подтверждён», «Купон в буфет»). `notifications.coordinator_granted.body` uses `{title}` and `{time}` only when the payload has them (Δ3 adds both); otherwise render `notifications.coordinator_granted.title` alone. `notifications.teacher_status_changed.body` reads `status` and `reason` from the `set_teacher_status` payload; when `reason` is empty, `kinds.ts` passes `status: 'other'` so no line ends in a blank. `role.changed` carries `{ role }` from `set_user_role`. Run `pnpm i18n:check`: every Δ3 error key of docs/03 §8.13 must have copy, and no key may be unused.

## 8. Security, privacy and performance checklist

- **RLS (N8):** participant lists, attendance, per-row hours and confirmation are limited to curators (`private.can_curate_initiative`), grant holders (marking only) and `admin`; other teachers see counts only. The 021 file proves each denied cell (non-curator teacher, student, coordinator).
- **PII (N6):** students never receive other participants' names; coordinators see display names, never legal names; legal names reach only verified staff of the school; no emails or phones anywhere. Scans of outsiders return no identity (G5).
- **Minors (N9):** a student organiser is never named (`organizer_label` null, UI never renders `created_by`); limited-mode accounts cannot join, propose or be added as walk-ins; the meeting link appears only to registered participants and staff. Known limitation for `PROGRESS.md`: `initiatives.created_by` stays readable through the table grant (policies need it); no screen exposes it.
- **Tokens:** the participant token is opaque, rotatable, rate-limited (10/day), never logged or sent to analytics; its offline copy lives only in `localStorage['qadam:qr:v1']` and is cleared on sign-out; `/me/*` sends `no-referrer` + `no-store`.
- **Input validation:** zod on every action; search strings sanitised before PostgREST `or()`; reasons and messages length-checked on both sides; `mark_attendance` re-parses tokens on the server.
- **Free text:** return/cancel reasons travel in payloads (≤ 300 characters, written by staff); student dispute messages stay on the signup row (G4); analytics carry enums and buckets only.
- **Rate limits:** join 30/min, mark 240/min, rotation 10/day (SQL); the client debounces scans (4 s) and retries a failed mark once after 1 s; never an offline queue.
- **Indexing:** all P3 routes are signed-in app routes (robots disallow + default `noindex`).
- **Performance:** the decoder (ponyfill + ~1 MB WASM) loads only when a scanner mounts; `qrcode` is server-only; feed queries select explicit columns with `limit`; images are pre-converted WebP art via `Art` (no uploads, no covers: R30); the bell polls with a `head: true` count; `/volunteer` first-load JS stays within P1's budget (record the number in `PROGRESS.md`).

## 9. Tests and verification

### 9.1 Vitest (`tests/unit/`)

- `parse-scan-payload.test.ts`: participant `qadam:p:` + 22 chars → participant; 21 or 23 chars → null; docs/04 §5.3 coupon vectors → coupon; `/go/binom` URL → registration; garbage → null.
- `feed-filters.test.ts`: parse/serialize round trip; `sanitizeSearch`; week range on Sunday 23:30 and Monday 00:10 Almaty; month range; chip toggles.
- `almaty.test.ts`: `almatyDayStart`, `schoolYearStart` on 31 Aug 23:59 and 1 Sep 00:01 Almaty; cross-check against `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Almaty' })`.
- `join-state.test.ts`: every state and the precedence order; `toEventCardViewer`.
- `hours.test.ts`: pending never counted; school-year vs lifetime; adjustments included.
- `home-pill.test.ts` (extend P2's): rule 1 needs a live attendance target today (a school-scope grant alone on a day without actions does not trigger it); rule 3 for an event within 3 h or in progress; order 1 → 3 → 4 → 7.
- `kinds.test.ts`: payload → values for every P3 kind and every P2 kind registered here, incl. `teacher.status_changed` (rejected, revoked, and no reason → the `other` line), `role.changed` (both roles) and `coupon.issued`; `initiative.changed` change text; unknown kind → fallback.
- `attendance-feedback.test.ts`, `overlap.test.ts`, `ics.test.ts`, `initiative-input.test.ts` (adult rule, https link, grade range, capacity vs registered, future start, derived summary).
- `event-card.test.tsx` (Testing Library): each viewer state renders the right action; join and title link are siblings.

### 9.2 pgTAP (`supabase/tests/`)

**`020-volunteering.sql`** (Δ3 item 13): `plan(15)`. At the top (before any `authenticate_as`) store dana's I3 signup id: `select set_config('t.dana_i3', (select id::text from public.initiative_signups where initiative_id = '20000000-0000-4000-a000-000000000003' and user_id = '10000000-0000-4000-a000-000000000007'), true);`. Keep the first eight assertions. Replace the block that starts with `select tests.authenticate_as('teacher');` by: as `teacher`, (9) `count(*)` of I3 signups = 0, (10) `confirm_attendance(I3)` throws `42501`, (11) `mark_attendance(I3, dana)` throws `42501`, (12) `set_signup_hours(current_setting('t.dana_i3')::uuid, 1, 'Ушла раньше')` throws `42501`; then as `zavuch`, (13) `confirm_attendance(I3)` returns 2 rows, (14) a second call returns 0; (15) as `s3`, one `volunteer_hours` certificate (unchanged).

**`021-volunteering-rules.sql`** (new): `begin; select plan(63); … select * from finish(); rollback;`. Fixtures first, as the table owner:

```sql
-- Pin I6 and I7 to "now" so the file passes at any time after `supabase db reset`.
update public.initiatives set starts_at = now() - interval '30 minutes', ends_at = now() + interval '2 hours'
where id = '20000000-0000-4000-a000-000000000006';
update public.initiatives set starts_at = now() - interval '1 day 3 hours', ends_at = now() - interval '1 day'
where id = '20000000-0000-4000-a000-000000000007';
insert into public.schools (id, slug, name_ru, name_kk, name_en, city)
values ('00000000-0000-4000-a000-000000000002', 'other', 'Другая школа', 'Басқа мектеп', 'Other School', 'Алматы');
select tests.create_supabase_user('outsider', 'outsider@other.test');
update public.profiles set role = 'student', school_id = '00000000-0000-4000-a000-000000000002', grade = 9, onboarded_at = now(),
  school_verified_at = now(), school_verified_via = 'join_code' where id = tests.get_supabase_uid('outsider');
insert into private.participant_tokens (user_id, token) values (tests.get_supabase_uid('outsider'), 'otherSchoolStudent0001'),
  ('10000000-0000-4000-a000-000000000008', 'seedErasylUnverified01');   -- erasyl: limited mode (no membership)
select set_config('t.aru_i3', (select id::text from public.initiative_signups
  where initiative_id = '20000000-0000-4000-a000-000000000003' and user_id = '10000000-0000-4000-a000-000000000005'), true);
select set_config('t.aru_i7', (select id::text from public.initiative_signups
  where initiative_id = '20000000-0000-4000-a000-000000000007' and user_id = '10000000-0000-4000-a000-000000000005'), true);
select set_config('t.s1_i7', (select id::text from public.initiative_signups
  where initiative_id = '20000000-0000-4000-a000-000000000007' and user_id = '10000000-0000-4000-a000-000000000015'), true);
-- Rows created by an authenticated caller cannot set `id` (no column grant); capture ids like this:
-- with x as (insert into public.initiatives (title, starts_at, ends_at, location) values (…) returning id)
-- select set_config('t.p1', id::text, true) from x;
-- Capture a set-returning RPC as JSON: select set_config('t.conf', (select json_agg(c)::text from public.confirm_attendance(…) c), true);
```

Then these assertions, in order (actor → action → expected); `results_eq` unless marked `throws_ok`/`lives_ok`; "service" = `tests.authenticate_as_service_role()`:

- **A curators:** (1) teacher → `count(*)` initiatives where id = I3 = 1; (2) teacher → I6 signups = 3; (3) teacher → `private.can_curate_initiative(I3)` = false; (4) zavuch → `can_curate_initiative(I6)` = true.
- **B proposals:** (5) service → I4 `organizer_label is null` = true; as dana insert p1, p2 (school, 10–11 days ahead) and p3 (`off_campus, adult_on_site, organized_by_school` all true); (6) `lives_ok` dana submits p1; (7) `throws_ok` dana submits p2 → `P0001 too_many_proposals`; (8) service → p3 `adult_on_site or organized_by_school` = false; as aru insert p4 (`off_campus`, visibility `public`, 15 days ahead); (9) `lives_ok` aru submits p4; (10) `throws_ok` teacher publishes p4 → `P0001 adult_on_site_required`; teacher sets `adult_on_site = true` on p4; (11) teacher `set_initiative_status(p4, 'published', null, 2)` = 'published'; (12) service → p4 `approved_by = teacher and curator_label = 'Гульнара Сериковна' and hours_awarded = 2`; (13) service → zavuch has 1 `initiative.proposed` for p4; (14) service → aru's `initiative.approved` payload `name` = 'Гульнара Сериковна'; (15) `tests.clear_authentication()` → `showcase_initiatives()` row p4 has `organizer_label is null and curator_label = 'Гульнара Сериковна'`.
- **C joining:** teacher inserts g1 (6 days ahead, grades 11–11) and publishes; (16) `throws_ok` s3 joins g1 → `P0001 grade_out_of_range`; (17) dana joins g1 → 'registered'; (18) s4 joins I1 → `waitlist_position` 2; (19) s4's `signup.waitlisted` payload `position` = '2'; (20) s4 → `initiative_feed.my_waitlist_position` for I1 = 2; (21) aru → `matches_interests` for I1 = true.
- **D attendance:** teacher inserts e1 (starts in 90 min, capacity 1) and publishes; (22) `throws_ok` teacher marks aru on e1 → `P0001 too_early`; s1 joins e1, s2 joins e1 (waitlisted); (23) s1 leaves e1 → `promoted` 0; (24) `throws_ok` timur marks I6 with `'qadam:p:seedTimParticipant0001'` → `P0001 cannot_mark_self`; (25) timur scans aru on I6 → 'marked'; (26) again → 'already_marked'; (27) teacher scans `'qadam:p:otherSchoolStudent0001'` on I6 → `result || ':' || coalesce(display_name, '∅')` = 'invalid_token:∅'; (28) teacher scans `'qadam:p:seedErasylUnverified01'` with walk-in → 'invalid_token:∅'; (29) teacher scans s4 → 'not_registered'; (30) teacher scans s4 with `p_present => true, p_allow_walk_in => true` → 'marked'; (31) service → s4's I6 `attendance_method` = 'walk_in'.
- **E confirmation (I7):** (32) teacher `set_signup_hours(t.aru_i7, 2.5, 'Ушла раньше')` = 2.5; (33) `throws_ok` same with reason 'ok' → `P0001 reason_required`; teacher sets s1's I7 hours to 10 with a reason; (34) `throws_ok` teacher confirms I6 → `P0001 initiative_not_finished`; capture `confirm_attendance(I7)` into `t.conf`; (35) `json_array_length` = 2; (36) s1's row: hours = 8 and capped; (37) aru's row: hours = 2.5, not capped; (38) service → s4's I7 status = 'no_show'; (39) I7 status = 'completed'; (40) aru's I7 certificate `kind || ':' || hours` = 'volunteer_hours:2.5'; (41) aru's `certificate.issued` payload for «Уборка школьного двора» has `hours` = '2.5'; (42) `throws_ok` teacher `set_signup_hours(t.aru_i7, 3, 'Исправление')` → `P0001 signup_already_confirmed`.
- **F corrections:** (43) `lives_ok` aru `dispute_hours(t.aru_i3, 'Я была 3 часа, а не 2')`; (44) `throws_ok` again → `P0001 already_reported`; (45) service → zavuch has 1 `hours.dispute`; (46) `throws_ok` teacher `adjust_hours(t.aru_i3, 3, 'По заявлению ученицы')` → `42501`; (47) `lives_ok` zavuch does it; (48) service → `sum(hours)` of aru's I3 ledger rows = 3.0; (49) `throws_ok` dana `adjust_hours` → `42501`; (50) `throws_ok` dana `set_signup_hours(t.s1_i7, …)` → `42501` (NULL-gotcha regressions).
- **G changes and flags:** teacher shifts I1 `starts_at` and `ends_at` by one day; (51) service → 5 `initiative.changed` rows for I1; teacher cancels I1 with reason 'Дождь'; (52) I1 `registered_count = 0 and waitlist_count = 0`; (53) 5 `initiative.cancelled` rows with reason 'Дождь'; (54) `throws_ok` teacher cancels I3 → `42501`; (55) `throws_ok` teacher `update … set cover_path` on I6 → `42501`; (56) `throws_ok` teacher inserts into `storage.objects` bucket `initiative-covers` → `42501`; (57) `throws_ok` teacher inserts an initiative with `organized_by_school = true` → `42501 forbidden`; (58) `lives_ok` zavuch does the same; (59) `throws_ok` teacher `grant_coordinator(dana, 'initiative', I3)` → `42501`; (60) `lives_ok` teacher grants dana on I6 until tomorrow; (61) dana's `coordinator.granted` payload `title` = 'Помощь в школьной библиотеке'; (62) dana → I6 signups = 4; (63) aru → I6 signups = 1.

Then: `pnpm db:reset && pnpm db:test` (all files green), `pnpm db:advisors` (expected lints only), `pnpm db:types`.

### 9.3 RLS smoke

`pnpm smoke:rls` unchanged must still pass (the race test publishes as the creating teacher, who is the curator under Δ3).

### 9.4 Playwright (`tests/e2e/volunteer.spec.ts`, `attendance.spec.ts`, `qr-offline.spec.ts`)

Run after `pnpm db:reset`; the webServer (`pnpm build && pnpm start`) builds with `NEXT_PUBLIC_E2E: '1'` in its `env` (add it if missing; locally stop `pnpm dev` first, because `reuseExistingServer` would reuse a server built without the hook); reuse P2's sign-in fixtures and add `s4`, `dana`, `erasyl` with `SEED_PASSWORD` if missing. Select only by `data-testid` or role + name. The database is shared, so the data-changing paths (V1, V2, V4, A1–A3) run only in the Mobile Chrome project, serially (`test.describe.configure({ mode: 'serial' })`, one worker) in the order below, and assert counters relative to the value read at the start of the test; Mobile Safari and Desktop Chrome run V3, A4 and read-only checks of the feed, detail, attendance and notifications pages; Q1 runs on Chromium projects only.
- **V1 join, notify, cancel (s4):** `/volunteer` → `volunteer-chip-spots` → the I2 `initiative-card` → `volunteer-join-button` → `volunteer-status-pill` «В списке»; `notification-bell-dot` visible after navigating to `/home`; `/notifications` shows a `notification-item` for «Ты в списке»; back on `/volunteer/<I2>` → `volunteer-cancel-button` → `volunteer-cancel-confirm` → the join button returns.
- **V2 waitlist (s4):** `/volunteer/<I1>` → `volunteer-waitlist-button` → `volunteer-wait-position` «Место в очереди: 2»; reload → still 2.
- **V3 limited mode (erasyl):** `/volunteer` lists only public actions; the card button opens `ConfirmSchoolSheet` (`confirm-school-sheet`); no signup row is created.
- **V4 proposal → approval (aru, teacher):** `/volunteer/new` → fill → `initiative-form-submit` → `proposal-sent`; teacher `/teacher/initiatives?seg=pending` → `proposal-approve` → `approve-grant-toggle` → `approve-confirm`; aru's feed card shows «Предложил ученик · куратор Гульнара Сериковна» and `/notifications` has «Акцию одобрили».
- **A1 scan (teacher, I6):** `/teacher/initiatives/<I6>?seg=scan` → `window.__qadamScan('qadam:p:seedAruParticipant0001')` → aru's `attendance-row` shows «✓ Отмечено», `attendance-counter` «Отмечено 1 из 3»; scan s4's token → toast «Нет в списке. Добавить?» → «Добавить» → counter «2 из 4»; scan `<origin>/coupon/AbCdEfGhIjKlMnOpQrSt_-` → «Код не подходит» with **no** request to `/rest/v1/rpc/mark_attendance` (assert with `page.on('request')`); after 4.5 s scan aru again → «Отметка уже есть: HH:MM».
- **A2 coordinator (timur):** `/home` → `home-pill` → `/scan?initiative=<I6>` → scan s1 → marked; scan `qadam:p:seedTimParticipant0001` → `errors.cannot_mark_self` toast; no `attendance-confirm`, no `attendance-row-menu`.
- **A3 confirm (teacher, I7) → certificate (aru):** `attendance-confirm` «Подтвердить список (2)» → `attendance-confirm-sheet` → `attendance-confirm-submit` → `attendance-confirmed-notice` «… выдано грамот: 2»; aru `/me/certificates` has a `certificate-row` «Уборка школьного двора» with `QDM-`; `/me` `hours-row` shows «+3 ч» and «Подтверждено».
- **A4 non-curator (teacher, I3):** `attendance-not-curator` visible; zero `attendance-row`.
- **Q1 offline QR (aru, Chromium projects only):** `/me/qr` → `participant-qr` SVG and `participant-qr-holder` «Аружан С. · 9 класс»; `localStorage['qadam:qr:v1'].payload` = `qadam:p:seedAruParticipant0001`; wait for `navigator.serviceWorker.controller`; `context.setOffline(true)`; reload → `offline-card` open with «Показан сохранённый код».
- **Z1 scanner WASM (Desktop Chrome, read-only):** `request.get('/vendor/zxing/3.1.9/zxing_reader.wasm')` returns 200 (the postinstall copy reached the build).

### 9.5 Manual QA (390 × 844 first, then 768 and 1440; RU, then KK and EN once)

**Where to run.** Steps 1–3 and 5–8 run locally after `pnpm db:reset`, at 390 × 844 in device emulation (the seed accounts exist only locally). The real-phone part of step 4 runs on the pull request's Vercel preview against qadam-staging, after the Release staging push (phones cannot reach the local stack, and the camera needs HTTPS): sign in as the `seed-hosted --demo` teacher (passwords in `.secrets/staging-passwords.txt`), publish a school action that is happening now, have a demo student join it and open `/me/qr` on one phone, grant a second demo student an initiative-scope coordinator grant, and scan the first phone's QR from `/scan?initiative=<id>` on an iPhone in Safari (ponyfill path), then once on Android Chrome. Record both results in `PROGRESS.md`.

1. **Student s4:** feed chips, sheet, search, «Мои»; join I2 (toast, pill, bell dot); join I1 (queue 2); cancel; overlap warning by joining two actions at the same time; first-join celebration once.
2. **Student aru:** detail of I6 shows «Мой QR на событие»; `/me/qr`, airplane mode + reload shows the saved QR; «Обновить код» changes the QR; propose an off-campus action; `/me` hours rows and the report-error sheet (on I3); `/me/certificates` celebration once.
3. **Student erasyl (limited):** only public actions; every join path opens the school sheet; `/volunteer/new` shows the sheet.
4. **Coordinator timur:** Home pill, `/scan?initiative=<I6>`, camera explainer, real phone scan of aru's QR from a second phone, including once from an iPhone in Safari (without a native `BarcodeDetector` the ponyfill loads `/vendor/zxing/3.1.9/zxing_reader.wasm`), own QR refused, airplane mode pauses and resumes. After step 5, sign in as **dana** (initiative grant on I6, no campaign grant): `/scan` without a parameter redirects to `/scan?initiative=<I6>`.
5. **Teacher g.serikovna:** grant dana coordinator on I6 («Назначить координатора»); create and publish an action with a coordinator, check the student feed and the grant; edit time → participants notified; cancel with a reason; approve aru's off-campus proposal (adult checkbox required); attendance on I6 by list, scan, walk-in, «Добавить место и отметить» on a full action; confirm I7; I3 shows the not-curator notice.
6. **School_admin zavuch:** «Организатор: школа» on a new action (card shows the school); confirm I3; correct aru's hours within 7 days; see the dispute message.
7. **Guest (or `/explore` once P4 exists):** `showcase_initiatives()` returns `curator_label` and no student organiser (SQL editor as `anon`).
8. **Desktop 1440:** feed two columns + filter column, detail aside, builder with live preview, attendance «Сканирование — с телефона.»; keyboard-only join and confirm; screen reader announces the status change.

### 9.6 Commands that must pass

`pnpm lint && pnpm typecheck && pnpm test && pnpm i18n:check && pnpm build` · `pnpm db:reset && pnpm db:test` · `pnpm db:advisors` · `pnpm smoke:rls` · `pnpm db:reset && pnpm test:e2e`.

## 10. Definition of done

- [ ] **F2.1** feed with date, format and places filters, search, «Для тебя» order; publishing by teachers and the school; student proposals with approval and return (P3-S1–S3, S7–S10).
- [ ] **F2.2** one-tap atomic join with waitlist, idempotency, optimistic UI and the N-01/N-02/N-03 notifications; cancel and leave the queue (P3-S4–S6); the rls-smoke race passes.
- [ ] **F2.3** manual and QR attendance, walk-ins, coordinator scanning, confirmation (P3-S11–S17); `/vendor/zxing/3.1.9/zxing_reader.wasm` is served (Playwright Z1) and a real QR scans in iPhone Safari (manual QA step 4).
- [ ] **FLOW2 (volunteer half)** proven end to end by Playwright V1 + A1–A3 (P3-S25).
- [ ] **D3 (volunteering half):** publish (P3-S7), the filtered feed (P3-S1) and one-click join (P3-S4) pass on a phone at 390 × 844 (Playwright V1 and V4; manual QA steps 1 and 5).
- [ ] **F1.2** hours history on `/me` and the hours card on Home, pending separate, disputes and corrections (P3-S18, S19, S21).
- [ ] Touched: **ROLE5** (P3-S15, S16), **F5.2** in-app bell and `/notifications` (P3-S22), **F6.3** `/me/qr` (P3-S11), **F4.1** certificate rows + `/me/certificates` (P3-S17, S20).
- [ ] `20261217000100_volunteering_rules.sql` implements every Δ3 item 1–13 and gaps G1–G5 only; no Δ4–Δ7 work.
- [ ] `pnpm db:test` green incl. `020-volunteering.sql` (15) and `021-volunteering-rules.sql` (63); advisors show only expected lints; `pnpm db:types` regenerated; seed runs on a fresh database.
- [ ] Every acceptance criterion in §4 passes; Vitest, Playwright (§9.4) and the manual QA (§9.5) are green.
- [ ] `pnpm i18n:check` green; new KK strings listed in `messages/kk.review.md`.
- [ ] Lighthouse mobile accessibility ≥ 95 on `/volunteer`, `/volunteer/[id]` and `/me/qr` (scores recorded in `PROGRESS.md`); DevTools › Application › Manifest still shows the app installable; if `@axe-core/playwright` is installed, zero critical or serious violations on those routes, otherwise a note for P7's audit in `PROGRESS.md`.
- [ ] Screenshots saved to `docs/screens/P3/`: feed, detail (registered), proposal sent, builder (desktop), teacher list with a pending proposal, attendance list, attendance scanner, confirm sheet, `/me/qr`, `/me/qr` offline, `/notifications`, `/me` hours, `/me/certificates` (mobile unless noted).
- [ ] **Release** (AGENTS.md, §5.1): `20261217000100_volunteering_rules.sql` pushed to staging on the owner's go (`--dry-run` shown, then `--yes`; `migration list` shows it), the pull request's preview checked at 390 × 844, then pushed to production on the owner's second go before the owner merges (`--include-all` only if P6's Δ6 was already on that project).
- [ ] `PROGRESS.md` updated: what was built, the decisions of §0 and gaps G1–G5, the `created_by` limitation, the measured `/volunteer` bundle, known gaps (reminders, nudges and dispute escalation wait for P7; inbox cards for P5; guest pages for P4), how to demo (§2), and the §11 hand-off copied.

## 11. Hand-off to P4 (and later phases)

**P4 can rely on:** `showcase_initiatives` / `showcase_initiative` returning `category`, `organized_by_school`, `adult_on_site`, `curator_label` (organiser line rule in `src/features/volunteer/organiser-line.ts`; `EventCard variant="feed"` reusable with a guest CTA for `/explore`); `kinds.ts` for adding team, hackathon and work notification copy; `CelebrationScreen`, `FilterBar`, `FilterSheet`; `pickHomePill` with rules 1, 3, 4, 7 (insert 5–6). **If any later delta changes `private.profiles_after_update()`, start from the Δ3 body, which refreshes `curator_label`.** The «···» menu on `/volunteer/[id]` has a slot for «Пожаловаться».

**P5 can rely on:** `/teacher/initiatives/[id]` with confirmation for its inbox card «Подтвердите участников» (ended, published, curated, with unconfirmed attended rows) and «Предложения учеников» (`?seg=pending`); the attendance list ready for `DataTable` and the «Скачать список (XLSX)» menu slot; `/me/certificates` ready for the detail sheet; `src/lib/almaty.ts` (`almatyDayStart`, `almatyWeekRange`, `almatyMonthRange`, `schoolYearStart`) for its date ranges. **Any redefinition of `private.issue_certificate` (e.g. Δ5's defence date) must keep the `hours` key in the `certificate.issued` payload.**

**P6 can rely on:** `ScannerView` (engine, states, `labels` prop, attendance layout), `useQrScanner`, `parseScanPayload`, `QRCard`, `src/lib/qr.ts`, the zxing copy script with `zxing-wasm@3.1.9` as a direct dependency (P6 only reuses both) and the `__qadamScan` hook; `/scan` with `?initiative=` and the no-parameter order of §0 item 7 (P6 adds coupon mode for a live campaign-scope grant, or `admin` while a campaign has status `live` (in test or live mode), with the secondary link to `ScanTargetPicker` when the viewer also has attendance targets today; P3's redirect or picker otherwise; then the no-permission state); `coupon.issued` already registered in `kinds.ts` with its copy (do not register it again); Home pill rule 1 for initiative/school grants (add campaign grants and rule 2); the coordinators' initiative is a normal action created in `/teacher/initiatives/new` (visibility «Школа», waitlist off) that the six coordinators join or the curator adds as walk-ins, and its confirmation issues their `volunteer_hours` certificate rows (docs/04 §7.6).

**P7 must pick up:** N-06 reminders, N-37 `confirm.pending`, N-38 `proposal.pending` and the 7-day `hours.dispute` escalation in the scheduled tick; Telegram copy (`telegram.<kind>`) for every P3 kind; PDFs, QR and copy-link for the certificate rows P3 creates; «Открыть в Telegram» on `/me/qr`; certificate revocation UI after `adjust_hours` corrections.
