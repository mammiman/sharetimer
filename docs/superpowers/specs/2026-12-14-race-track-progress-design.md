# Race track progress — design

Date: 2026-12-14. Status: approved by the user after a live preview ("Evet, uygula").

## Intent

The user felt the F1 restyle changed almost nothing on the screen people actually watch. They want the
progress bar to look like a race track whose shape depends on the timer's length: longer timer, longer
and twistier track. After seeing generated tracks, they asked for real circuits instead and approved a
preview with 12 real circuit outlines.

## Goals

- Replace the flat `<progress>` bar with a closed race track (SVG) on the **viewer screen** and the
  **landing-page demo**. The **mini viewer (overlay)** keeps the flat bar (too small).
- The circuit is chosen by `timer.duration` (minutes, inclusive upper bounds):
  ≤3 Spielberg, ≤5 Monza, ≤10 Interlagos, ≤15 Sakhir, ≤20 Budapest, ≤30 Silverstone, ≤45 Spa,
  ≤60 Suzuka, ≤90 Austin, ≤120 Monaco, ≤180 Baku, longer Singapore. Same duration → same circuit everywhere.
- Labels shown (uppercase, literal): `SPIELBERG, MONZA, INTERLAGOS, SAKHIR, BUDAPEST, SILVERSTONE, SPA,
  SUZUKA, AUSTIN, MONACO, BAKU, SİNGAPUR`, small, centred below the track.
- Look (as in the approved preview): red/white dashed kerbs on both sides, dark asphalt, travelled part
  drawn in the current phase colour (green/yellow/red, same rules as the old bar, including light-theme
  and chroma variants; count-up mode, which has no phase, uses green; on light themes the track uses the bright phase colours because it is always drawn on dark asphalt, while the mini viewer's progress keeps the darker ones; on chroma the label is a solid colour), dashed white start/finish line across the track at the first point, a white
  car dot with a phase-coloured ring at the current position.
- Travel: the car starts at the start/finish line and moves in race direction (data order). Fraction
  travelled = countdown: `1 - value/duration`; count-up: `value/duration`; clamped to [0,1].
  Not shown in clock mode or when `duration <= 0`. The "İlerleme çubuğu" setting hides it, as before.
- Each circuit is rotated so its long axis is horizontal (principal-axis rotation) to fit a wide strip.
- Accessible as a progress bar: `role="progressbar"` with `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, and the old aria-labels.

## Data and licence

Source: `bacinger/f1-circuits` (`f1-circuits.geojson`, MIT, © 2019-2025 Tomislav Bacinger).
A build script converts the 12 chosen LineStrings into a committed module of integer points in a
1000-wide box (equirectangular projection scaled by cos(latitude), PCA rotation, closing duplicate
point dropped). The raw GeoJSON is not committed. The generated module carries the MIT notice.
No network access at runtime.

## Non-goals / anti-goals

- No F1 name or logo; circuit labels are place names only.
- No server change, no new setting.
- No animation beyond the car following the clock (respects reduced motion by nature).

## Approaches

- Real circuits by duration band (chosen after preview).
- Procedurally generated tracks (previewed first; user found them less convincing).
- Left-to-right road (rejected in favour of a closed circuit).

## Left to the builder

Exact stroke widths, label typography, track height on the viewer (should stay below the digits and
not push messages off-screen; about 32vh max on the viewer, 26vh on short screens), light-theme colours for asphalt.

## Attribution

The MIT notice for the circuit data lives in `src/circuits.js` as a `/*! @license` legal comment so it survives minification into the shipped bundle.
