# Race Track Progress Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat progress bar on the viewer and landing demo with a real race circuit chosen by timer length, with a car moving along it.

**Architecture:** A build script turns the MIT GeoJSON into `src/circuits.js` (committed data). `src/track.js` holds pure helpers (circuit choice, geometry, travelled fraction, point lookup) under `node:test`. `src/RaceTrack.jsx` renders the SVG; `src/main.jsx` swaps it in; `src/style.css` styles it.

**Tech Stack:** React 19 + Vite, plain CSS, SVG, `node:test` (`npm test`), `npm run build`.

**Spec:** `docs/superpowers/specs/2026-12-14-race-track-progress-design.md`

## Global Constraints

- Circuit bands (minutes, inclusive upper bound) and ids, in order: ≤3 `at-1969`, ≤5 `it-1922`, ≤10 `br-1940`, ≤15 `bh-2002`, ≤20 `hu-1986`, ≤30 `gb-1948`, ≤45 `be-1925`, ≤60 `jp-1962`, ≤90 `us-2012`, ≤120 `mc-1929`, ≤180 `az-2016`, longer `sg-2008`.
- Labels, literal uppercase: `SPIELBERG, MONZA, INTERLAGOS, SAKHIR, BUDAPEST, SILVERSTONE, SPA, SUZUKA, AUSTIN, MONACO, BAKU, SİNGAPUR`.
- No "Formula 1"/F1 name or logo anywhere in UI or data labels.
- Data source `bacinger/f1-circuits` MIT, © 2019-2025 Tomislav Bacinger: the MIT notice must be in `src/circuits.js`'s header comment. Raw GeoJSON is not committed. No runtime network access.
- Mini viewer (overlay, `overlay` prop true) keeps the existing `<progress>`.
- Phase colours: reuse the existing `.viewer.phase-*` / `.light-bg` / `.out-chroma` colour rules (the track's travelled stroke and car ring use `currentColor`).
- `npm test` and `npm run build` must pass.

## Review Focus

- Duration 0 or negative, and clock mode: no track rendered, no crash.
- Durations exactly on a band edge (3 min = 180000 ms → Spielberg; 180000+1 ms → Monza) and huge durations (100 h → Singapore).
- Count-up mode past duration: fraction clamps to 1, car stays on the line.
- Fraction 0 and 1: car exactly at start point; travelled stroke empty / full, no NaN in SVG attributes.
- Light themes (e.g. Kar) and chroma output: travelled stroke still uses the darker light-bg phase colours; asphalt visible on a light background.

---

### Task 1: Circuit data and track geometry

**Files:**
- Create: `scripts/build-circuits.mjs`, `src/circuits.js`, `src/track.js`, `test/track.test.js`

**Interfaces:**
- Produces (`src/circuits.js`): `export const CIRCUITS` — array in band order of `{ id: string, name: string, h: number, pts: [number, number][] }`; `pts` are integers, x in 0..1000, y in 0..h, first point = start/finish, race-direction order, no duplicate closing point.
- Produces (`src/track.js`):
  - `export const CIRCUIT_LIMITS_MIN = [3,5,10,15,20,30,45,60,90,120,180]`
  - `export function pickCircuit(durationMs: number): Circuit` — first band whose limit ≥ minutes, else last.
  - `export function trackGeometry(circuit): { d: string, pts, cum: number[], total: number }` — `d` is `M x y L … Z`; `cum[i]` cumulative length to point i, with `cum[pts.length] = total` (closing segment included). Memoise per circuit id (module-level Map).
  - `export function pointAt(geometry, fraction: number): [number, number]` — linear interpolation along the closed path; fraction clamped to [0,1]; `pointAt(g,0)` and `pointAt(g,1)` both equal `pts[0]`.
  - `export function travelled(timer, now): number|null` — null when `timer.mode === 'clock'` or `!(timer.duration > 0)`; countdown `1 - timerValue/duration`, up `timerValue/duration`; clamped [0,1]. Import `timerValue` from wherever `src/main.jsx` imports it.

- [ ] **Step 1: Build script.** `scripts/build-circuits.mjs <geojson-path>` writes `src/circuits.js`. Per feature: project `[lon,lat]` → `[lon*cos(lat0)*111320, -lat*110540]` (lat0 = first point's latitude in radians); rotate about the centroid by `a = -0.5*atan2(2*sxy, sxx-syy)` (x' = dx·cos a − dy·sin a, y' = dx·sin a + dy·cos a); scale so width = 1000; shift to min 0; round; drop the last point if within 3 units of the first; `h` = rounded height. Output: header comment with source URL and the full MIT licence text, then `export const CIRCUITS = [...]` with the ids and labels from Global Constraints. The GeoJSON is at `C:/Users/Mammi/AppData/Local/Temp/claude/s/580338014111/scratchpad/circuits/f1-circuits.geojson` (do not copy it into the repo). Run it and commit the output.
- [ ] **Step 2: Failing tests** in `test/track.test.js`:

```js
test('pickCircuit follows the duration bands', () => {
  assert.equal(pickCircuit(60_000).id, 'at-1969');
  assert.equal(pickCircuit(180_000).id, 'at-1969');
  assert.equal(pickCircuit(180_001).id, 'it-1922');
  assert.equal(pickCircuit(30 * 60_000).id, 'gb-1948');
  assert.equal(pickCircuit(60 * 60_000).id, 'jp-1962');
  assert.equal(pickCircuit(100 * 3_600_000).id, 'sg-2008');
});
test('CIRCUITS data is well formed', () => {
  assert.equal(CIRCUITS.length, 12);
  for (const c of CIRCUITS) {
    assert.ok(c.pts.length > 50);
    assert.ok(c.pts.every(([x, y]) => Number.isInteger(x) && x >= 0 && x <= 1000 && y >= 0 && y <= c.h));
  }
  assert.equal(CIRCUITS[11].name, 'SİNGAPUR');
});
test('pointAt starts and ends on the start line', () => {
  const g = trackGeometry(CIRCUITS[0]);
  assert.deepEqual(pointAt(g, 0), CIRCUITS[0].pts[0]);
  assert.deepEqual(pointAt(g, 1).map(Math.round), CIRCUITS[0].pts[0]);
  assert.deepEqual(pointAt(g, -1), pointAt(g, 0));
  assert.ok(g.d.startsWith('M') && g.d.endsWith('Z'));
});
test('travelled fraction per mode', () => {
  assert.equal(travelled({ mode: 'down', duration: 100_000, value: 25_000, startedAt: null }, 0), 0.75);
  assert.equal(travelled({ mode: 'up', duration: 100_000, value: 25_000, startedAt: null }, 0), 0.25);
  assert.equal(travelled({ mode: 'up', duration: 100_000, value: 500_000, startedAt: null }, 0), 1);
  assert.equal(travelled({ mode: 'clock', duration: 100_000, value: 0, startedAt: null }, 0), null);
  assert.equal(travelled({ mode: 'down', duration: 0, value: 0, startedAt: null }, 0), null);
});
```

- [ ] **Step 3:** `npm test` — FAIL (module missing).
- [ ] **Step 4:** Implement `src/track.js`.
- [ ] **Step 5:** `npm test` — PASS; `npm run build` OK.
- [ ] **Step 6: Commit** `scripts/build-circuits.mjs src/circuits.js src/track.js test/track.test.js` — "feat: real circuit data and track geometry".

### Task 2: Race track on the viewer and demo

**Files:**
- Create: `src/RaceTrack.jsx`
- Modify: `src/main.jsx` (demo `<progress>` ~line 128, viewer `<progress>` ~line 350), `src/style.css`

**Interfaces:**
- Consumes: `pickCircuit`, `trackGeometry`, `pointAt`, `travelled` from `src/track.js`.
- Produces: `export default function RaceTrack({ timer, now, label })` — renders nothing when `travelled(timer, now) === null`.

- [ ] **Step 1: Component.** `<div className="race-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f*100)}>` containing `<span className="race-track-name">{circuit.name}</span>` and an `<svg viewBox={`-40 -40 1080 ${h+80}`} aria-hidden="true">` with, in order: two kerb paths (red `#ff1e2d` and white, `stroke-dasharray="10 10"`, the white one offset 10, width 30), asphalt path (width 22, class `race-track-asphalt`), travelled path (`stroke="currentColor"`, width 11, round caps/joins, `pathLength="1"`, `stroke-dasharray={`${f} 1`}`; omit it when f is 0), start line (dashed white, perpendicular to the first segment, half-length 26), car `<circle r="13" fill="#fff" stroke="currentColor" strokeWidth="6">` at `pointAt(g, f)`. All paths `fill="none"`, `vectorEffect` not needed.
- [ ] **Step 2: Wire in.** Viewer: when `!overlay`, replace the viewer `<progress>` with `<RaceTrack timer={timer} now={now} label="Zamanlayıcı ilerlemesi"/>` under the same `appearance.progress && timer.mode !== 'clock'` condition; overlay keeps `<progress>`. Demo: replace its `<progress>` with `<RaceTrack timer={timer} now={now} label="Kalan süre"/>` (use the demo's own timer and now).
- [ ] **Step 3: CSS.** `.race-track{position:relative;width:min(80%,760px);margin:22px auto 0}` (demo: full pane width, smaller margin); `svg{display:block;width:100%;height:auto;max-height:24vh}` (demo max-height ~150px); `.race-track-name` small Barlow Condensed 700, letter-spacing .14em, muted (`color-mix(in srgb, var(--viewer-fg) 55%, transparent)` on viewer, `var(--muted)` in demo), absolute top-right; asphalt `stroke:color-mix(in srgb, var(--viewer-fg) 14%, #16161a)` or similar that stays visible on light backgrounds (`.viewer.light-bg .race-track-asphalt` override allowed). Move the existing phase colour rules from `.viewer…progress` to also cover `.viewer… .race-track` (keep the progress ones for the mini viewer). Demo colour: green like the old demo bar.
- [ ] **Step 4: Verify.** `npm test` and `npm run build` pass.
- [ ] **Step 5: Commit** `src/RaceTrack.jsx src/main.jsx src/style.css` — "feat: race track progress on viewer and demo".
