import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { pickCircuit, smoothGeometry, pointAt, travelled, crossings } from './track.js';
import { themeOf } from './splatScene.js';
import { reducedMotion } from './StartLights.jsx';
import carSheet, { CAR_COLS, CAR_ROWS, CAR_CELL } from './carSheet.js';

// İzleyicinin 3D pisti: sabit kamera, tamamı vektör (her çözünürlükte keskin).
const N = 480;
const PITCH = 42 * Math.PI / 180; // araç kareleri de bu açıdan çizildi
const DIST = 4;
const SCALE = 1000 * DIST;
const HALF = 0.032; // yolun yarı genişliği
const GROUND = -0.012;

const project = (x, y, z) => {
  const depth = DIST - (y * Math.sin(PITCH) + z * Math.cos(PITCH));
  return [SCALE * x / depth, -SCALE * (y * Math.cos(PITCH) - z * Math.sin(PITCH)) / depth];
};
const points = list => list.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
const line = list => 'M' + list.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');

// Parkurun N eşit aralıklı dünya noktası; kendini kesen pistte sonraki kol köprü olarak yükselir.
function shape(circuit) {
  const g = smoothGeometry(circuit);
  const xs = g.pts.map(p => p[0]), ys = g.pts.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const k = 2.2 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const bridges = crossings(g);
  return Array.from({ length: N }, (_, i) => {
    const u = i / N;
    const [px, py] = pointAt(g, u);
    const rise = bridges.reduce((most, [, over]) => {
      const d = Math.abs(u - over) / 0.05;
      return d < 1 ? Math.max(most, 0.14 * Math.cos(d * Math.PI / 2) ** 2) : most;
    }, 0);
    const hill = 0.026 * Math.sin(u * Math.PI * 4 + 0.6) + 0.012 * Math.sin(u * Math.PI * 7 + 1.9);
    return [(px - cx) * k, 0.045 + hill + rise, (py - cy) * k, rise];
  });
}

// Parkur değişince eski şekilden yenisine yumuşak geçiş.
function useMorph(circuit) {
  const target = useMemo(() => shape(circuit), [circuit]);
  const [current, setCurrent] = useState(target);
  const shown = useRef(target);
  useEffect(() => {
    const from = shown.current;
    if (from === target) return undefined;
    const started = performance.now();
    let raf = requestAnimationFrame(function step(at) {
      const p = reducedMotion() ? 1 : Math.min(1, Math.max(0, (at - started) / 900));
      const e = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
      shown.current = p === 1 ? target : from.map((a, i) => a.map((v, n) => v + (target[i][n] - v) * e));
      setCurrent(shown.current);
      if (p < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return current;
}

// Küçük adımlar olduğu gibi geçer; süre ekleme/sıfırlama gibi sıçramalarda araç yeni yerine kayar.
function useGlide(target) {
  const last = useRef({ value: target, at: 0 });
  const [, redraw] = useState(0);
  const at = performance.now();
  let value = target;
  if (target !== null && last.current.value !== null && !reducedMotion()) {
    const gap = target - last.current.value;
    if (Math.abs(gap) > 0.004) value = last.current.value + gap * (1 - Math.exp(-Math.min(64, at - last.current.at) / 140));
  }
  last.current = { value, at };
  useEffect(() => {
    if (value === target) return undefined;
    const raf = requestAnimationFrame(() => redraw(n => n + 1));
    return () => cancelAnimationFrame(raf);
  });
  return value;
}

// Her noktanın ekran karşılıkları: yol kenarları, duvar dipleri.
function layout(world) {
  const rows = world.map(([x, y, z, rise], i) => {
    const a = world[(i + N - 2) % N], b = world[(i + 2) % N];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const nx = -(b[2] - a[2]) / l * HALF, nz = (b[0] - a[0]) / l * HALF;
    const floor = rise > 0.02 ? y - 0.04 : GROUND; // köprüde duvar yere inmez
    return {
      z, rise,
      left: project(x + nx, y, z + nz), right: project(x - nx, y, z - nz),
      leftFoot: project(x + nx, floor, z + nz), rightFoot: project(x - nx, floor, z - nz),
      ground: project(x, GROUND, z),
    };
  });
  const segments = rows.map((a, i) => {
    const b = rows[(i + 1) % N];
    return {
      i, z: a.z + b.z, bridge: a.rise > 0.02,
      top: points([a.left, b.left, b.right, a.right]),
      walls: [points([a.left, b.left, b.leftFoot, a.leftFoot]), points([a.right, b.right, b.rightFoot, a.rightFoot])],
      edges: line([a.left, b.left]) + line([a.right, b.right]),
    };
  });
  const all = rows.flatMap(row => [row.left, row.right, row.leftFoot, row.rightFoot]);
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const pad = 110;
  const box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad];
  return { rows, segments: [...segments].sort((a, b) => a.z - b.z), box };
}

// Yalnız geçilme durumu değişen parçalar yeniden çizilir.
const Top = memo(function Top({ segment, accent, done }) {
  const color = accent ? 'var(--t-accent)' : 'var(--t-road)';
  const fill = done ? `color-mix(in srgb, ${color} 34%, #34343a)` : color;
  return <g>
    <polygon points={segment.top} style={{ fill, stroke: fill }} strokeWidth="1.2" strokeLinejoin="round"/>
    <path d={segment.edges} className="track3d-edge"/>
  </g>;
});

const Walls = memo(function Walls({ segment }) {
  return segment.walls.map((wall, n) => <polygon key={n} className="track3d-wall" points={wall}/>);
});

export default function Track3D({ timer, now, circuitId, flat, label }) {
  const id = useId().replace(/:/g, '');
  const circuit = pickCircuit(timer.duration, circuitId);
  const world = useMorph(circuit);
  const { rows, segments, box } = useMemo(() => layout(world), [world]);
  const f = useGlide(travelled(timer, now));
  if (f === null) return null;

  const phase = ((circuit.id.charCodeAt(0) * 7 + circuit.id.charCodeAt(1) * 3) % 10) / 10;
  const isAccent = i => ((i / N * 6 + phase) % 1) < 0.2;
  // Önce bütün duvarlar, sonra bütün yüzeyler: komşu parçanın duvarı yolun üstüne taşmaz.
  const road = list => <>
    {list.map(segment => <Walls key={segment.i} segment={segment}/>)}
    {list.map(segment => <Top key={segment.i} segment={segment} accent={isAccent(segment.i)} done={segment.i / N <= f}/>)}
  </>;
  const bridge = segments.filter(segment => segment.bridge);

  // Araç: dünya üzerindeki yer ve yön.
  const at = u => {
    const s = ((u % 1) + 1) % 1 * N, i = Math.floor(s) % N, t = s - Math.floor(s);
    return world[i].map((v, n) => v + (world[(i + 1) % N][n] - v) * t);
  };
  const [x, y, z] = at(f);
  const behind = at(f - 0.008), front = at(f + 0.008);
  const count = CAR_COLS * CAR_ROWS;
  const heading = Math.atan2(front[2] - behind[2], front[0] - behind[0]) / (2 * Math.PI) * count;
  const cell = ((Math.round(heading) % count) + count) % count;
  const [sx, sy] = project(x, y + 0.02, z);
  const size = SCALE * 0.25 / (DIST - z * Math.cos(PITCH));
  const covered = crossings(smoothGeometry(circuit)).reduce((most, [under]) => Math.max(most, Math.min(1, Math.max(0, 2 - Math.abs(f - under) / 0.02))), 0);

  const [r, g, b] = themeOf(circuit).map(v => Math.round(v * 255));
  const ground = rows.map(row => row.ground);
  const start = rows[0], next = rows[3];
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

  return <div className={flat ? 'track3d flat' : 'track3d'} style={flat ? undefined : { '--t-accent': `rgb(${r} ${g} ${b})` }}
    role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}>
    <svg viewBox={box.join(' ')} aria-hidden="true" shapeRendering="geometricPrecision">
      {!flat && <>
        <defs>
          <radialGradient id={id + 'p'}>
            <stop offset="0" stopColor="#34353c"/><stop offset="0.65" stopColor="#1c1d22"/><stop offset="1" stopColor="#1c1d22" stopOpacity="0"/>
          </radialGradient>
        </defs>
        <ellipse cx={box[0] + box[2] / 2} cy={box[1] + box[3] / 2} rx={box[2] * 0.5} ry={box[3] * 0.5} fill={`url(#${id}p)`}/>
        <path className="track3d-shadow" d={line(ground) + 'Z'} transform="translate(14 18)"/>
        <path className="track3d-glow" d={line(ground) + 'Z'}/>
      </>}
      {road(segments.filter(segment => !segment.bridge))}
      {bridge.length > 0 && !flat && <path className="track3d-shadow" d={line(rows.filter(row => row.rise > 0.06).map(row => row.ground))}/>}
      {road(bridge)}
      {Array.from({ length: 20 }, (_, n) => {
        const col = n % 10, row = Math.floor(n / 10);
        const corner = (c, d) => lerp(lerp(start.left, start.right, c / 10), lerp(next.left, next.right, c / 10), d / 2);
        return <polygon key={n} points={points([corner(col, row), corner(col + 1, row), corner(col + 1, row + 1), corner(col, row + 1)])} fill={(col + row) % 2 ? '#08080a' : '#fff'}/>;
      })}
      <svg x={sx - size / 2} y={sy - size / 2} width={size} height={size} opacity={1 - 0.7 * covered}
        viewBox={`${(cell % CAR_COLS) * CAR_CELL} ${Math.floor(cell / CAR_COLS) * CAR_CELL} ${CAR_CELL} ${CAR_CELL}`} overflow="hidden">
        <image href={carSheet} width={CAR_COLS * CAR_CELL} height={CAR_ROWS * CAR_CELL}
          transform={`rotate(${(heading - Math.round(heading)) * 360 / count} ${(cell % CAR_COLS + 0.5) * CAR_CELL} ${(Math.floor(cell / CAR_COLS) + 0.5) * CAR_CELL})`}/>
      </svg>
    </svg>
    <span className="race-track-name">{circuit.name}</span>
  </div>;
}
