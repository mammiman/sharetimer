import React from 'react';
import { pickCircuit, trackGeometry, pointAt, travelled } from './track.js';

export default function RaceTrack({ timer, now, label, children }) {
  const f = travelled(timer, now);
  if (f === null) return null;
  const circuit = pickCircuit(timer.duration);
  const g = trackGeometry(circuit);
  const [cx, cy] = pointAt(g, f);
  const [x0, y0] = g.pts[0];
  const [x1, y1] = g.pts[1] || [x0 + 1, y0];
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = -(y1 - y0) / len * 26;
  const ny = (x1 - x0) / len * 26;
  return <div className="race-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}>
    <div className="race-track-stage">
    <svg viewBox={`-40 -40 1080 ${circuit.h + 80}`} aria-hidden="true">
      <path d={g.d} fill="none" stroke="#ff1e2d" strokeWidth="30" strokeDasharray="10 10"/>
      <path d={g.d} fill="none" stroke="#fff" strokeWidth="30" strokeDasharray="10 10" strokeDashoffset="10"/>
      <path className="race-track-asphalt" d={g.d} fill="none" strokeWidth="22"/>
      {f > 0 && <path d={g.d} fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray={`${f} 1`}/>}
      <line x1={x0 - nx} y1={y0 - ny} x2={x0 + nx} y2={y0 + ny} stroke="#fff" strokeWidth="6" strokeDasharray="6 6"/>
      <circle cx={cx} cy={cy} r="13" fill="#fff" stroke="currentColor" strokeWidth="6"/>
    </svg>
    {children && <div className="race-track-center">{children}</div>}
    </div>
    <span className="race-track-name">{circuit.name}</span>
  </div>;
}
