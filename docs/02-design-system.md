# 02 · Qadam design system

The visual and interaction system for **Qadam**, carried over from the owner's Fammy Figma file [U2] and adapted to a school platform used by minors [N9]. The seven build prompts cite this file by section number (§). Every rule here is a decision, not a menu of options.

Read with: `docs/00-requirements.md` (requirement IDs), `docs/03-architecture.md` (canonical tables, enums, RPCs, routes, pinned versions), `brand/README.md` (logo kit) and `assets/art/manifest.json` (the 74 PNG files that exist).

**Contents**
§0 About this document · §1 Principles · §2 Tokens · §3 Brand usage in the app · §4 Iconography: the 3D art system · §5 Components · §6 Layout · §7 Screen specs · §8 Content style · §9 Accessibility checklist · §10 Do / Don't

---

## §0 About this document

### §0.1 How to read it
- Names in `code` (components, props, tokens, utilities, files, routes) are canonical. Prompts and code use them verbatim.
- Requirement IDs appear in brackets: [F2.2], [L4], [N6].
- Value tags: **Fammy** = taken verbatim from the Figma file (file key `pAxPxb3CU2ZQv0NK90auWe`). **Derived** = a new value made in the Fammy style for Qadam. **UNVERIFIED** = needs a device test or a docs check; the place that relies on it says so.
- Library facts follow the stack research (pinned versions live in docs/03). Facts that research left UNVERIFIED stay marked UNVERIFIED here. APIs that the stack research did not cover are marked "check in the bundled Next docs" (`node_modules/next/dist/docs/`, created by `--agents-md`).
- Wireframes in §7 show Russian copy. Kazakh and English for every string this file introduces sit in the copy tables under each screen and in §8. **Every Kazakh string needs a native-speaker review before launch** (decisions); ⚑ marks the ones least certain.

### §0.2 Decisions this file adds to decisions.md
| # | Decision | Reason |
|---|---|---|
| 1 | Secondary text uses a new token `muted` #66666E; Fammy `gray` is for placeholders, chevrons and control rings only | `gray` fails AA on mist (4.14) and lilac (3.90) |
| 2 | Violet text on lilac uses `violet-press` #4B42E6 | violet on lilac is 4.44:1 |
| 3 | Semantic set: success #0A7A6E, danger #CC1F45, warning #A35200; info = brand violet. Solid fills only on scan results and field errors; soft tints in status pills | L4, L5, fast status scanning for teachers |
| 4 | Off toggles, radio rings and checkboxes get a 1.5 px `gray` border | WCAG 1.4.11; Fammy's off toggle is 1.09:1 |
| 5 | The 88 px rail replaces the tab bar from 768 px (tablets too) | a bottom bar on a 1024 px tablet wastes space |
| 6 | Light status bar everywhere: manifest `theme_color` #FFFFFF, `background_color` #5B52FF (violet splash); violet heroes start below the status bar | research ruling; white status text on white list screens otherwise |
| 7 | Violet heroes hold one 3D object until the teen and teacher characters exist (§4.11) | no characters fit a school product today |
| 8 | Tab icons are chosen from art that is `safe` on violet (§4.3), so the active violet tile never swallows its icon | measured on-violet classes |
| 9 | 3D art ships as WebP: `scripts/convert-art.mjs` (sharp) converts `assets/art/*.png` into `public/art/<name>.webp` (512 px, quality ≈ 80; docs/03 R15, §3.4); `Art` serves it without Vercel image optimisation and the service worker caches it | orchestrator ruling (smaller files); Hobby includes 5,000 image transformations a month and a paused team waits about 30 days (stack research) |
| 10 | The Reps pattern uses the final brand tile (`brand/pattern/qadam-reps-tile.svg`) at three fixed scales; Fammy's "Bars" pattern is not used | one pattern, built from the new logo unit |
| 11 | `EventCard` is the only card that carries an ink button (one-click join, [F2.2]) | §1.2 |
| 12 | Scan results follow docs/04 §4.8: green = hand over (also «Уже выдано тобой в {time}» within 60 s, which waits for a tap), red = do not hand over (already used, unknown code, void coupon, sign-up QR), amber = ask the organiser (campaign closed, no access or wrong campaign, too many checks). No violet or ink results | §5.7.10, §7.27; research-notes ruling |
| 13 | Line glyphs come from `lucide-react` behind a `Glyph` wrapper (version pinned in P1; not covered by the stack research) | Fammy's 2 px round-cap glyph style |
| 14 | No dark mode in the MVP (`color-scheme: light`) | Fammy has none |

### §0.3 Open items for the owner (design)
1. Who generates the missing 3D art (§4.11: teens, teacher, buffet tray, QR tile, certificate scroll) and by which day. Until then the listed interim objects ship.
2. Accept the accessibility patches of §0.2 #1–#4 and borderless mist fields (§2.4).
3. Google sign-in button in ink (dark) style: compliance with Google's branding guidance is **UNVERIFIED** (§5.2.4).
4. Official BINOM School and BI Group seal files and permission to use them [F4.2] (§3.6).
5. No custom domain in the MVP (owner decision): the presenter QR and `/verify` links use `https://<project>.vercel.app`; a short domain is a post-MVP step (§7.29).
6. Guardian consent: school staff record it (`record_guardian_consent`, §7.34 «Ученики»); the student never ticks it. Whether the school also needs consent for sign-up or for the showcase is its legal question (docs/01 §14); the age threshold is UNVERIFIED.

**Cross-doc gaps** (for the docs/01 and docs/03 owners, not the product owner):
- «Не наш ученик» (§7.34): resolved by docs/03 Δ2 item 7 (`verify_student_membership(p_user_id, false)` sets `membership_declined_at`).
- The defence date (§5.7.16, docs/01 US-TCH-04): resolved by docs/03 Δ5 item 5 (`review_work(…, p_defended_on)`).
- Cover photos: resolved by docs/03 R30 (no initiative or hackathon covers; the `initiative-covers` bucket stays dormant).

---

## §1 Principles

### §1.1 The Split rule
> «Violet holds the picture. White holds the words. Black action.» (Fammy, colour option C, used in every Fammy flow) [U2]

| Surface | Holds | Never holds |
|---|---|---|
| **Violet** `bg-violet` + Reps pattern | one 3D object, a QR tile, a big number, the light logo, white titles | paragraphs, forms, lists, small text on top of pattern marks (§3.5) |
| **White** `bg-white`, with **mist** and **lilac** cards | titles, body copy, forms, lists, tables, data | 3D art larger than 64 px (big art always sits on violet) |
| **Ink** `bg-ink` | the one primary action, selected chips and segments, toasts, the scanner camera frame | decoration |

A screen with a picture puts the violet block on top (mobile) or on the left (desktop Split, §6.5), the words below or beside it on white, and one ink pill as the action. Fammy's tab bar style B is the same rule in miniature: the active tab is a violet tile (§5.3.3).

### §1.2 One black action
1. Every screen state has exactly **one** ink pill (`Button variant="ink"`, size `lg` or `md`): the thing the screen is for. On violet surfaces the primary is the **white** pill.
2. Two bounded exceptions:
   - `EventCard` carries one ink `sm` «Записаться» per card, because one-click join is the feed's job [F2.2].
   - The «Проекты» tab header shows an ink `IconButton` «+» (new work), because publishing is that tab's job [FLOW2].
3. Secondary actions are `soft` (mist, on white) or `white` (on mist cards and on violet). Dismiss and skip are `ghost`.
4. Destructive confirmations stay ink with an explicit verb and an honest consequence line («Удалить работу» · «Это нельзя отменить.»). There are no red buttons.
5. List screens without a creation job have no ink pill; ink appears in their empty state's call to action.

### §1.3 Words on white
1. Type carries the hierarchy (§2.5): one `h1` per screen, sections as `h2`, no decorative colour in text.
2. Body text is `ink`; secondary text is `muted`. `gray` and `faint` are never text that matters.
3. Sentence case, short lines (`max-w-reading`), verbs first, digits for numbers, tabular figures in stats.
4. Cards separate content by fill (white / mist / lilac) or a 1 px `line`, never by shadow.
5. Privacy is visible in the words: display names «Аружан С.», pseudonyms, «Автор скрыт», masked emails «a•••@gmail.com», and honest footnotes such as «Почту и телефон не видят гости и поисковики.» [N5, N6, N9].

### §1.4 Pictures on violet
1. Pictures are the 3D clay art in `public/art/` (WebP converted from `assets/art/*.png`, §4.2). One object per violet block (two support objects allowed on desktop panels, §4.4).
2. Pictures are decorative: `alt=""`. The meaning lives in the words next to them (§4.10).
3. No photos of students anywhere: no photo avatars, no initiative or hackathon cover photos [N9]. Category art is the picture of an action (§4.8, §7.19): `initiatives.cover_path` and `hackathons.cover_path` stay null and nothing uploads to the `initiative-covers` bucket (docs/03 §9.1) in the MVP. Images that students upload stay inside their work (an image the author marks «Сделать обложкой» becomes the card cover: a separate 1280 px JPEG object in the `work-files` bucket, referenced by `works.cover_path`, §5.7.2).
4. Art on violet must pass its measured on-violet class (§4.3).
5. The Reps pattern sits only behind pictures; small text never sits on pattern marks (§3.5).

### §1.5 Calm motion
1. Transitions last 80–400 ms; one celebration pop lasts 700 ms and plays once.
2. Route changes are instant: no page-transition animation.
3. Scan results appear with **no transition** («instantly», [L4]).
4. Nothing loops except loading indicators and the coupon's live dot. Hero art may idle-float only on moment screens (archetype C).
5. `prefers-reduced-motion: reduce` makes every animation instant; spinners slow down instead of stopping (§2.9).
6. No streaks, leaderboards, countdown pressure, red timers or infinite feeds: progress is personal and verified [N9] (§8.1).

### §1.6 Screen archetypes
Every screen in §7 names one of these.

| Archetype | Split rule | Mobile (< 768) | Desktop (≥ 1200) | Used by |
|---|---|---|---|---|
| **A · Hero-Split** | violet picture on top, words on white, one ink action | `HeroBlock` 264 or 208 + words + inline button or `ActionBar` | `SplitLayout`: violet panel 472 + column 480 | home, initiative, work, team, hackathon, profile, verify, `/go`, onboarding, builders, auth |
| **B · List** | white page, mist cards, large title | `AppHeader` root + filters + cards or rows | mist page with white cards: bento, grid or table | feeds, inbox, reviews, notifications, settings, certificates, committee |
| **C · Moment** | violet everywhere, white type, white action | `MomentLayout`: Reps with a quiet zone under the text, art 124–280 | centred 480 column on violet | onboarding done, work sent, my QR, coupon, celebrations |
| **D · Result** | one solid semantic colour, no pattern | `ScanResult` | — (the scanner is mobile-only) | scanner results only |
| **E · Sheet** | white sheet over a scrim | `Sheet` from the bottom | `Dialog` centred | confirmations, filters, export, review, apply |

---

## §2 Tokens

### §2.1 Colour: the Fammy palette (verbatim)
| Token | Hex | Utilities | Role |
|---|---|---|---|
| `ink` | #0B0B0F | `bg-ink` `text-ink` | text; the primary action fill (the "black action") |
| `white` | #FFFFFF | `bg-white` `text-white` | page, cards, words; the primary pill on violet |
| `violet` | #5B52FF | `bg-violet` `text-violet` | picture blocks, selected states, progress, links on white and mist |
| `violet-tint` | #6961FF | pattern only | Reps marks on violet |
| `violet-press` | #4B42E6 | `bg-violet-press` `text-violet-press` | pressed violet; **violet text on lilac**; info text |
| `mist` | #F5F5F7 | `bg-mist` | cards, fields, segmented track, soft button |
| `line` | #E8E8ED | `border-line` `bg-line` | hairlines, dividers, progress track |
| `lilac` | #EEEDFF | `bg-lilac` | selected option fill, notices, promo cards, skill tags, art tiles |
| `lilac-2` | #DCDAFF | `bg-lilac-2` | pending segment of a progress bar, drag-over, chart bars, text selection |
| `gray` | #76767E | `text-gray` `border-gray` | placeholders, chevrons, inactive glyphs, radio and checkbox rings, toggle-off border. **Never body or secondary text** |
| `faint` | #A9A9B2 | — | decorative only (2.33:1 on white) |

### §2.2 Colour: derived
| Token | Value | Utilities | Role |
|---|---|---|---|
| `muted` | #66666E | `text-muted` | **all secondary text**: captions, meta, helper lines, labels above fields (5.69 on white, 5.23 on mist, 4.93 on lilac) |
| `ink-hover` | #26262E | `hover:bg-ink-hover` | hover on ink fills (pointer devices only) |
| `scrim` | rgb(11 11 15 / 0.36) | `bg-scrim` | backdrop behind sheets and dialogs |

### §2.3 Colour: semantic (minimal)
Fammy has no semantic colours. Qadam adds one solid per meaning, plus a soft background and an ink text colour for pills and notices. Info reuses the brand violet.

| Token | Hex | White text on it | Use |
|---|---|---|---|
| `success` | **#0A7A6E** | **5.22:1** | `ScanResult` «Купон действителен», success glyph in toasts and `VerifiedBadge` popover |
| `success-press` | #07655B | 6.95 | pressed success |
| `success-soft` / `success-ink` | #E2F3F0 / #075A51 | ink on soft **7.07** | pills «Проверено», «Участие подтверждено», «Активен» |
| `danger` | **#CC1F45** | **5.46:1** | `ScanResult` «Уже использован», «Код не найден», «Купон аннулирован»; field error border and error glyph; upload error |
| `danger-press` | #AD1A3B | 7.03 | pressed danger |
| `danger-soft` / `danger-ink` | #FDEBEF / #A3183A | ink on soft **6.66**; on white 7.64 | error text under fields; pills «Отменена», «Аннулирован», «Сертификат отозван» |
| `warning` | **#A35200** | **5.58:1** | `ScanResult` «Акция завершена», «Акция ещё не началась», «Нет доступа к сканеру», «Слишком много проверок» |
| `warning-press` | #8A4500 | 7.16 | pressed warning |
| `warning-soft` / `warning-ink` | #FFF1DC / #7F4100 | ink on soft **7.10**; on white 7.90 | pills «Нужна доработка», «Лист ожидания», «Ждёт подтверждения»; «Осталось 3 места» |
| `info` / `info-soft` / `info-ink` | #5B52FF / #EEEDFF / #4B42E6 | 5.13; ink on soft **5.65** | pills «На проверке», «В списке», «Заявка отправлена»; links |
| neutral (no token) | `mist` + `muted` | 5.23 | pills «Черновик», «Погашен», «Не в этот раз» |

Colour-blind check (Machado 2009, severity 1): success vs danger are 56 apart for deuteranopes and 59 for protanopes, about twice a typical green/red pair. Their luminance is almost equal (0.151 / 0.142 / 0.138 for success / danger / warning), so **greyscale cannot tell them apart**: every semantic state also differs by glyph and words, and scan results also by vibration pattern.

Rules:
1. Solid semantic fills appear only on `ScanResult` (archetype D). `danger` also colours field-error borders and the error glyph. Everywhere else use the soft + ink pairs.
2. A soft background takes only its own `*-ink` text. Never violet or `muted` on a soft semantic background.
3. Never invent a new tint. A new state maps to neutral, info, success, warning or danger.

### §2.4 Allowed text and background pairs (WCAG 2.x, computed)
AA needs 4.5:1 for text and 3:1 for large text (≥ 24 px regular or ≥ 18.7 px bold) and for UI parts.

| Background | Text allowed (ratio) | Never |
|---|---|---|
| white | ink 19.64 · muted 5.69 · violet 5.13 · violet-press 6.52 · success-ink 8.11 · danger-ink 7.64 · warning-ink 7.90 | gray 4.50 (placeholders and glyphs only), faint 2.33 |
| mist | ink 18.04 · muted 5.23 · violet 4.71 · violet-press 5.99 | gray 4.14, faint |
| lilac | ink 17.02 · muted 4.93 · violet-press 5.65 | violet 4.44, gray 3.90 |
| lilac-2 | ink 14.51 | muted 4.20, violet, gray |
| violet | white 5.13 (100 % opacity only; 90 % white is 4.48) | ink 3.83, translucent white text |
| violet-tint (pattern marks) | none: white on a mark is 4.42, so small text needs a quiet zone (§3.5) | — |
| ink | white 19.64 | violet 3.83 |
| success / danger / warning | white 5.22 / 5.46 / 5.58 | ink |
| success-soft / danger-soft / warning-soft / info-soft | their own ink: 7.07 / 6.66 / 7.10 / 5.65 | violet, muted |

| UI part (needs 3:1) | Ratio | Verdict |
|---|---|---|
| focus ring: violet on white / white on violet / violet beside ink | 5.13 / 5.13 / 3.83 | pass |
| progress fill violet against `line` track | 4.20 | pass |
| radio ring, checkbox border, toggle-off border: gray on white / mist / lilac | 4.50 / 4.14 / 3.90 | pass |
| field boundary: mist field on white | 1.09 | **kept from Fammy with mitigations**: a visible label above every field, the placeholder never acts as the label, a 2 px violet border on focus, and `contrast-more:` adds a 1 px gray border (owner item §0.3 #2) |
| chart bars: lilac-2 on white | 1.35 | decoration only; every value is printed as text |

### §2.5 Typography
Inter through `next/font/google`, self-hosted at build time, subsets `latin`, `cyrillic`, `cyrillic-ext`, `display: 'swap'`, CSS variable `--font-inter` (stack research §1.7). Kazakh letters Ә Ғ Қ Ң Ө Ү Һ live in `cyrillic-ext`; Ұ and І in `cyrillic`; ₸ is in `latin-ext`, which loads on demand. Glyph coverage of all Kazakh letters is **UNVERIFIED**: P1 acceptance renders «Әә Ғғ Ққ Ңң Өө Ұұ Үү Һһ Іі ₸ №» in weights 400, 500, 600 and 700.

```ts
// src/app/fonts.ts  (stack research §1.7)
import { Inter } from 'next/font/google'
export const inter = Inter({ subsets: ['latin', 'cyrillic', 'cyrillic-ext'], display: 'swap', variable: '--font-inter' })
// root layout: <html lang={locale} className={inter.variable}>
```

Scale (Figma letter-spacing is a percentage of the size; ÷ 100 = em). One utility sets size, line height, tracking and weight.

| Style | Utility | Size / line (px) | Tracking | Weight | Use |
|---|---|---|---|---|---|
| Display XL | `text-display-xl` | 72 / 76 | −0.036em | 700 | presenter headline, landing hero, showcase band (desktop) |
| Title XL | `text-title-xl` | 48 / 52 | −0.03em | 700 | desktop page titles, Split headline, **scan-result headline at every size** |
| Title L | `text-title-l` | 40 / 44 | −0.03em | 700 | moment screens (C), share card headline (Derived from Fammy screen 2.6) |
| Title | `text-title` | 32 / 36 | −0.028em | 700 | mobile screen titles, onboarding questions, sheet titles, empty-state titles |
| Heading | `text-heading` | 22 / 28 | −0.02em | 600 | section titles, card titles, the value in `xl` fields |
| Lead | `text-lead` | 20 / 28 | −0.005em | 400 | desktop subtitles, scan-result details |
| Body Strong | `text-body-strong` | 17 / 24 | −0.013em | 600 | `lg` button labels, list titles, emphasis |
| Body | `text-body` | 17 / 24 | −0.011em | 400 | body copy, field values (17 px stops iOS zoom on focus) |
| Label | `text-label` | 15 / 20 | −0.008em | 500 | chips, meta, row values; `md` buttons with `font-semibold` |
| Small Strong | `text-small-strong` | 13 / 18 | −0.003em | 600 | tags, pills, overlines, table headers, codes |
| Small | `text-small` | 13 / 18 | −0.003em | 400 | captions, hints, timestamps, footnotes |
| Tab | `text-tab` | 11 / 14 | 0 | 600 | tab bar and rail labels only |

Rules:
1. Nothing below 13 px except tab labels, which always sit under an icon.
2. Page titles step up on desktop: `text-title lg:text-title-xl`.
3. Kazakh strings run 15–25 % longer than Russian. Buttons, pills and segments use `min-height`, never a fixed height, and wrap to two lines instead of truncating. Tab labels must fit one line: the chosen labels (§6.3) fit at 11 px; the P1 pseudo-locale test (+30 %) checks them.
4. Stats, counters, codes, times and table numbers use `tabular-nums`. Machine codes (`QDM-XXXX-XXXX`, coupon `XXXX-XXXX`) add `tracking-code`.
5. Headings use `text-wrap: balance`; paragraphs `text-wrap: pretty` (set in the base layer, §2.13).
6. Sentence case everywhere. Section overlines are `text-small-strong text-muted` in sentence case, never all caps.
7. Only weights 400, 500, 600 and 700 exist.

### §2.6 Spacing and layout constants
Tailwind's 4 px scale stays (`--spacing: 0.25rem`). Fammy gaps map to it: 4 = `gap-1`, 8 = `gap-2`, 12 = `gap-3`, 14 = `gap-3.5`, 18 = `gap-4.5`, 24 = `gap-6`, 32 = `gap-8`.

| Token | px | Utility examples | Use |
|---|---|---|---|
| `--spacing-page` | 24 | `px-page` | mobile side padding (content 342 at 390) |
| `--spacing-page-sm` | 16 | `max-[359px]:px-page-sm` | side padding below 360 px |
| `--spacing-page-lg` | 48 | `lg:px-page-lg` | desktop page padding |
| `--spacing-header` | 44 | `h-header` | header bar (add `--safe-top`) |
| `--spacing-tabbar` | 68 | `h-tabbar` | tab bar (add `--safe-bottom`) |
| `--spacing-rail` | 88 | `w-rail`, `md:pl-rail` | rail width and the main column offset |
| `--spacing-hero` | 264 | `h-hero` | hero = header 44 + stage 220 (Fammy Today) |
| `--spacing-hero-compact` | 208 | `h-hero-compact` | onboarding and builder hero = 44 + 164 |
| `--spacing-panel` | 472 | `w-panel` | desktop Split picture panel |
| `--spacing-actionbar` | 72 | `min-h-actionbar` | sticky bottom action block (one button); 114 with a ghost under it |

Vertical rhythm: sections 32 apart; cards in a list 12 apart; inside a card 14 (Fammy summary card); title to the first control 24; field to field 16.

### §2.7 Radii
| Token | px | Used by |
|---|---|---|
| `rounded-pill` | 28 | `lg` buttons (h56), `lg` search field |
| `rounded-full` | ∞ (built in) | chips, tags, pills, `md`/`sm` buttons, segmented control, toggles, avatars, icon buttons |
| `rounded-sheet` | 32 | bottom sheets (top corners), dialogs, share card, empty-state tile, desktop hero cards, presenter QR tile, tablet hero card |
| `rounded-card` | 24 | cards, summary card, QR card, file drop, bento cards |
| `rounded-option` | 20 | option rows, choice tiles, certificate thumbnails, notices, popovers, promo cards |
| `rounded-field` | 16 | text fields, text areas, `lg` number tiles, file rows, art tiles, covers |
| `rounded-tile` | 13 | tab and rail tiles, `sm` number tiles |
| `rounded-badge` | 10 | 40 × 40 file-type badge |
| `rounded-check` | 6 | checkbox |

The radius namespace is reset (§2.13), so bare `rounded` and Tailwind's `rounded-lg`, `rounded-xl` and so on do not exist. `rounded-full` and `rounded-none` are built-in utilities and stay.

### §2.8 Elevation
Fammy is flat. Shadows exist only for things that float above the page; everything else separates by fill or a 1 px `line`.

| Token | Value | Only for |
|---|---|---|
| `shadow-sheet` | `0 -12px 40px rgb(11 11 15 / .12)` | bottom sheets |
| `shadow-dialog` | `0 24px 64px rgb(11 11 15 / .18)` | dialogs (≥ 768) |
| `shadow-popover` | `0 12px 32px rgb(11 11 15 / .14), 0 0 0 1px #E8E8ED` | menus, the language popover, the verified popover, the notifications popover |
| `shadow-toast` | `0 12px 32px rgb(11 11 15 / .24)` | toasts |
| `shadow-knob` | `0 1px 3px rgb(11 11 15 / .24)` | the toggle knob |

Sticky bars gain a 1 px `line` border when content scrolls under them, never a shadow.

### §2.9 Motion
| Token | Value | Use |
|---|---|---|
| `--dur-instant` | 80 ms | press feedback (`scale(.98)`) |
| `--dur-fast` | 160 ms | colour and hover, toggle knob, segmented pill, toast in, cross-fades |
| `--dur-base` | 240 ms | sheet up, dialog in |
| `--dur-slow` | 400 ms | ring and progress fill, counter roll |
| `--dur-celebrate` | 700 ms | one celebration pop |
| `ease-standard` | cubic-bezier(.2, 0, 0, 1) | enter and move |
| `ease-exit` | cubic-bezier(.4, 0, 1, 1) | exit (200 ms) |
| `ease-spring` | cubic-bezier(.34, 1.56, .64, 1) | art pop, check pop |

| Animation | Utility | Where |
|---|---|---|
| sheet up | `animate-sheet-up` | `Sheet` enter |
| fade in | `animate-fade-in` | `Dialog`, `Toast`, `Menu` popovers, cross-fades |
| pop | `animate-pop` | the art on `CelebrationScreen`, once |
| float | `animate-float` | hero art on moment screens only (`motion-safe:`) |
| soft pulse | `animate-pulse-soft` | skeletons, the coupon's live dot |
| spin | `animate-spin` | `Spinner` (class `motion-keep`) |
| indeterminate | `animate-indeterminate` | indeterminate `ProgressBar` |

Rules:
1. Scan results: 0 ms, no transition, in every motion mode [L4].
2. `prefers-reduced-motion: reduce` turns every animation and transition to instant: rings and counters jump to their value, sheets appear in place, skeletons stop pulsing, the live dot is static (the clock still ticks), smooth scrolling is off. Spinners keep turning at 1.6 s per turn (`motion-keep`).
3. Route changes have no animation.
4. Use `motion-safe:` for every optional animation class.

### §2.10 Breakpoints and content widths
The breakpoint namespace is reset: only `md`, `lg` and `xl` exist (plus `max-*` and arbitrary `max-[359px]:` forms).

| Range | Prefix | Layout |
|---|---|---|
| < 360 | `max-[359px]:` | page padding 16; week-strip pegs 32; number tiles flex |
| < 768 (mobile) | `max-md:` | `TabBar`; full-bleed violet hero; one 342 column |
| 768–1199 (tablet) | `md:max-lg:` | `Rail` 88; one centred column `max-w-reading` (640); the hero becomes a 280-tall `rounded-sheet` violet card; grids 2 columns; sheets become dialogs |
| ≥ 1200 (desktop) | `lg:` | `Rail` 88 + `SplitLayout`, bento (max 1256), `DetailLayout`, `MasterDetail` |
| ≥ 1440 (wide) | `xl:` | the same, centred; card grids 3 columns |

| Container | Width | Utility | Use |
|---|---|---|---|
| column | 480 | `max-w-column` | Split words column, auth forms, dialogs |
| reading | 640 | `max-w-reading` | long text, forms, settings, tablet column |
| detail | 720 | `max-w-detail` | main column of detail pages |
| landing | 1200 | `max-w-landing` | public pages |
| app | 1256 | `max-w-app` | bento and feeds |

### §2.11 Z-index
Tailwind v4 has no z-index theme namespace; use the variables with the `z-(--z-sheet)` shorthand (verified in the Tailwind v4 docs).

| Variable | Value | Layer |
|---|---|---|
| `--z-sticky` | 10 | sticky header, filter bar, sticky table header |
| `--z-nav` | 20 | tab bar, rail, `ActionBar` |
| `--z-popover` | 40 | menus, popovers |
| `--z-scrim` | 50 | sheet and dialog backdrop |
| `--z-sheet` | 60 | sheets, dialogs |
| `--z-toast` | 70 | toasts |
| `--z-fullscreen` | 80 | scanner, scan result, celebration overlay, file preview |
| `--z-skip` | 100 | skip link while focused |

### §2.12 Focus, selection and safe areas
- Focus: `:focus-visible` draws a 2 px solid ring with a 2 px offset in `var(--focus)`. `--focus` is violet; any element with `data-surface="violet" | "ink" | "success" | "danger" | "warning"` switches it to white. Text fields use a 2 px inset violet border instead of the ring.
- Selection: `lilac-2` background, ink text.
- Safe areas: `--safe-top` and `--safe-bottom` read `env(safe-area-inset-*)`. The header adds `--safe-top`; the tab bar and `ActionBar` add `--safe-bottom`. `--header-h` and `--tabbar-h` hold the totals for scroll padding.
- Zoom is never disabled: no `maximumScale`, no `userScalable: false`.

### §2.13 `src/app/globals.css` (paste as is)
Syntax per the Tailwind v4 docs and the stack research §2: `@theme static`, `@theme inline`, namespace resets with `initial`, `--text-*` sub-properties, keyframes inside `@theme`, `@utility` with nesting, `@custom-variant` with `@slot`.

```css
/* src/app/globals.css — Qadam design tokens (docs/02 §2). Tailwind CSS v4, CSS-first. */
@import "tailwindcss";

/* PWA-only UI, e.g. `standalone:hidden` (stack research §2) */
@custom-variant standalone {
  @media (display-mode: standalone) { @slot; }
}

/* next/font creates --font-inter at runtime, so this block must be `inline` */
@theme inline {
  --font-sans: var(--font-inter), ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
}

/* `static` emits every variable, so canvas, QR and PDF code can read them */
@theme static {
  /* Only brand values exist: reset Tailwind's defaults in these namespaces */
  --color-*: initial;
  --text-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
  --breakpoint-*: initial;
  --container-*: initial;
  --tracking-*: initial;
  --ease-*: initial;
  --animate-*: initial;

  /* Colour · Fammy (verbatim) */
  --color-ink: #0B0B0F;
  --color-white: #FFFFFF;
  --color-violet: #5B52FF;
  --color-violet-tint: #6961FF;
  --color-violet-press: #4B42E6;
  --color-mist: #F5F5F7;
  --color-line: #E8E8ED;
  --color-lilac: #EEEDFF;
  --color-lilac-2: #DCDAFF;
  --color-gray: #76767E;
  --color-faint: #A9A9B2;

  /* Colour · derived */
  --color-muted: #66666E;
  --color-ink-hover: #26262E;
  --color-scrim: rgb(11 11 15 / 0.36);

  /* Colour · semantic (scan results, errors, status pills) */
  --color-success: #0A7A6E;
  --color-success-press: #07655B;
  --color-success-soft: #E2F3F0;
  --color-success-ink: #075A51;
  --color-danger: #CC1F45;
  --color-danger-press: #AD1A3B;
  --color-danger-soft: #FDEBEF;
  --color-danger-ink: #A3183A;
  --color-warning: #A35200;
  --color-warning-press: #8A4500;
  --color-warning-soft: #FFF1DC;
  --color-warning-ink: #7F4100;
  --color-info: #5B52FF;
  --color-info-soft: #EEEDFF;
  --color-info-ink: #4B42E6;

  /* Type · Inter (Figma letter-spacing % ÷ 100 = em) */
  --text-display-xl: 4.5rem;      --text-display-xl--line-height: 4.75rem;     --text-display-xl--letter-spacing: -0.036em;   --text-display-xl--font-weight: 700;
  --text-title-xl: 3rem;          --text-title-xl--line-height: 3.25rem;       --text-title-xl--letter-spacing: -0.03em;      --text-title-xl--font-weight: 700;
  --text-title-l: 2.5rem;         --text-title-l--line-height: 2.75rem;        --text-title-l--letter-spacing: -0.03em;       --text-title-l--font-weight: 700;
  --text-title: 2rem;             --text-title--line-height: 2.25rem;          --text-title--letter-spacing: -0.028em;        --text-title--font-weight: 700;
  --text-heading: 1.375rem;       --text-heading--line-height: 1.75rem;        --text-heading--letter-spacing: -0.02em;       --text-heading--font-weight: 600;
  --text-lead: 1.25rem;           --text-lead--line-height: 1.75rem;           --text-lead--letter-spacing: -0.005em;         --text-lead--font-weight: 400;
  --text-body-strong: 1.0625rem;  --text-body-strong--line-height: 1.5rem;     --text-body-strong--letter-spacing: -0.013em;  --text-body-strong--font-weight: 600;
  --text-body: 1.0625rem;         --text-body--line-height: 1.5rem;            --text-body--letter-spacing: -0.011em;         --text-body--font-weight: 400;
  --text-label: 0.9375rem;        --text-label--line-height: 1.25rem;          --text-label--letter-spacing: -0.008em;        --text-label--font-weight: 500;
  --text-small-strong: 0.8125rem; --text-small-strong--line-height: 1.125rem;  --text-small-strong--letter-spacing: -0.003em; --text-small-strong--font-weight: 600;
  --text-small: 0.8125rem;        --text-small--line-height: 1.125rem;         --text-small--letter-spacing: -0.003em;        --text-small--font-weight: 400;
  --text-tab: 0.6875rem;          --text-tab--line-height: 0.875rem;           --text-tab--letter-spacing: 0em;               --text-tab--font-weight: 600;

  /* Tracking for machine codes (QDM-XXXX-XXXX, coupon XXXX-XXXX) */
  --tracking-code: 0.06em;

  /* Radii (rounded-full and rounded-none are built in) */
  --radius-pill: 1.75rem;    /* 28 */
  --radius-sheet: 2rem;      /* 32 */
  --radius-card: 1.5rem;     /* 24 */
  --radius-option: 1.25rem;  /* 20 */
  --radius-field: 1rem;      /* 16 */
  --radius-tile: 0.8125rem;  /* 13 */
  --radius-badge: 0.625rem;  /* 10 */
  --radius-check: 0.375rem;  /* 6 */

  /* Spacing: the 4 px base stays; named layout constants on top */
  --spacing: 0.25rem;
  --spacing-page: 1.5rem;
  --spacing-page-sm: 1rem;
  --spacing-page-lg: 3rem;
  --spacing-header: 2.75rem;
  --spacing-tabbar: 4.25rem;
  --spacing-rail: 5.5rem;
  --spacing-hero: 16.5rem;
  --spacing-hero-compact: 13rem;
  --spacing-panel: 29.5rem;
  --spacing-actionbar: 4.5rem;

  /* Elevation: the only shadows in the product */
  --shadow-sheet: 0 -12px 40px rgb(11 11 15 / 0.12);
  --shadow-dialog: 0 24px 64px rgb(11 11 15 / 0.18);
  --shadow-popover: 0 12px 32px rgb(11 11 15 / 0.14), 0 0 0 1px #E8E8ED;
  --shadow-toast: 0 12px 32px rgb(11 11 15 / 0.24);
  --shadow-knob: 0 1px 3px rgb(11 11 15 / 0.24);

  /* Motion */
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --ease-exit: cubic-bezier(0.4, 0, 1, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --animate-sheet-up: sheet-up 240ms cubic-bezier(0.2, 0, 0, 1) both;
  --animate-fade-in: fade-in 160ms cubic-bezier(0.2, 0, 0, 1) both;
  --animate-pop: pop 700ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
  --animate-float: float 4s ease-in-out infinite;
  --animate-pulse-soft: pulse-soft 1.4s ease-in-out infinite;
  --animate-spin: spin 0.9s linear infinite;
  --animate-indeterminate: indeterminate 1.4s cubic-bezier(0.2, 0, 0, 1) infinite;
  @keyframes sheet-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
  @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes pop { 0% { transform: scale(0.6); opacity: 0; } 60% { transform: scale(1.04); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
  @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
  @keyframes pulse-soft { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes indeterminate { from { transform: translateX(-100%); } to { transform: translateX(340%); } }

  /* Breakpoints: mobile < 768 · tablet 768–1199 · desktop ≥ 1200 · wide ≥ 1440 */
  --breakpoint-md: 48rem;
  --breakpoint-lg: 75rem;
  --breakpoint-xl: 90rem;

  /* Content widths → max-w-column, max-w-reading, … */
  --container-column: 30rem;   /* 480 */
  --container-reading: 40rem;  /* 640 */
  --container-detail: 45rem;   /* 720 */
  --container-landing: 75rem;  /* 1200 */
  --container-app: 78.5rem;    /* 1256 */
}

:root {
  /* z-index: no theme namespace in v4 → `z-(--z-sheet)` */
  --z-sticky: 10; --z-nav: 20; --z-popover: 40; --z-scrim: 50;
  --z-sheet: 60; --z-toast: 70; --z-fullscreen: 80; --z-skip: 100;
  /* durations → `duration-(--dur-base)` */
  --dur-instant: 80ms; --dur-fast: 160ms; --dur-base: 240ms; --dur-slow: 400ms; --dur-celebrate: 700ms;
  /* safe areas */
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  --header-h: calc(2.75rem + var(--safe-top));
  --tabbar-h: calc(4.25rem + var(--safe-bottom));
  /* focus ring colour; white on coloured surfaces */
  --focus: var(--color-violet);
}
[data-surface="violet"], [data-surface="ink"], [data-surface="success"],
[data-surface="danger"], [data-surface="warning"] { --focus: var(--color-white); }

@layer base {
  html {
    color-scheme: light;
    -webkit-text-size-adjust: 100%;
    -webkit-tap-highlight-color: transparent;
    scroll-padding-top: calc(var(--header-h) + 12px);
    scroll-padding-bottom: calc(var(--tabbar-h) + 16px); /* WCAG 2.4.11: focus never hidden by bars */
  }
  /* Presenter screen: rem-based tokens scale with the projector (docs/02 §7.29) */
  html:has([data-presenter]) { font-size: clamp(16px, 1.25vw, 24px); }
  body {
    background: var(--color-white);
    color: var(--color-ink);
    font-family: var(--font-sans);
    font-size: var(--text-body);
    line-height: var(--text-body--line-height);
    letter-spacing: var(--text-body--letter-spacing);
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
  :focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  ::selection { background: var(--color-lilac-2); color: var(--color-ink); }
  input::placeholder, textarea::placeholder { color: var(--color-gray); opacity: 1; }
  button:not(:disabled), [role="button"]:not([aria-disabled="true"]) { cursor: pointer; }
  h1, h2, h3 { text-wrap: balance; }
  p { text-wrap: pretty; }
}

/* Reps pattern layer: an absolutely positioned, aria-hidden child of a `bg-violet` block (docs/02 §3.5) */
@utility pattern-reps {
  background-image: url("/brand/qadam-reps-tile.svg");
  background-repeat: repeat;
  background-position: 0 0;
}
/* Always pair pattern-reps with exactly one scale utility: */
@utility reps-sm { background-size: 180px 59px; }    /* mark ×2: tiles, cards, thumbnails */
@utility reps-md { background-size: 252px 82.6px; }  /* mark ×2.8: mobile heroes, moment screens */
@utility reps-lg { background-size: 360px 118px; }   /* mark ×4: desktop panels, presenter */
/* Quiet zones: fade the pattern out where text sits */
@utility reps-quiet-bottom { -webkit-mask-image: linear-gradient(to bottom, #000 0 40%, transparent 65%); mask-image: linear-gradient(to bottom, #000 0 40%, transparent 65%); }
@utility reps-quiet-start { -webkit-mask-image: linear-gradient(to left, #000 0 40%, transparent 65%); mask-image: linear-gradient(to left, #000 0 40%, transparent 65%); }
@utility reps-quiet-end { -webkit-mask-image: linear-gradient(to right, #000 0 40%, transparent 65%); mask-image: linear-gradient(to right, #000 0 40%, transparent 65%); }
@utility reps-quiet-center { -webkit-mask-image: radial-gradient(closest-side, transparent 60%, #000 100%); mask-image: radial-gradient(closest-side, transparent 60%, #000 100%); }

/* Grey "-off" state for 3D art without an -off file (fitted to Fammy's tab-*-off: out = 0.35·L + 0.60) */
@utility art-off { filter: grayscale(1) contrast(0.226) brightness(1.55); }

/* Horizontal chip rows */
@utility scrollbar-hidden {
  scrollbar-width: none;
  &::-webkit-scrollbar { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
  .motion-keep { animation-duration: 1.6s !important; animation-iteration-count: infinite !important; } /* spinners only */
}
```

Notes for the coding agent:
- `text-*` holds sizes and colours. The names never collide: sizes are `display-xl`, `title-xl`, `title-l`, `title`, `heading`, `lead`, `body-strong`, `body`, `label`, `small-strong`, `small`, `tab`.
- `hover:` already applies only on devices that can hover (Tailwind v4 wraps it in `@media (hover: hover)`; verified in the v4 upgrade guide).
- Durations: `duration-(--dur-fast)`; easing: `ease-standard`.
- `sm:`, `2xl:`, `rounded-lg`, `shadow-md`, `text-sm`, `bg-gray-100` and other Tailwind defaults intentionally do not exist. If a class has no effect, it is off-system.

### §2.14 `src/config/tokens.ts` (for canvas, QR and PDF code)
```ts
// src/config/tokens.ts — hex mirror of §2 for code that cannot read CSS (share-card canvas, qrcode, pdf-lib).
export const color = {
  ink: '#0B0B0F', white: '#FFFFFF', violet: '#5B52FF', violetTint: '#6961FF', violetPress: '#4B42E6',
  mist: '#F5F5F7', line: '#E8E8ED', lilac: '#EEEDFF', lilac2: '#DCDAFF', gray: '#76767E', muted: '#66666E',
  success: '#0A7A6E', danger: '#CC1F45', warning: '#A35200',
} as const
/** `color` option of the `qrcode` package: ink modules on white, never violet modules (stack research §8.1). */
export const qrColors = { dark: '#0B0B0FFF', light: '#FFFFFFFF' } as const
```

---

## §3 Brand usage in the app
The brand kit in `brand/` is final (logo, app icons, pattern). `brand/README.md` is the source; this section says how the app uses it [U3].

### §3.1 Files to copy into `public/` (P1)
| Source | Target | Used by |
|---|---|---|
| `brand/icons/png/icon-192.png`, `icon-512.png` | `public/icons/icon-192.png`, `public/icons/icon-512.png` | manifest, purpose `any` |
| `brand/icons/png/icon-maskable-512.png` | `public/icons/icon-maskable-512.png` | manifest, purpose `maskable` (the stack research sketch called it `maskable-512.png`; use the brand-kit name) |
| `brand/icons/png/apple-touch-icon-180.png` | `public/icons/apple-touch-icon-180.png` | iOS home screen |
| `brand/icons/favicon.svg`, `brand/icons/png/favicon-48.png` | `public/icons/favicon.svg`, `public/icons/favicon-48.png` | browser tab (the SVG turns the ink bars white in dark browser chrome) |
| `brand/logo/qadam-logo.svg`, `qadam-logo-white.svg`, `qadam-mark.svg` | `public/brand/` (same names) | Open Graph image, emails, anything outside React |
| `brand/logo/png/qadam-logo@4x.png`, `qadam-logo-white@4x.png` | `public/brand/` | PDF certificates and exports (pdf-lib embeds PNG) |
| `brand/pattern/qadam-reps-tile.svg` | `public/brand/qadam-reps-tile.svg` | `pattern-reps` utility (§3.5) |
| `brand/pattern/qadam-reps-block.svg` | `public/brand/qadam-reps-block.svg` | Open Graph image, certificate PDF background band |
| `assets/art/*.png` (74 files) | `public/art/<name>.webp` (same names), written by `scripts/convert-art.mjs` (docs/03 §3.4) | `Art` (§4.2) |

Service worker (`public/sw.js`, docs/03 §11.3): the cache-first path rule already reads `/^\/(_next\/static|icons|art|brand|vendor)\//`; add `/brand/qadam-reps-tile.svg` and `/art/cloud.webp` to `PRECACHE` so the static offline page (§7.33) renders fully offline.

### §3.2 `src/config/brand.ts`
The product name lives in one file (decisions), so a rename is one line plus new wordmark files.
```ts
// src/config/brand.ts
export const brand = {
  name: 'Qadam',                 // wordmark, manifest, <title>, PDFs
  nameKk: 'Қадам',
  tagline: { ru: 'Каждый шаг — в портфолио', kk: 'Әр қадамың — портфолиоңда', en: 'Every step counts' },
} as const
```

### §3.3 `Logo` component
`src/components/ui/logo.tsx` exports `Mark` and `Logo`. The mark is drawn inline from the brand geometry (viewBox 22 × 17.2, three bars 4.6 tall with radius 2.3; only the top step is violet). The wordmark is live text in Inter 600 from `brand.name`, so it matches the UI font exactly (brand README §5).

```tsx
// src/components/ui/logo.tsx (geometry from brand/logo/qadam-mark.svg)
const STEPS = [
  { x: 0, y: 12.6, w: 13 },     // bottom step
  { x: 6.5, y: 6.3, w: 10.5 },  // middle step
  { x: 13, y: 0, w: 9 },        // top step: the only violet bar
] as const
type Tone = 'dark' | 'light' | 'ink'
export function Mark({ tone = 'dark', height = 18, className }: { tone?: Tone; height?: number; className?: string }) {
  const lower = tone === 'light' ? '#FFFFFF' : '#0B0B0F'
  const top = tone === 'dark' ? '#5B52FF' : lower
  return (
    <svg viewBox="0 0 22 17.2" height={height} width={(height * 22) / 17.2} className={className} aria-hidden="true" focusable="false">
      {STEPS.map((s, i) => <rect key={i} x={s.x} y={s.y} width={s.w} height={4.6} rx={2.3} fill={i === 2 ? top : lower} />)}
    </svg>
  )
}
```

| Prop | Values | Default |
|---|---|---|
| `variant` | `'lockup'` (mark + wordmark) · `'mark'` | `'lockup'` |
| `tone` | `'dark'` (ink bars, violet top step, ink word) · `'light'` (all white) · `'ink'` (one colour) | `'dark'` |
| `size` | `'sm'` box 20: mark 13, word 14 px, gap 6 · `'md'` box 28: mark 18, word 20 px, gap 8 · `'lg'` box 40: mark 26, word 28 px, gap 12 | `'md'` |
| `href` | renders a `Link` around it | — |

- Wordmark: `font-semibold`, tracking −0.02em, `leading-none`, colour `ink` or `white` by tone. These three sizes are the only type sizes outside §2.5, because the logo is a graphic.
- Placement: tab-root header on mobile `sm`; rail top: `Mark` 24 tall; `PublicTopBar` `md`; `ShareCard` light `sm`; presenter `md`.
- Tone by background: white, mist or lilac → `dark`; violet → `light`; one-colour print → `ink`.
- Clear space: two bar heights on every side. Minimum: mark 14 px tall, lockup 20 px tall; below that use the mark alone.
- Accessibility: as a link, `aria-label` «Qadam — на главную» / «Qadam — басты бетке» / "Qadam — home"; otherwise `role="img"` with `aria-label="Qadam"`. Logos are exempt from contrast rules (WCAG 1.4.3).
- Never recolour single bars, rotate or flip the mark (flipped it reads as steps down), add shadows, gradients or outlines, stretch it, or place it on a photo (brand README §1).

### §3.4 Favicon, app icons, manifest and head tags [U1]
```ts
// src/app/manifest.ts (stack research §1.4; colours per the research ruling: violet splash, light status bar)
import type { MetadataRoute } from 'next'
import { brand } from '@/config/brand'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: brand.name, short_name: brand.name, lang: 'ru', dir: 'ltr',
    description: 'Волонтёрство, проекты и ресерчи школы. Каждое достижение подтверждает учитель.',
    start_url: '/', scope: '/', display: 'standalone',
    background_color: '#5B52FF',   // violet splash behind the white-steps icon
    theme_color: '#FFFFFF',        // light status bar on every screen
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [ // research ruling: a «Сканер» shortcut; non-coordinators land on the no-access result
      { name: 'Мой QR', short_name: 'Мой QR', url: '/me/qr', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Сканер', short_name: 'Сканер', url: '/scan', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    ],
  }
}
```
`shortcuts` is a standard manifest member; confirm the field in the `MetadataRoute.Manifest` type (not covered by the stack research). Shortcut icons use `/icons/icon-192.png`, as docs/03 §11.1 does, because WebP shortcut icons are **UNVERIFIED** in Chrome's install checks.

```ts
// src/app/layout.tsx (head part)
import type { Metadata, Viewport } from 'next'
import { brand } from '@/config/brand'
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#FFFFFF', colorScheme: 'light',
}
// The root layout exports only generateMetadata(), never also a `metadata` const (Next forbids both in one segment)
export async function generateMetadata(): Promise<Metadata> {
  return {
    applicationName: brand.name,
    appleWebApp: { title: brand.name, statusBarStyle: 'default' },   // light iOS status bar; heroes start below it
    icons: {
      icon: [{ url: '/icons/favicon.svg', type: 'image/svg+xml' }, { url: '/icons/favicon-48.png', sizes: '48x48', type: 'image/png' }],
      apple: [{ url: '/icons/apple-touch-icon-180.png', sizes: '180x180', type: 'image/png' }],
    },
    // title, description and robots / noindex: owned by docs/03 [N6]
  }
}
```
- `themeColor` belongs in `viewport`, not `metadata` (stack research §1.4). `appleWebApp` and `icons` follow the Next 16 metadata docs.
- `viewportFit: 'cover'` is needed for `env(safe-area-inset-bottom)` on iPhones; the field is **UNVERIFIED** in the Next 16 `Viewport` docs (check the type). P1 QA checks the tab bar on a real iPhone.
- `/scan` exports its own `viewport` with `themeColor: '#0B0B0F'` (§6.12). No other route changes the theme colour.
- Never set `maximumScale` or `userScalable` (§9).

### §3.5 The Reps pattern as a CSS background
The Reps pattern is the logo unit repeated, every other row mirrored (steps up, steps down), in `violet-tint` #6961FF on `violet` #5B52FF (brand README §3). The final tile is 360 × 118 with the mark at ×4 (column period 180, row period 59).

| Utility | `background-size` | Mark scale | Use |
|---|---|---|---|
| `reps-sm` | 180px 59px | ×2 (mark 34 px tall) | empty-state tiles, `HackathonCard`, `CertificateCard` thumbnails, avatar-free small violet cards |
| `reps-md` | 252px 82.6px | ×2.8 (mark 48 px tall) | mobile heroes, moment screens (C), `QRCard` and coupon screens, `ShareCard`, tablet hero card |
| `reps-lg` | 360px 118px | ×4 (mark 69 px tall) | desktop Split panels, desktop hero cards and bands, presenter screen |

How to use it:
```tsx
<section data-surface="violet" className="relative isolate overflow-hidden bg-violet">
  <div aria-hidden className="pattern-reps reps-md absolute inset-0 -z-10" />
  {/* one 3D picture, white titles */}
</section>
```
Rules:
1. The pattern layer is always `aria-hidden`, absolutely positioned, and the parent is `bg-violet` with `data-surface="violet"`. `pattern-reps` always comes with exactly one scale utility (`reps-sm`, `reps-md` or `reps-lg`). `RepsPattern` (§5.1.4) wraps this.
2. Small text (< 24 px regular or < 18.7 px bold) never sits on pattern marks (white on a mark is 4.42:1). Put such text inside a quiet zone: `reps-quiet-bottom` (text in the lower part), `reps-quiet-start` (text on the left), `reps-quiet-end` (text on the right), `reps-quiet-center` (text in the middle).
3. Text on violet is always 100 % white; hierarchy comes from size and weight, never opacity.
4. Never put the pattern behind text-heavy content, on buttons, tab tiles, avatars, pills, toasts or scan results.

### §3.6 Partner seals [F4.2]
- Seals come from the `partners` table: the admin uploads a PNG with transparency or a JPEG to the `partner-assets` bucket (docs/03 §9.1: pdf-lib embeds only PNG and JPG; SVG is refused as an XSS risk). Until the official BINOM School and BI Group files and permission arrive (owner item §0.3 #4), render each partner as a `Tag` with its name (`quiet` on white, `swap` on mist or lilac, `onViolet` on violet).
- `PartnerSeals` (§5.6.17) shows them 32 px tall on white. On violet, PNG seals render white with `filter: brightness(0) invert(1)`; a JPEG has no transparency, so on violet it falls back to the name `Tag`. On PDFs seals keep their own colours.
- Alt text: «Печать BINOM School» / «BINOM School мөрі» / "BINOM School seal" (pattern: «Печать {partner}» / «{partner} мөрі» / "{partner} seal").

### §3.7 Brand don'ts
Never use the alternates (`brand/logo/alternates/`) in the app, never put the Fammy logo or Fammy characters in Qadam, never write the name in all caps, never place the wordmark without the mark at sizes below 20 px tall, never set the logo in violet on violet.

---

## §4 Iconography: the 3D art system

### §4.1 What the art is
- 74 PNG files exported from the Fammy file (`assets/art/manifest.json`): violet and lilac clay objects on transparent backgrounds, 512 × 512 (ten are 384 × 384, `rings` is 1200 × 1200). **Only these files exist.** Missing art (§4.11) is referenced by its interim object until its WebP lands in `public/art/` and the registry.
- Art gives meaning at a glance: picture blocks, tiles, list rows, tabs, avatars. Controls use line glyphs (`Glyph`, §5.1.3). Never mix: no 3D art inside buttons, chips or pills; no glyphs as pictures.

### §4.2 Files, registry and delivery
1. P1 runs `scripts/convert-art.mjs` once (sharp; docs/03 §3.4): `assets/art/*.png` → `public/art/<name>.webp` (512 px, quality ≈ 80; `rings` keeps 1200 px), output committed. The four `tab-*-off` files convert too. `assets/art/manifest.json` stays where it is.
2. `src/config/art.ts` is the only list the app may reference. `ArtName` is a typed union; a missing file is a type error.
3. `Art` (§5.1.2) renders `next/image` with the `unoptimized` prop, exact `width`/`height`, `alt=""`, `draggable={false}`; lazy by default, `loading="eager"` and `fetchPriority="high"` for hero art. (The `Image` props are not covered by the stack research; check them in the bundled Next docs.)
4. No Vercel image optimisation for art (§0.2 #9) and never for user uploads (stack research §6).
5. `public/sw.js` serves `/art/*` cache-first (docs/03 §11.3): each WebP downloads once per device.
6. Weight: the PNG sources weigh 56–208 KB each (a Home visit would load about 0.8 MB of PNG); the WebP set is lighter, and P1 records its measured total in `PROGRESS.md`. `rings` is not used.
7. The 384 px sources (`lightbulb`, `lock`, `blocks`, `party`, `gift`, `trophy`, `badge`, `hourglass`, `shield`, `streak`) look slightly soft above 192 px on 2× screens. That is accepted for the MVP; new art is delivered at 1024 px (§4.11).

```ts
// src/config/art.ts — the only 3D art the app may reference (docs/02 §4). Classes measured on #5B52FF (§4.3).
export type OnViolet = 'safe' | 'moderate' | 'unsafe'
const SAFE = ['alarm', 'blocks', 'book', 'cake', 'chart-card', 'clipboard', 'cloud', 'compass', 'document', 'envelope', 'lifering', 'lightbulb', 'megaphone', 'nametag', 'party', 'pegboard', 'phone', 'plan', 'rocket', 'scales', 'search-speech', 'sneaker', 'stopwatch', 'summit', 'sun', 'tablet', 'target', 'toggle', 'tab-home', 'tab-practice', 'tab-profile', 'tab-progress'] as const
const MODERATE = ['ball', 'bell', 'card', 'door', 'gear', 'gem', 'gift', 'globe', 'gradcap', 'highlighter', 'hourglass', 'lock', 'medal', 'medal-check', 'medal-flame', 'medal-heart', 'medal-star', 'mug', 'plant', 'progress', 'rosette', 'seedling', 'stairs', 'stethoscope', 'streak', 'trash', 'trophy', 'wand'] as const
const UNSAFE = ['badge', 'crown', 'heart', 'key', 'play', 'puzzle', 'rings', 'shield', 'sparkle', 'tree'] as const
export type ArtName = (typeof SAFE)[number] | (typeof MODERATE)[number] | (typeof UNSAFE)[number]
export type ArtSize = 24 | 28 | 40 | 64 | 96 | 124 | 212 | 280 | 420
const HAS_OFF_FILE = new Set<ArtName>(['tab-home', 'tab-practice', 'tab-profile', 'tab-progress'])
export const onViolet = (n: ArtName): OnViolet =>
  (SAFE as readonly string[]).includes(n) ? 'safe' : (MODERATE as readonly string[]).includes(n) ? 'moderate' : 'unsafe'
export const artSrc = (n: ArtName, off = false) => `/art/${n}${off && HAS_OFF_FILE.has(n) ? '-off' : ''}.webp`
export const usesOffFilter = (n: ArtName, off: boolean) => off && !HAS_OFF_FILE.has(n)
/** Called by every violet container (§5.0 rule 9): safe at any size, moderate from 64 px, unsafe never. */
export function assertArtOnViolet(n: ArtName, size: number) {
  const c = onViolet(n)
  if (c === 'safe' || (c === 'moderate' && size >= 64)) return
  const msg = `Art "${n}" (${c}) at ${size}px is not allowed on violet (docs/02 §4.3)`
  if (process.env.NODE_ENV !== 'production') throw new Error(msg)
  console.warn(msg)
}
```

### §4.3 On-violet safety (measured on a contact sheet composited on #5B52FF)
| Class | Rule | Files |
|---|---|---|
| **safe** (white or lilac dominant) | any size on violet | alarm, blocks, book, cake, chart-card, clipboard, cloud, compass, document, envelope, lifering, lightbulb, megaphone, nametag, party, pegboard, phone, plan, rocket, scales, search-speech, sneaker, stopwatch, summit, sun, tablet, target, toggle, tab-home, tab-practice, tab-profile, tab-progress |
| **moderate** (dark navy or lilac parts carry the shape) | on violet only at ≥ 64 px | ball, bell, card, door, gear, gem, gift, globe, gradcap, highlighter, hourglass, lock, medal, medal-check, medal-flame, medal-heart, medal-star, mug, plant, progress, rosette, seedling, stairs, stethoscope, streak, trash, trophy, wand |
| **unsafe** (violet-bodied; disappears on violet) | never on violet; white, mist or lilac only | badge, crown, heart, key, play, puzzle, rings, shield, sparkle, tree |
| grey `-off` files | inactive tabs on white only | tab-home-off, tab-practice-off, tab-profile-off, tab-progress-off |

Every violet container checks its art with `assertArtOnViolet(name, size)` (§5.0 rule 9): an `unsafe` name, or a `moderate` name below 64 px, throws in development and logs in production. Avatar circles and active tab tiles are small and violet, so they use `safe` art only.

### §4.4 Sizes
`ArtSize` allows exactly these values. Render at 1× CSS pixels; the 512 px source covers 2× up to 256.

| Band | px | Where |
|---|---|---|
| inline | 24 | helper lines (portal role helper), `Notice` with art |
| navigation and rows | 28 | `TabBar`, `Rail`, `ListRow`, settings rows, `ChoiceTile variant="row"`, `FileRow` video badge, `ActivityStrip` header |
| tiles and items | 40 | `OptionRow`, `ChoiceTile variant="stack"`, `NotificationItem`, card art tiles (inside a 56 lilac tile), `PromoCard` |
| sheets and sections | 64 | `Sheet` and `ConfirmSheet` art, `FileDrop`, section `EmptyState`, `CertificateCard` kind art, `MedalGrid` |
| pictures (120+) | 96 · 124 · 212 · 280 · 420 | 96: art in the 148 empty-state tile, `HackathonCard`, desktop support objects · 124: compact hero (208), compact sheets on violet · 212: hero (264) · 280: moment screens (C) · 420: desktop Split panel |
| avatar presets | 72 % of the circle | `Avatar` (`safe` presets only, §4.9) |

A violet block holds one object; desktop panels add at most two support objects (96) in the upper corners. Never crop an object, never add drop shadows, never stretch.

### §4.5 Inactive (grey) treatment
1. Inactive tab and rail icons use the real `-off` file where it exists (`tab-home-off`, `tab-profile-off`, `tab-progress-off`, `tab-practice-off`). Every other icon gets `art-off` (`filter: grayscale(1) contrast(.226) brightness(1.55)`), a formula fitted to the Fammy `-off` files (out = 0.35 × luminance + 0.60). `Art off` chooses automatically.
2. Locked medals (`MedalGrid`) use `art-off` with a `muted` label.
3. Disabled option rows and tiles drop the whole control to opacity .4; the art is not filtered separately.
4. Never grey art by opacity alone, never show grey art on violet.
5. P1 visual check: `sneaker` with `art-off` beside `tab-home-off.webp` at 28 px must read as one family.

### §4.6 Feature → art map
Every file is `public/art/<file>.webp` (the File column gives `<file>`). "Surface" is where the art sits; check it against §4.3.

| Area | Feature or state | File (`public/art/<file>.webp`) | Size | Surface |
|---|---|---|---|---|
| Portal | hero (mobile compact; desktop panel) | `stairs` | 124 · 420 | violet |
| Portal | desktop panel supports | `gradcap`, `medal-check` | 96 | violet |
| Portal | role helper line: Учитель / Комиссия | `shield` / `key` | 24 | white |
| Auth | signup role rows: Ученик / Учитель / Приёмная комиссия | `gradcap` / `clipboard` / `search-speech` | 40 | white |
| Auth | sign-in hero · check your email · enter the code · link expired | `door` · `envelope` · `lock` · `hourglass` | 124 | violet |
| Auth | open-in-browser sheet (in-app browsers) | `door` | 64 | white |
| Onboarding · student | 1 name · 2 school · 3 grade · 4 interests · 5 signature · 6 who sees the profile | `nametag` · `gradcap` · `stairs` · `compass` · `wand` · `lock` | 124 | violet |
| Onboarding · student | done (moment) | `party` | 280 | violet |
| Onboarding · teacher | 1 name · 2 how students address you · 3 school · 4 subjects · 5 role in school | `nametag` · `envelope` · `gradcap` · `book` · `clipboard` | 124 | violet |
| Onboarding · teacher | pending verification | `hourglass` | 124 · 420 | violet |
| Onboarding · committee | invite code · name · "what you will see" (moment) · data rules | `lock` · `nametag` · `search-speech` · `scales` | 124 · 124 · 280 · 124 | violet |
| Home | hero by state (§7.5): scanner live · coupon · event within 3 h · school unconfirmed · work returned · draft · no signups yet · default | `pegboard` · `gift` · category art · `gradcap` · `highlighter` · `lightbulb` · `compass` · `stairs` | 212 · 420 | violet |
| Home | desktop panel supports | `ball`, `rocket` | 96 | violet |
| Home | week header · hours row · finish-profile promo · install promo | `plan` · `stopwatch` · `wand` · `phone` | 28 · 28 · 40 · 40 | white · white · lilac · lilac |
| Home | «Подтверди школу» card · sheet (§7.5) | `gradcap` | 40 · 64 | lilac · white |
| Volunteering | card art tile · detail hero | category art (§4.8) | 40 · 212 | lilac · violet |
| Volunteering | waitlist / awaiting confirmation notice | `hourglass` | 40 | white |
| Volunteering | first join (celebration) · proposal sent (moment) | `sneaker` · `hourglass` | 280 | violet |
| Volunteering | hours ledger rows | `stopwatch` | 28 | white |
| My QR | profile row (the manifest shortcut uses `/icons/icon-192.png`, §3.4) | `nametag` | 28 | white |
| Projects | work type: project / research | `rocket` / `search-speech` | 40 · 212 | lilac · violet |
| Projects | builder steps 1–7 | `lightbulb` · `highlighter` · `book` · `document` · `blocks` · `lock` · `envelope` | 124 | violet |
| Projects | work sent for review (moment) | `hourglass` | 280 | violet |
| Projects | status notices: in review · needs changes · reviewed | `hourglass` · `highlighter` · `medal-check` | 40 | white |
| Projects | video link badge in `FileRow` | `play` | 28 | lilac |
| Teams | team page hero · `TeamCallCard` · apply sheet | `blocks` · `puzzle` · `puzzle` | 212 · 40 · 64 | violet · lilac · white |
| Hackathons | hero · `HackathonCard` · deadline rows · results row | `trophy` · `trophy` · `alarm` · `target` | 212 · 96 · 28 · 28 | violet · violet · white · white |
| Certificates | kind: participation · volunteer_hours · project_defense · hackathon · award | `medal-check` · `medal-heart` · `medal-star` · `trophy` · `rosette` | 64 | violet thumbnail |
| Certificates | first certificate (celebration) | `rosette` | 280 | violet |
| Verify | valid · revoked · not found · rate-limited | `medal-check` · `lock` · `cloud` · `hourglass` | 124 · 420 | violet |
| Profile | medals (§4.9) | see §4.9 | 64 | mist |
| Teacher | inbox rows: works · proposals · confirm participants · today's events · students waiting · new teachers · reports | `document` · `megaphone` · `clipboard` · `alarm` · `gradcap` · `nametag` · `shield` | 40 | white |
| Teacher | confirm-list sheet · school stats card · coordinators card | `clipboard` · `chart-card` · `pegboard` | 64 · 40 · 40 | white |
| Teacher | `/teacher/school` «Ученики»: school-code card · guardian-consent sheet (§7.34) | `key` · `scales` | 40 · 64 | lilac · white |
| Committee | first-visit notice · «Кто смотрел» rows | `scales` · `search-speech` | 40 · 28 | lilac · white |
| Export | PDF · XLSX · CSV choice tiles | `document` · `chart-card` · `clipboard` | 40 | white |
| Launch | `/go` hero (compact) · desktop panel · desktop supports | `gift` (interim for `buffet-tray`) · `gift` · `mug`, `cake` | 124 · 420 · 96 | violet |
| Launch | "how it works" rows: name and grade · Google · buffet | `nametag` · `key` · `gift` | 40 | white |
| Launch | not started / closed · coupon redeemed · `/coupon/[token]` info | `hourglass` · `party` · `gift` | 124 | violet |
| Scanner | camera explainer (interim for `qr-tile`) · no grant | `pegboard` · `lock` | 96 | violet tile |
| Notifications | new action · joined · waitlist promoted · review status · needs changes · team application or decision · certificate issued · coupon issued · teacher verified · coordinator grant · reminder · action changed or cancelled · teacher status changed (rejected or revoked) · role changed · school membership confirmed · parental consent recorded · new teacher to verify | `megaphone` · `party` · `hourglass` · `clipboard` · `highlighter` · `blocks` · `rosette` · `gift` · `medal-check` · `pegboard` · `alarm` · `plan` · `shield` · `key` · `gradcap` · `scales` · `nametag` | 40 | white |
| Settings | name · email · school and grade · password · language · signature · committee visibility · guardian consent (read-only) · who viewed me · how the committee sees me · notification groups (actions · reviews · team · reminders · my signups · certificates · digest · staff digest; §7.31) · Telegram · download portfolio · sign out everywhere · delete account · sign out · scanner (coordinators) | `nametag` · `envelope` · `gradcap` · `lock` · `globe` · `wand` · `search-speech` · `scales` · `shield` · `document` · `megaphone` · `clipboard` · `blocks` · `alarm` · `party` · `rosette` · `plan` · `plan` · `phone` · `document` · `door` · `trash` · `door` · `pegboard` | 28 | white |
| System states | offline · error · not found · no access | `cloud` · `lifering` · `compass` · `lock` | 96 | violet tile |
| Not used in the MVP | `card`, `gear`, `heart`, `medal-flame`, `plant`, `progress`, `rings`, `sparkle`, `streak` (no streaks, §1.5), `toggle`, `tree`, `tab-practice` | — | — | — |

### §4.7 Tab and rail icons
Chosen from `safe` art so the active violet tile keeps them visible (§0.2 #8). Inactive = the `-off` file or `art-off`.

| Role | Place 1 | Place 2 | Place 3 | Place 4 | Rail only (≥ 768) |
|---|---|---|---|---|---|
| Student | `tab-home` | `sneaker` (→ `tab-volunteer`, §4.11) | `lightbulb` | `tab-profile` | — |
| Teacher (+ school_admin) | `envelope` | `megaphone` | `clipboard` | `tab-profile` | school_admin «Школа» `gradcap` |
| Committee | `search-speech` | `target` | `document` | `tab-profile` | — |
| Admin | `tab-progress` | `book` | `megaphone` | `tab-profile` | «Партнёры» `badge`, «Инвайты» `key` |

Rail tiles are lilac when active, so the rail-only items may use moderate or unsafe art. Labels and routes: §6.3.

### §4.8 Category art (shared by student interests and initiative categories)
One list serves onboarding interests [F1.1], initiative categories [F2.1] and the "Для тебя" matching on Home. The column or enum that stores the key is owned by docs/03; the keys below are the design keys.

| Key | RU | KK | EN | Art |
|---|---|---|---|---|
| `ecology` | Экология | Экология | Ecology | `seedling` |
| `helping` | Помощь людям | Адамдарға көмек | Helping people | `lifering` |
| `animals` | Животные | Жануарлар | Animals | `medal-heart` (interim for `paw`) |
| `science` | Наука и ресерч | Ғылым және зерттеу | Science & research | `lightbulb` |
| `it` | IT и роботы | IT және робототехника | IT & robotics | `tablet` |
| `sport` | Спорт | Спорт | Sport | `ball` |
| `art` | Искусство и дизайн | Өнер және дизайн | Art & design | `highlighter` |
| `media` | Медиа | Медиа | Media | `megaphone` |
| `health` | Здоровье | Денсаулық | Health | `stethoscope` |
| `education` | Образование и наставничество | Білім және тәлімгерлік | Education & mentoring | `book` |
| `city` | Город и сообщество | Қала және қауымдастық | City & community | `globe` |
| `business` | Предпринимательство | Кәсіпкерлік | Entrepreneurship | `chart-card` |

Every category art is `safe` or `moderate`, so it works as a 212 hero on violet and as a 40 tile on lilac.

### §4.9 Avatar presets and medals
**Avatar presets** (no photo avatars for students [N9]; teachers and committee pick from the same set or use initials): `rocket`, `lightbulb`, `compass`, `sneaker`, `sun`, `cloud`, `summit`, `party`, `blocks`, `target`, `book`, `cake`. All `safe`, because the avatar circle is violet and small. Default = initials on violet.

**Medals** (private to the student; shown in Profile on mist; motivation rules §8.1):
| Medal | RU | KK | EN | Trigger | Art |
|---|---|---|---|---|---|
| first step | Первый шаг | Алғашқы қадам | First step | first confirmed attendance | `medal` |
| 10 hours | 10 часов | 10 сағат | 10 hours | 10 confirmed hours | `medal-check` |
| 25 hours | 25 часов | 25 сағат | 25 hours | 25 confirmed hours | `medal-star` |
| 50 hours | 50 часов | 50 сағат | 50 hours | 50 confirmed hours | `rosette` |
| 100 hours | 100 часов | 100 сағат | 100 hours | 100 confirmed hours | `crown` |
| sent | Отправлено | Жіберілді | Sent | first work submitted | `document` |
| reviewed | Проверено | Тексерілді | Reviewed | first work reviewed | `badge` |
| in a team | В команде | Командада | In a team | accepted into a team or first member joined | `puzzle` |
| hackathon | Хакатон | Хакатон | Hackathon | first hackathon final submission | `trophy` |
| first certificate | Первая грамота | Алғашқы мадақтама ⚑ | First certificate | first certificate issued | `gem` |

### §4.10 Alt-text policy
| Image | `alt` |
|---|---|
| 3D art anywhere (heroes, tiles, rows, tabs, empty states, medals, avatar presets) | `""` (decorative). Never describe the clay object; the words next to it carry the meaning |
| Logo | «Qadam»; as a link «Qadam — на главную» / «Qadam — басты бетке» / "Qadam — home" |
| QR codes | «QR-код участника» / «Қатысушының QR-коды» / "Participant QR code"; coupon: «QR-код купона» / «Купонның QR-коды» / "Coupon QR code". Coupon and certificate QRs always show their human-readable code next to them; the participant QR shows the holder's display name and grade instead, because its token has no typeable short form (docs/03 §17.1) |
| Partner seals | «Печать {partner}» / «{partner} мөрі» / "{partner} seal" |
| Certificate preview | «Грамота: {title}, {date}» / «Мадақтама: {title}, {date}» / "Certificate: {title}, {date}" |
| Images in a student's work | «Изображение к работе «{title}», {n} из {m}» (a per-image description field is Stage 2) |
| Charts and sparklines | `role="img"` plus an `aria-label` that states the numbers |

### §4.11 Missing art and image-generation prompts
New art is generated in the Fammy clay style, exported as **1024 × 1024 PNG with transparency**, saved to `assets/art/<file>.png`, converted by `scripts/convert-art.mjs` into `public/art/<file>.webp` (§4.2), added to `src/config/art.ts` with its measured class, and only then referenced. Until then the interim ships.

| Priority | Source file (`assets/art/`) | Needed for | Interim |
|---|---|---|---|
| P0 | `teen-duo.png`, `teen-girl.png`, `teen-boy.png` | portal panel, onboarding done, Home hero and desktop panel, celebrations | `stairs`, `party` |
| P0 | `buffet-tray.png` | `/go` hero, coupon info, presenter support | `gift` |
| P0 | `qr-tile.png` | scanner explainer, «Сканер» rows, Home scanner state | `pegboard` |
| P1 | `certificate-scroll.png` | first-certificate celebration, verify desktop panel | `rosette` |
| P1 | `teacher.png` | teacher onboarding and pending, teacher desktop panel | `clipboard`, `hourglass` |
| P1 | `tab-volunteer.png` | student tab 2 (white-dominant, `safe`) | `sneaker` |
| P2 | `paw.png` | `animals` category | `medal-heart` |
| P2 | `paper-plane.png` | Telegram rows and promo | `phone` |

**Shared style block. Prepend it to every prompt:**
> Premium 3D clay-style render that matches an existing icon set (a violet megaphone, a clipboard, a calendar). Soft-touch matte plastic with a gentle satin sheen, chunky rounded bevels on every edge, smooth subdivision surfaces, no outlines, no texture noise. No text, letters, numbers, logos or watermarks anywhere. Palette strictly: brand violet #5B52FF (main colour), deep violet #3F37CC (shadow side only), lilac #DCDAFF and pale lilac #EEEDFF (secondary parts), pure white #FFFFFF (paper, highlights). Characters may add natural skin and hair tones and light-blue denim; no other hues (no red, green, yellow or orange). Soft studio lighting: a large soft key light from the upper left, a faint fill from the right, soft ambient occlusion in creases, no hard shadows, no floor, no cast shadow. Camera: three-quarter view, about 25° off the front and 15° above. Subject centred, filling about 80 % of a 1024 × 1024 square. Transparent background, PNG with alpha.

1. **`teen-girl`** — «A 15-year-old Kazakh schoolgirl volunteer, Central Asian features, a warm confident smile, dark brown hair in a low ponytail, an oversized plain violet hoodie (#5B52FF, no print), light-blue straight jeans, white sneakers with violet laces, a blank lilac lanyard badge. Full body, relaxed standing pose, right hand waving, facing three-quarter left. Stylised animated-film look with realistic teen proportions (head about 1/6.5 of body height), modest and age-appropriate, natural face.» Then three variants: jumping with both arms up; holding a phone with a blank white screen; head-and-shoulders crop.
2. **`teen-boy`** — «A 15-year-old Kazakh schoolboy, Central Asian features, a friendly grin, short neat black hair, the same plain violet hoodie (#5B52FF), light-blue jeans, white sneakers, a lilac backpack on one shoulder, holding a small white tablet with a blank violet screen. Full body, facing three-quarter right, the same proportions and style as the girl so they can stand together.» Variants: thumbs up; carrying a small seedling in a white pot; head-and-shoulders crop.
3. **`teen-duo`** — «The girl and the boy from the previous renders standing side by side, shoulders slightly turned toward each other, the girl waving and the boy giving a thumbs up, both full body, same lighting and camera.»
4. **`teacher`** — «A friendly Kazakh woman teacher in her late thirties, a neat low bun, small round glasses, a lilac cardigan (#DCDAFF) over a white blouse, violet trousers (#5B52FF), white shoes, holding a violet clipboard with a white sheet against her chest, a calm encouraging smile. Full body, three-quarter left, the same stylisation and proportions as the students.» Variant: waving with the clipboard lowered.
5. **`buffet-tray`** — «A school canteen tray, a rounded rectangle in lilac (#DCDAFF) with a raised rim, holding a fluffy white bun with a violet glaze swirl, a white paper cup with a violet lid and a white straw, and a small lilac apple with a violet leaf. Cheerful and appetising, three-quarter top view.»
6. **`qr-tile`** — «A thick rounded-square tile like a chunky app icon (corner radius about 22 % of the side), a white body with a soft lilac rim. The top face shows a stylised QR-like mosaic: raised rounded violet (#5B52FF) squares on a 7 × 7 grid with three larger rounded finder squares in the corners. Decorative, not scannable. Slight tilt.»
7. **`certificate-scroll`** — «A certificate scroll, thick white paper with a soft lilac edge, half unrolled, tied with a violet (#5B52FF) satin ribbon, with a round deep-violet seal embossed with a simple five-point star hanging from the ribbon. No writing on the paper, only three soft lilac lines suggesting text.» Variant: fully rolled with the ribbon bow.
8. **`tab-volunteer`** — «A white open hand, palm up, holding a small glossy violet (#5B52FF) heart; white-dominant so it stays visible on a violet background; simple chunky shapes readable at 28 px.»
9. **`paw`** — «A single chunky white animal paw print as a soft 3D object with lilac pads, slightly tilted.»
10. **`paper-plane`** — «A folded white paper plane with lilac shading on the folds and a small violet stripe on one wing, flying up and to the right.»

Accept a render only if: on #5B52FF it reads as `safe` or `moderate` (characters and the tray may be `moderate`; `tab-volunteer` and `qr-tile` must be `safe`); its edge rounding matches `megaphone.png` at 96 px; it is trimmed to a square with about 8 % padding; and it has no text or logos.

---

## §5 Components

### §5.0 Conventions for every component
1. **Files** (docs/03 §3.1). Primitives live in `src/components/ui/<kebab-name>.tsx`; shell parts and layouts in `src/components/shell/`; PWA parts in `src/components/pwa/`; domain components in `src/components/<area>/` (the scanner, its hook `use-qr-scanner.ts` and the parser `parse-scan-payload.ts` in `qr/`). One component per file, exported in PascalCase (`button.tsx` exports `Button`). `src/components/ui/index.ts` re-exports the kit.
2. **Server first.** Components without state or effects stay server-compatible. Components marked *client* start with `'use client'`.
3. **Props.** Native props pass through (`...rest`), including `data-testid` (AGENTS.md) and `className` for layout only (margin, width, grid placement). Colours, radii and type come from the component, never from a caller's class.
4. **Strings.** No hard-coded UI text. Content strings arrive through props; built-in microcopy (Назад, Закрыть, Загрузка…) comes from the `ui` message namespace (§8.9).
5. **States.** Default · hover (pointer devices only) · pressed (fill one step darker and `scale(.98)` for 80 ms, `motion-safe:`) · focus-visible (§2.12) · disabled (opacity .4, no pointer events; when the control must explain itself use `aria-disabled` and a visible reason) · loading (label kept for width, `Spinner` centred, `aria-busy`, repeat taps ignored) · error.
6. **Targets** are at least 44 × 44. Smaller visuals (chips, `sm` buttons, glyphs) extend their hit area with a transparent `::before`.
7. **No fixed heights** on anything that holds text: `min-h-*`, so Kazakh labels wrap instead of overflowing.
8. **Coloured containers** set `data-surface` (`violet`, `ink`, `success`, `danger`, `warning`) so focus rings turn white.
9. **Violet containers check their art.** `HeroBlock`, `Avatar`, `TabBar`, `EmptyState`, `MomentLayout`, `HackathonCard` and `CertificateCard` call `assertArtOnViolet(name, size)` (§4.3): it throws in development and logs in production.

### §5.0.1 Index
Phase = the prompt that builds it first. P1 builds the whole generic kit and the shells.

| Component | File | § | Phase |
|---|---|---|---|
| `Logo`, `Mark` | ui/logo.tsx | §3.3 | P1 |
| `Art` | ui/art.tsx | §5.1.2 | P1 |
| `Glyph` | ui/glyph.tsx | §5.1.3 | P1 |
| `RepsPattern` | ui/reps-pattern.tsx | §5.1.4 | P1 |
| `HeroBlock` | ui/hero-block.tsx | §5.1.5 | P1 |
| `VisuallyHidden`, `SkipLink` | ui/visually-hidden.tsx, ui/skip-link.tsx | §5.1.6–7 | P1 |
| `Button`, `IconButton`, `TextLink` | ui/button.tsx, ui/icon-button.tsx, ui/text-link.tsx | §5.2.1–3 | P1 |
| `GoogleButton` | ui/google-button.tsx | §5.2.4 | P1 (UI), P2 (working) |
| `AppHeader`, `ActionBar`, `TabBar`, `Rail` | shell/app-header.tsx, shell/action-bar.tsx, shell/tab-bar.tsx, shell/rail.tsx | §5.3.1–4 | P1 |
| `PublicTopBar`, `LanguageSwitcher` | shell/public-top-bar.tsx, shell/language-switcher.tsx | §5.3.5–6 | P1 |
| `SegmentedControl`, `StepProgress` | ui/segmented-control.tsx, ui/step-progress.tsx | §5.3.7–8 | P1 |
| `Sheet`, `Dialog`, `ConfirmSheet`, `Menu` | ui/sheet.tsx, ui/dialog.tsx, ui/confirm-sheet.tsx, ui/menu.tsx | §5.4.1–4 | P1 |
| `Toast` (+ `useToast`, `Toaster`) | ui/toast.tsx | §5.4.5 | P1 |
| `Notice`, `PromoCard` | ui/notice.tsx, ui/promo-card.tsx | §5.4.6–7 | P1 |
| `InstallPrompt`, `OfflineBanner` | pwa/install-prompt.tsx, pwa/offline-banner.tsx | §5.4.8–9 | P1 |
| `Skeleton`, `Spinner` | ui/skeleton.tsx, ui/spinner.tsx | §5.4.10–11 | P1 |
| `EmptyState`, `StatusScreen` | ui/empty-state.tsx, ui/status-screen.tsx | §5.4.12–13 | P1 |
| `CelebrationScreen` | ui/celebration-screen.tsx | §5.4.14 | P3 |
| `TextField`, `TextArea`, `SearchField`, `SelectField`, `DateTimeField` | ui/text-field.tsx … | §5.5.1–2, §5.5.4–6 | P1 |
| `CodeField` | ui/code-field.tsx | §5.5.3 | P2 |
| `Stepper`, `Toggle`, `Checkbox` | ui/stepper.tsx, ui/toggle.tsx, ui/checkbox.tsx | §5.5.7–9 | P1 |
| `OptionRow`, `ChoiceTile`, `NumberTile` | ui/option-row.tsx, ui/choice-tile.tsx, ui/number-tile.tsx | §5.5.10–12 | P1 |
| `Chip`, `ChipGroup` | ui/chip.tsx, ui/chip-group.tsx | §5.5.13–14 | P1 |
| `FileDrop`, `FileRow` | ui/file-drop.tsx, ui/file-row.tsx | §5.5.15–16 | P4 |
| `ErrorSummary` | ui/error-summary.tsx | §5.5.17 | P1 |
| `Card`, `ListRow`, `SettingsSection`, `SectionHeader` | ui/card.tsx, ui/list-row.tsx, ui/settings-section.tsx, ui/section-header.tsx | §5.6.1, §5.6.7–9 | P1 |
| `SummaryCard`, `ActivityStrip`, `Ring`, `ProgressBar` | ui/summary-card.tsx, ui/activity-strip.tsx, ui/ring.tsx, ui/progress-bar.tsx | §5.6.2, §5.6.4–6 | P1 (P3 wires data) |
| `StatTile` | ui/stat-tile.tsx | §5.6.3 | P2 (minimal), P5 (extends) |
| `Tag`, `StatusPill` | ui/tag.tsx, ui/status-pill.tsx | §5.6.10–11 | P1 |
| `Avatar`, `AvatarStack` | ui/avatar.tsx | §5.6.12–13 | P1 |
| `VerifiedBadge`, `StatusTimeline`, `PartnerSeals` | ui/verified-badge.tsx, ui/status-timeline.tsx, ui/partner-seals.tsx | §5.6.14–15, §5.6.17 | P4 |
| `MedalGrid` | profile/medal-grid.tsx | §5.6.16 | P7 |
| `LiveCounter` | ui/live-counter.tsx | §5.6.18 | P6 |
| `EventCard`, `AttendanceRow` | volunteer/event-card.tsx, volunteer/attendance-row.tsx | §5.7.1, §5.7.17 | P3 |
| `FilterBar`, `FilterSheet` | ui/filter-bar.tsx, ui/filter-sheet.tsx | §5.7.13–14 | P3 |
| `QRCard` | qr/qr-card.tsx | §5.7.7 | P3 |
| `NotificationItem` | notifications/notification-item.tsx | §5.7.12 | P3 |
| `WorkCard`, `FilePreview` | works/work-card.tsx, works/file-preview.tsx | §5.7.2, §5.7.18 | P4 |
| `TeamCallCard`, `HackathonCard` | teams/team-call-card.tsx, hackathons/hackathon-card.tsx | §5.7.3–4 | P4 |
| `StudentCard`, `DataTable`, `ReviewPanel` | committee/student-card.tsx, ui/data-table.tsx, works/review-panel.tsx | §5.7.5, §5.7.15–16 | P5 (`DataTable`: P2 builds a minimal version, P5 extends it) |
| `CouponCard` | launch/coupon-card.tsx | §5.7.8 | P6 |
| `ScannerView` (+ `useQrScanner`, `parseScanPayload`), `ScanResult` | qr/scanner-view.tsx, qr/use-qr-scanner.ts, qr/parse-scan-payload.ts (docs/03 §17.4–17.5), qr/scan-result.tsx | §5.7.9–10 | P3 (attendance mode) / P6 (coupon mode, results) |
| `CertificateCard` | certificates/certificate-card.tsx | §5.7.6 | P5 (P7 adds PDF, copy link, QR) |
| `ShareCard` | profile/share-card.tsx | §5.7.11 | P7 |
| `AppShell`, `FocusedShell`, `PublicShell` | shell/app-shell.tsx, shell/focused-shell.tsx, shell/public-shell.tsx | §6.2, §6.9 | P1 |
| `SplitLayout`, `BentoGrid`, `DetailLayout`, `MasterDetail`, `MomentLayout` | shell/split-layout.tsx … | §6.5–6.8, §6.10 | P1 |

### §5.1 Brand and foundations

#### §5.1.1 `Logo`, `Mark`
Specified in §3.3.

#### §5.1.2 `Art`
Renders one 3D WebP from `public/art/` (§4).
- **Props:** `name: ArtName`, `size: ArtSize`, `off?: boolean`, `priority?: boolean`, `float?: boolean`, `className?`.
- **Render:** `next/image` with `src={artSrc(name, off)}`, `width = height = size`, `unoptimized`, `alt=""`, `draggable={false}`. `off` uses the `-off` file when it exists, otherwise adds `art-off`. `priority` sets `loading="eager"` and `fetchPriority="high"` (hero art on Home, portal and `/go`); everything else is lazy. `float` adds `motion-safe:animate-float` and is allowed only on moment screens.
- **A11y:** always decorative. Never pass an alt text.

#### §5.1.3 `Glyph`
Line icons for controls. Wraps `lucide-react` (pin the version in P1; it is not covered by the stack research) so the icon set can be swapped in one file.
- **Props:** `name: GlyphName`, `size?: 16 | 20 | 24` (default 24), `className?`.
- **Render:** stroke 2, round caps and joins, `currentColor`, `aria-hidden="true"`; the control that holds it carries the accessible name.
- **GlyphName** (semantic names; P1 maps each to one lucide icon): `back`, `close`, `chevron-right`, `chevron-down`, `plus`, `minus`, `search`, `bell`, `globe`, `filter`, `share`, `more`, `check`, `check-circle`, `x-circle`, `alert`, `info`, `clock`, `hourglass`, `pencil`, `send`, `lock`, `eye`, `eye-off`, `external`, `download`, `copy`, `link`, `code`, `play`, `upload`, `trash`, `star`, `star-filled`, `map-pin`, `calendar`, `users`, `camera`, `torch`, `keyboard`, `wifi-off`, `refresh`, `sign-out`, `sound-on`, `sound-off`, `qr-off`, `settings`.

#### §5.1.4 `RepsPattern`
- **Props:** `scale: 'sm' | 'md' | 'lg'`, `quiet?: 'none' | 'bottom' | 'start' | 'end' | 'center'`.
- **Render:** `<div aria-hidden className="pattern-reps reps-{scale} reps-quiet-{quiet} absolute inset-0 -z-10" />`. The parent must be `relative isolate overflow-hidden bg-violet` with `data-surface="violet"` (§3.5).

#### §5.1.5 `HeroBlock`
Fammy's "Picture" block: the violet top of archetype A.
- **Props:** `art: ArtName`, `size: 'hero' | 'compact'`, `header?: ReactNode` (an `AppHeader` with `tone="violet"`), `anchor?: 'center' | 'bottom'` (characters sit on the bottom edge when they exist), `loading?: boolean`.
- **Sizes (mobile):** `hero` = `h-hero` (264) + `--safe-top`: header 44, then a 220 stage with the art at 212, 8 px below the header (Fammy Today). `compact` = `h-hero-compact` (208) + `--safe-top`: header 44 with `StepProgress`, art 124.
- **Tablet (768–1199):** a `rounded-sheet` violet card 280 tall at the top of the column, art 212.
- **Desktop (≥ 1200):** not rendered; the page uses `SplitLayout` (§6.5) or `DetailLayout` (§6.7), which take the same `art`.
- **Surface:** `bg-violet`, `RepsPattern scale="md"`, `data-surface="violet"`. Checks the art with `assertArtOnViolet`.
- **Loading:** the art slot shows a circle of `violet-tint` at 60 % of the art size with `motion-safe:animate-pulse-soft`.
- **A11y:** decorative. The screen's `h1` sits in the white words block below.

#### §5.1.6 `VisuallyHidden`
A `span` with Tailwind's `sr-only`. Used for hidden prefixes («Новое:»), loading labels and table captions.

#### §5.1.7 `SkipLink`
The first focusable element in every shell: «Перейти к содержимому» / «Мазмұнға өту» / "Skip to content" → `#main`. Hidden until focused, then an ink pill at the top-left (16, 16) at `z-(--z-skip)`.

### §5.2 Actions

#### §5.2.1 `Button`
Fammy *Button / Ink, White, Soft, Ghost* (Fammy's violet button belongs to its option A layouts; Qadam follows option C and does not use it).
- **Anatomy:** pill · optional leading or trailing `Glyph` 20 · label (never truncated; wraps to two lines) · `Spinner` 20 while loading.
- **Props:** `variant: 'ink' | 'white' | 'soft' | 'ghost'` (default `ink`), `size: 'lg' | 'md' | 'sm'` (default `lg`), `block?`, `loading?`, `icon?: GlyphName`, `iconRight?: GlyphName`, `href?` (renders `next/link`), `type`, `tone?: 'onViolet'` (ghost only).

| Variant | Fill / text | Hover · pressed | Where |
|---|---|---|---|
| `ink` | ink / white | `ink-hover` | the one primary action on white (§1.2) |
| `white` | white / ink | lilac | the primary on violet and semantic surfaces; the secondary on mist cards |
| `soft` | mist / ink | line | secondary actions on white |
| `ghost` | none / muted (white with `tone="onViolet"`) | text turns ink | dismiss, skip, «Отмена», under a primary |

| Size | Min height | Padding x | Radius | Label |
|---|---|---|---|---|
| `lg` | 56 | 24 | `rounded-pill` | `text-body-strong` |
| `md` | 48 | 20 | `rounded-full` | `text-label font-semibold` |
| `sm` | 36 (hit area 44) | 16 | `rounded-full` | `text-small-strong` |
| `ghost` (any size) | 44 | 16 | `rounded-full` | `text-label` |

- **States:** pressed = hover colour + `scale(.98)`. Loading: label hidden but kept for width, `Spinner` (white on ink; ink on white and soft), `aria-busy="true"`, visually hidden «Загрузка…», repeat taps ignored. Submit buttons are never disabled to signal invalid input; the form validates on submit (§9).
- **A11y:** native `<button>` or `<a>`. Icon-only actions use `IconButton`.

#### §5.2.2 `IconButton`
Fammy *icon/back, icon/close*, the lilac play circle, the ink send circle.
- **Props:** `glyph: GlyphName`, `label: string` (required; becomes `aria-label`), `variant: 'plain' | 'soft' | 'ink' | 'white' | 'lilac' | 'onViolet'`, `size: 'md' | 'sm'`, `badge?: boolean`, `pressed?: boolean`, `href?`.
- **Visual:** hit area always 44 × 44. `plain`: glyph 24, hover shows a 40 mist circle. `soft` / `ink` / `white` / `lilac`: a 40 circle with a 20 glyph (`lilac` = lilac fill, violet-press glyph). `onViolet`: white glyph, hover violet-press circle. `sm`: a 32 circle with a 16 glyph.
- **Badge:** 8 px ink dot with a 2 px white ring at the top-right (on violet: white dot, violet ring). The badge adds to the name: «Уведомления, есть новые».
- **A11y:** `pressed` sets `aria-pressed` (shortlist star, torch, sound).

#### §5.2.3 `TextLink`
Fammy's "Review" link in the last-session card.
- **Props:** `href`, `tone: 'violet' | 'violet-press' | 'white'`, `external?`.
- **Visual:** `text-label font-semibold`; `violet` on white and mist, `violet-press` on lilac, `white` on violet. Underline on hover and focus.
- **External:** a 16 `external` glyph, `target="_blank"`, `rel="noopener noreferrer"`, and a visually hidden «(откроется в новой вкладке)».

#### §5.2.4 `GoogleButton`
- **Visual:** `Button` `lg` `block`, ink fill, white label «Продолжить с Google» / «Google арқылы жалғастыру» / "Continue with Google", leading 24 px white circle holding Google's official multicolour "G" (18 px, inline SVG from Google's branding kit, `aria-hidden`).
- **Behaviour:** loading until the redirect. Inside in-app browsers that block Google (the apps flagged by the docs/04 §3.6 rules, first-party `inAppStatus`, docs/03 R27) the tap opens the open-in-browser sheet (§7.2) instead, because Google OAuth does not work there (research ruling).
- **Branding:** the ink (dark) style is **UNVERIFIED** against Google's guidance (owner item §0.3 #3). If it fails, switch to `variant="white"` with a 1 px `line` border; nothing else changes.

### §5.3 Navigation

#### §5.3.1 `AppHeader` (*client*)
Fammy *Header / Nav*, 44 tall.
- **Props:** `variant: 'root' | 'pushed' | 'focused'`, `title: string`, `tone: 'white' | 'violet'`, `back?: string | true`, `close?: string`, `actions?: ReactNode` (≤ 2 `IconButton`s), `progress?: { total: number; current: number }`.
- **Bar:** min-h 44 + `--safe-top`, padding-x 12, `IconButton`s at the edges.
- **`root`** (tab roots): left `Logo size="sm"`; right, for signed-in roles: bell (badge, → `/notifications`) and `LanguageSwitcher variant="compact"` (docs/01 §4.5); a search `IconButton` («Поиск» → `/search`) is an optional `actions` item. Below the bar a large title block (`text-title`, padding-x 24) is the page `h1`, except on hero roots (Home, Profile) where the `h1` sits in the words block.
- **`pushed`** (detail pages): back «Назад» on the left; a centred `text-body-strong` title fades in once the page `h1` scrolls under the bar; ≤ 2 actions on the right (share, more).
- **`focused`** (flows without the tab bar): back or close on the left, `StepProgress` in the middle when `progress` is set, nothing on the right.
- **Tones:** `violet` sits transparent over a `HeroBlock` with white glyphs; when the hero leaves the viewport the sticky bar turns white with a 1 px `line` bottom border and ink glyphs. `white` gains the 1 px line when content scrolls under it. Sticky at `z-(--z-sticky)`.
- **A11y:** `<header>`; the large title is the `h1`; the compact title is `aria-hidden` (it duplicates the `h1`).

#### §5.3.2 `ActionBar`
The sticky bottom action block (Fammy "action block").
- **Props:** `primary: ReactNode` (one `Button size="lg" block`), `secondary?: ReactNode`, `layout: 'stack' | 'split'`, `note?: string`.
- **Mobile:** `sticky bottom-0`, white, padding-x 24, padding-top 16 (12 with a ghost), padding-bottom 16 + `--safe-bottom`; min-h 72 (114 with a ghost under the primary); a 1 px `line` top border when content scrolls under it; `z-(--z-nav)`. `stack`: primary, then a ghost under it. `split`: soft and ink side by side, 50 % each (review screen). `note`: a `text-small text-muted` line above the buttons («Ученик получит грамоту автоматически.»).
- **≥ 768:** not sticky; renders inline at the end of the Split column or inside the `DetailLayout` aside.
- **A11y:** placed after the content inside `<main>`, so the focus order follows reading order.

#### §5.3.3 `TabBar` (*client*)
Fammy *Tab bar, style B*: the Split rule in miniature.
- **Props:** `items: NavItem[]` (exactly 4, from `src/config/nav.ts`, §6.3). The active item comes from the route rules in §6.3.
- **Bar:** min-h 68 + `--safe-bottom`, white, 1 px `line` top border, padding 6 8 4, four equal columns, fixed to the bottom at `z-(--z-nav)`. Hidden at ≥ 768 and in focused flows (§6.2).
- **Tab:** tile 54 × 36 `rounded-tile` with the icon at 28, 4 px gap, label `text-tab`.
  - active: violet tile, full-colour icon, ink label.
  - inactive: no tile, `-off` icon (§4.5), `muted` label.
  - pressed: the tile scales to .94; inactive tiles flash mist for 80 ms.
- **Badge:** 8 px ink dot with a 2 px white ring at the tile's top-right (−2, −2). Never a number.
- **Behaviour:** tapping the active tab scrolls the page to the top.
- **A11y:** `<nav aria-label="Основное меню">` («Негізгі мәзір» / "Main menu"), links with `aria-current="page"`, the badge in the name («Проекты, есть новое»), focus ring around the whole column (radius 16).

#### §5.3.4 `Rail` (*client*)
Fammy *Rail*: the same places as the tab bar, from 768 px.
- **Bar:** `w-rail` (88), full height, white, 1 px `line` right border, fixed left, `z-(--z-nav)`. `<main>` gets `md:pl-rail`.
- **Top:** `Mark` 24 tall, centred, 24 from the top, linking to the role home.
- **Items** from y 88 with an 8 gap: tile 64 × 60 `rounded-tile` with the icon at 28 and a `text-tab` label. Active: **lilac** tile, full-colour icon, ink label. Inactive: `-off` icon, `muted` label; hover: mist tile. Places 1–3 and the rail-only items (§4.7) sit at the top; place 4 «Профиль» is pinned to the bottom (Fammy).
- **Footer**, from the bottom up: «Профиль» (`Avatar` 32 + label), the bell `IconButton` (badge; opens the notifications popover, §7.30), `LanguageSwitcher variant="compact"` (globe + short name).
- **A11y:** as `TabBar`.

#### §5.3.5 `PublicTopBar`
Fammy *Top bar / Landing*.
- **Props:** `tone: 'white' | 'overViolet'`, `links?: { href: string; label: string }[]`, `cta: 'signIn' | 'cabinet' | 'none'`.
- **Mobile:** min-h 56, padding-x 24: `Logo size="md"` · `LanguageSwitcher variant="compact"` · `Button size="sm"` ink «Войти» (white over violet), or «В кабинет» when signed in.
- **Desktop (≥ 1200):** min-h 80, content `max-w-landing`: logo · `text-label` links 32 apart («Витрина» → `/explore`, «Проверить грамоту» → `/verify`) · `LanguageSwitcher variant="inline"` · `Button size="md"` ink «Войти» / «В кабинет».
- **Behaviour:** sticky; `overViolet` is transparent with light logo and white links over a violet block and turns white with a 1 px bottom line after 8 px of scroll. On the portal `cta="none"` (the form is on the page).

#### §5.3.6 `LanguageSwitcher` (*client*) [N2]
- **Props:** `variant: 'compact' | 'inline'`, `tone: 'onWhite' | 'onViolet'`.
- **Locales:** `ru` «Русский» (short «Рус»), `kk` «Қазақша» («Қаз»), `en` «English» («Eng»). The locale code is `kk`, never `kz` (decisions).
- **`compact`:** pill min-h 36, padding-x 12, `globe` glyph 16 + short name. Opens a `Menu` (desktop) or `Sheet` (mobile) with three radio `OptionRow`s: each name in its own language with a `lang` attribute (`lang="kk"` on «Қазақша»), and a second line in the current UI language («Казахский»).
- **`inline`:** three pills min-h 32, padding-x 12, `text-small-strong`, gap 4. Active: ink pill with white text (on violet: white pill with ink text). Inactive: `muted` text (white on violet).
- **Behaviour:** calls the `setLocale` Server Action (cookie `NEXT_LOCALE` and `profiles.locale`, then `refresh()`; stack research §3). The URL never changes. Focus returns to the trigger.
- **A11y:** trigger `aria-label` «Язык интерфейса: Русский» / «Интерфейс тілі: Қазақша» / "Interface language: English".

#### §5.3.7 `SegmentedControl` (*client*)
Fammy *Segmented control*.
- **Props:** `options: { value: string; label: string; count?: number }[]` (2–4), `value`, `onChange`, `size: 'md' | 'sm'`, `semantics: 'tabs' | 'radio'`, `name?`.
- **Visual:** `md`: mist track min-h 44 `rounded-full` padding 4; segments min-h 36, `text-label`; active = ink pill with white label; inactive = ink label. `sm`: track 36, segments 28, `text-small-strong`. Counts read «Работы · 7».
- **Behaviour:** the pill slides in 160 ms (`motion-safe:`). Labels wrap to two lines instead of truncating. When it switches lists it syncs to `?seg=` so Back restores it.
- **A11y:** `tabs` = `tablist` / `tab` with `aria-selected`, roving tabindex and arrow keys; `radio` = `radiogroup`.

#### §5.3.8 `StepProgress`
Fammy progress dashes.
- **Props:** `total`, `current`, `tone: 'onViolet' | 'onWhite'`.
- **Visual:** dashes 4 tall, radius 2, gap 4, filling the space between the back button and the right padding. On violet: done and current = white, to-do = white at 32 %. On white: done = ink, to-do = `line`.
- **A11y:** `role="progressbar"`, `aria-valuemin=1`, `aria-valuemax={total}`, `aria-valuenow={current}`, `aria-valuetext` «Шаг 2 из 6» / «2-қадам, барлығы 6» ⚑ / "Step 2 of 6".

### §5.4 Overlays and feedback

#### §5.4.1 `Sheet` (*client*)
Fammy *Sheet / Confirm*.
- **Props:** `open`, `onClose`, `title`, `art?: ArtName` (64), `description?`, `children`, `footer?`, `size: 'auto' | 'tall'`, `dismissible = true`.
- **Visual:** native `<dialog>` opened with `showModal()` (it renders in the browser's top layer). White, top corners `rounded-sheet`, padding 28 24 (24 + `--safe-bottom`), gap 14, `shadow-sheet`; the backdrop is `backdrop:bg-scrim`.
  - `auto`: art 64 left-aligned, title `text-title`, body `text-body text-muted`, actions stacked (primary `lg`, then a ghost 44 tall).
  - `tall` (filters, pickers, review): 90dvh, a header row with a `text-heading` title and a close `IconButton`, a scrolling body, a sticky footer with the actions.
- **Motion:** `animate-sheet-up` in; 200 ms `ease-exit` out; under reduced motion it appears in place.
- **≥ 768:** renders as `Dialog`.
- **A11y:** focus trap, Esc and an inert page come from `showModal()`; `aria-labelledby` points at the title; initial focus = the first field or the primary button; focus returns to the trigger on close.

#### §5.4.2 `Dialog` (*client*)
The same props plus `width: 480 | 640`. Centred, `rounded-sheet`, padding 32, `shadow-dialog`, `animate-fade-in`. Used from 768 px for every sheet.

#### §5.4.3 `ConfirmSheet` (*client*)
A `Sheet` (or `Dialog`) preset for confirmations.
- **Props:** `art: ArtName`, `title` (a question), `body` (the consequence), `confirmLabel` (an explicit verb: «Удалить работу», never «ОК»), `onConfirm` (async; the primary shows loading), `cancelLabel` (default «Отмена» / «Болдырмау» / "Cancel").
- **Rule:** the primary is ink, also for destructive actions; there are no red buttons. Irreversible actions say so: «Это нельзя отменить.» / «Мұны қайтару мүмкін емес.» / "This can't be undone."

#### §5.4.4 `Menu` (*client*)
- **Desktop:** a popover, white, `rounded-option`, `shadow-popover`, padding 8, `z-(--z-popover)`; items min-h 44, radius 12, `text-body`, hover mist; arrow keys, Esc and typeahead.
- **Below 768:** renders as a `Sheet` with `ListRow`s.
- **Used for:** «···» actions, sort pickers, the compact language switcher, the desktop notifications popover.

#### §5.4.5 `Toast` (*client*)
- **API:** `useToast()` returns `show({ message, tone, action, duration })`; `Toaster` renders the region once per shell.
- **Props:** `tone: 'neutral' | 'success' | 'error'`, `action?: { label: string; onClick: () => void }` (e.g. «Отменить»), `duration` (4 s; 6 s with an action; errors 8 s or until dismissed).
- **Visual:** ink pill, radius 28, min-h 48, padding 12 20, `text-label` white, `shadow-toast`, `z-(--z-toast)`. Leading 20 circle: success fill with a white check, or danger fill with a white cross; none for neutral. The action is a white `TextLink`.
- **Position:** mobile: centred, max-width 342, 12 above the tab bar or the `ActionBar`. Desktop: bottom-left, 24 from the rail. At most two stacked, newest on top.
- **A11y:** `role="status"` (errors `role="alert"`); never takes focus. An important action never lives only in a toast.

#### §5.4.6 `Notice`
Derived from Fammy's honest footnotes and its AI summary card.
- **Props:** `tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger'`, `title?`, `children` (body), `action?: ReactNode`, `art?: ArtName` (40; otherwise a 20 glyph).
- **Visual:** `rounded-option`, padding 16, gap 12. neutral = mist + ink; info = lilac, `violet-press` title, ink body; success / warning / danger = their soft background with their `*-ink` text.
- **Used for:** teacher feedback, «Аккаунт ждёт подтверждения», «Акция прошла», privacy explanations, the committee first-visit notice, server errors in forms.
- **A11y:** `role="status"`; `role="alert"` when it appears after a submit.

#### §5.4.7 `PromoCard`
- **Props:** `art: ArtName`, `title`, `body?`, `action: { label: string; href?: string; onClick?: () => void }`, `onDismiss?`.
- **Visual:** lilac `rounded-card`, padding 18, art 40 on the left, title `text-body-strong`, body `text-small text-muted`, the action as a `violet-press` `TextLink` (never an ink button, so it never competes with the screen's primary), an optional close `IconButton` «Скрыть».
- **Used for:** Telegram linking, PWA install, «Закончи профиль — 30 секунд», coordinator shift notes. Dismissal is stored per device.

#### §5.4.8 `InstallPrompt` (*client*) [U1]
- A `PromoCard` with art `phone`: «Поставь Qadam на главный экран» / «Qadam-ды басты экранға қой» / "Add Qadam to your home screen", body «Откроется как приложение.» / «Қосымша сияқты ашылады.» / "It opens like an app.".
- Android and desktop Chromium: the action «Установить» / «Орнату» / "Install" triggers the browser's install prompt event. iOS Safari has no install event (stack research §7): the action «Как установить» / «Қалай орнату керек» / "How to install" opens a `Sheet` with two steps («Поделиться» → «На экран „Домой"») and the line «После установки войди ещё раз: приложение не видит вход из Safari.» / «Орнатқаннан кейін қайта кір: қосымша Safari-дегі кіруді көрмейді.» / "Sign in again after installing: the app doesn't share Safari's sign-in.".
- Shown after a meaningful moment (docs/03 §11.5): the first join, the first submitted work, or on `/me`; never on `/go`, `/scan` or `/me/coupon` (nor in any other focused flow), and only when not standalone (`standalone:hidden`). «Скрыть» hides it for 14 days (`localStorage` `qadam:install:dismissed_at`).

#### §5.4.9 `OfflineBanner` (*client*)
An ink strip min-h 36 under the header (sticky), white `text-label` «Нет сети» / «Желі жоқ» / "You're offline" with a `wifi-off` glyph. Appears on the `offline` event, hides on `online`. `role="status"`. Actions that need the network show the toast «Нет сети — попробуй, когда связь вернётся.» instead of failing silently.

#### §5.4.10 `Skeleton`
Mist blocks on white (white blocks on mist) in the final geometry: cards radius 24, rows 56 tall, text lines 14 tall with radius 7 at 60 % and 40 % width. `motion-safe:animate-pulse-soft`. Appears only after 300 ms so it never flashes. The container gets `aria-busy="true"` and a visually hidden «Загрузка».

#### §5.4.11 `Spinner`
Fammy spinner 56.
- **Visual:** a ring: track `line` (white at 30 % on coloured surfaces) with a 25 % arc in violet (white on coloured surfaces). Stroke 4 at 56, 2.5 at 20. Classes `animate-spin motion-keep`.
- **Sizes:** 20 inside buttons; 56 for full-screen waits with a `text-title` message below («Готовим файл…»).
- **A11y:** `role="status"` with a visually hidden label.

#### §5.4.12 `EmptyState`
Fammy empty state (11.3).
- **Props:** `art: ArtName`, `title`, `body?`, `action?: ButtonProps`, `size: 'screen' | 'section'`.
- **`screen`:** a violet tile 148 × 148 `rounded-sheet` with `RepsPattern scale="sm"` and the art at 96, centred; `text-title` centred (max-width 326); body `text-muted` centred; the action is the ink `lg` button pinned in the bottom action block above the tab bar. It is the only ink on the screen.
- **`section`:** a 96 tile with the art at 64 on the left, `text-heading` title, body, `soft` `md` button.
- **Copy:** the title states a fact and ends with a period («Пока нет работ.»); the body says what makes content appear (§8.7). Filtered lists with no results use `section` with «Сбросить фильтры».

#### §5.4.13 `StatusScreen`
Full-page system states that keep the caller's shell (the tab bar stays).
- **Props:** `kind: 'offline' | 'error' | 'notFound' | 'noAccess' | 'pending'`, `reason?: string`, `action?: ButtonProps`.
- **Render:** an `EmptyState size="screen"` with the fixed art and copy of §7.33. Guests get the `notFound` wording for hidden records, so the existence of a private record never leaks.

#### §5.4.14 `CelebrationScreen` (*client*)
A one-time moment (archetype C) for milestones: onboarding done, first join, work sent for review, first certificate.
- **Props:** `art: ArtName`, `title`, `body?`, `primary: ButtonProps`, `secondary?: ButtonProps`, `onClose`.
- **Visual:** a `MomentLayout` overlay at `z-(--z-fullscreen)`: Reps `md` with `quiet="bottom"`, art 280 with `motion-safe:animate-pop` once, `text-title-l` white title, `text-body` white body, white `lg` primary and a white ghost secondary.
- **Rule:** each milestone celebrates once per student (a server flag where the trigger is server-side, otherwise local storage), then lives quietly in Profile.
- **A11y:** `role="dialog"` `aria-modal="true"`; focus moves to the title (tabindex −1), then the primary; Esc = the secondary.

### §5.5 Inputs and selection

#### §5.5.1 `TextField`
Fammy *Text field*; the onboarding field (342 × 60).
- **Props:** `label`, `hint?`, `error?`, `optional?` (adds «(необязательно)»), `size: 'md' | 'xl'`, `prefix?`, `suffix?`, `counter?`, plus native input props (`type`, `inputMode`, `autoComplete`, `enterKeyHint`, `maxLength`, `name`).
- **Visual:** label above (`text-small text-muted`, gap 8). `md`: min-h 56, `rounded-field`, mist, padding-x 16, value `text-body`. `xl` (one question per screen): min-h 60, value `text-heading`. Placeholder `gray`, never a substitute for the label. Hint or error below (gap 6, `text-small`).
- **States:** focus = white fill + 2 px violet inset border. Error = 2 px danger inset border + `danger-ink` text with an `alert` glyph 16, `aria-invalid="true"`, `aria-describedby` pointing at the error. Disabled = opacity .5. Read-only = no fill + `lock` glyph. `contrast-more:` adds a 1 px gray border.
- **Password:** a trailing `IconButton` «Показать пароль» / «Скрыть пароль» with `aria-pressed`.

#### §5.5.2 `TextArea`
Same tokens as `TextField`. min-h 120 (four lines), padding 16, grows to 320 and then scrolls. The counter («120 / 5000», bottom-right, `text-small text-muted`) turns `danger-ink` past the limit and is announced politely.

#### §5.5.3 `CodeField` (*client*)
Masked entry for codes.
- **Props:** `mask: 'certificate' | 'coupon' | 'invite' | 'otp' | 'school'`, `label`, `error?`, `onComplete?`, `locked?` (read-only with the `lock` glyph while a rate limit holds).
- **Visual:** a `TextField size="xl"` with the value in `text-heading tabular-nums tracking-code`.
- **Masks:** `certificate` = `QDM-XXXX-XXXX` (prefix fixed); `coupon` = `XXXX-XXXX`; `invite` = `KOM-XXXX-XXXX` (fixed `KOM-` prefix, upper case, spaces dropped, no Crockford swaps: the SQL hashes the full typed string and the seed code `KOM-DEMO-0001` contains O); `otp` = six digits; `school` = the six-character school join code, no dash (docs/03 §5.9).
- **Input rules:** upper case; the dash is inserted after four characters; O → 0, I and L → 1, U rejected (Crockford base32; `certificate` and `coupon` masks only); pasting a full URL or code extracts the code. `otp` calls `onComplete` at six digits. `school` only upper-cases and drops spaces, with no character swaps: the server compares the code as typed, case and spaces ignored (the seed code `BINOM1` contains I and O).
- **Attributes:** `autoCapitalize="characters"`, `autoComplete="off"`, `spellCheck={false}`, `inputMode="text"`; `otp`: `autoComplete="one-time-code"`, `inputMode="numeric"`, `pattern="\d{6}"`.

#### §5.5.4 `SearchField` (*client*)
Fammy *Composer* (pill, mist, trailing icon).
- **Props:** `size: 'md' | 'lg'` (min-h 48 / 56), `trailing?: ReactNode` (a filter `IconButton`), `value`, `onChange`, `placeholder`.
- **Visual:** `rounded-full` mist; `search` glyph 20 `text-muted` at padding-left 16; a clear `IconButton` (sm, «Очистить») when it has a value.
- **Behaviour:** `type="search"`, `enterKeyHint="search"`, inside `<form role="search">`; debounce 300 ms; the result count is announced politely («Найдено: 12»).

#### §5.5.5 `SelectField` (*client*)
Looks like a `TextField size="md"` with a `chevron-down`. Opens a `Sheet` (mobile) or `Menu` (desktop) of radio `OptionRow`s, with a `SearchField` on top when there are more than 8 options (schools, students). The button shows the current value; `aria-haspopup="dialog"`.

#### §5.5.6 `DateTimeField`
Native `type="date"` and `type="time"` inputs styled as `TextField`, because native pickers are localised and accessible. Displayed values are formatted on the server in `Asia/Almaty` (§8.4). A range is two fields side by side (gap 12), stacked below 360 px.

#### §5.5.7 `Stepper` (*client*)
For places, hours and team size.
- **Props:** `value`, `min`, `max`, `step`, `label`, `unit`.
- **Visual:** a mist pill min-h 56 `rounded-pill`: [− `IconButton`] value `text-heading tabular-nums` + unit `text-label text-muted` [+ `IconButton`].
- **A11y:** a native `<input type="number" inputMode="numeric">` in the middle; buttons «Уменьшить» / «Увеличить», disabled at the bounds.

#### §5.5.8 `Toggle` (*client*)
Fammy toggles 52 × 32.
- **Visual:** track 52 × 32 `rounded-full`; knob 28, white, `shadow-knob`, slides in 160 ms. On = violet track. Off = mist track + 1.5 px `gray` inset border (§0.2 #4).
- **A11y:** `<button role="switch" aria-checked>`; in a row the row label names the switch. Changes apply immediately and confirm with the toast «Сохранено» / «Сақталды» / "Saved".

#### §5.5.9 `Checkbox`
24 × 24 `rounded-check`. Unchecked: white with a 1.5 px `gray` border. Checked: violet with a white 16 check. Indeterminate: violet with a white bar. Label `text-body`, gap 12; the whole row (min-h 44) is the target. A real `<input type="checkbox">`.

#### §5.5.10 `OptionRow`
Fammy *Option / Default, Option / Selected*.
- **Props:** `type: 'radio' | 'checkbox'`, `label`, `description?`, `art?: ArtName` (40), `value?` (text on the right), `tag?` (e.g. «Рекомендуем»), `checked`, `disabled`.
- **Visual:** min-h 68, `rounded-option`, padding-left 14, padding-right 16, gap 14; label `text-body-strong`; description `text-small text-muted`; the 24 control on the right: radio = 1.5 px `gray` ring, selected = violet disc with a white 14 check; checkbox = square (§5.5.9).
- **States:** default = white + 1 px `line` border; selected = lilac + 2 px violet border (the default reserves 2 px with a transparent border, so nothing shifts); hover (default only) = mist.
- **A11y:** a real input inside a `<label>`; the group is a `<fieldset>` whose `<legend>` is the question.

#### §5.5.11 `ChoiceTile`
Fammy *Choice tile* (2-column grid).
- **Props:** `variant: 'row' | 'stack'`, `label`, `art: ArtName`, `selected`, `multi?`.
- **`row`:** min-h 60, `rounded-option`, padding-x 14, gap 12, art 28, `text-label` (≤ 2 lines). Two columns (165 at 342, gap 12).
- **`stack`:** min-h 120, padding 16, art 40 top-left, `text-body-strong` bottom-left. Two columns.
- **States:** default = white + 1 px `line`; selected = lilac + 2 px violet border (plus a 20 check badge at the top-right when `multi`).
- **A11y:** as `OptionRow` (radio or checkbox inputs).

#### §5.5.12 `NumberTile`
Fammy age grid.
- **Props:** `value`, `selected`, `size: 'lg' | 'sm'`, `ariaLabel`.
- **`lg`:** min-h 74, `rounded-field`, mist, `text-title`; marks 1–5 sit in a row of five (62 × 62, gap 8).
- **`sm`:** 44 × 44, `rounded-tile`, `text-body-strong`; grades 5–11 fit one row of seven.
- **States:** selected = ink fill, white number; hover = `line`.
- **A11y:** a `radiogroup`; labels «Оценка 5» / «5 баға» / "Mark 5" and «9 класс» / «9-сынып» / "Grade 9" (§8.4).

#### §5.5.13 `Chip`
Fammy *Chip*.
- **Props:** `label`, `selected?`, `count?`, `glyph?`, `removable?`, `as: 'toggle' | 'radio' | 'link' | 'filterTrigger'`.
- **Visual:** min-h 36, padding-x 14, `rounded-full`, `text-label`. Default = mist / ink; selected = ink / white; hover = `line`. Hit area 44.
- **`removable`:** a 16 × with `aria-label` «Убрать фильтр «Офлайн»».
- **`filterTrigger`:** `filter` glyph + «Фильтры» + a count in a 20 white circle with an ink number while filters are active (the chip is then ink).

#### §5.5.14 `ChipGroup`
- **Props:** `selection: 'single' | 'multi' | 'none'`, `layout: 'wrap' | 'scroll'`, `legend`. Gap 8.
- **`scroll`:** one row, scroll-snap, `scrollbar-hidden`, 24 px edge fades, padding-x 24 so the chips line up with the page.
- **A11y:** a `radiogroup`, or a `group` of `aria-pressed` toggles, with a visually hidden legend.

#### §5.5.15 `FileDrop` (*client*) [F3.1, N4]
- **Props:** `accept` (the N4 list), `maxSizeMb` (20: the `work-files` bucket limit, docs/03 §9.1, below Supabase Free's 50 MB per file), `multiple`, `onFiles`, `onAddLink`.
- **Visual:** lilac `rounded-card`, padding 24, centred: art `document` 64 · `text-body-strong` «Добавь файлы» · `text-small text-muted` «PDF, DOCX, PPTX, XLSX, JPG, PNG, WebP · до {n} МБ» · `Button` soft `md` «Выбрать файлы» + ghost «Добавить ссылку».
- **Drag-over (desktop):** 2 px violet border, `lilac-2` fill, «Отпусти, чтобы добавить».
- **Errors** inline under the card: «Формат .mov не подходит. Добавь видео ссылкой.»; «Файл больше {n} МБ. Сожми его или добавь ссылкой.»
- **Images** are compressed in the browser before upload (stack research §14: `compressorjs` with `strict: false` and `retainExif: false`, EXIF and GPS stripped).
- **A11y:** the visible button triggers the hidden input; added files are announced («Добавлено файлов: 2»).

#### §5.5.16 `FileRow`
- **Props:** `kind: 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'image' | 'link' | 'video' | 'repo'`, `name`, `size?`, `url?`, `state: 'queued' | 'uploading' | 'done' | 'error'`, `progress?` (omit for indeterminate), `onOpen?`, `onRemove?`, `onRetry?`.
- **Visual:** min-h 64, `rounded-field`, mist (white on mist pages), padding-x 12, gap 12.
  - Leading 40 × 40 `rounded-badge`: documents = lilac with the type in `text-small-strong text-violet-press` (PDF · DOCX · PPTX · XLSX); images = a browser-made thumbnail; link = lilac + `link` glyph; video = art `play` 28 on lilac; repo = lilac + `code` glyph.
  - Name `text-label`, truncated in the middle so the extension stays; meta `text-small text-muted` («2,4 МБ», «youtube.com»).
  - Trailing by state: uploading = a 4 px `ProgressBar` + «48 %» (indeterminate when the upload method reports no progress) + cancel ×; done = open ↗ (+ remove × while editing); error = `danger-ink` «Не загрузилось» + `TextLink` «Повторить».
- **A11y:** a list item; buttons are named with the file («Открыть Отчёт.pdf»); progress is a `progressbar`.

#### §5.5.17 `ErrorSummary`
A `Notice tone="danger"` at the top of forms with more than four fields, shown after a failed submit: title «Проверь поля: {n}» / «Өрістерді тексер: {n}» / "Check {n} fields", then a list of links to each invalid field. `role="alert"`. Focus moves to the first invalid field, not to the summary (§9).

### §5.6 Display

#### §5.6.1 `Card`
- **Props:** `tone: 'mist' | 'white' | 'lilac' | 'violet'`, `padding: 18 | 24 | 32`, `radius: 'card' | 'sheet'`, `interactive?`, `pattern?: 'sm' | 'md' | 'lg'`, `quiet?`.
- **Tones:** mist = default on white pages; white = on mist pages (desktop bento), no border; lilac = notices, promos, team calls; violet = white text only, `data-surface="violet"`, with the pattern's quiet zone under small text.
- **`interactive`:** the whole card is clickable through a stretched title link (`after:absolute after:inset-0`); buttons inside sit above it (`relative z-10`). Hover: mist → `line`, white → 1 px inset `line` ring, violet → `violet-press`. Pressed: `scale(.99)`.
- **Rule:** never nest an interactive card inside another link.

#### §5.6.2 `SummaryCard` [F1.2]
Fammy *Summary card*.
- **Props:** `value`, `unit`, `label`, `progress?: { value: number; pending?: number; max: number; caption: string }`, `stats: { label: string; value: string | number }[]` (exactly 3), `action?` (a `TextLink`).
- **Visual:** mist `rounded-card`, padding 18, gap 14. Big number `text-title tabular-nums` with `text-label text-muted` unit and label on the same baseline («24 ч волонтёрства»). `ProgressBar` 6 tall: confirmed in violet, pending as a `lilac-2` segment; caption `text-small text-muted`. Three columns: `text-small text-muted` label over a `text-body-strong tabular-nums` value.
- **Rule:** counts confirmed hours only; pending hours are labelled as pending (§8.1).

#### §5.6.3 `StatTile` [F5.3]
Number `text-title` on mobile and `text-title-xl` on desktop, `tabular-nums`; label `text-label text-muted`; optional delta `text-small-strong text-violet` («+12 за неделю»); optional art 40. White text when placed on a violet card.

#### §5.6.4 `Ring`
Fammy *Rings*.
- **Props:** `value`, `max`, `size: 60 | 76`, `label`, `center?`.
- **Visual:** stroke 5 (60) or 6 (76), track `line`, violet arc with round caps from 12 o'clock clockwise; centre `text-heading tabular-nums`; label `text-small text-muted` under it. Full = a small check in the centre. Fills in 400 ms (`motion-safe:`).
- **A11y:** `role="img"`, `aria-label` «Места: 28 из 30».

#### §5.6.5 `ProgressBar`
6 tall (4 inside rows), `rounded-full`, track `line`, fill violet (4.20 against the track); optional second segment in `lilac-2` for pending values. Indeterminate: a 30 % segment sliding (`motion-safe:animate-indeterminate`); under reduced motion a static half bar plus text. `role="progressbar"` with values (no `aria-valuenow` when indeterminate).

#### §5.6.6 `ActivityStrip`
Fammy *Week strip*, used as this week's schedule (never as a streak).
- **Props:** `days: { date: string; state: 'confirmed' | 'planned' | 'none' }[]` (7), `today`, `title`, `href`.
- **Visual:** header row min-h 36: art `plan` 28 + `text-body-strong` title («На этой неделе: 3») + chevron, linking to the week's list. Seven pegs of 36 on a 51 pitch (32 below 360 px): confirmed = violet with a white 16 check; planned = lilac with a 6 px violet dot; none = mist; today = a 2 px ink ring around its state. Weekday letters (`text-small text-muted`) under each peg come from server-formatted names (§8.4).
- **A11y:** an `<ol>`; each day is labelled in full («Вт, 10 декабря: участие подтверждено»).

#### §5.6.7 `ListRow`
Fammy *Settings section* rows, *Plan row*, *Session row*.
- **Props:** `label`, `sublabel?`, `value?`, `leading?` (art 28, `Avatar` 40 or a 24 glyph), `trailing: 'chevron' | 'toggle' | 'tag' | 'button' | 'none'`, `href` or `onClick`, `variant: 'default' | 'summary'`.
- **Visual:** min-h 56 (64 with a sublabel), gap 14; label `text-body`; sublabel `text-small text-muted`; value `text-label text-muted` on the right; chevron 20 `gray`. Dividers: 1 px `line` from the label's left edge to the right edge. Hover: mist inset with radius 16.
- **`summary`** (Fammy plan row): label `muted` on the left, value `text-body-strong` on the right, optional chevron. Used for review-and-send steps, verify facts and export summaries.
- **Destructive rows** («Удалить аккаунт») keep ink text with art `trash`; the `ConfirmSheet` carries the weight.
- **A11y:** one target per row; for toggle rows the label names the switch.

#### §5.6.8 `SettingsSection`
A `text-heading` `h2` (32 above, 12 below) over a group of `ListRow`s, with an optional `text-small text-muted` footnote under the group (Fammy's honest footnote).

#### §5.6.9 `SectionHeader`
A `text-heading` `h2` with an optional `TextLink` on the right («Все» / «Барлығы» / "All") and an optional overline (`text-small-strong text-muted`, sentence case). 32 above, 12 below.

#### §5.6.10 `Tag`
Fammy *Tag / Skill, Quiet, Swap*. Static, never interactive (use `Chip` for that).
- **Props:** `tone: 'skill' | 'quiet' | 'swap' | 'onViolet'`, `label`, `glyph?`.
- **Visual:** min-h 26, padding-x 10, `rounded-full`, `text-small-strong`. skill = lilac + `violet-press` (5.65); quiet = mist + `muted` (5.23); swap = white + ink (on mist or lilac); onViolet = white + `violet-press`.

#### §5.6.11 `StatusPill`
- **Props:** `kind` + `status` (the canonical enum values, §8.6), `label: string` (required; each phase passes its own status copy key; §8.6 fixes tone and glyph), `size: 'sm' | 'md'` (min-h 26 / 32 with `text-label` 600), `onViolet?`.
- **Visual:** the tone's soft background with its `*-ink` text (neutral = mist + `muted`), a 14 glyph and the `label` (its wording follows §8.6). `onViolet` = white pill with the tone's ink text.
- **Rule:** colour is never the only cue: every pill has a word, most have a glyph.

#### §5.6.12 `Avatar`
Fammy *Avatar* 56.
- **Props:** `name`, `preset?: ArtName` (the safe list in §4.9), `size: 24 | 32 | 40 | 56 | 96 | 160`.
- **Visual:** a violet circle with the preset at 72 % of the diameter, or white initials (600, about 36 % of the diameter). No photo uploads for anyone in the MVP [N9].
- **A11y:** `aria-hidden` when the name is printed next to it; otherwise `role="img"` with the display name.

#### §5.6.13 `AvatarStack`
Avatars overlapping by 8 with a 2 px white ring, up to four, then a mist «+N» circle in `text-small-strong`. Accessible text: «4 из 6 участников».

#### §5.6.14 `VerifiedBadge` (*client*)
- **Props:** `size: 16 | 20`, `label?: boolean`, `by?: { school: string; reviewer?: string; date: string }`.
- **Visual:** a violet disc with a white check (the selected-option tick), plus an optional `text-small-strong text-violet-press` label «Проверено школой» / «Мектеп растаған» / "Verified by the school".
- **Behaviour:** tap or hover opens a small popover: «Подтвердила Гульнара С. · BINOM School · 12 дек 2026» (reviewer display name, school, date). Guests get school and date only (`showcase_work` returns no reviewer).
- **Rule:** rendered only when data backs it: a reviewed work, a confirmed participation, a valid certificate.
- **A11y:** `aria-label` «Проверено школой BINOM School»; the popover is a non-modal dialog opened by a button.

#### §5.6.15 `StatusTimeline`
A vertical list of events (work review rounds, hackathon stages): a 12 dot in the status tone, `text-label` event, `text-small text-muted` date; 2 px `line` connectors; future items are hollow (1.5 px `gray` ring). An `<ol>` with the full text of each item.

#### §5.6.16 `MedalGrid`
- **Visual:** mist tiles `rounded-option`, padding 12: art 64 and the medal name in `text-small-strong` (§4.9). Unlocked = full colour; locked = `art-off` with a `muted` name; the next medal adds «Следующая: 25 часов» as a plain fact (never a countdown). Three columns on mobile, five on desktop.
- **Rule:** private to the student; never shown on public or committee surfaces.

#### §5.6.17 `PartnerSeals`
- **Props:** `partners: { name: string; sealUrl?: string }[]`, `tone: 'onWhite' | 'onViolet'`, `size: 24 | 32 | 48`.
- **Visual:** a row with gap 16; seal images at `size` tall; a partner without a seal renders as a `Tag` with its name (tone per §3.6); `onViolet` applies the white filter to PNG seals and shows JPEG seals as the name `Tag`. Alt text per §3.6.

#### §5.6.18 `LiveCounter` (*client*)
- **Props:** `value`, `label`, `size: 'title' | 'title-xl' | 'display-xl'`.
- **Visual:** the number in the given type style with `tabular-nums`; the label in `text-lead` or `text-label`, `muted` on white and white on violet. A changed value rolls up in 400 ms (`motion-safe:`), otherwise it jumps.
- **A11y:** `aria-live="polite"` on admin pages; off on the presenter screen.

### §5.7 Domain components

#### §5.7.1 `EventCard` (*client*) [F2.1, F2.2]
- **Props:** `initiative` (title, start, format, hours, capacity, taken, category, organiser, proposed-by-student flag, curator, grade range), `viewer: 'none' | 'unconfirmed' | 'registered' | 'waitlisted' | 'pending' | 'confirmed' | 'cancelled' | 'ineligible'`, `variant: 'feed' | 'compact' | 'preview'`, `onJoin`, `onConfirmSchool`.
- **`feed`:** mist `rounded-card`, padding 18, gap 12.
  - Row 1: art tile 56 (lilac `rounded-field`, category art 40) · overline `text-small text-muted` with the Intl card date (§8.4: «сб, 19 дек., 10:00») · title `text-heading` (two lines; the stretched link to `/volunteer/[id]`).
  - Row 2: `Tag` quiet format («Офлайн») · `Tag` skill hours («+3 ч») · places `text-small text-muted` «12 из 30 мест»; with 3 or fewer left: `text-small-strong text-warning-ink` «Осталось 3 места» (a plain fact).
  - Row 3: organiser (`Avatar` 24 + `text-small text-muted` «Г. Сериковна», or «Предложил ученик · куратор Г. Сериковна») and, on the right, the action:

  | `viewer` | Right side of row 3 |
  |---|---|
  | `none`, places left | `Button` ink `sm` «Записаться» |
  | `none`, full | `Button` white `sm` «В лист ожидания» |
  | `unconfirmed` (school membership not confirmed, docs/01 §7.2) | `Button` white `sm` «Подтверди школу, чтобы записаться» (the label wraps to two lines) → the «Подтверди школу» sheet (§7.5); nothing is written |
  | `registered` | `StatusPill` «В списке» (+ `TextLink` «Мой QR» on the event day) |
  | `waitlisted` | `StatusPill` «Лист ожидания» + `text-small` «Место в очереди: 2» |
  | `pending` | `StatusPill` «Ждёт подтверждения» |
  | `confirmed` | `StatusPill` «Участие подтверждено» |
  | `cancelled` (by the organiser) | `StatusPill` «Отменена» |
  | `ineligible` | `text-small text-muted` «Для 9–11 классов», no button |

- **Join** is optimistic: the button shows a spinner (≤ 300 ms), then the pill; toast «Ты в списке. Напомним за день.» with «Отменить» for 6 s. On error the card rolls back and an error toast explains why («Места закончились — ты в листе ожидания.»).
- **`compact`** (Home «Ближайшее»): a `ListRow` with a 48 date block (lilac `rounded-field`: day `text-heading`, month `text-small`), title, time and a trailing pill or chevron.
- **`preview`** (live preview in the create form): `feed` without the action, wrapped in `inert`.
- **A11y:** `<article>`; the title link and the join button are siblings, never nested; status changes are announced politely.

#### §5.7.2 `WorkCard` [F3.1, N5]
- **Props:** `work`, `context: 'mine' | 'school' | 'public' | 'committee'`.
- **Visual:** mist `rounded-card`, padding 18: a 16:9 cover (`rounded-field`; the image the author marked «Сделать обложкой», stored as a separate 1280 px JPEG object in `work-files` and referenced by `works.cover_path`) or a lilac 56 art tile (`rocket` project, `search-speech` research) · `Tag` skill «Проект» / «Ресерч» + `Tag` quiet subject · title `text-heading` (two lines, stretched link) · author: `Avatar` 24 + the label resolved from `author_display` («Аружан С.», a pseudonym, or «Автор скрыт» with a plain mist avatar) · footer: in `mine` a `StatusPill` (drafts included); elsewhere a `VerifiedBadge` + `text-small text-muted` meta «3 файла · 12 дек» · a team call shows `Tag` quiet «Ищут: дизайнер».
- **Rules:** marks never appear on a card, not even in `mine` (the author sees the mark on the work page). The card renders the already-resolved author label; public surfaces always get a pseudonym for grades 5–8 (data rule, docs/03).

#### §5.7.3 `TeamCallCard` [F3.2]
Lilac `rounded-card`, padding 18: art `puzzle` 40 · overline `text-small-strong text-violet-press` «Команда ищет» · project title `text-heading` (stretched link to `/teams/[id]`) · roles as `Tag` swap «Дизайнер · 1» · `text-small text-muted` «4 из 6 участников». States: `StatusPill` «Заявка отправлена» (info), «Ты в команде» (success), `Tag` quiet «Команда собрана». No button on the card: applying needs a role choice (§7.12).

#### §5.7.4 `HackathonCard` [F3.3]
Violet `rounded-card`, padding 20, `RepsPattern scale="sm" quiet="bottom"`: art `trophy` 96 at the top-right; text in the quiet lower part: overline `text-small-strong` white «Хакатон · 20–21 дек», title `text-heading` white, facts `text-label` white («Команды 3–5 человек», `clock` glyph + «Регистрация до 18 дек»), `StatusPill onViolet`. The whole card links to `/hackathons/[id]`.

#### §5.7.5 `StudentCard` [F1.3]
`Card` (mist on white pages, white on mist pages), padding 18: `Avatar` 56 · display name «Аружан С.» `text-body-strong` (`committee_search` returns display names; the legal full name appears only on the audited student page, docs/03 §15.3) + «10 класс · BINOM School» `text-small text-muted` · up to 3 `Tag`s (skill; skills first, then interests) + «+2» · a stats row Проекты · Ресерчи · Часы · Грамоты (`text-body-strong tabular-nums` over `text-small text-muted` labels; verified counts only; on `/committee/shortlist` the row shows hours only (from `hours_ledger`): the counts come only from the audited `committee_student_detail`, which would log a view of every shortlisted student on each visit) · `VerifiedBadge` «Проверено школой» · a shortlist `IconButton` star at the top-right (`aria-pressed`, «В шортлист» / «Убрать из шортлиста»). Only students with `committee_visible = true`; no marks, no contacts [N6].

#### §5.7.6 `CertificateCard` [F4.1–F4.3]
- **Thumbnail:** violet `rounded-option`, 4:3, padding 16, `RepsPattern scale="sm" quiet="bottom"`; kind art 64 at the top-right (§4.6); in the quiet lower part: white overline (kind label, `text-small-strong`), title `text-body-strong` (two lines), date `text-small`.
- **Under the thumbnail (white):** the code in `text-small-strong tabular-nums tracking-code` («QDM-7K2F-9QX3») + `VerifiedBadge` 16.
- **Tap:** the detail sheet (§7.15). A revoked certificate (owner view only) adds `StatusPill` «Сертификат отозван».

#### §5.7.7 `QRCard` [F2.3, F6.3]
- **Props:** `value` (the payload: a URL, or `qadam:p:<token>` for a participant), `code?`, `holder?`, `state: 'active' | 'used' | 'offlineCached' | 'loading'`, `size: 240 | 264 | 320`, `usedAt?`, `svg?` (the pre-rendered server SVG, docs/03 §17.3).
- **Visual:** white `rounded-card`, padding 20, placed on violet (`MomentLayout`). The QR is an SVG from `qrcode` (ink modules on white, ECC M, colours from §2.14) at `size` (never below 200; 320 on desktop). Under it, for coupons and certificates, the code in `text-heading tabular-nums tracking-code` and an optional holder line in `text-body-strong`. The participant QR has no code (its 22-character token cannot be typed, docs/03 §17.1): the holder line «Аружан С. · 9 класс» takes the code's place in `text-heading`.
- **`used`:** the QR is replaced by a mist square with a 48 check glyph and `text-body-strong` «Погашен в 12:41»; the QR never shows again.
- **`offlineCached`:** `text-small text-muted` «Сохранено на телефоне» under the code.
- **`loading`:** a `Skeleton` square.
- **A11y:** the QR is `role="img"` with the alt from §4.10; the code is real text.

#### §5.7.8 `CouponCard` (*client*) [L2, L5]
- **Composition** for `/me/coupon`: a `QRCard` at 264 + the overline «Купон в буфет» + the item label + the holder line «Аружан · 9 класс» (first name + grade, docs/04 §4.0) + a live clock (`text-label tabular-nums`, HH:MM:SS in `Asia/Almaty`, ticking every second from the server time offset) beside a status chip «● Активен» (8 px success dot, `motion-safe:animate-pulse-soft`) + `text-small` «Действует до 15:30 · Буфет, 1 этаж».
- **Why the clock:** a live screen looks different from a screenshot; the real protection is the server state [L5].
- **States:** listed with copy in §7.25.
- **Redeemed:** a 160 ms cross-fade to `QRCard state="used"`; a 60 ms vibration on Android (no Vibration API on iOS Safari: UNVERIFIED in the stack research).
- **Wake lock:** requests a Screen Wake Lock while active and visible (support on iOS UNVERIFIED).

#### §5.7.9 `ScannerView` (*client*) [L3, F2.3]
Wraps the camera engine from the stack research §8.2: `barcode-detector` ponyfill with the native `BarcodeDetector` where it supports `qr_code`, `<video playsInline muted autoPlay>`, duplicate reads dropped, tracks stopped on unmount.
- **Props:** `mode: 'coupon' | 'attendance'`, `title`, `onDecode`, `paused`, `counters?: { issued: number; mine: number }` (`campaign_live_stats` `issued` and `my_redeemed`, docs/04 §5.9).
- **`coupon` mode** (full screen, `data-surface="ink"`, `z-(--z-fullscreen)`): the camera fills the screen (`object-cover`); outside the viewfinder the image is dimmed with ink at 50 %; the viewfinder is a square at 70 % of the width (max 320) with 4 white corner brackets (28 long, 4 thick, round caps); no scan line.
  - Top bar (min-h 56 + `--safe-top`): a white close `IconButton` (→ Home), the title in white `text-body-strong` («Буфет · BINOM»), a connection chip (8 px dot in success, warning or danger + «{ms} мс» in white `text-small`).
  - Bottom panel: white, top `rounded-sheet`, padding 20 + `--safe-bottom`: hint `text-label` «Наведи камеру на QR купона»; counters `text-small text-muted` «Выдано: 132 · ты: 41»; a row with `Button` soft `md` «Ввести код вручную», a torch `IconButton` (only when the camera track reports torch; iOS UNVERIFIED), a «Моя смена» `IconButton` (stats sheet, §7.26) and a settings `IconButton` (sound, auto-return).
  - Decoding: the brackets turn violet and decoding pauses until the result closes.
- **`attendance` mode:** an inline 1:1 viewfinder inside the attendance screen; results arrive as toasts and list rows, never full screen (§7.20).
- **States:** camera explainer before `getUserMedia`; permission denied (per-OS steps + manual entry); no camera or camera busy; starting (`Spinner` in the frame); checking (> 300 ms, overlay «Проверяем…»); slow (> 4 s, «Сервер отвечает медленно…»); no answer after 3 tries (a `Sheet` with «Нет ответа от сервера» and ink «Повторить»); **offline**: a full-screen ink pause «Нет сети — сканер на паузе» with no offline queue (research ruling).
- **iOS home-screen app:** show the `Notice` «На iPhone сканируй в Safari: там камера не спрашивает разрешение каждый раз.» (installed PWAs can re-prompt for the camera; stack research §7, UNVERIFIED on current iOS).

#### §5.7.10 `ScanResult` (*client*) [L4, L5]
Fills, glyphs, timing and copy follow docs/04 §4.8 (authoritative); `screenFor(row)` (docs/04 §5.9) picks the screen.
- **Visual:** full screen at `z-(--z-fullscreen)`, one solid fill, `data-surface` set to it, **no pattern and no transition** in any motion mode. Centred column, padding-x 24: a white glyph 120 · headline `text-title-xl` white (48/52 at every size, readable at arm's length) · sub-line `text-heading` white · details `text-lead` white (time, coordinator, what to do; on the two green screens the holder's first name and grade) · at the bottom one white `lg` block button. While the valid screen counts down, a 20 px white ring on its button empties over 2.5 s.

| Screen (`screenFor`) | Trigger | Fill | Glyph | Auto-return | Vibration (Android) | Button |
|---|---|---|---|---|---|---|
| valid | `redeemed` | `success` | `check-circle` | after 2.5 s (the ring on the button) or a tap | 60 ms | «Сканировать дальше» |
| given by you | `already_used` + `redeemed_by_me` + `seconds_since_redeemed` < 60 | `success` | `check-circle` | waits for a tap | 60 ms | «Сканировать дальше» |
| used | `already_used` otherwise | `danger` | `x-circle` | waits for a tap | 80 · 60 · 80 ms | «Понятно» |
| unknown | `invalid` + `unknown_code`, or a non-coupon QR rejected on the phone | `danger` | `qr-off` | waits for a tap | 80 · 60 · 80 ms | «Понятно» |
| sign-up QR | the `/go/…` QR rejected on the phone (no network call) | `danger` | `qr-off` | waits for a tap | 80 · 60 · 80 ms | «Понятно» |
| void | `invalid` + `void` | `danger` | `x-circle` | waits for a tap | 80 · 60 · 80 ms | «Понятно» |
| closed | `campaign_closed` + `ended`, `not_started` or `stopped` | `warning` | `clock` | waits for a tap | 80 · 60 · 80 ms | «Понятно» |
| no access | `not_authorized` + `no_grant`, `wrong_campaign` or `self_redeem` | `warning` | `lock` | waits for a tap | 80 · 60 · 80 ms | «На главную» for `no_grant`, else «Понятно» |
| slow down | RPC error `rate_limited` | `warning` | `clock` | waits for a tap | 80 · 60 · 80 ms | «Понятно» |

- **Copy:** §7.27 (the `launch.result.*` keys of docs/04 §4.8). A test result (`is_test`) adds a `StatusPill` warning «ТЕСТ» at the top.
- **Rules:** the holder's first name and grade appear on the two green screens only. Pausing issuance never changes these screens: issued coupons stay redeemable until `redeem_ends_at`; only «Остановить акцию» returns `campaign_closed` + `stopped` (docs/04 §4.10). Sound is optional and off by default. The valid screen's auto-return can be switched off in the scanner settings («Автопереход к камере», WCAG 2.2.1).
- **A11y:** `role="alert"`; focus moves to the button; one haptic per result; results differ by glyph, headline and vibration, never by colour alone.

#### §5.7.11 `ShareCard` (*client*)
- **Visual:** 342 wide on screen; violet `rounded-sheet`, padding 24, `RepsPattern scale="md" quiet="bottom"`. Top: `Logo tone="light" size="sm"`. Bottom (quiet zone): `text-small-strong` white period («Осень 2026»), headline `text-title-l` white («24 часа волонтёрства.»), four numbers `text-title-xl tabular-nums` white with `text-small-strong` white labels (Часы · Акции · Работы · Грамоты).
- **Content rules:** first name only; the school only when the student turns on «Показать школу»; never the surname, grade, a photo or a link or QR to the profile [N9].
- **Export:** 1080 × 1920 (story) and 1080 × 1080 (post), drawn by hand on a `<canvas>` with the tokens from §2.14 and the loaded Inter font (no DOM-to-image library), then `canvas.toBlob('image/png')`. Share with `navigator.share({ files })` when `navigator.canShare` allows it (UNVERIFIED support), otherwise download.

#### §5.7.12 `NotificationItem` [F5.2]
- **Props:** `kind`, `title`, `body`, `time`, `unread`, `href`.
- **Visual:** min-h 72, padding 12 24, gap 14: art 40 by kind (§4.6) · title `text-body-strong` when unread, `text-body` when read · body `text-label text-muted` (two lines) · time `text-small text-muted` at the top-right with an 8 px violet unread dot before it. Day groups «Сегодня», «Вчера», «Раньше» in `text-small-strong text-muted`.
- **A11y:** a list of links; unread items start with a visually hidden «Новое:».

#### §5.7.13 `FilterBar` (*client*) [F2.1, F5.1]
Sticky under the header (`z-(--z-sticky)`), white, padding-y 8: a scrolling `ChipGroup` with the `filterTrigger` chip and 3–5 quick toggles. Gains a 1 px bottom line while stuck. State lives in `searchParams`.

#### §5.7.14 `FilterSheet` (*client*)
A `Sheet size="tall"` titled «Фильтры» with one `<fieldset>` per filter (the lists per screen are in §7.6 and §7.21) and a sticky footer: ghost «Сбросить» + ink «Показать {n}» (live count, debounced 300 ms). Synced to `searchParams`, so Back keeps the filters.

#### §5.7.15 `DataTable` (*client*, desktop ≥ 1200)
- **Visual:** white `rounded-card`; toolbar min-h 64 (the count, plus only the parts the screen spec lists: sort `Menu`, view switch, export button); header min-h 44 in `text-small-strong text-muted`, sticky; sortable header buttons with `aria-sort` only where the screen allows sorting (committee search does not, §6.8); rows min-h 64: hover mist, selected lilac with a 2 px violet inset on the left, focus ring inset.
- **Structure:** a native `<table>` with a visually hidden `<caption>`; the name cell holds the link (a row is never a link); numbers right-aligned with `tabular-nums`.
- **Paging:** 50 rows, «1–50 из 248», previous and next `IconButton`s; sources without a total (`committee_search`) show «1–20» without «из N», and the count reads «{n}+» when another page exists. Loading = 8 skeleton rows; empty = a `section` `EmptyState` inside the table.
- **Selection:** opens the detail pane (`MasterDetail`, §6.8); Esc closes it and focus returns to the row.

#### §5.7.16 `ReviewPanel` (*client*) [F3.4, F4.1]
- **Order:** decision `OptionRow`s «Проверено» / «Нужна доработка» (preselected by the button that opened the panel) · mark `NumberTile`s `lg` 1–5 (required for «Проверено», hidden for «Нужна доработка») · `TextArea` «Комментарий для ученика» (required for «Нужна доработка») with template `Chip`s that insert text («Добавь источники», «Оформи по шаблону», «Убери личные данные из файлов», «Отличная работа») · for any work type (project or research; docs/01 US-TCH-04): `Toggle` «Защита проведена» + `DateTimeField` «Дата защиты», shown with «Проверено» (`review_work(…, p_defended => true)` sets `defended_at` and issues `project_defense` certificates; the date argument is a docs/03 gap, §0.3) with the helper «Ученик получит грамоту автоматически.» · ink primary by decision: «Принять работу» or «На доработку» (docs/01 §11.7).
- **Personal data in files:** there is no PII flag. The teacher picks «Нужна доработка» with the template «Убери личные данные из файлов»; on an already reviewed work, «Вернуть на доработку» (reopen, docs/01 US-TCH-06) takes it off every public surface.
- **Concurrency:** no claim lock. The first decision wins (`review_work`); a second teacher who saves gets «Работа уже проверена: {name}.» and the screen turns read-only.
- **Placement:** mobile = inside a tall `Sheet`; desktop = the sticky right pane of the review screen (§6.8).
- **Voice:** the teacher is addressed with «вы»; the comment is written to the student.

#### §5.7.17 `AttendanceRow` (*client*) [F2.3]
min-h 64: `Avatar` 40 · legal name `text-body` (teachers see legal names) + «9 класс» `text-small text-muted` · a toggle `Chip`: off «Отметить» / «Белгілеу» / "Mark", on ink «✓ Отмечено» / «✓ Белгіленді» / "✓ Present" (`aria-pressed`); a scan adds the time under it («10:02») · a row menu «···» with «Изменить часы» (a reason is required) and «Убрать отметку». Toggles are optimistic and roll back with a toast on error.

#### §5.7.18 `FilePreview` (*client*)
Full screen (`z-(--z-fullscreen)`) on ink: a header with the name, page count, download and close. Images: pinch-zoom and swipe between images. PDF: the browser's own viewer on a short-lived signed URL, with «Открыть в новой вкладке» as the fallback. DOCX, PPTX, XLSX: download only. No third-party office viewer, because it would send signed URLs of minors' files to a third party [N9]. On desktop inside the review screen it renders inline in the viewer pane.

---

## §6 Layout

### §6.1 Shells
Every route renders inside exactly one shell. Attach shells with App Router route groups (folder names are owned by docs/03); the URL never changes.

| Shell | Navigation | Header | Used by |
|---|---|---|---|
| `AppShell` | `TabBar` below 768, `Rail` from 768 | `AppHeader` root or pushed | tab roots and pushed screens of signed-in roles |
| `FocusedShell` | none | `AppHeader` focused (+ `ActionBar`) | onboarding, auth steps, builders, mobile review, my QR, coupon, scanner, search |
| `PublicShell` | none | `PublicTopBar` | portal, showcase, verify, `/go`, coupon info, legal pages |
| bare | none | none | presenter screen. `/offline` is outside React: the static `public/offline.html` (§7.33, docs/03 §11.4) |

### §6.2 Mobile shell (< 768)
```text
<body>
  SkipLink                          → #main
  OfflineBanner                     sticky, only while offline
  <main id="main">                  padding-bottom: var(--tabbar-h) (AppShell only)
    AppHeader / HeroBlock + words + sections
    ActionBar                       focused flows and detail screens
  </main>
  TabBar                            fixed bottom, 68 + safe area (AppShell only)
  Toaster
</body>
```
1. **The document scrolls**, not an inner container, so iOS and Android browser bars collapse naturally. Headers are sticky.
2. **Safe areas:** the header adds `--safe-top`; `TabBar` and `ActionBar` add `--safe-bottom`; full-screen views (scanner, results, file preview) pad both. On iOS the status bar is light and violet heroes start below it (research ruling).
3. **Tab bar style B** (§5.3.3): exactly four places per role (§6.3), the active one a violet tile.
4. **Focused flows hide the tab bar**: `/onboarding`, `/login`, `/signup`, `/auth/*` result states, `/go/[slug]`, `/projects/new`, `/projects/[id]/edit`, `/volunteer/new`, `/teacher/initiatives/new`, `/teacher/reviews/[workId]` (mobile), `/me/qr`, `/me/coupon`, `/scan`, `/search`, the attendance scan mode, and every `CelebrationScreen`.
5. **Leaving a flow with unsaved input** opens a `ConfirmSheet` «Сохранить черновик?» with ink «Сохранить и выйти» and ghost «Выйти без сохранения». Builders also autosave after every step.
6. **List state lives in the URL** (`?seg=`, `?q=`, filters), so Back returns to the same segment, filters and scroll position.
7. **403 and 404** keep the caller's shell and tab bar (`StatusScreen`, §7.33).

### §6.3 Navigation per role
`src/config/nav.ts` exports four items per role: `{ key, href, label, art, match }`. Icons: §4.7. Guests have no tab bar.

| Role | # | RU | KK | EN | Route | Lights on |
|---|---|---|---|---|---|---|
| student | 1 | Главная | Басты бет | Home | `/home` | `/home` |
| student | 2 | Волонтёрство | Волонтерлік | Volunteering | `/volunteer` | `/volunteer*` |
| student | 3 | Проекты | Жобалар | Projects | `/projects` | `/projects*`, `/teams/*`, `/hackathons*` |
| student | 4 | Профиль | Профиль | Profile | `/me` | `/me*` |
| teacher, school_admin | 1 | Входящие | Кіріс ⚑ | Inbox | `/teacher` | `/teacher` |
| teacher, school_admin | 2 | События | Іс-шаралар | Events | `/teacher/initiatives` | `/teacher/initiatives*`, `/teacher/hackathons*` |
| teacher, school_admin | 3 | Проверка | Тексеру | Reviews | `/teacher/reviews` | `/teacher/reviews*` |
| teacher, school_admin | 4 | Профиль | Профиль | Profile | `/me` | `/me*`; on mobile also `/teacher/school*` |
| school_admin, rail only | — | Школа | Мектеп | School | `/teacher/school` | `/teacher/school*` |
| committee | 1 | Поиск | Іздеу | Search | `/committee` | `/committee`, `/committee/students/*` |
| committee | 2 | Шортлист | Іріктелгендер ⚑ | Shortlist | `/committee/shortlist` | `/committee/shortlist` |
| committee | 3 | Проверить | Тексеру | Verify | `/verify` | `/verify*` |
| committee | 4 | Профиль | Профиль | Profile | `/me` | `/me*` |
| admin | 1 | Обзор | Шолу | Overview | `/admin` | `/admin` |
| admin | 2 | Школы | Мектептер | Schools | `/admin/schools` | `/admin/schools*`; on mobile also partners and invites |
| admin | 3 | Кампании | Науқандар ⚑ | Campaigns | `/admin/campaigns` | `/admin/campaigns*` |
| admin | 4 | Профиль | Профиль | Profile | `/me` | `/me*` |
| admin, rail only | — | Партнёры · Инвайты | Серіктестер · Шақырулар | Partners · Invites | `/admin/partners`, `/admin/invites` | their routes |

`/notifications` and `/search` light no tab. The coordinator role adds no tab: Home shows «Открыть сканер» while a grant is live, Profile shows a «Сканер» row, and the manifest has a «Сканер» shortcut (research ruling).

### §6.4 Desktop and tablet shell (≥ 768)
1. **Rail** (§5.3.4) replaces the tab bar from 768 px. The bell and the language switcher live in the rail footer, so desktop page headers do not repeat them.
2. **Desktop page header** (≥ 1200, tab roots): `text-title-xl` `h1` 40 from the top; on the right a `SearchField size="md"` (max 320; Ctrl K / ⌘ K focuses it) and the page actions (one ink `md` primary, soft `md` others).
3. **Backgrounds:** mist on dashboards and lists (white cards on it); white on Split and detail pages.
4. **Tablet (768–1199):** one centred column `max-w-reading`; the hero becomes a 280-tall violet `rounded-sheet` card at the top of the column; card grids use 2 columns; sheets render as dialogs; bento collapses to 2 columns; master-detail becomes list → full-page detail; detail pages stack aside above main.

### §6.5 `SplitLayout` (Fammy desktop "Today")
- **Props:** `art: ArtName`, `supports?: [ArtName, ArtName?]`, `anchor?: 'center' | 'bottom'`, `panel: 'fixed' | 'half'`, `children` (the words column).
- **≥ 1200:** a violet panel with `RepsPattern scale="lg"`: `fixed` = 472 wide next to the rail; `half` = 50 % of the viewport (max 720) on public pages without a rail. The panel is `sticky top-0 h-dvh`; art 420 centred (characters bottom-anchored); supports at 96 in the upper corners (40, 90) and (340, 150). The column is `max-w-column` (480), centred in the remaining width, vertically centred when short, top padding ≤ 96 when long; it scrolls with the page while the panel stays.
- **< 1200:** `HeroBlock` (mobile) or the hero card (tablet) above the same column.
- **Used by:** Home, onboarding, builders (the panel shows the step art), sign in and sign up, verify, teacher pending, `/go` and the portal (both `half`, no rail).

```text
┌──────┬────────────────────────┬──────────────────────────────────────────────────────────┐
│ ≡    │░░░░░░░░░░░░░░░░░░░░░░░░│                                                          │
│      │░░{ball 96}░░░░░░░░░░░░░│           Суббота, 19 декабря                            │
│ ▣ Гл │░░░░░░░░░░░░░{rocket 96}│           Скоро: субботник                               │
│ ▢ Во │░░░░░░░░░░░░░░░░░░░░░░░░│           в Ботаническом саду                            │
│ ▢ Пр │░░░░░░░░░░░░░░░░░░░░░░░░│           [■■■■■■■■■■ Мой QR на событие ■■■■■■■■■]       │
│      │░░░░{art 420}░░░░░░░░░░░│           {plan} На этой неделе: 3                ›      │
│      │░░░░░░░░░░░░░░░░░░░░░░░░│           (✓) (✓) ( ) (•) ( ) ( ) ( )                    │
│ ◔ Рус│░░░░░░░░░░░░░░░░░░░░░░░░│           Ближайшее …                                    │
│ (•)  │░░░░░░░░░░░░░░░░░░░░░░░░│                                                          │
│ (☼)  │░░░░░░░░░░░░░░░░░░░░░░░░│                                                          │
└──────┴────────────────────────┴──────────────────────────────────────────────────────────┘
  88        panel 472                 column 480, centred in the remaining width
```

### §6.6 `BentoGrid` dashboards
- **Grid:** 12 columns, gap 24, padding 48, `max-w-app` (1256), mist page. Cards: white `rounded-card`, padding 24; card header = `text-heading` + `TextLink` «Все». The hero card is violet (padding 32, `RepsPattern scale="lg" quiet="start"`, white text, white button). Cards in one row share a height. Tablet: 2 columns (hero cards span both). Mobile: the same cards stacked in priority order.

```text
┌──────┬──────────────────────────────────────────────────────────────────────────────────────────┐
│ ≡    │ Входящие                                     ( ⌕ Поиск           ) [■ Начать проверку ■] │
│ ▣ Вх │ ┌──────────────────────────────────────────────────┐ ┌─────────────────────────────────┐ │
│ ▢ Со │ │░ Ждут проверки ░░░░░░░░░░░░░░░░░░░░ {clipboard} ░│ │ Сегодня                         │ │
│ ▢ Пр │ │░ 7 работ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│ │ Субботник · 10:00               │ │
│ ▢ Шк │ │  3 новые · 2 повторно · самая старая 4 дня       │ │ (28/30)      [ Отметить ]       │ │
│      │ │  [□ Открыть очередь □]                           │ └─────────────────────────────────┘ │
│      │ └──────────────────────────────────────────────────┘                                     │
│      │ ┌──────────────────────────────────────────────────┐ ┌─────────────────────────────────┐ │
│      │ │ Новые работы                             Все ›   │ │ Статистика                      │ │
│      │ │ Качество воды · Аружан С. · 2 ч  «На проверке»   │ │ 214 участников · 37 работ       │ │
│      │ │ Бот расписания · команда · вчера «На проверке»   │ │ 642 часа                        │ │
│      │ └──────────────────────────────────────────────────┘ └─────────────────────────────────┘ │
└──────┴──────────────────────────────────────────────────────────────────────────────────────────┘
```

| Page | Row 1 | Row 2 | Row 3 |
|---|---|---|---|
| Teacher `/teacher` | «Ждут проверки» (violet hero, 8) · «Сегодня» (4: next event, `Ring` places, soft «Отметить») | «Новые работы» (8: compact `DataTable`, 5 rows) · «Статистика» (4: `StatTile`s participants, works, hours with totals to date from `stats()`; periods and weekly bars are Stage 2, docs/01 US-SRCH-02) [F5.3] | «Предложения учеников» (6) · «Подтвердите участников» (6); a row 4: «Ученики ждут подтверждения» (4, every verified teacher) and, for school_admin, «Новые учителя» (4) · «Жалобы» (4) |
| Admin `/admin` | «Кампания запуска» (violet hero, 8: live `StatTile`s + white «Экран презентации») · «Очереди» (4) | «Школы» (4) · «Партнёры» (4) · «Инвайты комиссии» (4) | «Журнал действий» (12: `DataTable` from `audit_log`) |
| Committee `/committee/shortlist` | violet strip (12): «Шортлист · 12 учеников» + white «Экспорт» | `StudentCard`s, 3 columns | — |
| Student `/me` (desktop) | violet hero card (12, height 272: `Avatar` 160 on the left, name `text-title-xl`, white stats) | three columns of 4: Волонтёрство + Навыки · Работы · Грамоты + Медали + Приватность | — |

### §6.7 `DetailLayout`
- **≥ 1200:** a violet hero card (`rounded-sheet`, 280 tall, `max-w` 1104, `RepsPattern scale="lg" quiet="start"`, art 212 on the right, `data-surface="violet"`), then two columns with gap 24: main `max-w-detail` (720: about, files, history) and an aside 360 that sticks (status pills, the ink primary, `Ring` or facts, secondary actions). White page, padding 48.
- **Tablet:** the hero card, then the aside content, then main, in one column.
- **Mobile:** `HeroBlock` + the words block (pills and the primary first), then main sections.
- **Used by:** initiative, work, team, hackathon.

### §6.8 `MasterDetail`
```text
┌──────┬──────────────┬────────────────────────────────────────────────────────────────────────┬───────────────────┐
│ ≡    │ Фильтры      │ 20+ учеников                                       |●Таблица|Карточки| │ Аружан С.         │
│ ▣ По │ Направление  │ Ученик                    Направления    Пр  Рес  Часы  Гр           ☆ │ 10 кл · BINOM     │
│ ▢ Шо │ (●Экология)  │ (☼) Аружан С. 10 кл.      ‹Эко›‹Наука›+2  3    2    46   5           ★ │ ✔ Проверено       │
│ ▢ Пр │ Навыки       │ (◐) Ерасыл К. 11 кл.      ‹IT›            4    0    12   2           ☆ │ Ресерчи 2 …       │
│      │ Темы         │ (▲) Дана Л. 10 кл.        ‹Искусство›     1    1    30   3           ☆ │ [■ Открыть ■]     │
│      │ Достижения   │ …                                                                      │ [ ☆ В шортлист ]  │
│      │ Класс 10–11  │ 1–20                                                         <‹> <›>   │                   │
└──────┴──────────────┴────────────────────────────────────────────────────────────────────────┴───────────────────┘
  88    280 (sticky)    results: DataTable (fluid, min 640)                                      preview 420
```
- **Committee search** (≥ 1200): filter column 280 (sticky; the `FilterSheet` fieldsets inline) · results `DataTable` with the count and the view switch only (no sort menu, no export button, no bulk-select checkboxes) · a 420 preview pane that opens on row selection, built from the same row (display name, counts; opening the student page is the audited read). Columns, all from `committee_search` (docs/03 §8.9): Ученик ≥ 260 (`Avatar` 40 + display name link «Аружан С.» + «10 класс · BINOM» `text-small`) · Направления 220 (≤ 2 tags + «+N») · Проекты, Ресерчи, Часы, Грамоты 96 each (right-aligned, not sortable) · ☆ 56 (shortlist toggle). Order: relevance (`rank`), then certificates, hours and name; sorting by hours or recency is Stage 2 (docs/03 §15.3). Export lives on the shortlist (§7.22–§7.23).
- **Teacher review** (≥ 1200): queue 320 (rows; the current one lilac) · viewer (fluid, min 560: `FilePreview` inline with file tabs) · review pane 400 (sticky: meta, `StatusTimeline`, `ReviewPanel`). At 1200–1439 the queue collapses into a header button «Очередь (7)» that opens a `Menu`. Keys: J / K next and previous work (hint shown), Esc closes previews.
- **Below 1200:** the list, then a full-page detail.

### §6.9 `PublicShell` and the public top bar
- `PublicTopBar` (§5.3.5) + `<main>` + a footer: `text-small text-muted`, padding-y 32, 1 px `line` top border: «Конфиденциальность» · «Условия» · «Проверить грамоту» · the inline language switcher · «Пилот в BINOM School».
- Content width `max-w-landing`; no rail, no tab bar.
- Indexing rules are owned by docs/03 [N6]: only the portal and the legal pages are indexable.

### §6.10 `MomentLayout`
- A full violet page (`min-h-dvh`) with `RepsPattern scale="md" quiet="bottom"` (`lg` on desktop); `AppHeader variant="focused" tone="violet"`; a centred `max-w-column` content column; the picture is art (124–280) or a `QRCard`; title `text-title-l` white; body `text-body` white (in the quiet zone); actions: a white `lg` primary and a ghost with `tone="onViolet"`.
- **Used by:** `/me/qr`, `/me/coupon`, `CelebrationScreen`, onboarding done, work sent, proposal sent, the committee "what you will see" screen.
- The status bar stays white; the violet starts below it.

### §6.11 Page templates → routes
| Template | Archetype | Mobile | Tablet | Desktop (≥ 1200) | Routes |
|---|---|---|---|---|---|
| Hero page | A | `HeroBlock` + words + inline primary | hero card + column | `SplitLayout` | `/home`, `/teacher` pending state |
| Detail page | A | `HeroBlock` + words + sections | hero card + stacked | `DetailLayout` | `/volunteer/[id]`, `/projects/[id]`, `/teams/[id]`, `/hackathons/[id]`, `/explore/works/[id]`, `/explore/initiatives/[id]` |
| Profile page | A | `HeroBlock` (avatar) + words + sections | hero card + column | profile bento (§6.6) | `/me`, `/committee/students/[id]` |
| Focused flow | A (compact) | `HeroBlock` compact + one question + `ActionBar` | hero card + column | `SplitLayout` (step art) | `/onboarding`, `/projects/new`, `/projects/[id]/edit`, `/login`, `/signup` |
| Form page | B (focused) | `AppHeader` focused + fields + `ActionBar` | column 640 | column 640 + live preview 360 | `/teacher/initiatives/new`, `/volunteer/new` |
| List page | B | `AppHeader` root + segments + filters + cards | 2-column grid | mist page, filter column + 2–3-column grid | `/volunteer`, `/projects`, `/hackathons`, `/teacher/initiatives`, `/me/certificates`, `/notifications`, `/explore` |
| Table page | B | cards; the review itself is a focused screen (§7.18) | cards + filter sheet | `MasterDetail` | `/committee`, `/teacher/reviews`, `/teacher/reviews/[workId]` |
| Dashboard | B | stacked cards | bento 2 columns | `BentoGrid` | `/teacher`, `/teacher/school`, `/admin`, `/admin/campaigns/[slug]`, `/committee/shortlist` |
| Settings | B | `SettingsSection`s | column 640 | column 640, sections as white cards on mist | `/me/settings` |
| Moment | C | `MomentLayout` | same | same, centred | `/me/qr`, `/me/coupon`, celebrations |
| Result | D | `ScanResult` | — | — | `/scan` results |
| Scanner | D container | `ScannerView` | same | «Сканер работает на телефоне» + a QR that opens `/scan` | `/scan` |
| Public page | A or B | `PublicShell` | same | same | `/`, `/explore`, `/verify`, `/verify/[code]`, `/go/[slug]`, `/coupon/[token]`, `/privacy`, `/terms` |
| Presenter | C | — | — | full-viewport split (§7.29) | `/admin/campaigns/[slug]/screen` |

### §6.12 Theme colour and status bar per surface
| Surface | `viewport.themeColor` | iOS status bar | Notes |
|---|---|---|---|
| every route (root layout) | `#FFFFFF` | `default` (light) | violet heroes start below the status bar |
| `/scan` | `#0B0B0F` | `default` | set in the route's own `viewport` export |
| manifest | `theme_color #FFFFFF`, `background_color #5B52FF` | — | violet splash with the white-steps icon |

No route changes the theme colour at runtime.

---

## §7 Screen specs
Mobile first (390 × 844, padding 24); tablet and desktop notes follow each screen. Each header line names the route, archetype (§1.6), shell (§6.1), requirement IDs and the phase that builds it.

### §7.0 Conventions
**Wireframe legend** (inner width 40 characters = 390 px). Dates, names and numbers in wireframes are samples; real strings come from Intl and the message files (§8.4):
```text
░ violet + Reps          ▓ solid semantic fill        ▒ dimmed camera
[■ Текст ■] ink button   [□ Текст □] white button     [ Текст ] soft button
· Текст · ghost button   → Текст text link            <x> icon button
‹Тег› tag   «Статус» status pill   (Чип) chip   (●Чип) selected chip
|●A | B | segmented      ▭ field   ◉ ○ radio   ☑ ☐ checkbox   ─● on   ○─ off
{name 212} 3D art + size   ═══ tab bar top line   ▣ active tab   ▢ tab
```

**Shared states** (every screen; rows below override):
| State | Pattern |
|---|---|
| Loading | `Skeleton` in the final geometry after 300 ms; buttons keep their width and show a spinner. Join, cancel, shortlist and attendance marks are optimistic and roll back with a toast on error. After 10 s without data → error. |
| Empty | `EmptyState` (§5.4.12, copy §7.33). Filtered lists use the `section` size with «Сбросить фильтры». |
| Error | `Notice tone="danger"` «Не получилось загрузить.» + soft «Повторить» in place of the content. Mutation errors: an error toast with the reason. Field errors: under the field (§9). |
| Offline | `OfflineBanner`; content that needs the network shows `StatusScreen kind="offline"`. Exceptions: `/me/qr` and `/me/coupon` render from local storage; the scanner pauses (§7.26). |
| No permission | `StatusScreen kind="noAccess"` with a reason line; guests get `notFound` wording for hidden records. |
| Success | small: a toast; milestones: `CelebrationScreen` once. |
| Long lists | 20 items per load, then soft «Показать ещё» / «Тағы көрсету» / "Show more"; the end reads «Это всё.» / «Барлығы осы.» / "That's all." in `text-small text-muted`. No infinite scroll. |

### §7.1 Portal `/`
A · `PublicShell` · FLOW1, F1.1, N2, N3, ROLE1–ROLE4 · P1 (UI), P2 (working), P5 (desktop counter line only)
```text
┌────────────────────────────────────────┐
│░ ≡Qadam ░░░░░░░░░░░░░░░░░ Рус Қаз Eng ░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░ {stairs 124} ░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Каждый шаг — в портфолио.              │
│ Волонтёрство, проекты и ресерчи школы. │
│ Каждое достижение подтверждает учитель.│
│                                        │
│ |●Ученик    |  Учитель   |  Комиссия | │
│                                        │
│ [■■■■■■ G  Продолжить с Google ■■■■■■] │
│ ──────────────── или ───────────────── │
│ ▭ Почта                                │
│ [ Получить код на почту              ] │
│          · Войти с паролем ·           │
│ ────────────────────────────────────── │
│ Нет аккаунта?   [ Зарегистрироваться ] │
│         → Войти как посетитель         │
│ Конфиденциальность · Условия           │
└────────────────────────────────────────┘
```
- **Hero:** `HeroBlock size="compact"` with art `stairs`, `Logo tone="light" size="sm"` on the left and `LanguageSwitcher variant="inline" tone="onViolet"` on the right [N2]. No tab bar, no rail.
- **Words:** headline `text-title` (h1), lead `text-body text-muted`.
- **Role segment** (`SegmentedControl semantics="radio"`, default «Ученик», then the last role used on this device) changes only the helper line and the sign-up path: Учитель → art `shield` 24 + «Учителей подтверждает школа.»; Комиссия → art `key` 24 + «Нужен код приглашения от Qadam.» + `TextLink` «У меня есть код» → `/signup?role=committee`. An account always lands in its real role home, whatever the segment.
- **Sign-in order** (research ruling): `GoogleButton` (the one ink action) → email + soft «Получить код на почту» (6-digit code, §7.2) → ghost «Войти с паролем» reveals a password field (`autocomplete="current-password"`), soft «Войти» and ghost «Забыли пароль?».
- **Bottom:** «Нет аккаунта?» + soft `md` «Зарегистрироваться» → `/signup?role={segment}`; `TextLink` «Войти как посетитель» → `/explore` [ROLE1]; footer links to `/privacy` and `/terms`.
- **States:** signed in → server redirect to the role home · wrong credentials → `Notice` danger above the form «Неверная почта или пароль.» (never says which) · email not confirmed → «Подтвердите почту — письмо ушло на a•••@gmail.com.» + soft «Отправить ещё раз» (60 s cooldown) · too many attempts → «Слишком много попыток. Попробуйте через минуту.» · Google cancelled → «Вход отменён.», the form keeps its input · offline → controls disabled + `OfflineBanner`.
- **Desktop:** `PublicTopBar` (links «Витрина», «Проверить грамоту», inline languages, no CTA) + `SplitLayout panel="half"`: art `stairs` 420 with supports `gradcap` and `medal-check`; when every number is ≥ 10, a counter line in the panel's quiet zone (`text-heading` white: «1 240 часов · 86 работ · 34 акции»); the form column is `max-w-column` with the headline in `text-title-xl`.
- **Performance:** the portal is static; LCP ≤ 2.5 s on 4G (P7 check). It is one of the indexable pages (docs/03).

| RU | KK | EN |
|---|---|---|
| Каждый шаг — в портфолио. | Әр қадамың — портфолиоңда. | Every step counts. |
| Волонтёрство, проекты и ресерчи школы. Каждое достижение подтверждает учитель. | Мектептегі волонтерлік, жобалар мен зерттеулер. Әр жетістікті мұғалім растайды. | Volunteering, projects and research at school. A teacher confirms every achievement. |
| Ученик · Учитель · Комиссия | Оқушы · Мұғалім · Комиссия | Student · Teacher · Committee |
| или | немесе | or |
| Почта · Пароль | Пошта · Құпиясөз | Email · Password |
| Получить код на почту | Поштаға код алу | Get a code by email |
| Войти с паролем | Құпиясөзбен кіру | Sign in with a password |
| Войти | Кіру | Sign in |
| Забыли пароль? | Құпиясөзді ұмыттыңыз ба? | Forgot your password? |
| Учителей подтверждает школа. | Мұғалімдерді мектеп растайды. | Your school confirms teachers. |
| Нужен код приглашения от Qadam. | Qadam-нан шақыру коды керек. | You need an invite code from Qadam. |
| У меня есть код | Менде код бар | I have a code |
| Нет аккаунта? · Зарегистрироваться | Аккаунтыңыз жоқ па? · Тіркелу | No account yet? · Sign up |
| Войти как посетитель | Қонақ ретінде кіру | Look around as a guest |
| Неверная почта или пароль. | Пошта немесе құпиясөз қате. | Wrong email or password. |
| Подтвердите почту — письмо ушло на {email}. | Поштаңызды растаңыз — хат {email} адресіне жіберілді. | Confirm your email — we sent a link to {email}. |
| Слишком много попыток. Попробуйте через минуту. | Әрекет тым көп. Бір минуттан кейін қайталаңыз. | Too many attempts. Try again in a minute. |
| Вход отменён. | Кіру тоқтатылды. | Sign-in cancelled. |

### §7.2 Sign in, sign up, email code and the open-in-browser sheet
`/login`, `/signup?role=`, `/auth/callback`, `/auth/confirm` · A compact · `FocusedShell` · F1.1, N7, L6 · P2
```text
┌────────────────────────────────────────┐
│░<‹> ━━━━━━━━━━━━ ━━━━━━━━━━━━ ─────── ░│
│░░░░░░░░░░░░░░░ {lock 124} ░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Введите код из письма                  │
│ Отправили 6 цифр на a•••@gmail.com.    │
│ Письмо может идти до минуты.           │
│                                        │
│ ▭  4 8 2 · · ·                         │
│                                        │
│ Нет письма? Проверьте «Спам».          │
│ → Изменить почту                       │
│                                        │
│ [■■■■■■■■■■■■■■ Войти ■■■■■■■■■■■■■■■] │
│     · Отправить ещё раз через 0:42 ·   │
└────────────────────────────────────────┘
```
- **`/login`:** the portal form without the role segment, under a compact hero with art `door`; a `Notice` info says why the user is here («Войдите, чтобы открыть заявку.») and the `next` parameter is kept (same-origin paths only; docs/03 R18).
- **`/signup`:** title «Регистрация»; without `?role` it first asks «Кто вы?» with `OptionRow`s (art `gradcap` «Ученик», `clipboard` «Учитель», `search-speech` «Приёмная комиссия»). Committee: the invite `CodeField mask="invite"` comes first (format check only; kept on the device as `qadam:invite:v1`). The lilac `Notice` «Приёмная комиссия: {institution}» appears at committee onboarding step 1, after sign-in, from the authenticated `check_committee_invite` (no guest RPC; §7.3). Then `GoogleButton`, soft «Получить код на почту», ghost «Зарегистрироваться с паролем» (password ≥ 8 characters with show/hide; soft «Создать аккаунт»), and the legal line «Продолжая, вы принимаете {terms} и {privacy}.».
- **Email code** (shared by sign-in and sign-up): step 1 email (`envelope` 124; `type="email"`, `autocomplete="email"`, `inputmode="email"`, typo hints such as «gmial.com»), step 2 code (`lock` 124; `CodeField mask="otp"` submits at six digits; resend after 60 s). The steps use `StepProgress`.
- **`/auth/callback`, `/auth/confirm`:** a `Spinner` 56 with «Входим…», then the role redirect (§6.3). An expired link shows art `hourglass` 124, «Ссылка устарела.» and ink «Отправить новую».
- **Open-in-browser sheet** (in-app browsers; detection in docs/04): `Sheet` with art `door` 64, title «Откройте страницу в браузере», body «Вход через Google не работает внутри {app}. Откройте ссылку в Safari или Chrome — или получите код на почту прямо здесь.»; Android: ink «Открыть в Chrome»; iOS: a step row «Нажмите ⋯ или ↗ в углу экрана → «Открыть в браузере»»; soft «Скопировать ссылку»; ghost «Получить код на почту здесь». The `/go` flow uses the «ты» version without any email-code line or action, because students sign up at the launch with Google only (owner decision; §7.24).
- **Voice:** auth screens use «вы»; the launch flow uses «ты».
- **Desktop:** `SplitLayout panel="fixed"` (no rail) with the step art.

| RU | KK | EN |
|---|---|---|
| Регистрация · Кто вы? | Тіркелу · Сіз кімсіз? | Sign up · Who are you? |
| Ученик · Учитель · Приёмная комиссия | Оқушы · Мұғалім · Қабылдау комиссиясы | Student · Teacher · Admissions committee |
| Код приглашения | Шақыру коды | Invite code |
| Приёмная комиссия: {institution} | Қабылдау комиссиясы: {institution} | Admissions committee: {institution} |
| Зарегистрироваться с паролем · Создать аккаунт | Құпиясөзбен тіркелу · Аккаунт құру | Sign up with a password · Create account |
| Пароль — не короче 8 символов | Құпиясөз кемінде 8 таңба болуы керек | At least 8 characters |
| Продолжая, вы принимаете {terms} и {privacy}. | Жалғастыра отырып, сіз {terms} мен {privacy} қабыл аласыз. ⚑ | By continuing you accept the {terms} and {privacy}. |
| Введите код из письма | Хаттағы кодты енгізіңіз | Enter the code from the email |
| Отправили 6 цифр на {email}. Письмо может идти до минуты. | {email} адресіне 6 сан жібердік. Хат бір минутқа дейін келуі мүмкін. | We sent 6 digits to {email}. It can take up to a minute. |
| Нет письма? Проверьте «Спам» и «Промоакции». | Хат келмеді ме? «Спам» мен «Промоакциялар» бумасын тексеріңіз. ⚑ | No email? Check Spam and Promotions. |
| Изменить почту | Поштаны өзгерту | Change email |
| Отправить ещё раз через {s} с | {s} секундтан кейін қайта жіберу | Resend in {s}s |
| Код не подходит. Проверьте цифры. | Код сәйкес келмейді. Сандарды тексеріңіз. | That code doesn't match. Check the digits. |
| Код устарел. Отправьте новый. | Кодтың мерзімі өтті. Жаңасын жіберіңіз. | The code has expired. Send a new one. |
| Входим… | Кіріп жатырмыз… | Signing you in… |
| Ссылка устарела. · Отправить новую | Сілтеменің мерзімі өтті. · Жаңасын жіберу | This link has expired. · Send a new one |
| Откройте страницу в браузере | Бетті браузерде ашыңыз | Open this page in your browser |
| Вход через Google не работает внутри {app}. Откройте ссылку в Safari или Chrome — или получите код на почту прямо здесь. | {app} ішінде Google арқылы кіру жұмыс істемейді. Сілтемені Safari немесе Chrome-да ашыңыз — немесе кодты осы жерден поштаға алыңыз. | Google sign-in doesn't work inside {app}. Open the link in Safari or Chrome, or get an email code right here. |
| Открыть в Chrome · Скопировать ссылку · Получить код на почту здесь | Chrome-да ашу · Сілтемені көшіру · Кодты осы жерден поштаға алу | Open in Chrome · Copy link · Get an email code here |

### §7.3 Onboarding `/onboarding`
A compact (one question per screen, Fammy "Personalization") · `FocusedShell` · F1.1, N5, N9 · P2
```text
┌────────────────────────────────────────┐
│░<‹> ━━━━ ━━━━ ━━━━ ──── ──── ──── ░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░ {stairs 124} ░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ В каком ты классе?                     │
│                                        │
│ [5] [6] [7] [8] [■9■] [10] [11]        │
│                                        │
│ Класс видят учителя школы.             │
│ Потом его меняет учитель.              │
│                                        │
│                                        │
│ [■■■■■■■■■■■■■■ Далее ■■■■■■■■■■■■■■■] │
└────────────────────────────────────────┘
```
**Student** (up to six questions and a finish screen; docs/01 J-01). Every question has a safe default so «Далее» can be tapped at once. Steps 1–3 stay on the device (`localStorage` `qadam:onb:v1`, cleared on sign-out) until step 3's «Далее» sends them in one `complete_onboarding` call (docs/03 §5.6); steps 4–6 save on their own «Далее». The flow resumes at the first unanswered step; no app route opens before name, consent, school and grade are saved. When no role hint survived the sign-in redirect, a step 0 «Кто вы?» (Я ученик · Я учитель · Я из приёмной комиссии, the last segment preselected) comes first.

| # | Question (RU · KK · EN) | Control | Art | Required | Writes |
|---|---|---|---|---|---|
| 1 | Как тебя зовут? · Атың кім? · What's your name? | two `TextField size="xl"` (Имя, Фамилия; prefilled from Google) + helper «Фамилию видят только учителя. Остальным покажем «Аружан С.».» + `Checkbox` «Принимаю {terms} и {privacy}» (the two links open `/terms` and `/privacy` in a tall `Sheet`) + `LanguageSwitcher` inline | `nametag` | yes: names and the checkbox | legal name → `profile_private`; `display_name` «Имя Ф.» is derived; `p_accept_terms`, `p_privacy_version` |
| 2 | Где ты учишься? · Қай мектепте оқисың? · Where do you study? | school `OptionRow`s (a `SearchField` above them from 9 schools); with one active school it is preselected and the step still shows; then `CodeField mask="school"` «Код школы» + helper «Код есть у классного руководителя и на плакатах в школе.» + ghost «Нет кода? Пропусти — школа подтвердит тебя сама.»; «Моей школы нет» → `Notice` «Пока Qadam работает в пилотных школах.» | `gradcap` | school yes, code no | `p_school_id`, `p_join_code`: a matching code confirms membership at once (docs/01 §8.5); no code or a wrong one leaves it unconfirmed without an error here, because the server checks the code inside `complete_onboarding` (the Home sheet retries it, §7.5) |
| 3 | В каком ты классе? · Нешінші сыныпта оқисың? · What grade are you in? | `NumberTile size="sm"` 5–11 + helper «Класс видят учителя школы. Потом его меняет учитель.» (docs/03 R26: afterwards only staff change the grade) | `stairs` | yes | `p_grade` |
| 4 | Что тебе интересно? · Саған не қызық? · What are you into? | `ChoiceTile variant="row"` multi, up to 5 of the 12 categories (§4.8) + helper «Выбери до 5 — лента подстроится.» | `compass` | no (ghost «Пропустить») | `profiles.interests` |
| 5 | Как подписывать твои работы? · Жұмыстарыңа қалай қол қоямыз? ⚑ · How should we sign your work? | `OptionRow`s «Псевдоним» (preselected; its field shows the generated `qadam-xxxxx`, editable, 3–20 characters, «Не используй настоящие имя и фамилию.») / «Аружан С.» / «Анонимно»; footnote «Можно поменять для каждой работы.» Grades 5–8 keep all three options and add the footnote «На открытой витрине всегда покажем псевдоним или «Автор скрыт».» [N5, N9] | `wand` | yes (default kept) | `profile_private.pseudonym`, `profile_private.author_display_default` |
| 6 | Кто может видеть твой профиль? · Профиліңді кім көре алады? · Who can see your profile? | grades 9–11 only; grades 5–8 skip the step (docs/01 §8.6). `OptionRow`s «Только моя школа» (tag «Рекомендуем», default) / «Школа и приёмные комиссии вузов» (description «Только проверенные работы, часы и грамоты.»); footnote «Гости сайта не видят твоих данных никогда.» | `lock` | yes (default kept) | the committee option calls `set_committee_visibility(true)`; `committee_visible` never changes any other way. `guardian_consent_required` → the step keeps «Только моя школа», shows `Notice` info «Нужно согласие родителей. Мы попросим школу его отметить.» and calls `request_guardian_consent()` (N-33); `only_verified_students` → it keeps «Только моя школа» with «Сначала школа подтвердит, что ты у неё учишься. Потом это можно включить в настройках.» |
| ✓ | Готово, {name}. · Дайын, {name}. · All set, {name}. | `MomentLayout`: art `party` 280; a white card with four `ListRow variant="summary"` rows (Школа · Класс · Интересы · Профиль видят); white `lg` «Открыть ленту» → `/home`; ghost «Связать Telegram» (from P7). An unconfirmed membership adds «Школа подтвердит тебя — тогда можно будет записываться.» (Home then shows the «Подтверди школу» card, §7.5) | `party` | — | onboarding complete |

- **Guardian consent** is never asked from the student: school staff record it (§7.34 «Ученики», `record_guardian_consent`); step 6 and the settings toggle (§7.31) only request it.
- **Launch variant** (`/go`, §7.24): the landing form collects step 1 (names, consent) and step 3 (grade) before the Google redirect; the campaign sets the school and confirms membership (`school_verified_via = 'campaign'`); steps 4–6 wait for the Home `PromoCard` «Закончи профиль — 30 секунд», and the defaults apply meanwhile (pseudonym signature, school-only profile).

**Teacher:** 1 «Как вас зовут?» (Фамилия, Имя, Отчество optional, plus the consent `Checkbox` «Принимаю {terms} и {privacy}»; `nametag`) · 2 «Как к вам обращаются ученики?» (prefilled «Гульнара Сериковна»; `envelope`) · 3 «В какой школе вы работаете?» (`gradcap`) · 4 «Что вы ведёте?» (`ChipGroup` multi of subjects; `book`) · 5 «Ваша роль в школе» (`OptionRow`s «Учитель» / «Завуч», note «Права завуча выдаёт администратор Qadam после проверки.»; `clipboard`) → the pending state (§7.4) [ROLE3].

**Committee:** 1 the invite code (art `lock`: `key` is unsafe on violet, §4.3; `CodeField mask="invite"` prefilled from `qadam:invite:v1`, which `/signup` saved, §7.2; checked with the authenticated `check_committee_invite`; a valid code shows the lilac `Notice` «Приёмная комиссия: {institution}»; an invalid, expired or used-up code shows «Код не подошёл. Попросите новый у администратора Qadam.») · 2 «Как вас зовут?» + «Должность (необязательно)» (`nametag`; the position is stored as `committee_members.position`) · 3 a `MomentLayout` «Что вы увидите» (art `search-speech`; three white lines: «Только учеников, которые открыли профиль для комиссий.», «Только проверенные работы, часы и грамоты.», «Каждый просмотр и выгрузка записываются — ученик видит название вуза.»; white «Понятно») · 4 «Правила работы с данными» (`Checkbox` «Использую данные учеников только для приёма» + terms link; ink «Начать»; `scales`) [ROLE4].

- **Desktop:** `SplitLayout panel="fixed"` without the rail; the panel shows the step art at 420; the column holds the question.

| RU | KK | EN |
|---|---|---|
| Далее · Пропустить | Әрі қарай · Өткізіп жіберу | Next · Skip |
| Кто вы? · Я ученик · Я учитель · Я из приёмной комиссии | Сіз кімсіз? · Мен оқушымын · Мен мұғаліммін · Мен қабылдау комиссиясынанмын | Who are you? · I'm a student · I'm a teacher · I'm from an admissions committee |
| Фамилию видят только учителя. Остальным покажем «{name}». | Тегіңді тек мұғалімдер көреді. Басқаларға «{name}» деп көрсетеміз. | Only teachers see your surname. Others see “{name}”. |
| Принимаю {terms} и {privacy} | {terms} мен {privacy} қабылдаймын | I accept the {terms} and the {privacy} |
| Код школы · Код есть у классного руководителя и на плакатах в школе. | Мектеп коды · Код сынып жетекшісінде және мектептегі плакаттарда бар. | School code · Your class teacher has the code; it's also on posters at school. |
| Нет кода? Пропусти — школа подтвердит тебя сама. | Код жоқ па? Өткізіп жібер — мектеп сені өзі растайды. | No code? Skip it — your school will confirm you. |
| Моей школы нет · Пока Qadam работает в пилотных школах. | Менің мектебім жоқ · Әзірге Qadam тек пилоттық мектептерде жұмыс істейді. | My school isn't listed · Qadam only works in pilot schools for now. |
| Класс видят учителя школы. Потом его меняет учитель. | Сыныбыңды мектеп мұғалімдері көреді. Кейін оны мұғалім өзгертеді. ⚑ | Teachers at your school see your grade. Later, a teacher updates it. |
| Выбери до 5 — лента подстроится. | 5-ке дейін таңда — лента соған бейімделеді. | Pick up to 5 — your feed will adjust. |
| Псевдоним · Анонимно · Не используй настоящие имя и фамилию. | Бүркеншік ат · Анонимді · Шын аты-жөніңді жазба. | Pseudonym · Anonymous · Don't use your real name. |
| Можно поменять для каждой работы. | Әр жұмыс үшін өзгертуге болады. | You can change it for each work. |
| На открытой витрине всегда покажем псевдоним или «Автор скрыт». | Ашық витринада әрдайым бүркеншік атың немесе «Автор жасырылған» көрсетіледі. | On the public showcase we always show your pseudonym or “Author hidden”. |
| Только моя школа · Рекомендуем | Тек менің мектебім · Ұсынамыз | Only my school · Recommended |
| Школа и приёмные комиссии вузов · Только проверенные работы, часы и грамоты. | Мектеп және ЖОО қабылдау комиссиялары · Тек тексерілген жұмыстар, сағаттар мен мадақтамалар. | My school and university admissions · Only reviewed work, confirmed hours and certificates. |
| Гости сайта не видят твоих данных никогда. | Сайт қонақтары сенің деректеріңді ешқашан көрмейді. | Site guests never see your data. |
| Нужно согласие родителей. Мы попросим школу его отметить. | Ата-анаңның келісімі керек. Мектептен оны белгілеуді сұраймыз. | A parent's consent is needed. We'll ask your school to record it. |
| Сначала школа подтвердит, что ты у неё учишься. Потом это можно включить в настройках. | Алдымен мектеп сенің сонда оқитыныңды растайды. Содан кейін мұны баптаулардан қосуға болады. ⚑ | First your school confirms that you study there. Then you can turn this on in settings. |
| Открыть ленту · Связать Telegram | Лентаны ашу · Telegram-ды байланыстыру | Open the feed · Connect Telegram |
| Школа подтвердит тебя — тогда можно будет записываться. | Мектеп сені растайды — содан кейін жазыла аласың. | Your school will confirm you — then you can join actions. |

### §7.4 Teacher pending state
`/teacher` while verification is `pending` · A · `AppShell` (teacher) · ROLE3 · P2
```text
┌────────────────────────────────────────┐
│░ ≡Qadam ░░░░░░░░░░░░░░░░░░░ <bell> Рус░│
│░░░░░░░░░░░░░ {hourglass 212} ░░░░░░░░░░│
├────────────────────────────────────────┤
│ Школа проверяет ваш аккаунт.           │
│ Обычно это занимает день. Мы напишем,  │
│ когда всё будет готово.                │
│ ┌────────────────────────────────────┐ │
│ │ Пока заявку не подтвердят, доступны│ │
│ │ витрина и профиль.                 │ │
│ └────────────────────────────────────┘ │
│ [■■■■■■■■■■ Смотреть витрину ■■■■■■■■] │
├════════════════════════════════════════┤
│▣Входящие ▢События ▢Проверка ▢Профиль   │
└────────────────────────────────────────┘
```
- The other teacher tabs show `StatusScreen kind="noAccess"` with the reason «Доступ откроется после подтверждения школой.». From P7 the body says «Мы напишем в Telegram.» and a soft «Связать Telegram» appears. No approval email is sent, so the body never promises one.
- **Rejected:** `StatusPill` «Отклонён», the reason, ink «Отправить заявку снова» (`reapply_teacher`, at most 3 a day; docs/01 US-AUTH-06), a school picker «Изменить школу» only with more than one active school (it feeds `reapply_teacher(p_school_id)`; a pending teacher never sees it), and soft «Написать администратору» (mailto from the school record).

| RU | KK | EN |
|---|---|---|
| Школа проверяет ваш аккаунт. | Мектеп аккаунтыңызды тексеріп жатыр. | Your school is checking your account. |
| Обычно это занимает день. Мы напишем, когда всё будет готово. | Әдетте бұл бір күнге созылады. Дайын болғанда хабарлаймыз. | This usually takes a day. We'll let you know when it's done. |
| Пока заявку не подтвердят, доступны витрина и профиль. | Өтінім расталғанша көрме мен профиль ғана қолжетімді. ⚑ | Until you're confirmed, you can use the showcase and your profile. |
| Смотреть витрину | Көрмені көру | Browse the showcase |
| Изменить школу | Мектепті өзгерту | Change school |
| Доступ откроется после подтверждения школой. | Мектеп растағаннан кейін рұқсат ашылады. | Access opens once your school confirms you. |

### §7.5 Student home `/home`
A · `AppShell` · FLOW2, F1.2, F2.2, L2, ROLE5 · P1 (shell), P3 (data)
```text
┌────────────────────────────────────────┐
│░ ≡Qadam ░░░░░░░░░░░░░ <⌕> <bell•> Рус ░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░ {art 212} ░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Суббота, 19 декабря                    │
│ Скоро: субботник                       │
│ в Ботаническом саду                    │
│ [■■■■■■■■■ Мой QR на событие ■■■■■■■■■]│
│ {plan} На этой неделе: 3             › │
│  (✓)  (✓)  ( )  (•)  ( )  ( )  ( )     │
│  пн   вт   ср   чт   пт   сб   вс      │
│ ┌────────────────────────────────────┐ │
│ │ 24 ч волонтёрства                  │ │
│ │ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▒▒▒▭▭▭▭▭▭▭▭     │ │
│ │ Ждёт подтверждения: 3 ч            │ │
│ │ Акции      Работы      Грамоты     │ │
│ │ 9          4           5           │ │
│ └────────────────────────────────────┘ │
│ Ближайшее                       Все ›  │
│ [19] Субботник · 10:00      «В списке» │
│ [18] Сбор книг · 15:00               › │
├════════════════════════════════════════┤
│▣Главная ▢Волонтёрство ▢Проекты ▢Профиль│
└────────────────────────────────────────┘
```
**The one ink button** follows docs/01 §4.2.1, which owns the order and the conditions; the first match wins, and the hero art changes with it (Fammy Today: one button per screen):
| # | Condition (docs/01 §4.2.1) | Title (RU · KK · EN) | Ink button (RU · KK · EN) | Hero art |
|---|---|---|---|---|
| 1 | a coordinator grant is live today [ROLE5] | Сегодня ты на сканере · Бүгін сен сканердесің ⚑ · You're on the scanner today | Открыть сканер · Сканерді ашу · Open scanner | `pegboard` |
| 2 | an active coupon in an open campaign [L2] | Твой купон в буфет готов · Буфет купоның дайын · Your buffet coupon is ready | Открыть купон · Купонды ашу · Open coupon | `gift` |
| 3 | one of my events starts within 3 h | Скоро: {title} · Жақында: {title} · Coming up: {title} | Мой QR на событие · Іс-шараға арналған QR-кодым · My event QR | category art |
| 4 | school membership unconfirmed [N9] | Подтверди школу · Мектебіңді раста · Confirm your school | Подтвердить школу · Мектепті растау · Confirm my school (opens the «Подтверди школу» sheet) | `gradcap` |
| 5 | a work of mine is `needs_revision` | Учитель вернул работу · Мұғалім жұмысты қайтарды · Your teacher sent a work back | Доработать работу · Жұмысты пысықтау · Revise my work | `highlighter` |
| 6 | a draft exists | Черновик ждёт · Қаралама күтіп тұр ⚑ · Your draft is waiting | Продолжить черновик · Қараламаны жалғастыру ⚑ · Continue the draft | `lightbulb` |
| 7 | otherwise | no signups yet: Начни с одной акции · Бір акциядан баста · Start with one action; else: Что дальше? · Әрі қарай не істейміз? ⚑ · What's next? | Найти акцию · Акция табу · Find an action | `compass` (no signups yet) · `stairs` |

- **Words block:** overline = today's date, formatted on the server (§8.4); title `text-title` (h1); the ink `lg` button inline under it.
- **Then:** the «Подтверди школу» card (below) · `ActivityStrip` (this week's schedule; no streaks) · `SummaryCard` (confirmed hours this school year; pending as a `lilac-2` segment; no goal: a personal goal is Stage 2, docs/01 US-ENG-01) [F1.2] · at most one `PromoCard` (install, Telegram or «Закончи профиль — 30 секунд») · «Ближайшее» (compact `EventCard`s, ≤ 3) · «Для тебя» (`EventCard`s matching interests, ≤ 3; hidden when none) · «Ищут в команду» (`TeamCallCard`s matching skills, ≤ 2) · «Мои работы» (`WorkCard context="mine"`, ≤ 2).
- **«Подтверди школу» card** [N9] (docs/01 §4.2, US-PRIV-02): while membership is unconfirmed (limited mode, docs/03 §5.9), a lilac `rounded-card` with art `gradcap` 40, title «Подтверди школу», body «Введи код школы — и можно записываться на акции.» and the `violet-press` `TextLink` «Ввести код» that opens the sheet. It is not repeated while rule 4 holds the hero, and it disappears once membership is confirmed by any method. **Declined** (`profile_private.membership_declined_at` set by «Не наш ученик», docs/03 Δ2 item 7): the same card with title «Школа тебя не нашла» and body «Если ты учишься здесь, введи код школы — его знает классный руководитель.»; the `TextLink` stays «Ввести код».
- **«Подтверди школу» sheet** (E; the same sheet opens from the card, from rule 4, from `EventCard` `unconfirmed` and from every action that needs membership: join, publish, apply): art `gradcap` 64, title «Подтверди школу», body «Код есть у классного руководителя и на плакатах в школе.», `CodeField mask="school"` «Код школы» (6 characters, case and spaces ignored), ink «Подтвердить», ghost «Отмена», footnote «Нет кода? Школа подтвердит тебя сама.». Submit calls `submit_school_join_code(p_join_code)` (docs/03 Δ2):

  | Result | Shows |
  |---|---|
  | `true`, or `already_verified` | the sheet closes; toast «Школа подтверждена.»; the card, rule 4 and every `unconfirmed` state disappear |
  | `join_code_invalid` | field error «Код не подходит. Проверь буквы и цифры.»; the input stays |
  | `rate_limited` (10 attempts in an hour) | the field turns `locked`; `Notice` danger «Слишком много попыток. Попробуй через час.»; ink «Подтвердить» explains itself with `aria-disabled` |
  | offline | toast «Нет сети — попробуй, когда связь вернётся.» |
- **New student:** the summary shows 0 with «Первая акция — и здесь появятся часы.».
- **Desktop:** `SplitLayout panel="fixed"`: the state art at 420 with supports `ball` and `rocket`; the column holds the same stack.

| RU | KK | EN |
|---|---|---|
| На этой неделе: {n} | Осы аптада: {n} | This week: {n} |
| {n} ч волонтёрства | {n} сағат волонтерлік ⚑ | {n} h of volunteering |
| Ждёт подтверждения: {n} ч | Растауды күтуде: {n} сағ | Awaiting confirmation: {n} h |
| Акции · Работы · Грамоты | Акциялар · Жұмыстар · Мадақтамалар | Actions · Works · Certificates |
| Первая акция — и здесь появятся часы. | Алғашқы акциядан кейін сағаттар осында шығады. | Your hours appear here after your first action. |
| Ближайшее · Для тебя · Ищут в команду · Мои работы · Все | Жақын арада · Саған арналған · Командаға адам іздейді · Менің жұмыстарым · Барлығы | Coming up · For you · Teams looking for people · My works · All |
| Закончи профиль — 30 секунд | Профильді аяқта — 30 секунд | Finish your profile — 30 seconds |
| Подтверди школу · Введи код школы — и можно записываться на акции. · Ввести код | Мектебіңді раста · Мектеп кодын енгіз — сонда акцияларға жазыла аласың. · Кодты енгізу | Confirm your school · Enter the school code and you can join actions. · Enter the code |
| Школа тебя не нашла · Если ты учишься здесь, введи код школы — его знает классный руководитель. | Мектеп сені таппады ⚑ · Осында оқысаң, мектеп кодын енгіз — оны сынып жетекшісі біледі. ⚑ | Your school couldn't find you · If you study here, enter the school code — your class teacher has it. |
| Код школы · Код есть у классного руководителя и на плакатах в школе. · Подтвердить · Нет кода? Школа подтвердит тебя сама. | Мектеп коды · Код сынып жетекшісінде және мектептегі плакаттарда бар. · Растау · Код жоқ па? Мектеп сені өзі растайды. | School code · Your class teacher has the code; it's also on posters at school. · Confirm · No code? Your school will confirm you. |
| Код не подходит. Проверь буквы и цифры. | Код сәйкес келмейді. Әріптер мен сандарды тексер. | That code doesn't match. Check the letters and digits. |
| Слишком много попыток. Попробуй через час. | Әрекет тым көп. Бір сағаттан кейін қайталап көр. | Too many tries. Try again in an hour. |
| Школа подтверждена. | Мектеп расталды. | School confirmed. |

### §7.6 Volunteering feed `/volunteer`
B · `AppShell` · F2.1, F2.2, F5.1 · P3
```text
┌────────────────────────────────────────┐
│ ≡Qadam               <+> <⌕> <bell> Рус│
│ Волонтёрство                           │
│ |●Все                |  Мои          | │
│ (●Фильтры 2)(Эта неделя)(Офлайн)(Есть м│
│ Эта неделя                             │
│ ┌────────────────────────────────────┐ │
│ │{seedling} Сб, 19 дек · 10:00       │ │
│ │           Субботник в              │ │
│ │           Ботаническом саду        │ │
│ │ ‹Офлайн› ‹+3 ч›  12 из 30 мест     │ │
│ │ (Г) Г. Сериковна   [■Записаться■]  │ │
│ └────────────────────────────────────┘ │
│ ┌────────────────────────────────────┐ │
│ │{book} Пт, 18 дек · 15:00           │ │
│ │       Сбор книг для детского дома  │ │
│ │ ‹Гибрид› ‹+2 ч›  Осталось 3 места  │ │
│ │ (B) BINOM School       «В списке»  │ │
│ └────────────────────────────────────┘ │
├════════════════════════════════════════┤
│▢Главная ▣Волонтёрство ▢Проекты ▢Профиль│
└────────────────────────────────────────┘
```
- **Header:** soft `IconButton` «+» «Предложить акцию» → `/volunteer/new` (student proposal; goes live only after a teacher approves and becomes curator) · search · bell · language.
- **Segments:** «Все» (upcoming, grouped «Сегодня» / «Эта неделя» / «Позже») · «Мои» (grouped «Скоро» = registered and waitlisted, «Ждут подтверждения», «Прошли» = confirmed with hours).
- **`FilterBar`:** Фильтры (n) · Эта неделя · Офлайн · Онлайн · Есть места. **`FilterSheet`** [F2.1]: Дата (Сегодня · Эта неделя · Этот месяц · Выбрать даты → two `DateTimeField`s) · Формат (Офлайн · Онлайн · Гибрид) · Места (Любые · Есть свободные · 10 и больше) · Кто организует (Учителя · Школа · Ученики) · Категория (`ChoiceTile variant="row"` multi, §4.8).
- **Cards:** `EventCard variant="feed"` with one-click join (§5.7.1) [F2.2].
- **Limited mode** (membership unconfirmed, docs/03 §5.9): only public actions appear; the «Подтверди школу» card (§7.5) sits above the list and every card shows the `unconfirmed` state; «Предложить акцию» opens the same sheet.
- **Empty:** §7.33 rows 1–3.
- **Desktop:** mist page; `text-title-xl` title with soft `md` «Предложить акцию»; the filters as a 280 left column; cards in 2 columns (3 at ≥ 1440).

| RU | KK | EN |
|---|---|---|
| Волонтёрство · Все · Мои | Волонтерлік · Барлығы · Менікі | Volunteering · All · Mine |
| Предложить акцию | Акция ұсыну | Propose an action |
| Фильтры · Эта неделя · Офлайн · Онлайн · Гибрид · Есть места | Сүзгілер · Осы апта · Офлайн · Онлайн · Аралас ⚑ · Орын бар | Filters · This week · Offline · Online · Hybrid · Spots left |
| Сегодня · Эта неделя · Позже · Скоро · Ждут подтверждения · Прошли | Бүгін · Осы апта · Кейінірек · Жақында · Растауды күтуде · Өтті | Today · This week · Later · Coming up · Awaiting confirmation · Past |
| Дата · Этот месяц · Выбрать даты | Күні · Осы ай · Күндерді таңдау | Date · This month · Pick dates |
| Места · Любые · Есть свободные · 10 и больше | Орындар · Кез келген · Бос орын бар · 10 және одан көп | Spots · Any · Spots left · 10 or more |
| Кто организует · Учителя · Школа · Ученики | Кім ұйымдастырады · Мұғалімдер · Мектеп · Оқушылар | Organised by · Teachers · School · Students |
| Категория · Сбросить · Показать {n} | Санат · Тазарту · {n} көрсету | Category · Reset · Show {n} |
| {taken} из {capacity} мест | Орын: {taken}/{capacity} | {taken} of {capacity} spots taken |
| Предложил ученик · куратор {name} | Оқушы ұсынды · жетекші {name} ⚑ | Proposed by a student · curator {name} |

### §7.7 Initiative detail `/volunteer/[id]` (and `/explore/initiatives/[id]`)
A · `AppShell` (pushed) · F2.2, F2.3, F5.2, F6.3 · P3
```text
┌────────────────────────────────────────┐
│░<‹>░░░░░░░░░░░░░░░░░░░░░░░░░░░░<···>░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░ {seedling 212} ░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Сб, 19 декабря · 10:00–13:00           │
│ Субботник в Ботаническом саду          │
│ «✓ В списке»  ‹Офлайн›  ‹+3 ч›         │
│ [■■■■■■■■■ Мой QR на событие ■■■■■■■■■]│
│            · Отменить запись ·         │
│ ────────────────────────────────────── │
│ <pin> Ботанический сад, главный вход   │
│ (28/30) Свободно 2 места               │
│ (Г) Куратор: Гульнара Сериковна        │
│ Что взять                              │
│ Воду и удобную обувь. Перчатки дадим.  │
│ О деле                                 │
│ Убираем аллеи и сажаем ели.            │
└────────────────────────────────────────┘
```
| State | Words block |
|---|---|
| open | ink «Записаться» (one tap, optimistic; toast «Ты в списке. Напомним за день.») [F2.2] |
| school membership unconfirmed (docs/01 §7.2) | ink «Подтверди школу, чтобы записаться» → the «Подтверди школу» sheet (§7.5); after confirmation the state becomes open (or full) |
| full, waitlist on | soft «В лист ожидания» + `text-small` «Место в очереди будет: 3» |
| registered | pill «В списке» + ink «Мой QR на событие» (→ `/me/qr`) + ghost «Отменить запись» (`ConfirmSheet`) |
| waitlisted | pill «Лист ожидания» + `text-small` «Место в очереди: 2» + ghost «Выйти из очереди» |
| attended, not yet confirmed | pill «Ждёт подтверждения» + `Notice` info «Куратор подтвердит участие — тогда придут часы и грамота.» |
| confirmed | pill «Участие подтверждено · +3 ч» + soft «Открыть грамоту» |
| cancelled by the organiser | `Notice` danger «Акция отменена» + the reason; no actions |
| grade-limited | `text-small text-muted` «Для 9–11 классов»; no join button |
| past | pill «Акция прошла»; no actions |
| the student's own proposal, pending | pill «Ждёт одобрения учителя» + `Notice` info «Учитель проверит и станет куратором.» |

- **«···» menu:** «Добавить в календарь» (.ics) · «Поделиться ссылкой» · «Пожаловаться» [N9].
- **Facts:** place (`map-pin` glyph, plain text, «Скопировать адрес»), places `Ring` 60, curator (`Avatar` 24 + display name), «Что взять», «О деле». Never a list of participants for students or guests.
- **Overlapping signup:** `ConfirmSheet` «В это время ты уже в списке на «{title}».» with ink «Всё равно записаться».
- **Guest version** `/explore/initiatives/[id]` (docs/01 US-SHOW-02): the same page without participant data; ink «Записаться» → `/signup?role=student&src=showcase&next=/volunteer/[id]` with the `text-small text-muted` line «Записаться могут ученики школы.» under it, and ghost «Уже есть аккаунт? Войти» → `/login?next=/volunteer/[id]`. A cancelled or past action hides «Записаться» and shows its banner.
- **Desktop:** `DetailLayout`: hero card (category art 212) + main 720 (about, place, curator) + sticky aside 360 (pills, the ink button, places `Ring` 76, hours).

| RU | KK | EN |
|---|---|---|
| Записаться · В лист ожидания · Отменить запись · Выйти из очереди | Жазылу · Күту тізіміне жазылу · Жазылудан бас тарту · Кезектен шығу | Join · Join the waitlist · Cancel my spot · Leave the waitlist |
| Ты в списке. Напомним за день. · Отменить | Сен тізімдесің. Бір күн бұрын еске саламыз. · Болдырмау | You're in. We'll remind you a day before. · Undo |
| Место в очереди: {n} | Кезектегі орның: {n} | Place in line: {n} |
| Куратор подтвердит участие — тогда придут часы и грамота. | Жетекші қатысуды растағанда сағаттар мен мадақтама келеді. ⚑ | Your hours and certificate arrive once the curator confirms. |
| Акция отменена | Акция тоқтатылды ⚑ | This action was cancelled |
| Для {from}–{to} классов | {from}–{to} сыныптар үшін | For grades {from}–{to} |
| Свободно мест: {n} | Бос орын: {n} | Spots left: {n} |
| Что взять · О деле · Куратор | Не алу керек · Іс туралы · Жетекші ⚑ | What to bring · About · Curator |
| Добавить в календарь · Поделиться ссылкой · Пожаловаться | Күнтізбеге қосу · Сілтемемен бөлісу · Шағымдану | Add to calendar · Share link · Report |
| Отменить запись? · Место отдадим следующему в очереди. | Жазылудан бас тартасың ба? · Орынды кезектегі келесі адамға береміз. | Cancel your spot? · We'll give it to the next person in line. |
| Подтверди школу, чтобы записаться | Жазылу үшін мектебіңді раста | Confirm your school to join |
| Акция прошла · Ждёт одобрения учителя | Акция өтті · Мұғалімнің мақұлдауын күтуде | This action is over · Waiting for a teacher's approval |
| Записаться могут ученики школы. · Уже есть аккаунт? Войти | Тек мектеп оқушылары жазыла алады. · Аккаунтыңыз бар ма? Кіру | Only students of the school can join. · Already have an account? Sign in |

### §7.8 My QR `/me/qr`
C · `FocusedShell` (`MomentLayout`) · F2.3, F6.3 · P3 (Telegram button: P7)
```text
┌────────────────────────────────────────┐
│░<‹>░░░░░░ Мой QR участника ░░░░░░░░░░░░│
│░░░░░░░┌────────────────────────┐░░░░░░░│
│░░░░░░░│                        │░░░░░░░│
│░░░░░░░│         QR 240         │░░░░░░░│
│░░░░░░░│                        │░░░░░░░│
│░░░░░░░│  Аружан С. · 9 класс   │░░░░░░░│
│░░░░░░░│                        │░░░░░░░│
│░░░░░░░└────────────────────────┘░░░░░░░│
│                                        │
│  Покажи QR организатору на входе.      │
│  Субботник · сегодня, 10:00            │
│  Сделай экран ярче — QR считается      │
│  быстрее.                              │
│                                        │
│  [□□□□□□ Открыть в Telegram □□□□□□□□]  │
│           · Обновить код ·             │
└────────────────────────────────────────┘
```
- `QRCard size={240}` on violet with `quiet="bottom"`; the text below sits in the quiet zone.
- **No code under this QR:** the participant payload is `qadam:p:<22 characters>` with no short form, and `mark_attendance` accepts only the token or a user id (docs/03 §8.5, §17.1). The holder line (display name + grade) lets the organiser check the face; when a scan fails, the organiser ticks the student in the list (§7.20). This QR is the one exception to the printed-code rule (§9).
- **Offline:** after the first online view the token and display data live in local storage (research ruling), so the screen renders without a network with «Сохранено на телефоне»; cleared on sign-out.
- «Обновить код» → `ConfirmSheet` «Обновить QR-код?» / «Старый код перестанет работать.» (revokes and reissues).
- White «Открыть в Telegram» (bot `/qr`, F6.3) appears from P7.
- **Desktop:** the same column centred on violet with the line «Открой эту страницу на телефоне».

| RU | KK | EN |
|---|---|---|
| Мой QR участника | Қатысушының QR-коды | My participant QR |
| Покажи QR организатору на входе. | QR-кодты кіреберісте ұйымдастырушыға көрсет. | Show this QR to the organiser at the entrance. |
| Сделай экран ярче — QR считается быстрее. | Экранды жарығырақ қыл — QR тезірек оқылады. | Turn up the brightness — the QR scans faster. |
| Сохранено на телефоне | Телефонда сақталған | Saved on this phone |
| Открыть в Telegram · Обновить код | Telegram-да ашу · Кодты жаңарту | Open in Telegram · Renew code |
| Обновить QR-код? · Старый код перестанет работать. | QR-кодты жаңарту керек пе? · Ескі код жұмыс істемейді. | Renew the QR code? · The old code will stop working. |
| Открой эту страницу на телефоне | Бұл бетті телефоннан аш | Open this page on your phone |

### §7.9 Projects feed `/projects` (and `/hackathons`)
B · `AppShell` · FLOW2, F3.1–F3.3, F5.1 · P4
```text
┌────────────────────────────────────────┐
│ ≡Qadam               <■+> <⌕> <bell>Рус│
│ Проекты и ресерчи                      │
│ |●Работы    |  Команды  | Хакатоны   | │
│ (●Все)(Мои)(Проекты)(Ресерчи)(Биология)│
│ ┌────────────────────────────────────┐ │
│ │{search-speech} ‹Ресерч› ‹Биология› │ │
│ │ Качество воды в реке Есиль         │ │
│ │ (☼) Аружан С.        ✔ Проверено   │ │
│ │ ‹Ищут: аналитик›   3 файла · 12 дек│ │
│ └────────────────────────────────────┘ │
│ ┌────────────────────────────────────┐ │
│ │ [ обложка 16:9                   ] │ │
│ │ ‹Проект› ‹Информатика›             │ │
│ │ Бот расписания для BINOM           │ │
│ │ (?) Автор скрыт      ✔ Проверено   │ │
│ └────────────────────────────────────┘ │
├════════════════════════════════════════┤
│▢Главная ▢Волонтёрство ▣Проекты ▢Профиль│
└────────────────────────────────────────┘
```
- **Header:** ink `IconButton` «+» «Новая работа» → `/projects/new` (§1.2 exception) · search · bell · language. Title = the spec's «Проекты и ресерчи»; the tab label is «Проекты».
- **Segments:** «Работы» (reviewed works of the school; chip «Мои» shows your own works with `StatusPill`s, drafts included) · «Команды» (`TeamCallCard`s; soft «Открыть набор в команду» at the top) · «Хакатоны» (`HackathonCard`s; `/hackathons` renders this segment).
- **Chips:** Все · Мои · Проекты · Ресерчи + subjects.
- **Empty:** §7.33 rows 4–6.
- **Desktop:** mist page; 3-column card grid; «Мои» switches to a `DataTable` (title, type, status, updated).

| RU | KK | EN |
|---|---|---|
| Проекты и ресерчи | Жобалар мен зерттеулер | Projects and research |
| Работы · Команды · Хакатоны | Жұмыстар · Командалар · Хакатондар | Works · Teams · Hackathons |
| Все · Мои · Проекты · Ресерчи | Барлығы · Менікі · Жобалар · Зерттеулер | All · Mine · Projects · Research |
| Новая работа | Жаңа жұмыс | New work |
| Проект · Ресерч | Жоба · Зерттеу | Project · Research |
| Ищут: {role} | Іздейді: {role} | Looking for: {role} |
| Автор скрыт | Автор жасырын | Author hidden |
| Открыть набор в команду | Командаға адам іздеу ⚑ | Find teammates |

### §7.10 Work builder `/projects/new` (and `/projects/[id]/edit`)
A compact (focused flow) · `FocusedShell` · F3.1, F3.2, N4, N5 · P4
```text
┌────────────────────────────────────────┐
│░<✕> ━━━ ━━━ ━━━ ━━━ ─── ─── ─── ░░░░░░░│
│░░░░░░░░░░░░ {document 124} ░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Файлы и ссылки                         │
│ ┌────────────────────────────────────┐ │
│ │         {document 64}              │ │
│ │          Добавь файлы              │ │
│ │  PDF, DOCX, PPTX, XLSX, JPG, PNG,  │ │
│ │  WebP · до 20 МБ                   │ │
│ │ [ Выбрать файлы ] · Добавить ссылку│ │
│ └────────────────────────────────────┘ │
│ [PDF] Отчёт_Есиль.pdf    2,4 МБ   <✕>  │
│ [JPG] Пробы_воды.jpg  ▬▬▬▭ 64 %   <✕>  │
│ [▶]  youtube.com/watch…           <✕>  │
│                                        │
│ [■■■■■■■■■■■■■■ Далее ■■■■■■■■■■■■■■■] │
│         · Сохранить черновик ·         │
└────────────────────────────────────────┘
```
| # | Step (RU · KK · EN) | Controls | Art |
|---|---|---|---|
| 1 | Что публикуешь? · Не жариялайсың? · What are you publishing? | `ChoiceTile variant="stack"`: «Проект» (`rocket`) / «Ресерч» (`search-speech`); opened from a hackathon: preset + `Notice` «Для хакатона «{title}»» | `lightbulb` |
| 2 | Название и описание · Атауы мен сипаттамасы · Title and description | `TextField` (5–160 characters, docs/01 US-WORK-01) + `TextArea` (100–5000, counter) | `highlighter` |
| 3 | Предмет и теги · Пән мен тегтер · Subject and tags | `SelectField` «Предмет» + `ChipGroup` tags (≤ 5) + «Свой тег» | `book` |
| 4 | Файлы и ссылки · Файлдар мен сілтемелер · Files and links | `FileDrop` + `FileRow`s; link field validates the URL and detects video or repository [N4]; images get the fallback alt text of §4.10 (a per-image description field is Stage 2) | `document` |
| 5 | Нужна команда? · Команда керек пе? · Need a team? | `Toggle`; when on: role rows «Дизайнер», «Разработчик», «Аналитик», «Своя роль» with `Stepper`s 1–3 [F3.2]. Anonymous works cannot open a team call (`Notice`) | `blocks` |
| 6 | Кто увидит работу · Жұмысты кім көреді · Who will see it | `OptionRow`s signature («Псевдоним» / «Аружан С.» / «Анонимно», preset from the default) [N5] + `OptionRow`s visibility («Только я» / «Школа» (default) / «Открытая витрина» with the description «Появится на витрине после проверки») + `SelectField` «Кому на проверку» (a teacher, optional) | `lock` |
| 7 | Проверь и отправь · Тексеріп, жібер · Check and send | `ListRow variant="summary"` per answer with «Изменить»; `Checkbox` «В файлах нет моей фамилии» when the signature is not the name; ink «Отправить на проверку», ghost «Сохранить черновик» | `envelope` |
| ✓ | Работа на проверке. · Жұмыс тексеруде. · Your work is in review. | `MomentLayout`, art `hourglass` 280, body «Обычно проверяют за {n} дня. Напишем, когда учитель посмотрит.», white «К моим работам», ghost «Опубликовать ещё» | `hourglass` |

- **Validation** on «Далее» and on send: title ≥ 5, description ≥ 100 characters, at least one file or link; per-file errors from `FileDrop`. Forms with errors show `ErrorSummary` on step 7.
- **Saving:** the draft autosaves after every step; uploads go from the browser straight to Storage with per-file progress (decisions). Close ✕ asks «Сохранить черновик?».
- **Edit** (`/projects/[id]/edit`): content is editable only in `draft` and `needs_revision` (`private.can_edit_work`, docs/01 §7.6): steps 2–6 as one scrolling form with a sticky ink «Отправить повторно» (`needs_revision`) or «Отправить на проверку» (`draft`). A `submitted` work opens read-only with ghost «Отозвать с проверки» (`withdraw_work` returns it to `draft`). A `reviewed` work opens read-only with `Notice` info «Чтобы изменить проверенную работу, попроси учителя вернуть её на доработку.»; only signature and visibility stay editable there, in every status (`set_work_visibility`).
- **Desktop:** `SplitLayout panel="fixed"` without the rail; the panel shows the step art; on step 4 the column widens to `max-w-reading`.

| RU | KK | EN |
|---|---|---|
| Добавь файлы · Выбрать файлы · Добавить ссылку | Файл қос · Файлдарды таңдау · Сілтеме қосу | Add files · Choose files · Add a link |
| PDF, DOCX, PPTX, XLSX, JPG, PNG, WebP · до {n} МБ | PDF, DOCX, PPTX, XLSX, JPG, PNG, WebP · {n} МБ-қа дейін | PDF, DOCX, PPTX, XLSX, JPG, PNG, WebP · up to {n} MB |
| Только я · Школа · Открытая витрина · Появится на витрине после проверки | Тек мен · Мектеп · Ашық витрина · Тексерілгеннен кейін витринада шығады | Only me · School · Public showcase · Shows on the showcase after review |
| Кому на проверку | Кімге тексеруге | Who reviews it |
| В файлах нет моей фамилии | Файлдарда тегім жоқ | My surname isn't in the files |
| Отправить на проверку · Сохранить черновик · Отправить повторно | Тексеруге жіберу · Нобайды сақтау ⚑ · Қайта жіберу | Send for review · Save draft · Send again |
| Обычно проверяют за {n} дня. Напишем, когда учитель посмотрит. | Әдетте {n} күнде тексереді. Мұғалім қарағанда жазамыз. | Reviews usually take {n} days. We'll tell you when a teacher looks. |
| К моим работам · Опубликовать ещё | Жұмыстарыма · Тағы жариялау | To my works · Publish another |
| Сохранить черновик? · Сохранить и выйти · Выйти без сохранения | Нобайды сақтау керек пе? · Сақтап, шығу · Сақтамай шығу | Save the draft? · Save and leave · Leave without saving |
| Чтобы изменить проверенную работу, попроси учителя вернуть её на доработку. | Тексерілген жұмысты өзгерту үшін мұғалімнен оны пысықтауға қайтаруды сұра. | To change a reviewed work, ask your teacher to send it back for changes. |
| Отозвать с проверки | Тексеруден қайтарып алу | Withdraw from review |

### §7.11 Work page `/projects/[id]` (and `/explore/works/[id]`)
A · `AppShell` (pushed) · F3.1, F3.4, F4.1, N5 · P4 (review data: P5)
```text
┌────────────────────────────────────────┐
│░<‹>░░░░░░░░░░░░░░░░░░░░░░░░░░░░<···>░░░│
│░░░░░░░░░░░ {search-speech 212} ░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ ‹Ресерч› ‹Биология›                    │
│ Качество воды в реке Есиль             │
│ «✎ Нужна доработка»                    │
│ ┌────────────────────────────────────┐ │
│ │ Гульнара С. · оценка 4             │ │
│ │ «Добавь список источников и фото   │ │
│ │ проб».                             │ │
│ └────────────────────────────────────┘ │
│ [■■■■■■■■■■ Доработать работу ■■■■■■■] │
│ Файлы                                  │
│ [PDF] Отчёт_Есиль.pdf    2,4 МБ    ↗   │
│ [▶]  Видео эксперимента            ↗   │
│ О работе                               │
│ Мы взяли пробы воды в пяти точках…     │
│ История                                │
│ ● 12 дек  Нужна доработка              │
│ ● 10 дек  Отправлено на проверку       │
└────────────────────────────────────────┘
```
**The ink button by status** (author view): draft → «Отправить на проверку» · submitted → none (pill + `text-small` «Обычно проверяют за {n} дня») and ghost «Отозвать с проверки» · needs_revision → «Доработать работу» · reviewed → «Поделиться ссылкой» · defended → «Открыть грамоту».

| Viewer | Sees | Never sees |
|---|---|---|
| author | status, mark + teacher comment (lilac `Notice` info), `StatusTimeline`, files, edit (draft, needs_revision) and resubmit | — |
| team member | status, mark + teacher comment (the same lilac `Notice`), `StatusTimeline`, files, team: `get_work` returns `last_grade` and `reviews[]` to the author, the team and staff (docs/03 Δ5; docs/01 §7.6) | — |
| school (reviewed works) | `VerifiedBadge`, files, author label per `author_display` | mark, comment |
| committee (reviewed `school` or `public` works, through `committee_student_detail`) | `VerifiedBadge` + reviewer + review date + defence date | mark, comment, any contact [N6] |
| guest (`/explore/works/[id]`, `showcase_work`) | `VerifiedBadge` (school and date) + review date + defence date | reviewer (not returned), mark, comment, any contact [N6] |

- **«···» menu:** «Поделиться ссылкой» · «Редактировать» (author) · «Удалить черновик» (author, drafts only; `ConfirmSheet`) · «Пожаловаться» (others) [N9].
- **Hidden by moderation:** the author sees a `Notice` warning with the reason and «Исправить».
- **Desktop:** `DetailLayout`: hero card + main (files, about, history) + aside (status, teacher feedback, team call, actions).

| RU | KK | EN |
|---|---|---|
| Доработать работу · Поделиться ссылкой · Открыть грамоту | Жұмысты пысықтау · Сілтемемен бөлісу · Мадақтаманы ашу | Revise my work · Share link · Open certificate |
| Обычно проверяют за {n} дня | Әдетте {n} күнде тексереді | Reviews usually take {n} days |
| Оценка {mark} | Баға: {mark} | Mark: {mark} |
| Файлы · О работе · История | Файлдар · Жұмыс туралы · Тарих | Files · About · History |
| Редактировать · Удалить черновик · Пожаловаться | Өңдеу · Нобайды жою · Шағымдану | Edit · Delete draft · Report |
| Удалить черновик? · Это нельзя отменить. | Нобайды жою керек пе? · Мұны қайтару мүмкін емес. | Delete the draft? · This can't be undone. |

### §7.12 Team call `/teams/[id]`
A · `AppShell` (pushed) · F3.2 · P4
```text
┌────────────────────────────────────────┐
│░<‹>░░░░░░░░░░░░░░░░░░░░░░░░░░░░<···>░░░│
│░░░░░░░░░░░░░ {blocks 212} ░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Команда проекта                        │
│ Бот расписания для BINOM               │
│ (☼)(◐)(▲) +1 · 4 из 6 участников       │
│ Кого ищем                              │
│ Дизайнер                   1 место     │
│ Делает экраны бота                     │
│ Разработчик                2 места     │
│ Пишет код на Python                    │
│ Аналитик                 ‹Собрано›     │
│ ────────────────────────────────────── │
│ О проекте                              │
│ Telegram-бот присылает расписание…     │
│ [■■■■■■ Подать заявку в команду ■■■■■■]│
└────────────────────────────────────────┘
```
Apply sheet (E):
```text
┌────────────────────────────────────────┐
│ {puzzle 64}                            │
│ Заявка в команду                       │
│ Выбери роль                            │
│ ◉ Дизайнер                             │
│ ○ Разработчик                          │
│ ▭ Пара слов о себе (необязательно)     │
│ [■■■■■■■■ Отправить заявку ■■■■■■■■■■] │
│               · Отмена ·               │
└────────────────────────────────────────┘
```
- **Roles** are rows with a one-line plain description (younger students read every word) and the open count; filled roles show `Tag` quiet «Собрано».
- **Applicant states:** «Заявка отправлена» (info pill + ghost «Отозвать заявку») · «Ты в команде» (success) · «Не в этот раз» (neutral; private, never public) · «Команда собрана» (no button).
- **Limits:** at most 5 pending applications per student; at the limit the ink button explains itself: `aria-disabled` + `text-small` «У тебя уже 5 заявок на рассмотрении.». The message is ≤ 300 characters with no links, emails or phone numbers (no direct messages in the MVP [N9]).
- **Lead view:** the ink button becomes «Заявки ({n})»; each application row opens a `Sheet` with the role and message, ink «Принять в команду» and ghost «Отклонить». Soft «Закрыть набор» and «Изменить роли» sit under the roles.
- **Desktop:** `DetailLayout`: hero card + main (roles, about) + aside (members `AvatarStack`, the ink action).

| RU | KK | EN |
|---|---|---|
| Команда проекта · Кого ищем · О проекте | Жоба командасы · Кімді іздейміз · Жоба туралы | Project team · Who we need · About the project |
| {n} из {max} участников | Қатысушылар: {n}/{max} | {n} of {max} members |
| Собрано · Команда собрана | Толды · Команда толық | Filled · Team is full |
| Подать заявку в команду | Командаға өтінім беру | Apply to the team |
| Заявка в команду · Выбери роль · Пара слов о себе (необязательно) | Командаға өтінім · Рөлді таңда · Өзің туралы бірер сөз (міндетті емес) | Team application · Pick a role · A few words about you (optional) |
| Отправить заявку · Отозвать заявку | Өтінім жіберу · Өтінімді қайтарып алу | Send application · Withdraw |
| У тебя уже 5 заявок на рассмотрении. | Сенде қаралып жатқан 5 өтінім бар. | You already have 5 applications waiting. |
| Заявки ({n}) · Принять в команду · Отклонить | Өтінімдер ({n}) · Командаға қабылдау · Қабылдамау | Applications ({n}) · Accept · Decline |
| Закрыть набор · Изменить роли | Іздеуді жабу · Рөлдерді өзгерту | Close applications · Edit roles |

### §7.13 Hackathon `/hackathons/[id]`
A · `AppShell` (pushed) · F3.3 (jury and ratings: P2.1) · P4
```text
┌────────────────────────────────────────┐
│░<‹>░░░░░░░░░░░░░░░░░░░░░░░░░░░░<···>░░░│
│░░░░░░░░░░░░░ {trophy 212} ░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Хакатон · 20–21 декабря                │
│ BINOM Hack: умный город                │
│ «Регистрация открыта» ‹Команды 3–5›    │
│ [■■■■■ Зарегистрировать команду ■■■■■■]│
│ Этапы                                  │
│ ● до 18 дек   Регистрация команд       │
│ ○ 20 дек      Старт в 10:00            │
│ ○ 21 дек      Сдача материалов, 18:00  │
│ ○ 23 дек      Итоги                    │
│ Партнёры   [BINOM]  [BI Group]         │
│ Правила                              › │
└────────────────────────────────────────┘
```
| `hackathon_status` and viewer | Ink action |
|---|---|
| `registration_open`, no team | «Собрать команду» → a new team call (§7.12) |
| `registration_open`, team lead with a valid team size | «Зарегистрировать команду» → `Sheet`: team name, members from the team, size check |
| `in_progress`, registered team | «Загрузить материалы» → `Sheet` with `FileDrop` |
| `judging` | none: pill «Итоги готовятся» |
| `finished` | «Открыть грамоту» when the student has one, otherwise «Смотреть итоги» |

- **Stages:** `StatusTimeline`. **Partners:** `PartnerSeals` with alt text (§3.6). **Rules:** a `<details>` disclosure with the description (a rules PDF is Stage 2).
- **Deadline passed:** `Notice` warning «Приём материалов закрыт.».
- **Desktop:** `DetailLayout`: hero card + main (description, rules, stages) + aside (status, the ink action, the team).

| RU | KK | EN |
|---|---|---|
| Хакатон · Этапы · Партнёры · Правила | Хакатон · Кезеңдер · Серіктестер · Ережелер | Hackathon · Stages · Partners · Rules |
| Команды {min}–{max} человек | Командада {min}–{max} адам | Teams of {min}–{max} |
| Собрать команду · Зарегистрировать команду | Команда жинау · Команданы тіркеу | Build a team · Register the team |
| Загрузить материалы · Смотреть итоги | Материалдарды жүктеу · Қорытындыны көру | Upload materials · See results |
| Приём материалов закрыт. | Материалдарды қабылдау жабылды. | Submissions are closed. |

### §7.14 Profile and portfolio `/me`
A (profile) · `AppShell` · F1.2, F5.4, N5, ROLE5 · P2 (skeleton), P3–P7 (sections)
```text
┌────────────────────────────────────────┐
│░ ≡Qadam ░░░░░░░░░░░░░ <⌕> <bell> <gear>│
│░░░░░░░░░░░░░░ {avatar 96} ░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Аружан С.                              │
│ 9 класс · BINOM School ‹Координатор›   │
│ ┌────────────────────────────────────┐ │
│ │ 24 ч волонтёрства                  │ │
│ │ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▭▭▭▭▭         │ │
│ │ Акции 9   Работы 4   Грамоты 5     │ │
│ └────────────────────────────────────┘ │
│ [■■■■■■ Скачать портфолио (PDF) ■■■■■] │
│ Часы волонтёрства               Все ›  │
│ {stopwatch} 14 дек Субботник  +3 ч ✔   │
│ {stopwatch} 30 ноя Сбор книг «Ждёт…»   │
│ Мои работы · Грамоты · Медали   Все ›  │
│ Навыки  (Python)(Дизайн)(+ Добавить)   │
│ {pegboard} Сканер                    › │
│ {document} Как меня видит комиссия   › │
│ {shield} Кто смотрел мой профиль     › │
├════════════════════════════════════════┤
│▢Главная ▢Волонтёрство ▢Проекты ▣Профиль│
└────────────────────────────────────────┘
```
- **Hero:** `Avatar` 96 with the chosen preset on violet; the header shows a settings `IconButton` («Настройки» → `/me/settings`) instead of the language pill.
- **Words:** display name (h1), «{grade} · {school}», `Tag` skill «Координатор» while a grant is live (links to `/scan`).
- **Sections:** `SummaryCard` · ink «Скачать портфолио (PDF)» → Export sheet with the student scope (§7.23) [F5.4] · «Часы волонтёрства» = the hours ledger: confirmed rows with ✔, pending rows with the pill «Ждёт подтверждения» [F1.2] · «Мои работы» (`WorkCard context="mine"`) · «Грамоты» (horizontal `CertificateCard`s) · «Медали» (`MedalGrid`, private; P7) · «Навыки» (chips + «Добавить») · rows: «Сканер» (only while a grant is live), «Поделиться карточкой» (`ShareCard`, P7), «Как меня видит комиссия» (opens the committee view in preview mode), «Кто смотрел мой профиль» (institution + date list) [N9].
- **Teacher, committee and admin profiles** (`/me` for every role): avatar, name, school or institution, a verification pill for teachers; rows «Школа» (school_admin → `/teacher/school`), «Правила работы с данными» (committee), «Настройки», «Выйти». No ink button.
- **Desktop:** the profile bento (§6.6): violet hero card with `Avatar` 160 and white stats, then three columns.

| RU | KK | EN |
|---|---|---|
| Координатор · Сканер | Үйлестіруші · Сканер | Coordinator · Scanner |
| Скачать портфолио (PDF) | Портфолионы жүктеп алу (PDF) | Download portfolio (PDF) |
| Часы волонтёрства · Мои работы · Грамоты · Медали · Навыки · Добавить | Волонтерлік сағаттар · Менің жұмыстарым · Мадақтамалар · Медальдар · Дағдылар · Қосу | Volunteer hours · My works · Certificates · Medals · Skills · Add |
| Поделиться карточкой | Карточкамен бөлісу | Share a card |
| Как меня видит комиссия · Кто смотрел мой профиль | Комиссия мені қалай көреді · Профилімді кім қарады | How committees see me · Who viewed my profile |
| Настройки · Выйти | Баптаулар · Шығу | Settings · Sign out |

### §7.15 Certificates `/me/certificates`
B · `AppShell` (pushed) · F4.1, F4.2, F4.3 · P3 (minimal list) · P5 (cards, detail sheet) · P7 (PDF, copy link, QR)
```text
┌────────────────────────────────────────┐
│ <‹>                                    │
│ Грамоты                                │
│ |●Все |Волонтёрство| Проекты |Хакатоны|│
│ ┌──────────────────┐┌─────────────────┐│
│ │░ Волонтёрство ░░░││░ Защита ░░░░░░░░││
│ │░░░{medal-heart}░░││░░{medal-star}░░░││
│ │ Субботник        ││ Бот расписания  ││
│ │ 14 дек 2026      ││ 2 дек 2026      ││
│ └──────────────────┘└─────────────────┘│
│ QDM-7K2F-9QX3 ✔     QDM-4M8D-2HPA ✔    │
└────────────────────────────────────────┘
```
Detail sheet (E, tall):
```text
┌────────────────────────────────────────┐
│ ┌────────────────────────────────────┐ │
│ │░░░░░ превью грамоты 4:3 ░░░░░░░░░░░│ │
│ └────────────────────────────────────┘ │
│ Грамота за участие                     │
│ Субботник в Ботаническом саду · 3 ч    │
│ BINOM School · BI Group                │
│ QDM-7K2F-9QX3  «✓ Действителен»        │
│ [■■■■■■■■■■■■ Скачать PDF ■■■■■■■■■■■] │
│ [ Скопировать ссылку для проверки    ] │
│             · Показать QR ·            │
└────────────────────────────────────────┘
```
- **Grid:** `CertificateCard`s, 2 columns on mobile, 4 on desktop. Segments map kinds: «Волонтёрство» = `participation` + `volunteer_hours`, «Проекты» = `project_defense`, «Хакатоны» = `hackathon`; `award` appears under «Все».
- **Detail:** ink «Скачать PDF» (`/api/certificates/[code]/pdf`), soft «Скопировать ссылку для проверки» (`/verify/QDM-…`; toast «Ссылка скопирована»), ghost «Показать QR» (a `Dialog` with a `QRCard` of the verify URL) [F4.3]. Partners via `PartnerSeals` [F4.2].
- **First certificate ever:** `CelebrationScreen` art `rosette`, «Твоя первая грамота!» (exclamation allowed in celebrations), white «Открыть».
- **Empty:** §7.33 row 7.
- **Desktop:** mist page, 4-column grid; the detail opens as a 640 `Dialog` with a larger preview.

| RU | KK | EN |
|---|---|---|
| Грамоты · Все · Волонтёрство · Проекты · Хакатоны | Мадақтамалар ⚑ · Барлығы · Волонтерлік · Жобалар · Хакатондар | Certificates · All · Volunteering · Projects · Hackathons |
| Участие · Волонтёрские часы · Защита проекта · Хакатон · Награда | Қатысу · Волонтерлік сағаттар · Жоба қорғау · Хакатон · Марапат | Participation · Volunteer hours · Project defence · Hackathon · Award |
| Грамота за участие | Қатысқаны үшін мадақтама ⚑ | Certificate of participation |
| Скачать PDF · Скопировать ссылку для проверки · Показать QR | PDF жүктеу · Тексеру сілтемесін көшіру · QR көрсету | Download PDF · Copy verification link · Show QR |
| Ссылка скопирована | Сілтеме көшірілді | Link copied |
| Твоя первая грамота! · Открыть | Алғашқы мадақтамаң! ⚑ · Ашу | Your first certificate! · Open |

### §7.16 Verify `/verify` and `/verify/[code]`
A · `PublicShell` (guests) or `AppShell` (committee tab 3) · F4.2, F4.3 · P7 (the committee tab entry: P5)
```text
┌────────────────────────────────────────┐
│ ≡Qadam                   Рус [■Войти■] │
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░ {medal-check 124} ░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ «✓ Сертификат действителен»            │
│ Грамота за участие                     │
│ Субботник в Ботаническом саду          │
│ Кому           Аружан С.               │
│ Часы           3                       │
│ Дата           14 декабря 2026         │
│ Выдала         BINOM School            │
│ Партнёры       [BINOM] [BI Group]      │
│ Код            QDM-7K2F-9QX3           │
│ Проверено 15 дек 2026, 12:40 (Астана)  │
│ → Что такое Qadam?                     │
└────────────────────────────────────────┘
```
| Result | Hero art | Pill | Title and content |
|---|---|---|---|
| valid | `medal-check` | success «Сертификат действителен» | kind + title, then `ListRow variant="summary"` facts |
| revoked | `lock` | danger «Сертификат отозван» | «Сертификат отозван» + date and reason category |
| not found | `cloud` | — | «Сертификат не найден» + `CodeField mask="certificate"` «Проверьте буквы и цифры.» |
| rate-limited | `hourglass` | — | «Слишком много проверок. Подождите минуту.», only when Supabase answers HTTP 429; the MVP has no `/verify` limiter (docs/01 CAP-D6, §13) |

- **Name policy:** `/verify` shows «Имя Ф.»; the PDF carries the legal full name (docs/03 §14.3, docs/01 §7.12). Never contacts [N6, N9].
- **`/verify` without a code:** a form: `CodeField mask="certificate"` + ink «Проверить» + `TextLink` «Как это работает». In the committee shell it also lists the last 10 checks (stored on the device only).
- **Indexing:** both routes send `noindex` (docs/03).
- **Desktop:** `SplitLayout panel="half"` (no rail for guests; committee keeps the rail and uses `panel="fixed"`).

| RU | KK | EN |
|---|---|---|
| Сертификат действителен · Сертификат отозван · Сертификат не найден | Сертификат жарамды · Сертификат кері қайтарылды ⚑ · Сертификат табылмады | Certificate is valid · Certificate revoked · Certificate not found |
| Кому · Часы · Дата · Выдала · Партнёры · Код | Кімге · Сағат · Күні · Берген ⚑ · Серіктестер · Код | Holder · Hours · Date · Issued by · Partners · Code |
| Проверено {date}, {time} (Астана) | Тексерілді: {date}, {time} (Астана) | Checked {date}, {time} (Astana) |
| Проверьте буквы и цифры. | Әріптер мен сандарды тексеріңіз. | Check the letters and digits. |
| Слишком много проверок. Подождите минуту. | Тексеру тым көп. Бір минут күтіңіз. | Too many checks. Wait a minute. |
| Проверить · Как это работает · Что такое Qadam? | Тексеру · Бұл қалай жұмыс істейді · Qadam деген не? | Verify · How it works · What is Qadam? |

### §7.17 Teacher inbox `/teacher`
B · `AppShell` · FLOW3, F2.1, F2.3, F3.4, ROLE3 · P5
```text
┌────────────────────────────────────────┐
│ ≡Qadam                   <⌕> <bell> Рус│
│ Входящие                               │
│ [■■■■■■■■■■ Начать проверку ■■■■■■■■■■]│
│ Ждут проверки · 7                Все › │
│ {document} Качество воды в Есиле     › │
│     Аружан Серикова, 9 класс · 4 дня   │
│ {document} Бот расписания            › │
│     Команда из 4 · вчера · ‹Раунд 2›   │
│ Подтвердите участников · 1       Все › │
│ {clipboard} Субботник · 19 дек       › │
│     24 отмечены · грамоты ещё не выданы│
│ Предложения учеников · 2         Все › │
│ {megaphone} Сбор корма для приюта    › │
│     Дана Л., 8 класс · хочет куратора  │
│ Сегодня                                │
│ {alarm} Субботник · 10:00  [Отметить]  │
├════════════════════════════════════════┤
│▣Входящие ▢События ▢Проверка ▢Профиль   │
└────────────────────────────────────────┘
```
- **The ink button** by context: works are waiting → «Начать проверку» (opens the oldest) · else ended actions need confirmation → «Подтвердить участников» · else «Создать акцию».
- **Sections** (each ≤ 3 rows + «Все»): «Ждут проверки» (oldest first, with the waiting age; «Раунд 2» tag) [F3.4] · «Подтвердите участников» (ended, unconfirmed; a reminder appears 24 h after the end) [F2.3] · «Предложения учеников» (approve or reject sheets, §7.34) [F2.1] · «Сегодня» (my actions today, soft sm «Отметить») · «Ученики ждут подтверждения» (every verified teacher may confirm membership, `verify_student_membership`; each row confirms inline with soft sm «Подтвердить» or ghost «Не наш ученик»; «Все» opens `/teacher/school?view=students` for school_admins and the same list in a tall `Sheet` for other teachers; docs/01 US-TCH-01, US-ADM-03) [N9]. school_admin adds «Новые учителя» and «Жалобы».
- Teachers see students' legal names and grades.
- **Empty:** §7.33 row 9. **Badges:** the tab and the rail item show a dot while any section has items.
- **Desktop:** the teacher bento (§6.6).

| RU | KK | EN |
|---|---|---|
| Входящие | Кіріс ⚑ | Inbox |
| Начать проверку · Подтвердить участников · Создать акцию | Тексеруді бастау · Қатысушыларды растау · Акция құру | Start reviewing · Confirm participants · Create an action |
| Ждут проверки · Подтвердите участников · Предложения учеников · Сегодня | Тексеруді күтуде · Қатысушыларды растаңыз · Оқушылардың ұсыныстары · Бүгін | Waiting for review · Confirm participants · Student proposals · Today |
| Новые учителя · Жалобы | Жаңа мұғалімдер · Шағымдар | New teachers · Reports |
| Ученики ждут подтверждения · Подтвердить · Не наш ученик | Оқушылар растауды күтуде · Растау · Біздің оқушы емес | Students waiting for confirmation · Confirm · Not our student |
| Раунд {n} | {n}-раунд ⚑ | Round {n} |
| Отметить | Белгілеу | Mark |

### §7.18 Review `/teacher/reviews/[workId]` (and the queue `/teacher/reviews`)
B detail · `FocusedShell` on mobile · F3.4, F4.1, FLOW3 · P5
```text
┌────────────────────────────────────────┐
│ <‹>            Проверка          <···> │
│ ‹Ресерч› ‹Биология›                    │
│ Качество воды в реке Есиль             │
│ Аружан Серикова, 9 класс · 10 дек      │
│ «На проверке» · раунд 2                │
│ Файлы                                  │
│ [PDF] Отчёт_Есиль.pdf   2,4 МБ  Открыть│
│ [JPG] Пробы_воды.jpg    1,1 МБ  Открыть│
│ [▶]  Видео эксперимента       Открыть ↗│
│ О работе                               │
│ Мы взяли пробы в пяти точках… → Ещё    │
│ Прошлый отзыв · 12 дек                 │
│ «Добавь список источников»             │
├────────────────────────────────────────┤
│ [ На доработку ]  [■ Принять работу ■] │
└────────────────────────────────────────┘
```
Review sheet (E, tall, `ReviewPanel`):
```text
┌────────────────────────────────────────┐
│ Оценка работы                     <✕>  │
│ ◉ Проверено                            │
│ ○ Нужна доработка                      │
│ [ 1 ]  [ 2 ]  [ 3 ]  [ 4 ]  [■ 5 ■]    │
│ ▭ Комментарий для ученика              │
│   Сильная методика. Добавь карту…      │
│ (Добавь источники)(Отличная работа)    │
│ Защита проведена                   ─●  │
│ ▭ Дата защиты  14.12.2026              │
│ Ученик получит грамоту автоматически.  │
│ [■■■■■■■■■■ Принять работу ■■■■■■■■■■] │
└────────────────────────────────────────┘
```
- **`ActionBar layout="split"`:** soft «На доработку» + ink «Принять работу»; both open the `ReviewPanel` with the decision preselected, and its primary repeats the decision («Принять работу» or «На доработку», docs/01 §11.7). «Проверено» needs a mark 1–5; «Нужна доработка» needs a comment (§5.7.16) [F3.4]. «Защита проведена» (projects and research alike) sets `defended_at` through `review_work(…, p_defended => true)`, which issues `project_defense` certificates [F4.1].
- **Personal data in a file:** «На доработку» with the template chip «Убери личные данные из файлов» (no separate flag, §5.7.16).
- **Files** open in `FilePreview`.
- **After saving:** toast «Оценка сохранена» (accepted) or «Сохранено» (sent back) and ghost «Следующая работа →».
- **States:** another teacher decided first → `Notice` «Работа уже проверена: {name}.» and the screen turns read-only (the first decision wins; there is no claim lock, docs/01 §7.6) · withdrawn by the author → `Notice` «Работа отозвана автором» · round 4 or more → `Notice` info «Можно обсудить лично.» · an already reviewed work → soft «Вернуть на доработку» (comment required; takes it off every public surface, docs/01 US-TCH-06) and, until a defence is recorded, ink «Отметить защиту» (the panel shows only the defence toggle and its date).
- **Queue `/teacher/reviews`:** segments «Ждут · Мои · Готово»; filters type, subject, grade, round; rows show title, author legal name and grade, subject, waiting time, «Раунд 2». Empty: §7.33 row 11.
- **Desktop:** `MasterDetail` three panes (§6.8).

| RU | KK | EN |
|---|---|---|
| Проверка · Оценка работы | Тексеру · Жұмысты бағалау | Review · Mark the work |
| На доработку · Принять работу | Пысықтауға · Жұмысты қабылдау | Send back for changes · Mark as reviewed |
| Комментарий для ученика | Оқушыға пікір | Comment for the student |
| Добавь источники · Оформи по шаблону · Убери личные данные из файлов · Отличная работа | Дереккөздерді қос · Үлгі бойынша рәсімде · Файлдардан жеке деректерді алып таста · Тамаша жұмыс | Add sources · Use the template · Remove personal data from the files · Great work |
| Защита проведена · Дата защиты · Ученик получит грамоту автоматически. | Қорғау өтті · Қорғау күні · Оқушы мадақтаманы автоматты түрде алады. | Defence held · Defence date · The student gets a certificate automatically. |
| Вернуть на доработку · Отметить защиту · Оценка сохранена | Пысықтауға қайтару · Қорғауды белгілеу · Баға сақталды | Reopen for changes · Record the defence · Mark saved |
| Следующая работа | Келесі жұмыс | Next work |
| Работа уже проверена: {name}. · Работа отозвана автором · Можно обсудить лично. | Жұмыс тексерілген: {name}. · Автор жұмысты қайтарып алды · Жеке талқылауға болады. | Already reviewed by {name}. · The author withdrew the work · You can discuss it in person. |
| Ждут · Мои · Готово | Күтуде · Менікі · Дайын | Waiting · Mine · Done |

### §7.19 Create an action `/teacher/initiatives/new` (and the student proposal `/volunteer/new`)
B form · `FocusedShell` · F2.1, F4.2, F5.2 · P3
```text
┌────────────────────────────────────────┐
│ <✕>          Новая акция               │
│ ▭ Название                             │
│ ▭ Описание: что делаем, что взять      │
│ Категория (●Экология)(Помощь)(Спорт) › │
│ Формат  |●Офлайн | Онлайн | Гибрид |   │
│ ▭ Дата 14.12.2026    ▭ Начало 10:00    │
│ Часов за участие   [−]    3   [+]      │
│ ▭ Место или ссылка                     │
│ Мест               [−]   30   [+]      │
│ Лист ожидания                      ─●  │
│ Кто может записаться   7–11 классы   › │
│ Где видно    ◉ Школа  ○ Школа и витрина│
│ Координаторы                         › │
│ Так увидят ученики                     │
│ ┌ EventCard preview ─────────────────┐ │
│ └────────────────────────────────────┘ │
│ [■■■■■■■■■■■■ Опубликовать ■■■■■■■■■■] │
│          · Сохранить черновик ·        │
└────────────────────────────────────────┘
```
- **Fields:** Название · Описание · Категория (`ChoiceTile variant="row"`, single; the category art is the action's only picture, on cards and in the hero: there are no cover photos [N9, §1.4], so `cover_path` stays null and this form has no upload; the `initiative-covers` bucket of docs/03 §9.1 stays unused in the MVP) · Формат (`SegmentedControl` radio) · Дата and Начало (`DateTimeField`) · «Часов за участие» (`Stepper`; the hours credited at confirmation) · Место или ссылка · Мест (`Stepper`, with «Без ограничения») · Лист ожидания (`Toggle`, on) · «Кто может записаться» (grade range) · «Где видно» («Школа» / «Школа и витрина») · «Координаторы» (`SelectField` of students → initiative-scope grants) · «Партнёр» (optional seal) [F4.2].
- **Off-campus actions** require the `Checkbox` «Взрослый будет на месте» before publishing.
- **Live preview:** `EventCard variant="preview"` under «Так увидят ученики».
- **Submit:** ink «Опубликовать» (students whose interests match get one batched notification a day [F5.2]); ghost «Сохранить черновик». Errors: `ErrorSummary` + field errors (§9).
- **Student proposal** (`/volunteer/new`, «ты»): the same form without coordinators, partner and visibility, plus «Куратор (необязательно)»; a `Notice` info «Учитель школы проверит акцию и станет куратором.»; ink «Отправить учителю»; then a `MomentLayout` with art `hourglass` «Акция у учителя на согласовании.». Rejected → `Notice` with the reason and «Исправить и отправить снова».
- **Desktop:** the form in a 640 column on the left, the live preview sticky at the right (360).

| RU | KK | EN |
|---|---|---|
| Новая акция · Название · Описание: что делаем, что взять | Жаңа акция · Атауы · Сипаттама: не істейміз, не алу керек | New action · Title · Description: what we do, what to bring |
| Категория · Формат · Дата · Начало | Санат · Формат · Күні · Басталуы | Category · Format · Date · Start |
| Часов за участие · Мест · Без ограничения · Лист ожидания | Қатысу сағаттары · Орын саны · Шектеусіз · Күту тізімі | Hours credited · Spots · No limit · Waitlist |
| Место или ссылка · Взрослый будет на месте | Орны немесе сілтеме · Орында ересек адам болады | Place or link · An adult will be on site |
| Кто может записаться · Где видно · Школа · Школа и витрина | Кім жазыла алады · Қайда көрінеді · Мектеп · Мектеп және көрме | Who can join · Visible to · School · School and showcase |
| Координаторы · Партнёр · Куратор (необязательно) | Үйлестірушілер · Серіктес · Жетекші (міндетті емес) ⚑ | Coordinators · Partner · Curator (optional) |
| Так увидят ученики | Оқушылар осылай көреді | Students will see this |
| Опубликовать · Сохранить черновик · Отправить учителю | Жариялау · Нобайды сақтау · Мұғалімге жіберу | Publish · Save draft · Send to a teacher |
| Учитель школы проверит акцию и станет куратором. | Мектеп мұғалімі акцияны тексеріп, жетекші болады. | A teacher at your school checks the action and becomes its curator. |
| Акция у учителя на согласовании. | Акция мұғалімнің келісуінде. ⚑ | Your action is waiting for a teacher's approval. |
| Исправить и отправить снова | Түзетіп, қайта жіберу | Fix and send again |

### §7.20 Attendance `/teacher/initiatives/[id]`
B · `AppShell` (pushed; scan mode is focused) · F2.3, FLOW3, F4.1, ROLE5 · P3
List mode (after `ends_at`; before it the bar holds «Отметить участников»):
```text
┌────────────────────────────────────────┐
│ <‹>   Субботник · 19 дек         <···> │
│ (24/28) Записались 28 · Отмечено 24    │
│ |●Список     |  Очередь   |  Сканер  | │
│ ( ⌕ Найти ученика                    ) │
│ (☼) Аружан Серикова · 9 кл. (✓Отмечено)│
│ (◐) Ерасыл Кайратов · 7 кл. (✓Отмечено)│
│ (▲) Дана Лукпанова · 8 кл.  ( Отметить)│
│ → Добавить без записи                  │
│             · Отметить всех ·          │
├────────────────────────────────────────┤
│ [■■■ Подтвердить список (24) ■■■■■■■■] │
└────────────────────────────────────────┘
```
Scan mode (`ScannerView mode="attendance"` inside the page):
```text
┌────────────────────────────────────────┐
│ <‹>   Субботник · 19 дек        Готово │
│ |  Список    |  Очередь   | ●Сканер  | │
│ ┌────────────────────────────────────┐ │
│ │▒▒▒▒▒▒▒▒▒┌─            ─┐▒▒▒▒▒▒▒▒▒▒▒│ │
│ │▒▒▒▒▒▒▒▒▒   камера 1:1   ▒▒▒▒▒▒▒▒▒▒▒│ │
│ │▒▒▒▒▒▒▒▒▒└─            ─┘▒▒▒▒▒▒▒▒▒▒▒│ │
│ └────────────────────────────────────┘ │
│ Отмечено 18 из 28                      │
│ ✓ Аружан С., 9 класс — 10:02           │
│ ✓ Ерасыл К., 7 класс — 10:01           │
│ ! Дана Л. — уже отмечено               │
└────────────────────────────────────────┘
```
- **Rows:** `AttendanceRow` (§5.7.17): legal name, grade, toggle chip, row menu «Изменить часы» (reason required) [F2.3].
- **Segments:** «Список» · «Очередь» (the waitlist; promotion stops 2 h before the start) · «Сканер» (QR scan of participant codes; results become rows and toasts, never full screen).
- **Primary by time** (docs/01 US-VOL-13, §7.4; `confirm_attendance` refuses `initiative_not_finished` before `ends_at`, docs/03 Δ3): before `ends_at` the `ActionBar` ink is «Отметить участников» (on a phone it opens the «Сканер» segment, on desktop it focuses «Найти ученика»; marks are accepted from 1 h before the start); the confirm bar never shows earlier.
- **Confirm:** from `ends_at` the `ActionBar` ink becomes «Подтвердить список ({n})» → `ConfirmSheet` art `clipboard`, «Подтвердить список?», body «{n} участников получат по {h} ч и грамоту. {m} не отмечены — им ничего не начислится.», ink «Подтвердить и выдать грамоты» → `Notice` success «Список подтверждён · выдано грамот: {n}» [FLOW3, F4.1].
- **Coordinators** with an initiative grant see the list and the scanner, never the confirm bar (only the curator confirms).
- **After confirmation:** read-only with «Грамоты выданы: {n}»; corrections only by the school_admin within 7 days.
- **«···» menu** (curator and staff): «Скачать список (XLSX)» → the export sheet, participants scope (§7.23) [F5.4].
- **Empty:** §7.33 row 12.
- **Desktop:** a `DataTable` (Ученик, Класс, Отметка, Часы, Время) with the hint «Сканирование — с телефона.».

| RU | KK | EN |
|---|---|---|
| Записались {n} · Отмечено {m} | Жазылғандар: {n} · Белгіленгендер: {m} | Signed up {n} · Marked {m} |
| Список · Очередь · Сканер · Готово | Тізім · Кезек · Сканер · Дайын | List · Waitlist · Scanner · Done |
| Найти ученика · Добавить без записи · Отметить всех | Оқушыны табу · Жазылмағанын қосу · Барлығын белгілеу | Find a student · Add without signup · Mark everyone |
| Отметить · Отмечено · Убрать отметку · Изменить часы | Белгілеу · Белгіленді · Белгіні алу · Сағатты өзгерту | Mark · Present · Unmark · Change hours |
| Отметить участников · Подтвердить список ({n}) | Қатысушыларды белгілеу · Тізімді растау ({n}) | Mark attendance · Confirm the list ({n}) |
| {n} участников получат по {h} ч и грамоту. {m} не отмечены — им ничего не начислится. | {n} қатысушы {h} сағаттан және мадақтама алады. {m} адам белгіленбеген — оларға ештеңе есептелмейді. | {n} participants get {h} h each and a certificate. {m} aren't marked and get nothing. |
| Подтвердить и выдать грамоты | Растап, мадақтамаларды беру | Confirm and issue certificates |
| Список подтверждён · выдано грамот: {n} | Тізім расталды · берілген мадақтамалар: {n} | List confirmed · certificates issued: {n} |
| {name} — уже отмечено | {name} — белгіленген | {name} — already marked |
| Сканирование — с телефона. | Сканерлеу — телефоннан. | Scan from a phone. |

### §7.21 Committee search `/committee`
B · `AppShell` · F1.3, FLOW4, F5.1, ROLE4 · P5
```text
┌────────────────────────────────────────┐
│ ≡Qadam                   <⌕> <bell> Рус│
│ Поиск учеников                         │
│ ( ⌕ Тема, навык или имя              ) │
│ (●Фильтры 3)(Экология)(10–11 кл.)(Защи │
│ 20+ учеников                           │
│ ┌────────────────────────────────────┐ │
│ │ (☼) Аружан С.                 <☆>  │ │
│ │     10 класс · BINOM School        │ │
│ │ ‹Экология› ‹Наука› ‹+2›            │ │
│ │ Проекты 3 · Ресерчи 2 · 46 ч · 5 гр│ │
│ │ ✔ Проверено школой                 │ │
│ └────────────────────────────────────┘ │
├════════════════════════════════════════┤
│▣Поиск   ▢Шортлист   ▢Проверить ▢Профиль│
└────────────────────────────────────────┘
```
- **First visit:** a `Notice` info with art `scales`: «Видны только ученики, которые открыли профиль для комиссий, и только проверенные школой данные. Каждый просмотр записывается: ученик видит название вуза.» [N9].
- **`FilterSheet`** [F1.3]: Направление (the 12 categories) · Навыки · Темы ресерчей (full text) · Подтверждённые достижения (certificate kinds, «Защищённый проект») · Часы (от 10 · от 25 · от 50) · Класс (9–11) · Школа.
- **Order:** relevance only, no sort menu: `committee_search` orders by `rank`, then certificates, hours and name; sorting by hours or recency is Stage 2 (docs/03 §15.3, P2.2).
- **Cards:** `StudentCard` (§5.7.5) with the display name «Аружан С.»; the legal full name appears only on the audited student page (§7.22). Only opted-in students, verified counts, no marks, no contacts [N6].
- **Count and paging:** `committee_search` returns no total, so the count line shows the loaded rows and reads «{n}+ учеников» when another page exists; 20 rows per page with soft «Показать ещё» (desktop `DataTable`: «1–20» without «из N», §5.7.15).
- **Empty:** §7.33 rows 13–14.
- **Desktop:** `MasterDetail` (§6.8).

| RU | KK | EN |
|---|---|---|
| Поиск учеников · Тема, навык или имя | Оқушыларды іздеу · Тақырып, дағды немесе аты | Find students · Topic, skill or name |
| {n} учеников · {n}+ учеников | {n} оқушы · {n}+ оқушы | {n} students · {n}+ students |
| Направление · Навыки · Темы ресерчей · Подтверждённые достижения · Часы · Класс · Школа | Бағыт · Дағдылар · Зерттеу тақырыптары · Расталған жетістіктер · Сағат · Сынып · Мектеп | Direction · Skills · Research topics · Verified achievements · Hours · Grade · School |
| Защищённый проект · от {n} ч | Қорғалған жоба · {n} сағаттан бастап | Defended project · {n}+ h |
| Видны только ученики, которые открыли профиль для комиссий, и только проверенные школой данные. Каждый просмотр записывается: ученик видит название вуза. | Тек профилін комиссияларға ашқан оқушылар және мектеп растаған деректер ғана көрінеді. Әр қарау тіркеледі: оқушы ЖОО атауын көреді. | You only see students who opened their profile to committees, and only school-verified data. Every view is logged: the student sees your university's name. |
| Проверено школой · В шортлист · Убрать из шортлиста | Мектеп растаған · Іріктелгендерге қосу ⚑ · Іріктелгендерден алып тастау ⚑ | Verified by the school · Add to shortlist · Remove from shortlist |

### §7.22 Committee student view `/committee/students/[id]` (and the shortlist)
A (profile) · `AppShell` (pushed) · F1.3, FLOW4, F4.3, F5.4 · P5
```text
┌────────────────────────────────────────┐
│░<‹>░░░░░░░░░░░░░░░░░░░░░░░░░░░░<☆>░░░░░│
│░░░░░░░░░░░░░░ {avatar 96} ░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Аружан Серикова                        │
│ 10 класс · BINOM School                │
│ ✔ Все данные подтверждены школой       │
│ Проекты 3 · Ресерчи 2 · 46 ч · 5 грамот│
│ Ресерчи                                │
│ [WorkCard committee · ✔ · 12 дек]      │
│ Проекты                                │
│ [WorkCard committee · ✔ · защищён]     │
│ Грамоты                                │
│ QDM-7K2F-9QX3 Волонтёрство · 14 дек  › │
│ Волонтёрство                           │
│ 46 ч · 9 акций · с сентября 2026       │
│ Контакты не показываются. Связаться    │
│ можно через школу.                     │
├────────────────────────────────────────┤
│ [ ☆ В шортлист ] [■ Скачать PDF ■■■■■] │
└────────────────────────────────────────┘
```
- **Content:** reviewed works with visibility `school` or `public` (files included), reviewer and dates, defence dates; confirmed hours per action; valid certificates (a row opens the verify result in the app) [F4.3]; skills and interests. Never marks, comments, drafts, revoked certificates or contacts [N6, N9]. Every open is written to `audit_log`.
- **`ActionBar layout="split"`:** soft «В шортлист» + ink «Скачать PDF»: a direct download of `/api/export/students/[id]?format=pdf` with the watermark «Выгружено: {вуз}, {дата}» (one format, so no export sheet; the `Spinner` state of §7.23 applies) [F5.4].
- **Names:** this audited page (`committee_student_detail`) is the only committee surface with the legal full name; search, cards and the shortlist show «Имя Ф.» (docs/03 §15.3).
- **Hidden profile:** `StatusScreen kind="noAccess"` with «Ученик скрыл профиль для комиссий.».
- **Shortlist `/committee/shortlist`:** `StudentCard`s with a private note (≤ 200 characters, `TextArea` in a sheet) and «Убрать»; ink «Экспорт» opens the export sheet with the shortlist scope (XLSX or CSV, §7.23). On this list the card's stats row shows hours only (from `hours_ledger`): the counts come only from the audited `committee_student_detail`, which would log a view of every shortlisted student on each visit. Empty: §7.33 row 15.
- **Desktop:** the profile bento (§6.6) with the actions in the hero card.

| RU | KK | EN |
|---|---|---|
| Все данные подтверждены школой | Барлық деректерді мектеп растаған | All data is verified by the school |
| Ресерчи · Проекты · Грамоты · Волонтёрство | Зерттеулер · Жобалар · Мадақтамалар · Волонтерлік | Research · Projects · Certificates · Volunteering |
| {h} ч · {n} акций · с {month} | {h} сағ · {n} акция · {month} бастап ⚑ | {h} h · {n} actions · since {month} |
| Контакты не показываются. Связаться можно через школу. | Байланыс деректері көрсетілмейді. Мектеп арқылы хабарласуға болады. | Contacts aren't shown. Reach the student through the school. |
| В шортлист · Скачать PDF · Экспорт · Убрать · Заметка | Іріктелгендерге қосу ⚑ · PDF жүктеу · Экспорт · Алып тастау · Жазба | Add to shortlist · Download PDF · Export · Remove · Note |
| Ученик скрыл профиль для комиссий. | Оқушы профилін комиссиялардан жасырды. | This student hid their profile from committees. |

### §7.23 Export sheet
E · F5.4 · P5
```text
┌────────────────────────────────────────┐
│ {document 64}                          │
│ Экспорт                                │
│ Шортлист — 12 учеников                 │
│ Формат                                 │
│ [{chart-card} XLSX ✓] [{clipboard} CSV]│
│ [■■■■■■■■■■■■■ Скачать ■■■■■■■■■■■■■■] │
│               · Отмена ·               │
│ Только проверенные данные, без         │
│ контактов. Каждая выгрузка             │
│ записывается.                          │
└────────────────────────────────────────┘
```
- **Scope comes from the entry point:** no scope radio, no section checkboxes. The sheet offers only the endpoints of docs/03 §16.1:

| Opened from | Scope line | Formats (default first) | Endpoint |
|---|---|---|---|
| committee `/committee/shortlist`, ink «Экспорт» | «Шортлист — {n} учеников» (at most 50) | XLSX · CSV | `/api/export/shortlist` (`format=xlsx` or `csv`) |
| student `/me`, ink «Скачать портфолио (PDF)» | «Моё портфолио» | PDF · XLSX | `/api/export/portfolio` (`format=pdf` or `xlsx`) |
| teacher `/teacher/initiatives/[id]`, «···» › «Скачать список (XLSX)» | «Участники: {title}» | XLSX · CSV | `/api/export/initiatives/[id]/participants` (`format=xlsx` or `csv`) |

- **Not in the sheet:** one committee student's PDF downloads directly from §7.22 (one format); the campaign CSV sits on the campaign page (§7.28); there is no «current search» export and no bulk export from the search table (§6.8); statistics exports for the school administration are Stage 2 (docs/03 §16.1, P2.2).
- **Formats:** `ChoiceTile variant="stack"`. XLSX is the default for people, CSV for machines (docs/03 §16.2).
- **Footnote** (committee only): «Только проверенные данные, без контактов. Каждая выгрузка записывается.» (each export is audited per student).
- **After «Скачать»:** a `Spinner` 56 with «Готовим файл…», then the browser download and the toast «Файл скачан». Errors: `Notice` danger with «Повторить».

| RU | KK | EN |
|---|---|---|
| Экспорт · Формат | Экспорт · Формат | Export · Format |
| Шортлист — {n} учеников · Моё портфолио · Участники: {title} | Іріктелгендер — {n} оқушы ⚑ · Менің портфолиом · Қатысушылар: {title} | Shortlist — {n} students · My portfolio · Participants: {title} |
| Скачать список (XLSX) | Тізімді жүктеу (XLSX) | Download the list (XLSX) |
| Скачать · Готовим файл… · Файл скачан | Жүктеу · Файлды дайындап жатырмыз… · Файл жүктелді | Download · Preparing the file… · File downloaded |
| Только проверенные данные, без контактов. Каждая выгрузка записывается. | Тек расталған деректер, байланыссыз. Әр жүктеу тіркеледі. | Verified data only, no contacts. Every export is logged. |

### §7.24 Launch landing `/go/[slug]`
A · `PublicShell` · L1, L2, L6 · P6
```text
┌────────────────────────────────────────┐
│░ ≡Qadam ░░░░░░░░░░░░░░░░░ Рус Қаз Eng ░│
│░░░░░░░░░░░░░░ {gift 124} ░░░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ ‹BINOM School × Qadam›                 │
│ Купон в буфет за 30 секунд             │
│ Войди — и купон на «булочку и чай»     │
│ появится в твоём кабинете.             │
│ ‹Осталось 120 купонов›                 │
│ ▭ Имя                                  │
│ ▭ Фамилия                              │
│ В профиле покажем только первую букву  │
│ фамилии.                               │
│ Класс                                  │
│ [5] [6] [7] [8] [■9■] [10] [11]        │
│ ☐ Я принимаю Правила и Политику        │
│   конфиденциальности                   │
│ [■■■■■■ G  Продолжить с Google ■■■■■■] │
│ Google покажет адрес …supabase.co —    │
│ это наш сервер входа, всё в порядке.   │
│       · Уже есть аккаунт? Войти ·      │
│ Как это работает                       │
│ {nametag} Укажи имя и класс            │
│ {key} Продолжи с Google                │
│ {gift} Покажи QR волонтёру у буфета    │
│ [BINOM]  [BI Group]                    │
│ → Я учитель                            │
└────────────────────────────────────────┘
```
- **A simplified registration** [L1] (owner decision 1; docs/03 R24 and §5.15): students only, and Google is the only sign-up path here. One form, one submit: the profile fields come **before** the Google redirect, because `signInWithOAuth` carries no user metadata. `startLaunchGoogle` keeps the validated form in the 15-minute httpOnly cookie `qadam_launch`; `/auth/callback` completes onboarding with `complete_onboarding(…, p_campaign_slug)`: the school comes from the campaign, membership is `campaign`, and the coupon is issued [L2, L6].
- **Hero:** `HeroBlock size="compact"` with art `gift` 124 (interim for `buffet-tray`), `Logo tone="light" size="sm"` and `LanguageSwitcher variant="inline" tone="onViolet"` [N2]. Words: eyebrow `Tag`, title, body, the remaining-coupons tag (lilac with `violet-press` text).
- **Form:** `TextField` «Имя» and «Фамилия» (hint «В профиле покажем только первую букву фамилии.») · «Класс» `NumberTile size="sm"` 5–11 · `Checkbox` «Я принимаю {terms} и {privacy}» (the links open the texts in a `Sheet`, so the form keeps its input). The school needs no field. No class letter, no email, no birth year (docs/03 R19, R25).
- **Action:** one ink `GoogleButton` «Продолжить с Google»; it validates the form first: «Заполни имя, фамилию и выбери класс.» and «Чтобы продолжить, отметь согласие.» sit under the fields and focus moves to the first error. Under it the `text-small text-muted` FAQ line `launch.go.googleDomain` «Google покажет адрес …supabase.co — это наш сервер входа, всё в порядке.» (docs/04 §4.2 owns the wording; without a custom domain Google's consent screen shows the Supabase project address; docs/03 §4.3). Then ghost «Уже есть аккаунт? Войти» → `/login?next=/go/[slug]`, the «Как это работает» rows (art 40: `nametag`, `key`, `gift`), `PartnerSeals`, and the `TextLink` «Я учитель» → `/signup?role=teacher` (a teacher never gets a student account here).
- **No email path on `/go`:** no «Получить код на почту», no code step, no Google-recovery notice.
- **In-app browsers** (the apps flagged by the docs/04 §3.6 rules; first-party `inAppStatus`, docs/03 R27): the open-in-browser sheet (§7.2) replaces the Google button and opens first, in the «ты» voice and without any email-code line: body «Вход через Google не работает внутри {app}. Открой ссылку в Safari или Chrome.», Android ink «Открыть в Chrome», iOS the step line, soft «Скопировать ссылку». It opens before the student types anything, because another browser starts with an empty form.

| Campaign state (`deriveCampaignState`, docs/04 §3.8) | Shows |
|---|---|
| open | the full landing |
| not started | title «Купоны откроются в {time}» + body «Зарегистрируйся сейчас — купон появится сам, когда акция начнётся.»; the form stays |
| issuing paused | title «Выдача на паузе» + body «Организатор приостановил выдачу. Обнови страницу через пару минут.»; the form stays |
| issuing ended or stopped | art `hourglass`; «Выдача купонов завершена» + «Но Qadam остаётся: записывайся на волонтёрские акции и собирай портфолио.» + ink «Открыть Qadam» → `/` |
| sold out | the form gives way to «Купоны закончились» + «Все {max} купонов уже разобрали. Регистрация открыта — в Qadam много других акций.» + ink «Зарегистрироваться» → `/signup?role=student` |
| inactive or unknown slug | «Акция не найдена» + «Возможно, она уже завершилась. Проверь ссылку.» + ghost «На главную» |
| signed in with a coupon | server redirect to `/me/coupon?c=[slug]` |
| signed in, onboarded, no coupon | «Готовим купон…» (`claimNow`, a POST); under load «Много желающих — ещё пара секунд…» |
| signed in, not onboarded (the cookie expired) | the same form titled «Последний шаг» with the body «Имя и класс увидит только волонтёр у буфета — чтобы купон достался именно тебе.», prefilled from `profile_private`, and ink «Получить купон» in place of the Google button (`completeLaunchProfile`) |
| `?auth_error=other_browser` | `Notice` «Вход начался в другом браузере. Начни заново здесь.» + «Начать заново» |
| test mode | a `warning-soft` ribbon «Тестовый режим — купоны не настоящие» at the top |

- **Desktop:** `SplitLayout panel="half"`: art `gift` 420 with supports `mug` and `cake`; most visitors arrive on a phone from the presenter QR.

| RU | KK | EN |
|---|---|---|
| {school} × Qadam | {school} × Qadam | {school} × Qadam |
| Купон в буфет за 30 секунд | Буфетке купон — 30 секундта | A buffet coupon in 30 seconds |
| Войди — и купон на «{prize}» появится в твоём кабинете. Один купон на человека. | Кір — «{prize}» купоны жеке кабинетіңде пайда болады. Бір адамға — бір купон. | Sign in and a coupon for “{prize}” appears in your account. One coupon per person. |
| Осталось {n} купонов | {n} купон қалды | {n} coupons left |
| Имя · Фамилия · В профиле покажем только первую букву фамилии. | Аты · Тегі · Профильде тегіңнің тек бірінші әрпі көрсетіледі. | First name · Last name · Your profile shows only your surname's initial. |
| Класс | Сынып | Grade |
| Я принимаю {terms} и {privacy} · Правила · Политику конфиденциальности | {terms} және {privacy} қабылдаймын · Ережелерді · Құпиялылық саясатын | I accept the {terms} and the {privacy} · Terms · Privacy Policy |
| Заполни имя, фамилию и выбери класс. · Чтобы продолжить, отметь согласие. | Атыңды, тегіңді жаз және сыныбыңды таңда. · Жалғастыру үшін келісімді белгіле. | Add your first and last name and pick a grade. · Tick the box to continue. |
| Продолжить с Google | Google арқылы жалғастыру | Continue with Google |
| Google покажет адрес …supabase.co — это наш сервер входа, всё в порядке. | Google …supabase.co мекенжайын көрсетеді — бұл біздің кіру серверіміз, бәрі дұрыс. | Google will show an address ending in …supabase.co — that's our sign-in server, all good. |
| Уже есть аккаунт? Войти · Я учитель | Аккаунтың бар ма? Кіру · Мен мұғаліммін | Already have an account? Sign in · I'm a teacher |
| Как это работает · Укажи имя и класс · Продолжи с Google · Покажи QR волонтёру у буфета | Бұл қалай жұмыс істейді · Атың мен сыныбыңды көрсет · Google арқылы жалғастыр ⚑ · QR-кодты буфеттегі волонтерге көрсет | How it works · Add your name and grade · Continue with Google · Show the QR to a volunteer at the buffet |
| Вход через Google не работает внутри {app}. Открой ссылку в Safari или Chrome. | Google арқылы кіру {app} ішінде жұмыс істемейді. Сілтемені Safari немесе Chrome-да аш. | Google sign-in doesn't work inside {app}. Open the link in Safari or Chrome. |
| Последний шаг · Имя и класс увидит только волонтёр у буфета — чтобы купон достался именно тебе. · Получить купон | Соңғы қадам · Атың мен сыныбыңды тек буфеттегі волонтер көреді — купон дәл саған тиюі үшін. · Купонды алу | One last step · Only the buffet volunteer sees your first name and grade, so the coupon reaches you. · Get my coupon |
| Купоны откроются в {time} | Купондар ашылатын уақыт: {time} | Coupons open at {time} |
| Зарегистрируйся сейчас — купон появится сам, когда акция начнётся. | Қазір тіркел — акция басталғанда купон өзі пайда болады. | Sign up now — your coupon appears when the action starts. |
| Выдача на паузе · Организатор приостановил выдачу. Обнови страницу через пару минут. | Купон беру кідіртілді · Ұйымдастырушы купон беруді кідіртті. Бірнеше минуттан кейін бетті жаңарт. | Issuing is paused · The organiser has paused issuing. Reload in a few minutes. |
| Выдача купонов завершена · Но Qadam остаётся: записывайся на волонтёрские акции и собирай портфолио. · Открыть Qadam | Купон беру аяқталды · Бірақ Qadam қалады: волонтерлік акцияларға жазылып, портфолио жина. · Qadam-ды ашу | Coupon issuing has ended · Qadam stays: join volunteer actions and build your portfolio. · Open Qadam |
| Купоны закончились · Все {max} купонов уже разобрали. Регистрация открыта — в Qadam много других акций. · Зарегистрироваться | Купондар таусылды · Барлық {max} купон таратылды. Тіркелу ашық — Qadam-да басқа акциялар көп. · Тіркелу | Coupons are gone · All {max} coupons are taken. Sign-up is open — Qadam has many other actions. · Sign up |
| Акция не найдена · Возможно, она уже завершилась. Проверь ссылку. · На главную | Акция табылмады · Мүмкін, ол аяқталған шығар. Сілтемені тексер. · Басты бетке | Action not found · It may have ended. Check the link. · Go home |
| Готовим купон… · Много желающих — ещё пара секунд… | Купонды дайындап жатырмыз… · Қалаушылар көп — тағы бірнеше секунд… | Preparing your coupon… · Lots of people right now — a few more seconds… |
| Вход начался в другом браузере. Начни заново здесь. · Начать заново | Кіру басқа браузерде басталды. Осы жерден қайта баста. · Қайта бастау | Sign-in started in another browser. Start again here. · Start again |
| Тестовый режим — купоны не настоящие | Тест режимі — купондар шын емес | Test mode — these coupons are not real |

### §7.25 Coupon card `/me/coupon` (and `/coupon/[token]`)
C · `FocusedShell` (`MomentLayout`) · L2, L5, L6 · P6 (Telegram delivery: P7)
```text
┌────────────────────────────────────────┐
│░<‹>░░░░░░░░░ Мой купон ░░░░░░░░░░░░░░░░│
│░░░░░░┌──────────────────────────┐░░░░░░│
│░░░░░░│ Купон в буфет            │░░░░░░│
│░░░░░░│ Булочка и чай            │░░░░░░│
│░░░░░░│                          │░░░░░░│
│░░░░░░│          QR 264          │░░░░░░│
│░░░░░░│                          │░░░░░░│
│░░░░░░│        7KQ4-M2XD         │░░░░░░│
│░░░░░░│ Аружан · 9 класс         │░░░░░░│
│░░░░░░│ «● Активен»    12:41:07  │░░░░░░│
│░░░░░░│ До 15:30 · Буфет, 1 этаж │░░░░░░│
│░░░░░░└──────────────────────────┘░░░░░░│
│                                        │
│  Покажи QR волонтёру у буфета.         │
│  Купон одноразовый: после сканирования │
│  он погасится.                         │
│  Купон сохранён на телефоне и откроется│
│  без интернета.                        │
│            · Не ты? Выйти ·            │
└────────────────────────────────────────┘
```
- **`CouponCard`** (§5.7.8) on violet with `quiet="bottom"`; the footnotes sit in the quiet zone. The QR SVG is rendered on the server; the client polls the status (docs/04 §5.10), keeps the offline copy in local storage (cleared on sign-out) and holds a wake lock while visible. The holder line is first name + grade, «Аружан · 9 класс» (docs/04 §4.0).
- White «Получить купон в Telegram» appears from P7 (F6.3, L2).
- States and copy follow docs/04 §4.5 (authoritative). There is no per-device or per-phone cap (docs/04 LR-15, §5.15): one coupon per account, deduplicated by identity keys only (L6).

| State | Title | Body | Action |
|---|---|---|---|
| issuing | Готовим купон… | — | skeleton card |
| active | Купон в буфет | Покажи QR волонтёру у буфета. | — |
| redeemed | Купон использован | Погашен сегодня в {time}. Приятного аппетита! | white «Посмотреть волонтёрские акции» → `/volunteer`; art `party` 124 replaces the QR |
| campaign over | Акция завершена | Купон действовал до {time}. Следи за новыми акциями в Qadam. | white → `/volunteer` |
| sold out (`out_of_stock`) | Купоны закончились | Все {max} купонов уже разобрали. Но ты уже в Qadam — записывайся на акции и копи волонтёрские часы. | white → `/volunteer` |
| void | Купон аннулирован | Если это ошибка, подойди к организатору акции. | — |
| not started | Купоны откроются в {time} | Не закрывай страницу — купон появится здесь сам. | countdown |
| issuing paused or ended (`campaign_closed`) | Выдача на паузе / Выдача купонов завершена | the §7.24 body of that state | — |
| not eligible (`not_eligible`) | Купоны — только для учеников {school} | Если ты ученик, проверь школу и роль в профиле. | ghost → `/me/settings` |
| duplicate identity (`duplicate_identity`) | На эту почту купон уже выдан | Войди в аккаунт, в котором уже есть купон. | ghost «Выйти» |
| blocked domain (`email_domain_blocked`) | Временные ящики не подходят | Войди через Google или со своей почтой. | ghost «Выйти» |
| email not confirmed (`account_not_confirmed`; accounts made outside `/go`) | Подтверди почту | Войди по коду из письма на {email} — так мы проверим, что почта твоя. Потом купон появится здесь. | white «Войти по коду» → `/login?next=/go/<slug>` (white: the primary on violet, §1.2) |
| Telegram required (`telegram_required`; strict mode, off in the pilot) | Привяжи Telegram | Для этой акции купон выдаётся после привязки Telegram. | white → `/me/settings` |
| too many tries (`rate_limited`) | Слишком много попыток | Подожди пару минут и обнови страницу. | — |
| offline (saved copy) | banner «Нет интернета — показан сохранённый купон» | — | — |

**`/coupon/[token]`** (what a normal phone camera opens; docs/04 §4.6): `PublicShell`, a centred card with art `gift`, `noindex`, `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`. Data: `coupon_public_info(p_token)`, which returns status and time only to the holder or a scanner of that campaign (docs/03 §8.8). A GET never redeems.

| Viewer | Active, redeemed or void | Not found |
|---|---|---|
| anonymous, or a signed-in user who is neither the holder nor a scanner of the campaign | one status-free message: «Это купон Qadam» + «Погасить его может только волонтёр-координатор у буфета.» + «Qadam — школьная платформа волонтёрства, проектов и исследований.»; no status, no time, no owner, no personal data [N6] | «Купон не найден. Открой его в приложении: Qadam → Мой купон.» |
| the holder (`is_mine`) | server redirect to `/me/coupon?c=[slug]` | — |
| a scanner of the campaign (`can_redeem`) | active: «Погасить купон?» + «Ты координатор акции «{title}».», ink «Погасить» (an explicit tap → `redeem_coupon`, then the same `ScanResult`, §7.27) and ghost «Открыть сканер»; redeemed: the red «Уже использован» result at once from `status` and `redeemed_at` (no RPC); void: «Купон аннулирован» | «Купон не найден…» |

| RU | KK | EN |
|---|---|---|
| Мой купон · Купон в буфет · Код | Менің купоным · Буфетке купон · Код | My coupon · Buffet coupon · Code |
| {firstName} · {grade} («Аружан · 9 класс») | {firstName} · {grade} («Аружан · 9-сынып») | {firstName} · {grade} ("Aruzhan · Grade 9") |
| Покажи QR волонтёру у буфета. | QR-ды буфеттегі волонтерге көрсет. | Show this QR to a volunteer at the buffet. |
| Активен · Действует до {time} · {location} | Белсенді · Соңғы мерзім: {time} · {location} | Active · Valid until {time} · {location} |
| Купон одноразовый: после сканирования он погасится. | Купон бір реттік: сканерленгеннен кейін ол өтеледі. | Single use: it's redeemed on the first scan. |
| Купон сохранён на телефоне и откроется без интернета. | Купон телефонда сақталды және интернетсіз ашылады. | Saved on this phone — opens without internet. |
| Не ты? Выйти · Получить купон в Telegram | Сен емессің бе? Шығу · Купонды Telegram-да алу | Not you? Sign out · Get it in Telegram |
| Купон использован · Погашен сегодня в {time}. Приятного аппетита! | Купон пайдаланылды · Өтелген уақыты: бүгін, {time}. Ас болсын! | Coupon used · Redeemed today at {time}. Enjoy! |
| Посмотреть волонтёрские акции | Волонтерлік акцияларды көру | See volunteer actions |
| Акция завершена · Купон действовал до {time}. Следи за новыми акциями в Qadam. | Акция аяқталды · Купонның соңғы мерзімі: {time}. Qadam-дағы жаңа акцияларды бақыла. | This offer has ended · The coupon was valid until {time}. Watch Qadam for new actions. |
| Купоны закончились · Все {max} купонов уже разобрали. Но ты уже в Qadam — записывайся на акции и копи волонтёрские часы. | Купондар таусылды · Барлық {max} купон таратылды. Бірақ сен енді Qadam-дасың — акцияларға жазылып, волонтерлік сағаттарыңды жина. | Coupons are gone · All {max} coupons are taken. You're in Qadam now — join actions and log volunteer hours. |
| Купон аннулирован · Если это ошибка, подойди к организатору акции. | Купон жойылды · Егер бұл қате болса, акция ұйымдастырушысына жүгін. | Coupon cancelled · If this is a mistake, talk to the organiser. |
| Не закрывай страницу — купон появится здесь сам. | Бетті жаппа — купон осында өзі пайда болады. | Keep this page open — your coupon will appear here. |
| Купоны — только для учеников {school} · Если ты ученик, проверь школу и роль в профиле. | Купондар тек {school} оқушыларына арналған · Егер оқушы болсаң, профильдегі мектеп пен рөлді тексер. | Coupons are for {school} students only · If you're a student, check your school and role in your profile. |
| На эту почту купон уже выдан · Войди в аккаунт, в котором уже есть купон. · Выйти | Бұл поштаға купон берілген · Купоны бар аккаунтқа кір. · Шығу | A coupon was already issued to this email · Sign in to the account that already has the coupon. · Sign out |
| Временные ящики не подходят · Войди через Google или со своей почтой. | Уақытша пошта жарамайды · Google арқылы немесе өз поштаңмен кір. | Temporary inboxes aren't accepted · Use Google or your own email. |
| Подтверди почту · Войди по коду из письма на {email} — так мы проверим, что почта твоя. Потом купон появится здесь. · Войти по коду | Поштаңды раста · {email} поштасына келген кодпен кір — поштаның сенікі екенін осылай тексереміз. Содан кейін купон осында пайда болады. · Кодпен кіру | Confirm your email · Sign in with the code we email to {email} to prove it's yours. Your coupon then appears here. · Sign in with a code |
| Привяжи Telegram · Для этой акции купон выдаётся после привязки Telegram. | Telegram-ды байланыстыр · Бұл акцияда купон Telegram байланыстырылғаннан кейін беріледі. | Link Telegram · For this action the coupon is issued after you link Telegram. |
| Слишком много попыток · Подожди пару минут и обнови страницу. | Әрекет тым көп · Бірнеше минут күтіп, бетті жаңарт. | Too many attempts · Wait a couple of minutes, then reload. |
| Нет интернета — показан сохранённый купон | Интернет жоқ — сақталған купон көрсетілді | Offline — showing your saved coupon |
| Это купон Qadam · Погасить его может только волонтёр-координатор у буфета. | Бұл — Qadam купоны · Оны тек буфеттегі волонтер-үйлестіруші өтей алады. | This is a Qadam coupon · Only a volunteer coordinator at the buffet can redeem it. |
| Qadam — школьная платформа волонтёрства, проектов и исследований. | Qadam — волонтерлік, жобалар мен зерттеулерге арналған мектеп платформасы. | Qadam is a school platform for volunteering, projects and research. |
| Купон не найден. Открой его в приложении: Qadam → Мой купон. | Купон табылмады. Оны қолданбада аш: Qadam → Менің купоным. | Coupon not found. Open it in the app: Qadam → My coupon. |
| Погасить купон? · Ты координатор акции «{title}». · Погасить · Открыть сканер | Купонды өтеу керек пе? · Сен «{title}» акциясының үйлестірушісісің. · Өтеу · Сканерді ашу | Redeem this coupon? · You're a coordinator of “{title}”. · Redeem · Open scanner |

### §7.26 Scanner `/scan`
D container · `FocusedShell` · L3, ROLE5, F2.3 · P3 (attendance mode) · P6 (coupon mode)
```text
┌────────────────────────────────────────┐
│ <✕>      Буфет · BINOM      ● 180 мс   │
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒┌─                ─┐▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒                    ▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒       камера       ▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒                    ▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒└─                ─┘▒▒▒▒▒▒▒▒▒▒▒▒│
│▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒│
├────────────────────────────────────────┤
│ Наведи камеру на QR купона             │
│ Выдано: 132 · ты: 41                   │
│ [ Ввести код вручную ]  <torch><≡><cog>│
└────────────────────────────────────────┘
```
- **`ScannerView mode="coupon"`** (§5.7.9). Entry points: Home's ink «Открыть сканер» while a grant is live, the «Сканер» row in Profile, the manifest shortcut [ROLE5]. `/scan?c={slug}` selects the campaign; with several live grants a picker «Выбери акцию» comes first. Scanning a campaign needs a campaign-scope grant (research ruling). Copy follows docs/04 §4.7.
- **`/scan` without parameters** (docs/01 §4.3): a live `campaign`-scope grant, or the admin while any campaign has status `live` (in test or live mode) → coupon mode, with a secondary `TextLink` to the attendance picker when the viewer also has attendance targets today; otherwise attendance mode (P3): a live `initiative`- or `school`-scope grant → `/scan?initiative=<id>`, or the picker «Выбери акцию» when several initiatives are live today; otherwise the no-permission state below (teachers mark inside `/teacher/initiatives/[id]`, §7.20).
- **No grant or an expired grant on arrival:** a no-permission state before the camera starts (docs/03 §5.13, docs/04 §4.7): art `lock` on the violet tile, «Сканер только для координаторов», body «Попроси организатора акции выдать тебе статус координатора, затем обнови страницу.», ink «На главную»; never a 404. A grant that ends mid-shift returns the amber `not_authorized` result on the next scan (§7.27).
- **Before the first camera start:** an explainer on white: a violet tile 148 with art `pegboard` 96, «Разреши доступ к камере», body, ink «Разрешить», ghost «Ввести код вручную». On an iOS home-screen app add the Safari tip (§5.7.9). No camera at all → «Камера не найдена. Введи код вручную.» with manual entry only.
- **Manual entry:** `Sheet` with `CodeField mask="coupon"` and ink «Проверить». The server limits typed codes (`redeem_coupon_short`, 30 a minute, docs/03 §8.12); past the limit the amber «Слишком много проверок» result appears (§7.27).
- **«Моя смена»** (`Sheet`): `SummaryCard` (big number = «погашено тобой»; stats Всего погашено · Выдано купонов · Повторов отклонено), «Последние сканы» rows with `StatusPill`s, ink «К сканеру».
- **Settings** (`Sheet`): `Toggle` «Звук» (off by default), `Toggle` «Автопереход к камере» (on).
- **Desktop:** «Сканер работает на телефоне» + a `QRCard` that opens `/scan` on the phone.

| RU | KK | EN |
|---|---|---|
| Наведи камеру на QR купона | Камераны купонның QR-ына бағытта | Point the camera at the coupon's QR |
| Выдано: {issued} · ты: {mine} | Берілді: {issued} · сен: {mine} | Issued: {issued} · you: {mine} |
| Ввести код вручную · Фонарик · Моя смена · Настройки | Кодты қолмен енгізу · Шам · Менің ауысымым · Баптаулар | Enter code manually · Torch · My shift · Settings |
| Выбери акцию | Акцияны таңда | Choose an action |
| Сканер только для координаторов · Попроси организатора акции выдать тебе статус координатора, затем обнови страницу. · На главную | Сканер тек үйлестірушілерге арналған · Акция ұйымдастырушысынан үйлестіруші мәртебесін сұра, содан кейін бетті жаңарт. · Басты бетке | The scanner is for coordinators only · Ask the organiser to make you a coordinator, then reload this page. · Go home |
| Разреши доступ к камере · Камера нужна только для считывания QR-купонов. Видео не сохраняется и никуда не отправляется. · Разрешить | Камераға рұқсат бер · Камера тек QR-купондарды оқу үшін керек. Бейне сақталмайды және ешқайда жіберілмейді. · Рұқсат беру | Allow camera access · The camera only reads QR coupons. Nothing is recorded or sent. · Allow |
| Нет доступа к камере · Попробовать снова | Камераға рұқсат жоқ · Қайталап көру | No camera access · Try again |
| iPhone: aA в адресной строке → Настройки веб-сайта → Камера → Разрешить. Потом нажми «Попробовать снова». | iPhone: мекенжай жолындағы aA → Веб-сайт параметрлері → Камера → Рұқсат ету. Содан кейін «Қайталап көру» батырмасын бас. | iPhone: aA in the address bar → Website Settings → Camera → Allow. Then tap “Try again”. |
| Android: значок слева от адреса → Разрешения → Камера → Разрешить. | Android: мекенжайдың сол жағындағы белгі → Рұқсаттар → Камера → Рұқсат ету. | Android: icon left of the address → Permissions → Camera → Allow. |
| Камера занята другим приложением. Закрой его и попробуй снова. · Камера не найдена. Введи код вручную. | Камераны басқа қолданба пайдаланып тұр. Оны жауып, қайталап көр. · Камера табылмады. Кодты қолмен енгіз. | Another app is using the camera. Close it and try again. · No camera found. Enter the code manually. |
| Проверяем… · Сервер отвечает медленно… | Тексеріліп жатыр… · Сервер баяу жауап беріп жатыр… | Checking… · The server is slow… |
| Нет ответа от сервера · Позицию пока не выдавай. Повтори проверку. · Повторить · Отмена | Серверден жауап жоқ · Позицияны әзірге берме. Тексеруді қайтала. · Қайталау · Болдырмау | No response from the server · Don't hand out the item yet. Check again. · Retry · Cancel |
| Нет сети — сканер на паузе · Без зелёного экрана позицию не выдавай. Включи мобильный интернет — сканер продолжит сам. | Желі жоқ — сканер кідіртілді · Жасыл экрансыз позицияны берме. Мобильді интернетті қос — сканер өзі жалғасады. | No network — scanner paused · Don't hand out items without a green screen. Turn on mobile data — the scanner resumes by itself. |
| Код с купона · 8 символов под QR-кодом, например 7K2F-9QX3 · Проверить | Купондағы код · QR-кодтың астындағы 8 таңба, мысалы 7K2F-9QX3 · Тексеру | Coupon code · 8 characters under the QR, e.g. 7K2F-9QX3 · Check |
| На iPhone сканируй в Safari: там камера не спрашивает разрешение каждый раз. | iPhone-да Safari арқылы сканерле: онда камера рұқсатты әр жолы сұрамайды. | On iPhone, scan in Safari: the camera won't ask for permission every time. |
| Моя смена · погашено тобой · Всего погашено · Выдано купонов · Повторов отклонено · Последние сканы · К сканеру | Менің ауысымым · сен өтедің · Барлығы өтелді · Берілген купондар · Қабылданбаған қайталаулар · Соңғы сканерлеулер · Сканерге | My shift · redeemed by you · Total redeemed · Coupons issued · Repeats blocked · Recent scans · Back to scanner |
| Звук · Автопереход к камере | Дыбыс · Камераға автоматты оралу | Sound · Return to camera automatically |
| Сканер работает на телефоне · Открой эту страницу на телефоне | Сканер телефонда жұмыс істейді · Бұл бетті телефоннан аш | The scanner works on a phone · Open this page on your phone |

### §7.27 Scan results
D · `ScanResult` (§5.7.10) · L4, L5 · P6 · copy: docs/04 §4.8 (`launch.result.*`, authoritative)
Green, valid (the ring on the button counts down 2.5 s):
```text
┌────────────────────────────────────────┐
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓  ✓ 120 ▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│▓                                      ▓│
│▓  Купон действителен —                ▓│
│▓  выдать позицию                      ▓│
│▓  Булочка и чай                       ▓│
│▓  12:41 · Аружан, 9 класс             ▓│
│▓                                      ▓│
│▓  [□□(◔) Сканировать дальше □□□□□□□]  ▓│
│▓                                      ▓│
└────────────────────────────────────────┘
```
Red, already used:
```text
┌────────────────────────────────────────┐
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓  ✕ 120 ▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
│▓                                      ▓│
│▓  Уже использован                     ▓│
│▓  Погашен в 12:38 · Сканер: Тимур А.  ▓│
│▓  Позицию не выдавай. Если это        ▓│
│▓  ошибка — позови организатора.       ▓│
│▓                                      ▓│
│▓  [□□□□□□□□□□ Понятно □□□□□□□□□□□□□]  ▓│
│▓                                      ▓│
└────────────────────────────────────────┘
```
- Fills, glyphs, auto-return and vibration: §5.7.10. The headline is `text-title-xl` (48/52) on every screen size; the L4 and L5 wording is exact.
- The holder's first name and grade appear on the two green screens only («12:41 · Аружан, 9 класс» on valid; the line «Аружан · 9 класс» under the body on «given by you»).
- The theme colour stays ink (the `/scan` route value); results never animate.

| Screen | Headline (RU · KK · EN) | Sub-line and details (RU / KK / EN) | Button |
|---|---|---|---|
| valid | Купон действителен — выдать позицию · Купон жарамды — позицияны бер · Coupon valid — hand out the item | {prize} · {time} · {firstName}, {grade} (the same pattern in KK and EN) | Сканировать дальше · Келесісін сканерлеу · Scan next |
| given by you | Уже выдано тобой в {time} · Мұны өзің бердің · {time} · You already handed this out at {time} | Позиция по этому купону — одна. Если ещё не выдана — выдай. / Бұл купонға бір ғана позиция. Әлі берілмесе — бер. / One item per coupon. If it isn't handed out yet, hand it out. Then the holder line «{firstName} · {grade}» | Сканировать дальше |
| used | Уже использован · Бұрын пайдаланылған · Already used | Погашен в {time} · Сканер: {coordinator} · Позицию не выдавай. Если это ошибка — позови организатора. / Өтелген уақыты: {time} · Сканерлеген: {coordinator} · Позицияны берме. Қате болса — ұйымдастырушыны шақыр. / Redeemed at {time} · Scanned by {coordinator} · Don't hand out the item. If this looks wrong, call the organiser. | Понятно · Түсінікті · Got it |
| unknown | Код не найден · Код табылмады · Code not found | Это не купон Qadam. Попроси открыть купон: Qadam → Мой купон. / Бұл Qadam купоны емес. Купонды ашуды сұра: Qadam → Менің купоным. / This isn't a Qadam coupon. Ask them to open Qadam → My coupon. | Понятно |
| sign-up QR | Код не найден | Это QR регистрации, а не купон. / Бұл тіркелу QR-ы, купон емес. / That's the sign-up QR, not a coupon. | Понятно |
| void | Купон аннулирован · Купон жойылды · Coupon cancelled | Позицию не выдавай. Отправь к организатору. / Позицияны берме. Ұйымдастырушыға жібер. / Don't hand out the item. Send them to the organiser. | Понятно |
| closed, `ended` | Акция завершена · Акция аяқталды · This action has ended | Купоны принимались до {time}. / Купондарды қабылдау аяқталды ({time}). / Coupons were accepted until {time}. | Понятно |
| closed, `not_started` | Акция ещё не началась · Акция әлі басталған жоқ · Not started yet | Приём купонов начнётся в {time}. / Купон қабылдау басталатын уақыт: {time}. / Redemption starts at {time}. | Понятно |
| closed, `stopped` | Акция завершена | Организатор остановил акцию. / Ұйымдастырушы акцияны тоқтатты. / The organiser has stopped this action. | Понятно |
| no access, `no_grant` | Нет доступа к сканеру · Сканерге рұқсат жоқ · No scanner access | Твой статус координатора не активен для этой акции. Обратись к организатору. / Үйлестіруші мәртебең бұл акцияда белсенді емес. Ұйымдастырушыға жүгін. / Your coordinator status isn't active for this action. Talk to the organiser. | На главную · Басты бетке · Go home |
| no access, `wrong_campaign` | Нет доступа к сканеру | Это купон другой акции. / Бұл басқа акцияның купоны. / This coupon belongs to another action. | Понятно |
| no access, `self_redeem` | Нет доступа к сканеру | Свой купон погасить нельзя — попроси другого волонтёра. / Өз купоныңды өтей алмайсың — басқа волонтерден сұра. / You can't redeem your own coupon — ask another volunteer. | Понятно |
| slow down (`rate_limited`) | Слишком много проверок · Тексеру тым көп · Too many checks | Подожди минуту и продолжай. / Бір минут күтіп, жалғастыр. / Wait a minute, then continue. | Понятно |
| any result with `is_test` | `StatusPill` warning «ТЕСТ» · «ТЕСТ» · "TEST" at the top | — | — |

Pausing issuance («Пауза выдачи») never produces a result here: issued coupons stay redeemable until `redeem_ends_at` (docs/04 §4.10).

### §7.28 Campaign admin `/admin/campaigns/[slug]`
Dashboard · `AppShell` (admin configures; the campaign school's school_admin runs it and reaches it from `/teacher/school`) · L1–L6, F5.3 · P6 · behaviour and copy: docs/04 §4.10 (authoritative)
- **`BentoGrid`** (desktop first; mobile stacks the cards in this order):
  1. «Статус» (violet hero): mode `StatusPill` «Тестовый режим» (warning) or «Боевой режим» (success), the campaign status («Черновик» · «Запущена» · «Остановлена»), the state; white «Открыть экран презентации»; soft «Запустить» (while `draft`), soft «Пауза выдачи» / «Возобновить выдачу», soft «Остановить акцию»; the admin also gets soft «Возобновить акцию» on a stopped campaign. All switches call `staff_set_campaign_switches` behind a `ConfirmSheet`. Pausing stops issuing only: issued coupons stay redeemable until `redeem_ends_at`; «Остановить акцию» stops issuing and scanning.
  2. «Живая статистика»: `LiveCounter`s Регистрации · Купонов выдано · Погашено · Повторов отклонено · Сканов в минуту · p95, plus `StatTile` deltas (docs/04 §12.2) [F5.3].
  3. «Координаторы»: rows (name, grade, last scan time, scan count, «Отозвать»), soft «Добавить координатора» (student search → `grant_coordinator` with scope `campaign` and `expires_at = redeem_ends_at + 2 h`), helper «Нужно 5 координаторов и 1 запасной.» [L3].
  4. «Проверка перед стартом»: soft «Создать тестовый купон» → a `QRCard` + «Покажите этот QR каждому координатору: первый скан — зелёный, остальные — красные.».
  5. «Найти купон» (help desk): a `SearchField` «Имя, код купона или начало почты» → `staff_find_coupons` (≥ 3 characters): rows with first name + surname initial, grade, backup code, status, issue and redemption time and the redeeming coordinator; never tokens or emails. Row action «Аннулировать» (void with a reason, `ConfirmSheet`, `void_coupon`). There is no manual redemption: a holder without a phone signs in on a friend's phone, or the operator reads the backup code to a coordinator, who types it in the scanner (docs/04 FM-24).
  6. «Настройки» (platform admin only): title, prize label (RU, KK, EN), place (RU, KK, EN), registration and redemption windows, stock, eligible roles, Telegram-only mode, the coordinators' initiative (docs/04 §7.2). `slug` and school are fixed at creation, and the mode changes only in «Опасная зона» (campaign UPDATE excludes `slug` and `school_id`, docs/03 §7.5).
  7. «Опасная зона» (platform admin only): «Перевести в боевой режим» (`admin_set_campaign_mode`) and «Сбросить тестовые данные» (`admin_reset_campaign_test_data`), each behind a `ConfirmSheet` with the counts it deletes.
  8. «Экспорт»: soft «Экспорт CSV» (`/api/export/campaigns/[slug]`; no names, emails or tokens) and soft «Скачать статистику (JSON)» (the latest `campaign_live_stats` payload, saved in the browser).
- Data refreshes by polling every 5 s (no Realtime; docs/04 LR-12).

| RU (admin «вы») | KK | EN |
|---|---|---|
| Тестовый режим · Боевой режим | Тест режимі · Нақты режим | Test mode · Live mode |
| Черновик · Запущена · Остановлена | Жоба · Іске қосылды · Тоқтатылды | Draft · Running · Stopped |
| Открыть экран презентации · Запустить · Пауза выдачи · Возобновить выдачу · Остановить кампанию · Возобновить кампанию | Презентация экранын ашу · Іске қосу · Купон беруді кідірту · Купон беруді жалғастыру · Науқанды тоқтату ⚑ · Науқанды қайта бастау ⚑ | Open presentation screen · Start · Pause issuing · Resume issuing · Stop the campaign · Reopen the campaign |
| Остановить выдачу купонов? · Новые купоны выдаваться не будут. Выданные можно погасить до {time}. | Купон беруді тоқтату керек пе? · Жаңа купондар берілмейді. Берілген купондарды өтеудің соңғы мерзімі: {time}. | Stop issuing coupons? · No new coupons will be issued. Issued ones can be redeemed until {time}. |
| Остановить кампанию? · Сканер перестанет принимать купоны, выдача тоже остановится. Возобновить может только администратор платформы. | Науқанды тоқтату керек пе? ⚑ · Сканер купондарды қабылдамайды, купон беру де тоқтайды. Қайта бастауды тек платформа әкімшісі жасай алады. | Stop the campaign? · The scanner stops accepting coupons and issuing stops too. Only the platform admin can reopen it. |
| Добавить координатора · Нужно 5 координаторов и 1 запасной. · Отозвать | Үйлестіруші қосу · 5 үйлестіруші және 1 қосалқы керек. · Қайтарып алу | Add coordinator · You need 5 coordinators and 1 reserve. · Revoke |
| Создать тестовый купон · Покажите этот QR каждому координатору: первый скан — зелёный, остальные — красные. | Тест купонын жасау · Бұл QR-ды әр үйлестірушіге көрсетіңіз: бірінші сканерлеу — жасыл, қалғандары — қызыл. | Create a test coupon · Show this QR to each coordinator: the first scan is green, the rest are red. |
| Перевести в боевой режим? · Удалим тестовые данные: {coupons} купонов и {scans} сканов. Счётчики начнутся с нуля. Это нельзя отменить. · Перевести в боевой | Нақты режимге ауыстыру керек пе? · Тест деректерін жоямыз: {coupons} купон және {scans} сканерлеу. Санауыштар нөлден басталады. Мұны болдырмау мүмкін емес. · Нақты режимге ауыстыру | Switch to live mode? · We'll delete test data: {coupons} coupons and {scans} scans. Counters restart from zero. This can't be undone. · Switch to live |
| Сбросить тестовые данные? · Удалим {coupons} тестовых купонов и {scans} сканов. Аккаунты участников останутся. | Тест деректерін тазарту керек пе? · {coupons} тест купоны мен {scans} сканерлеу жойылады. Қатысушылардың аккаунттары қалады. | Reset test data? · We'll delete {coupons} test coupons and {scans} scans. Participants' accounts stay. |
| Найти купон · Имя, код купона или начало почты | Купонды табу · Аты, купон коды немесе поштаның басы | Find a coupon · Name, coupon code or the start of the email |
| Аннулировать купон {code}? · Владелец увидит «Купон аннулирован». Укажите причину. | {code} купонын жою керек пе? · Иесі «Купон жойылды» деп көреді. Себебін көрсетіңіз. | Cancel coupon {code}? · The owner will see “Coupon cancelled”. Add a reason. |
| Экспорт CSV · Скачать статистику (JSON) | CSV экспорттау · Статистиканы жүктеу (JSON) | Export CSV · Download stats (JSON) |

### §7.29 Presenter screen `/admin/campaigns/[slug]/screen`
C, split, projector 16:9 · bare shell · L1 · P6
```text
┌────────────────────────────────────────────────┬──────────────────────────────────────────────────┐
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│ ≡Qadam      [BINOM] [BI Group]   «Тестовый режим»│
│░░░░░░░░░┌──────────────────────────────┐░░░░░░░│                                                  │
│░░░░░░░░░│                              │░░░░░░░│ Наведи камеру —                                  │
│░░░░░░░░░│                              │░░░░░░░│ получи купон в буфет                             │
│░░░░░░░░░│        QR  (≥ 65vh)          │░░░░░░░│ Камераны бағытта — буфетке купон ал              │
│░░░░░░░░░│                              │░░░░░░░│ Регистрация за 30 секунд. Один купон на человека.│
│░░░░░░░░░│                              │░░░░░░░│                                                  │
│░░░░░░░░░└──────────────────────────────┘░░░░░░░│ 214              198               120           │
│           qadam.vercel.app/go/binom            │ зарегистрировались  купонов выдано  погашено     │
│                или открой ссылку               │                  ▬▬▬▬▬▬▬▭ 102 осталось           │
│                                                │ Купоны действуют до 15:30 · Буфет, 1 этаж        │
└────────────────────────────────────────────────┴──────────────────────────────────────────────────┘
```
- **Scaling:** the page root carries `data-presenter`; `html:has([data-presenter])` sets the root font size to `clamp(16px, 1.25vw, 24px)` (§2.13), so every rem-based token scales from 1280 × 720 to 1920 × 1080. No rail, no header.
- **Left half (violet, `RepsPattern scale="lg" quiet="bottom"`):** a white `rounded-sheet` tile holding the QR at ≥ 65 % of the viewport height (ink on white, ECC M; encodes `/go/[slug]` with no query string); the URL under it in white `text-title-l`: `<project>.vercel.app/go/[slug]` without `https://` (no custom domain in the MVP, owner decision); the hint «или открой ссылку» in white `text-lead` inside the quiet zone.
- **Right half (white, padding 72 at 1920):** top row `Logo size="md"`, `PartnerSeals`, and in test mode `StatusPill` «Тестовый режим»; headline `text-display-xl` in the active locale; the same line in the second school language under it (`text-heading text-muted`); sub-line `text-lead text-muted`; three `LiveCounter size="title-xl"` with `text-lead` labels, the middle one with a `ProgressBar` and «{n} осталось»; footer `text-small text-muted` «Купоны действуют до {time} · {location}».
- **Toasts** (bottom-right, ≤ 3, 2 s each): ink pill «+1 погашен» and `danger-soft` pill «Повтор заблокирован». **No personal data on the big screen.**
- **Network:** if no successful poll for 10 s, a `Notice` warning «Нет связи — цифры могут отставать». The QR never disappears because of a network error.
- **Keys:** F fullscreen · Q QR only (full height, for the first minute) · C hide counters.
- **States** (docs/04 §4.1): open · not started (headline «Купоны откроются в {time}», QR stays) · issuing paused (headline «Выдача на паузе», QR stays: sign-up still works) · sold out (QR at 30 % opacity under «Все купоны разобраны» + «Спасибо! Регистрация в Qadam остаётся открытой.») · issuing ended («Выдача купонов завершена») · stopped (the violet panel with the light logo and «Акция на паузе») · test (`StatusPill` «Тестовый режим»).

| RU | KK | EN |
|---|---|---|
| Наведи камеру — получи купон в буфет | Камераны бағытта — буфетке купон ал | Point your camera — get a buffet coupon |
| Регистрация за 30 секунд. Один купон на человека. | Тіркелу — 30 секунд. Бір адамға — бір купон. | Sign up in 30 seconds. One coupon per person. |
| или открой ссылку · Wi-Fi тормозит? Включи мобильный интернет. | немесе сілтемені аш · Wi-Fi баяу ма? Мобильді интернетті қос. | or open the link · Slow Wi-Fi? Switch to mobile data. |
| Зарегистрировались · Купонов выдано · Погашено в буфете · {n} осталось | Тіркелді · Купон берілді · Буфетте өтелді · {n} қалды | Signed up · Coupons issued · Redeemed at the buffet · {n} left |
| +1 погашен · Повтор заблокирован | +1 өтелді · Қайталау бұғатталды | +1 redeemed · Repeat blocked |
| Все купоны разобраны · Спасибо! Регистрация в Qadam остаётся открытой. | Купондар таусылды · Рақмет! Qadam-ға тіркелу ашық. | All coupons are taken · Thank you! Qadam sign-up stays open. |
| Выдача на паузе · Выдача купонов завершена | Купон беру кідіртілді · Купон беру аяқталды | Issuing is paused · Coupon issuing has ended |
| Акция на паузе · Нет связи — цифры могут отставать | Акция кідіртілді · Байланыс жоқ — сандар кешігуі мүмкін | The action is paused · Offline — numbers may lag |
| Купоны действуют до {time} · {location} | Купондар мерзімі: {time} · {location} | Coupons valid until {time} · {location} |

### §7.30 Notifications `/notifications`
B · `AppShell` (pushed) · F5.2, F6.1 · P3 (Telegram card and preferences: P7)
```text
┌────────────────────────────────────────┐
│ <‹>                                    │
│ Уведомления                            │
│ |●Все               |  Непрочитанные | │
│ ┌────────────────────────────────────┐ │
│ │{phone} Получай уведомления         │ │
│ │ в Telegram   → Связать Telegram    │ │
│ └────────────────────────────────────┘ │
│ Сегодня                                │
│ {rosette} Новая грамота        • 12:40 │
│ За «Субботник». Код QDM-7K2F-9QX3      │
│ {clipboard} Работа проверена     10:05 │
│ «Качество воды в Есиле» — проверено    │
│ Вчера                                  │
│ {megaphone} Новая акция          18:20 │
│ Сбор книг · 18 дек · 12 мест           │
│ {blocks} Заявка в команду        16:02 │
│ Дана Л. хочет быть дизайнером          │
│      · Отметить все прочитанными ·     │
└────────────────────────────────────────┘
```
- `NotificationItem` rows with art by kind (§4.6); a tap opens the exact screen. The bell badge counts unread items and refreshes on navigation and focus (no Realtime per student; research ruling).
- The Telegram `PromoCard` hides once linked.
- **Empty:** §7.33 row 8.
- **Desktop:** a `Menu` popover from the rail bell (420 wide, last 20 items) with «Все уведомления» → this page in a 640 column.

| RU | KK | EN |
|---|---|---|
| Уведомления · Все · Непрочитанные | Хабарламалар · Барлығы · Оқылмағандар | Notifications · All · Unread |
| Сегодня · Вчера · Раньше | Бүгін · Кеше · Ертерек | Today · Yesterday · Earlier |
| Получай уведомления в Telegram · Связать Telegram | Хабарламаларды Telegram-нан ал · Telegram-ды байланыстыру | Get notifications in Telegram · Connect Telegram |
| Отметить все прочитанными · Все уведомления · Новое: | Барлығын оқылды деп белгілеу · Барлық хабарламалар · Жаңа: | Mark all as read · All notifications · New: |
| Новая акция · Ты в списке · Освободилось место · Работа проверена · Нужна доработка · Заявка в команду | Жаңа акция · Сен тізімдесің · Орын босады · Жұмыс тексерілді · Пысықтау керек · Командаға өтінім | New action · You're in · A spot opened up · Your work was reviewed · Needs changes · Team application |
| Новая грамота · Купон в буфет · Аккаунт подтверждён · Ты координатор · Напоминание · Акция изменилась | Жаңа мадақтама ⚑ · Буфетке купон · Аккаунт расталды · Сен үйлестірушісің · Еске салу · Акция өзгерді | New certificate · Buffet coupon · Account confirmed · You're a coordinator · Reminder · An action changed |

### §7.31 Settings and privacy `/me/settings`
B · `AppShell` (pushed) · N2, N5, N6, N9, F5.2, F6.1 · P2 (Telegram rows and notification preferences: P7)
```text
┌────────────────────────────────────────┐
│ <‹>                                    │
│ Настройки                              │
│ Аккаунт                                │
│ {nametag} Имя              Аружан С. › │
│ {envelope} Почта      a•••@gmail.com › │
│ {gradcap} Школа и класс BINOM, 9 класс›│
│ Язык                                   │
│ |●Русский  |  Қазақша  |  English    | │
│ Приватность                            │
│ {wand} Подпись работ            Имя  › │
│ {search-speech} Показывать приёмным    │
│   комиссиям                        ○─  │
│ {scales} Согласие родителей          › │
│   Не отмечено                          │
│ {shield} Кто смотрел мой профиль     › │
│ Уведомления                            │
│ {megaphone} Новые акции            ─●  │
│ {clipboard} Проверка работ         ─●  │
│ {phone} Telegram связан              › │
│ Данные                                 │
│ {document} Скачать портфолио         › │
│ {trash} Удалить аккаунт              › │
│ {door} Выйти                           │
│ Почту и телефон не видят гости и       │
│ поисковики.                            │
└────────────────────────────────────────┘
```
- **Sections** (`SettingsSection`): Аккаунт (Имя, Почта (masked), Школа и класс, Пароль; students see «Школа и класс» read-only with «Класс меняет учитель школы.», docs/03 R26) · Язык (`LanguageSwitcher variant="inline"`, full names) [N2] · Приватность (Подпись работ, Псевдоним, «Показывать приёмным комиссиям», «Согласие родителей», «Кто смотрел мой профиль», «Как меня видит комиссия»; footnote «Комиссия видит только проверенные работы, часы и грамоты. Каждый просмотр записывается.») [N5, N9] · Уведомления (a «Присылать в Telegram» switch; students: seven group toggles Новые акции · Мои записи · Напоминания · Проверка работ · Заявки в команду · Грамоты · Воскресная подборка; staff: Воскресная сводка для учителя; committee and admin: the switch only; the groups live in `src/features/telegram/groups.ts`, docs/01 US-NOTIF-02; the Telegram row «Связать Telegram» or «Telegram связан»; footnote «Тихие часы: 22:00–08:00. Сообщения в Telegram придут утром.») [F5.2, F6.1] · Данные (Скачать портфолио, Выйти на всех устройствах, Удалить аккаунт, Выйти).
- **«Показывать приёмным комиссиям»** (grades 9–11 only; grades 5–8 never see the row, docs/01 US-PRIV-03): a `Toggle`, off by default, that calls `set_committee_visibility`; `committee_visible` changes no other way. `guardian_consent_required` keeps it off and shows `Notice` info «Нужно согласие родителей. Попроси школу его отметить.» with soft «Попросить школу отметить согласие» (`request_guardian_consent`, at most once a week, N-33); `only_verified_students` shows «Сначала школа подтвердит, что ты у неё учишься. Потом это можно включить в настройках.». Under the toggle: «Комиссия видит твои проверенные работы под твоим именем.»
- **Personal data rows:** the legal name and the email are shown masked; the student edits the name (the display name follows), and the email follows the sign-in account. «Согласие родителей» is read-only for the student («Отмечено» or «Не отмечено»): school staff record it (`record_guardian_consent`, §7.34) and the row only offers the request above. Qadam never asks for a birth year, and no row shows one (docs/03 R25).
- **Toggles** apply immediately (toast «Сохранено»).
- **Delete account** (docs/01 US-PRIV-04, §7.14): `ConfirmSheet` art `trash`: «Удалить аккаунт?» / «Через 7 дней аккаунт и твои работы удалятся; командные работы останутся у команды, грамоты будут отозваны. До этого можно передумать.» / ink «Удалить аккаунт» (`request_account_deletion`). The student is signed out; signing in within 7 days shows a `Notice` warning with ink «Отменить удаление» (`cancel_account_deletion`).
- **Other roles** drop the student-only rows (signature, committee visibility, guardian consent, who viewed me).
- **Desktop:** a 640 column; sections as white cards on mist.

| RU | KK | EN |
|---|---|---|
| Настройки · Аккаунт · Язык · Приватность · Уведомления · Данные | Баптаулар · Аккаунт · Тіл · Құпиялылық · Хабарламалар · Деректер | Settings · Account · Language · Privacy · Notifications · Data |
| Имя · Почта · Школа и класс · Пароль | Аты · Пошта · Мектеп және сынып · Құпиясөз | Name · Email · School and grade · Password |
| Подпись работ · Псевдоним · Показывать приёмным комиссиям | Жұмыстарға қол қою ⚑ · Бүркеншік ат · Қабылдау комиссияларына көрсету | Work signature · Pseudonym · Show to admissions committees |
| Нужно согласие родителей. Попроси школу его отметить. · Попросить школу отметить согласие | Ата-анаңның келісімі керек. Мектептен оны белгілеуді сұра. ⚑ · Мектептен келісімді белгілеуді сұрау | A parent's consent is needed. Ask your school to record it. · Ask the school to record consent |
| Согласие родителей · Отмечено · Не отмечено | Ата-ана келісімі · Белгіленген · Белгіленбеген | Parental consent · Recorded · Not recorded |
| Комиссия видит твои проверенные работы под твоим именем. | Комиссия тексерілген жұмыстарыңды сенің атыңмен көреді. | Committees see your reviewed work under your name. |
| Кто смотрел мой профиль · Как меня видит комиссия | Профилімді кім қарады · Комиссия мені қалай көреді | Who viewed my profile · How committees see me |
| Комиссия видит только проверенные работы, часы и грамоты. Каждый просмотр записывается. | Комиссия тек тексерілген жұмыстарды, сағаттар мен мадақтамаларды көреді. Әр қарау тіркеледі. | Committees see only verified work, hours and certificates. Every view is logged. |
| Новые акции · Мои записи · Напоминания · Проверка работ · Заявки в команду · Грамоты · Воскресная подборка | Жаңа акциялар · Менің жазылуларым ⚑ · Еске салулар · Жұмыстарды тексеру · Командаға өтінімдер · Мадақтамалар ⚑ · Жексенбілік шолу ⚑ | New actions · My signups · Reminders · Work reviews · Team applications · Certificates · Sunday digest |
| Воскресная сводка для учителя · Присылать в Telegram | Мұғалімге жексенбілік шолу ⚑ · Telegram-ға жіберу ⚑ | Sunday summary for teachers · Send to Telegram |
| Класс меняет учитель школы. | Сыныбыңды мектеп мұғалімі өзгертеді. | A teacher at your school updates your grade. |
| Telegram связан · Связать Telegram · Тихие часы: 22:00–08:00. Сообщения в Telegram придут утром. | Telegram байланыстырылды · Telegram-ды байланыстыру · Тыныш уақыт: 22:00–08:00. Telegram хабарламалары таңертең келеді. | Telegram connected · Connect Telegram · Quiet hours: 22:00–08:00. Telegram messages arrive in the morning. |
| Скачать портфолио · Выйти на всех устройствах · Удалить аккаунт · Выйти | Портфолионы жүктеу · Барлық құрылғылардан шығу · Аккаунтты жою · Шығу | Download portfolio · Sign out everywhere · Delete account · Sign out |
| Удалить аккаунт? · Через 7 дней аккаунт и твои работы удалятся; командные работы останутся у команды, грамоты будут отозваны. До этого можно передумать. | Аккаунтты жою керек пе? · 7 күннен кейін аккаунтың мен жұмыстарың жойылады; командалық жұмыстар командада қалады, мадақтамалар кері қайтарылады. Оған дейін ойыңнан қайтуға болады. ⚑ | Delete your account? · In 7 days your account and your works are deleted; team works stay with the team and your certificates are revoked. You can change your mind until then. |
| Отменить удаление | Жоюдан бас тарту | Cancel deletion |
| Почту и телефон не видят гости и поисковики. | Поштаң мен телефоныңды қонақтар мен іздеу жүйелері көрмейді. | Guests and search engines never see your email or phone. |
| Сохранено | Сақталды | Saved |

### §7.32 Guest showcase `/explore`
B (public) · `PublicShell` · ROLE1, N6, F5.1 · P4
```text
┌────────────────────────────────────────┐
│ ≡Qadam                Рус [■ Войти ■]  │
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░ {compass 124} ░░░░░░░░░░░░│
├────────────────────────────────────────┤
│ Витрина школы                          │
│ Проверенные учителями проекты,         │
│ ресерчи и школьные акции.              │
│ (●Все)(Проекты)(Ресерчи)(Волонтёрство)(│
│ ( ⌕ Поиск по теме                    ) │
│ [WorkCard public · Аружан С.]          │
│ [WorkCard public · Автор скрыт]        │
│ [EventCard preview · Сбор книг]        │
│ ┌────────────────────────────────────┐ │
│ │░ Хочешь так же? ░░░░░░░░░░░░░░░░░░░│ │
│ │ [□□□□□□ Зарегистрироваться □□□□□□] │ │
│ └────────────────────────────────────┘ │
└────────────────────────────────────────┘
```
- **Content rules** [ROLE1, N6]: works, actions and hackathon announcements only, never people: no profiles, no participant names or counts per person. Only works with status `reviewed` and visibility `public`. Authors follow `author_display`; grades 5–8 always appear under a pseudonym.
- **Chips** (docs/01 §4.2, US-SHOW-01): Все · Проекты · Ресерчи · Волонтёрство · Хакатоны (`ChipGroup layout="scroll"`). «Хакатоны» lists public hackathons (`showcase_hackathons`) as `HackathonCard`s that open a `Sheet` with title, dates, team size and partners, and after the finish the results by team name only (US-SHOW-03).
- **Cards:** `WorkCard context="public"` and `EventCard variant="preview"` (links to `/explore/initiatives/[id]`). After 6 cards: a violet `Card` with `quiet="bottom"`, white title «Хочешь так же?» and a white `lg` «Зарегистрироваться» → `/signup?role=student&src=showcase` (sign-up source for G3, P2).
- **Voice:** impersonal; the band speaks to students («ты»).
- **Empty:** §7.33 row 16. **Indexing:** `noindex` (docs/03).
- **Desktop:** landing style: `PublicTopBar` 80; a violet hero band (`text-display-xl` white + art 420 on the right); a 3-column grid `max-w-landing`; a closing violet band (`text-display-xl` + white button).

| RU | KK | EN |
|---|---|---|
| Витрина школы | Мектеп көрмесі ⚑ | School showcase |
| Проверенные учителями проекты, ресерчи и школьные акции. | Мұғалімдер тексерген жобалар, зерттеулер және мектеп акциялары. | Teacher-verified projects, research and school actions. |
| Все · Проекты · Ресерчи · Волонтёрство · Хакатоны · Поиск по теме | Барлығы · Жобалар · Зерттеулер · Волонтерлік · Хакатондар · Тақырып бойынша іздеу | All · Projects · Research · Volunteering · Hackathons · Search by topic |
| Хочешь так же? · Зарегистрироваться | Сен де осылай істегің келе ме? ⚑ · Тіркелу | Want to do the same? · Sign up |

### §7.33 Empty, error, offline and no-access states
`EmptyState` (lists) and `StatusScreen` (system states). Art sits on the violet 148 tile at 96. The call to action is the screen's only ink button; «—» means none.

| # | Where | Art | Title (RU) | Body (RU) | Action (RU) |
|---|---|---|---|---|---|
| 1 | Volunteer feed | `megaphone` | Пока нет акций. | Учителя скоро добавят новые. Можно предложить свою. | Предложить акцию |
| 2 | Volunteer «Мои» | `sneaker` | Записей пока нет. | Одно касание — и ты в списке. | Смотреть акции |
| 3 | Any filtered list (section) | `search-speech` | Ничего не нашли. | Убери часть фильтров. | Сбросить фильтры (soft) |
| 4 | Projects «Мои» | `lightbulb` | Пока нет работ. | Опубликуй проект или ресерч — учитель проверит. | Новая работа |
| 5 | Projects «Команды» | `blocks` | Сейчас никто не ищет команду. | Начни свой проект и позови людей. | Открыть набор в команду |
| 6 | Projects «Хакатоны» | `trophy` | Хакатонов пока нет. | Напишем, когда объявят новый. | — |
| 7 | Certificates | `rosette` | Здесь появятся грамоты. | Их выдают автоматически, когда учитель подтвердит участие или защиту проекта. | Найти акцию |
| 8 | Notifications | `bell` | Пока тихо. | Здесь появятся записи, проверки и заявки. | — |
| 9 | Teacher inbox | `party` | Всё сделано. | Новые работы и заявки появятся здесь. | Создать акцию |
| 10 | Teacher «События» | `megaphone` | Вы ещё не создали акций. | Акция появится в ленте учеников сразу после публикации. | Создать акцию |
| 11 | Teacher reviews «Ждут» | `party` | Всё проверено. | Новые работы появятся здесь. | — |
| 12 | Attendance, no signups | `clipboard` | Пока никто не записался. | Поделитесь ссылкой с классом. | Скопировать ссылку |
| 13 | Committee search, nobody opted in | `compass` | Пока нет открытых профилей. | Видны только ученики, которые открыли профиль для комиссий. | — |
| 14 | Committee search, filters | `compass` | Никого не нашли. | Измените фильтры. | Сбросить фильтры (soft) |
| 15 | Shortlist | `target` | Шортлист пуст. | Отмечайте учеников звёздочкой в поиске. | Найти учеников |
| 16 | Showcase | `book` | Скоро здесь появятся работы. | Работы появляются после проверки учителем. | — |
| 17 | Offline: in-app `StatusScreen kind="offline"`; the same copy on the static `/offline` page (below) | `cloud` | Нет сети. | Страница обновится, когда сеть вернётся. | Повторить (soft) |
| 18 | Error (500) | `lifering` | Что-то пошло не так. | Мы уже знаем об этом. Повторите попытку через минуту. | Повторить |
| 19 | Not found (404) | `compass` | Страница не найдена. | Возможно, ссылка устарела. | На главную |
| 20 | No access (403) | `lock` | Здесь нужен другой доступ. | the reason: «Доступ откроется после подтверждения школой.» · «Статус координатора закончился.» · «Ученик скрыл профиль для комиссий.» | На главную |

| # | KK (title · body · action) | EN (title · body · action) |
|---|---|---|
| 1 | Әзірге акция жоқ. · Мұғалімдер жақында жаңасын қосады. Өзіңнің акцияңды ұсынуға болады. · Акция ұсыну | No actions yet. · Teachers will add new ones soon. You can propose your own. · Propose an action |
| 2 | Әзірге жазылу жоқ. · Бір рет басасың — тізімдесің. · Акцияларды көру | No signups yet. · One tap and you're in. · See actions |
| 3 | Ештеңе табылмады. · Сүзгілердің бір бөлігін алып таста. · Сүзгілерді тазарту | Nothing found. · Remove some filters. · Reset filters |
| 4 | Әзірге жұмыс жоқ. · Жоба не зерттеу жарияла — мұғалім тексереді. · Жаңа жұмыс | No works yet. · Publish a project or research — a teacher reviews it. · New work |
| 5 | Қазір ешкім команда іздеп жатқан жоқ. · Өз жобаңды баста да, адам шақыр. · Командаға адам іздеу ⚑ | Nobody is looking for teammates right now. · Start your own project and invite people. · Find teammates |
| 6 | Әзірге хакатон жоқ. · Жаңасы жарияланғанда жазамыз. · — | No hackathons yet. · We'll tell you when one is announced. · — |
| 7 | Мадақтамалар осында шығады. ⚑ · Мұғалім қатысуды не жоба қорғауды растағанда, олар автоматты түрде беріледі. · Акция табу | Your certificates will show up here. · They're issued automatically when a teacher confirms your participation or project defence. · Find an action |
| 8 | Әзірге тыныш. · Жазылулар, тексерулер мен өтінімдер осында шығады. · — | All quiet. · Signups, reviews and applications show up here. · — |
| 9 | Бәрі орындалды. · Жаңа жұмыстар мен өтінімдер осында шығады. · Акция құру | All done. · New works and requests show up here. · Create an action |
| 10 | Сіз әлі акция құрған жоқсыз. · Акция жарияланған соң бірден оқушылар лентасына шығады. · Акция құру | You haven't created any actions yet. · An action appears in students' feeds as soon as you publish it. · Create an action |
| 11 | Бәрі тексерілді. · Жаңа жұмыстар осында шығады. · — | All caught up. · New works show up here. · — |
| 12 | Әзірге ешкім жазылған жоқ. · Сілтемені сыныппен бөлісіңіз. · Сілтемені көшіру | Nobody has signed up yet. · Share the link with the class. · Copy link |
| 13 | Әзірге ашық профиль жоқ. · Тек профилін комиссияларға ашқан оқушылар көрінеді. · — | No open profiles yet. · You only see students who opened their profile to committees. · — |
| 14 | Ешкім табылмады. · Сүзгілерді өзгертіңіз. · Сүзгілерді тазарту | Nobody found. · Change the filters. · Reset filters |
| 15 | Іріктелгендер тізімі бос. ⚑ · Іздеуде оқушыларды жұлдызшамен белгілеңіз. · Оқушыларды табу | Your shortlist is empty. · Star students in search. · Find students |
| 16 | Жақында мұнда жұмыстар пайда болады. · Жұмыстар мұғалім тексергеннен кейін шығады. · — | Works will appear here soon. · Works appear after a teacher reviews them. · — |
| 17 | Желі жоқ. · Желі қайта қосылғанда бет жаңарады. · Қайталау | You're offline. · The page will refresh when you're back online. · Try again |
| 18 | Бірдеңе дұрыс болмады. · Біз бұл туралы білеміз. Бір минуттан кейін қайталаңыз. · Қайталау | Something went wrong. · We already know about it. Try again in a minute. · Try again |
| 19 | Бет табылмады. · Мүмкін, сілтеменің мерзімі өткен. · Басты бетке | Page not found. · The link may be out of date. · Go to home |
| 20 | Мұнда басқа рұқсат керек. · Мектеп растағаннан кейін рұқсат ашылады. · Үйлестіруші мәртебесінің мерзімі бітті. · Оқушы профилін комиссиялардан жасырды. · Басты бетке | You need different access for this. · Access opens once your school confirms you. · Your coordinator status has ended. · This student hid their profile from committees. · Go to home |

The offline page `/offline` (the service-worker fallback for a failed navigation) is the static `public/offline.html`: inline CSS, one inline script, no React (docs/03 R14, §11.4), because the JS chunks may not be in the cache:
```text
┌────────────────────────────────────────┐
│ ≡Qadam                                 │
│              ┌──────────┐              │
│              │░{cloud}░░│              │
│              │░░ 96 ░░░░│              │
│              └──────────┘              │
│               Нет сети.                │
│   Страница обновится, когда сеть       │
│   вернётся.                            │
│ Сохранено на телефоне                  │
│ [ Показать мой QR                    ] │
│ [ Показать купон                     ] │
│                                        │
│ [            Повторить               ] │
└────────────────────────────────────────┘
```
- **Same copy and layout as `StatusScreen kind="offline"`, rebuilt in plain HTML:** a violet 148 tile drawn with CSS (`background: #5B52FF url(/brand/qadam-reps-tile.svg)`) holding `<img src="/art/cloud.webp" alt="">` at 96 (both precached, §3.1), the title, the body and soft pills, styled with the §2.14 hex values and a system font stack (a static file cannot reference the build-generated `next/font` files). No `QRCard`, `CouponCard`, `Button` or other component renders here.
- **Language:** the RU, KK and EN strings are inlined; the script picks `ru`, `kk` or `en` from the `NEXT_LOCALE` cookie when it is readable, else from `navigator.language`, else `ru`.
- **Saved cards:** the script reads `qadam:qr:v1` and `qadam:coupon:v1:<slug>` from `localStorage` (docs/03 §11.4). A soft button appears only when its key exists (research ruling); a tap expands a white card in place with the stored QR SVG (injected only when the string starts with `<svg`), the coupon's backup code and the holder line; every other value is set with `textContent`. Nothing authenticated comes from the service-worker cache.
- «Повторить» reloads the page.

| RU | KK | EN |
|---|---|---|
| Сохранено на телефоне · Показать мой QR · Показать купон | Телефонда сақталған · Менің QR-кодымды көрсету · Купонды көрсету | Saved on this phone · Show my QR · Show my coupon |

- Rules for all empty states: the title is a plain fact ending with a period; the body says what makes content appear; no gendered past tense; the action is the only ink button.

### §7.34 Screens without wireframes
| Route | Spec |
|---|---|
| `/search` (focused) [F5.1] | `SearchField size="lg"` autofocused + ghost «Отмена»; section chips Всё · Волонтёрство · Работы · Хакатоны · Команды (+ «Люди» for verified staff, committee and admin; staff results also list teachers); recent searches stored on the device with «Очистить»; grouped results as `ListRow`s with art 28 by type; empty «Ничего не нашли. Попробуй другое слово.» |
| `/hackathons` | the «Хакатоны» segment of `/projects` (§7.9) |
| `/teacher/initiatives` | segments «Волонтёрство · Хакатоны»; sections «Мои акции» (`StatusPill`, «28 / 30»), «Ждут одобрения» (student proposals: approve `Sheet` with the toggle «Дать организатору статус координатора»; reject `Sheet` with reason chips «Нужен взрослый на месте» · «Небезопасное место» · «Мало деталей» · «Пересекается с уроками»), «Прошедшие»; inline ink `md` «Создать акцию» |
| `/teacher/hackathons` | list + a builder in the §7.19 form pattern (title, card line, description with the rules, deadlines, team size min–max, optional max teams, partner, visibility; rules PDF and grade limits are Stage 2); rows open `/hackathons/[id]`, whose organiser panel (§7.13; docs/03 §5.13) holds teams, final materials and results whose ink button moves the status one step forward at a time, each behind a `ConfirmSheet` (forward only, docs/01 §7.8, US-HACK-04): «Открыть регистрацию» (→ `registration_open`) → «Начать» (→ `in_progress`; the sheet lists teams below the minimum size) → «Подвести итоги» (→ `judging`; all three via `set_hackathon_status`) → «Завершить и выдать грамоты» (places 1–3, then `finish_hackathon`, which requires `judging`; docs/03 Δ7, P7) |
| `/teacher/school` (school_admin) [ROLE3, ROLE5, N9, F5.3] | five views in `?view=` (`teachers`, `students`, `coordinators`, `reports`, `stats`; docs/01 §4.2) as a scrolling single-select `ChipGroup` «Учителя · Ученики · Координаторы · Жалобы · Статистика» (five exceed `SegmentedControl`'s four); without `?view` the first view with waiting items opens (Ученики, then Учителя, then Жалобы); N-32 and N-33 link to `?view=students`. A list on mobile, `MasterDetail` on desktop. **Учителя:** pending teachers with «Подтвердить» / «Отклонить» (reason), verified ones with «Отозвать доступ» (`set_teacher_status`). **Ученики:** below. **Координаторы:** the grant `Sheet` (student `SelectField`, scope `OptionRow`s школа · акция · кампания, «До» `DateTimeField`; `grant_coordinator`), «Отозвать» (`revoke_coordinator`). **Жалобы:** the report queue with «Скрыть» / «Оставить». **Статистика:** `StatTile`s (participants, works, hours) [F5.3]; no download button, because statistics exports are Stage 2 (docs/03 §16.1). A row «Кампании» → `/admin/campaigns` (own school; run, not configure; docs/04 §4.10) |
| `/admin`, `/admin/schools`, `/admin/partners`, `/admin/invites`, `/admin/campaigns` | `BentoGrid` and `DataTable`s; create and edit forms in `Dialog`s; invite codes shown with `tracking-code` and a copy button |
| `/privacy`, `/terms` | `PublicShell`, `max-w-reading`, headings `text-heading`; the privacy page includes the "Кто что видит" table (guest · school · committee) [N6] |
| `/auth/callback`, `/auth/confirm` | §7.2 |

**`/teacher/school` «Ученики»** [N9] (docs/01 J-02 step 6, US-ADM-03, US-ADM-04; docs/03 §5.9):
1. «Ждут подтверждения · {n}»: students of the school with unconfirmed membership, oldest first. Row: `Avatar` 40 · legal name «Серикова Аружан» (`text-body`) over `text-small text-muted` «Аружан С. · 9 класс · 12 дек» (display name, grade, sign-up date) · soft `sm` «Подтвердить» (`verify_student_membership(p_user_id, true)`; toast «Ученик подтверждён.») · ghost «Не наш ученик» (`ConfirmSheet` «Не наш ученик?» / «Ученик увидит это и сможет ввести код школы.»; `verify_student_membership(p_user_id, false)`, docs/03 Δ2 item 7: the row leaves the queue; toast «Готово.»).
2. «Просят отметить согласие · {n}»: students who sent a consent request (`consent_requested_at`, N-33) and have no consent on file; a row opens the consent sheet.
3. «Все ученики»: a `SearchField` (name) over rows; a row opens the student `Sheet`: how membership was confirmed («По коду школы» · «Через кампанию» · «По почте школы» · «Подтвердил учитель») with soft «Отозвать подтверждение» (`ConfirmSheet` «Отозвать подтверждение?» / «Подтверждение и статус координатора закончатся.»; `verify_student_membership(p_user_id, false)`), the consent block («Отметить согласие» or the recorded method and date), and the live coordinator grants.
4. «Код школы» card (lilac, art `key` 40): soft «Новый код школы» → `ConfirmSheet` «Показать новый код? Старый перестанет работать, подтверждённые ученики останутся.» → the six characters shown once in `text-heading tracking-code` with a copy `IconButton` (`rotate_school_join_code`).

**Guardian-consent sheet** (E, art `scales` 64; school staff only, docs/01 §8.6): title «Согласие родителей»; `Checkbox` «Согласие родителей получено»; method `OptionRow`s «Бумажная форма школы» (`school_form`) / «Ученику уже 18» (`adult_self`); `TextField`s «Имя родителя (необязательно)» and «Контакт родителя (необязательно)»; ink «Сохранить» → `record_guardian_consent(p_user_id, true, p_method, p_guardian_name, p_guardian_contact)`. The student gets N-25 and turns committee visibility on themselves; consent never turns it on. With consent on file the sheet shows method, date and the recording staff member, plus ghost «Отозвать согласие» → `ConfirmSheet` «Отозвать согласие?» / «Показ для комиссий выключится, ученик пропадёт из шортлистов.» → `record_guardian_consent(p_user_id, false)`. Guardian name and contact appear only in this sheet (docs/01 §8.3).

| RU | KK | EN |
|---|---|---|
| Открыть регистрацию · Начать · Подвести итоги · Завершить и выдать грамоты | Тіркеуді ашу · Бастау · Қорытындылауға көшу ⚑ · Аяқтап, мадақтама беру | Open registration · Start · Start judging · Finish and issue certificates |
| Учителя · Ученики · Координаторы · Жалобы · Статистика · Кампании | Мұғалімдер · Оқушылар · Үйлестірушілер · Шағымдар · Статистика · Науқандар | Teachers · Students · Coordinators · Reports · Statistics · Campaigns |
| Ждут подтверждения · Просят отметить согласие · Все ученики | Растауды күтуде · Келісімді белгілеуді сұрайды ⚑ · Барлық оқушылар | Waiting for confirmation · Asking to record consent · All students |
| Подтвердить · Не наш ученик · Ученик подтверждён. | Растау · Біздің оқушы емес · Оқушы расталды. | Confirm · Not our student · Student confirmed. |
| Не наш ученик? · Ученик увидит это и сможет ввести код школы. | Біздің оқушы емес пе? · Оқушы мұны көреді және мектеп кодын енгізе алады. ⚑ | Not our student? · The student will see this and can still enter the school code. |
| По коду школы · Через кампанию · По почте школы · Подтвердил учитель | Мектеп коды арқылы · Науқан арқылы · Мектеп поштасы арқылы · Мұғалім растады | By school code · Through the campaign · By school email · Confirmed by a teacher |
| Отозвать подтверждение? · Подтверждение и статус координатора закончатся. | Растауды қайтарып алу керек пе? · Растау мен үйлестіруші мәртебесі тоқтайды. | Revoke confirmation? · Membership and coordinator status end. |
| Код школы · Новый код школы · Показать новый код? Старый перестанет работать, подтверждённые ученики останутся. | Мектеп коды · Жаңа мектеп коды · Жаңа кодты көрсету керек пе? Ескі код жұмыс істемейді, расталған оқушылар қалады. | School code · New school code · Show a new code? The old one stops working; confirmed students stay. |
| Согласие родителей · Согласие родителей получено · Бумажная форма школы · Ученику уже 18 | Ата-ана келісімі · Ата-ана келісімі алынды · Мектептің қағаз формасы · Оқушыға 18 жас толған | Parental consent · Parental consent received · School paper form · The student is 18 or older |
| Имя родителя (необязательно) · Контакт родителя (необязательно) · Сохранить | Ата-ананың аты (міндетті емес) · Ата-ананың байланысы (міндетті емес) · Сақтау | Parent's name (optional) · Parent's contact (optional) · Save |
| Отметить согласие · Отозвать согласие? · Показ для комиссий выключится, ученик пропадёт из шортлистов. | Келісімді белгілеу · Келісімді қайтарып алу керек пе? · Комиссияларға көрсету өшіріледі, оқушы іріктелгендер тізімдерінен шығады. ⚑ | Record consent · Withdraw consent? · Committee visibility turns off and the student leaves every shortlist. |

---

## §8 Content style

### §8.1 Voice
1. **Fammy's voice: short, plain, warm, honest.** One idea per sentence. Sentence case. Buttons start with a verb («Записаться», «Скачать PDF»), never «ОК» or «Да».
2. **No exclamation marks** except in celebrations («Твоя первая грамота!», «Приятного аппетита!»).
3. **Honest footnotes** say what happens to data and what does not («Почту и телефон не видят гости и поисковики.», «Только проверенные данные, без контактов.»).
4. **Motivation without pressure** (minors, research ruling): progress is personal and counts only verified outcomes; pending things are labelled as pending; no streaks, rankings, likes or view counts; no loss framing, countdowns or red timers («Осталось 3 места» is a plain fact, never «Успей!»); feeds end with «Это всё.»; each milestone is celebrated once.
5. **Failures without blame:** say what happened and what to do next; nothing is red except scan rejections and field errors.

### §8.2 Address and gender
| Audience | RU | KK | Where |
|---|---|---|---|
| students | «ты» | «сен» | student screens, the launch flow, teacher comments to students |
| teachers, committee, admin | «вы» | «сіз» | their screens, auth screens, system errors |
| shared screens | impersonal | impersonal | portal, showcase, verify, `/coupon/[token]` |

- Russian copy never uses gendered past tense or participles about the user: write «Ты в списке», «Отмечено», «Уже выдано тобой», «Войди в аккаунт, в котором уже есть купон», never «записан(а)», «отмечена», «получал(а)». Kazakh has no grammatical gender; English is neutral.

### §8.3 RU-first workflow
1. Add every key to `messages/ru.json` first, then `messages/en.json` and `messages/kk.json`; list new Kazakh strings in `messages/kk.review.md` (AGENTS.md). ⚑ in this file marks the Kazakh drafts least certain.
2. Never concatenate strings; pass values as ICU arguments.
3. Avoid suffixes and ordinals on numbers: Kazakh suffixes follow vowel harmony and Russian ordinals follow gender, which ICU cannot pick from a digit. Use "label: value" forms («Место в очереди: 3», «Купондар ашылатын уақыт: {time}», «Өтелді: {n}»).
4. Wireframes and tables in §7 show one plural form; the messages use full ICU plurals (§8.4).
5. P1 adds a pseudo-locale check (+30 % length) and `pnpm i18n:check` (missing or unused keys, AGENTS.md). Snapshots at 320, 390, 768 and 1440 catch Kazakh overflow in tabs, buttons and pills.
6. Any element whose language differs from the page gets a `lang` attribute (language names in the switcher; user content once the data model stores its language).
7. Terms from the spec stay: «Проекты и ресерчи», «ресерч» (KK «зерттеу», EN "research"), «грамота», «Подать заявку в команду», «На проверке», «Проверено», «Нужна доработка», «Купон действителен — выдать позицию», «Уже использован».

### §8.4 Numbers, dates and times
1. **Format on the server** (Server Components or the next-intl server formatter) with `timeZone: 'Asia/Almaty'` (UTC+5). The stack research found embedded Chromium formatting `kk` in English; client components show server-formatted strings or check support first (stack research §3.1).
2. **English uses British order:** the shared formatting helper maps `en` → `en-GB`. Times are always 24-hour (`hourCycle: 'h23'`).
3. **Use the Intl output unchanged.** Never hand-build Kazakh dates. When a formatted date starts a line (overlines, card headers), upper-case its first character only. Reference output (Node 24.16, ICU 78.3, CLDR 48; 14 Dec 2026, 10:00 Almaty):

| Use | Intl options | RU | KK | EN (en-GB) |
|---|---|---|---|---|
| card date and time | weekday short, day, month short, 2-digit time | пн, 14 дек., 10:00 | 14 жел., дс, 10:00 | Mon 14 Dec, 10:00 |
| overline (Home) | weekday long, day, month long | понедельник, 14 декабря | 14 желтоқсан, дүйсенбі | Monday 14 December |
| date | day, month long | 14 декабря | 14 желтоқсан | 14 December |
| date with year (certificates, verify) | day, month long, year | 14 декабря 2026 г. | 2026 ж. 14 желтоқсан | 14 December 2026 |
| short date (rows, meta) | day, month short | 14 дек. | 14 жел. | 14 Dec |
| time | 2-digit, h23 | 10:00 | 10:00 | 10:00 |
| weekday under a week-strip peg | weekday short | пн | дс | Mon |
| relative (notifications) | `RelativeTimeFormat`, numeric auto | 2 часа назад · вчера | 2 сағат бұрын · кеше | 2 hours ago · yesterday |

4. **Numbers:** RU and KK group with a narrow space and use a decimal comma («1 240», «2,4 МБ»); EN uses «1,240», «2.4 MB». Percent: RU «48 %», KK and EN «48%» (Intl output).
5. **Units:** hours «3 ч» / «3 сағ» / "3 h" in tags and stats, the full word in sentences via ICU; file sizes «2,4 МБ» / «2,4 МБ» / "2.4 MB". Ranges use an en dash: «7–11 классы», «20–21 дек.».
6. **Plurals** (ICU; categories verified): RU `one / few / many / other`, KK `one / other`, EN `one / other`. Example: `{n, plural, one {# час} few {# часа} many {# часов} other {# часа}}` · `{n, plural, one {# сағат} other {# сағат}}` · `{n, plural, one {# hour} other {# hours}}`.
7. **Grades:** RU «9 класс»; KK «9-сынып»; EN "Grade 9". There are no class letters anywhere: Qadam never collects or shows them (docs/03 R19); holder lines read first name + grade, «Айгерим · 9 класс» (docs/04 §4.0).
8. **Codes:** certificate `QDM-XXXX-XXXX`, coupon and invite `XXXX-XXXX`: `tabular-nums tracking-code`, `whitespace-nowrap`, never split across lines.

### §8.5 Names and privacy in copy [N5, N6, N9]
- Students appear as «Имя Ф.» (`display_name`) everywhere others can see them. The legal full name appears only to teachers of the school, to committees the student opted in to, and on certificates.
- A work shows the label resolved from `author_display`: the display name, the pseudonym, or «Автор скрыт» / «Автор жасырын» / "Author hidden". Grades 5–8 always show a pseudonym on public surfaces.
- Teachers appear by the name they chose in onboarding; cards shorten it to «Г. Сериковна» where space is tight.
- Emails are masked: first letter + «•••» + domain («a•••@gmail.com»). Phone numbers, birth dates and exact identifiers never appear to anyone but the owner [N6].
- Guests never see people: the showcase lists works and actions only.

### §8.6 Status names (canonical enums → UI)
`StatusPill` reads this table. Tones: §2.3. Glyphs: §5.1.3.

| Enum · value | RU | KK | EN | Tone | Glyph |
|---|---|---|---|---|---|
| `work_status` · `draft` | Черновик | Нобай ⚑ | Draft | neutral | — |
| `work_status` · `submitted` | На проверке | Тексеруде | In review | info | `hourglass` |
| `work_status` · `needs_revision` | Нужна доработка | Пысықтау керек | Needs changes | warning | `pencil` |
| `work_status` · `reviewed` | Проверено | Тексерілді | Reviewed | success | `check` |
| `signup_status` · `registered` | В списке | Тізімде | Signed up | info | `check` |
| `signup_status` · `waitlisted` | Лист ожидания | Күту тізімі | Waitlist | warning | `clock` |
| `signup_status` · `cancelled` | Запись отменена | Жазылу тоқтатылды ⚑ | Cancelled | neutral | — |
| `signup_status` · `attended` (not yet confirmed) | Ждёт подтверждения | Растауды күтуде | Awaiting confirmation | warning | `hourglass` |
| `signup_status` · `attended` + confirmed by the curator | Участие подтверждено | Қатысу расталды | Participation confirmed | success | `check` |
| `signup_status` · `no_show` | Не отмечено | Белгіленбеген | Not marked | neutral | — |
| `application_status` · `pending` | Заявка отправлена | Өтінім жіберілді | Applied | info | `send` |
| `application_status` · `accepted` | Ты в команде | Сен командадасың | You're in | success | `check` |
| `application_status` · `declined` | Не в этот раз | Бұл жолы емес ⚑ | Not this time | neutral | — |
| `application_status` · `withdrawn` | Заявка отозвана | Өтінім қайтарылды | Withdrawn | neutral | — |
| `initiative_status` · `draft` | Черновик | Нобай ⚑ | Draft | neutral | — |
| `initiative_status` · `pending_approval` | Ждёт одобрения учителя | Мұғалімнің мақұлдауын күтуде | Waiting for a teacher's approval | warning | `clock` |
| `initiative_status` · `published` | Открыта запись | Жазылу ашық | Open | info | — |
| `initiative_status` · `cancelled` | Отменена | Тоқтатылды ⚑ | Cancelled | danger | `x-circle` |
| `initiative_status` · `completed` | Акция прошла | Акция өтті | This action is over | neutral | `check` |
| `hackathon_status` · `announced` | Скоро | Жақында | Coming soon | neutral | — |
| `hackathon_status` · `registration_open` | Регистрация открыта | Тіркелу ашық | Registration open | success | — |
| `hackathon_status` · `in_progress` | Идёт | Өтіп жатыр | Live | info | `clock` |
| `hackathon_status` · `judging` | Итоги готовятся | Қорытынды шығарылуда ⚑ | Judging | warning | `hourglass` |
| `hackathon_status` · `finished` | Завершён | Аяқталды | Finished | neutral | `check` |
| `coupon_status` · `active` | Активен | Белсенді | Active | success | — |
| `coupon_status` · `redeemed` | Погашен | Өтелді | Redeemed | neutral | `check` |
| `coupon_status` · `void` | Аннулирован | Жойылды ⚑ | Void | danger | `x-circle` |
| `certificate_status` · `issued` | Действителен | Жарамды | Valid | success | `check` |
| `certificate_status` · `revoked` | Отозван | Кері қайтарылды ⚑ | Revoked | danger | `x-circle` |
| `teacher_status` · `pending` | Ждёт подтверждения | Растауды күтуде | Pending | warning | `hourglass` |
| `teacher_status` · `verified` | Подтверждён | Расталды | Verified | success | `check` |
| `teacher_status` · `rejected` | Отклонён | Қабылданбады | Rejected | danger | `x-circle` |
| `teacher_status` · `revoked` | Доступ отозван | Рұқсат қайтарылды ⚑ | Access revoked | danger | `x-circle` |
| `campaign_status` · `draft` / `live` / `closed` | Черновик / Запущена / Остановлена | Жоба / Іске қосылды / Тоқтатылды | Draft / Running / Stopped | neutral / success / neutral | — |
| `campaign_mode` · `test` / `live` | Тестовый режим / Боевой режим | Тест режимі / Нақты режим | Test mode / Live mode | warning / success | — |

`scan_result` values are full-screen results, not pills: §5.7.10 and §7.27.

### §8.7 Microcopy patterns
| Pattern | Rule | Example (RU · KK · EN) |
|---|---|---|
| Primary button | a verb and its object | Отправить на проверку · Тексеруге жіберу · Send for review |
| Screen title | a noun or a question, no period | Где ты учишься? · Қай мектепте оқисың? · Where do you study? |
| Empty state title | a plain fact with a period | Пока нет работ. · Әзірге жұмыс жоқ. · No works yet. |
| Empty state body | what makes content appear | Опубликуй проект или ресерч — учитель проверит. |
| Field error | what is wrong and how to fix it | Введите почту в формате name@example.com · Поштаны name@example.com форматында енгізіңіз · Enter an email like name@example.com |
| File error | the limit and the alternative | Файл больше 20 МБ. Сожми его или добавь ссылкой. · Файл 20 МБ-тан үлкен. Оны сығып, не сілтеме ретінде қос. · The file is over 20 MB. Compress it or add it as a link. |
| Confirmation | a question, the consequence, an explicit verb | Отменить запись? · Место отдадим следующему в очереди. · Отменить запись |
| Irreversible | say it | Это нельзя отменить. · Мұны қайтару мүмкін емес. · This can't be undone. |
| Toast | past tense, ≤ 6 words, optional undo | Сохранено · Сақталды · Saved |
| Footnote | what happens to data | Почту и телефон не видят гости и поисковики. |
| Auth error | never say which part was wrong | Неверная почта или пароль. · Пошта немесе құпиясөз қате. · Wrong email or password. |

### §8.8 Glossary
| Concept | RU | KK | EN |
|---|---|---|---|
| initiative (volunteer action) | акция | акция | action |
| volunteering | волонтёрство | волонтерлік | volunteering |
| work (project or research) | работа | жұмыс | work |
| project · research | проект · ресерч | жоба · зерттеу | project · research |
| certificate (lists, profile) | грамота | мадақтама ⚑ | certificate |
| certificate (verify page, PDF title) | сертификат | сертификат | certificate |
| volunteer hours | часы волонтёрства | волонтерлік сағаттар | volunteer hours |
| curator (teacher who confirms) | куратор | жетекші ⚑ | curator |
| volunteer-coordinator | координатор | үйлестіруші | coordinator |
| deputy principal | завуч | оқу ісінің меңгерушісі ⚑ | deputy principal |
| admissions committee | приёмная комиссия | қабылдау комиссиясы | admissions committee |
| shortlist | шортлист | іріктелгендер ⚑ | shortlist |
| showcase | витрина | көрме ⚑ | showcase |
| waitlist | лист ожидания | күту тізімі | waitlist |
| application (to a team) | заявка | өтінім | application |
| pseudonym | псевдоним | бүркеншік ат | pseudonym |
| buffet coupon | купон в буфет | буфетке купон | buffet coupon |
| redeem | погасить | өтеу | redeem |

### §8.9 The `ui` namespace (built-in component microcopy)
| Key | RU | KK | EN |
|---|---|---|---|
| `ui.back` · `ui.close` | Назад · Закрыть | Артқа · Жабу | Back · Close |
| `ui.loading` | Загрузка… | Жүктелуде… | Loading… |
| `ui.retry` · `ui.cancel` | Повторить · Отмена | Қайталау · Болдырмау | Try again · Cancel |
| `ui.more` · `ui.all` · `ui.showMore` · `ui.end` | Ещё · Все · Показать ещё · Это всё. | Тағы · Барлығы · Тағы көрсету · Барлығы осы. | More · All · Show more · That's all. |
| `ui.showPassword` · `ui.hidePassword` | Показать пароль · Скрыть пароль | Құпиясөзді көрсету · Құпиясөзді жасыру | Show password · Hide password |
| `ui.clear` · `ui.removeFilter` | Очистить · Убрать фильтр «{name}» | Тазарту · «{name}» сүзгісін алып тастау | Clear · Remove filter “{name}” |
| `ui.optional` | (необязательно) | (міндетті емес) | (optional) |
| `ui.newTab` | (откроется в новой вкладке) | (жаңа бетте ашылады) | (opens in a new tab) |
| `ui.newPrefix` | Новое: | Жаңа: | New: |
| `ui.skipLink` | Перейти к содержимому | Мазмұнға өту | Skip to content |
| `ui.mainMenu` | Основное меню | Негізгі мәзір | Main menu |
| `ui.language` | Язык интерфейса: {language} | Интерфейс тілі: {language} | Interface language: {language} |
| `ui.decrease` · `ui.increase` | Уменьшить · Увеличить | Азайту · Көбейту | Decrease · Increase |
| `ui.dismiss` | Скрыть | Жасыру | Dismiss |
| `ui.saved` · `ui.copied` | Сохранено · Ссылка скопирована | Сақталды · Сілтеме көшірілді | Saved · Link copied |
| `ui.offline` | Нет сети | Желі жоқ | You're offline |
| `ui.loadFailed` | Не получилось загрузить. | Жүктеу мүмкін болмады. | Couldn't load this. |
| `ui.offlineAction` | Нет сети — попробуй, когда связь вернётся. | Желі жоқ — байланыс қалпына келгенде қайталап көр. | You're offline — try again when you're back online. |
| `ui.step` | Шаг {n} из {total} | {total} қадамның {n}-і ⚑ | Step {n} of {total} |
| `ui.notificationsNew` | Уведомления, есть новые | Хабарламалар, жаңалары бар | Notifications, new items |
| `ui.search` | Поиск | Іздеу | Search |
| `ui.fieldsToCheck` | Проверь поля: {n} | Өрістерді тексер: {n} | Check {n} fields |

---

## §9 Accessibility checklist
Target: **WCAG 2.2 AA** on every route, for every role, in RU, KK and EN. P1 builds the kit to this list; P7 runs the full audit.

**Perceivable**
- [ ] Every text and background pair is on the allowed list (§2.4); `gray` and `faint` are never text that matters.
- [ ] Colour is never the only cue: pills carry a word and a glyph, scan results differ by glyph, headline and vibration, errors carry an icon and text.
- [ ] Decorative 3D art has `alt=""`; QR codes have alt text, coupon and certificate QRs a visible human-readable code, the participant QR the holder's name and grade; partner seals and certificate previews have alt text (§4.10).
- [ ] `<html lang>` is `ru`, `kk` or `en` (never `kz`); mixed-language elements carry their own `lang`.
- [ ] Text resizes to 200 % without loss (rem units, `min-height`); layouts reflow at 320 px wide.
- [ ] Field boundaries: labels always visible; `contrast-more:` adds borders (§2.4); off toggles and radio rings have the 1.5 px `gray` border.

**Operable**
- [ ] Everything works with a keyboard; focus is always visible (§2.12) and never hidden under sticky bars (`scroll-padding`, WCAG 2.4.11).
- [ ] `SkipLink` is the first focusable element; landmarks: `header`, `nav`, `main`, `footer` (public pages); one `h1` per screen, sections as `h2`.
- [ ] Sheets and dialogs trap focus, close on Esc and return focus to the trigger (native `<dialog>`).
- [ ] Targets are ≥ 44 × 44 with ≥ 8 px between neighbours (WCAG 2.5.8 asks 24).
- [ ] Every drag has a button alternative (`FileDrop` has «Выбрать файлы»; nothing is drag-only, WCAG 2.5.7).
- [ ] Timing: scan auto-return can be switched off («Автопереход к камере», WCAG 2.2.1); toasts never hold the only way to do something; OTP resend has a visible countdown.
- [ ] `prefers-reduced-motion` makes motion instant (§2.9); nothing flashes more than 3 times a second.
- [ ] Zoom is never disabled (`viewport` has no `maximumScale` or `userScalable`).

**Understandable**
- [ ] Every field has a visible label above it; optional fields say «(необязательно)»; placeholders never replace labels.
- [ ] Validation runs on blur and on submit, never on each keystroke; input is never cleared; focus moves to the first invalid field; forms with more than four fields show `ErrorSummary` (`role="alert"`).
- [ ] Errors say what happened and how to fix it (§8.7); field errors use `aria-invalid` and `aria-describedby`.
- [ ] Submit buttons stay enabled and explain problems on submit.
- [ ] Inputs carry `autocomplete`, `inputmode` and `enterkeyhint`; they are 17 px so iOS does not zoom.
- [ ] Destructive and irreversible actions confirm with the consequence (`ConfirmSheet`); builders end with a review step (WCAG 3.3.4).
- [ ] Sign-in needs no cognitive test: Google, a pasteable 6-digit code, or a password manager (`autocomplete="current-password"`) (WCAG 3.3.8); data entered once is not asked again (prefill from Google, WCAG 3.3.7).
- [ ] Navigation is the same four places per role on every screen (WCAG 3.2.3).

**Robust**
- [ ] Native elements first (`button`, `a`, `input`, `dialog`, `table`); ARIA only where a native element cannot express the pattern (switch, tablist, progressbar).
- [ ] Status messages use live regions (WCAG 4.1.3): toasts and search counts polite, scan results and post-submit errors `role="alert"`, upload completion polite.

**Product-specific**
- [ ] The scanner always offers manual code entry; the camera explainer comes before the permission prompt; scan results are readable at arm's length (48 px headline).
- [ ] The presenter screen keeps the QR on screen through network errors and has no personal data.
- [ ] Every coupon and certificate-verify QR has its code printed next to it. The participant QR is exempt: its token has no typeable short form and `mark_attendance` accepts only the token or a user id (docs/03 §8.5, §17.1), so it carries the holder's display name and grade instead, and the attendance list is the manual fallback (§7.8, §7.20).

**P7 test plan**
- axe-core in Playwright on every route for every role (the axe package version is pinned in P7; it is not in the stack research), plus a keyboard-only pass.
- VoiceOver (iOS Safari) and TalkBack (Android Chrome) on: one-click join, my QR, the coupon, the scanner and results, the teacher review.
- 200 % zoom, reduced motion, `prefers-contrast: more`, and the Kazakh pseudo-locale overflow snapshots at 320, 390, 768 and 1440.

---

## §10 Do / Don't

| Do | Don't |
|---|---|
| Put the picture on violet, the words on white, and one ink pill as the action (§1.1) | put paragraphs, forms or lists on violet |
| Use exactly one ink button per screen; white on violet; soft or ghost for the rest (§1.2) | add a second black button, a red button, or an ink button inside a list row (except `EventCard`'s join) |
| Use `muted` for secondary text and `violet-press` for violet text on lilac (§2.4) | write text in `gray` or `faint`, or violet on lilac |
| Use only tokens from §2.13; check that a class actually applies | use Tailwind defaults (`text-sm`, `rounded-lg`, `shadow-md`, `bg-gray-100`, `sm:`) or hex values in components |
| Separate surfaces by fill or a 1 px `line` | add shadows to cards, rows or buttons |
| Use one 3D object per violet block, from `src/config/art.ts`, sized from the ladder (§4.4) | reference art files that do not exist, crop objects, add drop shadows, or put `unsafe` art on violet |
| Give decorative art `alt=""` and put the meaning in the words | describe the clay object in alt text |
| Use `Glyph` for controls and 3D art for meaning | put 3D art in buttons, chips or pills |
| Keep the pattern behind pictures and give small text a quiet zone (§3.5) | put small text on pattern marks, or the pattern on buttons, tabs, avatars or scan results |
| Make text on violet 100 % white and use size for hierarchy | use translucent white text |
| Use `min-height` and let Kazakh labels wrap | set fixed heights or truncate button and tab labels |
| Format dates and numbers on the server in `Asia/Almaty` (§8.4) | build dates by hand or trust client `kk` formatting |
| Show «Имя Ф.», pseudonyms and «Автор скрыт» as `author_display` resolves them (§8.5); write grades as «9 класс» | show full names, emails, phones or people on public surfaces, or collect or show class letters anywhere |
| Celebrate a milestone once and count only verified outcomes | add streaks, leaderboards, likes, countdowns or "don't miss out" copy |
| Show scan results instantly, full screen, with glyph + headline + vibration | animate scan results, or rely on colour alone |
| Keep the scanner online-only with a manual-entry fallback | queue scans offline or redeem on a GET |
| Render QR codes ink on white with a quiet zone; print the code under coupon and certificate QRs, and the holder's name and grade under the participant QR (§7.8) | colour QR modules violet, or show a coupon or certificate QR without its code |
| Confirm destructive actions with an ink button and an honest consequence | use red buttons or vague «Вы уверены?» dialogs |
| Write «ты» to students and «вы» to adults; avoid gendered past tense (§8.2) | mix the two on one screen or write «записан(а)» |
| Hide the tab bar in focused flows and ask before discarding input | trap users in a flow without back or close |
| Use the rail from 768 px and `SplitLayout` from 1200 px | stretch the mobile column across a desktop screen |
| Keep the iOS status bar light and start violet below it (§6.12) | change the theme colour at runtime |
| Copy brand files from `brand/` and draw the mark from its geometry (§3) | redraw, recolour, rotate or stretch the logo |
| Respect `prefers-reduced-motion` everywhere | add page transitions or loops beyond spinners and the coupon dot |

