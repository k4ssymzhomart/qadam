# P2 · Auth, roles, onboarding, profiles and privacy

> This phase makes Qadam a real multi-role product. Students, teachers and committee members sign up and sign in (Google first; a 6-digit email code and email + password as fallbacks on `/`, `/login` and `/signup` only), answer a one-question-per-screen onboarding for their role, and land in the right home. Teachers wait for their school to approve them; committee members need an invite code; guests browse without an account. Students prove they study at the school, choose how their name appears, and decide whether admissions committees may see them (from grade 9, with guardian consent recorded by the school). The school_admin («завуч») gets the school hub for teachers, students, consent and coordinator grants; the platform admin gets schools, approvals, invites and email confirmation. Every rule is enforced in Postgres (Δ2 + two small gap RPCs), with pgTAP tests per role. Nothing later can be built without this: P3–P7 all read `getViewer()`, the guards and the membership model from here.
> **Depends on:** P1 merged. **Unlocks:** P3 (and P6, which depends only on P1 + P2). **Time box:** ~12 focused hours (TZ day 2).
> **Delivers requirements:** ROLE1 (guest entry), ROLE2, ROLE3 (entry + verification), ROLE4 (entry via invite), FLOW1 (working), F1.1, N5 (pseudonym choice), N7, N9, D2. Touches and prepares: ROLE5 (coordinator grant model + staff/admin grant UI), F1.2 (profile skeleton), L6 (one identity per account).

## 0. Ground rules for the agent

- **Read first:** item 1, then this prompt completely (in parts). Then read each cited doc section or SQL file (items 2–7) when the step that needs it starts; after a context compaction, re-open them.
  1. `AGENTS.md` (standing rules; not repeated here) and `PROGRESS.md` (what P1 really built). When the phase starts, add `## P2 · Auth, roles, onboarding, profiles and privacy` to `PROGRESS.md` with §10's checklist (unticked) and every item P1 handed to P2 (P1 §11); a new session resumes from the first unticked item of `PROGRESS.md` › P2.
  2. `docs/00-requirements.md`: ROLE1–ROLE5, FLOW1, F1.1, F1.2, N2, N5–N9, L6, D2.
  3. `docs/03-architecture.md`: §0.3 (R17–R20, R24–R29), §1.2–§1.3, §3.2–§3.10, §4.2–§4.4, **§5 (all)**, §6.3 rows 1–9, §6.5 (teacher machine), **§6.7 Δ2**, §7.1–§7.7, §8.1–§8.4, §8.12–§8.13, §10.1–§10.5, §12.2 (kinds P2 emits), §18.1–§18.6, §19.3–§19.5, §21.3.
  4. `docs/01-product-blueprint.md`: §3 (role model, account states, matrix A and M4, enforcement rules), §4.2–§4.4, §4.7–§4.10, J-01–J-04, §6.3–§6.5 (the 24 P2 stories), §7.10, §7.11, §7.14, §8 (all), §11.2–§11.5, §11.9 (school hub keys), §11.12, §12.2 rows 2–5.
  5. `docs/02-design-system.md`: §1, §4.8–§4.10, §5.2.4, §5.3.6–§5.3.8, §5.4, §5.5.1–§5.5.14, §5.6.7–§5.6.12, §6.1–§6.4, §6.10, §7.1–§7.5, §7.14, §7.31, §7.33, §7.34 (`/teacher/school`, admin), §8.4–§8.9.
  6. `docs/04-launch-runbook.md`: §3.1–§3.6, §3.8 (the `qadam_launch` cookie contract), §4.3, §5.14, §8.2 (`inAppStatus` and `formatGrade` vectors).
  7. The migrations you will call: `supabase/migrations/20261215000300_tables.sql` (profiles, profile_private, committee_*, coordinator_grants), `…0400_helpers.sql`, `…0500_triggers.sql` (`handle_new_user`, transition rows), `…0600_rls.sql` §3–§5, **`…0700_rpc_identity.sql` (every RPC this phase calls)**, `…1300_api_surface.sql`, and `supabase/seed.sql`.
- Verify library APIs against current docs (Context7 or official docs; Next ships version-matched docs in `node_modules/next/dist/docs/`) before writing code. Pins are in docs/03 §2. Do not upgrade majors. Facts checked while writing this prompt (re-check anyway): supabase-js `auth.signOut()` **defaults to `scope: 'global'`** (every device), so the normal «Выйти» must pass `{ scope: 'local' }`; `signInWithOAuth` options are only `redirectTo`, `scopes`, `queryParams`, `skipBrowserRedirect` (no user metadata, which is why `/go` uses a cookie); `signInWithOtp` accepts `options.shouldCreateUser`, `options.emailRedirectTo`, `options.data`; `auth.admin.updateUserById(id, { email_confirm: true })` confirms an email; the auth error codes used below (`invalid_credentials`, `email_not_confirmed`, `otp_expired`, `over_email_send_rate_limit`, `over_request_rate_limit`, `email_address_invalid`, `weak_password`, `same_password`, `flow_state_not_found`, `flow_state_expired`, `bad_code_verifier`, `user_banned`, `signup_disabled`) exist in the SDK's `ErrorCode` union; `pkce_code_verifier_not_found` is not in that union: it is the code of the client-side `AuthPKCECodeVerifierMissingError`, which `exchangeCodeForSession` throws before any request when the PKCE verifier cookie is missing (start in one browser, finish in another). `error.code` is typed `ErrorCode | (string & {})`, so comparing it with that string compiles (C13).
- Small, reviewable commits with conventional messages citing IDs (`feat(auth): email code fallback [F1.1]`); run `pnpm lint && pnpm typecheck && pnpm test` before each commit; `pnpm i18n:check` and `pnpm db:test` before each push.
- Never commit secrets; read env from `.env.local` (template `.env.example`). The secret key is imported only by `src/lib/supabase/admin.ts` and used in P2 only for admin email confirmation and test fixtures (docs/03 §1.3).
- **STOP and ask the human when:**
  1. Hosted Auth needs a secret or a dashboard change (Google client secret, Gmail app password, templates, OTP and password settings): prepare everything in §5.6, give the owner the checklist, wait for "done".
  2. Before `pnpm exec supabase db push --remote=<ref>` to any hosted project: qadam-staging first, then qadam-prod, each only after the owner's go (§9.6 Release).
  3. The docs contradict each other beyond the conflicts already resolved in §5.7.
  4. Any change would let guests, students or committees see more than §8 allows. This prompt adds **no guest RPC**; keep it that way.
- Mobile first: check every screen at 390 × 844, then 768 and 1440. Tap targets ≥ 44 px.
- Follow docs/02 exactly (tokens, components, Split rule, one ink action per screen, 3D art from `public/art/*.webp`, decorative art `alt=""`, `prefers-reduced-motion`). No new colours, fonts, radii or shadows. Extend `src/components/ui` components instead of restyling inline.
- Canonical names come from the SQL and docs/03 verbatim. The SQL NULL gotcha (docs/03 §7.6) applies to every function you write: use `private.is_staff_of()`, `private.is_school_admin_of()`, `coalesce(…, false)`.

## 1. Where we are

**From P1 (verify each item against `PROGRESS.md`; if something P2 needs is missing, build the minimum and record it):**
- Next.js 16.5.1 App Router + TypeScript strict + Tailwind v4 `@theme` tokens (docs/02 §2.13), Inter with `cyrillic` + `cyrillic-ext`, pnpm, ESLint, Vitest, Playwright (Mobile Chrome, Mobile Safari, Desktop Chrome projects), CI, a Vercel preview.
- The UI kit in `src/components/ui/` with a `/dev/ui` gallery: `Button`, `GoogleButton`, `IconButton`, `TextLink`, `SegmentedControl`, `StepProgress`, `Sheet`, `Dialog`, `ConfirmSheet`, `Toast`, `Notice`, `PromoCard`, `InstallPrompt` (+ `InstallProvider`), `OfflineBanner`, `StatusScreen`, `EmptyState`, `Skeleton`, `Spinner`, `TextField`, `SearchField`, `SelectField`, `DateTimeField`, `Toggle`, `Checkbox`, `OptionRow`, `ChoiceTile`, `NumberTile`, `Chip`, `ChipGroup`, `Card`, `ListRow`, `SettingsSection`, `SectionHeader`, `SummaryCard`, `Tag`, `StatusPill`, `Avatar`, `HeroBlock`, `Art`, `Logo`; layouts `SplitLayout`, `MomentLayout`, `BentoGrid`, `MasterDetail`. P1 left `CodeField` to P2 and `StatTile`/`DataTable` to P5 (docs/02 §5.0.1); P2 builds `CodeField` and minimal `StatTile`/`DataTable` (§5.5 Files, C14).
- Shells: `AppShell` (style-B `TabBar` < 768, 88 px `Rail` ≥ 768, four places per role from `src/config/nav.ts`), `FocusedShell`, `PublicShell` with `PublicTopBar`; `LanguageSwitcher` + the `setLocale` Server Action (docs/03 §10.5). P1 built no `(auth)` or `(app)` route group and no tab-root page: P2 creates `/home`, `/teacher`, `/committee`, `/admin` and the rest of §6.
- The portal `/` **UI only** (hero, role segment, auth panel in `src/features/auth/components/auth-panel.tsx` with optional `onGoogle`, `onEmailCode`, `onPassword` props, «Зарегистрироваться», «Войти как посетитель»), not wired to auth: each submit shows the `portal.soon` toast, the segment persists in `localStorage` `qadam:portal:role`, test ids are `portal-*`.
- i18n without routing (`ru` source, `kk`, `en`; cookie `NEXT_LOCALE`), `messages/kk.review.md`, `scripts/i18n-check.mjs` with `scripts/i18n-dynamic.json`, `src/i18n/client-namespaces.ts`; PWA (manifest, `public/sw.js`, `public/offline.html`); `public/art/*.webp`; `robots.ts`, `sitemap.ts`, `noindex` headers (docs/03 §18.6, §18.9).
- Supabase: the local stack runs the 14 tested migrations + Δ1 (`20261215001500_analytics_events.sql`) + `seed.sql`; `pnpm db:test` is green (the 10 original files + `005-platform` + `080-analytics`); `pnpm smoke:rls` passes; `src/lib/supabase/{server,client,admin,proxy}.ts`, generated `types.ts`; `src/proxy.ts` per docs/03 §5.12 (if P1 did not create it, P2 does, verbatim); `src/lib/site-url.ts`; `src/lib/errors.ts` (`ActionResult`, `dbError`, `authError`); `src/components/pwa/offline-storage.ts` (`qrKey()`, `couponKey(slug)`, `clearOfflineCaches()`); `src/config/legal.ts` (`PRIVACY_VERSION = '2026-12-15-draft'`); analytics plumbing (`src/features/analytics/track.ts`, `trackClientEvent`, `pingActivity`, and `ActivityPing` in `src/features/analytics/components/activity-ping.tsx`, which P1 left unmounted for P2).

**Already in the database (do not re-create; call by exact name):** tables `profiles`, `profile_private`, `committee_invites`, `committee_members`, `coordinator_grants`, `private.school_secrets`; RPCs `complete_onboarding`, `reapply_teacher`, `set_teacher_status`, `set_user_role`, `verify_student_membership`, `rotate_school_join_code`, `grant_coordinator`, `revoke_coordinator`, `create_committee_invite`, `revoke_committee_member`, `set_committee_visibility`, `record_guardian_consent`, `export_my_data`, `request_account_deletion`, `cancel_account_deletion`, `my_profile_views`, `touch_activity`; triggers `handle_new_user` (creates `profiles` + `profile_private` with a generated pseudonym `qadam-xxxxx`, prefills names from Google metadata, never from the email), `display_name_is_derived`, `birth_year_locked`; the teacher status machine (none→pending; pending→verified|rejected; verified↔revoked; rejected→pending).

**What P2 adds:** the working auth flows and callback routes, `getViewer()` and the route-group guards, P1's three hand-offs (signed-in redirect on `/`, `ActivityPing` mounted, the install row on `/me`), role onboarding, the teacher pending states, committee invites end to end, the minimal guest showcase list, `/me` and `/me/settings` for every role, the «Подтверди школу» card and sheet on `/home`, the school hub `/teacher/school` (teachers, students, coordinators), the admin pages `/admin`, `/admin/schools`, `/admin/invites`, migration Δ2 + one gap migration, three pgTAP files, smoke-test additions and Playwright specs.

## 2. Outcome

Demo script (local stack, `pnpm db:reset`, sign-in password = `SEED_PASSWORD`):
1. Open `/` on a 390 px phone: switch RU → KK → EN; choose «Учитель» and see the helper line change; tap «Войти как посетитель» → `/explore` lists only reviewed public works, public initiatives and public hackathons with author labels.
2. Back on `/`: «Получить код на почту» with a new address → read the 6-digit code in the local mail catcher → onboarding as a student: name + consent → school BINOM (skip the code) → grade 9 → interests → «Псевдоним» → «Только моя школа» → «Готово, {имя}.» → `/home` shows «Подтверди школу».
3. Sign in as `zavuch@binom.test` → `/teacher/school?view=students`: the new student is in «Ждут подтверждения» → «Новый код школы» shows six characters once. As the student, enter that code in the «Подтверди школу» sheet → «Школа подтверждена.».
4. Sign up a teacher with email + password → confirmation link → teacher onboarding (address «Гүлнара апай», subjects, «Завуч» request) → pending screen. As `zavuch`, «Учителя» → «Подтвердить»; the teacher reloads and reaches the inbox skeleton. As `admin@qadam.test`, `/admin` → «Запросы прав завуча» → «Отклонить».
5. As `admin`, `/admin/invites` → «Создать код» → copy `KOM-XXXX-XXXX` (shown once) → a new account on `/signup?role=committee` enters it → lilac «Приёмная комиссия: {вуз}» right after sign-in → «Что вы увидите» → rules → `/committee`.
6. As `dana@binom.test` (grade 11, no consent): `/me/settings` → «Показывать приёмным комиссиям» → «Нужно согласие родителей…» → «Попросить школу отметить согласие». As `zavuch`, record consent in the student sheet; dana switches the toggle on.
7. As `zavuch`, «Координаторы» → grant `dana` campaign scope until tomorrow 18:00; dana's `/me` shows the «Координатор» tag and the «Сканер» row; `/home` shows «Открыть сканер».
8. As `erasyl@binom.test` (grade 7): `/me/settings` shows the grade read-only («Класс меняет учитель школы.») and no committee row; «Выйти» clears every `qadam:*` key on the device.

## 3. Scope

### In scope
- Auth: Google OAuth (PKCE) with `/auth/callback` (including the `/go` error branch and `completePendingLaunchProfile()`, docs/03 §5.3, §5.15; docs/04 §3.6, §3.8); 6-digit email code and email + password (sign-up, confirmation by code or link, password reset) on `/`, `/login`, `/signup` only; `/auth/confirm`; in-app browser detection (`src/features/launch/inapp.ts`, R27) with the open-in-browser sheet on the three auth screens; sign-out (this device / everywhere) with `clearOfflineCaches()`; locale cookie sync at sign-in.
- Roles and guards: `src/proxy.ts` (session refresh, signed-out redirect), `getViewer()`, `requireViewer()`, `requireOnboarded()`, `requireRole()`, `hasRole()`, `roleHome()`, `safeNext()`; group layouts per docs/03 §5.13 with no-access screens in the caller's own shell; the deletion-pending gate.
- P1 hand-offs (P1 §11): wire the portal and delete `portal.soon` from ru/kk/en; mount P1's `ActivityPing` (`src/features/analytics/components/activity-ping.tsx`) in `(app)/layout.tsx` for onboarded viewers (US-FND-07 AC 1); place P1's `InstallPrompt` on `/me` as the docs/01 `pwa.install` row (US-FND-01 AC 1, Profile part). Kit pieces P1 left: `CodeField` (P2's per docs/02 §5.0.1) and minimal `StatTile` and `DataTable` for `/admin` (C14; P5 extends them).
- Onboarding (`/onboarding`) for student, teacher and committee in the docs/02 §7.3 one-question style; the role step 0; resume rules.
- Teacher verification: pending, rejected (reason + reapply) and revoked states on `/teacher`; a minimal verified inbox skeleton (P5 builds the real inbox).
- Committee invites: code at `/signup?role=committee`, validation and institution card at the first onboarding step, onboarding, seat-revoked state.
- Guest mode: `/explore` minimal list (only if P1 left no `/explore`; P4 replaces it), every app route → `/login?next=…`.
- Profile and privacy: `/me` skeleton for every role (avatar presets, display name, grade, school, role card, coordinator tag and «Сканер» row, empty sections), `/me/settings` (account, language, privacy, data), signature and pseudonym, committee visibility from grade 9 with the consent gate and the consent request, grade read-only (R26), avatar presets only (R29), «Скачать мои данные» (JSON) and «Удалить аккаунт» (7-day undo) stubs.
- `/home` (P2 creates the page; P1 built no `(app)` routes): the hero pill rules 1 (coordinator), 4 (school unconfirmed) and the fallback 7; the «Подтверди школу» card and sheet; the «Закончи профиль» card for a student who left onboarding after step 3.
- School hub `/teacher/school` (school_admin): views `teachers`, `students`, `coordinators` (docs/02 §7.34), consent sheet, grade change, join-code rotation.
- Admin: `/admin` (queues: pending teachers, «Завуч» requests, unconfirmed staff emails; counts), `/admin/schools` (schools, join code, teachers and deputy rights, coordinator grants per school), `/admin/invites` (create, list, revoke codes; committee members).
- Database: Δ2 `20261216000100_membership_consent.sql`, gap migration `20261216000200_identity_gaps.sql`, pgTAP `090`, `091`, `092`, `scripts/rls-smoke.ts` additions, regenerated types; local `supabase/config.toml` auth settings and `supabase/templates/*.html`.
- Tests: Vitest units, Playwright P2 flows, manual QA per role; `PROGRESS.md`; screenshots in `docs/screens/P2/`.

### Out of scope (and which later phase owns it)
- Notification bell, `/notifications` page and `notifications.*` copy (P3). P2's RPCs already write the rows; P3 renders them.
- The portal counter strip from `stats()` (US-SRCH-05, P5: desktop ≥ 1200 only, in the `SplitLayout` panel's quiet zone, docs/02 §7.1). P2's `/` makes no `stats()` call.
- `/scan` (P3 attendance mode, P6 coupon mode). P2 links to it from `/me` and `/home`; until P3 the link ends on the 404 page.
- Curator «Назначить координатора» on initiatives and Δ3 curator rules (P3); work signature per work and the showcase proper (P4); teacher inbox, «Жалобы» and «Статистика» views, «Кто смотрел мой профиль», «Как меня видит комиссия», committee search and portfolio (P5); `/go/[slug]`, `startLaunchGoogle`, coupons and campaign pages (P6); Telegram rows and notification preferences in settings, the account-deletion job, export file links, the daily `consent.requested` / `membership.requested` batches (P7).
- Deltas Δ1, Δ3–Δ7: do not implement any of them here.

## 4. User stories

Story IDs map to docs/01 §6 (`US-…` IDs never change). Priority: must / should.

### Epic A · Portal and sign-in (FLOW1, F1.1, N7, D2)

**P2-S1 · The portal works end to end** (US-FND-04 wiring, US-AUTH-04) · must · FLOW1, ROLE1–ROLE4, N2, D2
As a first-time visitor I want the start screen to sign me in or up through my role so that the first entry is effortless.
- Given I am signed out, when I open `/`, then I see the headline, lead, the segment «Ученик · Учитель · Комиссия» (default «Ученик», then the last segment used on this device), `GoogleButton`, the email field with soft `auth.getCode` «Получить код на почту» (C12), ghost «Войти с паролем», «Нет аккаунта? Зарегистрироваться» → `/signup?role={segment}`, and «Войти как посетитель» → `/explore`, all usable at 360 px.
- Given segment «Учитель» or «Комиссия», when I switch, then only the helper line and the sign-up path change (Комиссия adds «У меня есть код» → `/signup?role=committee`).
- Given I am signed in, when I open `/`, then the server redirects me to `roleHome(viewer)`.

**P2-S2 · Google sign-in with PKCE** (US-AUTH-01, US-AUTH-11 callback part) · must · F1.1, ROLE2, L6
As a student I want «Продолжить с Google» so that I do not create a password.
- Given segment «Ученик», when I tap Google and consent, then `/auth/callback` exchanges the code and sends me to `/onboarding?role=student` with first name and surname prefilled from Google; a returning user lands on the role home.
- Given I cancel on Google, when I come back, then `/login` shows «Вход отменён.» and no account is created.
- Given the flow started in another browser (`pkce_code_verifier_not_found`, `flow_state_not_found`, `flow_state_expired`, `bad_code_verifier`; C13), when I land on the callback, then `/login` shows «Вход начался в другом браузере. Начните заново здесь.» with the Google button; with `next=/go/<slug>` I return to `/go/<slug>?auth_error=other_browser|google` instead (docs/03 §5.3).
- Given an account with the same email exists from the email code or password, when I continue with Google, then I reach that same account (manual check on a phone; L6).

**P2-S3 · 6-digit email code** (US-AUTH-02) · must · F1.1
As a student whose Google sign-in is blocked I want a code by email so that I still get in.
- Given an email on `/`, `/login` or `/signup`, when I tap `auth.getCode` «Получить код на почту», then `signInWithOtp` sends the code (subject «Код Qadam: 123456»), the screen switches to one `CodeField mask="otp"` that submits at six digits, and «Отправить ещё раз» unlocks after 60 s; «Изменить почту» returns to the email step.
- Given a wrong code (sent < 60 min ago) or an expired one (≥ 60 min), when I submit, then I see «Код не подходит. Проверьте цифры.» or «Код устарел. Отправьте новый.»; after the provider limit «Слишком много попыток. Подождите минуту.».
- Given a new email, when the code is verified, then the account exists with a confirmed email and onboarding opens. Errors never reveal whether an account exists.

**P2-S4 · Email + password, confirmation and reset; passwords never stored by us** (US-AUTH-03, US-AUTH-10) · must · F1.1, N7
As a student without Google I want an email and a password so that I can still join.
- Given a valid email and a password of ≥ 8 characters on `/signup`, when I tap «Создать аккаунт», then I see «Проверьте почту» with the masked address (`a•••@gmail.com`) and «Ввести код из письма»; the account works only after the code or the link (`/auth/confirm`). The same screen shows for an address that already exists (no enumeration).
- Given an expired or used link, when I open it, then `/login?error=confirm_link` shows «Ссылка устарела.» with «Отправить новую».
- Given «Забыли пароль?», when I submit an email, then I always see «Если такой аккаунт есть, мы отправили письмо.»; the link opens `/me/settings?section=password` where I set a new password of ≥ 8 characters («Пароль обновлён.»).
- Given any password, when it is handled, then only Supabase Auth stores its bcrypt hash; no table, log line, analytics event or error report contains it (pgTAP: no `%password%` column in `public` or `private`).
- Given an unconfirmed account signs in with its password, when Auth answers `email_not_confirmed`, then «Подтвердите почту — письмо ушло на {email}.» shows with «Отправить ещё раз» (60 s cooldown).

**P2-S5 · Escape from a messenger's in-app browser** (US-AUTH-11) · must · F1.1, L1 (prep)
As a student who opened a link inside Instagram or TikTok I want a way in that works there.
- Given `inAppStatus(navigator.userAgent).blocksGoogle` on `/`, `/login` or `/signup`, when the page hydrates, then the Google button is hidden, `auth.getCode` «Получить код на почту» becomes the ink action, and the sheet «Откройте страницу в браузере» opens first with (Android) «Открыть в Chrome» (`chromeIntentUrl`), (iOS) the menu-steps line, «Скопировать ссылку» and `auth.codeHere` «Получить код на почту здесь».
- Given the vectors of docs/04 §8.2, when the unit tests run, then each user agent gets the expected `blocksGoogle`.
- Given an installed iOS home-screen app that is signed out, when `/login` opens, then a `Notice` says «В установленном приложении нужно войти ещё раз.» (should).

**P2-S6 · Sign out cleanly on a shared phone** (US-AUTH-12, US-PRIV-07) · must (S6a) / should (S6b) · N9
- S6a: Given I tap «Выйти», when sign-out completes (`signOut({ scope: 'local' })`), then the session ends and `clearOfflineCaches()` removes every `localStorage`/`sessionStorage` key starting with `qadam:` (participant QR, coupon, launch, onboarding draft, invite draft); another person on the phone never sees my data.
- S6b: Given «Выйти на всех устройствах», when I confirm, then `signOut({ scope: 'global' })` ends every session (on a network error it falls back to `local` and says so); any device that later reaches `/login` signed out clears its `qadam:*` copies (participant QR, coupon), keeping only `qadam:go:*` launch attribution.

### Epic B · Roles, onboarding and guards (ROLE1–ROLE4, F1.1, N3, N5, N9)

**P2-S7 · Enter through my role; the server owns the role** (US-AUTH-04) · must · ROLE2, ROLE3, ROLE4
- Given segment «Учитель» or «Комиссия», when I create an account, then the role is set only by `complete_onboarding` (teacher → `pending`; committee only with a valid invite); no client value is trusted.
- Given an existing account, when I sign in under another segment, then I land in my real role home.
- Given a new account whose role hint was lost, when onboarding opens, then step 0 «Кто вы?» asks with the last segment preselected; the back chevron on step 1 also returns to step 0.

**P2-S8 · Student onboarding, one question per screen** (US-AUTH-05; parts of US-PRIV-01, US-PRIV-02, US-PRIV-03) · must · F1.1, N3, N5, N9
- Given a new student, when onboarding starts, then I answer docs/02 §7.3 steps 1–6 one per screen with `StepProgress` and a back chevron: 1 names + consent checkbox, 2 school (preselected when one is active) + optional school code, 3 grade 5–11, 4 up to 5 interests (skippable), 5 signature (pseudonym preselected and editable, «Аружан С.», «Анонимно»; grades 5–8 add the showcase footnote), 6 visibility (grades 9–11 only).
- Given steps 1–3, when I tap «Далее» on step 3, then one `complete_onboarding` call saves role, names, school, grade, join code, terms and privacy version; until then the answers live only in `localStorage` `qadam:onb:v1`; closing the app resumes at the first unanswered step, and no app route opens before this call succeeds.
- Given I typed a school code that did not match, when the finish screen shows, then it adds «Код школы не подошёл…» and Home shows the «Подтверди школу» card; with no code, «Школа подтвердит тебя — тогда можно будет записываться.».
- Given step 6 «Школа и приёмные комиссии вузов», when `set_committee_visibility(true)` answers `guardian_consent_required`, then the step keeps «Только моя школа», shows «Нужно согласие родителей. Мы попросим школу его отметить.» and calls `request_guardian_consent()`; `only_verified_students` shows «Сначала школа подтвердит, что ты у неё учишься…».
- Given defaults all the way (Google sign-up), when I finish, then Home appears ≤ 60 s after the first tap (measured in P7).

**P2-S9 · Teacher onboarding and the pending, rejected and revoked states** (US-AUTH-06) · must · ROLE3
- Given teacher onboarding (docs/02 §7.3: last/first/patronymic + consent; «Как к вам обращаются ученики?» prefilled first name + patronymic; school; subjects; «Учитель» / «Завуч»), when I finish, then one `complete_onboarding(p_role 'teacher', …, p_display_name, p_subjects, p_request_school_admin)` call makes me `pending`, every verified school_admin of my school gets `teacher.verification_requested` (the admin when the school has none), and `/teacher` shows «Школа проверяет ваш аккаунт.».
- Given I am pending, when I open any other `/teacher/*` route, then I see the no-access screen «Доступ откроется после подтверждения школой.» in the teacher shell; showcase, `/me` and `/me/settings` work.
- Given I was rejected, when I open `/teacher`, then I see «Школа не подтвердила аккаунт: {reason}» (reason from my latest `teacher.status_changed` notification) and «Отправить заявку снова» (`reapply_teacher`, at most 3 a day; with more than one active school I may pick another).
- Given my access was revoked, when I open `/teacher`, then I see «Доступ отозван» with the reason; teacher tools stay closed.

**P2-S10 · Committee member joins with an invite code** (US-AUTH-07) · must · ROLE4
- Given `/signup?role=committee`, when I open it, then `CodeField mask="invite"` («KOM-» fixed, `XXXX-XXXX`) comes first; a well-formed code is kept on the device (`qadam:invite:v1`, 30 minutes) and the auth options appear.
- Given I signed in with a stored or typed code, when committee onboarding opens, then step 1 validates it with `check_committee_invite` and shows the lilac `Notice` «Приёмная комиссия: {institution}»; an invalid, expired or used-up code shows «Код не подошёл. Попросите новый у администратора {brand}.».
- Given name (+ optional position) → «Что вы увидите» → «Использую данные учеников только для приёма», when I tap «Начать», then `complete_onboarding(p_role 'committee', …, p_invite_code, p_staff_title => position)` makes me a committee member, the code's uses drop by one, `terms_accepted_at` records the consent time, and `/committee` opens.
- Given my seat is revoked, when I open `/committee*`, then I see «Доступ к комиссии закрыт.» with the reason line and «На главную».

**P2-S11 · Look around as a guest** (US-AUTH-08) · must · ROLE1, N6
- Given «Войти как посетитель», when `/explore` opens, then it lists only `showcase_works()`, `showcase_initiatives()` and `showcase_hackathons()` rows with author labels («Автор скрыт» for anonymous), never user ids, names behind pseudonyms, marks or contacts; the page is `noindex`.
- Given I am a guest, when I open any app route, then the proxy sends me to `/login?next=<route>`.

**P2-S12 · Clear walls when I lack access** (US-AUTH-09) · must · N8
- Given my role lacks access to a route group, when I open it, then `StatusScreen kind="noAccess"` renders inside my own shell with the reason (wrong role, teacher pending, school_admin only, seat revoked) and «На главную»; the tab bar stays.
- Given the same request goes straight to the database, when it runs, then RLS or the RPC refuses it (pgTAP `092`, smoke test).
- Given a record I may not see, when I open its URL, then I get 404 wording, never a hint that it exists.

**P2-S13 · The launch callback contract is ready for P6** (docs/04 §3.6, §3.8) · must · L1, L2 (prep)
- Given a successful exchange with `next=/go/<slug>` and a valid `qadam_launch` cookie for that slug, when the callback runs, then `completePendingLaunchProfile()` calls `complete_onboarding(…, p_campaign_slug, p_school_id)` once while `onboarded_at` is null and deletes the cookie; a cookie for another slug is ignored and deleted; errors are logged without PII and never block the redirect.

### Epic C · Profile and privacy (F1.2, N5, N9)

**P2-S14 · A profile from day one, avatar presets only** (US-AUTH-13; P1 hand-offs US-FND-01 AC 1, Profile part, and US-FND-07 AC 1) · must · F1.2, N9, U1, G3
- Given I am a student, when I open `/me`, then I see my `Avatar`, display name «Имя Ф.», «{grade} класс · {school}», the «Координатор» tag while a grant is live, the sections «Часы волонтёрства», «Мои работы», «Грамоты» with inline empty rows, «Навыки» (chips + «Добавить», should), and the rows «Сканер» (live grant only), «Настройки», «Выйти».
- Given the avatar picker, when I choose one of the 12 presets (docs/02 §4.9) or initials, then `profiles.avatar_preset` saves at once; no photo upload exists for any role (R29).
- Given I am a teacher, committee member or admin, when I open `/me`, then I see my role card (teacher: school, subjects, `StatusPill` for `teacher_status`, row «Школа» for school_admins; committee: institution, «Правила работы с данными»; admin: «Администратор {brand}»).
- Given I am onboarded, when my first app screen of an Almaty day renders, then P1's `ActivityPing` (mounted once by `(app)/layout.tsx`) leaves exactly one `activity_days` row for me for that day and tracks `app_opened` (US-FND-07 AC 1).
- Given the browser fired `beforeinstallprompt` (or iOS Safari, not standalone), when I open `/me` in any role, then the row «Установить приложение» (`pwa.install`) shows and opens the browser prompt (iOS: P1's two-step sheet); it never shows in standalone mode or for 14 days after «Скрыть» (US-FND-01 AC 1).

**P2-S15 · Choose how my name appears** (US-PRIV-01) · must · N5, N9
- Given settings › Приватность, when I edit «Подпись работ» or «Псевдоним», then `profile_private.author_display_default` and `pseudonym` save («Сохранено»); the pseudonym is 3–20 letters, digits, space, `.`, `_` or `-`, not my first or last name, not on the banned list, unique case-insensitively («Этот псевдоним занят. Придумай другой.»).
- Given I am in grades 5–8, when I view the signature options, then the footnote «На открытой витрине всегда покажем псевдоним или «Автор скрыт».» shows.

**P2-S16 · Prove I study at my school** (US-PRIV-02) · must · N9, ROLE2
- Given my membership is unconfirmed, when I open `/home`, then the lilac «Подтверди школу» card (declined copy «Школа тебя не нашла…» after «Не наш ученик») and the hero pill «Подтвердить школу» open the sheet with `CodeField mask="school"`.
- Given the current six-character code (case and spaces ignored), when I submit, then `submit_school_join_code` returns `true`, the sheet closes, toast «Школа подтверждена.», and every unconfirmed state disappears; a wrong code shows «Код не подходит. Проверь буквы и цифры.»; after 10 attempts in an hour the field locks with «Слишком много попыток. Попробуй через час.».
- Given unconfirmed membership, when staff open «Ученики», then I am listed under «Ждут подтверждения» until confirmed or declined.

**P2-S17 · Decide whether committees can find me** (US-PRIV-03) · must · ROLE4, N9
- Given I am in grades 9–11 and verified, when I switch on «Показывать приёмным комиссиям», then it turns on only with a guardian consent on file; otherwise «Нужно согласие родителей. Попроси школу его отметить.» with soft «Попросить школу отметить согласие» (`request_guardian_consent`, once a week; a repeat shows «Уже попросили — школа увидит запрос.»).
- Given I switch it off, when it saves, then the change is audited and I leave every shortlist (trigger).
- Given I am in grades 5–8, when I open privacy settings, then the committee row does not render; the database refuses anyway (`grade_too_low`).
- Given «Согласие родителей», when I look at it, then it is read-only («Отмечено» / «Не отмечено»).

**P2-S18 · Grade and personal data under control** (R26; US-AUTH-13) · must · N9, N2
- Given settings › Аккаунт, when I look at «Школа и класс», then it is read-only with «Класс меняет учитель школы.»; a direct `update profiles set grade` from my session fails with `42501`.
- Given «Имя», when I edit my legal name, then `profile_private` updates and the derived display name follows; «Почта» shows masked (`maskEmail`) and comes from the Auth session (`getClaims()` / `getUser()` email), never from `profile_private.email` or `phone` (P7 revokes both from the Data API); «Пароль» sets a new password.
- Given «Язык», when I switch, then the cookie and `profiles.locale` both change.
- Given I am a teacher, when I edit «Как к вам обращаются ученики?», «Должность» or «Что вы ведёте?», then `display_name`, `staff_title` and `subjects` save.

**P2-S19 · Delete my account and download my data (stubs)** (US-PRIV-04 P2 part; US-PRIV-06 stub) · should · N9
- Given «Удалить аккаунт», when I confirm the sheet, then `request_account_deletion()` flags the account, I am signed out, and signing in within 7 days shows only the deletion screen with ink «Отменить удаление» (`cancel_account_deletion`) and ghost «Выйти». The deleting job is P7.
- Given «Скачать мои данные», when I tap it (5 a day), then the `export_my_data()` JSON downloads as `qadam-export-YYYY-MM-DD.json`.

### Epic D · School and platform administration (ROLE3, ROLE4, ROLE5, N9)

**P2-S20 · Approve, reject, revoke and restore teachers** (US-ADM-01) · must · ROLE3
- Given a pending teacher of my school, when I tap «Подтвердить» in «Школа › Учителя», then `set_teacher_status(…, 'verified')` runs, the teacher gets `teacher.verified`, and the action is audited.
- Given «Отклонить» or «Отозвать доступ», when I enter a reason (3–300 characters), then the status changes and the teacher sees the reason; a revoked teacher gets «Вернуть доступ».
- Given a school_admin row or my own row, when I view it, then no action is offered (admin only; never self).

**P2-S21 · Confirm students, «Не наш ученик», revoke, change grade, rotate the code** (US-ADM-03, R26) · must · N9
- Given «Ждут подтверждения · {n}» (unverified, not declined, oldest first: avatar, legal name, «Имя Ф. · 9 класс · 12 дек»), when I tap «Подтвердить» or «Не наш ученик» (ConfirmSheet), then `verify_student_membership(p_user_id, true|false)` runs; a declined student leaves the queue without a notification and sees the declined card.
- Given a confirmed student's sheet, when I tap «Отозвать подтверждение», then membership and coordinator grants end; «Изменить класс» calls `set_student_grade` and a grade below 9 also turns committee visibility off.
- Given «Новый код школы», when I confirm, then `rotate_school_join_code` shows six characters once with a copy button, the old code stops working, and confirmed members stay confirmed.

**P2-S22 · Record guardian consent** (US-ADM-04) · must · N9, ROLE4
- Given a student of my school (also from «Просят отметить согласие · {n}»), when I tick «Согласие родителей получено», pick «Бумажная форма школы» or «Ученику уже 18» and optionally the guardian's name and contact, then `record_guardian_consent` stores time, method and my id, and the student gets `consent.recorded`; consent never switches visibility on by itself.
- Given consent on file, when I tap «Отозвать согласие», then visibility turns off and the student leaves every shortlist. A plain teacher gets `42501` from the database.

**P2-S23 · Give a student the coordinator status** (US-ADM-02) · must · ROLE5, L3 (prep)
- Given «Координаторы», when I choose a verified student, a scope (школа · акция · кампания), its target and a required end time, then `grant_coordinator` creates or extends the grant, the student gets `coordinator.granted`, the «Сканер» row and the Home pill «Открыть сканер» appear while it is live.
- Given «Отозвать», when I confirm, then `revoke_coordinator` ends it on the next request.
- Given a `school`-scope grant, when its holder later scans a launch coupon (P6), then the server answers `not_authorized` (documented in the sheet's helper line).

**P2-S24 · Schools and deputy principals** (US-ADM-05) · should · ROLE3
- Given `/admin/schools`, when I add or edit a school (names RU/KK/EN, city, student email domains, consent requirement, active), then it appears in onboarding; per school I rotate the code, verify teachers, promote or demote deputies (`set_user_role`) and manage coordinator grants.
- Given `/admin` «Запросы прав завуча», when I tap «Назначить завучем» (verifying a pending teacher first) or «Отклонить», then the role changes or the request clears; promoted teachers see «Школа» in their rail and Profile.
- Given «Почта не подтверждена», when I tap «Подтвердить почту» for a staff account, then `auth.admin.updateUserById(id, { email_confirm: true })` runs with the secret key and an `admin.email_confirm` audit row is written.

**P2-S25 · Committee invite codes and members** (US-ADM-06) · must · ROLE4
- Given `/admin/invites`, when I create a code (institution, uses 1–100, valid days 1–365), then `KOM-XXXX-XXXX` shows once with a copy button and the list shows institution, `••••{hint}`, uses left, expiry and status.
- Given «Отозвать код» or «Отозвать доступ» on a member, when I confirm, then the code stops working (`revoke_committee_invite`) or the member loses access on the next request and their shortlists are deleted (`revoke_committee_member`).

### Epic E · Data layer

**P2-S26 · Δ2 and the identity gaps, tested per role** · must · N8, N9, N5
- Given `pnpm db:reset && pnpm db:test`, when the suite runs, then every existing file and `090-membership-consent.sql`, `091-identity-gaps.sql`, `092-identity-role-matrix.sql` pass; `pnpm db:advisors` shows only the expected lints (docs/03 §7.5); `pnpm smoke:rls` passes with the P2 block.

## 5. Data and backend

### 5.1 Migration Δ2 · `supabase/migrations/20261216000100_membership_consent.sql`

Implements docs/03 §6.7 Δ2 items 1–7 exactly, plus three small, documented changes inside `complete_onboarding` (§5.7). Write it as one file; never edit it once a hosted project has it.

```sql
-- Δ2 · P2 · docs/03 §6.7 Δ2 [N9, N5, ROLE2, ROLE3; R26, R28, R29]

-- 1. Columns -----------------------------------------------------------------------------------------
alter table public.profiles
  add column subjects text[] not null default '{}',                    -- item 5: keys of src/config/subjects.ts
  add constraint profiles_subjects_ck check (cardinality(subjects) <= 15);
alter table public.profile_private
  add column consent_requested_at timestamptz,                          -- item 3
  add column school_admin_requested_at timestamptz,                     -- item 5
  add column membership_declined_at timestamptz;                        -- item 7

-- 2. Column grants: grade is staff-only (R26), avatar_path dormant (R29), subjects editable --------------
revoke update (grade, avatar_path) on public.profiles from authenticated;
grant update (subjects) on public.profiles to authenticated;

-- 3. Avatars dormant (item 6). The avatars bucket and its 1200 policies stay; they now admit nobody. ------
create or replace function private.can_upload_avatar()
returns boolean language sql stable security definer set search_path = ''
as $$ select false $$;                                                  -- Stage 2 restores the 0400 body

-- 4. Any later verification clears «Не наш ученик» (item 7): join code, staff, email domain, campaign ------
create or replace function private.profiles_membership_reset()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.profile_private set membership_declined_at = null
  where user_id = new.id and membership_declined_at is not null;
  return null;
end $$;
create trigger profiles_membership_reset after update of school_verified_at on public.profiles
  for each row when (old.school_verified_at is null and new.school_verified_at is not null)
  execute function private.profiles_membership_reset();

-- 5. Join code after onboarding (item 1) ----------------------------------------------------------------
create or replace function public.submit_school_join_code(p_join_code text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_p public.profiles;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_p from public.profiles where id = v_uid for update;
  if not found or v_p.role <> 'student' or v_p.onboarded_at is null or v_p.school_id is null then
    raise exception 'not_a_student' using errcode = 'P0001';
  end if;
  if v_p.school_verified_at is not null then raise exception 'already_verified' using errcode = 'P0001'; end if;
  perform private.check_rate_limit('complete_onboarding', 10, 3600);    -- shared limiter (docs/03 §8.12)
  if not exists (select 1 from private.school_secrets ss
                 where ss.school_id = v_p.school_id
                   and ss.join_code_hash = private.sha256_hex(upper(regexp_replace(coalesce(p_join_code, ''), '\s+', '', 'g')))) then
    return false;   -- wrong code: answered, not raised, or the limiter row would roll back with the error (§5.7 C2)
  end if;
  update public.profiles set school_verified_at = now(), school_verified_via = 'join_code' where id = v_uid;
  perform private.notify(v_uid, 'membership.verified', '{}'::jsonb, '/home');
  perform private.audit('membership.verify', 'profiles', v_uid::text, v_p.school_id, jsonb_build_object('via', 'join_code'));
  return true;
end $$;

-- 6. Guardian consent: the school's school_admin or admin only (item 2; CAP-A13, R28) --------------------
create or replace function public.record_guardian_consent(p_user_id uuid, p_granted boolean, p_method text default 'school_form',
  p_guardian_name text default null, p_guardian_contact text default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_t public.profiles;
begin
  select * into v_t from public.profiles where id = p_user_id;
  if not found or v_t.role <> 'student' then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if not (private.is_admin() or private.is_school_admin_of(v_t.school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_granted is null then raise exception 'invalid_input' using errcode = '22023'; end if;
  if p_granted and coalesce(p_method, '') not in ('school_form', 'parent_online', 'adult_self') then
    raise exception 'invalid_method' using errcode = '22023';
  end if;
  update public.profile_private set
    guardian_consent_at = case when p_granted then now() end,
    guardian_consent_method = case when p_granted then p_method end,
    guardian_consent_recorded_by = case when p_granted then (select auth.uid()) end,
    guardian_name = coalesce(left(nullif(btrim(p_guardian_name), ''), 120), guardian_name),
    guardian_contact = coalesce(left(nullif(btrim(p_guardian_contact), ''), 120), guardian_contact),
    consent_requested_at = case when p_granted then null else consent_requested_at end
  where user_id = p_user_id;
  if not p_granted then update public.profiles set committee_visible = false where id = p_user_id; end if;
  if p_granted then perform private.notify(p_user_id, 'consent.recorded', '{}'::jsonb, '/me/settings?section=privacy'); end if;
  perform private.audit(case when p_granted then 'consent.record' else 'consent.withdraw' end,
    'profile_private', p_user_id::text, v_t.school_id, jsonb_build_object('method', p_method));
  return p_granted;
end $$;

-- 7. Consent request (item 3): the student asks; P7's daily job batches consent.requested to school_admins
create or replace function public.request_guardian_consent()
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_p public.profiles; v_pp public.profile_private; v_at timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_p from public.profiles where id = v_uid;
  if not found or v_p.role <> 'student' or v_p.onboarded_at is null or v_p.school_id is null then
    raise exception 'not_a_student' using errcode = 'P0001';
  end if;
  select * into v_pp from public.profile_private where user_id = v_uid for update;
  if v_pp.guardian_consent_at is not null then return v_pp.consent_requested_at; end if;   -- nothing to ask for
  if coalesce(v_pp.consent_requested_at > now() - interval '7 days', false) then
    raise exception 'rate_limited' using errcode = 'PT429';                                  -- once per 7 days
  end if;
  update public.profile_private set consent_requested_at = now() where user_id = v_uid
  returning consent_requested_at into v_at;
  return v_at;
end $$;

-- 8. Grade (item 4; R26) ----------------------------------------------------------------------------------
create or replace function public.set_student_grade(p_user_id uuid, p_grade smallint)
returns smallint language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_t public.profiles;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into v_t from public.profiles where id = p_user_id for update;
  if not found then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if not (private.is_admin() or private.is_staff_of(v_t.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_t.role <> 'student' then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if p_grade is null or p_grade not between 1 and 12 then raise exception 'invalid_input' using errcode = '22023'; end if;
  if v_t.grade is not distinct from p_grade then return p_grade; end if;                  -- idempotent, no audit row
  update public.profiles set grade = p_grade,
    committee_visible = case when p_grade < 9 then false else committee_visible end      -- profiles_after_update clears shortlists
  where id = p_user_id;
  perform private.audit('profile.grade', 'profiles', p_user_id::text, v_t.school_id,
    jsonb_build_object('from', v_t.grade, 'to', p_grade));
  return p_grade;
end $$;

-- 9. Committee opt-in needs grade ≥ 9, checked before the consent gate (item 4; CAP-A8, US-PRIV-03) --------
-- create or replace public.set_committee_visibility(p_visible boolean): copy the 0700 body verbatim and insert,
-- as the first statement inside `if p_visible then`:
--   if coalesce(v_p.grade, 0) < 9 then raise exception 'grade_too_low' using errcode = 'P0001'; end if;

-- 10. «Не наш ученик» (item 7) ------------------------------------------------------------------------------
create or replace function public.verify_student_membership(p_user_id uuid, p_verified boolean default true)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_t public.profiles;
begin
  p_verified := coalesce(p_verified, true);
  select * into v_t from public.profiles where id = p_user_id for update;
  if not found or v_t.role <> 'student' or v_t.school_id is null then raise exception 'not_a_student' using errcode = 'P0001'; end if;
  if not (private.is_admin() or private.is_staff_of(v_t.school_id)) then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profiles set
    school_verified_at = case when p_verified then coalesce(school_verified_at, now()) end,
    school_verified_via = case when p_verified then coalesce(school_verified_via, 'staff') end,
    committee_visible = p_verified and committee_visible
  where id = p_user_id;
  if not p_verified then
    update public.coordinator_grants set revoked_at = now(), revoked_by = (select auth.uid())
    where user_id = p_user_id and revoked_at is null;
    update public.profile_private set membership_declined_at = now() where user_id = p_user_id;   -- no notification
  elsif v_t.school_verified_at is null then
    perform private.notify(p_user_id, 'membership.verified', '{}'::jsonb, '/home');
  end if;
  perform private.audit(case when p_verified then 'membership.verify'
                             when v_t.school_verified_at is not null then 'membership.revoke'
                             else 'membership.decline' end,
    'profiles', p_user_id::text, v_t.school_id);
  return p_verified;
end $$;

-- 11. set_user_role clears the «Завуч» request; 'teacher' on a requesting teacher declines it (item 5) ------
create or replace function public.set_user_role(p_user_id uuid, p_role public.app_role)
returns public.app_role language plpgsql security definer set search_path = ''
as $$
declare v_t public.profiles; v_requested boolean;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_t from public.profiles where id = p_user_id for update;
  if not found then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  update public.profile_private set school_admin_requested_at = null
  where user_id = p_user_id and school_admin_requested_at is not null
  returning true into v_requested;
  if p_role = 'teacher' and v_t.role = 'teacher' and coalesce(v_requested, false) then
    perform private.audit('role.change', 'profiles', p_user_id::text, v_t.school_id,
      jsonb_build_object('from', 'teacher', 'to', 'teacher', 'request', 'declined'));
    return 'teacher';
  end if;
  if not ((p_role = 'school_admin' and v_t.role = 'teacher' and v_t.teacher_status = 'verified')
       or (p_role = 'teacher' and v_t.role = 'school_admin')) then
    raise exception 'role_change_not_supported' using errcode = 'P0001';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
  perform private.notify(p_user_id, 'role.changed', jsonb_build_object('role', p_role), '/teacher');
  perform private.audit('role.change', 'profiles', p_user_id::text, v_t.school_id, jsonb_build_object('from', v_t.role, 'to', p_role));
  return p_role;
end $$;

-- 12. complete_onboarding gains three teacher parameters (item 5). A longer list is a new overload: drop + create.
drop function public.complete_onboarding(public.app_role, text, text, uuid, smallint, smallint, text, text, text, text,
  text, text, boolean, text);
create function public.complete_onboarding(
  p_role public.app_role, p_first_name text, p_last_name text,
  p_school_id uuid default null, p_grade smallint default null, p_birth_year smallint default null,
  p_locale text default null, p_join_code text default null, p_campaign_slug text default null,
  p_invite_code text default null, p_staff_title text default null, p_patronymic text default null,
  p_accept_terms boolean default false, p_privacy_version text default null,
  p_display_name text default null, p_subjects text[] default null, p_request_school_admin boolean default false)
returns public.profiles
language plpgsql security definer set search_path = ''
as $$ /* body below */ $$;
```

Body of the new `complete_onboarding`: copy the 0700 body **verbatim** (same declarations, same student branch, same `profile_private` update, same audit and coupon call) and change exactly these parts:

```sql
  -- (a) teacher branch replaces the 0700 teacher branch
  elsif p_role = 'teacher' then
    select * into v_school from public.schools s where s.id = p_school_id and s.is_active;
    if not found then raise exception 'school_required' using errcode = 'P0001'; end if;
    if p_display_name is not null and coalesce(char_length(btrim(p_display_name)), 0) not between 1 and 60 then
      raise exception 'name_required' using errcode = '22023';
    end if;
    v_display := coalesce(nullif(btrim(p_display_name), ''),
                          left(btrim(p_first_name) || coalesce(' ' || nullif(btrim(p_patronymic), ''), ''), 60));
    update public.profiles set role = 'teacher', school_id = v_school.id, grade = null,
      teacher_status = 'pending', teacher_status_changed_at = now(), staff_title = left(btrim(p_staff_title), 80),
      display_name = v_display,
      subjects = coalesce((private.normalize_tags(p_subjects))[1:15], '{}')
    where id = v_uid;
    if coalesce(p_request_school_admin, false) then
      update public.profile_private set school_admin_requested_at = now() where user_id = v_uid;
    end if;
    perform private.notify(p.id, 'teacher.verification_requested',
      jsonb_build_object('user_id', v_uid, 'name', v_display), '/teacher/school?view=teachers')   -- (c) display name, §12.2 link
    from public.profiles p
    where p.school_id = v_school.id and p.role = 'school_admin' and p.teacher_status = 'verified';
    if not found then                                                                            -- (d) no school_admin → every admin
      perform private.notify(a.id, 'teacher.verification_requested',
        jsonb_build_object('user_id', v_uid, 'name', v_display), '/admin')
      from public.profiles a where a.role = 'admin';
    end if;
  -- (b) committee branch: the insert also stores the optional position
    insert into public.committee_members (user_id, invite_id, institution_name, position)
    values (v_uid, v_invite.id, v_invite.institution_name, nullif(left(btrim(p_staff_title), 120), ''))
    on conflict (user_id) do update set invite_id = excluded.invite_id, institution_name = excluded.institution_name,
      position = excluded.position, revoked_at = null;
```

Add `v_display text;` to the declarations. Then the grants (new and recreated functions are not executable by default because of the 0100 default privileges; `create or replace` keeps existing grants):

```sql
revoke execute on function public.submit_school_join_code(text), public.request_guardian_consent(),
  public.set_student_grade(uuid, smallint),
  public.complete_onboarding(public.app_role, text, text, uuid, smallint, smallint, text, text, text, text, text, text,
                             boolean, text, text, text[], boolean)
  from public, anon;
grant execute on function public.submit_school_join_code(text), public.request_guardian_consent(),
  public.set_student_grade(uuid, smallint),
  public.complete_onboarding(public.app_role, text, text, uuid, smallint, smallint, text, text, text, text, text, text,
                             boolean, text, text, text[], boolean)
  to authenticated, service_role;
```

Positional calls keep working (test 040 calls `complete_onboarding('student', 'Жанар', 'Ким', p_grade => …)`); PostgREST calls use named arguments.

### 5.2 Gap migration · `supabase/migrations/20261216000200_identity_gaps.sql`

Two functions that P2's Must stories need and no migration provides (§5.7 C3, C4). Authenticated only; the guest allowlist of test 001 stays at nine.

```sql
-- P2 gaps: US-AUTH-07 / docs/02 §7.2 (institution card before onboarding completes, no guest RPC) and US-ADM-06 (revoke a code)
create or replace function public.check_committee_invite(p_invite_code text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and p.onboarded_at is not null) then
    raise exception 'already_onboarded' using errcode = 'P0001';
  end if;
  perform private.check_rate_limit('complete_onboarding', 10, 3600);   -- shared with onboarding: slows code guessing
  select ci.institution_name into v_name from public.committee_invites ci
  where ci.code_hash = private.sha256_hex(upper(btrim(coalesce(p_invite_code, ''))))
    and ci.revoked_at is null and ci.expires_at > now() and ci.used_count < ci.max_uses;
  return v_name;   -- null = invalid, expired or used up (no raise: a raise would roll back the limiter row)
end $$;

create or replace function public.revoke_committee_invite(p_invite_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.committee_invites set revoked_at = coalesce(revoked_at, now()) where id = p_invite_id;
  if not found then raise exception 'invite_invalid' using errcode = 'P0001'; end if;
  perform private.audit('committee.invite_revoke', 'committee_invites', p_invite_id::text);
end $$;

revoke execute on function public.check_committee_invite(text), public.revoke_committee_invite(uuid) from public, anon;
grant execute on function public.check_committee_invite(text), public.revoke_committee_invite(uuid) to authenticated, service_role;
```

After both files: `pnpm db:reset && pnpm db:test`, `pnpm db:advisors` (new signed-in RPCs raise the expected 0029 lint only), `pnpm db:types`.

### 5.3 RLS and grants touched (no new tables, no policy changes)

| Table | Change | Who reads the new columns |
|---|---|---|
| `profiles` | `subjects` (select via the table grant; update granted); `grade` and `avatar_path` lose their UPDATE grant | as `profiles_select` |
| `profile_private` | `consent_requested_at`, `school_admin_requested_at`, `membership_declined_at` (select via the table grant; never updatable by `authenticated`) | self, verified staff of the school, admin (`profile_private_select`) |
| `committee_invites` | revocation only through `revoke_committee_invite` | admin |

Select explicit columns everywhere (docs/03 §3.10). From `profile_private`, staff screens read `full_name`, `first_name`, `last_name`, `patronymic`, consent columns, `consent_requested_at`, `membership_declined_at`, `school_admin_requested_at` and nothing else: never `email`, `phone` or `birth_year` (docs/01 §3.4 rule 4, §8.3). From `campaigns`, read only `id, slug, title, status, school_id, redeem_ends_at` (Δ6 later turns its grants into column lists).

### 5.4 RPCs P2 calls (exact names; bodies in the migrations)

| Screen / action | RPC (arguments) | Caller rule (enforced in SQL) |
|---|---|---|
| onboarding | `complete_onboarding(p_role, p_first_name, p_last_name, p_school_id, p_grade, p_locale, p_join_code, p_invite_code, p_staff_title, p_patronymic, p_accept_terms, p_privacy_version, p_display_name, p_subjects, p_request_school_admin)`; launch helper adds `p_campaign_slug` | signed in, not onboarded; 10/h |
| committee step 1 | `check_committee_invite(p_invite_code)` → institution or null | signed in, not onboarded; shared 10/h |
| teacher rejected | `reapply_teacher(p_school_id)` | rejected teacher; 3/day |
| «Подтверди школу» | `submit_school_join_code(p_join_code)` → boolean | onboarded unverified student; shared 10/h |
| settings privacy | `set_committee_visibility(p_visible)`, `request_guardian_consent()` | verified student, grade ≥ 9 / any onboarded student, 1 per 7 days |
| settings data | `export_my_data()`, `request_account_deletion()`, `cancel_account_deletion()` | self; export 5/day |
| hub «Учителя» | `set_teacher_status(p_user_id, p_status, p_reason)` | the school's school_admin (not on school_admins, never self) or admin |
| hub «Ученики» | `verify_student_membership(p_user_id, p_verified)`, `set_student_grade(p_user_id, p_grade)`, `record_guardian_consent(p_user_id, p_granted, p_method, p_guardian_name, p_guardian_contact)`, `rotate_school_join_code(p_school_id)` | staff of the school / staff / school_admin or admin / school_admin or admin |
| hub «Координаторы» | `grant_coordinator(p_user_id, p_scope, p_scope_id, p_expires_at, p_note)`, `revoke_coordinator(p_grant_id)` | per docs/03 §8.3 |
| admin | `set_user_role(p_user_id, p_role)`, `create_committee_invite(p_institution_name, p_max_uses, p_valid_days)`, `revoke_committee_invite(p_invite_id)`, `revoke_committee_member(p_user_id)` + direct `schools` insert/update | admin |
| guest list | `showcase_works()`, `showcase_initiatives()`, `showcase_hackathons()` | everyone |

### 5.5 Server code

**Files.** `src/lib/auth/viewer.ts` (`getViewer`, `requireViewer`, `requireOnboarded`, `requireRole`, `hasRole`, `staffGate`), `src/lib/auth/routes.ts` (`roleHome`, `safeNext`), P1's `src/components/pwa/offline-storage.ts` (extend `clearOfflineCaches()` to `clearOfflineCaches(opts?: { keepPrefixes?: string[] })`, client; P1's call without arguments keeps working; C15), `src/lib/grade.ts` (`formatGrade(grade, locale)` backed by `common.gradeLabel`), `src/lib/dates.ts` (+ `parseAlmatyLocal('2026-12-20T18:00')` → `Date` at +05:00), `src/config/subjects.ts` (15 keys: `math`, `physics`, `chemistry`, `biology`, `geography`, `history`, `kazakh`, `russian`, `english`, `informatics`, `art`, `pe`, `homeroom`, `upbringing`, `other`; create if P1 did not), `src/config/categories.ts` (the 12 keys of docs/02 §4.8 with their art; labels in the `categories` namespace; create if P1 did not), P1's `src/config/legal.ts` (keep its `PRIVACY_VERSION`, ≤ 20 characters; bump it only when the school signs a changed text), `src/components/ui/code-field.tsx` (`CodeField`, docs/02 §5.5.3: masks `otp`, `school` and `invite` per C6; P5 adds `certificate`, P6 `coupon`), `src/components/ui/stat-tile.tsx` and `src/components/ui/data-table.tsx` (minimal `StatTile` and `DataTable`, C14: docs/02 §5.6.3 number + label + optional art 40; docs/02 §5.7.15 native `<table>` with a hidden caption, sticky header, rows ≥ 64 px, numbers right-aligned, `EmptyState` inside; P5 adds paging, selection and the rest), `src/config/pseudonym.ts` (banned words: Qadam, admin, moderator, учитель, завуч, модератор, администратор and a short profanity list in RU/KK/EN), and per feature (docs/03 §3.3): `src/features/auth/` (actions, schemas, `retry.ts`, `locale.ts`, components `AuthPanel` (extend P1's `auth-panel.tsx`), `EmailCodeFlow`, `PasswordForm`, `InAppSheet`), `src/features/launch/inapp.ts`, `src/features/launch/complete-profile.ts`, `src/features/onboarding/` (actions, schemas, `draft.ts`, components `OnboardingFlow`, step components, `ConfirmSchoolSheet`, `ConfirmSchoolCard`, `FinishProfileCard`), `src/features/profile/` (actions, queries, `home-pill.ts`, components `ProfileHero`, `AvatarPickerSheet`, `SkillsEditor`), `src/features/privacy/` (actions, components `PrivacySection`, `DeletionPendingScreen`), `src/features/admin/` (actions, queries, components `TeacherRow`, `StudentRow`, `StudentSheet`, `ConsentSheet`, `GrantSheet`, `JoinCodeCard`, `InviteDialog`, `SchoolDialog`), `src/components/shell/no-access-screen.tsx`.

**Viewer** (docs/03 §5.13 fields verbatim, plus P2 additions marked +):

```ts
export type Viewer = {
  id: string; role: 'student' | 'teacher' | 'school_admin' | 'committee' | 'admin'; schoolId: string | null
  onboarded: boolean; teacherStatus: 'none' | 'pending' | 'verified' | 'rejected' | 'revoked'
  isStudentMember: boolean; isStaff: boolean; isSchoolAdmin: boolean; isCommittee: boolean; isAdmin: boolean
  locale: 'ru' | 'kk' | 'en'; displayName: string; avatarPreset: string | null
  liveGrants: { scope: 'school' | 'initiative' | 'campaign'; id: string; expiresAt: string | null }[]
  grade: number | null                         // +
  schoolVerifiedVia: 'join_code' | 'campaign' | 'email_domain' | 'staff' | null   // +
  membershipDeclined: boolean                  // + profile_private.membership_declined_at is not null
  deletionRequestedAt: string | null           // + profile_private.deletion_requested_at
  institution: string | null                   // + committee_members.institution_name
  committeeSeatRevoked: boolean                // + committee row with revoked_at
}
```

`getViewer` = React `cache()`: `getClaims()` → in parallel `profiles` (explicit columns), own `profile_private` (`deletion_requested_at`, `membership_declined_at`), own `committee_members`, own live `coordinator_grants` (`revoked_at is null`, `expires_at` null or future; `id` = `scope_id`). No profile row → treat as not onboarded. `roleHome`: not onboarded → `/onboarding`; student → `/home`; teacher, school_admin → `/teacher`; committee → `/committee`; admin → `/admin`.

```ts
// src/lib/auth/routes.ts
export function safeNext(v: unknown): string {
  if (typeof v !== 'string' || v.length > 512) return '/'
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\') || /[\u0000-\u001f]/.test(v)) return '/'
  if (v === '/auth' || v.startsWith('/auth/')) return '/'
  return v
}
```

**Guards** (layouts cannot read the pathname, so each group enforces its own rule; docs/03 §5.13, docs/01 §4.3):

| Where | Rule |
|---|---|
| `src/proxy.ts` | docs/03 §5.12 verbatim (refresh; signed out on a non-public path → `/login?next=`; returns the Supabase response unchanged) |
| `(app)/layout.tsx` | `requireViewer()`; `deletionRequestedAt` set → render `DeletionPendingScreen` instead of children; when `viewer.onboarded`, render P1's `<ActivityPing />` once (US-FND-07 AC 1; it pings at most once per Almaty day per browser). No other layout or page mounts it |
| `(app)/(student)/layout.tsx` | `requireOnboarded({ roleHint: 'student' })`; role ≠ student → `NoAccessScreen reason="wrongRole"` in the viewer's own shell |
| `(app)/(teacher)/teacher/layout.tsx` | `requireOnboarded({ roleHint: 'teacher' })`; role ∉ teacher/school_admin → `wrongRole`. Every `/teacher/*` page except `/teacher` calls `staffGate(viewer)` (non-verified → `NoAccessScreen reason="teacherPending"`); `/teacher/school` also requires `isSchoolAdmin` (`reason="schoolAdminOnly"`). P3/P5 pages must call `staffGate` too |
| `(app)/(committee)/committee/layout.tsx` | `requireOnboarded({ roleHint: 'committee' })`; role ≠ committee → `wrongRole`; `committeeSeatRevoked` → the seat-revoked `StatusScreen` |
| `(app)/(admin)/admin/layout.tsx` | `requireOnboarded()`; role ∉ admin/school_admin → `wrongRole`; `/admin`, `/admin/schools`, `/admin/invites` pages require `isAdmin` (P6 owns the campaign pages' school_admin branch) |
| `/me` page, other shared pages | `requireOnboarded()`; `/me/settings` uses `requireViewer()` only (password reset and language before onboarding) |
| `(auth)` pages | signed in and onboarded → redirect to `safeNext(next)` when `next` is present, else `roleHome(viewer)`; signed in, not onboarded → `/onboarding?role=<hint>` |

**Server Actions** (docs/03 §3.6 contract: one plain object, zod first, `requireViewer()`, a UX role pre-check, one RPC that decides, `dbError`/`authError` mapping, `refresh()`; `after(flushTelegram)` after every RPC that notifies — if `src/features/notifications/telegram-fanout.ts` does not exist yet, create `export async function flushTelegram() {}` as the no-op P7 fills):

| Action | Calls | Returns / redirects | Error keys surfaced |
|---|---|---|---|
| `startGoogle(formData)` | docs/03 §5.3 with `redirectTo` built from the request's own origin (snippet below the table; C13); `next` = `safeNext(form next)` or `/onboarding?role=<segment>` | `redirect(data.url)`; failure → `/login?error=oauth_start` | — |
| `sendEmailCode({ email, next, role })` | `signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: site + destination, data: { locale } } })`, where `destination = next ?? onboardingHref(role)` (`/onboarding`, or `/onboarding?role=<role>` when a role is known) | `{ sentAt }` | `auth.errors.over_email_send_rate_limit`, `over_request_rate_limit`, `email_address_invalid` |
| `verifyEmailCode({ email, token, next, role })` | `verifyOtp({ email, token, type: 'email' })`, locale cookie sync | `redirect(destination)` | `auth.errors.otp_expired` (the client shows «Код не подходит…» when the code is < 60 min old, else «Код устарел…»), `over_request_rate_limit` |
| `signInWithPassword({ email, password, next, role })` | `signInWithPassword`, locale sync | same redirect | `auth.errors.invalid_credentials`, `email_not_confirmed` (+ masked email), `over_request_rate_limit` |
| `signUpWithPassword({ email, password, role, next })` | `signUp({ email, password, options: { emailRedirectTo, data: { locale } } })` | `{ maskedEmail }` always | `weak_password`, `email_address_invalid`, rate limits |
| `resendConfirmation({ email, role, next })` | `auth.resend({ type: 'signup', email, options: { emailRedirectTo } })` [check the API] | `{ sentAt }` | rate limits |
| `requestPasswordReset({ email })` | `resetPasswordForEmail(email, { redirectTo: site + '/me/settings?section=password' })` | always `{ ok: true }` | none shown |
| `updatePassword({ password })` | `updateUser({ password })` | toast | `weak_password`, `same_password` |
| `signOut()` / `signOutEverywhere()` | `signOut({ scope: 'local' })` / `signOut({ scope: 'global' })` (fallback `local`) | `{ ok }`; the client clears caches and `location.assign('/')` | — |
| `completeOnboarding(input)` | `complete_onboarding` (discriminated union per role; locale from `getLocale()`; `PRIVACY_VERSION`) | student `{ verified }`; teacher → `/teacher`; committee → `/committee` | `errors.terms_required`, `name_required`, `school_required`, `grade_required`, `invite_invalid`, `already_onboarded`, `rate_limited`, `profile_missing` |
| `checkInvite({ code })` | `check_committee_invite` | `{ institution }` or `errors.invite_invalid` | `already_onboarded`, `rate_limited` |
| `saveInterests`, `saveSignature` | `profiles.update({ interests })`; `profile_private.update({ author_display_default, pseudonym })` | toast | `errors.pseudonym_taken` (23505), `errors.pseudonym_real_name`, `errors.invalid_input` |
| `submitSchoolJoinCode({ code })` | `submit_school_join_code` | `{ verified: true }` or `{ verified: false }` (`already_verified` = success) | `rate_limited` |
| `reapplyTeacher({ schoolId? })` | `reapply_teacher` | refresh | `rate_limited`, `forbidden` |
| `setCommitteeVisibility`, `requestGuardianConsent`, `exportMyData`, `requestAccountDeletion`, `cancelAccountDeletion` | the matching RPC (deletion also signs out locally) | as §4 | `guardian_consent_required`, `only_verified_students`, `grade_too_low`, `rate_limited` |
| `updateAvatarPreset`, `updateLegalName`, `updateTeacherCard`, `updateSkills` | direct updates of granted columns | toast | `display_name_is_derived`, `invalid_input` |
| `setTeacherStatus`, `verifyStudent`, `setStudentGrade`, `recordGuardianConsent`, `rotateJoinCode`, `grantCoordinator`, `revokeCoordinator` | §5.4 (school scope id = the viewer's school for school_admins; never trust a client school id) | toast / one-time code | per docs/03 §8.2–§8.3 |
| `setUserRole`, `approveDeputy` (verify if pending, then promote), `createCommitteeInvite`, `revokeCommitteeInvite`, `revokeCommitteeMember`, `upsertSchool` | §5.4 | toast / one-time code | `forbidden`, `role_change_not_supported` |
| `confirmUserEmail({ userId })` | admin only: `createAdminClient().auth.admin.updateUserById(userId, { email_confirm: true })`, then insert `audit_log` (`actor_id`, `actor_role 'admin'`, `action 'admin.email_confirm'`, `target_table 'auth.users'`, `target_id`) with the admin client | toast | `forbidden` |

`startGoogle` takes its origin from the request, not from `getSiteUrl()`: the PKCE verifier cookie is host-only and previews have several hosts (C13). `getSiteUrl()` stays for email links, QR codes, Telegram links and the presenter screen.

```ts
const h = await headers()                                                     // next/headers
const origin = h.get('origin') ?? `https://${h.get('x-forwarded-host') ?? h.get('host')}`
const { data, error } = await supabase.auth.signInWithOAuth({
  provider: 'google', options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
})
```

Auth calls retry HTTP 429 / `over_request_rate_limit` with 1.5–3 s jitter up to 3 times (`retry.ts`; docs/03 §4.4). Locale sync (`locale.ts`): after a session appears and no `NEXT_LOCALE` cookie exists, set it from `profiles.locale`; `setLocale` (P1) also updates `profiles.locale` when signed in. Analytics (docs/01 §12.2, via P1's `track()`): `signup_completed` {method: google | email_code | password (hint kept in `sessionStorage` `qadam:auth_method`, validated), source: organic | showcase | invite} on `completeOnboarding`; `school_verified` {method} on onboarding, join code and staff confirmation; `teacher_verified` {decision, wait_hours_bucket}; `onboarding_completed` {variant 'full', skipped_steps, duration_bucket} from the client. Never names, emails, codes or free text.

**Route handlers.** `src/app/auth/confirm/route.ts`: docs/03 §5.5 verbatim (errors → `/login?error=confirm_link`). `src/app/auth/callback/route.ts`: docs/03 §5.3 plus the cancelled mapping, locale sync and the four "another browser" codes (C13):

```ts
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = safeNext(searchParams.get('next'))
  const launch = next.startsWith('/go/')
  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      if (launch) await completePendingLaunchProfile(supabase, next)       // never throws
      await syncLocaleCookie(supabase)
      const host = request.headers.get('x-forwarded-host')
      const base = process.env.NODE_ENV !== 'development' && host ? `https://${host}` : origin
      return NextResponse.redirect(`${base}${next}`)
    }
    if (launch) {
      const pkce = ['pkce_code_verifier_not_found', 'flow_state_not_found', 'flow_state_expired', 'bad_code_verifier']
        .includes(error.code ?? '')                                          // C13: no verifier cookie, or flow state lost
      return NextResponse.redirect(`${origin}${next}?auth_error=${pkce ? 'other_browser' : 'google'}`)
    }
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.code ?? 'auth_callback')}`)
  }
  if (launch) return NextResponse.redirect(`${origin}${next}?auth_error=google`)
  const cancelled = searchParams.get('error') === 'access_denied'          // provider error forwarded by Auth [check]
  return NextResponse.redirect(`${origin}/login?error=${cancelled ? 'access_denied' : 'auth_callback'}`)
}
```

**Launch helper** `src/features/launch/complete-profile.ts` (server-only; P6's `startLaunchGoogle` writes the cookie with `encodeLaunchCookie`):

```ts
export const LAUNCH_COOKIE = 'qadam_launch'                                   // httpOnly, Secure, SameSite=Lax, 15 min
export const LaunchCookie = z.object({ slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  first_name: z.string().trim().min(1).max(60), last_name: z.string().trim().min(1).max(60),
  grade: z.number().int().min(5).max(11), locale: z.enum(['ru', 'kk', 'en']), privacy_version: z.string().max(20) })
export const encodeLaunchCookie = (v: z.infer<typeof LaunchCookie>) => Buffer.from(JSON.stringify(v)).toString('base64url')
export const decodeLaunchCookie = (raw: string) => LaunchCookie.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')))
// completePendingLaunchProfile(supabase, next): read + always delete the cookie; ignore it unless `/go/${slug}` === next;
// return if onboarded_at is set; read campaigns.school_id by slug (explicit column); call complete_onboarding with
// p_role 'student', names, p_grade, p_campaign_slug, p_school_id, p_accept_terms true, p_privacy_version, p_locale;
// log failures as { scope, code } only.
```

**In-app detection** `src/features/launch/inapp.ts` (client-safe, no dependency, R27; rules docs/04 §3.6):

```ts
export type InAppStatus = { inApp: boolean; blocksGoogle: boolean; os: 'ios' | 'android' | 'other'; app: string | null }
export function inAppStatus(ua: string): InAppStatus     // Android WebView `; wv)`; iOS WebView = iPhone|iPad + AppleWebKit without `Safari/`;
                                                          // markers Instagram, FBAN, FBAV, FB_IAB, Line/, MicroMessenger, Snapchat,
                                                          // musical_ly, BytedanceWebview, LinkedInApp, Telegram; blocksGoogle = any
export function chromeIntentUrl(url: string): string     // intent://<host><path><query + src=inapp>#Intent;scheme=https;
                                                          // package=com.android.chrome;S.browser_fallback_url=<encodeURIComponent(url)>;end
```

`app` is a display name (Instagram, Facebook, TikTok, Telegram, LINE, WeChat, Snapchat, LinkedIn) or null (→ `auth.inappAppFallback`). Append `src=inapp` with `?` or `&` depending on the existing query.

### 5.6 Auth configuration

**Local (`supabase/config.toml`; key names checked against CLI 3.6 docs before editing):** `[auth] site_url = "http://localhost:3000"`, `additional_redirect_urls = ["http://localhost:3000/**", "http://127.0.0.1:3000/**"]`, `minimum_password_length = 8`; `[auth.email] enable_signup = true`, `enable_confirmations = true`, `otp_length = 6`, `otp_expiry = 3600`, `max_frequency = "60s"`; `[auth.email.template.confirmation]` and `[auth.email.template.magic_link]` with `subject = "Код Qadam: {{ .Token }}"` and `content_path = "./supabase/templates/confirmation.html"`; `[auth.email.template.recovery]` → `./supabase/templates/recovery.html`; `[auth.rate_limit]` raised for local e2e; `[auth.external.google]` optional (`secret = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET)"`, redirect `http://127.0.0.1:54321/auth/v1/callback`). Create `supabase/templates/confirmation.html` with the docs/03 §5.5 body and `recovery.html` with a trilingual «Сбросить пароль» link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next={{ .RedirectTo }}`. Local mail lands in the mail catcher printed by `pnpm exec supabase status`.

**Hosted (owner, STOP point):** Auth → Providers: Email on, Confirm email on, OTP 6 digits / 3,600 s, minimum password length 8, Google on (client from Day 1); URL configuration as docs/03 §4.4; custom SMTP = Gmail (`smtp.gmail.com`, 587, the dedicated address, its app password, sender «Qadam») with the email limit at 100/h (docs/03 §4.3; Supabase's own sender is unusable: 2 an hour, team members only); paste both templates; Google consent screen "In production". Then send one staff confirmation and one password reset to a staff test address and record the result in `PROGRESS.md`. Students sign up with Google; when a staff email never arrives, the admin confirms the account in `/admin` (staff only, docs/04 §3.5).

### 5.7 Conflicts resolved by this prompt (record them in `PROGRESS.md` › Decisions)

- **C1 · Sign-out scope.** docs/03 §5.14's `signOut()` would sign out every device (supabase-js defaults to `global`). «Выйти» uses `{ scope: 'local' }`; «Выйти на всех устройствах» uses `global`.
- **C2 · Limiter rollback.** Δ2 lists `join_code_invalid` as an error of `submit_school_join_code`, but a raised error rolls back the limiter row, so 10/h would never trigger. The function returns `false` for a wrong code; the UI maps it to the `errors.join_code_invalid` copy. `check_committee_invite` returns null for the same reason.
- **C3 · Institution card.** docs/02 §7.2 shows «Приёмная комиссия: {вуз}» before any account fields, which needs a guest RPC (docs/03 §7.7: owner decision). P2 keeps the code first on `/signup`, stores it on the device, and shows the card on the first onboarding screen via the authenticated `check_committee_invite`. If the owner wants the card before sign-up, that is a follow-up with a test 001 update.
- **C4 · Invite revocation.** US-ADM-06 needs it; no write path existed → `revoke_committee_invite`.
- **C5 · Grade helper.** docs/02 §7.3 step 3 says «Поменять можно в настройках», contradicting R26 → `onboarding.gradeHelper` (§7).
- **C6 · Invite mask.** docs/02 §5.5.3 gives `invite` Crockford swaps and `XXXX-XXXX`; the seed code `KOM-DEMO-0001` contains O and the SQL hashes the full `KOM-…` string → fixed `KOM-` prefix, upper-case, spaces dropped, no swaps (like `school`); extend `CodeField`.
- **C7 · Wrong-role routes.** docs/03 §5.13's `requireRole` redirects; docs/01 §4.3, US-AUTH-09 and docs/02 §6.2 render a no-access state in the caller's shell (docs/01 wins on behaviour). Layouts render `NoAccessScreen`; `requireRole` stays for the few intended redirects (`/hackathons` for staff, P4).
- **C8 · Committee position.** docs/02 §7.3 collects «Должность (необязательно)» but no write path existed → `p_staff_title` is stored as `committee_members.position` in the recreated `complete_onboarding`. Same function: N-30 goes to every admin when the school has no school_admin (docs/01 §10.3), its payload carries the display name, not the legal name (docs/03 §12.2).
- **C9 · «Изменить школу» while pending.** docs/02 §7.4 shows it, but no RPC changes a pending teacher's school → shown only in the rejected state (it feeds `reapply_teacher(p_school_id)`) and only with more than one active school.
- **C10 · OTP sign-up.** docs/03 §5.4 sets `shouldCreateUser` per screen; docs/01 §4.10 (one panel, no enumeration) wins → `true` on all three screens.
- **C11 · Pending copy.** docs/02 §7.4 promises an email on approval; none is sent → docs/01 `teacher.pendingBody` («Мы напишем, когда всё будет готово.»).
- **C12 · Email-code label.** docs/01 §11.3 had `auth.getCode` «Получить код», docs/02 §7.1 «Получить код на почту» → one key, `auth.getCode` = «Получить код на почту» · «Поштаға код алу» ⚑ · "Get a code by email", on `/`, `/login`, `/signup` and as the in-app ink action (P1 §0.5 item 3 uses the same value; if `PROGRESS.md` shows P1 shipped «Получить код», update the three message files). `auth.codeHere` «Получить код на почту здесь» stays the in-app sheet's line. No second key.
- **C13 · Google callback.** docs/03 §5.3 builds `redirectTo` from `getSiteUrl()` and treats only `flow_state_not_found` and `bad_code_verifier` as "started in another browser". The PKCE verifier cookie is host-only and previews have several hosts → `startGoogle` builds `redirectTo` from the request's own origin (§5.5). supabase-js fails with `pkce_code_verifier_not_found` before any request when the verifier cookie is missing → the callback treats `pkce_code_verifier_not_found`, `flow_state_not_found`, `flow_state_expired` and `bad_code_verifier` as `other_browser` (launch) or the other-browser notice on `/login`.
- **C14 · Kit ownership.** docs/02 §5.0.1 gives `StatTile` and `DataTable` to P5, but `/admin` and `/admin/schools` need them now → P2 builds minimal versions in `src/components/ui/`, and P5 extends them instead of building new ones. `CodeField` is P2's (docs/02 §5.0.1; P1 did not build it). The portal counter strip (US-SRCH-05, docs/02 §7.1) stays P5's: P2's `/` calls no `stats()`.
- **C15 · P1 artifacts kept.** P2 extends P1's artifacts instead of re-creating them: `clearOfflineCaches` stays in `src/components/pwa/offline-storage.ts` (gains `keepPrefixes`), `PRIVACY_VERSION` keeps P1's value, `PublicTopBar` uses P1's `common.cabinet`, the portal keeps P1's `portal-*` test ids. One rename: the portal segment moves from `qadam:portal:role` (sign-out would clear it) to `qadam-pref:segment`; every `qadam-pref:*` key is a device preference that sign-out keeps.

## 6. Screens, routes and components

Shared rules: server components fetch with `createClient()` and explicit columns; client components only where interaction needs it; every state of docs/01 §4.8 (loading = skeletons in final shapes, empty, error card + «Повторить», offline = disabled actions + `OfflineBanner`, no-permission = `NoAccessScreen`); one ink action per screen; `data-testid` per docs/03 §3.9 (list in §9.3).

**`/` portal** · `src/app/(public)/page.tsx` (server) + `AuthPanel` (client) · `PublicShell`, `HeroBlock` art `stairs`, desktop `SplitLayout panel="half"` (supports `gradcap`, `medal-check`). Data: `getViewer()` only (signed in → `redirect(roleHome)`); no `stats()` call (the counter strip is P5's, C14). States per docs/02 §7.1 (wrong credentials `Notice` danger, email not confirmed + «Отправить ещё раз», too many attempts, cancelled, offline). Primary: `GoogleButton` (in-app: `auth.getCode` «Получить код на почту»). Wiring passes P1's `onGoogle`, `onEmailCode` and `onPassword` handlers; delete `portal.soon` from ru/kk/en, and the P1 `tests/e2e/portal.spec.ts` case that expects its toast, in the same commit. The panel keeps P1's `portal-*` test ids (§9.3). The segment is a `SegmentedControl semantics="radio"`; the last choice moves from P1's `qadam:portal:role` to `localStorage` `qadam-pref:segment` (on first read, copy the old value and delete the old key; `qadam-pref:*` is not a `qadam:` key, so sign-out keeps it; C15). `PublicTopBar` shows P1's `common.cabinet` «В кабинет» → `roleHome` when signed in (on the other public pages; `/` itself redirects). Keys: `portal.*`, `auth.*`.

**`/login`** · `src/app/(auth)/login/page.tsx` · `FocusedShell`, compact hero art `door`, desktop `SplitLayout panel="fixed"`. Reads `next` and `error`. `Notice` info `auth.loginReason` when `next` is set; `error` → `access_denied` «Вход отменён.», `pkce_code_verifier_not_found`/`flow_state_not_found`/`bad_code_verifier`/`flow_state_expired` (C13) «Вход начался в другом браузере…» + Google button, `confirm_link` (art `hourglass`) «Ссылка устарела.» + email field + «Отправить новую», `oauth_start`/`auth_callback` generic. Mounts `clearOfflineCaches({ keepPrefixes: ['qadam:go:'] })` when signed out (US-PRIV-07). iOS standalone `Notice` `auth.installedSignIn`. «Забыли пароль?» swaps to the reset form.

**`/signup`** · `src/app/(auth)/signup/page.tsx` · without `?role`: «Регистрация · Кто вы?» with `OptionRow`s (art `gradcap`, `clipboard`, `search-speech`). Committee: `CodeField mask="invite"` first (format check only; saved to `qadam:invite:v1` `{ code, savedAt }`), then the auth options. All roles: `GoogleButton` (`next=/onboarding?role=<role>`), soft `auth.getCode` «Получить код на почту», ghost «Зарегистрироваться с паролем» (show/hide, `autocomplete="new-password"`, ≥ 8, soft «Создать аккаунт»), legal line `auth.legal`. After password sign-up: «Проверьте почту» (art `envelope`), masked address, «Ввести код из письма» → the code step, «Нет письма? Проверьте «Спам» и «Промоакции».». Reads `?src=showcase` into `sessionStorage` `qadam:signup_src`.

**Email code steps** (shared `EmailCodeFlow`): step 1 email (`type="email"`, `autocomplete="email"`, `inputmode="email"`, typo hint «Может быть, gmail.com?» for gmial/gmal/mail.ri/yandex.kzz-style mistakes), step 2 `CodeField mask="otp"` (art `lock`), `StepProgress` total 2, resend after 60 s with the countdown `auth.resendIn`. Keep `next` and the role hint through every step.

**`/auth/callback`, `/auth/confirm`** · route handlers (§5.5); no UI beyond the redirect.

**`/onboarding`** · `src/app/(app)/onboarding/page.tsx` (server) + `OnboardingFlow` (client) · `FocusedShell` (no tab bar), `StepProgress tone="onWhite"`, ink «Далее», ghost «Пропустить» on optional steps, back chevron; desktop `SplitLayout panel="fixed"` with the step art. Data: viewer; active `schools` (`id, slug, name_ru, name_kk, name_en, city`); own `profile_private` (`first_name`, `last_name`, `pseudonym`) for prefill. Logic: onboarded teacher/committee/admin → `redirect(roleHome)`; onboarded student → "continue" mode (steps 4–6 only if the `qadam:onb:v1` marker lists them, else `router.replace(qadam:next ?? '/home')`); not onboarded → role from `?role=` or step 0.
- Student steps (art per docs/02 §7.3): 1 `nametag` · 2 `gradcap` (school `OptionRow`s, `SearchField` from 9 schools; `CodeField mask="school"` + helper + ghost «Нет кода?…»; «Моей школы нет» → `Notice`) · 3 `stairs` (`NumberTile size="sm"` 5–11, helper `onboarding.gradeHelper`) → `completeOnboarding` · 4 `compass` (`ChoiceTile variant="row"` multi ≤ 5 of the 12 categories of `src/config/categories.ts`, docs/02 §4.8; `profiles.interests` stores the keys) · 5 `wand` (signature `OptionRow`s; pseudonym field) · 6 `lock` (grades 9–11) · finish `MomentLayout` art `party` 280: «Готово, {name}.», summary rows (`onboarding.summary.*`), white `lg` «Открыть ленту» → `qadam:next` (same-origin) or `/home`; adds `onboarding.codeNotMatched` or `onboarding.schoolWillConfirm` when unverified.
- Draft: `qadam:onb:v1` = `{ v: 1, role, step, firstName, lastName, consent, schoolId, joinCode, grade }` until step 3 succeeds, then `{ v: 1, phase: 'after', remaining: [4, 5, 6] }` (6 only for grades 9–11) shrinking per step; removed at the finish. `draft.ts` exposes `firstUnanswered(draft)`.
- Teacher steps: 1 `nametag` (Фамилия, Имя, Отчество optional, consent) · 2 `envelope` (address, prefilled first name + patronymic) · 3 `gradcap` (school) · 4 `book` (`ChipGroup` multi of `common.subjects.*`) · 5 `clipboard` (`OptionRow`s `common.role.teacher` / `common.role.school_admin`, note `onboarding.teacher.deputyNote`) → `completeOnboarding` → `/teacher`. Steps 1–4 stay in the draft until step 5.
- Committee steps: 1 `lock` (code; `key` is unsafe on violet, docs/02 §4.3 and the §4 art map, prefilled from `qadam:invite:v1`, auto-checked; lilac `Notice` `onboarding.committee.institution`) · 2 `nametag` (first, last, `onboarding.committee.position`) · 3 `MomentLayout` art `search-speech` (three facts, white «Понятно») · 4 `scales` («Правила работы с данными», `Checkbox` rules + terms link, ink «Начать») → `completeOnboarding` → `/committee`; clears `qadam:invite:v1`.
- Keys: `onboarding.*`, `privacy.signature.*`, `privacy.visibility.*`, `common.subjects.*`, category labels `categories.*` (RU/KK/EN of docs/02 §4.8).

**`/home` (P2's part)** · create `src/app/(app)/(student)/home/page.tsx` (P1 built no `(app)` routes) · hero ink action from `pickHomePill({ liveGrantToday, membershipUnconfirmed })` (`src/features/profile/home-pill.ts`): rule 1 «Открыть сканер» → `/scan` (art `pegboard`), rule 4 «Подтвердить школу» → opens the sheet (art `gradcap`), else rule 7 «Найти акцию» → `/volunteer` (art `compass`); P3 adds rule 3 and refines rule 1 for attendance grants, P4 adds rules 5 and 6, P6 adds rule 2, each by extending the input. Greeting `home.greeting` with the first name. `ConfirmSchoolCard` (lilac, art `gradcap` 40; declined copy when `membershipDeclined`; hidden while rule 4 holds the hero) and `ConfirmSchoolSheet` (art `gradcap` 64, `CodeField mask="school"`, ink «Подтвердить», ghost «Отмена», result table of docs/02 §7.5). `FinishProfileCard` (`PromoCard` «Закончи профиль — 30 секунд» → `/onboarding`) when the marker has remaining steps. Export the sheet from `src/features/onboarding/index.ts` so P3/P4 open it from join, publish and apply.

**`/explore` (only if missing)** · `src/app/(public)/explore/page.tsx` (server) · `PublicShell`; three plain sections from the guest RPCs: works (title, type, subject, `author_label` or `privacy.signature.hidden`, school), initiatives (title, date on the server, place, spots left), hackathons (title, `StatusPill`); rows are not links yet; `EmptyState` #16 when all are empty; `noindex`. P4 replaces it.

**`/me`** · `src/app/(app)/me/page.tsx` (server) · `AppShell` tab 4; header settings `IconButton` → `/me/settings`. Student: `ProfileHero` (`Avatar` 96 on violet, tap → `AvatarPickerSheet` with the 12 presets + initials), display name h1, `formatGrade` · school name in the active locale, `Tag` «Координатор» while `liveGrants.length > 0`; `SummaryCard` with zeros (P3 fills), sections «Часы волонтёрства», «Мои работы», «Грамоты» as single inline `ListRow`s with empty copy; «Навыки» chips + «Добавить» (`SkillsEditor`, ≤ 15); rows «Сканер» (art `pegboard`, live grant only), «Настройки», «Выйти». Teacher: role card (school, subjects chips, `StatusPill` from docs/02 §8.6), row «Школа» → `/teacher/school` (school_admin). Committee: institution, row «Правила работы с данными» (sheet with the three facts). Admin: «Администратор {brand}». Every role: the install row «Установить приложение» (docs/01 `pwa.install`, `data-testid="me-install"`) = P1's `InstallPrompt` placed in the rows list (extend it with a row variant rather than restyling inline; P1's `install-*` test ids stay inside): Chromium after `beforeinstallprompt` → `prompt()`; iOS Safari, not standalone → P1's two-step sheet; P1's visibility rules unchanged (never standalone, hidden 14 days after «Скрыть», `qadam:install:dismissed_at`); US-FND-01 AC 1. Desktop: profile bento (docs/02 §6.6). Keys: `home.*`, `settings.*`, `common.*`, `pwa.*`.

**`/me/settings`** · `src/app/(app)/me/settings/page.tsx` · `AppShell` pushed, 640 column on desktop; `?section=account|privacy|password` scrolls/opens. Sections (`SettingsSection`): Аккаунт (Имя → legal-name sheet; Почта masked read-only; Школа и класс read-only + `settings.gradeReadOnly` (students); Пароль → form; teachers: address, «Должность», subjects); Язык (`LanguageSwitcher variant="inline"`); Приватность (students: Подпись работ, Псевдоним, «Показывать приёмным комиссиям» `Toggle` for grades 9–11 with the consent `Notice` and soft «Попросить школу отметить согласие», «Согласие родителей» read-only, footnotes); Данные («Скачать мои данные», «Выйти на всех устройствах» via `ConfirmSheet`, «Удалить аккаунт» via `ConfirmSheet` art `trash`, «Выйти»); footnote «Почту и телефон не видят гости и поисковики.». No Уведомления section (P7), no «Кто смотрел…» rows (P5). Toggles apply at once with toast «Сохранено».

**`DeletionPendingScreen`** · `StatusScreen` art `trash`: `settings.deletePendingTitle` with the date (requested + 7 days, formatted on the server in Asia/Almaty), `settings.deletePendingBody`, ink «Отменить удаление», ghost «Выйти».

**`/teacher`** · `src/app/(app)/(teacher)/teacher/page.tsx` · teacher shell tab 1. Pending (docs/02 §7.4): art `hourglass` 212, `teacher.pendingTitle`, `teacher.pendingBody`, lilac card «Пока заявку не подтвердят, доступны витрина и профиль.», ink «Смотреть витрину» → `/explore`. Rejected: `StatusPill` «Отклонён», `teacher.rejected` with the reason, ink «Отправить заявку снова», school picker only with > 1 active school. Revoked: «Доступ отозван» + `teacher.revokedBody`. Verified (until P5): «Входящие» h1, school_admin cards «Новые учителя · {n}» → `?view=teachers` and «Ученики ждут подтверждения · {n}» → `?view=students`, first-run card `teacher.firstRunTitle`, else `EmptyState` #9.

**`/teacher/school`** · `src/app/(app)/(teacher)/teacher/school/page.tsx` (server, `staffGate` + `isSchoolAdmin`) · `ChipGroup` single-select of the views P2 builds: Учителя · Ученики · Координаторы (P5 adds Жалобы, Статистика; P6 adds the «Кампании» row); `?view=` in the URL; default = students if anyone waits, else teachers if anyone is pending, else students. Mobile list; desktop `MasterDetail`.
- **Учителя:** sections pending (oldest first), verified, revoked, rejected. Row: legal name (`full_name`) over «{display name} · {staff title}», subjects chips, `StatusPill`, tag «Просит права завуча» (`school_admin_requested_at`). Actions: pending → soft «Подтвердить», ghost «Отклонить» (sheet with a required reason); verified teacher → ghost «Отозвать доступ» (reason); revoked → soft «Вернуть доступ»; none on school_admins and self.
- **Ученики:** exactly docs/02 §7.34 items 1–4 (queue, consent requests, «Все ученики» with `SearchField` on `full_name` (escape `%` and `_`), 50 per page + «Показать ещё», the student `Sheet` with membership method, «Отозвать подтверждение», consent block, live grants and «Изменить класс» (`NumberTile` 5–11), the lilac «Код школы» card with the one-time code). Declined students show the tag «Не наш ученик · {date}» in «Все ученики».
- **Координаторы:** live grants (student, scope, target title, until, granted by) with «Отозвать» (`ConfirmSheet`); ink «Выдать статус» opens `GrantSheet`: student `SelectField` (verified students of the school, searchable), scope `OptionRow`s Школа · Акция · Кампания, target `SelectField` (initiatives of the school not cancelled or completed; campaigns `draft` or `live`), «До» `DateTimeField` (required, future, ≤ 366 days; defaults: initiative = its `ends_at` + 1 day at 23:59, campaign = `redeem_ends_at` + 2 h, school = 31 May of the school year), note ≤ 200; helper line `teacher.school.scopeHelp`. Empty: `teacher.school.noGrants`.
- **Consent sheet:** docs/02 §7.34 «Guardian-consent sheet» verbatim (methods shown: `school_form`, `adult_self`).

**`/committee`** · layout gate (seat revoked → `StatusScreen` art `lock`, `committee.seatRevokedTitle/Body`, «На главную» → `/`); create a tab-root placeholder page `src/app/(app)/(committee)/committee/page.tsx` (P1 built no `(app)` routes; P5 builds the search there).

**`/admin`** · `src/app/(app)/(admin)/admin/page.tsx` (admin) · `BentoGrid` on mist: `StatTile`s users by role (block `admin-users-by-role`; P5 extends this block instead of adding a second one) and schools; queue cards: «Учителя ждут подтверждения» (all schools; school name, legal name, subjects, waiting since; «Подтвердить» / «Отклонить»), «Запросы прав завуча» («Назначить завучем» / «Отклонить»), «Почта не подтверждена» (admin client `auth.admin.listUsers({ page: 1, perPage: 200 })` filtered to `email_confirmed_at` null and created within 30 days; email, created, provider; «Подтвердить почту»; note `admin.queue.unconfirmedNote`). Admins may see emails (CAP-A7); nothing else lists them.

**`/admin/schools`** · `DataTable` (name in the active locale, city, active, students, teachers); ink «Добавить школу» → `SchoolDialog` (slug, names RU/KK/EN, city, email domains as a comma list, «Согласие родителей для показа комиссиям» toggle default on, «Школа активна»). `?school=<id>` opens the detail (`MasterDetail`): `JoinCodeCard`, teachers with the hub actions plus «Назначить завучем» / «Снять права завуча», coordinators with the same `GrantSheet` (school id from the URL, re-checked in SQL).

**`/admin/invites`** · ink «Создать код» → `InviteDialog` (institution 2–160, uses 1–100 default 1, days 1–365 default 30) → result dialog with the code in `text-heading tracking-code`, copy `IconButton`, `admin.invites.shownOnce`. `DataTable` of invites (institution, `••••{code_hint}`, `admin.invites.usesLeft`, expiry, status Действует · Истёк · Использован · Отозван, «Отозвать код»); members table (display name, institution, joined, status, «Отозвать доступ»).

**`NoAccessScreen`** · `src/components/shell/no-access-screen.tsx` (server): renders `StatusScreen kind="noAccess"` (art `lock`, `errors.noAccess`, reason line, ink «На главную» → `roleHome`) inside the viewer's own `AppShell`.

## 7. Copy (i18n)

Add RU to `messages/ru.json` first, then EN and KK; list every new KK string in `messages/kk.review.md` (all KK below are drafts; ⚑ = least certain). Reuse the keys already written in docs/01 §11.2–§11.5, §11.9, §11.12 and the docs/02 §7.1–§7.5, §7.31, §7.34 tables (use the key names from docs/01 where they exist; for docs/02-only strings create keys under the screen's namespace). Dynamic prefixes (`auth.errors.*`, `errors.*`, `common.subjects.*`, `categories.*`, `teacher.school.verifiedVia.*`, `admin.invites.status.*`, `privacy.signature.*`) must be listed in P1's `scripts/i18n-dynamic.json` if `pnpm i18n:check` flags them as unused. Client components read only the namespaces in `src/i18n/client-namespaces.ts` (P1 lists `common`, `ui`, `nav`, `pwa`, `errors`, `portal`, `auth`): when a P2 client component first calls `useTranslations` for another namespace (`onboarding`, `privacy`, `settings`, `home`, `teacher`, `admin`, `categories`, …), append it there in the same commit, or pass the strings from a server component.

New keys:

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `auth.loginReason` | Войдите, чтобы открыть эту страницу. | Бұл бетті ашу үшін кіріңіз. | Sign in to open this page. |
| `auth.resend` | Отправить ещё раз | Қайта жіберу | Send again |
| `auth.typo` | Может быть, {suggestion}? | Мүмкін, {suggestion}? | Did you mean {suggestion}? |
| `auth.newPassword` · `auth.savePassword` | Новый пароль · Сохранить пароль | Жаңа құпиясөз · Құпиясөзді сақтау | New password · Save password |
| `auth.passwordUpdated` | Пароль обновлён. | Құпиясөз жаңартылды. | Password updated. |
| `auth.inappAppFallback` | этого приложения | бұл қолданба | this app |
| `auth.enterCodeFromEmail` | Ввести код из письма | Хаттағы кодты енгізу | Enter the code from the email |
| `auth.iosSteps` | Нажмите ⋯ или ↗ в углу экрана → «Открыть в браузере» | Экран бұрышындағы ⋯ немесе ↗ белгісін басыңыз → «Браузерде ашу» | Tap ⋯ or ↗ in the corner → “Open in browser” |
| `auth.errors.invalid_credentials` | Неверная почта или пароль. | Пошта немесе құпиясөз қате. | Wrong email or password. |
| `auth.errors.email_not_confirmed` | Подтвердите почту — письмо ушло на {email}. | Поштаңызды растаңыз — хат {email} адресіне жіберілді. | Confirm your email — we sent a link to {email}. |
| `auth.errors.otp_expired` | Код устарел. Отправьте новый. | Кодтың мерзімі өтті. Жаңасын жіберіңіз. | The code has expired. Send a new one. |
| `auth.errors.over_email_send_rate_limit` | Слишком много писем. Подождите минуту. | Хат тым көп. Бір минут күтіңіз. | Too many emails. Wait a minute. |
| `auth.errors.over_request_rate_limit` | Слишком много попыток. Подождите минуту. | Әрекет тым көп. Бір минут күтіңіз. | Too many attempts. Wait a minute. |
| `auth.errors.email_address_invalid` | Проверьте адрес почты. | Пошта мекенжайын тексеріңіз. | Check the email address. |
| `auth.errors.weak_password` | Пароль — не короче 8 символов. | Құпиясөз кемінде 8 таңба болуы керек. | Use at least 8 characters. |
| `auth.errors.same_password` | Новый пароль совпадает со старым. | Жаңа құпиясөз ескісімен бірдей. | The new password matches the old one. |
| `auth.errors.flow_state_not_found` (also `pkce_code_verifier_not_found`, `bad_code_verifier`, `flow_state_expired`; `authError()` maps all four codes to this key, C13) | Вход начался в другом браузере. Начните заново здесь. | Кіру басқа браузерде басталды. Осы жерден қайта бастаңыз. | Sign-in started in another browser. Start again here. |
| `auth.errors.access_denied` | Вход отменён. | Кіру тоқтатылды. ⚑ | Sign-in cancelled. |
| `auth.errors.confirm_link` | Ссылка устарела. | Сілтеменің мерзімі өтті. | This link has expired. |
| `auth.errors.oauth_start` | Не получилось открыть Google. Попробуйте ещё раз. | Google ашылмады. Қайталап көріңіз. | Couldn't open Google. Try again. |
| `auth.errors.auth_callback` · `auth.errors.generic` | Не получилось войти. Попробуйте ещё раз. | Кіру мүмкін болмады. Қайталап көріңіз. | Couldn't sign you in. Try again. |
| `auth.errors.user_banned` | Аккаунт заблокирован. Напишите администратору {brand}. | Аккаунт бұғатталған. {brand} әкімшісіне жазыңыз. | This account is blocked. Contact the {brand} admin. |
| `onboarding.gradeHelper` | Класс видят учителя школы. Потом его меняет учитель. | Сыныбыңды мектеп мұғалімдері көреді. Кейін оны мұғалім өзгертеді. | Teachers at your school see your grade. Later, a teacher updates it. |
| `onboarding.codeNotMatched` | Код школы не подошёл. Введи его на главной — или школа подтвердит тебя сама. | Мектеп коды сәйкес келмеді. Оны басты бетте енгіз — немесе мектеп сені өзі растайды. | The school code didn't match. Enter it on Home, or your school will confirm you. |
| `onboarding.summary.school` · `.grade` · `.interests` · `.visibleTo` | Школа · Класс · Интересы · Профиль видят | Мектеп · Сынып · Қызығушылықтар · Профильді көретіндер ⚑ | School · Grade · Interests · Profile visible to |
| `onboarding.committee.position` | Должность (необязательно) | Лауазымыңыз (міндетті емес) | Position (optional) |
| `common.gradeLabel` | {grade} класс | {grade}-сынып | Grade {grade} |
| `common.subjects.math` … `other` | Математика · Физика · Химия · Биология · География · История · Казахский язык и литература · Русский язык и литература · Английский язык · Информатика · Искусство · Физкультура · Классное руководство · Воспитательная работа · Другое | Математика · Физика · Химия · Биология · География · Тарих · Қазақ тілі мен әдебиеті · Орыс тілі мен әдебиеті · Ағылшын тілі · Информатика · Өнер · Дене шынықтыру · Сынып жетекшілігі · Тәрбие жұмысы · Басқа | Mathematics · Physics · Chemistry · Biology · Geography · History · Kazakh language and literature · Russian language and literature · English · Computer science · Art · Physical education · Homeroom · Pastoral care · Other |
| `teacher.revokedBody` | Школа закрыла доступ к инструментам учителя: {reason} | Мектеп мұғалім құралдарына рұқсатты жапты: {reason} ⚑ | Your school closed access to teacher tools: {reason} |
| `teacher.firstRunTitle` | Создайте первую акцию | Алғашқы акцияңызды жасаңыз | Create your first action |
| `teacher.school.restoreAccess` | Вернуть доступ | Рұқсатты қайтару | Restore access |
| `teacher.school.reason` | Причина (видит учитель) | Себебі (мұғалім көреді) | Reason (the teacher sees it) |
| `teacher.school.deputyRequested` | Просит права завуча | Директор орынбасары құқығын сұрайды ⚑ | Requests deputy rights |
| `teacher.school.changeGrade` · `teacher.school.gradeChanged` | Изменить класс · Класс изменён. | Сыныпты өзгерту · Сынып өзгертілді. | Change grade · Grade changed. |
| `teacher.school.declinedTag` | Не наш ученик · {date} | Біздің оқушы емес · {date} | Not our student · {date} |
| `teacher.school.grant` · `teacher.school.revoke` | Выдать статус · Отозвать | Мәртебе беру · Қайтарып алу | Grant status · Revoke |
| `teacher.school.scope.school` · `.initiative` · `.campaign` | Школа · Акция · Кампания | Мектеп · Акция · Науқан | School · Action · Campaign |
| `teacher.school.until` | До | Дейін | Until |
| `teacher.school.scopeHelp` | Школа — отметки на акциях школы. Купоны в буфет сканируют только по статусу «Кампания». | Мектеп — мектеп акцияларындағы белгілер. Буфет купондарын тек «Науқан» мәртебесімен сканерлейді. ⚑ | School: attendance at the school's actions. Buffet coupons need the Campaign status. |
| `teacher.school.noGrants` | Координаторов пока нет. | Әзірге үйлестірушілер жоқ. | No coordinators yet. |
| `teacher.school.codeShownOnce` | Код показан один раз. Сохраните его. | Код бір рет көрсетілді. Оны сақтаңыз. | This code is shown once. Save it. |
| `settings.gradeReadOnly` | Класс меняет учитель школы. | Сыныбыңды мектеп мұғалімі өзгертеді. | A teacher at your school updates your grade. |
| `settings.deletePendingTitle` | Аккаунт удалится {date}. | Аккаунт {date} жойылады. | Your account will be deleted on {date}. |
| `settings.deletePendingBody` | До этого можно передумать. | Оған дейін ойыңнан қайтуға болады. | You can change your mind until then. |
| `settings.staffTitle` · `settings.changePassword` | Должность · Сменить пароль | Лауазымы · Құпиясөзді өзгерту | Position · Change password |
| `privacy.consentRequested` | Попросили школу. | Мектептен сұрадық. | We asked your school. |
| `privacy.consentAlreadyRequested` | Уже попросили — школа увидит запрос. | Сұрап қойдық — мектеп өтінішті көреді. | Already asked — your school will see the request. |
| `privacy.pseudonymRules` | От 3 до 20 символов: буквы, цифры, пробел, точка, дефис. | 3-тен 20 таңбаға дейін: әріп, сан, бос орын, нүкте, дефис. | 3–20 characters: letters, digits, space, dot, hyphen. |
| `errors.pseudonym_taken` | Этот псевдоним занят. Придумай другой. | Бұл бүркеншік ат бос емес. Басқасын ойлап тап. | That pseudonym is taken. Try another. |
| `errors.pseudonym_real_name` | Не используй настоящие имя и фамилию. | Шын аты-жөніңді жазба. | Don't use your real name. |
| `errors.noAccessRole` | Эта страница для другой роли. | Бұл бет басқа рөлге арналған. | This page is for a different role. |
| `committee.seatRevokedTitle` | Доступ к комиссии закрыт. | Комиссияға рұқсат жабылды. | Committee access is closed. |
| `committee.seatRevokedBody` | Если это ошибка, напишите администратору {brand}. | Егер бұл қате болса, {brand} әкімшісіне жазыңыз. | If this is a mistake, contact the {brand} admin. |
| `admin.queue.teachers` | Учителя ждут подтверждения | Мұғалімдер растауды күтуде | Teachers waiting for approval |
| `admin.queue.deputies` | Запросы прав завуча | Директор орынбасары құқығына өтінімдер ⚑ | Deputy principal requests |
| `admin.queue.unconfirmed` | Почта не подтверждена | Пошта расталмаған | Email not confirmed |
| `admin.queue.unconfirmedNote` | Только для учителей и комиссии. Ученики входят через Google. | Тек мұғалімдер мен комиссия үшін. Оқушылар Google арқылы кіреді. | Staff and committee only. Students sign in with Google. |
| `admin.confirmEmail` · `admin.emailConfirmed` | Подтвердить почту · Почта подтверждена. | Поштаны растау · Пошта расталды. | Confirm email · Email confirmed. |
| `admin.removeDeputy` | Снять права завуча | Директор орынбасары құқығын алу ⚑ | Remove deputy rights |
| `admin.users` | Пользователи | Пайдаланушылар | Users |
| `admin.schools.fields` | Адрес (латиница) · Название (рус.) · Название (каз.) · Название (англ.) · Город · Домены почты учеников · Согласие родителей для показа комиссиям · Школа активна | Мекенжай (латынша) · Атауы (орыс.) · Атауы (қаз.) · Атауы (ағыл.) · Қала · Оқушы поштасының домендері · Комиссияларға көрсету үшін ата-ана келісімі · Мектеп белсенді | Slug · Name (RU) · Name (KK) · Name (EN) · City · Student email domains · Parental consent for committee visibility · School is active |
| `admin.invites.fields` | Вуз или организация · Сколько раз можно использовать · Срок действия, дней | ЖОО немесе ұйым · Қанша рет қолдануға болады · Жарамдылық мерзімі, күн | University or organisation · Number of uses · Valid for, days |
| `admin.invites.shownOnce` | Код показывается один раз. Скопируйте его сейчас. | Код бір рет көрсетіледі. Оны қазір көшіріп алыңыз. | This code is shown once. Copy it now. |
| `admin.invites.usesLeft` | Осталось: {left} из {max} | Қалды: {left} / {max} | {left} of {max} left |
| `admin.invites.status.active` · `.expired` · `.used` · `.revoked` | Действует · Истёк · Использован · Отозван | Жарамды · Мерзімі өтті · Пайдаланылды · Қайтарылды ⚑ | Active · Expired · Used up · Revoked |
| `admin.invites.revoke` · `admin.invites.members` | Отозвать код · Члены комиссий | Кодты қайтарып алу · Комиссия мүшелері | Revoke code · Committee members |
| `explore.title` (only if absent) | Витрина школы | Мектеп көрмесі ⚑ | School showcase |

`errors.*`: if P1 already added copy for every docs/03 §8.13 key, keep it and only add these if missing: `errors.already_verified` «Школа уже подтверждена.» / «Мектеп расталып қойған.» / "Your school is already confirmed."; `errors.join_code_invalid` = docs/01 `onboarding.wrongCode`; `errors.grade_too_low` «Показ для комиссий доступен с 9 класса.» / «Комиссияларға көрсету 9-сыныптан бастап қолжетімді.» / "Committee visibility starts in grade 9."; `errors.invite_invalid` = `onboarding.committee.codeInvalid`; `errors.guardian_consent_required` = docs/02 «Нужно согласие родителей. Попроси школу его отметить.»; `errors.only_verified_students` = docs/02 «Сначала школа подтвердит, что ты у неё учишься…»; `errors.target_must_be_verified_student` «Статус можно дать только подтверждённому ученику школы.» / «Мәртебені тек мектептің расталған оқушысына беруге болады.» / "Only a confirmed student of the school can get this status."; `errors.role_change_not_supported` «Так изменить роль нельзя.» / «Рөлді бұлай өзгертуге болмайды.» / "This role change isn't possible.".

## 8. Security, privacy and performance checklist for this phase

- [ ] **N8 RLS:** no new table; column grants as §5.3; every new function `security definer`, `search_path = ''`, revoked from `public`/`anon`, granted to `authenticated` (+ `service_role`); test 001's guest allowlist stays at nine; NULL-safe predicates (`is_staff_of`, `is_school_admin_of`, `coalesce`) everywhere.
- [ ] **Roles from tables only:** `getViewer` reads tables per request; nothing trusts `user_metadata`, a client role or a client school id; no Custom Access Token Hook.
- [ ] **N6 PII:** staff queries never select `email`, `phone`, `birth_year`; the admin email queue is the only email list and is admin-only; no names, pseudonyms, emails or codes in URLs, `<title>`, Open Graph, analytics or logs; every P2 page except `/` is `noindex` (root default).
- [ ] **N7:** passwords only reach Supabase Auth; `type="password"` with correct `autocomplete`; zod never echoes passwords in errors; server logs record `{ scope, code }` only; pgTAP asserts no `%password%` column.
- [ ] **N9:** membership gate before schoolmates; consent recorded only by the school_admin or admin; committee opt-in grade ≥ 9 + consent; grade staff-only; avatar presets only (`can_upload_avatar()` false, no upload UI); pseudonym default; sign-out clears `qadam:*` device data; «Не наш ученик» sends no notification.
- [ ] **Secrets:** the secret key only in `src/lib/supabase/admin.ts`, used by `confirmUserEmail`, `listUsers` and test fixtures; one-time codes (join, invite) live only in client state, never logged or put in URLs.
- [ ] **Open redirects:** every `next` through `safeNext`; `/auth/confirm` checks the host.
- [ ] **Rate limits:** shared `complete_onboarding` bucket (onboarding, join code, invite check: 10/h); `reapply_teacher` 3/day; consent request 1/7 days; export 5/day; auth 429 retries with jitter.
- [ ] **No enumeration:** sign-up, reset and OTP messages never reveal whether an account exists.
- [ ] **Performance:** auth pages ship no heavy client code (no date library, no validation library beyond zod); onboarding steps are one client component with art via `Art` (`unoptimized`, exact sizes); portal LCP target unchanged (≤ 2.5 s on 4G).
- [ ] **Accessibility:** focus moves to the step heading on each onboarding step; `CodeField` labels; errors linked with `aria-describedby`; sheets trap focus; 44 px targets.

## 9. Tests and verification

### 9.1 Database (pgTAP) and API smoke

**`supabase/tests/090-membership-consent.sql`** (Δ2, docs/03 §6.7 item 8). Write it as below; fix only platform details.

```sql
begin;
select plan(35);
-- 1. join code (erasyl: grade 7, onboarded, unverified)
select tests.authenticate_as('erasyl');
select is(public.submit_school_join_code('WRONG1'), false, 'a wrong code returns false');
select is(public.submit_school_join_code(' binom1 '), true, 'the seed code BINOM1 verifies; case and spaces ignored');
select is((select school_verified_via from public.profiles where id = auth.uid()), 'join_code', 'verified via join_code');
select throws_ok($$ select public.submit_school_join_code('BINOM1') $$, 'P0001', 'already_verified', 'second call');
select tests.authenticate_as('dana');
select throws_ok($$ select public.submit_school_join_code('BINOM1') $$, 'P0001', 'already_verified', 'verified student');
-- 2. shared limiter: 10 attempts per hour
select tests.authenticate_as_service_role();
select tests.create_supabase_user('unver1');
select tests.authenticate_as('unver1');
select lives_ok($$ select public.complete_onboarding('student', 'Тест', 'Ученик',
  p_school_id => '00000000-0000-4000-a000-000000000001', p_grade => 8::smallint, p_accept_terms => true) $$, 'onboard without a code');
select is((select count(*)::int from (select public.submit_school_join_code('WRONG1') as ok from generate_series(1, 9)) s
           where not s.ok), 9, 'nine more wrong codes answer false');
select throws_ok($$ select public.submit_school_join_code('WRONG1') $$, 'PT429', 'rate_limited', 'the 11th attempt is rate limited');
-- 3. grade (R26) and avatar_path (R29)
select tests.authenticate_as('erasyl');
select throws_ok($$ update public.profiles set grade = 8 where id = auth.uid() $$, '42501', null, 'students cannot change their grade');
select throws_ok($$ update public.profiles set avatar_path = auth.uid()::text || '/a.png' where id = auth.uid() $$, '42501', null, 'avatar_path is closed');
select tests.authenticate_as('dana');
select throws_ok($$ select public.set_student_grade('10000000-0000-4000-a000-000000000005', 8::smallint) $$, '42501', null, 'a student cannot set grades');
select tests.authenticate_as('teacher');
select is(public.set_student_grade('10000000-0000-4000-a000-000000000005', 8::smallint), 8::smallint, 'teacher moves aru to grade 8');
select is(public.set_student_grade('10000000-0000-4000-a000-000000000005', 8::smallint), 8::smallint, 'idempotent');
select is((select committee_visible from public.profiles where id = '10000000-0000-4000-a000-000000000005'), false, 'below 9: visibility off');
select throws_ok($$ select public.set_student_grade('10000000-0000-4000-a000-000000000005', 13::smallint) $$, '22023', 'invalid_input', 'grades 1–12');
select tests.authenticate_as('aru');
select throws_ok($$ select public.set_committee_visibility(true) $$, 'P0001', 'grade_too_low', 'opt-in below grade 9');
-- 4. consent: school_admin or admin only (R28)
select tests.authenticate_as('teacher');
select throws_ok($$ select public.record_guardian_consent('10000000-0000-4000-a000-000000000007', true) $$, '42501', null, 'plain teacher denied');
select tests.authenticate_as('teacher_pending');
select throws_ok($$ select public.record_guardian_consent('10000000-0000-4000-a000-000000000007', true) $$, '42501', null, 'pending teacher denied');
select tests.authenticate_as('zavuch');
select is(public.record_guardian_consent('10000000-0000-4000-a000-000000000007', true, 'school_form', 'Омарова А.'), true, 'school_admin records');
select tests.authenticate_as('dana');
select is((select count(*)::int from public.notifications where user_id = auth.uid() and kind = 'consent.recorded'), 1, 'student notified');
select is(public.set_committee_visibility(true), true, 'dana (grade 11) can now opt in');
-- 5. consent request
select tests.authenticate_as('s1');
select isnt(public.request_guardian_consent(), null, 'student asks the school');
select throws_ok($$ select public.request_guardian_consent() $$, 'PT429', 'rate_limited', 'once per 7 days');
-- 6. teacher onboarding and the «Завуч» request
select tests.authenticate_as_service_role();
select tests.create_supabase_user('gulnara2');
select tests.authenticate_as('gulnara2');
select is((public.complete_onboarding('teacher', 'Гүлнара', 'Ахметова', p_school_id => '00000000-0000-4000-a000-000000000001',
  p_display_name => 'Гүлнара апай', p_subjects => array['biology', 'Biology', 'chemistry'], p_request_school_admin => true,
  p_accept_terms => true)).display_name, 'Гүлнара апай', 'display name as students address her');
select is((select subjects from public.profiles where id = auth.uid()), array['biology', 'chemistry'], 'subjects normalised');
select isnt((select school_admin_requested_at from public.profile_private where user_id = auth.uid()), null, 'request recorded');
select is((select teacher_status::text from public.profiles where id = auth.uid()), 'pending', 'pending');
select tests.authenticate_as('admin');
select is(public.set_user_role(tests.get_supabase_uid('gulnara2'), 'teacher')::text, 'teacher', 'admin declines the request');
select is((select school_admin_requested_at from public.profile_private where user_id = tests.get_supabase_uid('gulnara2')), null, 'request cleared');
select is(private.can_upload_avatar(), false, 'avatar uploads dormant for admin too');
-- 7. «Не наш ученик»
select tests.authenticate_as('teacher');
select is(public.verify_student_membership(tests.get_supabase_uid('unver1'), false), false, 'staff decline');
select isnt((select membership_declined_at from public.profile_private where user_id = tests.get_supabase_uid('unver1')), null, 'decline stored');
select is(public.verify_student_membership(tests.get_supabase_uid('unver1'), true), true, 'later verification');
select is((select membership_declined_at from public.profile_private where user_id = tests.get_supabase_uid('unver1')), null, 'clears the decline');
select tests.authenticate_as_service_role();
select is((select count(*)::int from public.audit_log where action in ('membership.decline', 'profile.grade')
           and target_id in (tests.get_supabase_uid('unver1')::text, '10000000-0000-4000-a000-000000000005')), 2,
          'one decline row and one grade row (the idempotent call wrote none)');
select * from finish();
rollback;
```

**`supabase/tests/091-identity-gaps.sql`** (12): guest `check_committee_invite` → `42501`; `stranger` gets «Demo University» for `kom-demo-0001` and null for `KOM-ZZZZ-ZZZZ`; `aru` → `already_onboarded`; `teacher` → `42501` on `revoke_committee_invite('00000000-0000-4000-a000-000000000301')`; `admin` revokes it (`lives_ok`); `stranger` then gets null and `invite_invalid` from `complete_onboarding('committee', …, p_invite_code => 'KOM-DEMO-0001', p_accept_terms => true)`; `admin` creates a new invite (`set_config('t.code', public.create_committee_invite('Test University', 1, 7), true)`); `stranger` onboards with it and `p_staff_title => 'Секретарь приёмной комиссии'` → `committee_members.position` equals it and the invite's `used_count` is 1 (service role); a teacher onboarding at a new school without a school_admin (school inserted as service role) creates a `teacher.verification_requested` row for `admin`.

**`supabase/tests/092-identity-role-matrix.sql`** (≥ 24, one assertion per denied cell with student data, docs/03 §19.3 item 4): guest `42501` on `committee_invites`, `committee_members`, `coordinator_grants`, `audit_log`; `dana` reads 0 rows of each, updates 0 rows of `aru`'s profile with exactly this statement: `with u as (update public.profiles set interests = array['x'] where id = '10000000-0000-4000-a000-000000000005' returning 1) select is(count(*)::int, 0, 'dana updates 0 rows of aru''s profile') from u;` (a data-modifying `WITH` must be the top-level statement: never nest it inside `is((…))` or `results_eq`), gets `42501` writing her own `school_id`, `school_verified_at`, `onboarded_at`, `profile_private.deletion_requested_at`, `membership_declined_at`, `signup_campaign_id`, `email`, gets `23505` setting `pseudonym = 'star-9'` (aru's, case-insensitive) and `lives_ok` for her own `pseudonym` + `author_display_default`; `timur` sees exactly his 2 grants; `teacher` sees the school's 6 grants, 0 `audit_log` rows, may update own `subjects` and `display_name`; `teacher_pending` reads 0 other `profile_private` rows and 0 grants; `zavuch` reads > 0 `audit_log` rows of the school; `committee` reads 0 grants, 1 own `committee_members` row, 0 invites; `admin` reads 1 invite; **N7:** `select count(*) from information_schema.columns where table_schema in ('public', 'private') and column_name ilike '%password%'` = 0.

**`scripts/rls-smoke.ts`:** append a P2 block after the existing checks: guest `rpc('check_committee_invite')` → `42501`; `erasyl` `profiles.update({ grade: 8 })` → `42501`, then `rpc('submit_school_join_code', { p_join_code: 'BINOM1' })` → `true`; `dana` `rpc('set_student_grade', …)` and `rpc('record_guardian_consent', …)` → `42501`.

### 9.2 Unit tests (Vitest, `tests/unit/**`)

`safeNext` (`/home` ✓, `//evil.com`, `https://evil.com`, `/\evil.com`, `/auth/callback`, `null` → `/`; `/onboarding?role=teacher`, `/go/binom` kept) · `roleHome` (every role, not onboarded) · `inAppStatus` with the docs/04 §8.2 vectors (Instagram iOS/Android, Facebook, TikTok, Telegram Android `; wv)` → true; Safari iOS, Chrome iOS `CriOS`, Chrome Android, Samsung Internet, SFSafariViewController (Safari UA) → false) and `chromeIntentUrl` (format, `src=inapp` with and without an existing query, encoded fallback) · zod: email normalisation, OTP, password 8–72, names, grade 5–11, join code (upper-case, spaces dropped, no swaps: `binom1` → `BINOM1`), invite (`kom demo 0001`, `DEMO-0001`, `KOM-DEMO-0001` → `KOM-DEMO-0001`; no O→0), pseudonym (length, characters, banned word, equals first name), subjects, interests ≤ 5, the onboarding union · `firstUnanswered` for drafts before and after step 3 · `maskEmail('aruzhan@gmail.com')` → `a•••@gmail.com` · `suggestEmailDomain` · error mapping for every P2 key and the OTP wrong-vs-expired choice · `formatGrade` (`(9, 'ru')` → «9 класс», `(9, 'kk')` → «9-сынып», `(9, 'en')` → "Grade 9") · `parseAlmatyLocal('2026-12-20T18:00')` → `2026-12-20T13:00:00.000Z` · grant expiry defaults per scope · `pickHomePill` (grant beats unconfirmed; fallback) · `encodeLaunchCookie`/`decodeLaunchCookie` round trip and invalid input · the callback route with a mocked `createClient` whose `exchangeCodeForSession` returns `{ error: { code: 'pkce_code_verifier_not_found' } }`: `next=/go/binom` → `/go/binom?auth_error=other_browser`; `next=/home` → `/login?error=pkce_code_verifier_not_found`, which `authError()` maps to the other-browser copy (C13) · `clearOfflineCaches` (removes `qadam:*`, keeps `qadam-pref:*`, honours `keepPrefixes`).

### 9.3 End to end (Playwright)

- `tests/e2e/auth.setup.ts` (setup project): sign in through the `/login` password form as `aru`, `timur`, `dana`, `erasyl`, `teacher` (`g.serikovna`), `teacher_pending` (`new.teacher`), `zavuch`, `committee` (`admissions@demo-university.test`), `admin`; save `tests/e2e/.auth/<role>.json` (git-ignored).
- `tests/e2e/fixtures/users.ts`: with the secret key, `createConfirmedUser()`, `createStudent({ grade, verified, consent })`, `createTeacher({ status })`; every state-changing spec uses fresh users, so the specs run in every project and repeat cleanly. Run `pnpm db:reset` before the suite.
- Specs (select by `data-testid` or role + name only):
  1. `p2-01-portal-guest.spec.ts`: portal elements; segment changes the helper; language switch; `portal-guest` → `/explore` shows only showcase data; `/home` signed out → `/login?next=%2Fhome`.
  2. `p2-02-onboarding-student.spec.ts`: fresh confirmed user → password sign-in → `onb-step-1…6` → `onb-open-feed` → `/home` with `confirm-school-card`; then `zavuch` rotates the code in `school-new-code` (read `school-code-value`), the student enters it in `confirm-school-sheet` → toast; reload → card gone.
  3. `p2-03-teacher-verification.spec.ts`: fresh user → teacher onboarding with a deputy request → `teacher-pending`; another `/teacher/*` URL shows `no-access`; `zavuch` approves in `school-view-teachers`; teacher reload → inbox skeleton; `admin` declines the deputy request.
  4. `p2-04-committee-invite.spec.ts`: `admin` `admin-invite-create` → copy `admin-invite-code`; fresh user → `/signup?role=committee` → `signup-invite-code` → password sign-in → lilac institution notice → finish → `/committee`; `admin` revokes the code → a second fresh user gets the invalid-code error.
  5. `p2-05-school-students.spec.ts`: fresh unverified student appears in the queue; «Не наш ученик» removes it and the student sees the declined card; consent sheet for a fresh grade-10 student; «Изменить класс» to 8 hides that student's committee row.
  6. `p2-06-privacy-settings.spec.ts`: fresh grade-10 verified student without consent → toggle → consent notice → `settings-ask-consent` → repeat shows the already-asked text; `zavuch` records consent → student toggles on; `erasyl` sees `settings-grade` read-only and no committee row; signature + pseudonym save; `aru`'s pseudonym is refused.
  7. `p2-07-guards.spec.ts`: student on `/teacher` → `no-access` with the student tab bar; teacher on `/admin` → `no-access`; `teacher_pending` on `/teacher/school` → `no-access`; deletion request → sign in again → `deletion-pending` → `deletion-cancel`.
  8. `p2-08-email-code.spec.ts`: email-code sign-up on `/` reading the code from the local mail catcher API (URL from `pnpm exec supabase status`; skip with a clear message when unreachable); wrong code message.
  9. `p2-09-handoffs.spec.ts`: a fresh onboarded student opens `/home`; the secret-key fixture then finds today's (Asia/Almaty) `activity_days` row for that user and at least one `app_opened` row in `analytics_events` created since the spec started (rows carry `actor_key`, not the user id); `/me` shows `me-install` in the Mobile Safari project (iOS, not standalone).
- Test ids (kebab-case, docs/03 §3.9): on `/` the `AuthPanel` keeps P1's `portal-*` ids (`portal-role-student|teacher|committee`, `portal-helper`, `portal-have-code`, `portal-google`, `portal-email`, `portal-get-code`, `portal-password-toggle`, `portal-password`, `portal-sign-in`, `portal-forgot`, `portal-signup`, `portal-guest`), so P1's `portal.spec.ts` keeps passing (the panel takes the prefix as a prop); on `/login` and `/signup` the same controls use `auth-google`, `auth-email`, `auth-get-code`, `auth-code-field`, `auth-with-password`, `auth-password`, `auth-sign-in`, `auth-forgot`, `auth-signup-link`, `auth-notice`; then `inapp-sheet`, `me-install`, `signup-role-<role>`, `signup-invite-code`, `onb-step-<n>`, `onb-next`, `onb-skip`, `onb-first-name`, `onb-last-name`, `onb-consent`, `onb-school-<slug>`, `onb-school-code`, `onb-grade-<n>`, `onb-interest-<key>`, `onb-signature-<value>`, `onb-pseudonym`, `onb-visibility-<value>`, `onb-done`, `onb-open-feed`, `teacher-pending`, `teacher-rejected`, `teacher-reapply`, `school-view-<view>`, `school-student-row` + `data-id`, `school-student-confirm`, `school-student-not-ours`, `school-new-code`, `school-code-value`, `consent-sheet`, `consent-save`, `grant-sheet`, `grant-save`, `grant-row` + `data-id`, `admin-teacher-approve`, `admin-invite-create`, `admin-invite-code`, `admin-invite-revoke`, `admin-confirm-email`, `me-avatar`, `avatar-preset-<name>`, `settings-committee-toggle`, `settings-ask-consent`, `settings-grade`, `settings-delete`, `settings-sign-out`, `settings-sign-out-all`, `confirm-school-card`, `confirm-school-sheet`, `confirm-school-code`, `confirm-school-submit`, `no-access`, `deletion-pending`, `deletion-cancel`.

### 9.4 Manual QA script (390 × 844 first, then 768 and 1440; local stack unless stated)

Demo accounts (password = `SEED_PASSWORD`, which must equal line 4 of `supabase/seed.sql`; default placeholder `CHANGE-ME-local-only`; never reuse on a hosted project). Sign in at `http://localhost:3000/login` → «Войти с паролем».

| Account | State | Test with it |
|---|---|---|
| `admin@qadam.test` | admin | `/admin` queues, `/admin/schools`, `/admin/invites`, email confirmation |
| `zavuch@binom.test` | school_admin «Айдос Маратович», BINOM | `/teacher/school` (teachers, students, coordinators, consent, code) |
| `g.serikovna@binom.test` | verified teacher | verified `/teacher`; no access to `/teacher/school` |
| `new.teacher@binom.test` | pending teacher | pending screen; approval |
| `aru@binom.test` | grade 9, verified, consent, opted in, pseudonym «Star-9» | `/me`, privacy toggle off/on |
| `timur@binom.test` | grade 10, campaign + school coordinator | «Координатор» tag, «Сканер» row, Home pill |
| `dana@binom.test` | grade 11, verified, no consent | consent gate and request |
| `erasyl@binom.test` | grade 7, unverified | «Подтверди школу» (code `BINOM1` until rotated), no committee row |
| `s1`–`s4@binom.test` | grade 10, verified | consent request queue |
| `vol2`–`vol5@binom.test` | campaign coordinators | grants list |
| `admissions@demo-university.test` | committee, Demo University | committee shell; code `KOM-DEMO-0001` (4 uses left) for new sign-ups |
| `stranger@example.test` | signed up, not onboarded | `/onboarding` step 0 |

1. **Guest:** `/` in RU, KK, EN; KK letters render; segment helper lines; «Войти как посетитель» → `/explore` (no ids, no real names behind pseudonyms); `/me` → `/login?next=%2Fme`.
2. **New student, Google (the PR preview on qadam-staging after §9.6 step 1, on a real phone, Android Chrome and iPhone Safari):** Google → onboarding with names prefilled → finish → `/home` ≤ 60 s. Cancel on Google → «Вход отменён.». Start in Safari and finish in Chrome → «Вход начался в другом браузере…». Sign up with the email code using a Gmail address, sign out, then Google with the same Gmail → the same account (L6). Install the PWA on the iPhone and sign in inside it (record whether the OAuth round trip returns to the app, docs/03 §5.3).
3. **In-app browser:** open the preview link inside Instagram or Telegram (Android) → the sheet appears first; «Открыть в Chrome», «Скопировать ссылку», «Получить код на почту здесь» work; the email code works in place.
4. **New student, email code and password (local):** codes and links from the mail catcher; wrong code, expired link, resend countdown, «Забыли пароль?» → new password.
5. **Student onboarding variants:** grade 7 skips step 6 and shows the junior footnote; a wrong school code → the finish notice; close the app after step 2 → reopen → resumes at step 3; close after step 4 → Home shows «Закончи профиль».
6. **`erasyl`:** card and sheet: a wrong code, `BINOM1`, toast; 10 wrong attempts lock the field for an hour (use a fresh account).
7. **`dana`:** toggle → consent notice → request → repeat. **`zavuch`:** «Просят отметить согласие» shows dana → record «Бумажная форма школы» → dana toggles on → `zavuch` withdraws → dana's toggle is off.
8. **New teacher:** password sign-up → confirm → onboarding with «Гүлнара апай», subjects, «Завуч» → pending; other teacher tabs show the no-access reason; `/me/settings` works. **`zavuch`** rejects with a reason → the teacher sees it and reapplies; approve → inbox skeleton. **`admin`** declines or grants the deputy request; a promoted teacher sees «Школа» in the rail.
9. **`zavuch` students:** queue row with legal name, «Не наш ученик» → student's declined card; «Отозвать подтверждение» on a verified student ends their grants; «Изменить класс» 9 → 8 turns committee visibility off; «Новый код школы» shows once, the old code fails, members stay confirmed.
10. **`zavuch` coordinators:** grant `s2` campaign scope (default end = redeem end + 2 h) → `s2`'s `/me` tag and Home pill; revoke → gone on reload; a school-scope grant shows the helper about coupons.
11. **`admin`:** add a school (KK/EN names) → it appears in onboarding; rotate its code; create an invite (shown once), revoke it; revoke the Demo University member → `/committee` shows the closed screen on the next request; sign up a staff account whose email you do not open → «Почта не подтверждена» → «Подтвердить почту» → that account signs in.
12. **New committee member:** `/signup?role=committee` with `KOM-DEMO-0001` → Google or password → institution card → facts → rules → `/committee`; `/me` shows the institution and «Правила работы с данными».
13. **Account:** «Выйти на всех устройствах» on one browser signs out a second one; «Удалить аккаунт» → signed out → sign in → deletion screen → «Отменить удаление»; «Скачать мои данные» downloads JSON.
14. **Hosted (qadam-staging, after §9.6 step 1 and the owner's STOP step):** a staff confirmation email and a password reset arrive from the Gmail sender; record timings in `PROGRESS.md`.

### 9.5 Commands that must pass

`pnpm lint && pnpm typecheck && pnpm test && pnpm i18n:check && pnpm build` · `pnpm db:reset && pnpm db:test` (all files, including 090–092) · `pnpm db:advisors` (expected lints only) · `pnpm db:types` (committed) · `pnpm smoke:rls` · `pnpm test:e2e` (P2 specs green on Mobile Chrome, Mobile Safari and Desktop Chrome).

### 9.6 Release (AGENTS.md › Release)

Work on the branch `p2-auth-roles` and open one pull request. The preview and the hosted QA (§9.4 steps 2, 3, 14) need Δ2 on qadam-staging: without it `getViewer()`'s read of `profile_private.membership_declined_at` fails and every signed-in page errors. When §9.5 is green locally:
1. **Staging, after the owner's go (STOP 2):** `set -a; source .env.staging.local; set +a; pnpm exec supabase db push --remote=$SUPABASE_PROJECT_REF --dry-run`; show the owner the target ref and the pending files, which must be exactly `20261216000100_membership_consent.sql` and `20261216000200_identity_gaps.sql` (anything else pending → stop and ask); re-run with `--yes`; `set -a; source .env.staging.local; set +a; pnpm exec supabase migration list --remote=$SUPABASE_PROJECT_REF` (source the env file in the same command line every time) shows 17 applied (the 14 tested files, Δ1, Δ2, the gap file). No `--include-all`: nothing earlier-timestamped is pending. Then `pnpm exec supabase db advisors --remote=$SUPABASE_PROJECT_REF --level info` (expected lints only).
2. **Preview:** on the pull request's Vercel preview (it uses qadam-staging) at 390 × 844, run §9.4 steps 2, 3 and 14 and record the results in `PROGRESS.md`.
3. **Production, after the owner's go:** the owner applies STOP 1's hosted Auth checklist (§5.6) to qadam-prod; then the same commands with `.env.prod.local`. Never run `seed.sql`, test hooks or the e2e fixtures there.
4. Only then does the owner merge (merging deploys production code).

## 10. Definition of done

- [ ] **FLOW1 / D2:** the portal signs people in and up by role with Google, the email code and the password; «Зарегистрироваться» and «Войти как посетитель» work; every P2 screen exists in RU, KK and EN (P2-S1).
- [ ] **F1.1:** registration collects role and school (students also grade; teachers subjects and the deputy request; committee the invite) through one `complete_onboarding` call per role (P2-S7–S10).
- [ ] **ROLE1:** guest entry and the minimal `/explore`; app routes redirect to `/login?next=` (P2-S11).
- [ ] **ROLE2:** student sign-up and sign-in by Google, email code and password; onboarding in ≤ 6 one-question screens (P2-S2–S4, S8).
- [ ] **ROLE3:** teacher entry, pending / rejected / revoked states, approval by the school_admin or the admin (P2-S9, S20, S24).
- [ ] **ROLE4:** committee entry only with a valid invite; codes created, listed and revoked by the admin; seat revocation works (P2-S10, S25).
- [ ] **N5:** pseudonym default with editable pseudonym and signature in onboarding and settings (P2-S8, S15).
- [ ] **N7:** passwords only in Supabase Auth; pgTAP and log checks pass (P2-S4).
- [ ] **N9:** membership gate and join-code sheet, consent recorded only by school_admin/admin, committee opt-in from grade 9 with consent, grade staff-only, avatar presets only, «Не наш ученик», clean sign-out (P2-S6, S14–S18, S21, S22).
- [ ] ROLE5 grant model usable by school_admin and admin (P2-S23); F1.2 `/me` skeleton for every role (P2-S14); L6 same-email identities verified on a phone (P2-S2).
- [ ] P1 hand-offs: signed-in redirect on `/`; `portal.soon` deleted from ru/kk/en; `ActivityPing` mounted for onboarded viewers (after a local sign-in, today's Almaty `activity_days` row and an `app_opened` row in `analytics_events` exist; US-FND-07); the `pwa.install` row on `/me` (US-FND-01); `p2-09` green.
- [ ] Δ2 and the gap migration applied locally; `090`, `091`, `092` and every earlier pgTAP file green; advisors clean apart from expected lints; types regenerated; smoke test green.
- [ ] Release §9.6: Δ2 and the gap migration pushed to qadam-staging after the owner's go (`migration list` shows 17 applied), §9.4 steps 2, 3 and 14 passed on the PR preview, then pushed to qadam-prod after the owner's go, before the owner merges.
- [ ] Every acceptance criterion in §4 passes; unit and Playwright suites green on mobile and desktop projects; manual QA §9.4 done for each role.
- [ ] Lighthouse mobile accessibility ≥ 95 on `/`, `/login` and `/onboarding` (scores recorded in `PROGRESS.md`); DevTools › Application › Manifest still shows the app installable.
- [ ] Owner STOP step done on qadam-staging, then on qadam-prod before the merge (SMTP, templates, OTP and password settings), with the staff-email result recorded.
- [ ] `PROGRESS.md` updated: what was built; decisions (§5.7 C1–C15, plus `check_committee_invite` for the owner to confirm); known gaps (below); how to demo (the accounts table and §2); and the §11 hand-off copied (AGENTS.md › Progress log).
- [ ] Screenshots in `docs/screens/P2/` at 390 × 844 (portal, login code step, signup committee code, onboarding steps 1–6 and finish, teacher pending, hub students with the consent sheet, grant sheet, `/me` student, `/me/settings` privacy, no-access, in-app sheet with an emulated UA) and at 1440 (portal, onboarding, `/teacher/school`, `/admin`, `/admin/invites` code reveal).

Known gaps to record: a revoked committee member cannot join again with a new code (no RPC; new account or Stage 2); a pending teacher cannot change school; `/scan` arrives in P3; `consent.requested` and `membership.requested` batches, the deletion job and export file links arrive in P7.

## 11. Hand-off to P3

P3 (and P6, if run next) can rely on:
- `getViewer()` with `isStudentMember`, `isStaff`, `isSchoolAdmin`, `liveGrants`, `grade`, `membershipDeclined`; `requireViewer`, `requireOnboarded`, `hasRole`, `requireRole`, `roleHome`, `safeNext`; `staffGate(viewer)`, which **every new `/teacher/*` page must call**; `NoAccessScreen` for wrong-role and pending states.
- `ConfirmSchoolSheet` (export from `src/features/onboarding`): open it from every action that needs membership (join, propose, publish, apply) instead of building another; `submit_school_join_code` returns `false` for a wrong code.
- `pickHomePill` on `/home` with rules 1, 4 and 7; P3 adds rule 3 (and refines rule 1), P4 adds rules 5 and 6, P6 adds rule 2, each by extending its input; P3 keeps `ConfirmSchoolCard` and `FinishProfileCard`.
- `(app)/layout.tsx` mounts `ActivityPing` (the DAU behind P5's `stats()` tiles and P7's G3 metrics; never mount it again); `/me` carries the `pwa.install` row; the portal counter strip is P5's (desktop ≥ 1200, docs/02 §7.1); `StatTile` and `DataTable` exist in minimal form for P5 to extend (C14).
- Coordinator grants: the hub `GrantSheet` and `grant_coordinator` / `revoke_coordinator` actions; P3 adds the curator's «Назначить координатора» (initiative scope) after Δ3 and builds `/scan`, which `/me` («Сканер» row) and the Home pill already link to.
- Notification rows already written by P2 flows: `teacher.verification_requested`, `teacher.verified`, `teacher.status_changed`, `membership.verified`, `consent.recorded`, `coordinator.granted`, `role.changed`. P3 builds the bell and `/notifications` and writes their `notifications.*` copy (docs/01 §11.11 gives most bodies).
- `formatGrade`, `parseAlmatyLocal`, `clearOfflineCaches` (P3's `/me/qr` saves `qadam:qr:v1`, which sign-out already removes), the subjects and categories configs, error mapping and the P2 analytics events.
- For P6: `src/features/launch/inapp.ts` (`inAppStatus`, `chromeIntentUrl`), `encodeLaunchCookie` + `completePendingLaunchProfile()` already wired into `/auth/callback`, the `/go` error branch (`other_browser` for the four PKCE codes of C13, else `google`), `startGoogle`'s request-origin `redirectTo`, which `startLaunchGoogle` copies (C13), `qadam:go:*` kept by `/login`'s cleanup, and campaign-scope grants from the hub.
- Seed note for P3: `aru`'s `profiles.interests` holds Russian words, not the category keys of `src/config/categories.ts`; update the seed when Δ3's `matches_interests` starts relying on keys.
