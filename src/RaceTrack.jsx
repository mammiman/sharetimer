import React, { useId } from 'react';
import { pickCircuit, smoothGeometry, pointAt, travelled } from './track.js';

// Flat 2D track map: a thick light ribbon with short accent segments. The part already driven shrinks to a thin trace,
// the accent colour follows the surrounding phase colour (currentColor), the start line is a chequer strip.
const SEGMENTS = 6;
const ACCENT_SHARE = 0.2;

function phaseOf(id) {
  return ((id.charCodeAt(0) * 7 + id.charCodeAt(1) * 3) % 10) / 10;
}

export default function RaceTrack({ timer, now, label, circuitId, children }) {
  const maskId = useId().replace(/:/g, '');
  const f = travelled(timer, now);
  if (f === null) return null;
  const circuit = pickCircuit(timer.duration, circuitId);
  const g = smoothGeometry(circuit);
  const [cx, cy] = pointAt(g, f);
  const [x0, y0] = g.pts[0];
  const [x1, y1] = g.pts[1] || [x0 + 1, y0];
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = -(y1 - y0) / len * 22;
  const ny = (x1 - x0) / len * 22;
  const phase = phaseOf(circuit.id);
  const on = ACCENT_SHARE / SEGMENTS;
  const off = (1 - ACCENT_SHARE) / SEGMENTS;
  const width = 26;

  const ribbon = <>
    <path d={g.d} fill="none" stroke="var(--viewer-fg, #fff)" strokeWidth={width} strokeLinejoin="round" strokeLinecap="butt"/>
    <path d={g.d} fill="none" stroke="currentColor" strokeWidth={width} strokeLinejoin="round" pathLength="1"
      strokeDasharray={`${on} ${off}`} strokeDashoffset={phase / SEGMENTS}/>
  </>;

  return <div className="race-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}>
    <div className="race-track-stage">
      <svg viewBox={`-40 -40 1080 ${circuit.h + 80}`} aria-hidden="true">
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="-40" y="-40" width="1080" height={circuit.h + 80}>
            <path d={g.d} fill="none" stroke="#fff" strokeWidth={width + 8} pathLength="1" strokeDasharray={`${1 - f} 2`} strokeDashoffset={-f}/>
          </mask>
        </defs>
        <path d={g.d} fill="none" stroke="var(--viewer-fg, #fff)" strokeWidth="6" strokeLinejoin="round" opacity="0.6"/>
        <g mask={`url(#${maskId})`}>{ribbon}</g>
        <line x1={x0 - nx} y1={y0 - ny} x2={x0 + nx} y2={y0 + ny} stroke="#fff" strokeWidth="9"/>
        <line x1={x0 - nx} y1={y0 - ny} x2={x0 + nx} y2={y0 + ny} stroke="#000" strokeWidth="9" strokeDasharray="4.4 4.4"/>
        <circle className="race-track-car" cx={cx} cy={cy} r="30" fill="currentColor" opacity="0.28"/>
        <circle className="race-track-car" cx={cx} cy={cy} r="15" fill="currentColor" stroke="#fff" strokeWidth="5"/>
      </svg>
      {children && <div className="race-track-center">{children}</div>}
    </div>
    <span className="race-track-name">{circuit.name}</span>
  </div>;
}
