# 01 · Product blueprint · Qadam

> The product decisions for the 7-day MVP of **Qadam** («Қадам», "step"): a mobile-first PWA where school students in Kazakhstan join volunteer actions in one tap, publish projects and research, form hackathon teams and collect **verified** certificates; teachers review and confirm; admissions committees browse verified portfolios. Pilot school: BINOM school (Astana). Launch partners: BINOM school and BI Group.
>
> **Reads with:** `docs/00-requirements.md` (requirement IDs) · `docs/02-design-system.md` (tokens, components, screen visuals, 3D art) · `docs/03-architecture.md` (stack, pinned versions, schema, RLS, RPCs) · `docs/04-launch-runbook.md` (launch-day operations) · `docs/05-traceability.md` (requirement → prompt → story → test).
>
> **Status:** decided. The seven build prompts cite this file by section (`docs/01 §6.6`), story ID (`US-VOL-03`) and journey ID (`J-05`).

## How to read this document

- **Sections** are numbered §1–§14. Sub-sections are §n.n.
- **Requirement IDs** (G3, F2.2, L4, N5 …) come from docs/00. `P2.1`–`P2.5` are **Stage-2 requirement IDs**. Build phases are written **P1–P7** (one prompt each); do not confuse "P2" (phase 2) with "P2.1" (a Stage-2 item).
- **IDs defined here:** personas `PER-n`, capability rows `CAP-xn` (§3.3), journeys `J-nn` (§5), user stories `US-<EPIC>-<nn>` (§6), notification rows `N-nn` (§10). IDs are stable: never renumber; a dropped story keeps its ID with the status "retired".
- **Priorities:** **Must** = the 7-day demo fails without it. **Should** = build if the phase has time; if not, hide its entry point (never ship a dead button) and list it under "Known gaps" in `PROGRESS.md`. **Stage-2** = no UI in the MVP; the architecture must not block it.
- **Canonical names** (roles, tables, enums, routes, RPCs) are in `code` and follow decisions (docs/03 publishes the full list). A name marked "(docs/03)" is not in the canonical list yet: if docs/03 spells it differently, docs/03 wins for the **name**, this document for the **behaviour**.
- **Copy:** RU is the source; KK is a draft that needs a native-speaker review (⚑ marks the strings I am least sure of); EN is complete. Students are addressed with «ты» / «сен»; teachers, committee members, admins and shared screens (portal, auth, showcase, verify) with «вы» / «сіз».
- **UNVERIFIED** marks a fact this document relies on that nobody has checked yet. Check it before building on it.
- **Time:** every date, deadline, reminder and quiet hour uses `Asia/Almaty` (UTC+05:00). "This week" = Monday–Sunday. "School year" = 1 September – 31 August.

---

## §1 Vision, problem and success metrics

### §1.1 Problem (G6)

Kazakhstan has no single digital platform for school volunteering and no central place where students publish research and build a **verified portfolio** (G6). The pilot addresses these concrete gaps (from the specification and the persona research, §2):

| Gap | Who feels it | What Qadam changes |
|---|---|---|
| Volunteer actions live in chats and paper lists; attendance and hours get lost; certificates are typed by hand | students, teachers | one feed, one-tap sign-up, attendance by QR or checklist, confirmation that issues hours and certificates automatically (F2.x, F4.1) |
| Research and projects sit in private drives; nobody records that a teacher reviewed them | students, teachers | a publication builder with files and a review status «На проверке → Проверено» (F3.1, F3.4) |
| Admissions committees get certificates they cannot check | committees | verified-only portfolios; every certificate carries a code and a QR (F1.3, F4.3) |
| Students cannot find teammates by skill for projects and hackathons | students | team calls with the roles needed and «Подать заявку в команду» (F3.2, F3.3) |
| Parents and other schools cannot see what the school does without exposing children | guests | a showcase of verified works and public actions, never people (ROLE1, N6) |

### §1.2 Vision and promise (G5)

**One school ecosystem** (G5): students find volunteer movements and sign up in one tap, publish research and projects, assemble hackathon teams; teachers and deputy principals («завучи») review work, organise initiatives and confirm achievements; admissions committees trust what they see.

Promise: «Каждый шаг — в портфолио.» · «Әр қадамың — портфолиоңда.» · "Every step counts." The product name lives in one config file (`src/config/brand.ts`), so a rename is one line.

| For | Qadam gives | Requirement IDs |
|---|---|---|
| Students | find an action and join in one tap; publish research with files; open a team call; get a verified certificate without asking for it | FLOW2, F2.2, F3.1, F3.2, F4.1 |
| Teachers and deputy principals | one inbox that says what to do next; review in one screen; "confirm the list" issues hours and certificates | FLOW3, F2.3, F3.4, F4.1 |
| Admissions committees | verified portfolios of students who opted in; filters; certificate codes; PDF and spreadsheet export | FLOW4, F1.3, F4.3, F5.4 |
| Guests (parents, other schools) | a showcase without registration and without any child's personal data | ROLE1, N6 |

### §1.3 Product principles (every phase follows them)

1. **Verified before visible.** A work reaches the public showcase only when its status is `reviewed` («Проверено»). Hours count only after a curator confirms the list. Certificates come only from confirmations, project defences, hackathon results or a teacher's award.
2. **Privacy by default for minors** (N5, N6, N9). Guests never see a child's personal data. The showcase lists works, never people. No student page is indexed. Committees see only students who opted in. Details in §8.
3. **One tap for the common thing.** Join, apply, confirm. A first personalised screen ≤ 60 s after «Продолжить с Google» (N3).
4. **Mobile first, installable, trilingual** (G1, N1, U1, N2). Every screen is designed at 390 × 844 first; RU, KK and EN at parity.
5. **Recognition from adults, not points.** No streaks, no leaderboards, no public likes (§9).
6. **Free tiers only** (G4). Every choice fits Supabase Free and Vercel Hobby: no per-student realtime channels (polling instead), uploads straight to Storage, server-rendered dates.
7. **One primary action per screen** in ink; the Fammy visual system (U2; docs/02).
8. **The school stays in charge.** Qadam supports the school's own safeguarding procedure; it does not replace it (§8.12).

### §1.4 MVP scope (7 days, D1–D7)

| Phase | Spec day | Delivers | Owns (docs/00) |
|---|---|---|---|
| P1 Foundation | Day 1 (D1) | scaffold, design system + UI kit, role shells, PWA, i18n, database v1 with RLS and seed, portal UI | G1, G4, U1, U2, U3, N1, N2, N3, N8, S1, S2, D1 |
| P2 Auth, roles, onboarding | Day 2 (D2) | Google, email code and password sign-in; role entries; onboarding; teacher verification; school membership; guardian consent; committee invites; guest mode; coordinator grants | ROLE1–ROLE4, FLOW1, F1.1, N5, N7, N9, D2 |
| P3 Volunteering | Day 3 (D3, part a) | initiatives incl. student proposals; feed and filters; one-tap join with waitlist; participant QR; attendance (list + scan); confirmation that writes hours and certificate rows in one transaction (§7.12); minimal certificate list; in-app notifications | F2.1–F2.3, FLOW2 (volunteer half), F1.2 |
| P4 Projects, research, teams | Day 3 (D3, part b) | work builder with uploads; statuses for the student; teams; hackathons; guest showcase | F3.1–F3.3, N4, FLOW2 (projects half), ROLE1 (showcase) |
| P5 Teacher, committee, search | Day 4 (D4) | teacher inbox and review; the inbox path to confirmation; defence certificate rows; certificate detail sheet; committee search, portfolio, shortlist, exports; global search; stats | F3.4, FLOW3, FLOW4, F1.3, F5.1, F5.3, F5.4 |
| P6 Launch module | Day 5 (D5) | campaign, presenter screen, simplified registration, one coupon per account, coupon card, scanner, exactly-once redemption, live stats, load test | L1–L6, ROLE5 (campaign scanner), D5 |
| P7 Certificates, Telegram, hardening | Days 6–7 (D6, D7) | certificate PDFs with seals, verify page, Telegram bot, notification preferences, engagement, RLS and e2e tests, accessibility, rehearsal | F4.1–F4.3, F5.2 (Telegram), F6.1–F6.3, G2, S4, S5, D6, D7 |

P6 depends only on P1 and P2. If the presentation date is close, run P6 third.

**Out of the MVP:** jury and ratings (P2.1), advanced analytics (P2.2), partner programmes beyond the partner table and seals (P2.3), AI formatting checks (P2.4), a native app (P2.5); also direct messages, photo avatars, web push, Telegram as a sign-in method, rotating coupon QR codes, self-serve onboarding of new schools (§13).

### §1.5 Success metrics (G3)

#### §1.5.1 North-star

**Weekly verified contributions per school (WVC)** = confirmed attendances + works that reached «Проверено» + hackathon final submissions, per ISO week (Monday–Sunday, Asia/Almaty). It counts only teacher-verified outcomes (G6; clicks cannot inflate it), it needs students **and** teachers to be active, and it is exactly G3's "regular publications of projects and volunteer actions". WVC is computed from database facts (confirmed `hours_ledger` rows, review decisions, hackathon submissions), not from analytics events.

#### §1.5.2 Definitions

| Metric | Definition | Source |
|---|---|---|
| Daily active user | signed-in user with ≥ 1 app open that day (one row per user per day) | `activity_days` (docs/03) |
| DAU / MAU | per school and role; G3 "daily active use" | `activity_days` |
| Engaged week | ≥ 1 core action in the week: join, submit, team application, review, attendance mark, confirmation, export | events §12 |
| Student activation | within 7 days of sign-up: onboarding complete **and** ≥ 1 of join, submit, team application. Launch sign-ups: within 14 days, reported separately as **coupon → active conversion** | events §12 |
| Teacher activation | within 7 days of verification: ≥ 1 initiative published or work reviewed | events §12 |
| Committee activation | within 7 days: ≥ 3 portfolios viewed and ≥ 1 export or shortlist | events §12 |
| Retention W1 / W4 | share of activated users with an engaged week 1 and 4 weeks after activation (students and teachers separately) | events §12 |
| Organic recognition (G3) | share of sign-ups with `source = organic` or `showcase` (not campaign); share cards created; certificate checks with `source = public_external` | events §12 |
| Regular publications (G3) | works reviewed per week; initiatives published per week | database |
| Teacher health | median review turnaround (submitted → decision); median confirmation lag (event end → list confirmed) | database |

#### §1.5.3 Pilot targets: first 30 days at BINOM (proposed; owner confirms, §14 Q4)

School size is **UNVERIFIED**, so targets are shares, not head counts: student activation ≥ 35 % · coupon → active ≥ 25 % · teachers verified ≥ 70 % of those invited, ≥ 50 % of them activated · WVC ≥ 50 by week 4 · median review turnaround ≤ 72 h · median confirmation lag ≤ 48 h · student DAU/MAU ≥ 15 %.

#### §1.5.4 Launch health (L1–L6, measured on the day)

Registrations during the presentation · coupons issued · coupons redeemed · repeats blocked · time to coupon (median ≤ 30 s; Google is the only sign-up path on `/go`) · scan → result on screen (p50 ≤ 0.6 s, p95 ≤ 1.5 s) · **double redemptions = 0**. These are the first numbers of F5.3 "basic statistics" and the opening G3 evidence for the tutor.

### §1.6 Glossary

| Term | RU in the UI | Meaning |
|---|---|---|
| Initiative | акция | a volunteer action (`initiatives`); format `offline` · `online` · `hybrid` |
| Curator | куратор | the teacher responsible for an initiative; only the curator or a school_admin confirms the participant list |
| Signup | запись | a student's place in an initiative (`initiative_signups`) |
| Waitlist | лист ожидания | first-in, first-out queue when an initiative is full |
| Work | работа | a project or a research (`works`, `work_type` = `project` · `research`); UI: «Проект» / «Ресерч» |
| Review | проверка | a teacher's decision on a work: «Проверено» (with a mark 1–5) or «Нужна доработка» (with a comment) |
| Team call | набор в команду | a team with open roles that accepts applications |
| Certificate | грамота (student lists) · сертификат (verify page, PDF title) | a verifiable record (`certificates`) with code `QDM-XXXX-XXXX` |
| Showcase | витрина | the public guest pages under `/explore` |
| Campaign | кампания (admin) · акция (students) | the launch module's coupon event (`campaigns`) |
| Coupon | купон | a one-time QR coupon for one buffet item (`coupons`) |
| Coordinator | волонтёр-координатор | a student with an active `coordinator_grants` row (ROLE5) |
| School membership | подтверждение школы | proof that a student really studies at the school (§8.5) |
| School code | код школы | the 6-character code a school_admin sets; students enter it to confirm membership |
| Participant QR | QR участника | a student's personal attendance QR (opaque, revocable token) |
| School pool | общая очередь | submitted works without a chosen supervisor; any verified teacher of the school may review them and the school_admins are notified (N-35). Assigning a reviewer is Stage 2 (`works.reviewer_id` is set only by `submit_work`) |

---

## §2 Personas

### §2.1 Shared context

BINOM school, Astana. Classes are Russian- or Kazakh-medium; most students are bilingual but read faster in their class language. Phones are mid-range Android plus some iPhones; Telegram and WhatsApp are the daily apps; school Wi-Fi is uneven (gym and assembly hall are weak spots) and the whole school shares one public IP. Lessons last 40–45 minutes with 5–10-minute breaks. All of this is persona research, not measured fact.

Persona IDs are `PER-n` so they never collide with build phases P1–P7.

### §2.2 Personas

**PER-1 · Аружан, 15, grade 9, Russian-medium (student)**
- Goals: collect volunteer hours and verified certificates for university applications; find causes she cares about (animals, ecology); show her research on microplastics in the Ishim.
- Fears: looking silly in public; her full name and school online; losing proof of hours; spam.
- Context: phone in a corridor during a 10-minute break, one hand, 1–3-minute sessions; Telegram open all day; evenings on a laptop to upload a PDF.
- Design implications: one-tap join (F2.2); a visible "verified" state; privacy defaults she never has to configure; Telegram instead of email.

**PER-2 · Ерасыл, 13, grade 7, Kazakh-medium (student)**
- Goals: join a robotics hackathon team with older students; get a certificate his parents can see.
- Fears: being rejected in front of others; Russian-only screens; older students ignoring him.
- Context: sometimes a shared family phone; Kazakh UI; reads every word of a role description before applying.
- Design implications: KK at parity (N2); private application decisions (no public "declined"); plain role descriptions; clean sign-out on shared phones; his works appear under a pseudonym in public (grade 7, §8.4).

**PER-3 · Гульнара Сериковна, 42, biology teacher and class curator (teacher)**
- Goals: run two eco actions a term without paper lists; review 20 research works before the school conference; issue certificates without Word templates.
- Fears: extra workload; tech failing in front of 60 students; responsibility for leaked children's data.
- Context: staff-room desktop in 5-minute windows, phone at the event, laptop on Sunday evening for reviews.
- Design implications: an inbox that says what to do next; review in one screen (file + mark + comment + decision); attendance one-handed by QR or checklist; "confirm list → certificates issued" as one action (FLOW3).

**PER-4 · Айдос Маратович, 50, deputy principal for educational work (`school_admin`)**
- Goals: numbers for monthly reports; approve teachers; confirm students; decide who the coordinators are; make sure nothing inappropriate is public.
- Fears: reputational damage from a public post; a data incident with minors; teachers abandoning the platform after a month.
- Context: office desktop, weekly; phone notifications for urgent approvals.
- Design implications: a «Школа» hub with queues (teachers, students, reports) and the school's totals (F5.3); participant lists in XLSX (F5.4); audit visibility. Statistics for a chosen period and their XLSX report are Stage 2 (P2.2).

**PER-5 · Динара, 31, admissions officer at a Kazakhstani university (`committee`)**
- Goals: shortlist applicants with real, verified extracurriculars; check a certificate in seconds; export to the university's spreadsheet.
- Fears: fake certificates; unverified fluff; legal trouble from handling minors' data.
- Context: office desktop, two monitors, Excel; intense 30–60-minute sessions in admissions season.
- Design implications: filters by direction, skills, research topics, confirmed achievements (F1.3); verified-only content; code verification (F4.3); PDF and XLSX export (F5.4) with a watermark; a plain statement of what she can and cannot see.

**PER-6 · Тимур, 16, grade 10, student council (coordinator, ROLE5)**
- Goals: keep the launch buffet line moving (about 300 coupons in 40 minutes); mark attendance at the Saturday clean-up.
- Fears: arguments with friends over "used" coupons; a slow camera; a dead battery.
- Context: standing, one hand, noisy hall, bright light, 5–10 seconds per person.
- Design implications: full-screen results readable at arm's length (L4, L5); automatic return to the camera; scanner one tap from Home; an honest offline pause.

**PER-7 · Guests (ROLE1): Сауле, 44, a parent; a teacher from another Astana school**
- Goals: the parent checks what the school does and the action her son joined; the visiting teacher borrows ideas.
- Fears: the parent would be alarmed to see other children's personal data.
- Context: a link from the class WhatsApp chat, phone, one visit.
- Design implications: showcase without registration; works and actions only; a quiet «Войти» path; `noindex` (N6).

**PER-8 · The platform admin (the project owner, `admin`)**
- Goals: set up the school, partners and invite codes; run the launch from the stage; show the tutor real numbers.
- Fears: the launch failing in front of the whole school; free-tier limits hit on the day.
- Context: laptop on the projector plus a phone; desktop-first tools.
- Design implications: test mode, a probe coupon and a reset (L4, D7); live counters that never hide the QR; a go/no-go checklist (docs/04).

### §2.3 Persona × requirement focus

| Persona | Most important IDs |
|---|---|
| PER-1 Аружан | F1.2, F2.1, F2.2, F3.1, F4.1, N5, N6 |
| PER-2 Ерасыл | N2, F3.2, F3.3, N5, N9 |
| PER-3 Гульнара | FLOW3, F2.3, F3.4, F4.1, F5.2 |
| PER-4 Айдос | ROLE3, ROLE5, F5.3, F5.4, N8, N9 |
| PER-5 Динара | ROLE4, FLOW4, F1.3, F4.3, F5.4 |
| PER-6 Тимур | ROLE5, L3, L4, L5 |
| PER-7 Guests | ROLE1, N6, FLOW1 |
| PER-8 Admin | L1–L6, F4.2, D7, G3 |

---
## §3 Roles and permissions

### §3.1 Role model

The database enum `app_role` has five values: `student`, `teacher`, `school_admin`, `committee`, `admin`. A guest is an anonymous visitor (no row). The volunteer-coordinator is a **grant on a student**, never a role.

| Role (spec name) | How a person gets it | Verified by | Home | Requirement IDs |
|---|---|---|---|---|
| Guest «Гость (посетитель)» | no account: «Войти как посетитель» on the portal or any public link | — | `/explore` | ROLE1 |
| Student «Ученик» | sign-up (Google, email code or email + password) with segment «Ученик», then onboarding | school membership: school code, the school's campaign link, a school email domain, or staff confirmation (§8.5) | `/home` | ROLE2, F1.1 |
| Volunteer-coordinator «Волонтёр-координатор» | a `coordinator_grants` row on a student account: scope `school`, `initiative` or `campaign`, with an end time | granted by the curator teacher (initiative scope), a school_admin (school, initiative, campaign scope) or the admin | `/home` with «Открыть сканер» | ROLE5, L3 |
| Teacher «Учитель» | sign-up with segment «Учитель», onboarding with the school | status `pending` → approved by a school_admin of that school (or the admin while the school has none) | `/teacher` | ROLE3 |
| Deputy principal «Завуч» (`school_admin`) | a verified teacher promoted by the admin; the admin seeds the first one per school | admin | `/teacher` + «Школа» | ROLE3 |
| Admissions committee «Приёмная комиссия» | sign-up with segment «Комиссия» and an invite code `KOM-XXXX-XXXX` from the admin (institution attached) | the invite code | `/committee` | ROLE4 |
| Platform admin | seeded only, never through onboarding | — | `/admin` | — |

Rules:
1. The role chosen at sign-up is a **request**. The server sets `app_role`; a client claim is never trusted.
2. One person has exactly one `app_role`. A coordinator stays a student. A school_admin is a superset of a teacher: no mode switch.
3. Signing in under another segment changes nothing: the user lands in the home of their real role.
4. Roles, statuses and grants are read fresh on every request, so an approval or a revocation applies on the next request (no stale token claims).

### §3.2 Account states

| State | Who | Can | Cannot | Leaves the state when |
|---|---|---|---|---|
| Onboarding incomplete | any new account | finish onboarding; showcase | any app route (redirect to `/onboarding`) | required steps are saved |
| Student, school not confirmed | a student who skipped the school code | showcase; public initiatives; own profile and settings; Telegram link | join initiatives, create works, apply to teams, see schoolmates, be found by committees | a valid school code, or a teacher or school_admin confirms |
| Teacher pending | a teacher after onboarding | showcase; own profile; Telegram link | every teacher tool (pending screen instead) | a school_admin approves; rejected → reason + reapply (max 3 a day) |
| Teacher revoked | a former teacher | showcase; own profile | teacher tools | a school_admin restores |
| Committee without a seat | a committee sign-up without a valid code, or a revoked member | showcase | committee tools | a valid code |
| Grant expired | a student whose coordinator grant ended | everything a student can | `/scan` (no-permission) | a new grant |
| Deletion requested | anyone who asked to delete the account | sign in and «Отменить удаление» within 7 days | everything else (signed out) | 7 days pass (deleted) or cancel |

### §3.3 Permission matrix

Columns: **Guest** · **Student** (school confirmed) · **Coord** = what an active grant **adds** to a student («=» same as student) · **Teacher** (verified) · **School admin** · **Committee** · **Admin**.
Legend: ✓ allowed · `own` own rows · `school` rows of the caller's school · `curator` the caller curates that initiative · `scope` inside the grant's scope and before its end time · `opt-in` students with `committee_visible = true`, verified items only · — not allowed.
An unconfirmed student, a pending teacher and a seatless committee account have guest rights plus their own profile (§3.2).

#### A · Account, profile, privacy

| ID | Capability | Guest | Student | Coord | Teacher | School admin | Committee | Admin | Note |
|---|---|---|---|---|---|---|---|---|---|
| CAP-A1 | Browse portal, showcase, public work and initiative pages, verify page | ✓ | ✓ | = | ✓ | ✓ | ✓ | ✓ | guests read only masked public RPCs |
| CAP-A2 | Create an account and request a role | ✓ | — | — | — | — | — | — | teacher → pending; committee only with a valid invite |
| CAP-A3 | Confirm own school membership (school code) | — | own | = | — | — | — | — | 10 attempts an hour lock the field |
| CAP-A4 | Edit own profile: avatar preset, pseudonym, interests, skills, locale, legal name | — | own | = | own | own | own | own | role, school, grade (after onboarding; docs/03 R26), status and grant fields are server-only; display name is derived |
| CAP-A5 | See a schoolmate's card (display name, grade, avatar, skills) | — | school | = | school | school | opt-in | ✓ | students see cards only where a screen shows them (teams, applicants, authors who signed with their name) |
| CAP-A6 | See a student's legal full name | — | own | = | school | school | opt-in, audited | ✓ | |
| CAP-A7 | See a student's email and phone | — | own | = | — | — | — | ✓ | no MVP screen shows contacts to staff (§8.3) |
| CAP-A8 | Change own privacy: default signature, committee visibility | — | own | = | — | — | — | — | committee visibility from grade 9, consent gate §8.6; every change audited |
| CAP-A9 | Link / unlink Telegram | — | own | = | own | own | own | own | link rows are written only by the bot webhook |
| CAP-A10 | Delete own account | — | own | = | own | own | own | — | 7-day undo (§7.14) |
| CAP-A11 | Approve, reject, revoke teachers | — | — | — | — | school | — | ✓ | audited |
| CAP-A12 | Confirm or revoke a student's school membership | — | — | — | school | school | — | ✓ | audited; revoking also revokes coordinator grants |
| CAP-A13 | Record or withdraw guardian consent (incl. guardian name and contact) | — | — | — | — | school | — | ✓ | withdrawal turns committee visibility off |
| CAP-A14 | Grant / revoke coordinator status | — | — | — | curator (initiative scope) | school (school, initiative, campaign scope) | — | ✓ | end time required |
| CAP-A15 | Promote a teacher to school_admin or demote | — | — | — | — | — | — | ✓ | |
| CAP-A16 | Create and revoke committee invite codes; revoke committee members | — | — | — | — | — | — | ✓ | institution attached |
| CAP-A17 | Create and edit schools; rotate the school code | — | — | — | — | rotate own school's code | — | ✓ | |

#### B · Volunteering (F2.x)

| ID | Capability | Guest | Student | Coord | Teacher | School admin | Committee | Admin | Note |
|---|---|---|---|---|---|---|---|---|---|
| CAP-B1 | Browse initiatives | public (via `/explore`) | school + public | = | school | school | public (via `/explore`) | ✓ | `published` and `completed` only |
| CAP-B2 | Join in one tap; cancel own signup; leave the waitlist | — | own | = | — | — | — | — | atomic RPC; clients never insert signups directly |
| CAP-B3 | Propose an initiative | — | ✓ (max 2 pending) | = | — | — | — | — | always `pending_approval` |
| CAP-B4 | Publish an initiative directly | — | — | — | school | school | — | ✓ | |
| CAP-B5 | Approve or return a student proposal | — | — | — | school | school | — | ✓ | the approver becomes curator |
| CAP-B6 | Edit or cancel an initiative | — | own proposal while pending | = | curator | school | — | ✓ | after publishing, date, time and place only by curator or school_admin |
| CAP-B7 | See the participant list with names | — | count only | scope | curator | school | — | ✓ | |
| CAP-B8 | Mark attendance by hand | — | — | scope | curator | school | — | ✓ | never oneself |
| CAP-B9 | Mark attendance by scanning a participant QR | — | — | scope | curator | school | — | ✓ | token resolved on the server |
| CAP-B10 | Add a walk-in participant | — | — | scope, only while places remain | curator | school | — | ✓ | the database never allows more signups than `capacity`: when full, the curator or a school_admin raises the capacity first (sheet «Добавить место и отметить», §7.4) |
| CAP-B11 | Adjust hours per participant (reason required) | — | — | — | curator, before confirming | school, also ≤ 7 days after | — | ✓ | audited |
| CAP-B12 | Confirm the list → hours and certificates (from P3) | — | — | — | curator | school | — | ✓ | one transaction (`confirm_attendance`, §7.12) |
| CAP-B13 | Show own participant QR | — | own | = | — | — | — | — | revocable token |
| CAP-B14 | See volunteer hours | — | own | = | own initiatives | school | opt-in, confirmed only | ✓ | |

#### C · Works, teams, hackathons (F3.x)

| ID | Capability | Guest | Student | Coord | Teacher | School admin | Committee | Admin | Note |
|---|---|---|---|---|---|---|---|---|---|
| CAP-C1 | Create and edit own draft; upload files | — | own | = | — | — | — | — | editable only in `draft` and `needs_revision` |
| CAP-C2 | Submit, resubmit, withdraw from review | — | own or team | = | — | — | — | — | |
| CAP-C3 | Set signature and visibility per work | — | own | = | — | hide only (moderation) | — | hide only (moderation) | `public` takes effect only when `reviewed`; `set_work_visibility` accepts the author and team only, so staff cannot lower a work to `school` (Stage 2) |
| CAP-C4 | View works | reviewed + public | own, team; school works that are reviewed (school or public) | = | school, submitted and later (never drafts) | school | opt-in, reviewed, school or public | ✓ | authors masked for schoolmates and guests |
| CAP-C5 | Download a work's files | as C4 | as C4 | = | as C4 | as C4 | as C4 | ✓ | short-lived signed URLs |
| CAP-C6 | Review: decision, mark 1–5, comment | — | — | — | school | school | — | ✓ | first decision wins |
| CAP-C7 | Record a project defence | — | — | — | school | school | — | ✓ | sets `defended_at` |
| CAP-C8 | Reopen a reviewed work («Вернуть на доработку») | — | — | — | school | school | — | ✓ | |
| CAP-C9 | Open a team call | — | own work (not anonymous) or own hackathon team | = | — | — | — | — | |
| CAP-C10 | Apply to a team role | — | ✓ (same school, ≤ 5 pending, 1 per team) | = | — | — | — | — | |
| CAP-C11 | Accept or decline applications | — | team lead | = | — | — | — | — | an application is visible to lead and applicant only |
| CAP-C12 | Announce and manage a hackathon | — | — | — | school | school | — | ✓ | |
| CAP-C13 | Register a team for a hackathon | — | team lead | = | — | — | — | — | size min–max checked |
| CAP-C14 | Upload final materials | — | team members; the lead submits | = | — | — | — | — | locked at the deadline |
| CAP-C15 | Set hackathon results and finish | — | — | — | organiser | school | — | ✓ | jury and ratings are Stage 2 (P2.1) |

#### D · Certificates (F4.x)

| ID | Capability | Guest | Student | Coord | Teacher | School admin | Committee | Admin | Note |
|---|---|---|---|---|---|---|---|---|---|
| CAP-D1 | View own certificates; download the PDF | — | own | = | — | — | — | — | |
| CAP-D2 | See a student's certificates | — | own | = | school | school | opt-in, issued only | ✓ | |
| CAP-D3 | Issue an `award` certificate | — | — | — | school | school | — | ✓ | |
| CAP-D4 | Issue a yearly `volunteer_hours` summary certificate | — | — | — | — | — | — | — | Stage 2. Confirmations issue per-event `volunteer_hours` certificates (§7.12); the yearly total is in the portfolio PDF (US-SRCH-04) |
| CAP-D5 | Revoke a certificate (reason) / reinstate | — | — | — | revoke own issues | school | — | ✓ | audited |
| CAP-D6 | Verify by code | ✓ | ✓ | = | ✓ | ✓ | ✓ | ✓ | minimal fields; no rate limit: security rests on 40-bit codes (docs/03 §18.7) |
| CAP-D7 | Manage partners and seals | — | — | — | — | — | — | ✓ | |

#### E · Committee, search, export, stats (F1.3, F5.x)

| ID | Capability | Guest | Student | Coord | Teacher | School admin | Committee | Admin | Note |
|---|---|---|---|---|---|---|---|---|---|
| CAP-E1 | Search and filter students | — | — | — | — | — | opt-in | ✓ | committee set = `committee_visible` and ≥ 1 verified item; `committee_search` serves committees and the admin only. In the MVP staff see students in their own lists: school_admins in `/teacher/school?view=students`, teachers in their participant lists and review queue |
| CAP-E2 | Open a verified portfolio | — | own + committee preview | = | — | — | opt-in, audited | ✓ | no staff portfolio page in the MVP (`committee_student_detail` is committee and admin only) |
| CAP-E3 | Shortlist students with a private note | — | — | — | — | — | own | — | |
| CAP-E4 | Export a portfolio PDF | — | own | = | — | — | opt-in, watermarked, audited | ✓ | `/api/export/students/[id]` is committee and admin only |
| CAP-E5 | Export CSV / XLSX | — | — | — | own initiatives' participant lists | participant lists of the school's initiatives | own shortlist | ✓ | no contacts in any export; a school statistics export is Stage 2 (P2.2) |
| CAP-E6 | Global search | inside `/explore`, public items | school items, no people | = | school items and people | school items and people | opt-in people | ✓ | results never exceed what the caller may read |
| CAP-E7 | Basic statistics | portal counters (each ≥ 10) | own | = | own initiatives | school | — | all schools | |

#### L · Launch module (L1–L6)

| ID | Capability | Guest | Student | Coord | Teacher | School admin | Committee | Admin | Note |
|---|---|---|---|---|---|---|---|---|---|
| CAP-L1 | Create and configure a campaign; switch test/live; reset test data | — | — | — | — | — | — | ✓ | |
| CAP-L2 | Run a campaign: presenter screen, start, pause and resume issuing, stop, coordinators, probe coupon, journal export | — | — | — | — | own school | — | ✓ | |
| CAP-L3 | Register through `/go/[slug]` and get a coupon | ✓ (becomes a student) | own | = | — | — | — | — | one per account; confirmed accounts only |
| CAP-L4 | View own coupon | — | own | = | — | — | — | — | |
| CAP-L5 | Scan and redeem coupons | — | — | campaign scope, never own coupon | — | — (grants go to students only) | — | ✓ (testing) | exactly once; every attempt logged. A school_admin runs and watches the campaign (CAP-L2, CAP-L7) but never scans |
| CAP-L6 | Void or reinstate a coupon (reason) | — | — | — | — | void only, own school | — | ✓ | audited; voiding returns the stock |
| CAP-L7 | Live dashboard and scan journal | — | — | own shift + team counts | — | own school | — | ✓ | |

#### M · Moderation, notifications, audit

| ID | Capability | Guest | Student | Coord | Teacher | School admin | Committee | Admin | Note |
|---|---|---|---|---|---|---|---|---|---|
| CAP-M1 | Report content | — | ✓ | = | ✓ | ✓ | ✓ | ✓ | the reported person never sees the reporter |
| CAP-M2 | Resolve reports: hide or keep | — | — | — | — | school | — | ✓ | deleting content: admin only |
| CAP-M3 | Receive notifications (in-app + Telegram) | — | own | = | own | own | own | own | written only by server code |
| CAP-M4 | Read the audit log | — | own entries ("who viewed me") | = | — | school | — | ✓ | append-only |

### §3.4 Enforcement rules (docs/03 and every prompt)

1. Every cell of §3.3 is enforced in the database: RLS on every table plus actor checks inside RPCs (N8). UI guards are a convenience. US-QA-01 asserts each denied cell that involves student data.
2. Clients never write status columns. Every transition (join, cancel, submit, review, confirm, redeem, approve, grant) is an RPC that checks the actor and the allowed transition.
3. Guests and schoolmates never read base tables that hold authors or people. They read masked RPCs that return an author label, never an author ID or personal data.
4. Personal data lives in `profile_private`. The pseudonym lives there too, so a schoolmate who can read `profiles` cannot link a pseudonym to a person. docs/03 may let verified staff read `profile_private` for school operations; no MVP screen shows a student's email or phone to staff.
5. Committee portfolio opens and exports are written to `audit_log`; the student sees institution and date.
6. Files sit in private buckets; downloads use short-lived signed URLs issued after the same check that guards the work.
7. A coordinator grant is checked (scope + end time) on every scan; campaign coupons need a `campaign`-scope grant; `school`-scope grants cover the school's initiatives only.

---
## §4 Information architecture

Canonical routes, no locale prefix (the locale comes from a cookie, then the profile, then `Accept-Language`). The four routes added by the research ruling are marked (+): `/volunteer/new`, `/search`, `/verify`, `/admin/campaigns`. `/me`, `/me/settings` and `/notifications` exist for every signed-in role, with role-aware content.

### §4.1 Sitemaps per role

```text
PUBLIC (no tab bar; public top bar: logo · language · «Войти»)
/                          Portal: role segment + auth panel                     FLOW1
├─ /explore                Showcase: works, initiatives, hackathons (sheet)      ROLE1
│  ├─ /explore/works/[id]          public work (reviewed + public)
│  └─ /explore/initiatives/[id]    public initiative (no participant names)
├─ /verify (+)             code entry → /verify/[code] result                     F4.3
├─ /go/[slug]              launch landing: profile form + Google sign-up          L1
├─ /coupon/[token]         what a phone camera opens for a coupon QR              L4, L5
├─ /login · /signup · /auth/callback · /auth/confirm                              F1.1
└─ /privacy · /terms · /offline

STUDENT (tabs: Главная · Волонтёрство · Проекты · Профиль)
/onboarding                focused, one question per screen                       F1.1
/home                      tab 1                                                  FLOW2
/volunteer                 tab 2: feed + filters                                  F2.1
├─ /volunteer/[id]         initiative: join · waitlist · cancel · my QR           F2.2
└─ /volunteer/new (+)      propose an initiative                                  F2.1
/projects                  tab 3: Работы · Команды · Хакатоны                     FLOW2
├─ /projects/new           builder (focused)                                      F3.1
├─ /projects/[id]          work page                                              F3.4
│  └─ /projects/[id]/edit
├─ /teams/[id]             team call: roles, members, «Подать заявку в команду»    F3.2
└─ /hackathons             (lights tab 3)
   └─ /hackathons/[id]     announcement, team registration, final materials       F3.3
/me                        tab 4: portfolio                                       F1.2
├─ /me/qr                  participant QR (focused, offline)                      F2.3, F6.3
├─ /me/coupon              buffet coupon (focused, offline)                       L2
├─ /me/certificates        certificates                                           F4.1
└─ /me/settings            language, privacy, notifications, Telegram, account
/notifications · /search (+) · /scan (coordinators only)

TEACHER and SCHOOL_ADMIN (tabs: Входящие · События · Проверка · Профиль)
/onboarding                → pending screen until approved                         ROLE3
/teacher                   tab 1: inbox                                           FLOW3
/teacher/initiatives       tab 2: my actions · proposals to approve · past        F2.1
├─ /teacher/initiatives/new
└─ /teacher/initiatives/[id]    participants · waitlist · attendance · confirm    F2.3
/teacher/hackathons        (lights tab 2) list + builder                          F3.3
/teacher/reviews           tab 3: queue                                           F3.4
└─ /teacher/reviews/[workId]    review screen
/teacher/school            school_admin only: Учителя · Ученики · Координаторы · Жалобы · Статистика
/hackathons/[id]           shared detail; organiser panel for the school's staff
/me · /me/settings · /notifications · /search

COMMITTEE (tabs: Поиск · Шортлист · Проверить · Профиль)
/onboarding                invite code → name → «Что вы увидите» → rules          ROLE4
/committee                 tab 1: search + filters                                F1.3
└─ /committee/students/[id]     verified portfolio + export                       FLOW4
/committee/shortlist       tab 2                                                  F5.4
/verify (+)                tab 3 (inside the committee shell)                     F4.3
/me · /me/settings · /notifications · /search

ADMIN (desktop-first; tabs: Обзор · Школы · Кампании · Профиль)
/admin                     overview
/admin/schools             schools, first school_admin
/admin/invites             committee invite codes
/admin/partners            partners and seals                                     F4.2
/admin/campaigns (+)       campaign list (school_admins see their school's)       L1
└─ /admin/campaigns/[slug]          setup, coordinators, live stats
   └─ /admin/campaigns/[slug]/screen   presenter QR + live counters               L1

API: /api/telegram/webhook · /api/certificates/[code]/pdf · /api/export/...
```

### §4.2 Route catalogue

"Primary" is the one ink action (docs/02); "—" means a list screen whose actions live on rows. Phase = the prompt that first builds the route; later phases that extend it are listed after a slash.

#### Public routes

| Route | Who | Purpose and key content | Primary | Key states | IDs | Phase |
|---|---|---|---|---|---|---|
| `/` | everyone; signed-in → role home | violet hero with logo and language switcher; headline «Каждый шаг — в портфолио.»; lead; role segment «Ученик · Учитель · Комиссия» with helper line; auth panel (§4.10); soft «Зарегистрироваться»; ghost «Войти как посетитель»; counter strip when every number ≥ 10 (P5 only; desktop ≥ 1200 px, in the violet panel's quiet zone, docs/02 §7.1; US-SRCH-05); footer «Конфиденциальность · Условия» | «Продолжить с Google» (in a blocking in-app browser: «Получить код на почту») | wrong password; unconfirmed email; rate-limited; Google cancelled; offline (form disabled) | FLOW1, F1.1, N2, N3 | P1 / P2, P5 |
| `/login` | signed-out | the auth panel without the hero; a reason line when deep-linked («Войдите, чтобы открыть заявку»); keeps `next` | as portal | as portal; expired session | F1.1 | P2 |
| `/signup` | signed-out | `?role=student\|teacher\|committee`; role chips; committee: invite code first (format check only, kept on the device); the lilac card «Приёмная комиссия: {вуз}» appears at onboarding step 1 after sign-in (`check_committee_invite`; no guest RPC); auth panel with «Создать пароль» path | «Продолжить с Google» | invalid code; «Проверьте почту» | F1.1, N7, ROLE3, ROLE4 | P2 |
| `/auth/callback` | — | OAuth exchange → route by role (§4.9) | — | cancelled; «Вход начался в другом браузере» | F1.1 | P2 |
| `/auth/confirm` | — | email confirmation link → route by role | — | expired → «Ссылка устарела» + «Отправить новую» | F1.1 | P2 |
| `/explore` | everyone | «Витрина школы»; chips Все · Проекты · Ресерчи · Волонтёрство · Хакатоны; search; work cards (cover or 3D tile, title, type, subject, author label, «Проверено»); initiative cards (date, format, places left); hackathon cards open a sheet; violet band «Хочешь так же?» after 6 cards | — (band: white pill «Зарегистрироваться») | empty «Скоро здесь появятся работы.» | ROLE1, N5, N6, F5.1 | P4 |
| `/explore/works/[id]` | everyone | title, type, subject, tags, author label, school, «Проверено · {дата}», description, cover, files, links; never marks, comments or a profile link | «Открыть работу» (main file) | not public, not reviewed or hidden → 404 «Работа недоступна» | ROLE1, N5, N6 | P4 |
| `/explore/initiatives/[id]` | everyone | title, organiser, date and time, place, format, places left, hours, what to bring; no participant names | «Записаться» → `/signup?role=student&src=showcase&next=/volunteer/[id]` | cancelled banner; past «Акция прошла» | F2.1, ROLE1 | P4 |
| `/verify` | everyone | code field `QDM-XXXX-XXXX`; «Как это работает»; in the committee shell the last 10 checks (device only) | «Проверить» | invalid format inline | F4.3 | P7 |
| `/verify/[code]` | everyone | fact card: valid, revoked or not found; kind, title, holder «Имя Ф.», issuer, date, seals | «Проверить другой» | valid; revoked; not found | F4.2, F4.3 | P7 |
| `/go/[slug]` | everyone | launch landing with the profile form (first name, last name, grade, consent) and one Google button; no email path (J-13; docs/03 §5.15) | «Продолжить с Google» | not started; closed; sold out; not found; test ribbon; in-app browser sheet (open in browser, copy link) | L1, L2, L6 | P6 |
| `/coupon/[token]` | everyone | info card for a scanned coupon URL; a coordinator of the campaign sees status and «Погасить» | coordinator: «Погасить» | a GET never redeems; owner → `/me/coupon` | L4, L5 | P6 |
| `/privacy`, `/terms` | everyone | plain text incl. the table «Кто что видит» (§8.3); the only indexable pages besides `/` | — | — | N6, N9 | P1 (draft text; owner signs off) |
| `/offline` | everyone | cloud art, «Нет сети», «Страница обновится, когда сеть вернётся.»; links to the saved QR and coupon when they exist | soft «Повторить» | — | U1 | P1 / P3, P6 |

#### Student routes

| Route | Purpose and key content | Primary | Key states | IDs | Phase |
|---|---|---|---|---|---|
| `/onboarding` | one question per screen (J-01) | «Далее» | resumes at the first unanswered step | F1.1, N3, N5 | P2 |
| `/home` | hero with greeting «Привет, {имя}»; context pill; hours card (school year, confirmed and pending); «Скоро» (next 3 signups); «Для тебя» (initiatives by interests); «Ищут в команду» (2 calls by skills); latest status card; «Подтверди школу» card while membership is unconfirmed; «Закончи профиль» after a launch sign-up | context pill (§4.2.1) | new user: hours 0 + «Первая акция — и здесь появятся часы» | FLOW2, F1.2, F2.1 | P1 shell / P3–P7 |
| `/volunteer` | «Волонтёрство»; chips Все · Эта неделя · Офлайн · Онлайн · Есть места; filter sheet (dates, format, free places, organiser, categories); segmented Все · Мои; cards with «Записаться»; «+ Предложить» | — | empty; Мои-empty; filtered-empty; the feed ends with «Это всё на сегодня» | F2.1, F2.2 | P3 |
| `/volunteer/[id]` | details and the join state machine (§7.2) | by state: «Записаться» · «В лист ожидания» · «Мой QR» (event day) · «Открыть грамоту» | cancelled; past; grade-limited; school unconfirmed | F2.2, F2.3, F4.1 | P3 |
| `/volunteer/new` | proposal form (J-14) | «Отправить учителю» | pending card; returned → reason + «Исправить и отправить снова» | F2.1 | P3 |
| `/projects` | «Проекты и ресерчи»; inline ink «Новая работа»; segmented Работы · Команды · Хакатоны; chips Все · Проекты · Ресерчи · Мои | «Новая работа» | empties per segment | FLOW2, F3.1–F3.3 | P4 |
| `/projects/new` | builder: one scrolling form, autosave | «Отправить на проверку» | validation; upload errors | F3.1, N4, N5 | P4 |
| `/projects/[id]` | owner: status tag, timeline, lilac feedback card, files, links, team; others: author label and files, no marks | by status (§7.6) | hidden by moderation (owner sees the reason); 404 for others when not visible | F3.1–F3.4, N5 | P4 |
| `/projects/[id]/edit` | builder for `draft` and `needs_revision` | «Сохранить» | `reviewed` → «Попроси учителя вернуть работу на доработку» | F3.4 | P4 |
| `/teams/[id]` | school members only: team name, linked work or hackathon, lead, members, roles needed (chips with one line each, open or filled) | others: «Подать заявку в команду»; lead: «Заявки ({n})» | «Команда собрана»; a registered team whose hackathon has started: members frozen (US-TEAM-04) | F3.2 | P4 |
| `/hackathons` | cards: title, partner seals, registration deadline, dates, team size, status | — | «Хакатонов пока нет. Мы напишем.» | F3.3 | P4 |
| `/hackathons/[id]` | students and staff of the school: rules, timeline, team size, certificates, partners; organiser panel for verified staff of the school and the admin (docs/03 §5.13; teams, materials, next status, results) | by state: «Собрать команду» · «Зарегистрировать команду» · «Загрузить материалы» · «Открыть грамоту»; organiser: next status | judging; deadline passed | F3.3, F4.1 | P4 / P7 |
| `/me` | student: hero (avatar preset, display name, grade, school), summary card, «Часы волонтёрства» (confirmed and pending), «Мои работы», «Грамоты», «Медали», share card; rows «Сканер» (with a grant), «Установить приложение» (where the browser offers it; US-FND-01), Язык, Приватность, Уведомления, Telegram, Выйти | «Скачать портфолио (PDF)» | empty sections show one inline row with a link | F1.2, F4.1, F5.4 | P2 / P3–P7 |
| `/me/qr` | QR ≥ 240 px, display name + grade, «Покажи организатору», today's event chip, brightness hint | — | offline after one online view | F2.3, F6.3 | P3 |
| `/me/coupon` | coupon card (J-13) | — | issuing · active · redeemed · ended · sold out · void · not started · email unconfirmed · offline | L2, L5, L6 | P6 |
| `/me/certificates` | P3: a minimal list (kind, title, date, code); P5: cards with issuer and seals and a detail sheet (hours, code); P7: the QR, «Скопировать ссылку для проверки» and the PDF | sheet: «Скачать PDF» (P7) | «Здесь появятся грамоты.» | F4.1–F4.3 | P3 / P5 / P7 |
| `/me/settings` | Язык; Приватность; Уведомления; Telegram; Аккаунт (role-aware for all roles) | — | — | N2, N5, F5.2, F6.1 | P2 / P7 |
| `/notifications` | Сегодня / Раньше; icon, text, time, unread dot; tap = deep link | — | «Пока тихо.» | F5.2 | P3 |
| `/search` | autofocused field; recent searches (device only); section chips; grouped results | — | «Ничего не нашли. Попробуй другое слово.» | F5.1 | P5 |
| `/scan` | full-screen camera; modes «Участники» / «Купоны»; result screens; «Ввести код»; «Моя смена» | — | camera denied; offline pause; no grant; picker | F2.3, L3–L5, ROLE5 | P3 / P6 |

##### §4.2.1 Home context pill (first match wins)

1. A coordinator grant is live today → «Открыть сканер».
2. An active coupon in an open campaign → «Открыть купон».
3. One of my events starts within 3 h → «Мой QR на событие».
4. School membership unconfirmed → «Подтвердить школу».
5. A work of mine is `needs_revision` → «Доработать работу».
6. A draft exists → «Продолжить черновик».
7. Otherwise → «Найти акцию».

#### Teacher and school_admin routes

| Route | Purpose and key content | Primary | Key states | IDs | Phase |
|---|---|---|---|---|---|
| `/teacher` | pending screen until approved; then the inbox: cards «Ждут проверки», «Предложения учеников», «Подтвердите участников», «Сегодня»; school_admin also «Новые учителя», «Ученики ждут подтверждения», «Жалобы» | context (US-TCH-01) | «Всё сделано.»; pending; rejected | FLOW3, ROLE3 | P2 / P5 |
| `/teacher/initiatives` | segmented Волонтёрство · Хакатоны (→ `/teacher/hackathons`); «Мои акции», «Ждут одобрения», «Прошедшие» | inline «Создать акцию» | «Вы ещё не создали акций.» | F2.1 | P3 |
| `/teacher/initiatives/new` | builder (US-VOL-06) | «Опубликовать» | — | F2.1, F4.2 | P3 |
| `/teacher/initiatives/[id]` | header (status, counts); segments Участники · Лист ожидания · Отметка; rows: legal name, grade, attended, hours; scan mode | before the end «Отметить участников»; after «Подтвердить список ({n})» | no signups; completed = read-only | F2.3, FLOW3, F4.1, F5.4 | P3 / P5 |
| `/teacher/reviews` | segmented Ждут · Мои · Готово; filters type, subject, grade, round | — | «Всё проверено.» | F3.4 | P5 |
| `/teacher/reviews/[workId]` | review screen: focused on mobile, split on desktop | «Принять работу» | already decided; withdrawn | F3.4, F4.1, N5 | P5 |
| `/teacher/hackathons` | my hackathons; builder at `?new=1` | «Создать хакатон» | empty | F3.3 | P4 |
| `/teacher/school` | school_admin hub; views `?view=teachers\|students\|coordinators\|reports\|stats` (a list on mobile, master-detail on desktop) | per view | «Очередь пуста.» | ROLE3, ROLE5, N9, F5.3 | P2 (teachers, students, coordinators) / P5 (reports, stats) |

#### Committee routes

| Route | Purpose and key content | Primary | Key states | IDs | Phase |
|---|---|---|---|---|---|
| `/committee` | search + filters (US-COM-01) | — | «Пока нет открытых профилей.» | F1.3, FLOW4, F5.1 | P5 |
| `/committee/students/[id]` | verified portfolio (US-COM-02) | «Скачать портфолио (PDF)» | «Ученик скрыл профиль для комиссий.» | FLOW4, F1.3, F4.3, F5.4 | P5 |
| `/committee/shortlist` | shortlisted students with private notes | «Экспорт (XLSX)» | «Шортлист пуст.» + ink «Найти учеников» | F5.4 | P5 |

#### Admin routes

| Route | Who | Purpose and key content | Primary | IDs | Phase |
|---|---|---|---|---|---|
| `/admin` | admin | bento: users by role, schools, queues, live campaigns, health (last webhook, last daily job) | — | F5.3 | P2 / P5 |
| `/admin/schools` | admin | schools: names RU/KK/EN, city, student email domains, school code; first school_admin | «Добавить школу» | ROLE3 | P2 |
| `/admin/invites` | admin | invite codes: institution, uses left, expiry; committee members | «Создать код» | ROLE4 | P2 |
| `/admin/partners` | admin | partners: names RU/KK/EN, seal PNG, order, active flag | «Добавить партнёра» | F4.2, P2.3 | P7 |
| `/admin/campaigns` | admin; school_admin (own school, read and run) | campaign list; «Создать кампанию» (admin) | «Создать кампанию» | L1 | P6 |
| `/admin/campaigns/[slug]` | admin configures; school_admin runs | status, settings, coordinators, probe coupon, live stats, journal, danger zone | by state | L1–L6, F5.3 | P6 |
| `/admin/campaigns/[slug]/screen` | admin, school_admin | projector view (US-LCH-02) | — (keys F, Q, C) | L1 | P6 |

API routes: `/api/telegram/webhook` (P7; F6.1–F6.3, S4) · `/api/certificates/[code]/pdf` (P7; F4.1–F4.3, S5) · `/api/export/...` (P5; F5.4).

### §4.3 Access and redirects

| Situation | Behaviour |
|---|---|
| Signed out, any non-public route | → `/login?next=<path>` (same-origin paths only; `safeNext`, docs/03 §5.3) |
| Onboarding incomplete | → `/onboarding`. Launch sign-ups count as onboarded and get the «Закончи профиль» card instead (US-LCH-14) |
| Role lacks access | no-permission state inside the caller's own shell (lock art, reason line, «На главную»); the tab bar stays |
| Record hidden or missing | 404 wording; never hint that it exists |
| Pending or revoked teacher on any `/teacher/*` | the pending (or revoked) screen at `/teacher` |
| `/teacher/school` | school_admin only |
| `/admin/*` | admin; `/admin/campaigns*` also school_admin for their school's campaigns (run, not configure) |
| `/scan` | a student with a live grant (campaign scope for coupons; initiative or school scope for attendance); the admin in coupon mode (testing). Without parameters: a live `campaign`-scope grant (or the admin while any campaign has status `live`, in test or live mode) → coupon mode, with a secondary link to the attendance picker when the viewer also has attendance targets today; otherwise a live `initiative`- or `school`-scope grant → `/scan?initiative=<id>` (a picker «Выбери акцию» when several initiatives are live today). Anyone else, teachers included (they mark inside `/teacher/initiatives/[id]`) → «Сканер только для координаторов» |
| Student with unconfirmed membership | may open `/home`, `/volunteer*`, `/projects` (public items), `/me*`, `/notifications`, `/search`; any action that needs membership opens the sheet «Подтверди школу» |

### §4.4 Mobile tab bars (below 768 px)

Four tabs per role, Profile always last. The active tab is a violet tile; icons and the inactive treatment come from docs/02 §4.7.

| Role | Tab 1 | Tab 2 | Tab 3 | Tab 4 |
|---|---|---|---|---|
| Student | Главная · Басты бет · Home → `/home` | Волонтёрство · Волонтерлік · Volunteering → `/volunteer*` | Проекты · Жобалар · Projects → `/projects*`, `/teams/*`, `/hackathons*` | Профиль · Профиль · Profile → `/me*` |
| Teacher, school_admin | Входящие · Кіріс ⚑ · Inbox → `/teacher` | События · Іс-шаралар · Events → `/teacher/initiatives*`, `/teacher/hackathons` | Проверка · Тексеру · Reviews → `/teacher/reviews*` | Профиль → `/me*`, `/teacher/school` |
| Committee | Поиск · Іздеу · Search → `/committee`, `/committee/students/*` | Шортлист · Іріктелгендер ⚑ · Shortlist → `/committee/shortlist` | Проверить · Тексеру · Verify → `/verify*` | Профиль → `/me*` |
| Admin | Обзор · Шолу · Overview → `/admin` | Школы · Мектептер · Schools → `/admin/schools`, `/admin/invites`, `/admin/partners` | Кампании · Науқандар · Campaigns → `/admin/campaigns*` | Профиль → `/me*` |
| Guest | no tab bar: public top bar with logo, language switcher and «Войти» | | | |

Rules: the spec's tab name «Проекты и ресерчи» (FLOW2) is the **screen title**; the tab label is «Проекты» so KK «Жобалар» fits 11 px. A coordinator gets **no extra tab** (§4.2.1, the «Сканер» row in Profile, and the PWA shortcut «Сканер» → `/scan`). Tapping the active tab scrolls to the top. A badge is an 8 px dot; counts above 9 read «9+».

### §4.5 Header and global entry points

- **Tab-root screens (mobile):** logo mark left; right: the bell (dot when unread) and the language switcher (N2). docs/02 allows two header actions, so global search is reached from the search field in the Home hero, from list screens' own search fields, and from `/search`.
- **Pushed screens:** back chevron instead of the logo; title compact.
- **Desktop and tablet:** a top bar inside the content area with the page title and a search field (Ctrl/⌘ K opens `/search`); the bell and the language switcher sit in the rail footer (§4.6, docs/02 §6.4).
- **Public pages:** the public top bar: logo, language switcher, «Войти» (or «В кабинет» when signed in).

### §4.6 Tablet and desktop: rail and layouts

| Width | Navigation | Layout |
|---|---|---|
| ≤ 767 px | tab bar | one column, full-bleed violet hero |
| 768–1199 px | 88 px rail (tablets too) | one centred column; the hero becomes a rounded violet card |
| ≥ 1200 px | 88 px rail | tab roots = bento of white cards on mist; focused flows = Split (violet picture panel + words column); lists with detail (review queue, committee search, attendance) = master-detail |

Rail: the same four places as the tabs; the active place is a lilac tile. Rail-only extras: school_admin «Школа» after «Проверка»; admin «Партнёры» and «Инвайты» after «Школы». Rail footer: bell, language switcher, profile. Exact sizes and art: docs/02.

### §4.7 Focused flows (tab bar hidden)

| Flow | Route | Exit | Bottom bar instead of tabs |
|---|---|---|---|
| Onboarding (all roles) | `/onboarding` | back chevron; no exit before the required steps | ink «Далее» + ghost «Пропустить» on optional steps |
| Sign-in, sign-up, launch registration | `/login`, `/signup`, `/go/[slug]` | back to portal | ink primary |
| Work builder and editor | `/projects/new`, `/projects/[id]/edit` | X with the sheet «Сохранить черновик?» | ink «Отправить на проверку» + soft «Сохранить черновик» |
| Initiative builder, student proposal | `/teacher/initiatives/new`, `/volunteer/new` | X with a discard sheet | ink «Опубликовать» / «Отправить учителю» |
| Teacher review (mobile) | `/teacher/reviews/[workId]` | back | sticky: ink «Принять работу» + soft «На доработку» |
| Attendance scan mode | inside `/teacher/initiatives/[id]` | «Готово» | live counter «Отмечено 18 из 24» |
| Scanner | `/scan` | X | none (result screens are full-bleed) |
| Participant QR, coupon | `/me/qr`, `/me/coupon` | X | brightness hint only |
| Search | `/search` | «Отмена» | none |
| Celebration (first join, first submit, certificate, coupon) | overlay | ink CTA | — |

### §4.8 Shared screen states

| State | Rule |
|---|---|
| Loading | skeletons with the final shapes; no full-page spinners; buttons keep their width and show a spinner. Join, cancel, shortlist and mark attendance are optimistic and roll back with a toast on error. After 10 s → Error |
| Empty | a violet tile with 3D art, a title («Пока нет…»), one body line, an ink CTA only if a real next step exists. Filtered-empty: text + soft «Сбросить фильтры» |
| Error | inline card «Не получилось загрузить.» + soft «Повторить». Mutation errors: a toast for 4 s with the reason. Field errors under the field in the danger text colour |
| Offline | an ink strip «Нет сети» under the header; authenticated data is never cached, so content shows the cloud art + «Нет сети» + «Повторить», and actions are disabled. Exceptions: `/me/qr` and `/me/coupon` show their saved copy; the scanner pauses (§7.13) |
| No permission | lock art + «Здесь нужен другой доступ.» + the reason (teacher pending, grant expired, school unconfirmed, student hid the profile, wrong role) + ink «На главную» |
| Success | small: a toast. Milestones (first join, first submit, first reviewed work, certificate, coupon): one violet celebration overlay |
| Primary action | detail and form screens: one ink action. List screens carry row actions (the initiative card's «Записаться» styling is defined in docs/02) |

### §4.9 Navigation rules

1. **After sign-in, route by role:** student → `/home` (or `/onboarding`); teacher and school_admin → `/teacher` (pending screen when pending); committee → `/committee` (or the invite step); admin → `/admin`. A same-origin `next` wins (`safeNext`).
2. **Deep links** from notifications and Telegram open the exact screen; signed-out users go to `/login?next=…` with the matching role segment pre-selected.
3. **List state lives in the URL** (`?seg=`, `?format=`, `?q=`), so back returns to the same filters and scroll position.
4. **404 and 403 pages** render inside the caller's shell.
5. **Dates and times** render on the server in the active locale (KK month names from messages); never through the client's `toLocaleDateString('kk')`, which some browsers print in English.

### §4.10 The auth panel (portal, `/login`, `/signup`)

Sign-in order on these three screens (research ruling): **Google first, then a 6-digit email code, then email + password.** `/go/[slug]` does not use this panel: it shows the launch profile form and one «Продолжить с Google», with no email path (owner decision; J-13; docs/03 §5.15).

1. «Продолжить с Google» — the ink action. Ink styling of a Google button is UNVERIFIED against Google's branding guidance; docs/02 owns the final style.
2. Divider «или по почте», an email field, soft «Получить код на почту». The code step shows one numeric field (`autocomplete="one-time-code"`), submits at 6 digits, offers «Отправить ещё раз» after 60 s and «Изменить почту». A new email creates the account (onboarding follows); an existing one signs in.
3. Ghost «Войти с паролем» swaps the code button for a password field + «Войти» and «Забыли пароль?». `/signup` offers «Создать пароль» (≥ 8 characters, confirmation link).
4. The email field right under the Google button is the fallback on every browser; there is no separate «Не получается через Google?» link.
5. Google answers embedded in-app browsers with `403 disallowed_useragent`; the verified stack research documents this for Instagram, TikTok and LinkedIn only (docs/04 §3.1). Facebook, Telegram and WhatsApp in-app browsers are UNVERIFIED (docs/04 §3.6 notes that Telegram on iOS opens links in SFSafariViewController, which Google allows). Detection follows the rules of docs/04 §3.6, and the docs/04 §9.5 device matrix records the real behaviour per app. When a blocking browser is detected, Google is hidden, «Получить код на почту» becomes the ink action and the sheet «Откройте страницу в браузере» appears first (US-AUTH-11).
6. Errors never reveal whether an account exists («Неверная почта или пароль.»).

Precondition: Gmail SMTP as Supabase custom SMTP, per docs/03 §4.3: a dedicated Gmail account with an app password, about 500 recipients a day (UNVERIFIED), used for staff and committee confirmations and password resets. When a staff member's mail does not arrive, the admin confirms the account in `/admin` (audited). Students sign up with Google. Supabase's built-in sender reaches only project team members at about 2 emails an hour (verified). No custom domain exists in the MVP (§14 Q1, Q2).

---
## §5 Key journeys

Notation: `→` next step; routes in `code`; (ID) requirement; stories in **bold**. Time targets are acceptance targets for the P7 end-to-end tests and the D7 field rehearsal.

### J-01 · Student: portal → onboarding (≤ 60 s to a personalised feed with Google; onboarding itself ≤ 45 s)

1. A link, a poster QR or the address opens `/`. The language follows cookie → profile → `Accept-Language`; the switcher sits in the hero (N2).
2. Segment «Ученик» is the default → «Продолжить с Google» → consent → `/auth/callback` (F1.1).
   - Email code: email → «Получить код на почту» → the 6-digit code from the subject line → signed in with a confirmed email.
   - Password: «Войти с паролем» or «Зарегистрироваться» → «Создать пароль» (≥ 8) → «Проверьте почту» → link → `/auth/confirm`.
   - In a messenger's in-app browser: the sheet «Откройте страницу в браузере»; Google hidden; the email code works in place (**US-AUTH-11**).
3. A new account opens `/onboarding` (tab bar hidden, one question per screen, answers saved on «Далее»):

| Step | Question (RU, «ты») | Control | Required | Writes |
|---|---|---|---|---|
| 0 | «Кто ты?» — shown only when no role hint survived the sign-in redirect | Ученик · Учитель · Приёмная комиссия (last segment pre-selected) | yes | role request |
| 1 | «Как тебя зовут?» | Имя, Фамилия (pre-filled from Google); helper «Фамилию видят только учителя. Остальным покажем «Аружан С.».»; checkbox «Принимаю условия и политику конфиденциальности» | yes | legal name (`profile_private`); display name «Имя Ф.» is derived |
| 2 | «Где ты учишься?» | school list (pre-selected when there is one school); then «Код школы» (6 characters, «Код есть у классного руководителя и на плакатах в школе.»); ghost «Нет кода? Пропусти — школа подтвердит тебя сама.»; «Моей школы нет» → «Пока Qadam работает в пилотных школах.» | school yes, code no | school; membership (§8.5) |
| 3 | «В каком ты классе?» | number tiles 5 · 6 · 7 · 8 · 9 · 10 · 11 | yes | grade |
| 4 | «Что тебе интересно?» | up to 5 category tiles (the 12 categories of docs/02 §4.8); «Выбери до 5 — лента подстроится.» | no (skip) | interests |
| 5 | «Как подписывать твои работы?» | «Псевдоним» (pre-selected, field pre-filled with the generated pseudonym, editable, 3–20 characters, «Не используй настоящие имя и фамилию.») · «Аружан С.» · «Анонимно»; footnote «Можно поменять для каждой работы.»; grades 5–8 add «На открытой витрине всегда покажем псевдоним или «Автор скрыт».» | yes (default kept) | default signature, pseudonym |
| 6 | «Кто может видеть твой профиль?» | «Только моя школа» (tag «Рекомендуем», default) · grades 9–11 only: «Школа и приёмные комиссии вузов» (sub-line «Только проверенные работы, часы и грамоты.»); footnote «Гости сайта не видят твоих данных никогда.» | yes (default kept) | committee visibility (§8.6) |
| ✓ | «Готово, Аружан.» on full violet | summary «BINOM · 9 класс · 3 интереса · Видят: школа»; white pill «Открыть ленту»; ghost «Связать Telegram» (from P7) | — | onboarding complete |

4. «Открыть ленту» → `/home` with «Для тебя» ordered by interests.
5. Without a school code the finish screen adds «Школа подтвердит тебя — тогда можно будет записываться.» Home shows the «Подтверди школу» card with the code field until a teacher or school_admin confirms (J-02 step 6).
- Choosing committee visibility without a guardian consent on file: the step saves «Только моя школа», shows «Нужно согласие родителей. Мы попросим школу его отметить.» and notifies the school_admins (N-33).
- A returning user: «Продолжить с Google» → straight to `/home`; onboarding never repeats.
- Stories: **US-AUTH-01–05, US-AUTH-11, US-PRIV-01–03**.

### J-02 · Teacher: portal → onboarding → verification

1. Portal → segment «Учитель» (helper «Учителей подтверждает школа.») → Google, email code or password.
2. `/onboarding`, addressed with «вы»:

| Step | Question | Control | Writes |
|---|---|---|---|
| 1 | «Как вас зовут?» | Фамилия, Имя, Отчество (optional) + consent checkbox | legal name |
| 2 | «Как к вам обращаются ученики?» | text, pre-filled «Гульнара Сериковна»; free text allowed («Гүлнара апай») | display name |
| 3 | «В какой школе вы работаете?» | school list | school |
| 4 | «Что вы ведёте?» | multi-select chips: Математика · Физика · Химия · Биология · География · История · Казахский язык и литература · Русский язык и литература · Английский язык · Информатика · Искусство · Физкультура · Классное руководство · Воспитательная работа · Другое | subjects |
| 5 | «Ваша роль в школе» | «Учитель» · «Завуч» (note «Права завуча выдаёт администратор Qadam после проверки.») | verification request; deputy request |

3. Status `pending` → `/teacher` shows «Школа проверяет ваш аккаунт.» + «Обычно это занимает день. Мы напишем, когда всё будет готово.», ink «Связать Telegram» (P7), ghost «Смотреть витрину». School_admins of the school get N-30; a school without a school_admin → the admin's queue.
4. A school_admin opens `/teacher/school?view=teachers` → «Подтвердить» (or «Отклонить» with a reason).
5. The teacher gets N-31 «Аккаунт подтверждён»; the next open lands on the inbox with a first-run card «Создайте первую акцию».
6. School_admin routine in `/teacher/school`: «Ученики» (confirm students without a code, record guardian consent), «Координаторы» (grants), «Жалобы», «Статистика».
- A «Завуч» request: the admin promotes after checking (**US-ADM-05**).
- Stories: **US-AUTH-06, US-ADM-01, US-ADM-03, US-ADM-04**.

### J-03 · Committee: invite → onboarding

1. The admin creates a code in `/admin/invites` (institution, uses, expiry) and sends it to the university outside the platform.
2. Portal → «Комиссия» (helper «Нужен код приглашения от Qadam.») → «Зарегистрироваться» → `/signup?role=committee` → **code first** (format check only, kept on the device) → Google, email code or password.
3. `/onboarding`: the code step (prefilled from the device, checked with the authenticated `check_committee_invite`) shows the lilac card «Приёмная комиссия: {вуз}» → «Как вас зовут?» (full name, optional position, consent) → full-violet fact screen «Что вы увидите» (three lines: only students who opened their profile to committees; only reviewed works, confirmed hours and certificates; every view and export is logged and the student sees the university's name) → white pill «Понятно» → checkbox «Использую данные учеников только для приёма» → ink «Начать» → `/committee`.
- Invalid, expired or used-up code → «Код не подошёл. Попросите новый у администратора Qadam.» An account created with Google before entering a code gets the code step first; without a code it sees only the showcase.
- Stories: **US-AUTH-07, US-ADM-06**.

### J-04 · Guest browses the showcase

1. A parent taps a link from the class chat → `/explore` (or portal → «Войти как посетитель»).
2. Chip «Волонтёрство» → `/explore/initiatives/[id]`: date, place, places left, organiser; no names. «Записаться» explains «Записаться могут ученики школы» → `/signup?role=student&src=showcase&next=/volunteer/[id]`.
3. Chip «Ресерчи» → `/explore/works/[id]`: reads, opens the PDF; sees «Проверено» and the author label (pseudonym, «Аружан С.» or «Автор скрыт»); never a mark, never a profile.
4. Any app route → `/login?next=…`.
- Stories: **US-AUTH-08, US-SHOW-01, US-SHOW-02**.

### J-05 · Student joins an initiative (F2.1, F2.2, F2.3, F4.1)

1. `/home` «Для тебя», or `/volunteer` with chips «Эта неделя» + «Есть места».
2. «Записаться» on the card or the detail page → optimistic tag «Ты в списке» → toast «Ты в списке. Напомним за день.» → N-01 in-app (Telegram from P7). Target: tap → registered ≤ 2 s on 4G.
3. Full → «В лист ожидания» → «Место в очереди: 3»; later automatic promotion with N-03 «Место освободилось — ты в списке».
4. 18:00 the day before and 2 h before: a reminder with «Мой QR» (N-06, P7); the 2-hour reminder runs only with the optional 15-minute Schedule (§10.1 rule 8, docs/03 §12.7).
5. At the event: the Home pill «Мой QR на событие» → `/me/qr` (works offline) → the curator or a coordinator scans → status «Ждёт подтверждения».
6. The curator confirms → «+3 ч» and a certificate in the same transaction (row from P3, PDF from P7; §7.12) → N-08 → `/me/certificates`; the share card is offered once (P7).
- Cancel: «Отменить запись» → sheet «Точно отменить? Место отдадим следующему в очереди.» → «Отменить запись» / ghost «Остаться».
- Stories: **US-VOL-01–05, US-VOL-09, US-VOL-14, US-VOL-16, US-CERT-01**.

### J-06 · Student publishes research with files

1. Tab «Проекты» → ink «Новая работа» → `/projects/new`.
2. Type «Ресерч» → title → description (≥ 100 characters) → subject «Биология» + tags → PDF and photos (per-file progress; photos compressed and stripped of location data) → video link → supervisor (optional) → signature «Псевдоним» → checkbox «В файлах нет моей фамилии» → visibility «Школа» (default) or «Открытая витрина».
3. «Отправить на проверку» → sheet: who reviews (the supervisor, or the school pool) + «Обычно проверяют за 3 дн.» → status «На проверке» → first-submit celebration.
4. The teacher returns «Нужна доработка» → N-12 → the lilac feedback card on `/projects/[id]` → «Доработать» → editor → resubmit (Раунд 2).
5. «Проверено» → N-11 → portfolio card; with «Открытая витрина» it appears on `/explore`; a recorded defence issues a `project_defense` certificate.
- Stories: **US-WORK-01–07, US-TCH-03, US-TCH-04**.

### J-07 · Student opens a team call

1. Own work page → «Открыть набор в команду» → sheet: team name (pre-filled), roles (chips Дизайнер · Разработчик · Аналитик · Исследователь · Спикер · Монтажёр, or custom ≤ 30 characters), count 1–3 and one line per role → «Открыть набор» (grade limits on team calls are Stage 2, §13).
2. The call appears in «Проекты» › Команды and on Home «Ищут в команду» for students with matching skills (inside the daily cap, §10.1).
3. Ерасыл → `/teams/[id]` → «Подать заявку в команду» → role + message ≤ 300 characters (no links, emails or phone numbers) → «Отправить заявку» → tag «Заявка отправлена».
4. The lead → «Заявки (1)» → «Принять» → the role fills; N-16 «Тебя приняли в команду «EcoBot»». «Отклонить» → a private, neutral notice.
5. All roles filled → «Команда собрана»; or the lead taps «Закрыть набор».
- Stories: **US-TEAM-01–04**.

### J-08 · Team registers for a hackathon and uploads final materials

1. A teacher announces the hackathon in `/teacher/hackathons?new=1` → the school's verified students are told (N-18, daily cap) → `/hackathons/[id]` in `registration_open`.
2. The lead taps «Собрать команду» → a team linked to the hackathon (size min–max, default 2–5) → members join through applications (J-07).
3. Size within limits → «Зарегистрировать команду» → confirm sheet with the members → registered; members get N-17.
4. `in_progress` → «Загрузить материалы» → focused upload (PDF, PPTX, images, repository link, video link, short description) → the lead taps «Отправить финальные материалы» → locked with a timestamp; a neutral countdown «До дедлайна 2 дн. 4 ч»; closed after the deadline.
5. The organiser moves to `judging`, sets places 1–3 → «Завершить и выдать грамоты» → `hackathon` certificates for members of teams that submitted, `award` for places (P7).
- Stories: **US-HACK-01–05**.

### J-09 · Teacher reviews a work (≤ 3 min excluding reading)

1. N-35 «Новая работа на проверку: «Микропластик в Ишиме»», or the inbox pill «Начать проверку» → `/teacher/reviews/[workId]` (split view on desktop).
2. Reads; PDF and images open inline (DOCX, PPTX, XLSX download); previous rounds show what changed.
3. Mark tile «4» → comment (a template chip + own text) → optional «Защита проведена» + date.
4. «Принять работу» → `reviewed`; the student and team get N-11; a defence issues a certificate. Or «На доработку» (comment required) → `needs_revision`.
5. The toast offers «Следующая работа» (auto-advance through «Ждут»).
- Another teacher decided first → «Работа уже проверена: О. Н.» (read-only).
- Stories: **US-TCH-01–04**.

### J-10 · Teacher creates an initiative, marks attendance, confirms → certificates

1. «События» → «Создать акцию» (or «Повторить» on a past one, which copies it with new dates) → builder → «Опубликовать» → feed + N-07 to the school's verified students (daily cap).
2. Optional: «Назначить координатора» → two students get initiative-scope grants until the day after the event.
3. Event day: the inbox card «Сегодня: Субботник 10:00» → «Отметить участников» → scan mode: each scan turns a row «На месте» and moves the counter «Отмечено 18 из 24»; an unknown participant → «Нет в списке. Добавить?»; manual tab: search a name → tick.
4. After the end: banner → «Подтвердить список (18)» → summary sheet «Были: 18 · Не пришли: 3 · Часы: 54 · Грамоты: 18»; per-person hour changes need a reason → «Подтвердить».
5. One transaction (`confirm_attendance`, from P3): `hours_ledger` rows; one certificate per attendee (`volunteer_hours` when the hours are > 0, else `participation`; §7.12); `no_show` for unmarked registrations; initiative `completed`; N-08 to each attendee (quiet hours respected); PDFs from P7. The page reads «Грамоты выданы: 18».
6. Mistakes: a school_admin corrects within 7 days (hours with a reason; certificate revoke + reissue).
- Stories: **US-VOL-06, US-VOL-10–13, US-TCH-05, US-CERT-01**.

### J-11 · Committee searches, opens a verified portfolio, exports

1. `/committee` → направление «Экология» + достижения «Защита проекта» + часы ≥ 25.
2. Opens Аружан → `/committee/students/[id]`: verified items only; certificate codes with ✓; «Проверить грамоту» opens the verify result in a sheet (from P7).
3. «В шортлист» + private note → `/committee/shortlist` → «Экспорт (XLSX)» or CSV; on the profile «Скачать портфолио (PDF)» with the watermark «Выгружено: {вуз}, 14.12.2026».
4. Later Аружан sees «{вуз} · 14 декабря» in Приватность › «Кто смотрел мой профиль».
- Stories: **US-COM-01–05, US-PRIV-05**.

### J-12 · Coordinator scans participants at an initiative

Actor: Тимур (PER-6) with an initiative-scope grant for the Saturday clean-up.
1. On the event day the Home pill reads «Открыть сканер» → `/scan` in mode «Участники» (a picker when several grants are live).
2. Scan a participant QR → the participant shows as «На месте» and the counter moves (haptic where supported); already marked → «Отметка уже есть: 10:04»; registered elsewhere or a coupon → «Код не подходит»; not on the list → «Нет в списке. Добавить?» (only while places remain).
3. No network → «Нет сети — сканер на паузе»; scanning resumes by itself.
4. «Готово» → Home. Тимур cannot mark himself, confirm the list or change hours; the curator confirms later (J-10).
- Stories: **US-VOL-17, US-ADM-02**.

### J-13 · The launch: QR on screen → registration → coupon → buffet (L1–L6)

Operations, minute-by-minute timing, drills and the go/no-go list live in docs/04. This journey fixes the product behaviour.

**Setup (admin, the day before):** create campaign `binom` in **test mode**: title, item text (e.g. «1 позиция: выпечка + сок»), buffet location, registration window, redeem-until time, stock = units the buffet confirms − 5 %, eligible role `student`; grant 5 coordinators + 1 reserve (campaign scope, ending 2 h after redeem-until); link the coordinators' initiative (their shift becomes volunteer hours). Rehearse on D7 → «Сбросить тестовые данные» → «Перевести в боевой режим».

**T−60 min:** the presenter screen `/admin/campaigns/binom/screen` is fullscreen; coordinators sign in and open `/scan` (iPhone: a Safari tab, not the installed app); the probe coupon: the first scan is green, every other red; reset the probe.

**T+0:** «Наведите обычную камеру телефона на QR».

Students sign up at the launch with **Google only** (owner decision); `/go` has no email path. The profile step comes **before** the Google redirect, as docs/03 §5.15 specifies (R24).

| Path | Steps | Median target |
|---|---|---|
| Google (Safari, Chrome) | camera → `/go/binom` → one form on the landing: first name, last name, grade tiles 5–11, the school row fixed by the campaign, consent → «Продолжить с Google» (the form waits in the 15-minute httpOnly cookie `qadam_launch`) → account chooser → `/auth/callback` runs `complete_onboarding(…, p_campaign_slug)` (school from the campaign, membership via the campaign, coupon issued) and deletes the cookie → `/me/coupon` with a server-rendered QR | ≤ 30 s |
| Google, not yet signed in to Google in this browser | as above, plus the Google email, password and 2-step prompt typed in the browser | ≤ 75 s |
| Link opened in a messenger | the landing shows no form; the sheet «Открой страницу в браузере» offers Android «Открыть в Chrome», iOS the menu steps and «Скопировать ссылку», nothing else → the form and Google in Chrome or Safari | ≤ 90 s |
| Existing account | «Уже есть аккаунт? Войти» → `/login?next=/go/binom` → sign in → back on `/go/binom`: an account that is not onboarded sees the form («Последний шаг»); an onboarded one claims at once (`issue_launch_coupon`) → coupon | ≤ 20 s |
| Google round trip longer than 15 min | the cookie has expired: `/go/binom` shows the form again («Последний шаг») → one submit → coupon | — |

**Live counters** on the projector refresh every 2 s: sign-ups, coupons issued (with the number left) and coupons redeemed; labels in docs/04 §4.1. No personal data ever appears on the big screen; the QR never disappears because of a network error.

**At the buffet (break):** 5 lanes. The coordinator scans → **green** «Купон действителен — выдать позицию» + «Айгерим · 9 класс» (sanity check) → hands over → back to the camera after 2.5 s. A repeat or a screenshot → **red** «Уже использован» + «Погашен в 12:41» and the scanning volunteer → stays until a tap («Понятно»; docs/04 §4.8). The holder's card flips to «Купон использован» within one status poll.

**Close:** issuing stops at the end of the registration window; scanning stops at redeem-until («Акция завершена»); the admin exports the journal CSV and screenshots the final stats (G3).

**Next day:** Home card «Закончи профиль — 30 секунд» (US-LCH-14); the curator confirms the coordinators' shift → hours and a certificate.

| Failure | What the product does |
|---|---|
| Camera permission denied | how-to steps + «Ввести код вручную» (8 characters under the QR); or the iPhone camera → `/coupon/[token]` → «Погасить» |
| Scanner phone offline | full-screen «Нет сети — сканер на паузе»; no offline queue (it would allow double redemption) |
| A redeem response was lost and the coordinator scans again | the retry shows «Уже выдано тобой в {время}» (not red) when the same coordinator redeemed it within 60 s |
| Google sign-in failed, was cancelled, or started in one browser and finished in another | back on `/go/binom` with a notice above the form, never `/login`: `?auth_error=other_browser` → «Вход начался в другом браузере. Начни заново здесь.» + «Начать заново»; `?auth_error=google` → «Вход через Google не завершился…» + «Открыть в браузере» (docs/04 §3.6, §4.2) |
| No usable Google account | the help desk volunteer helps with Google; nobody is sent to an email sign-up, and staff never create or confirm a student's account (docs/04 §3.5) |
| HTTP 429 from Auth (one school IP) | automatic retry with «Много желающих — ещё пара секунд…»; mobile data uses another IP |
| Stock reached | «Купоны закончились»; registration stays open |
| Dead phone | the coupon belongs to the account: sign in on another phone, show, sign out |
| Scanning down for more than 3 min | paper mode agreed by the owner (docs/04): write the code and first name, hand out, redeem the list afterwards |

The redeem result carries the holder's first name and time; P6 adds the holder's grade and `redeemed_by_me` to it (research ruling).
- Stories: **US-LCH-01–14, US-AUTH-01, US-AUTH-11, US-TG-03**.

### J-14 · Student proposes an initiative

1. `/volunteer` «+ Предложить» → `/volunteer/new`: title, description, category, date and time, duration, place (в школе / вне школы) or online, format, capacity (optional), grades, preferred curator (optional) → «Отправить учителю».
2. Status `pending_approval`: «Ждёт одобрения учителя»; the preferred curator gets N-34 (else the school_admins).
3. A teacher in «События» › «Ждут одобрения» → «Одобрить» (becomes curator; an off-campus action needs «Взрослый будет на месте»; optional initiative-scope grant for the student organiser) or «Вернуть с комментарием».
4. Published as «Предложил ученик · куратор Г. Сериковна»; the rest follows J-05 and J-10.
- Stories: **US-VOL-07, US-VOL-08**.

---
## §6 Epics and user stories

### §6.1 Conventions and epic index

- **ID:** `US-<EPIC>-<nn>`, stable forever. A prompt copies the ID and may split a story into tasks, never renumber it.
- **Header line:** `ID · title · priority · owning phase · requirement IDs`. "P6 (tooling), P7 (dry run)" means two phases each deliver part of it; the first is the owner.
- **Acceptance criteria** are Given / When / Then and testable. Copy in «» is the RU source (§11 has KK and EN).
- **Counts:** 128 stories: 93 Must, 31 Should, 4 Stage-2.

| Epic | Code | Section | Owning phase(s) | Stories | Requirement focus |
|---|---|---|---|---|---|
| Foundation and shell | FND | §6.2 | P1 | 8 | G1, G3, G4, U1–U3, N1–N3, N6, N8, S1, S2, D1 |
| Accounts, sign-in, onboarding, profile | AUTH | §6.3 | P2 | 13 | ROLE1–ROLE4, FLOW1, F1.1, F1.2, N7, L1, L6 |
| Privacy controls | PRIV | §6.4 | P2, P5, P7 | 7 | N5, N6, N9, ROLE4 |
| School and platform administration | ADM | §6.5 | P2 | 6 | ROLE3, ROLE4, ROLE5, N9 |
| Volunteering | VOL | §6.6 | P3 | 18 | F2.1–F2.3, FLOW2, F1.2, ROLE5 |
| Notifications | NOTIF | §6.7 | P3, P7 | 4 | F5.2, F6.2 |
| Projects and research | WORK | §6.8 | P4 | 9 | F3.1, F3.4, N4, N5 |
| Teams | TEAM | §6.9 | P4 | 4 | F3.2 |
| Hackathons | HACK | §6.10 | P4, P7 | 6 | F3.3, F4.1, P2.1 |
| Guest showcase | SHOW | §6.11 | P4 | 3 | ROLE1, N6 |
| Moderation | MOD | §6.12 | P4, P5 | 2 | N9 |
| Teacher cabinet | TCH | §6.13 | P5 | 6 | FLOW3, F3.4, F4.1 |
| Committee | COM | §6.14 | P5 | 5 | FLOW4, F1.3, F5.4 |
| Search, statistics, exports | SRCH | §6.15 | P5 | 5 | F5.1, F5.3, F5.4 |
| Launch module (QR + buffet) | LCH | §6.16 | P6 | 14 | L1–L6, ROLE5, D5, D7 |
| Certificates | CERT | §6.17 | P3, P5, P7 | 7 | F4.1–F4.3, S5 |
| Telegram bot | TG | §6.18 | P7 | 4 | F6.1–F6.3, G2, S4, L2 |
| Engagement | ENG | §6.19 | P7 | 3 | G3 |
| Hardening and rehearsal | QA | §6.20 | P7 | 4 | N1, N3, N6, N8, N9, D7 |

Stories per owning phase: P1 8 · P2 24 · P3 20 · P4 20 · P5 18 · P6 14 · P7 20 · Stage-2 4.

### §6.2 FND · Foundation and shell (P1)

**US-FND-01 · Install and open like an app** · Must · P1 (manifest, service worker, `InstallPrompt`), P2 (the «Установить приложение» row on `/me`) · U1, G1, N1
As a student I want to add Qadam to my home screen so that it opens full-screen like an app.
- **Given** a supported mobile browser, **When** I open Qadam, **Then** the manifest (name from the brand config, icons, `start_url` `/` (the portal sends a signed-in user to their role home, so installed teacher and committee apps open correctly), `display` standalone, `background_color` #5B52FF, `theme_color` #FFFFFF, shortcuts «Сканер» → `/scan` and «Мой QR» → `/me/qr`) makes it installable, and Profile shows «Установить приложение» where the browser offers an install prompt; on iOS a sheet explains «Поделиться → На экран «Домой»» (iOS has no install prompt).
- **Given** no network, **When** I open a page that is not cached, **Then** `/offline` renders; authenticated pages, RSC payloads and API responses are never served from the service-worker cache.
- **Given** I installed the app on iOS, **When** I open it the first time, **Then** the sign-in screen explains that the installed app needs its own sign-in (home-screen apps do not share Safari's session; verified, docs/03).

**US-FND-02 · Read everything in my language** · Must · P1 · N2, D2
As Ерасыл I want the whole interface in Kazakh so that I understand every step.
- **Given** any screen, **When** I pick «Қазақша» in the language switcher, **Then** all UI strings, dates and plurals switch without a URL change, and the choice is stored in a cookie (and in my profile once I am signed in).
- **Given** a key missing in KK or EN, **When** the screen renders, **Then** the RU string shows (never a raw key), development logs the key, and `pnpm i18n:check` fails CI.
- **Given** a date shown in KK, **When** it renders, **Then** it comes from the server or from explicit KK month names in the messages, never from the client's `toLocaleDateString('kk')`.

**US-FND-03 · Navigate with my role's tab bar** · Must · P1 · G1, N1, U2
As any signed-in user I want four tabs that match my role so that I always know where I am.
- **Given** role `student`, `teacher`, `school_admin`, `committee` or `admin`, **When** I open the app below 768 px, **Then** I see that role's tabs from §4.4 with the active tab as a violet tile; from 768 px the rail shows the same places plus the role extras of §4.6.
- **Given** a focused flow from §4.7, **When** it opens, **Then** the tab bar hides, and it returns when the flow closes.
- **Given** 390 × 844, 768 × 1024 and 1440 × 900, **When** any shell renders, **Then** nothing scrolls sideways and every tap target is ≥ 44 px.

**US-FND-04 · See a calm first screen** · Must · P1 (UI), P2 (wiring) · FLOW1, N3
As a first-time visitor I want a calm start page so that I understand what Qadam is and how to get in.
- **Given** I am signed out, **When** I open `/`, **Then** I see the headline, the lead, the segment «Ученик · Учитель · Комиссия», the auth panel of §4.10, «Зарегистрироваться» and «Войти как посетитель», usable at 360 px.
- **Given** I am signed in, **When** I open `/`, **Then** the server redirects me to my role home (§4.9).
- **Given** a mid-range Android on 4G, **When** `/` loads, **Then** LCP ≤ 2.5 s and the hero art weighs ≤ 80 KB (checked in US-QA-02).

**US-FND-05 · Keep children's pages out of search engines** · Must · P1 · N6, N9
As a parent I want student content invisible to search engines so that my child cannot be found by name online.
- **Given** any route except `/`, `/privacy` and `/terms`, **When** it is served, **Then** it carries `noindex, nofollow` as a robots meta tag **and** as an `X-Robots-Tag` header.
- **Given** `robots.txt`, **When** a crawler reads it, **Then** the signed-in app routes (`/home`, `/volunteer`, `/projects`, `/teams`, `/hackathons`, `/me`, `/notifications`, `/search`, `/scan`, `/onboarding`, `/teacher`, `/committee`, `/admin`) and `/api/` are disallowed; public noindex pages (`/explore`, `/verify`, `/go`, `/coupon`) stay crawlable so crawlers can read their `noindex`; the sitemap lists `/`, `/privacy` and `/terms`.
- **Given** any page, **When** its `<title>` and Open Graph tags render, **Then** they never contain a student's name or pseudonym; `/coupon/*` and `/me/*` also send `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`.

**US-FND-06 · Start from a working project on free tiers** · Must · P1 · G4, S1, S2, N8, D1
As the owner I want the project, database v1 and seed data running on free tiers so that every later phase builds on a working base.
- **Given** a fresh clone, **When** I follow the setup in docs/03, **Then** the app runs locally and on a Vercel Hobby preview against Supabase Free (Frankfurt), with custom SMTP configured and no paid service.
- **Given** database v1, **When** migrations run, **Then** every table has RLS enabled with explicit policies and explicit grants, and an RLS smoke test passes for `anon` and `authenticated`.
- **Given** the seed on an empty database, **When** it runs, **Then** BINOM school (with a school code), demo accounts for every role (students in grades 7 and 10, a teacher, a school_admin, a committee member, the admin, one coordinator grant), opted-in students with consent on file, two initiatives, two works (one reviewed and public) and one hackathon exist.

**US-FND-07 · Count what matters from day one** · Should · P1 (tracking, `ActivityPing`), P2 (mounts `ActivityPing` for onboarded users) · G3
As the owner I want first-party analytics wired into the shell so that G3 metrics exist from the first real user.
- **Given** a signed-in user opens the app, **When** the day's first screen renders, **Then** one activity row per user per day is recorded (DAU), with no content.
- **Given** any event from §12, **When** it is tracked, **Then** it passes the server-side whitelist (unknown names or properties are dropped) and contains none of the forbidden fields of §12.1.

**US-FND-08 · Look like Fammy, carry the Qadam logo** · Must · P1 · U2, U3
As the owner I want the product to follow the Fammy system with the new logo so that it feels finished from day one.
- **Given** the UI kit, **When** any component renders, **Then** it uses only docs/02 tokens and 3D art from `public/art/`; solid semantic colours appear only on scanner results and field errors.
- **Given** `src/config/brand.ts`, **When** the product name changes there, **Then** every visible name, the manifest, the email templates and the bot greeting change with it.
- **Given** the logo files in `brand/`, **When** the shells render, **Then** the Qadam mark appears in the tab-root header, the rail, the portal hero and the PWA icons.

### §6.3 AUTH · Accounts, sign-in, onboarding, profile (P2)

**US-AUTH-01 · Sign up and sign in with Google** · Must · P2 · F1.1, ROLE2, L6
As a student I want to use my Google account so that I do not create another password.
- **Given** segment «Ученик», **When** I tap «Продолжить с Google» and consent, **Then** an account exists and I land on `/onboarding` with first name and surname pre-filled; a returning user lands on the role home.
- **Given** I cancel the Google consent, **When** I come back, **Then** the screen says «Вход отменён.» and nothing is created.
- **Given** an account with the same email already exists (code or password), **When** I continue with Google, **Then** I reach that same account (identities with one email link to one user; verified, docs/03).

**US-AUTH-02 · Sign in with a 6-digit email code** · Must · P2 · F1.1
As a student whose Google sign-in is blocked I want a code by email so that I still get in.
- **Given** an email, **When** I tap «Получить код на почту», **Then** a 6-digit code is sent with the code in the subject line, the screen switches to one numeric field that submits at 6 digits, and «Отправить ещё раз» unlocks after 60 s.
- **Given** a wrong or expired code, **When** I submit, **Then** «Код не подходит. Проверьте цифры.» or «Код устарел. Отправьте новый.»; after the provider limit «Слишком много попыток. Подождите минуту.»
- **Given** a new email, **When** the code is verified, **Then** the account exists with a confirmed email and onboarding opens.

**US-AUTH-03 · Register with email and password** · Must · P2 · F1.1, N7
As a student without Google I want an email and a password so that I can still join.
- **Given** a valid email and a password of ≥ 8 characters, **When** I tap «Создать аккаунт», **Then** I see «Проверьте почту» with the masked address, and the account works only after the link (`/auth/confirm`).
- **Given** an expired link, **When** I open it, **Then** «Ссылка устарела» with «Отправить новую».
- **Given** any password, **When** it is stored, **Then** only Supabase Auth keeps its hash; it is never logged or sent elsewhere (N7).

**US-AUTH-04 · Enter through my role** · Must · P2 · FLOW1, ROLE2, ROLE3, ROLE4
As a teacher I want a separate «Учитель» entry so that I am not treated as a student.
- **Given** segment «Учитель» or «Комиссия», **When** I create an account, **Then** the requested role is stored server-side (teacher → `pending`; committee only with a valid invite) and never taken from a client claim.
- **Given** an existing account, **When** I sign in under another segment, **Then** I land in my real role home; the segment changes only copy and the sign-up path.
- **Given** a new account whose segment was lost in a redirect, **When** onboarding opens, **Then** step 0 asks for the role with the last segment pre-selected.

**US-AUTH-05 · Onboard in under a minute** · Must · P2 · N3, F1.1, N5
As a student I want one question per screen so that the first entry feels effortless.
- **Given** a new student, **When** onboarding starts, **Then** I answer the steps of J-01 one per screen with progress dashes and a back chevron; interests can be skipped.
- **Given** I close the app midway, **When** I return, **Then** onboarding resumes at the first unanswered step; no app route opens before name, consent, school and grade are saved.
- **Given** Google sign-up and default answers, **When** I finish, **Then** the personalised Home appears ≤ 60 s after the first tap (measured in US-QA-03).

**US-AUTH-06 · Request teacher verification** · Must · P2 · ROLE3
As Гульнара I want to register as a teacher of my school so that the school can confirm me.
- **Given** I finish teacher onboarding, **When** I submit, **Then** my status is `pending`, I see «Школа проверяет ваш аккаунт.», and every school_admin of my school (else the admin) gets N-30.
- **Given** I am pending, **When** I open any teacher route, **Then** I see the pending screen; I can browse the showcase and edit my profile.
- **Given** I was rejected, **When** I open the app, **Then** I see the reason and «Отправить заявку снова» (at most 3 times a day).

**US-AUTH-07 · Join as a committee member with an invite code** · Must · P2 · ROLE4
As Динара I want to sign up with an invite code so that my university gets access.
- **Given** a valid code `KOM-XXXX-XXXX`, **When** I enter it at sign-up, **Then** it is kept on the device; after sign-in, onboarding step 1 checks it (`check_committee_invite`) and shows the institution on a lilac card, and after onboarding my account has role `committee` linked to that institution; the code's remaining uses drop by one.
- **Given** an invalid, expired or used-up code, **When** I submit, **Then** «Код не подошёл. Попросите новый у администратора Qadam.»
- **Given** the rules screen, **When** I tick «Использую данные учеников только для приёма», **Then** the consent time is stored and `/committee` opens.

**US-AUTH-08 · Look around as a guest** · Must · P2 · ROLE1, N6
As a parent I want «Войти как посетитель» so that I can see the school without an account.
- **Given** I tap «Войти как посетитель», **When** `/explore` opens, **Then** I see only reviewed public works, public initiatives and public hackathons, with author labels only.
- **Given** I am a guest, **When** I open any app route, **Then** I am sent to `/login?next=<route>`.

**US-AUTH-09 · Hit a clear wall when I lack access** · Must · P2 · N8
As any user I want a plain message when a page is not for me so that I am not confused.
- **Given** my role lacks access, **When** I open the route, **Then** I see the no-permission state in my own shell with the reason (pending, grant expired, school unconfirmed, wrong role) and «На главную».
- **Given** the same request goes straight to the database, **When** it runs, **Then** RLS refuses it (asserted by a test, not only by the UI guard).
- **Given** a record I may not see, **When** I open its URL, **Then** I see 404 wording, never a hint that it exists.

**US-AUTH-10 · Reset my password** · Must · P2 · F1.1
As a student I want to reset a forgotten password so that I am not locked out.
- **Given** «Забыли пароль?», **When** I enter an email, **Then** I always see «Если такой аккаунт есть, мы отправили письмо.» (no account enumeration) and the link lets me set a new password of ≥ 8 characters.

**US-AUTH-11 · Get in from a messenger's in-app browser** · Must · P2 · F1.1, L1
As a student who opened a link inside Instagram or TikTok I want a way in that works there so that I am not stuck on Google's error page.
- **Given** a browser that blocks Google sign-in, **When** the portal, `/login` or `/signup` opens, **Then** Google is hidden and the sheet «Откройте страницу в браузере» offers (Android) «Открыть в Chrome», (iOS) the menu steps, «Скопировать ссылку» and «Получить код на почту здесь».
- **Given** a browser that blocks Google sign-in, **When** `/go/[slug]` opens, **Then** the sheet «Открой страницу в браузере» replaces the Google button and offers only (Android) «Открыть в Chrome», (iOS) the menu steps and «Скопировать ссылку»; `/go` has no email path (owner decision; docs/03 §5.15).
- **Given** the detection, **When** it runs, **Then** it is client-side and follows docs/04 §3.6; the docs/04 §9.5 device matrix records how each app really behaves (blocking is documented for Instagram, TikTok and LinkedIn only; §4.10 item 5).
- **Given** any browser, **When** the Google button shows on the portal, `/login` or `/signup`, **Then** the email field with «Получить код на почту» sits right under it (§4.10 items 2 and 4).
- **Given** the OAuth callback fails because sign-in started in another browser, **When** I land on `/auth/callback`, **Then** I see «Вход начался в другом браузере. Начните заново здесь.» with a restart button.

**US-AUTH-12 · Sign out cleanly on a shared phone** · Must · P2 · N9
As Ерасыл on a family phone I want sign-out to remove my data so that my sister cannot see it.
- **Given** I tap «Выйти», **When** sign-out completes, **Then** the session ends and the device copies of my participant QR, coupon and launch data are deleted from local storage.
- **Given** another person signs in on the same phone, **When** they open `/me/qr` or `/me/coupon`, **Then** they never see my data.

**US-AUTH-13 · Have a profile page from day one** · Must · P2 · F1.2, N5
As a student I want my profile to exist from the start so that later phases fill it.
- **Given** I am a student, **When** I open `/me`, **Then** I see my avatar, display name «Имя Ф.», grade and school, the sections «Часы волонтёрства», «Мои работы», «Грамоты» with inline empty rows, and the rows Язык, Приватность, Уведомления, Telegram (from P7), Выйти.
- **Given** the avatar picker, **When** I choose one of the 12 presets of docs/02 §4.9 or my initials, **Then** it saves at once; there is no photo upload for any role.
- **Given** I am a teacher or a committee member, **When** I open `/me`, **Then** I see my role card (teacher: school, subjects, verification tag; committee: institution, «Правила работы с данными»).

### §6.4 PRIV · Privacy controls (P2, P5, P7)

**US-PRIV-01 · Choose how my name appears** · Must · P2 · N5, N9
As a student I want to choose my default signature so that I control how I appear outside the staff view.
- **Given** sign-up, **When** my account is created, **Then** I get a generated pseudonym (`qadam-` + 5 characters) and the default signature «Псевдоним»; onboarding step 5 and settings let me edit the pseudonym (3–20 characters, unique in the school, banned-words list, «Не используй настоящие имя и фамилию.») or switch to «Имя Ф.» or «Анонимно».
- **Given** «Анонимно», **When** my works appear outside the staff view, **Then** the author reads «Автор скрыт» with no link to me.
- **Given** I am in grades 5–8, **When** a work of mine is on the public showcase, **Then** it shows my pseudonym, or «Автор скрыт» when I chose anonymous, whatever my default.

**US-PRIV-02 · Prove I study at my school** · Must · P2 · N9, ROLE2
As a student I want to confirm my school so that I can join actions and see my school's works.
- **Given** onboarding step 2 or the Home card «Подтверди школу», **When** I enter the current 6-character school code (case and spaces ignored), **Then** my membership is confirmed at once; a wrong code shows «Код не подходит. Проверь буквы и цифры.», and 10 attempts in an hour lock the field for an hour.
- **Given** I signed up through the school's campaign link during the campaign, or with a Google account on the school's registered email domain, **When** onboarding completes, **Then** my membership is confirmed without a code (flagged with its method; staff can revoke it).
- **Given** my membership is unconfirmed, **When** I try to join, publish or apply, **Then** the sheet «Подтверди школу» opens, and I appear in «Ученики › Ждут подтверждения» for staff.

**US-PRIV-03 · Decide whether committees can find me** · Must · P2 · ROLE4, N9
As Аружан I want to decide whether universities can see my verified portfolio so that sharing is my choice.
- **Given** I am in grades 9–11, **When** I switch on «Показывать приёмным комиссиям», **Then** it turns on only if a guardian consent is on file (school setting, on by default; §8.6); otherwise I see «Нужно согласие родителей. Попроси школу его отметить.» with «Попросить школу» (N-33, at most once a week).
- **Given** visibility is off (the default), **When** a committee member searches, **Then** I never appear, and an old link to my portfolio shows «Ученик скрыл профиль для комиссий.»
- **Given** I switch it on or off, **When** it saves, **Then** the change is audited, and switching off removes me from every shortlist.
- **Given** I am in grades 5–8, **When** I open the privacy settings, **Then** the committee option is not offered.

**US-PRIV-04 · Delete my account** · Should · P2 (P7 extends to certificates) · N9
As a student I want to delete my account so that my data does not stay forever.
- **Given** «Удалить аккаунт», **When** I confirm the sheet «Через 7 дней аккаунт удалится навсегда. До этого можно передумать.», **Then** the account is flagged, I am signed out, and «Отменить удаление» works if I sign in within 7 days.
- **Given** 7 days pass, **When** the daily job runs, **Then** my profile and personal data, signups, hours, solo works and files are deleted, team works pass to the team lead, active coupons become `void`, and my certificates stay as revoked, name-scrubbed records that verify as «Отозван по запросу владельца» (from P7).

**US-PRIV-05 · See who viewed my portfolio** · Should · P5 · ROLE4, N9
As Аружан I want to see which universities opened my portfolio so that sharing feels safe.
- **Given** committee views or exports of my portfolio, **When** I open Приватность › «Кто смотрел мой профиль», **Then** I see institution and date per event.
- **Given** «Как меня видит комиссия», **When** I open it, **Then** my portfolio renders exactly as a committee member sees it.

**US-PRIV-06 · Download my data** · Should · P7 · N9, F5.4
As a student I want a copy of everything stored about me so that I can check it.
- **Given** settings › «Скачать мои данные», **When** I tap it (at most 5 times a day), **Then** a JSON file with my profile, works metadata, signups, hours, certificates and notifications downloads; files are listed with links valid for 10 minutes; the export is audited.

**US-PRIV-07 · Sign out everywhere** · Should · P2 · N9
As a student who lost a phone I want to end every session so that nobody uses my account.
- **Given** settings › «Выйти на всех устройствах», **When** I confirm, **Then** all my sessions end (global sign-out; the exact Supabase call is UNVERIFIED, check the docs) and each device clears its local QR and coupon copies when it next finds itself signed out.

### §6.5 ADM · School and platform administration (P2)

**US-ADM-01 · Approve and revoke teachers of my school** · Must · P2 · ROLE3
As Айдос I want to approve or reject teacher requests so that only real staff get teacher rights.
- **Given** a pending teacher of my school, **When** I tap «Подтвердить» in «Школа › Учителя», **Then** they become verified, get N-31, and the action is audited.
- **Given** I tap «Отклонить», **When** I enter a reason, **Then** they see it with «Отправить заявку снова».
- **Given** a verified teacher, **When** I tap «Отозвать доступ» with a reason, **Then** their teacher tools close on their next request; their initiatives keep the teacher as curator of record, and I edit them, mark attendance and confirm their lists as the school_admin (§7.4). Moving the curator role to another person is Stage 2 (no RPC in docs/03).

**US-ADM-02 · Give a student the coordinator status** · Must · P2 · ROLE5, L3
As Айдос I want to grant a student scanner rights for an event or the launch so that they can mark people.
- **Given** a student of my school, **When** I (school_admin) choose a scope (`school`, `initiative` or `campaign`) and an end time, **Then** a grant exists and the student gets N-23, the «Сканер» row in Profile and the Home pill «Открыть сканер» while the scope is live.
- **Given** I am the curator of an initiative, **When** I tap «Назначить координатора», **Then** I can grant initiative scope only, ending at most one day after the event.
- **Given** a grant expired or was revoked, **When** the student opens `/scan` or scans, **Then** they see «Сканер только для координаторов» and the server answers `not_authorized`.
- **Given** a `school`-scope grant, **When** its holder scans a launch coupon, **Then** the result is `not_authorized`: campaigns need a `campaign`-scope grant.

**US-ADM-03 · Confirm students of my school** · Must · P2 · N9
As Айдос I want to confirm students who have no school code so that only real students see schoolmates.
- **Given** students with unconfirmed membership, **When** I open «Школа › Ученики › Ждут подтверждения», **Then** I see display name, legal name, grade and sign-up date, and can «Подтвердить» or «Не наш ученик» (`verify_student_membership(p_user_id, false)`, docs/03 Δ2: the student leaves the queue; no notification; their «Подтверди школу» card says the school did not find them, and they can still enter a code).
- **Given** a confirmed student (any method), **When** I tap «Отозвать подтверждение», **Then** membership and any coordinator grants end.
- **Given** «Новый код школы», **When** I confirm, **Then** a new 6-character code shows once, the old code stops working, and existing members stay confirmed.

**US-ADM-04 · Record guardian consent** · Must · P2 · N9, ROLE4
As Айдос I want to record parents' consent so that students can open their portfolio to universities lawfully.
- **Given** a student of my school, **When** I tick «Согласие родителей получено», pick the method (бумажная форма школы · ученику уже 18) and optionally enter the guardian's name and contact, **Then** time, method and my ID are stored, and the student gets N-25 «Согласие отмечено. Включить показ для комиссий?».
- **Given** I withdraw consent, **When** it saves, **Then** the student's committee visibility turns off and they leave every shortlist.

**US-ADM-05 · Set up schools and deputy principals** · Should · P2 · ROLE3
As the admin I want to add schools and promote deputy principals so that a new school can start. (The seed covers BINOM for the pilot.)
- **Given** `/admin/schools`, **When** I add a school (names RU/KK/EN, city, optional student email domains), **Then** it appears in the onboarding school list with its own school code.
- **Given** a verified teacher, **When** I promote them to school_admin (or demote them), **Then** «Школа» appears (or disappears) in their Profile and rail, and they get N-40.

**US-ADM-06 · Issue committee invite codes** · Must · P2 · ROLE4
As the admin I want to invite universities so that committee access stays controlled.
- **Given** `/admin/invites`, **When** I create a code with institution, number of uses and expiry, **Then** the code `KOM-XXXX-XXXX` shows once to copy, and the list shows institution, uses left and expiry.
- **Given** I revoke a code or a committee member, **When** it saves, **Then** the code stops working, the member loses access on the next request, and their shortlists are deleted.

### §6.6 VOL · Volunteering (P3)

**US-VOL-01 · Find an action that fits my week** · Must · P3 · F2.1
As a student I want to filter initiatives by date, format and free places so that I find one that fits.
- **Given** published initiatives, **When** I pick «Эта неделя» and «Есть места», **Then** only initiatives this week (Monday–Sunday, Asia/Almaty) with free places remain, and the filters live in the URL.
- **Given** the filter sheet, **When** I set dates, format (Офлайн · Онлайн · Гибрид), places (Любые · Есть свободные · 10 и больше) or organiser (Учителя · Школа · Ученики), **Then** the feed updates and active filters show as chips.
- **Given** no matches, **When** filters apply, **Then** «Ничего не нашли» + soft «Сбросить фильтры».

**US-VOL-02 · See actions for my interests first** · Should · P3 · F2.1
As Аружан I want actions about animals and ecology first so that I do not scroll past things I do not care about.
- **Given** I chose interests, **When** I open Home «Для тебя» or the feed's default order, **Then** initiatives whose category matches come first, then by date; with no interests, by date.

**US-VOL-03 · Join in one tap** · Must · P3 · F2.2, FLOW2
As a student I want to join with one tap so that I do not fill in forms.
- **Given** a published initiative of my school with free places and my grade allowed, **When** I tap «Записаться», **Then** I am `registered` atomically, the button becomes the tag «Ты в списке», the places counter drops by one, and N-01 arrives in-app within 5 s (Telegram from P7).
- **Given** two students tap for the last place at the same moment, **When** both requests arrive, **Then** exactly one is `registered` and the other is `waitlisted` (or sees «Мест нет» when the waitlist is off).
- **Given** my membership is unconfirmed, **When** I tap «Записаться», **Then** the sheet «Подтверди школу» opens and nothing is written.

**US-VOL-04 · Wait for a place** · Must · P3 · F2.2
As a student I want to join a waitlist so that I get a place if someone cancels.
- **Given** a full initiative with the waitlist on, **When** I tap «В лист ожидания», **Then** I am `waitlisted` and see «Место в очереди: 3».
- **Given** a registered student cancels more than 2 h before the start, **When** the cancellation commits, **Then** the first waitlisted student becomes `registered` and gets N-03; within 2 h of the start nobody is promoted automatically.

**US-VOL-05 · Cancel my spot** · Must · P3 · F2.2
As a student I want to cancel so that the place goes to someone else.
- **Given** I am registered and the event has not started, **When** I confirm «Отменить запись», **Then** my signup is `cancelled`, the waitlist moves per US-VOL-04, and no penalty or public mark is recorded.
- **Given** the event has started, **When** I open it, **Then** cancelling is no longer offered.
- **Given** I cancelled, **When** I tap «Записаться» again, **Then** I join again (at the end of the waitlist if full).

**US-VOL-06 · Publish a volunteer initiative** · Must · P3 · F2.1, FLOW3
As Гульнара I want to publish an action with date, format, places and hours so that students can join.
- **Given** the builder, **When** I fill title, description, category, date, start time, duration (= hours credited), place (в школе / вне школы) or online link, format, and optionally capacity, grades, waitlist (on by default), visibility (школа / витрина) and partner, and tap «Опубликовать», **Then** it is `published`, appears in the school feed (and on `/explore` when «витрина»), and the school's verified students get N-07 within the daily cap.
- **Given** capacity is empty, **When** students join, **Then** there is no limit and no waitlist.
- **Given** place «вне школы», **When** I publish, **Then** I must tick «Взрослый будет на месте».
- **Given** I am a school_admin, **When** I set «Организатор: школа», **Then** cards show the school's name instead of mine.

**US-VOL-07 · Propose my own initiative** · Should · P3 · F2.1
As a student I want to propose an action so that my idea can happen with a teacher's support.
- **Given** the proposal form, **When** I send it, **Then** it is `pending_approval`, visible only to me and my school's teachers, and I see «Ждёт одобрения учителя»; I can have at most 2 pending proposals.
- **Given** a teacher returned it, **When** I open it, **Then** I see the reason and «Исправить и отправить снова».

**US-VOL-08 · Approve a student's proposal** · Should · P3 · F2.1
As a teacher I want to approve or return proposals so that every published action has an adult curator.
- **Given** a pending proposal, **When** I tap «Одобрить», **Then** it is `published` with me as curator, the card reads «Предложил ученик · куратор {имя}», the student gets N-09, and the approval sheet offers «Дать организатору статус координатора» (initiative scope).
- **Given** I tap «Вернуть с комментарием», **When** I pick a template or write a reason, **Then** it returns to draft and the student gets N-10 with the reason.
- **Given** no decision for 3 days, **When** the daily job runs, **Then** the preferred curator (else the school_admins) gets one reminder (N-38).

**US-VOL-09 · Show my participant QR** · Must · P3 · F2.3, F6.3
As a student I want my own QR so that the organiser marks me fast.
- **Given** I am signed in, **When** I open `/me/qr`, **Then** a QR (≥ 240 px, quiet zone, ink on white) encodes an opaque token (never my ID or name) above my display name and grade.
- **Given** I viewed it once online, **When** I open `/me/qr` offline, **Then** the same QR shows from local storage with «Показан сохранённый код».
- **Given** I tap «Обновить код» and confirm, **When** it saves, **Then** the old token stops working everywhere.

**US-VOL-10 · Mark attendance from a list** · Must · P3 · F2.3
As an organiser I want to tick attendees in a searchable list so that I can mark without a camera.
- **Given** my initiative, from 1 h before the start until 14 days after the end, **When** I tick a participant, **Then** the signup becomes `attended` with method `manual` (method values: docs/03), who and when, and the counter updates; unticking before confirmation reverts it.
- **Given** the list, **When** I type part of a name, **Then** matching participants filter at once.

**US-VOL-11 · Mark attendance by scanning** · Must · P3 · F2.3
As an organiser I want to scan participant QRs so that a queue of 40 students takes minutes.
- **Given** scan mode on `/teacher/initiatives/[id]`, **When** I scan a registered participant, **Then** the row turns «На месте» within 1 s on 4G, with a haptic tick where supported.
- **Given** the QR of a student who is not registered, **When** scanned, **Then** «Нет в списке. Добавить?»; a token from another school or a coupon QR, **Then** «Код не подходит»; an already marked one, **Then** «Отметка уже есть: {время}».

**US-VOL-12 · Add a walk-in** · Should · P3 · F2.3
As an organiser I want to add a student who came without signing up so that their hours still count.
- **Given** «Добавить участника» or an unknown scan, **When** I confirm, **Then** while places remain, a signup is created as `attended` (method `walk_in`); a coordinator can add walk-ins only in this case.
- **Given** the initiative is full and I am the curator (or a school_admin), **When** I add a walk-in, **Then** the sheet «Добавить место и отметить» raises `capacity` by one and then marks the student; the database never allows more signups than `capacity` (`initiatives_capacity_ck`), and raising it at the event never promotes the waitlist (no automatic promotion within 2 h of the start, §7.2).

**US-VOL-13 · Confirm the participant list** · Must · P3 · FLOW3, F1.2, F2.3
As Гульнара I want one action that confirms who came so that hours appear automatically.
- **Given** the event has ended, **When** I tap «Подтвердить список ({n})» and then «Подтвердить» on the summary sheet, **Then** in one transaction (`confirm_attendance`) attended signups get `hours_ledger` rows (default = duration; per-person changes need a reason; at most 8 h per student per day) and one certificate each (`volunteer_hours` when the hours are > 0, else `participation`; §7.12), unmarked registered signups become `no_show`, the initiative becomes `completed`, each attendee gets N-08, and the page reads «Грамоты выданы: {n}».
- **Given** a double tap or a retry, **When** the second request arrives, **Then** nothing is duplicated (one certificate per signup).
- **Given** the list is confirmed, **When** anyone but a school_admin tries to change it, **Then** it is read-only; a school_admin may correct it for 7 days with a reason.
- **Given** I am an attendee, **When** the confirmation commits, **Then** `/me/certificates` lists the certificate (kind, title, date, code) from P3; the detail sheet arrives in P5, the PDF and `/verify` in P7 (§7.12).

**US-VOL-14 · See my volunteer hours** · Must · P3 · F1.2
As Аружан I want a history of my hours so that I can prove them.
- **Given** confirmed and unconfirmed attendances, **When** I open `/me`, **Then** I see the school-year total, the lifetime total and a row per initiative with date, hours, curator and the tag «Подтверждено» or «Ждёт подтверждения».
- **Given** the hours card on Home, **When** it renders, **Then** pending hours show as a separate lilac segment «Ждёт подтверждения: 3 ч».

**US-VOL-15 · Change or cancel an initiative** · Should · P3 · F2.1, F5.2
As an organiser I want to change the time or cancel so that participants know.
- **Given** participants exist, **When** I change date, time or place, **Then** registered and waitlisted students get N-04 with the change and a one-tap «Отменить запись»; their spots are kept.
- **Given** I cancel with a reason, **When** I confirm, **Then** every signup becomes `cancelled`, everyone gets N-05, and the page shows «Акция отменена».

**US-VOL-16 · See everything before joining** · Must · P3 · F2.1, F2.2
As a student I want the details on one page so that I know what I sign up for.
- **Given** `/volunteer/[id]`, **When** it opens, **Then** I see title, date and time, place or link, format, curator («Предложил ученик» when proposed), places bar «14 из 20», hours, description, what to bring, grade limits and the cancellation rule.
- **Given** it overlaps another of my signups, **When** I tap «Записаться», **Then** a warning «В это время у тебя уже есть «{название}».» offers «Всё равно записаться».
- **Given** my grade is outside the limits, **When** I open it, **Then** the action is disabled with «Для {от}–{до} классов».

**US-VOL-17 · Scan participants as a coordinator** · Must · P3 · ROLE5, F2.3
As Тимур with a grant I want to mark participants with my phone so that the organiser is not alone at the door.
- **Given** an initiative-scope or school-scope grant live today, **When** I open Home, **Then** the ink pill reads «Открыть сканер», and `/scan` opens in mode «Участники» for that initiative (a picker when there are several).
- **Given** I scan participants, **When** results come back, **Then** they behave as US-VOL-11 and each mark records me; I cannot mark myself, confirm the list or change hours.
- **Given** no network, **When** I try to scan, **Then** the full-screen «Нет сети — сканер на паузе» blocks scanning until the connection returns.

**US-VOL-18 · Report an error in my hours** · Should · P3 · F1.2
As a student I want to flag wrong hours so that they get fixed.
- **Given** a confirmed hours entry, **When** I tap «Сообщить об ошибке» and write ≤ 300 characters, **Then** the curator (after 7 days, the school_admin) gets N-29 with a link to my row.

### §6.7 NOTIF · Notifications (P3, P7)

**US-NOTIF-01 · Get in-app notifications** · Must · P3 · F5.2
As a student I want a bell with my updates so that I do not miss anything.
- **Given** a notification for me, **When** it is created, **Then** the bell shows a dot after the next refresh (on navigation, on focus, or every 30 s while visible; no per-user realtime channel), `/notifications` lists it with icon, text, time and a deep link, and opening it marks it read.
- **Given** «Прочитать все», **When** I tap it, **Then** all are marked read.

**US-NOTIF-02 · Choose what reaches me in Telegram** · Must · P7 · F5.2, N9
As a student I want to switch notification types on and off so that I am not spammed.
- **Given** settings › Уведомления, **When** I toggle a type (новые акции для меня · мои записи · напоминания · проверка работ · заявки в команды · грамоты · дайджест), **Then** it applies from the next event; in-app notifications stay on; quiet hours 22:00–08:00 show as a fact, not a toggle.

**US-NOTIF-03 · Be reminded before an event** · Should · P7 · F5.2, F6.2
As a student I want a reminder the day before and 2 h before so that I do not forget.
- **Given** I am registered, **When** it is 18:00 the day before or 2 h before the start, **Then** I get N-06 in-app and in Telegram with the place and a «Мой QR» button; a reminder that would land in quiet hours is skipped.

**US-NOTIF-04 · Get one weekly digest** · Should · P7 · G3, F5.2
As a student I want one Sunday message so that I keep up without daily pings.
- **Given** the digest is on and something is new, **When** Sunday 18:00 comes, **Then** one Telegram message (N-27) lists up to 5 lines (new actions for my interests, my status changes, open team roles for my skills) with one button «Открыть Qadam»; nothing is sent when nothing is new. Teachers get N-41.

---
### §6.8 WORK · Projects and research (P4)

**US-WORK-01 · Start a work in the builder** · Must · P4 · F3.1
As Аружан I want a builder with title, description, subject and tags so that my research is presented properly.
- **Given** `/projects/new`, **When** I choose «Проект» or «Ресерч» and type a title, **Then** a `draft` exists and autosaves every 5 s and on blur; leaving asks «Сохранить черновик?» only when changes are unsaved.
- **Given** required fields are missing, **When** I tap «Отправить на проверку», **Then** each is marked inline and the page scrolls to the first: title 5–160 characters, description ≥ 100 characters, a subject, ≥ 1 file or link.
- **Given** subject and tags, **When** I pick them, **Then** the subject is one from the school list and tags are at most 5 (≤ 30 characters each).

**US-WORK-02 · Attach files and links** · Must · P4 · F3.1, N4
As a student I want to upload documents and photos and add video or repository links so that the teacher sees everything.
- **Given** a PDF, DOCX, PPTX, XLSX, JPG, PNG or WebP file up to 20 MB, **When** I add it, **Then** it uploads from the browser straight to Storage with a progress bar, and I can rename, reorder and remove it and set an image as cover; at most 20 files per work and 100 MB per student.
- **Given** a photo, **When** it uploads, **Then** it is compressed in the browser (long side 1920 px) and its EXIF and GPS data are removed.
- **Given** a disallowed type or size, **When** I pick it, **Then** «Этот файл не подойдёт: {причина}» and nothing uploads; a dropped connection offers «Повторить» per file.
- **Given** a link, **When** I paste it, **Then** it must start with `https://`, shows its domain, and is stored as a link (video and repositories are never embedded in the MVP); at most 10 links.

**US-WORK-03 · Sign each work my way** · Must · P4 · N5
As a student I want to choose pseudonym, name or anonymous for each work so that I decide how I appear.
- **Given** the signature control («Псевдоним» · «Имя Ф.» · «Анонимно», pre-set from my default), **When** I pick one, **Then** the school feed and the showcase show that label; teachers always see my legal name.
- **Given** pseudonym or anonymous and attached files, **When** I submit, **Then** I must tick «В файлах нет моей фамилии».
- **Given** I am in grades 5–8, **When** the work is public, **Then** the rule of US-PRIV-01 applies automatically.

**US-WORK-04 · Choose who can see the work** · Must · P4 · N6, N9
As a student I want to choose «Только я», «Школа» or «Открытая витрина» so that sharing is my decision.
- **Given** «Открытая витрина» on an unreviewed work, **When** I save, **Then** the note «Появится на витрине после проверки» shows and the work stays off `/explore` until it is `reviewed`.
- **Given** «Только я», **When** the work is reviewed, **Then** only I, my team and school staff see it; committees never do.
- **Given** a school_admin hid my work (moderation), **When** I open it, **Then** I see the reason in a banner. Staff cannot change my visibility setting (lowering it is Stage 2).

**US-WORK-05 · Send a work for review** · Must · P4 · F3.4
As a student I want to send my work to a teacher so that it becomes verified.
- **Given** a complete draft, **When** I confirm «Отправить на проверку» on the sheet (reviewer = my chosen supervisor, else the school pool), **Then** the status becomes `submitted` («На проверке»), the supervisor (else the school_admins) gets N-35, and I see the first-submit celebration once.
- **Given** a team work, **When** any member submits, **Then** the whole team sees the status, and on `reviewed` every member gets the work in their portfolio with their role.
- **Given** the work is still `submitted`, **When** I tap «Отозвать с проверки», **Then** it returns to `draft`.

**US-WORK-06 · Fix and resubmit** · Must · P4 · F3.4
As a student I want to see what to change and resubmit so that I can reach «Проверено».
- **Given** `needs_revision`, **When** I open the work, **Then** the lilac feedback card shows reviewer, comment and mark, and «Доработать» opens the editor; resubmitting sets `submitted` with the round + 1 and keeps the review history.

**US-WORK-07 · Follow my work's status** · Must · P4 · F3.4
As a student I want a status timeline so that I know where my work is.
- **Given** my work, **When** I open it, **Then** I see the timeline Черновик → На проверке → Нужна доработка · раунд n → Проверено with dates, and the primary action that matches the status (§7.6).
- **Given** status `reviewed`, **When** I try to edit the content, **Then** I see «Чтобы изменить проверенную работу, попроси учителя вернуть её на доработку.»; signature and visibility stay editable.

**US-WORK-08 · Browse my school's works** · Should · P4 · G5
As a student I want to see verified works of my school so that I get ideas and find teams.
- **Given** «Проекты › Работы», **When** I filter by type and subject, **Then** I see `reviewed` works of my school with visibility `school` or `public`, with author labels and no marks.

**US-WORK-09 · Check formatting with an assistant** · Stage-2 · — · P2.4
As a student I want an assistant to check my paper's formatting before I submit so that I fix it early. No UI in the MVP; §13 lists what the MVP keeps ready.

### §6.9 TEAM · Teams (P4)

**US-TEAM-01 · Open a team call** · Must · P4 · F3.2
As a student I want to list the roles my project needs so that the right people apply.
- **Given** my work (not anonymous) or my hackathon team, **When** I add roles (preset chips or custom ≤ 30 characters, count 1–3, one line each) and tap «Открыть набор», **Then** the team appears in «Проекты › Команды» with open roles; a project team has at most 8 people, a hackathon team the hackathon's min–max.
- **Given** all roles are filled, or I tap «Закрыть набор», **When** it saves, **Then** the call shows «Команда собрана» and stops taking applications.

**US-TEAM-02 · Apply to a team** · Must · P4 · F3.2
As Ерасыл I want to apply for a role with a short message so that the lead knows why I fit.
- **Given** an open role in a team of my school, fewer than 5 pending applications of mine and none to this team, **When** I send «Подать заявку в команду» with a message ≤ 300 characters, **Then** it is `pending`, the lead gets N-15, and I see «Заявка отправлена».
- **Given** the message contains a URL, an email or a phone number, **When** I send it, **Then** it is refused with «Без ссылок и контактов — познакомитесь в школе.»
- **Stage 2 (not in the MVP):** expiring an application after 14 days without a decision; docs/03 §12.7 has no expiry job. In the MVP a pending application stays until the lead decides or I tap «Отозвать заявку».

**US-TEAM-03 · Accept or decline applicants** · Must · P4 · F3.2
As a team lead I want to accept or decline applications so that the team forms.
- **Given** a pending application, **When** I accept, **Then** the applicant becomes a member, the role count fills, and they get N-16 «Тебя приняли в команду «{команда}»».
- **Given** a pending application, **When** I decline, **Then** only the applicant sees «Команда выбрала другого участника. Посмотри другие команды.»; nobody else ever sees declines.

**US-TEAM-04 · Leave a team or hand over the lead** · Should · P4 · F3.2
As a member I want to leave a team cleanly so that the team can replace me.
- **Given** I am a member, **When** I tap «Выйти из команды», **Then** my role reopens; a lead must «Передать лидерство» first.
- **Given** the team is registered for a hackathon that has left `registration_open`, **When** anyone opens the team, **Then** accept, leave and remove are hidden («После старта хакатона состав команды не меняется.»); organiser edits are Stage 2.

### §6.10 HACK · Hackathons (P4, P7)

**US-HACK-01 · Announce a hackathon** · Must · P4 · F3.3
As a teacher I want to announce a hackathon with dates, rules and team size so that students can prepare.
- **Given** `/teacher/hackathons?new=1`, **When** I fill title, description (the rules go here), registration deadline, start, end, final-upload deadline, team size min–max (default 2–5), an optional partner and visibility (школа / витрина) and publish, **Then** it is `announced` or `registration_open`, appears in «Проекты › Хакатоны», and the school's verified students hear about it within the daily cap (N-18). A separate rules PDF is Stage 2 (`hackathons` has no file column). Grade limits are Stage 2 (`hackathons` has no grade columns).

**US-HACK-02 · Register our team** · Must · P4 · F3.3
As a team lead I want to register my team so that we can take part.
- **Given** `registration_open` and a team between min and max members, **When** I tap «Зарегистрировать команду» and confirm the member list, **Then** the team is registered and members get N-17; a student can be in only one team per hackathon, and a team in only one hackathon.
- **Given** the registration deadline passed, **When** I open the page, **Then** registration is closed with a factual message.

**US-HACK-03 · Upload final materials** · Must · P4 · F3.3, N4
As a team member I want to upload our presentation, repository and video so that the organiser can judge.
- **Given** `in_progress` and before the deadline, **When** members add files (PDF, PPTX, images), a repository link, a video link and a short description, and the lead taps «Отправить финальные материалы», **Then** the submission locks with a timestamp that every member sees on `/hackathons/[id]` (no notification: `submit_hackathon_materials` sends none).
- **Given** the deadline passed, **When** anyone opens the upload, **Then** «Приём материалов закрыт».

**US-HACK-04 · Manage teams and materials as the organiser** · Must · P4 · F3.3
As the organising teacher I want to see teams and their materials so that I can run the event.
- **Given** my hackathon, **When** I open `/hackathons/[id]`, **Then** an organiser panel lists registered teams with members, submission status and time, lets me download materials, and moves the status forward (registration_open → in_progress → judging → finished) through a confirm sheet.
- **Given** teams below the minimum size, **When** I tap «Начать», **Then** the sheet lists them with a warning.

**US-HACK-05 · Finish with results and certificates** · Should · P7 · F3.3, F4.1
As the organiser I want to publish places and issue certificates in one action so that teamwork counts.
- **Given** `judging`, **When** I set places 1–3 by team and tap «Завершить и выдать грамоты», **Then** the hackathon is `finished`, every member of every team with a final submission gets a `hackathon` certificate, places 1–3 also get `award`, each exactly once, members get N-20, and teams see the results.

**US-HACK-06 · Judge with a jury and ratings** · Stage-2 · — · P2.1
As a jury member I want to score teams on criteria so that results are fair. No UI in the MVP; §13 lists what the MVP keeps ready.

### §6.11 SHOW · Guest showcase (P4)

**US-SHOW-01 · Browse the showcase as a guest** · Must · P4 · ROLE1, N6
As a guest I want to browse verified works and public actions so that I see what the school does.
- **Given** `/explore`, **When** I filter by «Проекты», «Ресерчи», «Волонтёрство» or «Хакатоны», **Then** I see only reviewed public works, public initiatives and public hackathons, with author labels per signature, no marks, no participant names, no profile links, and every page `noindex`.
- **Given** the search field on `/explore`, **When** I type ≥ 2 characters, **Then** results come only from those public items.

**US-SHOW-02 · Open a public initiative and sign up** · Must · P4 · ROLE1, F2.1
As a parent I want to see an action my son could join so that I know what it is.
- **Given** `/explore/initiatives/[id]`, **When** I tap «Записаться» as a guest, **Then** I see «Записаться могут ученики школы» and continue to `/signup?role=student&src=showcase` with `next` set to the initiative.
- **Given** the initiative is cancelled or past, **When** I open it, **Then** a banner says so and «Записаться» is hidden.

**US-SHOW-03 · Read a public hackathon announcement** · Should · P4 · ROLE1, F3.3
As a guest I want to read a hackathon announcement so that I understand the event.
- **Given** a hackathon marked «витрина», **When** I tap its card on `/explore`, **Then** a sheet shows title, dates, team size and partners, and after it finished the results by team name only.

### §6.12 MOD · Moderation (P4, P5)

**US-MOD-01 · Report something wrong** · Should · P4 · N9
As a student I want to report a work, team call, initiative or hackathon so that adults can act.
- **Given** an item that is not mine, **When** I tap «Пожаловаться» and pick a reason (Личные данные · Травля или угроза · Плагиат · Неуместное содержимое · Спам · Другое) with optional text ≤ 300 characters, **Then** a report exists; from P5 (Δ5) school_admins get N-39 and a reported **work** leaves the public showcase at once until a decision (`public_hold`); an initiative, team call or hackathon stays visible until a school_admin acts on it (§7.9); the reported person never learns who reported.
- **Given** I already sent 10 reports today, **When** I try another, **Then** «Слишком много жалоб за сегодня. Попробуй завтра.»
- **Given** the report form, **When** it opens, **Then** it shows «Если кому-то грозит опасность прямо сейчас — скажи взрослому в школе.»

**US-MOD-02 · Handle reports** · Should · P5 · N9
As Айдос I want a queue of reported items so that I can hide or keep them.
- **Given** a reported work in «Школа › Жалобы», **When** I choose «Скрыть», **Then** the work is hidden from everyone except its author and staff (`moderate_work`), and the author sees the reason; «Оставить» closes the report and the reporter gets N-26 «Мы посмотрели. Спасибо.»
- **Given** a reported initiative, team call or hackathon, **When** I open the report, **Then** it links to the item and offers «Оставить» only; I act with the item's own controls (cancel the initiative with a reason; edit or make the hackathon school-only) and then close the report. A «Скрыть» for these items is Stage 2 (`moderate_work` and Δ5 cover works only).
- **Given** three reports on a work from different people, or one «Личные данные» report from a teacher, **When** it arrives, **Then** the work also leaves the school feed until a decision (Δ5).
- **Given** a «Травля или угроза» report, **When** it is created, **Then** school_admins get it at once in-app and (from P7) in Telegram, ignoring quiet hours.

### §6.13 TCH · Teacher cabinet (P5)

**US-TCH-01 · Start from an inbox that says what to do** · Must · P5 · FLOW3
As Гульнара I want one inbox with works to review, proposals to approve and lists to confirm so that I do not hunt for tasks.
- **Given** pending items, **When** I open `/teacher`, **Then** cards show counts and the oldest waiting age: «Ждут проверки», «Предложения учеников», «Подтвердите участников» (ended, unconfirmed), «Сегодня» (my events today), «Ученики ждут подтверждения»; school_admins also see «Новые учителя» and «Жалобы».
- **Given** the ink pill, **When** I tap it, **Then** it opens the most urgent item: the oldest review, else the oldest list to confirm, else «Создать акцию».
- **Given** nothing is pending, **When** I open the inbox, **Then** «Всё сделано.» + «Новые работы и заявки появятся здесь.»

**US-TCH-02 · Work through the review queue** · Must · P5 · F3.4
As a teacher I want to filter submitted works so that I review what is mine first.
- **Given** «Ждут», **When** I filter by type, subject, grade and round, **Then** only `submitted` works of my school match, oldest first; «Мои» lists works where I am the chosen supervisor; «Готово» lists my decisions.

**US-TCH-03 · Review a work in one screen** · Must · P5 · F3.4, N5
As a teacher I want files, mark, comment and decision on one screen so that reviewing is fast.
- **Given** a submitted work, **When** I pick a mark 1–5 and tap «Принять работу», **Then** the status is `reviewed`, a `work_reviews` row stores mark, comment, reviewer and time, and the student and team get N-11.
- **Given** I tap «На доработку» with an empty comment, **When** I submit, **Then** the comment is required; with a comment the status is `needs_revision` and N-12 goes out.
- **Given** another teacher decided first, **When** I submit, **Then** I see «Работа уже проверена: {имя}.» and nothing changes.
- **Given** the screen opens, **When** files load, **Then** PDF and images render inline, DOCX, PPTX and XLSX download, and previous rounds show what changed.

**US-TCH-04 · Record a project defence** · Must · P5 · F4.1
As a teacher I want to tick «Защита проведена» with a date so that the student gets a defence certificate automatically.
- **Given** a work I am accepting or that is already `reviewed`, **When** I tick «Защита проведена» and save a date, **Then** `defended_at` is set once and a `project_defense` certificate row is created for the author and each team member (PDF from P7).

**US-TCH-05 · Confirm participants from the inbox** · Must · P5 · FLOW3, F4.1
As Гульнара I want the inbox to bring me the lists that wait for confirmation so that certificates go out without my hunting for them.
- **Given** ended initiatives that I curate (or, as a school_admin, any of the school's) without a confirmation, **When** I open the inbox card «Подтвердите участников», **Then** they are listed oldest first and each opens the confirmation of US-VOL-13; after it commits the card's count drops and the initiative reads «Грамоты выданы: {n}».
- **Given** the confirmation, **When** it commits, **Then** each attendee holds one certificate (`volunteer_hours` when the hours are > 0, else `participation`) with a unique `QDM-XXXX-XXXX` code and a snapshot (school, partners, hours, title, confirming teacher); the rows exist from P3 (§7.12), and this story adds only the inbox path.
- **Given** the confirmation is retried, **When** it commits again, **Then** no certificate is duplicated.
- **Stage 2 (no UI in the MVP):** a «Написать спасибо всем участникам» message on the summary sheet; `confirm_attendance` has no message parameter.

**US-TCH-06 · Reopen a reviewed work** · Should · P5 · F3.4, N9
As a teacher I want to send a reviewed work back so that a problem (for example personal data in a file) gets fixed.
- **Given** a `reviewed` work of my school, **When** I tap «Вернуть на доработку» with a comment, **Then** it becomes `needs_revision`, leaves the showcase and the school feed, and the student gets N-12.

### §6.14 COM · Committee (P5)

**US-COM-01 · Search students by what they did** · Must · P5 · F1.3, FLOW4
As Динара I want to filter by direction, skills, research topics and confirmed achievements so that I find strong applicants.
- **Given** opted-in students, **When** I combine filters (направление, навыки, темы исследований, подтверждённые достижения, класс 9–11, школа, часы ≥ 10 / 25 / 50), **Then** results include only students with `committee_visible = true` and at least one verified item, ordered by relevance, then certificates, hours and name (`committee_search`; sorting by hours or recency is Stage 2, P2.2).
- **Given** a result row, **When** it renders, **Then** it shows the display name («Аружан С.»), grade, school, avatar preset, counts of verified research and projects, confirmed hours and certificates, and the top skills. The legal full name appears only on the audited portfolio page (US-COM-02).

**US-COM-02 · Open a verified portfolio** · Must · P5 · FLOW4, ROLE4, F1.3
As a committee member I want a portfolio of verified items only so that I can trust it.
- **Given** an opted-in student, **When** I open `/committee/students/[id]`, **Then** I see «Профиль подтверждён школой», reviewed works (files, reviewer, date, «Защищено»), confirmed hours per initiative, certificates with codes, skills and interests; never drafts, marks, comments, unconfirmed hours or contacts.
- **Given** I open it, **When** the page loads, **Then** an audit entry (institution, student, time, action) is written.
- **Given** the student switched visibility off, **When** I open an old link, **Then** «Ученик скрыл профиль для комиссий.»

**US-COM-03 · Keep a shortlist** · Should · P5 · FLOW4
As a committee member I want to shortlist students with a private note so that I can compare later.
- **Given** a student, **When** I tap «В шортлист» and add a note ≤ 200 characters, **Then** they appear in `/committee/shortlist` with my note, visible only to me.

**US-COM-04 · Export a portfolio to PDF** · Must · P5 · F5.4
As a committee member I want a PDF of the verified portfolio so that I can attach it to the applicant's file.
- **Given** a portfolio, **When** I tap «Скачать портфолио (PDF)», **Then** a PDF with verified items, certificate codes and verify URLs downloads with the watermark «Выгружено: {вуз}, {дата}», and the export is audited.

**US-COM-05 · Export a shortlist to a spreadsheet** · Must · P5 · F5.4
As a committee member I want XLSX and CSV so that I can load applicants into our system.
- **Given** my shortlist, **When** I tap «Экспорт (XLSX)» or «Экспорт CSV», **Then** each row holds legal name, grade, school, confirmed hours, number of reviewed works, certificate codes and my note; never email or phone; the export is audited per student.

### §6.15 SRCH · Search, statistics, exports (P5)

**US-SRCH-01 · Search everything from one box** · Must · P5 · F5.1
As any signed-in user I want one search over actions, works, hackathons, teams and (for staff, committees and the admin) people so that I find things fast.
- **Given** a query of ≥ 2 characters in `/search`, **When** I type, **Then** grouped results (Волонтёрство · Работы · Хакатоны · Команды; «Люди» only for verified staff, committee and admin, and staff also find teachers there) appear within 500 ms on 4G for typical queries, match Russian and Kazakh text, and contain only items I may read. Typo-tolerant search is Stage 2 (§13).
- **Given** recent searches, **When** I open `/search`, **Then** they come from this device only; queries never reach analytics.

**US-SRCH-02 · See school numbers** · Must · P5 · F5.3
As Айдос I want participants, works and hours so that I can report to management.
- **Given** «Школа › Статистика», **When** it opens, **Then** I see the school's totals to date from `stats(p_school_id)`: verified students and teachers, unique confirmed participants, confirmed hours, initiatives held, reviewed projects and research, certificates issued, hackathons, DAU / WAU / MAU, and the open queues (works waiting for review, teachers waiting for approval, unconfirmed students, proposals, reports).
- **Given** the admin overview, **When** it opens, **Then** it shows the same numbers per school plus users by role.
- **Stage 2 (P2.2; no UI in the MVP):** a period picker (месяц · четверть · учебный год · свои даты) and «Скачать отчёт (XLSX)»; `stats` takes no dates and docs/03 §16.1 has no statistics export.

**US-SRCH-03 · Download the participant list** · Should · P5 · F5.4
As an organiser I want the list in a spreadsheet so that I can file it.
- **Given** my initiative, **When** I tap «Скачать список (XLSX)», **Then** legal name, grade, status, attendance and hours download; no contacts.

**US-SRCH-04 · Download my own portfolio** · Must · P5 · F5.4, F1.2
As a student I want my portfolio as a PDF so that I can attach it to an application.
- **Given** `/me`, **When** I tap «Скачать портфолио (PDF)», **Then** a PDF with my confirmed hours (school-year and lifetime totals, then per initiative), reviewed works and certificate codes (with verify URLs) downloads in my interface language, without a watermark.
- **Given** I need one document for my hours of the year, **When** I download the portfolio, **Then** its school-year total is that document; a separate yearly hours certificate is Stage 2 (US-CERT-07).

**US-SRCH-05 · Show school life on the portal** · Should · P5 · F5.3, G3
As a visitor I want to see that the school is active so that I trust the platform.
- **Given** aggregate numbers (confirmed hours, reviewed works, initiatives held), **When** every one is ≥ 10, **Then** the portal shows the strip «1 240 часов · 86 работ · 34 акции» on desktop (≥ 1200 px, a white line in the violet panel's quiet zone, docs/02 §7.1); otherwise nothing. Only P5 builds it.

### §6.16 LCH · Launch module: QR + buffet (P6)

**US-LCH-01 · Set up the launch campaign** · Must · P6 · L1, L3
As the admin I want a campaign with item, stock, windows and coordinators so that the launch runs itself.
- **Given** `/admin/campaigns` › «Создать кампанию», **When** I save title (RU/KK/EN), school, slug, item text, buffet location, registration window, redeem window, stock (buffet units − 5 %), eligible role (`student`) and the linked coordinators' initiative, **Then** the campaign exists in test mode with its `/go/[slug]` link.
- **Given** «Координаторы › Добавить координатора», **When** I pick 5 students and 1 reserve, **Then** campaign-scope grants exist that end 2 h after the redeem window closes.
- **Given** the coordinators joined the linked initiative, **When** its curator confirms the list after the event, **Then** their shift counts as volunteer hours (and certificates).

**US-LCH-02 · Show the QR on the big screen** · Must · P6 · L1
As the presenter I want a projector page with a giant QR and live counters so that the hall registers while I talk.
- **Given** `/admin/campaigns/[slug]/screen`, **When** it is open, **Then** the QR to `/go/[slug]` (ink on white, quiet zone 4) fills ≥ 65 % of the screen height, the short URL is printed under it, and the counters (sign-ups, coupons issued with the number left, coupons redeemed; labels in docs/04 §4.1) refresh every 2 s without a reload; no personal data ever appears.
- **Given** the keys F, Q and C, **When** pressed, **Then** fullscreen, QR-only and hide-counters toggle.
- **Given** polling fails for 10 s, **When** it happens, **Then** «Нет связи — цифры могут отставать» shows and the QR stays.

**US-LCH-03 · Register from the hall in under a minute** · Must · P6 · L1, F1.1
As a student in the hall I want a short form so that I get my coupon before the talk ends.
- **Given** `/go/[slug]` in Safari or Chrome, **When** I fill the one form on the landing (first name, last name, grade tiles 5–11, the school row fixed by the campaign, consent) and tap «Продолжить с Google», **Then** after the account chooser `/auth/callback` completes my onboarding with the campaign (`complete_onboarding(…, p_campaign_slug)`: school, membership via the campaign, coupon) and I reach my coupon with a median ≤ 30 s from the scan (docs/03 §5.15).
- **Given** the Google round trip took longer than 15 minutes (the form cookie expired), **When** I land back on `/go/[slug]`, **Then** the form shows again as «Последний шаг» and one submit brings the coupon.
- **Given** a Google-blocking in-app browser, **When** `/go/[slug]` opens, **Then** the open-in-browser sheet replaces the Google button (US-AUTH-11); no email path is offered anywhere on `/go`.
- **Given** the campaign has not opened, is sold out or has closed, **When** I open the link, **Then** the matching state of docs/04 §4.2 shows and creating an account still works.

**US-LCH-04 · Get exactly one coupon after confirming** · Must · P6 · L2, L6
As a student I want my coupon as soon as my account is confirmed so that I can go to the buffet.
- **Given** a confirmed account (Google, or an email confirmed by code or link) inside the registration window with stock left, **When** my profile is complete, **Then** exactly one `active` coupon exists for my account and campaign (issued by `complete_onboarding(…, p_campaign_slug)` when `/auth/callback` finishes a launch sign-up, or by `issue_launch_coupon` for an account that was already onboarded), and I land on `/me/coupon`; repeating the request returns the same coupon.
- **Given** an account made outside `/go` with an unconfirmed email, **When** I claim, **Then** the state «Подтверди почту» sends me to `/login?next=/go/<slug>`; signing in there with the email code confirms the address and the coupon appears on my return (docs/04 §3.2, §4.5).
- **Given** stock is exhausted, **When** I claim, **Then** «Купоны закончились» and no coupon is created.

**US-LCH-05 · Show my coupon, even offline** · Must · P6 · L2, L5
As a student I want a big, clear coupon that works in the basement queue so that the volunteer scans it in a second.
- **Given** an active coupon, **When** I open `/me/coupon`, **Then** a full-violet card shows the QR (`https://<project>.vercel.app/coupon/<token>`, server-rendered, no personal data in it), the backup code `XXXX-XXXX`, «{имя} · {класс} класс», «Действует до {время} · {место}», and keeps the screen awake while visible.
- **Given** I viewed it once online, **When** the network drops, **Then** the card renders from local storage with «Нет интернета — показан сохранённый купон».
- **Given** it is redeemed while the card is open, **When** the next status poll returns (every 4 s for 3 min, then every 15 s), **Then** the card flips to «Купон использован · Погашен сегодня в {время}».

**US-LCH-06 · Scan a valid coupon** · Must · P6 · L3, L4
As Тимур I want a green full screen when a coupon is valid so that I hand over the item without thinking.
- **Given** my live campaign grant and an `active` coupon, **When** I scan it, **Then** one atomic update sets `redeemed` with time and my user ID, a scan row with result `redeemed` is written, and within 1.5 s (p95) I see the green «Купон действителен — выдать позицию» with «{имя} · {класс} класс»; it returns to the camera after 2.5 s or a tap.
- **Given** two volunteers scan the same coupon at the same moment, **When** both requests arrive, **Then** exactly one sees green and the other red.
- **Given** my response was lost and I scan again within 60 s, **When** the server answers `already_used` with `redeemed_by_me`, **Then** I see «Уже выдано тобой в {время}», not the red screen.

**US-LCH-07 · Catch a reused coupon** · Must · P6 · L5
As Тимур I want a red screen for a used coupon so that screenshots do not work twice.
- **Given** a `redeemed` coupon or a screenshot of it, **When** anyone else scans it, **Then** the red «Уже использован» shows «Погашен в {время}» and the scanning volunteer's name, stays until a tap, and a scan row with `already_used` is written; the holder's name is not shown on red.

**US-LCH-08 · Stop mass duplicates** · Must · P6 · L6
As the admin I want one coupon per unique person so that nobody farms coupons.
- **Given** an account already holding a coupon for the campaign, **When** the same person signs in again with the same Google account, the same email or a Gmail variant (dots, `+tags`), **Then** no second coupon is created («На эту почту купон уже выдан»).
- **Given** a coupon was issued and the account was deleted, **When** the person registers again with the same email, **Then** the duplicate check still refuses (hashed claim keys outlive the account for 30 days after the campaign).
- **Given** an existing account whose email is on a disposable domain, **When** it claims, **Then** no coupon is issued (`email_domain_blocked`, Δ6) and the claim shows the docs/04 §4.5 refusal state.
- **Given** strict mode «Только с Telegram» is on (available once P7 links Telegram), **When** an account without a linked Telegram claims, **Then** «Для этой акции купон выдаётся после привязки Telegram.» and one Telegram account can back only one coupon.

**US-LCH-09 · Watch live and handle exceptions** · Should · P6 · L4, F5.3
As the admin I want a live dashboard and manual tools so that I can resolve disputes on the spot.
- **Given** the campaign page, **When** scans happen, **Then** issued, redeemed, repeats blocked, unknown codes, scans in the last 5 minutes and scan time p50/p95 refresh every 5 s, the journal lists time, result and volunteer, and I can find a coupon by holder name and void it with a required reason (the admin can also reinstate), all audited.

**US-LCH-10 · Know why the scanner cannot scan** · Must · P6 · L3
As Тимур I want plain failure screens so that I know what to do.
- **Given** no camera permission, **When** I open `/scan`, **Then** I see how to allow the camera (iPhone and Android steps) and «Ввести код вручную»; the manual sheet accepts the 8-character code (O→0, I/L→1 while typing); more than 30 typed codes a minute return `rate_limited`, and the scanner shows the slow-down screen «Слишком много проверок» (the `redeem_coupon_short` bucket, 30 per minute, docs/03 §8.12; copy in docs/04 §4.8).
- **Given** no network, **Then** «Нет сети — сканер на паузе» blocks scanning; **given** the campaign is closed or outside its redeem window, **Then** «Акция завершена» with the time; **given** an unknown code, the registration QR or a void coupon, **Then** the matching red screens of §7.13; **given** my own coupon, **Then** «Свой купон погасить нельзя — попроси другого волонтёра.»

**US-LCH-11 · Rehearse before launch day** · Must · P6 (tooling), P7 (dry run) · D7
As the owner I want a load test and a dry run so that the launch does not fail in front of the school.
- **Given** a test campaign on staging, **When** the load tests LT-1…LT-4 of docs/04 §8 run (exactly-once redemption burst, claim race at the stock cap, auth burst from one IP, polling soak), **Then** each passes the criteria of docs/04 §8.7, which own the numbers (docs/03 §19.6); zero double redemptions is a P0 gate.
- **Given** the D7 rehearsal with 5 coordinators and about 20 testers, **When** the drills of docs/04 run, **Then** every P0 item passes before the switch to live.

**US-LCH-12 · Coupon page for a normal camera** · Must · P6 · L4, L5
As anyone who scans a coupon with the phone camera I want a harmless page so that nothing happens by accident.
- **Given** anyone opens `/coupon/[token]`, **When** it loads, **Then** it never redeems; a stranger sees «Это купон Qadam. Погасить его может только волонтёр-координатор у буфета.» with the campaign title only (no owner, no status).
- **Given** the owner opens it signed in, **When** it loads, **Then** they are redirected to `/me/coupon`.
- **Given** a signed-in coordinator of that campaign opens it (the iPhone camera fallback), **When** they tap «Погасить», **Then** the same redemption and full-screen result as the scanner follow.

**US-LCH-13 · Test mode, probe coupon and reset** · Must · P6 · D7, L4
As the admin I want to rehearse on the real system without polluting the live numbers.
- **Given** test mode, **When** anything happens, **Then** the presenter screen, `/go`, coupons and scan results carry the test marking («Тестовый режим», «ТЕСТ») and stats count test rows only.
- **Given** «Создать тестовый купон», **When** coordinators scan it, **Then** the first scan is green and the rest red; the probe never counts in live numbers.
- **Given** «Перевести в боевой режим», **When** I confirm «Удалим тестовые данные: {n} купонов и {m} сканов. Это нельзя отменить.», **Then** test coupons and scans are deleted, counters restart at zero, and accounts stay.

**US-LCH-14 · Finish my profile after the event** · Should · P6 · N3, F1.1
As a student who registered at the launch I want to complete my profile later so that the queue stays short.
- **Given** I registered through `/go/[slug]`, **When** I open Home after the event, **Then** the card «Закончи профиль — 30 секунд» opens the skipped onboarding steps (interests, signature, visibility); until then the defaults apply (pseudonym, school only).

### §6.17 CERT · Certificates (P3, P5, P7)

**US-CERT-01 · Get a certificate automatically** · Must · P3 (rows), P5 (detail sheet), P7 (PDF, verify link) · F4.1, FLOW2, FLOW3
As Аружан I want my certificate to appear when the teacher confirms so that I do not chase paper.
- **Given** a curator confirms my attendance (US-VOL-13, from P3), **When** it commits, **Then** I get exactly one certificate for that initiative: `volunteer_hours` when my hours are > 0, else `participation` (§7.12), with a unique code `QDM-XXXX-XXXX`, N-08, and a card in `/me/certificates` and in «Грамоты» on `/me`.
- **Given** a teacher records my defence (US-TCH-04, from P5), **When** it commits, **Then** I get one `project_defense` certificate and N-20.
- **Given** the card, **When** I open it (P5), **Then** a sheet shows kind, title, date, issuer, hours where relevant and the code; «Скопировать ссылку для проверки» (`/verify/QDM-XXXX-XXXX`) joins it in P7 with the verify page.

**US-CERT-02 · Download an official-looking PDF** · Must · P7 · F4.2, F4.3, S5
As a student I want a PDF with the school's confirmation, partner seals, my name, the code and a QR so that it is accepted as proof.
- **Given** a certificate, **When** I tap «Скачать PDF», **Then** an A4 landscape PDF shows my legal full name, the event or work, the date, hours where relevant, «Подтверждено: BINOM school» with the confirming teacher's name and role, the seals of the event's active partners, the code and a QR to `/verify/[code]`, in my interface language, and every Kazakh letter (Ә Ғ Қ Ң Ө Ұ Ү Һ І) renders.
- **Given** someone else's certificate, **When** I request its PDF URL, **Then** I get 404 unless I am the holder, staff of the school or the admin (the route reads the row with the viewer's RLS, docs/03 §14.3). Committee members check certificates on `/verify` and receive the codes in the watermarked portfolio PDF (US-COM-04).

**US-CERT-03 · Verify a certificate** · Must · P7 · F4.3
As Динара I want to type or scan a code and see whether it is real so that fakes are caught.
- **Given** a valid code, **When** anyone opens `/verify/[code]` or types it on `/verify`, **Then** «Сертификат действителен», kind, title, holder «Имя Ф.», issuer, date and seals show; a revoked one shows «Сертификат отозван» and the date; an unknown one «Код не найден. Проверьте буквы и цифры.»
- **Given** a phone camera scans the QR on a PDF, **When** it opens, **Then** it lands on the verify result.

**US-CERT-04 · Revoke and correct a certificate** · Should · P7 · F4.3
As Айдос I want to revoke a wrong certificate so that verification stays honest.
- **Given** a wrong certificate, **When** a school_admin (or the issuing teacher) revokes it with a reason, **Then** it verifies as revoked, the holder gets N-19, and a corrected one can be issued; a school_admin can reinstate a revoked certificate unless the holder deleted the account.

**US-CERT-05 · Add partner seals without code changes** · Must · P7 · F4.2, P2.3
As the admin I want to add partners and seals so that FC «Астана» or «Барыс Арена» can join later.
- **Given** `/admin/partners`, **When** I add a partner with names RU/KK/EN, a seal PNG, an order and the active flag, **Then** teachers can attach it in the initiative and hackathon builders and new certificates show its seal; issued certificates keep their snapshot.

**US-CERT-06 · Award a certificate by hand** · Should · P7 · F4.1
As a teacher I want to issue an award so that achievements outside the platform still count.
- **Given** a student of my school, **When** I (teacher or school_admin) issue an `award` with a title («За лучший доклад на школьной конференции»), **Then** the student gets it like any other certificate; the certificate is dated on issue (`issue_award_certificate` has no date parameter, docs/03 §8.7).

**US-CERT-07 · Certify a year of volunteer hours** · Stage-2 · — · F4.1, F1.2
As Айдос I want to certify a student's hours for the year so that the student has one document for applications. No UI in the MVP (research ruling; docs/03 R9): each confirmation already issues a per-event `volunteer_hours` certificate (§7.12), and the school-year and lifetime totals are in the portfolio PDF (US-SRCH-04, F5.4). §13 lists it.

### §6.18 TG · Telegram bot (P7)

**US-TG-01 · Link my Telegram** · Must · P7 · F6.1, G2, S4
As a student I want to connect Telegram in one tap so that I get updates where I already am.
- **Given** settings › Telegram, **When** I tap «Связать Telegram», **Then** the bot opens with a one-time token (10 minutes, single use); after «Start» my account is linked, the bot greets me by display name in my language, and the page shows «Telegram связан».
- **Given** «Отвязать», **When** I confirm, **Then** the link is removed.
- **Given** a Telegram account already linked to another Qadam account, **When** I try to link it, **Then** the bot replies «Этот Telegram уже связан с другим аккаунтом.»

**US-TG-02 · Get instant Telegram notifications** · Must · P7 · F6.2, F5.2
As a student I want new actions, reviews and application statuses in Telegram so that I react quickly.
- **Given** I am linked and the type is on, **When** an event of §10 happens outside quiet hours, **Then** the bot sends a short message in my language with one button that deep-links to the screen; inside quiet hours (22:00–08:00) it waits until 08:00, and an expired reminder is dropped.
- **Given** I blocked the bot, **When** a send fails because of it (the exact Telegram error text is UNVERIFIED; check the Bot API), **Then** the link is marked inactive and in-app notifications continue.

**US-TG-03 · Use the bot for my QR, events and coupon** · Must · P7 · F6.3, L2
As a student I want `/qr`, `/events` and `/coupon` in the bot so that I do not open the site at the door.
- **Given** I am linked, **When** I send `/qr`, **Then** the bot replies with my participant QR image (forwarding disabled); `/events` lists my next 5 signups with date, time and place; `/coupon` sends my active coupon QR with its backup code, or «Купона нет».
- **Given** a coupon is issued to a linked student, **When** it is created, **Then** the bot sends the coupon QR with «Открыть купон»; on `/me/coupon` the button «Получить купон в Telegram» starts the linking flow when Telegram is not linked yet.

**US-TG-04 · Teachers use the bot too** · Should · P7 · F6.2
As Гульнара I want work and list reminders in Telegram so that I react between lessons.
- **Given** I am a linked teacher, **When** works arrive or lists wait, **Then** I get the staff notifications of §10 (new works batched above 3 an hour) and the Sunday teacher digest (N-41).

### §6.19 ENG · Engagement (P7)

**US-ENG-01 · Set a personal hours goal** · Stage-2 · — · G3, F1.2
As a student I want a private goal so that progress feels visible. No UI in the MVP: docs/03 has no column for the goal, so the hours card shows no «Поставить цель» (§9.2). Stage 2 adds a private goal (10 · 20 · 40 · 60 · своя, reset on 1 September) with «12 ч из цели 40 ч»; §13 lists it.

**US-ENG-02 · Collect milestone medals** · Should · P7 · G3
As a student I want medals for real milestones so that progress feels rewarding.
- **Given** a milestone of §9.3 is reached, **When** it is detected, **Then** the medal unlocks on `/me` with one celebration; medals are private unless I share the card, and the next one shows as a plain fact («Следующая: 25 часов»).

**US-ENG-03 · Share my portfolio card** · Should · P7 · G3
As Аружан I want a shareable card with my numbers so that I can post it to my story.
- **Given** `/me`, **When** I tap «Поделиться карточкой», **Then** a violet card renders on the device (1080 × 1920 or 1080 × 1080) with the logo, the term, a headline («24 часа волонтёрства») and four numbers (Часы · Акции · Работы · Грамоты), my first name only (the school only if I tick «Показать школу»), and opens the system share sheet where file sharing is supported (support per browser UNVERIFIED) or downloads.

### §6.20 QA · Hardening and rehearsal (P7)

**US-QA-01 · Prove students' data is protected** · Must · P7 · N6, N8, N9
As Айдос I want evidence that guests and committees cannot see what they should not so that I can defend the platform to parents.
- **Given** the RLS test suite, **When** it runs in CI, **Then** every denied cell of §3.3 that involves student data is asserted for that role (at least: guest × CAP-A5–A7, CAP-B7, CAP-C4, CAP-C5; student × CAP-B7, CAP-C6; teacher × CAP-A7; committee × students without opt-in, marks and comments), and all pass.
- **Given** the database advisor, **When** it runs, **Then** it reports nothing beyond the accepted list in docs/03.

**US-QA-02 · Accessible and fast** · Must · P7 · N1, N3, U1
As any user I want the app to be usable and quick on a mid-range phone.
- **Given** an accessibility audit of portal, Home, feed, builder, scanner, review and verify screens, **When** it runs, **Then** there are no critical issues (labels, focus order, 44 px targets, AA text contrast, `prefers-reduced-motion`).
- **Given** Lighthouse with a mid-range Android profile, **When** it runs on `/` and `/go/[slug]`, **Then** LCP ≤ 2.5 s, `/go` transfers ≤ 150 KB on first load (target UNVERIFIED with Next 16; measure), and the PWA is installable.

**US-QA-03 · Critical paths pass end to end** · Must · P7 · D7
As the owner I want automated tests of the main journeys so that the demo does not break.
- **Given** Playwright, **When** the suites run at 390 × 844 and 1440 × 900, **Then** J-01, J-05, J-06, J-09, J-10, J-11 and the launch path of J-13 pass on seeded data, and the time targets of J-01 (≤ 60 s) and J-13 (Google ≤ 30 s) hold on the test environment.

**US-QA-04 · Rehearse and decide go/no-go** · Must · P7 · D7
As the owner I want a field rehearsal and a clear go/no-go so that launch day holds no surprises.
- **Given** the rehearsal (5 coordinators, about 20 testers, the real buffet, test mode), **When** it ends, **Then** the measurement sheet of docs/04 is filled, all P0 bugs are fixed, test data is reset, and the campaign switches to live on the owner's go.

---
## §7 Product policies and edge cases

Numbers here are product rules; the database enforces them where docs/03 says so. Every rule names the story that builds it.

### §7.1 Student-proposed initiatives (F2.1; US-VOL-07, US-VOL-08)

| Rule | Detail |
|---|---|
| Who may propose | any student with confirmed membership; at most 2 pending proposals each |
| Status | always `pending_approval`; visible to the proposer and the school's teachers («События › Ждут одобрения»); never in the feed or the showcase |
| Who decides | any verified teacher of the school; the preferred curator (optional field) is notified first, else the school_admins (N-34) |
| Approval | the approver becomes **curator** and the card reads «Предложил ученик · куратор {имя}». The approval sheet offers «Дать организатору статус координатора» (initiative scope, ends the day after the event) |
| Return | needs a reason (templates: «Нужен взрослый на месте», «Небезопасное место», «Мало деталей», «Пересекается с уроками»); the proposal returns to draft and the student sees «Исправить и отправить снова» |
| Off-campus | place «вне школы» requires the curator to tick «Взрослый будет на месте» before it goes live |
| Reminders | the deciding teacher(s) get one reminder after 3 days (N-38); nothing expires automatically in the MVP |
| After publishing | only the curator or a school_admin edits date, time and place; the student proposer can no longer edit |
| Hours and certificates | only when the curator (or a school_admin) confirms the list (§7.4); a coordinator never confirms |

### §7.2 Joining, capacity and waitlist (F2.2; US-VOL-03–05, US-VOL-16)

| Rule | Detail |
|---|---|
| Who may join | students with confirmed membership whose grade is inside the initiative's limits; same-school initiatives only in the MVP |
| Capacity | optional; empty = unlimited and no waitlist |
| Atomic join | a single RPC takes the place under a row lock; two taps for the last place give one `registered` and one `waitlisted` (or «Мест нет» with the waitlist off) |
| Waitlist | on by default; first in, first out; the position shows as «Место в очереди: {n}» |
| Promotion | automatic when a place frees up (cancellation, capacity raised), with N-03; **no automatic promotion within 2 h of the start**; the organiser may add people manually |
| Overlap | joining an initiative that overlaps another signup shows a warning with «Всё равно записаться» |
| Join button states on `/volunteer/[id]` | «Записаться» → tag «Ты в списке» (+ «Отменить запись») → on the event day «Мой QR» → after marking «Ждёт подтверждения» → after confirmation «+{n} ч» and «Открыть грамоту» (from P3). Full: «В лист ожидания» → «Место в очереди: {n}» (+ «Выйти из очереди»). Cancelled: banner, no actions. Past without attendance: «Акция прошла». Grade outside limits: disabled «Для {от}–{до} классов». Membership unconfirmed: «Подтверди школу, чтобы записаться» |

### §7.3 Cancellations and changes (F2.2; US-VOL-05, US-VOL-15)

- A student cancels freely until the start. No penalty, no reliability score, no public mark.
- After the start cancelling is not offered; an unmarked registration becomes `no_show` at confirmation. No-shows are visible only to that event's organisers and the school_admin, never to committees.
- A student who cancelled may join again (at the end of the waitlist when full).
- The organiser changes date, time or place → every registered and waitlisted student gets N-04 with a one-tap «Отменить запись»; spots are kept.
- The organiser cancels → a reason is required → every signup becomes `cancelled` → everyone gets N-05.

### §7.4 Attendance, confirmation and hours (F2.3, F1.2, F4.1; US-VOL-09–14, US-VOL-17, US-TCH-05)

| Rule | Detail |
|---|---|
| Who marks | the curator, a school_admin, or a coordinator whose grant covers the initiative (initiative or school scope) |
| How | a manual tick, or a scan of the participant QR (`qadam:p:<token>`: opaque, revocable, resolved on the server) |
| Window | from 1 h before the start until 14 days after the end |
| Self-marking | nobody marks their own attendance |
| Walk-ins | allowed while places remain (curator, school_admin, coordinator). The database never allows more signups than `capacity` (`initiatives_capacity_ck`): when the initiative is full, the curator or a school_admin raises the capacity first through the sheet «Добавить место и отметить» (US-VOL-12); a coordinator cannot |
| Confirmation | curator or school_admin only, after the end, one transaction (`confirm_attendance`, from P3): attended → `hours_ledger` rows and one certificate each (`volunteer_hours` when the hours are > 0, else `participation`; §7.12); unmarked registered → `no_show`; initiative → `completed`; N-08 to each attendee |
| Hours | default = the initiative's duration; per-person changes need a reason; at most 8 h per student per day |
| Pending hours | marked but unconfirmed hours show as «Ждёт подтверждения» and never count in totals, medals or committee views |
| Reminders | the curator gets N-37 24 h after the end; the school_admin gets it after 7 days |
| Corrections | confirmed rows are frozen; a school_admin may correct within 7 days (hours with a reason; certificate revoke + reissue), all audited |
| Disputes | «Сообщить об ошибке» on a confirmed entry notifies the curator, after 7 days the school_admin (US-VOL-18) |

### §7.5 Anonymity per work (N5; US-PRIV-01, US-WORK-03)

| Signature (`author_display`) | Public showcase (reviewed + public) | Schoolmates (reviewed, school or public) | Author, team, staff, opted-in committee |
|---|---|---|---|
| `pseudonym` (default) | the pseudonym | the pseudonym, never linked to the person | real name |
| `name` | «Аружан С.» (grades 9–11); the pseudonym for grades 5–8 | «Аружан С.», tap → a small card (display name, grade, avatar, skills) | real name |
| `anonymous` | «Автор скрыт» | «Автор скрыт», no link | real name |

- Every student has a pseudonym from sign-up (`qadam-` + 5 characters), editable: 3–20 characters, unique in the school (case-insensitive), banned-words list, and it must not contain «учитель», «завуч», «admin» or «Qadam». Changing it updates past works.
- **"By review settings" (N5):** grades 5–8 never appear by name on public surfaces; a school_admin can hide a work (`moderate_work`); showcase hackathon results always show team names only (§7.8), so no per-hackathon anonymity switch exists. Lowering a work's visibility by staff is Stage 2 (`set_work_visibility` accepts the author and team only).
- Signature does not hide the student from reviewers or from committees the student opted in to; the privacy screen says so: «Комиссия видит твои проверенные работы под твоим именем.»
- Committee portfolios include reviewed works with visibility `school` or `public`; `private` works never leave the school staff.
- An anonymous work cannot open a team call (applicants must know whom they join); a pseudonymous one can.
- File contents are the one place masking cannot reach: pseudonymous and anonymous submissions require «В файлах нет моей фамилии». A teacher who finds personal data returns the work with the template «Убери личные данные из файлов» (US-TCH-03) or reopens a reviewed one (US-TCH-06), which removes it from every public surface.

### §7.6 Review and revision cycles (F3.4; US-WORK-05–07, US-TCH-02–04, US-TCH-06)

| Rule | Detail |
|---|---|
| States | `draft` → `submitted` («На проверке») → `needs_revision` («Нужна доработка») → `submitted` (round + 1) → `reviewed` («Проверено»); `submitted` → `draft` by withdrawal; `reviewed` → `needs_revision` by a teacher's reopen |
| Who reviews | the supervisor chosen at submission, else any verified teacher of the school (the school pool); school_admins are notified about pool works |
| Decisions | «Принять работу» requires a mark 1–5; «На доработку» requires a comment; the first decision wins, a second teacher sees «Работа уже проверена: {имя}.» |
| Marks and comments | private to the author, the team and school staff; never public, never shown to committees |
| Rounds | unlimited; from round 4 the reviewer sees the hint «Можно обсудить лично» |
| Editing | content is editable only in `draft` and `needs_revision`; a reviewed work is locked («попроси учителя вернуть её на доработку»); signature and visibility stay editable in every status |
| Defence | «Защита проведена» + date, at acceptance or later on a reviewed work; sets `defended_at` once; issues `project_defense` certificates for the author and team |
| Turnaround | the student sees «Обычно проверяют за {n} дн.» (the school's median, fallback 3); the reviewer gets N-36 after 3 days; the school_admin after 7 days |
| Team works | any member may submit; on `reviewed` every member gets the work in their portfolio with their role |
| Primary action by status (`/projects/[id]`, owner) | draft → «Отправить на проверку» · submitted → none (tag + «Обычно проверяют за {n} дн.») and ghost «Отозвать с проверки» · needs_revision → «Доработать» · reviewed → «Поделиться» (copy link) · defended → «Открыть грамоту» |

### §7.7 Teams and team size (F3.2; US-TEAM-01–04)

- Project team: at most 8 people including the lead. Hackathon team: the organiser's min–max (default 2–5). One team per hackathon per student; one hackathon per team.
- Roles: preset chips (Дизайнер · Разработчик · Аналитик · Исследователь · Спикер · Монтажёр) or custom ≤ 30 characters; 1–3 places per role, one line of description each.
- Applications: at most 5 pending per student, one pending per team, a message ≤ 300 characters with no URLs, emails or phone numbers. A pending application stays until the lead decides or the applicant withdraws it; expiry after 14 days is Stage 2 (no expiry job in docs/03).
- Decisions are private: only the applicant sees a decline, in neutral words.
- Teams are school-only: they never appear on the public showcase. Members see each other's cards (display name, grade, avatar, skills).
- The lead hands over before leaving; if the lead's account is deleted, the earliest member becomes lead. After a hackathon starts, the team's members are frozen; organiser edits are Stage 2.

### §7.8 Hackathons (F3.3; US-HACK-01–05)

- Statuses move forward only: `announced` → `registration_open` → `in_progress` → `judging` → `finished`.
- Registration closes at the registration deadline; final materials lock at the upload deadline («Приём материалов закрыт») or when the lead submits.
- Final materials: PDF, PPTX, images, a repository link, a video link and a short description; files follow the work-file limits of US-WORK-02.
- Results in the MVP: the organiser sets places 1–3. Jury, criteria and ratings are Stage 2 (P2.1).
- Certificates on «Завершить и выдать грамоты»: `hackathon` for every member of every team with a final submission, `award` for places 1–3 (US-HACK-05, P7).
- Showcase hackathons show the announcement and, after finishing, results by team name only.

### §7.9 Moderation and reports (N9; US-MOD-01, US-MOD-02)

| Rule | Detail |
|---|---|
| What can be reported | a work, a team call, an initiative or a hackathon (not one's own) |
| Reasons | Личные данные · Травля или угроза · Плагиат · Неуместное содержимое · Спам · Другое; optional text ≤ 300 characters, visible only to school_admins |
| Immediate effect | works only (Δ5): a reported work leaves the public showcase until a decision (`public_hold`); three distinct reports, or one «Личные данные» report from a teacher, also remove it from the school feed. Reports on an initiative, team call or hackathon change nothing by themselves |
| Queue | «Школа › Жалобы» (school_admin). Works: «Скрыть» (`moderate_work`; the author sees the reason and can fix it) · «Оставить» (the reporter gets «Мы посмотрели. Спасибо.»). Initiatives, team calls, hackathons: a link to the item and «Оставить»; the school_admin acts with the item's own controls (cancel the initiative with a reason; edit the hackathon or make it school-only). A «Скрыть» for these items is Stage 2. Deleting content is admin-only |
| Urgent | «Травля или угроза» reaches school_admins at once, in Telegram too, ignoring quiet hours |
| Limits | at most 10 reports per user per day; the reported person never learns who reported |
| Prevention | works reach the showcase only after review; student proposals only after approval; no comments, likes or direct messages exist |

### §7.10 What a guest can see (ROLE1, N6)

| Guest CAN see | Guest CANNOT see |
|---|---|
| The portal; aggregate counters when each is ≥ 10 | any student profile, list of students or count per person |
| Reviewed works with visibility `public`: title, type, subject, tags, description, cover, files, links, author label, school, «Проверено» + date | marks, comments, review history, drafts, works in review or needing changes |
| Public initiatives: title, organiser, date and time, place, format, places left, hours | participant names, waitlists, attendance |
| Showcase hackathons: announcement; results by team name | team members, applications |
| `/verify/[code]`: kind, title, holder «Имя Ф.», issuer, date, seals, status | legal full name, email, phone, birth year, tokens |
| `/privacy`, `/terms` | any app page (redirect to `/login`) |

Every guest-visible page except `/`, `/privacy` and `/terms` is `noindex`, and guest data comes only from masked public RPCs.

### §7.11 What a committee member can see (ROLE4, opt-in)

| Committee CAN see (only students with `committee_visible = true`) | Committee CANNOT see |
|---|---|
| display name in search results; the legal full name on the audited portfolio page only; grade, school, avatar preset, interests, skills | email, phone, birth year, guardian data |
| reviewed works with visibility `school` or `public` (files included), reviewer, review date, defence date | marks, comments, drafts, works in review or needing changes, `private` works |
| confirmed hours per initiative and totals | unconfirmed hours, no-shows, cancellations |
| issued certificates with codes and their status | revoked certificates (except through `/verify`) |
| — | students who did not opt in: they do not exist in search |

Every portfolio open and export is audited; the student sees institution and date. PDF exports carry the watermark «Выгружено: {вуз}, {дата}». There is no way to contact a student in the MVP (§14 Q11).

### §7.12 Certificates (F4.1–F4.3; US-CERT-01–06, US-VOL-13, US-TCH-04, US-TCH-05, US-HACK-05)

| Kind | Issued when | By | Phase |
|---|---|---|---|
| `volunteer_hours` | the curator confirms the list with the student marked as attended and hours > 0 (one certificate per event, carrying its hours) | system, in the confirmation transaction (`confirm_attendance`) | P3 (row), P7 (PDF) |
| `participation` | the same confirmation when the student's hours are 0 | system, in the confirmation transaction | P3 (row), P7 (PDF) |
| `project_defense` | a teacher records a defence | system | P5 (row), P7 (PDF) |
| `hackathon` | the organiser finishes the hackathon; members of teams with a final submission | system | P7 |
| `award` | places 1–3 at a hackathon, or a teacher's manual award | system or teacher / school_admin | P7 |

- **Phases (stated once; other sections refer here):** `confirm_attendance` creates certificate rows from **P3**, in the same transaction as the hours. P3 shows «Грамоты выданы: {n}» on the initiative and a minimal `/me/certificates` list (kind, title, date, code). P5 adds the teacher-inbox path to confirmation (US-TCH-05), defence rows and the certificate detail sheet. P7 adds the PDFs, `/verify` and the copy-link.
- **No yearly certificate:** a yearly or cumulative hours summary is the portfolio PDF (US-SRCH-04, F5.4); a yearly `volunteer_hours` certificate is Stage 2 (US-CERT-07; docs/03 R9).
- **Once only:** one certificate per kind, source and student; retries never duplicate.
- **Code:** `QDM-XXXX-XXXX` (Crockford base32); verify URL `/verify/QDM-XXXX-XXXX`; the PDF carries a QR to it.
- **Names:** the PDF shows the legal full name; the verify page shows «Имя Ф.» only.
- **Snapshot:** title, school, partners, hours and the confirming teacher are frozen at issue; later edits never change issued certificates.
- **Seals:** the school confirmation always; partner seals of the event's partners when the partner is active and the school has permission to use the seal (§14 Q8).
- **PDF language:** the holder's interface language at download.
- **Revocation:** reason required; `/verify` shows «Сертификат отозван» + date. Account deletion revokes and name-scrubs the holder's certificates («Отозван по запросу владельца»).
- **Corrections:** a school_admin revokes and reissues within 7 days of a confirmation.

### §7.13 Launch coupon rules and edge cases (L1–L6; US-LCH-01–14)

| Case | Rule |
|---|---|
| Eligibility | a confirmed student account of the campaign's school claiming inside the registration window; teachers and guests see «Купоны — только для учеников {школа}» (owner may change, §14 Q5) |
| "Confirmed account" (L2) | a Google identity, or an email verified by the 6-digit code or the confirmation link |
| How the coupon appears | automatically when a campaign sign-up gets confirmed; otherwise `issue_launch_coupon` on «Получить купон»; both are idempotent |
| One per person (L6) | one per account per campaign; hashed claim keys of every email on the account (Gmail dots and `+tags` normalised) and of a linked Telegram block a second account; the keys outlive account deletion for 30 days after the campaign |
| Residual risk | one person with two unrelated email addresses can get two coupons. Mitigations: Google-only sign-up on `/go`; the holder's first name and grade on the green screen; stock = real buffet units; optional strict mode «Только с Telegram» (from P7) |
| Coupon QR | `https://<project>.vercel.app/coupon/<128-bit token>` (no custom domain in the MVP), static, no rotation; the typed backup code `XXXX-XXXX` under it |
| Screenshots | allowed: the first scan wins; any later scan is red with the redemption time (L5) |
| Before the window | `/go` shows «Купоны откроются в {время}»; sign-up works; `/me/coupon` counts down and claims at zero if open |
| After issuing closed | «Выдача купонов завершена»; the account stays |
| Stock reached | «Купоны закончились»; registration continues |
| Lost response, same coordinator rescans within 60 s | «Уже выдано тобой в {время}» (not red); P6 adds `redeemed_by_me` to the redeem result |
| Two lanes scan one coupon at once | exactly one green, one red |
| Coordinator scans own coupon | `not_authorized`: «Свой купон погасить нельзя — попроси другого волонтёра.» |
| School-scope grant scans a coupon | `not_authorized`: campaign coupons need a campaign-scope grant |
| Who may scan coupons | campaign-scope coordinators and the admin (testing); teachers and school_admins do not scan (research ruling; docs/03 R2). When a volunteer is missing, the reserve coordinator (already granted, J-13) takes the lane |
| Grant ends mid-event | school_admin or admin re-grants from the campaign page in one tap |
| Not a coupon | the buffet's payment sticker or another QR → «Код не найден»; the `/go` poster → «Это QR регистрации, а не купон.»; a void coupon → «Купон аннулирован» |
| Scanner offline | full-screen pause; never an offline queue |
| Student phone offline | the coupon shows from local storage; only the scanner needs network |
| Dead or lost phone | the coupon belongs to the account: sign in on any phone, show it, sign out |
| Link previews of `/coupon/[token]` | a GET never redeems; previews show no name |
| Holder deletes the account | the coupon becomes `void` |
| Campaign states and controls | draft → test mode (P6 addition) → live → closed. «Запустить» opens it; «Пауза выдачи» / «Возобновить выдачу» stop and restart issuing while scanning continues; «Остановить кампанию» stops issuing and scanning, and only the admin can «Возобновить кампанию» (docs/04; admin strings say «кампания», because «акция» means a volunteer initiative) |
| Paper fallback | if scanning is down for more than 3 min, the owner-approved paper mode in docs/04 applies |

Scanner result screens (L4, L5). docs/04 §4.8 is authoritative for the exact copy, glyphs and timing; this is the product summary:

| Result | Fill | Title | Detail | Return to camera |
|---|---|---|---|---|
| `redeemed` | success | «Купон действителен — выдать позицию» (L4, exact) | time · holder's first name and grade | after 2.5 s or a tap |
| `already_used` + `redeemed_by_me` within 60 s | success | «Уже выдано тобой в {время}» | «Позиция по этому купону — одна. Если ещё не выдана — выдай.» | on a tap |
| `already_used` | danger | «Уже использован» (L5, exact) | «Погашен в {время}» · «Сканер: {имя волонтёра}» · «Позицию не выдавай. Если это ошибка — позови организатора.» | on a tap |
| `invalid` | danger | «Код не найден» / «Это QR регистрации, а не купон.» / «Купон аннулирован» | what to do next | on a tap |
| `campaign_closed` | warning | «Акция завершена» / «Акция ещё не началась» | the time; or «Организатор остановил акцию.» | on a tap |
| `not_authorized` | warning | «Нет доступа к сканеру» | inactive grant, another campaign, or «Свой купон погасить нельзя — попроси другого волонтёра.» | on a tap |
| offline | full-screen pause | «Нет сети — сканер на паузе» | «Без зелёного экрана позицию не выдавай. Включи мобильный интернет — сканер продолжит сам.» | automatically when online |

The holder's first name and grade appear on the two green screens only. Colour is never the only signal: every result has its own glyph, headline and vibration pattern where supported (the Vibration API is absent on iOS Safari; UNVERIFIED on current versions).

### §7.14 Account lifecycle

| Event | Rule |
|---|---|
| Grade changes | the student declares the grade once at onboarding; afterwards only verified staff of the school or the admin change it (`set_student_grade`, docs/03 R26), and settings show it read-only with «Класс меняет учитель школы.» · «Сыныбыңды мектеп мұғалімі өзгертеді.» · "A teacher at your school updates your grade."; automatic promotion on 1 September is Stage 2 |
| After grade 11 | the account stays active and exportable; an alumni mode is Stage 2 |
| Teacher leaves | a school_admin revokes access (US-ADM-01); the teacher's initiatives keep them as curator of record and the school_admin edits, marks and confirms them (school_admins may confirm any of the school's lists, §7.4); moving the curator role is Stage 2; past reviews keep the teacher's name |
| Committee member leaves | the admin revokes the member; their shortlists are deleted |
| Deletion | 7-day undo, then the daily job deletes (US-PRIV-04): profile and personal data, signups, hours, solo works and files, coupons, notifications and the Telegram link; team works pass to the team lead; certificates stay revoked and name-scrubbed; audit and scan rows lose the actor link |
| Inactive accounts | nothing happens automatically in the MVP |

---
## §8 Privacy and safety for minors (N5, N6, N9)

Most students are minors. This section turns N5 (pseudonym or anonymity), N6 (personal data hidden from guests and search engines) and N9 (protection of minors' profiles) into product rules. Legal questions are for the school (§8.13); nothing here is legal advice.

### §8.1 Principles

1. **Collect less.** No photos of students, no class letter, no address, no national ID (ИИН), no birth date; the MVP UI never asks for a birth year. Phone is optional and never asked in the student flow.
2. **Private by default.** New students sign works with a pseudonym, new works are visible to the school only, profiles are invisible to committees.
3. **Verified before public.** Nothing a student makes reaches the public showcase before a teacher reviews it.
4. **People are never browsable by outsiders.** The showcase lists works and actions; there is no public student page; strangers cannot see schoolmates (school membership gate, §8.5).
5. **No contact surface.** No direct messages, comments, likes or follower counts; team applications forbid links and contacts.
6. **Adults are accountable.** Teacher approval, membership confirmation, guardian consent, coordinator grants and committee views are recorded in the audit log.
7. **Transparency and control for the student.** «Кто смотрел мой профиль», «Как меня видит комиссия», data download and account deletion.

### §8.2 Data classes

| Class | Examples | Lives in | Readers |
|---|---|---|---|
| Public by choice | reviewed public works, public initiatives, showcase hackathons, verify results | masked public RPCs | everyone |
| School card | display name «Имя Ф.», grade, avatar preset, skills, interests, school | `profiles` | the student, verified schoolmates (where a screen shows them), staff of the school, opted-in committee, admin |
| Personal data | legal first name, last name, patronymic; email; phone; guardian name, contact and consent; the pseudonym's link to the person | `profile_private` | the student, staff of the school (operations), admin; committee gets the legal name only through the audited portfolio read |
| School-internal | marks, comments, no-shows, attendance, review history, reports | operational tables | the student (own), staff of the school, admin |
| Secrets | participant QR token, coupon token, Telegram link token, school code, invite codes | private tables, hashed where possible | the owner only; servers |

### §8.3 Who sees what

| Field | Guest | Schoolmate | Teacher | School admin | Committee (opt-in) | Coordinator at a scan | Admin |
|---|---|---|---|---|---|---|---|
| Legal full name | — | — | ✓ | ✓ | ✓ (audited) | — | ✓ |
| Display name «Имя Ф.» | as author label (signature `name`, grades 9–11) and on `/verify` | ✓ | ✓ | ✓ | ✓ | first name only | ✓ |
| Pseudonym | as author label | as author label, never linked to the person | ✓ with the real name | ✓ | — (sees real names) | — | ✓ |
| Grade | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| School | on public works | ✓ | ✓ | ✓ | ✓ | — | ✓ |
| Skills, interests | — | ✓ (teams, cards) | ✓ | ✓ | ✓ | — | ✓ |
| Email, phone | — | — | — (no screen) | — (no screen) | — | — | ✓ |
| Guardian name, contact, consent | — | — | — | ✓ (consent sheet) | consent status only, as a precondition | — | ✓ |
| Drafts | — | — | — | — | — | — | ✓ |
| Works in review or needing changes | — | — | ✓ | ✓ | — | — | ✓ |
| Reviewed works, visibility `school` | — | ✓ (masked author) | ✓ | ✓ | ✓ | — | ✓ |
| Marks, comments | — | — | ✓ | ✓ | — | — | ✓ |
| Confirmed hours | — | — | ✓ | ✓ | ✓ | — | ✓ |
| Pending hours, no-shows, cancellations | — | — | organisers of that event | ✓ | — | — | ✓ |
| Signups of an initiative | count only | count only | organisers of that event | ✓ | — | scope of the grant | ✓ |
| Certificates | `/verify` minimal fields | — | ✓ | ✓ | issued only | — | ✓ |
| Participant QR and coupon tokens | — | — | — | — | — | resolved on the server only | — |
| Committee view log | — | — | — | ✓ | own entries | — | ✓ |

The student sees everything about themselves. `/privacy` publishes a plain version of this table («Кто что видит»).

### §8.4 Name display rules

- `display_name` is derived from the legal name («Аружан С.»); students cannot type it freely. Teachers choose how students address them («Гульнара Сериковна»).
- Every student has a pseudonym from sign-up; the default signature is `pseudonym` (US-PRIV-01). A student may switch the default or per work to «Имя Ф.» or «Анонимно».
- **Grades 5–8:** public surfaces never show the name, whatever the signature (pseudonym, or «Автор скрыт» for anonymous).
- Names never appear in URLs, page titles, Open Graph tags, analytics events, coupon or participant QR codes, or the presenter screen.
- The scanner shows only the holder's first name and grade; the verify page only «Имя Ф.»; the certificate PDF the legal full name (it belongs to the holder).
- The share card shows the first name only; the school only if the student ticks «Показать школу»; never grade, surname, photo or a link to the profile.

### §8.5 School membership (N9)

Anyone can sign up claiming to be a BINOM student, so a student sees schoolmates and school-only content only after membership is confirmed (US-PRIV-02, US-ADM-03):

| Method | How | Notes |
|---|---|---|
| School code | the student types the school's current 6-character code (onboarding step 2 or the Home card) | a school_admin rotates it; it is printed on posters and given out by class teachers (§14 Q14); 10 attempts an hour lock the field |
| Campaign link | signing up through the school's `/go/[slug]` during the campaign | flagged as campaign membership; teachers and school_admins can revoke it |
| School email domain | a verified Google account on a domain the admin registered for the school | only if the school uses Google Workspace (§14 Q2) |
| Staff confirmation | a teacher or school_admin taps «Подтвердить» | for students without a code |

Until confirmed, a student sees public content and their own data only (§3.2). Revoking membership also revokes coordinator grants.

### §8.6 Guardian consent and committee visibility (N9, ROLE4)

- `committee_visible` is **off** by default and offered only from grade 9.
- Turning it on requires a guardian consent on file when the school requires it (setting on by default). Consent is recorded only by school staff (school_admin in the UI): method «бумажная форма школы» or «ученику уже 18», plus optional guardian name and contact (US-ADM-04). The MVP never collects a birth year, so every student counts as a minor until staff record «ученику уже 18».
- A student without consent can tap «Попросить школу отметить согласие» (N-33, at most once a week). When staff record consent, the student gets N-25 and switches visibility on themselves; consent never switches it on automatically.
- Withdrawing consent turns visibility off and removes the student from every shortlist. Every switch is audited.
- Committee visibility is never pre-ticked and never nagged: asked once in onboarding, then offered again only in grades 10–11 after the first certificate, at most once per term (§9.4).
- Whether guardian consent is also needed for sign-up or for the public showcase is a legal question for the school (§14 Q6); the school-level settings support a stricter answer without code changes.

### §8.7 Search engines, links and sharing (N6)

- Only `/`, `/privacy` and `/terms` are indexable. Every other route sends `noindex, nofollow` as a meta tag **and** as an `X-Robots-Tag` header (US-FND-05).
- `robots.txt` disallows the signed-in app routes and `/api/`; public noindex pages (`/explore`, `/verify`, `/go`, `/coupon`) stay crawlable so crawlers can read their `noindex`. The sitemap lists `/`, `/privacy` and `/terms` (docs/03 §18.6).
- URLs use opaque IDs and tokens, never names, emails or pseudonyms.
- Open Graph tags of public works show the work title and «Qadam» only; `/coupon/*` and `/verify/*` previews show no names.
- `/coupon/*` and every `/me/*` response send `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`.

### §8.8 Contact and communication limits

- No direct messages between any users in the MVP (students, teachers, committees).
- Team application messages: ≤ 300 characters; URLs, emails and phone numbers are refused («Без ссылок и контактов — познакомитесь в школе.»).
- Committees cannot contact students in the MVP; contact goes through the school (§14 Q11).
- No comments, likes, view counts or follower lists on students' works.
- Telegram messages are one-way notifications from the bot; the bot never relays messages between users.

### §8.9 Media and files

- Avatars: 12 illustrated presets or initials for every role; no photo upload in the MVP (docs/02 §4.9).
- Photos inside works are compressed in the browser and stripped of EXIF and GPS data before upload (US-WORK-02).
- Work files sit in a private bucket and open through short-lived signed URLs; limits 20 MB per file, 20 files per work, 100 MB per student.
- Initiatives and hackathons have no cover photos in the MVP: the category art is the picture (docs/02 §1.4, §7.19; docs/03 R30).
- Pseudonymous and anonymous submissions require «В файлах нет моей фамилии».

### §8.10 Transparency and control

| Control | Where | Story |
|---|---|---|
| Who opened my portfolio (institution + date) | `/me/settings` › Приватность | US-PRIV-05 |
| Preview as a committee sees me | `/me/settings` › Приватность | US-PRIV-05 |
| Default signature and pseudonym | onboarding step 5; settings | US-PRIV-01 |
| Committee visibility | onboarding step 6; settings | US-PRIV-03 |
| Download my data (JSON) | settings › Аккаунт | US-PRIV-06 |
| Delete my account (7-day undo) | settings › Аккаунт | US-PRIV-04 |
| Sign out on this device / everywhere | Profile; settings › Аккаунт | US-AUTH-12, US-PRIV-07 |
| Telegram types on/off | settings › Уведомления | US-NOTIF-02 |

### §8.11 Retention (defaults; the school confirms, §14 Q6)

| Data | Kept for |
|---|---|
| Account data, works, hours, certificates | until account deletion (certificates then stay revoked and name-scrubbed) |
| Coupon scans (`coupon_scans`) | 90 days after the campaign ends |
| Coupon claim keys (hashes) | 30 days after the campaign closes |
| Analytics events | 180 days |
| Daily activity rows (DAU) | 400 days |
| Audit log | 1 year |
| Notifications | 90 days after reading; 180 days at most |
| Telegram link tokens | 10 minutes of validity; deleted after a day |
| Uploaded files without a work row (orphans) | deleted by the daily job |

### §8.12 Safeguarding

- «Травля или угроза» reports go to school_admins at once, in Telegram too, ignoring quiet hours (US-MOD-02).
- Every report form says: «Если кому-то грозит опасность прямо сейчас — скажи взрослому в школе.» Qadam is not a crisis service; the school's own safeguarding procedure applies.
- Coordinators see the minimum at a scan (first name and grade); the presenter screen never shows personal data.
- Telegram quiet hours 22:00–08:00 protect sleep; the only exception is a safety report to adults.

### §8.13 Legal points for the school

The school is the data operator and confirms with its legal adviser how Kazakhstan's personal-data law («О персональных данных и их защите») applies: whether data of residents must be stored in Kazakhstan (Supabase runs in Frankfurt and has no Kazakhstan region), when guardian consent is needed (sign-up, showcase, committee sharing; the age threshold is UNVERIFIED), required retention periods, and the wording of `/privacy` and `/terms` (§14 Q6). School-level settings (guardian consent required, photos off, showcase indexing off) and the retention job let the school choose stricter answers without code changes.

---

## §9 Motivation and engagement without dark patterns

### §9.1 Principles

1. **Progress is personal, never comparative.** A student sees their own numbers; nobody sees a ranking of students.
2. **Reward verified contribution, not screen time.** Every number counts confirmed hours, reviewed works or issued certificates; pending items are labelled as pending.
3. **Celebrate once.** A milestone gets one celebration overlay, then sits quietly in Profile.
4. **Adults' recognition beats points.** Teacher feedback and certificates that carry the confirming teacher's name are the main rewards.
5. **Respect sleep and school time.** No Telegram messages 22:00–08:00, at most one non-transactional message a day, one digest a week.

### §9.2 Hours progress (US-VOL-14, US-ENG-01)

The summary card on Home and Profile: a big number «12 ч» (confirmed hours this school year), a violet bar with pending hours as a separate lilac segment «Ждёт подтверждения: 3 ч»; three stats underneath (Акций · Работ · Грамот). The school-year count resets on 1 September; the lifetime total stays in the portfolio and the PDF. A personal goal («12 ч из цели 40 ч») is Stage 2 (US-ENG-01): docs/03 has no column for it, so the MVP shows no «Поставить цель» (§14 Q16).

### §9.3 Medals (US-ENG-02)

| Medal | Trigger | Art (docs/02 §4.9) |
|---|---|---|
| Первый шаг | first confirmed attendance | `medal` |
| 10 часов | 10 confirmed hours | `medal-check` |
| 25 часов | 25 confirmed hours | `medal-star` |
| 50 часов | 50 confirmed hours | `rosette` |
| 100 часов | 100 confirmed hours | `crown` |
| Отправлено | first work submitted | `document` |
| Проверено | first work reviewed | `badge` |
| В команде | accepted into a team, or first member joined my team | `puzzle` |
| Хакатон | first hackathon final submission | `trophy` |
| Первая грамота | first certificate | `gem` |

Rules: medals are private to the student; no medal for logins, time in the app or the number of signups (only confirmed attendance counts); locked medals look faint; the next one is a plain fact («Следующая: 25 часов»), never a countdown.

### §9.4 Share card, digest, recognition, nudges

- **Share card** (US-ENG-03): rendered on the device, first name only, offered at most once per new milestone, always available in Profile.
- **Weekly digest** (US-NOTIF-04): Sunday 18:00, at most 5 lines and one button, skipped when nothing is new. Sample — RU: «На этой неделе в Qadam: 3 новые акции для тебя · Работа «Микропластик» проверена · В команду «EcoBot» нужен дизайнер.» · KK: «Осы аптада Qadam-да: саған 3 жаңа акция · «Микропластик» жұмысы тексерілді · «EcoBot» командасына дизайнер керек.» · EN: "This week on Qadam: 3 new actions for you · “Microplastics” was reviewed · Team “EcoBot” needs a designer."
- **Adult recognition:** every certificate names the confirming teacher (§7.12). A thank-you message from the confirm sheet is Stage 2: `confirm_attendance` has no message parameter, so the MVP shows no such option (US-TCH-05).
- **Nudges:** after a launch sign-up, one Home card «Закончи профиль — 30 секунд» (US-LCH-14); committee visibility offered again only per §8.6.

### §9.5 What we do not do

| Don't | Why | Instead |
|---|---|---|
| Public leaderboards or rankings of students | comparison harms minors and rewards hour-farming | school totals only (F5.3) |
| Streaks, «дней подряд» (Fammy has them; we drop them) | volunteering is weekly and irregular; streak guilt | school-year progress (a private goal is Stage 2) |
| Loss framing («Не упусти!», red timers) | manipulative urgency | plain facts: «Осталось 3 места» |
| Public likes, followers, view counts on students' works | popularity pressure | teacher feedback and «Проверено» |
| Night pushes; several promotional pings a day | sleep and school focus | quiet hours, a daily cap, a weekly digest |
| Guilt after cancelling or a no-show; a reliability score | punishes children for normal life | free cancellation; private attendance |
| Badges for logins or time in the app | rewards compulsion | medals only for verified outcomes |
| Pre-ticked committee visibility; repeated nagging | consent must be free | opt-in, asked rarely (§8.6) |
| Infinite feed | endless scrolling | the feed ends with «Это всё на сегодня» |
| AI-written praise in a teacher's voice | deceptive | only real teacher comments |
| Share defaults with full name, school and grade | identifies minors | first name only by default |

---
## §10 Notifications matrix

### §10.1 Rules

1. **In-app always.** Every row creates an in-app notification (except Telegram-only digests and the Stage-2 row N-22), written by server code together with the event. The bell refreshes on navigation, on focus and every 30 s while visible; there is no per-user realtime channel (free-plan limit).
2. **Telegram when allowed.** A Telegram copy goes out when the user linked Telegram (P7), the type is switched on (US-NOTIF-02) and it is outside quiet hours. Before P7, only in-app exists.
3. **Quiet hours 22:00–08:00 Asia/Almaty for everyone.** Messages created then wait until 08:00; reminders that would arrive late are dropped. The only exception: a «Травля или угроза» report to school_admins.
4. **Daily cap for students:** at most **one non-transactional Telegram message per day** ("for you" items: N-07, N-14, N-18 are merged into one message «Для тебя: …»). Transactional messages about the student's own actions and statuses are not capped.
5. **Staff batching:** more than 3 new works an hour for one teacher become one message; membership and consent requests are sent once a day.
6. **One button per Telegram message**, deep-linking to the screen in the table; signed-out users go to `/login?next=…`.
7. **Language:** the recipient's profile locale. Telegram texts name other people by display name only («Ерасыл Н.»).
8. **Scheduling:** time-based items (reminders, quiet-hour flush, daily batches, digests, overdue nudges) run from one scheduled job. Primary: every 15 minutes with Vercel Schedules (beta; Hobby allows every 15 min at most, 5,000 runs a billing period — verified, docs/03). Fallback if Schedules is unavailable: the daily cron (fires within its scheduled hour); then daily batches and digests still run and the 2-hour reminder is dropped.
9. **Kinds:** the `kind` values below come from docs/03; ones marked † are new and docs/03 adds them.

### §10.2 Student-facing events

| # | Kind | Event | Recipient | In-app | Telegram | Timing | Deep link | Phase |
|---|---|---|---|---|---|---|---|---|
| N-01 | `signup.registered` | joined an initiative | the student | ✓ | ✓ | immediate | `/volunteer/[id]` | P3 / P7 |
| N-02 | `signup.waitlisted` | put on the waitlist | the student | ✓ | ✓ | immediate | `/volunteer/[id]` | P3 / P7 |
| N-03 | `signup.promoted` | moved from waitlist to the list | the student | ✓ | ✓ | immediate | `/volunteer/[id]` | P3 / P7 |
| N-04 | `initiative.changed` † | date, time or place changed | registered + waitlisted | ✓ | ✓ | immediate | `/volunteer/[id]` | P3 / P7 |
| N-05 | `initiative.cancelled` | initiative cancelled (with reason) | registered + waitlisted | ✓ | ✓ | immediate | `/volunteer/[id]` | P3 / P7 |
| N-06 | `initiative.reminder` † | event tomorrow / in 2 h | registered | ✓ | ✓ | 18:00 the day before; 2 h before; skipped in quiet hours | `/me/qr` | P7 |
| N-07 | `initiative.new` | a new initiative was published | verified students of the school (docs/03 §12.2) | ✓ | ✓ | in-app at publishing; Telegram in the daily batch, inside the daily cap | `/volunteer/[id]` (one) or `/volunteer` (several) | P3 / P7 |
| N-08 | `certificate.issued` | list confirmed: hours and the certificate in one message; the payload carries `kind`, `title` and `hours`. There is no separate `hours.confirmed` (docs/03 §12.2) | each attendee | ✓ | ✓ | immediate, one per attendee | `/me/certificates` | P3 / P7 |
| N-09 | `initiative.approved` | own proposal approved | the proposer | ✓ | ✓ | immediate | `/volunteer/[id]` | P3 / P7 |
| N-10 | `initiative.returned` | own proposal returned with a reason | the proposer | ✓ | ✓ | immediate | `/volunteer/[id]` (owner view) | P3 / P7 |
| N-11 | `work.reviewed` | work reviewed («Проверено») | author + team | ✓ | ✓ | immediate | `/projects/[id]` | P5 / P7 |
| N-12 | `work.needs_revision` | work returned for changes | author + team | ✓ | ✓ | immediate | `/projects/[id]` | P5 / P7 |
| N-13 | `work.hidden` | work hidden by moderation | author | ✓ | ✓ | immediate | `/projects/[id]` | P5 / P7 |
| N-14 | `team.recruiting` † | a team needs a role matching my skills | students of the school with that skill | ✓ | ✓ | daily batch, inside the daily cap | `/teams/[id]` | P4 / P7 |
| N-15 | `team.application_new` | new application to my team | team lead | ✓ | ✓ | immediate | `/teams/[id]` (applications) | P4 / P7 |
| N-16 | `team.application_decided` | my application accepted or declined (neutral wording) | applicant | ✓ | ✓ | immediate | `/teams/[id]` | P4 / P7 |
| N-17 | `hackathon.registered` | our team is registered (a final submission sends nothing; members see the lock on the page) | team members | ✓ | ✓ | immediate | `/hackathons/[id]` | P4 / P7 |
| N-18 | `hackathon.registration_open` | a hackathon opened registration | verified students of the school (docs/03 §12.2) | ✓ | ✓ | in-app at the status change; Telegram in the daily batch, inside the daily cap | `/hackathons/[id]` | P4 / P7 |
| N-19 | `certificate.revoked` | a certificate was revoked | holder | ✓ | ✓ | immediate | `/me/certificates` | P7 |
| N-20 | `certificate.issued` | certificate issued outside a confirmation: project defence, hackathon result, award | holder | ✓ | ✓ | immediate | `/me/certificates` | P5 / P7 |
| N-21 | `coupon.issued` | launch coupon issued | the student | ✓ | ✓ QR image + backup code | immediate | `/me/coupon` | P6 / P7 |
| N-22 | `coupon.redeemed` † | coupon redeemed at the buffet | — | — | — | — | — | Stage 2: the kind is reserved and not built (docs/03 §12.2); the coupon card flips by polling (US-LCH-05) |
| N-23 | `coordinator.granted` | coordinator status granted (scope, until) | the student | ✓ | ✓ | immediate | `/scan` | P2 / P7 |
| N-24 | `membership.verified` | school membership confirmed (a revocation sends nothing) | the student | ✓ | ✓ | immediate | `/home` | P2 / P7 |
| N-25 | `consent.recorded` † | guardian consent recorded; offer to switch committee visibility on | the student | ✓ | ✓ | immediate | `/me/settings?section=privacy` | P2 / P7 |
| N-26 | `report.resolved` † | «Мы посмотрели. Спасибо.» | reporter | ✓ | — | immediate | — | P5 |
| N-27 | `digest.weekly` † | weekly digest | students with the digest on | — | ✓ | Sunday 18:00; skipped when nothing is new | `/home` | P7 |
| N-28 | `telegram.linked` | Telegram linked | the user (any role) | ✓ | ✓ | immediate | `/me/settings` | P7 |
| N-29 | `hours.dispute` † | a student reported an hours error | curator; after 7 days the school_admin | ✓ | — | immediate | `/teacher/initiatives/[id]` | P3 |

### §10.3 Staff-facing events

| # | Kind | Event | Recipient | In-app | Telegram | Timing | Deep link | Phase |
|---|---|---|---|---|---|---|---|---|
| N-30 | `teacher.verification_requested` | a teacher waits for approval | school_admins of the school (admin when none) | ✓ | ✓ | immediate | `/teacher/school?view=teachers` | P2 / P7 |
| N-31 | `teacher.verified` / `teacher.status_changed` | approved, rejected (with reason) or revoked | the teacher | ✓ | ✓ | immediate | `/teacher` | P2 / P7 |
| N-32 | `membership.requested` † | students wait for membership confirmation | school_admins | ✓ | ✓ | daily batch | `/teacher/school?view=students` | P2 / P7 |
| N-33 | `consent.requested` † | a student asks to record guardian consent | school_admins | ✓ | ✓ | daily batch | `/teacher/school?view=students` | P2 / P7 |
| N-34 | `initiative.proposed` † | a student proposal waits | preferred curator, else school_admins | ✓ | ✓ | immediate | `/teacher/initiatives?seg=pending` | P3 / P7 |
| N-35 | `work.submitted` | a work waits for review | chosen supervisor, else school_admins | ✓ | ✓ | immediate; > 3 an hour → one batched message | `/teacher/reviews/[workId]` | P4 / P7 |
| N-36 | `review.overdue` † | a work waits > 3 days (reviewer) / > 7 days (school_admin) | reviewer; school_admins | ✓ | ✓ | daily job | `/teacher/reviews` | P5 / P7 |
| N-37 | `confirm.pending` † | an ended initiative is not confirmed after 24 h / 7 days | curator; school_admins | ✓ | ✓ | daily job | `/teacher/initiatives/[id]` | P5 / P7 |
| N-38 | `proposal.pending` † | a proposal waits > 3 days | preferred curator or school_admins | ✓ | ✓ | daily job | `/teacher/initiatives?seg=pending` | P3 / P7 |
| N-39 | `report.new` † | new content report | school_admins | ✓ | ✓ | immediate; «Травля или угроза» ignores quiet hours | `/teacher/school?view=reports` | P4 / P5 / P7 |
| N-40 | `role.changed` | promoted to or demoted from school_admin | the user | ✓ | ✓ | immediate | `/teacher` | P2 / P7 |
| N-41 | `digest.teacher` † | weekly teacher digest «На проверке: 4 · Списки ждут подтверждения: 1» | teachers | — | ✓ | Sunday 18:00; skipped when nothing waits | `/teacher` | P7 |

Committee members receive only N-28. The admin receives N-30 for schools without a school_admin.

---
## §11 Copy deck (RU source · KK draft · EN)

### §11.1 Voice and rules

- **Voice (Fammy):** short, plain, warm, honest; sentence case; verbs first; no exclamation marks outside celebrations; digits for numbers; 24-hour time «12:41».
- **Address:** students «ты» / «сен» (student screens, `/go`, scanner); adults «вы» / «сіз» (teacher, committee, admin screens) and shared screens (portal, auth, showcase, verify).
- **Gender-neutral RU** where it costs nothing: «Ты в списке», «На месте», «Уже выдано тобой», never «Ты записан» or «погасил(а)».
- **Numbers inside sentences:** avoid case and ordinal suffixes on digits («Место в очереди: 3», «Отметка уже есть: 10:04»), because Kazakh suffixes follow vowel harmony and Russian ordinals follow gender, which ICU cannot pick from a digit. Plurals use ICU (`ru`: one/few/many/other; `kk`: one/other).
- **Terms:** RU «Ресерч» is the spec's own word (FLOW2); KK «зерттеу», EN "research". «Грамота» in student lists, «сертификат» on the verify page and the PDF title; KK «мадақтама» ⚑ / «сертификат».
- **Dates:** formatted on the server or from explicit KK month names in messages («12 декабря» · «12 желтоқсан» · "12 Dec").
- **Keys:** the top-level next-intl namespaces are exactly those of docs/03 §10.3 (the naming authority): `common`, `nav`, `portal`, `auth`, `onboarding`, `home`, `volunteer`, `attendance`, `projects`, `teams`, `hackathons`, `teacher`, `committee`, `admin`, `launch`, `scan`, `certificates`, `verify`, `notifications`, `telegram`, `settings`, `privacy`, `search`, `explore`, `pwa`, `errors` (+ `auth.errors`), `ui` (component microcopy), `categories`, `stats`, `export`. `home` also holds the Profile tab (`/me`); work keys live in `projects`; the school hub, inbox, review screen and initiative builder live in `teacher`. Notification copy is `notifications.<kind with "." replaced by "_">.body` (§11.11), Telegram copy `telegram.<same>`, error copy `errors.<key>` (`errors.generic` for unknown errors, docs/03 §3.8). Enum-valued keys use the enum value (`projects.status.needs_revision`). RU in `messages/ru.json` first; every new KK string is listed in `messages/kk.review.md`. **Every KK string here is a draft for native review**; ⚑ marks the least certain.
- **Launch strings (`launch.*`):** docs/04 §4 is the single source; §11.10 only points there.

### §11.2 Navigation and roles

| Key | RU | KK | EN |
|---|---|---|---|
| `nav.home` | Главная | Басты бет | Home |
| `nav.volunteer` | Волонтёрство | Волонтерлік | Volunteering |
| `nav.projects` | Проекты | Жобалар | Projects |
| `nav.profile` | Профиль | Профиль | Profile |
| `nav.inbox` | Входящие | Кіріс ⚑ | Inbox |
| `nav.events` | События | Іс-шаралар | Events |
| `nav.reviews` | Проверка | Тексеру | Reviews |
| `nav.search` | Поиск | Іздеу | Search |
| `nav.shortlist` | Шортлист | Іріктелгендер ⚑ | Shortlist |
| `nav.verify` | Проверить | Тексеру | Verify |
| `nav.overview` | Обзор | Шолу | Overview |
| `nav.schools` | Школы | Мектептер | Schools |
| `nav.campaigns` | Кампании | Науқандар | Campaigns |
| `nav.school` | Школа | Мектеп | School |
| `nav.partners` | Партнёры | Серіктестер | Partners |
| `nav.invites` | Инвайты | Шақырулар | Invites |
| `projects.title` | Проекты и ресерчи | Жобалар мен зерттеулер | Projects and research |
| `common.role.guest` | Гость | Қонақ | Guest |
| `common.role.student` | Ученик | Оқушы | Student |
| `common.role.teacher` | Учитель | Мұғалім | Teacher |
| `common.role.school_admin` | Завуч | Директор орынбасары ⚑ | Deputy principal |
| `common.role.committee` | Комиссия | Комиссия | Committee |
| `common.role.coordinator` | Волонтёр-координатор | Волонтер-үйлестіруші | Volunteer coordinator |

### §11.3 Portal and sign-in (shared screens, «вы»)

| Key | RU | KK | EN |
|---|---|---|---|
| `portal.headline` | Каждый шаг — в портфолио. | Әр қадамың — портфолиоңда. | Every step counts. |
| `portal.lead` | Волонтёрство, проекты и ресерчи школы. Каждое достижение подтверждает учитель. | Мектептегі волонтерлік, жобалар мен зерттеулер. Әр жетістікті мұғалім растайды. | Volunteering, projects and research at school. A teacher confirms every achievement. |
| `portal.teacherHelper` | Учителей подтверждает школа. | Мұғалімдерді мектеп растайды. | Your school confirms teachers. |
| `portal.committeeHelper` | Нужен код приглашения от Qadam. | Qadam берген шақыру коды керек. | You need an invite code from Qadam. |
| `portal.privacy` | Конфиденциальность | Құпиялылық | Privacy |
| `portal.terms` | Условия | Шарттар | Terms |
| `auth.google` | Продолжить с Google | Google арқылы жалғастыру | Continue with Google |
| `auth.orEmail` | или по почте | немесе пошта арқылы | or with email |
| `auth.email` | Почта | Пошта | Email |
| `auth.getCode` | Получить код на почту | Поштаға код алу | Get a code by email |
| `auth.codeTitle` | Введите код из письма | Хаттағы кодты енгізіңіз | Enter the code from the email |
| `auth.codeBody` | Отправили 6 цифр на {email}. | {email} мекенжайына 6 сан жібердік. | We sent 6 digits to {email}. |
| `auth.resendIn` | Отправить ещё раз через {s} с | {s} секундтан кейін қайта жіберу | Resend in {s}s |
| `auth.changeEmail` | Изменить почту | Поштаны өзгерту | Change email |
| `auth.withPassword` | Войти с паролем | Құпиясөзбен кіру | Sign in with a password |
| `auth.password` | Пароль | Құпиясөз | Password |
| `auth.signIn` | Войти | Кіру | Sign in |
| `auth.signUp` | Зарегистрироваться | Тіркелу | Sign up |
| `auth.createPassword` | Создать пароль | Құпиясөз жасау | Create a password |
| `auth.createAccount` | Создать аккаунт | Аккаунт жасау | Create account |
| `auth.guest` | Войти как посетитель | Қонақ ретінде кіру | Look around as a guest |
| `auth.forgot` | Забыли пароль? | Құпиясөзді ұмыттыңыз ба? | Forgot your password? |
| `auth.wrongCredentials` | Неверная почта или пароль. | Пошта немесе құпиясөз қате. | Wrong email or password. |
| `auth.wrongCode` | Код не подходит. Проверьте цифры. | Код сәйкес келмейді. Сандарды тексеріңіз. | That code doesn't match. Check the digits. |
| `auth.codeExpired` | Код устарел. Отправьте новый. | Кодтың мерзімі өтті. Жаңасын жіберіңіз. | The code has expired. Send a new one. |
| `auth.tooMany` | Слишком много попыток. Подождите минуту. | Әрекет тым көп. Бір минут күтіңіз. | Too many attempts. Wait a minute. |
| `auth.checkEmail` | Проверьте почту | Поштаңызды тексеріңіз | Check your email |
| `auth.checkEmailBody` | Мы отправили ссылку на {email}. Откройте её на этом телефоне. | {email} мекенжайына сілтеме жібердік. Оны осы телефонда ашыңыз. | We sent a link to {email}. Open it on this phone. |
| `auth.linkExpired` | Ссылка устарела | Сілтеменің мерзімі өтті | This link has expired |
| `auth.sendNew` | Отправить новую | Жаңасын жіберу | Send a new one |
| `auth.cancelled` | Вход отменён. | Кіру тоқтатылды. ⚑ | Sign-in cancelled. |
| `auth.resetSent` | Если такой аккаунт есть, мы отправили письмо. | Мұндай аккаунт болса, біз хат жібердік. | If that account exists, we've sent an email. |
| `auth.otherBrowser` | Вход начался в другом браузере. Начните заново здесь. | Кіру басқа браузерде басталды. Осы жерден қайта бастаңыз. | Sign-in started in another browser. Start again here. |
| `auth.inappTitle` | Откройте страницу в браузере | Бетті браузерде ашыңыз | Open this page in your browser |
| `auth.inappBody` | Вход через Google не работает внутри {app}. Откройте ссылку в Safari или Chrome — или получите код на почту прямо здесь. | {app} ішінде Google арқылы кіру жұмыс істемейді. Сілтемені Safari немесе Chrome-да ашыңыз немесе поштаға кодты осы жерде алыңыз. | Google sign-in doesn't work inside {app}. Open the link in Safari or Chrome, or get an email code right here. |
| `auth.openChrome` | Открыть в Chrome | Chrome-да ашу | Open in Chrome |
| `auth.copyLink` | Скопировать ссылку | Сілтемені көшіру | Copy link |
| `auth.codeHere` | Получить код на почту здесь | Поштаға кодты осы жерде алу | Get an email code here |
| `auth.installedSignIn` | В установленном приложении нужно войти ещё раз. | Орнатылған қолданбаға қайта кіру керек. | The installed app needs you to sign in once more. |

### §11.4 Onboarding

| Key | RU | KK | EN |
|---|---|---|---|
| `onboarding.next` | Далее | Әрі қарай | Next |
| `onboarding.skip` | Пропустить | Өткізіп жіберу | Skip |
| `onboarding.role` | Кто вы? | Сіз кімсіз? | Who are you? |
| `onboarding.roleStudent` | Я ученик | Мен оқушымын | I'm a student |
| `onboarding.roleTeacher` | Я учитель | Мен мұғаліммін | I'm a teacher |
| `onboarding.roleCommittee` | Я из приёмной комиссии | Мен қабылдау комиссиясынанмын | I'm from an admissions committee |
| `onboarding.name` | Как тебя зовут? | Атың кім? | What's your name? |
| `onboarding.firstName` | Имя | Аты | First name |
| `onboarding.lastName` | Фамилия | Тегі | Last name |
| `onboarding.nameHelper` | Фамилию видят только учителя. Остальным покажем «{name}». | Тегіңді тек мұғалімдер көреді. Басқаларға «{name}» деп көрсетеміз. | Only teachers see your surname. Others see “{name}”. |
| `onboarding.consent` | Принимаю {terms} и {privacy} | {terms} мен {privacy} қабылдаймын | I accept the {terms} and the {privacy} |
| `onboarding.school` | Где ты учишься? | Қай мектепте оқисың? | Where do you study? |
| `onboarding.schoolCode` | Код школы | Мектеп коды | School code |
| `onboarding.schoolCodeHelper` | Код есть у классного руководителя и на плакатах в школе. | Код сынып жетекшісінде және мектептегі плакаттарда бар. | Your class teacher has the code; it's also on posters at school. |
| `onboarding.noCode` | Нет кода? Пропусти — школа подтвердит тебя сама. | Код жоқ па? Өткізіп жібер — мектеп сені өзі растайды. | No code? Skip it — your school will confirm you. |
| `onboarding.wrongCode` | Код не подходит. Проверь буквы и цифры. | Код сәйкес келмейді. Әріптер мен сандарды тексер. | That code doesn't match. Check the letters and digits. |
| `onboarding.noSchool` | Моей школы нет | Менің мектебім жоқ | My school isn't listed |
| `onboarding.noSchoolBody` | Пока Qadam работает в пилотных школах. | Әзірге Qadam тек пилоттық мектептерде жұмыс істейді. | Qadam only works in pilot schools for now. |
| `onboarding.grade` | В каком ты классе? | Нешінші сыныпта оқисың? | What grade are you in? |
| `onboarding.interests` | Что тебе интересно? | Саған не қызық? | What are you into? |
| `onboarding.interestsHelper` | Выбери до 5 — лента подстроится. | 5-ке дейін таңда — лента соған бейімделеді. | Pick up to 5 — your feed will adjust. |
| `onboarding.signature` | Как подписывать твои работы? | Жұмыстарыңа қалай қол қоямыз? ⚑ | How should we sign your work? |
| `privacy.signature.pseudonym` | Псевдоним | Бүркеншік ат | Pseudonym |
| `privacy.signature.anonymous` | Анонимно | Анонимді | Anonymous |
| `privacy.signature.hidden` | Автор скрыт | Автор жасырылған | Author hidden |
| `privacy.signature.pseudonymHint` | Не используй настоящие имя и фамилию. | Шын аты-жөніңді жазба. | Don't use your real name. |
| `privacy.signature.perWork` | Можно поменять для каждой работы. | Әр жұмыс үшін өзгертуге болады. | You can change it for each work. |
| `privacy.signature.juniorNote` | На открытой витрине всегда покажем псевдоним или «Автор скрыт». | Ашық витринада әрдайым бүркеншік атың немесе «Автор жасырылған» көрсетіледі. | On the public showcase we always show your pseudonym or “Author hidden”. |
| `onboarding.privacy` | Кто может видеть твой профиль? | Профиліңді кім көре алады? | Who can see your profile? |
| `privacy.visibility.schoolOnly` | Только моя школа | Тек менің мектебім | Only my school |
| `privacy.visibility.recommended` | Рекомендуем | Ұсынамыз | Recommended |
| `privacy.visibility.committees` | Школа и приёмные комиссии вузов | Мектеп және ЖОО қабылдау комиссиялары | My school and university admissions |
| `privacy.visibility.committeesSub` | Только проверенные работы, часы и грамоты. | Тек тексерілген жұмыстар, сағаттар мен мадақтамалар. | Only reviewed work, confirmed hours and certificates. |
| `privacy.visibility.guestsNever` | Гости сайта не видят твоих данных никогда. | Сайт қонақтары сенің деректеріңді ешқашан көрмейді. | Site guests never see your data. |
| `privacy.visibility.consentNeeded` | Нужно согласие родителей. Мы попросим школу его отметить. | Ата-анаңның келісімі керек. Мектептен оны белгілеуді сұраймыз. | A parent's consent is needed. We'll ask your school to record it. |
| `onboarding.done` | Готово, {name}. | Дайын, {name}. | All set, {name}. |
| `onboarding.openFeed` | Открыть ленту | Лентаны ашу | Open the feed |
| `onboarding.schoolWillConfirm` | Школа подтвердит тебя — тогда можно будет записываться. | Мектеп сені растайды — содан кейін жазыла аласың. | Your school will confirm you — then you can join actions. |
| `onboarding.teacher.name` | Как вас зовут? | Атыңыз кім? | What's your name? |
| `onboarding.teacher.patronymic` | Отчество (необязательно) | Әкесінің аты (міндетті емес) | Patronymic (optional) |
| `onboarding.teacher.address` | Как к вам обращаются ученики? | Оқушылар сізге қалай жүгінеді? | How do students address you? |
| `onboarding.teacher.school` | В какой школе вы работаете? | Қай мектепте жұмыс істейсіз? | Which school do you work at? |
| `onboarding.teacher.subjects` | Что вы ведёте? | Қандай пән жүргізесіз? | What do you teach? |
| `onboarding.teacher.role` | Ваша роль в школе | Мектептегі рөліңіз | Your role at school |
| `onboarding.teacher.deputyNote` | Права завуча выдаёт администратор Qadam после проверки. | Директор орынбасарының құқықтарын Qadam әкімшісі тексергеннен кейін береді. | The Qadam admin grants deputy rights after a check. |
| `teacher.pendingTitle` | Школа проверяет ваш аккаунт. | Мектеп аккаунтыңызды тексеріп жатыр. | Your school is checking your account. |
| `teacher.pendingBody` | Обычно это занимает день. Мы напишем, когда всё будет готово. | Әдетте бұл бір күнге созылады. Дайын болғанда хабарлаймыз. | This usually takes a day. We'll let you know when it's done. |
| `teacher.rejected` | Школа не подтвердила аккаунт: {reason} | Мектеп аккаунтты растамады: {reason} | Your school didn't confirm the account: {reason} |
| `teacher.reapply` | Отправить заявку снова | Өтінімді қайта жіберу | Apply again |
| `onboarding.committee.code` | Код приглашения | Шақыру коды | Invite code |
| `onboarding.committee.codeInvalid` | Код не подошёл. Попросите новый у администратора Qadam. | Код жарамсыз. Qadam әкімшісінен жаңасын сұраңыз. | That code didn't work. Ask the Qadam admin for a new one. |
| `onboarding.committee.institution` | Приёмная комиссия: {institution} | Қабылдау комиссиясы: {institution} | Admissions committee: {institution} |
| `onboarding.committee.factTitle` | Что вы увидите | Сіз не көресіз | What you will see |
| `onboarding.committee.fact1` | Только учеников, которые открыли профиль для комиссий. | Профилін комиссияларға ашқан оқушыларды ғана. | Only students who opened their profile to committees. |
| `onboarding.committee.fact2` | Только проверенные работы, часы и грамоты. | Тек тексерілген жұмыстар, сағаттар мен мадақтамалар. | Only reviewed work, confirmed hours and certificates. |
| `onboarding.committee.fact3` | Каждый просмотр и выгрузка записываются — ученик видит название вуза. | Әр қарау мен жүктеп алу тіркеледі — оқушы ЖОО атауын көреді. | Every view and export is logged — the student sees your university's name. |
| `onboarding.committee.gotIt` | Понятно | Түсінікті | Got it |
| `onboarding.committee.rules` | Использую данные учеников только для приёма | Оқушылар деректерін тек қабылдау үшін қолданамын | I use student data for admissions only |
| `onboarding.committee.start` | Начать | Бастау | Start |

### §11.5 Home, profile, settings, privacy

| Key | RU | KK | EN |
|---|---|---|---|
| `home.greeting` | Привет, {name} | Сәлем, {name} | Hi, {name} |
| `home.cta.scanner` | Открыть сканер | Сканерді ашу | Open scanner |
| `home.cta.coupon` | Открыть купон | Купонды ашу | Open coupon |
| `home.cta.qr` | Мой QR на событие | Іс-шараға арналған QR-кодым | My event QR |
| `home.cta.verifySchool` | Подтвердить школу | Мектепті растау | Confirm my school |
| `home.cta.revise` | Доработать работу | Жұмысты пысықтау | Revise my work |
| `home.cta.draft` | Продолжить черновик | Қараламаны жалғастыру ⚑ | Continue the draft |
| `home.cta.find` | Найти акцию | Акция табу | Find an action |
| `home.soon` | Скоро | Жақында | Coming up |
| `home.forYou` | Для тебя | Саған | For you |
| `home.teamCalls` | Ищут в команду | Командаға адам іздеуде | Teams looking for people |
| `home.verifyTitle` | Подтверди школу | Мектебіңді раста | Confirm your school |
| `home.verifyBody` | Введи код школы — и можно записываться на акции. | Мектеп кодын енгіз — сонда акцияларға жазыла аласың. | Enter the school code and you can join actions. |
| `home.finishProfile` | Закончи профиль — 30 секунд | Профильді аяқта — 30 секунд | Finish your profile — 30 seconds |
| `home.hours.title` | Часы волонтёрства | Волонтерлік сағаттар | Volunteer hours |
| `home.hours.pending` | Ждёт подтверждения: {hours} ч | Растауды күтуде: {hours} сағ | Awaiting confirmation: {hours} h |
| `home.hours.empty` | Первая акция — и здесь появятся часы. | Алғашқы акция — сағаттар осында шығады. | Your first action — and hours appear here. |
| `home.hours.reportError` | Сообщить об ошибке | Қате туралы хабарлау | Report an error |
| `home.myWorks` | Мои работы | Менің жұмыстарым | My work |
| `home.certificates` | Грамоты | Мадақтамалар ⚑ | Certificates |
| `home.medals` | Медали | Медальдар | Medals |
| `home.downloadPortfolio` | Скачать портфолио (PDF) | Портфолионы жүктеу (PDF) | Download portfolio (PDF) |
| `home.shareCard` | Поделиться карточкой | Карточкамен бөлісу | Share my card |
| `home.scanner` | Сканер | Сканер | Scanner |
| `pwa.install` | Установить приложение | Қолданбаны орнату | Install the app |
| `settings.language` | Язык | Тіл | Language |
| `settings.privacy` | Приватность | Құпиялылық | Privacy |
| `settings.notifications` | Уведомления | Хабарландырулар | Notifications |
| `settings.account` | Аккаунт | Аккаунт | Account |
| `settings.signOut` | Выйти | Шығу | Sign out |
| `settings.signOutAll` | Выйти на всех устройствах | Барлық құрылғыдан шығу | Sign out everywhere |
| `settings.delete` | Удалить аккаунт | Аккаунтты жою | Delete account |
| `settings.deleteBody` | Через 7 дней аккаунт удалится навсегда. До этого можно передумать. | 7 күннен кейін аккаунт біржола жойылады. Оған дейін ойыңнан қайтуға болады. | Your account will be deleted for good in 7 days. You can change your mind until then. |
| `settings.deleteCancel` | Отменить удаление | Жоюдан бас тарту | Cancel deletion |
| `settings.export` | Скачать мои данные | Деректерімді жүктеу | Download my data |
| `settings.quietHours` | Тихие часы: 22:00–08:00. Сообщения в Telegram придут утром. | Тыныш уақыт: 22:00–08:00. Telegram хабарламалары таңертең келеді. | Quiet hours: 22:00–08:00. Telegram messages arrive in the morning. |
| `privacy.committeeToggle` | Показывать приёмным комиссиям | Қабылдау комиссияларына көрсету | Show to admissions committees |
| `privacy.askConsent` | Попросить школу отметить согласие | Мектептен келісімді белгілеуді сұрау | Ask the school to record consent |
| `privacy.viewers` | Кто смотрел мой профиль | Профилімді кім қарады | Who viewed my profile |
| `privacy.preview` | Как меня видит комиссия | Комиссия мені қалай көреді | How committees see me |
| `privacy.committeeNote` | Комиссия видит твои проверенные работы под твоим именем. | Комиссия тексерілген жұмыстарыңды сенің атыңмен көреді. | Committees see your reviewed work under your name. |
| `settings.telegram.connect` | Связать Telegram | Telegram-ды байланыстыру | Connect Telegram |
| `settings.telegram.connected` | Telegram связан | Telegram байланыстырылды | Telegram connected |
| `settings.telegram.unlink` | Отвязать | Ажырату | Unlink |
| `telegram.alreadyLinked` | Этот Telegram уже связан с другим аккаунтом. | Бұл Telegram басқа аккаунтқа байланыстырылған. | This Telegram is already linked to another account. |

### §11.6 Volunteering and attendance

| Key | RU | KK | EN |
|---|---|---|---|
| `volunteer.thisWeek` | Эта неделя | Осы апта | This week |
| `volunteer.format.offline` | Офлайн | Офлайн | In person |
| `volunteer.format.online` | Онлайн | Онлайн | Online |
| `volunteer.format.hybrid` | Гибрид | Аралас | Hybrid |
| `volunteer.hasPlaces` | Есть места | Орын бар | Places left |
| `volunteer.filters` | Фильтры | Сүзгілер | Filters |
| `volunteer.resetFilters` | Сбросить фильтры | Сүзгілерді тазалау | Reset filters |
| `volunteer.segment` | Все · Мои | Барлығы · Менікі | All · Mine |
| `volunteer.join` | Записаться | Жазылу | Join |
| `volunteer.joined` | Ты в списке | Сен тізімдесің | You're in |
| `volunteer.joinedToast` | Ты в списке. Напомним за день. | Сен тізімдесің. Бір күн бұрын еске саламыз. | You're in. We'll remind you a day before. |
| `volunteer.waitlist` | В лист ожидания | Күту тізіміне | Join the waitlist |
| `volunteer.waitPosition` | Место в очереди: {n} | Кезектегі орның: {n} | Place in line: {n} |
| `volunteer.leaveWaitlist` | Выйти из очереди | Кезектен шығу | Leave the waitlist |
| `volunteer.cancel` | Отменить запись | Жазылудан бас тарту | Cancel my spot |
| `volunteer.cancelConfirm` | Точно отменить? Место отдадим следующему в очереди. | Шынымен бас тартасың ба? Орынды кезектегі келесі адамға береміз. | Cancel for sure? We'll give your spot to the next person in line. |
| `volunteer.stay` | Остаться | Қалу | Keep my spot |
| `volunteer.placesLeft` | `{n, plural, one {Осталось # место} few {Осталось # места} many {Осталось # мест} other {Осталось # места}}` | `{n} орын қалды` | `{n, plural, one {# place left} other {# places left}}` |
| `volunteer.full` | Мест нет | Орын жоқ | Full |
| `volunteer.placesBar` | {taken} из {capacity} | {capacity} ішінен {taken} | {taken} of {capacity} |
| `volunteer.hours` | +{n} ч | +{n} сағ | +{n} h |
| `volunteer.awaitConfirm` | Ждёт подтверждения | Растауды күтуде | Awaiting confirmation |
| `volunteer.confirmed` | Подтверждено | Расталды | Confirmed |
| `volunteer.past` | Акция прошла | Акция өтті | This action is over |
| `volunteer.cancelled` | Акция отменена | Акцияның күші жойылды ⚑ | This action is cancelled |
| `volunteer.gradeLimit` | Для {from}–{to} классов | {from}–{to} сыныптарға | For grades {from}–{to} |
| `volunteer.verifyToJoin` | Подтверди школу, чтобы записаться | Жазылу үшін мектебіңді раста | Confirm your school to join |
| `volunteer.overlap` | В это время у тебя уже есть «{title}». | Бұл уақытта сенде «{title}» бар. | You already have “{title}” at this time. |
| `volunteer.joinAnyway` | Всё равно записаться | Бәрібір жазылу | Join anyway |
| `volunteer.feedEnd` | Это всё на сегодня | Бүгінге осы ғана | That's all for today |
| `volunteer.propose` | Предложить акцию | Акция ұсыну | Propose an action |
| `volunteer.sendToTeacher` | Отправить учителю | Мұғалімге жіберу | Send to a teacher |
| `volunteer.awaitApproval` | Ждёт одобрения учителя | Мұғалімнің мақұлдауын күтуде | Waiting for a teacher's approval |
| `volunteer.fixResend` | Исправить и отправить снова | Түзетіп, қайта жіберу | Fix and send again |
| `volunteer.proposedBy` | Предложил ученик · куратор {name} | Оқушы ұсынған · куратор {name} | Proposed by a student · curator {name} |
| `volunteer.qr.show` | Покажи организатору | Ұйымдастырушыға көрсет | Show it to the organiser |
| `volunteer.qr.refresh` | Обновить код | Кодты жаңарту | Refresh code |
| `volunteer.qr.saved` | Показан сохранённый код | Сақталған код көрсетілді | Showing the saved code |
| `volunteer.qr.openTelegram` | Открыть в Telegram | Telegram-да ашу | Open in Telegram |
| `volunteer.qr.telegramHint` | В чате с ботом отправь /qr. | Бот чатында /qr жібер. ⚑ | In the bot chat, send /qr. |
| `teacher.initiatives.create` | Создать акцию | Акция құру | Create an action |
| `teacher.initiatives.publish` | Опубликовать | Жариялау | Publish |
| `teacher.initiatives.repeat` | Повторить | Қайталау | Repeat |
| `teacher.initiatives.adultOnSite` | Взрослый будет на месте | Орында ересек адам болады | An adult will be there |
| `teacher.initiatives.organiserSchool` | Организатор: школа | Ұйымдастырушы: мектеп | Organiser: the school |
| `teacher.initiatives.approve` | Одобрить | Мақұлдау | Approve |
| `teacher.initiatives.returnWithComment` | Вернуть с комментарием | Пікірмен қайтару | Return with a comment |
| `teacher.initiatives.grantCoordinator` | Назначить координатора | Үйлестірушіні тағайындау | Assign a coordinator |
| `attendance.mark` | Отметить участников | Қатысушыларды белгілеу | Mark attendance |
| `attendance.counter` | Отмечено {n} из {total} | {total} ішінен {n} белгіленді | Marked {n} of {total} |
| `attendance.present` | На месте | Келді | Present |
| `attendance.notOnList` | Нет в списке. Добавить? | Тізімде жоқ. Қосу керек пе? | Not on the list. Add them? |
| `attendance.codeWrong` | Код не подходит | Код жарамсыз | This code doesn't work here |
| `attendance.already` | Отметка уже есть: {time} | Белгі бар: {time} | Already marked at {time} |
| `attendance.confirmList` | Подтвердить список ({n}) | Тізімді растау ({n}) | Confirm the list ({n}) |
| `attendance.summary` | Были: {a} · Не пришли: {b} · Часы: {h} · Грамоты: {c} | Келгені: {a} · Келмегені: {b} · Сағат: {h} · Мадақтама: {c} | Attended: {a} · No-show: {b} · Hours: {h} · Certificates: {c} |
| `attendance.confirm` | Подтвердить | Растау | Confirm |
| `attendance.addCapacity` | Добавить место и отметить | Орын қосып, белгілеу ⚑ | Add a place and mark |
| `attendance.issued` | Грамоты выданы: {n} | Берілген мадақтамалар: {n} | Certificates issued: {n} |
| `attendance.addWalkIn` | Добавить участника | Қатысушы қосу | Add a participant |
| `attendance.downloadList` | Скачать список (XLSX) | Тізімді жүктеу (XLSX) | Download the list (XLSX) |
| `scan.paused` | Нет сети — сканер на паузе | Желі жоқ — сканер кідіртілді | No network — scanner paused |
| `scan.coordOnly` | Сканер только для координаторов | Сканер тек үйлестірушілерге арналған | The scanner is for coordinators only |
| `scan.manual` | Ввести код вручную | Кодты қолмен енгізу | Enter code manually |
| `scan.done` | Готово | Дайын | Done |

### §11.7 Works and review

| Key | RU | KK | EN |
|---|---|---|---|
| `projects.new` | Новая работа | Жаңа жұмыс | New work |
| `projects.type.project` | Проект | Жоба | Project |
| `projects.type.research` | Ресерч | Зерттеу | Research |
| `projects.submit` | Отправить на проверку | Тексеруге жіберу | Send for review |
| `projects.saveDraft` | Сохранить черновик | Қараламаны сақтау ⚑ | Save draft |
| `projects.saveDraftQ` | Сохранить черновик? | Қараламаны сақтау керек пе? ⚑ | Save the draft? |
| `projects.withdraw` | Отозвать с проверки | Тексеруден қайтарып алу | Withdraw from review |
| `projects.revise` | Доработать | Пысықтау | Revise |
| `projects.save` | Сохранить | Сақтау | Save |
| `projects.noSurname` | В файлах нет моей фамилии | Файлдарда менің тегім жоқ | My surname isn't in the files |
| `projects.showcaseAfterReview` | Появится на витрине после проверки | Тексерілгеннен кейін витринада шығады | Shows on the showcase after review |
| `projects.fileRejected` | Этот файл не подойдёт: {reason} | Бұл файл жарамайды: {reason} | This file won't work: {reason} |
| `projects.usuallyReviewed` | Обычно проверяют за {n} дн. | Әдетте {n} күн ішінде тексереді | `{n, plural, one {Usually reviewed within # day} other {Usually reviewed within # days}}` |
| `projects.lockedReviewed` | Чтобы изменить проверенную работу, попроси учителя вернуть её на доработку. | Тексерілген жұмысты өзгерту үшін мұғалімнен оны пысықтауға қайтаруды сұра. | To change a reviewed work, ask your teacher to send it back for changes. |
| `projects.round` | Раунд {n} | Раунд {n} | Round {n} |
| `projects.visibility.private` | Только я | Тек мен | Only me |
| `projects.visibility.school` | Школа | Мектеп | School |
| `projects.visibility.public` | Открытая витрина | Ашық витрина | Public showcase |
| `projects.status.draft` | Черновик | Қаралама ⚑ | Draft |
| `projects.status.submitted` | На проверке | Тексеруде | In review |
| `projects.status.needs_revision` | Нужна доработка | Пысықтау керек | Needs changes |
| `projects.status.reviewed` | Проверено | Тексерілді | Reviewed |
| `projects.status.defended` | Защищено | Қорғалды | Defended |
| `teacher.review.start` | Начать проверку | Тексеруді бастау | Start reviewing |
| `teacher.review.accept` | Принять работу | Жұмысты қабылдау | Mark as reviewed |
| `teacher.review.return` | На доработку | Пысықтауға | Send back for changes |
| `teacher.review.reopen` | Вернуть на доработку | Пысықтауға қайтару | Reopen for changes |
| `teacher.review.mark` | Оценка | Баға | Mark |
| `teacher.review.comment` | Комментарий | Пікір | Comment |
| `teacher.review.defence` | Защита проведена | Қорғау өтті | Defence held |
| `teacher.review.next` | Следующая работа | Келесі жұмыс | Next work |
| `teacher.review.alreadyDone` | Работа уже проверена: {name}. | Жұмыс тексерілген: {name}. | Already reviewed by {name}. |
| `teacher.review.chipSources` | Добавь источники | Дереккөздерді қос | Add sources |
| `teacher.review.chipTemplate` | Оформи по шаблону | Үлгі бойынша рәсімде | Use the template |
| `teacher.review.chipPii` | Убери личные данные из файлов | Файлдардан жеке деректерді алып таста | Remove personal data from the files |
| `teacher.review.chipGreat` | Отличная работа | Тамаша жұмыс | Great work |
| `teacher.review.discuss` | Можно обсудить лично | Жеке талқылауға болады | You can discuss it in person |

### §11.8 Teams and hackathons

| Key | RU | KK | EN |
|---|---|---|---|
| `teams.open` | Открыть набор в команду | Командаға адам іздеу ⚑ | Find teammates |
| `teams.openSubmit` | Открыть набор | Іздеуді бастау ⚑ | Start recruiting |
| `teams.apply` | Подать заявку в команду | Командаға өтінім беру | Apply to the team |
| `teams.applied` | Заявка отправлена | Өтінім жіберілді | Application sent |
| `teams.withdraw` | Отозвать заявку | Өтінімді қайтарып алу | Withdraw application |
| `teams.applications` | Заявки ({n}) | Өтінімдер ({n}) | Applications ({n}) |
| `teams.accept` | Принять | Қабылдау | Accept |
| `teams.decline` | Отклонить | Қабылдамау | Decline |
| `teams.declinedNotice` | Команда выбрала другого участника. Посмотри другие команды. | Команда басқа қатысушыны таңдады. Басқа командаларды қарап шық. | The team chose someone else. Have a look at other teams. |
| `teams.noContacts` | Без ссылок и контактов — познакомитесь в школе. | Сілтемесіз және байланыссыз — мектепте танысасыңдар. | No links or contacts — you'll meet at school. |
| `teams.close` | Закрыть набор | Іздеуді жабу | Close recruiting |
| `teams.full` | Команда собрана | Команда жиналды | Team complete |
| `teams.leave` | Выйти из команды | Командадан шығу | Leave the team |
| `teams.handOver` | Передать лидерство | Көшбасшылықты беру | Hand over the lead |
| `teams.frozen` | После старта хакатона состав команды не меняется. | Хакатон басталған соң команда құрамы өзгермейді. ⚑ | The team can't change after the hackathon starts. |
| `teams.role.designer` | Дизайнер | Дизайнер | Designer |
| `teams.role.developer` | Разработчик | Әзірлеуші | Developer |
| `teams.role.analyst` | Аналитик | Талдаушы ⚑ | Analyst |
| `teams.role.researcher` | Исследователь | Зерттеуші | Researcher |
| `teams.role.speaker` | Спикер | Спикер | Speaker |
| `teams.role.editor` | Монтажёр | Монтаждаушы ⚑ | Video editor |
| `hackathons.title` | Хакатоны | Хакатондар | Hackathons |
| `hackathons.create` | Создать хакатон | Хакатон құру | Create a hackathon |
| `hackathons.buildTeam` | Собрать команду | Команда жинау | Build a team |
| `hackathons.register` | Зарегистрировать команду | Команданы тіркеу | Register the team |
| `hackathons.upload` | Загрузить материалы | Материалдарды жүктеу | Upload materials |
| `hackathons.submitFinal` | Отправить финальные материалы | Қорытынды материалдарды жіберу | Submit final materials |
| `hackathons.deadline` | До дедлайна {time} | Дедлайнға дейін {time} | Deadline in {time} |
| `hackathons.closed` | Приём материалов закрыт | Материал қабылдау жабылды | Submissions are closed |
| `hackathons.start` | Начать | Бастау | Start |
| `hackathons.finish` | Завершить и выдать грамоты | Аяқтап, мадақтама беру | Finish and issue certificates |
| `hackathons.empty` | Хакатонов пока нет. Мы напишем. | Әзірге хакатон жоқ. Біз хабарлаймыз. | No hackathons yet. We'll let you know. |

### §11.9 Teacher cabinet, school hub, moderation, committee, certificates, verify

| Key | RU | KK | EN |
|---|---|---|---|
| `teacher.inbox.reviews` | Ждут проверки | Тексеруді күтуде | Waiting for review |
| `teacher.inbox.proposals` | Предложения учеников | Оқушылар ұсыныстары | Student proposals |
| `teacher.inbox.confirm` | Подтвердите участников | Қатысушыларды растаңыз | Confirm participants |
| `teacher.inbox.today` | Сегодня | Бүгін | Today |
| `teacher.inbox.newTeachers` | Новые учителя | Жаңа мұғалімдер | New teachers |
| `teacher.inbox.students` | Ученики ждут подтверждения | Оқушылар растауды күтуде | Students waiting for confirmation |
| `teacher.inbox.reports` | Жалобы | Шағымдар | Reports |
| `teacher.inbox.allDone` | Всё сделано. | Бәрі орындалды. | All done. |
| `teacher.inbox.allDoneBody` | Новые работы и заявки появятся здесь. | Жаңа жұмыстар мен өтінімдер осында шығады. | New work and requests will show up here. |
| `teacher.school.teachers` | Учителя | Мұғалімдер | Teachers |
| `teacher.school.students` | Ученики | Оқушылар | Students |
| `teacher.school.coordinators` | Координаторы | Үйлестірушілер | Coordinators |
| `teacher.school.stats` | Статистика | Статистика | Statistics |
| `teacher.school.confirm` | Подтвердить | Растау | Confirm |
| `teacher.school.reject` | Отклонить | Қабылдамау | Reject |
| `teacher.school.notOurs` | Не наш ученик | Біздің оқушы емес | Not our student |
| `teacher.school.revokeAccess` | Отозвать доступ | Рұқсатты қайтарып алу | Revoke access |
| `teacher.school.revokeMembership` | Отозвать подтверждение | Растауды қайтарып алу | Revoke confirmation |
| `teacher.school.newCode` | Новый код школы | Жаңа мектеп коды | New school code |
| `teacher.school.consentRecorded` | Согласие родителей получено | Ата-ана келісімі алынды | Parental consent received |
| `teacher.school.consentPaper` | Бумажная форма школы | Мектептің қағаз формасы | School paper form |
| `teacher.school.consentAdult` | Ученику уже 18 | Оқушыға 18 жас толған | The student is 18 or older |
| `teacher.school.queueEmpty` | Очередь пуста. | Кезек бос. | The queue is empty. |
| `common.report.button` | Пожаловаться | Шағымдану | Report |
| `common.report.reasons` | Личные данные · Травля или угроза · Плагиат · Неуместное содержимое · Спам · Другое | Жеке деректер · Қорлау немесе қорқыту · Плагиат · Орынсыз мазмұн · Спам · Басқа | Personal data · Bullying or threat · Plagiarism · Inappropriate content · Spam · Other |
| `common.report.danger` | Если кому-то грозит опасность прямо сейчас — скажи взрослому в школе. | Біреуге дәл қазір қауіп төнсе — мектептегі ересек адамға айт. | If someone is in danger right now, tell an adult at school. |
| `teacher.school.hide` | Скрыть | Жасыру | Hide |
| `teacher.school.keep` | Оставить | Қалдыру | Keep |
| `notifications.report_resolved.body` | Мы посмотрели. Спасибо. | Қарап шықтық. Рақмет. | We've looked into it. Thank you. |
| `common.report.tooMany` | Слишком много жалоб за сегодня. Попробуй завтра. | Бүгін шағым тым көп. Ертең қайталап көр. | Too many reports today. Try tomorrow. |
| `committee.searchPlaceholder` | Тема, навык или имя | Тақырып, дағды немесе аты | Topic, skill or name |
| `committee.filters` | Направление · Навыки · Темы исследований · Подтверждённые достижения · Класс · Школа · Часы | Бағыт · Дағдылар · Зерттеу тақырыптары · Расталған жетістіктер · Сынып · Мектеп · Сағаттар | Direction · Skills · Research topics · Confirmed achievements · Grade · School · Hours |
| `committee.shortlistAdd` | В шортлист | Іріктелгендерге қосу ⚑ | Add to shortlist |
| `committee.exportXlsx` | Экспорт (XLSX) | Экспорт (XLSX) | Export (XLSX) |
| `committee.exportCsv` | Экспорт CSV | CSV экспорты | Export CSV |
| `committee.downloadPdf` | Скачать портфолио (PDF) | Портфолионы жүктеу (PDF) | Download portfolio (PDF) |
| `committee.confirmedBySchool` | Профиль подтверждён школой | Профильді мектеп растаған | Profile confirmed by the school |
| `committee.hidden` | Ученик скрыл профиль для комиссий. | Оқушы профилін комиссиялардан жасырды. | This student hid their profile from committees. |
| `committee.empty` | Пока нет открытых профилей. | Әзірге ашық профиль жоқ. | No open profiles yet. |
| `committee.emptyBody` | Видны только ученики, которые открыли профиль для комиссий. | Тек профилін комиссияларға ашқан оқушылар көрінеді. | You only see students who opened their profile to committees. |
| `committee.watermark` | Выгружено: {institution}, {date} | Жүктелді: {institution}, {date} | Exported by {institution}, {date} |
| `committee.shortlistEmpty` | Шортлист пуст. | Іріктелгендер тізімі бос. ⚑ | Your shortlist is empty. |
| `committee.findStudents` | Найти учеников | Оқушыларды табу | Find students |
| `certificates.download` | Скачать PDF | PDF жүктеу | Download PDF |
| `certificates.copyLink` | Скопировать ссылку для проверки | Тексеру сілтемесін көшіру | Copy verification link |
| `certificates.empty` | Здесь появятся грамоты. | Мадақтамалар осында шығады. ⚑ | Your certificates will show up here. |
| `certificates.emptyBody` | Их выдают автоматически, когда учитель подтвердит участие. | Мұғалім қатысуыңды растағанда, олар автоматты түрде беріледі. | They're issued automatically when a teacher confirms your participation. |
| `certificates.confirmedBy` | Подтверждено: {school} | Растаған: {school} | Confirmed by {school} |
| `certificates.kind.participation` | За участие | Қатысқаны үшін | Participation |
| `certificates.kind.volunteer_hours` | Волонтёрские часы | Волонтерлік сағаттар | Volunteer hours |
| `certificates.kind.project_defense` | Защита проекта | Жобаны қорғау | Project defence |
| `certificates.kind.hackathon` | Хакатон | Хакатон | Hackathon |
| `certificates.kind.award` | Награда | Марапат | Award |
| `verify.title` | Проверить сертификат | Сертификатты тексеру | Verify a certificate |
| `verify.submit` | Проверить | Тексеру | Verify |
| `verify.another` | Проверить другой | Басқасын тексеру | Verify another |
| `verify.how` | Как это работает | Бұл қалай жұмыс істейді | How it works |
| `verify.valid` | Сертификат действителен | Сертификат жарамды | Certificate is valid |
| `verify.revoked` | Сертификат отозван | Сертификат кері қайтарылды ⚑ | Certificate revoked |
| `verify.revokedOwner` | Отозван по запросу владельца | Иесінің сұрауы бойынша кері қайтарылды ⚑ | Revoked at the holder's request |
| `verify.notFound` | Код не найден. Проверьте буквы и цифры. | Код табылмады. Әріптер мен сандарды тексеріңіз. | Code not found. Check the letters and digits. |

### §11.10 Launch module (docs/04 §4 is the single source)

This blueprint defines no `launch.*` strings. docs/04 §4 is the single source for every `launch.*` key in RU, KK and EN (presenter screen, `/go`, in-app sheet, profile step, coupon card, `/coupon/[token]`, scanner, result screens, «Моя смена»); stories and journeys here quote its RU text only to describe behaviour. `/go` has no email path (owner decision; docs/03 §5.15), so no email-code strings belong to the launch flow.

### §11.11 Notification templates (in-app text; Telegram adds one button)

Keys follow docs/03 §10.3: each row is the in-app line `notifications.<kind with "." replaced by "_">.body`. Telegram sends the same text under `telegram.<kind with _>` with one button `telegram.open`. The `{…}` values come from the row's payload (titles, display names, times, `hours`; never emails or legal names); `kind` and `decision` pick the ICU variant, because N-08 and N-20 share `certificate.issued` and both decisions share `team.application_decided`. `.title` strings and the bodies of kinds not listed here (for example `initiative.new`, `certificate.revoked`, `review.overdue`) are written in the phase that first emits the kind, following §11.1, and listed in `messages/kk.review.md`.

| Key | RU | KK | EN |
|---|---|---|---|
| `notifications.signup_registered.body` | Ты в списке: «{title}», {date}. | Сен тізімдесің: «{title}», {date}. | You're in: “{title}”, {date}. |
| `notifications.signup_waitlisted.body` | Ты в листе ожидания «{title}». Место в очереди: {n}. | Сен «{title}» күту тізіміндесің. Кезектегі орның: {n}. | You're on the waitlist for “{title}”. Place in line: {n}. |
| `notifications.signup_promoted.body` | Место освободилось — ты в списке «{title}». | Орын босады — сен «{title}» тізіміндесің. | A spot opened up — you're in “{title}”. |
| `notifications.initiative_changed.body` | «{title}» перенесли: {change}. | «{title}» өзгерді: {change}. | “{title}” changed: {change}. |
| `notifications.initiative_cancelled.body` | «{title}» отменили: {reason}. | «{title}» болмайды: {reason}. ⚑ | “{title}” is cancelled: {reason}. |
| `notifications.initiative_reminder.body` | Напоминание: «{title}» в {time}, {place}. | Еске салу: «{title}», уақыты {time}, {place}. | Reminder: “{title}” at {time}, {place}. |
| `telegram.forYou` | Для тебя: {n} новых акций и команд. | Саған: {n} жаңа акция мен команда. | For you: {n} new actions and teams. |
| `notifications.certificate_issued.body` | `{kind, select, volunteer_hours {Учитель подтвердил участие: +{hours} ч за «{title}».} other {Новая грамота: «{title}».}}` | `{kind, select, volunteer_hours {Мұғалім қатысуыңды растады: «{title}» үшін +{hours} сағ.} other {Жаңа мадақтама: «{title}».}}` ⚑ | `{kind, select, volunteer_hours {Your teacher confirmed it: +{hours} h for “{title}”.} other {New certificate: “{title}”.}}` |
| `notifications.initiative_approved.body` | Твою акцию «{title}» одобрили. Куратор: {name}. | «{title}» акцияң мақұлданды. Куратор: {name}. | Your action “{title}” was approved. Curator: {name}. |
| `notifications.initiative_returned.body` | Учитель вернул «{title}»: {reason}. | Мұғалім «{title}» қайтарды: {reason}. | A teacher returned “{title}”: {reason}. |
| `notifications.work_reviewed.body` | Работа «{title}» проверена. | «{title}» жұмысы тексерілді. | “{title}” was reviewed. |
| `notifications.work_needs_revision.body` | Работа «{title}»: нужна доработка. | «{title}» жұмысын пысықтау керек. | “{title}” needs changes. |
| `notifications.work_hidden.body` | Работу «{title}» скрыли: {reason}. | «{title}» жұмысы жасырылды: {reason}. | “{title}” was hidden: {reason}. |
| `notifications.team_application_new.body` | Новая заявка в «{team}»: {role}. | «{team}» командасына жаңа өтінім: {role}. | New application to “{team}”: {role}. |
| `notifications.team_application_decided.body` | `{decision, select, accepted {Тебя приняли в команду «{team}».} other {Команда выбрала другого участника. Посмотри другие команды.}}` | `{decision, select, accepted {Сені «{team}» командасына қабылдады.} other {Команда басқа қатысушыны таңдады. Басқа командаларды қарап шық.}}` | `{decision, select, accepted {You're in team “{team}”.} other {The team chose someone else. Have a look at other teams.}}` |
| `notifications.coupon_issued.body` | Купон в буфет готов. Покажи QR волонтёру. | Буфетке купон дайын. QR-ды волонтерге көрсет. | Your buffet coupon is ready. Show the QR to a volunteer. |
| `notifications.coordinator_granted.body` | Ты координатор «{title}» до {time}. | Сен {time} дейін «{title}» үйлестірушісісің. | You're a coordinator of “{title}” until {time}. |
| `notifications.membership_verified.body` | Школа подтвердила: ты учишься в {school}. | Мектеп растады: сен {school} оқушысысың. | Your school confirmed you study at {school}. |
| `notifications.consent_recorded.body` | Согласие родителей отмечено. Включить показ для комиссий? | Ата-ана келісімі белгіленді. Комиссияларға көрсетуді қосасың ба? | Parental consent is recorded. Turn on visibility for committees? |
| `notifications.teacher_verification_requested.body` | Новый учитель ждёт подтверждения: {name}. | Жаңа мұғалім растауды күтуде: {name}. | A new teacher is waiting for approval: {name}. |
| `notifications.teacher_verified.body` | Аккаунт подтверждён. Можно создавать акции и проверять работы. | Аккаунт расталды. Акция құрып, жұмыстарды тексеруге болады. | Your account is confirmed. You can create actions and review work. |
| `notifications.teacher_status_changed.body` | `{status, select, rejected {Школа не подтвердила аккаунт: {reason}} revoked {Доступ отозван: {reason}} other {Статус аккаунта изменён.}}` | `{status, select, rejected {Мектеп аккаунтты растамады: {reason}} revoked {Рұқсат қайтарып алынды: {reason}} other {Аккаунт мәртебесі өзгерді.}}` ⚑ | `{status, select, rejected {Your school didn't confirm the account: {reason}} revoked {Access revoked: {reason}} other {Your account status changed.}}` |
| `notifications.role_changed.body` | `{role, select, school_admin {Вам открыты права завуча.} other {Права завуча сняты.}}` | `{role, select, school_admin {Сізге директор орынбасарының құқықтары берілді.} other {Директор орынбасарының құқықтары алынды.}}` ⚑ | `{role, select, school_admin {You now have deputy principal rights.} other {Your deputy principal rights were removed.}}` |
| `notifications.work_submitted.body` | Новая работа на проверку: «{title}». | Тексеруге жаңа жұмыс: «{title}». | New work to review: “{title}”. |
| `notifications.confirm_pending.body` | «{title}» прошла — подтвердите участников. | «{title}» өтті — қатысушыларды растаңыз. | “{title}” is over — confirm the participants. |
| `notifications.report_new.body` | Новая жалоба: {reason}. | Жаңа шағым: {reason}. | New report: {reason}. |
| `telegram.open` | Открыть | Ашу | Open |

### §11.12 States, errors, empty screens

| Key | RU | KK | EN |
|---|---|---|---|
| `errors.offline` | Нет сети | Желі жоқ | You're offline |
| `errors.offlineBody` | Страница обновится, когда сеть вернётся. | Желі қайта қосылғанда бет жаңарады. | The page will refresh when you're back online. |
| `errors.load` | Не получилось загрузить. | Жүктеу мүмкін болмады. | Couldn't load this. |
| `errors.generic` | Не получилось. Попробуйте ещё раз. | Болмады. Қайталап көріңіз. | That didn't work. Try again. |
| `common.retry` | Повторить | Қайталау | Try again |
| `errors.noAccess` | Здесь нужен другой доступ. | Мұнда басқа рұқсат керек. | You need different access for this. |
| `common.home` | На главную | Басты бетке | Go home |
| `errors.notFound` | Страница не найдена | Бет табылмады | Page not found |
| `errors.workUnavailable` | Работа недоступна | Жұмыс қолжетімсіз | This work isn't available |
| `volunteer.empty` | Пока нет акций. | Әзірге акция жоқ. | No actions yet. |
| `volunteer.emptyMine` | У тебя пока нет записей. | Әзірге жазылуларың жоқ. | You haven't joined anything yet. |
| `projects.empty` | У тебя пока нет работ. | Әзірге жұмысың жоқ. | No work here yet. |
| `teams.empty` | Пока никто не ищет команду. | Әзірге ешкім команда іздеп жатқан жоқ. | Nobody is looking for teammates yet. |
| `teacher.review.empty` | Всё проверено. | Бәрі тексерілді. | All caught up. |
| `notifications.empty` | Пока тихо. | Әзірге тыныштық. | All quiet. |
| `search.empty` | Ничего не нашли. Попробуй другое слово. | Ештеңе табылмады. Басқа сөзбен көр. | Nothing found. Try another word. |
| `explore.empty` | Скоро здесь появятся работы. | Жақында мұнда жұмыстар пайда болады. | Work will appear here soon. |


---
## §12 Analytics events (G3)

### §12.1 Rules

- **First-party only.** No third-party analytics SDK touches a minor's session. Vercel Web Analytics is not used for product metrics (Hobby has no custom events; verified, docs/03).
- **Storage:** events go to `analytics_events` and are written only by server code (docs/03), which whitelists event names and property keys and drops anything else; client events reach it through that server code, never by a direct table insert; only the admin reads raw rows; dashboards read aggregates. Daily activity is one row per user per day in `activity_days` (docs/03). Retention: events 180 days, activity rows 400 days (§8.11).
- **Common properties** on every event: `role`; `school_id` (UUID, never the name); `grade_band` (`5-6`, `7-8`, `9-11`; students only); `locale`; `standalone` (installed PWA, boolean); `platform` (`ios`, `android`, `desktop`, `other`, coarse from the user agent); server timestamp. The actor key is an HMAC of the user ID with a server secret, so events do not casually join to profiles.
- **Guests:** only `portal_viewed` and anonymous page counts, with no identifier at all.
- **Never in an event:** names, emails, phone numbers, birth years, free text (titles, comments, messages, search queries, notes), file names, IP addresses, QR or coupon tokens, certificate codes, URLs that contain tokens.
- **Buckets, not raw values** for durations and counts (`*_bucket`), so a value cannot single out a person.
- WVC and the F5.3 statistics are computed from database facts (§1.5.1); events serve funnels, activation and retention.

### §12.2 Event list

| # | Event | Properties | Emitted by | Feeds | Phase |
|---|---|---|---|---|---|
| 1 | `portal_viewed` | `segment` | client (anonymous) | top of funnel | P1 |
| 2 | `signup_completed` | `method` (google, email_code, password), `source` (organic, campaign, showcase, invite) | server | activation, organic recognition | P2 |
| 3 | `onboarding_completed` | `variant` (full, launch), `skipped_steps` 0–3, `duration_bucket` | client | activation, N3 | P2 |
| 4 | `school_verified` | `method` (join_code, campaign, email_domain, staff) | server | membership friction | P2 |
| 5 | `teacher_verified` | `decision` (approved, rejected), `wait_hours_bucket` | server | teacher activation | P2 |
| 6 | `app_opened` | — (once a day; also writes `activity_days`) | client → server | DAU / MAU | P1 |
| 7 | `initiative_published` | `format`, `origin` (teacher, student_proposal), `capacity_bucket`, `visibility` | server | regular publications | P3 |
| 8 | `initiative_joined` | `result` (registered, waitlisted), `entry` (feed, detail, home, telegram) | server | engagement | P3 |
| 9 | `signup_cancelled` | `by` (student, organiser), `hours_before_start_bucket` | server | quality | P3 |
| 10 | `attendance_marked` | `method` (manual, qr, walk_in), `actor` (teacher, coordinator) | server | ROLE5 use | P3 |
| 11 | `participants_confirmed` | `attended_bucket`, `hours_total_bucket`, `lag_hours_bucket` | server | teacher health | P3 |
| 12 | `work_submitted` | `type`, `round`, `files_bucket`, `visibility`, `author_display` | server | regular publications | P4 |
| 13 | `work_reviewed` | `outcome` (reviewed, needs_revision), `round`, `turnaround_hours_bucket` | server | teacher health | P5 |
| 14 | `team_call_opened` | `context` (work, hackathon), `roles_count` | server | engagement | P4 |
| 15 | `team_application` | `action` (sent, accepted, declined, withdrawn) | server | engagement | P4 |
| 16 | `hackathon_action` | `action` (team_registered, final_submitted), `team_size` | server | WVC cross-check | P4 |
| 17 | `report_created` | `reason` | server | safety | P4 |
| 18 | `certificate_issued` | `kind` | server | outcomes | P3 / P5 / P7 |
| 19 | `certificate_verified` | `result` (valid, revoked, not_found), `source` (committee, school, public_external) | server | organic recognition, trust | P7 |
| 20 | `search_performed` | `surface` (global, committee, explore), `filters_count`, `results_bucket`, `clicked` | client | F5.1 quality | P5 |
| 21 | `portfolio_viewed` | `viewer` (committee, self_preview) | server | committee activation | P5 |
| 22 | `export_created` | `format` (pdf, csv, xlsx), `scope` (portfolio, shortlist, participants, my_data) | server | F5.4 use | P5 |
| 23 | `coupon_issued` | `campaign_id`, `provider` (google, email_code, password), `time_to_coupon_bucket` | server | launch health | P6 |
| 24 | `coupon_scan` | `result` (= `scan_result`), `redeemed_by_me`, `latency_ms_bucket` | server | launch health | P6 |
| 25 | `telegram_linked` | — | server | F6.1 adoption | P7 |
| 26 | `notification_opened` | `channel` (in_app, telegram), `type` | client / bot | F5.2 value | P3 / P7 |
| 27 | `share_card_created` | `format` (story, post), `channel` (native_share, download) | client | organic recognition | P7 |

The launch's live numbers (presenter screen, admin page, time to coupon, scan latency) come from the campaign stats of docs/04, not from this table.

---

## §13 Stage-2 roadmap (P2.1–P2.5) and what the MVP already prepares

| ID | Stage-2 item | What it adds | What the MVP already has | Rule for MVP builders |
|---|---|---|---|---|
| P2.1 | Full team builder; hackathon section with jury and ratings | jury role (a grant scope or a staff role), criteria, scores, ranking, public results; skill matching between students and team roles | `teams`, `team_roles`, `team_applications`, `team_members`; `hackathon_teams` with a place; certificate kinds `hackathon` and `award`; students' `skills[]`; story stub US-HACK-06 | keep hackathon status forward-only and results in their own fields so scores can be added as a new table; never compute places in the UI |
| P2.2 | Advanced analytics and report export for school administration and admissions committees | dashboards (WVC trend, cohort retention, participation by grade band), school statistics for a chosen period with an XLSX report (cut from US-SRCH-02), scheduled reports, committee-level reports and committee sorting by hours or recency | whitelisted `analytics_events` without personal data, `activity_days`, the statistics RPC, XLSX/CSV/PDF exporters, `audit_log` | add every new metric as an aggregate view; never put personal data into events to make a report easier |
| P2.3 | New partners and joint projects (FC «Астана», «Барыс Арена», …) | partner-hosted initiatives, co-branded certificates, partner prizes in campaigns | `partners` (names RU/KK/EN, seal, order, active), partners on initiatives and hackathons, seals snapshotted on certificates, campaigns with a prize label; a static coupon QR that can move to rotating codes when prizes carry real value | attach partners through data only; no partner name is hard-coded except in the seed |
| P2.4 | AI assistant that checks the formatting of research papers | pre-submit check of structure, citations and formatting; a report the teacher can see | `work_files` keep the original upload; the upload flow has a single post-upload step where a check can hook in; review template chips («Оформи по шаблону»); story stub US-WORK-09 | never send a minor's file to an external AI service in the MVP; Stage 2 needs a school-approved provider, opt-in and no training on students' files |
| P2.5 | Native mobile app if needed (PWA / React Native) | store presence, web push on all devices, smoother camera | installable PWA with manifest, shortcuts and service worker; business rules live in database RPCs and server actions, not in components; route-based deep links already used by Telegram | keep logic out of React components so another client can call the same RPCs |

**Other Stage-2 candidates the MVP deliberately leaves out:** Telegram sign-in or a Telegram Mini App; web push for installed PWAs; self-serve onboarding of new schools (school codes and email domains per school already exist); alumni mode and grade promotion on 1 September; a review claim lock for large schools; a committee → school contact request; rotating coupon QR codes; teen and teacher 3D characters (docs/02 §4.11).

**Cut to Stage 2 in the cross-check of 14 Dec (no column, RPC or job in docs/03; the entry points stay hidden):** a yearly `volunteer_hours` certificate (US-CERT-07; the portfolio PDF carries the yearly total); a private hours goal (US-ENG-01); a curator's thank-you message on confirmation (US-TCH-05); moving a revoked teacher's initiatives to another curator (US-ADM-01); assigning pool works to a reviewer (§1.6); staff lowering a work's visibility (CAP-C3); a «Скрыть» for reported initiatives, team calls and hackathons (US-MOD-02); a hackathon rules PDF (US-HACK-01); team-application expiry after 14 days (US-TEAM-02); the `coupon.redeemed` notification (N-22); a per-client rate limit on `/verify` (US-CERT-03); organiser edits to a registered team's members (US-TEAM-04, §7.7); grade limits on hackathons and team calls (US-HACK-01, J-07); a per-image «Описание для незрячих» field for images in works (images use the fallback alt text of docs/02 §4.10); typo-tolerant search (US-SRCH-01).

---

## §14 Open questions for the tutor and the owner

Each question has a default the build uses if nobody answers, and the phase that needs the answer.

| # | Question | Default if unanswered | Needed by |
|---|---|---|---|
| Q1 | **Answered 14 Dec (owner):** which domain do we use for the email sender and short QR links? | No domain in the MVP: the app and the presenter QR use `https://<project>.vercel.app`. Gmail SMTP (app password) is the Supabase custom SMTP for staff, committee and password resets (about 500 a day, UNVERIFIED; docs/03 §4.3); the admin confirms staff accounts in `/admin` when mail fails; students sign up with Google. With a domain later: Brevo with DKIM and a custom domain (post-MVP) | P1 setup (Day 1) |
| Q2 | Is «Продолжить с Google» acceptable as the main way to register, including at the launch? **Answered 14 Dec (owner):** yes; Google is the main path and the only student sign-up on `/go`. **Still open:** does BINOM use Google Workspace with a student email domain (auto-confirms membership)? | personal Google accounts; no domain auto-confirmation until the school answers | P2 |
| Q3 | Who owns the Vercel deployment? Hobby is for personal, non-commercial use. | the owner's personal account for the pilot; move to a school- or partner-owned plan before any commercial use | P1 |
| Q4 | Launch numbers: expected attendance and sign-ups per minute, the buffet item and unit count, who pays, the date, times and buffet location; do the pilot targets in §1.5.3 fit the school's size? | 300 students; «1 позиция: выпечка + сок»; stock = units − 5 %; targets as proposed | P6 (Day 5) |
| Q5 | Who may get a coupon: BINOM students only, or teachers and guests too? | confirmed BINOM student accounts only | P6 |
| Q6 | Personal data: may data stay in Frankfurt or must it be stored in Kazakhstan? When is guardian consent needed (sign-up, showcase, committee)? Who signs the privacy text? Are the retention defaults of §8.11 acceptable? (Age threshold UNVERIFIED.) | Frankfurt for the pilot; the student accepts the terms; guardian consent recorded by staff before committee visibility; retention per §8.11 | P1 (before real data), P2 |
| Q7 | Who generates the missing 3D art (teens, teacher, certificate scroll, QR tile, tray, paw) and by when? | 3D objects only (docs/02 §4.11 interim art) | P1, P7 |
| Q8 | Official BINOM and BI Group seal files, written permission to use them, and who signs certificates (confirming teacher, director or deputy principal)? | BINOM confirmation with the confirming teacher's name; BI Group seal off until written permission | P7 (Day 6) |
| Q9 | Grade range 5–11 or 7–11? | 5–11 allowed; content targets 7–11 | P2 |
| Q10 | Should students be addressed with «ты»? Is gender-neutral wording required everywhere? | «ты»; neutral wording where cheap (§11.1) | P1 |
| Q11 | How may a committee contact a student? | not at all in the MVP; through the school | P5 |
| Q12 | Which 5 coordinators + 1 reserve, and may their launch shift count as confirmed volunteer hours with a certificate? | named by the school 3 days before; yes, through the linked initiative | P6, D7 rehearsal |
| Q13 | Who reviews the Kazakh strings, and by which day? | a Kazakh-language teacher at BINOM reviews `messages/kk.json` and `kk.review.md` before Day 7 | before D7 |
| Q14 | Who prints and hands out the school code, and how often is it rotated? | the school_admin rotates it each term; posters at the entrance and class teachers hand it out | P2 |
| Q15 | Strict launch mode «Только с Telegram» (strongest duplicate protection, more friction): yes or no? | no | P6 / P7 |
| Q16 | Does the school have an official volunteer-hours standard? (The private goal with presets 10 · 20 · 40 · 60 is Stage 2, US-ENG-01.) | no goal in the MVP; presets as proposed for Stage 2 | Stage 2 |
| Q17 | Is showing the holder's first name and grade to buffet volunteers acceptable, with scans deleted 90 days after the campaign? | yes | P6 |
