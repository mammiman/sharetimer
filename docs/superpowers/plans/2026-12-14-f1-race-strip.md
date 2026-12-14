# F1 Race Strip, Timeline and Heavier Headings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a red info/shortcut strip, turn the rundown into an FP1→RACE style timeline, and make display headings heavier.

**Architecture:** Client-only. One pure helper in `src/f1.js` decides each rundown step's state; `src/main.jsx` renders the strip and timeline markup; `src/style.css` styles them.

**Tech Stack:** React 19 + Vite, plain CSS, `node:test` (`npm test`), `npm run build`.

**Spec:** `docs/superpowers/specs/2026-12-14-f1-race-strip-design.md`

## Global Constraints

- No F1 logo, official marks or team colours. Accent stays `--accent:#ff1e2d`; red fills with white text use `--accent-strong:#d4111f`.
- Uppercase labels with Turkish "i" are written literally (`İZLEYİCİ`, `MİNİ SAYAÇ`, `ÜCRETSİZ`), never via `text-transform`.
- Viewer, overlay and server code unchanged.
- Fonts: Barlow Condensed / Barlow only; add weight 900 for Barlow Condensed.
- Sharp corners 0–4px.
- `npm test` and `npm run build` must pass.

## Review Focus

- Rundown with no active item: every step is `upcoming`, no red ring.
- Active item deleted or reordered: state follows the current array order (helper takes indexes, not ids).
- Narrow screens (≤460px): strip must not overflow the page; it wraps or scrolls horizontally inside itself.
- Android app (`.app`): strip shows no links; the timeline still fits next to the full-width button row.
- Keyboard: strip actions are real `<a>`/`<button>` elements with visible focus on red background (focus outline must be visible — use white outline inside the strip).

---

### Task 1: Red strip and heavier headings

**Files:**
- Modify: `src/main.jsx` (`Landing`, `Controller`, `OverlayLink`)
- Modify: `src/style.css`

**Interfaces:**
- Produces: CSS class `.race-strip` (a `<nav>`; children are `<span>`, `<a>`, `<button>`; separators drawn in CSS, e.g. `> * + *::before{content:'|'}`).

- [ ] **Step 1: Landing strip.** In `Landing`, render `<nav className="race-strip" aria-label="Hızlı erişim">` directly after `<header className="top wrap">`, full width (outside `.wrap` or with a full-bleed background), containing: `<button onClick={() => create()} disabled={busy}>OLUŞTUR</button>`, `<button onClick={() => setJoin(true)}>KOD İLE KATIL</button>`, `<a href="#ozellikler">ÖZELLİKLER</a>`. Give the features `<section>` `id="ozellikler"`.
- [ ] **Step 2: Controller strip.** In `Controller`, after `<header className="top">`, render `<nav className="race-strip" aria-label="Oda">` with `<span>ODA {code}</span>`, `<span>{plan === 'pro' ? 'PRO' : 'ÜCRETSİZ'}</span>`, `<a href={'/viewer/'+id} target="_blank" rel="noreferrer">İZLEYİCİ</a>`, the overlay link, `<button onClick={() => setShare(true)}>PAYLAŞ</button>`. Remove the `.muted` "Oda …" line and the `.button-row` from `.workspace-head` (keep the `h1`). Add an `OverlayLink` prop `variant='strip'` that renders a plain `<a>` (no `button` class, no icon) labelled `MİNİ SAYAÇ`, keeping the popup `onClick` and `aria-label`.
- [ ] **Step 3: Strip CSS.** `.race-strip`: `background:var(--accent-strong)`, `color:#fff`, flex row, centered, Barlow Condensed 700, letter-spacing ~.06em, min-height ~40px, `overflow-x:auto`, no wrap. Children: transparent, no border, no min-height inheritance from `button`, `color:inherit`, hover underline or `--accent-strong-hi` background; `:focus-visible{outline:2px solid #fff;outline-offset:-4px}`. `|` separators at reduced opacity. Desktop controller strip may sit inside `.wrap` with full-bleed background — builder's call.
- [ ] **Step 4: App bar.** Replace `.app-bar`'s `box-shadow:inset 0 -2px 0 -1px var(--accent)` with a solid ~6px red bottom strip (`border-bottom` or `box-shadow:inset 0 -6px 0 var(--accent-strong)`), keeping content vertically centred.
- [ ] **Step 5: Heavier headings.** Add `900` to the Barlow Condensed weights in the `@import` at the top of `src/style.css`. Set weight 900 and tighten letter-spacing by about .01–.02em on `.hero h1`, `.workspace-head h1`, `.app-hero h1`, `.panel h2`, `.app .panel>h2`, `.features h2`.
- [ ] **Step 6: Verify.** Run `npm test` (all pass) and `npm run build` (succeeds).
- [ ] **Step 7: Commit.** `git add src/main.jsx src/style.css && git commit -m "feat: red race strip and heavier headings"`

### Task 2: Rundown timeline

**Files:**
- Modify: `src/f1.js`, `test/f1.test.js`, `src/main.jsx` (`Rundown`), `src/style.css`

**Interfaces:**
- Produces: `export function stepState(index: number, activeIndex: number): 'done'|'active'|'upcoming'` in `src/f1.js`. `activeIndex` is `-1` when nothing is active.

- [ ] **Step 1: Failing test** in `test/f1.test.js`:

```js
test('stepState marks rundown steps', () => {
  assert.equal(stepState(0, 1), 'done');
  assert.equal(stepState(1, 1), 'active');
  assert.equal(stepState(2, 1), 'upcoming');
  assert.equal(stepState(0, -1), 'upcoming');
  assert.equal(stepState(3, -1), 'upcoming');
});
```

- [ ] **Step 2:** Run `npm test` — expect FAIL (`stepState` not exported).
- [ ] **Step 3:** Implement `stepState` in `src/f1.js`.
- [ ] **Step 4:** Run `npm test` — expect PASS.
- [ ] **Step 5: Markup.** In `Rundown`, compute `activeIndex = rundown.findIndex(item => item.id === activeItem)`. Each `<li>` gets `className={'step ' + stepState(index, activeIndex)}` (keep `aria-current="step"` on the active one), and its first child becomes: `<span className="step-no">{String(index + 1).padStart(2, '0')}</span><span className="step-dot" aria-hidden="true"/>` followed by the existing name/duration `<div>`. Button row unchanged. Drop the old `selected` class.
- [ ] **Step 6: CSS.** Replace the `.rundown li` card look (desktop and `.app`) with a timeline: no card border, vertical line through the dots (e.g. `::before` on the `li` or the dot, `var(--line-hi)`, continuous between items, not past the first/last dot), `.step-no` Barlow Condensed 700 italic ~1.4rem tabular, `.step-dot` ~12px circle: `done` filled `var(--fg)`, `active` `2px` red ring `var(--accent)` with a dark centre and a soft red glow, `upcoming` hollow `var(--line-hi)` border. Active row name in `var(--fg)` bold; done rows muted. Remove the purple `.selected` rules. Button row stays to the right on desktop and full width below on `.app`.
- [ ] **Step 7: Verify.** `npm test` and `npm run build` pass.
- [ ] **Step 8: Commit.** `git add src/f1.js test/f1.test.js src/main.jsx src/style.css && git commit -m "feat: rundown as race timeline"`
