# 04 · Launch runbook: QR + buffet pilot

> The launch-day pilot volunteer movement at BINOM school (spec §5): a shared QR on the big screen opens a 30-second sign-up, every confirmed student account gets one single-use buffet coupon, and five student coordinators redeem the coupons with a built-in web scanner. This document serves two audiences: the build team (P6, with prerequisites in P1–P3 and extras in P7) and the people who run the event.
> **Delivers:** L1, L2, L3, L4, L5, L6, ROLE5, D5, D7. **Touches:** F1.1, F2.3, F4.1, F5.3, F6.3, G3, N2, N6, N8, N9, S3, U1.
> **Built in:** P6 (TZ day 5). **Rehearsed:** day 7 (§9). **Run:** on the presentation day (§1).

---

## §0 Scope, decisions and conventions

### §0.1 Who reads what

| Reader | Read | Skip |
|---|---|---|
| Coding agent (P6, and P1/P2/P3/P7 for their parts) | §3, §4, §5, §6, §8 | §2.7 cards |
| Product owner (presenter) | §0.4, §1, §2.2, §10, §11, §12 | §5 |
| Operator (admin on a laptop) | §1, §2.3, §6, §7, §10, §12 | §5.6–§5.7 SQL |
| Coordinators and buffet staff | §2.4, §2.5, §2.7 | everything else |
| Rehearsal lead | §8, §9 | — |

Related documents: docs/01 §5 (the launch journey) and §12 (analytics events), docs/02 §2 (tokens), §5 (components) and §7 (wireframes for `/go`, coupon card, scanner, scan results, presenter screen), docs/03 §5.3 and §5.15 (Google sign-in and the launch sign-up path), §6–§8 (migration-ready schema, RLS and RPC SQL), §11 (PWA), §17 (QR generation and scanning component), §19 (test strategy), §20 (deployment). This runbook owns the launch behaviour, the launch copy and the event operations; docs/03 owns the full schema. When the two disagree on a point that neither the running phase prompt nor `PROGRESS.md` › Decisions settles, stop and ask the owner (AGENTS.md).

### §0.2 Decisions at a glance

| # | Decision | Why | IDs |
|---|---|---|---|
| LR-1 | Sign-up at the event: **Google only**. `/go` shows the profile form (first name, last name, grade 5–11, terms) whose one ink submit is «Продолжить с Google», plus a ghost «Уже есть аккаунт? Войти» → `/login?next=/go/binom`. The form comes **before** the Google redirect and travels in the 15-minute httpOnly cookie `qadam_launch` (§3.8). No email code, password or Telegram on `/go`; email code and email + password stay on `/`, `/login` and `/signup` (owner decision; docs/03 §5.1). Inside in-app browsers the open-in-browser sheet replaces the form (§3.6). | Owner decision (docs/03 R20, R24, §5.1, §5.15): Google sends no email, needs no domain and arrives verified; the form before the redirect lets `/auth/callback` attach the campaign through `complete_onboarding`. | L1, L2, L6, F1.1 |
| LR-2 | A confirmed account = `auth.users.email_confirmed_at` set, or a Google identity with `email_verified = true`. Checked inside `private.issue_coupon`, never only in the UI. | One server-side gate that no path can skip. | L2 |
| LR-3 | Custom SMTP = **Gmail** (`smtp.gmail.com:587`, the app password of a dedicated Gmail account; docs/03 §4.3) from build day 1, for staff and committee confirmations and password resets only; email limit 100/h (docs/03 §4.4). Staff whose mail does not arrive are confirmed by the admin from `/admin`. No student step at the launch sends email. Brevo on a custom domain comes after the MVP. | There is no domain, so Brevo or Resend cannot authenticate a sender; Supabase's built-in sender delivers only to project team members, 2 emails/hour. | F1.1, ROLE3, ROLE4 |
| LR-4 | Supabase per-IP auth limits are raised on build day 1, on both projects, and read back (§3.4, §7.1), long before the rehearsal. | The Google code exchange runs in `/auth/callback` on Vercel, so Supabase sees Vercel's egress IPs; the default token bucket (150 per 5 min, burst 30) breaks in the first minute. | L1 |
| LR-5 | Issuing is automatic: `/auth/callback` runs `complete_onboarding(…, p_campaign_slug)` right after the Google exchange, and its last step, the tested `private.try_issue_signup_coupon`, issues the coupon. The UI also calls the idempotent RPC `issue_launch_coupon(p_campaign_slug)` to fetch the coupon or learn why there is none. | L2 says "automatically"; `try_issue_signup_coupon` swallows refusals so that sign-in and onboarding never fail, and the RPC reports them. | L2, L6 |
| LR-6 | Coupon QR = `https://<domain>/coupon/<token>`, token 128-bit base64url (22 characters). A typed backup code `XXXX-XXXX` (40-bit Crockford base32) sits under the QR. | A normal phone camera opens a harmless info page; the code covers camera failures. | L2, L3, L4 |
| LR-7 | No QR rotation. Static QR plus exactly-once redemption; screenshots and offline display are allowed. | L5 is enforced by server state; rotation adds clock and network failures at the queue. | L4, L5 |
| LR-8 | Redemption = `redeem_coupon(p_token)`: it locks the coupon row (`SELECT … FOR UPDATE`), so concurrent scans of one coupon queue and only the first commits; every scan is logged in the same transaction. P6 extends its result with `redeemed_by_me` (and reason, grade, scanner name), so a retry after a lost response shows a green «Уже выдано тобой в 12:40» instead of red. | Row lock = exactly once; a lost response never turns a valid coupon into a false red. | L4, L5, N8 |
| LR-9 | The scanner calls the RPC directly from the browser (supabase-js → PostgREST), with no Vercel hop, and refuses to work offline. | One network hop, no cold start; no offline queue means no double redemption. | L4 |
| LR-10 | Only the holder of a live campaign-scope `coordinator_grants` row, or the platform `admin` (for testing), may scan a campaign. The school's `school_admin` runs the campaign (LR-14) but does not scan; teachers do not scan (docs/03 R2). Nobody can redeem their own coupon. | "5 pre-assigned volunteers" (L3); school-scope grants cover initiatives only. | L3, ROLE5 |
| LR-11 | The scanner shows the holder's first name + grade on green screens only; the presenter screen shows counts only. | Minimum personal data at a minors' event. | L4, N6, N9 |
| LR-12 | Live numbers poll; no Realtime. Presenter screen 2 s (a single client), admin page 5 s, coordinators 10 s. The student coupon card polls 4 s only while visible during its first 3 minutes, then 15 s (research-notes' per-student range); LT-4 proves the load (§8.6). | Realtime Free allows 200 concurrent connections. | L1, G3 |
| LR-13 | `campaigns.mode` = `test` or `live`. Test rows carry `is_test`; one admin action resets them; probe coupons allow smoke tests in live mode without touching live numbers. | Rehearse on the real system. | D7 |
| LR-14 | Configure a campaign (fields, mode, reset, reopen): platform `admin` only. Run it (presenter screen, start, pause/resume, stop, coordinators, probe, find, void, export): `admin` or that school's `school_admin`. | Orchestrator ruling. | ROLE5, N8 |
| LR-15 | Not in the MVP: device caps, help-desk account confirmation, Telegram login, rotating QR, Realtime counters. Reasons in §5.15. | Each adds risk without closing a real gap. | — |

### §0.3 Conventions

- **T** is the moment the QR slide appears on the projector. T−60 means 60 minutes before. "T−1 day" and "T−3 days" are calendar days before the event day. If the presentation is the morning after build day 7, then T−3 days = day 5 (P6 build) and T−1 day = day 7 (rehearsal).
- **IDs used only in this document:** LR-n decisions, FM-nn failure modes, DB-Cnn / DB-Rnn / DB-Ann database tests, LT-n load tests, DR-nn rehearsal drills, GO-xnn go/no-go items. None of them reuses a requirement ID (D1–D7 are build days).
- **UNVERIFIED** marks a fact that has not been checked against a primary source. Each one says where it gets checked (usually the device matrix §9.5 or the console checklist §7.1).
- **Copy keys** live under `launch.*` in `messages/{ru,kk,en}.json`; RU is the source. Every KK string in this document is a draft for native review (`messages/kk.review.md`). Students, coordinators included, are addressed with «ты»; staff with «вы». Past tense is phrased gender-neutrally («Уже выдано тобой», not «Ты выдал(а)»).
- **Time of day** is formatted with a numeric 24-hour formatter in `Asia/Almaty` (the digits are the same in every locale) from database timestamps, never from the device clock. Dates with month names come from the server or from messages, because some browsers print `kk` dates in English (stack-facts §3.1).
- `<domain>` is the production origin `<project>.vercel.app`: there is no custom domain in the MVP (owner decision, docs/03 R22), so pick a short free `<project>` such as `qadam`. The pilot campaign slug is `binom`.

### §0.4 Inputs still owed by the owner (defaults used in this document)

| # (research-notes) | Input | Default used here | Blocks |
|---|---|---|---|
| 1 | Domain with DNS access | answered: none in the MVP. `https://<project>.vercel.app` everywhere; Gmail SMTP for staff mail (§3.3); a custom domain and Brevo after the MVP | §3.3, §7.1 |
| 2 | Google as the sign-up path (answered: the only one on `/go`); does BINOM use Google Workspace? | personal Google accounts | §3.1 |
| 3 | Owner of the Vercel deployment (Hobby = personal, non-commercial) | owner's personal account | §7.1 |
| 4 | Attendance, buffet item, unit count N, payer, times, eligibility | 300 students; «1 позиция: выпечка + сок»; `max_coupons = floor(N × 0.95)`; BINOM students only; break at T+20 | §1, §7.2 |
| 5 | Data residency (Supabase Frankfurt) | accepted for the pilot | §7.1 |
| 6 | Guardian consent and who signs the privacy text (age threshold UNVERIFIED) | the school approves the privacy text before T−3 days | GO-A10 |
| 9 | Grade range | 5–11 | §4.4 |
| 11 | The 5 coordinators + 1 reserve; their hours count | names by T−3 days; hours via the coordinators' initiative | §2.4, §7.6 |
| 12 | Native review of KK strings | done before T−1 day | GO-A11 |

---

## §1 What happens on the day

### §1.1 Anchors and assumptions

- About 300 students (UNVERIFIED, owner input 4), most with their own phone. The hall has school Wi-Fi and 4G coverage; both are measured on day 7 (§9.2).
- The talk lasts about 20 minutes; the buffet break starts at about T+20. Redemption continues during later breaks until `redeem_ends_at`.
- Coupons are issued from `registration_starts_at` (event day 08:00) until `registration_ends_at` (T+3 h) and redeemed from `redeem_starts_at` (08:00) until `redeem_ends_at` (buffet closing, default 15:30). All values are set in §7.2.

### §1.2 Minute by minute

| Time | Presenter / projector | Students | Coordinators and buffet | Operator / system |
|---|---|---|---|---|
| T−1 day 18:00 | — | — | Coordinators receive the briefing card (§2.7) and the shift message | **Code freeze**: no production deploys after this point. Rehearsal fixes are live. |
| T−1 day 19:00 | — | — | — | Reset test data, switch `binom` to live mode, check grants, `supabase db dump` (§7.4). |
| T−120 | — | — | Buffet counts units and starts pre-packing 5 trays | Go/no-go Part A, technical (§10.1). |
| T−90 | Projector connected; laptop on mains power; sleep and screen saver off | — | Lane posters 1–5 up; A4 `/go` posters at the entrance and the buffet | Presenter screen on the projector (extended display); admin page on the laptop screen only. |
| T−60 | Presenter screen in `Q` mode for the back-row test with 3 phones | Early arrivals may sign up already | C1–C6 sign in on their own phones (iPhone: Safari tab; Android: Chrome), open `/scan` on a good network (caches the decoder), allow the camera; battery ≥ 80 % + power bank | Probe coupon: C1 sees green, C2–C6 see red (§5.13); re-issue the probe afterwards. Go/no-go Part B (§10.2). |
| T−30 | Presenter screen fullscreen (`F`), LIVE pill visible | Hall fills | C1 and C2 in the front row (stage demo); C3–C6 in the hall; trays ready | Operator opens `/go/binom` on 2 phones to warm the functions. |
| T−15 | — | — | — | Go/no-go Part C: the owner says GO (§10.3). |
| T+0:00 | QR slide = presenter screen in `Q` mode. Presenter: «Достаньте телефоны и наведите обычную камеру на QR…» (§11) | The native camera shows the link banner → tap | C6 at the hall exit (help desk) | `GET /go/binom` |
| T+0:05–0:40 | — | Landing form (first name, last name, grade, consent) → «Продолжить с Google» → account chooser → coupon card | — | `/auth/callback` → `completePendingLaunchProfile(supabase, next)` → `complete_onboarding(…, p_campaign_slug)` issues the coupon; `/go/binom` forwards to `/me/coupon`. |
| T+0:30–1:30 | `Q` off: counters visible and climbing | Latecomers take the same path. In-app browsers: sheet → Safari or Chrome → Google (§3.6). Google does not work for someone → C6 at the exit (§3.5) | — | Operator watches `issued`, error toasts and the shift chat. |
| T+1:30–2:00 | Toasts «+1 купон погашен», «Повтор заблокирован» | — | C1 on stage scans a volunteer student's coupon (green); C2 scans the same coupon (red) (§11) | — |
| T+2–T+15 | Counters stay on screen in a corner during the talk | Latecomers sign up; coupon cards save themselves for offline use | — | Operator pauses issuing if trays run short (§2.3). |
| T+15 | Presenter: «Купоны — в буфете на перемене, 5 очередей» | — | C1–C5 go to lanes 1–5; C6 moves to the buffet help point | — |
| T+20 (break) | Emphasis on «Погашено» | Queue with the coupon open, brightness up | Each lane: scan → green → hand over a pre-packed item, 6–10 s per student | `redeem_coupon` round trip measured live (§1.4). |
| T+20–T+45 | «Погашено» climbs, 25–35 per minute | The card flips to «Купон использован» within 4 s | Red → no item; disputes → operator | Operator compares per-coordinator counts with trays. |
| T+45 → `redeem_ends_at` | — | Late students come in later breaks | One lane stays open during each break (C1 and C6 alternate) | — |
| `redeem_ends_at` | «Выдача купонов завершена» | The card shows «Акция завершена» | Scanners show «Акция завершена» | Export CSV and stats JSON, screenshots, `supabase db dump`; grants expire 2 h later (§7.6). |
| T+1 day | — | — | Buffet reports leftovers per tray | Reconcile redeemed vs handed-out units; school_admin confirms coordinators' attendance → hours (§7.6); report (§12.3). |

### §1.3 One student: targets (measured on day 7, §9.6)

| Path | Steps | Target median |
|---|---|---|
| Google in Safari or Chrome | scan the screen 5 s → landing 2 s → form (first name, last name, grade, consent) 12 s → account chooser 6 s → back 3 s → coupon 1 s | ≤ 30 s |
| Google, not yet signed in to Google in this browser | as above, plus email, password and the 2-step prompt typed in the browser 30–40 s | ≤ 75 s |
| In-app browser (forwarded link) | sheet 5 s → Android: one tap to Chrome / iOS: three taps → the Google path | ≤ 90 s |
| Already has a confirmed BINOM student account | landing → «Уже есть аккаунт? Войти» → `/login` → Google → back on `/go` the coupon is fetched automatically | ≤ 20 s |

### §1.4 One scan: latency budget

| Step | Budget |
|---|---|
| Decode in the camera loop (about 8 frames per second) | 100–300 ms |
| Client parse and de-duplication | < 5 ms |
| `POST /rest/v1/rpc/redeem_coupon` round trip, Astana → Frankfurt | 120–400 ms (UNVERIFIED; measured in LT-1 and on day 7) |
| Work inside the function | < 10 ms |
| Render the full-screen result | < 50 ms |
| **Total, decode → colour on screen** | **p50 ≤ 600 ms, p95 ≤ 1,500 ms** (go/no-go threshold GO-A08) |

### §1.5 Sequence: registration → coupon

The only sign-up path on `/go` (LR-1; docs/03 §5.15). The profile form is filled **before** the Google redirect:

```mermaid
sequenceDiagram
  autonumber
  participant P as Student phone
  participant V as Vercel (Next.js)
  participant A as Supabase Auth
  participant G as Google
  participant D as Postgres
  P->>V: GET /go/binom (QR on the presenter screen)
  V->>D: select campaign + school (RLS: non-draft is public)
  V-->>P: landing + profile form (state open, 102 left)
  P->>V: POST startLaunchGoogle('binom', first name, last name, grade, consent)
  V->>V: zod → httpOnly cookie qadam_launch (15 min: slug, names, grade, locale, privacy version)
  V->>A: signInWithOAuth (redirectTo <request origin>/auth/callback?next=/go/binom; PKCE verifier in a host-only cookie)
  V-->>P: 303 → Google account chooser
  G-->>A: callback
  A-->>P: 303 → /auth/callback?code=…&next=/go/binom
  P->>V: GET /auth/callback → exchangeCodeForSession
  V->>D: completePendingLaunchProfile(supabase, next): rpc complete_onboarding(…, p_campaign_slug 'binom') → issues the coupon inside
  V->>V: delete cookie qadam_launch
  V-->>P: 303 /go/binom (session cookies set)
  P->>V: GET /go/binom → holds a coupon
  V-->>P: 303 /me/coupon?c=binom (QR rendered on the server as inline SVG)
```

- **No coupon after the callback** (a refusal inside `complete_onboarding` is swallowed so sign-in never fails): `/go/binom` shows `<ClaimNow/>`, whose `issue_launch_coupon` call returns the refusal key (§5.5) and the matching state (§4.5).
- **Cookie expired** (more than 15 minutes on Google's pages) or lost: `/go/binom` shows the same form again as «Последний шаг» → `completeLaunchProfile` (§3.8).
- **No email path on `/go`.** An existing account uses «Уже есть аккаунт? Войти» → `/login?next=/go/binom` with any method `/login` offers, then lands in the same state machine (§3.8).

### §1.6 Sequence: scan → redemption

```mermaid
sequenceDiagram
  participant S as Coordinator phone (/scan)
  participant D as PostgREST → redeem_coupon()
  participant H as Student phone (/me/coupon)
  S->>S: decode → parseCouponCode → skip if the same code was handled < 4 s ago
  S->>D: POST /rest/v1/rpc/redeem_coupon {p_token}
  D->>D: rate limit → parse → SELECT coupon FOR UPDATE → grant? own coupon? status? window? → UPDATE → coupon_scans row
  D-->>S: {result 'redeemed', holder_first_name, holder_grade, redeemed_at, scan_ref}
  S->>S: full-screen green; back to the camera after 2.5 s
  S-)D: rpc report_scan_latency(scan_ref, ms) (fire and forget)
  H->>D: select status from coupons (RLS: owner), every 4 s while visible
  D-->>H: status 'redeemed' → the card flips to «Купон использован»
```

### §1.7 Buffet floor plan and throughput

- **5 lanes** numbered 1–5. One coordinator at the head of each lane with a tray of pre-packed items, so a handover takes about 3 s.
- One poster per lane: «Покажи QR из Qadam → получи позицию». A4 posters with the `/go/binom?src=poster` QR at the entrance and at the buffet for latecomers.
- **Help point** (C6) at the buffet entrance for "Google does not open", "no phone" and "it says used".
- Keep the buffet's payment QR stickers away from the lanes. If one is scanned, the scanner shows «Код не найден» without a network call.
- Coordinators wear a badge or the same T-shirt so students know whom to approach.
- Throughput: 5 lanes × 6–10 students per minute = 30–50 per minute, so 300 students need 6–10 minutes of pure scanning. The handover is the bottleneck, which is why items are pre-packed.

---

## §2 Roles on the day

### §2.1 Cast

| Role | Who | Device | Account and rights | Position |
|---|---|---|---|---|
| Presenter | product owner (or the student team lead) | none on stage; own phone in a pocket | any | stage |
| Operator (admin on a laptop) | platform admin; backup: BINOM's school_admin (завуч) | laptop on the projector (extended display) + own phone + a phone hotspot as the backup network | `admin` (backup `school_admin`) | side of the stage, next to the projector cable |
| Coordinators C1–C5 | 5 pre-assigned students (L3) | own phone on mobile data, power bank | student + campaign-scope grant (ROLE5) | lanes 1–5 (C1 and C2 on stage for the demo first) |
| Reserve C6 | a sixth student | same | same | hall exit from T+0, buffet help point from T+15; replaces any coordinator |
| Buffet staff (2) | canteen employees | none | none | behind the counter |
| Observers (day 7 only) | 1–2 team members | stopwatch, measurement sheet | none | hall and buffet |

### §2.2 Presenter

- **Before:** rehearse §11 twice on day 7 with the real screen; know the fallbacks in §11.2.
- **During:** say the QR line at T+0; repeat «обычной камерой» and «Wi-Fi тормозит — включите мобильный интернет»; read the URL aloud if the back rows struggle; run the demo (§11).
- **Never:** switch the projector to the laptop's main screen (the admin page shows names); promise more coupons than the cap; ask the hall to scan with Kaspi or messenger cameras.
- **Decides:** GO / NO-GO (§10.3) and paper mode (§6.2).

### §2.3 Operator (admin on a laptop)

- **Two-screen rule:** the projector shows only `/admin/campaigns/binom/screen` (no personal data). The laptop's own screen shows `/admin/campaigns/binom` (stats, coordinators, find coupon). Never mirror the displays.
- **Before:** checklists §7.3–§7.5 and go/no-go Parts A and B.
- **During:**
  - Watch `issued` against the tray count; press «Пауза выдачи» when issued reaches the units on trays minus 5.
  - Watch the shift chat for Google problems (in-app browsers, the consent screen); if Google fails for everyone, tell the presenter and follow §10.4.
  - Answer coordinators in the shift chat within 10 s: find a coupon, void an obvious duplicate, re-grant a coordinator.
  - If the venue network drops, switch the laptop to the phone hotspot. The presenter screen keeps its QR; the numbers resume.
- **Rights:** with `admin` the operator can do everything. The backup `school_admin` can start, pause/resume and stop the campaign, grant and revoke coordinators, issue probes, find, void (not reinstate) and export, but cannot change settings, switch mode, reset test data or reopen a stopped campaign (LR-14).
- **After:** §7.6.

### §2.4 Coordinators C1–C5 and reserve C6

- **Who:** responsible students with a camera phone, mobile data, a power bank and free time at the break.
- **Setup at T−60:**
  - Sign in with their own account. iPhone: open `/scan` in a Safari tab, not the home-screen app (home-screen apps keep separate storage and may re-prompt for the camera; stack-facts §7; current iOS behaviour UNVERIFIED, checked in §9.5). Android: Chrome.
  - Allow the camera (iPhone: aA → Настройки веб-сайта → Камера → Разрешить).
  - Brightness 100 %, sound optional, screen stays on (Wake Lock, §5.9).
- **The one rule at the lane:** hand over an item **only on a green screen.** Green «Уже выдано тобой» means this coupon was already redeemed by you seconds ago: one item per coupon, so give one only if you have not yet. Red, brown or a pause screen: no item; follow the line on the screen.
- **Camera does not read within 3 s:** «Ввести код вручную» (8 characters under the QR). On iPhone, the native Camera app opens the `/coupon/…` page, where «Погасить» redeems it (§4.6).
- **«Нет сети — сканер на паузе»:** no item without green; turn on mobile data; the scanner resumes by itself.
- **Disputes** ("I never used it"): read out the time and the scanner's name from the red screen, send the student to the operator, never argue.
- **C6:** help desk at the hall exit during registration (Google inside an in-app browser, a Google sign-in typed in Safari or Chrome, no usable Google account: §3.5), then the buffet help point; takes over any lane whose phone fails.
- Nobody can redeem their own coupon: a neighbour scans it.
- **Hours:** the shift is the first verified volunteer activity in Qadam (§7.6).

### §2.5 Buffet staff

- Pre-pack the units on 5 trays between T−120 and T−60 and count each tray.
- Hand over an item only after the coordinator shows a green screen.
- Do not sell or swap items during redemption; keep payment QR stickers away from the lanes.
- After the event, count the leftovers per tray and give the numbers to the operator (§7.6).

### §2.6 Communication and escalation

- One Telegram group for the shift: operator, C1–C6 and the presenter. Coordinators post lane problems there; the operator answers.
- Escalation: coordinator → C6 → operator → presenter.
- Who decides what: pause issuing (operator); stop the campaign (operator, then tells the presenter); paper mode (presenter, §6.2); void a coupon (operator).

### §2.7 Printable cards (A6, printed in Russian)

Coordinator card:

```
QADAM · СКАНЕР КУПОНОВ — ПАМЯТКА КООРДИНАТОРА
Выдавай позицию ТОЛЬКО на ЗЕЛЁНОМ экране «Купон действителен — выдать позицию».
ЗЕЛЁНЫЙ «Уже выдано тобой» → по купону одна позиция: если ещё не выдана — выдай, вторую не давай.
КРАСНЫЙ «Уже использован» → не выдавай. Назови время с экрана. Спор → к организатору.
КРАСНЫЙ «Код не найден» / «Купон аннулирован» → не выдавай.
КОРИЧНЕВЫЙ «Акция завершена» / «Нет доступа к сканеру» / «Слишком много проверок» → не выдавай, позови организатора.
«Нет сети — сканер на паузе» → не выдавай без зелёного. Включи мобильный интернет.
Камера не читает 3 с → «Ввести код вручную» (8 символов под QR) или камера iPhone → «Погасить».
Свой купон погасить нельзя — попроси соседа.
Телефон: Safari/Chrome, яркость 100 %, заряд ≥ 80 % + пауэрбанк. Вопросы → чат смены.
```

Buffet card:

```
QADAM · БУФЕТ — ПАМЯТКА
1. Разложите позиции на 5 подносов и посчитайте каждый поднос.
2. Отдавайте позицию только после ЗЕЛЁНОГО экрана у волонтёра.
3. Красный или любой другой цвет — не отдавать.
4. После акции посчитайте остаток на каждом подносе и передайте организатору.
```

Presenter cue card:

```
T+0     «Достаньте телефоны и наведите обычную камеру на QR. Через 30 секунд у вас будет купон в буфет.»
        «Wi-Fi тормозит — включите мобильный интернет.»
        Задние ряды не сканируют → прочитать адрес: <domain>/go/binom
T+1:30  Демо: C1 сканирует купон добровольца → зелёный → C2 сканирует тот же купон → красный.
Резерв: хотспот (оператор) · «Ввести код вручную» · запись экрана 30 с.
```

---

## §3 Identity and confirmation strategy

### §3.1 Sign-in paths at the event (decision)

| Path | On `/go/[slug]` | Confirmation (L2) | Duplicate resistance (L6) | Inside in-app browsers | Emails | Verdict |
|---|---|---|---|---|---|---|
| Google OAuth, PKCE redirect (`signInWithOAuth`) | ink pill «Продолжить с Google»: the only submit of the profile form | Google-verified email | strong: one Google account per coupon, plus claim keys | **no**: Google answers `403 disallowed_useragent` (stack-facts §4.5) | 0 | **The only sign-up path** (owner decision) |
| Email 6-digit code (`signInWithOtp` + `verifyOtp`) | not offered (owner decision; docs/03 R20, §5.1); it stays on `/`, `/login` and `/signup`, with email + password (docs/03 §5.1, §5.4) | — | — | — | — | not on `/go` |
| Existing account (Google, email code or password) | only behind ghost «Уже есть аккаунт? Войти» → `/login?next=/go/binom` | confirmed at sign-up (P2) | as its sign-in method; claim keys | partly | 0 with Google | existing accounts only |
| Telegram login | not offered | — | — | — | — | not MVP: Telegram is linked after sign-up (P7) and then adds a claim key |
| Phone SMS | not offered | — | — | — | paid | rejected (G4: 0 ₸) |
| Anonymous sign-in | not offered | none | none | — | — | rejected: fails L2 and L6 |

Rules:
- Supabase links identities with the same email into one user (data-security §1.1): an account made on `/signup` with a Gmail address and a later Google sign-in with that address are one account and one coupon.
- The coupon is bound to the account (`UNIQUE (campaign_id, user_id)`) and to every email the account owns plus its linked Telegram id (`private.coupon_claim_keys`, §5.2). That is the "Google / email / Telegram" binding of L6, and it survives account deletion.
- Google consent screen: audience **In production** (Testing allows only 100 test users), scopes `openid email profile`. Without a custom Supabase domain the consent screen shows `<ref>.supabase.co`; `/go` explains it in one line under the Google button (`launch.go.googleDomain`, §4.2). Brand verification takes days, so it is submitted on build day 1 (§7.1).

### §3.2 What "confirmed" means and what binds the coupon

| Path | Confirmation evidence (checked in `private.issue_coupon`) | Binding |
|---|---|---|
| Google | `email_confirmed_at` set, or an `auth.identities` row with `provider = 'google'` and `identity_data->>'email_verified' = 'true'`. Both are accepted because "Google sign-ups arrive with `email_confirmed_at` set" is UNVERIFIED (data-security §1.2). | `user_id` + claim key of the Google email |
| Email code (`/`, `/login`, `/signup`; not on `/go`) | a successful `verifyOtp` sets `email_confirmed_at` | `user_id` + claim key of the email |
| Password account | P2's confirmation (link or code) | same |
| Telegram (P7) | `telegram_links` is unique per Telegram user | extra claim key `tg:<id>` |

An unconfirmed account gets `account_not_confirmed` and the «Подтверди почту» state (§4.5), which sends the student to `/login?next=/go/<slug>`: signing in there with the email code confirms the address (docs/03 §5.4). `/go` accounts are Google accounts, so only accounts made elsewhere can reach this state.

### §3.3 Email delivery

No student step at the launch sends email: `/go` is Google only (LR-1). Email serves staff and committee confirmations and password resets (docs/03 R20, §4.3).

Verified facts (stack-facts §5.2):
- Supabase's built-in SMTP sends 2 emails/hour and refuses addresses that are not on the project team. It is unusable for real users.
- Enabling custom SMTP in the dashboard sets the limit to 30 emails/hour; set `rate_limit_email_sent` to 100/h (§3.4, docs/03 §4.4).
- Brevo and Resend need a domain with DNS access; `*.vercel.app` cannot carry the records, and there is no domain (owner decision).

UNVERIFIED (stack-facts §5.2): Gmail SMTP with an app password carries about 500 recipients/day for a personal account, and the account risks suspension. Neither touches students at the launch; GO-A04 checks that staff mail arrives.

Decision (docs/03 §4.3): a dedicated Gmail account with 2-step verification and an app password as Supabase custom SMTP: host `smtp.gmail.com`, port 587, user = the Gmail address, password = the app password, sender name «Qadam». Templates: docs/03 §5.5 (one body for «Confirm signup» and «Magic link», plus «Reset password»). Staff whose mail does not arrive are confirmed by the admin from `/admin` (service-role `email_confirm`, audited `admin.email_confirm`; docs/03 §4.3). After the MVP, with a domain: Brevo with SPF, DKIM and DMARC; only the SMTP settings change.

Event-day volume: staff accounts exist before T−1 day, so the event itself sends almost no email. GO-A04 checks one staff confirmation or reset at T−120.

### §3.4 Auth rate limits for one school

All phones on school Wi-Fi share one public NAT IP, and every auth call of the launch flow runs in a Server Action or Route Handler on Vercel, so Supabase sees Vercel's egress IPs. Per-IP buckets hold at most 30 requests and refill at the configured rate; raising the rate does not raise the burst.

| Limit (dashboard label → Management API field) | Default | Event value |
|---|---|---|
| Emails sent, per project and hour → `rate_limit_email_sent` | 30/h after enabling custom SMTP | **100/h** (docs/03 §4.4; Gmail SMTP serves staff mail only) |
| Sign-ups and sign-ins (`/signup`, `/otp`, `/magiclink`, `/resend`, `/recover`) per IP → `rate_limit_otp` (mapping UNVERIFIED: the docs disagree on its scope) | 30 per 5 min | **1,500 per 5 min** |
| Verifications (`/verify`) per IP → `rate_limit_verify` | 30 per 5 min | **1,500 per 5 min** |
| Token requests (refresh, PKCE exchange, password) per IP → `rate_limit_token_refresh` | 150 per 5 min | **3,000 per 5 min** |

Procedure:
1. Set the values in Dashboard → Authentication → Rate Limits.
2. Read them back and paste the output into `PROGRESS.md` (once per project, with `.env.staging.local` or `.env.prod.local` sourced in the same command line: `set -a; source .env.staging.local; set +a; curl …`):
   ```bash
   curl -s "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/config/auth" \
     -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" | jq 'with_entries(select(.key|startswith("rate_limit_")))'
   ```
   `SUPABASE_ACCESS_TOKEN` is the project owner's personal access token. It never goes into the repository or `.env.example`.
3. The maximum accepted values are UNVERIFIED. If the dashboard refuses a value, set the highest it accepts, record it, and re-run LT-3 (§8.5).

Client rule: on HTTP 429 or `over_request_rate_limit`, wait 1.5–3 s with jitter, retry up to 3 times, and show «Много желающих — ещё пара секунд…».

Second wave: access tokens issued at T+0 expire together about an hour later (default JWT expiry 3,600 s), so a refresh burst reaches the token endpoint around the buffet break. The 3,000 per 5 min value covers it.

### §3.5 Fallback ladder when Google fails

The ladder is Google → help desk C6; there is no email step on `/go` (LR-1). Each step is visible before the student gets stuck.
1. **Google** in Safari or Chrome: the only submit of the landing form.
2. **In-app browser:** the sheet (§3.6) moves the page to Chrome or Safari, and the student fills the form there (the in-app view shows no form, so nothing typed is lost).
3. **Not signed in to Google in this browser:** the account chooser's «Использовать другой аккаунт», then email, password and the 2-step prompt typed in the browser.
4. **Help desk C6** (hall exit, later the buffet help point): checks the browser, helps with the Google sign-in, and reopens `/go/binom` when the 15-minute form cookie expired (the form comes back as «Последний шаг»). A student without a usable Google account cannot sign up on `/go`: C6 explains that coupons are issued until `registration_ends_at` (T+3 h) to any BINOM student who signs in with their own Google account, on any phone (FM-42). Nobody is sent to an email sign-up.

Not offered: account creation or confirmation at the help desk. Staff never create, confirm or sign in to a student's account (minors' safety, §5.15); the `/admin` email confirmation (docs/03 §4.3) is for staff accounts only.

### §3.6 In-app browser escape

Where they come from: the native camera opens Safari or Chrome, which is fine. In-app browsers appear when the `/go` link is forwarded in chats or scanned with an app's own camera.

Detection: `inAppStatus(ua)` in `src/features/launch/inapp.ts`, client only. It is first-party code with no dependency (docs/03 R27; `inapp-spy` is not used) and follows these rules, which the unit tests in §8.2 fix:
- Android WebView: the user agent contains `; wv)`.
- iOS WebView: an iPhone or iPad user agent with `AppleWebKit` and without `Safari/`.
- App markers: `Instagram`, `FBAN`, `FBAV`, `FB_IAB`, `Line/`, `MicroMessenger`, `Snapchat`, `musical_ly`, `BytedanceWebview`, `LinkedInApp`, `Telegram`.
- `blocksGoogle` = any of the above. The per-app markers are UNVERIFIED; the device matrix (§9.5) records real behaviour. A false positive only costs one sheet: the student opens Safari or Chrome, where Google works. A false negative ends on Google's 403 page, which offers no way back; the recovery rule below catches the student on return, and C6 helps at the exit.
- SFSafariViewController (Telegram's default on iOS) sends a Safari user agent, is not flagged, and Google allows it (launch research; stack-facts §4.5 lists Telegram's in-app browser as UNVERIFIED).

When `blocksGoogle` is true the landing renders without the form, the Google button and the FAQ line (whatever the student types would stay behind in this browser) and opens the sheet in §4.3 at once; closing the sheet leaves one soft «Открыть в браузере» that reopens it, above the unchanged ghost «Уже есть аккаунт? Войти». The sheet offers exactly:
- **Android:** ink «Открыть в Chrome» → `intent://<host><path>?src=inapp#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=<encoded URL>;end`. Whether each app honours `intent://` is UNVERIFIED, so the manual steps show as well.
- **iOS:** the step line «Нажми ⋯ или ↗ в углу экрана → «Открыть в браузере»». Do not use `x-safari-https://`; Instagram intercepts it.
- **Always:** soft «Скопировать ссылку».

**Failed or cancelled Google sign-in** (PKCE handoff broken: started in one browser, finished in another; or the student tapped «Отмена» on Google): launch students stay on the campaign page instead of `/login?error=…` (R17 of docs/03 still applies to every other `next`). P2 adds this branch to the docs/03 §5.3 handler `src/app/auth/callback/route.ts`:

```ts
// 1. after a failed exchangeCodeForSession(code), before the `/login?error=…` redirect
if (next.startsWith('/go/')) {
  const pkce = ['pkce_code_verifier_not_found', 'flow_state_not_found', 'flow_state_expired', 'bad_code_verifier'].includes(error.code ?? '')
  return NextResponse.redirect(`${origin}${next}?auth_error=${pkce ? 'other_browser' : 'google'}`)
}
// 2. when `code` is missing (Google returned an error, e.g. the student cancelled), before `/login?error=auth_callback`
if (next.startsWith('/go/')) return NextResponse.redirect(`${origin}${next}?auth_error=google`)
```

`pkce_code_verifier_not_found` is what a browser without the PKCE verifier cookie gets: supabase-js fails with it before any request to Auth (start in one browser, finish in another); the other three come from Auth. `next` is `/go/<slug>` without a query string (set by `startLaunchGoogle` and by `/login?next=`), so appending `?auth_error=` is safe. `/go/[slug]` shows the matching `Notice` above the form (§4.2): `other_browser` → «Вход начался в другом браузере. Начни заново здесь.» with «Начать заново»; `google` → «Вход через Google не завершился…» with «Открыть в браузере».

**Recovery:** if `sessionStorage['qadam:google_started_at']` is under 3 minutes old, there is no session and no `auth_error`, `/go` shows the same `google` notice (a false negative of the detection, or the student came back from Google's 403 page).

### §3.7 Slow school Wi-Fi

| Tactic | Detail | Owner |
|---|---|---|
| Works before hydration | The landing is one `<form action={startLaunchGoogle}>` whose submit is the Google button; the action redirects to `data.url`. «Последний шаг» and `<ClaimNow/>` are plain forms too. | P6 |
| QR without JavaScript | `/me/coupon` renders the QR on the server as inline SVG (`QRCode.toString(url, { type: 'svg' })`, stack-facts §8.1). | P6 |
| Page weight | `/go`: no third-party scripts, one 3D image (`gift`, at most 256 px WebP and 25 KB), fonts with `display: swap`. Target ≤ 150 KB transferred on first load (UNVERIFIED with Next 16; measure with Lighthouse "Slow 4G"). | P6 |
| Connection set-up | `<link rel="preconnect" href="https://<ref>.supabase.co">`; no analytics SDK (first-party analytics only). | P6 |
| Timeouts | Pending label «Открываем Google…» (`launch.go.redirecting`); after 10 s «Сеть медленная — не закрывай страницу.»; 429 and 5xx retried as in §3.4. | P6 |
| Captive portal | Day 7 checks whether the school Wi-Fi shows a login page; if it does, the presenter asks for mobile data. | §9.2 |
| Presenter line and screen hint | «Wi-Fi тормозит? Включи мобильный интернет.» on the presenter screen and in the script. | §4.1, §11 |
| Offline coupon | The coupon card saves itself on the phone (§5.10). | P6 |
| Posters | A4 posters with `/go/binom?src=poster`. | §7.3 |

### §3.8 `/go/[slug]` state machine and server actions

Route `src/app/(public)/go/[slug]/page.tsx`: a dynamic server component, `noindex`, a focused flow without the tab bar, public in `src/proxy.ts`. The sign-up path follows docs/03 §5.15 (R24); this section owns the screens, actions and copy.

```
/go/[slug]
  campaign = select campaigns (+ schools.name) where slug = :slug     -- RLS: non-draft rows are public
             none ⇒ «Акция не найдена»
  state    = deriveCampaignState(campaign, now)                       -- §5.1; advisory, the RPCs enforce
  user     = supabase.auth.getUser()                                  -- fresh record (stack-facts §4.4)
  ├─ no user                          → <LaunchLanding state/> = <LaunchProfileForm/> + ink «Продолжить с Google» → startLaunchGoogle
  │    └─ blocksGoogle (client)       → no form: the §4.3 sheet (open in Chrome / iOS steps / copy link)
  ├─ user holds a coupon of campaign  → redirect /me/coupon?c=:slug
  ├─ user not onboarded               → <LaunchProfileForm/> as «Последний шаг» (cookie expired or lost) → completeLaunchProfile
  ├─ user onboarded                   → <ClaimNow/>  auto-submits claimNow on mount (button fallback without JS)
  └─ refusal key from issuing         → the matching state (§4.5)
```

A GET never issues a coupon: prefetches and link-preview bots must not create side effects. Issuing happens in `complete_onboarding` (called from `/auth/callback` or a POST) or in a server action (POST).

| Server action or helper | Calls | Success | Errors → UI |
|---|---|---|---|
| `startLaunchGoogle(slug, form)` (P6) | zod: `first_name`, `last_name` (1–60), `grade` (5–11), `accept_terms === true`; sets the httpOnly, `Secure`, `SameSite=Lax` cookie `qadam_launch` = `{ slug, first_name, last_name, grade, locale, privacy_version }` for 15 minutes (no email, nothing else; written only through P2's `encodeLaunchCookie`); `signInWithOAuth({ provider: 'google', options: { redirectTo: origin + '/auth/callback?next=' + encodeURIComponent('/go/' + slug) } })`, where `origin` is the request's own origin (`origin` header, else `https://` + `x-forwarded-host` / `host`), like P2's `startGoogle`: the PKCE verifier cookie is host-only and a preview answers on several hosts, so never `getSiteUrl()` here (docs/03 §4.2, §5.3); the form's client handler stores `qadam:google_started_at` in sessionStorage before submit | `redirect(data.url)` | zod → `launch.profile.errRequired` / `.errConsent` under the fields; OAuth start error → `redirect('/go/' + slug + '?auth_error=google')` |
| `completePendingLaunchProfile(supabase, next)` (P2; `src/features/launch/complete-profile.ts`, called by `/auth/callback`) | after a successful exchange, when `next` starts with `/go/`: always deletes `qadam_launch` and ignores it when undecodable, expired or when `/go/<slug>` differs from `next`; for a matching cookie, while `profiles.onboarded_at` is null, `rpc complete_onboarding({ p_role: 'student', p_first_name, p_last_name, p_grade, p_campaign_slug: slug, p_school_id: <the campaign's school_id>, p_accept_terms: true, p_privacy_version, p_locale })` (P2, tested; inside the registration window the campaign sets the school, `school_verified_via = 'campaign'` and `signup_campaign_id`, and issues the coupon); never throws (logs `{ scope, code }` only) | the callback redirects to `/go/<slug>` | not fatal: `/go/[slug]` renders the matching state |
| `completeLaunchProfile(slug, form)` (P6) | fallback only (signed in, not onboarded: the cookie expired or was lost, or an account came from `/login` without onboarding): the same zod and the same `complete_onboarding` call; then `rpc issue_launch_coupon({ p_campaign_slug: slug })` | `redirect('/me/coupon?c=' + slug)` | §5.5 refusal keys → §4.5 states |
| `claimNow(slug)` (P6) | `rpc issue_launch_coupon({ p_campaign_slug: slug })` | same | same |

Supporting rules:
- `signInWithOAuth` carries no user metadata (its options are `redirectTo`, `scopes`, `queryParams`: docs/03 §5.15, UNVERIFIED in stack-facts, so P2 checks it with Context7), and an existing account ignores new metadata anyway. The form therefore travels in `qadam_launch`; the tested trigger's metadata path (`private.handle_new_user`) stays for email sign-ups only and `/go` never uses it.
- `qadam_launch` holds a minor's names and grade on their own phone for at most 15 minutes, httpOnly, never in a URL or in logs. The callback deletes it after use; a cookie whose `slug` differs from the one in `next` is ignored and deleted.
- `p_school_id` is passed with `p_campaign_slug` because the tested `complete_onboarding` ignores the slug outside the registration window and would raise `school_required`: a sign-up in state `not_started` still onboards (without campaign attribution), and `claimNow` issues the coupon when the window opens.
- Attribution: a small client component on `/go` writes localStorage `qadam:go:<slug> = { src, t0 }` on the first visit (`src` from the `?src=` parameter: `screen` (default) | `poster` | `link` | `inapp`). The coupon card reads it on its first render for `report_time_to_coupon` (§5.8). No attribution cookie: server components cannot set cookies, and `src/proxy.ts` returns the Supabase response unchanged.
- `/auth/callback` (P2) carries the launch error branch of §3.6: a failed or cancelled Google sign-in returns to `/go/<slug>?auth_error=other_browser|google`, never to `/login`.
- `complete_onboarding` refuses `already_onboarded`, so the helper and `completeLaunchProfile` call it only while `profiles.onboarded_at` is null; an onboarded account goes straight to `<ClaimNow/>`.
- State `not_started`: sign-up works; the coupon page counts down from the server time and calls `claimNow` once at zero.
- Sign-out (P2: `signOut({ scope: 'local' })`) calls `clearOfflineCaches()` (docs/03 §5.14), which removes every `localStorage` and `sessionStorage` key starting with `qadam:`, `qadam:coupon:*` and `qadam:go:*` included; device preferences (`qadam-pref:*`) stay. A signed-out `/login` keeps `qadam:go:*`, so the attribution survives the «Уже есть аккаунт? Войти» detour.

---

## §4 Screens and exact copy

### §4.0 Rules for every launch screen

- **Focused flows** without the tab bar: `/go/[slug]`, `/me/coupon`, `/coupon/[token]`, `/scan`. The `LanguageSwitcher` (RU / ҚАЗ / EN) sits on `/go` and on the presenter screen.
- **Components** from docs/02 §5, used verbatim: `HeroBlock`, `Button` (Ink, Soft, Ghost, White), `LanguageSwitcher`, `TextField`, `NumberTile`, `Checkbox`, `Sheet`, `Dialog`, `Notice`, `Tag`, `StatusPill`, `Toast`, `Spinner`, `QRCard`, `ScannerView`, `ScanResult`, `SummaryCard`, `ListRow`, `ProgressBar`, `StatTile`, `DataTable`, `EmptyState`.
- **3D art** (`public/art/<name>.webp`, decorative art gets `alt=""`): `gift` (landing, coupon info page), `key` (how-it-works row «Войди через Google»), `nametag` (the «Последний шаг» fallback and the how-it-works row «Укажи имя и класс»), `door` (in-app sheet), `phone` (camera permission), `lock` (no grant), `hourglass` (not started, ended), `party` (redeemed card), `cloud` (offline).
- **Colours:** Fammy only, plus the semantic set of docs/02 §2.3: success `#0A7A6E`, danger `#CC1F45`, warning `#A35200` (white text on all three), info = violet `#5B52FF`. Solid semantic fills appear only on `ScanResult`; status pills use the soft tints.
- **Holder line:** first name + grade, «Айгерим · 9 класс» / «Айгерим · 9-сынып» / "Aigerim · Grade 9".
- **Plurals:** ICU; RU one / few / many / other, KK one / other (stack-facts §16).
- **Accessibility:** scan results use `role="alert"` and move focus to their button; colour is never the only signal (glyph + headline + vibration); tap targets ≥ 44 px; under `prefers-reduced-motion` counters jump instead of rolling.

### §4.1 Presenter screen `/admin/campaigns/[slug]/screen` (L1)

Layout: docs/02 §7 (split 16:9: the violet left half holds the white QR tile at ≥ 65 % of the viewport height with the short URL under it; the white right half holds the logo, partner seals, headline, sub-line, three counters and the footer). Behaviour:
- **Data:** polls `campaign_live_stats(campaign_id)` every 2 s while visible. Counters roll for 400 ms (instant under reduced motion). Toasts come from the differences in `redeemed` and `blocked_repeats`: at most 3 stacked, 2 s each.
- **Stale data:** no successful poll for 10 s shows an amber dot and «Нет связи — цифры могут отставать». The QR is server-rendered SVG and never disappears because of a network error.
- **Keys:** `F` fullscreen · `Q` QR only (full height, for the first minute) · `C` hide counters.
- **States:** open · not started (headline swap, QR stays) · paused · out of stock (QR at 30 % opacity under an overlay) · issuing ended · stopped · test (`StatusPill` warning «Тестовый режим»).
- **Never** any personal data: counts only.
- **Print (SHOULD):** `?print=1` renders an A4 poster whose QR encodes `/go/<slug>?src=poster`. The screen and poster QR origin comes from `getSiteUrl()` (production: `NEXT_PUBLIC_SITE_URL`; a preview: its own branch URL, for the phone QA), so print posters from production only (P6).

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `launch.screen.headline` | Наведи камеру — получи купон в буфет | Камераны бағытта — буфетке купон ал | Point your camera — get a buffet coupon |
| `launch.screen.sub` | Регистрация за 30 секунд. Один купон на человека. | Тіркелу — 30 секунд. Бір адамға — бір купон. | Sign up in 30 seconds. One coupon per person. |
| `launch.screen.cameraHint` | Открой обычную камеру телефона | Телефонның қарапайым камерасын аш | Use your phone's regular camera |
| `launch.screen.urlHint` | или открой ссылку | немесе сілтемені аш | or open the link |
| `launch.screen.wifiHint` | Wi-Fi тормозит? Включи мобильный интернет. | Wi-Fi баяу ма? Мобильді интернетті қос. | Slow Wi-Fi? Switch to mobile data. |
| `launch.screen.registered` | Зарегистрировались | Тіркелді | Signed up |
| `launch.screen.issued` | Купонов выдано | Купон берілді | Coupons issued |
| `launch.screen.remaining` | {n} осталось | {n} қалды | {n} left |
| `launch.screen.redeemed` | Погашено в буфете | Буфетте өтелді | Redeemed at the buffet |
| `launch.screen.live` | LIVE | LIVE | LIVE |
| `launch.screen.test` | Тестовый режим | Тест режимі | Test mode |
| `launch.screen.toastRedeemed` | +1 погашен | +1 өтелді | +1 redeemed |
| `launch.screen.toastBlocked` | Повтор заблокирован | Қайталау бұғатталды | Repeat blocked |
| `launch.screen.notStarted` | Купоны откроются в {time} | Купондар ашылатын уақыт: {time} | Coupons open at {time} |
| `launch.screen.paused` | Выдача на паузе | Купон беру кідіртілді | Issuing is paused |
| `launch.screen.outOfStock` | Все купоны разобраны | Купондар таусылды | All coupons are taken |
| `launch.screen.outOfStockSub` | Спасибо! Регистрация в Qadam остаётся открытой. | Рақмет! Qadam-ға тіркелу ашық. | Thank you! Qadam sign-up stays open. |
| `launch.screen.issuingEnded` | Выдача купонов завершена | Купон беру аяқталды | Coupon issuing has ended |
| `launch.screen.stopped` | Акция на паузе | Акция кідіртілді | The action is paused |
| `launch.screen.stale` | Нет связи — цифры могут отставать | Байланыс жоқ — сандар кешігуі мүмкін | Offline — numbers may lag |
| `launch.screen.footer` | Купоны действуют до {time} · {location} | Купондар мерзімі: {time} · {location} | Coupons valid until {time} · {location} |

### §4.2 Launch landing `/go/[slug]` (L1)

Layout (390 wide, docs/02 §7): `HeroBlock` violet with the `gift` art and the `LanguageSwitcher`; words on white: eyebrow `Tag`, title, body, a remaining-coupons `Tag` (lilac, text `violet-press #4B42E6`), the profile form (§4.4: first name, last name, grade tiles 5–11, school row, consent), `Button` Ink «Продолжить с Google» as the form's only submit (the Google "G" on a 24 px white circle; whether an ink fill meets Google's branding guidance is UNVERIFIED: check before T−3 days and fall back to Google's own dark button colours if not), directly under it the one-line FAQ `launch.go.googleDomain` (`text-caption`, `muted #66666E`), `Button` Ghost «Уже есть аккаунт? Войти» → `/login?next=/go/<slug>`, a small ghost «Я учитель» → `/signup?role=teacher`, «Как это работает» (three rows with 40 px art: `nametag`, `key`, `gift`) and the partner line. The consent checkbox carries the terms, so there is no separate legal line. In test mode a `Notice` warning sits on top. In a Google-blocking in-app browser the form, the Google button and the FAQ line give way to the §4.3 sheet (§3.6).

| State (`deriveCampaignState`) | Shows |
|---|---|
| `open` | the full landing |
| `not_started` | title «Купоны откроются в {time}»; sign-up allowed; the coupon appears at the start |
| `paused` | «Выдача на паузе»; sign-up allowed |
| `out_of_stock` | «Купоны закончились» + ink «Зарегистрироваться» (accounts are still welcome) |
| `issuing_ended`, `stopped` | «Выдача купонов завершена» + ink «Открыть Qadam» → `/` |
| `not_found` (no row or draft) | «Акция не найдена» + ghost «На главную» |
| signed in, holds a coupon | server redirect to `/me/coupon?c=:slug` |
| signed in, onboarded, no coupon | `<ClaimNow/>` «Готовим купон…» |
| signed in, not onboarded (the form cookie expired or was lost) | the form as «Последний шаг» (§4.4) → `completeLaunchProfile` |
| `?auth_error=other_browser` | `Notice` «Вход начался в другом браузере…» + «Начать заново»; the form below |
| `?auth_error=google`, or the recovery rule of §3.6 | `Notice` «Вход через Google не завершился…» + «Открыть в браузере» (opens the §4.3 sheet); the form below |

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `launch.go.eyebrow` | {school} × Qadam | {school} × Qadam | {school} × Qadam |
| `launch.go.title` | Купон в буфет за 30 секунд | Буфетке купон — 30 секундта | A buffet coupon in 30 seconds |
| `launch.go.body` | Войди — и купон на «{prize}» появится в твоём кабинете. Один купон на человека. | Кір — «{prize}» купоны жеке кабинетіңде пайда болады. Бір адамға — бір купон. | Sign in and a coupon for “{prize}” appears in your account. One coupon per person. |
| `launch.go.remaining` | {n, plural, one {Остался # купон} few {Осталось # купона} many {Осталось # купонов} other {Осталось # купона}} | {n, plural, other {# купон қалды}} | {n, plural, one {# coupon left} other {# coupons left}} |
| `launch.go.google` | Продолжить с Google | Google арқылы жалғастыру | Continue with Google |
| `launch.go.googleDomain` | Google покажет адрес …supabase.co — это наш сервер входа, всё в порядке. | Google …supabase.co мекенжайын көрсетеді — бұл біздің кіру серверіміз, бәрі дұрыс. | Google will show an address ending in …supabase.co — that's our sign-in server, all good. |
| `launch.go.redirecting` | Открываем Google… | Google ашылып жатыр… | Opening Google… |
| `launch.go.googleFailed` | Вход через Google не завершился. Попробуй ещё раз или открой страницу в Safari или Chrome. | Google арқылы кіру аяқталмады. Қайталап көр немесе бетті Safari не Chrome-да аш. | Google sign-in didn't finish. Try again, or open this page in Safari or Chrome. |
| `launch.go.haveAccount` | Уже есть аккаунт? Войти | Аккаунтың бар ма? Кіру | Already have an account? Sign in |
| `launch.go.howTitle` | Как это работает | Бұл қалай жұмыс істейді | How it works |
| `launch.go.how1` | Укажи имя и класс | Атың мен сыныбыңды көрсет | Add your name and grade |
| `launch.go.how2` | Войди через Google | Google арқылы кір | Sign in with Google |
| `launch.go.how3` | Покажи QR волонтёру у буфета | QR-кодты буфеттегі волонтерге көрсет | Show the QR to a volunteer at the buffet |
| `launch.go.terms` | Правила | Ережелерді | Terms |
| `launch.go.privacy` | Политику конфиденциальности | Құпиялылық саясатын | Privacy Policy |
| `launch.go.notStartedTitle` | Купоны откроются в {time} | Купондар ашылатын уақыт: {time} | Coupons open at {time} |
| `launch.go.notStartedBody` | Зарегистрируйся сейчас — купон появится сам, когда акция начнётся. | Қазір тіркел — акция басталғанда купон өзі пайда болады. | Sign up now — your coupon appears when the action starts. |
| `launch.go.pausedTitle` | Выдача на паузе | Купон беру кідіртілді | Issuing is paused |
| `launch.go.pausedBody` | Организатор приостановил выдачу. Обнови страницу через пару минут. | Ұйымдастырушы купон беруді кідіртті. Бірнеше минуттан кейін бетті жаңарт. | The organiser has paused issuing. Reload in a few minutes. |
| `launch.go.outOfStockTitle` | Купоны закончились | Купондар таусылды | Coupons are gone |
| `launch.go.outOfStockBody` | Все {max} купонов уже разобрали. Регистрация открыта — в Qadam много других акций. | Барлық {max} купон таратылды. Тіркелу ашық — Qadam-да басқа акциялар көп. | All {max} coupons are taken. Sign-up is open — Qadam has many other actions. |
| `launch.go.outOfStockCta` | Зарегистрироваться | Тіркелу | Sign up |
| `launch.go.endedTitle` | Выдача купонов завершена | Купон беру аяқталды | Coupon issuing has ended |
| `launch.go.endedBody` | Но Qadam остаётся: записывайся на волонтёрские акции и собирай портфолио. | Бірақ Qadam қалады: волонтерлік акцияларға жазылып, портфолио жина. | Qadam stays: join volunteer actions and build your portfolio. |
| `launch.go.endedCta` | Открыть Qadam | Qadam-ды ашу | Open Qadam |
| `launch.go.notFoundTitle` | Акция не найдена | Акция табылмады | Action not found |
| `launch.go.notFoundBody` | Возможно, она уже завершилась. Проверь ссылку. | Мүмкін, ол аяқталған шығар. Сілтемені тексер. | It may have ended. Check the link. |
| `launch.go.home` | На главную | Басты бетке | Go home |
| `launch.go.testRibbon` | Тестовый режим — купоны не настоящие | Тест режимі — купондар шын емес | Test mode — these coupons are not real |
| `launch.go.claiming` | Готовим купон… | Купонды дайындап жатырмыз… | Preparing your coupon… |
| `launch.go.signedInAs` | Аккаунт: {name} · Не ты? Выйти | Аккаунт: {name} · Сен емессің бе? Шығу | Account: {name} · Not you? Sign out |
| `launch.go.busy` | Много желающих — ещё пара секунд… | Қалаушылар көп — тағы бірнеше секунд… | Lots of people right now — a few more seconds… |
| `launch.go.slow` | Сеть медленная — не закрывай страницу. | Желі баяу — бетті жаппа. | The network is slow — keep this page open. |
| `launch.go.otherBrowser` | Вход начался в другом браузере. Начни заново здесь. | Кіру басқа браузерде басталды. Осы жерден қайта баста. | Sign-in started in another browser. Start again here. |
| `launch.go.restart` | Начать заново | Қайта бастау | Start again |

### §4.3 In-app browser sheet (shown first when `blocksGoogle`)

`Sheet` (docs/02 §5) with the `door` art at 64 px, a title and a body, then: Android ink «Открыть в Chrome»; iOS a step line with the "⋯" glyph; soft «Скопировать ссылку». Nothing else: no email path, no Google button. It opens on load when `blocksGoogle` is true (§3.6), and from «Открыть в браузере» (the soft button left on the landing after the sheet is closed, and the action of the `launch.go.googleFailed` notice).

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `launch.inapp.title` | Открой страницу в браузере | Бетті браузерде аш | Open this page in your browser |
| `launch.inapp.body` | Вход через Google не работает внутри {app}. Открой ссылку в Safari или Chrome — там всё получится. | Google арқылы кіру {app} ішінде жұмыс істемейді. Сілтемені Safari немесе Chrome-да аш — сонда бәрі шығады. | Google sign-in doesn't work inside {app}. Open the link in Safari or Chrome and it will work. |
| `launch.inapp.appFallback` | этого приложения | бұл қолданба | this app |
| `launch.inapp.openChrome` | Открыть в Chrome | Chrome-да ашу | Open in Chrome |
| `launch.inapp.iosSteps` | Нажми ⋯ или ↗ в углу экрана → «Открыть в браузере» | Экран бұрышындағы ⋯ немесе ↗ белгісін бас → «Браузерде ашу» | Tap ⋯ or ↗ in the corner → “Open in browser” |
| `launch.inapp.copy` | Скопировать ссылку | Сілтемені көшіру | Copy link |
| `launch.inapp.copied` | Ссылка скопирована — вставь её в Safari или Chrome | Сілтеме көшірілді — оны Safari немесе Chrome-ға қой | Link copied — paste it into Safari or Chrome |
| `launch.inapp.reopen` | Открыть в браузере | Браузерде ашу | Open in browser |

### §4.4 Registration form (inside `/go/[slug]`)

The "simplified registration form" of L1 sits on the landing itself, **before** the Google redirect (docs/03 R24, §5.15). There are no separate steps, no email and no code entry.

- **Landing form** (§4.2): `TextField` first name (`autocomplete="given-name"`), `TextField` last name (`autocomplete="family-name"`) with the hint under it, grade as `NumberTile` 5–11 (selected = ink with a white number), the school as a `ListRow` «Школа · BINOM School» (fixed by the campaign) with the ghost link «Я не из {school}» → `/signup`, `Checkbox` consent, then the ink submit «Продолжить с Google», the FAQ line and the two ghost links of §4.2 («Я учитель» exists because the role is set once: a teacher must not create a student account here). Nothing is prefilled: the form comes before Google. `startLaunchGoogle` validates on the server (§3.8); errors show under the fields.
- **«Последний шаг»** (fallback, art `nametag`): the same fields in the Fammy onboarding pattern (violet header with the 3D object, title, fields, ink pill pinned to the bottom) for a signed-in account that is not onboarded: the cookie expired after 15 minutes or was lost, or the account came from `/login` without onboarding. First and last name are prefilled from `profile_private` when the tested trigger copied them from Google. Ink «Получить купон» → `completeLaunchProfile`; ghost «Я учитель».
- `display_name` («Айгерим С.») is derived by the tested trigger; the full name stays in `profile_private`.

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `launch.profile.title` | Последний шаг | Соңғы қадам | One last step |
| `launch.profile.body` | Имя и класс увидит только волонтёр у буфета — чтобы купон достался именно тебе. | Атың мен сыныбыңды тек буфеттегі волонтер көреді — купон дәл саған тиюі үшін. | Only the buffet volunteer sees your first name and grade, so the coupon reaches you. |
| `launch.profile.firstName` | Имя | Аты | First name |
| `launch.profile.lastName` | Фамилия | Тегі | Last name |
| `launch.profile.lastNameHint` | В профиле покажем только первую букву фамилии. | Профильде тегіңнің тек бірінші әрпі көрсетіледі. | Your profile shows only your surname's initial. |
| `launch.profile.grade` | Класс | Сынып | Grade |
| `launch.profile.school` | Школа | Мектеп | School |
| `launch.profile.notMySchool` | Я не из {school} | Мен {school} оқушысы емеспін | I'm not from {school} |
| `launch.profile.consent` | Я принимаю {terms} и {privacy} | {terms} және {privacy} қабылдаймын | I accept the {terms} and the {privacy} |
| `launch.profile.errRequired` | Заполни имя, фамилию и выбери класс. | Атыңды, тегіңді жаз және сыныбыңды таңда. | Add your first and last name and pick a grade. |
| `launch.profile.errConsent` | Чтобы продолжить, отметь согласие. | Жалғастыру үшін келісімді белгіле. | Tick the box to continue. |
| `launch.profile.teacher` | Я учитель | Мен мұғаліммін | I'm a teacher |
| `launch.profile.submit` | Получить купон | Купонды алу | Get my coupon |

The landing form uses `launch.profile.body` above its fields, the field keys above, and `launch.go.google` as its submit; «Последний шаг» uses the same keys plus `launch.profile.title` and `.submit`. `{terms}` and `{privacy}` are the links `launch.go.terms` and `launch.go.privacy`.

### §4.5 Coupon card `/me/coupon` (L2)

Layout (docs/02 §7): `QRCard` on violet: white card, QR 240 px (minimum 200) ink on white with a 4-module quiet zone, the backup code under it («7K2F-9QX3», `text-heading tabular-nums`, label «Код»), the `live` element (ticking clock + pulsing success dot: decoration that tells a live screen from a photo, **not** a security control; the scanner decides), the holder line and the valid-until line. Under the card: three step rows, the brightness and offline tips, soft «Получить купон в Telegram» (P7; hidden until then), ghost «Не ты? Выйти». Behaviour: §5.10.

| UI state | Trigger | Title | Body | Action |
|---|---|---|---|---|
| issuing | claim in flight | «Готовим купон…» | — | skeleton card |
| **active** | `status = 'active'`, before `redeem_ends_at` | «Купон в буфет» | «Покажи QR волонтёру у буфета.» | — |
| **redeemed** | `status = 'redeemed'` | «Купон использован» | «Погашен сегодня в {time}. Приятного аппетита!» | white «Посмотреть волонтёрские акции» → `/volunteer` (white: the primary on violet, docs/02 §1.2) |
| ended | active, server time > `redeem_ends_at` | «Акция завершена» | «Купон действовал до {time}. Следи за новыми акциями в Qadam.» | white → `/volunteer` |
| out of stock | `out_of_stock` | «Купоны закончились» | «Все {max} купонов уже разобрали. Но ты уже в Qadam — записывайся на акции и копи волонтёрские часы.» | white → `/volunteer` |
| void | `status = 'void'` | «Купон аннулирован» | «Если это ошибка, подойди к организатору акции.» | — |
| not started | `deriveCampaignState = not_started` | «Купоны откроются в {time}» | «Не закрывай страницу — купон появится здесь сам.» | countdown |
| paused / ended issuing | `campaign_closed` | «Выдача купонов завершена» or «Выдача на паузе» | from §4.2 | — |
| not eligible | `not_eligible` | «Купоны — только для учеников {school}» | «Если ты ученик, проверь школу и роль в профиле.» | ghost → `/me/settings` |
| duplicate | `duplicate_identity` | «На эту почту купон уже выдан» | «Войди в аккаунт, в котором уже есть купон.» | ghost «Выйти» |
| blocked domain | `email_domain_blocked` | «Временные ящики не подходят» | «Войди через Google или со своей почтой.» | ghost «Выйти» |
| not confirmed | `account_not_confirmed` (accounts made outside `/go`, §3.2) | «Подтверди почту» | «Войди по коду из письма на {email} — так мы проверим, что почта твоя. Потом купон появится здесь.» | white «Войти по коду» → `/login?next=/go/<slug>` |
| Telegram required | `telegram_required` (off in the pilot) | «Привяжи Telegram» | «Для этой акции купон выдаётся после привязки Telegram.» | ink → `/me/settings` |
| too many tries | `rate_limited` | «Слишком много попыток» | «Подожди пару минут и обнови страницу.» | — |
| offline | no network | banner «Нет интернета — показан сохранённый купон» | — | — |

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `launch.coupon.pageTitle` | Мой купон | Менің купоным | My coupon |
| `launch.coupon.title` | Купон в буфет | Буфетке купон | Buffet coupon |
| `launch.coupon.codeLabel` | Код | Код | Code |
| `launch.coupon.holder` | {firstName} · {grade} | {firstName} · {grade} | {firstName} · {grade} |
| `launch.coupon.validUntil` | Действует до {time} · {location} | Соңғы мерзім: {time} · {location} | Valid until {time} · {location} |
| `launch.coupon.activeBody` | Покажи QR волонтёру у буфета. | QR-ды буфеттегі волонтерге көрсет. | Show this QR to a volunteer at the buffet. |
| `launch.coupon.step1` | Подойди к буфету | Буфетке бар | Go to the buffet |
| `launch.coupon.step2` | Покажи QR волонтёру | QR-ды волонтерге көрсет | Show the QR to a volunteer |
| `launch.coupon.step3` | Забери позицию | Позицияңды ал | Take your item |
| `launch.coupon.brightness` | Сделай экран ярче — QR считается быстрее. | Экранды жарығырақ қыл — QR тезірек оқылады. | Turn up the brightness — the QR scans faster. |
| `launch.coupon.saved` | Купон сохранён на телефоне и откроется без интернета. | Купон телефонда сақталды және интернетсіз ашылады. | Saved on this phone — opens without internet. |
| `launch.coupon.singleUse` | Купон одноразовый: после сканирования он погасится. | Купон бір реттік: сканерленгеннен кейін ол өтеледі. | Single use: it's redeemed on the first scan. |
| `launch.coupon.anyDevice` | Нет телефона? Войди в Qadam с любого телефона — купон привязан к аккаунту. | Телефоның жоқ па? Qadam-ға кез келген телефоннан кір — купон аккаунтқа байланған. | No phone? Sign in to Qadam on any phone — the coupon belongs to your account. |
| `launch.coupon.telegram` | Получить купон в Telegram | Купонды Telegram-да алу | Get it in Telegram |
| `launch.coupon.testRibbon` | Тестовый купон | Тест купоны | Test coupon |
| `launch.coupon.notYou` | Не ты? Выйти | Сен емессің бе? Шығу | Not you? Sign out |
| `launch.coupon.offline` | Нет интернета — показан сохранённый купон | Интернет жоқ — сақталған купон көрсетілді | Offline — showing your saved coupon |
| `launch.coupon.usedTitle` | Купон использован | Купон пайдаланылды | Coupon used |
| `launch.coupon.usedBody` | Погашен сегодня в {time}. Приятного аппетита! | Өтелген уақыты: бүгін, {time}. Ас болсын! | Redeemed today at {time}. Enjoy! |
| `launch.coupon.usedStamp` | Погашен · {time} | Өтелді · {time} | Redeemed · {time} |
| `launch.coupon.usedCta` | Посмотреть волонтёрские акции | Волонтерлік акцияларды көру | See volunteer actions |
| `launch.coupon.endedTitle` | Акция завершена | Акция аяқталды | This offer has ended |
| `launch.coupon.endedBody` | Купон действовал до {time}. Следи за новыми акциями в Qadam. | Купонның соңғы мерзімі: {time}. Qadam-дағы жаңа акцияларды бақыла. | The coupon was valid until {time}. Watch Qadam for new actions. |
| `launch.coupon.outOfStockBody` | Все {max} купонов уже разобрали. Но ты уже в Qadam — записывайся на акции и копи волонтёрские часы. | Барлық {max} купон таратылды. Бірақ сен енді Qadam-дасың — акцияларға жазылып, волонтерлік сағаттарыңды жина. | All {max} coupons are taken. You're in Qadam now — join actions and log volunteer hours. |
| `launch.coupon.voidTitle` | Купон аннулирован | Купон жойылды | Coupon cancelled |
| `launch.coupon.voidBody` | Если это ошибка, подойди к организатору акции. | Егер бұл қате болса, акция ұйымдастырушысына жүгін. | If this is a mistake, talk to the organiser. |
| `launch.coupon.notStartedBody` | Не закрывай страницу — купон появится здесь сам. | Бетті жаппа — купон осында өзі пайда болады. | Keep this page open — your coupon will appear here. |
| `launch.coupon.notEligibleTitle` | Купоны — только для учеников {school} | Купондар тек {school} оқушыларына арналған | Coupons are for {school} students only |
| `launch.coupon.notEligibleBody` | Если ты ученик, проверь школу и роль в профиле. | Егер оқушы болсаң, профильдегі мектеп пен рөлді тексер. | If you're a student, check your school and role in your profile. |
| `launch.coupon.duplicateTitle` | На эту почту купон уже выдан | Бұл поштаға купон берілген | A coupon was already issued to this email |
| `launch.coupon.duplicateBody` | Войди в аккаунт, в котором уже есть купон. | Купоны бар аккаунтқа кір. | Sign in to the account that already has the coupon. |
| `launch.coupon.blockedTitle` | Временные ящики не подходят | Уақытша пошта жарамайды | Temporary inboxes aren't accepted |
| `launch.coupon.blockedBody` | Войди через Google или со своей почтой. | Google арқылы немесе өз поштаңмен кір. | Use Google or your own email. |
| `launch.coupon.confirmTitle` | Подтверди почту | Поштаңды раста | Confirm your email |
| `launch.coupon.confirmBody` | Войди по коду из письма на {email} — так мы проверим, что почта твоя. Потом купон появится здесь. | {email} поштасына келген кодпен кір — поштаның сенікі екенін осылай тексереміз. Содан кейін купон осында пайда болады. | Sign in with the code we email to {email} to prove it's yours. Your coupon then appears here. |
| `launch.coupon.confirmCta` | Войти по коду | Кодпен кіру | Sign in with a code |
| `launch.coupon.telegramTitle` | Привяжи Telegram | Telegram-ды байланыстыр | Link Telegram |
| `launch.coupon.telegramBody` | Для этой акции купон выдаётся после привязки Telegram. | Бұл акцияда купон Telegram байланыстырылғаннан кейін беріледі. | For this action the coupon is issued after you link Telegram. |
| `launch.coupon.rateTitle` | Слишком много попыток | Әрекет тым көп | Too many attempts |
| `launch.coupon.rateBody` | Подожди пару минут и обнови страницу. | Бірнеше минут күтіп, бетті жаңарт. | Wait a couple of minutes, then reload. |

### §4.6 `/coupon/[token]` (what a normal phone camera opens)

A centred card with the `gift` art, a title, a body and one action. `noindex`, `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`. Data: the tested RPC `coupon_public_info(p_token)` (§5.8). A GET never redeems.

| Viewer | `active` | `redeemed` | `void` | not found |
|---|---|---|---|---|
| anonymous or another student | «Это купон Qadam» + «Погасить его может только волонтёр-координатор у буфета.» (status hidden, no name) | same | same | «Купон не найден…» |
| owner (`is_mine`) | redirect `/me/coupon?c=:slug` | redirect | redirect | — |
| scanner of the campaign | ink «Погасить» (`can_redeem`) → `redeem_coupon(token)` → the same `ScanResult` as the scanner; ghost «Открыть сканер» | the red result at once from `status` and `redeemed_at` (no RPC) | «Купон аннулирован» | «Купон не найден…» |

This is the iPhone camera fallback for coordinators: the Camera app reads QR codes well and opens the page in Safari, where the coordinator is signed in; one tap redeems. Coordinators therefore stay signed in **in Safari** (home-screen apps keep separate storage, stack-facts §7).

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `launch.couponInfo.title` | Это купон Qadam | Бұл — Qadam купоны | This is a Qadam coupon |
| `launch.couponInfo.body` | Погасить его может только волонтёр-координатор у буфета. | Оны тек буфеттегі волонтер-үйлестіруші өтей алады. | Only a volunteer coordinator at the buffet can redeem it. |
| `launch.couponInfo.notFound` | Купон не найден. Открой его в приложении: Qadam → Мой купон. | Купон табылмады. Оны қолданбада аш: Qadam → Менің купоным. | Coupon not found. Open it in the app: Qadam → My coupon. |
| `launch.couponInfo.coordTitle` | Погасить купон? | Купонды өтеу керек пе? | Redeem this coupon? |
| `launch.couponInfo.coordBody` | Ты координатор акции «{title}». | Сен «{title}» акциясының үйлестірушісісің. | You're a coordinator of “{title}”. |
| `launch.couponInfo.redeem` | Погасить | Өтеу | Redeem |
| `launch.couponInfo.openScanner` | Открыть сканер | Сканерді ашу | Open scanner |
| `launch.couponInfo.about` | Qadam — школьная платформа волонтёрства, проектов и исследований. | Qadam — волонтерлік, жобалар мен зерттеулерге арналған мектеп платформасы. | Qadam is a school platform for volunteering, projects and research. |

### §4.7 Scanner `/scan` (L3, ROLE5)

Entry: while a live grant exists, Home's primary ink pill becomes «Открыть сканер» (`home.cta.scanner`, §4.9), Profile has a «Сканер» row, and the PWA manifest has a "Сканер" shortcut. `/scan?c=<slug>` selects the campaign; with one live grant it is selected automatically, with several a picker shows. `/scan` without parameters decides in this order (docs/03 §5.13): a live campaign-scope grant, or `admin` while any campaign is live (test or live mode) → coupon mode, plus a secondary link to P3's attendance picker when the viewer also has attendance targets today; otherwise P3's attendance branch (`/scan?initiative=<id>` or its picker); otherwise the no-grant state below. On desktop: «Сканер работает на телефоне» + a QR that opens `/scan` on the phone.

Layout: `ScannerView` mode `coupon` (docs/02 §5): full-bleed camera on ink, a 260 px viewfinder with white corner brackets; top bar with close, the campaign title, a connection chip («{ms} мс» with a green, amber or red dot), sound toggle and torch (only when the track reports `torch`); bottom panel with «Выдано: {issued} · ты: {mine}», soft «Ввести код вручную» and «Моя смена». Results are full-screen (§4.8).

| Phase | Shows | Key | RU | KK (draft) | EN |
|---|---|---|---|---|---|
| No grant | `lock` art, ink «На главную» | `launch.scan.noGrantTitle` | Сканер только для координаторов | Сканер тек үйлестірушілерге арналған | The scanner is for coordinators only |
| | | `launch.scan.noGrantBody` | Попроси организатора акции выдать тебе статус координатора, затем обнови страницу. | Акция ұйымдастырушысынан үйлестіруші мәртебесін сұра, содан кейін бетті жаңарт. | Ask the organiser to make you a coordinator, then reload this page. |
| Pick campaign | `ListRow` per campaign | `launch.scan.pick` | Выбери акцию | Акцияны таңда | Choose an action |
| Before permission | `phone` art, ink «Разрешить», ghost «Ввести код вручную» | `launch.scan.camTitle` | Разреши доступ к камере | Камераға рұқсат бер | Allow camera access |
| | | `launch.scan.camBody` | Камера нужна только для считывания QR-купонов. Видео не сохраняется и никуда не отправляется. | Камера тек QR-купондарды оқу үшін керек. Бейне сақталмайды және ешқайда жіберілмейді. | The camera only reads QR coupons. Nothing is recorded or sent. |
| | | `launch.scan.camAllow` | Разрешить | Рұқсат беру | Allow |
| | | `launch.scan.camIosTip` | На iPhone сканируй в Safari. Чтобы не спрашивал каждый раз: aA → Настройки веб-сайта → Камера → Разрешить. | iPhone-да Safari-де сканерле. Әр жолы сұрамауы үшін: aA → Веб-сайт параметрлері → Камера → Рұқсат ету. | On iPhone, scan in Safari. To stop repeat prompts: aA → Website Settings → Camera → Allow. |
| Permission denied | steps, «Попробовать снова», «Ввести код вручную» | `launch.scan.deniedTitle` | Нет доступа к камере | Камераға рұқсат жоқ | No camera access |
| | | `launch.scan.deniedIos` | iPhone: aA в адресной строке → Настройки веб-сайта → Камера → Разрешить. Потом нажми «Попробовать снова». | iPhone: мекенжай жолындағы aA → Веб-сайт параметрлері → Камера → Рұқсат ету. Содан кейін «Қайталап көру» батырмасын бас. | iPhone: aA in the address bar → Website Settings → Camera → Allow. Then tap “Try again”. |
| | | `launch.scan.deniedAndroid` | Android: значок слева от адреса → Разрешения → Камера → Разрешить. | Android: мекенжайдың сол жағындағы белгі → Рұқсаттар → Камера → Рұқсат ету. | Android: icon left of the address → Permissions → Camera → Allow. |
| | | `launch.scan.retry` | Попробовать снова | Қайталап көру | Try again |
| | | `launch.scan.manual` | Ввести код вручную | Кодты қолмен енгізу | Enter code manually |
| Camera busy | — | `launch.scan.camBusy` | Камера занята другим приложением. Закрой его и попробуй снова. | Камераны басқа қолданба пайдаланып тұр. Оны жауып, қайталап көр. | Another app is using the camera. Close it and try again. |
| No camera | manual entry only | `launch.scan.noCamera` | Камера не найдена. Введи код вручную. | Камера табылмады. Кодты қолмен енгіз. | No camera found. Enter the code manually. |
| Scanning | hint under the viewfinder | `launch.scan.hint` | Наведи камеру на QR купона | Камераны купонның QR-ына бағытта | Point the camera at the coupon's QR |
| | | `launch.scan.counters` | Выдано: {issued} · ты: {mine} | Берілді: {issued} · сен: {mine} | Issued: {issued} · you: {mine} |
| | | `launch.scan.torch` | Фонарик | Шам | Torch |
| | | `launch.scan.sound` | Звук | Дыбыс | Sound |
| | | `launch.scan.latency` | {ms} мс | {ms} мс | {ms} ms |
| Checking (after 300 ms) | `Spinner` overlay | `launch.scan.checking` | Проверяем… | Тексеріліп жатыр… | Checking… |
| Slow (after 4 s) | same overlay | `launch.scan.slow` | Сервер отвечает медленно… | Сервер баяу жауап беріп жатыр… | The server is slow… |
| No answer (3 tries) | `Sheet`: ink «Повторить», ghost «Отмена» | `launch.scan.timeoutTitle` | Нет ответа от сервера | Серверден жауап жоқ | No response from the server |
| | | `launch.scan.timeoutBody` | Позицию пока не выдавай. Повтори проверку. | Позицияны әзірге берме. Тексеруді қайтала. | Don't hand out the item yet. Check again. |
| | | `launch.scan.retryCheck` | Повторить | Қайталау | Retry |
| | | `launch.scan.cancel` | Отмена | Болдырмау | Cancel |
| **Offline** | full-screen ink pause | `launch.scan.offlineTitle` | Нет сети — сканер на паузе | Желі жоқ — сканер кідіртілді | No network — scanner paused |
| | | `launch.scan.offlineBody` | Без зелёного экрана позицию не выдавай. Включи мобильный интернет — сканер продолжит сам. | Жасыл экрансыз позицияны берме. Мобильді интернетті қос — сканер өзі жалғасады. | Don't hand out items without a green screen. Turn on mobile data — the scanner resumes by itself. |
| Manual entry | `Sheet` with one field, ink «Проверить» | `launch.scan.manualTitle` | Код с купона | Купондағы код | Coupon code |
| | | `launch.scan.manualHint` | 8 символов под QR-кодом, например 7K2F-9QX3 | QR-кодтың астындағы 8 таңба, мысалы 7K2F-9QX3 | 8 characters under the QR, e.g. 7K2F-9QX3 |
| | | `launch.scan.manualSubmit` | Проверить | Тексеру | Check |
| Desktop | QR to open on a phone | `launch.scan.desktop` | Сканер работает на телефоне | Сканер телефонда жұмыс істейді | The scanner works on a phone |

### §4.8 Result screens (L4, L5): full-bleed, readable at arm's length

`ScanResult` (docs/02 §5): one solid colour, no pattern, no transition; a 120 px white glyph; headline `text-title-xl` (48/52) even on mobile; details in `text-lead`; one white button: «Сканировать дальше» on the two green screens, «Понятно» on every other result, «На главную» on the no-grant case. Announced with `role="alert"`. Vibration where `navigator.vibrate` exists (absent on iOS Safari, UNVERIFIED): 60 ms for success, `[80, 60, 80]` otherwise; one haptic per result. Optional sound, off by default. The holder line appears only on the two green screens.

| Screen | Trigger (§5.9 `screenFor`) | Fill | Glyph | Auto-return |
|---|---|---|---|---|
| **valid** | `redeemed` | success `#0A7A6E` | check-circle | 2.5 s (a ring on the button counts down; a tap skips) |
| **given by you** | `already_used` + `redeemed_by_me` + `seconds_since_redeemed < 60` | success `#0A7A6E` | check-circle | waits for a tap |
| **used** | `already_used` otherwise | danger `#CC1F45` | x-circle | waits for a tap |
| unknown | `invalid` + `unknown_code`; or a non-coupon QR rejected on the phone | danger | qr-off | waits |
| sign-up QR | the `/go/…` QR rejected on the phone | danger | qr-off | waits |
| void | `invalid` + `void` | danger | x-circle | waits |
| closed | `campaign_closed` | warning `#A35200` | clock | waits |
| no access | `not_authorized` | warning `#A35200` | lock | waits |
| slow down | RPC error `rate_limited` | warning `#A35200` | clock | waits |
| test ribbon | `is_test` on any result | `StatusPill` warning «ТЕСТ» at the top | — | — |

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `launch.result.validTitle` | **Купон действителен — выдать позицию** (L4 wording, kept exactly) | Купон жарамды — позицияны бер | Coupon valid — hand out the item |
| `launch.result.validSub` | {prize} | {prize} | {prize} |
| `launch.result.validMeta` | {time} · {firstName}, {grade} | {time} · {firstName}, {grade} | {time} · {firstName}, {grade} |
| `launch.result.mineTitle` | Уже выдано тобой в {time} | Мұны өзің бердің · {time} | You already handed this out at {time} |
| `launch.result.mineBody` | Позиция по этому купону — одна. Если ещё не выдана — выдай. | Бұл купонға бір ғана позиция. Әлі берілмесе — бер. | One item per coupon. If it isn't handed out yet, hand it out. |
| `launch.result.usedTitle` | **Уже использован** (L5 wording, kept exactly) | Бұрын пайдаланылған | Already used |
| `launch.result.usedMeta` | Погашен в {time} | Өтелген уақыты: {time} | Redeemed at {time} |
| `launch.result.usedBy` | Сканер: {coordinator} | Сканерлеген: {coordinator} | Scanned by {coordinator} |
| `launch.result.usedBody` | Позицию не выдавай. Если это ошибка — позови организатора. | Позицияны берме. Қате болса — ұйымдастырушыны шақыр. | Don't hand out the item. If this looks wrong, call the organiser. |
| `launch.result.unknownTitle` | Код не найден | Код табылмады | Code not found |
| `launch.result.unknownBody` | Это не купон Qadam. Попроси открыть купон: Qadam → Мой купон. | Бұл Qadam купоны емес. Купонды ашуды сұра: Qadam → Менің купоным. | This isn't a Qadam coupon. Ask them to open Qadam → My coupon. |
| `launch.result.registrationQr` | Это QR регистрации, а не купон. | Бұл тіркелу QR-ы, купон емес. | That's the sign-up QR, not a coupon. |
| `launch.result.voidTitle` | Купон аннулирован | Купон жойылды | Coupon cancelled |
| `launch.result.voidBody` | Позицию не выдавай. Отправь к организатору. | Позицияны берме. Ұйымдастырушыға жібер. | Don't hand out the item. Send them to the organiser. |
| `launch.result.closedTitle` | Акция завершена | Акция аяқталды | This action has ended |
| `launch.result.closedEnded` | Купоны принимались до {time}. | Купондарды қабылдау аяқталды ({time}). | Coupons were accepted until {time}. |
| `launch.result.notStartedTitle` | Акция ещё не началась | Акция әлі басталған жоқ | Not started yet |
| `launch.result.notStartedBody` | Приём купонов начнётся в {time}. | Купон қабылдау басталатын уақыт: {time}. | Redemption starts at {time}. |
| `launch.result.stoppedBody` | Организатор остановил акцию. | Ұйымдастырушы акцияны тоқтатты. | The organiser has stopped this action. |
| `launch.result.noAccessTitle` | Нет доступа к сканеру | Сканерге рұқсат жоқ | No scanner access |
| `launch.result.noGrant` | Твой статус координатора не активен для этой акции. Обратись к организатору. | Үйлестіруші мәртебең бұл акцияда белсенді емес. Ұйымдастырушыға жүгін. | Your coordinator status isn't active for this action. Talk to the organiser. |
| `launch.result.wrongCampaign` | Это купон другой акции. | Бұл басқа акцияның купоны. | This coupon belongs to another action. |
| `launch.result.selfRedeem` | Свой купон погасить нельзя — попроси другого волонтёра. | Өз купоныңды өтей алмайсың — басқа волонтерден сұра. | You can't redeem your own coupon — ask another volunteer. |
| `launch.result.slowTitle` | Слишком много проверок | Тексеру тым көп | Too many checks |
| `launch.result.slowBody` | Подожди минуту и продолжай. | Бір минут күтіп, жалғастыр. | Wait a minute, then continue. |
| `launch.result.test` | ТЕСТ | ТЕСТ | TEST |
| `launch.result.next` | Сканировать дальше | Келесісін сканерлеу | Scan next |
| `launch.result.gotIt` | Понятно | Түсінікті | Got it |

### §4.9 «Моя смена» and the Home entry

«Моя смена» opens from the scanner's bottom panel. Data: `campaign_live_stats(campaign_id)` every 10 s while open (coordinator subset, §5.8) plus the session's own results kept in memory.
- `SummaryCard`: the coordinator's redemptions as the big number; `ProgressBar` redeemed / issued; three stats.
- «Команда»: `ListRow` per coordinator with a lilac initial avatar, name and count.
- «Последние сканы»: this session's results (time, result `StatusPill`, holder first name on greens). Nothing is fetched about holders: coordinators have no read access to `coupons`.
- Ink «К сканеру».

| Key | RU | KK (draft) | EN |
|---|---|---|---|
| `launch.shift.title` | Моя смена | Менің ауысымым | My shift |
| `launch.shift.mine` | погашено тобой | сен өтедің | redeemed by you |
| `launch.shift.total` | Всего погашено | Барлығы өтелді | Total redeemed |
| `launch.shift.issued` | Выдано купонов | Берілген купондар | Coupons issued |
| `launch.shift.blocked` | Повторов отклонено | Қабылданбаған қайталаулар | Repeats blocked |
| `launch.shift.team` | Команда | Команда | Team |
| `launch.shift.recent` | Последние сканы | Соңғы сканерлеулер | Recent scans |
| `launch.shift.tagRedeemed` | Погашен | Өтелді | Redeemed |
| `launch.shift.tagMine` | Повтор (твой) | Қайталау (сенікі) | Repeat (yours) |
| `launch.shift.tagRepeat` | Повтор | Қайталау | Repeat |
| `launch.shift.tagUnknown` | Не найден | Табылмады | Not found |
| `launch.shift.tagNoAccess` | Нет доступа | Рұқсат жоқ | No access |
| `launch.shift.back` | К сканеру | Сканерге | Back to scanner |
| `launch.home.coordCard` | Ты координатор акции «{title}» до {time} | Сен «{title}» акциясының үйлестірушісісің. Мерзімі: {time} | You're a coordinator of “{title}” until {time} |

The Home pill's buttons are docs/01 §11.5 `home.cta.scanner` («Открыть сканер») and `home.cta.coupon` («Открыть купон»); there are no `launch.home.scannerCta` / `launch.home.couponCta` keys (an unused key fails `pnpm i18n:check`; P6). `launch.home.coordCard` is the subtitle of the `/scan` campaign-picker rows and of the Profile «Сканер» row.

### §4.10 Admin campaign page `/admin/campaigns/[slug]` (desktop bento on mist)

Access: platform `admin` and the campaign school's `school_admin` (the `school_admin` reaches it from `/teacher/school` → «Кампании»). Admin strings call the launch campaign «кампания» («Кампании» · «Науқандар» · "Campaigns", docs/01 §11.2 `nav.campaigns`), because «акция» means a volunteer initiative; student and coordinator strings keep «акция» (P6). Cards:
- **Статус:** mode `StatusPill`, campaign status, state, buttons «Открыть экран презентации», «Запустить», «Пауза выдачи» / «Возобновить выдачу», «Остановить кампанию» (admin also «Возобновить кампанию»).
- **Настройки** (admin only): the §7.2 fields.
- **Координаторы:** list with name, grade, last scan time and count, «Отозвать»; «Добавить координатора» (student search) calls P2's `grant_coordinator` with scope `campaign` and `expires_at = redeem_ends_at + 2 h`.
- **Проверка перед стартом:** «Создать тестовый купон» shows the probe QR (§5.13).
- **Живая статистика:** the §12.2 metrics, polled every 5 s.
- **Найти купон:** help-desk search (§5.8 `staff_find_coupons`).
- **Опасная зона** (admin only): reset test data, switch to live mode.
- **Экспорт:** «Экспорт CSV» (`/api/export/campaigns/[slug]`, rows from `staff_export_campaign`) and «Скачать статистику (JSON)» (the latest `campaign_live_stats` payload, saved in the browser).

The campaign list `/admin/campaigns` (admin) has «Новая кампания», a `Sheet` with the §7.2 fields that creates the campaign in status `draft`, mode `test`.

| Key | RU («вы») | KK (draft) | EN |
|---|---|---|---|
| `launch.admin.modeTest` | Тестовый режим | Тест режимі | Test mode |
| `launch.admin.modeLive` | Боевой режим | Нақты режим | Live mode |
| `launch.admin.statusDraft` | Черновик | Жоба | Draft |
| `launch.admin.statusLive` | Запущена | Іске қосылды | Running |
| `launch.admin.statusClosed` | Остановлена | Тоқтатылды | Stopped |
| `launch.admin.openScreen` | Открыть экран презентации | Презентация экранын ашу | Open presentation screen |
| `launch.admin.start` | Запустить | Іске қосу | Start |
| `launch.admin.pause` | Пауза выдачи | Купон беруді кідірту | Pause issuing |
| `launch.admin.resume` | Возобновить выдачу | Купон беруді жалғастыру | Resume issuing |
| `launch.admin.stop` | Остановить кампанию | Науқанды тоқтату ⚑ | Stop the campaign |
| `launch.admin.reopen` | Возобновить кампанию | Науқанды қайта бастау ⚑ | Reopen the campaign |
| `launch.admin.addCoord` | Добавить координатора | Үйлестіруші қосу | Add coordinator |
| `launch.admin.coordHint` | Нужно 5 координаторов и 1 запасной. | 5 үйлестіруші және 1 қосалқы керек. | You need 5 coordinators and 1 reserve. |
| `launch.admin.revoke` | Отозвать | Қайтарып алу | Revoke |
| `launch.admin.probe` | Создать тестовый купон | Тест купонын жасау | Create a test coupon |
| `launch.admin.probeBody` | Покажите этот QR каждому координатору: первый скан — зелёный, остальные — красные. | Бұл QR-ды әр үйлестірушіге көрсетіңіз: бірінші сканерлеу — жасыл, қалғандары — қызыл. | Show this QR to each coordinator: the first scan is green, the rest are red. |
| `launch.admin.goLiveTitle` | Перевести в боевой режим? | Нақты режимге ауыстыру керек пе? | Switch to live mode? |
| `launch.admin.goLiveBody` | Удалим тестовые данные: {coupons} купонов и {scans} сканов. Счётчики начнутся с нуля. Это нельзя отменить. | Тест деректерін жоямыз: {coupons} купон және {scans} сканерлеу. Санауыштар нөлден басталады. Мұны болдырмау мүмкін емес. | We'll delete test data: {coupons} coupons and {scans} scans. Counters restart from zero. This can't be undone. |
| `launch.admin.goLiveCta` | Перевести в боевой | Нақты режимге ауыстыру | Switch to live |
| `launch.admin.resetTitle` | Сбросить тестовые данные? | Тест деректерін тазарту керек пе? | Reset test data? |
| `launch.admin.resetBody` | Удалим {coupons} тестовых купонов и {scans} сканов. Аккаунты участников останутся. | {coupons} тест купоны мен {scans} сканерлеу жойылады. Қатысушылардың аккаунттары қалады. | We'll delete {coupons} test coupons and {scans} scans. Participants' accounts stay. |
| `launch.admin.pauseTitle` | Остановить выдачу купонов? | Купон беруді тоқтату керек пе? | Stop issuing coupons? |
| `launch.admin.pauseBody` | Новые купоны выдаваться не будут. Выданные можно погасить до {time}. | Жаңа купондар берілмейді. Берілген купондарды өтеудің соңғы мерзімі: {time}. | No new coupons will be issued. Issued ones can be redeemed until {time}. |
| `launch.admin.stopTitle` | Остановить кампанию? | Науқанды тоқтату керек пе? ⚑ | Stop the campaign? |
| `launch.admin.stopBody` | Сканер перестанет принимать купоны, выдача тоже остановится. Возобновить может только администратор платформы. | Сканер купондарды қабылдамайды, купон беру де тоқтайды. Қайта бастауды тек платформа әкімшісі жасай алады. | The scanner stops accepting coupons and issuing stops too. Only the platform admin can reopen it. |
| `launch.admin.voidTitle` | Аннулировать купон {code}? | {code} купонын жою керек пе? | Cancel coupon {code}? |
| `launch.admin.voidBody` | Владелец увидит «Купон аннулирован». Укажите причину. | Иесі «Купон жойылды» деп көреді. Себебін көрсетіңіз. | The owner will see “Coupon cancelled”. Add a reason. |
| `launch.admin.find` | Найти купон | Купонды табу | Find a coupon |
| `launch.admin.findHint` | Имя, код купона или начало почты | Аты, купон коды немесе поштаның басы | Name, coupon code or the start of the email |
| `launch.admin.export` | Экспорт CSV | CSV экспорттау | Export CSV |
| `launch.admin.exportStats` | Скачать статистику (JSON) | Статистиканы жүктеу (JSON) | Download stats (JSON) |
| `launch.admin.newCampaign` | Новая кампания | Жаңа науқан ⚑ | New campaign |
| `launch.admin.cancel` | Отмена | Болдырмау | Cancel |

---

## §5 Technical contract

This section is the behavioural contract of the launch module. Names follow the **tested SQL** in data-security (research-notes ruling): `campaigns`, `coupons`, `coupon_scans`, `private.coupon_claim_keys`, `private.issue_coupon`, `private.try_issue_signup_coupon`, `issue_launch_coupon`, `redeem_coupon`, `coupon_public_info`, `campaign_live_stats`, `void_coupon`, `grant_coordinator`. Canonical enums `coupon_status` (active | redeemed | void) and `scan_result` (redeemed | already_used | invalid | not_authorized | campaign_closed) are unchanged. Items marked **P6** are additions the P6 migration makes on top of schema v1; docs/03 §6–§8 carries the migration-ready base.

### §5.1 Lifecycle

Campaign status (tested enum `campaign_status`) × mode (P6 enum `campaign_mode`):

| `status` | `mode` | Meaning | `/go` | Scanner |
|---|---|---|---|---|
| `draft` | `test` | being configured | «Акция не найдена» (RLS hides drafts from the public) | «Акция завершена» |
| `live` | `test` | rehearsal: every new row is `is_test`, test badges everywhere | full flow + test ribbon | works, «ТЕСТ» ribbon |
| `live` | `live` | the event | full flow | works |
| `closed` | any | stopped | «Выдача купонов завершена» | «Акция завершена» |

- Status transitions (the tested transition table): `draft → live` (start) and `live → closed` (stop) by the school's `school_admin` or the `admin`; `closed → live` (reopen) by the `admin` only.
- Mode transitions: `test → live` by the `admin` (resets test data in the same transaction); `live → test` is refused while any live coupon exists.
- `issuance_paused` (P6) stops issuing and keeps redeeming.

`deriveCampaignState(campaign, now)` (`src/features/launch/state.ts`, server side, advisory: the RPCs enforce) is evaluated in this order:
1. no row, or `status = 'draft'` → `not_found`
2. `status = 'closed'` → `stopped`
3. `now < registration_starts_at` → `not_started`
4. `now >= registration_ends_at` → `issuing_ended`
5. `issuance_paused` → `paused`
6. `max_coupons` set and `issued_count >= max_coupons` → `out_of_stock`
7. otherwise → `open`

Coupon lifecycle (transitions enforced by the tested trigger `coupons_status_transition`):

```
(none) ──private.issue_coupon──▶ active ──redeem_coupon──▶ redeemed   (terminal)
                                   │  ▲
                      void_coupon  │  │  void_coupon(p_reinstate => true), admin only
                                   ▼  │
                                  void
derived, never stored: active and now() ≥ redeem_ends_at ⇒ «Акция завершена» on the card
```

**Counting rule (P6):** a coupon counts toward `campaigns.issued_count` and `redeemed_count` if and only if `coupons.is_test = (campaigns.mode = 'test')`. In test mode every coupon counts (all rows are test rows); in live mode probe coupons (`is_test`) never count. Every function that issues, redeems, voids or deletes coupons keeps both counters consistent with this rule, and the tested checks `issued_count <= max_coupons` and `redeemed_count between 0 and issued_count` hold at all times.

### §5.2 Tables and columns

`campaigns`:

| Column | Type | Origin | Rule |
|---|---|---|---|
| `id` | uuid pk | tested | |
| `slug` | text unique | tested | `^[a-z0-9-]{2,40}$`; pilot `binom` |
| `school_id` | uuid → `schools` | tested | only students of this school are eligible |
| `title` | text | tested | RU, 3–120 characters; staff and coordinator screens («Буфет · BINOM») |
| `description` | text | tested | admin notes |
| `prize_label` | jsonb `{ru, kk, en}` | tested | «1 позиция: выпечка + сок»; coupon card and green screen |
| `redeem_location` | jsonb `{ru, kk, en}` | **P6** | «Буфет, 1 этаж» |
| `status` | `campaign_status` | tested | §5.1 |
| `mode` | `campaign_mode` | **P6** | `test` (default) or `live` |
| `live_since` | timestamptz | **P6** | set by the switch to live |
| `registration_starts_at`, `registration_ends_at` | timestamptz | tested | issuing window; also the window in which the campaign link proves school membership |
| `redeem_starts_at`, `redeem_ends_at` | timestamptz | tested | redemption window |
| `issuance_paused` | boolean, default false | **P6** | stops issuing, redemption continues |
| `max_coupons` | int > 0 | tested | stock (§7.2); required by the admin form |
| `issued_count`, `redeemed_count` | int | tested | counting rule §5.1 |
| `eligible_roles` | `app_role[]`, default `{student}` | tested | |
| `require_telegram` | boolean, default false | tested | strict L6 mode; off in the pilot (Telegram linking arrives in P7) |
| `initiative_id` | uuid → `initiatives` | **P6** | the coordinators' initiative for volunteer hours (§7.6) |
| `created_by`, `created_at`, `updated_at` | | tested | |

`coupons`:

| Column | Type | Origin | Rule |
|---|---|---|---|
| `id` | uuid pk | tested | |
| `campaign_id` | uuid → `campaigns` (cascade) | tested | |
| `user_id` | uuid → `profiles` (cascade) | tested | `UNIQUE (campaign_id, user_id)`: one coupon per account (L6) |
| `token` | text unique | tested | `^[A-Za-z0-9_-]{22}$`, 128-bit |
| `short_code` | text unique | **P6** | `^[0-9A-HJKMNP-TV-Z]{8}$`, shown `XXXX-XXXX`; unique across campaigns, so the scanner needs no campaign context |
| `status` | `coupon_status` | tested | §5.1 |
| `is_test` | boolean, default false | **P6** | true for every coupon of a test-mode campaign and for probes |
| `issued_at` | timestamptz | tested | |
| `redeemed_at`, `redeemed_by` | timestamptz, uuid | tested | L4: timestamp and volunteer ID; check `(status = 'redeemed') = (redeemed_at is not null)` |
| `voided_at`, `voided_by`, `void_reason` | | tested | check `(status = 'void') = (voided_at is not null)` |
| `time_to_coupon_ms` | int | **P6** | 1,000–1,800,000 |
| `entry_source` | text | **P6** | `screen` / `poster` / `link` / `inapp` |
| `created_at`, `updated_at` | | tested | |

`coupon_scans` (one row per scan attempt, written only by `redeem_coupon`):

| Column | Type | Origin | Rule |
|---|---|---|---|
| `id` | bigint identity | tested | returned to the scanner as `scan_ref` |
| `campaign_id` | uuid | tested | null only for unknown codes that cannot be attributed |
| `coupon_id` | uuid (set null on delete) | tested | |
| `scanned_by` | uuid → `profiles` | tested | volunteer ID |
| `result` | `scan_result` | tested | |
| `token_prefix` | text ≤ 8 | tested | first 6 characters of unknown input only |
| `scanned_at` | timestamptz | tested | |
| `reason` | text | **P6** | `unknown_code`, `void`, `no_grant`, `wrong_campaign`, `self_redeem`, `stopped`, `not_started`, `ended` |
| `input_kind` | text | **P6** | `token` / `short` / `unknown` |
| `self_repeat` | boolean | **P6** | `already_used` by the redeeming coordinator within 60 s; excluded from «Повтор заблокирован» |
| `is_test` | boolean | **P6** | |
| `server_ms` | numeric(8,2) | **P6** | time inside the function |
| `client_latency_ms` | int 0–60,000 | **P6** | decode → colour, via `report_scan_latency` |

No holder data is ever stored in `coupon_scans`.

Other objects:
- `private.coupon_claim_keys` (tested): primary key `(campaign_id, key_hash)`, `coupon_id`, `key_kind` (`email` | `telegram`), `is_test` (**P6**: copied from the coupon, so the reset finds test keys even after the coupon was deleted with its account). Keys are `sha256('email:' ‖ canonical email)` for every email on the account and `sha256('tg:' ‖ telegram id)`. They outlive account deletion on purpose (no delete-and-recreate).
- `private.blocked_email_domains` (**P6**): `domain text primary key`. Starter list: mailinator.com, yopmail.com, 10minutemail.com, temp-mail.org, guerrillamail.com, sharklasers.com, maildrop.cc, dispostable.com, getnada.com, trashmail.com, mail.tm, emailondeck.com, throwawaymail.com, fakeinbox.com, minuteinbox.com, tempail.com, dropmail.me, mailnesia.com, mohmal.com, tempmail.dev.
- `profile_private.signup_campaign_id` (tested): set by `complete_onboarding(…, p_campaign_slug)` on the `/go` path while the campaign is live and inside its registration window (the tested trigger `private.handle_new_user` also sets it for a metadata sign-up, which `/go` does not use). Read by `private.try_issue_signup_coupon` and the `new_accounts` metric.
- `profiles.school_verified_via = 'campaign'` (tested): school membership proven by the campaign link (data-security D-4); reviewed after the event (§7.6).
- `coordinator_grants` (tested, P2): `scope = 'campaign'` with `campaign_id`, `expires_at = redeem_ends_at + 2 h`, `revoked_at`. Created by `grant_coordinator(p_user_id, 'campaign', p_campaign_id, p_expires_at, p_note)`; the target must be a student.

P6 migration (`supabase/migrations/20261219000100_launch_p6.sql`, docs/03 Δ6; create `private.gen_short_code()` from §5.3 first):

```sql
create type public.campaign_mode as enum ('test', 'live');

alter table public.campaigns
  add column mode public.campaign_mode not null default 'test',
  add column live_since timestamptz,
  add column issuance_paused boolean not null default false,
  add column redeem_location jsonb not null default '{}'::jsonb check (jsonb_typeof(redeem_location) = 'object'),
  add column initiative_id uuid references public.initiatives (id) on delete set null;

alter table public.coupons
  add column short_code text,
  add column is_test boolean not null default false,
  add column time_to_coupon_ms integer check (time_to_coupon_ms between 1000 and 1800000),
  add column entry_source text check (entry_source in ('screen', 'poster', 'link', 'inapp'));
update public.coupons set short_code = private.gen_short_code() where short_code is null;   -- seed rows, if any
alter table public.coupons
  alter column short_code set not null,
  add constraint coupons_short_code_format check (short_code ~ '^[0-9A-HJKMNP-TV-Z]{8}$'),
  add constraint coupons_short_code_uq unique (short_code);

alter table public.coupon_scans
  add column reason text,
  add column input_kind text check (input_kind in ('token', 'short', 'unknown')),
  add column self_repeat boolean not null default false,
  add column is_test boolean not null default false,
  add column server_ms numeric(8,2),
  add column client_latency_ms integer check (client_latency_ms between 0 and 60000);

alter table private.coupon_claim_keys
  add column is_test boolean not null default false;   -- the reset removes test keys, also after account deletion

-- Backstop for exactly-once: a coupon can have at most one 'redeemed' scan row.
create unique index coupon_scans_one_redeemed on public.coupon_scans (coupon_id) where result = 'redeemed';
create index coupons_campaign_redeemer_idx on public.coupons (campaign_id, redeemed_by) where status = 'redeemed';

create table private.blocked_email_domains (domain text primary key);
-- insert the starter list above

-- Grants (2026 Data API rule, stack-facts §4.8): add redeem_location and initiative_id to the campaigns
-- insert/update column grants; never grant mode, live_since, issuance_paused or the counters to clients.
```

### §5.3 Tokens, QR payloads and the backup code

| QR | Payload | ECC | Quiet zone | Colours | Size |
|---|---|---|---|---|---|
| Presenter screen | `https://<domain>/go/<slug>` (no query string, so the code stays sparse) | M | 4 modules | ink `#0B0B0F` on white, inside a white tile; never violet modules | tile ≥ 65vh (docs/02 §7); `Q` mode: full height |
| Poster | `https://<domain>/go/<slug>?src=poster` | M | 4 | same | ≥ 12 cm on A4 |
| Coupon | `https://<domain>/coupon/<token>` | M | 4 | same, white card on violet | 240 CSS px (minimum 200) |

- Generation with `qrcode@1.5.4` (stack-facts §8.1): on the server `await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 4, color: { dark: '#0B0B0FFF', light: '#FFFFFFFF' } })` returns an SVG string rendered inline (trusted output). In the browser `toString` also returns SVG (used by the offline coupon). `margin: 4` is the library default.
- A short origin makes every QR sparser and easier to read from the back row: keep `<project>` short (§0.3); a short custom domain is a post-MVP step.
- **Token:** `private.random_token(16)` (tested helper): 16 bytes from pgcrypto's `gen_random_bytes`, base64url without padding = 22 characters = 128 bits.
- **Backup code:** `private.gen_short_code()` (P6): 5 random bytes → 8 Crockford base32 characters, displayed `XXXX-XXXX`.

```sql
create or replace function private.gen_short_code()
returns text language plpgsql volatile set search_path = ''
as $$
declare
  v_alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   -- Crockford base32: no I, L, O, U
  v_bytes bytea := extensions.gen_random_bytes(5);                     -- 40 bits → 8 characters
  v_n bigint := 0;
  v_s text := '';
begin
  for i in 0..4 loop v_n := (v_n << 8) | get_byte(v_bytes, i); end loop;
  for i in 1..8 loop v_s := substr(v_alphabet, (v_n & 31)::int + 1, 1) || v_s; v_n := v_n >> 5; end loop;
  return v_s;
end $$;
```

Guessing:
- Token: with 1,000 live tokens and 10⁹ guesses, P(hit) ≈ 10⁻²⁷. The `/coupon` page is public but cannot be enumerated.
- Backup code: accepted only from callers who may scan that coupon's campaign; typed codes are capped by `private.check_rate_limit('redeem_coupon_short', 30, 60)` (30 per minute per caller). One guess hits one of 300 live codes with P = 300 / 2⁴⁰ ≈ 2.7 × 10⁻¹⁰.
- Tokens never appear in analytics events or in anything we log (docs/01 §12).

Backup code on the card: under the QR, «7K2F-9QX3» in `text-heading tabular-nums`, label «Код». Manual entry field: `autocapitalize="characters"`, `autocomplete="off"`, `spellCheck={false}`, `inputMode="text"`, `maxLength={9}`; the dash is inserted after 4 characters; `O → 0` and `I`/`L → 1` are mapped while typing; `U` is rejected.

Parser, shared by the scanner and the unit tests (the server re-parses on its own):

```ts
// src/features/launch/parse-code.ts
const URL_TOKEN = /\/coupon\/([A-Za-z0-9_-]{22})(?:[/?#]|$)/;
const TOKEN = /^[A-Za-z0-9_-]{22}$/;
const SHORT = /^[0-9A-HJKMNP-TV-Z]{8}$/;
export type ParsedCode = { kind: 'token'; value: string } | { kind: 'short'; value: string };

export function parseCouponCode(raw: string): ParsedCode | null {
  const s = raw.trim().slice(0, 512);
  const m = s.match(URL_TOKEN);
  if (m) return { kind: 'token', value: m[1] };
  if (TOKEN.test(s)) return { kind: 'token', value: s };
  const short = s.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return SHORT.test(short) ? { kind: 'short', value: short } : null;
}
export const isRegistrationQr = (raw: string) => /\/go\/[a-z0-9-]{2,40}(?:[/?#]|$)/.test(raw);
```

| Input | Expected |
|---|---|
| `https://<domain>/coupon/AbCdEfGhIjKlMnOpQrSt_-` | token `AbCdEfGhIjKlMnOpQrSt_-` |
| the same URL + `?utm=x` | token |
| `AbCdEfGhIjKlMnOpQrSt_-` | token |
| `7k2f-9qx3`, ` 7K2F 9QX3 ` | short `7K2F9QX3` |
| `7K2F-9QXO` / `7K2F-9QXI` / `7K2F-9QXL` | short `7K2F9QX0` / `7K2F9QX1` / `7K2F9QX1` |
| `7K2F-9QXU` | `null` (U is not Crockford) |
| `https://<domain>/go/binom` | `null`, and `isRegistrationQr` → «Это QR регистрации, а не купон.» |
| a payment QR such as `https://pay.kaspi.kz/…` | `null` → «Код не найден» |
| `''`, 600 random characters | `null` |

The scanner sends `p_token = parsed.value` (the bare token or the normalised 8-character code). Non-coupon input never reaches the server.

### §5.4 Rotation: decided off

| Threat | Static QR + exactly-once handles it? | Would 30-second rotation add anything? |
|---|---|---|
| Repeat redemption or a screenshot after use (L5) | yes: the second scan is red with the time | no |
| One person, many accounts (L6) | not the QR's job: claim keys, Google first, stock cap (§3.1, FM-15) | no |
| The owner gives a screenshot to a friend before using it | the friend redeems once; the owner later gets red; still one item per account | blocks it, but this is not fraud |
| Someone photographs a coupon over a shoulder and redeems first | possible but unlikely: the holder's first name + grade show on the green screen, and the owner sees «Купон использован» within 4 s | yes |
| Guessing tokens | 128 bits | no |

Rotation would need a live screen with a correct clock or a network connection in a basement canteen, would break offline display, screenshots and the Telegram coupon image (P7), and any typed backup code would bypass it. **Decision: static QR** (research-notes: rotating tokens rejected for the MVP). Upgrade path if coupons ever carry real value (partner discounts, P2.3): payload `…/coupon/<token>.<w>.<mac>` with `w = floor(server_now / 30 s)` and `mac` = the first 10 characters of base64url(HMAC-SHA256(`coupons.secret`, `token.w`)) computed on the device with Web Crypto; the server accepts `w ∈ [w_now − 2, w_now + 1]`; the typed fallback becomes the short code plus a 6-digit TOTP from the same secret.

### §5.5 Issuing: automatic and explicit

| Path | Where it happens | Issues when |
|---|---|---|
| `/go` sign-up (Google) | `/auth/callback` → `completePendingLaunchProfile(supabase, next)` → `complete_onboarding(…, p_campaign_slug)` → `private.try_issue_signup_coupon` at its end | the profile from `qadam_launch` is saved right after the Google exchange |
| «Последний шаг» fallback | `completeLaunchProfile` → the same `complete_onboarding` call | the fallback form is submitted |
| Any signed-in, onboarded account | `issue_launch_coupon(p_campaign_slug)` from `claimNow`, `completeLaunchProfile` or `/me/coupon` | the server action runs |

All three end in `private.issue_coupon(p_user_id, p_campaign_id)`. It locks the campaign row and is idempotent, so any order or repetition yields at most one coupon per account, backed by `UNIQUE (campaign_id, user_id)`. The tested trigger path (`on_auth_user_updated` → `private.try_issue_signup_coupon` when a metadata sign-up confirms its email; test `045-launch-signup-trigger.sql`) stays in the SQL, but `/go` never uses it.

`private.try_issue_signup_coupon` turns every error into a warning: an exception escaping a trigger on `auth.users` would fail sign-in for everyone, and inside `complete_onboarding` a refusal must not undo the onboarding. **Never remove that handler.** The UI therefore always calls `issue_launch_coupon` afterwards: it returns the coupon, or raises the refusal key.

`issue_launch_coupon(p_campaign_slug text) returns table (coupon_id uuid, token text, status coupon_status, redeemed_at timestamptz)`: tested, signature unchanged; rate limit 20 calls per 10 minutes per user. Refusals follow the tested contract (data-security §6.1): `raise exception '<key>'` with an SQLSTATE; the client maps the message key.

| Key | SQLSTATE | Meaning | UI (§4.5) |
|---|---|---|---|
| `not_authenticated` | 42501 | no session | back to the landing |
| `rate_limited` | PT429 | more than 20 calls in 10 minutes (PostgREST mapping PT429 → HTTP 429 is UNVERIFIED: match the message) | «Слишком много попыток» |
| `campaign_not_found` | P0002 | wrong slug | «Акция не найдена» |
| `campaign_closed` | P0001 | not live, paused, or outside the registration window | the `deriveCampaignState` screen (not started, paused, ended, stopped) |
| `not_eligible` | P0001 | not onboarded, role not in `eligible_roles`, or another school | «Купоны — только для учеников {school}» (not onboarded → the profile step instead) |
| `account_not_confirmed` | P0001 | L2 gate | «Подтверди почту» |
| `email_domain_blocked` | P0001 | disposable inbox (**P6**) | «Временные ящики не подходят» |
| `telegram_required` | P0001 | strict mode and no Telegram link | «Привяжи Telegram» |
| `out_of_stock` | P0001 | stock reached | «Купоны закончились» |
| `duplicate_identity` | P0001 | a claim key of this account already holds a coupon | «На эту почту купон уже выдан» |

### §5.6 `private.issue_coupon` (P6 version)

The tested function with the P6 changes marked. `create or replace` keeps its signature and return type.

```sql
create or replace function private.issue_coupon(p_user_id uuid, p_campaign_id uuid)
returns public.coupons language plpgsql security definer set search_path = ''
as $$
declare
  v_c public.campaigns;
  v_p public.profiles;
  v_coupon public.coupons;
  v_email text;
  v_confirmed boolean;
  v_tg bigint;
  v_keys text[];
  v_kinds text[];
  v_try int := 0;
begin
  select * into v_c from public.campaigns where id = p_campaign_id for no key update;   -- serialises stock and dedupe; not «for update», see PROGRESS.md › P6 › G2
  if not found then raise exception 'campaign_not_found' using errcode = 'P0002'; end if;
  select * into v_coupon from public.coupons where campaign_id = p_campaign_id and user_id = p_user_id;
  if found then return v_coupon; end if;                                         -- idempotent

  if v_c.status <> 'live' or v_c.issuance_paused                                  -- P6: issuance_paused
     or (v_c.registration_starts_at is not null and now() < v_c.registration_starts_at)
     or (v_c.registration_ends_at is not null and now() >= v_c.registration_ends_at) then
    raise exception 'campaign_closed' using errcode = 'P0001';
  end if;
  select * into v_p from public.profiles where id = p_user_id;
  if not found or v_p.onboarded_at is null or not (v_p.role = any (v_c.eligible_roles))
     or v_p.school_id is distinct from v_c.school_id then                         -- P6: the campaign's school only
    raise exception 'not_eligible' using errcode = 'P0001';
  end if;
  select u.email,
         (u.email_confirmed_at is not null
          or exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'google'
                     and i.identity_data ->> 'email_verified' = 'true'))
    into v_email, v_confirmed
    from auth.users u where u.id = p_user_id;
  if not coalesce(v_confirmed, false) then raise exception 'account_not_confirmed' using errcode = 'P0001'; end if;
  if exists (select 1 from private.blocked_email_domains d                         -- P6
              where d.domain = split_part(private.canonical_email(v_email), '@', 2)) then
    raise exception 'email_domain_blocked' using errcode = 'P0001';
  end if;
  select tl.telegram_user_id into v_tg from public.telegram_links tl where tl.user_id = p_user_id;
  if v_c.require_telegram and v_tg is null then raise exception 'telegram_required' using errcode = 'P0001'; end if;
  if v_c.max_coupons is not null and v_c.issued_count >= v_c.max_coupons then
    raise exception 'out_of_stock' using errcode = 'P0001';
  end if;

  -- Claim keys (L6): every e-mail on the account (all identities, canonical) + the linked Telegram id.
  select coalesce(array_agg(k.key_hash), '{}'), coalesce(array_agg(k.kind), '{}') into v_keys, v_kinds
  from (
    select distinct 'email'::text as kind, private.sha256_hex('email:' || private.canonical_email(e.addr)) as key_hash
    from (select u.email as addr from auth.users u where u.id = p_user_id
          union select i.identity_data ->> 'email' from auth.identities i where i.user_id = p_user_id) e
    where private.canonical_email(e.addr) is not null
    union
    select 'telegram', private.sha256_hex('tg:' || v_tg::text) where v_tg is not null
  ) k;
  if exists (select 1 from private.coupon_claim_keys ck
              where ck.campaign_id = p_campaign_id and ck.key_hash = any (v_keys)) then
    raise exception 'duplicate_identity' using errcode = 'P0001';
  end if;

  loop                                                                            -- P6: backup code, retried on a collision
    begin
      insert into public.coupons (campaign_id, user_id, token, short_code, is_test)
      values (p_campaign_id, p_user_id, private.random_token(16), private.gen_short_code(), v_c.mode = 'test')
      returning * into v_coupon;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 3 then raise; end if;
    end;
  end loop;
  insert into private.coupon_claim_keys (campaign_id, key_hash, coupon_id, key_kind, is_test)
  select p_campaign_id, k.h, v_coupon.id, k.kind, v_coupon.is_test from unnest(v_keys, v_kinds) as k(h, kind)
  on conflict do nothing;
  update public.campaigns set issued_count = issued_count + 1 where id = p_campaign_id;  -- a claim always counts (§5.1)
  perform private.notify(p_user_id, 'coupon.issued',
    jsonb_build_object('campaign_id', p_campaign_id, 'title', v_c.title), '/me/coupon');
  perform private.audit('coupon.issue', 'coupons', v_coupon.id::text, v_c.school_id,
    jsonb_build_object('is_test', v_coupon.is_test), p_user_id);
  return v_coupon;
end $$;
```

### §5.7 `redeem_coupon` (P6 version) and the exactly-once guarantee

First, who may scan (research-notes ruling; docs/03 R2 and Δ6 item 4): the holder of a live campaign-scope grant, or `admin` for testing. The school's school_admin runs the campaign but does not scan, and teachers do not scan; `grant_coordinator` grants students only. P6 adds `private.can_scan_campaign` and rewrites the tested `private.coordinated_campaign_ids()` on top of it, so `coupon_public_info` and `campaign_live_stats` follow the same rule; `campaign_live_stats` keeps its tested separate branch that admits the school's school_admin for counters (§5.8):

```sql
create or replace function private.can_scan_campaign(p_campaign_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((select private.is_admin()), false)                           -- admin, for testing
      or exists (select 1 from public.coordinator_grants g                      -- a live campaign-scope grant
                  where g.user_id = (select auth.uid()) and g.scope = 'campaign' and g.campaign_id = p_campaign_id
                    and g.revoked_at is null and (g.expires_at is null or g.expires_at > now()));
$$;

create or replace function private.coordinated_campaign_ids()   -- tested name; school-scope grants and staff no longer count
returns setof uuid language sql stable security definer set search_path = ''
as $$ select c.id from public.campaigns c where private.can_scan_campaign(c.id) $$;
```

`redeem_coupon(p_token text)` keeps its tested name and parameter. Its result gains columns (research-notes: `redeemed_by_me`; plus grade, reason, scanner name, test flag, scan reference), which changes the return type, so the migration drops and recreates it and then re-applies the grants:

```sql
drop function if exists public.redeem_coupon(text);
create function public.redeem_coupon(p_token text)
returns table (
  result public.scan_result, reason text,
  redeemed_at timestamptz, seconds_since_redeemed integer, redeemed_by_me boolean, redeemed_by_name text,
  holder_first_name text, holder_grade smallint,
  campaign_title text, campaign_id uuid, is_test boolean, scan_ref bigint)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid     uuid := (select auth.uid());
  v_t0      timestamptz := clock_timestamp();
  v_raw     text := left(btrim(coalesce(p_token, '')), 512);
  v_token   text;
  v_short   text;
  v_kind    text := 'unknown';
  v_coupon  public.coupons;
  v_c       public.campaigns;
  v_result  public.scan_result;
  v_reason  text;
  v_mine    boolean := false;
  v_secs    integer;
  v_first   text;
  v_grade   smallint;
  v_by      text;
  v_test    boolean;
  v_ref     bigint;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  perform private.check_rate_limit('redeem_coupon', 120, 60);                     -- tested limit

  -- 1. Parse: https://…/coupon/<token>, a bare 22-character token, or the 8-character backup code.
  v_token := substring(v_raw from '/coupon/([A-Za-z0-9_-]{22})(?:[/?#]|$)');
  if v_token is null and v_raw ~ '^[A-Za-z0-9_-]{22}$' then v_token := v_raw; end if;
  if v_token is not null then
    v_kind := 'token';
    select * into v_coupon from public.coupons c where c.token = v_token for update;     -- 2. row lock: scans queue here
  else
    v_short := translate(upper(regexp_replace(v_raw, '[[:space:]-]', '', 'g')), 'OIL', '011');
    if v_short ~ '^[0-9A-HJKMNP-TV-Z]{8}$' then
      v_kind := 'short';
      perform private.check_rate_limit('redeem_coupon_short', 30, 60);           -- slows guessing of typed codes
      select * into v_coupon from public.coupons c where c.short_code = v_short for update;
    end if;
  end if;

  -- 3. Decide.
  if v_coupon.id is null then
    v_result := 'invalid'; v_reason := 'unknown_code';
    select c.* into v_c from public.campaigns c                                  -- attribute to the caller's live grant
      join public.coordinator_grants g on g.campaign_id = c.id
     where g.user_id = v_uid and g.scope = 'campaign' and g.revoked_at is null
       and (g.expires_at is null or g.expires_at > now()) and c.status = 'live'
     order by g.expires_at desc nulls last
     limit 1;
  else
    select * into v_c from public.campaigns c where c.id = v_coupon.campaign_id;
    if not coalesce(private.can_scan_campaign(v_c.id), false) then
      v_result := 'not_authorized';
      v_reason := case when exists (select 1 from public.coordinator_grants g
                                     where g.user_id = v_uid and g.scope = 'campaign' and g.revoked_at is null
                                       and (g.expires_at is null or g.expires_at > now()))
                       then 'wrong_campaign' else 'no_grant' end;
    elsif v_coupon.user_id = v_uid then
      v_result := 'not_authorized'; v_reason := 'self_redeem';                   -- nobody redeems their own coupon
    elsif v_coupon.status = 'redeemed' then
      v_result := 'already_used';                                                -- L5
    elsif v_coupon.status = 'void' then
      v_result := 'invalid'; v_reason := 'void';
    elsif v_c.status <> 'live' then
      v_result := 'campaign_closed'; v_reason := 'stopped';
    elsif v_c.redeem_starts_at is not null and now() < v_c.redeem_starts_at then
      v_result := 'campaign_closed'; v_reason := 'not_started';
    elsif v_c.redeem_ends_at is not null and now() >= v_c.redeem_ends_at then
      v_result := 'campaign_closed'; v_reason := 'ended';
    else
      -- 4. THE redemption: L4 timestamp + volunteer ID, inside the row lock taken in step 2.
      update public.coupons set status = 'redeemed', redeemed_at = now(), redeemed_by = v_uid
       where id = v_coupon.id
      returning * into v_coupon;
      if v_coupon.is_test = (v_c.mode = 'test') then                             -- counting rule §5.1
        update public.campaigns set redeemed_count = redeemed_count + 1 where id = v_c.id;
      end if;
      v_result := 'redeemed';
    end if;
  end if;

  -- 5. Details. The holder appears only on green screens (redeemed, or my own repeat within 60 s).
  if v_result in ('redeemed', 'already_used') then
    v_secs := floor(extract(epoch from now() - v_coupon.redeemed_at))::int;
    v_mine := coalesce(v_coupon.redeemed_by = v_uid, false);   -- NULL after the redeeming coordinator's account is deleted; self_repeat is not null
    select p.display_name into v_by from public.profiles p where p.id = v_coupon.redeemed_by;
  end if;
  if v_result = 'redeemed' or (v_result = 'already_used' and v_mine and v_secs < 60) then
    select pp.first_name, p.grade into v_first, v_grade
      from public.profiles p left join public.profile_private pp on pp.user_id = p.id
     where p.id = v_coupon.user_id;
  end if;
  v_test := coalesce(v_coupon.is_test, v_c.mode = 'test', false);

  -- 6. Audit row, same transaction: PostgREST answers only after the commit.
  insert into public.coupon_scans (campaign_id, coupon_id, scanned_by, result, reason, input_kind,
                                   self_repeat, is_test, server_ms, token_prefix)
  values (v_c.id, v_coupon.id, v_uid, v_result, v_reason, v_kind,
          v_result = 'already_used' and v_mine and v_secs < 60, v_test,
          round((extract(epoch from clock_timestamp() - v_t0) * 1000)::numeric, 2),
          case when v_coupon.id is null then left(v_raw, 6) end)
  returning id into v_ref;

  return query select
    v_result, v_reason,
    case when v_result in ('redeemed', 'already_used') then v_coupon.redeemed_at end,
    v_secs, v_mine, v_by, v_first, v_grade,
    case when v_result <> 'not_authorized' then v_c.title end,
    case when v_result <> 'not_authorized' then v_c.id end,
    v_test, v_ref;
end $$;

revoke execute on function public.redeem_coupon(text) from public, anon;
grant execute on function public.redeem_coupon(text) to authenticated;
```

Why exactly-once holds (verified by DB-R and LT-1):
1. Every scan locks the coupon row with `SELECT … FOR UPDATE` before deciding. A concurrent scan of the same coupon waits for the lock; under READ COMMITTED it then re-reads the committed row and sees `redeemed` (PostgreSQL manual, "Read Committed Isolation Level"). Only one transaction ever sees `active`.
2. The coupon UPDATE, the counter update and the audit insert run in one transaction (one RPC call). PostgREST answers only after the commit, so **a green screen always means a committed redemption** with timestamp and volunteer ID (L4).
3. The client never shows an optimistic green.
4. Backstops: the tested status-transition trigger rejects every transition except `active → redeemed`; the partial unique index `coupon_scans_one_redeemed` refuses a second `redeemed` row for one coupon; the check `(status = 'redeemed') = (redeemed_at is not null)` holds.
5. Lost response: the scanner retries with the same token. The retry returns `already_used` with `redeemed_by_me = true` and `seconds_since_redeemed < 60`, shown as the green «Уже выдано тобой в {time}» (research-notes ruling), never as a false red.
6. Lock order: redemption and void lock coupon → campaign; issuing locks the campaign and inserts new rows; reset locks the campaign, then deletes coupons. Never reset while anyone scans (FM-31); Postgres aborts one side if a deadlock occurs.

### §5.8 Other RPCs

| RPC | Origin | Callers | Behaviour |
|---|---|---|---|
| `email_domain_allowed(p_email text) → boolean` | P6 | anon, authenticated | false when the domain is in `private.blocked_email_domains`; P6 calls it first in P2's `sendEmailCode` (on `/`, `/login` and `/signup`, which all create accounts: docs/03 §5.4) and in `signUpWithPassword`, before any email is sent (`errors.email_domain_blocked`). `/go` sends no email |
| `coupon_public_info(p_token text) → table (campaign_title, prize_label, status, redeemed_at, is_mine, can_redeem)` | tested | everyone | what `/coupon/[token]` shows; status and time only for the holder or a scanner of that campaign |
| `campaign_live_stats(p_campaign_id uuid) → jsonb` | tested; P6 extends the body (same signature) | scanners of the campaign (coordinators get the subset in §12.2), the school's school_admin (its own tested branch, not a scan right), admin | keys in §12; null for anyone else |
| `report_scan_latency(p_scan_ref bigint, p_ms integer) → void` | P6 | the scanner who owns the row | sets `client_latency_ms` once (0–60,000) |
| `report_time_to_coupon(p_coupon_id uuid, p_ms integer, p_src text) → void` | P6 | the coupon owner | sets `time_to_coupon_ms` (1 s–30 min) and `entry_source` once |
| `void_coupon(p_coupon_id uuid, p_reason text, p_reinstate boolean default false) → coupon_status` | tested; P6 applies the counting rule | school_admin (void), admin (void and reinstate) | `active → void` returns the unit to stock; voiding requires a reason of ≥ 3 characters (`reason_required`; §4.10, US-LCH-09); reinstate takes it back and fails at the cap (`out_of_stock`) |
| `staff_set_campaign_switches(p_campaign_id uuid, p_issuance_paused boolean default null, p_status campaign_status default null) → jsonb` | P6 | the school's school_admin, admin | pause or resume issuing; start (`draft → live`), stop (`live → closed`); reopen (`closed → live`) by admin only; audited |
| `staff_issue_probe_coupon(p_campaign_id uuid) → table (coupon_id uuid, token text, short_code text)` | P6 | the school's school_admin, admin | §5.13 |
| `staff_find_coupons(p_campaign_id uuid, p_query text) → jsonb` | P6 | the school's school_admin, admin | help desk: matches holder first or last name, short code or email prefix (≥ 3 characters); up to 20 rows of first name + surname initial, grade, short code, status, issue and redemption time, redeeming coordinator; never tokens or emails; audited without the query text |
| `staff_export_campaign(p_campaign_id uuid) → table (short_code, status, is_test, issued_at, redeemed_at, coordinator, holder_grade, entry_source, time_to_coupon_ms)` | P6 | the school's school_admin, admin | rows for `/api/export/campaigns/[slug]` (CSV); no holder names, emails or tokens; audited |
| `admin_set_campaign_mode(p_campaign_id uuid, p_mode campaign_mode) → jsonb` | P6 | admin | `test → live` runs the reset in the same transaction and sets `live_since`; `live → test` refused with `live_data_exists` |
| `admin_reset_campaign_test_data(p_campaign_id uuid) → jsonb` | P6 | admin | §5.13 |
| `grant_coordinator(…)`, `revoke_coordinator(p_grant_id)` | tested (P2) | school_admin (campaign scope), admin | ROLE5 status inside a student account |

Every P6 function follows the tested contract (data-security §6.1): `security definer`, `set search_path = ''`, schema-qualified names, `(select auth.uid())` checked first, errors as `raise exception '<key>'`. Wrap every permission test in `coalesce(…, false)`: `not (is_admin() or school_id = staff_school_id())` is NULL for non-staff and does not raise (research-notes gotcha).

### §5.9 Scanner client contract

```ts
// src/features/launch/scan-contract.ts
export type ScanResult = 'redeemed' | 'already_used' | 'invalid' | 'not_authorized' | 'campaign_closed';
export type ScanReason =
  | 'unknown_code' | 'void'                         // with invalid
  | 'no_grant' | 'wrong_campaign' | 'self_redeem'   // with not_authorized
  | 'stopped' | 'not_started' | 'ended';            // with campaign_closed

export interface RedeemRow {                        // supabase.rpc('redeem_coupon', { p_token }) returns RedeemRow[]
  result: ScanResult;
  reason: ScanReason | null;
  redeemed_at: string | null;                       // ISO; rendered in Asia/Almaty
  seconds_since_redeemed: number | null;
  redeemed_by_me: boolean;
  redeemed_by_name: string | null;                  // display name of the redeeming coordinator («Тимур А.»)
  holder_first_name: string | null;                 // green screens only
  holder_grade: number | null;
  campaign_title: string | null;
  campaign_id: string | null;
  is_test: boolean;
  scan_ref: number;                                 // coupon_scans.id for report_scan_latency
}

export type ResultScreen = 'valid' | 'givenByYou' | 'used' | 'unknown' | 'registrationQr' | 'void'
  | 'closed' | 'noAccess' | 'slowDown';

export function screenFor(r: RedeemRow): ResultScreen {
  switch (r.result) {
    case 'redeemed':        return 'valid';
    case 'already_used':    return r.redeemed_by_me && (r.seconds_since_redeemed ?? 999) < 60 ? 'givenByYou' : 'used';
    case 'invalid':         return r.reason === 'void' ? 'void' : 'unknown';
    case 'campaign_closed': return 'closed';
    case 'not_authorized':  return 'noAccess';
  }
}
// An RPC error with message 'rate_limited' → 'slowDown'. Phone-side parse failures → 'unknown' or 'registrationQr'.
```

Client rules, one per line:
1. Camera: `getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })`, `<video playsInline muted autoPlay>`, one `MediaStream` for the whole session, all tracks stopped on unmount, no hash routing on `/scan` (iOS re-prompts, stack-facts §7).
2. Decoder: native `BarcodeDetector` when `getSupportedFormats()` includes `qr_code`; otherwise the `barcode-detector@3.2.6` ponyfill with its WASM (about 959 KB, lazy) self-hosted under `/vendor/zxing/<ZXING_WASM_VERSION>/` by a postinstall script. The service worker caches `/vendor/` cache-first, so opening `/scan` once at T−60 on a good network caches it. iOS Safari runs the ponyfill (flag status UNVERIFIED). Decode every 120 ms (about 8 fps). Component details: docs/03 §17, stack-facts §8.2.
3. Pause decoding while a result, a sheet or manual entry is open.
4. Parse on the phone (`parseCouponCode`). No match → the local `registrationQr` or `unknown` screen, no network call.
5. Ignore the same parsed value for 4 s after it was handled.
6. `navigator.onLine === false` → the full-screen pause «Нет сети — сканер на паузе». No offline queue: a queue would allow double redemption.
7. Call `supabase.rpc('redeem_coupon', { p_token: parsed.value })` from the browser client. Show «Проверяем…» only after 300 ms and «Сервер отвечает медленно…» after 4 s.
8. Retry: 8 s timeout per try, 3 tries, back-off 0.5 / 1 / 2 s, same token. An expired JWT (the phone was locked) → `supabase.auth.refreshSession()`, then retry. All tries failed → the «Нет ответа от сервера» sheet with «Повторить»: never green, never red.
9. Render `screenFor(row[0])`; one haptic; `role="alert"`. On green, add the result to the in-memory «Последние сканы» list and increment the local `mine` counter.
10. Fire and forget `report_scan_latency(row.scan_ref, ms)` with the decode-to-render time.
11. Screen Wake Lock while `/scan` is visible; re-acquire it on `visibilitychange`. Support on the event phones is checked in §9.5 (UNVERIFIED for iOS home-screen apps).
12. Torch button only when `track.getCapabilities?.().torch === true`; keep its state in React state (iOS 18 `getSettings()` misreports it; iOS torch UNVERIFIED, stack-facts §8.2).
13. On load the page checks for the caller's own live campaign-scope grant (own `coordinator_grants` rows through RLS) or `admin` (docs/03 §5.13) before it starts the camera; a school_admin or teacher without a grant sees «Сканер только для координаторов». Without parameters the docs/03 §5.13 order applies (coupon mode, else P3's attendance branch, else this state; §4.7).
14. Bottom-panel counters: `campaign_live_stats` every 10 s (`issued`, `my_redeemed`).

### §5.10 Coupon card client contract

1. **Server render:** `/me/coupon` reads the caller's coupon for `?c=<slug>` (otherwise the newest coupon of a live campaign) through RLS (owner), with the campaign row and the caller's own first name and grade, and renders `QRCard` with the server SVG.
2. **No coupon yet** and the campaign is `open` or `not_started` → `<ClaimNow/>` (POST, auto-submit; a countdown for `not_started`).
3. **Polling:** `select status, redeemed_at from coupons where id = :id` every 4 s for 3 minutes after opening or after `visibilitychange` to visible, then every 15 s; stop on `redeemed` or `void`; pause while hidden.
4. **active → redeemed:** a 300 ms flip to the used state (instant under reduced motion), `navigator.vibrate(60)` where it exists, stamp «Погашен · {time}».
5. **Ended** is derived: active and `serverNow > redeem_ends_at`, with `serverNow = Date.now() + (serverTimeAtRender − clientTimeAtRender)`. A device clock that is hours off changes nothing.
6. **Offline:** after every successful render, write `localStorage['qadam:coupon:v1:<slug>'] = { token, short_code, prize_label, redeem_location, redeem_ends_at, holder: { first_name, grade }, status, qr_svg, saved_at }`. Offline, or when a fetch fails, render from it with the offline banner. `/offline` shows the saved coupon through a small inline script that injects `qr_svg`, so it works even when the page's JavaScript chunks are not cached. The service worker caches nothing authenticated (decisions.md; research-notes offline exception). Screenshots also work (static QR, LR-7).
7. **Wake Lock** while the card is visible and active.
8. **Timing:** `report_time_to_coupon(coupon_id, Date.now() − t0, src)` once on the first render.
9. **Sign-out** clears the cache (§3.8).

### §5.11 RLS, grants, privacy and retention

| Object | Read | Write |
|---|---|---|
| `campaigns` | anon + authenticated where `status <> 'draft'`; drafts for the admin and the school's school_admin (tested) | INSERT and UPDATE: **platform admin only** (P6 tightens the tested policies, which also allowed school_admin); column grants as tested plus `redeem_location` and `initiative_id`; `mode`, `live_since`, `issuance_paused` and the counters only through RPCs; no DELETE (stop instead) |
| `coupons` | owner or admin (tested: tokens never reach staff screens) | none: RPCs and triggers only |
| `coupon_scans` | own scans, the school's school_admin, admin (tested) | none: `redeem_coupon` only |
| `private.*` | not exposed to the Data API | functions only |
| Functions | `email_domain_allowed` and `coupon_public_info`: anon + authenticated. Everything else: authenticated only (revoke from `public` and `anon`). Re-apply the grants after recreating `redeem_coupon`. | — |

- Every new table or column change ships with explicit grants (2026 Data API rule, stack-facts §4.8).
- Privacy (N6, N9): coordinators see the holder's first name and grade on green screens only; `coupon_scans` stores no holder data; the presenter screen shows counts only; exports carry no names, emails or tokens; `/go` and `/coupon` send `noindex` (meta + `X-Robots-Tag`) and stay crawlable, so crawlers read the `noindex`; `/scan`, `/me/*` and `/admin/*` are disallowed in `robots.txt` (docs/03 §18.6, R16); `/coupon/*` adds `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`.
- Retention (research-notes defaults, flagged for the owner): `coupon_scans` deleted 90 days after `redeem_ends_at`; `private.coupon_claim_keys` deleted 30 days after `redeem_ends_at` (docs/01 §7.13); `audit_log` kept 1 year. `public.run_retention()` runs it daily through `pg_cron` (scheduled in `20261215001400_retention.sql`; the Vercel `retention` task calls it only if `pg_cron` is unavailable, docs/03 §12.7, §20.3); the P6 migration replaces its body with the Δ6 version (90-day `coupon_scans` rule; docs/03 R10, §8.10).

### §5.12 Audit trail

| Event | Where | What is recorded |
|---|---|---|
| Every scan attempt (except calls refused by the rate limit) | `coupon_scans` | scanner (volunteer ID), coupon, result, reason, input kind, self-repeat flag, timings |
| Redemption | `coupons` | `redeemed_at`, `redeemed_by` (L4) |
| Coupon issued | `audit_log` `coupon.issue`; `notifications` `coupon.issued` | actor = the student; test flag |
| Void, reinstate | `audit_log` `coupon.void`, `coupon.reinstate` | reason |
| Probe issued | `audit_log` `coupon.probe` | — |
| Campaign created or edited | `audit_log` `campaign.create`, `campaign.update` (AFTER trigger on `campaigns`) | changed column names |
| Start, pause, resume, stop, reopen | `audit_log` `campaign.switch` | old and new values |
| Mode switch, reset | `audit_log` `campaign.mode_live`, `campaign.reset_test` | deleted row counts |
| Coordinator granted or revoked | `audit_log` `coordinator.grant`, `coordinator.revoke` (P2 RPCs) | scope, expiry |
| Help-desk search, export | `audit_log` `coupon.find`, `campaign.export` | no query text, no rows |

`audit_log` is append-only and written only by `private.audit()` (tested); action names match `^[a-z_]+(\.[a-z_]+)+$`.

### §5.13 Test mode, probe coupon and reset

```mermaid
stateDiagram-v2
  [*] --> test: admin creates the campaign (status draft, mode test)
  test --> test: rehearsal · probes · admin_reset_campaign_test_data
  test --> live: admin_set_campaign_mode('live') — deletes test rows, live_since = now()
  live --> live: probes (is_test, never counted) · pause/resume · raise the cap
  live --> test: refused while any live coupon exists
```

- **Test mode:** every new coupon and scan has `is_test = true`; the presenter screen shows the «Тестовый режим» badge, `/go` the ribbon, the card «Тестовый купон», scanner results «ТЕСТ». Statistics count only rows whose `is_test` matches the mode.
- **Probe coupon** (`staff_issue_probe_coupon`): deletes the caller's previous probe in this campaign (scans first, then the coupon), then inserts a coupon for the caller with `is_test = true`, skipping role, school and claim-key checks. It requires `status = 'live'`. In test mode it counts toward `issued_count` (counting rule) and therefore raises `out_of_stock` at the cap (`campaigns_stock_ck` would refuse the count); in live mode it skips the stock check and never counts. It is redeemable inside the redeem window, so a probe scan also proves the window is open. Staff never hold a live coupon (`eligible_roles = {student}`), so `UNIQUE (campaign_id, user_id)` never collides with a real one. Nobody can redeem their own probe: coordinators scan it.
- **Reset** (`admin_reset_campaign_test_data`): locks the campaign; deletes the test claim keys (`coupon_claim_keys.is_test`, including keys whose coupon went with a deleted account; otherwise rehearsal testers could not claim a live coupon later); deletes test scans and test coupons; recomputes `issued_count` and `redeemed_count` from the rows that count; returns the deleted counts; audited. It keeps accounts and profiles, so rehearsal testers claim a real coupon at the event.
- **Synthetic load-test users** (`load-coord-N@example.com`, `load-holder-NNN@example.com`, `load-claim-NNN@example.com`, created with `auth.admin.createUser({ email_confirm: true })`, §8.1) are removed by `scripts/launch/cleanup-load.ts` (`auth.admin.deleteUser`, cascading to profiles and coupons). Run it on staging; on production only if a load test ran there.

### §5.14 Phase ownership

| Phase | Launch items |
|---|---|
| P1 Foundation | schema v1 with `campaigns`, `coupons`, `coupon_scans`, `private.coupon_claim_keys`, enums, RLS and grants (tested base); semantic colour tokens; `noindex` headers for `/go`, `/coupon`, `/scan`; the `/offline` page shell |
| P2 Auth | Google sign-in (the only student sign-up on `/go`) and the email code and email + password on `/`, `/login` and `/signup` (never on `/go`; owner decision, docs/03 §5.1); Gmail SMTP, templates and raised rate limits (day-1 operations, §7.1); in-app browser detection and sheet (shared auth UI); `/auth/callback` with `completePendingLaunchProfile(supabase, next)` and the launch error branch (§3.6, §3.8); `complete_onboarding` with `p_campaign_slug`; the tested auth triggers; `coordinator_grants` with `grant_coordinator` / `revoke_coordinator` and the staff grant UI; sign-out calls `clearOfflineCaches()` |
| P3 Volunteering | the coordinators' initiative and attendance confirmation → `hours_ledger` rows and `volunteer_hours` certificate rows (§7.6, F2.3, F4.1) |
| **P6 Launch** | the P6 migration (§5.2, §5.6, §5.7, §5.8; with the Δ6 body of `public.run_retention()`); `/go/[slug]` flow with `startLaunchGoogle`, `completeLaunchProfile` and `claimNow`; `/me/coupon` (server SVG, polling, offline, Wake Lock); `/coupon/[token]`; `/scan` with results, manual entry, offline pause and «Моя смена»; `/admin/campaigns`, `/admin/campaigns/[slug]` and `/screen`; probe, reset, mode; live stats; CSV export; DB tests, k6 scripts and assert SQL (§8); posters and cards for the rehearsal (§9); `tests/e2e/launch.spec.ts` (AGENTS.md: a Playwright path per phase) |
| P7 Telegram + hardening | «Получить купон в Telegram» (deep link → link account → the bot sends the QR image and an «Открыть купон» button; `/coupon` command) for L2's Telegram channel; the PDF of the coordinators' `volunteer_hours` certificates (rows from P3, F4.1); the `retention` cron task, used only if `pg_cron` is unavailable (docs/03 §12.7); the hardened re-run of `tests/e2e/launch.spec.ts` with axe; the T−1 day production smoke (§8.6, with the owner's go); the final go/no-go run |

P6 depends only on P1 and P2 (phase map). If the presentation date is at risk, run P6 right after P2; the coordinators' hours then wait for P3.

### §5.15 Alignment notes for docs/03 and deliberate omissions

1. **Names** follow the tested SQL (research-notes): `issue_launch_coupon`, `private.issue_coupon`, `private.try_issue_signup_coupon`, `redeem_coupon(p_token text)`, `coupon_public_info`, `campaign_live_stats(p_campaign_id)`, `void_coupon`. The name `claim_campaign_coupon` is not used.
2. **P6 changes to the tested base:** the columns in §5.2; `private.issue_coupon` (§5.6: backup code, `is_test`, `issuance_paused`, school check, blocked domains); `redeem_coupon` with an extended result (§5.7); `private.can_scan_campaign` and `private.coordinated_campaign_ids` limited to live campaign-scope grants and the admin (docs/03 R2: the school's school_admin and teachers do not scan; `campaign_live_stats` keeps its school_admin branch for counters); campaign INSERT/UPDATE for the admin only; the counting rule in `redeem_coupon`, `void_coupon` and reset; `void_coupon` requires a reason of ≥ 3 characters (the tested body accepts null).
3. **`signup_campaign_id`** stays in `profile_private`, where the tested triggers read it. Research-notes' attribution line names `profiles.signup_campaign_id`; docs/03 R4 keeps `profile_private`, as does this document, because attribution is not school-visible data.
4. **Copy:** the green repeat screen reads «Уже выдано тобой в {time}», following the «ты» rule for student coordinators; research-notes' example used «вами».
5. **Not in the MVP:**
   - Device caps: a cookie cap is trivially bypassed and blocks students who sign in on a friend's phone, which is our lost-phone fallback.
   - Email code on `/go`: removed by owner decision (docs/03 R20); email sign-in stays on `/`, `/login` and `/signup`.
   - Help-desk account creation or confirmation for students: `/go` accounts are Google accounts and arrive confirmed; staff never create, confirm or sign in to a student's account (the `/admin` email confirmation of docs/03 §4.3 is for staff only).
   - Client `scan_id` idempotency: replaced by the `redeemed_by_me` ruling.
   - Rotating QR and Realtime counters: rejected by research-notes.
   - Telegram login: deferred to after sign-up (P7 linking).

---

## §6 Failure modes and mitigations

### §6.1 Table

Owner: **Build** = handled in code (P2/P6/P7); **Ops** = handled by the event crew.

| # | Failure | Prevent | Detect | Respond | Owner |
|---|---|---|---|---|---|
| FM-01 | Camera permission denied | explainer screen before `getUserMedia`; permissions rehearsed on day 7 | `NotAllowedError` | denied screen with iOS and Android steps; «Ввести код вручную»; iPhone Camera → `/coupon/…` → «Погасить» | Build |
| FM-02 | iOS camera quirks: the home-screen app re-prompts, video goes fullscreen without `playsinline`, the stream drops on a hash change, the torch is unreliable | coordinators scan in a Safari tab; `<video playsInline muted autoPlay>`; one stream per session; no hash routing on `/scan`; torch only when the track reports it | device matrix §9.5 | as FM-01; Safari website setting Camera = Allow | Build |
| FM-03 | Glare, low light, a cracked or dim student screen | QR ≥ 240 px, ink on white, 4-module quiet zone; brightness tip on the card; torch on Android; lane lighting checked on day 7 | decoding takes longer than 3 s | «Ввести код вручную» with the 8 characters under the QR | Ops |
| FM-04 | Student phone offline in the queue | the card saves itself on the phone (§5.10); `/offline` shows it; screenshots work | offline banner on the card | nothing: only the scanner needs a network | Build |
| FM-05 | Scanner phone offline | coordinators on mobile data, not school Wi-Fi; connection chip with ms | `navigator.onLine` false, failed calls | full-screen pause, no queue, automatic resume; C6 lends a phone | Build, Ops |
| FM-06 | Supabase slow or down (5xx, timeouts) | Frankfurt region; warm-up at T−30; under 10 ms of database work per scan | 8 s timeout, 5xx | 3 retries, then «Нет ответа от сервера»; down for more than 3 minutes → paper mode (§6.2) | Ops |
| FM-07 | The camera loop decodes the same QR twice | decoding paused on result screens; 4 s phone-side de-duplication | — | ignored; a later re-scan by the same coordinator within 60 s shows the green «Уже выдано тобой» | Build |
| FM-08 | One coupon at two lanes at once (screenshot) | row lock in `redeem_coupon` (§5.7) | LT-1 herd test | exactly one green; the other lane sees red with the time and the scanner's name | Build |
| FM-09 | Response lost after a committed redemption | retry with the same token | timeout after the commit | the retry returns `already_used` + `redeemed_by_me` → green «Уже выдано тобой в {time}» | Build |
| FM-10 | Coordinator not granted, grant expired or revoked | 6 grants on T−3 days expiring at `redeem_ends_at` + 2 h; probe test at T−60 | `/scan` checks the grant; RPC `not_authorized` | «Сканер только для координаторов» or brown «Нет доступа к сканеру»; operator re-grants in about 10 s | Ops |
| FM-11 | Coordinator session expired (phone locked, JWT) | Wake Lock; supabase-js auto-refresh | 401 / JWT expired | `refreshSession()` and retry; if the refresh fails → sign in again, then resume | Build |
| FM-12 | Wrong window, campaign stopped or paused | windows set on T−1 day and checked at go/no-go | `campaign_closed` + reason | brown «Акция завершена» with the time; the admin corrects the window (admin only) | Ops |
| FM-13 | Coupons run out | `max_coupons` = counted units − 5 %; live «Осталось» | `out_of_stock` | «Купоны закончились» with the volunteering link; the admin raises the cap if more units appear | Ops |
| FM-14 | Wrong clock on phones | every decision uses database `now()`; times come from database timestamps; countdowns use the server offset | — | nothing needed | Build |
| FM-15 | One person, many accounts (L6) | Google only on `/go` (one Google account per coupon); Gmail dots and `+tags` collapse into one claim key (accounts from `/signup`); disposable domains blocked; one coupon per account; claim keys outlive account deletion; the stock cap bounds the loss; the holder's first name + grade on green; every extra coupon needs another trip through the queue | after the event: the duplicates query in §7.6 | the coordinator may ask «Как тебя зовут?»; the operator voids obvious duplicates. Accepted residual risk: one student with several Google accounts | Ops |
| FM-16 | Screenshot passed to a friend | exactly-once redemption | — | whoever shows it first gets the item; the second sees red with the time (L5); the owner's card shows «Купон использован» | Build |
| FM-18 | HTTP 429 from Supabase Auth | limits raised (§3.4) and read back at go/no-go | 429 / `over_request_rate_limit` | retry with jitter up to 3 times + «Много желающих — ещё пара секунд…»; operator re-checks the limits | Build, Ops |
| FM-19 | Token refresh burst about an hour after T+0 | token limit 3,000 per 5 min | 429 on refresh | the client retries; the coupon card still renders from the server or the saved copy | Build |
| FM-20 | Google blocked inside an in-app browser | detection replaces the form and the Google button with the open-in-browser sheet (§3.6) | Google's 403 page | sheet: «Открыть в Chrome», the iOS steps, «Скопировать ссылку»; the `googleFailed` notice when the student comes back; C6 at the exit | Build |
| FM-21 | Google audience still "Testing" (100 users at most); consent screen shows `<ref>.supabase.co` | audience In production on day 1; the one-line FAQ under the Google button (`launch.go.googleDomain`) | GO-A03 with a fresh Google account | switch the audience to In production; the presenter explains the domain if asked; Google still failing at T−15 → §10.4 (coupons move to a later break) | Ops |
| FM-22 | Presenter QR unreadable from the back rows | ink on white; QR ≥ 65vh, `Q` mode full height; projector keystone corrected; posters at the doors | back-row test with 3 phones | read the URL aloud; posters; `Q` mode | Ops |
| FM-23 | Students scan with Kaspi or a messenger scanner | the presenter says «обычной камерой»; in-app handling | — | Kaspi's scanner probably rejects non-Kaspi codes (UNVERIFIED); the URL under the QR | Ops |
| FM-24 | No phone, dead battery, lost phone | the coupon belongs to the account | help desk | sign in on a friend's phone → show → sign out; or the operator finds the short code with `staff_find_coupons` and a coordinator types it | Ops |
| FM-25 | A teacher or guest wants a coupon | `eligible_roles = {student}` | `not_eligible` | polite card; teachers use the normal sign-up | Build |
| FM-26 | Volunteer collusion (items without scans, scans without items, own coupon) | per-coordinator counts; tray counts per lane; `self_redeem` blocked | dashboard per coordinator vs trays | reconcile after the event; revoke the grant | Ops |
| FM-27 | The buffet runs out before the coupons do | cap = counted units − 5 % | tray count | «Пауза выдачи», then «Остановить кампанию» after the last item; apologise at the help point | Ops |
| FM-28 | Test mode left on, or test data not reset | GO-A01; «Тестовый режим» badge on the presenter screen | badge visible | `admin_set_campaign_mode('live')` resets in the same transaction | Ops |
| FM-29 | Slow first load, cold start | light `/go`; warm-up at T−30; forms work before hydration | Lighthouse, day-7 timings | mobile-data hint | Build |
| FM-30 | Guessing typed codes | codes accepted only from scanners of that campaign; 30 typed codes per minute per caller | `rate_limited` | slow-down screen; unknown inputs logged with a 6-character prefix | Build |
| FM-31 | Reset or mode switch while people scan | reset and mode are admin-only, behind confirm dialogs, done on T−1 day | — | a reset in live mode deletes only probe rows; a deadlock aborts one side and the scanner retries | Ops |
| FM-32 | Supabase Free project paused after 7 idle days | keep-alive cron (docs/03 §20); check at T−1 day | dashboard | restore the project (minutes) | Ops |
| FM-33 | No backups on Free | `supabase db dump` on T−1 day and after the event | — | restore from the dump | Ops |
| FM-34 | Logs vanish (Supabase keeps 1 day, Vercel runtime logs 1 hour) | export the stats JSON and CSV on the event day; screenshots | — | — | Ops |
| FM-35 | The admin page appears on the projector (personal data) | two-screen rule; the presenter screen shows counts only | — | switch the projector source back; tell the owner | Ops |
| FM-36 | A deploy during the event breaks something | code freeze at T−1 day 18:00 | — | re-promote the frozen deployment in the Vercel dashboard (Instant Rollback on Hobby is UNVERIFIED: practise once on day 7) | Ops |
| FM-37 | Outsiders register through a forwarded `/go` link and become BINOM members via the campaign | the campaign window limits it; `noindex` | after the event: accounts with `school_verified_via = 'campaign'` | the school_admin revokes strangers with the tested `verify_student_membership(user_id, false)` | Ops |
| FM-38 | Email templates cannot be customised on Free (UNVERIFIED) | checked on build day 1 | the editor refuses, or a staff test email arrives without the code | keep the default templates (docs/03 §5.5); staff confirm by link or are confirmed from `/admin`; no student path depends on email | Ops |
| FM-39 | No domain (owner decision), so no Brevo; Gmail SMTP suspended or over its daily cap (UNVERIFIED) | Gmail SMTP only for staff mail (§3.3); `/admin` confirms staff | GO-A04 | students are unaffected (Google only); the admin confirms staff from `/admin`; password resets wait until mail works again | Owner |
| FM-40 | Privacy complaint about minors' data | first name + grade on green screens only; nothing personal on the big screen; no holder data in `coupon_scans`; retention; `noindex` | — | the operator escalates to the school | Ops |
| FM-41 | Link-preview bots fetch `/coupon/<token>` | a GET never redeems | — | nothing needed | Build |
| FM-42 | A student cannot use Google: no Google account, a forgotten password, or a supervised (Family Link) child account that may block sign-in to other sites (UNVERIFIED) | the school's message on T−1 day: bring a charged phone and know your Google password (§7.4) | help desk | C6: sign in to Google in Safari or Chrome («Использовать другой аккаунт»); otherwise explain that coupons are issued until `registration_ends_at` to anyone who signs in later with their own Google account; never an email sign-up, never a staff-made account (§3.5) | Ops |

FM-17 is retired: email codes are not offered on `/go` (owner decision, docs/03 R20).

### §6.2 Paper mode

Used when scanning is down at every lane for more than 3 minutes. The presenter decides; the operator announces «Бумажный режим» in the shift chat.
1. Each coordinator writes on the lane sheet: row number, the 8-character code from the student's card, the first name and the time; then hands over the item.
2. When the system is back, the coordinators type the codes through «Ввести код вручную». Green: fine. Red «Уже использован»: a duplicate, listed for the school to follow up. Brown «Акция завершена»: the admin first extends `redeem_ends_at` by one hour.
3. The lane sheets go to the operator and are part of the reconciliation (§7.6).

Lane sheet (A4, RU): `№ · Код (8 символов) · Имя · Время · Отметка после ввода`.

---

## §7 Admin setup checklist

### §7.1 Prerequisites (build days 1–2, before P2 ships)

- **Supabase** (project owner)
  - [ ] Project in `eu-central-1` (Frankfurt); a second free project as staging (§8.1).
  - [ ] Auth → URL configuration: Site URL = `https://<project>.vercel.app`; redirect allow-list `https://<project>.vercel.app/**`, `https://<project>-*-<team-slug>.vercel.app/**` (previews), `http://localhost:3000/**` (docs/03 §4.4; use `**` so query strings pass, stack-facts §4.5).
  - [ ] Providers → Email on, "Confirm email" on; Google client ID and secret.
  - [ ] SMTP = Gmail (`smtp.gmail.com`, port 587, the dedicated Gmail address, its app password, sender name «Qadam»; §3.3, docs/03 §4.3); email limit 100/h; templates per docs/03 §5.5; a confirmation and a password reset reach a staff test account (GO-A04, FM-38).
  - [ ] Rate limits set and read back (§3.4).
  - [ ] JWT signing keys: asymmetric (stack-facts §4.4; migrate from a legacy HS256 secret if needed).
- **Google Auth Platform**
  - [ ] Web OAuth client with the redirect URI `https://<ref>.supabase.co/auth/v1/callback`.
  - [ ] Audience **In production**; scopes `openid email profile`.
  - [ ] Branding: «Qadam», logo, support email, home, privacy and terms URLs; brand verification submitted (it takes days).
- **Gmail (SMTP sender):** [ ] a dedicated Gmail account (never a personal or school mailbox) with 2-step verification · [ ] app password created and kept in the password manager, never in the repository.
- **Vercel:** [ ] project linked to the personal GitHub repository (Hobby cannot connect organisation repositories) · [ ] production address `https://<project>.vercel.app` with a short `<project>` (no custom domain, §0.3) · [ ] environment variables · [ ] function region `fra1` · [ ] Node 24.x · [ ] `X-Robots-Tag: noindex` on `/go`, `/coupon`, `/scan`, `/me`, `/admin` (§5.11).
- **Buffet call:** [ ] exact item wording (→ `prize_label`), unit count N, who pays, pre-packing on 5 trays, closing time (→ `redeem_ends_at`), about 20 test redemptions during the day-7 rehearsal.

### §7.2 Campaign settings for the pilot

Created by the platform admin from `/admin/campaigns` («Новая кампания»), edited on `/admin/campaigns/binom`.

| Field | Pilot value | Note |
|---|---|---|
| `slug` | `binom` | short keeps the QR sparse |
| `school_id` | BINOM School | |
| `title` | «Запуск Qadam в BINOM» | staff and coordinator screens |
| `prize_label` | RU «1 позиция: выпечка + сок» · KK «1 позиция: тоқаш + шырын» (draft) · EN "1 item: pastry + juice" | the buffet's exact wording |
| `redeem_location` | RU «Буфет, 1 этаж» · KK «Буфет, 1-қабат» (draft) · EN "Buffet, 1st floor" | |
| `registration_starts_at` | event day 08:00 (Asia/Almaty) | early arrivals can claim |
| `registration_ends_at` | T + 3 h | |
| `redeem_starts_at` | event day 08:00 | the T−60 probe needs an open window |
| `redeem_ends_at` | buffet closing, default 15:30 | grants expire 2 h later |
| `max_coupons` | `floor(N × 0.95)` | 25 during the rehearsal; raising is safe, lowering below `issued_count` is refused |
| `eligible_roles` | `{student}` | owner input 4 |
| `require_telegram` | false | Telegram is linked after sign-up (P7) |
| `initiative_id` | «Пилотный запуск Qadam — координаторы буфета» (P3) | coordinators' hours |
| `status` / `mode` | `live` / `test` from the rehearsal; `live` / `live` from T−1 day evening | §5.1 |

### §7.3 T−3 days

- [ ] P6 merged and deployed; DB tests green (§8.2); LT-1 passed 3 of 3 runs on staging; LT-2, LT-3 and LT-4 run (§8).
- [ ] Campaign `binom` created with the rehearsal values (§7.2), started (`draft → live`), mode `test`.
- [ ] Coordinators chosen (5 + 1); each has a student account; 6 campaign grants created with `expires_at` = the event day's `redeem_ends_at` + 2 h (covers rehearsal and event).
- [ ] The coordinators' initiative exists (P3) and the six joined it.
- [ ] Buffet agreement confirmed in writing.
- [ ] Privacy text approved by the school (owner input 6).
- [ ] Staff email works: a staff test account receives the Gmail confirmation and a password reset (GO-A04); otherwise staff are confirmed from `/admin`.
- [ ] Rate limits read back and recorded.
- [ ] Printed: 5 lane posters, at least 2 A4 `/go` posters (`?print=1`), 6 coordinator cards, 2 buffet cards, 5 paper-mode sheets, the presenter cue card (§2.7, §6.2).
- [ ] Rehearsal booked: hall, buffet, 20 testers, observers, time (day 7).
- [ ] Device matrix phones lined up (§9.5).
- [ ] KK strings sent for native review.

### §7.4 T−1 day (rehearsal day, evening)

- [ ] Rehearsal done (§9); P0 bugs fixed and deployed; DB tests and the production smoke (§8.6) re-run.
- [ ] 18:00 code freeze; production deployment ID written down.
- [ ] Event values set: windows, `max_coupons` from the buffet's count.
- [ ] «Перевести в боевой» (`test → live`, deletes test rows).
- [ ] Checked: counters at 0; `/go/binom` shows «Купоны откроются в 08:00»; presenter screen without the test badge.
- [ ] 6 grants active until `redeem_ends_at` + 2 h.
- [ ] `pnpm exec supabase db dump` (the production ref passed explicitly, never via `supabase link`; flags per docs/03 §20.3) saved off the laptop.
- [ ] Supabase project active; the keep-alive ran today.
- [ ] The school's message to students: bring a charged phone and know your Google password (FM-42).
- [ ] Shift message to coordinators: arrive at T−60, phones charged, power banks, mobile data balance, badge or T-shirt.
- [ ] Laptop: system updates paused, sleep off, browser signed in as admin, presenter screen bookmarked, hotspot phone charged.
- [ ] A 30-second screen recording of the whole flow saved on the laptop (demo fallback).

### §7.5 T−1 hour (on site)

- [ ] Projector on the extended display: presenter screen fullscreen there; admin page on the laptop only.
- [ ] Back-row test with 3 phones in default and `Q` mode; decide which mode opens at T+0.
- [ ] Coordinators: signed in, `/scan` open (Safari / Chrome), camera allowed, screen stays on for 2 minutes, battery ≥ 80 %, power bank, mobile data works at the buffet.
- [ ] Probe test: C1 green, C2–C6 red; probe re-issued afterwards.
- [ ] Buffet: trays counted (at least `max_coupons`), posters up, payment stickers away from the lanes.
- [ ] Help desk: C6 knows the ladder (§3.5) and the FM-24 routine.
- [ ] Two items on stage for the demo.
- [ ] Shift chat: all members online.
- [ ] Warm-up at T−30: `/go/binom` on 2 phones.

### §7.6 After the event (T+0 → T+1 day)

- [ ] At `redeem_ends_at`: «Экспорт CSV» and «Скачать статистику (JSON)» on the admin page; presenter-screen screenshot; `supabase db dump`.
- [ ] «Остановить кампанию» after the last break.
- [ ] Reconcile: units handed out per lane (tray start − leftovers) vs redemptions per coordinator; paper-mode sheets entered; differences written down.
- [ ] Duplicates check in the Supabase SQL editor:
  ```sql
  select pp.first_name, pp.last_name, p.grade, count(*) as coupons
  from public.coupons k
  join public.profiles p on p.id = k.user_id
  join public.profile_private pp on pp.user_id = k.user_id
  where k.campaign_id = (select id from public.campaigns where slug = 'binom') and not k.is_test
  group by 1, 2, 3 having count(*) > 1;
  ```
- [ ] Membership review: the school_admin lists accounts with `school_verified_via = 'campaign'` and revokes strangers (FM-37).
- [ ] Coordinators' hours: the curator (school_admin) confirms C1–C6 in the coordinators' initiative → `hours_ledger` rows and a `volunteer_hours` certificate row at confirmation (P3 `confirm_attendance`, docs/03 R9; the PDF from P7) (F2.3, F4.1). Pitch line: the first verified volunteer hours in Qadam were earned at this launch.
- [ ] Grants expire by themselves at `redeem_ends_at` + 2 h; revoke earlier if needed.
- [ ] T+1 day: Supabase → Authentication → Rate Limits back to the defaults, per 5 min: sign-ups and sign-ins 30, verifications 30, token refreshes 150 (docs/03 §4.4); emails stay at 100/h. All users share these limits, because the app renews their sessions from Vercel's servers: if people later read that too many are asking, raise only the token refreshes, in small steps, never the verifications.
- [ ] Report (§12.3) within 2 days.
- [ ] Retention runs by itself (§5.11).

---

## §8 Load test plan and pass criteria

### §8.1 Environments and hygiene

- **Staging** = the second free Supabase project (Free allows 2 active projects) with the same migrations, seed and raised auth limits, and a Vercel preview pointed at it. Every load test runs there first.
- **Production** gets only the smoke run in test mode before the T−1 day switch (§8.6).
- Synthetic users are `@example.com` addresses (`load-coord-N@example.com`, `load-holder-NNN@example.com`, `load-claim-NNN@example.com`) created with the admin API, `auth.admin.createUser({ email, password, email_confirm: true })` (owner decision; docs/03 §6.9, §19.6; API shape UNVERIFIED in stack-facts: check it with Context7). No email is sent. Public sign-up endpoints may reject `example.com` (`email_address_invalid`); the admin API is the only path used. If the admin API also rejects `example.com` on the first seed run, record it in `PROGRESS.md` and ask the owner: there is no domain to fall back to.
- The secret key lives only in local scripts (`scripts/launch/*.ts`, run with `pnpm exec tsx`, docs/03 §2.3), never in the browser or the repository. The seed needs `service_role` grants on `campaigns`, `coupons`, `coordinator_grants`, `profiles` and `profile_private` (2026 Data API rule).
- k6 v2.4.0 (binary; the npm package `k6` is a placeholder; stack-facts §13). Access tokens expire after 1 hour: run k6 within 50 minutes of seeding.
- Clean up with `scripts/launch/cleanup-load.ts` after every run.

### §8.2 Gates before any load test

Unit tests (Vitest):

| Unit | Cases |
|---|---|
| `parseCouponCode`, `isRegistrationQr` | the vectors in §5.3 |
| `screenFor` | every result × reason, `redeemed_by_me` with 59 s and 61 s, the `rate_limited` error |
| `couponViewState(coupon, campaign, serverNow)` | active, redeemed, ended, void, not started; a device clock 2 hours off changes nothing |
| `deriveCampaignState` | all 7 states and their order |
| `inAppStatus(ua)` | Instagram iOS/Android, Facebook, TikTok, Telegram Android WebView (`; wv)`), Safari iOS, Chrome iOS (`CriOS`), Chrome Android, Samsung Internet, Safari-UA SFSafariViewController → expected `blocksGoogle` |
| `chromeIntentUrl` | format, `src=inapp`, encoded fallback URL |
| `formatGrade` | `(9, 'ru')` → «9 класс», `(9, 'kk')` → «9-сынып», `(9, 'en')` → "Grade 9" |
| De-duplication | the same code within 4 s is ignored; another code passes; the same code after 4 s passes |
| `redeemWithRetry` (mocked) | retries with the same token; refreshes on JWT expiry; after 3 failures returns the timeout state, never green or red |
| i18n | every `launch.*` key exists in `ru`, `kk`, `en`; ICU plurals parse |

Database tests (pgTAP via `pnpm db:test` on the local stack; file names per docs/03 §19.3 and Δ6): Δ6 updates `001-schema-security.sql` (the guest allowlist grows with `email_domain_allowed`) and `040-launch-coupons.sql` (the new `redeem_coupon` result columns; a school-scope grant gets `not_authorized`); every DB-C, DB-R and DB-A case below goes into the new file `supabase/tests/041-launch-p6.sql`; `045-launch-signup-trigger.sql` stays as it is.

| ID | Case | Expect |
|---|---|---|
| DB-C01 | `issue_launch_coupon` without a session | `not_authenticated` |
| DB-C02 | unconfirmed email | `account_not_confirmed` |
| DB-C03 | Google identity with `email_verified = true`, `email_confirmed_at` null | coupon issued |
| DB-C04 | not onboarded / teacher / student of another school | `not_eligible` |
| DB-C05 | happy path | coupon with token and short code, `is_test` = (mode = test), `issued_count + 1`, claim keys written, `coupon.issued` notification |
| DB-C06 | second call | the same coupon, `issued_count` unchanged |
| DB-C07 | `a.i.g+x@gmail.com`, then `aig@gmail.com` on another account | `duplicate_identity` |
| DB-C08 | `@mailinator.com` | `email_domain_blocked` |
| DB-C09 | `issued_count = max_coupons` | `out_of_stock` |
| DB-C10 | before the window / after it / paused / closed / draft | `campaign_closed` (all five) |
| DB-C11 | 21st call within 10 minutes | `rate_limited` |
| DB-C12 | `require_telegram` without a link | `telegram_required` |
| DB-C13 | regression: the tested metadata sign-up path (test 045) after the P6 migration | still issues the coupon on confirmation; `/go` does not use this path |
| DB-C14 | `complete_onboarding(…, p_campaign_slug, p_school_id)` for a confirmed Google user inside the registration window | onboarded with `school_verified_via = 'campaign'` and `signup_campaign_id`; coupon issued inside the call |
| DB-C15 | `complete_onboarding(…, p_campaign_slug)` while the campaign is out of stock | onboarding succeeds, no coupon, a warning is logged; then `issue_launch_coupon` raises `out_of_stock` |
| DB-C16 | the same call before `registration_starts_at`; then the window opens | onboarded through `p_school_id` (no campaign attribution), no coupon; `issue_launch_coupon` then issues one |
| DB-R01 | coordinator scans an active coupon | `redeemed`, `redeemed_by` = coordinator, one scan row, holder first name + grade returned |
| DB-R02 | another coordinator scans it | `already_used`, `redeemed_by_me = false`, holder null, scanner name returned |
| DB-R03 | the same coordinator within 60 s | `already_used`, `redeemed_by_me = true`, `seconds_since_redeemed < 60`, holder returned, `self_repeat = true` |
| DB-R04 | student without a grant | `not_authorized` / `no_grant`; coupon still active; no campaign data returned |
| DB-R05 | grant revoked or expired | `not_authorized` / `no_grant` |
| DB-R06 | grant for campaign A, coupon of campaign B | `not_authorized` / `wrong_campaign` |
| DB-R07 | school-scope grant only | `not_authorized` (campaign scope required) |
| DB-R08 | unknown well-formed token | `invalid` / `unknown_code`, attributed to the caller's campaign |
| DB-R09 | void coupon | `invalid` / `void` |
| DB-R10 | after `redeem_ends_at` / campaign closed / before `redeem_starts_at` | `campaign_closed` / `ended`, `stopped`, `not_started` |
| DB-R11 | typed code in lower case with a dash and O/I/L | `redeemed` |
| DB-R12 | 31st typed code within a minute | `rate_limited` error |
| DB-R13 | school_admin of the school (and a verified teacher) without a grant; then the same school_admin with a campaign-scope grant row inserted by the fixture (`grant_coordinator` accepts students only) | `not_authorized` / `no_grant`, coupon still active; with the grant → `redeemed` |
| DB-R14 | `anon` calls `redeem_coupon` | permission denied |
| DB-R15 | RLS: coordinator selects `coupons` | 0 rows; the owner sees their own; another student sees none |
| DB-R16 | coordinator scans their own active coupon | `not_authorized` / `self_redeem`; coupon still active |
| DB-R17 | optional: two sessions scan one coupon concurrently (needs `dblink` on the local stack, UNVERIFIED); LT-1 is the authoritative concurrency test | exactly one `redeemed` |
| DB-A01 | reset (`admin_reset_campaign_test_data`) | test mode: every coupon, its scans and claim keys deleted, counters 0. Live mode: only `is_test` coupons (probes) and their scans deleted, live coupons and counters kept. After `admin_set_campaign_mode(…, 'live')` (which runs the reset), a rehearsal tester's new claim has `is_test = false`. A rehearsal tester whose account was deleted (coupon gone, claim key left with `coupon_id` null) has no claim key left after the reset and, signing up again with the same email, gets one live coupon |
| DB-A02 | mode switch | `test → live` resets and sets `live_since`; `live → test` refused with `live_data_exists` |
| DB-A03 | probe | not counted in live mode, counted in test mode; re-issue deletes the previous probe and its scans |
| DB-A04 | school_admin edits `max_coupons`, `mode` or `issued_count` directly | denied (policy, column grants) |
| DB-A05 | `staff_set_campaign_switches` | school_admin may start, pause, resume, stop; reopen only by admin |
| DB-A06 | `void_coupon` | returns stock for a counted coupon, not for a probe in live mode; reinstate fails at the cap |
| DB-A07 | `campaign_live_stats` | coordinator gets the subset; the school's school_admin gets the full payload without any scan right; another student gets null |

### §8.3 LT-1: exactly-once redemption burst (P0)

Seed (`scripts/launch/seed-load.ts` on staging):
1. Campaign `load-<base36 time>`: status `live`, mode `test`, registration and redeem windows from now − 1 h to now + 2 h, `max_coupons = 1000`.
2. Five scanner users `load-coord-1@example.com` … `load-coord-5@example.com` (`auth.admin.createUser({ email, password, email_confirm: true })`; profiles updated to onboarded BINOM students) with campaign grants. Sign each in with the password through a publishable-key client to get its access token.
3. 300 holder users `load-holder-001@example.com` … `load-holder-300@example.com`, created the same way. Insert 300 coupons directly with `token = randomBytes(16).toString('base64url')`, a Crockford `short_code` from 5 random bytes, `is_test = true`; set `issued_count = 300`.
4. Items (460): 20 **herd** tokens scanned by all 5 scanners (100 items); 280 **pool** tokens once each; 50 **duplicates** of 50 pool tokens by a scanner different from the original's; 30 **retries** of 30 other pool tokens by the same scanner as the original. About 10 % of pool items use the bare token, about 5 % the typed code, the rest the full URL. Shuffle everything except the herd, which goes first. Write `tests/load/.out/items.json`, `scanners.json` and `meta.json` (campaign id, herd tokens, scanner ids). `tests/load/.out/` is git-ignored: it holds access tokens.

Load (`tests/load/redeem.js`, the full version of the docs/03 §19.6 sketch; `k6 run -e SUPABASE_URL=… -e SUPABASE_PUBLISHABLE_KEY=… tests/load/redeem.js`):

```js
import http from 'k6/http';
import { check } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import { Counter, Trend } from 'k6/metrics';

const items = new SharedArray('items', () => JSON.parse(open('./.out/items.json')));
const scanners = new SharedArray('scanners', () => JSON.parse(open('./.out/scanners.json')));
const redeemed = new Counter('redeemed');
const usedOther = new Counter('used_other');
const usedSelf = new Counter('used_self');
const unexpected = new Counter('unexpected');
const rpcMs = new Trend('rpc_ms', true);

export const options = {
  scenarios: { burst: { executor: 'shared-iterations', vus: 50, iterations: items.length, maxDuration: '3m' } },
  thresholds: {
    redeemed: ['count==300'],     // exactly once per coupon
    used_other: ['count==130'],   // 80 herd + 50 duplicates
    used_self: ['count==30'],     // retries by the redeeming scanner → green «Уже выдано тобой»
    unexpected: ['count==0'],
    rpc_ms: ['p(95)<800'],        // test-machine latency; day 7 measures the real network
  },
};

export default function () {
  const it = items[exec.scenario.iterationInTest];   // UNVERIFIED in stack-facts §13; fallback below
  const res = http.post(`${__ENV.SUPABASE_URL}/rest/v1/rpc/redeem_coupon`, JSON.stringify({ p_token: it.code }), {
    headers: { apikey: __ENV.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${scanners[it.scanner].jwt}`,
               'Content-Type': 'application/json' },
  });
  rpcMs.add(res.timings.duration);
  if (!check(res, { 'HTTP 200': (r) => r.status === 200 })) { unexpected.add(1); return; }
  const row = res.json()[0];
  if (row.result === 'redeemed') redeemed.add(1);
  else if (row.result === 'already_used' && row.redeemed_by_me) usedSelf.add(1);
  else if (row.result === 'already_used') usedOther.add(1);
  else unexpected.add(1);
}
```

Fallback if k6 v2.4 rejects `exec.scenario.iterationInTest`: split the items into 46 files of 10 (`items-<n>.json`), use the `per-vu-iterations` executor with 46 VUs × 10 iterations, pick the file with `exec.vu.idInTest` (verified) and walk it with a module-level counter (module state is per VU).

Assert (`psql "$DB_URL" -v cid=… -v herd='{…}' -v scanners='{…}' -f tests/load/assert.sql`; every row must be `t`):

```sql
select 'A 300 redeemed' as check_name, count(*) = 300 as ok
  from public.coupons where campaign_id = :'cid' and status = 'redeemed'
union all select 'B none active', count(*) = 0 from public.coupons where campaign_id = :'cid' and status = 'active'
union all select 'C 460 scan rows', count(*) = 460 from public.coupon_scans where campaign_id = :'cid'
union all select 'D one redeemed row per coupon, by its redeemer', count(*) = 0 from (
  select k.id from public.coupons k
  left join public.coupon_scans s on s.coupon_id = k.id and s.result = 'redeemed'
  where k.campaign_id = :'cid' group by k.id
  having count(s.id) <> 1 or bool_or(s.scanned_by is distinct from k.redeemed_by)) x
union all select 'E herd: 1 redeemed + 4 already_used each', count(*) = 20 from (
  select k.id from public.coupons k join public.coupon_scans s on s.coupon_id = k.id
  where k.campaign_id = :'cid' and k.token = any (:'herd'::text[]) group by k.id
  having count(*) filter (where s.result = 'redeemed') = 1
     and count(*) filter (where s.result = 'already_used') = 4) y
union all select 'F redeemed only by the 5 scanners', count(*) = 0 from public.coupons
  where campaign_id = :'cid' and status = 'redeemed' and not (redeemed_by = any (:'scanners'::uuid[]))
union all select 'G 30 self repeats', count(*) = 30 from public.coupon_scans where campaign_id = :'cid' and self_repeat
union all select 'H counters', issued_count = 300 and redeemed_count = 300 from public.campaigns where id = :'cid';
```

**Pass:** every k6 threshold green and every SQL row `t`, in 3 of 3 runs with a fresh seed. The per-scanner rate limit (120 per minute) is not reached: each scanner sends about 92 requests.

The literal counts above (300 / 130 / 30 / 460 and the 20-coupon herd) are LT-1's. P6 writes both files verbatim except those counts: `redeem.js` builds its `count==` thresholds from `meta.expect` in `tests/load/.out/meta.json`, and `assert.sql` takes `-v coupons=… -v scans=… -v self=…` and the herd size from `cardinality(:'herd'::text[])`, so the production smoke (§8.6) runs the same files with its own counts (P6 §5.10).

### §8.4 LT-2: claim race at the stock cap (P0)

- Seed: 300 confirmed, onboarded BINOM student users `load-claim-001@example.com` … `load-claim-300@example.com` (admin API, §8.1) with distinct emails; campaign `max_coupons = 250`, status `live`, mode `test`, windows open. Their access tokens come from LT-3.
- k6: 320 calls of `POST /rest/v1/rpc/issue_launch_coupon` with `{ "p_campaign_slug": "<slug>" }`: every user once, plus 20 users twice back to back.
- Expected responses: HTTP 200 (the coupon) or HTTP 400 with the message `out_of_stock`. Threshold: `unexpected count==0` (anything else, including 5xx).
- SQL: exactly 250 coupons; `issued_count = 250`; no user with more than one coupon; 250 coupons have claim keys.

### §8.5 LT-3: auth burst from one IP (P0)

- 300 password sign-ins (`POST <SUPABASE_URL>/auth/v1/token?grant_type=password`, `apikey` header) from one machine at 5 per second for 60 s (`constant-arrival-rate`). One machine = one IP, like the school's NAT.
- Client policy as in §3.4: on 429 wait 1.5–3 s with jitter, at most 3 retries.
- **Pass:** 300 of 300 succeed, no final 429, p95 under 2 s. Save the tokens for LT-2 and LT-4.
- This checks the token limit, which also covers the Google PKCE exchange in `/auth/callback`, the rate-limited auth call of the `/go` path. The sign-in and verification limits are not on the `/go` path; they are checked by reading the configuration (GO-A05).

### §8.6 LT-4 polling soak (P1) and the production smoke (P0)

LT-4 on staging, three scenarios at once for 3 minutes:
- the 250 coupon holders from LT-2 poll `GET /rest/v1/coupons?select=status,redeemed_at&id=eq.<id>` every 4 s (about 62 requests per second);
- one admin token polls `POST /rest/v1/rpc/campaign_live_stats` every 2 s;
- `GET https://<preview>/go/<slug>` at 5 per second.

**Pass:** REST p95 under 500 ms, page p95 under 1,500 ms, no errors. On failure, raise the card intervals (4 s → 8 s, 15 s → 30 s) in `src/features/launch/config.ts` and re-run.

Production smoke (T−1 day, campaign `binom` in test mode, after the rehearsal; P7 runs it with the owner's explicit go): `seed-load.ts smoke --campaign=binom --target=prod --confirm-ref=<prod ref>` (P6 §5.10), then the LT-1 script with 5 synthetic scanners and 30 tokens, a herd of 5. Expect 30 redeemed, 20 `already_used`, counters right. Then `cleanup-load.ts --campaign=binom` (same `--target` / `--confirm-ref` guards) and the reset that comes with the live switch (§7.4).

### §8.7 Pass criteria summary

| Test | Gate | Pass |
|---|---|---|
| Unit and DB tests (§8.2) | P0 | all green in CI |
| LT-1 exactly once | P0 | k6 thresholds + 8 SQL checks, 3 of 3 runs |
| LT-2 claim race | P0 | exactly `max_coupons` coupons, nobody with two, no unexpected responses |
| LT-3 auth burst | P0 | 300 of 300 sign-ins, no final 429, p95 < 2 s |
| LT-4 polling soak | P1 | REST p95 < 500 ms, page p95 < 1.5 s, no errors |
| Production smoke | P0 | 30 redeemed + 20 `already_used`; clean reset |
| Day-7 rehearsal | P0 | the targets in §9.6 |

---

## §9 Field rehearsal script (day 7)

### §9.1 People and kit

- **People:** operator (admin), presenter, C1–C6, testers T1–T20, observer O1 (stopwatch: time to coupon), observer O2 (stopwatch: lane time), one buffet staff member.
- **Kit:** projector and laptop, phone hotspot, 3 phones for the back-row test (iPhone, Samsung, Xiaomi), printed posters and cards, measurement sheet, 25 buffet items (or substitutes agreed with the buffet).
- **System:** campaign `binom` in status `live`, mode `test`, `max_coupons = 25`, windows covering the rehearsal.

### §9.2 Timeline (R = rehearsal start)

| Time | Who | Action | Record |
|---|---|---|---|
| R−90 | Operator | §7.1 console items still green; campaign settings for the rehearsal | ✓ / ✗ |
| R−60 | Operator + O1 | speed test on school Wi-Fi and on each operator's 4G, in the hall and at the buffet; captive portal?; back-row QR test with 3 phones in default and `Q` mode | Mbps, ms, metres |
| R−45 | C1–C6 | sign in, `/scan`, camera, brightness, battery, power bank, screen stays on for 2 minutes, sound | per phone |
| R−40 | Operator + C1–C6 | probe: 1 green + 5 red; re-issue; typed code on C3 | ✓ |
| R−30 | O1 | brief the testers; hand out the tester cards | — |
| R+0 | Presenter | presenter screen live; read the real T+0 line | — |
| R+0–8 | T1–T20 | register following their card; O1 times each | seconds |
| R+8–20 | All | buffet run; O2 times each lane; drills DR-01 to DR-13 | per drill |
| R+20–30 | All | debrief: measurement sheet; bugs as P0 / P1 / P2 | list |

### §9.3 Tester cards

- T1–T6: iPhone Safari, Google (T3 sends a screenshot of the coupon to T4).
- T7–T10: Android Chrome, Google (T8 scans through Google Lens in the Google app).
- T11–T14: Google with an account that is not yet signed in to that browser (two iPhones in Safari, two Android phones in Chrome through «Использовать другой аккаунт»): email, password and the 2-step prompt typed in the browser; time it.
- T15: link forwarded in Telegram. T16: link in an Instagram DM. T17: link in WhatsApp.
- T18: old Android; airplane mode on before the buffet.
- T19: reserve for the out-of-stock and pause drills.
- T20, "the returning student": an onboarded BINOM student account that T20 makes with Google on `/signup` before R−30; opens `/go/binom` signed out → «Уже есть аккаунт? Войти» → `/login?next=/go/binom` → back on `/go` the coupon is fetched automatically.

No tester uses an email code: `/go` is Google only (LR-1).

### §9.4 Drills

| ID | Drill | Expect |
|---|---|---|
| DR-01 | T4 shows T3's screenshot first, then T3 shows the original | T4 green; T3 red with the time and the scanner's name |
| DR-02 | C1 and C2 scan T5 at the same moment | exactly one green, one red |
| DR-03 | C3 holds the camera on T6 for 10 s; after «Сканировать дальше» scans again within 60 s | one result; then green «Уже выдано тобой» |
| DR-04 | C4 scans T7 and turns on airplane mode as soon as «Проверяем…» appears, then turns it off | the retry shows green «Уже выдано тобой» or the first green; never red |
| DR-05 | a payment QR sticker, then the `/go` poster | «Код не найден»; «Это QR регистрации, а не купон.» |
| DR-06 | operator revokes C6; C6 scans; operator re-grants | brown «Нет доступа к сканеру»; then works |
| DR-07 | C5 turns on airplane mode | «Нет сети — сканер на паузе»; resumes by itself |
| DR-08 | T18 shows the saved coupon offline | green |
| DR-09 | typed code with O instead of 0 | green |
| DR-10 | T9's screen at minimum brightness | time it; then the typed-code fallback |
| DR-11 | pause issuing; resume; set the cap to `issued_count`; raise it | T19 sees «Выдача на паузе», then «Купоны закончились», then gets a coupon |
| DR-12 | C1's iPhone Camera app on T10's coupon → `/coupon/…` → «Погасить» | green |
| DR-13 | at the end, set `redeem_ends_at = now()`; scan; restore | brown «Акция завершена» with the time |

### §9.5 Device matrix

| Device | Browser / context | Must pass |
|---|---|---|
| iPhone (iOS 17/18) | Safari | Google (signed in and not signed in), coupon, offline coupon, scanner as coordinator, native camera → `/coupon` → «Погасить», Wake Lock |
| iPhone | home-screen app | coupon display; scanner works but may re-prompt (documented) |
| iPhone | Instagram DM link, Telegram link | in-app sheet (iOS steps, «Скопировать ссылку»); Telegram's SFSafariViewController allows Google |
| Android (Chrome) | Chrome | Google, scanner with torch, Wake Lock, vibration |
| Android (Samsung) | Samsung Internet | Google, coupon |
| Android | Google Lens → Google app browser | record whether Google sign-in works (UNVERIFIED) |
| Android | WhatsApp and Telegram links | `intent://` → Chrome (record per app) |
| Old Android (≤ 9 or 2 GB RAM) | Chrome | coupon render and offline view |
| Laptop + projector | Chrome fullscreen | presenter screen, back-row distance (rule of thumb: about 10 × QR width, UNVERIFIED) |

### §9.6 Measurement sheet

| Metric | Target | Measured |
|---|---|---|
| Time to coupon, Google (median T1–T10) | ≤ 30 s | |
| Time to coupon, Google not yet signed in (median T11–T14) | ≤ 75 s | |
| Time to coupon, in-app link → browser (T15–T17) | ≤ 90 s | |
| Scan → colour p50 / p95 (`campaign_live_stats`) | ≤ 0.6 s / ≤ 1.5 s | |
| Lane time per student (scan + item) | ≤ 10 s | |
| Back-row QR success (3 phones) | 3 / 3 | |
| Drills passed | 13 / 13 | |
| Open P0 bugs | 0 | |

### §9.7 Triage and switch to live

- **P0** blocks GO: fix before the 18:00 freeze and re-run the affected drills.
- **P1:** fix only if it takes under an hour and touches no RPC.
- **P2:** after the event.
- Then §7.4: reset → live, event values, dump.

---

## §10 Go / no-go checklist

NO-GO if any P0 item is unchecked; then follow §10.4.

### §10.1 Part A, technical (T−120, operator)

- [ ] **GO-A01 (P0)** `binom`: status `live`, mode `live`, windows as in §7.2, `max_coupons` = the agreed count, `issuance_paused = false`, `eligible_roles = {student}`, `require_telegram = false`.
- [ ] **GO-A02 (P0)** Presenter screen loads on the projector without the test badge; counters at 0 (or early arrivals).
- [ ] **GO-A03 (P0)** Google sign-in works with a fresh Google account that is on no test list.
- [ ] **GO-A04 (P1)** A staff test account receives the Gmail confirmation or password-reset email (docs/03 §4.3). No student depends on it; if it fails, staff are confirmed from `/admin`.
- [ ] **GO-A05 (P0)** `GET /config/auth` shows the raised limits.
- [ ] **GO-A06 (P0)** Supabase project active; T−1 day dump exists; Vercel production = the frozen deployment.
- [ ] **GO-A07 (P1)** `/go/binom` loads in under 2 s on 4G on two phones.
- [ ] **GO-A08 (P0)** LT-1 green 3 of 3 on staging; rehearsal scan p95 ≤ 1.5 s.
- [ ] **GO-A09 (P0)** 6 campaign grants active until at least `redeem_ends_at` + 2 h.
- [ ] **GO-A10 (P0)** Privacy text approved by the school.
- [ ] **GO-A11 (P1)** KK strings of the launch screens reviewed by a native speaker.

### §10.2 Part B, people and devices (T−60)

- [ ] **GO-B01 (P0)** Probe: C1 green; C2–C6 red with the time and the scanner's name; probe re-issued afterwards.
- [ ] **GO-B02 (P0)** Every coordinator phone: camera allowed, screen stays on for 2 minutes, battery ≥ 80 %, power bank, mobile data works at the buffet.
- [ ] **GO-B03 (P0)** Trays pre-packed and counted; total ≥ `max_coupons`.
- [ ] **GO-B04 (P1)** Lane posters and `/go` posters up.
- [ ] **GO-B05 (P0)** Back-row test: 3 of 3 phones open `/go/binom`; opening mode decided (default or `Q`).
- [ ] **GO-B06 (P0)** Laptop on mains, sleep off, hotspot paired; the admin page is not on the projector.
- [ ] **GO-B07 (P1)** Shift chat: all members online; two stage items ready; the 30 s recording on the laptop.

### §10.3 Part C, final call (T−15, presenter)

- [ ] **GO-C01** Every P0 in Parts A and B is checked → the presenter says GO in the shift chat.

### §10.4 NO-GO playbook

| Failing item | Action within 15 minutes | Otherwise |
|---|---|---|
| Staff email (GO-A04) | check the Gmail app password and the SMTP settings | GO: the admin confirms staff from `/admin`; students are unaffected |
| Google (GO-A03) | check the audience (In production), the client ID and secret, and the redirect URLs | Google is the only sign-up path, so the coupons move: present with the 30 s recording, keep the QR off, and the admin moves the registration and redeem windows to a later break (or another day) once Google works |
| Scanner (GO-A08, GO-B01) | re-grant, re-probe | GO with registration; buffet in paper mode (§6.2) |
| Supabase down | check the status page, wait | present with the 30 s recording; move the campaign windows to a later break or another day (admin) |
| Presenter screen (GO-A02) | reload, re-sign-in | show the printed `/go` poster under the document camera or hold it up; counters on the admin page, never projected |
| Trays short (GO-B03) | lower `max_coupons` to the counted units − 5 % (allowed while `issued_count` is lower) | GO with the smaller cap |

---

## §11 Two-minute demo script for the pitch

### §11.1 Script

| Time | On screen | Presenter says (RU) | Gist (EN) | Stage action |
|---|---|---|---|---|
| 0:00–0:15 | presenter screen fullscreen, `Q` mode | «Проверим Qadam прямо сейчас. Наведите обычную камеру телефона на QR — через 30 секунд у вас будет купон в буфет.» | Let's test Qadam live: point your normal camera at the QR; a buffet coupon in 30 seconds. | — |
| 0:15–0:45 | `Q` off, counters climbing | «Вход — через Google. Один купон на аккаунт: он привязан к аккаунту, а не к телефону. Смотрите: уже 48… 90… это живые данные.» | Sign in with Google; one coupon per account, tied to the account, not the phone; these are live numbers. | — |
| 0:45–1:05 | toast «+1 купон погашен» | «Зелёный экран: позицию можно выдавать. Система записала время и волонтёра.» | Green: hand out the item; time and volunteer recorded. | invite a student who just got a coupon; C1 scans their phone; hand over a stage item |
| 1:05–1:20 | toast «Повтор заблокирован» | «А если показать купон ещё раз или переслать скриншот другу — красный экран с временем погашения.» | Show it again or forward a screenshot: red screen with the redemption time. | C2 scans the same coupon → red |
| 1:20–1:40 | admin stats card on the laptop, glanced at, not projected | «Сейчас: зарегистрировались {n}, выдано {m} купонов, проверка занимает {s} секунды.» | Right now: n sign-ups, m coupons, a check takes s seconds. | operator reads the numbers to the presenter |
| 1:40–2:00 | presenter screen | «Пятеро волонтёров у буфета — первые координаторы Qadam, и эта смена станет их подтверждёнными волонтёрскими часами. Купоны действуют до {time}, буфет — {location}. Спасибо!» | Five volunteers are Qadam's first coordinators; this shift becomes their verified volunteer hours. | — |

The second scan is C2's on purpose: C1 re-scanning within 60 s would see the green «Уже выдано тобой» (LR-8), which is correct but confuses the hall.

### §11.2 Fallbacks

- The laptop loses the network → the operator switches to the phone hotspot (10 s); the QR stays on screen.
- The scan on stage fails → C1 uses «Ввести код вручную».
- Everything fails → play the 30 s recording and keep talking.
- No student volunteers → use the operator's probe coupon. The green screen then carries the «ТЕСТ» ribbon, and probes in live mode do not move the presenter's counters: say so.

---

## §12 Metrics to show live and after the event

### §12.1 Live on the presenter screen

Three big numbers and two toasts, nothing personal (G3, L1):
- **Регистраций**: `new_accounts`.
- **Выдано купонов**: `issued`, with «Осталось: {n}» from `remaining` and a progress bar.
- **Погашено**: `redeemed`.
- Toasts: «+1 купон погашен» from a rise in `redeemed`; «Повтор заблокирован» from a rise in `blocked_repeats`.

### §12.2 `campaign_live_stats` keys

Kept from the tested function: `status`, `issued`, `redeemed`, `max`, `active`, `scans_5m`, `by_result_5m`, `my_redeemed`. Added by P6 (same signature, `returns jsonb`): the keys below plus `mode`, `state`, `server_time`. All counts follow the counting rule (§5.1).

| Metric | Label (RU) | Definition | Key | Presenter | Admin | Coordinator | Target / use |
|---|---|---|---|---|---|---|---|
| New accounts | Регистраций | `profile_private.signup_campaign_id` = this campaign; in live mode only accounts created since `live_since` | `new_accounts` | big | ✓ | — | growth story |
| Coupons issued | Выдано купонов · {n} из {max} | `issued_count` | `issued`, `max` | big + bar | ✓ | ✓ | ≤ cap by constraint |
| Remaining | Осталось | `max − issued` | `remaining` | small | ✓ | — | scarcity cue |
| Redeemed | Погашено | `redeemed_count` | `redeemed` | big | ✓ | ✓ | L4 |
| Redemption rate | Дошли до буфета | redeemed / issued | derived | — | ✓ | — | post-event KPI |
| Repeats blocked | Повторов заблокировано | `already_used` scans with `self_repeat = false` | `blocked_repeats` | toast | ✓ | ✓ | proves L5 live |
| Unknown codes | Неизвестных кодов | `invalid` scans | `unknown_codes` | — | ✓ | — | training signal |
| Scan latency p50 / p95 | Проверка купона | `client_latency_ms` percentiles | `scan_ms_p50`, `scan_ms_p95` | — | ✓ | — | ≤ 0.6 s / ≤ 1.5 s |
| Time to coupon (median) | От QR до купона | `time_to_coupon_ms` median | `time_to_coupon_ms_p50` | — | ✓ | — | ≤ 30–45 s |
| Throughput | Погашений в минуту | redeemed in the last 5 minutes ÷ 5 | `redeemed_last_5m` | — | ✓ | — | 25–35 per minute at peak |
| Sign-in split | Google / почта | first identity provider of coupon holders (`auth.identities`) | `by_provider` | — | ✓ | — | Google ≈ 100 %; the rest are existing accounts that signed in on `/login` |
| Entry source | Откуда пришли | `coupons.entry_source` | `by_source` | — | ✓ | — | screen vs poster vs forwarded link |
| Per coordinator | Команда | redemptions per coordinator (display name + count) | `per_coordinator` | — | ✓ | ✓ | fairness, tray reconciliation |
| Issuing curve | Выдача по минутам | coupons issued per minute, last 30 minutes | `issued_per_minute` | — | sparkline | — | shows the QR moment |
| My redemptions | погашено тобой | the caller's redemptions | `my_redeemed` | — | — | ✓ | «Моя смена» |

Coordinators receive only `issued`, `redeemed`, `my_redeemed`, `blocked_repeats`, `per_coordinator` and `server_time`.

### §12.3 After the event: the one-page report

Sources: the CSV from `staff_export_campaign`, the saved `campaign_live_stats` JSON, aggregates over `coupons` and `coupon_scans`, and the first-party analytics events `coupon_issued` and `coupon_scan` (docs/01 §12).

1. Funnel: accounts → coupons → redeemed; redemption rate.
2. Time to coupon: median and p90, by sign-in provider.
3. Scan latency p50 / p95; peak lane throughput.
4. Provider split and entry-source split.
5. Coordinators: redemptions per coordinator vs units handed out per lane; differences explained.
6. Incidents: the FM-nn rows that occurred and what was done.
7. Privacy: no names in the report; retention dates (§5.11).
8. G3 follow-up at D+7: how many launch accounts opened Qadam again (`activity_days`), joined an initiative or published a work. These are the first numbers for F5.3 "basic statistics" and the G3 success evidence.

### §12.4 Rules for metrics

- First-party only: no third-party trackers for minors; events carry no names, emails, tokens or free text (docs/01 §12).
- The presenter screen never shows a name; coordinators see colleagues' display names only in «Команда».
- Export the stats JSON and the CSV on the event day: Supabase keeps logs for one day and Vercel runtime logs for one hour (FM-34).
