# 00 · Requirements register

Source: «Техническое задание — Школьная платформа волонтёрства, проектов и исследований» (10 Dec 2026), plus the owner's additions in chat (PWA, Fammy design language, new logo, seven phased prompts).

Every requirement has an ID. The blueprint, the design system and all seven prompts cite these IDs, and `docs/05-traceability.md` maps each one to the prompt that delivers it. Russian terms in «quotes» are the spec's own wording and are the source for UI copy.

---

## G · General

| ID | Requirement |
|---|---|
| G1 | Adaptive web portal for phones, tablets and desktops, **mobile-first**. |
| G2 | A Telegram bot accompanies the portal. |
| G3 | Success = daily active use in schools, organic recognition among students and teachers, regular publications of projects and volunteer actions. Instrument these. |
| G4 | Working MVP in **7 days**, budget **0 ₸**: free tiers only. |
| G5 | One school ecosystem: students find volunteer movements and sign up in one click, publish research and projects, assemble hackathon teams; teachers and deputy principals («завучи») review work, organise initiatives and confirm achievements. |
| G6 | Problem statement: Kazakhstan has no single digital platform for school volunteering and no central place for students to publish research and build a **verified portfolio**. |

## U · Owner's additions (chat, 14 Dec 2026)

| ID | Requirement |
|---|---|
| U1 | The product is a **PWA**: installable, app-like shell, works on a phone's home screen. |
| U2 | The visual design follows the owner's **Fammy** Figma file: same colours, type, components, patterns and 3D art style. |
| U3 | Propose a **logo** for the new product, an alternative built from the Fammy system. |
| U4 | Break the build into **seven comprehensive prompts** for a coding agent, phase by phase, each with user stories. |

## ROLE · Roles (spec §2)

| ID | Role | Entry | Capabilities |
|---|---|---|---|
| ROLE1 | Guest «Гость (посетитель)» | No registration: link at the bottom of the start screen | Browse the open showcase of projects, research and general announcements, **without access to students' personal data**. |
| ROLE2 | Student «Ученик» | Login/password or OAuth (Google etc.) | Find and join volunteer movements in one click, publish research and projects, assemble teams, take part in hackathons, personal portfolio and certificates («грамоты»). |
| ROLE3 | Teacher / Deputy principal «Учитель / Завуч» | Separate «Учитель» entry **with verification** | Publish volunteer movements, review and grade projects / research / hackathons, confirm participation, issue school certificates. |
| ROLE4 | Admissions committee «Приёмная комиссия» | Separate entry via the «Комиссия» button | View and filter **verified** student profiles, their research, projects and verified certificates. |
| ROLE5 | Volunteer-coordinator «Волонтёр-координатор» | A **status inside a student account** | QR scanner at events (including the launch buffet campaign) and marking participants. |

## FLOW · User flows (spec §3)

| ID | Flow |
|---|---|
| FLOW1 | **Start screen (Portal)**: minimalist page, catchy headline, role choice («Ученик», «Учитель», «Комиссия»), auth form (login/password, Google OAuth), «Зарегистрироваться» button at the bottom, «Войти как посетитель» link for guest browsing. |
| FLOW2 | **Student**: enter cabinet → tab «Волонтёрство» or «Проекты и ресерчи» → join an action in one click, or upload own research with files → if needed open a team call for a project/hackathon → receive a confirmed certificate in the profile. |
| FLOW3 | **Teacher**: enter → feed of applications and new student works → open files, set grade and comment → publish a new volunteer movement → confirm the participant list, which **automatically issues certificates**. |
| FLOW4 | **Committee**: enter via «Комиссия» → search and filter students by direction, projects and research → view verified portfolio and certificates, **with export**. |

## F · Functional requirements (spec §4)

### 4.1 Auth, profile, portfolio
| ID | Requirement |
|---|---|
| F1.1 | Fast registration: email/password, Google and other popular providers, **with role and school selection**. |
| F1.2 | Student cabinet: **history of volunteer hours**, published projects, research, awards section. |
| F1.3 | Committee profile view with filters by **skills, research topics, confirmed achievements**. |

### 4.2 Volunteer movements
| ID | Requirement |
|---|---|
| F2.1 | Feed of volunteer initiatives **from teachers, the school and students themselves**, filters by **date, format, number of places**. |
| F2.2 | **One-click** sign-up → automatically added to the participant list **and notified**. |
| F2.3 | Organiser marks **actual attendance**, manually or by **scanning a QR code**. |

### 4.3 Projects, research, hackathons, teams
| ID | Requirement |
|---|---|
| F3.1 | Publication builder: title, description, tags/subject, upload of media and documents (PDF, DOCX, PPTX, photos, links). |
| F3.2 | Team module: list the **roles needed** (e.g. designer, developer, analyst) and an «Подать заявку в команду» button. |
| F3.3 | Hackathons: announcements, **team registration**, upload of final materials. |
| F3.4 | Teacher review interface: statuses «На проверке», «Проверено», «Нужна доработка»; grade and feedback. |

### 4.4 Verified certificates and partnerships
| ID | Requirement |
|---|---|
| F4.1 | **Automatic** generation of digital certificates after confirmed participation or a successful project defence. |
| F4.2 | Official school confirmation and **partner seals** on certificates: at launch BINOM school and BI Group; architecture allows adding future partners (FC «Астана», «Барыс Арена»). |
| F4.3 | **Unique ID or QR code** on every certificate so the committee can verify authenticity. |

### 4.5 Search, analytics, notifications, export
| ID | Requirement |
|---|---|
| F5.1 | Global search and filters across all sections: volunteering, research, hackathons, profiles. |
| F5.2 | Notifications about new actions, review status and team applications, **on the site and in the Telegram bot**. |
| F5.3 | Basic statistics: number of participants, projects, volunteer hours. |
| F5.4 | Export of data / portfolio to **PDF or spreadsheet**. |

### 4.6 Telegram bot
| ID | Requirement |
|---|---|
| F6.1 | Link the site account to Telegram. |
| F6.2 | Instant notifications: new volunteer movements, teacher grades, application status. |
| F6.3 | Quick access to **own participant QR code** and to **upcoming events**. |

## L · Launch module: pilot volunteer movement, QR + buffet (spec §5)

| ID | Requirement |
|---|---|
| L1 | During the presentation a **shared QR code on screen** leads to a **simplified registration form**. |
| L2 | Right after registration **and account confirmation**, the user automatically receives a **unique one-time QR coupon** for 1 free item at the school buffet, in the cabinet and/or the Telegram bot. |
| L3 | **5 pre-assigned** student volunteers with the coordinator status open a **built-in web scanner** in their cabinet and scan each coupon. |
| L4 | First scan: the system checks coupon status in the DB, shows a **green screen** «Купон действителен — выдать позицию», and **instantly** sets status «Погашен» with **timestamp and volunteer ID**. |
| L5 | Any repeat scan (or a screenshot passed to a friend) shows a **red screen** «Уже использован» with the redemption time. |
| L6 | Limit: **1 coupon per unique account**, bound to Google / email / Telegram to stop mass duplicates. |

## N · Non-functional (spec §6)

| ID | Requirement |
|---|---|
| N1 | Responsive: phones (priority, mobile-first), tablets, desktops. |
| N2 | Interface language switcher **Русский / Қазақша / English** in the header. |
| N3 | Modern minimalism, clean typography, clear navigation without visual noise, **effortless first entry**. |
| N4 | Files: images JPG, PNG, WebP; documents PDF, DOCX, PPTX, XLSX; links to video and external repositories. |
| N5 | Public data and research may be shown **under a pseudonym or anonymised**, by the user's choice or by review settings. |
| N6 | Students' personal data (email, phone, exact identifiers) **hidden from guests** and **not indexed by search engines**. |
| N7 | Passwords stored securely (hashed). |
| N8 | Access control **at database level (Row Level Security)**. |
| N9 | **Protection of minors' profiles.** |

## S · Recommended stack (spec §7)

| ID | Requirement |
|---|---|
| S1 | Next.js (React) + Tailwind CSS, deployed on Vercel. |
| S2 | Supabase or Firebase: Google OAuth, database, file storage, security rules. *(Decision: Supabase, because N8 asks for RLS.)* |
| S3 | QR generation (`qrcode`) and in-browser scanning with the volunteer's phone camera (`html5-qrcode` suggested). |
| S4 | Telegram Bot API (Node.js or Python), webhooks through Vercel. |
| S5 | Certificates: HTML-to-PDF or `pdf-lib` with seal templates overlaid. |

## D · 7-day plan (spec §8, stage 1)

| ID | Day | Scope |
|---|---|---|
| D1 | 1 | Agree structure with the tutor; mock-ups of key screens (portal, feed, profile, QR coupon); project and database setup. |
| D2 | 2 | Auth (Google OAuth + email), separate entries per role (Student, Teacher, Committee, Guest), tri-lingual skeleton RU/KK/EN. |
| D3 | 3 | Volunteering module (publish, feed, one-click join) + projects and research module (file upload, viewing). |
| D4 | 4 | Teacher cabinet (review and grading) and the admissions-committee view. |
| D5 | 5 | Launch module: one-time QR coupon after registration + web scanner for 5 volunteers with duplicate protection. |
| D6 | 6 | Certificate generator (BINOM / BI Group templates); Telegram bot for basic notifications. |
| D7 | 7 | Load and field testing (dry run with 5 volunteers and the buffet), bug fixing, presentation prep. |

## P2 · Stage 2, after launch (spec §8) — out of MVP scope, but the architecture must not block it

| ID | Item |
|---|---|
| P2.1 | Full team builder and hackathon section **with jury and ratings**. |
| P2.2 | Advanced analytics and report export for school administration and admissions committees. |
| P2.3 | New partners and joint projects (FC «Астана», «Барыс Арена», …). |
| P2.4 | AI assistant that checks the formatting of research papers. |
| P2.5 | Native mobile app if needed (PWA / React Native). |
