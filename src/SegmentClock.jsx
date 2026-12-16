import React from 'react';

// Yedi segmentli dijital saat. Her karakter 60×100 birim; 8 karakter ≈ 4.8em, mono yazıyla aynı genişlik.
const h = y => `10,${y} 17,${y - 7} 35,${y - 7} 42,${y} 35,${y + 7} 17,${y + 7}`;
const v = (x, y) => `${x},${y} ${x + 7},${y + 7} ${x + 7},${y + 31} ${x},${y + 38} ${x - 7},${y + 31} ${x - 7},${y + 7}`;
// a b c d e f g
const SEGMENTS = [h(8), v(45, 10), v(45, 52), h(92), v(7, 52), v(7, 10), h(50)];
const DIGITS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];

export default function SegmentClock({ text, className = 'viewer-digits' }) {
  const full = text.length === 5 ? `00:${text}` : text;
  return <span className={`${className} segment-clock`} role="timer" aria-label={full} style={{ '--digits': full.length }}>
    <svg viewBox={`0 0 ${full.length * 60} 100`} aria-hidden="true">
      {[...full].map((char, i) => <g key={i} transform={`translate(${i * 60 + 7} 0) skewX(-6)`}>
        {char === ':'
          ? [34, 66].map(y => <rect key={y} x="23" y={y - 7} width="14" height="14"/>)
          : SEGMENTS.map((points, s) => <polygon key={s} points={points} className={DIGITS[char]?.includes('abcdefg'[s]) ? undefined : 'off'}/>)}
      </g>)}
    </svg>
  </span>;
}
