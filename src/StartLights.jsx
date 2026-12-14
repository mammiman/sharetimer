import React, { useEffect, useState } from 'react';

const SHOW_MS = 1500;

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
  return <div className="start-lights" key={visibleRun} aria-hidden="true">
    {[0, 1, 2, 3, 4].map(i => <span key={i} style={{ '--i': i }}/>)}
  </div>;
}
