# F1 race strip, timeline and heavier headings — design

Date: 2026-12-14. Status: approved by the user ("Evet, uygula").

## Intent

The user saw a Formula 1 website concept on Dribbble (black page, red nav strip with
`HOME | TICKETS | NEWS | MERCH`, session timeline FP1 → RACE with dots on a vertical line,
heavy condensed uppercase titles) and asked to bring all three ideas into ShareTimer.
It extends the existing F1 theme (`2026-12-14-f1-theme-design.md`).

## Goals

1. **Red strip.** A full-width red band (`--accent-strong` background, white text, Barlow Condensed,
   uppercase, items separated by `|`) directly under the top header.
   - Controller (desktop): `ODA <code> | ÜCRETSİZ|PRO | İZLEYİCİ | MİNİ SAYAÇ | PAYLAŞ`.
     The last three are actions and replace the button row and the grey "Oda … · …" line of
     `.workspace-head`, which keeps only the "Kontrol paneli" heading. "Mini sayaç" keeps its popup behaviour.
   - Landing: `OLUŞTUR | KOD İLE KATIL | ÖZELLİKLER`. OLUŞTUR = the hero's create action,
     KOD İLE KATIL opens the join modal, ÖZELLİKLER jumps to the features section.
   - Android app (`.app`): no new links; the app bar's thin red inset line becomes a solid red strip (about 6px).
2. **Rundown timeline.** The rundown list becomes a vertical timeline: a two-digit index (`01`, `02`…)
   on the left, a dot on a vertical line, then name and duration. Items before the active one are
   "done" (filled white dot), the active item has a red ring (replaces the purple highlight),
   later items have hollow dots. With no active item all are upcoming. Buttons stay as they are.
   Applies to desktop and app.
3. **Heavier headings.** Load Barlow Condensed weight 900; large display headings (landing hero,
   `.workspace-head h1`, app hero, panel `h2`) go to 900 with slightly tighter letter-spacing.

## Non-goals / anti-goals

- No F1 logo, official marks or team colours.
- Viewer and overlay screens unchanged. No server changes.
- No `text-transform` on strings with Turkish "i"; write uppercase labels literally (İ).

## Approaches

- Strip as an info/shortcut bar (chosen): the app has no multi-page nav; actions already exist.
- Strip as decoration only: cheaper, but adds nothing usable.
- Real page navigation: no pages to navigate to.

## Left to the builder

Exact spacing, dot sizes, strip height, small-screen wrapping (strip may scroll horizontally).
Keep contrast ≥ 4.5:1 for strip text (white on `#d4111f` passes).
