import React, { useEffect, useState } from 'react';

// Işıklar OFF_MS'de birlikte söner (CSS bu değeri --off ile okur); bileşen biraz sonra kendini gizler.
const OFF_MS = 1200;
const SHOW_MS = OFF_MS + 300;

function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// `run` her değiştiğinde (0 hariç) başlangıç ışıkları sekansını baştan oynatır.
export function StartLights({ run }) {
  const [visibleRun, setVisibleRun] = useState(0);

  useEffect(() => {
    if (run === 0 || reducedMotion()) return;
    setVisibleRun(run);
    const timeout = setTimeout(() => setVisibleRun(0), SHOW_MS);
    return () => clearTimeout(timeout);
  }, [run]);

  if (visibleRun === 0) return null;
  return <div className="start-lights" key={visibleRun} aria-hidden="true" style={{ '--off': `${OFF_MS}ms` }}>
    {[0, 1, 2, 3, 4].map(i => <span key={i} style={{ '--i': i }}/>)}
  </div>;
}
