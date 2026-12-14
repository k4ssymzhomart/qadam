# P4 · Projects, research, teams and hackathons

> P4 builds the second half of the student flow (FLOW2): a student publishes a project or a research paper with files and links that go straight from the browser to Supabase Storage, decides how the work is signed (pseudonym by default, N5) and who sees it, sends it to a teacher («На проверке») and fixes it after «Нужна доработка»; opens a team call with the roles the project needs and accepts applicants; a teacher announces a hackathon, teams register and hand in final materials, and the organiser follows teams and materials up to `judging`. Guests get the read-only showcase `/explore` with reviewed public works and public actions only, never people (ROLE1, N6). The database half is Δ4 (docs/03 §6.7): a public author label that keeps grades 5–8 under a pseudonym on every public surface (R7), neutral file labels, the 8-person project-team cap and the 5-pending-applications cap. Without this phase nothing reaches the teacher's review queue on Day 4 (P5) and committees have no verified works to see.
> **Depends on:** P3 merged (P1, P2 and P3 in place). **Unlocks:** P5. **Time box:** ~8 focused hours (TZ day 3, second half).
> **Delivers requirements:** F3.1, F3.2, F3.3, N4, FLOW2 (projects half), ROLE1 (guest showcase), D3 (projects-and-research half); touches N5 (per-work signature), F3.4 (student side of the statuses), N6, N8, N9, G3 (events), G5.

## 0. Ground rules for the agent

- **Reading order:** read this prompt completely first (in parts), together with item 1. Then read each cited doc section or SQL file (items 2–6) when the step that needs it starts; after a context compaction, re-open them (AGENTS.md › Reading budget).
  1. `AGENTS.md` (standing rules, not repeated here) and `PROGRESS.md` (what P1–P3 really built, their recorded decisions and known gaps).
  2. `docs/00-requirements.md`: F3.1–F3.4, N4–N6, N8, N9, ROLE1, FLOW2, D3.
  3. `docs/01-product-blueprint.md`: §3.3 table C (CAP-C1–C15) and §3.4; §4.2 rows `/explore*`, `/projects*`, `/teams/[id]`, `/hackathons*`, `/teacher/hackathons`; §4.3, §4.7, §4.8; journeys J-04, J-06, J-07, J-08; §6.8 WORK, §6.9 TEAM, §6.10 HACK-01…04, §6.11 SHOW, §6.12 US-MOD-01; §7.5–§7.10; §8.3, §8.4, §8.7–§8.9; §10.2 N-14…N-18 and §10.3 N-35; copy §11.7, §11.8, §11.9 (`common.report.*`), §11.11, §11.12; §12.2 events 12 and 14–17.
  4. `docs/02-design-system.md`: §1.1–§1.4; §4.6 rows Projects, Teams, Hackathons; §4.10; §5.0.1 (which components P4 owns); §5.5.15 `FileDrop`, §5.5.16 `FileRow`, §5.6.11 `StatusPill`, §5.6.14 `VerifiedBadge`, §5.6.15 `StatusTimeline`, §5.6.17 `PartnerSeals`, §5.7.2 `WorkCard`, §5.7.3 `TeamCallCard`, §5.7.4 `HackathonCard`, §5.7.18 `FilePreview`; §6.7, §6.10, §6.11; §7.5 (Home rules 5–6, «Ищут в команду», «Мои работы»), §7.7 (guest version), §7.9–§7.13, §7.32, §7.33 rows 3–6, 16, 19, 20, §7.34 row `/teacher/hackathons`; §8.5–§8.7.
  5. `docs/03-architecture.md`: §3.2, §3.3, §3.6–§3.10; §5.13 rows `/hackathons` and `/hackathons/[id]`; §6.3 rows 13–21; §6.5; §6.7 Δ4; §6.8 `team_calls`; §7.3–§7.7; §8.6; §8.9; §8.13; §9; §12.2–§12.5; §15.2; §18.1, §18.2, §18.5, §18.6, §18.9; §19.3, §19.5.
  6. The SQL you build on: `supabase/migrations/…0300_tables.sql` (from `hackathons` to `hackathon_teams`), `…0400_helpers.sql` (`can_view_work`, `can_edit_work`, `compute_author_label`), `…0500_triggers.sql` (`works_before_write`, `teams_after_insert`, `team_members_guard`, `work_files_before_insert`, `hackathons_before_write`), `…0600_rls.sql` §7–§8, `…0900_rpc_works_teams.sql`, `…1100_rpc_read_search.sql`, `…1200_storage.sql`, `…1300_api_surface.sql`; `supabase/seed.sql` (teams, hackathon and works blocks); tests `010`, `030`, `060`.
- **Progress and resume:** when P4 starts, add `## P4 · Projects, research, teams and hackathons` to `PROGRESS.md` with the §10 checklist (unticked) and every item P1–P3 handed to P4; tick each item, with its decisions, in the commit that completes it (AGENTS.md › Progress log). A new session resumes from the first unticked item of `PROGRESS.md` › P4.
- **Library APIs:** verify before coding (Context7 or the installed sources); pins are in docs/03 §2, never upgrade a major. `@supabase/supabase-js` 2.120.0 Storage: `upload`, `remove`, `createSignedUrl(path, seconds, { download })`, `createSignedUrls(paths, seconds)` (verified in the storage-js source: `upload()` reports no progress, and `download` takes `true` or a file name). `compressorjs` 1.4.0: read `node_modules/compressorjs/README.md` (`strict` defaults to `true`, which can hand back the untouched original; §5.4 sets `strict: false`). Next.js 16.5.1 (`node_modules/next/dist/docs/`): Server Actions, `after` from `next/server`, `refresh` from `next/cache`, `params` and `searchParams` are Promises. next-intl 4.17.3: ICU `select` and `plural`. Run `pnpm add -E compressorjs@1.4.0` unless P1 already pinned it.
- Work on a branch `p4-<slug>` (e.g. `p4-projects-teams`) with a pull request (AGENTS.md › Release), in small, reviewable commits with conventional messages; run `pnpm lint && pnpm typecheck && pnpm test` before every commit and `pnpm db:reset && pnpm db:test` after the migration.
- Never commit secrets; read env from `.env.local` (template `.env.example`). The browser uses only the publishable key and the user's session; P4 never needs the secret key.
- Mobile-first: check every screen at 390 × 844 first, then 768 and 1440. Follow docs/02 exactly (tokens, components, the Split rule, 3D art from `public/art/`); no new colours, fonts, radii or shadows.
- SQL rules: docs/03 §7.6–§7.7 (null-safe predicates, `set search_path = ''`, explicit grants, a denied-path test). The migration in §5.1 is complete: write it as given, do not paste SQL from docs/03.
- **STOP and ask the owner when:** before any push to a hosted project (the Release items of §10; AGENTS.md › Release); you believe a migration beyond §5.1 is needed; `pnpm db:test` fails in a file you did not write; a P1–P3 piece this prompt relies on is missing and needs more than an hour; any change would widen what guests, students or committees can see.

## 1. Where we are

Verify every item below in `PROGRESS.md` and the code. When a small piece is missing, build the smallest version docs/02–03 describe and record it under "Known gaps" in `PROGRESS.md`.

- **P1:** Next.js 16 app with the route groups of docs/03 §3.2; the generic UI kit in `src/components/ui/` (`Sheet`, `ConfirmSheet`, `Menu`, `ChoiceTile`, `OptionRow`, `Checkbox`, `Toggle`, `Stepper`, `TextField`, `TextArea`, `SelectField`, `DateTimeField`, `ChipGroup`, `SegmentedControl`, `StepProgress`, `Notice`, `Toast`, `EmptyState`, `StatusScreen`, `ErrorSummary`, `StatusPill`, `Tag`, `Avatar`, `AvatarStack`, `ProgressBar`, `ListRow`, …) with the `/dev/ui` gallery; shells and layouts (`AppShell`, `FocusedShell`, `PublicShell`, `DetailLayout`, `SplitLayout`, `MomentLayout`, `HeroBlock`, `ActionBar`); `Art` and `public/art/*.webp`; next-intl with `messages/{ru,kk,en}.json`, `messages/kk.review.md`, `pnpm i18n:check`; `src/lib/supabase/{server,client,admin}.ts`, `src/proxy.ts`, `src/lib/errors.ts` (`ActionResult`, `dbError`), `src/lib/site-url.ts`, `src/config/{limits,subjects,nav}.ts`; `src/features/analytics/track.ts` (Δ1); the 14 migrations + Δ1 applied locally and on `qadam-staging` and `qadam-prod` (P1's Release); CI.
- **P2:** sign-in and onboarding (`/signup` reads `?src=showcase` for `signup_completed.source`); `src/lib/auth/viewer.ts` (`getViewer`, `requireViewer`, `requireRole`, `staffGate`, `roleHome`) and the layout guards of docs/03 §5.13 with `NoAccessScreen` for wrong roles (P2 C7); minimal `DataTable` and `StatTile` (P5 extends them); the «Подтверди школу» card and sheet (`submit_school_join_code`); privacy settings (pseudonym, default signature `profile_private.author_display_default`); the `/me` skeleton; `/teacher/school` with «Изменить класс» (`set_student_grade`); Δ2.
- **P3:** volunteering (`/volunteer*`; `/teacher/initiatives*` whose segmented control «Волонтёрство · Хакатоны» links to `/teacher/hackathons`); `EventCard`, `CelebrationScreen` and the initiative detail (maybe already the guest `/explore/initiatives/[id]`); the bell, `/notifications` and `NotificationItem`; `flushTelegram()` (a no-op until P7) in `src/features/notifications/telegram-fanout.ts`; `usePolling`; the Home volunteering blocks and the function that picks the Home context pill (docs/01 §4.2.1); a minimal `/me/certificates`; Δ3 (`20261217000100_volunteering_rules.sql`, which redefines `private.profiles_after_update`; P4 does not touch that function).
- **Components docs/02 §5.0.1 assigns to P4:** `FileDrop`, `FileRow` (`ui/file-drop.tsx`, `ui/file-row.tsx`), `VerifiedBadge`, `StatusTimeline`, `PartnerSeals` (`ui/…`), `WorkCard`, `FilePreview` (`works/…`), `TeamCallCard` (`teams/…`), `HackathonCard` (`hackathons/…`). If P1 already built them, complete them against the spec; otherwise create them at those paths under `src/components/` and add them to `/dev/ui`.
- **Database for this phase (applied and tested in P1):** tables `works`, `work_files`, `work_reviews`, `teams`, `team_roles`, `team_members`, `team_applications`, `hackathons`, `hackathon_teams`; the `team_calls` view; the private bucket `work-files` (20 MB per file, the N4 MIME list; read through `private.can_view_work`, write through `private.can_edit_work`); quotas in `work_files_before_insert` (20 files per work, 100 MB per uploader); every RPC in §5.3.
- **Seed (`supabase/seed.sql`; ids written `…0001` mean `…-a000-000000000001`; local password = the value on seed line 4):** hackathon «BINOM × BI Group Smart City Hack» `40000000-…0001` (registration open now − 1 d … now + 10 d, start + 12 d, materials due + 13 d, teams of 2–4, public, partner BI Group); team «Smart Astana» `30000000-…0001` (owner timur, registered; aru as «разработчик» on role `31000000-…0002`, s1; open roles «дизайнер», «аналитик»); team «Eco Coders» `30000000-…0002` (owner dana; role «разработчик» × 2; s4's pending application); works `50000000-…0001` aru's reviewed public research signed «Star-9» with one file «Отчёт.pdf», `…0002` dana's reviewed school-only project signed by name, `…0003` s1's submitted research, `…0004` s2's work in `needs_revision` («Нет раздела о целях проекта.»), `…0005` aru's draft, `…0006` timur's team project, anonymous, public, reviewed and defended. Sign-ins: `aru@binom.test`, `dana@binom.test`, `s1@binom.test`…`s4@binom.test`, `vol2@binom.test`, `erasyl@binom.test` (unverified, grade 7), `g.serikovna@binom.test` (verified teacher), `zavuch@binom.test`, `admissions@demo-university.test` (committee).

**This phase adds** Δ4 and its pgTAP file; the works builder and editor with direct uploads; the work page; the «Проекты» tab with its three segments and `/hackathons`; team calls and applications; the teacher's hackathon builder; the hackathon page with registration, final materials and the organiser panel (up to `judging`); the guest showcase; the report sheet; works and teams blocks on Home and `/me`.

## 2. Outcome

1. A guest taps «Войти как посетитель» → `/explore`: two verified works («Star-9», «Автор скрыт»), public actions and the public hackathon; no people, no marks; every page sends `noindex`.
2. aru: «Проекты» → «Новая работа» → «Ресерч», title, description, subject, tags → a PDF and a phone photo upload with progress (the photo shrinks to ≤ 1920 px and loses EXIF/GPS) → a YouTube link → signature «Псевдоним» → «В файлах нет моей фамилии» → «Отправить на проверку» → «Работа на проверке.»; she withdraws it and sends it again.
3. s2 opens her returned work, reads «Нет раздела о целях проекта.», taps «Доработать работу», fixes it and sends it again: «На проверке» · «Раунд 2».
4. s3 opens a team call (designer × 1); vol2 applies with a short message; s3 accepts; vol2 is in, the role reads «Собрано» and the call «Команда собрана».
5. Teacher Гульнара Сериковна publishes a hackathon at `/teacher/hackathons?new=1` with «Сразу открыть регистрацию»; students see the in-app notification.
6. dana accepts s4 into «Eco Coders» and registers the team for the seed hackathon; the teacher taps «Начать»; dana uploads the final materials and submits them; the teacher downloads them in the organiser panel and taps «Подвести итоги».
7. A teacher changes dana's grade to 7 and dana switches «Умная теплица» to «Открытая витрина»: `/explore` signs it «GreenHouse», schoolmates still read «Дана О.» (R7, Δ4).
8. aru reports a work; a `reports` row exists (the queue is P5).

## 3. Scope

### In scope
- Δ4 with the gap fills G1–G3 and its pgTAP file (§5.1–§5.2).
- Works: builder `/projects/new` (7 steps), editor `/projects/[id]/edit`, work page `/projects/[id]`; uploads straight to Storage with compression, progress, cancel and retry; rename, reorder, remove, cover; links; signature and visibility in every status; submit, withdraw, resubmit; delete draft; preview and download, with neutral names for masked viewers.
- The «Проекты» tab `/projects` (Работы · Команды · Хакатоны) and `/hackathons`; works and teams blocks on `/home` and `/me`.
- Teams: the team-call sheet, `/teams/[id]`, apply, withdraw, accept, decline, leave, remove a member, hand over the lead, close and reopen recruiting, edit roles.
- Hackathons: `/teacher/hackathons` (list, builder `?new=1`, editor `?edit=<id>`), `/hackathons/[id]` (student view and organiser panel; status up to `judging`), team registration and its cancellation, final materials.
- Showcase: `/explore`, `/explore/works/[id]`, `/explore/initiatives/[id]` (finish it if P3 started it).
- The «Пожаловаться» sheet and `createReport` (US-MOD-01).
- In-app copy for every notification kind P4's RPCs emit; analytics events 12 and 14–17 (docs/01 §12.2).

### Out of scope (and which later phase owns it)
- Review screen, marks, comments, defence date, review queue and teacher inbox: **P5** (Δ5). Moderation queue and the report side effects (10 per day, showcase hold, N-39): **P5** (Δ5). `/search` and the global search UI: **P5**. The desktop table view of «Мои» (docs/02 §7.9): P2 built a minimal `DataTable` and **P5** extends it; P4 keeps cards and P5 switches «Мои» to the table.
- Places 1–3, «Завершить и выдать грамоты» (`finish_hackathon`), `hackathon` and `award` certificates, every PDF: **P7** (Δ7). Telegram delivery, the daily `team.recruiting` batch (N-14), the orphan-file job: **P7**. Team size and results on the guest hackathon sheet (`showcase_hackathons` returns neither): **P7**, together with Δ7.
- Stage 2 (no column or RPC exists): jury and ratings (P2.1), a rules PDF, grade limits on hackathons and team calls, a per-image «Описание для незрячих» field, staff lowering a work's visibility, application expiry, resumable (TUS) uploads, organiser edits to a registered team's members.

## 4. User stories

Priorities follow docs/01; each story names the docs/01 story it delivers. Names in `code` are `data-testid`s (docs/03 §3.9).

### Epic A · Works (F3.1, F3.4 student side, N4, N5)

**P4-S1 · Start a work in the builder** · Must · US-WORK-01 · F3.1, FLOW2
As Аружан I want a builder with type, title, description, subject and tags so that my research is presented properly.
- **Given** `/projects/new`, **when** I pick «Ресерч» (`builder-type-research`), type a title of ≥ 5 characters and continue, **then** a `works` row with `status = 'draft'` exists (author and school set by the trigger) and the draft autosaves 5 s after typing stops, on blur and on every step change.
- **Given** a step with errors, **when** I tap «Далее» (`builder-next`), **then** its fields show inline errors: title 5–160 characters, description 100–5000 characters, a subject from the list, ≤ 5 tags of ≤ 30 characters, and ≥ 1 file or link on the files step.
- **Given** unsaved changes, **when** I tap ✕ or close the tab, **then** «Сохранить черновик?» offers «Сохранить и выйти» / «Выйти без сохранения»; without unsaved changes the builder closes at once.
- **Given** my school membership is unconfirmed, **when** I open `/projects/new`, **then** P2's «Подтверди школу» sheet opens instead of the builder and nothing is inserted.

**P4-S2 · Attach files and links** · Must · US-WORK-02 · F3.1, N4
As a student I want to upload documents and photos and add video or repository links so that the teacher sees everything.
- **Given** a PDF, DOCX, PPTX, XLSX, JPG, PNG or WebP of ≤ 20 MB, **when** I add it (`builder-file-input`), **then** it uploads from the browser straight to `work-files` under `<work_id>/<uuid>.<ext>` with a `FileRow` showing the percentage and a cancel ×; afterwards a `work_files` row holds the original name, MIME type, size and order.
- **Given** a photo, **when** it uploads, **then** it was re-encoded in the browser as JPEG with the long side ≤ 1920 px and without EXIF/GPS (check the downloaded file with `exiftool`).
- **Given** a `.mov`, `.heic`, `.svg`, `.zip` or an over-limit file, **when** I pick it, **then** «Этот файл не подойдёт: {причина}» shows and nothing uploads; a dropped connection shows «Не загрузилось» + «Повторить» on that row.
- **Given** 20 files on the work or 100 MB already used, **when** I add one more, **then** the matching error (`too_many_files`, `storage_quota_exceeded`) shows and the uploaded object is deleted again.
- **Given** a link that starts with `https://` (`builder-link-input`), **when** I add it, **then** `works.links` gets `{url, label: <domain>, kind}` with `kind` `video` (youtube.com, youtu.be, vimeo.com, rutube.ru), `repo` (github.com, gitlab.com, bitbucket.org, codeberg.org) or `other`, and the row shows the domain; `http://`, `javascript:` and an 11th link are refused.
- **Given** my files, **when** I rename one, move it up or down, remove it or tap «Сделать обложкой» on an image, **then** the change saves at once (the cover is a separate 1280 px JPEG object referenced by `works.cover_path`).

**P4-S3 · Sign each work my way** · Must · US-WORK-03, US-PRIV-01 · N5, N9
As a student I want to choose pseudonym, name or anonymous per work so that I decide how I appear.
- **Given** step 6, **when** the signature options render, **then** they read «Псевдоним ({мой псевдоним})» · «{моё имя Ф.}» · «Анонимно», preset from `author_display_default`, and the choice is stored in `works.author_display`.
- **Given** pseudonym or anonymous and ≥ 1 file, **when** I send the work, **then** «В файлах нет моей фамилии» (`builder-no-surname`) must be ticked; the server action refuses without it.
- **Given** I am in grades 5–8 and pick the name with «Открытая витрина», **when** step 6 renders, **then** «На открытой витрине ученики 5–8 классов всегда видны под псевдонимом.» shows; once reviewed, the showcase signs the work with my pseudonym (P4-S22).
- **Given** a team work, **when** a teammate who is not the author opens the signature control, **then** it is hidden for them and the database refuses the change (`only_author_changes_signature`).

**P4-S4 · Choose who can see the work** · Must · US-WORK-04 · N6, N9
As a student I want to choose «Только я», «Школа» or «Открытая витрина» so that sharing is my decision.
- **Given** «Только я» · «Школа» (default) · «Открытая витрина», **when** I pick «Открытая витрина» on an unreviewed work, **then** «Появится на витрине после проверки» shows and the work stays off `/explore` until it is `reviewed`.
- **Given** any status (also `submitted` and `reviewed`), **when** I open «Кто увидит работу» on the work page (`work-privacy`), **then** I can change the visibility (author or teammate) and the signature (author only) through `set_work_visibility`.
- **Given** a school_admin hid my work, **when** I open it, **then** a warning `Notice` shows the reason from the latest `work.hidden` notification of this work.

**P4-S5 · Send a work for review** · Must · US-WORK-05 · F3.4, FLOW2
As a student I want to send my work to a teacher so that it becomes verified.
- **Given** a complete draft, **when** I tap «Отправить на проверку» (`builder-submit`) and confirm the sheet (`submit-sheet-confirm`; reviewer = the teacher I picked, else «Любой учитель школы»; «Обычно проверяют за 3 дн.»), **then** `submit_work` sets `submitted` («На проверке»), the chosen teacher (else the school_admins) gets `work.submitted`, and I see «Работа на проверке.» (the `CelebrationScreen` only on my first submission ever).
- **Given** a team work, **when** any member submits it, **then** every member sees «На проверке».
- **Given** `submitted`, **when** I tap «Отозвать с проверки» (`work-withdraw`), **then** `withdraw_work` returns it to `draft`; after a teacher's decision the control is gone and the RPC answers `not_withdrawable`.

**P4-S6 · Follow the status, fix and resubmit** · Must · US-WORK-06, US-WORK-07 · F3.4
As a student I want a status timeline and the teacher's feedback so that I know what to fix and can reach «Проверено».
- **Given** my work, **when** I open `/projects/[id]`, **then** I see the `StatusPill` (`work-status`), the `StatusTimeline` (created, sent, every review decision with its date, the defence) and one ink action by status: draft «Отправить на проверку» · submitted none (ghost «Отозвать с проверки») · needs_revision «Доработать работу» (`work-revise`) · reviewed «Поделиться ссылкой» · defended «Открыть грамоту».
- **Given** `needs_revision`, **when** I open the work, **then** the lilac feedback card (`work-feedback`) shows the reviewer, the comment and the mark if any; the editor's «Отправить повторно» sets `submitted` and the page shows «Раунд {n}» (n = `revision_count` + 1); the review history stays.
- **Given** `reviewed`, **when** I open the editor, **then** the content is read-only with «Чтобы изменить проверенную работу, попроси учителя вернуть её на доработку.»; signature and visibility stay editable.

**P4-S7 · Open and download files on the work page** · Must · docs/02 §7.11, §5.7.18 · F3.1, N5, N6
As a student I want to open and download the files of works I may see so that I can read them without exposing anyone's name.
- **Given** a PDF or an image on a work I may see, **when** I tap its row (`work-file-row`), **then** `FilePreview` opens full screen with a fresh 10-minute signed URL (PDF in an `<iframe>` plus «Открыть в новой вкладке»; images zoomable); DOCX, PPTX and XLSX only download.
- **Given** someone else's pseudonymous or anonymous work, or a name-signed work of a grade 5–8 author seen from outside the school, **when** the files render, **then** they read «Файл {n} · {TYPE}» and download as `qadam-file-{n}.{ext}`; the author, teammates and staff see and download the original names.
- **Given** a work I may not see (another student's draft, a hidden work, another school's school-only work), **when** I open `/projects/[id]`, **then** «Работа недоступна» renders inside my shell (404, no hint that it exists).

**P4-S8 · Browse my school's works** · Should · US-WORK-08 · G5
As a student I want to see verified works of my school so that I get ideas and find teams.
- **Given** «Проекты» › «Работы» › «Все», **when** I filter by «Проекты», «Ресерчи» or a subject, **then** I see reviewed school or public works of my school from `school_works`, author labels per signature and no marks, 24 per page with «Показать ещё».

### Epic B · Teams (F3.2)

**P4-S9 · Open a team call** · Must · US-TEAM-01 · F3.2, FLOW2
As a student I want to list the roles my project needs so that the right people apply.
- **Given** my editable (draft or needs_revision) work that is not anonymous, or «Проекты» › «Команды», or «Собрать команду» on a hackathon, **when** I name the team, add roles (presets Дизайнер · Разработчик · Аналитик · Исследователь · Спикер · Монтажёр, or a custom role of ≤ 30 characters; 1–3 places and one line each) and tap «Открыть набор» (`teamcall-submit`), **then** the team (visibility `school`), its roles and me as lead exist, a work I started from points to the team (`works.team_id`), and I land on `/teams/[id]`.
- **Given** an anonymous work, **when** I look for «Открыть набор в команду», **then** it is disabled with «Анонимная работа не может искать команду…»; a work with a team cannot switch to «Анонимно».
- **Given** all roles are filled, or I tap «Закрыть набор» (`team-close`), **when** the page reloads, **then** it reads «Команда собрана» and new applications are refused (`team_not_recruiting`); «Открыть набор снова» reverses it.
- **Given** a team without a hackathon already has 8 members, **when** a 9th would join, **then** the database refuses with `team_full` (Δ4).

**P4-S10 · Apply to a team** · Must · US-TEAM-02 · F3.2
As Ерасыл I want to apply for a role with a short message so that the lead knows why I fit.
- **Given** an open role in a team of my school, fewer than 5 pending applications and none to this team, **when** I tap «Подать заявку в команду» (`team-apply`), pick a role (`apply-role`) and send a message of ≤ 300 characters (`apply-message`, `apply-submit`), **then** `apply_to_team` creates a pending application, the leads get `team.application_new` with the role, and I see «Заявка отправлена» + «Отозвать заявку».
- **Given** a message with a URL (including `www.…`, `t.me/…` and bare domains), an email or a phone number, **when** I send it, **then** «Без ссылок и контактов — познакомитесь в школе.» shows under the field and nothing is sent.
- **Given** 5 pending applications, **when** I open another team, **then** the ink button is `aria-disabled` with «У тебя уже 5 заявок на рассмотрении.», and the database also refuses (`too_many_applications`, Δ4).

**P4-S11 · Accept or decline applicants** · Must · US-TEAM-03 · F3.2
As a team lead I want to accept or decline applications so that the team forms.
- **Given** pending applications, **when** the lead opens «Заявки ({n})» (`team-applications`) and accepts one (`application-accept`), **then** the applicant becomes a member, the role count fills (a full role reads «Собрано»), and they get «Тебя приняли в команду «{команда}»».
- **Given** the lead declines (`application-decline`), **when** the applicant opens the team, **then** only they see «Не в этот раз» and the neutral notification; nobody else ever sees a decline.
- **Given** the team is registered for a hackathon that has left `registration_open`, **when** the lead opens the applications, **then** «Принять» is hidden with «После старта хакатона состав команды не меняется.»

**P4-S12 · Leave a team or hand over the lead** · Should · US-TEAM-04 · F3.2
As a member I want to leave a team cleanly so that the team can replace me.
- **Given** I am a member, **when** I confirm «Выйти из команды» (`team-leave`), **then** my membership ends and my role reopens (G2); the owner instead sees «Сначала передай лидерство.» and «Передать лидерство» (`transfer_team_ownership`).
- **Given** I lead, **when** I remove a member, **then** the same rules apply.
- **Given** a registered team whose hackathon has left `registration_open`, **when** anyone opens the team, **then** leave and remove are hidden with «После старта хакатона состав команды не меняется.» (organiser edits are Stage 2).

### Epic C · Hackathons (F3.3)

**P4-S13 · Announce a hackathon** · Must · US-HACK-01 · F3.3
As a teacher I want to announce a hackathon with dates, rules and team size so that students can prepare.
- **Given** verified staff on `/teacher/hackathons?new=1`, **when** they fill the title (3–140), a short line for the card (≤ 280), description with the rules (≤ 8000), registration from/to, start, end, materials deadline, team size min–max (1–10, default 2–5), optional max teams, optional partner and «Где видно» (Школа / Школа и витрина) and tap «Опубликовать» (`hb-publish`), **then** an `announced` hackathon of their school exists; with «Сразу открыть регистрацию» it moves to `registration_open` and verified students of the school get `hackathon.registration_open` in-app.
- **Given** inconsistent dates, **when** they publish, **then** field errors read: the end must be after the start; registration must close by the start; the materials deadline must fall between start and end; min ≤ max.
- **Given** `?edit=<id>`, **when** they save, **then** the row updates; «Удалить хакатон» shows only while `announced`.

**P4-S14 · Register our team** · Must · US-HACK-02 · F3.3
As a team lead I want to register my team so that we can take part.
- **Given** `registration_open`, the registration window open and a team I lead with min–max members, **when** I tap «Зарегистрировать команду» (`hackathon-register`) and confirm the member list (`register-confirm`), **then** `register_hackathon_team` registers it, members get `hackathon.registered`, and the page shows «Команда зарегистрирована» with the members.
- **Given** I lead no team, **when** I open the page, **then** «Собрать команду» (`hackathon-build-team`) opens the team-call sheet prefilled with «Команда · {хакатон}».
- **Given** my team's size is outside min–max, **when** I open the page, **then** the ink button explains «В команде {n}, нужно {min}–{max}. Позови ещё участников.» and links to the team.
- **Given** the registration deadline has passed, **when** I open the page, **then** «Регистрация закрыта.»; while `registration_open` the lead may «Отменить регистрацию».

**P4-S15 · Upload final materials** · Must · US-HACK-03 · F3.3, N4
As a team member I want to upload our presentation, repository and video so that the organiser can judge.
- **Given** `in_progress`, a registered team and no submission yet, **when** a member taps «Загрузить материалы» (`hackathon-upload`), **then** a sheet opens on the team's materials work (a team `draft` with `hackathon_id`, created the first time) with `FileDrop`, links (repository, video) and a description of ≥ 100 characters; every member can add files, only the lead sees «Отправить финальные материалы» (`materials-submit`).
- **Given** the lead confirms «Отправить финальные материалы? После этого их нельзя изменить.», **when** it succeeds, **then** the work is `submitted` (locked and visible to staff), `hackathon_teams.submitted_at` is set and every member sees «Материалы отправлены · {время}» (`materials-submitted`; no notification).
- **Given** the deadline has passed, **when** anyone opens the upload, **then** «Приём материалов закрыт.»; if attaching fails after `submit_work`, the work goes back to `draft`.

**P4-S16 · Manage teams and materials as the organiser** · Must · US-HACK-04 · F3.3
As the organising teacher I want to see teams and their materials so that I can run the event.
- **Given** verified staff of the hackathon's school (or the admin) on `/hackathons/[id]`, **when** the page renders, **then** the organiser panel (`organiser-panel`) lists registered teams (`organiser-team`) with members (display name, grade), registration time, submission status and time, and a download button per submitted file (`organiser-download`) and per link.
- **Given** the next status, **when** they tap «Открыть регистрацию» / «Начать» / «Подвести итоги» (`organiser-next-status`) and confirm (`status-confirm`), **then** `set_hackathon_status` moves it one step forward; the «Начать» sheet first lists teams below the minimum size.
- **Given** `judging`, **when** the panel renders, **then** P4 shows no further status button (P7 adds «Завершить и выдать грамоты») and P4 code never sends `finished`.

### Epic D · Guest showcase (ROLE1, N6)

**P4-S17 · Browse the showcase as a guest** · Must · US-SHOW-01 · ROLE1, N5, N6
As a guest I want to browse verified works and public actions so that I see what the school does.
- **Given** `/explore`, **when** I pick «Проекты», «Ресерчи», «Волонтёрство» or «Хакатоны» (`explore-chip-<projects|research|volunteering|hackathons>`), **then** I see only reviewed public works (`showcase_works`), public actions (`showcase_initiatives`) and public hackathons (`showcase_hackathons`), author labels computed by the database (pseudonym for grades 5–8), no marks, no participant names or per-person counts, no profile links; every page sends `noindex`.
- **Given** ≥ 2 characters in the search field (`explore-search`), **when** I search, **then** results come only from those public items.
- **Given** a public work, **when** I open `/explore/works/[id]`, **then** title, type, subject, tags, author label, school, «Проверено · {дата}», «Защищено» when defended, description, links and files show (neutral labels unless the public label is the author's name), and «Открыть работу» opens the first file; a non-public, unreviewed or hidden work renders «Работа недоступна».

**P4-S18 · Open a public action and sign up** · Must · US-SHOW-02 · ROLE1, F2.1
As a parent I want to see an action my child could join so that I know what it is.
- **Given** `/explore/initiatives/[id]`, **when** a guest taps «Записаться» (`public-initiative-join`), **then** «Записаться могут ученики школы.» is visible and the link goes to `/signup?role=student&src=showcase&next=/volunteer/[id]` (P2 counts the sign-up as `source = showcase`, G3), with ghost «Уже есть аккаунт? Войти» → `/login?next=/volunteer/[id]`; a signed-in student goes straight to `/volunteer/[id]`.
- **Given** a completed or past action, **when** it opens, **then** «Акция прошла» shows and «Записаться» is hidden; a cancelled action is not returned by `showcase_initiative` and renders «Акция недоступна.»

**P4-S19 · Read a public hackathon** · Should · US-SHOW-03 · ROLE1, F3.3
As a guest I want to read a hackathon announcement so that I understand the event.
- **Given** «Хакатоны» on `/explore`, **when** I tap a card (`hackathon-card`), **then** a sheet shows title, summary, status, dates, registration deadline, partner and the number of teams (team size and results arrive with P7, §11).

### Epic E · Safety, Home, database

**P4-S20 · Report something wrong** · Should · US-MOD-01 · N9
As a student I want to report a work, a team call or a hackathon so that adults can act.
- **Given** a work, team or hackathon that is not mine (and P3's initiative page if it has a «···» menu), **when** I tap «Пожаловаться» (`report-open`), pick a reason (`report-reason-<personal_data|bullying|plagiarism|inappropriate|spam|other>`) and optionally write ≤ 300 characters, **then** a `reports` row exists (reporter and school set by the trigger) and I see «Жалоба отправлена. Спасибо.»; the sheet always shows «Если кому-то грозит опасность прямо сейчас — скажи взрослому в школе.»
- **Given** the database answers `rate_limited` (after P5's Δ5), **when** I send, **then** «Слишком много жалоб за сегодня. Попробуй завтра.»

**P4-S21 · Works and teams on Home and Profile** · Should · docs/01 §4.2.1, docs/02 §7.5 · FLOW2, F1.2
As a student I want my works and matching team calls on Home and Profile so that my next step is one tap away.
- **Given** a work of mine in `needs_revision` (rule 5) or a draft (rule 6) and no earlier rule matching, **when** I open `/home`, **then** the hero reads «Учитель вернул работу» + «Доработать работу» (art `highlighter`) or «Черновик ждёт» + «Продолжить черновик» (art `lightbulb`).
- **Given** recruiting teams of my school that I am not in, **when** Home renders, **then** «Ищут в команду» shows ≤ 2 `TeamCallCard`s ranked by my skills, «Мои работы» ≤ 2 `WorkCard context="mine"`, and `/me` shows «Мои работы» (≤ 3) with «Все» → `/projects?seg=works&chip=mine`.

**P4-S22 · The database keeps names where they belong** · Must · Δ4, G1–G3 · N5, N8, N9, F3.2
As the school I want the database to enforce the naming and team rules so that a UI bug cannot reveal a young author.
- **Given** `author_display = 'name'` and an author in grade ≤ 8 or without a grade, **when** anyone reads `showcase_works`, `showcase_work`, the guest branch of `global_search`, or `get_work` from outside the school, **then** the label is the pseudonym; schoolmates (`school_works`, `get_work`) still see the name; a later grade, display-name or pseudonym change recomputes it.
- **Given** a non-privileged viewer, **when** `showcase_work` or `get_work` return files, **then** each file has `position` and `file_name` is null unless P4-S7 allows it; viewers outside the school get no `author_id` or `team_id`.
- **Given** a 6th pending application, a 9th member of a project team, a leaver who held a role, or a teammate changing the author's signature, **when** it happens, **then** `too_many_applications`, `team_full`, the role reopens, and `only_author_changes_signature` respectively.
- All of it is asserted in `supabase/tests/031-works-teams-rules.sql` (§5.2).

## 5. Data and backend

### 5.1 Migration `supabase/migrations/20261217000200_works_teams_rules.sql` (Δ4 + G1–G3)

1. Check that no migration after 1100 redefines these functions: `grep -nE "function (private\.works_before_write|private\.team_members_guard|public\.apply_to_team|public\.showcase_works|public\.showcase_work\(|public\.get_work|public\.global_search)" supabase/migrations/*.sql`. Only 0500, 0900 and 1100 should match. If Δ2 or Δ3 changed one of them, merge that change into the body below and note it in `PROGRESS.md`.
2. Create the file below (keep the order; the file name sorts after Δ3), run `pnpm db:reset && pnpm db:test && pnpm db:advisors` (only the lints docs/03 §7.5 expects), then `pnpm db:types` and commit the regenerated `src/lib/supabase/types.ts`.

Gap fills, each inside a function Δ4 replaces anyway:
- **G1:** `apply_to_team` puts `role` into the `team.application_new` payload, because the N-15 template «Новая заявка в «{team}»: {role}.» (docs/01 §11.11) needs it and the 0900 payload has no role.
- **G2:** `team_members_guard` reopens the leaver's role: docs/01 US-TEAM-04 says "my role reopens", yet nothing decrements `team_roles.filled_count`, which clients cannot write.
- **G3:** `works_before_write` lets only the author change `author_display` and `team_id`: the column grants allow a teammate to flip the author's signature on a team draft, which `set_work_visibility` forbids (N5).

Decision recorded here (R7, fail-closed): a student without a grade counts as "below grade 9".

```sql
-- Δ4 · P4 · works and teams rules (docs/03 §6.7 Δ4; R7; N5, N9, F3.2) + gap fills G1–G3 (prompts/P4 §5.1).
-- Base bodies: works_before_write and team_members_guard (0500), apply_to_team (0900),
-- showcase_works, showcase_work, get_work, global_search (1100).

-- Δ4.1 · public author label (R7) -------------------------------------------------------------------
alter table public.works
  add column public_author_label text check (char_length(public_author_label) <= 80);
comment on column public.works.public_author_label is
  'Public surfaces (R7): author_label, except the pseudonym when author_display = name and the author is a student below grade 9 or without a grade. Trigger-maintained; never client-writable.';

create or replace function private.public_name_allowed(p_author_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  -- A student's name may appear on public surfaces only from grade 9 (R7, docs/01 §8.4). Unknown grade = no.
  select coalesce((select p.role <> 'student' or p.grade >= 9 from public.profiles p where p.id = p_author_id), false)
$$;

create or replace function private.compute_public_author_label(p_author_id uuid, p_display public.author_display)
returns text language sql stable security definer set search_path = ''
as $$
  select case
    when p_display = 'name' and not private.public_name_allowed(p_author_id)
      then private.compute_author_label(p_author_id, 'pseudonym')
    else private.compute_author_label(p_author_id, p_display)
  end
$$;

create or replace function private.works_before_write()
returns trigger language plpgsql set search_path = ''   -- INVOKER on purpose (as in 0500)
as $$
begin
  new.tags := private.normalize_tags(new.tags);
  if current_user = 'authenticated' and tg_op = 'INSERT' then
    new.author_id := (select auth.uid());
    new.school_id := private.member_school_id();
    if new.school_id is null then raise exception 'not_a_verified_student' using errcode = '42501'; end if;
  end if;
  -- G3 (N5): only the author changes the signature or the team (set_work_visibility applies the same rule).
  if current_user = 'authenticated' and tg_op = 'UPDATE' and old.author_id is distinct from (select auth.uid()) then
    if new.author_display is distinct from old.author_display then
      raise exception 'only_author_changes_signature' using errcode = '42501';
    end if;
    if new.team_id is distinct from old.team_id then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'INSERT' and new.author_display is null then
    new.author_display := coalesce((select pp.author_display_default from public.profile_private pp
                                    where pp.user_id = new.author_id), 'pseudonym');
  end if;
  if tg_op = 'INSERT' or new.author_display is distinct from old.author_display
     or new.author_id is distinct from old.author_id then
    new.author_label := private.compute_author_label(new.author_id, new.author_display);
    new.public_author_label := private.compute_public_author_label(new.author_id, new.author_display);
  end if;
  return new;
end $$;

-- Recompute when the grade, the display name or the pseudonym changes (Δ2 set_student_grade lands here too).
create or replace function private.refresh_work_public_labels()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_user uuid;
begin
  v_user := (to_jsonb(new) ->> tg_argv[0])::uuid;   -- 'id' for profiles, 'user_id' for profile_private
  update public.works w
     set public_author_label = private.compute_public_author_label(w.author_id, w.author_display)
   where w.author_id = v_user
     and w.public_author_label is distinct from private.compute_public_author_label(w.author_id, w.author_display);
  return null;
end $$;

create trigger profiles_refresh_work_labels
  after update of grade, display_name on public.profiles
  for each row when (old.grade is distinct from new.grade or old.display_name is distinct from new.display_name)
  execute function private.refresh_work_public_labels('id');

create trigger profile_private_refresh_work_labels
  after update of pseudonym on public.profile_private
  for each row when (old.pseudonym is distinct from new.pseudonym)
  execute function private.refresh_work_public_labels('user_id');

-- Backfill (a no-op on `supabase db reset`, where the seed runs after the migrations).
update public.works w set public_author_label = private.compute_public_author_label(w.author_id, w.author_display);

-- Δ4.2 + G2 · team size and roles ---------------------------------------------------------------------
create or replace function private.team_members_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_hackathon uuid; v_max smallint; v_size int;
begin
  if tg_op = 'DELETE' then
    -- The owner cannot just leave (transfer first). Skipped while the team or the owner account is being deleted.
    if exists (select 1 from public.teams t where t.id = old.team_id and t.owner_id = old.user_id)
       and exists (select 1 from public.profiles p where p.id = old.user_id) then
      raise exception 'owner_cannot_leave' using errcode = 'P0001';
    end if;
    if old.team_role_id is not null then                         -- G2 (US-TEAM-04): the leaver's role opens again
      update public.team_roles r set filled_count = greatest(r.filled_count - 1, 0), is_open = true
      where r.id = old.team_role_id;
    end if;
    return old;
  end if;
  perform 1 from public.teams t where t.id = new.team_id for update;   -- serialise concurrent joins: the count below is exact
  select ht.hackathon_id, h.max_team_size into v_hackathon, v_max
  from public.hackathon_teams ht join public.hackathons h on h.id = ht.hackathon_id
  where ht.team_id = new.team_id;
  select count(*) into v_size from public.team_members tm where tm.team_id = new.team_id;
  if v_hackathon is not null then
    if exists (select 1 from public.team_members tm join public.hackathon_teams ht on ht.team_id = tm.team_id
               where ht.hackathon_id = v_hackathon and tm.user_id = new.user_id and tm.team_id <> new.team_id) then
      raise exception 'already_in_another_team_for_hackathon' using errcode = 'P0001';
    end if;
    if v_size >= v_max then raise exception 'team_full' using errcode = 'P0001'; end if;
  elsif v_size >= 8 then                                         -- Δ4.2: a project team has at most 8 people (docs/01 §7.7)
    raise exception 'team_full' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Δ4.3 + G1 · applications ------------------------------------------------------------------------------
create or replace function public.apply_to_team(p_team_id uuid, p_team_role_id uuid default null, p_message text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_t public.teams; v_role public.team_roles; v_id uuid;
begin
  if not private.is_student() then raise exception 'only_verified_students' using errcode = '42501'; end if;
  select * into v_t from public.teams where id = p_team_id;
  if not found or v_t.school_id is distinct from private.member_school_id() or v_t.visibility = 'private' then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;
  if not v_t.is_recruiting then raise exception 'team_not_recruiting' using errcode = 'P0001'; end if;
  if exists (select 1 from public.team_members tm where tm.team_id = p_team_id and tm.user_id = v_uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  if p_team_role_id is not null then
    select * into v_role from public.team_roles r where r.id = p_team_role_id and r.team_id = p_team_id;
    if not found or not v_role.is_open or v_role.filled_count >= v_role.slots then
      raise exception 'role_not_open' using errcode = 'P0001';
    end if;
  end if;
  select a.id into v_id from public.team_applications a
  where a.team_id = p_team_id and a.applicant_id = v_uid and a.status = 'pending';
  if v_id is not null then return v_id; end if;                  -- idempotent, checked before the cap so a retry never fails
  if (select count(*) from public.team_applications a where a.applicant_id = v_uid and a.status = 'pending') >= 5 then
    raise exception 'too_many_applications' using errcode = 'P0001';   -- Δ4.3 (docs/01 §7.7)
  end if;
  perform private.check_rate_limit('apply_to_team', 20, 3600);
  insert into public.team_applications (team_id, team_role_id, applicant_id, message)
  values (p_team_id, p_team_role_id, v_uid, left(btrim(p_message), 1000))
  returning id into v_id;
  perform private.notify(m.user_id, 'team.application_new',
    jsonb_build_object('team_id', p_team_id, 'team', v_t.name, 'application_id', v_id, 'role', v_role.title),   -- G1
    '/teams/' || p_team_id)
  from public.team_members m where m.team_id = p_team_id and (m.is_lead or m.user_id = v_t.owner_id);
  return v_id;
end $$;

-- Δ4.1 + Δ4.4 · masked reads ---------------------------------------------------------------------------
create or replace function public.showcase_works(p_query text default null, p_type public.work_type default null,
  p_subject text default null, p_tag text default null, p_school_id uuid default null, p_limit int default 24, p_offset int default 0)
returns table (id uuid, type public.work_type, title text, summary text, subject text, tags text[], cover_path text,
               author_display public.author_display, author_label text, school jsonb, reviewed_at timestamptz, defended boolean)
language sql stable security definer set search_path = ''
as $$
  select w.id, w.type, w.title, w.summary, w.subject, w.tags, w.cover_path, w.author_display,
         case when w.author_display = 'anonymous' then null else w.public_author_label end,     -- Δ4: R7
         jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en),
         w.reviewed_at, w.defended_at is not null
  from public.works w join public.schools s on s.id = w.school_id
  where w.status = 'reviewed' and w.visibility = 'public' and not w.is_hidden
    and (p_type is null or w.type = p_type)
    and (p_subject is null or lower(w.subject) = lower(p_subject))
    and (p_tag is null or w.tags @> array[lower(btrim(p_tag))])
    and (p_school_id is null or w.school_id = p_school_id)
    and (coalesce(btrim(p_query), '') = '' or w.search_tsv @@ private.prefix_tsquery(p_query)
         or w.title ilike '%' || private.escape_like(btrim(p_query)) || '%')
  order by w.reviewed_at desc nulls last, w.id
  limit least(greatest(coalesce(p_limit, 24), 1), 60) offset greatest(coalesce(p_offset, 0), 0)
$$;

create or replace function public.showcase_work(p_work_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', w.id, 'type', w.type, 'title', w.title, 'summary', w.summary, 'body', w.body, 'subject', w.subject, 'tags', w.tags,
    'links', w.links, 'cover_path', w.cover_path, 'author_display', w.author_display,
    'author_label', case when w.author_display = 'anonymous' then null else w.public_author_label end,
    'school', jsonb_build_object('id', s.id, 'ru', s.name_ru, 'kk', s.name_kk, 'en', s.name_en),
    'reviewed_at', w.reviewed_at, 'defended', w.defended_at is not null,
    'files', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'position', f.pos,
               'file_name', case when w.author_display = 'name' and private.public_name_allowed(w.author_id) then f.file_name end,
               'mime_type', f.mime_type, 'size_bytes', f.size_bytes, 'storage_path', f.storage_path) order by f.pos)
      from (select wf.*, row_number() over (order by wf.sort_order, wf.created_at, wf.id) as pos
            from public.work_files wf where wf.work_id = w.id) f), '[]'::jsonb))
  from public.works w join public.schools s on s.id = w.school_id
  where w.id = p_work_id and w.status = 'reviewed' and w.visibility = 'public' and not w.is_hidden
$$;

create or replace function public.get_work(p_work_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  w public.works;
  v_team boolean;
  v_staff boolean;
  v_priv boolean;
  v_member boolean;   -- Δ4: verified member of the work's school (schoolmate or own-school staff)
  v_names boolean;    -- Δ4: may this viewer see original file names?
begin
  if not private.can_view_work(p_work_id) then return null; end if;
  select * into w from public.works where id = p_work_id;
  v_team := v_uid is not null and (w.author_id = v_uid or exists (select 1 from public.team_members tm
                                   where tm.team_id = w.team_id and tm.user_id = v_uid));
  v_staff := private.is_admin() or (w.status <> 'draft' and private.is_staff_of(w.school_id));
  v_priv := v_team or v_staff or exists (select 1 from private.committee_visible_student_ids() s where s = w.author_id);
  v_member := coalesce(w.school_id = private.member_school_id(), false);
  v_names := v_priv or (w.author_display = 'name' and (v_member or private.public_name_allowed(w.author_id)));
  return jsonb_build_object(
    'id', w.id, 'type', w.type, 'title', w.title, 'summary', w.summary, 'body', w.body, 'subject', w.subject, 'tags', w.tags,
    'links', w.links, 'cover_path', w.cover_path, 'status', w.status, 'visibility', w.visibility, 'author_display', w.author_display,
    'author_label', case when v_priv then (select p.display_name from public.profiles p where p.id = w.author_id)
                         when w.author_display = 'anonymous' then null
                         when v_member then w.author_label
                         else w.public_author_label end,                          -- Δ4: outsiders read it as a public work
    'author_id', case when v_priv or (v_member and w.author_display = 'name') then w.author_id end,
    'team_id', case when v_priv or (v_member and w.author_display = 'name') then w.team_id end,
    'is_mine', v_team, 'can_edit', private.can_edit_work(w.id),
    'reviewed_at', w.reviewed_at, 'defended', w.defended_at is not null,
    'last_grade', case when v_priv then w.last_grade end,
    'reviews', case when v_team or v_staff then coalesce((
        select jsonb_agg(jsonb_build_object('decision', r.decision, 'grade', r.grade, 'comment', r.comment,
               'defended_at', r.defended_at, 'created_at', r.created_at,
               'reviewer', (select p.display_name from public.profiles p where p.id = r.reviewer_id)) order by r.created_at desc)
        from public.work_reviews r where r.work_id = w.id), '[]'::jsonb) end,
    'files', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'position', f.pos,
               'file_name', case when v_names then f.file_name end,
               'mime_type', f.mime_type, 'size_bytes', f.size_bytes, 'storage_path', f.storage_path) order by f.pos)
      from (select wf.*, row_number() over (order by wf.sort_order, wf.created_at, wf.id) as pos
            from public.work_files wf where wf.work_id = w.id) f), '[]'::jsonb));
end $$;

-- global_search: copy the whole function from 1100 unchanged EXCEPT the first select line of the 'works' section,
-- which becomes:
--     select 'works'::text, w.id, w.title,
--            coalesce(case when w.author_display = 'anonymous' then null
--                          when v_admin or w.school_id = v_member or w.school_id = v_staff
--                               or (v_uid is not null and (w.author_id = v_uid or w.team_id in (select private.my_team_ids())))
--                            then w.author_label
--                          else w.public_author_label end, ''),
-- (guests and viewers outside the school get the public label; everything else in the function stays byte-identical).

-- Grants (create or replace keeps ACLs; these restate them; new private functions follow the 1300 pattern) --------
revoke execute on function private.refresh_work_public_labels() from public, anon, authenticated;
grant execute on function private.refresh_work_public_labels() to service_role;   -- docs/03 §7.5
grant execute on function private.public_name_allowed(uuid),
  private.compute_public_author_label(uuid, public.author_display) to anon, authenticated, service_role;   -- called by the INVOKER trigger, also on secret-key writes
grant execute on function public.showcase_works(text, public.work_type, text, text, uuid, int, int),
  public.showcase_work(uuid), public.global_search(text, text[], int) to anon, authenticated;
grant execute on function public.get_work(uuid), public.apply_to_team(uuid, uuid, text) to authenticated;
```

Notes: trigger order on `profiles` is alphabetical, so P3's `profiles_after_update` (works `author_label`, initiative labels) runs before `profiles_refresh_work_labels`; both are needed. The backfill bumps `works.updated_at` on hosted data, which is acceptable. Test 001 stays green (new functions are in `private`, all pin `search_path`). The three new private functions are granted to `service_role` here (docs/03 §7.5, "every delta re-grants its own functions"): without it a secret-key write to `works` fails with 42501 inside `works_before_write`, and Δ6's blanket grant does not help on a hosted database where Δ6 was pushed before Δ4 (P6 run first).

### 5.2 pgTAP `supabase/tests/031-works-teams-rules.sql`

```sql
-- Δ4 · P4 · works and teams rules (docs/03 §6.7 Δ4, R7) + gap fills G1–G3 (prompts/P4 §5.1). Rolled back at the end.
begin;
select plan(22);

-- Setup as postgres (ids from supabase/seed.sql)
update public.works set visibility = 'public' where id = '50000000-0000-4000-a000-000000000002';   -- dana's work, signed by name
update public.profiles set grade = 7 where id = '10000000-0000-4000-a000-000000000007';             -- dana -> grade 7
insert into public.work_files (work_id, uploaded_by, storage_path, file_name, mime_type, size_bytes)
values ('50000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000006',
        '50000000-0000-4000-a000-000000000006/0f8c2a52-6c3e-4c55-9d2f-3a1b7e9c4d10.pdf', 'Касымов_карта.pdf', 'application/pdf', 1000);
insert into public.works (id, type, author_id, school_id, team_id, title, status, visibility, author_display)
values ('50000000-0000-4000-a000-000000000007', 'project', '10000000-0000-4000-a000-000000000006',
        '00000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001', 'Черновик команды', 'draft', 'school', 'pseudonym');
insert into public.teams (id, school_id, owner_id, name)
select ('30000000-0000-4000-a000-0000000000' || v.n)::uuid, '00000000-0000-4000-a000-000000000001', v.o, 'T' || v.n
from (values (11, '10000000-0000-4000-a000-000000000005'::uuid), (12, '10000000-0000-4000-a000-000000000006'::uuid),
             (13, '10000000-0000-4000-a000-000000000015'::uuid), (14, '10000000-0000-4000-a000-000000000017'::uuid),
             (15, '10000000-0000-4000-a000-000000000018'::uuid), (16, '10000000-0000-4000-a000-000000000009'::uuid)) v(n, o);
insert into public.team_applications (team_id, applicant_id)                                         -- s2: 5 pending
select ('30000000-0000-4000-a000-0000000000' || n)::uuid, '10000000-0000-4000-a000-000000000016' from generate_series(11, 15) n;

select has_column('public', 'works', 'public_author_label', 'works.public_author_label exists');

-- Guest
select tests.clear_authentication();
select results_eq($$ select author_label from public.showcase_works() where id = '50000000-0000-4000-a000-000000000002' $$,
                  array['GreenHouse'], 'grade 7 + signed by name: the showcase shows the pseudonym (R7)');
select results_eq($$ select subtitle from public.global_search('Умная') where section = 'works'
                       and id = '50000000-0000-4000-a000-000000000002' $$,
                  array['GreenHouse'], 'guest search uses the public label');
select is((select count(*)::int from jsonb_array_elements(public.showcase_work('50000000-0000-4000-a000-000000000001') -> 'files') f
           where f ->> 'file_name' is not null), 0, 'guest: no file names on a pseudonymous work');
select results_eq($$ select (public.showcase_work('50000000-0000-4000-a000-000000000001') -> 'files' -> 0 ->> 'position')::int $$,
                  array[1], 'files carry a 1-based position');

-- A committee member without dana's opt-in reads the work only as a public one
select tests.authenticate_as('committee');
select results_eq($$ select public.get_work('50000000-0000-4000-a000-000000000002') ->> 'author_label' $$,
                  array['GreenHouse'], 'outside the school: get_work returns the public label');
select results_eq($$ select (public.get_work('50000000-0000-4000-a000-000000000002') ->> 'author_id') is null $$,
                  array[true], 'outside the school: no author id');

-- Schoolmate
select tests.authenticate_as('s4');
select results_eq($$ select author_label from public.school_works() where id = '50000000-0000-4000-a000-000000000002' $$,
                  array['Дана О.'], 'schoolmates still see the name');
select is((select count(*)::int from jsonb_array_elements(public.get_work('50000000-0000-4000-a000-000000000006') -> 'files') f
           where f ->> 'file_name' is not null), 0, 'schoolmate: no file names on an anonymous work');

-- Author
select tests.authenticate_as('timur');
select results_eq($$ select public.get_work('50000000-0000-4000-a000-000000000006') -> 'files' -> 0 ->> 'file_name' $$,
                  array['Касымов_карта.pdf'], 'the author keeps the real file name');

-- Recompute on pseudonym and grade changes
select tests.authenticate_as_service_role();
update public.profile_private set pseudonym = 'GreenHouse-2' where user_id = '10000000-0000-4000-a000-000000000007';
select tests.clear_authentication();
select results_eq($$ select author_label from public.showcase_works() where id = '50000000-0000-4000-a000-000000000002' $$,
                  array['GreenHouse-2'], 'a pseudonym change refreshes the public label');
select tests.authenticate_as_service_role();
update public.profiles set grade = 10 where id = '10000000-0000-4000-a000-000000000007';
select tests.clear_authentication();
select results_eq($$ select author_label from public.showcase_works() where id = '50000000-0000-4000-a000-000000000002' $$,
                  array['Дана О.'], 'from grade 9 the showcase shows the name again');

-- Δ4.3 applications cap
select tests.authenticate_as('s2');
select throws_ok($$ select public.apply_to_team('30000000-0000-4000-a000-000000000016') $$, 'P0001', 'too_many_applications',
                 'a 6th pending application is refused');
select results_eq($$ select public.apply_to_team('30000000-0000-4000-a000-000000000011')
                     = (select a.id from public.team_applications a where a.team_id = '30000000-0000-4000-a000-000000000011'
                          and a.applicant_id = auth.uid() and a.status = 'pending') $$,
                  array[true], 'retrying an existing application stays idempotent');
select tests.authenticate_as('erasyl');
select throws_ok($$ select public.apply_to_team('30000000-0000-4000-a000-000000000011') $$, '42501', 'only_verified_students',
                 'denied path: an unverified student cannot apply');

-- Δ4.2 project team cap
select tests.authenticate_as_service_role();
insert into public.team_members (team_id, user_id)
select '30000000-0000-4000-a000-000000000002', u from unnest(array[
  '10000000-0000-4000-a000-000000000005', '10000000-0000-4000-a000-000000000006', '10000000-0000-4000-a000-000000000015',
  '10000000-0000-4000-a000-000000000016', '10000000-0000-4000-a000-000000000017', '10000000-0000-4000-a000-000000000009',
  '10000000-0000-4000-a000-000000000010']::uuid[]) u;                                         -- Eco Coders: dana + 7 = 8
select throws_ok($$ insert into public.team_members (team_id, user_id)
                    values ('30000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000011') $$,
                 'P0001', 'team_full', 'a project team stops at 8 people');

-- G2: the leaver's role reopens
select tests.authenticate_as('aru');
delete from public.team_members where team_id = '30000000-0000-4000-a000-000000000001' and user_id = auth.uid();
select results_eq($$ select filled_count::int, is_open from public.team_roles where id = '31000000-0000-4000-a000-000000000002' $$,
                  $$ values (0, true) $$, 'the leaver''s role opens again');

-- G3: only the author changes the signature
select tests.authenticate_as('s1');
select throws_ok($$ update public.works set author_display = 'name' where id = '50000000-0000-4000-a000-000000000007' $$,
                 '42501', 'only_author_changes_signature', 'a teammate cannot change the author''s signature');
select lives_ok($$ update public.works set title = 'Черновик команды v2' where id = '50000000-0000-4000-a000-000000000007' $$,
                'a teammate can still edit the content');
select tests.authenticate_as('timur');
select lives_ok($$ update public.works set author_display = 'name' where id = '50000000-0000-4000-a000-000000000007' $$,
                'the author can change the signature');

-- The label column is never client-writable
select tests.authenticate_as('aru');
select throws_ok($$ update public.works set public_author_label = 'x' where id = '50000000-0000-4000-a000-000000000005' $$,
                 '42501', null, 'public_author_label is not writable by clients');

-- docs/03 §7.5: the secret key (service_role) can run the helpers of the INVOKER works trigger
select ok(has_function_privilege('service_role', 'private.compute_public_author_label(uuid, public.author_display)', 'execute'),
          'secret-key writes can run the works trigger helpers');

select * from finish();
rollback;
```

The existing assertions of 010 (showcase labels «Star-9» and anonymous null, schoolmate `get_work` «Star-9») and 030/060 must stay green unchanged.

### 5.3 Contract: what P4 calls

| User intent | Call (exact name and arguments) | Errors to map (`errors.<key>`) |
|---|---|---|
| send / resend | `submit_work(p_work_id, p_reviewer_id)` → `work_status` | `description_too_short`, `file_or_link_required`, `reviewer_invalid`, `rate_limited`, `invalid_transition`, `forbidden` |
| withdraw | `withdraw_work(p_work_id)` | `not_withdrawable`, `forbidden` |
| signature / visibility | `set_work_visibility(p_work_id, p_visibility, p_author_display)` | `only_author_changes_signature`, `forbidden` |
| apply | `apply_to_team(p_team_id, p_team_role_id, p_message)` → uuid | `only_verified_students`, `team_not_found`, `team_not_recruiting`, `already_member`, `role_not_open`, `too_many_applications`, `rate_limited` |
| withdraw application | `withdraw_application(p_application_id)` | `forbidden` |
| accept / decline | `decide_application(p_application_id, p_accept)` | `application_not_found`, `forbidden`, `role_full`, `team_full`, `already_in_another_team_for_hackathon` |
| hand over | `transfer_team_ownership(p_team_id, p_new_owner)` | `forbidden`, `new_owner_must_be_member` |
| register | `register_hackathon_team(p_hackathon_id, p_team_id)` → uuid | `forbidden`, `hackathon_not_found`, `registration_closed`, `hackathon_not_open_to_team`, `team_already_registered`, `team_size_out_of_range`, `hackathon_full`, `member_in_another_team` |
| final materials | `submit_hackathon_materials(p_hackathon_id, p_team_id, p_work_id)` | `forbidden`, `submission_closed`, `work_must_belong_to_team`, `team_not_registered` |
| hackathon status | `set_hackathon_status(p_hackathon_id, p_status)` | `hackathon_not_found`, `forbidden`, `invalid_transition` |
| reads | `school_works(p_query, p_type, p_tag, p_limit, p_offset)`, `get_work(p_work_id)`, `showcase_works(…)`, `showcase_work(p_work_id)`, `showcase_initiatives(…)`, `showcase_initiative(p_initiative_id)`, `showcase_hackathons(p_limit)` | — |

Direct writes allowed by RLS and the column grants (docs/03 §7.5): `works` insert/update (`type, title, summary, body, subject, tags, links, visibility, author_display, cover_path, team_id, hackathon_id`) while `draft`/`needs_revision`, delete own; `work_files` insert, update (`file_name, sort_order`), delete while editable; `teams` insert/update (`name, description, is_recruiting, visibility`); `team_roles` insert/update/delete (lead); `team_members` delete (self or lead); `hackathon_teams` delete (lead while `registration_open`); `hackathons` insert/update (staff of the school), delete while `announced`; `reports` insert (`target_type, target_id, reason, details`). Reads go through RLS on the same tables plus `team_calls`, `profiles` (cards of verified schoolmates), `partners`, `school_partners`, own `certificates`, own `notifications`. Never read `profile_private` of anyone but the viewer.

### 5.4 Storage contract (docs/03 §9.3–§9.4)

- **Allowed types (N4), one map in `src/features/works/files.ts`:** `application/pdf` → `pdf`; `…wordprocessingml.document` → `docx`; `…presentationml.presentation` → `pptx`; `…spreadsheetml.sheet` → `xlsx`; `image/jpeg` → `jpg`; `image/png` → `png`; `image/webp` → `webp`. When `file.type` is empty or `application/octet-stream`, derive the MIME from the extension; refuse when extension and MIME disagree. HEIC is refused with its own reason (not in N4). Documents ≤ 20 MB; images ≤ 50 MB before compression and ≤ 20 MB after.
- **Path:** `<work_id>/<crypto.randomUUID()>.<ext>` with `ext` from the MIME map, never from the original name (N5, N6, N9). Covers: `<work_id>/<uuid>.jpg`, not a `work_files` row.
- **Images:** compress in the browser before upload; `compressorjs` imported lazily inside the builder only:

```ts
// src/features/works/compress.ts ('use client') — option names: verify in node_modules/compressorjs/README.md (1.4.0)
export async function compressImage(file: File, maxSide = 1920): Promise<Blob> {
  const { default: Compressor } = await import('compressorjs')
  return new Promise((resolve, reject) => {
    new Compressor(file, {
      maxWidth: maxSide, maxHeight: maxSide, quality: 0.8,
      mimeType: 'image/jpeg',                 // Safari cannot encode WebP (docs/03 §9.3)
      strict: false, retainExif: false,       // strict:false + retainExif:false: always re-encode, strips EXIF incl. GPS (N9)
      checkOrientation: true,
      beforeDraw(ctx, canvas) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, canvas.width, canvas.height) },   // PNG transparency → white
      success: resolve, error: reject,
    })
  })
}
```

  `strict: false` is required: with the default `strict: true`, compressorjs returns the untouched original (EXIF and GPS included) whenever the re-encode comes out larger, which can happen to a JPEG already ≤ 1920 px (same MIME type, no resize). Covers reuse it with `maxSide = 1280`. A decode error refuses the photo («не получилось обработать фото»): uploading the unstripped original (docs/03 §9.3 step 6, unverified) would keep GPS data, so P4 does not do it. The stored `file_name` of a re-encoded image gets the extension `.jpg`.
- **Upload with progress:** `upload()` has no progress callback, so `src/features/works/upload.ts` posts the blob with `XMLHttpRequest` to the Storage REST endpoint (path shape from the storage-js source; confirm against the Storage API docs):

```ts
// 'use client' — the access token comes from supabase.auth.getSession() of the browser client (never used for authorisation here)
xhr.open('POST', `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/work-files/${path}`)
xhr.setRequestHeader('authorization', `Bearer ${accessToken}`)
xhr.setRequestHeader('apikey', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!)
xhr.setRequestHeader('x-upsert', 'false')
xhr.setRequestHeader('content-type', mime)
xhr.setRequestHeader('cache-control', 'max-age=3600')
xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
xhr.send(blob)   // AbortController → xhr.abort() for the × button
```

  Fallback when the XHR path fails for a reason other than a 4xx: `supabase.storage.from('work-files').upload(path, blob, { contentType: mime, upsert: false })` with an indeterminate `FileRow`. At most 2 uploads run at once. Files over 6 MB show «Большой файл — загрузка займёт время».
- **Register:** after a successful upload the client calls `attachWorkFile` (§5.5); if it fails, or the user cancels after the upload finished, the client calls `supabase.storage.from('work-files').remove([path])`. The daily orphan job (P7) catches anything left.
- **Downloads and previews:** signed URLs are created on the server with the viewer's own client (guests: the anonymous server client), never with the secret key: files on demand through `getWorkFileUrl` / `getPublicWorkFileUrl` (`createSignedUrl(path, 600, download ? { download: name } : undefined)`); covers and thumbnails for a whole page in one `createSignedUrls(paths, 3600)`. Download name = the original `file_name` when the RPC returned it, else `qadam-file-{position}.{ext}`. CSP sets `object-src 'none'` (docs/03 §18.9), so PDFs preview in an `<iframe>`, never `<object>` or `<embed>`.

### 5.5 Server Actions (contract docs/03 §3.6: zod first, `requireViewer`/`requireRole` inside every action, `ActionResult`, `dbError`, `after(flushTelegram)` when the RPC may notify, then `refresh()`)

Limits come from `src/config/limits.ts` (§5.6). "track" = P1's `src/features/analytics/track.ts` with exactly the docs/01 §12.2 properties; add P4's five events to its whitelist if P1 whitelisted only its own.

`src/features/works/actions.ts`
- `saveWorkDraft({ id?, type, title, description?, subject?, tags?, links?, visibility?, authorDisplay?, teamId?, hackathonId? })` → insert or update `works`; the description is stored in `body` and `summary` = `deriveSummary(description)` (first ≤ 280 characters cut at a word boundary, «…»; cards and search use it, there is no separate summary field); the description minimum of 100 is checked only on submit. Returns `{ id }`. No `refresh()` (autosave must not re-render while typing). `not_a_verified_student` → open the «Подтверди школу» sheet; an RLS refusal on a non-editable work → `errors.forbidden`.
- `attachWorkFile({ workId, storagePath, fileName, mimeType, sizeBytes, sortOrder })`: `storagePath` must match `^<workId>/<uuid>\.(pdf|docx|pptx|xlsx|jpg|png|webp)$` with the extension matching `mimeType`; `fileName` sanitised (no path parts or control characters, 1–200 characters); size 1 B–20 MB → insert `work_files` → `{ id }`. Maps `too_many_files`, `storage_quota_exceeded`, check violations (`23514` → `errors.invalid_input`).
- `renameWorkFile({ fileId, fileName })`, `reorderWorkFiles({ workId, orderedIds })` (≤ 20 updates of `sort_order`), `removeWorkFile({ fileId })` (read the path through RLS → delete the row → remove the object with the same client; an object left behind is the orphan job's).
- `setWorkCover({ workId, coverPath })` (`<workId>/<uuid>.jpg` or null) → update `cover_path`, then remove the previous cover object.
- `submitWork({ workId, reviewerId?, noSurnameConfirmed })`: read the work (signature, file count, links, description length); signature ≠ name with files and no confirmation → `{ ok: false, error: { key: 'projects.builder.noSurnameRequired', field: 'noSurname' } }` → `submit_work` → `after(flushTelegram)` → track `work_submitted` (`type`, `round`, `files_bucket` 0/1/2-5/6+, `visibility`, `author_display`) → `refresh()` → `{ firstSubmit }` (true when no other work of mine has `submitted_at`).
- `withdrawWork({ workId })` → `withdraw_work`. `setWorkPrivacy({ workId, visibility?, authorDisplay? })` → `set_work_visibility`.
- `deleteDraft({ workId })`: author and `draft` only → collect file and cover paths → delete the row (cascade) → remove the objects → `redirect('/projects?seg=works&chip=mine')`.
- `getWorkFileUrl({ workId, fileId, download })`: `get_work` → find the file → signed URL. `getPublicWorkFileUrl({ workId, fileId, download })`: no viewer required; `showcase_work` → signed URL with the anonymous or the viewer's client.

`src/features/teams/actions.ts`
- `createTeamCall({ name, about?, roles: [{ preset? | title?, slots 1–3, line? }] (1–6), workId?, context: 'work'|'hackathon' })`: with `workId`, first read the work (author, editable, not anonymous, no team) → insert `teams` (`visibility = 'school'`) → `team_roles` (title = preset key or the custom text) → link `works.team_id`; if linking fails, delete the new team and return the error → track `team_call_opened` (`context`, `roles_count`) → `redirect('/teams/<id>')`.
- `updateTeamRoles({ teamId, roles, removeIds })` (only roles with `filled_count = 0` can be removed; `23514` → `teams.slotsBelowFilled`), `setRecruiting({ teamId, isRecruiting })`.
- `applyToTeam({ teamId, teamRoleId?, message? })`: `applicationMessageSchema` (≤ 300; refuses URLs incl. `www.` and bare domains, emails, phone numbers) → `apply_to_team` → `after(flushTelegram)` → track `team_application` `{action: 'sent'}`. `withdrawApplication({ applicationId })` → track `withdrawn`. `decideApplication({ applicationId, accept })` → `after(flushTelegram)` → track `accepted`/`declined`.
- `leaveTeam({ teamId })`, `removeMember({ teamId, userId })` (delete the row; `owner_cannot_leave` → «Сначала передай лидерство.»), `transferLead({ teamId, newOwnerId })`.

`src/features/hackathons/actions.ts`
- `saveHackathon({ id?, title, summary?, description?, registrationOpensAt?, registrationClosesAt?, startsAt, endsAt, submissionDeadline?, minTeamSize, maxTeamSize, maxTeams?, partnerId?, visibility: 'school'|'public', openRegistrationNow? })`: `requireViewer()`, then role `teacher`/`school_admin` with `viewer.isStaff`, else `errors.forbidden` (no redirect from an action, P2 C7); `DateTimeField` values are Almaty wall-clock times, converted on the server with `+05:00`; rules: start < end, registration closes ≤ start, start ≤ deadline ≤ end, min ≤ max, sizes 1–10 → insert (the trigger sets `school_id` and `created_by`) or update → with `openRegistrationNow` on a new row `set_hackathon_status(id, 'registration_open')` + `after(flushTelegram)` → `redirect('/hackathons/<id>')`. `deleteHackathon({ id })` (announced only) → `/teacher/hackathons`.
- `setHackathonStatus({ hackathonId, status })` with `status` ∈ `registration_open | in_progress | judging` only (zod refuses `finished`) → `set_hackathon_status` → `after(flushTelegram)` → `refresh()`.
- `registerTeam({ hackathonId, teamId })` → `register_hackathon_team` → `after(flushTelegram)` → track `hackathon_action` `{action: 'team_registered', team_size}`. `unregisterTeam({ hackathonId, teamId })` → delete the `hackathon_teams` row (0 rows deleted → `errors.registration_closed`).
- `ensureMaterialsWork({ hackathonId, teamId })`: the viewer must be a member of the registered team → reuse the team's work with this `hackathon_id`, else insert a draft (`type 'project'`, title «{команда} · {хакатон}» cut to 160, `team_id`, `hackathon_id`) → `{ workId }`.
- `submitFinalMaterials({ hackathonId, teamId, workId, noSurnameConfirmed })`: lead only; pre-check description ≥ 100 and ≥ 1 file or link and the checkbox rule → if `draft`/`needs_revision`: `submit_work(workId)` → `submit_hackathon_materials(…)`; if that fails and the work was just submitted, call `withdraw_work(workId)` and return the error → `after(flushTelegram)` → track `hackathon_action` `{action: 'final_submitted', team_size}` → `refresh()`. Submitting the work also makes it visible to staff (`can_view_work` hides drafts) and puts it into P5's review queue.

`src/features/reports/actions.ts` (new domain folder named after the `reports` table; P5 adds the queue here)
- `createReport({ targetType: 'work'|'team'|'initiative'|'hackathon', targetId, reason, details? ≤ 300 })` → insert `reports` (the trigger fills `reporter_id` and `school_id`) → track `report_created` `{reason}`; `rate_limited` → `common.report.tooMany`; `cannot_report_own` (Δ5) → `errors.forbidden`.

Pure, unit-tested helpers: `src/features/works/{files,links,summary,status}.ts` (`validateFile`, `extFromMime`, `buildStoragePath`, `sanitizeFileName`, `neutralFileName`, `parseWorkLink`, `deriveSummary`, `primaryActionForWork`, `timelineFromWork`), `src/features/teams/{roles,rank,message}.ts` (`ROLE_PRESETS` = designer, developer, analyst, researcher, speaker, editor; `roleLabel(title)` maps preset keys and the seed's Russian words «дизайнер», «разработчик», «аналитик» to `teams.role.*`, else shows the text; `rankTeamCalls(calls, skills)`; `applicationMessageSchema`), `src/features/hackathons/state.ts` (`hackathonViewState`, `nextOrganiserStatus` — announced → registration_open → in_progress → judging → null, never `finished`; `teamsBelowMinimum`; `deadlineLeft`).

### 5.6 Config, seed, types
- `src/config/limits.ts`: `WORK_TITLE` 5–160, `WORK_DESCRIPTION` 100–5000, `WORK_SUMMARY_MAX` 280, `WORK_TAGS_MAX` 5, `WORK_TAG_MAX` 30, `WORK_LINKS_MAX` 10, `FILE_MAX_BYTES` 20 MB, `IMAGE_INPUT_MAX_BYTES` 50 MB, `FILES_PER_WORK` 20, `BYTES_PER_STUDENT` 100 MB, `IMAGE_MAX_SIDE` 1920, `COVER_MAX_SIDE` 1280, `APPLICATION_MESSAGE_MAX` 300, `PENDING_APPLICATIONS_MAX` 5, `PROJECT_TEAM_MAX` 8, `ROLE_SLOTS_MAX` 3, `CUSTOM_ROLE_MAX` 30, `REVIEW_TURNAROUND_FALLBACK_DAYS` 3, `SIGNED_URL_FILE_S` 600, `SIGNED_URL_COVER_S` 3600. Title length follows docs/01 US-WORK-01 (5–160; docs/02 §7.10 says 120; docs/03 §0.1 rule 6 gives behaviour to docs/01).
- `src/config/subjects.ts`: export `WORK_SUBJECTS` = P2's subject keys without the two teacher-only entries («Классное руководство», «Воспитательная работа»); `works.subject` stores the key. Seed works store Russian words («химия»): render a subject that is not a key as written, capitalised.
- `supabase/seed.sql`: no change (tests create their own rows).
- `pnpm db:types` after the migration (adds `public_author_label`).

## 6. Screens, routes and components

All routes are dynamic; every page keeps the root `noindex` metadata (docs/03 §18.6); dates and times are formatted on the server in `Asia/Almaty`. Route params are validated as UUIDs before any query (invalid → 404). Shared states (docs/01 §4.8, docs/02 §7.33): skeletons with the final shapes, inline error card + «Повторить», `OfflineBanner` with actions disabled, no-permission `StatusScreen` (lock), 404 «Работа недоступна» / «Страница не найдена» inside the caller's shell.

| Route | File | Guard (docs/03 §5.13) | Primary | Hero art |
|---|---|---|---|---|
| `/projects` | `src/app/(app)/(student)/projects/page.tsx` | `(student)` layout | header ink «+» «Новая работа» (`projects-new`) | — (list) |
| `/hackathons` | `src/app/(app)/hackathons/page.tsx` | `requireViewer()`; teacher/school_admin → `redirect('/teacher/hackathons')`; other non-students → `roleHome` | — | — |
| `/projects/new` | `src/app/(app)/(student)/projects/new/page.tsx` | `(student)`; limited mode → «Подтверди школу» sheet | «Далее» / «Отправить на проверку» | step art 124 |
| `/projects/[id]` | `…/projects/[id]/page.tsx` | `(student)`; `get_work` null → 404 | by status (P4-S6) | `rocket` / `search-speech` 212 |
| `/projects/[id]/edit` | `…/projects/[id]/edit/page.tsx` | owner or teammate, else 404 | «Отправить повторно» / «Отправить на проверку» | step art |
| `/teams/[id]` | `src/app/(app)/(student)/teams/[id]/page.tsx` | `(student)`; invisible team → 404 | «Подать заявку в команду» / lead «Заявки ({n})» | `blocks` 212 |
| `/hackathons/[id]` | `src/app/(app)/hackathons/[id]/page.tsx` | `requireViewer()`; row via RLS, else 404 | by `hackathonViewState`; organiser: next status | `trophy` 212 |
| `/teacher/hackathons` | `src/app/(app)/(teacher)/teacher/hackathons/page.tsx` | `(teacher)` layout + `staffGate(viewer)` (P2; non-verified → `NoAccessScreen reason="teacherPending"`) | «Создать хакатон» | — |
| `/explore` | `src/app/(public)/explore/page.tsx` | none | band «Зарегистрироваться» (guests) | `compass` 124 |
| `/explore/works/[id]` | `src/app/(public)/explore/works/[id]/page.tsx` | none; `showcase_work` null → 404 | «Открыть работу» | type art 212 |
| `/explore/initiatives/[id]` | `src/app/(public)/explore/initiatives/[id]/page.tsx` | none; `showcase_initiative` null → «Акция недоступна.» | «Записаться» | category art 212 |

**`/projects` and `/hackathons`** (docs/02 §7.9; one Server Component `ProjectsScreen` in `src/features/works/components/` renders both; `/hackathons` passes `seg=hackathons`; `src/config/nav.ts` lights «Проекты» for `/projects*`, `/teams/*`, `/hackathons*` and the staff «События» for `/teacher/hackathons` and `/hackathons/*`; add what is missing):
- URL state: `?seg=works|teams|hackathons` (default works), `?chip=all|mine|project|research`, `?subject=<key>`, `?page=n`; title «Проекты и ресерчи» (h1); `SegmentedControl` Работы · Команды · Хакатоны.
- Работы › Все: `school_works(p_type, p_query => subject key, p_limit 24, p_offset)`; in limited mode `showcase_works(p_school_id => viewer.schoolId)` plus P2's «Подтверди школу» card. Мои: `works` of mine and my teams, newest first, drafts included, `WorkCard context="mine"` with `StatusPill` and «{n} файла · {дата}» (cards on desktop too; P5 switches «Мои» to its extended `DataTable`). Covers through one `createSignedUrls` call. «Ищут: {role}» on a card when its `team_id` is returned and the team recruits.
- Команды: soft «Открыть набор в команду» (`teamcall-open`) → `TeamCallSheet`; «Мои команды» (teams I am in, recruiting or not) then «Ищут в команду» (`team_calls` minus mine) as `TeamCallCard`s with my state («Заявка отправлена», «Ты в команде», «Команда собрана»; «{n} из {max} участников», max = the hackathon's `max_team_size` when registered, else members + open places, capped at 8).
- Хакатоны: `hackathons` through RLS, active first (`registration_open`, `in_progress`, `announced`), then by `starts_at`; `HackathonCard` (overline «Хакатон · {даты}», facts «Команды {min}–{max} человек», «Регистрация до {дата}», `StatusPill onViolet`, `PartnerSeals tone="onViolet"` with name tags until seals exist).
- Empty: §7.33 row 4 (Мои), 5 (Команды), 6 (Хакатоны), 3 (filtered), and for «Все» «Пока нет проверенных работ.»; 24 per page with «Показать ещё» (`projects-more`).

**`/projects/new`** (docs/02 §7.10; client `WorkBuilder` in `src/features/works/components/`; `FocusedShell`, `StepProgress` 7, desktop `SplitLayout panel="fixed"` with the step art at 420):
1. «Что публикуешь?» `ChoiceTile` «Проект» (`rocket`, `builder-type-project`) / «Ресерч» (`search-speech`, `builder-type-research`). A work with `hackathon_id` shows «Проект» locked and `Notice` «Для хакатона «{title}»».
2. «Название и описание» `TextField` (`builder-title`) + `TextArea` with counter (`builder-description`); «Далее» creates the draft.
3. «Предмет и теги» `SelectField` (`builder-subject`) from `WORK_SUBJECTS` + `ChipGroup` tags (≤ 5) + «Свой тег».
4. «Файлы и ссылки» `FileDrop` (`builder-file-input`) + `FileRow`s (`file-row` with `data-id` and `data-state` queued/uploading/done/error) + link field (`builder-link-input`, `builder-link-add`); row menu: «Переименовать», «Выше», «Ниже», «Сделать обложкой» (images), «Удалить файл».
5. «Нужна команда?» `Toggle` (`builder-team-toggle`); role rows with preset chips, «Своя роль», `Stepper` 1–3 and a one-line field; disabled with the anonymous notice; «Далее» with the toggle on calls `createTeamCall({ workId, context: 'work' })` and stays in the builder.
6. «Кто увидит работу» `OptionRow`s signature (`builder-signature-pseudonym|name|anonymous`; «Анонимно» disabled while the work has a team) and visibility (`builder-visibility-private|school|public`) with «Появится на витрине после проверки»; the grades 5–8 notice; `SelectField` «Кому на проверку» (verified teachers of my school from `profiles`, default «Любой учитель школы»).
7. «Проверь и отправь» `ListRow variant="summary"` per answer with «Изменить»; `Checkbox` «В файлах нет моей фамилии» (`builder-no-surname`) when the signature is not the name and files exist; `ErrorSummary` after a failed send; ink «Отправить на проверку» (`builder-submit`) → `SubmitSheet` (`submit-sheet-confirm`) → `MomentLayout` art `hourglass` 280 «Работа на проверке.» with white «К моим работам» and ghost «Опубликовать ещё» (`CelebrationScreen` first on the first submission ever); ghost «Сохранить черновик» (`builder-save-draft`). ✕ → «Сохранить черновик?» when dirty; `beforeunload` guard while dirty.

**`/projects/[id]`** (docs/02 §7.11; `DetailLayout`):
- Data: `get_work`; for the owner also the base row (`created_at`, `submitted_at`, `revision_count`, `is_hidden`, `team_id`, `hackathon_id`) and, when hidden, the latest own `work.hidden` notification for the reason.
- Owner (author or teammate): `StatusPill`, «Раунд {n}», the ink action of P4-S6, `StatusTimeline`, the lilac feedback card, files (`work-file-row`) → `FilePreview`, links (domain, `rel="noopener noreferrer nofollow ugc"`), «Кто увидит работу» row (`work-privacy`) → `PrivacySheet` (`set_work_visibility`; signature only for the author), team block (team name, members, link) or «Открыть набор в команду» (editable, not anonymous, no team), hidden-by-moderation `Notice` with «Исправить».
- Others (schoolmates): author label (tap on a name label opens a small card with avatar, display name, grade and skills from `profiles` when `author_id` is returned), `VerifiedBadge`, files with the labels the RPC allows, links, description; never a mark or comment.
- «···» `Menu` (`work-menu`): «Поделиться ссылкой» (`/explore/works/[id]` when reviewed + public, else `/projects/[id]`; toast «Ссылка скопирована») · «Редактировать» (editable) · «Удалить черновик» (author, draft; `ConfirmSheet` «Удалить черновик?» / «Это нельзя отменить.») · «Пожаловаться» (others).

**`/projects/[id]/edit`** (docs/02 §7.10 "Edit"): steps 2–6 as one scrolling form plus files; `draft` → sticky ink «Отправить на проверку»; `needs_revision` → «Отправить повторно»; soft «Сохранить»; `submitted` → read-only with ghost «Отозвать с проверки»; `reviewed` → read-only, `Notice` «Чтобы изменить проверенную работу…», privacy controls only.

**`/teams/[id]`** (docs/02 §7.12; `DetailLayout`): header «Команда проекта» or «Команда хакатона «{title}»»; name, `AvatarStack` + «{n} из {max} участников»; «Кого ищем» rows (role label, one line, «{n} места» or `Tag` «Собрано»); «О проекте»; members (`team-member` with `data-id`; «Лидер» tag; lead menu «Убрать из команды», owner «Передать лидерство»); linked work link for members. States: non-member → ink «Подать заявку в команду» → `ApplySheet` (art `puzzle` 64; role radio over open roles, or «Роли не указаны — расскажи, чем поможешь.»; message with «{n}/300»; ink «Отправить заявку»; ghost «Отмена»), 5-pending limit explained, pending → pill + ghost «Отозвать заявку», declined → «Не в этот раз» (applicant only), member → «Ты в команде» + ghost «Выйти из команды», not recruiting → «Команда собрана». Lead → ink «Заявки ({n})» → `ApplicationsSheet` (`application-row`: display name, grade, role, message, time; «Принять в команду» / «Отклонить»), soft «Закрыть набор» / «Открыть набор снова», «Изменить роли» → `RolesEditorSheet`. Registered team after `registration_open`: membership controls hidden with the frozen note. «···»: «Пожаловаться» for non-members.

**`/hackathons/[id]`** (docs/02 §7.13; `DetailLayout`):
- Data: the row through RLS; partner (`partners`) plus the school's `school_partners` with `on_certificates`; my team in this hackathon (`team_members` ⋈ `hackathon_teams`), my led unregistered teams with sizes, my certificate for it (`certificates` with this `hackathon_id`).
- Words block: «Хакатон · {даты}», title, `StatusPill` (`hackathon-status`), «Команды {min}–{max} человек», the ink action from `hackathonViewState`: `registration_open` → «Собрать команду» / «Зарегистрировать команду» (`RegisterTeamSheet`: team picker when several, member list, size check) / size hint / «Регистрация закрыта.»; registered → «Команда зарегистрирована» + members + lead ghost «Отменить регистрацию» while `registration_open`; `in_progress` → «Загрузить материалы» → `MaterialsSheet` (FileDrop, FileRows, links, description ≥ 100 with counter, the surname checkbox, lead ink «Отправить финальные материалы» behind a `ConfirmSheet`, member note «Отправить может только лидер команды.», «До дедлайна {время}») / «Материалы отправлены · {время}» / `Notice` «Приём материалов закрыт.»; `judging` → pill «Итоги готовятся», no action; `finished` → «Открыть грамоту» (→ `/me/certificates`) when I hold one, else «Смотреть итоги» (ranks by team name if `hackathon_teams.rank` is set).
- Sections: «Этапы» `StatusTimeline` (registration until …, start, materials due, results), «Партнёры» `PartnerSeals`, «Правила» `<details>` with the description. Staff and the committee never get student actions; other schools' students on a public hackathon see the announcement only.
- **Organiser panel** (`organiser-panel`; verified staff of the hackathon's school or admin, checked on the server): teams count; rows (`organiser-team`) with team name, members (display name, grade), «Регистрация {время}», «Меньше минимума: {n} из {min}» when below, «Сдано {время}» or «Материалы не сданы»; for submitted teams the files and links from `get_work(submission_work_id)` with download buttons (`organiser-download`, original names). Ink next-status button (`organiser-next-status`) «Открыть регистрацию» / «Начать» / «Подвести итоги» → `ConfirmSheet` (`status-confirm`) with the matching body; «Начать» lists teams below the minimum; `judging` shows no button (P7 slot); ghost «Изменить» → `/teacher/hackathons?edit=<id>`.

**`/teacher/hackathons`** (docs/02 §7.34): the segmented control «Волонтёрство · Хакатоны» (Хакатоны active; Волонтёрство → `/teacher/initiatives`); inline ink «Создать хакатон» (`hb-new`) → `?new=1`; `ListRow`s of the school's hackathons (title, `StatusPill`, dates, «Команд: {n}») → `/hackathons/[id]`; empty «Вы ещё не создали хакатонов.». `?new=1` / `?edit=<id>` render `HackathonBuilder` (docs/02 §7.19 form pattern; fields of P4-S13 with test ids `hb-title`, `hb-summary`, `hb-description`, `hb-reg-from`, `hb-reg-to`, `hb-start`, `hb-end`, `hb-deadline`, `hb-min`, `hb-max`, `hb-max-teams`, `hb-partner`, `hb-visibility-school|public`, `hb-open-now`, `hb-publish`; edit: «Сохранить», «Удалить хакатон» while announced). No grade fields and no rules PDF (Stage 2).

**`/explore`** (docs/02 §7.32; `PublicShell`): violet hero «Витрина школы» + lead, `ChipGroup layout="scroll"` Все · Проекты · Ресерчи · Волонтёрство · Хакатоны (`explore-chip-*`, URL `?chip=`), `SearchField` «Поиск по теме» (`explore-search`, `?q=`, ≥ 2 characters). «Все»: sections «Работы» (6 `WorkCard context="public"`, `work-card` with `data-id`), the violet band «Хочешь так же?» + white «Зарегистрироваться» → `/signup?role=student&src=showcase` (`explore-band-signup`, hidden when signed in), «Акции» (3 `EventCard variant="preview"`, `event-card`) and «Хакатоны» (3 `HackathonCard`s that open the sheet of P4-S19), each with «Все ›» to its chip. Chips list 24 per page with «Показать ещё». `q` goes to `showcase_works` and `showcase_initiatives`; hackathons are filtered by title on the server. Empty: §7.33 row 16. Desktop: landing style, 3-column grid. Guests' covers are signed with the anonymous client.

**`/explore/works/[id]`**: `showcase_work`; title, `Tag`s type and subject, tags, author label (`public-work-author`; «Автор скрыт» when null), school, `VerifiedBadge` with school and date, «Защищено», description, links, files (`public-work-file`) with `FilePreview` through `getPublicWorkFileUrl`; ink «Открыть работу» opens file 1; `generateMetadata`: title = work title + « · » + `brand.name` (`src/config/brand.ts`, never a literal product name), Open Graph title + site name `brand.name` only, no image, no author. Never marks, reviewer, comments or profile links.

**`/explore/initiatives/[id]`**: if P3 built it, check it against P4-S18 and finish; otherwise reuse P3's detail components with `showcase_initiative`: organiser line per Δ3 (school name when `organized_by_school`; «Предложил ученик · куратор {curator_label}» when the organiser label is null and a curator label exists; else `organizer_label`), date and time, place, format, places left, hours, description; never participants; the join block of P4-S18.

**Home and `/me`** (extend what P2/P3 built; do not restyle): rules 5 and 6 inserted into the existing pill function in docs/01 §4.2.1 order; «Ищут в команду» (`rankTeamCalls`, ≤ 2) and «Мои работы» (≤ 2) after «Для тебя»; the summary card's «Работы» count = my reviewed works; `/me` «Мои работы» (≤ 3 `WorkCard context="mine"` + «Все»).

**Shared client components** (data-bound, in `src/features/<domain>/components/`): `WorkBuilder`, `WorkEditor`, `FileManager` (FileDrop + rows + upload queue), `SubmitSheet`, `PrivacySheet`, `TeamCallSheet`, `ApplySheet`, `ApplicationsSheet`, `RolesEditorSheet`, `RegisterTeamSheet`, `MaterialsSheet`, `OrganiserPanel`, `HackathonBuilder`, `ReportSheet` (reasons as `OptionRow`s, `TextArea` ≤ 300, the danger line, ink «Отправить жалобу», `report-submit`). Client components see only the namespaces listed in `src/i18n/client-namespaces.ts` (AGENTS.md › i18n): in the commit that adds the first client component calling `useTranslations('projects')`, `('teams')`, `('hackathons')` or `('explore')`, append that namespace there (`common`, which holds `common.report.*`, and `errors` are listed since P1). Notification items: map `team.application_new`, `team.application_decided` → art `blocks`; `hackathon.registered`, `hackathon.registration_open` → `trophy`; `work.submitted` → `document` (docs/02 §4.6), in P3's `NotificationItem` mapping.

## 7. Copy (i18n)

Add keys to `messages/ru.json` first, then `en.json` and `kk.json`; list every new KK string in `messages/kk.review.md`. Reuse before adding: docs/01 §11.7 (`projects.*`), §11.8 (`teams.*` incl. `teams.role.*`, `teams.noContacts`, `teams.declinedNotice`; `hackathons.*`), §11.9 (`common.report.button`, `common.report.danger`, `common.report.tooMany`; split `common.report.reasons` into `common.report.reason.<personal_data|bullying|plagiarism|inappropriate|spam|other>` with the same words), §11.11 (`notifications.team_application_new.body` gets `role` = `roleLabel(payload.role)` or `teams.anyRole`; `notifications.team_application_decided.body` gets `decision` = `payload.status`; `notifications.work_submitted.body`), §11.12 (`errors.workUnavailable`, `explore.empty`); docs/02 tables of §7.9–§7.13, §7.32, §7.7 (guest lines), §7.33 rows 3–6 and 16, §7.34 (organiser buttons) and §8.6 (status pills). Do not add `hackathons.judging` «Жюри смотрит» (no jury in the MVP; the §8.6 pill «Итоги готовятся» covers `judging`) and do not add «Завершить и выдать грамоты» (P7). Address students with «ты», teachers with «вы»; gender-neutral Russian.

New keys (not in the docs):

| Key | RU | KK ⚑ | EN |
|---|---|---|---|
| `projects.builder.step` | Шаг {n} из {total} | {total} қадамның {n}-қадамы | Step {n} of {total} |
| `projects.builder.descriptionHint` | От 100 символов: о чём работа, что ты сделал и что получилось. | Кемінде 100 таңба: жұмыс не туралы, не істедің, не шықты. | At least 100 characters: what it is about, what you did, what came out of it. |
| `projects.builder.tagsLabel` | Теги (до 5) | Тегтер (5-ке дейін) | Tags (up to 5) |
| `projects.builder.customTag` | Свой тег | Өз тегің | Custom tag |
| `projects.builder.linkLabel` | Ссылка на видео или репозиторий | Бейнеге немесе репозиторийге сілтеме | Link to a video or repository |
| `projects.builder.linkHttps` | Ссылка должна начинаться с https:// | Сілтеме https:// деп басталуы керек | The link must start with https:// |
| `projects.builder.linksMax` | Не больше 10 ссылок. | 10 сілтемеден аспасын. | No more than 10 links. |
| `projects.builder.bigFile` | Большой файл — загрузка займёт время | Үлкен файл — жүктеу уақыт алады | Large file — the upload will take a while |
| `projects.builder.setCover` | Сделать обложкой | Мұқаба ету | Make it the cover |
| `projects.builder.removeCover` | Убрать обложку | Мұқабаны алып тастау | Remove the cover |
| `projects.builder.rename` | Переименовать | Атын өзгерту | Rename |
| `projects.builder.moveUp` / `.moveDown` | Выше / Ниже | Жоғары / Төмен | Move up / Move down |
| `projects.builder.removeFile` | Удалить файл | Файлды жою | Remove file |
| `projects.builder.reason.type` | формат {ext} не поддерживается | {ext} форматы қолданылмайды | the {ext} format isn't supported |
| `projects.builder.reason.size` | больше {n} МБ | {n} МБ-тан үлкен | larger than {n} MB |
| `projects.builder.reason.heic` | фото в формате HEIC — сохрани его как JPG | фото HEIC форматында — оны JPG етіп сақта | the photo is HEIC — save it as JPG |
| `projects.builder.reason.decode` | не получилось обработать фото | фотоны өңдеу мүмкін болмады | the photo couldn't be processed |
| `projects.builder.anonymousNoTeam` | Анонимная работа не может искать команду: участникам важно знать, к кому они идут. | Анонимді жұмыс командаға адам іздей алмайды: қатысушылар кімге қосылатынын білуі керек. | An anonymous work can't look for teammates: people need to know whose team they join. |
| `projects.builder.teamNoAnonymous` | У работы есть команда — анонимная подпись недоступна. | Жұмыстың командасы бар — анонимді қолтаңба қолжетімсіз. | This work has a team, so the anonymous signature isn't available. |
| `projects.builder.signaturePseudonym` | Псевдоним ({pseudonym}) | Бүркеншік ат ({pseudonym}) | Pseudonym ({pseudonym}) |
| `projects.builder.signatureAnonymous` | Анонимно | Анонимді | Anonymously |
| `projects.builder.reviewerPool` | Любой учитель школы | Мектептің кез келген мұғалімі | Any teacher at the school |
| `projects.builder.youngPublic` | На открытой витрине ученики 5–8 классов всегда видны под псевдонимом. | Ашық витринада 5–8 сынып оқушылары әрқашан бүркеншік атпен көрінеді. | On the public showcase, students in grades 5–8 always appear under their pseudonym. |
| `projects.builder.noSurnameRequired` | Отметь, что в файлах нет твоей фамилии. | Файлдарда тегің жоқ екенін белгіле. | Confirm that your surname isn't in the files. |
| `projects.submitSheet.title` | Отправить на проверку? | Тексеруге жібереміз бе? | Send it for review? |
| `projects.submitSheet.reviewer` | Проверит: {name} | Тексеретін: {name} | Reviewer: {name} |
| `projects.files.neutral` | Файл {n} · {type} | Файл {n} · {type} | File {n} · {type} |
| `projects.files.download` | Скачать | Жүктеп алу | Download |
| `projects.files.openNewTab` | Открыть в новой вкладке | Жаңа бетте ашу | Open in a new tab |
| `projects.files.openMain` | Открыть работу | Жұмысты ашу | Open the work |
| `projects.files.imageAlt` | Изображение к работе «{title}», {n} из {m} | «{title}» жұмысына сурет, {m}-нің {n}-і | Image for “{title}”, {n} of {m} |
| `projects.shareCopied` | Ссылка скопирована | Сілтеме көшірілді | Link copied |
| `projects.verifiedOn` | Проверено · {date} | Тексерілді · {date} | Reviewed · {date} |
| `projects.feedbackTitle` | Отзыв учителя | Мұғалімнің пікірі | Teacher's feedback |
| `projects.hiddenTitle` | Работу скрыли | Жұмыс жасырылды | This work is hidden |
| `projects.hiddenBody` | Причина: {reason}. Исправь работу и напиши учителю. | Себебі: {reason}. Жұмысты түзетіп, мұғалімге жаз. | Reason: {reason}. Fix the work and tell your teacher. |
| `projects.hiddenFix` | Исправить | Түзету | Fix it |
| `projects.privacyOnlyAuthor` | Подпись меняет только автор. | Қолтаңбаны тек автор өзгертеді. | Only the author changes the signature. |
| `projects.timeline.created` | Черновик создан | Нобай жасалды | Draft created |
| `projects.timeline.submitted` | Отправлено на проверку | Тексеруге жіберілді | Sent for review |
| `projects.timeline.defended` | Защита проведена | Қорғау өтті | Defence held |
| `projects.team` | Команда | Команда | Team |
| `projects.allEmptyTitle` | Пока нет проверенных работ. | Әзірге тексерілген жұмыс жоқ. | No reviewed works yet. |
| `projects.allEmptyBody` | Работы появляются здесь после проверки учителем. | Жұмыстар мұғалім тексергеннен кейін осында шығады. | Works show up here after a teacher reviews them. |
| `projects.more` | Показать ещё | Тағы көрсету | Show more |
| `teams.sheet.title` | Набор в команду | Командаға адам іздеу | Find teammates |
| `teams.sheet.name` | Название команды | Команда атауы | Team name |
| `teams.sheet.about` | О чём проект (необязательно) | Жоба не туралы (міндетті емес) | What the project is about (optional) |
| `teams.sheet.customRole` | Своя роль | Өз рөлің | Custom role |
| `teams.sheet.roleLine` | Одна строка: что будет делать | Бір жол: не істейді | One line: what they'll do |
| `teams.sheet.work` | Для работы (необязательно) | Жұмыс үшін (міндетті емес) | For a work (optional) |
| `teams.sheet.needRole` | Добавь хотя бы одну роль. | Кемінде бір рөл қос. | Add at least one role. |
| `teams.sheet.hackathonName` | Команда · {title} | Команда · {title} | Team · {title} |
| `teams.sheet.hackathonAbout` | Собираем команду на хакатон «{title}». | «{title}» хакатонына команда жинаймыз. | We're building a team for the hackathon “{title}”. |
| `teams.lead` | Лидер | Көшбасшы | Lead |
| `teams.members` | Участники | Қатысушылар | Members |
| `teams.mine` | Мои команды | Менің командаларым | My teams |
| `teams.reopen` | Открыть набор снова | Іздеуді қайта ашу | Reopen recruiting |
| `teams.leaveConfirmTitle` | Выйти из команды? | Командадан шығасың ба? | Leave the team? |
| `teams.leaveConfirmBody` | Твоя роль снова откроется. | Рөлің қайта ашылады. | Your role opens up again. |
| `teams.remove` | Убрать из команды | Командадан шығару | Remove from the team |
| `teams.removeConfirm` | Убрать {name} из команды? | {name} командадан шығарылсын ба? | Remove {name} from the team? |
| `teams.handOverTitle` | Кому передать лидерство? | Көшбасшылықты кімге бересің? | Who becomes the lead? |
| `teams.frozen` | После старта хакатона состав команды не меняется. | Хакатон басталған соң команда құрамы өзгермейді. | The team can't change after the hackathon starts. |
| `teams.forHackathon` | Команда хакатона «{title}» | «{title}» хакатонының командасы | Team for the hackathon “{title}” |
| `teams.anyRole` | любая роль | кез келген рөл | any role |
| `teams.noRoles` | Роли не указаны — расскажи, чем поможешь. | Рөлдер көрсетілмеген — немен көмектесетініңді айт. | No roles listed — say how you'd help. |
| `teams.slots` | {n, plural, one {# место} few {# места} many {# мест} other {# места}} | {n} орын | {n, plural, one {# spot} other {# spots}} |
| `teams.slotsBelowFilled` | Мест не может быть меньше, чем уже занято. | Орын саны бос емес орындардан аз бола алмайды. | Spots can't be fewer than those already taken. |
| `teams.messageCounter` | {n}/300 | {n}/300 | {n}/300 |
| `hackathons.builder.newTitle` | Новый хакатон | Жаңа хакатон | New hackathon |
| `hackathons.builder.editTitle` | Изменить хакатон | Хакатонды өзгерту | Edit the hackathon |
| `hackathons.builder.summary` | Коротко для карточки | Карточкаға қысқаша | Short line for the card |
| `hackathons.builder.description` | Описание и правила | Сипаттама және ережелер | Description and rules |
| `hackathons.builder.registrationFrom` / `.registrationTo` | Регистрация с / Регистрация до | Тіркеу басталуы / Тіркеу аяқталуы | Registration opens / Registration closes |
| `hackathons.builder.start` / `.end` | Старт / Финиш | Басталуы / Аяқталуы | Start / End |
| `hackathons.builder.deadline` | Сдача материалов до | Материал тапсыру мерзімі | Materials due |
| `hackathons.builder.teamSize` | Размер команды | Команда саны | Team size |
| `hackathons.builder.maxTeams` | Максимум команд (необязательно) | Командалардың ең көп саны (міндетті емес) | Maximum teams (optional) |
| `hackathons.builder.partner` | Партнёр (необязательно) | Серіктес (міндетті емес) | Partner (optional) |
| `hackathons.builder.visibility` | Где видно | Қайда көрінеді | Visible to |
| `hackathons.builder.visibilitySchool` / `.visibilityPublic` | Школа / Школа и витрина | Мектеп / Мектеп және витрина | School / School and showcase |
| `hackathons.builder.openNow` | Сразу открыть регистрацию | Тіркеуді бірден ашу | Open registration right away |
| `hackathons.builder.publish` / `.save` | Опубликовать / Сохранить | Жариялау / Сақтау | Publish / Save |
| `hackathons.builder.delete` | Удалить хакатон | Хакатонды жою | Delete the hackathon |
| `hackathons.builder.deleteConfirm` | Удалить хакатон? Это нельзя отменить. | Хакатонды жоямыз ба? Мұны қайтару мүмкін емес. | Delete the hackathon? This can't be undone. |
| `hackathons.builder.errEnd` | Финиш должен быть позже старта. | Аяқталуы басталуынан кейін болуы керек. | The end must be after the start. |
| `hackathons.builder.errRegistration` | Регистрация должна закончиться не позже старта. | Тіркеу басталғанға дейін аяқталуы керек. | Registration must close by the start. |
| `hackathons.builder.errDeadline` | Сдача материалов — между стартом и финишем. | Материал тапсыру басталуы мен аяқталуы арасында болсын. | The materials deadline must fall between the start and the end. |
| `hackathons.builder.errTeamSize` | Минимум не может быть больше максимума. | Ең азы ең көбінен аспауы керек. | The minimum can't exceed the maximum. |
| `hackathons.teacherEmptyTitle` | Вы ещё не создали хакатонов. | Сіз әлі хакатон құрған жоқсыз. | You haven't created any hackathons yet. |
| `hackathons.teacherEmptyBody` | Хакатон появится у учеников сразу после публикации. | Хакатон жарияланған соң оқушыларға бірден көрінеді. | Students see a hackathon as soon as you publish it. |
| `hackathons.registered` | Команда зарегистрирована | Команда тіркелді | Team registered |
| `hackathons.registerSheetTitle` | Зарегистрировать «{team}»? | «{team}» командасын тіркейміз бе? | Register “{team}”? |
| `hackathons.unregister` | Отменить регистрацию | Тіркеуді болдырмау | Cancel registration |
| `hackathons.unregisterConfirm` | Отменить регистрацию команды? | Команданың тіркеуін болдырмаймыз ба? | Cancel the team's registration? |
| `hackathons.sizeHint` | В команде {n}, нужно {min}–{max}. Позови ещё участников. | Командада {n} адам, керегі {min}–{max}. Тағы қатысушы шақыр. | Your team has {n}; you need {min}–{max}. Invite more people. |
| `hackathons.registrationClosed` | Регистрация закрыта. | Тіркеу жабылды. | Registration is closed. |
| `hackathons.submittedAt` | Материалы отправлены · {time} | Материалдар жіберілді · {time} | Materials sent · {time} |
| `hackathons.onlyLeadSubmits` | Отправить может только лидер команды. | Тек команда көшбасшысы жібере алады. | Only the team lead can submit. |
| `hackathons.submitConfirm` | Отправить финальные материалы? После этого их нельзя изменить. | Қорытынды материалдарды жібереміз бе? Кейін оларды өзгерту мүмкін емес. | Submit the final materials? You can't change them afterwards. |
| `hackathons.materialsDescription` | О решении (от 100 символов) | Шешім туралы (кемінде 100 таңба) | About your solution (100+ characters) |
| `hackathons.stage.registration` / `.start` / `.deadline` / `.results` | Регистрация команд / Старт / Сдача материалов / Итоги | Командаларды тіркеу / Басталуы / Материал тапсыру / Қорытынды | Team registration / Start / Materials due / Results |
| `hackathons.teamsCount` | Команд: {n} | Командалар: {n} | Teams: {n} |
| `hackathons.organiser.title` | Панель организатора | Ұйымдастырушы панелі | Organiser panel |
| `hackathons.organiser.teams` | Команды ({n}) | Командалар ({n}) | Teams ({n}) |
| `hackathons.organiser.noTeams` | Пока ни одна команда не зарегистрировалась. | Әзірге бірде-бір команда тіркелген жоқ. | No teams have registered yet. |
| `hackathons.organiser.registeredAt` | Регистрация {time} | Тіркелді {time} | Registered {time} |
| `hackathons.organiser.notSubmitted` | Материалы не сданы | Материалдар тапсырылмаған | No materials yet |
| `hackathons.organiser.submittedAt` | Сдано {time} | Тапсырылды {time} | Submitted {time} |
| `hackathons.organiser.belowMin` | Меньше минимума: {n} из {min} | Ең аз саннан кем: {n}/{min} | Below the minimum: {n} of {min} |
| `hackathons.organiser.confirmOpen` | Открыть регистрацию? Ученики школы получат уведомление. | Тіркеуді ашамыз ба? Мектеп оқушыларына хабарлама барады. | Open registration? Students at the school get a notification. |
| `hackathons.organiser.confirmStart` | Начать хакатон? Регистрация закроется. | Хакатонды бастаймыз ба? Тіркеу жабылады. | Start the hackathon? Registration closes. |
| `hackathons.organiser.belowMinList` | Команды меньше минимума: | Ең аз саннан кем командалар: | Teams below the minimum: |
| `hackathons.organiser.confirmJudging` | Подвести итоги? Приём материалов закроется. | Қорытындылауға көшеміз бе? Материал қабылдау жабылады. | Start judging? Submissions close. |
| `hackathons.organiser.forwardOnly` | Статус меняется только вперёд. | Мәртебе тек алға өзгереді. | The status only moves forward. |
| `hackathons.organiser.edit` | Изменить | Өзгерту | Edit |
| `hackathons.place` | {n} место | {n}-орын | Place {n} |
| `explore.section.works` / `.initiatives` / `.hackathons` | Работы / Акции / Хакатоны | Жұмыстар / Акциялар / Хакатондар | Works / Actions / Hackathons |
| `explore.seeAll` | Все | Барлығы | See all |
| `explore.searchMin` | Введи хотя бы 2 символа. | Кемінде 2 таңба енгіз. | Type at least 2 characters. |
| `explore.initiativeUnavailableTitle` | Акция недоступна. | Акция қолжетімсіз. | This action isn't available. |
| `explore.initiativeUnavailableBody` | Её отменили или скрыли. | Ол тоқтатылды немесе жасырылды. | It was cancelled or hidden. |
| `common.report.details` | Что случилось? (необязательно) | Не болды? (міндетті емес) | What happened? (optional) |
| `common.report.send` | Отправить жалобу | Шағым жіберу | Send report |
| `common.report.sent` | Жалоба отправлена. Спасибо. | Шағым жіберілді. Рақмет. | Report sent. Thank you. |
| `notifications.hackathon_registered.body` | Команда «{team}» зарегистрирована на «{title}». | «{team}» командасы «{title}» хакатонына тіркелді. | Team “{team}” is registered for “{title}”. |
| `notifications.hackathon_registration_open.body` | Открыта регистрация на хакатон «{title}». | «{title}» хакатонына тіркеу ашылды. | Registration is open for the hackathon “{title}”. |
| `notifications.team_application_new.title` | Заявка в команду | Командаға өтінім | Team application |
| `notifications.team_application_decided.title` | Ответ по заявке | Өтінім бойынша жауап | Application update |
| `notifications.hackathon_registered.title`, `notifications.hackathon_registration_open.title` | Хакатон | Хакатон | Hackathon |
| `notifications.work_submitted.title` | Работа на проверку | Тексеруге жұмыс | Work to review |

Error copy (`errors.<key>`; add what is missing and replace placeholder text P1 may have left; keep existing human copy):

| Key | RU | KK ⚑ | EN |
|---|---|---|---|
| `too_many_applications` (Δ4) | У тебя уже 5 заявок на рассмотрении. Дождись ответа или отзови одну. | Сенде қаралып жатқан 5 өтінім бар. Жауап күт немесе біреуін қайтарып ал. | You already have 5 applications waiting. Wait for an answer or withdraw one. |
| `description_too_short` | Опиши работу подробнее: нужно хотя бы 100 символов. | Жұмысты толығырақ сипатта: кемінде 100 таңба керек. | Describe the work in more detail: at least 100 characters. |
| `file_or_link_required` | Добавь хотя бы один файл или ссылку. | Кемінде бір файл немесе сілтеме қос. | Add at least one file or link. |
| `reviewer_invalid` | Этот учитель не может проверить работу. Выбери другого. | Бұл мұғалім жұмысты тексере алмайды. Басқасын таңда. | This teacher can't review the work. Pick someone else. |
| `not_withdrawable` | Учитель уже принял решение — отозвать нельзя. | Мұғалім шешім қабылдап қойды — қайтарып алуға болмайды. | A teacher has already decided — you can't withdraw it. |
| `only_author_changes_signature` | Подпись работы меняет только автор. | Жұмыстың қолтаңбасын тек автор өзгертеді. | Only the author can change the signature. |
| `team_not_found` | Команда не найдена. | Команда табылмады. | Team not found. |
| `team_not_recruiting` | Команда больше не набирает участников. | Команда енді қатысушы іздемейді. | This team isn't recruiting anymore. |
| `already_member` | Ты уже в этой команде. | Сен осы командадасың. | You're already in this team. |
| `role_not_open` / `role_full` | В этой роли уже нет мест. | Бұл рөлде орын қалмады. | No spots left in this role. |
| `team_full` | В команде нет мест. | Командада орын жоқ. | The team is full. |
| `already_in_another_team_for_hackathon` | Этот ученик уже в другой команде этого хакатона. | Бұл оқушы осы хакатонның басқа командасында. | This student is already in another team for this hackathon. |
| `owner_cannot_leave` | Сначала передай лидерство. | Алдымен көшбасшылықты бер. | Hand over the lead first. |
| `new_owner_must_be_member` | Лидером может стать только участник команды. | Көшбасшы тек команда мүшесі бола алады. | Only a team member can become the lead. |
| `registration_closed` | Регистрация закрыта. | Тіркеу жабылды. | Registration is closed. |
| `hackathon_not_open_to_team` | Этот хакатон только для своей школы. | Бұл хакатон тек өз мектебі үшін. | This hackathon is only for its own school. |
| `team_already_registered` | Команда уже зарегистрирована на хакатон. | Команда хакатонға тіркеліп қойған. | The team is already registered for a hackathon. |
| `team_size_out_of_range` | Размер команды не подходит под правила хакатона. | Команда саны хакатон ережесіне сай емес. | The team size doesn't fit the hackathon rules. |
| `hackathon_full` | Мест для команд больше нет. | Командаларға орын қалмады. | There's no room for more teams. |
| `member_in_another_team` | Кто-то из команды уже участвует в этом хакатоне с другой командой. | Командадан біреу бұл хакатонға басқа командамен қатысып жатыр. | Someone in your team is already in this hackathon with another team. |
| `submission_closed` | Приём материалов закрыт. | Материал қабылдау жабылды. | Submissions are closed. |
| `work_must_belong_to_team` | Материалы должны быть работой этой команды. | Материалдар осы команданың жұмысы болуы керек. | The materials must be this team's work. |
| `team_not_registered` | Команда не зарегистрирована на хакатон. | Команда хакатонға тіркелмеген. | The team isn't registered for the hackathon. |
| `too_many_files` | В работе уже 20 файлов — это максимум. | Жұмыста 20 файл бар — бұл ең көбі. | The work already has 20 files — that's the maximum. |
| `storage_quota_exceeded` | Твои файлы заняли 100 МБ — это предел. Удали лишние или добавь ссылку. | Файлдарың 100 МБ алды — бұл шек. Артығын өшір немесе сілтеме қос. | Your files take up 100 MB — that's the limit. Delete some or add a link. |
| `not_a_verified_student`, `not_a_verified_member`, `only_verified_students` | Сначала подтверди школу. | Алдымен мектебіңді раста. | Confirm your school first. |
| `invalid_transition` | Статус уже изменился. Обнови страницу. | Мәртебе өзгеріп қойды. Бетті жаңарт. | The status has already changed. Refresh the page. |

## 8. Security, privacy and performance checklist for this phase

- [ ] **RLS / N8:** no new table; `public_author_label` is not client-writable (test); all reads go through RLS or the masked RPCs; `/explore` reads only `showcase_*`, `schools`, `partners`, `school_partners`; no P4 code imports `src/lib/supabase/admin.ts`.
- [ ] **N5 / N9:** author labels come only from the database (never computed in TypeScript from `author_id`); file names only as the RPC returns them; neutral download names for masked viewers; object paths `<work_id>/<uuid>.<ext>`; photos re-encoded without EXIF/GPS; the surname checkbox enforced on the server; the grades 5–8 notice; anonymous works cannot recruit; teams stay school-only (`visibility = 'school'`).
- [ ] **N6:** root `noindex` kept on every P4 route (no override); Open Graph of public works = title + `brand.name`, no image; no names, pseudonyms or titles in URLs or analytics; user links `https:` only with `rel="noopener noreferrer nofollow ugc"`; no `dangerouslySetInnerHTML`.
- [ ] **Validation:** zod in every action, limits mirrored from §5.6; the application-message filter; UUID route params checked; the hackathon status enum excludes `finished`.
- [ ] **Authorisation:** every action calls `requireViewer`/`requireRole` (except `getPublicWorkFileUrl`, which reads only `showcase_work`); client-supplied user, school or status values are never trusted; the organiser panel is decided on the server and the RPC re-checks; the NULL gotcha rules apply to the migration (§7.6).
- [ ] **Rate limits and quotas:** DB buckets `submit_work` 20/h and `apply_to_team` 20/h; autosave debounced 5 s; ≤ 2 parallel uploads; client pre-checks for 20 files and 100 MB plus the DB trigger; failed or cancelled attaches delete the object.
- [ ] **Performance:** `compressorjs` and `FilePreview` load lazily; covers in one `createSignedUrls` per page and `loading="lazy"`; lists paginate at 24; no new data-fetching libraries; nothing authenticated is cached by the service worker.
- [ ] **CSP:** PDFs preview in `<iframe>` (`object-src 'none'`).
- [ ] **Accessibility (docs/02 §9):** `FileRow` buttons named with the file, progress as `progressbar`, `ErrorSummary` focus rules, targets ≥ 44 px, decorative art `alt=""`, image alt from `projects.files.imageAlt`, `prefers-reduced-motion`.
- [ ] **Analytics:** only events 12, 14–17 with their docs/01 §12.2 properties; never titles, messages, file names or queries.

## 9. Tests and verification

**Unit (Vitest, `tests/unit/{works,teams,hackathons}/*.test.ts`):**
- `files.test.ts`: `validateFile` accepts the 7 N4 types (also by extension when `file.type` is empty), refuses `.mov`, `.heic` (own reason), `.svg`, `.zip`, `.exe`, an empty file, a 21 MB PDF, a PDF named `.png`; `extFromMime`; `buildStoragePath` matches `^<uuid>/<uuid>\.(pdf|docx|pptx|xlsx|jpg|png|webp)$` and never contains the original name; `sanitizeFileName` (path parts, control characters, 200 characters, `.jpg` after re-encoding); `neutralFileName(3, 'application/pdf')` = `qadam-file-3.pdf`.
- `links.test.ts`: `https://youtu.be/x` → video, `https://github.com/a/b` → repo, `https://example.org` → other with label `example.org`; `http://…`, `javascript:alert(1)`, `ftp://…` refused; an 11th link refused.
- `schemas.test.ts`: title 4/5/160/161 characters; description 99/100/5000/5001; 6 tags refused; a 31-character tag refused; subject outside `WORK_SUBJECTS` refused; `noSurnameConfirmed` required only when the signature is not the name and files exist.
- `summary.test.ts`: `deriveSummary` ≤ 280 characters, cut at a word boundary with «…», short text unchanged.
- `status.test.ts`: `primaryActionForWork` for draft, submitted, needs_revision, reviewed and defended (owner) and «none» for non-owners; `timelineFromWork` order and dates.
- `message.test.ts`: refuses `https://x.kz`, `www.insta.com`, `t.me/abc`, `insta.com`, `a@b.kz`, `+7 701 000 00 00`, `8 (701) 000-00-00`, `87010000000`; accepts «Учусь в 9 классе, пишу на C++ и Python», «Был на олимпиаде 2025».
- `roles.test.ts`: `roleLabel('designer')` and `roleLabel('дизайнер')` → `teams.role.designer`; a custom title is returned as is. `rank.test.ts`: `rankTeamCalls` puts a call whose role matches a skill first and excludes my teams.
- `state.test.ts`: `hackathonViewState` for every status × (no team, lead with valid size, lead with size outside the range, registered member, registered lead, submitted, deadline passed, window closed, holder of a certificate); `nextOrganiserStatus` never returns `finished`; `teamsBelowMinimum`. `hackathon-schema.test.ts`: the date rules, sizes 0/1/10/11, min > max, the `+05:00` conversion of `2026-12-20T10:00`.

**Database (pgTAP):** `pnpm db:reset && pnpm db:test` runs every file green, including the 22 assertions of `supabase/tests/031-works-teams-rules.sql`; `pnpm db:advisors` shows only the expected lints (docs/03 §7.5).

**Playwright (`tests/e2e/p4-*.spec.ts`; Mobile Chrome, Mobile Safari and Desktop Chrome; run after `pnpm db:reset`; `test.describe.configure({ mode: 'serial' })` inside each spec; selectors by `data-testid` or role + name only; add `storageState` fixtures for `s2`, `s3`, `vol2`, `dana` next to the existing ones; fixtures `tests/e2e/fixtures/sample.pdf` (a tiny valid PDF) and `sample.png`):**
1. `p4-works.spec.ts` — as aru: `projects-new` → `builder-type-research` → title and a 120-character description → `builder-next` → subject → upload `sample.pdf` and `sample.png` via `builder-file-input` and wait for both `file-row[data-state=done]` → add `https://youtu.be/dQw4w9WgXcQ` → skip the team step → `builder-signature-pseudonym`, `builder-visibility-school` → `builder-submit` without `builder-no-surname` shows the field error → tick it → `builder-submit` → `submit-sheet-confirm` → «Работа на проверке.» → open the work: `work-status` reads «На проверке» → `work-withdraw` → «Черновик». As s2: open `/projects/50000000-0000-4000-a000-000000000004` → `work-feedback` contains «Нет раздела о целях проекта.» → `work-revise` → edit the description → «Отправить повторно» → confirm → «На проверке» and «Раунд 2».
2. `p4-teams.spec.ts` — as s3: `/projects?seg=teams` → `teamcall-open` → name «Тестовая команда», preset «Дизайнер» × 1 → `teamcall-submit` → on `/teams/<id>`. As vol2: open it → `team-apply` → pick the role → message «Пишите мне: test@example.com» → the no-contacts error → message «Рисую в Figma» → `apply-submit` → «Заявка отправлена». As s3: `team-applications` → `application-accept` → a `team-member` row «Алия Ж.»; the role reads «Собрано»; the page reads «Команда собрана».
3. `p4-hackathon.spec.ts` — as dana: `/teams/30000000-0000-4000-a000-000000000002` → accept s4's application. `/hackathons/40000000-0000-4000-a000-000000000001` → `hackathon-register` → `register-confirm` → «Команда зарегистрирована». As teacher (`g.serikovna`): same page → `organiser-panel` lists «Eco Coders» → `organiser-next-status` («Начать») → `status-confirm` → pill «Идёт». As dana: `hackathon-upload` → upload `sample.pdf`, add a GitHub link, a 120-character description, tick the surname box → `materials-submit` → confirm → `materials-submitted`. As teacher: the «Eco Coders» row shows «Сдано …»; `organiser-download` produces a download (or a request to the Storage signed URL); `organiser-next-status` («Подвести итоги») → confirm → pill «Итоги готовятся» and no further status button.
4. `p4-showcase.spec.ts` — no session: `/explore` shows 2 `work-card`s («Star-9» and «Автор скрыт») and `explore-band-signup` whose `href` carries `role=student` and `src=showcase`; `explore-chip-research` → only «Качество воды в реке Есиль»; open it: «Проверено», `public-work-file` reads «Файл 1 · PDF» (never «Отчёт.pdf»), no mark text, `meta[name="robots"]` contains `noindex`; `/explore/works/50000000-0000-4000-a000-000000000002` → «Работа недоступна»; `explore-chip-volunteering` → open «Онлайн-марафон чтения для младших классов» → `public-initiative-join` → URL path `/signup` with the search params `role=student`, `src=showcase` and `next=/volunteer/20000000-0000-4000-a000-000000000002`; `explore-search` «вод» → only the water research; `explore-chip-hackathons` → `hackathon-card` → the sheet shows «BI Group». Run `@axe-core/playwright` on `/explore` and the builder if P1 installed it: no serious or critical issues.

**Manual QA script** (each step at 390 × 844 first, then 1440; take the screenshots of §10 along the way):
1. Guest: `/` → «Войти как посетитель» → `/explore`: no grades, marks, people or profile links; open both works; download the PDF and check the file name is `qadam-file-1.pdf`; the hackathon sheet; the public action's «Записаться» path.
2. aru: builder end to end with a real phone photo (iPhone and Android if available); upload a 25 MB PDF (refused), a `.mov` (refused), go offline during an upload («Не загрузилось» → «Повторить»), cancel an upload; rename, reorder, make the photo the cover; download the uploaded photo and run `exiftool` (no GPS, no camera fields); repeat with a small JPEG (≤ 1920 px) that carries GPS (`exiftool -GPSLatitude=43.24 -GPSLatitudeRef=N -GPSLongitude=76.95 -GPSLongitudeRef=E small.jpg`): the uploaded copy has no GPS either (`strict: false`, §5.4).
3. aru: autosave — type, wait 6 s, reload: text kept; ✕ with unsaved changes asks «Сохранить черновик?».
4. aru: send, withdraw, send again; open «Кто увидит работу» on a submitted work and change the visibility.
5. s2: the needs_revision loop up to «Раунд 2».
6. s3 + vol2: the team flow; vol2 also tries a sixth application after creating five pending ones (optional) and sees the limit message.
7. aru (member of «Smart Astana»): «Выйти из команды» → the «разработчик» role reopens; timur (owner) sees «Сначала передай лидерство.» and hands over to s1.
8. Teacher: `/teacher/hackathons?new=1`: try an end before the start (error), then publish with «Сразу открыть регистрацию»; as aru the bell shows «Открыта регистрация на хакатон …».
9. dana + s4 + teacher: the hackathon flow of e2e spec 3; check the organiser downloads open with original names; the panel offers nothing at `judging`.
10. R7: dana opens «Умная теплица» → «Кто увидит работу» → «Открытая витрина»; zavuch sets dana's grade to 7 in `/teacher/school` («Изменить класс»); as a guest `/explore` shows «GreenHouse»; as s4 `/projects` shows «Дана О.»; set the grade back to 11.
11. erasyl (unverified): `/projects/new` opens «Подтверди школу»; `/teams/30000000-0000-4000-a000-000000000002` → 404; «Хакатоны» lists the public hackathon without actions.
12. Committee (`admissions@demo-university.test`): `/hackathons` redirects to `/committee`; `/hackathons/40000000-0000-4000-a000-000000000001` shows the announcement without actions; `/projects` shows the no-access screen in the committee shell (P2 C7; no redirect).
13. aru: «Пожаловаться» on dana's work → «Жалоба отправлена. Спасибо.»; in SQL `select reason, school_id, reporter_id from reports order by created_at desc limit 1` shows the row.
14. Language switch RU → KK → EN on the builder, the work page, the team page, the hackathon page and `/explore`: no missing keys, dates in the chosen language (KK month names from messages).

**Commands that must pass:** `pnpm lint && pnpm typecheck && pnpm test && pnpm i18n:check && pnpm build`; `pnpm db:reset && pnpm db:test`; `pnpm db:advisors`; `pnpm db:types` (diff committed); `pnpm test:e2e tests/e2e/p4-*.spec.ts`.

## 10. Definition of done

- [ ] `20261217000200_works_teams_rules.sql` applied locally; `031-works-teams-rules.sql` (22 assertions) and every earlier pgTAP file pass; `pnpm db:advisors` shows only the expected lints; types regenerated.
- [ ] Every acceptance criterion of P4-S1…P4-S22 passes (manual QA steps 1–14 ticked locally after `pnpm db:reset`, at 390 × 844 in device emulation and at 1440; the seed accounts exist only locally).
- [ ] **F3.1:** builder with title, description, subject and tags, documents, photos and links (P4-S1, S2, S7). **N4:** exactly PDF, DOCX, PPTX, XLSX, JPG, PNG, WebP plus video and repository links (P4-S2). **F3.2:** roles needed, «Подать заявку в команду», lead decisions, members (P4-S9–S12). **F3.3:** announcement, team registration, final materials, organiser panel up to `judging` (P4-S13–S16). **FLOW2 (projects half):** tab «Проекты» → publish with files → team call; certificates arrive via P5 (defence) and P7 (hackathon). **ROLE1:** guest showcase without personal data (P4-S17–S19). **N5** per-work signature and **F3.4** student side (P4-S3–S6). **D3** projects-and-research half delivered.
- [ ] Unit tests, `031` pgTAP and the four Playwright specs green on Mobile Chrome, Mobile Safari and Desktop Chrome; `pnpm i18n:check` green; every new KK string listed in `messages/kk.review.md`.
- [ ] No guest-facing page or RPC result contains an email, phone, user id, legal name or grade; `/explore*` send `noindex`.
- [ ] Lighthouse mobile accessibility ≥ 95 on `/explore` and `/projects` (scores recorded in `PROGRESS.md`); DevTools › Application › Manifest still shows the app installable.
- [ ] Screenshots at 390 and 1440 saved to `docs/screens/P4/`: `projects-works`, `builder-files` (upload in progress), `work-owner-needs-revision`, `team-lead-applications`, `hackathon-student`, `hackathon-organiser`, `teacher-hackathon-builder`, `explore`, `explore-work`.
- [ ] `PROGRESS.md` updated: what was built, decisions (title 5–160 per docs/01; fail-closed grade rule; cover as a separate object; materials become a submitted work; decode errors refuse the photo; photos re-encoded with `strict: false` + `retainExif: false`, because docs/03 §9.3 step 2's `retainExif: false` alone can return the original with GPS; showcase sign-up links carry `src=showcase` for P2's attribution, which docs/01 §4.2, §6.11 and docs/02 §7.7, §7.32 omit; «Мои» stays cards on desktop until P5 extends P2's `DataTable`, against docs/02 §7.9; gap fills G1–G3), known gaps (§3 Stage 2 list, guest hackathon sheet without team size and results, organiser cannot edit registered teams, cancelled public actions show «Акция недоступна.», cross-school teams on public hackathons are not visible to the organiser and their drafts not downloadable), how to demo (§2), and the §11 hand-off copied.
- [ ] Commits are small and conventional, e.g. `feat(db): works and teams rules Δ4 [N5, N9, F3.2]`, `feat(works): builder with direct uploads [F3.1, N4]`, `feat(teams): team calls and applications [F3.2]`, `feat(hackathons): registration, materials, organiser panel [F3.3]`, `feat(explore): guest showcase [ROLE1, N6]`.
- [ ] Staging (AGENTS.md › Release, steps 1–2; STOP for the owner's go first): `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run`, show the owner the target and the pending files, re-run with `--yes`, confirm with `pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF`; add `--include-all` only when Δ6 (`20261219000100_launch_p6.sql`) is already applied there (P6 ran before P4); then check the pull request's Vercel preview (qadam-staging) at 390 × 844.
- [ ] Production (Release step 3, after a second go from the owner): the same commands with `.env.prod.local` (qadam-prod), before the owner merges (step 4); never seed, test hooks or load scripts there.

## 11. Hand-off to P5

P5 can rely on:
- **Works in review:** `submitted` works (also hackathon final materials, recognisable by `works.hackathon_id`) with files, links and `work.submitted` notifications to the chosen teacher or the school_admins; `getWorkFileUrl` and `FilePreview` for the review viewer (inline mode is P5's); `src/features/works/status.ts` (`primaryActionForWork`, `timelineFromWork`) and the `StatusTimeline` for the teacher side; the lilac feedback card on `/projects/[id]` already renders `reviews[]` and the mark that `review_work` writes.
- **Δ5 must start from the Δ4 bodies** of `get_work`, `showcase_works`, `showcase_work` and `global_search` (keep `public_author_label`, `position`, the masked `file_name` and the outsider branch without `author_id`); `031-works-teams-rules.sql` fails otherwise. `review_work`'s new overload does not affect P4.
- **Reports:** `src/features/reports/` (`createReport`, `ReportSheet`) creates rows today; P5 adds the queue «Школа › Жалобы», Δ5's side effects and `report.resolved`; the copy for `rate_limited` is in place.
- **Committee:** opted-in students' reviewed works carry real names in `get_work` until Δ5 makes committee reads RPC-only.
- **Review turnaround:** «Обычно проверяют за {n} дн.» uses `REVIEW_TURNAROUND_FALLBACK_DAYS` (3); P5 may replace it with the school median.
- **`DataTable`:** «Мои» works on desktop use cards; once P5 has extended P2's minimal `DataTable`, switch «Мои» at ≥ 1200 px to it (docs/02 §7.9: title, type, status, updated).

For P7 (recorded in `PROGRESS.md`): the organiser panel shows no action at `judging` and reserves the slot for places 1–3 and «Завершить и выдать грамоты» (`finish_hackathon`); extend `showcase_hackathons` with team size and results by team name together with Δ7 (US-SHOW-03); the orphan job must keep objects referenced by `works.cover_path`; the `team.recruiting` batch (N-14) can reuse `rankTeamCalls`; Telegram copy `telegram.<kind>` for `team_application_new`, `team_application_decided`, `hackathon_registered`, `hackathon_registration_open`, `work_submitted`.
