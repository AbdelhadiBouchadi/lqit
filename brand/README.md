# Lqit brand kit

Approved 2026-12-02 by Abdelhadi (brand board v2, mark "Le carreau"). Board: https://claude.ai/artifact/PhAGrxsTzoPmonrj9cHvp9

The mark is a 3x3 grid of tiles on a cobalt square, with one tile in citron yellow: many businesses, one good lead. Cobalt is the working colour; citron yellow only ever means "found" (the logo's tile, the i's dot, the new-lead marker). Never use yellow for text.

## Where each file goes (the app, Next.js 16 App Router)

| File in this kit | Copy to | What Next.js does with it |
| --- | --- | --- |
| `app/favicon.ico` (16, 32, 48) | `src/app/favicon.ico` | `<link rel="icon">` for old browsers |
| `app/icon.svg` | `src/app/icon.svg` | SVG favicon for modern browsers |
| `app/apple-icon.png` (180, full-bleed) | `src/app/apple-icon.png` | iOS home screen icon |
| `app/opengraph-image.png` (1200x630) | `src/app/opengraph-image.png` | `og:image` for link previews |
| `app/opengraph-image.alt.txt` | `src/app/opengraph-image.alt.txt` | its alt text (French) |
| `app/manifest.ts` | `src/app/manifest.ts` | web app manifest, points at `/icons/*` |
| `public/icons/*.png` | `public/icons/` | manifest icons: `any` 192/512 (rounded tile) and `maskable` 192/512 (full-bleed, grid in the safe zone) |
| `tokens/globals.css` | `src/app/globals.css` | shadcn + Tailwind v4 tokens, light and `.dark` |
| `tokens/fonts.ts` | `src/lib/fonts.ts` | `next/font/google` setup, variables used by `globals.css` |

For a Twitter/X card, copy `opengraph-image.png` to `src/app/twitter-image.png` too (and its `.alt.txt`).

## Master artwork (`svg/`, `png/`)

| File | Use |
| --- | --- |
| `svg/lqit-mark.svg` | The mark, rounded tile. Works on any background. Source for every icon. |
| `svg/lqit-mark-fullbleed.svg` | Square, no corner radius, grid shrunk into the safe zone. Source for apple-icon and maskable icons. |
| `svg/lqit-wordmark-light.svg` | "lqit" in ink #101423, for light backgrounds |
| `svg/lqit-wordmark-dark.svg` | "lqit" in #E8ECF7, for dark backgrounds |
| `svg/lqit-wordmark-white.svg` | "lqit" in white, for cobalt backgrounds |
| `svg/lqit-lockup-{light,dark,white}.svg` | Mark + wordmark side by side (sidebar header, emails, README) |
| `png/lqit-mark-{16..512}.png` | Raster mark at 16, 32, 48, 64, 128, 192, 256, 512 |
| `png/lqit-lockup-{light,dark}@3x.png` | Lockup raster for documents and slides |

All SVGs are drawn shapes (no fonts), so they render the same everywhere. The wordmark uses strokes; outline them in a vector editor only if a tool demands fills.

Not in this kit: an Arabic لقيت lockup as SVG. It is set in Alexandria on the OG image; outline it from the font before using it as artwork.

## Colour

| Role | Light | Dark | Notes |
| --- | --- | --- | --- |
| Primary (cobalt) | #1F45D6 | #7C9BFF | actions, focus ring, selected row, scores 70+. White text 7.3:1 |
| Found (citron) | #F4C430 | #F7CF4A | fills only: logo tile, i-dot, new-lead dot, text selection |
| Ink / foreground | #101423 | #E8ECF7 | |
| Background | #FFFFFF | #0B1020 | |
| Surface / muted | #F4F6FB | #141A30 | sidebar, table hover |
| Muted text | #596079 | #97A0BC | 6.2:1 on white |
| Border | #E1E5EF | #252D49 | |
| Accent tint | #E9EEFD | #1A2550 | "Qualifié" badge, selected row |
| Success / Warning / Destructive | #0A7A4B / #A15C07 / #C8322B | #4CC98E / #E9A23B / #F27A70 | status badges |

oklch values for all of these are in `tokens/globals.css`.

## Type

- **Alexandria** 500–700: brand moments and page titles. One family for Latin and Arabic.
- **Hanken Grotesk** 400–600: all UI text. 14px body in the app, 13px meta. `tabular-nums` in tables.
- **Martian Mono** 400–600: scores and key figures only. Never labels, domains or body text.

## Shape and depth

- Radius: 4px small (badges), 6px controls (`--radius`), 10px panels and dialogs.
- Borders, not shadows. `--shadow-float` only on popovers, dialogs and the drawer.
- Density: 32px controls, 44–46px table rows.
