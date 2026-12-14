# Qadam · brand kit

> **Qadam** (Kazakh «Қадам», "step"). Every volunteer shift, project and research paper is a step, and every step lands in a verified portfolio.
> RU «Каждый шаг — в портфолио» · KK «Әр қадамың — портфолиоңда» · EN "Every step counts."

`preview.png` shows the whole kit at a glance. `preview.html` is the live version: open it in a browser.

The name is a **working name**. Before printing anything, check the trademark and domain (qadam.kz is probably taken; qadam.school, qadam.app or getqadam.kz are worth checking). Alternatives that fit the same system: **Birge** («Бірге», together), **Jasa** («Жаса», make/do), **Ortaq** («Ортақ», shared). In code the name lives in one file (`src/config/brand.ts`), so a rename is a one-line change plus new wordmark files.

---

## 1. The mark: "Steps"

The mark is built from the Fammy mark's parts: the same fully rounded bars, the same bar weight, and the same single violet bar. Fammy stacks its bars like lines of speech. Qadam lifts them into stairs, and the violet bar is the next step.

| Property | Value (mark units, viewBox 22 × 17.2) |
|---|---|
| Bar height | 4.6 (radius 2.3, fully rounded) |
| Rise between steps | 6.3 (gap 1.7, the Fammy ratio) |
| Run between steps | 6.5 |
| Bar lengths, bottom → top | 13 · 10.5 · 9 |
| Colours | lower bars ink `#0B0B0F`, top step violet `#5B52FF` |

**Lockup** (`logo/qadam-logo.svg`) uses the Fammy logo's 98 × 28 box: mark 18 high at y = 5, a 9.4 gap, then the wordmark in **Inter SemiBold 600, 20 px, tracking −2 %**, baseline at 21.

**Clear space**: at least two bar heights on every side. **Minimum size**: mark 14 px high, lockup 20 px high. Below that, use the mark alone.

### Colour use
| Background | Use |
|---|---|
| White, mist `#F5F5F7`, lilac `#EEEDFF` | `qadam-logo.svg` (ink + violet) |
| Violet `#5B52FF` (with or without the pattern) | `qadam-logo-white.svg` |
| One-colour print, fax, embossing | `qadam-mark-ink.svg` |

**Don't:** recolour single bars (only the top step is ever violet), rotate or flip the mark (flipped, it reads as steps down), add shadows, gradients or outlines, stretch it, or put it on a photo without a solid plate.

## 2. App icon
Violet field, white steps, **ink top step**: the "black action" rule of the Split system in miniature.

| File | Use |
|---|---|
| `icons/app-icon.svg`, `icons/png/icon-512.png`, `icon-192.png` | PWA manifest, purpose `any` (rounded square, transparent corners) |
| `icons/app-icon-maskable.svg`, `icons/png/icon-maskable-512.png` | PWA manifest, purpose `maskable` (full bleed; mark inside the 40 % safe circle) |
| `icons/apple-touch-icon.svg`, `icons/png/apple-touch-icon-180.png` | iOS home screen (iOS rounds the corners itself) |
| `icons/favicon.svg` | Browser tab; switches the ink bars to white when the browser is in dark mode |
| `icons/png/favicon-48.png` | PNG fallback favicon |

## 3. Pattern: Reps
Rebuilt exactly the way Fammy's Reps pattern is built: the logo unit (×4) repeated in rows, **every other row mirrored** (steps up, steps down: the zigzag), in the lighter tint `#6961FF` on violet `#5B52FF`. Row period 59, column period 180, mirrored rows shifted by 90.

- `pattern/qadam-reps-tile.svg`: seamless 360 × 118 tile. CSS: `background: url(qadam-reps-tile.svg) #5B52FF; background-size: 180px 59px;`
- `pattern/qadam-reps-block.svg`: 1440 × 1440 pre-composed block, like Fammy's `Pattern/Reps` component.

Use it only **inside violet blocks, behind a picture** (hero blocks, empty-state tiles, share cards). Never behind text-heavy content.

## 4. Alternates (kept for the tutor review)
| File | Idea | Pick it if… |
|---|---|---|
| `logo/alternates/q-ring-mark.svg`, `q-ring-logo.svg` | **Q-ring**: a ring (the school community; Fammy's "Rings" pattern) with the violet step as the tail of the Q | you want a bold monogram that survives at 16 px and on merch |
| `logo/alternates/steps-wedge-mark.svg`, `steps-wedge-logo.svg` | **Steps + wedge**: the top step is Fammy's own brush-stroke bar, mirrored so it leans upward | you want the two products to look like one family at a glance |

## 5. Wordmark note
The SVG lockups set the wordmark as live text in Inter 600 (fallbacks: SF Pro Display, system UI). In the app, the `<Logo />` component renders the mark SVG plus the word with `next/font` Inter, so it matches exactly. For print or outside the app, use the PNGs in `logo/png/` (rendered with Inter), or open the SVG in Figma and flatten the text to outlines.

## 6. File map
```
brand/
  README.md                     this guide
  preview.png / preview.html    the kit at a glance
  logo/qadam-mark.svg           mark, ink + violet
  logo/qadam-mark-white.svg     mark for violet backgrounds
  logo/qadam-mark-ink.svg       one-colour mark
  logo/qadam-logo.svg           lockup, 98 × 28 box
  logo/qadam-logo-white.svg     lockup for violet backgrounds
  logo/png/                     qadam-logo@4x.png, qadam-logo-white@4x.png, qadam-mark-512.png
  logo/alternates/              q-ring-*, steps-wedge-*
  icons/                        app-icon.svg, app-icon-maskable.svg, apple-touch-icon.svg, favicon.svg
  icons/png/                    icon-192/512, icon-maskable-512, apple-touch-icon-180, favicon-48
  pattern/                      qadam-reps-tile.svg, qadam-reps-block.svg
```
The 3D illustrations (megaphone, medals, rocket, stairs and the rest) are exported from the Fammy Figma file into `../assets/art/` as 512 × 512 transparent PNGs; `../assets/art/manifest.json` lists them with their Figma node IDs.
