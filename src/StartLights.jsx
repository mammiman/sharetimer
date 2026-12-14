import React, { useState } from 'react';
import { START_LEAD_MS } from '../shared/timer.js';
import { GREEN_MS } from './f1.js';

export function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Beş kırmızı ışık startedAt − START_LEAD_MS'den itibaren tek tek yanar; startedAt'ta söner, yeşil yanar.
// `offset` sekans başından geçen ms; mount anında dondurulur ve negatif animation-delay olarak uygulanır.
export function StartLights({ startedAt, offset }) {
  const [initial] = useState(offset);
  return <div className="start-lights" key={startedAt} aria-hidden="true"
    style={{ '--lead': `${START_LEAD_MS}ms`, '--green-ms': `${GREEN_MS}ms`, '--elapsed': `${initial}ms` }}>
    {[0, 1, 2, 3, 4].map(i => <span key={i} style={{ '--i': i }}/>)}
  </div>;
}
