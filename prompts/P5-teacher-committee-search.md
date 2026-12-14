# P5 · Teacher cabinet, admissions committee, search, stats and export

> This phase delivers the TZ's Day 4 (D4): the two cabinets that turn student activity into a **verified** portfolio (G6). Teachers get an inbox that says what to do, a review queue and a one-screen review (files, mark 1–5, comment, «Проверено» / «Нужна доработка», a project defence with a date that issues `project_defense` certificate rows), the inbox path to P3's attendance confirmation, and, for the school_admin, the report queue and school statistics. Admissions committees get filtered search over opted-in students, an audited verified portfolio, a shortlist with private notes and PDF / CSV / XLSX exports. Everyone signed in gets global search whose people results respect roles. The database part is Δ5: committee masking, report holds, school_admin-only moderation, the people-search gate and the defence date. Without P5 the MVP has no "verified" and no reason for a university to look.
> **Depends on:** P4 merged (P1–P4 recorded in `PROGRESS.md`). **Unlocks:** P6, or P7 when P6 already ran (the README allows running P6 third); P7 adds certificate PDFs and `/verify/[code]` on top of this phase's certificate rows, `CertificateCard` and committee shell. **Time box:** ~12 focused hours (TZ day 4).
> **Delivers requirements:** F3.4, FLOW3, FLOW4, ROLE3 (teacher cabinet), ROLE4 (committee cabinet), F1.3, F5.1, F5.3, F5.4, D4. **Touches:** F4.1 (defence certificate rows; confirmation rows exist from P3; PDFs in P7), F4.3 (committee verify tab entry), N5, N6, N8, N9, G3.

## 0. Ground rules for the agent

- **Read first:** `AGENTS.md` (standing rules; not repeated here), then `PROGRESS.md` (what P1–P4 actually built, under which names, and their recorded decisions), then **this prompt completely** (it is long: read it in parts). Then read each cited doc section or SQL file below when the step that needs it starts; after a context compaction, re-open them and this prompt's section instead of working from memory.
- **Progress and resume** (AGENTS.md › Progress log): when P5 starts, add `## P5 · Teacher cabinet, admissions committee, search, stats and export` to `PROGRESS.md` with the §10 checklist unticked and every item P1–P4 handed to P5; tick each item, and record its decisions, in the commit that completes it. If that section already exists, resume from the first unticked item of `PROGRESS.md` › P5.
- **Sources (open each when the step that needs it starts):**
  1. `docs/00-requirements.md`: F1.3, F3.4, F4.1, F5.1, F5.3, F5.4, FLOW3, FLOW4, ROLE3, ROLE4, D4, N5, N6, N9.
  2. `docs/01-product-blueprint.md` §3.3 (blocks A, C, D, E, M) and §3.4; §4.2 (teacher, committee, `/search`, `/me`, `/me/certificates`, `/admin` rows), §4.3, §4.8, §4.9; J-09, J-10 steps 4–6, J-11; §6.4 US-PRIV-05; §6.12 US-MOD-01–02; §6.13 US-TCH-01–06; §6.14 US-COM-01–05; §6.15 US-SRCH-01–05; §6.17 US-CERT-01; §7.4, §7.5, §7.6, §7.9, §7.11, §7.12; §8.3, §8.10; §10.2–§10.3 (N-11, N-12, N-13, N-20, N-26, N-39); §11.5, §11.7, §11.9, §11.11, §11.12; §12.2 (events 13, 18, 20, 21, 22).
  3. `docs/02-design-system.md` §1.2, §4.6 (teacher, committee, export, notifications, settings rows), §4.8, §5.0, §5.5.4, §5.6.3, §5.6.7, §5.6.11, §5.6.14–§5.6.17, §5.7.2, §5.7.5, §5.7.6, §5.7.12–§5.7.16, §5.7.18, §6.2 (item 4), §6.3, §6.6, §6.8, §6.11, §7.14, §7.15, §7.16 (committee entry only), §7.17, §7.18, §7.20 («···» menu), §7.21, §7.22, §7.23, §7.31 (privacy rows), §7.33 (rows 3, 7, 9, 11, 13–15, 19, 20), §7.34 (`/search`, `/teacher/school` «Жалобы» and «Статистика»), §8.4–§8.9, §9.
  4. `docs/03-architecture.md` §0.3 (R6, R28), §1.3, §3.3, §3.5–§3.10, §5.13, §6.3 (rows 19–22, 30, 31), **§6.7 Δ5**, §7.3–§7.7, §8.1, §8.6, §8.7, §8.9, §8.12, §8.13, §9.4, §10.4, §10.6, §12.2, §12.4, §14.1, §14.4, §15, §16, §18.1–§18.2, §18.5, §18.8, §19.3, §19.5, §20.3 and §20.7 (for hosted pushes the **Release** bullet below and AGENTS.md › Release win).
  5. The tested SQL you build on: `supabase/migrations/20261215000300_tables.sql` (`works`, `work_reviews`, `certificates`, `shortlists`, `reports`), `…000400_helpers.sql` (`private.can_view_work`, `is_staff_of`, `is_school_admin_of`, `committee_visible_student_ids`, `check_rate_limit`, `notify`, `audit`), `…000500_triggers.sql` (`reports_before_write`, status transitions), `…000600_rls.sql` (§8 works, §9 certificates, §12 shortlists and reports), `…000900_rpc_works_teams.sql` (`review_work`, `moderate_work`), `…001000_rpc_certificates_coupons.sql` (`private.issue_certificate`), `…001100_rpc_read_search.sql` (`global_search`, `committee_search`, `committee_student_detail`, `stats`, `get_work`, showcase RPCs), `…001300_api_surface.sql`, **plus the P2–P4 delta files** (`20261216000100_membership_consent.sql`, `20261217000100_volunteering_rules.sql`, `20261217000200_works_teams_rules.sql`): Δ4 redefined `get_work`, `showcase_works`, `showcase_work` and `global_search`, and you edit **those** live bodies (§5.1).
- Verify library APIs against current docs (Context7 or the official docs; Next ships version-matched docs in `node_modules/next/dist/docs/`) before writing code; versions are pinned in docs/03 §2. Verify at least: Next 16 Route Handlers (`params` is a Promise, the `RouteContext` helper type), `after()` and `refresh()` (docs/03 §3.6); next-intl `getTranslations({ locale, namespace })` and `t.has`; supabase-js `.rpc(…).single()`, `upsert(…, { onConflict, ignoreDuplicates })`, Storage `createSignedUrl(path, 600, { download })` (docs/03 §9.4 marks the option shape UNVERIFIED); `write-excel-file@4.1.17` (`import writeExcelFile from 'write-excel-file/node'`; current docs show multiple sheets as `writeExcelFile([{ sheet, objects, columns }, …]).toBuffer()`: confirm on the installed version); `pdf-lib@1.17.1` + `@pdf-lib/fontkit@1.1.1` (`registerFontkit`, `embedFont(bytes, { subset: false })`, `drawText` with `maxWidth`, `lineHeight`, `rotate: degrees(…)`, `opacity`); `subset-font@2.10.0`; zod 4. Do not upgrade majors.
- Work in small, reviewable commits with conventional messages citing IDs (`feat(db): Δ5 committee masking and moderation [ROLE4][F1.3][F5.1][N9]`, `feat(teacher): review screen with defence date [F3.4][F4.1]`); run `pnpm lint && pnpm typecheck && pnpm test` before each commit (plus `pnpm db:reset && pnpm db:test` when SQL changed).
- Never commit secrets; env comes from `.env.local` (template `.env.example`). **P5 adds no environment variable and never uses the secret key**: every read and write goes through the viewer's own client (RLS + the RPCs' actor checks). PDFs build verify URLs from `NEXT_PUBLIC_SITE_URL` (`getSiteUrl()`, docs/03 §4.2).
- **STOP and ask the owner when:** `assets/fonts/src/Inter[opsz,wght].ttf` is not in the repo (ask them to approve downloading it from Google Fonts' `ofl/inter` folder, SIL OFL, about 876 KB, or to drop it in place; same for the `rsms/inter` v4.1 static TTF fallback); before any hosted write (Δ5 to `qadam-staging`, then to `qadam-prod`: see **Release** below); the docs contradict each other in a way not listed below; an earlier phase's database delta is missing (do not write another phase's delta).
- **Release** (AGENTS.md › Release; the only way Δ5 reaches a hosted project): work on branch `p5-teacher-committee-search` and open a pull request. When the local suite is green and the owner says go for staging: `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run`, show the owner the target and the pending files, re-run with `--yes`, confirm with `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF`. Add `--include-all` only when an earlier-timestamped migration is pending, i.e. P6 ran before P5: Δ6 (`20261219000100`) is already on the project and Δ5 (`20261218000100`) sorts before it. Then check the pull request's Vercel preview at 390 × 844. When the owner says go for production: the same commands with `.env.prod.local`. Only then does the owner merge. Never rely on `supabase link` for a hosted command; never run `seed.sql`, test hooks or load scripts against production.
- Mobile-first: check every screen at 390×844 first, then 768 and 1440. Tap targets ≥ 44 px.
- Follow docs/02 exactly: tokens, components, the Split rule, one ink action per screen, 3D art from `public/art/*.webp` (decorative art `alt=""`). No new colours, fonts, radii or shadows. Extend components in `src/components/ui` instead of restyling inline.
- **Database rules for this phase** (docs/03 §7.6–§7.7): never edit an applied migration; Δ5 is one new file; every SECURITY DEFINER function pins `search_path = ''` and schema-qualifies names; permission checks are null-safe (`private.is_admin()`, `private.is_staff_of()`, `private.is_school_admin_of()`, `coalesce(…, false)`); a re-created overload is revoked from `public`/`anon` and granted to `authenticated` explicitly; `pnpm db:reset && pnpm db:test`, `pnpm db:advisors`, `pnpm db:types` after the migration. Call the Supabase CLI only as `pnpm exec supabase …` or through a pnpm script.
- **When an earlier phase's piece is missing** (check `PROGRESS.md`), do not rebuild that phase's feature: build the smallest stub P5 needs, list it under "Known gaps" in `PROGRESS.md` and continue.
- **Reuse what P1–P4 named** (their prompts define these): P2's guards in `src/lib/auth/viewer.ts` (`requireViewer`, `requireOnboarded`, `requireRole` only where a redirect is intended (P2's C7: a wrong role sees `NoAccessScreen` in its own shell, rendered by the group layouts), `staffGate(viewer)`: **every P5 page under `/teacher/*` except `/teacher` itself calls `staffGate`**, `/teacher` keeps P2's status branches, `/teacher/school` also checks `isSchoolAdmin`), `formatGrade(grade, locale)` (`src/lib/grade.ts`), `NoAccessScreen` (`src/components/shell/no-access-screen.tsx`), the school-hub actions and rows in `src/features/admin/` (`StudentRow`, the membership actions), P2's minimal `CodeField`, `StatTile` and `DataTable` in `src/components/ui/` (P5 extends them, §6.1); P1's formatters in `src/lib/dates.ts` (`formatDate`, `formatShortDate`, `formatTime`, `formatRelative`, `formatNumber`) and the `server-only` Vitest stub; P3's pure, client-safe `src/lib/almaty.ts` (`almatyDayStart`, `almatyWeekRange`, `almatyMonthRange`, `schoolYearStart`; P5 adds its day helpers there, §5.8); P3's notification registry `kinds.ts` and `.title` + `.body` copy pattern, `flushTelegram`; P4's `src/features/reports/` (`createReport`, `ReportSheet`), `getWorkFileUrl({ workId, fileId, download })`, `src/features/works/status.ts` (`timelineFromWork`) and `FilePreview`. P1's boundary test forbids Cyrillic literals in `src/**/*.tsx`: every string (PDF and CSV labels included) comes from `messages/*.json`.
- **Doc discrepancies already resolved here (do not stop for these):**
  1. docs/02 §5.0.1 and §7.15 assign `CertificateCard` and `/me/certificates` to P7, while docs/01 §4.2 and US-CERT-01 give P5 the cards and the detail sheet. Behaviour follows docs/01 (docs/03 §0.1 item 6): P5 builds both **without** «Скачать PDF», «Скопировать ссылку проверки» and «Показать QR», which P7 adds.
  2. The people group in search is «Ученики» in docs/02 §7.34 and docs/03 §15.1 and «Люди» in docs/01 US-SRCH-01. For staff the section also returns teachers, so the chip and the group read «Люди».
  3. docs/02 §6.6's teacher bento card «Школа за месяц» with weekly bars needs data `stats()` does not return (docs/01 US-SRCH-02: totals to date; periods are Stage 2). The card is titled «Статистика» and shows totals.
  4. `global_search` returns student URLs (`/volunteer/[id]`, `/projects/[id]`, `/teams/[id]`) to every signed-in caller, but staff and committees cannot open student routes (docs/03 §5.13). Map hrefs per role in `src/features/search/result-href.ts` (§6.2.10); no SQL change.
  5. `committee_search` returns no total: the count line shows the loaded count, with «{n}+» when another page exists; `DataTable` paging reads «1–20» without «из N».
  6. Δ5 item 2 says "showcase RPCs exclude `public_hold`". A held work also leaves the other public paths: the public branch of `global_search` and `private.can_view_work` for viewers outside the work's school (signed URLs, `get_work`). Members of the school and opted-in committees keep reading it until the school decides (US-MOD-01: one report keeps it in the school feed).
  7. Works and certificate counts are readable by committees only through the audited `committee_student_detail` (Δ5). Rendering the shortlist with it would log a "view" of every shortlisted student on every visit, so shortlist cards show hours (from `hours_ledger`, which committees may read) instead of the four counts.
  8. `review_work` requires a mark even when a defence is recorded later on a reviewed work: the UI sends the stored `last_grade`.
  9. Debounce: docs/03 §15.1 says 250 ms, `SearchField` (docs/02 §5.5.4) 300 ms. Pass 250 ms if the delay is a prop; otherwise keep 300 ms.
  10. Committee empty state: docs/01 §11.9 `committee.empty` and docs/02 §7.33 row 13 word it differently; use docs/02 row 13 (title + body) under `committee.empty` / `committee.emptyBody`.
  11. Typo tolerance: docs/01 US-SRCH-01 asked search to "tolerate typos", but docs/03 §15 specifies prefix full-text search plus `ILIKE` (the trigram indexes only speed up `ILIKE`), and neither the tested `global_search` nor Δ5 does fuzzy matching. No typo tolerance in the MVP (TZ F5.1 does not require it): a misspelled word may return nothing. Typo-tolerant search is Stage 2 (docs/01 §13); list it under Known gaps in `PROGRESS.md`.
  12. Portal counters: docs/01 US-SRCH-05 shows the counter strip on `/` without a viewport rule; docs/02 §7.1 places it only in the desktop `SplitLayout` panel. The strip is P5's alone (P2 renders none) and shows on desktop (≥ 1200 px) only, as the white `text-heading` line in the panel's quiet zone; nothing renders below 1200 px (P5-S18, §6.2.14).
  13. Component owners: docs/02 §5.0.1 lists `StatTile` and `DataTable` as P5 components, but P2 built minimal versions (the `/admin` users-by-role tiles, the admin tables). P5 extends P2's files to the docs/02 §5.6.3 and §5.7.15 specs instead of adding second components (§6.1, §6.2.13).
- **Suggested commit sequence:** (1) Δ5 migration + `095` pgTAP + `pnpm db:types`; (2) pure helpers + `src/lib/csv.ts`, `xlsx.ts`, PDF fonts and `portfolio.ts` + Vitest; (3) teacher inbox, review queue, review screen, `ReviewPanel`; (4) reports and stats views, admin numbers, portal counters; (5) committee search, `StudentCard`, `DataTable`, student page, shortlist; (6) the four export routes + export sheet; (7) global search; (8) `/me` additions, `/me/certificates`, `(verify)` entry, hidden-work notice; (9) Playwright, manual QA, screenshots, the end-of-phase `PROGRESS.md` summary; then the Release steps above. Each commit ticks its own items in `PROGRESS.md` › P5.

## 1. Where we are

### 1.1 What P1–P4 left you (verify each in `PROGRESS.md` and the code)

| Phase | Expected pieces P5 relies on |
|---|---|
| P1 | Next 16 app; the generic UI kit (`Button`, `IconButton`, `TextLink`, `Card`, `ListRow`, `SectionHeader`, `Tag`, `StatusPill`, `Avatar`, `Notice`, `EmptyState`, `StatusScreen`, `Skeleton`, `Spinner`, `Sheet`, `Dialog`, `ConfirmSheet`, `Menu`, `Toast`, `SearchField`, `SelectField`, `DateTimeField`, `TextArea`, `Toggle`, `Checkbox`, `OptionRow`, `ChoiceTile`, `NumberTile`, `Chip`, `ChipGroup`, `SegmentedControl`, `SummaryCard`, `HeroBlock`, `Art`); shells (`AppShell`, `FocusedShell`, `PublicShell`, `TabBar`, `Rail`, `AppHeader`, `ActionBar`) and layouts (`BentoGrid`, `MasterDetail`, `DetailLayout`); `src/config/nav.ts` with four places per role (committee tab 3 «Проверить» → `/verify`); next-intl with `ui`, `common`, `errors.*`; Supabase clients `src/lib/supabase/{server,client}.ts`; `src/lib/errors.ts` (`ActionResult`, `dbError`); `src/lib/dates.ts`; analytics `src/features/analytics/track.ts` + `trackClientEvent`; the 14 migrations + Δ1 applied, suite green; the portal `/` with the counter strip slot |
| P2 | `getViewer`, `requireViewer`, `requireOnboarded`, `requireRole`, `staffGate`, `roleHome` (`src/lib/auth/viewer.ts`) and the group layouts that render `NoAccessScreen` for a wrong role (C7); onboarding; the `/teacher` pending / rejected / revoked screens (verified staff see a placeholder); `/teacher/school?view=teachers\|students\|coordinators` with the membership and consent actions (`verify_student_membership`, `record_guardian_consent`); committee invite onboarding and the `(committee)` layout guard with the revoked-seat screen; a `/committee` placeholder; `/me` skeleton; `/me/settings` with the committee-visibility toggle; `/admin` bento with `StatTile`s for users by role and schools; minimal `CodeField` (masks `otp`, `invite`, `school`), `StatTile` and `DataTable` in `src/components/ui/`; Δ2 `20261216000100_membership_consent.sql` (`profile_private.membership_declined_at`, `set_student_grade`) |
| P3 | `/teacher/initiatives`, `/teacher/initiatives/[id]` (marking, the confirm sheet calling `confirm_attendance`, «Грамоты выданы: {n}»); the bell, `/notifications`, `NotificationItem` and the `notifications.<kind_with_underscores>.body` copy pattern; `flushTelegram` (no-op until P7) in `src/features/notifications/telegram-fanout.ts`; a minimal `/me/certificates` list (test ids `certificates-list`, `certificate-row`; asserted by path A3 of `tests/e2e/attendance.spec.ts`); `src/lib/almaty.ts` (pure Almaty day, week, month and school-year helpers); `FilterBar`, `FilterSheet`, `CelebrationScreen`; the seed's I6 and I7 (below); Δ3 `20261217000100_volunteering_rules.sql` (`private.can_curate_initiative`, curated-only `initiative_signups` RLS) |
| P4 | the work builder, uploads and `/projects/[id]` (owner view with the hidden state); teams; hackathons; `/explore*`; `WorkCard`, `FilePreview`, `FileRow`, `VerifiedBadge`, `StatusTimeline`, `PartnerSeals`; the «Пожаловаться» sheet that inserts `reports` (US-MOD-01); a signed-URL helper for work files; Δ4 `20261217000200_works_teams_rules.sql` (`works.public_author_label`, new bodies of `get_work`, `showcase_works`, `showcase_work`, `global_search`) |

The database already holds every RPC P5 calls: `review_work` (5 arguments until Δ5), `moderate_work`, `get_work`, `global_search`, `committee_search`, `committee_student_detail`, `stats`, `my_profile_views`, `verify_student_membership`, `confirm_attendance`, and the tables `shortlists` and `reports` with RLS and column grants (docs/03 §7.4–§7.5). Seed facts used below: works W1 `50000000-0000-4000-a000-000000000001` (aru, reviewed, public, pseudonym, mark 5), W2 `…0002` (dana, reviewed, school, name, mark 4, no defence), W3 `…0003` (s1, submitted, supervisor `teacher`, a link, no file), W6 `…0006` (team «Smart Astana», reviewed + defended in the seed); initiative I3 `20000000-0000-4000-a000-000000000003` (ended 3 days ago, `zavuch` curates it after Δ3, dana attended and unconfirmed); P3's seed adds I6 `…0006` «Помощь в школьной библиотеке» (started 30 minutes before the reset, curated by `teacher`) and I7 `…0007` «Уборка школьного двора» (ended yesterday, curated by `teacher`, aru and s1 attended and unconfirmed, s4 registered); `erasyl` is the unconfirmed student; `aru` (grade 9) is the only committee-visible student; the committee member works for «Demo University».

### 1.2 What P5 adds

Δ5 (`supabase/migrations/20261218000100_committee_moderation.sql`) and `supabase/tests/095-committee-moderation.sql`; routes `/teacher` (inbox), `/teacher/reviews`, `/teacher/reviews/[workId]`, `/teacher/school?view=reports|stats`, `/committee`, `/committee/students/[id]`, `/committee/shortlist`, `/search`, the `(verify)` layout with a minimal `/verify` form, `/api/export/portfolio`, `/api/export/students/[id]`, `/api/export/shortlist`, `/api/export/initiatives/[id]/participants`; extensions of `/me`, `/me/settings`, `/me/certificates`, `/teacher/initiatives/[id]`, `/admin`, `/`, `/projects/[id]`, `/projects` («Мои» works as a `DataTable` at ≥ 1200 px, P4 §11); components `StudentCard`, `ReviewPanel`, `CertificateCard`, `PortfolioView`, the export sheet, and the full versions of P2's `StatTile` and `DataTable`; libs `src/lib/csv.ts`, `src/lib/xlsx.ts`, `src/lib/pdf/fonts.ts`, `src/lib/pdf/portfolio.ts`, and `almatyToday` / `almatyDayRange` in P3's `src/lib/almaty.ts`; the PDF font files.

## 2. Outcome

Demo script (after `pnpm db:reset`):
1. **Гульнара** (`g.serikovna@binom.test`) opens `/teacher`: «Ждут проверки · 1» (W3 «Шум на переменах», Жанов Ербол, 10 класс), «Подтвердите участников · 1» (Уборка школьного двора, «2 отмечены · грамоты ещё не выданы»), «Предложения учеников · 1», «Сегодня · 1» (Помощь в школьной библиотеке), «Ученики ждут подтверждения · 1» (Нуров Ерасыл). She taps «Начать проверку», sends W3 back with the chip «Добавь источники» (toast «Сохранено»); after s1 resubmits she opens «Раунд 2», gives mark 4, ticks «Защита проведена» (today's date) and saves: «Оценка сохранена», s1 gets «Работа «Шум на переменах» проверена.» and a `project_defense` certificate.
2. **Айдос** (`zavuch@binom.test`) sees «Подтвердите участников · 2» (Сбор макулатуры, Уборка школьного двора), opens «Сбор макулатуры» and confirms the list (P3's sheet); back on `/teacher` its row has gone (I7 stays: the section reads «· 1») and dana holds a certificate. He opens «Школа › Статистика» and sees the school's numbers.
3. A student reports W2; **Айдос** gets «Новая жалоба: …», opens «Школа › Жалобы» and taps «Оставить»; the reporter sees «Мы посмотрели. Спасибо.».
4. **Динара** (`admissions@demo-university.test`) filters `/committee` by «Экология» + «Защищённый проект», opens «Аружан С.»: the legal name «Сейткали Аружан», reviewed works without marks, certificate codes, «2 ч · 1 акция». She stars her, writes a note in the shortlist, downloads the shortlist as XLSX and the portfolio PDF with the watermark «Выгружено: Demo University, {date}».
5. **Аружан** (`aru@binom.test`) sees «Demo University · {date}» in «Кто смотрел мой профиль», previews «Как меня видит комиссия», downloads her own portfolio PDF and opens a certificate card on `/me/certificates`.
6. **Search:** Гульнара types «Тимур» in `/search` and gets «Люди» › «Тимур К.» (no link); Аружан gets no people for the same query, and «Есиль» finds her work.
7. **Admin** (`admin@qadam.test`) sees per-school numbers and users by role on `/admin`; a guest sees no counter strip on `/` while the seed numbers are below 10.

## 3. Scope

### In scope
- Δ5 exactly as docs/03 §6.7 lists it (items 1–6), with the interpretation in §0 item 6, plus its pgTAP file.
- Teacher cabinet: inbox (all sections of docs/01 US-TCH-01 and docs/02 §7.17, the dot badge), review queue (segments, filters), review screen with `ReviewPanel` (decide, reopen, record a defence with a date), the inbox path to P3's confirmation, the «Скачать список (XLSX)» item on `/teacher/initiatives/[id]`.
- School hub (school_admin): «Жалобы» (hide or keep) and «Статистика»; `/admin` numbers; portal counters.
- Committee cabinet: search with filters, the audited portfolio page, shortlist with notes, PDF / CSV / XLSX exports, the `(verify)` layout and a minimal `/verify` form so tab 3 works.
- Global search `/search` with role-aware results and device-only recent searches.
- Student side: own portfolio export (PDF, XLSX), «Кто смотрел мой профиль», «Как меня видит комиссия», certificate cards and the detail sheet, the reason notice on a hidden work.
- In-app copy for `work.reviewed`, `work.needs_revision`, `work.hidden`, `report.new`, `report.resolved`; `errors.cannot_report_own`.
- The PDF font pipeline (first PDF phase): `scripts/make-pdf-fonts.mjs`, `assets/fonts/*.pdf.ttf`, `src/lib/pdf/fonts.ts`, `outputFileTracingIncludes` for `/api/export/**`.

### Out of scope (and which phase owns it)
- Certificate PDFs, `/verify/[code]`, the verify sheet behind committee certificate rows, «Скопировать ссылку проверки», «Показать QR», partner seal images, manual `award` certificates (P7; F4.2, F4.3, US-CERT-02–06).
- `review.overdue` (N-36), `confirm.pending` (N-37) and the teacher digest: scheduled jobs (P7, `staff_nudges`); Telegram delivery of every kind (P7).
- `/teacher/school?view=campaigns` and the campaign CSV (P6).
- Statistics periods and statistics exports, sorting committee results by hours or recency, a claim lock on reviews, assigning reviewers, hiding initiatives / teams / hackathons by moderation, a staff portfolio page, contacting students (Stage 2 or not in the MVP: docs/01 §6.15, §7.6, §7.9, §14 Q11).
- `export_my_data()` JSON download (P7, US-PRIV-06).

## 4. User stories

IDs `P5-Sn`; the docs/01 story each one implements is in brackets.

### Epic A · Teacher cabinet [FLOW3, ROLE3, D4]

**P5-S1 · An inbox that says what to do** [US-TCH-01] · Must · FLOW3, ROLE3, D4, F3.4, F2.3
As Гульнара I want one inbox with works to review, lists to confirm, proposals, today's events and students waiting so that I do not hunt for tasks.
- **Given** I am verified staff, **When** I open `/teacher`, **Then** each non-empty section shows its count, the longest wait and at most 3 rows + «Все»: «Ждут проверки» (every `submitted` work of my school, oldest `submitted_at` first, `Tag` «Раунд {n}» from round 2, legal name + grade or «Команда из {n}»), «Подтвердите участников» (ended `published` initiatives I curate, every one of the school for a school_admin, with attended signups that have no `confirmed_at`: the rule P3's list badge uses), «Предложения учеников» (`pending_approval`), «Сегодня» (initiatives I curate starting today in Asia/Almaty, soft `sm` «Отметить»), «Ученики ждут подтверждения» (onboarded students without `school_verified_at` and without `membership_declined_at`); a school_admin also sees «Новые учителя» and «Жалобы».
- **Given** works wait, **When** I tap the ink pill, **Then** «Начать проверку» opens the oldest one; otherwise «Подтвердить участников» opens the oldest list; otherwise «Создать акцию» opens `/teacher/initiatives/new`.
- **Given** a waiting student, **When** I tap soft `sm` «Подтвердить», **Then** `verify_student_membership(id, true)` runs, the row leaves and the toast reads «Ученик подтверждён.»; ghost «Не наш ученик» opens the `ConfirmSheet` of docs/02 §7.34 and then calls `verify_student_membership(id, false)`.
- **Given** nothing waits, **Then** `EmptyState` (art `party`) «Всё сделано.» · «Новые работы и заявки появятся здесь.» · ink «Создать акцию»; a verified teacher who has never created an initiative also keeps P2's first-run card (`teacher.firstRunTitle`, docs/01 J-02 step 5).
- **Given** my `teacher_status` is not `verified`, **Then** P2's status screen renders and no inbox query runs.
- **Given** any section has items, **Then** the «Входящие» tab and rail item show the 8 px dot.

**P5-S2 · Work through the review queue** [US-TCH-02] · Must · F3.4
As a teacher I want to filter submitted works so that I review what is mine first.
- **Given** `/teacher/reviews`, **When** «Ждут» is active, **Then** only `submitted` works of my school appear, oldest first; «Мои» lists works whose `reviewer_id` is me (submitted first, then by `reviewed_at` desc); «Готово» lists my decisions from `work_reviews` (newest first, decision pill and date).
- **Given** filters type, subject, author grade and round, **When** I set them, **Then** the list narrows and the state lives in the URL (`?seg=&type=&subject=&grade=&round=`), so Back keeps it.
- **Given** «Ждут» is empty, **Then** `EmptyState` (art `party`) «Всё проверено.» · «Новые работы появятся здесь.».

**P5-S3 · Review a work in one screen** [US-TCH-03] · Must · F3.4, N5, FLOW3
As a teacher I want files, mark, comment and decision on one screen so that reviewing is fast.
- **Given** a submitted work of my school, **When** I open `/teacher/reviews/[workId]`, **Then** I see type and subject tags, the title, the author's legal name and grade (team works: team name and members), the submission date, `StatusPill` + «Раунд {n}», files (PDF and images open in `FilePreview`; DOCX, PPTX, XLSX download), links (new tab, `rel="noopener noreferrer nofollow ugc"`, `http(s)` only), the description and every previous round (date, decision, mark, comment).
- **Given** I choose «Проверено» with a mark 1–5, **When** I tap «Принять работу», **Then** `review_work(…, 'reviewed', mark, comment)` sets `reviewed`, a `work_reviews` row stores mark, comment, reviewer and time, the author and team get N-11 (`work.reviewed`), the toast reads «Оценка сохранена» and ghost «Следующая работа →» opens the next oldest submitted work (hidden when none is left).
- **Given** I choose «Нужна доработка», **When** the comment is empty, **Then** «Напишите комментарий для ученика.» shows under the field; with a comment the work becomes `needs_revision`, N-12 goes out and the toast reads «Сохранено». Template chips («Добавь источники» · «Оформи по шаблону» · «Убери личные данные из файлов» · «Отличная работа») insert their text.
- **Given** another teacher decided first, **When** I submit, **Then** nothing changes, `Notice` «Работа уже проверена: {name}.» appears and the screen turns read-only. **Given** the author withdrew it meanwhile, **Then** `Notice` «Работа отозвана автором». A work I cannot read renders `StatusScreen` «Работа недоступна» inside my shell.
- **Given** round 4 or later, **Then** `Notice` info «Можно обсудить лично.».
- Marks appear only on staff screens and the student's own work page; never on cards, committee screens, exports or public pages.

**P5-S4 · Record a project defence with a date** [US-TCH-04, US-CERT-01 P5 part] · Must · F4.1, F3.4
As a teacher I want to tick «Защита проведена» with a date so that the student gets a defence certificate automatically.
- **Given** I accept a work, **When** I switch on «Защита проведена» and keep or change «Дата защиты» (default: today in Asia/Almaty), **Then** `review_work(…, p_defended => true, p_defended_on => date)` sets `works.defended_at` to that date at 12:00 Asia/Almaty and creates one `project_defense` certificate per author and team member (`QDM-XXXX-XXXX`, snapshot with `defended_on`), and each holder gets N-20 (`certificate.issued`).
- **Given** a reviewed work without a defence, **When** I tap ink «Отметить защиту», **Then** the panel shows only the toggle and the date, and the same RPC runs with the stored mark.
- **Given** a date in the future, **Then** «Дата защиты не может быть в будущем.» (client); **given** a date before the work's first submission, **Then** «Дата защиты не может быть раньше отправки работы.» (server `invalid_input`).
- **Given** a defence is recorded, **Then** «Отметить защиту» disappears, the work shows «Защищено · {date}» and a retry never adds a certificate.

**P5-S5 · Confirm participants from the inbox** [US-TCH-05] · Must · FLOW3, F4.1, F2.3
As Гульнара I want the inbox to bring me the lists that wait for confirmation so that certificates go out without my hunting for them.
- **Given** ended `published` initiatives I curate (school_admin: every one of the school) with attended but unconfirmed signups, **When** I open «Подтвердите участников», **Then** they are listed oldest `ends_at` first with «{n} отмечены · грамоты ещё не выданы» (n = attended, unconfirmed), and a row opens `/teacher/initiatives/[id]`, where P3's confirm sheet calls `confirm_attendance`.
- **Given** the confirmation commits, **When** I return to `/teacher`, **Then** the count dropped and the initiative reads «Грамоты выданы: {n}»; a retried confirmation issues nothing new (P3's idempotent RPC).

**P5-S6 · Reopen a reviewed work** [US-TCH-06] · Should · F3.4, N9
As a teacher I want to send a reviewed work back so that a problem (for example personal data in a file) gets fixed.
- **Given** a `reviewed` work of my school, **When** I tap soft «Вернуть на доработку» and write a comment, **Then** `review_work(…, 'needs_revision', null, comment)` makes it `needs_revision`, it leaves the showcase and the school feed, and the student gets N-12.

### Epic B · Moderation [N9]

**P5-S7 · Report holds and limits in the database** [US-MOD-01 P5 part] · Should · N9, N5
As a school I want a reported work to leave public view at once so that possible harm stops before an adult decides.
- **Given** someone reports an item that is not theirs, **When** the report is saved, **Then** the school_admins of the item's school get N-39 `report.new` (link `/teacher/school?view=reports`, payload with the reason code); a reported **work** also gets `public_hold`: it leaves the showcase and public search at once but stays in the school feed. Reports on initiatives, teams and hackathons change nothing by themselves.
- **Given** three distinct open reporters, or one «Личные данные» report from verified staff of the school, **Then** the work is hidden (`is_hidden`, `hidden_reason = 'reports'`) and also leaves the school feed.
- **Given** I already sent 10 reports today, **When** I send another, **Then** «Слишком много жалоб за сегодня. Попробуй завтра.»; reporting my own item shows «На своё пожаловаться нельзя.».
- The reported person never sees who reported (reports are readable only by the reporter and the school_admin).

**P5-S8 · Handle reports** [US-MOD-02] · Should · N9
As Айдос I want a queue of reported items so that I can hide or keep them.
- **Given** `/teacher/school?view=reports` as the school_admin, **Then** open reports are grouped by item: type tag, title (work, initiative, team or hackathon), reason tags with counts, the latest optional text (≤ 300 characters), the date, and the hold state of a work («Скрыта с витрины до решения» / «Скрыта и из ленты школы до решения»).
- **Given** a reported work, **When** I tap «Скрыть» and enter a reason (3–300 characters, shown to the author), **Then** `moderate_work(id, true, reason)` hides it (`hidden_reason = 'moderation'`), the author gets N-13 with the reason, and every open report of that work becomes `resolved`.
- **Given** any reported item, **When** I tap «Оставить» and confirm, **Then** its open reports become `dismissed`; for a work with no open report left the hold and a reports-hide are lifted. Every reporter gets N-26 «Мы посмотрели. Спасибо.».
- **Given** an initiative, team or hackathon report, **Then** the row offers «Открыть» (to the item's own screen, where one exists) and «Оставить» only.
- **Given** a plain teacher, **Then** the view is unavailable (`/teacher/school` is school_admin-only) and the database refuses their report reads and updates.

### Epic C · Committee cabinet [FLOW4, ROLE4, F1.3, D4]

**P5-S9 · Search students by what they did** [US-COM-01] · Must · F1.3, FLOW4, ROLE4, D4, F5.1
As Динара I want to filter by direction, skills, research topics and confirmed achievements so that I find strong applicants.
- **Given** `/committee`, **When** I combine the search field and filters Направление (the 12 categories) · Навыки · Темы ресерчей · Подтверждённые достижения · Часы (от 10 / 25 / 50) · Класс (9–11) · Школа (hidden while one school is active), **Then** `committee_search` returns only students with `committee_visible = true` and at least one verified item, in the RPC's order (relevance, then certificates, hours, name; no sort control).
- **Given** a result, **Then** `StudentCard` shows the display name «Аружан С.», «{grade} класс · {school}», the preset avatar, up to 3 tags (skills, then interests) + «+N», counts Проекты · Ресерчи · Часы · Грамоты, «Проверено школой» and a star; never a legal name, a mark or a contact.
- **Given** my first visit, **Then** the `Notice` with art `scales` explains what I see and that every view is logged; dismissing it is remembered on the device.
- **Given** nobody opted in, **Then** `EmptyState` «Пока нет открытых профилей.»; **given** filters exclude everyone, **Then** «Никого не нашли.» + soft «Сбросить фильтры».
- Filters and the query live in the URL; desktop ≥ 1200 uses `MasterDetail` with a `DataTable` and a preview pane.

**P5-S10 · Open a verified portfolio** [US-COM-02] · Must · FLOW4, ROLE4, F1.3, N6, N9
As a committee member I want a portfolio of verified items only so that I can trust it.
- **Given** an opted-in student, **When** I open `/committee/students/[id]`, **Then** `committee_student_detail` (audited) renders «Все данные подтверждены школой», the legal full name (the only committee surface with it), grade, school, skills, interests; «Ресерчи» and «Проекты» (reviewed works with visibility school or public: files, reviewer, review date, «Защищено» + date, «Командная работа»); «Грамоты» (codes, kind, date, «Действителен»); «Волонтёрство» («{h} ч · {n} акций · с {month}» and the rows by initiative); the footnote «Контакты не показываются. Связаться можно через школу.».
- It never shows marks, comments, drafts, unconfirmed hours, revoked certificates or contacts.
- **Given** the student switched visibility off (`student_not_found`), **Then** `StatusScreen` noAccess «Ученик скрыл профиль для комиссий.».
- **Given** the page loaded, **Then** the student later sees «Demo University · {date}» in «Кто смотрел мой профиль».

**P5-S11 · Keep a shortlist** [US-COM-03] · Should · FLOW4
As a committee member I want to shortlist students with a private note so that I can compare later.
- **Given** a student card or page, **When** I tap the star or «В шортлист», **Then** a `shortlists` row is created or removed (optimistic; rolls back with a toast on error).
- **Given** `/committee/shortlist`, **Then** cards show my private note (≤ 200 characters, edited in a `Sheet`), hours and «Убрать»; nobody else sees the list; a student who opts out disappears (trigger).

**P5-S12 · Export a portfolio to PDF** [US-COM-04] · Must · F5.4
As a committee member I want a PDF of the verified portfolio so that I can attach it to the applicant's file.
- **Given** a portfolio, **When** I tap «Скачать PDF», **Then** `/api/export/students/[id]?format=pdf` returns a PDF with the legal name, verified works, hours, certificate codes with verify URLs and the diagonal watermark «Выгружено: {вуз}, {дата}» on every page, no marks; the export is audited by the RPC; the UI shows «Готовим файл…», then «Файл скачан»; an error shows a danger `Notice` with «Повторить».

**P5-S13 · Export a shortlist to a spreadsheet** [US-COM-05] · Must · F5.4
As a committee member I want XLSX and CSV so that I can load applicants into our system.
- **Given** my shortlist, **When** I open «Экспорт» and pick XLSX (default) or CSV, **Then** each row holds legal name, grade, school, confirmed hours, the number of reviewed works, certificate codes and my note; never email, phone or marks; at most 50 students; one audited `committee_student_detail` call per student; CSV starts with a BOM and escapes formula prefixes.

### Epic D · Search, statistics, exports [F5.1, F5.3, F5.4]

**P5-S14 · Search everything from one box** [US-SRCH-01] · Must · F5.1, N9
As any signed-in user I want one search over actions, works, hackathons and (for staff and committees) people so that I find things fast.
- **Given** any signed-in role on `/search`, **When** I type at least 2 characters, **Then** grouped results appear (Волонтёрство · Работы · Хакатоны · Команды · Люди), each row a `ListRow` with art 28, typically under 500 ms on 4G; Russian and Kazakh text match (no typo tolerance in the MVP, §0 item 11).
- **Given** a student, **Then** no «Люди» chip or group exists, and the database returns no people (Δ5); **given** staff, committee or admin, **Then** «Люди» appears (committee rows link to `/committee/students/[id]`; staff rows have no link).
- **Given** a result, **When** I tap it, **Then** it opens a screen my role can open (§6.2.10).
- **Given** previous searches, **Then** «Недавние» lists up to 8 from this device with «Очистить»; sign-out clears them; queries never reach analytics (`search_performed` carries counts only).
- **Given** nothing matches, **Then** «Ничего не нашли. Попробуй другое слово.».

**P5-S15 · See school numbers** [US-SRCH-02] · Must · F5.3
As Айдос I want participants, works and hours so that I can report to management.
- **Given** «Школа › Статистика» as the school_admin, **Then** `StatTile`s from `stats(school_id)` show verified students, teachers, unique confirmed participants, confirmed hours, initiatives, reviewed projects and research, certificates, hackathons; «Активность»: DAU, WAU, MAU; «Очереди»: works waiting, teachers waiting, unconfirmed students, proposals, open reports, each linking to its screen; no download button (Stage 2).
- **Given** `/admin`, **Then** the same numbers appear per active school plus users by role; the teacher inbox has a «Статистика» card (participants, works, hours).

**P5-S16 · Download the participant list** [US-SRCH-03] · Should · F5.4
As an organiser I want the participant list in a spreadsheet so that I can file it.
- **Given** an initiative I curate (or any of my school as school_admin), **When** I choose «···» › «Скачать список (XLSX)», **Then** the export sheet (scope «Участники: {title}», XLSX or CSV) downloads legal name, grade, status, attendance and hours; no contacts. A coordinator or a non-curator teacher gets 403 from the route.

**P5-S17 · Download my own portfolio** [US-SRCH-04] · Must · F5.4, F1.2
As a student I want my portfolio as a PDF so that I can attach it to an application.
- **Given** `/me`, **When** I tap «Скачать портфолио (PDF)» and pick PDF (default) or XLSX, **Then** the file holds my confirmed hours (school-year total from 1 September Asia/Almaty, lifetime total, then per initiative), reviewed works and issued certificates with codes and verify URLs, in my interface language, without a watermark and without marks.

**P5-S18 · Show school life on the portal** [US-SRCH-05] · Should · F5.3, G3
As a visitor I want to see that the school is active so that I trust the platform.
- **Given** `stats()` totals, **When** confirmed hours, reviewed works (projects + research) and initiatives are each ≥ 10, **Then** `/` shows «{hours} часов · {works} работ · {actions} акций» on desktop (≥ 1200 px) only, as the white `text-heading` line in the `SplitLayout` panel's quiet zone (docs/02 §7.1); otherwise, and on any screen below 1200 px, nothing renders (§0 item 12).

### Epic E · Student transparency and certificates [ROLE4, N9, F4.1]

**P5-S19 · See who viewed my portfolio and how committees see me** [US-PRIV-05] · Should · ROLE4, N9
As Аружан I want to see which universities opened my portfolio and what they see so that sharing feels safe.
- **Given** I am a student in grade 9 or above, **When** I tap «Кто смотрел мой профиль» on `/me` (or in `/me/settings` › Приватность), **Then** a sheet lists `my_profile_views(50)` as «{вуз} · {дата}» (admin views read «Администратор {brand}»; empty «Пока никто не смотрел.»).
- **When** I tap «Как меня видит комиссия», **Then** a tall sheet renders the same `PortfolioView` a committee sees, built from my own data (no audit row), with a `Notice` when committees cannot see me now.
- Students in grades 5–8 do not get these rows.

**P5-S20 · Certificate cards and the detail sheet** [US-CERT-01 P5 part] · Should · F4.1
As Аружан I want to open a certificate and see what it confirms so that I can trust and use it.
- **Given** `/me/certificates`, **Then** `CertificateCard`s (2 columns on mobile, 4 on desktop) appear with segments Все · Волонтёрство · Проекты · Хакатоны.
- **When** I tap a card, **Then** a sheet shows the kind title, the certificate title, hours where relevant, the date, the school and partner names from the snapshot, the code and `StatusPill` «Действителен» / «Отозван»; no PDF, copy-link or QR yet (P7).
- **Given** no certificates, **Then** `EmptyState` row 7 (art `rosette`).

**P5-S21 · The committee's «Проверить» tab** [docs/02 §6.3, §7.16] · Should · F4.3 (prep)
As a committee member I want a «Проверить» tab so that checking a certificate code is one tap away.
- **Given** a committee member with a live seat, **When** they tap tab 3, **Then** `/verify` renders inside their `AppShell` with the tab active; everyone else gets `PublicShell`.
- **Given** the `/verify` form, **When** I enter «qdm 7f3k-9x2m» (case, spaces and missing dashes accepted, I/L→1, O→0), **Then** I land on `/verify/QDM-7F3K-9X2M` (P7 builds the result page); an invalid format shows «Проверьте буквы и цифры.».

## 5. Data and backend

### 5.1 Before you write SQL

1. Confirm P2–P4's delta files exist and the suite is green: `pnpm db:reset && pnpm db:test`.
2. Dump the **live** bodies you will touch (local defaults: check `pnpm exec supabase status` for the DB URL):
   ```bash
   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -At -c "select pg_get_functiondef(p) from unnest(array[
     'public.get_work(uuid)', 'public.showcase_works(text, public.work_type, text, text, uuid, int, int)',
     'public.showcase_work(uuid)', 'public.global_search(text, text[], int)', 'private.can_view_work(uuid)',
     'public.moderate_work(uuid, boolean, text)', 'public.committee_student_detail(uuid)']::regprocedure[]) p"
   ```
3. `get_work`, `showcase_works`, `showcase_work` and `global_search` were redefined by Δ4: copy **those** bodies into Δ5 and apply only the edits in §5.2 section 9. Never paste the 0900/1100 bodies over them (that would undo Δ4's `public_author_label` and neutral file names).
4. `private.can_view_work`, `public.moderate_work` and `public.committee_student_detail` are given in full below. If the dump shows that a P2–P4 delta changed any of them, merge both changes and note it in `PROGRESS.md`.

### 5.2 Migration `supabase/migrations/20261218000100_committee_moderation.sql` (Δ5)

Everything except section 9 was run on PostgreSQL 17.5 and 19 (PGlite with Supabase stand-ins) on top of the 14 tested migrations and the seed: the 10 existing pgTAP files and the new `095` file pass (132 assertions).

```sql
-- Δ5 · P5 · committee masking, moderation, people search gate, defence date
-- docs/03 §6.7 Δ5 [ROLE4, F1.3, F5.1, N9]; R6 (marks hidden from committees), R28 (school_admin-only moderation)

-- 1. Moderation state on works (docs/01 §7.9) ------------------------------------------------------
alter table public.works
  add column public_hold boolean not null default false,
  add column hidden_reason text;
update public.works set hidden_reason = 'moderation' where is_hidden;      -- everything hidden so far came from moderate_work
alter table public.works
  add constraint works_hidden_reason_ck check (hidden_reason is null or (is_hidden and hidden_reason in ('reports', 'moderation')));

-- 2. Committees read works and certificates only through the audited, masked RPCs (R6) ------------
drop policy works_select on public.works;
create policy works_select on public.works for select to authenticated using (
  author_id = (select auth.uid())
  or team_id in (select private.my_team_ids())
  or (select private.is_admin())
  or (school_id = (select private.staff_school_id()) and status <> 'draft'));

drop policy certificates_select on public.certificates;
create policy certificates_select on public.certificates for select to authenticated using (
  recipient_id = (select auth.uid())
  or (select private.is_admin())
  or school_id = (select private.staff_school_id()));

-- 3. Report details for the school's school_admin only (R28) -----------------------------------------
drop policy reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated using (
  reporter_id = (select auth.uid())
  or school_id = (select private.school_admin_school_id())
  or (select private.is_admin()));

drop policy reports_update on public.reports;
create policy reports_update on public.reports for update to authenticated
  using (school_id = (select private.school_admin_school_id()) or (select private.is_admin()))
  with check (school_id = (select private.school_admin_school_id()) or (select private.is_admin()));

-- 4. A held work leaves every public path; its school and opted-in committees keep it (§0 item 6) ----
create or replace function private.can_view_work(p_work_id uuid)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  w record;
begin
  select wk.author_id, wk.team_id, wk.school_id, wk.status, wk.visibility, wk.is_hidden, wk.public_hold into w
  from public.works wk where wk.id = p_work_id;
  if not found then return false; end if;
  if v_uid is not null and (w.author_id = v_uid or (w.team_id is not null and exists (
      select 1 from public.team_members tm where tm.team_id = w.team_id and tm.user_id = v_uid))) then
    return true;
  end if;
  if private.is_admin() then return true; end if;
  if w.status <> 'draft' and w.school_id = private.staff_school_id() then return true; end if;   -- reviewers never see drafts
  if w.is_hidden or w.status <> 'reviewed' or w.visibility = 'private' then return false; end if;
  if w.school_id = private.member_school_id() then return true; end if;                          -- school or public, own school
  if exists (select 1 from private.committee_visible_student_ids() s where s = w.author_id) then return true; end if;
  if w.visibility = 'public' and not w.public_hold then return true; end if;                      -- guests, other schools
  return false;
end $$;

-- 5. Report triggers (Δ5 item 2) -----------------------------------------------------------------------
create or replace function private.reports_after_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_own boolean;
  v_work public.works;
  v_reporters int;
  v_hide boolean;
begin
  perform private.check_rate_limit('report', 10, 86400);                                        -- docs/03 §8.12
  v_own := case new.target_type
    when 'work' then exists (select 1 from public.works w where w.id = new.target_id
                             and (w.author_id = new.reporter_id or exists (select 1 from public.team_members tm
                                  where tm.team_id = w.team_id and tm.user_id = new.reporter_id)))
    when 'initiative' then exists (select 1 from public.initiatives i where i.id = new.target_id and i.created_by = new.reporter_id)
    when 'team' then exists (select 1 from public.team_members tm where tm.team_id = new.target_id and tm.user_id = new.reporter_id)
    when 'hackathon' then exists (select 1 from public.hackathons h where h.id = new.target_id and h.created_by = new.reporter_id)
    when 'profile' then new.target_id = new.reporter_id
  end;
  if coalesce(v_own, false) then raise exception 'cannot_report_own' using errcode = 'P0001'; end if;

  perform private.notify(p.id, 'report.new',
    jsonb_build_object('report_id', new.id, 'target_type', new.target_type, 'target_id', new.target_id, 'reason', new.reason),
    '/teacher/school?view=reports')
  from public.profiles p
  where p.school_id = new.school_id and p.role = 'school_admin' and p.teacher_status = 'verified';

  if new.target_type = 'work' then
    select * into v_work from public.works where id = new.target_id for update;
    if found then
      select count(distinct r.reporter_id) into v_reporters from public.reports r
      where r.target_type = 'work' and r.target_id = new.target_id and r.status = 'open';
      v_hide := v_reporters >= 3 or (new.reason = 'personal_data' and private.is_staff_of(v_work.school_id));
      update public.works set
        public_hold = true,
        is_hidden = is_hidden or v_hide,
        hidden_reason = case when v_hide and not is_hidden then 'reports' else hidden_reason end
      where id = new.target_id;
    end if;
  end if;
  return null;
end $$;
create trigger reports_after_insert after insert on public.reports
  for each row execute function private.reports_after_insert();

create or replace function private.reports_after_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status and new.status in ('resolved', 'dismissed') then
    perform private.notify(new.reporter_id, 'report.resolved', jsonb_build_object('report_id', new.id), null);
    if new.status = 'dismissed' and new.target_type = 'work' and not exists (
         select 1 from public.reports r where r.target_type = 'work' and r.target_id = new.target_id and r.status = 'open') then
      update public.works set
        public_hold = false,
        is_hidden = case when hidden_reason = 'reports' then false else is_hidden end,
        hidden_reason = case when hidden_reason = 'reports' then null else hidden_reason end
      where id = new.target_id;
    end if;
  end if;
  return null;
end $$;
create trigger reports_after_update after update of status on public.reports
  for each row execute function private.reports_after_update();
grant execute on function private.reports_after_insert(), private.reports_after_update() to service_role;   -- docs/03 §7.5; keeps the schema identical when Δ6 was pushed before Δ5

-- 6. moderate_work: the school's school_admin or admin; records why (Δ5 items 2 and 4) ----------------
create or replace function public.moderate_work(p_work_id uuid, p_hidden boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_w public.works;
begin
  if p_hidden is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found then raise exception 'work_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_w.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.works set
    is_hidden = p_hidden,
    hidden_reason = case when p_hidden then 'moderation' end,
    public_hold = case when p_hidden then public_hold else false end
  where id = p_work_id;
  if p_hidden then
    perform private.notify(v_w.author_id, 'work.hidden', jsonb_build_object('work_id', v_w.id, 'title', v_w.title,
      'reason', left(p_reason, 300)), '/projects/' || v_w.id);
  end if;
  perform private.audit(case when p_hidden then 'work.hide' else 'work.unhide' end, 'works', p_work_id::text, v_w.school_id,
    jsonb_build_object('reason', left(p_reason, 300)));
end $$;

-- 7. review_work gains the defence date: a new overload, so drop the 0900 function first (Δ5 item 5) --
drop function public.review_work(uuid, public.work_status, smallint, text, boolean);
create function public.review_work(p_work_id uuid, p_decision public.work_status, p_grade smallint default null,
  p_comment text default null, p_defended boolean default false, p_defended_on date default null)
returns table (status public.work_status, review_id uuid, certificate_codes text[])
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_w public.works;
  v_review public.work_reviews;
  v_codes text[] := '{}';
  v_cert public.certificates;
  v_today date := (now() at time zone 'Asia/Almaty')::date;
  v_first date;
  v_defended_at timestamptz;
  r record;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_w from public.works where id = p_work_id for update;
  if not found then raise exception 'work_not_found' using errcode = 'P0002'; end if;
  if not (private.is_admin() or private.is_staff_of(v_w.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  p_defended := coalesce(p_defended, false);
  if p_decision is null or p_decision not in ('needs_revision', 'reviewed') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;
  if not (v_w.status = 'submitted'
       or (v_w.status = 'reviewed' and p_decision = 'reviewed' and p_defended and v_w.defended_at is null)   -- record a defence later
       or (v_w.status = 'reviewed' and p_decision = 'needs_revision')) then                                  -- reopen
    raise exception 'not_reviewable' using errcode = 'P0001';
  end if;
  if p_decision = 'reviewed' and p_grade is null then raise exception 'grade_required' using errcode = 'P0001'; end if;
  if p_grade is not null and (p_grade < 1 or p_grade > 5) then raise exception 'invalid_input' using errcode = '22023'; end if;
  if p_decision = 'needs_revision' and coalesce(char_length(btrim(p_comment)), 0) = 0 then
    raise exception 'comment_required' using errcode = 'P0001';
  end if;

  if p_defended and p_decision = 'reviewed' then                   -- the defence date, at 12:00 Asia/Almaty
    p_defended_on := coalesce(p_defended_on, v_today);
    -- lower bound of the first submission: submitted_at is overwritten on resubmission, the work existed since created_at
    v_first := (least(v_w.created_at, v_w.submitted_at,
                 (select min(wr.created_at) from public.work_reviews wr where wr.work_id = v_w.id))
                at time zone 'Asia/Almaty')::date;
    if p_defended_on > v_today or p_defended_on < v_first then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    v_defended_at := (p_defended_on + time '12:00') at time zone 'Asia/Almaty';
  else
    p_defended_on := null;
  end if;

  insert into public.work_reviews (work_id, reviewer_id, decision, grade, comment, defended_at)
  values (p_work_id, v_uid, p_decision, p_grade, left(p_comment, 5000), v_defended_at)
  returning * into v_review;
  update public.works set status = p_decision, reviewed_at = now(), last_grade = coalesce(p_grade, last_grade),
    defended_at = coalesce(defended_at, v_review.defended_at)
  where id = p_work_id;

  if v_review.defended_at is not null then
    for r in select distinct u.id from (select v_w.author_id as id
                                        union select tm.user_id from public.team_members tm where tm.team_id = v_w.team_id) u
             where u.id is not null loop
      v_cert := private.issue_certificate('project_defense', r.id, v_w.school_id, v_w.title, v_uid,
                  p_work => v_w.id, p_review => v_review.id, p_grade => p_grade);
      if v_cert.review_id = v_review.id then                      -- issued by this call: freeze the date in its snapshot
        update public.certificates set snapshot = snapshot || jsonb_build_object('defended_on', p_defended_on)
        where id = v_cert.id;
      end if;
      v_codes := v_codes || v_cert.code;
    end loop;
  end if;

  perform private.notify(u.id, case when p_decision = 'reviewed' then 'work.reviewed' else 'work.needs_revision' end,
    jsonb_build_object('work_id', v_w.id, 'title', v_w.title, 'grade', p_grade), '/projects/' || v_w.id)
  from (select v_w.author_id as id union select tm.user_id from public.team_members tm where tm.team_id = v_w.team_id) u;
  perform private.audit('work.review', 'works', v_w.id::text, v_w.school_id,
    jsonb_build_object('decision', p_decision, 'grade', p_grade, 'defended', p_defended, 'defended_on', p_defended_on));
  return query select p_decision, v_review.id, v_codes;
end $$;
revoke execute on function public.review_work(uuid, public.work_status, smallint, text, boolean, date) from public, anon;
grant execute on function public.review_work(uuid, public.work_status, smallint, text, boolean, date) to authenticated;

-- 8. committee_student_detail: no marks; reviewer per work; hours per initiative (Δ5 item 1) -----------
create or replace function public.committee_student_detail(p_student_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_p public.profiles; v_institution text; v jsonb;
begin
  if not (private.is_committee() or private.is_admin()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_p from public.profiles p
  where p.id = p_student_id and p.role = 'student' and p.committee_visible and p.school_verified_at is not null;
  if not found then raise exception 'student_not_found' using errcode = 'P0002'; end if;
  perform private.check_rate_limit('committee_student_detail', 300, 3600);
  select cm.institution_name into v_institution from public.committee_members cm where cm.user_id = (select auth.uid());
  perform private.audit('committee.view_student', 'profiles', p_student_id::text, v_p.school_id,
    jsonb_build_object('institution', coalesce(v_institution, 'admin')));
  select jsonb_build_object(
    'id', v_p.id, 'display_name', v_p.display_name, 'full_name', pp.full_name, 'grade', v_p.grade, 'avatar_preset', v_p.avatar_preset,
    'bio', v_p.bio, 'skills', v_p.skills, 'interests', v_p.interests,
    'school', (select jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en) from public.schools s where s.id = v_p.school_id),
    'hours_total', (select coalesce(sum(h.hours), 0) from public.hours_ledger h where h.user_id = v_p.id),
    'events_confirmed', (select count(*) from public.initiative_signups s where s.user_id = v_p.id and s.confirmed_at is not null),
    'hours_by_initiative', coalesce((select jsonb_agg(jsonb_build_object('title', x.title, 'ends_at', x.ends_at, 'hours', x.hours)
               order by x.ends_at desc nulls last)
             from (select i.title, i.ends_at, sum(h.hours) as hours
                   from public.hours_ledger h left join public.initiatives i on i.id = h.initiative_id
                   where h.user_id = v_p.id
                   group by h.initiative_id, i.title, i.ends_at
                   having sum(h.hours) > 0) x), '[]'::jsonb),
    'works', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'type', w.type, 'title', w.title, 'summary', w.summary,
               'subject', w.subject, 'tags', w.tags, 'reviewed_at', w.reviewed_at, 'defended_at', w.defended_at,
               'team_work', w.team_id is not null,
               'reviewer', (select p.display_name from public.work_reviews r join public.profiles p on p.id = r.reviewer_id
                            where r.work_id = w.id and r.decision = 'reviewed' order by r.created_at desc limit 1))
               order by w.reviewed_at desc)
             from public.works w
             where (w.author_id = v_p.id or w.team_id in (select tm.team_id from public.team_members tm where tm.user_id = v_p.id))
               and w.status = 'reviewed' and not w.is_hidden and w.visibility in ('school', 'public')), '[]'::jsonb),
    'certificates', coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'kind', c.kind, 'title', c.title,
               'issued_at', c.issued_at, 'hours', c.hours) order by c.issued_at desc)
             from public.certificates c where c.recipient_id = v_p.id and c.status = 'issued'), '[]'::jsonb))
  into v from public.profile_private pp where pp.user_id = v_p.id;
  return v;
end $$;

-- 9. Paste the LIVE (Δ4) bodies of these four functions here with `create or replace` and apply only these edits:
--    get_work:        'last_grade', case when v_priv then w.last_grade end
--                  →  'last_grade', case when v_team or v_staff then w.last_grade end
--    showcase_works:  add `and not w.public_hold` next to `not w.is_hidden` in the WHERE clause
--    showcase_work:   the same
--    global_search:   (a) in the works section the public disjunct becomes
--                         (w.status = 'reviewed' and not w.is_hidden and w.visibility = 'public'
--                          and (not w.public_hold or w.school_id = v_member))
--                     (b) the profiles guard becomes
--                         if 'profiles' = any (v_sections) and (v_staff is not null or v_committee or v_admin) then
--                         and its WHERE keeps only: p.school_id = v_staff
--                           or (v_committee and p.role = 'student' and p.committee_visible and p.school_verified_at is not null)
--                           or v_admin
--    Signatures do not change, so existing EXECUTE grants stay (test 001's guest allowlist is unchanged: 9 names, or 10 if P6 already ran).
```

Notes:
- Δ5 does not redefine `private.issue_certificate`: P3's Δ3 version (same signature, `hours` added to the `certificate.issued` payload) stays; `review_work` writes `defended_on` into the new certificate's snapshot after issuing it.
- `report.new` payloads carry the reason code: P7's `claim_telegram_batch` lets only `reason = 'bullying'` through quiet hours (Δ7).
- The seed's 5-argument positional `review_work` call for W6 keeps working (defaults); its certificates get `defended_on` = the reset day.
- After the migration: `pnpm db:reset && pnpm db:test`, `pnpm db:advisors` (only the expected lints of docs/03 §7.5), `pnpm db:types`.
- Section 5 grants the two new trigger functions to `service_role` explicitly (docs/03 §7.5): Δ6's blanket `grant execute on all functions in schema private to service_role` covers them only when Δ6 runs after Δ5, so without this line a project where P6 ran first would end with a different schema.

### 5.3 pgTAP `supabase/tests/095-committee-moderation.sql`

Counts are relative to a baseline taken at the start, so seed or delta changes in other phases do not break it (use the next free number if `095` is taken).

```sql
-- Δ5 (P5): committee masking, people search gate, defence date, report holds, school_admin-only moderation.
begin;
select plan(45);
select tests.authenticate_as_service_role();
select set_config('t.reports0', (select count(*) from public.reports)::text, true);
select set_config('t.closed0', (select count(*) from public.reports where status <> 'open')::text, true);
select set_config('t.new0', (select count(*) from public.notifications
                             where user_id = '10000000-0000-4000-a000-000000000002' and kind = 'report.new')::text, true);
select set_config('t.resolved0', (select count(*) from public.notifications
                                  where user_id = '10000000-0000-4000-a000-000000000007' and kind = 'report.resolved')::text, true);

-- A. API surface
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                      where n.nspname = 'public' and p.proname = 'review_work' and p.pronargs = 5),
          'the 5-argument review_work is gone');
select ok(has_function_privilege('authenticated', 'public.review_work(uuid, public.work_status, smallint, text, boolean, date)', 'execute')
          and not has_function_privilege('anon', 'public.review_work(uuid, public.work_status, smallint, text, boolean, date)', 'execute'),
          'review_work(…, p_defended_on) is for signed-in users only');

-- B. Committees read works and certificates only through the audited RPCs (R6)
select tests.authenticate_as('committee');
select results_eq($$ select count(*)::int from public.works $$, array[0], 'committee reads no works rows');
select results_eq($$ select count(*)::int from public.certificates $$, array[0], 'committee reads no certificate rows');
select results_eq($$ select count(*)::int from public.work_files $$, array[0], 'committee reads no work_files rows');
select set_config('t.detail', public.committee_student_detail('10000000-0000-4000-a000-000000000005')::text, true);
select ok(not jsonb_path_exists(current_setting('t.detail')::jsonb, '$.works[*].grade')
          and not jsonb_path_exists(current_setting('t.detail')::jsonb, '$.certificates[*].grade'),
          'committee_student_detail carries no marks');
select ok(jsonb_path_exists(current_setting('t.detail')::jsonb, '$.works[*].reviewer'), 'each work names the deciding teacher');
select ok(exists (select 1 from jsonb_array_elements(current_setting('t.detail')::jsonb -> 'hours_by_initiative') x
                  where x ->> 'title' = 'Сбор макулатуры' and (x ->> 'hours')::numeric > 0), 'confirmed hours per initiative');
select ok(public.get_work('50000000-0000-4000-a000-000000000001') is not null
          and (public.get_work('50000000-0000-4000-a000-000000000001') ->> 'last_grade') is null,
          'committee opens the work through get_work, without the mark');
select tests.authenticate_as('teacher');
select results_eq($$ select public.get_work('50000000-0000-4000-a000-000000000001') ->> 'last_grade' $$, array['5'],
                  'staff still see the mark');

-- C. People in global search: staff, committee, admin only (CAP-E6)
select tests.authenticate_as('aru');
select results_eq($$ select count(*)::int from public.global_search('Тимур') where section = 'profiles' $$, array[0],
                  'a member student gets no people from search');
select tests.authenticate_as('teacher');
select ok((select count(*) from public.global_search('Тимур') where section = 'profiles') >= 1,
          'verified staff find people of their school');
select tests.authenticate_as('committee');
select results_eq($$ select url from public.global_search('Аружан') where section = 'profiles' $$,
                  array['/committee/students/10000000-0000-4000-a000-000000000005'], 'committee finds opted-in students, with a link');

-- D. Defence date (US-TCH-04)
select tests.authenticate_as('teacher');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 4::smallint, 'Хорошо', true,
                                                     (now() at time zone 'Asia/Almaty')::date + 1) $$,
                 '22023', 'invalid_input', 'a defence dated tomorrow is refused');
select lives_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000003', 'reviewed', 4::smallint, 'Хорошо', true,
                                                    (now() at time zone 'Asia/Almaty')::date - 1) $$,
                'a defence dated yesterday is accepted');
select tests.authenticate_as_service_role();
select results_eq($$ select defended_at = ((((now() at time zone 'Asia/Almaty')::date - 1) + time '12:00') at time zone 'Asia/Almaty')
                     from public.works where id = '50000000-0000-4000-a000-000000000003' $$, array[true],
                  'defended_at is that day at 12:00 Asia/Almaty');
select results_eq($$ select snapshot ->> 'defended_on' from public.certificates
                     where work_id = '50000000-0000-4000-a000-000000000003' and kind = 'project_defense' $$,
                  array[((now() at time zone 'Asia/Almaty')::date - 1)::text], 'the certificate snapshot carries the date');
select tests.authenticate_as('teacher');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000002', 'reviewed', 4::smallint, null, true,
                                                     (now() at time zone 'Asia/Almaty')::date - 10) $$,
                 '22023', 'invalid_input', 'a defence before the first submission is refused');
select results_eq($$ select cardinality(certificate_codes) from public.review_work('50000000-0000-4000-a000-000000000002', 'reviewed',
                     4::smallint, null, true, (now() at time zone 'Asia/Almaty')::date) $$, array[1],
                  'a defence recorded later on a reviewed work issues the certificate');
select throws_ok($$ select * from public.review_work('50000000-0000-4000-a000-000000000002', 'reviewed', 4::smallint, null, true) $$,
                 'P0001', 'not_reviewable', 'a defence is recorded once');

-- E. Reports, holds and school_admin-only moderation (docs/01 §7.9)
select tests.authenticate_as('aru');
select throws_ok($$ insert into public.reports (target_type, target_id, reason)
                    values ('work', '50000000-0000-4000-a000-000000000001', 'spam') $$,
                 'P0001', 'cannot_report_own', 'no reports on own content');
select tests.authenticate_as('dana');
select lives_ok($$ insert into public.reports (target_type, target_id, reason)
                   values ('work', '50000000-0000-4000-a000-000000000001', 'plagiarism') $$, 'a schoolmate reports a public work');
select tests.clear_authentication();
select results_eq($$ select count(*)::int from public.showcase_works() where id = '50000000-0000-4000-a000-000000000001' $$, array[0],
                  'a reported work leaves the public showcase at once (public_hold)');
select tests.authenticate_as('timur');
select results_eq($$ select count(*)::int from public.school_works() where id = '50000000-0000-4000-a000-000000000001' $$, array[1],
                  'one report keeps it in the school feed');
select tests.authenticate_as('dana');
select lives_ok($$ insert into public.reports (target_type, target_id, reason) values
                   ('work', '50000000-0000-4000-a000-000000000003', 'spam'), ('work', '50000000-0000-4000-a000-000000000004', 'spam'),
                   ('work', '50000000-0000-4000-a000-000000000006', 'spam'), ('initiative', '20000000-0000-4000-a000-000000000001', 'spam'),
                   ('initiative', '20000000-0000-4000-a000-000000000002', 'spam'), ('initiative', '20000000-0000-4000-a000-000000000003', 'spam'),
                   ('initiative', '20000000-0000-4000-a000-000000000005', 'spam'), ('hackathon', '40000000-0000-4000-a000-000000000001', 'spam'),
                   ('team', '30000000-0000-4000-a000-000000000001', 'spam') $$,
                '10 reports in a day are allowed');
select throws_ok($$ insert into public.reports (target_type, target_id, reason)
                    values ('initiative', '20000000-0000-4000-a000-000000000001', 'spam') $$,
                 'PT429', 'rate_limited', 'the 11th report in a day is refused');
select tests.authenticate_as('s3');
select lives_ok($$ insert into public.reports (target_type, target_id, reason)
                   values ('work', '50000000-0000-4000-a000-000000000001', 'inappropriate') $$, 'second distinct reporter');
select tests.authenticate_as('s4');
select lives_ok($$ insert into public.reports (target_type, target_id, reason)
                   values ('work', '50000000-0000-4000-a000-000000000001', 'other') $$, 'third distinct reporter');
select tests.authenticate_as('timur');
select results_eq($$ select count(*)::int from public.school_works() where id = '50000000-0000-4000-a000-000000000001' $$, array[0],
                  'three distinct reporters also take it out of the school feed');
select tests.authenticate_as_service_role();
select results_eq($$ select hidden_reason from public.works where id = '50000000-0000-4000-a000-000000000001' $$, array['reports'],
                  'hidden_reason = reports');
select tests.authenticate_as('teacher');
select lives_ok($$ insert into public.reports (target_type, target_id, reason, details)
                   values ('work', '50000000-0000-4000-a000-000000000002', 'personal_data', 'Фамилия в файле') $$,
                'a teacher reports personal data in a file');
select tests.authenticate_as_service_role();
select results_eq($$ select is_hidden from public.works where id = '50000000-0000-4000-a000-000000000002' $$, array[true],
                  'one personal-data report by staff hides the work');
select tests.authenticate_as('teacher');
select throws_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000002', false) $$, '42501', null,
                 'a teacher cannot moderate (school_admin only)');
select results_eq($$ select count(*)::int from public.reports where reporter_id is distinct from auth.uid() $$, array[0],
                  'a teacher reads only own reports');
select lives_ok($$ update public.reports set status = 'dismissed' where status = 'open' $$, 'a teacher''s update runs');
select tests.authenticate_as_service_role();
select results_eq($$ select count(*)::int - current_setting('t.closed0')::int from public.reports where status <> 'open' $$, array[0],
                  '… and changes no report');
select tests.authenticate_as('zavuch');
select results_eq($$ select count(*)::int - current_setting('t.new0')::int from public.notifications where kind = 'report.new' $$,
                  array[13], 'the school_admin gets report.new for every report');
select results_eq($$ select count(*)::int - current_setting('t.reports0')::int from public.reports $$, array[13],
                  'the school_admin reads every report of the school');
select lives_ok($$ update public.reports set status = 'dismissed', resolution_note = 'Нарушений нет'
                   where target_type = 'work' and target_id = '50000000-0000-4000-a000-000000000001' and status = 'open' $$,
                'the school_admin keeps the work («Оставить»)');
select tests.authenticate_as_service_role();
select results_eq($$ select not public_hold and not is_hidden and hidden_reason is null
                     from public.works where id = '50000000-0000-4000-a000-000000000001' $$, array[true],
                  'dismissing every open report returns the work to every surface');
select tests.authenticate_as('dana');
select results_eq($$ select count(*)::int - current_setting('t.resolved0')::int from public.notifications where kind = 'report.resolved' $$,
                  array[1], 'the reporter hears back (report.resolved)');
select tests.authenticate_as('zavuch');
select lives_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000002', true, 'Личные данные в файле') $$,
                'the school_admin hides a work («Скрыть»)');
select lives_ok($$ update public.reports set status = 'resolved'
                   where target_type = 'work' and target_id = '50000000-0000-4000-a000-000000000002' and status = 'open' $$,
                '… and resolves its report');
select tests.authenticate_as_service_role();
select results_eq($$ select hidden_reason from public.works where id = '50000000-0000-4000-a000-000000000002' $$, array['moderation'],
                  'a moderation hide survives the resolution');
select tests.authenticate_as('s1');
select throws_ok($$ select public.moderate_work('50000000-0000-4000-a000-000000000001', true) $$, '42501', null,
                 'students cannot moderate (NULL-check regression)');
select * from finish();
rollback;
```

If a P4 test asserts that a teacher may read others' reports or call `moderate_work`, update that assertion to the Δ5 rule (R28) and say so in `PROGRESS.md`.

### 5.4 RLS and RPC summary after Δ5

| Object | Who | Rule |
|---|---|---|
| `works`, `work_files` (select) | committee | no rows (Δ5); works reach committees only through `committee_student_detail` and `get_work` |
| `certificates` (select) | committee | no rows (Δ5); codes come from `committee_student_detail`, checks from `/verify` |
| `reports` | reporter | select own rows, insert (`target_type`, `target_id`, `reason`, `details`) |
| `reports` | school_admin of the school, admin | select and update `status`, `resolution_note` |
| `shortlists` | committee (owner) | select, insert (`student_id`, `note`; only opted-in students), update `note`, delete (0600, unchanged) |
| `hours_ledger` | committee | select opted-in students (unchanged) |
| `review_work(…, p_defended_on date)` | verified staff of the school, admin | §5.2 section 7 |
| `moderate_work` | the school's school_admin, admin | §5.2 section 6 |
| `global_search` people | verified staff, committee (opted-in students), admin | §5.2 section 9 |
| `get_work.last_grade` | author, team, staff, admin | §5.2 section 9 |

### 5.5 Seed

No seed change in P5: the demo uses existing rows (W1–W6, I3, P3's I6 and I7, erasyl, aru's opt-in, the committee seat). Do not add reports or holds to the seed: other phases' count assertions (test 010, `scripts/rls-smoke.ts`) expect the showcase to hold W1 and W6.

### 5.6 Server Actions (contract docs/03 §3.6; one per intent; zod in `schemas.ts`)

Extend `AppError` in `src/lib/errors.ts` with `values?: Record<string, string | number>` (ICU values for keys such as «Работа уже проверена: {name}.»), if P1 has not.

| Action (file) | Input (zod) | Does | Errors / notes |
|---|---|---|---|
| `reviewWork` (`src/features/reviews/actions.ts`) | `workId` uuid; `expected` `submitted` \| `reviewed` (the status the screen showed); `decision` `reviewed` \| `needs_revision`; `grade` 1–5 or null; `comment` trimmed ≤ 5000 or null; `defended` boolean; `defendedOn` `YYYY-MM-DD` or null. Refinements: `reviewed` needs a grade unless `expected = 'reviewed'`; `needs_revision` needs a comment; `defendedOn` ≤ today in Asia/Almaty | see the snippet below | `teacher.review.alreadyDone` {name}, `teacher.review.withdrawn`, `teacher.review.dateBeforeSubmit` (field `defendedOn`), else `dbError` |
| `verifyStudentMembership` (P2's action; reuse) | `userId`, `verified` | `verify_student_membership` | if P2's action requires `isSchoolAdmin`, relax it to verified staff: the RPC allows any verified teacher of the school (docs/03 §8.2) and docs/02 §7.17 gives every teacher this row |
| `hideReportedWork` (`src/features/reports/actions.ts`, P4's folder next to `createReport`) | `workId` uuid; `reason` trimmed 3–300 | `moderate_work(workId, true, reason)`, then `reports.update({ status: 'resolved', resolution_note: reason })` for its open reports, ending with `.select('id')` | school_admin only (check `viewer.isSchoolAdmin`); `after(flushTelegram)`; `refresh()` |
| `keepReportedItem` (same file) | `targetType` enum; `targetId` uuid | `reports.update({ status: 'dismissed' })` for the item's open reports (`.eq('status', 'open').select('id')`; zero rows → `errors.forbidden`) | school_admin only; `after(flushTelegram)`; `refresh()` |
| `createReport` (P4's; adjust) | — | P4 maps Δ5's `cannot_report_own` to `errors.forbidden`: map it to `errors.cannot_report_own`; keep `rate_limited` → `common.report.tooMany`; end with `after(flushTelegram)` (the trigger notifies school_admins) | — |
| `toggleShortlist` (`src/features/committee/actions.ts`) | `studentId` uuid; `on` boolean | `upsert({ student_id }, { onConflict: 'owner_id,student_id', ignoreDuplicates: true })` or delete by `student_id` | committee only; returns `{ on }` |
| `saveShortlistNote` (same) | `studentId`; `note` trimmed ≤ 200, empty → null | update `note` | — |
| `loadMoreStudents`, `countCommitteeResults` (same) | the parsed committee query + `offset` | `committee_search` (page 20; the count call uses `p_limit` 50 and returns `{ n, more }`) | committee only |
| `searchAll` (`src/features/search/actions.ts`) | `q` trimmed 2–100; `section` `all` \| `initiatives` \| `works` \| `hackathons` \| `teams` \| `profiles` | `global_search(q, sections, 10)`; maps hrefs (§6.2.10); drops `profiles` for students before calling | no analytics here |
| `getWorkFileUrl({ workId, fileId, download })` (P4's, reuse) | — | `get_work(workId)` with the viewer's client → the file's `storage_path` → `createSignedUrl(path, 600, download ? { download: name } : undefined)` | serves staff, the author, the team and opted-in committees (a direct `work_files` read would return nothing to committees after Δ5, so never switch it to one); a missing Storage object → `errors.load` |
| `goToCertificate` (`src/features/certificates/actions.ts`) | `code` | `normalizeCertificateCode` (pure TS mirror of `private.normalize_certificate_code`) → `redirect('/verify/' + code)` | invalid → field error |

```ts
// src/features/reviews/actions.ts — the part that implements «the first decision wins» (docs/01 §7.6)
const { data: before } = await supabase.from('works')
  .select('status, defended_at, last_grade, submitted_at, revision_count').eq('id', v.workId).maybeSingle()
if (!before) return { ok: false, error: { key: 'teacher.review.withdrawn' } }       // drafts are invisible to staff
const defenceOnly = v.expected === 'reviewed' && v.decision === 'reviewed'
if (before.status !== v.expected || (defenceOnly && before.defended_at)) return { ok: false, error: await whoDecided(supabase, v.workId) }
const { data, error } = await supabase.rpc('review_work', {
  p_work_id: v.workId, p_decision: v.decision,
  p_grade: v.decision === 'reviewed' ? (v.grade ?? before.last_grade) : null,          // a later defence re-sends the stored mark
  p_comment: v.comment, p_defended: v.decision === 'reviewed' && v.defended,
  p_defended_on: v.decision === 'reviewed' && v.defended ? v.defendedOn : null,
}).single()
if (error?.message === 'not_reviewable') return { ok: false, error: await whoDecided(supabase, v.workId) }
if (error?.message === 'invalid_input') return { ok: false, error: { key: 'teacher.review.dateBeforeSubmit', field: 'defendedOn' } }
if (error) return { ok: false, error: dbError(error) }
// whoDecided(): the work is gone → teacher.review.withdrawn; else the latest work_reviews.reviewer_id → profiles.display_name
//   → { key: 'teacher.review.alreadyDone', values: { name } }
// then: track('work_reviewed', { outcome: v.decision, round: before.revision_count + 1, turnaround_hours_bucket })
//       track('certificate_issued', { kind: 'project_defense' }) once per code when a defence was recorded
//       after(flushTelegram); refresh(); return { ok: true, data: { status: data.status, certificates: data.certificate_codes.length, nextWorkId } }
```

`nextWorkId` = the oldest other `submitted` work of the school (`order('submitted_at').neq('id', workId).limit(1)`).

### 5.7 Route Handlers (`src/app/api/export/**`, Node runtime, `maxDuration = 60`)

Shared helpers in `src/features/export/http.ts` (`import 'server-only'`): `exportResponse(bytes, { contentType, asciiName, utf8Name })` sets `Content-Type`, `Content-Disposition: attachment; filename="<ascii>"; filename*=UTF-8''<encoded>` (no personal names in file names: `qadam-portfolio-2026-12-14.pdf` plus the localized `export.filename.*` + date, e.g. «Портфолио-2026-12-14.pdf»; the same keys name single-sheet XLSX files' sheets), `Cache-Control: private, no-store`, `X-Robots-Tag: noindex, nofollow`; `exportError(status, key)` returns JSON `{ error: 'errors.<key>' }` with the same cache and robots headers. Validate `format` with a zod enum and path ids as UUIDs (400 `errors.invalid_input`); no session → 401 `errors.not_authenticated`; wrong role → 403 `errors.forbidden`; `rate_limited` → 429. Each success emits `track('export_created', { format, scope })`. Responses stay far below 4.5 MB (docs/03 §16.5).

| Route | Who | Data (viewer's client only) | Output |
|---|---|---|---|
| `GET /api/export/portfolio?format=pdf\|xlsx` | students (own) | `profiles` + `profile_private.full_name`; `hours_ledger` (+ `initiatives(title, ends_at)` embedded; a title the student cannot read prints «—»); own and team `works` with `status = 'reviewed'` and `not is_hidden`; own `certificates` with `status = 'issued'` | PDF via `renderPortfolioPdf` without watermark; XLSX with one sheet per section named by `export.pdf.hours`, `export.pdf.works`, `export.pdf.certificates` (or one sheet with an `export.columns.section` column if the installed `write-excel-file` lacks multi-sheet output); scope `portfolio` |
| `GET /api/export/students/[id]?format=pdf` | committee (live seat), admin | `committee_student_detail(id)` (audited; `student_not_found` → 404) + the viewer's `committee_members.institution_name` (admin → `brand.name` from `src/config/brand.ts`) | PDF with the watermark `committee.watermark` on every page; scope `portfolio` |
| `GET /api/export/shortlist?format=xlsx\|csv` | committee | own `shortlists` (≤ 50, by `created_at`); per student `committee_student_detail` in batches of 5 (skip `student_not_found`) | columns ФИО, Класс, Школа, Часы, Проверенные работы, Коды грамот, Заметка; scope `shortlist` |
| `GET /api/export/initiatives/[id]/participants?format=xlsx\|csv` | the initiative's curator (`created_by` or `approved_by` = viewer, verified staff), the school's school_admin, admin; checked in the route because RLS also lets grant holders read signups | the `initiatives` row; `initiative_signups` (≤ 5,000); `profiles` (display name, grade) + `profile_private.full_name` | columns ФИО, Класс, Статус (docs/02 §8.6 labels, «Участие подтверждено» when confirmed), Отметка (time + method), Часы; scope `participants` |

Headers of CSV and XLSX columns come from `export.columns.*` in the requester's locale; dates are formatted on the server in Asia/Almaty (docs/03 §10.6, §16.3).

### 5.8 Libraries

- `src/lib/csv.ts`: `toCsv` exactly as docs/03 §16.2 (BOM, formula guard). P6 reuses it.
- `src/lib/xlsx.ts` (`import 'server-only'`): `toXlsx(sheets: { name: string; columns: …; rows: … }[]): Promise<Buffer>` over `write-excel-file/node`; sheet names ≤ 31 characters.
- `src/lib/pdf/fonts.ts` (`import 'server-only'`): reads `assets/fonts/Inter-{Regular,SemiBold,Bold}.pdf.ttf` with `process.cwd()` once per instance (module cache). Create `scripts/make-pdf-fonts.mjs` from docs/03 §14.4 if missing, generate the three files (STOP rule for the source font), commit them, and add `'/api/export/**': ['./assets/fonts/*.pdf.ttf', './assets/pdf/**']` to `outputFileTracingIncludes` in `next.config.ts` (P7 adds the `/api/certificates/**` key).
- `src/lib/pdf/portfolio.ts` (`import 'server-only'`): `renderPortfolioPdf(input): Promise<Uint8Array>`. `input` carries only preformatted, already translated strings: `holder { name, gradeLine, school }`, `generatedOn`, `hours { yearTotal, lifetimeTotal, rows[{ title, date, hours }] }`, `works[{ title, typeLabel, subject, reviewedOn, defendedLabel? }]`, `certificates[{ code, kindLabel, title, date, verifyUrl }]`, `labels` (`export.pdf.*`), optional `watermark`. A4 portrait 595.28 × 841.89 pt, margin 48, `drawText` with `maxWidth` and `lineHeight`, a new page whenever `y` drops below the margin, the footer «Стр. {n} из {total}» drawn after layout, colours from `src/config/tokens.ts`, no marks. The watermark: `drawText(watermark, { rotate: degrees(35), opacity: 0.12, size: 28, … })` centred on every page. Return `Buffer.from(bytes)` in the Response (docs/03 §14.3 typing note).
- `src/lib/almaty.ts` (P3's pure, client-safe file): reuse `schoolYearStart`, `almatyDayStart` and `almatyWeekRange`, and add `almatyToday(): string` (`YYYY-MM-DD` in Asia/Almaty) and `almatyDayRange(date)` (start and end as `timestamptz` ISO strings, UTC+05:00) there, pure. `src/lib/dates.ts` gets no new helpers (it keeps the formatters), so the school year has one boundary for P3's hours totals and P5's exports, and the client `ReviewPanel` can import `almatyToday`.
- Vitest: alias `server-only` to an empty module in `vitest.config.mts` if P1 has not, and run PDF tests with `// @vitest-environment node`.

## 6. Screens, routes and components

### 6.1 Components (build or extend; one per file; props pass `data-testid` and `className` for layout only)

Client components only see the message namespaces listed in `src/i18n/client-namespaces.ts`. When a P5 client component (`ReviewPanel`, `DataTable`, the export sheet, `SearchScreen`, the inbox and report-queue actions, the shortlist star and note sheet, the certificate sheet, the `/verify` form) calls `useTranslations('<ns>')` for a namespace not listed yet (likely `teacher`, `committee`, `export`, `search`, `certificates`, `verify`, `privacy`), append `<ns>` there in the same commit, or pass the strings from the server component.

| Component | File | Notes |
|---|---|---|
| `StatTile` | `src/components/ui/stat-tile.tsx` (P2's minimal version: extend it, no second component) | docs/02 §5.6.3: number `text-title` (desktop `text-title-xl`), `tabular-nums`, label `text-label text-muted`, optional art 40 and `href`; white text on violet. Numbers arrive formatted by the server |
| `DataTable` | `src/components/ui/data-table.tsx` (*client*; P2's minimal version: extend it and keep P2's admin tables working) | docs/02 §5.7.15: native `<table>` with hidden caption, sticky header, rows ≥ 64, selected row lilac with a 2 px violet inset, numbers right-aligned, paging «{from}–{to}» (+ «из {total}» only when a total is passed), 8 skeleton rows, an `EmptyState` inside; no sort controls on committee search |
| `StudentCard` | `src/components/committee/student-card.tsx` | docs/02 §5.7.5; `stats` prop renders only the counts passed (search: all four; shortlist: hours); star `IconButton` with `aria-pressed`; optional `note` line |
| `ReviewPanel` | `src/components/works/review-panel.tsx` (*client*) | docs/02 §5.7.16; `mode: 'decide' \| 'defence'`, `initialDecision`; mark `NumberTile`s `lg` 1–5 (hidden for «Нужна доработка»), `TextArea` + template `Chip`s, `Toggle` «Защита проведена» + `DateTimeField` (date only, `max` = today, default today) with the helper line; ink primary repeats the decision. Mobile: inside a tall `Sheet`; desktop: the sticky right pane |
| `CertificateCard` | `src/components/certificates/certificate-card.tsx` | docs/02 §5.7.6: violet 4:3 thumbnail, kind art 64 (`medal-check`, `medal-heart`, `medal-star`, `trophy`, `rosette`), code with `VerifiedBadge` 16; revoked → `StatusPill` «Отозван». P7 adds actions to the sheet, not to the card |
| `PortfolioView` | `src/components/committee/portfolio-view.tsx` | renders one view model for the committee page, the student preview and nothing else; `mode: 'committee' \| 'preview'`; file opening and the star are small client islands |
| Export sheet | `src/features/export/components/export-sheet.tsx` (*client*) | docs/02 §7.23: art `document` 64, scope line, `ChoiceTile variant="stack"` per format (art `document` / `chart-card` / `clipboard`), ink «Скачать», ghost «Отмена», committee footnote; `downloadExport(url)` from `src/features/export/download.ts` fetches, reads `Content-Disposition`, downloads a Blob, shows «Готовим файл…» (`Spinner` 56) → toast «Файл скачан», or a danger `Notice` with «Повторить» showing the JSON error key |
| Shell | `src/components/shell/*` | confirm the docs/02 §6.2 item-4 list hides the tab bar on `/teacher/reviews/[workId]` below 768 (add it if not) and that `TabBar`/`Rail` accept a dot badge per place |
| `FilePreview` | `src/components/works/file-preview.tsx` (P4) | add an `inline` variant for the desktop review viewer if P4 has none (docs/02 §5.7.18) |

### 6.2 Routes

Every page is a Server Component that loads through `src/features/<domain>/queries.ts` (explicit columns, the viewer's client, `Promise.all` for independent reads), formats dates and numbers on the server (Asia/Almaty, docs/02 §8.4), and passes plain props to client islands. States everywhere: loading = skeletons in final shapes; error = «Не получилось загрузить.» + soft «Повторить»; offline = P1's `OfflineBanner` and disabled actions; no permission = `StatusScreen` noAccess inside the caller's shell (docs/01 §4.8).

**6.2.1 `/teacher` — `src/app/(app)/(teacher)/teacher/page.tsx`** · replace P2's verified-staff skeleton (keep its pending, rejected and revoked branches and its first-run card `teacher.firstRunTitle` for a teacher without initiatives). Loader `getTeacherInbox(supabase, viewer)` in `src/features/reviews/queries.ts`:
- reviews: `works` `id, title, type, author_id, team_id, submitted_at, revision_count` where `status = 'submitted'` (≤ 200, oldest first) + `profiles` (`display_name`, `grade`) + `profile_private.full_name` for authors + `team_members` counts and `teams.name` for team works;
- confirm: `initiatives` `id, title, ends_at, created_by, approved_by` where `status = 'published'` and `ends_at <= now()`, kept when `viewer.isSchoolAdmin` or `created_by`/`approved_by` = viewer; `initiative_signups` `initiative_id` for those ids with `status = 'attended'` and `confirmed_at is null` (readable by curators after Δ3); keep initiatives with at least one such row and show that count;
- proposals: `initiatives` `pending_approval` (+ proposer display name and grade, `preferred_curator_id`) → rows link to `/teacher/initiatives?seg=pending` (P3's approve and return sheets);
- today: curated `published` initiatives with `starts_at` in `almatyDayRange(today)`;
- students: `profiles` `role = 'student'`, `onboarded_at` set, `school_verified_at` null + `profile_private` (`full_name`, `membership_declined_at` null), ≤ 50, oldest first; inline actions per S1; «Все» → `/teacher/school?view=students` (school_admin) or a tall `Sheet` with the full list (other teachers);
- school_admin only: pending teachers (`role = 'teacher'`, `teacher_status = 'pending'`; «Все» → `?view=teachers`), open reports grouped by item (`?view=reports`).
Pure helpers in `src/features/reviews/inbox.ts`: `pickPrimary(inbox)`, `waitingDays(fromIso, now)`, `roundOf(revisionCount)`, `isCurator(initiative, viewer)`. Art per row (docs/02 §4.6): `document`, `clipboard`, `megaphone`, `alarm`, `gradcap`, `nametag`, `shield`, 40 on white. Mobile: stacked sections (§7.17 wireframe) + a «Статистика» card last (`StatTile`s participants, works = projects + research, hours from `stats(viewer.schoolId)`, art `chart-card`); desktop ≥ 1200: the teacher bento of docs/02 §6.6 with that card in place of «Школа за месяц». The dot badge: the `(teacher)` layout (verified staff only) runs four `count: 'exact', head: true` queries in parallel (submitted works, pending proposals, ended published initiatives the viewer curates, waiting students) and passes `badge` to the «Входящие» place; the dot may show for an ended initiative whose attendees are all confirmed already until it is completed, which is acceptable. Test ids: `inbox-primary`, `inbox-section-reviews|confirm|proposals|today|students|teachers|reports`, `inbox-row` (+ `data-id`), `inbox-student-confirm`, `inbox-student-decline`, `inbox-empty`, `inbox-stats`.

**6.2.2 `/teacher/reviews` — `…/teacher/reviews/page.tsx`** · `SegmentedControl` Ждут · Мои · Готово; filter chips type, subject (distinct subjects of the loaded set), author grade, round (1 · 2 · 3+), all in `searchParams`; rows: title, author legal name and grade (or team), subject, waiting time, «Раунд {n}»; «Готово» rows show the decision pill and date. Desktop ≥ 1200: `MasterDetail` with a `DataTable`. Pure filter logic in `src/features/reviews/queue-filters.ts`. Test ids `review-queue-seg-waiting|mine|done`, `review-queue-row`, `review-queue-filter-*`.

**6.2.3 `/teacher/reviews/[workId]` — `…/teacher/reviews/[workId]/page.tsx`** · loader `getReviewWork`: the `works` row (explicit columns incl. `status, reviewer_id, submitted_at, revision_count, last_grade, defended_at, is_hidden, hidden_reason`), `get_work(id)` (files with names, `reviews[]`), the author's `profiles` + `profile_private.full_name`, team name and members. Not readable → `StatusScreen` «Работа недоступна». Mobile (focused, no tab bar): `AppHeader` with back and «Проверка», words block, files (`FileRow` → `getWorkFileUrl` → `FilePreview` / download), «О работе» (expandable), «Прошлый отзыв · {date}» items, and the `ActionBar layout="split"`: by status — `submitted`: soft «На доработку» + ink «Принять работу» (both open `ReviewPanel` with the decision preselected); `reviewed` without defence: soft «Вернуть на доработку» + ink «Отметить защиту» (`mode="defence"`); `reviewed` with defence: soft «Вернуть на доработку» only and the line «Защищено · {date}»; `needs_revision`: read-only. Notices: decided by someone else, withdrawn, round ≥ 4. After saving: toast and ghost «Следующая работа →» (`review-next`). Desktop ≥ 1200: three panes (queue 320 · inline `FilePreview` · review pane 400 with meta, `StatusTimeline` of rounds and `ReviewPanel`); at 1200–1439 the queue collapses into «Очередь ({n})» (`Menu`); J / K move between works (Should). Test ids: `review-status`, `review-round`, `review-file`, `review-return`, `review-accept`, `review-reopen`, `review-record-defence`, `review-panel`, `review-decision-reviewed|needs_revision`, `review-mark-1`…`review-mark-5`, `review-comment`, `review-chip-sources|template|pii|great`, `review-defence-toggle`, `review-defence-date`, `review-submit`, `review-next`, `review-notice-decided|withdrawn|discuss`.

**6.2.4 `/teacher/initiatives/[id]` (P3's page)** · fill P3's «···» `Menu` slot with «Скачать список (XLSX)» for curators and the school_admin only (`initiative-export-participants`); it opens the export sheet with scope «Участники: {title}». Should: at ≥ 1200 render P3's attendance list as a `DataTable` (Ученик, Класс, Отметка, Часы, Время; docs/02 §7.20), which P3 left for P5.

**6.2.5 `/teacher/school?view=reports|stats` (P2's hub)** · add the two views to the `ChipGroup` if missing («Жалобы», «Статистика»; without `?view` the first view with waiting items still opens, docs/02 §7.34).
- *Жалобы:* loader `getReportQueue` in `src/features/reports/queries.ts` (P4's folder) groups open `reports` (`id, target_type, target_id, reason, details, created_at`) by item and looks titles up (`works` incl. `public_hold, is_hidden, hidden_reason`; `initiatives`; `teams`; `hackathons`). Row: `Tag` with the item type, title, reason `Tag`s with counts («Плагиат · 2»), the latest text, date, the hold line; work rows: soft «Скрыть» (`Sheet` with a required `TextArea` «Причина (увидит автор)» → `ConfirmSheet` «Скрыть работу?») and ghost «Оставить» (`ConfirmSheet` «Оставить как есть?»), plus `TextLink` «Открыть» → `/teacher/reviews/[workId]`; initiative → `/teacher/initiatives/[id]`; hackathon → `/hackathons/[id]`; team rows have no link (staff have no team page). Empty: «Очередь пуста.». Test ids (the `report-*` prefix belongs to P4's student sheet) `school-report-row` (+ `data-target`), `school-report-hide`, `school-report-hide-reason`, `school-report-keep`, `school-report-confirm`.
- *Статистика:* `stats(viewer.schoolId)` → `SectionHeader` «Всего на сегодня» + nine `StatTile`s (`stat-tile-students`, `-teachers`, `-participants`, `-volunteer_hours`, `-initiatives`, `-projects`, `-research`, `-certificates`, `-hackathons`), «Активность» (DAU, WAU, MAU), «Очереди» (five tiles with `href`: `/teacher/reviews`, `?view=teachers`, `?view=students`, `/teacher/initiatives?seg=pending`, `?view=reports`); art `chart-card` 40.

**6.2.6 `/committee` — `src/app/(app)/(committee)/committee/page.tsx`** · `requireOnboarded()` + P2's `(committee)` layout guard (wrong role → `NoAccessScreen` in the caller's own shell, P2's C7; revoked seat → P2's seat-revoked screen); no `requireRole`, which would redirect instead. `src/features/committee/filters.ts`: `parseCommitteeQuery(searchParams)` (`q`, `dir[]` category keys, `skill[]`, `topic[]`, `ach[]` certificate kinds, `hours` 10 \| 25 \| 50, `gmin`, `gmax` 9–11, `school`, `page`), `toRpcArgs(query, labels)` and `serializeCommitteeQuery`. Направление maps each category key to `p_topics` **plus its RU, KK and EN labels lower-cased** (interests hold keys; work tags and subjects hold words; labels from the categories namespace P2/P3 created for docs/02 §4.8, read with `getTranslations({ locale, namespace })` per locale); «Защищённый проект» = `project_defense`. Page: header «Поиск учеников», `SearchField` (`committee-search-input`, GET form), `FilterBar` with «Фильтры {n}» and quick chips, `FilterSheet` (`filter-direction-<key>`, `filter-skill-input`, `filter-topic-input`, `filter-achievement-<kind>`, `filter-hours-<n>`, `filter-grade-<n>`, `filter-apply` «Показать {n}» from `countCommitteeResults`, `filter-reset`), the count line (`committee-count`), cards (`student-card`, `student-card-shortlist`) with soft «Показать ещё» (`committee-show-more`, `loadMoreStudents`), the first-visit `Notice` (`committee-intro`, dismissal in `localStorage['qadam:committee:intro']`). Desktop ≥ 1200: `MasterDetail` (filter column 280, `DataTable` columns per docs/02 §6.8, a 420 preview built from the row with ink «Открыть» and the star). Emits `search_performed` (surface `committee`, `filters_count`, `results_bucket`).

**6.2.7 `/committee/students/[id]` — `…/committee/students/[id]/page.tsx`** · `committee_student_detail(id)` → view model via `fromCommitteeDetail(json, locale)` in `src/features/committee/portfolio.ts`; files per work with `get_work(workId)` (null for a team work the committee may not open: render it without files); `track('portfolio_viewed', { viewer: 'committee' })`. Profile page layout (docs/02 §6.11): `HeroBlock` with `Avatar` 96, then `PortfolioView mode="committee"`; `ActionBar layout="split"`: soft «В шортлист» (`portfolio-shortlist`) + ink «Скачать PDF» (`portfolio-download-pdf`, direct download, no sheet). Certificate rows are plain rows in P5 (`portfolio-certificate`; P7 adds the verify sheet). `student_not_found` → `StatusScreen` noAccess with «Ученик скрыл профиль для комиссий.»; `rate_limited` → the error state. Test ids also `portfolio-legal-name`, `portfolio-work`, `portfolio-file`, `portfolio-hours-row`.

**6.2.8 `/committee/shortlist` — `…/committee/shortlist/page.tsx`** · own `shortlists` (`student_id, note, created_at`) + `profiles` (display name, grade, school, preset, skills, interests) + `hours_ledger` sums. Mobile: list of `StudentCard`s with the note, «Заметка» (`Sheet` with `TextArea`, 200-character counter, `shortlist-note-input`, `shortlist-note-save`), «Убрать» (`shortlist-remove`); ink «Экспорт» (`shortlist-export`) → export sheet (XLSX, CSV). Desktop: the bento of docs/02 §6.6 (violet strip «Шортлист · {n} учеников» with a white «Экспорт»). Empty: §7.33 row 15 with ink «Найти учеников».

**6.2.9 `(verify)` — `src/app/(verify)/layout.tsx` + `src/app/(verify)/verify/page.tsx`** · the layout calls `getViewer()` only to pick the shell (committee with a live seat → committee `AppShell`, tab 3 active; everyone else → `PublicShell`); the page shows «Проверить сертификат», `CodeField mask="certificate"` (`verify-code-input`; add the `certificate` mask of docs/02 §5.5.3 to P2's `CodeField` if it lacks it) and ink «Проверить» (`verify-submit`) → `goToCertificate`; `noindex`. P7 owns `/verify/[code]` and the rest of `/verify`.

**6.2.10 `/search` — `src/app/(app)/search/page.tsx`** · `requireViewer()`; focused (no tab bar, lights no tab); a client `SearchScreen`: `SearchField size="lg"` autofocused (`search-input`) + ghost «Отмена» (back), chips (`search-chip-<section>`; «Люди» only for staff, committee, admin), «Недавние» (`search-recent-item`, `search-recent-clear`; `localStorage['qadam:search:recent']`, ≤ 8, cleared by P2's `clearOfflineCaches()` on sign-out), grouped results (`search-group-<section>`, `search-result` + `data-id`) with art 28 (`megaphone` initiatives, `document` works, `trophy` hackathons, `blocks` teams, `nametag` people), URL state `?q=&s=`, empty `search-empty`, `search_performed` (surface `global`, `filters_count`, `results_bucket`, `clicked`). `src/features/search/result-href.ts` (pure, unit-tested):

| Section | student | teacher, school_admin | committee | admin |
|---|---|---|---|---|
| initiatives | RPC url (`/volunteer/[id]`) | `/teacher/initiatives/[id]` | `/explore/initiatives/[id]` | `/explore/initiatives/[id]` |
| works | RPC url (`/projects/[id]`) | `/teacher/reviews/[id]` | `/explore/works/[id]` | `/explore/works/[id]` |
| hackathons | `/hackathons/[id]` | `/hackathons/[id]` | `/hackathons/[id]` | `/hackathons/[id]` |
| teams | `/teams/[id]` | no link | (not returned) | no link |
| profiles | (not returned) | no link | RPC url (`/committee/students/[id]`) | no link |

Wire the header search icon and the desktop search field (Ctrl/⌘ K) to `/search` if P1 left them inert.

**6.2.11 `/me` (P2's page)** · students: ink «Скачать портфолио (PDF)» (`me-download-portfolio`) → export sheet (scope «Моё портфолио», PDF default, XLSX); for grade ≥ 9 the rows «Как меня видит комиссия» (art `document`, `me-row-committee-preview`) and «Кто смотрел мой профиль» (art `shield`, `me-row-profile-views`) linking to `/me?sheet=committee-preview` and `/me?sheet=profile-views`. With `?sheet=` the server loads only that sheet's data and renders it open: profile views from `my_profile_views(50)` (`profile-views-row`, «{вуз} · {date}», institution `admin` → «Администратор {brand}», empty «Пока никто не смотрел.»); the preview from `buildOwnPortfolio(supabase, viewer)` (own `profiles`, `profile_private.full_name`, `hours_ledger` + initiative titles, confirmed signups count, reviewed school/public own and team works with reviewer names from `work_reviews`, issued certificates) rendered by `PortfolioView mode="preview"` (`committee-preview`) with the `Notice` «Так твой профиль видит приёмная комиссия.» and, when `committee_visible` is false, «Сейчас комиссии тебя не видят. Включить показ можно в настройках.» + `TextLink` to `/me/settings?section=privacy`; `track('portfolio_viewed', { viewer: 'self_preview' })`. In `/me/settings` › Приватность the two rows (P2 may have stubbed them) link to the same URLs.

**6.2.12 `/me/certificates` (P3's page)** · own `certificates` (`id, code, kind, status, title, hours, issued_at, snapshot`) newest first; `SegmentedControl` Все · Волонтёрство (`participation`, `volunteer_hours`) · Проекты (`project_defense`) · Хакатоны (`hackathon`; `award` under «Все»), `?seg=`; grid of `CertificateCard`s (the grid container keeps P3's `certificates-list`; cards use `certificate-card` + `data-id` = row id instead of P3's `certificate-row`, so update path A3 of P3's `tests/e2e/attendance.spec.ts` to `certificate-card` in the same commit; keep P3's empty state and first-visit `CelebrationScreen`); the detail `Sheet` (`certificate-sheet`): `certificates.sheetTitle.<kind>`, title, hours, «Выдана {date}», `snapshot.school[locale]` and partner names as `Tag`s (no seal images in P5), «Подтверждено: {school}», the code `tracking-code`, the status pill.

**6.2.13 `/admin` (P2's bento)** · add «Статистика» per active school (`stats(school.id)`: participants, hours, works, certificates; queues). Users by role: extend P2's users-by-role `StatTile`s (five roles, each a `count: 'exact', head: true` query on `profiles`; add any role P2 left out) and give that block the test id `admin-users-by-role` instead of adding a second block. Test ids `admin-stats-school` (+ `data-id`), `admin-users-by-role`.

**6.2.14 `/` (portal)** · `getPortalCounters()` in `src/features/stats/queries.ts` calls `stats()` and returns `null` unless `volunteer_hours`, `projects + research` and `initiatives` are each ≥ 10 (`shouldShowCounters`, pure); render the strip (`portal-counters`) only then, on desktop (≥ 1200 px) only, as the white `text-heading` line in the `SplitLayout` panel's quiet zone (docs/02 §7.1); nothing renders below 1200 px. The strip is P5's alone (P2 renders no counters on `/`).

**6.2.15 `/projects/[id]` (P4's owner view)** · when the author reads `is_hidden` with `hidden_reason = 'reports'`, show `Notice` warning «Работа временно скрыта: на неё пожаловались. Школа проверит и решит.»; keep P4's moderation copy for `moderation`.

**6.2.15a `/projects?seg=works&chip=mine` (P4's tab)** · at ≥ 1200 px render «Мои» as the extended `DataTable` (title, type, status pill, updated; row → `/projects/[id]`; docs/02 §7.9); cards stay below 1200 px (`my-works-table`). P4 hands this over in its §3 and §11.

**6.2.16 Notifications (P3's renderer)** · register five kinds in P3's `kinds.ts` with their art and `.title` + `.body` keys: `work.reviewed` (`clipboard`), `work.needs_revision` (`highlighter`), `work.hidden` (`shield`), `report.new` (`shield`), `report.resolved` (`shield`); `report.new` renders its reason code through P4's per-reason keys `common.report.reason.<code>`. P4's `createReport` adjustment is in §5.6.

## 7. Copy (i18n)

Add RU first, then EN and KK; every new KK string goes to `messages/kk.review.md` under «P5» (⚑ = least certain). Reuse the docs/01 §11 keys that already exist (`teacher.inbox.*`, `teacher.review.*`, `teacher.school.*`, `committee.*`, `certificates.*`, `projects.status.*`, `projects.round`, `privacy.viewers`, `privacy.preview`, `privacy.committeeNote`, `home.downloadPortfolio`, `search.empty`, `errors.workUnavailable`, `common.report.*`, `verify.title`, `verify.submit`) and add the docs/01 §11.11 bodies `notifications.work_reviewed.body`, `.work_needs_revision.body`, `.work_hidden.body`, `.report_new.body`, `.report_resolved.body` with the titles of the table below (P3's renderer shows a title and a body). Add only keys the code uses (`pnpm i18n:check` fails on unused ones). Plurals: RU `one/few/many/other`, KK and EN `one/other`.

| Key | RU | KK | EN |
|---|---|---|---|
| `teacher.inbox.title` | Входящие | Кіріс ⚑ | Inbox |
| `teacher.inbox.ctaConfirm` · `.ctaCreate` · `.mark` | Подтвердить участников · Создать акцию · Отметить | Қатысушыларды растау · Акция құру · Белгілеу | Confirm participants · Create an action · Mark |
| `teacher.inbox.team` | Команда из {n} | {n} адамдық команда ⚑ | Team of {n} |
| `teacher.inbox.age` | `{days, plural, =0 {сегодня} one {# день} few {# дня} many {# дней} other {# дня}}` | `{days, plural, =0 {бүгін} other {# күн}}` | `{days, plural, =0 {today} one {# day} other {# days}}` |
| `teacher.inbox.oldest` | Дольше всех ждёт: {age} | Ең ұзақ күткені: {age} ⚑ | Longest wait: {age} |
| `teacher.inbox.confirmRow` | {n} отмечены · грамоты ещё не выданы | {n} белгіленді · мадақтамалар әлі берілмеді ⚑ | {n} marked · certificates not issued yet |
| `teacher.inbox.needsCurator` | ждёт куратора | куратор күтуде ⚑ | needs a curator |
| `teacher.review.title` · `.panelTitle` | Проверка · Оценка работы | Тексеру · Жұмысты бағалау | Review · Mark the work |
| `teacher.review.commentForStudent` | Комментарий для ученика | Оқушыға пікір | Comment for the student |
| `teacher.review.defenceDate` · `.defenceHelper` | Дата защиты · Ученик получит грамоту автоматически. | Қорғау күні · Оқушы мадақтаманы автоматты түрде алады. | Defence date · The student gets a certificate automatically. |
| `teacher.review.recordDefence` · `.saved` | Отметить защиту · Оценка сохранена | Қорғауды белгілеу · Баға сақталды | Record the defence · Mark saved |
| `teacher.review.withdrawn` | Работа отозвана автором | Автор жұмысты қайтарып алды | The author withdrew the work |
| `teacher.review.files` · `.about` · `.previous` | Файлы · О работе · Прошлый отзыв · {date} | Файлдар · Жұмыс туралы · Алдыңғы пікір · {date} ⚑ | Files · About the work · Previous feedback · {date} |
| `teacher.review.seg.waiting` · `.mine` · `.done` | Ждут · Мои · Готово | Күтуде · Менікі · Дайын | Waiting · Mine · Done |
| `teacher.review.queue` | Очередь ({n}) | Кезек ({n}) | Queue ({n}) |
| `teacher.review.filter.type` · `.subject` · `.grade` · `.round` | Тип · Предмет · Класс · Раунд | Түрі · Пән · Сынып · Раунд | Type · Subject · Grade · Round |
| `teacher.review.emptyBody` | Новые работы появятся здесь. | Жаңа жұмыстар осында шығады. | New works show up here. |
| `teacher.review.markRequired` · `.commentRequired` | Поставьте оценку от 1 до 5. · Напишите комментарий для ученика. | 1-ден 5-ке дейін баға қойыңыз. · Оқушыға пікір жазыңыз. | Choose a mark from 1 to 5. · Write a comment for the student. |
| `teacher.review.dateInFuture` · `.dateBeforeSubmit` | Дата защиты не может быть в будущем. · Дата защиты не может быть раньше отправки работы. | Қорғау күні болашақта болмауы керек. ⚑ · Қорғау күні жұмыс жіберілгеннен ерте болмауы керек. ⚑ | The defence date can't be in the future. · The defence date can't be before the work was submitted. |
| `teacher.school.reports` | Жалобы | Шағымдар | Reports |
| `teacher.school.reportCount` | `{n, plural, one {# жалоба} few {# жалобы} many {# жалоб} other {# жалобы}}` | `{n} шағым` | `{n, plural, one {# report} other {# reports}}` |
| `teacher.school.hideReason` | Причина (увидит автор) | Себебі (авторға көрінеді) ⚑ | Reason (the author will see it) |
| `teacher.school.hideTitle` · `.hideBody` | Скрыть работу? · Её увидят только автор и учителя школы. Автор узнает причину. | Жұмысты жасыру керек пе? · Оны тек автор мен мектеп мұғалімдері көреді. Автор себебін біледі. ⚑ | Hide this work? · Only the author and the school's teachers will see it. The author sees the reason. |
| `teacher.school.keepTitle` · `.keepBody` | Оставить как есть? · Жалобы закроются, их авторы получат ответ. | Өзгеріссіз қалдыру керек пе? ⚑ · Шағымдар жабылады, авторлары жауап алады. ⚑ | Keep it as it is? · The reports close and their authors get an answer. |
| `teacher.school.open` | Открыть | Ашу | Open |
| `teacher.school.target.work` · `.initiative` · `.team` · `.hackathon` · `.profile` | Работа · Акция · Команда · Хакатон · Профиль | Жұмыс · Акция · Команда · Хакатон · Профиль | Work · Action · Team · Hackathon · Profile |
| `teacher.school.held` · `.hiddenByReports` | Скрыта с витрины до решения · Скрыта и из ленты школы до решения | Шешім шыққанша витринадан алынды ⚑ · Шешім шыққанша мектеп лентасынан да жасырылды ⚑ | Off the showcase until you decide · Also hidden from the school feed until you decide |
| `stats.toDate` · `.activity` · `.queues` · `.title` | Всего на сегодня · Активность · Очереди · Статистика | Бүгінгі жалпы көрсеткіш ⚑ · Белсенділік · Кезектер · Статистика | Totals to date · Activity · Queues · Statistics |
| `stats.students` · `.teachers` · `.participants` · `.volunteerHours` · `.initiatives` | Ученики · Учителя · Участники · Часы волонтёрства · Акции | Оқушылар · Мұғалімдер · Қатысушылар · Волонтерлік сағаттар · Акциялар | Students · Teachers · Participants · Volunteer hours · Actions |
| `stats.projects` · `.research` · `.certificates` · `.hackathons` · `.works` | Проекты · Ресерчи · Грамоты · Хакатоны · Работы | Жобалар · Зерттеулер · Мадақтамалар ⚑ · Хакатондар · Жұмыстар | Projects · Research · Certificates · Hackathons · Works |
| `stats.dau` · `.wau` · `.mau` | Активны сегодня · За 7 дней · За 30 дней | Бүгін белсенді ⚑ · 7 күнде · 30 күнде | Active today · Last 7 days · Last 30 days |
| `stats.pendingReviews` · `.pendingTeachers` · `.unverifiedStudents` · `.pendingProposals` · `.openReports` | Ждут проверки · Учителя ждут подтверждения · Ученики ждут подтверждения · Предложения учеников · Открытые жалобы | Тексеруді күтуде · Мұғалімдер растауды күтуде · Оқушылар растауды күтуде · Оқушылар ұсыныстары · Ашық шағымдар | Waiting for review · Teachers waiting · Students waiting · Student proposals · Open reports |
| `stats.usersByRole` | Пользователи по ролям | Рөлдер бойынша пайдаланушылар ⚑ | Users by role |
| `committee.title` | Поиск учеников | Оқушыларды іздеу | Find students |
| `committee.count` | `{n, plural, one {# ученик} few {# ученика} many {# учеников} other {# ученика}}` | `{n} оқушы` | `{n, plural, one {# student} other {# students}}` |
| `committee.countAtLeast` | {n}+ учеников | {n}+ оқушы | {n}+ students |
| `committee.filter.direction` · `.skills` · `.topics` · `.achievements` · `.hours` · `.grade` · `.school` | Направление · Навыки · Темы ресерчей · Подтверждённые достижения · Часы · Класс · Школа | Бағыт · Дағдылар · Зерттеу тақырыптары · Расталған жетістіктер · Сағат · Сынып · Мектеп | Direction · Skills · Research topics · Verified achievements · Hours · Grade · School |
| `committee.filter.defendedProject` · `.hoursFrom` | Защищённый проект · от {n} ч | Қорғалған жоба · {n} сағаттан бастап | Defended project · {n}+ h |
| `committee.intro` | Видны только ученики, которые открыли профиль для комиссий, и только проверенные школой данные. Каждый просмотр записывается: ученик видит название вуза. | Тек профилін комиссияларға ашқан оқушылар және мектеп растаған деректер ғана көрінеді. Әр қарау тіркеледі: оқушы ЖОО атауын көреді. | You only see students who opened their profile to committees, and only school-verified data. Every view is logged: the student sees your university's name. |
| `committee.verifiedBySchool` · `.shortlistRemove` · `.allVerified` | Проверено школой · Убрать из шортлиста · Все данные подтверждены школой | Мектеп растаған · Іріктелгендерден алып тастау ⚑ · Барлық деректерді мектеп растаған | Verified by the school · Remove from shortlist · All data is verified by the school |
| `committee.sections.research` · `.projects` · `.certificates` · `.volunteering` | Ресерчи · Проекты · Грамоты · Волонтёрство | Зерттеулер · Жобалар · Мадақтамалар · Волонтерлік | Research · Projects · Certificates · Volunteering |
| `committee.volunteerSummary` | `{hours} ч · {n, plural, one {# акция} few {# акции} many {# акций} other {# акции}} · с {month}` | `{hours} сағ · {n} акция · {month} бастап` ⚑ | `{hours} h · {n, plural, one {# action} other {# actions}} · since {month}` |
| `committee.contactsNote` · `.teamWork` | Контакты не показываются. Связаться можно через школу. · Командная работа | Байланыс деректері көрсетілмейді. Мектеп арқылы хабарласуға болады. · Командалық жұмыс | Contacts aren't shown. Reach the student through the school. · Team work |
| `committee.verifiedBy` | Проверено: {name} · {school} · {date} | Тексерген: {name} · {school} · {date} ⚑ | Verified by {name} · {school} · {date} |
| `committee.note` · `.noteHelper` · `.remove` · `.export` | Заметка · Видите только вы. До 200 символов. · Убрать · Экспорт | Жазба · Тек сіз көресіз. 200 таңбаға дейін. · Алып тастау · Экспорт | Note · Only you see it. Up to 200 characters. · Remove · Export |
| `committee.shortlistStrip` | `Шортлист · {n, plural, one {# ученик} few {# ученика} many {# учеников} other {# ученика}}` | `Іріктелгендер · {n} оқушы` ⚑ | `Shortlist · {n, plural, one {# student} other {# students}}` |
| `committee.empty` · `.emptyBody` | Пока нет открытых профилей. · Видны только ученики, которые открыли профиль для комиссий. | Әзірге ашық профиль жоқ. · Тек профилін комиссияларға ашқан оқушылар көрінеді. | No open profiles yet. · You only see students who opened their profile to committees. |
| `committee.filteredEmpty` · `.filteredEmptyBody` · `.resetFilters` | Никого не нашли. · Измените фильтры. · Сбросить фильтры | Ешкім табылмады. · Сүзгілерді өзгертіңіз. · Сүзгілерді тазарту | Nobody found. · Change the filters. · Reset filters |
| `committee.shortlistEmptyBody` | Отмечайте учеников звёздочкой в поиске. | Іздеуде оқушыларды жұлдызшамен белгілеңіз. | Star students in search. |
| `committee.preview.notice` · `.hiddenNotice` | Так твой профиль видит приёмная комиссия. · Сейчас комиссии тебя не видят. Включить показ можно в настройках. | Қабылдау комиссиясы профиліңді осылай көреді. ⚑ · Қазір комиссиялар сені көрмейді. Көрсетуді баптауларда қосуға болады. ⚑ | This is how admissions committees see your profile. · Committees can't see you right now. You can turn this on in settings. |
| `privacy.viewersEmpty` · `.viewerAdmin` | Пока никто не смотрел. · Администратор {brand} | Әзірге ешкім қараған жоқ. · {brand} әкімшісі | Nobody has viewed it yet. · {brand} administrator |
| `export.title` · `.format` · `.download` | Экспорт · Формат · Скачать | Экспорт · Формат · Жүктеу | Export · Format · Download |
| `export.scope.shortlist` | `Шортлист — {n, plural, one {# ученик} few {# ученика} many {# учеников} other {# ученика}}` | `Іріктелгендер — {n} оқушы` ⚑ | `Shortlist — {n, plural, one {# student} other {# students}}` |
| `export.scope.portfolio` · `.participants` | Моё портфолио · Участники: {title} | Менің портфолиом · Қатысушылар: {title} | My portfolio · Participants: {title} |
| `export.downloadList` · `.preparing` · `.done` | Скачать список (XLSX) · Готовим файл… · Файл скачан | Тізімді жүктеу (XLSX) · Файлды дайындап жатырмыз… · Файл жүктелді | Download the list (XLSX) · Preparing the file… · File downloaded |
| `export.footnote` | Только проверенные данные, без контактов. Каждая выгрузка записывается. | Тек расталған деректер, байланыссыз. Әр жүктеу тіркеледі. | Verified data only, no contacts. Every export is logged. |
| `export.pdf.title` · `.generated` | Портфолио · Сформировано {date} | Портфолио · Жасалған күні: {date} ⚑ | Portfolio · Generated {date} |
| `export.pdf.hours` · `.hoursYear` · `.hoursTotal` | Волонтёрские часы · В этом учебном году: {hours} ч · Всего: {hours} ч | Волонтерлік сағаттар · Осы оқу жылында: {hours} сағ · Барлығы: {hours} сағ | Volunteer hours · This school year: {hours} h · Total: {hours} h |
| `export.pdf.works` · `.reviewedOn` · `.defended` | Проверенные работы · Проверено {date} · Защищено | Тексерілген жұмыстар · Тексерілді: {date} · Қорғалды | Reviewed works · Reviewed {date} · Defended |
| `export.pdf.certificates` · `.verifyAt` · `.empty` · `.page` | Грамоты · Проверить: {url} · Пока нет записей. · Стр. {n} из {total} | Мадақтамалар · Тексеру: {url} · Әзірге жазба жоқ. · {total} беттің {n}-і ⚑ | Certificates · Verify: {url} · Nothing here yet. · Page {n} of {total} |
| `export.columns.fullName` · `.grade` · `.school` · `.hours` · `.reviewedWorks` · `.certificateCodes` · `.note` | ФИО · Класс · Школа · Часы · Проверенные работы · Коды грамот · Заметка | Аты-жөні · Сынып · Мектеп · Сағат · Тексерілген жұмыстар · Мадақтама кодтары · Жазба | Full name · Grade · School · Hours · Reviewed works · Certificate codes · Note |
| `export.filename.portfolio` · `.shortlist` · `.participants` | Портфолио · Шортлист · Участники | Портфолио · Іріктелгендер ⚑ · Қатысушылар | Portfolio · Shortlist · Participants |
| `export.columns.status` · `.attendance` · `.section` · `.title` · `.date` · `.type` · `.code` · `.kind` | Статус · Отметка · Раздел · Название · Дата · Тип · Код · Вид | Мәртебе · Белгі · Бөлім · Атауы · Күні · Түрі · Код · Мадақтама түрі | Status · Attendance · Section · Title · Date · Type · Code · Kind |
| `search.placeholder` · `.recent` · `.minChars` · `.found` | Акции, работы, хакатоны · Недавние · Нужно хотя бы 2 символа. · Найдено: {n} | Акциялар, жұмыстар, хакатондар · Соңғы іздеулер ⚑ · Кемінде 2 таңба керек. ⚑ · Табылды: {n} | Actions, works, hackathons · Recent · Type at least 2 characters. · Found: {n} |
| `search.sections.all` · `.initiatives` · `.works` · `.hackathons` · `.teams` · `.profiles` | Всё · Волонтёрство · Работы · Хакатоны · Команды · Люди | Барлығы · Волонтерлік · Жұмыстар · Хакатондар · Командалар · Адамдар | All · Volunteering · Works · Hackathons · Teams · People |
| `certificates.title` · `.seg.all` · `.seg.volunteer` · `.seg.projects` · `.seg.hackathons` | Грамоты · Все · Волонтёрство · Проекты · Хакатоны | Мадақтамалар ⚑ · Барлығы · Волонтерлік · Жобалар · Хакатондар | Certificates · All · Volunteering · Projects · Hackathons |
| `certificates.sheetTitle.participation` · `.volunteer_hours` · `.project_defense` · `.hackathon` · `.award` | Грамота за участие · Грамота за волонтёрские часы · Грамота за защиту проекта · Грамота за хакатон · Награда | Қатысқаны үшін мадақтама ⚑ · Волонтерлік сағаттар үшін мадақтама ⚑ · Жоба қорғағаны үшін мадақтама ⚑ · Хакатон мадақтамасы ⚑ · Марапат | Certificate of participation · Volunteer hours certificate · Project defence certificate · Hackathon certificate · Award |
| `certificates.issuedOn` · `.hoursValue` | Выдана {date} · {hours} ч | Берілген күні: {date} ⚑ · {hours} сағ | Issued {date} · {hours} h |
| `notifications.work_reviewed.title` · `.work_needs_revision.title` (docs/02 §7.30) | Работа проверена · Нужна доработка | Жұмыс тексерілді · Пысықтау керек | Your work was reviewed · Needs changes |
| `notifications.work_hidden.title` · `.report_new.title` · `.report_resolved.title` | Работа скрыта · Новая жалоба · Жалоба рассмотрена | Жұмыс жасырылды · Жаңа шағым · Шағым қаралды | Work hidden · New report · Report reviewed |
| `errors.cannot_report_own` | На своё пожаловаться нельзя. | Өзіңнің жұмысыңа шағымдана алмайсың. ⚑ | You can't report your own content. |
| `projects.hidden.reports` | Работа временно скрыта: на неё пожаловались. Школа проверит и решит. | Жұмыс уақытша жасырылды: оған шағым түсті. Мектеп тексеріп, шешім қабылдайды. ⚑ | Your work is temporarily hidden after a report. The school will check it and decide. |
| `portal.stats.hours` · `.works` · `.actions` (the namespace P1 used for the portal) | `{n, plural, one {# час} few {# часа} many {# часов} other {# часа}}` · `{n, plural, one {# работа} few {# работы} many {# работ} other {# работы}}` · `{n, plural, one {# акция} few {# акции} many {# акций} other {# акции}}` | `{n} сағат` · `{n} жұмыс` · `{n} акция` | `{n, plural, one {# hour} other {# hours}}` · `{n, plural, one {# work} other {# works}}` · `{n, plural, one {# action} other {# actions}}` |

Address teachers and committee members with «вы», students with «ты» (docs/02 §8.2); RU copy stays gender-neutral.

## 8. Security, privacy and performance checklist for this phase

- [ ] RLS (N8): Δ5 applied; test `095` proves committees read no `works`, `work_files` or `certificates` rows, teachers read only their own reports and cannot moderate, students get no people from search.
- [ ] Marks (R6): `last_grade` and review marks render only for staff, the author and the team; no mark in `committee_student_detail`, committee pages, the student preview, PDFs, CSV or XLSX (grep the export code for `grade` and `last_grade`).
- [ ] Legal names (N6): only on teacher screens, the audited committee page and exports, the student's own preview and portfolio; search results, cards and the shortlist show display names.
- [ ] No contacts anywhere: no email or phone column in any select or export; staff screens never read `profile_private.email` or `phone`.
- [ ] Minors (N9): committee search never lists a student without `committee_visible`; grade 5–8 students get no committee rows; search never lists people to students; report details reach only the school_admin; the reported person never learns who reported.
- [ ] Audit: every committee portfolio open and export goes through `committee_student_detail`; the student sees institution and date; the preview and the shortlist page never call it.
- [ ] Input validation: zod on every action and on route query and path parameters; the date of a defence validated client-side and by the RPC.
- [ ] Exports: `Cache-Control: private, no-store`, `X-Robots-Tag: noindex, nofollow`, `Content-Disposition: attachment` with neutral file names; CSV BOM + formula guard; at most 50 shortlist students and 5,000 participants.
- [ ] Analytics: only `work_reviewed`, `certificate_issued`, `search_performed`, `portfolio_viewed`, `export_created` with whitelisted props (add them to P1's whitelist if missing); never queries, names, notes, titles or codes.
- [ ] Device data: `qadam:search:recent` and `qadam:committee:intro` start with `qadam:` so sign-out clears them.
- [ ] Rate limits: `committee_student_detail` 300/h (a 429 shows the error state), `report` 10/day.
- [ ] No secret key, no `dangerouslySetInnerHTML`; work links render with `rel="noopener noreferrer nofollow ugc"` and only `http(s)`.
- [ ] Bundle: `pdf-lib`, `@pdf-lib/fontkit` and `write-excel-file` are imported only by route handlers and `src/lib/pdf|xlsx` (`server-only`); no client chunk grows by more than 10 KB gzip per new route (check `pnpm build` output).
- [ ] Performance: inbox, review and committee loaders run independent reads with `Promise.all`; typical search answers < 500 ms on 4G; signed URLs are created on demand (10 minutes).
- [ ] `noindex` on every new page (the root default); `/search`, `/teacher`, `/committee` already disallowed in `robots.ts`.

## 9. Tests and verification

### 9.1 Vitest (`tests/unit/`)
- `csv.test.ts`: BOM, quoting of `,` `"` and newlines, formula guard for `=`, `+`, `-`, `@`, tab and CR.
- `almaty.test.ts` (extend P3's file): `almatyToday` and `almatyDayRange` around midnight Asia/Almaty (18:59 vs 19:00 UTC); P3 already covers `schoolYearStart` around 1 September.
- `inbox.test.ts`: `pickPrimary` priority (reviews → confirmations → create), `waitingDays`, `roundOf`, `isCurator` (creator, approver, school_admin, other teacher).
- `review-schema.test.ts`: mark required for «Проверено», comment for «Нужна доработка», no mark needed for a later defence, future dates refused.
- `result-href.test.ts`: every cell of the §6.2.10 table.
- `committee-filters.test.ts`: `parseCommitteeQuery` ↔ `serializeCommitteeQuery` round trip; `toRpcArgs` maps the key `ecology` to `['ecology', 'экология']` (key + RU/KK/EN labels, lower-cased, deduplicated), hours and grade bounds, `project_defense`.
- `portfolio-model.test.ts`: `fromCommitteeDetail` keeps no `grade` of works or certificates and builds «с {month}» from the oldest `hours_by_initiative` row.
- `portal-counters.test.ts`: `shouldShowCounters` only when all three ≥ 10.
- `certificate-code.test.ts`: `normalizeCertificateCode` («qdm 7f3k-9x2m», «QDM7F3K9X2M», «7F3K9X2M», I/L→1, O→0, invalid → null).
- `export-http.test.ts`: `Content-Disposition` with an ASCII name and an encoded Cyrillic name.
- `portfolio-pdf.test.ts` (`@vitest-environment node`): `renderPortfolioPdf` returns bytes starting with `%PDF`, handles «Әлем · Қадам · Ұстаз · Үміт · Іскер», adds pages for 60 hour rows, and the committee variant contains the watermark string on every page (inspect with `PDFDocument.load`).

### 9.2 Database
- `pnpm db:reset && pnpm db:test`: every file green, including `095-committee-moderation.sql` (45 assertions).
- `pnpm db:advisors`: only the expected lints (docs/03 §7.5).
- `pnpm smoke:rls` still green (its committee checks read `profiles` and `profile_private`, unchanged by Δ5).

### 9.3 Playwright (`tests/e2e/`, projects Mobile Chrome, Mobile Safari, Desktop Chrome; run after `pnpm db:reset`)
Use the seeded `storageState` fixtures (`aru`, `teacher`, `zavuch`, `committee`, `admin`); for the author's side use a helper `tests/e2e/helpers/db.ts` that signs in as `s1@binom.test` with `SEED_PASSWORD` through supabase-js against the local stack (reuse P2's helper if one exists). Specs mutate data: mark each `test.describe.configure({ mode: 'serial' })`.
1. `p5-teacher-review.spec.ts`: teacher `/teacher` shows `inbox-row` W3 → `inbox-primary` → `/teacher/reviews/W3` (Mobile: no tab bar) → `review-return` → `review-chip-sources` → `review-submit` → `review-status` reads «Нужна доработка» → helper: s1 calls `submit_work(W3)` → reload shows `review-round` «Раунд 2» → `review-accept` → `review-mark-4` → `review-defence-toggle` → `review-defence-date` = tomorrow shows the inline error → back to today's default → `review-submit` → toast «Оценка сохранена», status «Проверено», «Защищено» → helper: s1 reads 1 `project_defense` certificate. Then zavuch: `inbox-section-confirm` lists I3 → its row opens `/teacher/initiatives/I3`.
2. `p5-committee.spec.ts`: committee `/committee` → `committee-intro` visible → dismiss → `filter-trigger` → `filter-direction-ecology` → `filter-achievement-project_defense` → `filter-apply` → `student-card` for aru → `student-card-shortlist` (`aria-pressed=true`) → open → `portfolio-legal-name` = «Сейткали Аружан», at least one `portfolio-work`, every `portfolio-certificate` matches `/QDM-[0-9A-Z]{4}-[0-9A-Z]{4}/`, no element `work-mark` → `portfolio-download-pdf` → `download` event, `.pdf` → `/committee/shortlist` → note saved → `shortlist-export` → `export-format-xlsx` → `export-download` → `.xlsx`; CSV → `.csv`. Then aru: `/me?sheet=profile-views` shows `profile-views-row` containing «Demo University».
3. `p5-search.spec.ts`: aru `/search` «Есиль» → `search-group-works` has «Качество воды в реке Есиль»; «Тимур» → no `search-group-profiles`; reload → `search-recent-item`; teacher «Тимур» → `search-group-profiles` has «Тимур К.» without a link; committee «Аружан» → the people result's `href` is `/committee/students/10000000-0000-4000-a000-000000000005`.
4. `p5-moderation-stats.spec.ts`: helper as aru inserts a report on W2 → zavuch `/teacher/school?view=reports` → `school-report-row[data-target=W2]` → `school-report-keep` → `school-report-confirm` → the row disappears → aru `/notifications` shows «Мы посмотрели. Спасибо.»; zavuch `?view=stats` shows `stat-tile-volunteer_hours`; admin `/admin` shows `admin-users-by-role`; guest `/` has no `portal-counters`.
5. Each spec runs `@axe-core/playwright` on its main screen if P1 installed it (P7 runs the full audit).

### 9.4 Manual QA script (390×844 first, then 768 and 1440; switch RU → KK → EN on at least the inbox, the review panel and the committee page)
**Teacher — Гульнара:**
1. `/teacher`: «Ждут проверки · 1» (W3, Жанов Ербол, 10 класс), «Подтвердите участников · 1» (Уборка школьного двора, «2 отмечены…»), «Предложения учеников · 1», «Сегодня · 1» (Помощь в школьной библиотеке), «Ученики ждут подтверждения · 1»; no «Новые учителя» or «Жалобы»; the «Входящие» tab has a dot.
2. «Начать проверку» → focused screen without the tab bar; the W3 link opens in a new tab.
3. «На доработку» with an empty comment → inline error; chip «Добавь источники» → submit → «Сохранено».
4. After s1 resubmits (helper or SQL), reload: «Раунд 2» and the previous feedback.
5. «Принять работу» → mark 4 → «Защита проведена» → tomorrow → error; today → «Оценка сохранена»; «Защищено» shows; «Следующая работа» is hidden (none left). (After `pnpm db:reset` the seed's works were created «today», so earlier dates are refused on resubmitted works: a seed artefact, not a bug.)
6. `/teacher/reviews` «Готово» lists the decisions; filters survive Back.
7. Inbox «Ученики ждут подтверждения» → «Не наш ученик» → `ConfirmSheet` → the row leaves; Ерасыл disappears from the queue.
8. `/search` «Тимур» → «Люди» › «Тимур К.» (no link); «Есиль» → opens `/teacher/reviews/W1` (reviewed: soft «Вернуть на доработку» + ink «Отметить защиту»).
9. 1440: inbox bento; review screen in three panes; 768: rail, single column.

**School_admin — Айдос:**
1. `/teacher`: «Подтвердите участников · 2» (Сбор макулатуры «1 отмечены…», then Уборка школьного двора «2 отмечены…»), «Новые учителя · 1» (Нурлан Ахметович).
2. Open the Сбор макулатуры row → P3 page → confirm → back: the I3 row leaves and I7 stays («Подтвердите участников · 1»); dana has a certificate.
3. Have aru report W2 through P4's «Пожаловаться» → «Жалобы · 1» in the inbox → `?view=reports` → «Оставить» → gone; aru sees «Мы посмотрели. Спасибо.».
4. Report W2 again (another student) → «Скрыть» with a reason → dana sees the reason in her notification and the notice on `/projects/W2`.
5. `?view=stats` numbers equal `select public.stats('00000000-0000-4000-a000-000000000001')`.
6. `/teacher/initiatives/I3` → «···» → «Скачать список (XLSX)» → opens in Excel or Numbers with Cyrillic intact and no contact columns; CSV too.

**Committee — Динара:**
1. `/committee` → the intro notice → dismiss → it stays dismissed after reload.
2. Filters «Экология» + «Защищённый проект» → «Аружан С.», «9 класс · Школа BINOM», counts; adding «от 10 ч» empties the list (aru has 2 h) with «Никого не нашли.».
3. Open her: «Сейткали Аружан», W1 and W6 without marks, certificate codes, «2 ч · 1 акция · с {month}», the contacts footnote.
4. Open a file of a work you uploaded through P4 (seed file rows have no stored object: expect the load-error toast for those).
5. Star → `/committee/shortlist` → note → «Экспорт» XLSX and CSV.
6. «Скачать PDF» → watermark on every page; with the UI in KK the PDF strings are Kazakh and every letter renders.
7. Tab «Проверить» → `/verify` inside the committee shell; entering a code navigates to `/verify/QDM-…` (404 until P7: expected).
8. 1440: `MasterDetail` with the preview pane; no export button on the search table.

**Student — Аружан:**
1. `/search` «Тимур» → no «Люди»; «Есиль» → her work → `/projects/W1`.
2. `/me` → «Скачать портфолио (PDF)» → PDF (school-year and lifetime hours, works, certificates with verify URLs, no marks) and XLSX.
3. «Кто смотрел мой профиль» → «Demo University · {date}»; «Как меня видит комиссия» → the committee's content, no marks.
4. `/me/certificates` → cards; tap → the sheet (no PDF button yet).
5. As `erasyl` (grade 7): the two committee rows are absent.

**Guest:** `/` shows no counter strip with seed data; `/search` redirects to `/login?next=/search`; a held work is absent from `/explore`.

**Admin:** `/admin` per-school numbers and users by role match `select role, count(*) from public.profiles group by role`.

### 9.5 Commands that must pass
```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm i18n:check && pnpm build
pnpm db:reset && pnpm db:test && pnpm db:advisors && pnpm db:types
pnpm smoke:rls
pnpm test:e2e
```

## 10. Definition of done

- [ ] Δ5 `20261218000100_committee_moderation.sql` applied locally; section 9 built from the live Δ4 bodies; `095-committee-moderation.sql` and every earlier pgTAP file green; advisors clean; types regenerated.
- [ ] **F3.4** review interface: queue, statuses «На проверке» / «Проверено» / «Нужна доработка», mark and comment, reopen (P5-S2, S3, S6).
- [ ] **FLOW3** teacher flow: inbox → files → mark and comment → (P3) confirm the list from the inbox → certificates (P5-S1, S3, S5).
- [ ] **F4.1** (touch): a defence with a date creates `project_defense` rows with `defended_on` (P5-S4); confirmation rows from P3 reachable from the inbox.
- [ ] **ROLE3** teacher cabinet usable by a verified teacher and a school_admin (inbox, reviews, reports, statistics) (P5-S1–S8, S15).
- [ ] **FLOW4 / ROLE4 / F1.3** committee: search with the seven filters, the audited verified portfolio, shortlist (P5-S9–S11, S21).
- [ ] **F5.4** exports: committee portfolio PDF with watermark, shortlist CSV/XLSX, participants CSV/XLSX, own portfolio PDF/XLSX; no contacts, no marks, audited where docs require (P5-S12, S13, S16, S17).
- [ ] **F5.1** global search with role-aware people results and working links for every role (P5-S14).
- [ ] **F5.3** statistics for the school_admin, the admin and the portal (P5-S15, S18).
- [ ] **D4** demo script of §2 runs end to end locally after `pnpm db:reset`, at 390 × 844 (device emulation) and at 1440 (the seed accounts exist only locally).
- [ ] **P4 hand-off:** «Мои» works render as a `DataTable` at ≥ 1200 px (`my-works-table`), cards below.
- [ ] Moderation (N9): holds, auto-hide, limits, the school_admin queue (P5-S7, S8); student transparency and certificate cards (P5-S19, S20).
- [ ] All acceptance criteria of §4 pass; Vitest, Playwright (three projects) and the manual QA script per role pass.
- [ ] `pnpm lint`, `typecheck`, `test`, `i18n:check`, `build` green; KK strings listed in `messages/kk.review.md`.
- [ ] Lighthouse mobile accessibility ≥ 95 on `/teacher`, `/committee` and `/search` (scores recorded in `PROGRESS.md`); DevTools › Application › Manifest still shows the app installable; no new console errors.
- [ ] Screenshots saved to `docs/screens/P5/`: `teacher-inbox-390.png`, `teacher-review-390.png`, `review-panel-390.png`, `teacher-review-1440.png`, `school-reports-390.png`, `school-stats-768.png`, `committee-search-390.png`, `committee-search-1440.png`, `committee-student-390.png`, `shortlist-export-390.png`, `search-390.png`, `me-certificates-390.png`, `portfolio-pdf-page1.png`.
- [ ] `PROGRESS.md` › P5 updated: what was built, the discrepancies resolved in §0 (items 1–13) and any merges of live function bodies under Decisions, known gaps (e.g. seed files without stored objects, `/verify/[code]` pending P7, no typo-tolerant search until Stage 2), how to demo (§2), and the §11 hand-off copied in.
- [ ] Staging (§0 Release): on the owner's go, Δ5 pushed to `qadam-staging` (`--dry-run`, then `--yes`; `--include-all` only if P6 ran first), `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF` shows `20261218000100`, and the pull request's Vercel preview checked at 390 × 844.
- [ ] Production (§0 Release): on the owner's second go, the same push to `qadam-prod` with `.env.prod.local`, before the owner merges.

## 11. Hand-off to P6 (or P7)

**P6 can rely on** (when P6 runs after P5): `src/lib/csv.ts` (`toCsv`) and the export helpers `src/features/export/http.ts` and `download.ts` (the campaign CSV route can return through `exportResponse`); `StatTile` and `DataTable` (P2's, extended to the docs/02 spec); the `/teacher/school` view chips with room for «Кампании» (`?view=campaigns`, P6); `almatyToday` and `almatyDayRange` in P3's `src/lib/almaty.ts`; Δ5 changes nothing P6 depends on: campaign tables and coupon RPCs are untouched, and Δ5 leaves test 001's guest allowlist unchanged (9 names, or 10 if P6 already ran), so a later Δ6 still grows it from 9 to 10.

**P7 picks up:**
- `CertificateCard` and the `/me/certificates` detail sheet: add «Скачать PDF» (`/api/certificates/[code]/pdf`), «Скопировать ссылку проверки», «Показать QR»; `project_defense` snapshots carry `defended_on` for the PDF.
- `(verify)/layout.tsx` and the minimal `/verify` form (`goToCertificate`, `normalizeCertificateCode` in `src/features/certificates/code.ts`): build `/verify/[code]`, «Как это работает», the committee's «last 10 checks», and turn committee portfolio certificate rows into the verify sheet.
- PDF fonts (`assets/fonts/*.pdf.ttf`, `src/lib/pdf/fonts.ts`) and `outputFileTracingIncludes` for `/api/export/**`: add the `/api/certificates/**` key and `assets/pdf/qadam-logo.png`.
- Notifications: Telegram templates for `work.reviewed`, `work.needs_revision`, `work.hidden`, `report.new` (payload `reason`; `bullying` ignores quiet hours in `claim_telegram_batch`), `report.resolved` (in-app only per docs/01 N-26); the `staff_nudges` job for `review.overdue` (N-36) and `confirm.pending` (N-37) with their copy.
- Partner seal images on certificate cards and sheets once `/admin/partners` uploads exist.
- The full axe and keyboard audit of every P5 route (docs/02 §9).
