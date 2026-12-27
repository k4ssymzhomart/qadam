# 05 · Traceability · Qadam

> **Reads with:** `docs/00-requirements.md` (requirement IDs) · `docs/01-product-blueprint.md` §6 (user stories `US-*`) · `docs/03-architecture.md` §6.7 (phase deltas Δ1–Δ7) · `prompts/P1…P7` (prompt stories `P{n}-S{m}`, migrations, tests).

## 1. How to read this document

- **The prompts are the build order.** P1 → P7, one TZ day each (P3 and P4 share day 3; P7 covers days 6 and 7). P6 needs only P1 and P2 and may run third (README). The chained SQL dry run passed in timestamp order and in the run order P1, P2, P6, P3, P4, P5, P7 (P7 §5.1); a phase that pushes a migration older than one already on a hosted project adds `--include-all` (AGENTS.md › Release).
- **IDs come from the source docs.** Requirement IDs are docs/00's 71: G1–G6, U1–U4, ROLE1–ROLE5, FLOW1–FLOW4, F1.1–F6.3 (20), L1–L6, N1–N9, S1–S5, D1–D7 and the Stage-2 items P2.1–P2.5. User stories are docs/01 §6's 128 (93 Must, 31 Should, 4 Stage 2). The prompts deliver them through 147 prompt stories (P1 10 · P2 26 · P3 25 · P4 22 · P5 21 · P6 21 · P7 22); 18 of these implement no docs/01 story and trace only through requirement IDs: P1-S3, P2-S13, P2-S26, P3-S16, P3-S18, P3-S23–S25, P4-S7, P4-S21, P4-S22, P5-S21, P6-S3, P6-S8, P6-S17, P6-S18, P7-S20, P7-S22. Phase deltas are docs/03 §6.7's 59 items (58 numbered, plus the Δ2 companion) in nine migration files.
- **What each section answers.** §2: who builds each requirement and how we know it works. §3: the same for each docs/01 story. §4: each delta item → migration → pgTAP file. §5: everything without a test, listed plainly.
- **Freshness.** Every row was checked against the prompt text after the 14 Dec 2026 audit fixes. A change to a prompt's stories, test names or migrations updates the matching rows here in the same commit.

### 1.1 Columns and notation

| Term | Meaning |
|---|---|
| Owner | The prompt whose header line «Delivers requirements» lists the ID; two prompts when each delivers a named half (e.g. L2: P6 web, P7 Telegram). `*` = no prompt lists the ID under «Delivers»; the prompt shown prepares it and builds its base (G3, N6: P1; S3: P3). `—` = no owner (umbrella goal, context, Stage 2). |
| Touching | Prompts that list the ID under «Touches» or «Prepares», or tag it on one of their stories. |
| Prompt stories | Stories whose header tags the ID. `P2-S6, 8, 14–19` = P2-S6, P2-S8 and P2-S14 … P2-S19. |
| docs/01 stories | Stories whose docs/01 header names the ID. `US-PRIV-01–07` = US-PRIV-01 … US-PRIV-07. «(Stage 2)» marks the four Stage-2 stubs. |
| `NNN` | pgTAP file `supabase/tests/NNN-*.sql` (`pnpm db:test`, local stack). `021` (16) = assertion 16 as numbered in P3 §9.2; `090` §3, `095` B, `700` §5, `710` §4 = the numbered or lettered block of that file in its prompt; text in '…' = an assertion's description, verbatim. «(base)» = one of the 10 tested files that ship with the pack. |
| DB-C05, DB-R13, DB-A07 | docs/04 §8.2 database cases, all written into `041` (DB-C13 stays in `045`; DB-R17 is optional, P6 §5.3). |
| `*.test.ts(x)` | Vitest file under `tests/unit/`. «unit: `fn`» = a Vitest case the prompt names only by function (P2 §9.2, P6 §9). |
| `*.spec.ts` | Playwright spec under `tests/e2e/`. `p2-01` … `p2-09` = `tests/e2e/p2-0n-*.spec.ts` (P2 §9.3). Paths V1–V4, A1–A4, Q1, Z1 = the named P3 paths in `volunteer.spec.ts`, `attendance.spec.ts`, `qr-offline.spec.ts` (P3 §9.4). `launch.spec.ts` step n = P6 §9 step n. `critical/` = `tests/e2e/critical/`; `p7/` = `tests/e2e/p7/`. |
| smoke | `scripts/rls-smoke.ts` (`pnpm smoke:rls`) with each phase's additions. |
| LT-1 … LT-4 | docs/04 §8 load tests, judged by docs/04 §8.7 (kit: P6 §5.10). |
| QA n | Manual QA step n in §9 of the prompt named (P5 groups: T teacher, SA school_admin, C committee, S student). |
| DoD «…» | The named line of that prompt's §10 Definition of done. |
| Status | **built in MVP**: delivered and verified in P1–P7 · **prepared (Stage 2)**: a Stage-2 item; the MVP builds only the groundwork the row names (docs/01 §13, P7 §11) · **Stage 2**: after launch, no prompt story · **n/a**: not a build item. |

## 2. Requirement matrix

One row per docs/00 ID (71): 64 built in MVP, 5 prepared (Stage 2), 2 n/a. Owner, touching prompts and prompt stories come from each prompt's header line and story tags; docs/01 stories from the docs/01 §6 headers. Verification names the strongest checks, not every test.

### 2.1 G · General

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| G1 | P1 | — | P1-S2, 7 | US-FND-01, 03 | `shells.spec.ts`, `overflow.spec.ts`, `portal.spec.ts` (P1 DoD «G1, N1»: 390 / 768 / 1440, 44 px targets) | built in MVP |
| G2 | P7 | — | P7-S7 | US-TG-01 | `telegram/commands.test.ts`; `p7/telegram.spec.ts`; P7 QA 3; P7 DoD «G2, S4» | built in MVP |
| G3 | P1* | P2, P4, P5, P6, P7 | P1-S10 · P2-S14 · P5-S18 · P7-S12–14, 22 | US-FND-07 · US-NOTIF-04 · US-SRCH-05 · US-ENG-01 (Stage 2), 02, 03 | `080` 'touch_activity keeps one row per user per Almaty day'; `analytics.test.ts`; `p2-09` (`app_opened` row); P7 §9.8 metrics SQL; P7 DoD «G3 (touch)» | built in MVP |
| G4 | P1 | P7 | P1-S9 · P7-S20 | US-FND-06 | P1 DoD «G4» (free plans, no card on file); P7 §8 «Free tiers»; keep-alive and storage on the `/admin` health card (P7-S20; P7 QA 9) | built in MVP |
| G5 | — (umbrella) | P4 | P4-S8 | US-WORK-08 | umbrella goal, verified through its parts (FLOW2–FLOW4 rows); its own story P4-S8: `031` 'schoolmates still see the name', P4 QA 10 | built in MVP |
| G6 | — | — | — | — | — (problem statement, docs/01 §1.1) | n/a (context) |

### 2.2 U · Owner's additions

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| U1 | P1 | P2, P6, P7 | P1-S7 · P2-S14 · P6-S10 · P7-S18 | US-FND-01 · US-QA-02 | `pwa.spec.ts`, `install.spec.ts`; `p2-09` (`me-install`); P6 QA 3 (offline coupon); the Manifest check in every phase's DoD | built in MVP |
| U2 | P1 | — | P1-S1–3 | US-FND-03, 08 | P1 DoD «U2» (tokens verbatim, gallery reviewed by the owner); `components.test.tsx`, `art.test.ts`; `screens.spec.ts` | built in MVP |
| U3 | P1 | — | P1-S1 | US-FND-08 | `messages.test.ts` (no literal «Qadam» / «Қадам»); P1 DoD «U3» (`Logo` / `Mark`, brand icons, rename test) | built in MVP |
| U4 | — | — | — | — | — (`prompts/P1…P7`; their stories are mapped in §3) | n/a (this pack) |

### 2.3 ROLE · Roles

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| ROLE1 | P2, P4 | — | P2-S1, 11 · P4-S17–19 | US-AUTH-08 · US-SHOW-01–03 | `p2-01` (guest → `/explore`); `p4-showcase.spec.ts`; `720` 'guest × CAP-A5: no student cards' | built in MVP |
| ROLE2 | P2 | — | P2-S1, 2, 7, 16 | US-AUTH-01, 04 · US-PRIV-02 | `p2-02`, `p2-08`; P2 QA 2 (Google on real phones); P2 DoD «ROLE2» | built in MVP |
| ROLE3 | P2, P5 | — | P2-S1, 7, 9, 20, 24 · P5-S1 | US-AUTH-04, 06 · US-ADM-01, 05 | `p2-03`; `090` 'display name as students address her'; `050` 'school admin verifies a pending teacher'; `p5-teacher-review.spec.ts` | built in MVP |
| ROLE4 | P2, P5 | — | P2-S1, 7, 10, 17, 22, 25 · P5-S9, 10, 19 | US-AUTH-04, 07 · US-PRIV-03, 05 · US-ADM-04, 06 · US-COM-02 | `p2-04`; `091`; `p5-committee.spec.ts`; `095` 'committee finds opted-in students, with a link' | built in MVP |
| ROLE5 | P6 | P2, P3 | P2-S23 · P3-S9, 15, 16 · P6-S2, 12, 17, 18 | US-ADM-02 · US-VOL-17 | `021` (24) `cannot_mark_self`, (59)–(60) initiative grants; path A2; `040` school-scope grant → `not_authorized`; `041` DB-R04–R07; `launch.spec.ts` step 6 | built in MVP |

### 2.4 FLOW · User flows

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| FLOW1 | P2 | P1 | P1-S4 · P2-S1 | US-FND-04 · US-AUTH-04 | `portal.spec.ts` (P1 UI); `p2-01`; P2 DoD «FLOW1 / D2» | built in MVP |
| FLOW2 | P3, P4 | P7 | P3-S2, 4, 17, 25 · P4-S1, 5, 9, 21 | US-VOL-03 · US-CERT-01 | paths V1 + A1–A3 (P3-S25); `p4-works.spec.ts`, `p4-teams.spec.ts`; `critical/j05-join.spec.ts`, `j06-work.spec.ts` | built in MVP |
| FLOW3 | P5 | P3, P7 | P3-S7 · P5-S1, 3, 5 | US-VOL-06, 13 · US-TCH-01, 05 · US-CERT-01 | `p5-teacher-review.spec.ts`; path A3; `020` (15) 'certificate issued automatically (FLOW3, F4.1)'; `critical/j09-review.spec.ts`, `j10-confirm.spec.ts` | built in MVP |
| FLOW4 | P5 | P7 | P5-S9–11 | US-COM-01–03 | `p5-committee.spec.ts`; `095` B; `critical/j11-committee.spec.ts` | built in MVP |

### 2.5 F · Functional

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| F1.1 | P2 | P6 | P2-S2–5, 8 · P6-S7 | US-AUTH-01–03, 05, 10, 11 · US-LCH-03, 14 | `p2-02`, `p2-03`, `p2-04`, `p2-08`; unit: zod onboarding union (P2 §9.2); `launch.spec.ts` step 1; P2 DoD «F1.1» | built in MVP (other providers: §5.2) |
| F1.2 | P3 | P2, P4, P5 | P2-S14 · P3-S18, 19, 21, 25 · P4-S21 · P5-S17 | US-AUTH-13 · US-VOL-13, 14, 18 · US-SRCH-04 · US-CERT-07 (Stage 2) · US-ENG-01 (Stage 2) | path A3 (`hours-row` «+3 ч»); `hours.test.ts`; `021` (32)–(33), (43)–(49); P5 QA S2 (own portfolio) | built in MVP |
| F1.3 | P5 | — | P5-S9, 10 | US-COM-01, 02 | `p5-committee.spec.ts` (filters); `committee-filters.test.ts`; `095` B | built in MVP |
| F2.1 | P3 | P4 | P3-S1–3, 7–10, 25 · P4-S18 | US-VOL-01, 02, 06–08, 15, 16 · US-SHOW-02 | paths V1, V4; `feed-filters.test.ts`; `021` (5)–(15) | built in MVP |
| F2.2 | P3 | — | P3-S3–6, 25 | US-VOL-03–05, 16 | paths V1, V2; smoke race of P3-S4; `020` (1)–(6); `021` (16)–(21) | built in MVP |
| F2.3 | P3 | P5 | P3-S11–15, 17, 25 · P5-S1, 5 | US-VOL-09–13, 17 | paths A1–A4, Z1; `020` (7)–(14); `021` (22)–(42); P3 QA 4 (real scan in iPhone Safari) | built in MVP |
| F3.1 | P4 | — | P4-S1, 2, 7 | US-WORK-01, 02 | `p4-works.spec.ts`; `files.test.ts`, `links.test.ts`, `schemas.test.ts` | built in MVP |
| F3.2 | P4 | — | P4-S9–12, 22 | US-TEAM-01–04 | `p4-teams.spec.ts`; `031` 'a project team stops at 8 people', 'a 6th pending application is refused'; `message.test.ts` | built in MVP |
| F3.3 | P4 | P7 | P4-S13–16, 19 · P7-S4 | US-HACK-01–05 · US-SHOW-03 | `p4-hackathon.spec.ts`; `state.test.ts`, `hackathon-schema.test.ts`; `700` §5; `p7/hackathon.spec.ts` | built in MVP |
| F3.4 | P5 | P4 | P4-S5, 6 · P5-S1–4, 6 | US-WORK-05–07 · US-TCH-02, 03, 06 | `p5-teacher-review.spec.ts`; `review-schema.test.ts`; `095` D; `030` (base statuses); `p4-works.spec.ts` (student side) | built in MVP |
| F4.1 | P7 | P3, P5 | P3-S17, 20, 25 · P5-S4, 5, 20 · P7-S1, 4, 5 | US-HACK-05 · US-TCH-04, 05 · US-CERT-01, 06, 07 (Stage 2) | `020` (15); `021` (40); `095` 'the certificate snapshot carries the date'; `700` 'finish issues 3 hackathon + 3 award certificates'; path A3 | built in MVP |
| F4.2 | P7 | — | P7-S1, 3 | US-CERT-02, 05 | `pdf/certificate.test.ts`; `p7/partners.spec.ts`; P7 QA 9 (two seals on a new award) | built in MVP |
| F4.3 | P7 | P5 | P5-S21 · P7-S1, 2, 6 | US-CERT-02–04 | `p7/certificates.spec.ts`; `certificates/code.test.ts`; `710` 'the old code verifies as revoked' | built in MVP |
| F5.1 | P5 | — | P5-S9, 14 | US-SRCH-01 | `p5-search.spec.ts`; `095` 'a member student gets no people from search'; `result-href.test.ts` | built in MVP |
| F5.2 | P7 | P3 | P3-S4, 10, 22 · P7-S8, 10–12 | US-VOL-15 · US-NOTIF-01–04 · US-TG-02 | path V1 (`notification-bell-dot`); `kinds.test.ts`; `telegram/render.test.ts`, `fanout.test.ts`, `flush-coverage.test.ts`; `700` §4 | built in MVP |
| F5.3 | P5 | P6 | P5-S15, 18 · P6-S5 | US-SRCH-02, 05 · US-LCH-09 | `p5-moderation-stats.spec.ts`; `portal-counters.test.ts`; `041` DB-A07 | built in MVP |
| F5.4 | P5 | P7 | P5-S12, 13, 16, 17 · P7-S15 | US-PRIV-06 · US-COM-04, 05 · US-SRCH-03, 04 | `p5-committee.spec.ts` (PDF, XLSX, CSV); `csv.test.ts`, `portfolio-pdf.test.ts`; P5 QA SA6, S2 | built in MVP |
| F6.1 | P7 | — | P7-S7 | US-TG-01 | `p7/telegram.spec.ts` (`settings-telegram-connect`); `telegram/commands.test.ts` (`/start <token>`) | built in MVP |
| F6.2 | P7 | — | P7-S8, 11 | US-NOTIF-03 · US-TG-02, 04 | `telegram/render.test.ts`, `fanout.test.ts`; `700` 'quiet hours: only a bullying report goes out'; `jobs/clock.test.ts` | built in MVP |
| F6.3 | P7 | P3 | P3-S11 · P7-S9 | US-VOL-09 · US-TG-03 | path Q1 (`/me/qr` offline); `telegram/commands.test.ts` (`/qr`, `/events`, `/coupon`); `p7/telegram.spec.ts` (`me-qr-telegram`) | built in MVP |

### 2.6 L · Launch module

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| L1 | P6 | P2, P7 | P2-S5, 13 · P6-S1, 3, 6–8 · P7-S21 | US-AUTH-11 · US-LCH-01–03 | `launch.spec.ts` steps 1, 7; unit: `inAppStatus`, `deriveCampaignState`; P6 QA 1–5 | built in MVP |
| L2 | P6, P7 | P2 | P2-S13 · P6-S1, 3, 9, 10, 18 · P7-S9, 21 | US-LCH-04, 05 · US-TG-03 | `041` DB-C01–C12, C14–C16; `045` 'coupon issued automatically on confirmation' (DB-C13); `launch.spec.ts` step 2; `telegram/commands.test.ts` (coupon photo after `/start`) | built in MVP |
| L3 | P6 | P2, P7 | P2-S23 · P6-S1, 2, 12, 15–18 · P7-S21 | US-ADM-02 · US-LCH-01, 06, 10 | `040` (school-scope grant → `not_authorized`); `041` DB-R04–R07, DB-R13; `launch.spec.ts` steps 3, 6 | built in MVP |
| L4 | P6 | P7 | P6-S3–5, 11, 13–15, 18 · P7-S21 | US-LCH-06, 09, 12, 13 | `040` 'first scan redeems (URL form accepted) and shows the first name (L4)'; `041` DB-R01; smoke 20-scan race; LT-1 | built in MVP |
| L5 | P6 | P7 | P6-S5, 10, 11, 14, 15, 18 · P7-S21 | US-LCH-05, 07, 12 | `040` 'repeat scan or screenshot is red (L5)'; `041` DB-R02, DB-R03; unit `screenFor`; `launch.spec.ts` steps 3–4 | built in MVP |
| L6 | P6 | P2, P7 | P2-S2 · P6-S9, 18 · P7-S21 | US-AUTH-01 · US-LCH-04, 08 | `040` 'same canonical Gmail on another account -> no second coupon (L6)'; `041` DB-C07, DB-C08; `070` 'dedupe key survives deletion (no coupon farming by delete + re-register)'; P2 QA 2 | built in MVP |

### 2.7 N · Non-functional

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| N1 | P1 | P3, P7 | P1-S2, 7 · P7-S18 | US-FND-01, 03 · US-QA-02 | as G1; `p7/a11y.spec.ts` (axe on every role's routes, reduced motion) | built in MVP |
| N2 | P1 | P2 | P1-S4, 6 · P2-S1, 18 | US-FND-02 | `i18n.spec.ts`; `locales.test.ts`, `request.test.ts`, `messages.test.ts`; `pnpm i18n:check` in CI | built in MVP |
| N3 | P1 | P2, P6, P7 | P1-S1, 3, 4 · P2-S8 · P6-S21 · P7-S18 | US-FND-04 · US-AUTH-05 · US-LCH-14 · US-QA-02 | `portal.spec.ts` (one ink action, 360 px); `critical/j01-onboarding.spec.ts` (≤ 45 s); `p7/a11y.spec.ts`; Lighthouse accessibility ≥ 95 in every phase's DoD | built in MVP |
| N4 | P4 | P1 | P1-S8 · P4-S2, 15 | US-WORK-02 · US-HACK-03 | `files.test.ts` (the 7 types; `.mov`, `.heic`, `.svg`, `.zip` refused); `links.test.ts`; the five buckets with the docs/03 §9.1 limits, local and hosted (P1-S8, P1 DoD) | built in MVP |
| N5 | P2 | P4, P5, P7 | P2-S8, 15, 26 · P4-S3, 7, 17, 22 · P5-S3, 7 | US-AUTH-05, 13 · US-PRIV-01 · US-WORK-03 · US-TCH-03 | `p2-06`; `092` (pseudonym `23505`); `031` 'grade 7 + signed by name: the showcase shows the pseudonym (R7)'; `010` 'pseudonymous work shows the pseudonym' | built in MVP |
| N6 | P1* | P2, P3, P4, P5, P6, P7 | P1-S5 · P2-S11 · P3-S24 · P4-S4, 7, 17 · P5-S10 · P6-S11 · P7-S17 | US-FND-05 · US-AUTH-08 · US-WORK-04 · US-SHOW-01 · US-QA-01 | `seo.spec.ts`, `seo.test.ts` (P1); `p7/seo.spec.ts`; `720` guest rows; P1 DoD (N6 baseline, `curl -I` on production) | built in MVP |
| N7 | P2 | — | P2-S4 | US-AUTH-03 | `092` (no `%password%` column in `public` or `private`); P2 DoD «N7» | built in MVP |
| N8 | P1 | P2, P3, P4, P5, P6, P7 | P1-S8 · P2-S12, 26 · P3-S23 · P4-S22 · P6-S18 · P7-S17 | US-FND-06 · US-AUTH-09 · US-QA-01 | `001` 'RLS is on for every public table', 'RLS is on for private tables too'; role tests `092`, `021`, `031`, `095`, `041`, `720`; smoke; hosted `tables_without_rls` = 0 (P1 DoD «N8») | built in MVP |
| N9 | P2 | P1, P3, P4, P5, P6, P7 | P1-S5 · P2-S6, 8, 14–19, 21, 22, 26 · P3-S24 · P4-S3, 4, 20, 22 · P5-S6–8, 10, 14, 19 · P7-S10, 15–17 | US-FND-05 · US-AUTH-12 · US-PRIV-01–07 · US-ADM-03, 04 · US-NOTIF-02 · US-WORK-04 · US-MOD-01, 02 · US-TCH-06 · US-QA-01 | `090`, `092`; `095` E; `720`; `050` (base); `p2-05`, `p2-06` | built in MVP |

### 2.8 S · Stack

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| S1 | P1 | — | P1-S9 | US-FND-06 | P1 DoD «S1» (Next 16.5.1 and Tailwind 4.3.5 pinned, Vercel Hobby); CI app job; P1 QA 12 (production on Vercel, `fra1`) | built in MVP |
| S2 | P1 | — | P1-S8, 9 | US-FND-06 | P1 DoD «S2» (15/15 migrations locally and on both hosted projects); CI db job; P1 QA 13 | built in MVP |
| S3 | P3* | P6 | P3-S13 | — | `parse-scan-payload.test.ts`; paths A1, Z1 (WASM served); `launch.spec.ts` steps 3–4; P3 QA 4. Scanning uses `barcode-detector`, a justified deviation from the suggested `html5-qrcode` (docs/03 §2.4) | built in MVP |
| S4 | P7 | — | P7-S7 | US-TG-01 | `p7/telegram.spec.ts` (webhook 401 without the secret); `telegram/commands.test.ts`; P7 DoD «G2, S4» | built in MVP |
| S5 | P7 | — | P7-S1 | US-CERT-02 | `pdf/certificate.test.ts` (KK render, < 300 KB, A4 landscape); P7 DoD «S5» | built in MVP |

### 2.9 D · 7-day plan

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| D1 | P1 | — | P1-S3, 9 | US-FND-06 | P1 DoD «D1» (STOP A, `docs/screens/P1/`, `PROGRESS.md`); `screens.spec.ts`; `pnpm db:test` (98 assertions) | built in MVP |
| D2 | P2 | P1 | P2-S1 (+ P1-S6 skeleton) | US-FND-02 | `p2-01`–`p2-04`, `p2-08`; `i18n.spec.ts` (P1 skeleton); P2 DoD «FLOW1 / D2» | built in MVP |
| D3 | P3, P4 | — | — | — | P3 DoD «D3» (paths V1, V4; QA 1, 5); P4 DoD «D3» (projects half: `p4-works.spec.ts`) | built in MVP |
| D4 | P5 | — | P5-S1, 9 | — | `p5-teacher-review.spec.ts`, `p5-committee.spec.ts`; P5 DoD «D4» (the §2 demo on a phone and a laptop) | built in MVP |
| D5 | P6 | — | P6-S18 | — | `041`, the edited `001` / `040`, `045`, smoke (P6 DoD «D5»); `launch.spec.ts` | built in MVP |
| D6 | P7 | — | P7-S1, 8 | — | `pdf/certificate.test.ts`, `p7/certificates.spec.ts`, `p7/telegram.spec.ts`; P7 DoD «D6» (generator and bot live in production) | built in MVP |
| D7 | P7 | P6 | P6-S4, 19, 20 · P7-S19–21 | US-LCH-11, 13 · US-QA-03, 04 | LT-1…LT-4 judged by docs/04 §8.7; `critical/*`; P7 §9.5 step 4 (production smoke, rehearsal sheet); P6 DoD «D7 (prepared)», P7 DoD «D7» | built in MVP |

### 2.10 P2 · Stage 2

| ID | Owner | Touching | Prompt stories | docs/01 stories | Verification | Status |
|---|---|---|---|---|---|---|
| P2.1 | — (Stage 2) | P7 | P7-S4, 22 | US-HACK-06 (Stage 2) | `700` 'status finished, place 1 stored' (the `rank` that Stage 2 builds on); readiness note P7 §11 | prepared (Stage 2) |
| P2.2 | — (Stage 2) | P7 | P7-S22 | — | none (readiness: `analytics_events`, `activity_days`, `stats()`, `admin_health()`, the WVC snippet; P7 §11) | prepared (Stage 2) |
| P2.3 | — (Stage 2) | P7 | P7-S3, 22 | US-CERT-05 | `p7/partners.spec.ts` (partner and seal added without a code change); P7 QA 9 | prepared (Stage 2) |
| P2.4 | — (Stage 2) | P7 | P7-S22 | US-WORK-09 (Stage 2) | none (rule only: no student file leaves the platform without a school-approved provider and opt-in; P7 §11) | prepared (Stage 2) |
| P2.5 | — (Stage 2) | P7 | P7-S22 | — | none (the installable PWA of U1; every rule in RPCs and server actions; P7 §11) | prepared (Stage 2) |

## 3. User-story matrix

One row per docs/01 story (128): priority and owning phase as docs/01 states them, the prompt stories that cite the story ID, and the tests that check those prompt stories. Every Must and Should story (124) has at least one prompt story; the four Stage-2 stories are marked **Stage 2** and have none.

### 3.1 FND · Foundation and shell

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-FND-01 | Install and open like an app | Must | P1, P2 | P1-S7 · P2-S14 | `pwa.spec.ts`, `install.spec.ts`; `p2-09` (`me-install`) |
| US-FND-02 | Read everything in my language | Must | P1 | P1-S6 | `i18n.spec.ts`; `locales.test.ts`, `dates.test.ts`, `plural.test.ts`; `pnpm i18n:check` |
| US-FND-03 | Navigate with my role's tab bar | Must | P1 | P1-S2 | `shells.spec.ts`, `overflow.spec.ts`; `nav.test.ts` |
| US-FND-04 | See a calm first screen | Must | P1, P2 | P1-S4 · P2-S1 | `portal.spec.ts`; `p2-01`; LCP in P7's Lighthouse run (P7-S18) |
| US-FND-05 | Keep children's pages out of search engines | Must | P1 | P1-S5 | `seo.spec.ts`, `seo.test.ts`; `p7/seo.spec.ts` |
| US-FND-06 | Start from a working project on free tiers | Must | P1 | P1-S8, 9 | `pnpm db:test` after P1 (12 files, 98 assertions, incl. `001`, `005`, `080`); smoke; hosted check (P1 §5.5) |
| US-FND-07 | Count what matters from day one | Should | P1, P2 | P1-S10 · P2-S14 | `080`; `analytics.test.ts`; `p2-09` |
| US-FND-08 | Look like Fammy, carry the Qadam logo | Must | P1 | P1-S1 | `components.test.tsx`, `art.test.ts`, `messages.test.ts`; `screens.spec.ts`; P1 QA 10 |

### 3.2 AUTH · Accounts, sign-in, onboarding, profile

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-AUTH-01 | Sign up and sign in with Google | Must | P2 | P2-S2 | unit: callback route (PKCE error codes); P2 QA 2 (Google on real phones) |
| US-AUTH-02 | Sign in with a 6-digit email code | Must | P2 | P2-S3 | `p2-08`; unit: OTP wrong-vs-expired mapping; P2 QA 4 |
| US-AUTH-03 | Register with email and password | Must | P2 | P2-S4 | `092` (N7); unit: `maskEmail`, zod password; P2 QA 4 |
| US-AUTH-04 | Enter through my role | Must | P2 | P2-S1, 7 | `p2-01`, `p2-03`, `p2-04`; unit `roleHome` |
| US-AUTH-05 | Onboard in under a minute | Must | P2 | P2-S8 | `p2-02`; unit `firstUnanswered`; `critical/j01-onboarding.spec.ts` (≤ 45 s) |
| US-AUTH-06 | Request teacher verification | Must | P2 | P2-S9 | `p2-03`; `090` §6 |
| US-AUTH-07 | Join as a committee member with an invite code | Must | P2 | P2-S10 | `p2-04`; `091` |
| US-AUTH-08 | Look around as a guest | Must | P2 | P2-S11 | `p2-01` |
| US-AUTH-09 | Hit a clear wall when I lack access | Must | P2 | P2-S12 | `p2-07`; `092`; smoke |
| US-AUTH-10 | Reset my password | Must | P2 | P2-S4 | P2 QA 4 (manual only) |
| US-AUTH-11 | Get in from a messenger's in-app browser | Must | P2 | P2-S2, 5 | unit: `inAppStatus`, `chromeIntentUrl`, callback route; P2 QA 3 |
| US-AUTH-12 | Sign out cleanly on a shared phone | Must | P2 | P2-S6 | unit `clearOfflineCaches` |
| US-AUTH-13 | Have a profile page from day one | Must | P2 | P2-S14, 18 | `p2-09`; `p2-06` (`settings-grade`); `090` §3 |

### 3.3 PRIV · Privacy controls

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-PRIV-01 | Choose how my name appears | Must | P2 | P2-S8, 15 · P4-S3 | `p2-06`; `092` (`23505`); `031` (signature) |
| US-PRIV-02 | Prove I study at my school | Must | P2 | P2-S8, 16 | `p2-02` (`confirm-school-sheet`); `090` §1–2; smoke |
| US-PRIV-03 | Decide whether committees can find me | Must | P2 | P2-S8, 17 | `p2-06`; `090` §3–5 |
| US-PRIV-04 | Delete my account | Should | P2, P7 | P2-S19 · P7-S16 | `p2-07` (`deletion-pending` → `deletion-cancel`); `070`; P7 deletion job: none |
| US-PRIV-05 | See who viewed my portfolio | Should | P5 | P5-S19 | `p5-committee.spec.ts` (`profile-views-row`); P5 QA S3, S5 |
| US-PRIV-06 | Download my data | Should | P7 | P2-S19 · P7-S15 | `710` 'the student still gets her own email in the data export'; P2 QA 13 (JSON); P7 QA 4 (`files_signed`) |
| US-PRIV-07 | Sign out everywhere | Should | P2 | P2-S6 | P2 QA 13 (manual only) |

### 3.4 ADM · School and platform administration

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-ADM-01 | Approve and revoke teachers of my school | Must | P2 | P2-S20 | `p2-03` (zavuch approves); `050` 'school admin verifies a pending teacher'; P2 QA 8 |
| US-ADM-02 | Give a student the coordinator status | Must | P2 | P2-S23 | unit: grant expiry defaults per scope; `092` (grant visibility); P2 QA 10 |
| US-ADM-03 | Confirm students of my school | Must | P2 | P2-S21 | `p2-05`; `090` §7 |
| US-ADM-04 | Record guardian consent | Must | P2 | P2-S22 | `p2-05`, `p2-06`; `090` §4; smoke |
| US-ADM-05 | Set up schools and deputy principals | Should | P2 | P2-S24 | `p2-03` (deputy request declined); P2 QA 11 |
| US-ADM-06 | Issue committee invite codes | Must | P2 | P2-S25 | `p2-04`; `091` |

### 3.5 VOL · Volunteering

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-VOL-01 | Find an action that fits my week | Must | P3 | P3-S1 | path V1; `feed-filters.test.ts`; P3 QA 1 |
| US-VOL-02 | See actions for my interests first | Should | P3 | P3-S2 | `021` (21) |
| US-VOL-03 | Join in one tap | Must | P3 | P3-S4 | path V1; smoke race; `event-card.test.tsx` |
| US-VOL-04 | Wait for a place | Must | P3 | P3-S5 | path V2; `021` (18)–(20), (23) |
| US-VOL-05 | Cancel my spot | Must | P3 | P3-S6 | path V1 (cancel); `020` (4)–(5) |
| US-VOL-06 | Publish a volunteer initiative | Must | P3 | P3-S7 | `021` (10)–(12), (57)–(58); `initiative-input.test.ts`; P3 QA 5 |
| US-VOL-07 | Propose my own initiative | Should | P3 | P3-S8 | path V4; `021` (6)–(7), (13) |
| US-VOL-08 | Approve a student's proposal | Should | P3 | P3-S9 | path V4; `021` (11)–(14) |
| US-VOL-09 | Show my participant QR | Must | P3 | P3-S11 | path Q1; `parse-scan-payload.test.ts` |
| US-VOL-10 | Mark attendance from a list | Must | P3 | P3-S12 | `021` (22); path A1 (counter); P3 QA 5 |
| US-VOL-11 | Mark attendance by scanning | Must | P3 | P3-S13 | paths A1, Z1; `021` (25)–(29) |
| US-VOL-12 | Add a walk-in | Should | P3 | P3-S14 | path A1 (walk-in); `021` (30)–(31) |
| US-VOL-13 | Confirm the participant list | Must | P3 | P3-S17 | path A3; `020` (13)–(15); `021` (34)–(41) |
| US-VOL-14 | See my volunteer hours | Must | P3 | P3-S19 | path A3 (`hours-row`); `hours.test.ts` |
| US-VOL-15 | Change or cancel an initiative | Should | P3 | P3-S10 | `021` (51)–(54); `kinds.test.ts` |
| US-VOL-16 | See everything before joining | Must | P3 | P3-S3 | `021` (16); `overlap.test.ts`, `join-state.test.ts` |
| US-VOL-17 | Scan participants as a coordinator | Must | P3 | P3-S15 | path A2; `021` (24)–(26); `home-pill.test.ts` |
| US-VOL-18 | Report an error in my hours | Should | P3 | P3-S21 | `021` (43)–(49) |

### 3.6 NOTIF · Notifications

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-NOTIF-01 | Get in-app notifications | Must | P3 | P3-S22 | path V1 (`notification-bell-dot`, `notification-item`); `kinds.test.ts` |
| US-NOTIF-02 | Choose what reaches me in Telegram | Must | P7 | P7-S10 | `p7/telegram.spec.ts` (group toggle); `telegram/groups.test.ts`; P7 QA 3 |
| US-NOTIF-03 | Be reminded before an event | Should | P7 | P7-S11 | `700` §3–4; `jobs/clock.test.ts` |
| US-NOTIF-04 | Get one weekly digest | Should | P7 | P7-S12 | `jobs/clock.test.ts` (Sunday gate only) |

### 3.7 WORK · Projects and research

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-WORK-01 | Start a work in the builder | Must | P4 | P4-S1 | `p4-works.spec.ts`; `schemas.test.ts` |
| US-WORK-02 | Attach files and links | Must | P4 | P4-S2 | `p4-works.spec.ts`; `files.test.ts`, `links.test.ts`; P4 QA 2 (`exiftool`) |
| US-WORK-03 | Sign each work my way | Must | P4 | P4-S3 | `p4-works.spec.ts` (`builder-no-surname`); `031` (G3) |
| US-WORK-04 | Choose who can see the work | Must | P4 | P4-S4 | `p4-showcase.spec.ts` («Работа недоступна»); P4 QA 4, 10 |
| US-WORK-05 | Send a work for review | Must | P4 | P4-S5 | `p4-works.spec.ts` (submit, withdraw) |
| US-WORK-06 | Fix and resubmit | Must | P4 | P4-S6 | `p4-works.spec.ts` (s2 → «Раунд 2»); `030` 'resubmission' |
| US-WORK-07 | Follow my work's status | Must | P4 | P4-S6 | `p4-works.spec.ts` (`work-status`); `status.test.ts` |
| US-WORK-08 | Browse my school's works | Should | P4 | P4-S8 | `031` 'schoolmates still see the name'; P4 QA 10 |
| US-WORK-09 | Check formatting with an assistant | **Stage 2** | — | — | — (docs/01 §13) |

### 3.8 TEAM · Teams

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-TEAM-01 | Open a team call | Must | P4 | P4-S9 | `p4-teams.spec.ts`; `031` (`team_full`) |
| US-TEAM-02 | Apply to a team | Must | P4 | P4-S10 | `p4-teams.spec.ts`; `message.test.ts`; `031` (`too_many_applications`) |
| US-TEAM-03 | Accept or decline applicants | Must | P4 | P4-S11 | `p4-teams.spec.ts` (`application-accept`) |
| US-TEAM-04 | Leave a team or hand over the lead | Should | P4 | P4-S12 | `031` 'the leaver's role opens again'; P4 QA 7 |

### 3.9 HACK · Hackathons

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-HACK-01 | Announce a hackathon | Must | P4 | P4-S13 | `hackathon-schema.test.ts`; P4 QA 8 |
| US-HACK-02 | Register our team | Must | P4 | P4-S14 | `p4-hackathon.spec.ts`; `state.test.ts` |
| US-HACK-03 | Upload final materials | Must | P4 | P4-S15 | `p4-hackathon.spec.ts` (`materials-submit`) |
| US-HACK-04 | Manage teams and materials as the organiser | Must | P4 | P4-S16 | `p4-hackathon.spec.ts` (`organiser-panel`); `state.test.ts` |
| US-HACK-05 | Finish with results and certificates | Should | P7 | P7-S4 | `700` §5; `p7/hackathon.spec.ts`; `hackathons/places.test.ts`; `710` §5 |
| US-HACK-06 | Judge with a jury and ratings | **Stage 2** | — | — | — (docs/01 §13) |

### 3.10 SHOW · Guest showcase

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-SHOW-01 | Browse the showcase as a guest | Must | P4 | P4-S17 | `p4-showcase.spec.ts`; `031` guest rows; `010` (base) |
| US-SHOW-02 | Open a public initiative and sign up | Must | P4 | P4-S18 | `p4-showcase.spec.ts` (`public-initiative-join`) |
| US-SHOW-03 | Read a public hackathon announcement | Should | P4 | P4-S19 | `p4-showcase.spec.ts` (`hackathon-card`); `710` §5 |

### 3.11 MOD · Moderation

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-MOD-01 | Report something wrong | Should | P4 | P4-S20 · P5-S7 | P4 QA 13; `095` E |
| US-MOD-02 | Handle reports | Should | P5 | P5-S8 | `p5-moderation-stats.spec.ts`; `095` E |

### 3.12 TCH · Teacher cabinet

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-TCH-01 | Start from an inbox that says what to do | Must | P5 | P5-S1 | `p5-teacher-review.spec.ts` (`inbox-row`, `inbox-primary`); `inbox.test.ts` |
| US-TCH-02 | Work through the review queue | Must | P5 | P5-S2 | P5 QA T6 (manual only) |
| US-TCH-03 | Review a work in one screen | Must | P5 | P5-S3 | `p5-teacher-review.spec.ts`; `review-schema.test.ts`; `critical/j09-review.spec.ts` |
| US-TCH-04 | Record a project defence | Must | P5 | P5-S4 | `p5-teacher-review.spec.ts`; `095` D |
| US-TCH-05 | Confirm participants from the inbox | Must | P5 | P5-S5 | `p5-teacher-review.spec.ts` (`inbox-section-confirm`); `critical/j10-confirm.spec.ts` |
| US-TCH-06 | Reopen a reviewed work | Should | P5 | P5-S6 | P5 QA T8 (sees the control; the reopen itself is not run) |

### 3.13 COM · Committee

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-COM-01 | Search students by what they did | Must | P5 | P5-S9 | `p5-committee.spec.ts`; `committee-filters.test.ts` |
| US-COM-02 | Open a verified portfolio | Must | P5 | P5-S10 | `p5-committee.spec.ts`; `095` B; `720` committee rows; `portfolio-model.test.ts` |
| US-COM-03 | Keep a shortlist | Should | P5 | P5-S11 | `p5-committee.spec.ts` (star, note) |
| US-COM-04 | Export a portfolio to PDF | Must | P5 | P5-S12 | `p5-committee.spec.ts` (`portfolio-download-pdf`); `portfolio-pdf.test.ts` |
| US-COM-05 | Export a shortlist to a spreadsheet | Must | P5 | P5-S13 | `p5-committee.spec.ts` (XLSX, CSV); `csv.test.ts` |

### 3.14 SRCH · Search, statistics, exports

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-SRCH-01 | Search everything from one box | Must | P5 | P5-S14 | `p5-search.spec.ts`; `095` C; `result-href.test.ts` |
| US-SRCH-02 | See school numbers | Must | P5 | P5-S15 | `p5-moderation-stats.spec.ts` (`stat-tile-volunteer_hours`); P5 QA SA5 |
| US-SRCH-03 | Download the participant list | Should | P5 | P5-S16 | P5 QA SA6; `csv.test.ts` (the CSV helper only) |
| US-SRCH-04 | Download my own portfolio | Must | P5 | P5-S17 | `portfolio-pdf.test.ts`; P5 QA S2 |
| US-SRCH-05 | Show school life on the portal | Should | P5 | P5-S18 | `portal-counters.test.ts`; `p5-moderation-stats.spec.ts` (no `portal-counters` for a guest) |

### 3.15 LCH · Launch module

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-LCH-01 | Set up the launch campaign | Must | P6 | P6-S1, 2 | `041` DB-A04, DB-R05; `launch.spec.ts` step 7; P6 QA 1 |
| US-LCH-02 | Show the QR on the big screen | Must | P6 | P6-S6 | `launch.spec.ts` step 7 (`presenter-qr`) |
| US-LCH-03 | Register from the hall in under a minute | Must | P6 | P6-S7 | `launch.spec.ts` step 1; unit `LaunchProfileInput`; P6 QA 2 |
| US-LCH-04 | Get exactly one coupon after confirming | Must | P6 | P6-S9 | `041` DB-C01–C12, C14–C16; `045` (DB-C13); `launch.spec.ts` step 2 |
| US-LCH-05 | Show my coupon, even offline | Must | P6 | P6-S10 | `launch.spec.ts` steps 2, 5; unit `couponViewState`; P6 QA 3 |
| US-LCH-06 | Scan a valid coupon | Must | P6 | P6-S13, 14 | `launch.spec.ts` step 3; `041` DB-R01; `040`; LT-1 |
| US-LCH-07 | Catch a reused coupon | Must | P6 | P6-S14 | `launch.spec.ts` step 4; `041` DB-R02 |
| US-LCH-08 | Stop mass duplicates | Must | P6 | P6-S9 | `040` (canonical Gmail); `041` DB-C07, DB-C08; `070` (dedupe key) |
| US-LCH-09 | Watch live and handle exceptions | Should | P6 | P6-S5 | `041` DB-A06, DB-A07; P6 QA 11 |
| US-LCH-10 | Know why the scanner cannot scan | Must | P6 | P6-S12, 15, 16 | `launch.spec.ts` steps 4, 6; unit `screenFor`; `041` DB-R04–R10, DB-R16 |
| US-LCH-11 | Rehearse before launch day | Must | P6, P7 | P6-S19, 20 · P7-S21 | LT-1…LT-4 (docs/04 §8.7; local runs per P6 §5.10); P7 §9.5 step 4 |
| US-LCH-12 | Coupon page for a normal camera | Must | P6 | P6-S11 | `launch.spec.ts` step 6 (`coupon-info-not-found`); P6 QA 8 |
| US-LCH-13 | Test mode, probe coupon and reset | Must | P6 | P6-S4 | `041` DB-A01–A03; `launch.spec.ts` step 1 (`go-test-ribbon`) |
| US-LCH-14 | Finish my profile after the event | Should | P6 | P6-S21 | none (P2 QA 5 checks the card for P2's own onboarding only) |

### 3.16 CERT · Certificates

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-CERT-01 | Get a certificate automatically | Must | P3, P5, P7 | P3-S17, 20 · P5-S4, 20 · P7-S1 | path A3 (`certificate-card`); `p5-teacher-review.spec.ts`; `p7/certificates.spec.ts` |
| US-CERT-02 | Download an official-looking PDF | Must | P7 | P7-S1 | `p7/certificates.spec.ts` (`certificate-pdf`); `pdf/certificate.test.ts`; `710` §2 |
| US-CERT-03 | Verify a certificate | Must | P7 | P7-S2 | `p7/certificates.spec.ts` (`data-status`); `certificates/code.test.ts` |
| US-CERT-04 | Revoke and correct a certificate | Should | P7 | P7-S6 | `p7/certificates.spec.ts` (revoke, PDF 410); `710` §4 |
| US-CERT-05 | Add partner seals without code changes | Must | P7 | P7-S3 | `p7/partners.spec.ts`; P7 QA 9 |
| US-CERT-06 | Award a certificate by hand | Should | P7 | P7-S5 | P7 QA 6; `050` 'students cannot issue certificates' (denial only) |
| US-CERT-07 | Certify a year of volunteer hours | **Stage 2** | — | — | — (P7 §3 out of scope; docs/01 §13) |

### 3.17 TG · Telegram bot

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-TG-01 | Link my Telegram | Must | P7 | P7-S7 | `p7/telegram.spec.ts`; `telegram/commands.test.ts` |
| US-TG-02 | Get instant Telegram notifications | Must | P7 | P7-S8 | `telegram/render.test.ts`, `fanout.test.ts`, `flush-coverage.test.ts`; `700` §4 |
| US-TG-03 | Use the bot for my QR, events and coupon | Must | P7 | P7-S9 | `telegram/commands.test.ts`; `p7/telegram.spec.ts` (`me-qr-telegram`) |
| US-TG-04 | Teachers use the bot too | Should | P7 | P7-S11 | `700` §4 (work throttle); `jobs/clock.test.ts` |

### 3.18 ENG · Engagement

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-ENG-01 | Set a personal hours goal | **Stage 2** | — | — | — (P3 §0 item 4; P7 §3; docs/01 §13) |
| US-ENG-02 | Collect milestone medals | Should | P7 | P7-S13 | `profile/medals.test.ts`; P7 QA 4 |
| US-ENG-03 | Share my portfolio card | Should | P7 | P7-S14 | P7 QA 4 (manual only) |

### 3.19 QA · Hardening and rehearsal

| Story | Title | Priority | Phase | Prompt stories | Tests |
|---|---|---|---|---|---|
| US-QA-01 | Prove students' data is protected | Must | P7 | P7-S17 | `720`; smoke (P7 additions); `pnpm db:advisors` |
| US-QA-02 | Accessible and fast | Must | P7 | P7-S18 | `p7/a11y.spec.ts`; Lighthouse (P7 §9.4) |
| US-QA-03 | Critical paths pass end to end | Must | P7 | P7-S19 | `critical/*`; `launch.spec.ts` re-run |
| US-QA-04 | Rehearse and decide go/no-go | Must | P7 | P7-S21 | P7 §9.5 step 4 (staging LT runs, production smoke, docs/04 §9.6 sheet); the go/no-go itself is manual |

## 4. Phase-delta matrix (docs/03 §6.7)

Each delta is one migration written by its phase, after the 14 tested files (`20261215000100_foundation.sql` … `20261215001400_retention.sql`). P2 adds one companion file (Δ2c here) and P7 one hardening file, which docs/03 §6.7 lists without a Δ number (P7h.1–P7h.5 here). Items Δ3.14 and Δ4.6 are split into their gap fills G1–G5 and G1–G3: 65 rows in §4.3. «none (§5.5)» marks an open gap.

### 4.1 Migrations

| Delta | Phase | Migration | pgTAP files it brings |
|---|---|---|---|
| Δ1 | P1 | `20261215001500_analytics_events.sql` | `080` (new); `005` (new, no migration) |
| Δ2 | P2 | `20261216000100_membership_consent.sql` | `090` (new); `092` (new, role matrix for P2) |
| Δ2c | P2 | `20261216000200_identity_gaps.sql` | `091` (new) |
| Δ3 | P3 | `20261217000100_volunteering_rules.sql` (+ `supabase/seed.sql`) | `020` (edited, 11 → 15); `021` (new) |
| Δ4 | P4 | `20261217000200_works_teams_rules.sql` | `031` (new) |
| Δ5 | P5 | `20261218000100_committee_moderation.sql` | `095` (new) |
| Δ6 | P6 | `20261219000100_launch_p6.sql` | `001` and `040` (edited); `041` (new) |
| Δ7 | P7 | `20261220000100_jobs_notifications.sql` | `700` (new) |
| P7h | P7 | `20261220000200_p7_hardening.sql` | `710`, `720` (new) |

### 4.2 pgTAP files

| File | Written by | Assertions (as the prompt states) | Covers |
|---|---|---|---|
| `000-setup-tests-hooks.sql` | base | 1 | test hooks (local stack only) |
| `001-schema-security.sql` | base; P6 edits | 6 | RLS on every table, pinned `search_path`, guest allowlist (9 names; 10 after Δ6) |
| `005-platform.sql` | P1 (Δ1.3) | 3 | `pg_trgm`, Kazakh case folding, `simple` full-text search |
| `010-privacy.sql` | base | 22 | guest and schoolmate masking, committee opt-in |
| `020-volunteering.sql` | base; P3 edits | 11 → 15 | join, waitlist, attendance, confirmation (Δ3.13) |
| `021-volunteering-rules.sql` | P3 | 63 | Δ3 |
| `030-works-review.sql` | base | 8 | review statuses, resubmission |
| `031-works-teams-rules.sql` | P4 | 22 | Δ4 |
| `040-launch-coupons.sql` | base; P6 edits | 9, then P6's updated `plan()` | issue, redeem, repeat; Δ6 result columns and column grants |
| `041-launch-p6.sql` | P6 | not fixed in the prompt | every docs/04 §8.2 DB-C, DB-R, DB-A case + the P6 §5.3 additions |
| `045-launch-signup-trigger.sql` | base | 4 | metadata sign-up path (DB-C13) |
| `050-escalation.sql` | base | 12 | privilege-escalation attempts |
| `060-storage.sql` | base | 5 | `work-files` read and write |
| `070-account-deletion.sql` | base | 9 | `prepare_account_deletion`; dedupe keys survive deletion |
| `080-analytics.sql` | P1 | 8 | Δ1 |
| `090-membership-consent.sql` | P2 | 35 | Δ2 |
| `091-identity-gaps.sql` | P2 | 12 | Δ2c |
| `092-identity-role-matrix.sql` | P2 | ≥ 24 | identity tables per role, N7 |
| `095-committee-moderation.sql` | P5 | 45 | Δ5 |
| `700-jobs-notifications.sql` | P7 | 30 | Δ7 |
| `710-p7-hardening.sql` | P7 | 21 | P7h |
| `720-capability-matrix.sql` | P7 | 19 | US-QA-01 capability matrix (three rows depend on Δ5) |

After P1: 12 files, 98 assertions (P1 §5.4). After P7: 22 files.

### 4.3 Delta items

| Item | What | Migration | pgTAP (and smoke) |
|---|---|---|---|
| Δ1.1 | `analytics_events`: RLS on, no policies, service role only | `20261215001500_analytics_events.sql` | `080` 'guests cannot read analytics', 'students cannot write analytics', 'the service role writes events', 'event names are snake_case'; `001` |
| Δ1.2 | `run_retention()` also deletes analytics after 180 days | `20261215001500_analytics_events.sql` | `080` 'run_retention deletes events older than 180 days' |
| Δ1.3 | tests | — (tests only; `005` has no migration) | `080` (8 assertions); `005` (3) |
| Δ2.1 | `submit_school_join_code` (wrong code → `false`; shared 10/h limiter) | `20261216000100_membership_consent.sql` | `090` §1–2 ('a wrong code returns false', 'the 11th attempt is rate limited'); smoke P2 block; `not_a_student`, the `membership.verified` notification and the audit row: none (§5.5) |
| Δ2.2 | `record_guardian_consent`: school_admin or admin; `consent.recorded` | `20261216000100_membership_consent.sql` | `090` §4 ('plain teacher denied', 'school_admin records', 'student notified'); smoke |
| Δ2.3 | `consent_requested_at`, `request_guardian_consent()` once per 7 days; daily `consent.requested` batch | `20261216000100_membership_consent.sql` | `090` §5 ('student asks the school', 'once per 7 days'); the daily batch: none (§5.5) |
| Δ2.4 | grade staff-only (`set_student_grade`); `grade_too_low` | `20261216000100_membership_consent.sql` | `090` §3 ('students cannot change their grade', 'below 9: visibility off', 'opt-in below grade 9'); smoke |
| Δ2.5 | teacher onboarding (display name, subjects, deputy request); `set_user_role` decline; committee `position`; admin notified | `20261216000100_membership_consent.sql` | `090` §6 ('display name as students address her', 'admin declines the request'); `091` (`position`, admin's `teacher.verification_requested`); `092` (teacher updates own `subjects`) |
| Δ2.6 | avatars dormant (R29) | `20261216000100_membership_consent.sql` | `090` 'avatar_path is closed', 'avatar uploads dormant for admin too' |
| Δ2.7 | «Не наш ученик» (`membership_declined_at`) | `20261216000100_membership_consent.sql` | `090` §7 ('staff decline', 'clears the decline'); `092` (dana `42501` on `membership_declined_at`) |
| Δ2.8 | tests | — (tests only) | `090` (35 assertions) |
| Δ2c | `check_committee_invite`, `revoke_committee_invite` | `20261216000200_identity_gaps.sql` | `091` (12 assertions); `001` (guest allowlist stays 9); smoke (guest `check_committee_invite` → `42501`) |
| Δ3.1 | new `initiatives` columns (curator, grade limits, category, flags, `curator_label`) | `20261217000100_volunteering_rules.sql` | `021` (8), (16), (21), (57)–(58) |
| Δ3.2 | organiser and curator labels; guarded student flags | `20261217000100_volunteering_rules.sql` | `021` (5), (8), (12), (15), (57)–(58); `curator_label` refresh on a display-name change: none (§5.5) |
| Δ3.3 | curators: `can_curate_initiative`, narrowed lists and policies, initiative grants | `20261217000100_volunteering_rules.sql` | `021` (1)–(4), (54), (59)–(63); `020` (9)–(12) |
| Δ3.4 | `set_initiative_status`: proposals (≤ 2 pending), approval, `adult_on_site_required` | `20261217000100_volunteering_rules.sql` | `021` (6)–(7), (9)–(14); `initiative.proposed` to a preferred curator: none (§5.5) |
| Δ3.5 | trigger `initiatives_after_change` (`initiative.changed`) | `20261217000100_volunteering_rules.sql` | `021` (51) |
| Δ3.6 | no automatic promotion within 2 h of the start | `20261217000100_volunteering_rules.sql` | `021` (23) |
| Δ3.7 | `mark_attendance`: 1 h window, `cannot_mark_self` | `20261217000100_volunteering_rules.sql` | `021` (22), (24) |
| Δ3.8 | `confirm_attendance`: curator, after the end, `no_show`, `completed`, 8 h per Almaty day | `20261217000100_volunteering_rules.sql` | `020` (10), (13)–(14); `021` (34)–(40) |
| Δ3.9 | `set_signup_hours` | `20261217000100_volunteering_rules.sql` | `020` (12); `021` (32)–(33), (42), (50) |
| Δ3.10 | `adjust_hours`, `dispute_hours` | `20261217000100_volunteering_rules.sql` | `021` (43)–(49) |
| Δ3.11 | `initiative_feed` (`matches_interests`) and the showcase reads | `20261217000100_volunteering_rules.sql` | `021` (15), (20), (21); `001` (allowlist unchanged) |
| Δ3.12 | covers dormant (R30) | `20261217000100_volunteering_rules.sql` | `021` (55)–(56) |
| Δ3.13 | tests; seed's I3 block acted by `zavuch` | `supabase/seed.sql` (otherwise tests only) | `020` (15 assertions); `021` (63) |
| Δ3.14 G1 | cancelling cancels registered and waitlisted signups | `20261217000100_volunteering_rules.sql` | `021` (52)–(53) |
| Δ3.14 G2 | payload values (`position`, `name`, `hours`, grant `title`) | `20261217000100_volunteering_rules.sql` | `021` (14), (19), (41), (61) |
| Δ3.14 G3 | `initiative_feed` extra columns; `waitlist_position` grant | `20261217000100_volunteering_rules.sql` | `021` (20) |
| Δ3.14 G4 | `disputed_at`, `dispute_message` | `20261217000100_volunteering_rules.sql` | `021` (43)–(44) |
| Δ3.14 G5 | `invalid_token` without identity for outsiders | `20261217000100_volunteering_rules.sql` | `021` (27)–(28) |
| Δ4.1 | `works.public_author_label` (R7), refresh triggers, RPC outputs | `20261217000200_works_teams_rules.sql` | `031` 'grade 7 + signed by name: the showcase shows the pseudonym (R7)', 'guest search uses the public label', 'outside the school: get_work returns the public label', 'schoolmates still see the name', 'a pseudonym change refreshes the public label', 'from grade 9 the showcase shows the name again', 'public_author_label is not writable by clients' |
| Δ4.2 | project team ≤ 8 members | `20261217000200_works_teams_rules.sql` | `031` 'a project team stops at 8 people' |
| Δ4.3 | ≤ 5 pending applications | `20261217000200_works_teams_rules.sql` | `031` 'a 6th pending application is refused', 'retrying an existing application stays idempotent' |
| Δ4.4 | neutral file labels, `position` | `20261217000200_works_teams_rules.sql` | `031` 'guest: no file names on a pseudonymous work', 'files carry a 1-based position', 'schoolmate: no file names on an anonymous work', 'the author keeps the real file name' |
| Δ4.5 | tests | — (tests only) | `031` (22 assertions); `010`, `030`, `060` stay green unchanged |
| Δ4.6 G1 | `role` in the `team.application_new` payload | `20261217000200_works_teams_rules.sql` | none (§5.5) |
| Δ4.6 G2 | the leaver's role reopens | `20261217000200_works_teams_rules.sql` | `031` 'the leaver's role opens again' |
| Δ4.6 G3 | only the author changes `author_display` and `team_id` | `20261217000200_works_teams_rules.sql` | `031` 'a teammate cannot change the author's signature', 'the author can change the signature'; `team_id`: none (§5.5) |
| Δ5.1 | committee masking: no marks; works and certificates only through the audited RPCs | `20261218000100_committee_moderation.sql` | `095` B ('committee reads no works rows', 'committee_student_detail carries no marks', 'staff still see the mark'); `720` (Δ5 rows) |
| Δ5.2 | report holds, auto-hide, 10 a day, `report.resolved` | `20261218000100_committee_moderation.sql` | `095` E ('a reported work leaves the public showcase at once (public_hold)', 'the 11th report in a day is refused', 'one personal-data report by staff hides the work', 'the reporter hears back (report.resolved)'); outsider `get_work`, signed URLs, public search: none (§5.5) |
| Δ5.3 | people in `global_search` for staff, committee, admin only | `20261218000100_committee_moderation.sql` | `095` C; `720` 'guest × CAP-A5: search never returns people' |
| Δ5.4 | school_admin-only moderation and report access | `20261218000100_committee_moderation.sql` | `095` E ('a teacher cannot moderate (school_admin only)', 'a teacher reads only own reports', 'students cannot moderate (NULL-check regression)') |
| Δ5.5 | defence date (`review_work(…, p_defended_on)`) | `20261218000100_committee_moderation.sql` | `095` A, D ('a defence dated tomorrow is refused', 'defended_at is that day at 12:00 Asia/Almaty', 'a defence is recorded once') |
| Δ5.6 | tests | — (tests only) | `095` (45 assertions) |
| Δ6.1 | `campaign_mode`; `mode`, `live_since`, `issuance_paused`, `redeem_location`, `initiative_id` | `20261219000100_launch_p6.sql` | `041` DB-A01–A03, DB-C10 (paused) |
| Δ6.2 | `coupons.short_code`, `is_test`, `time_to_coupon_ms`, `entry_source` | `20261219000100_launch_p6.sql` | `041` DB-C05, DB-R11, `report_time_to_coupon` (owner only, once) |
| Δ6.3 | `coupon_scans` columns; `coupon_scans_one_redeemed` | `20261219000100_launch_p6.sql` | `041` DB-R01–R03, `report_scan_latency` (own row, once); concurrency: smoke 20-scan race and LT-1 (DB-R17 optional) |
| Δ6.4 | `blocked_email_domains`, `gen_short_code`, `can_scan_campaign`, `coordinated_campaign_ids` | `20261219000100_launch_p6.sql` | `041` DB-C08, DB-R04–R07, DB-R13, DB-A07; `040` (school-scope grant → `not_authorized`); `001` (RLS on private tables) |
| Δ6.5 | `private.issue_coupon` (P6 version) | `20261219000100_launch_p6.sql` | `041` DB-C01–C12, DB-C14–C16; `045` (DB-C13) |
| Δ6.6 | `redeem_coupon` result columns; URL, token or backup code | `20261219000100_launch_p6.sql` | `040` (new columns); `041` DB-R01–R16; smoke (`redeemed_by_me` on a retry) |
| Δ6.7 | nine new RPCs; P6 bodies of `void_coupon`, `campaign_live_stats` | `20261219000100_launch_p6.sql` | `041` DB-A01–A07 and the P6 §5.3 additions (probe and reinstate `out_of_stock`, `reason_required`, `staff_find_coupons` keys, stats keys, student and `anon` `42501`); `001` (allowlist 10); results of `email_domain_allowed`, `staff_export_campaign`: none (§5.5) |
| Δ6.8 | campaign INSERT/UPDATE admin only; audit trigger | `20261219000100_launch_p6.sql` | `041` (a school_admin's update changes 0 rows, `mode` → `42501`; DB-A04); audit trigger: none (§5.5) |
| Δ6.9 | `run_retention()`: scans deleted 90 days after `redeem_ends_at` | `20261219000100_launch_p6.sql` | none (§5.5) |
| Δ6.10 | campaign reads by column list | `20261219000100_launch_p6.sql` | `040` (`anon` reading `description` → `42501`; the listed columns → 1 row) |
| Δ6.11 | re-grants; tests | `20261219000100_launch_p6.sql` | `001`, `040`, `041`; smoke |
| Δ7.1 | `claim_telegram_batch` | `20261220000100_jobs_notifications.sql` | `700` §1, §4 ('quiet hours: only a bullying report goes out', 'batched kind stays pending for the daily task', 'in-app-only kind is marked skipped', 'stale row and expired reminder are marked skipped'); later unlink, block or mute and `hours.dispute`: none (§5.5) |
| Δ7.2 | `private.job_runs`, `claim_job` | `20261220000100_jobs_notifications.sql` | `700` §2 ('first claim runs the task', 'a second tick in the same period is a no-op') |
| Δ7.3 | `enqueue_notifications` | `20261220000100_jobs_notifications.sql` | `700` §3 ('one row per existing user; unknown ids are ignored') |
| Δ7.4 | `finish_hackathon` | `20261220000100_jobs_notifications.sql` | `700` §5 ('finish issues 3 hackathon + 3 award certificates', 'finishing twice issues nothing new') |
| Δ7.5 | tests | — (tests only) | `700` (30 assertions); smoke (`claim_telegram_batch` refused for `authenticated`) |
| P7h.1 | `profile_private` SELECT without `email`, `phone` | `20261220000200_p7_hardening.sql` | `710` §1; `720` CAP-A7 rows; smoke |
| P7h.2 | `can_view_certificate_owner` without committees | `20261220000200_p7_hardening.sql` | `710` §2 ('committee cannot open cached certificate PDFs'); smoke (committee download fails) |
| P7h.3 | `admin_health()` | `20261220000200_p7_hardening.sql` | `710` §3 |
| P7h.4 | `reissue_certificate` (ledger-aware) | `20261220000200_p7_hardening.sql` | `710` §4 ('the hours ledger follows the correction', 'reissuing with the hours adjust_hours already booked adds nothing (no double count)') |
| P7h.5 | `showcase_hackathons` + team size and results | `20261220000200_p7_hardening.sql` | `710` §5; `001` (allowlist unchanged) |

## 5. Gaps

Listed plainly, with the phase that owns each item. A «test» is any named pgTAP, Vitest, Playwright, smoke or load-test check, or a manual QA step; «manual only» marks items with no automated check. When a gap is closed, add its test to §2–§4 and delete the line here.

### 5.1 Requirements without any test
- **G6**: the problem statement (docs/01 §1.1); not a build item.
- **U4**: the planning deliverable (`prompts/P1…P7`); not a build item.
- **P2.2, P2.4, P2.5** (Stage 2): readiness notes only (P7 §11, docs/01 §13). P2.1 and P2.3 test only their prepared parts (`700` §5; `p7/partners.spec.ts`).
- Every one of the 64 requirements built in the MVP has at least one test (§2).

### 5.2 Requirements covered only in part
- **F1.1** «other popular providers»: only Google, the 6-digit email code and email + password are built (README › Decisions already made). No prompt schedules another provider; Telegram sign-in is a Stage-2 candidate (docs/01 §13, P7 §3).
- **Google sign-in itself is never automated**: P2 QA 2 and P6 QA 2, 3, 5 run it on real phones; Playwright signs in by password or with a pre-authenticated session; only the callback's error mapping is unit-tested (P2 §9.2). Affects F1.1, ROLE2, L1, L6 (US-AUTH-01, US-LCH-03).
- **F6.2** «instant … new volunteer movements»: `initiative.new`, `team.recruiting` and `hackathon.registration_open` go out once a day in the evening «Для тебя» message by design (P7 §0 item 11); `700` asserts that `initiative.new` waits.
- **L6** «bound to … Telegram»: no test asserts the Telegram claim key `tg:<id>` (docs/04 §3.2, §5.2); the email keys are covered (`040`, `041` DB-C07, `070`).
- **F4.2** BI Group seal: prints only once the owner supplies the seal file and written permission (P7 §0 STOP; default: BINOM confirmation only, BI Group seal off). A launch dependency, not a test gap.

### 5.3 Must stories without a test
- **None.** Each of the 93 Must stories has at least one test (§3).
- Manual only: **US-AUTH-10** Reset my password (P2 QA 4; P2) and **US-TCH-02** Work through the review queue (P5 QA T6; P5; `p7/a11y.spec.ts` only loads `/teacher/reviews` for axe).
- **US-QA-04**: the go/no-go decision is manual by nature; its inputs (staging LT runs, the production smoke) are automated.

### 5.4 Should stories without a test
- **US-LCH-14** (P6-S21, finish the profile after `/go`; P6): no test and no QA step for launch accounts (P2 QA 5 sees the card only after P2's own onboarding).
- **US-TCH-06** (P5-S6, reopen a reviewed work; P5): no test runs `review_work` from `reviewed` to `needs_revision` (`030` and `095` do not); P5 QA T8 only sees the «Вернуть на доработку» control.
- **US-PRIV-04**, P7 part (P7-S16, the deletion job; P7): no test; only its SQL is tested (`070`).
- **US-NOTIF-04** (P7-S12; P7): only the Sunday gate is tested (`jobs/clock.test.ts`); the digest content and «nothing new, nothing sent» are not.
- Manual only: **US-PRIV-07** (P2 QA 13), **US-ENG-03** (P7 QA 4), **US-CERT-06** (P7 QA 6; `050` asserts only that a student is refused).

### 5.5 Delta items without a full assertion
- **Δ2.1** (P2): `not_a_student`, the `membership.verified` notification and the `membership.verify` audit row are not asserted.
- **Δ2.3** (P7 builds the batch): the daily `consent.requested` batch (P7's `staff_nudges` task) has no test beyond the time gates of `jobs/clock.test.ts`.
- **Δ3.2** (P3): no assertion that `profiles_after_update` refreshes `curator_label` when the curator's display name changes.
- **Δ3.4** (P3): `initiative.proposed` to a preferred curator is not asserted; only the school_admin fallback is (`021` (13)).
- **Δ4.6 G1** (P4): no assertion that `team.application_new` carries `role`.
- **Δ4.6 G3** (P4): the `team_id` half (`forbidden` for a non-author) has no assertion; the signature half does.
- **Δ5.2** (P5): no assertion that a `public_hold` work leaves outsider `get_work`, signed URLs and the public branch of `global_search` (P5 §0 item 6); the showcase and school-feed effects are asserted.
- **Δ6.7** (P6): the results of `email_domain_allowed` and `staff_export_campaign` are not asserted in pgTAP (only grants and the NULL-gotcha refusals); the export ran in the PGlite validation smoke of P6 §5.1, and the CSV is checked in P6 QA 11.
- **Δ6.8** (P6): the audit trigger (`campaign.create`, `campaign.update`) has no pgTAP assertion; it ran only in the PGlite validation smoke of P6 §5.1.
- **Δ6.9** (P6): the 90-day `coupon_scans` retention rule in `run_retention()` has no assertion.
- **Δ7.1** (P7): skipping rows of users who later unlinked, blocked the bot or muted the kind, and skipping `hours.dispute`, have no assertion.
