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
  const nx = -(y1 - y0) / len * 24;
  const ny = (x1 - x0) / len * 24;
  return <div className="race-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}>
    <div className="race-track-stage">
      <svg viewBox={`-40 -40 1080 ${circuit.h + 80}`} aria-hidden="true">
        <path className="race-track-curb-a" d={g.d} fill="none" stroke="#e5484d" strokeWidth="26" strokeDasharray="10 10"/>
        <path className="race-track-curb-b" d={g.d} fill="none" stroke="#eef0f5" strokeWidth="26" strokeDasharray="10 10" strokeDashoffset="10"/>
        <path className="race-track-asphalt" d={g.d} fill="none" strokeWidth="20"/>
        {f > 0 && <path className="race-track-progress" d={g.d} fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray={`${f} 1`}/>}
        <line x1={x0 - nx} y1={y0 - ny} x2={x0 + nx} y2={y0 + ny} stroke="#eef0f5" strokeWidth="5" strokeDasharray="6 6"/>
        <circle className="race-track-car" cx={cx} cy={cy} r="14" fill="#eef0f5" stroke="currentColor" strokeWidth="6"/>
      </svg>
      {children && <div className="race-track-center">{children}</div>}
    </div>
    <span className="race-track-name">{circuit.name.toLocaleLowerCase('tr-TR').replace(/(^|\s)\S/g, ch => ch.toLocaleUpperCase('tr-TR'))}</span>
  </div>;
}
