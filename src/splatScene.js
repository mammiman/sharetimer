import { trackGeometry, pointAt } from './track.js';

// Splat kinds (read by the vertex shader): 0 asphalt and edges, 1 racing line, 3 car, 5 glow, 6 static decor.
// Every circuit produces exactly the same number of splats in the same order, so two circuits can be morphed
// by interpolating splat i of one into splat i of the other.
export const STRIDE = 16;
const M = 760;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One accent hue per circuit. Line, bloom, asphalt tint and edge lines are all derived from it.
export const THEMES = {
  'at-1969': [1.0, 0.45, 0.17],
  'it-1922': [0.17, 0.85, 0.42],
  'br-1940': [1.0, 0.82, 0.25],
  'bh-2002': [1.0, 0.18, 0.33],
  'hu-1986': [0.72, 0.89, 0.29],
  'gb-1948': [0.31, 0.55, 1.0],
  'be-1925': [1.0, 0.76, 0.22],
  'jp-1962': [1.0, 0.23, 0.18],
  'us-2012': [0.29, 0.66, 1.0],
  'mc-1929': [1.0, 0.35, 0.39],
  'az-2016': [0.25, 0.88, 0.82],
  'sg-2008': [1.0, 0.31, 0.64],
};
// Listede olmayan parkurlar kimliklerine göre aynı paletten bir renk alır.
export const themeOf = circuit => THEMES[circuit.id] || Object.values(THEMES)[[...circuit.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % Object.keys(THEMES).length];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const cache = new Map();

// Fixed city grid, rotated a little so the streets run diagonally. Every circuit shares the same cells;
// cells that fall under the track collapse to nothing, so morphing a circuit raises and lowers buildings.
const GRID = 0.12;
const GRID_YAW = 0.38;
const CELLS = (() => {
  const out = [];
  const c = Math.cos(GRID_YAW), s = Math.sin(GRID_YAW);
  for (let i = -14; i <= 14; i++) {
    for (let j = -14; j <= 14; j++) {
      const lx = i * GRID, lz = j * GRID;
      const x = lx * c - lz * s, z = lx * s + lz * c;
      const r = Math.hypot(x, z);
      if (r > 1.6) continue;
      out.push({ x, z, r, seed: (i + 40) * 131 + (j + 40) * 17 });
    }
  }
  return out;
})();

export function buildScene(circuit) {
  const hit = cache.get(circuit.id);
  if (hit) return hit;
  const geo = trackGeometry(circuit);
  const xs = geo.pts.map(p => p[0]);
  const ys = geo.pts.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2;
  const k = 1.1 / span;
  const hue = themeOf(circuit);
  const phase = (circuit.id.charCodeAt(0) * 7 + circuit.id.charCodeAt(1) * 3) % 10 / 10;

  const LIFT = 0.032; // the whole ribbon floats above the map plate so it reads as a raised road with side walls
  const elevation = u => 0.026 * Math.sin(u * Math.PI * 4 + 0.6) + 0.012 * Math.sin(u * Math.PI * 7 + 1.9);

  const centre = [];
  for (let i = 0; i < M; i++) {
    const u = i / M;
    const [px, py] = pointAt(geo, u);
    centre.push({ u, x: (px - cx) * k, z: (py - cy) * k, y: elevation(u) });
  }
  const step = centre.reduce((s, p, i) => s + Math.hypot(p.x - centre[(i + 1) % M].x, p.z - centre[(i + 1) % M].z), 0) / M;
  centre.forEach((p, i) => {
    const a = centre[(i + M - 2) % M], b = centre[(i + 2) % M];
    const tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    p.tx = tx / l; p.tz = tz / l;
    p.nx = -p.tz; p.nz = p.tx;
    p.yaw = Math.atan2(-p.tz, p.tx);
  });

  const list = [];
  const add = (kind, x, y, z, sx, sy, sz, yaw, r, g, b, a, u = -1) => {
    list.push({ kind, x, y, z, sx, sy, sz, qy: Math.sin(yaw / 2), qw: Math.cos(yaw / 2), r, g, b, a, u });
  };

  // Map plate: soft grey discs, lighter in the middle and fading outwards
  const fr = rng(11);
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2 + fr() * 0.4, rad = Math.sqrt(fr()) * 1.35;
    const g = 0.2 - rad * 0.05;
    add(6, Math.cos(ang) * rad, -0.012, Math.sin(ang) * rad, 0.34, 0.003, 0.34, 0, g, g * 1.02, g * 1.08, 0.5);
  }

  // City blocks. Each one is a 3x3 cluster of small columns with matching roof tiles, which reads as a box.
  // Every cell always emits the same number of splats so circuits can morph into each other.
  const probe = [];
  for (let i = 0; i < M; i += 2) probe.push(centre[i]);
  const cy2 = Math.cos(GRID_YAW), sy2 = Math.sin(GRID_YAW);
  for (const cell of CELLS) {
    const r0 = rng(cell.seed * 977 + 5);
    const park = r0() < 0.1;
    const w = 0.078 + r0() * 0.03, d = 0.078 + r0() * 0.03;
    const tall = Math.pow(r0(), 2.2);
    const fall = Math.max(0, 1 - Math.pow(cell.r / 1.6, 2) * 0.75);
    let near = Infinity;
    for (const p of probe) {
      const dd = Math.hypot(p.x - cell.x, p.z - cell.z);
      if (dd < near) near = dd;
    }
    const grow = near < 0.125 ? 0 : 1;
    const lowered = Math.min(1, Math.max(0, (near - 0.125) / 0.22));
    const base = park ? 0.003 : (0.04 + 0.26 * tall) * fall;
    const h = base * grow * (park ? 1 : 0.25 + 0.75 * lowered);
    const tone = park ? 0 : 0.2 + 0.28 * Math.min(1, base / 0.2) + r0() * 0.05;
    const sxz = 0.1;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const lx = a * w / 3, lz = b * d / 3;
        const x = cell.x + lx * cy2 - lz * sy2, z = cell.z + lx * sy2 + lz * cy2;
        const core = a === 0 && b === 0;
        const hc = park ? h : (core && base > 0.14 ? h * 1.3 : h);
        const g = park ? [0.17, 0.27, 0.2] : [tone * 0.85, tone * 0.87, tone * 0.95];
        const rf = park ? [0.2, 0.31, 0.23] : [Math.min(1, tone + 0.28), Math.min(1, tone + 0.29), Math.min(1, tone + 0.33)];
        add(7, x, hc * 0.5, z, w * sxz, hc * 0.23 + 0.0001, d * sxz, GRID_YAW, g[0], g[1], g[2], 0.85 * grow);
        add(7, x, hc, z, w * sxz, 0.003, d * sxz, GRID_YAW, rf[0], rf[1], rf[2], 0.95 * grow);
      }
    }
  }

  // Track ribbon: thick white band, accent segments in the circuit colour. Rows are laid out one after another
  // so the middle row stays contiguous (it is the path the car follows).
  const accent = u => {
    const f = ((u * 6 + phase) % 1 + 1) % 1;
    return f < 0.2;
  };
  const ribbon = (off, rows) => {
    for (const p of centre) {
      const red = accent(p.u);
      const c = red ? hue : [0.96, 0.96, 0.97];
      add(1, p.x + p.nx * off, p.y + LIFT, p.z + p.nz * off, step * 0.95, 0.003, 0.0085, p.yaw, c[0], c[1], c[2], 0.98, p.u);
    }
  };
  ribbon(-0.016);
  const lineStart = list.length;
  ribbon(0);
  ribbon(0.016);

  // Cast shadow on the plate, then the dark side walls (inner and outer) and bright kerbs that give the road thickness
  for (let i = 0; i < M; i += 2) {
    const p = centre[i];
    add(0, p.x + 0.02, -0.01, p.z + 0.016, step * 2.2, 0.002, 0.034, p.yaw, 0, 0, 0, 0.55);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < M; i += 2) {
      const p = centre[i];
      const top = p.y + LIFT, half = (top + 0.012) / 2;
      const shade = side > 0 ? 0.09 : 0.2;
      add(7, p.x + p.nx * side * 0.0245, top - half, p.z + p.nz * side * 0.0245, step * 1.1, half * 0.5, 0.0022, p.yaw, shade, shade, shade * 1.1, 0.98);
      add(7, p.x + p.nx * side * 0.0245, top + 0.002, p.z + p.nz * side * 0.0245, step * 1.1, 0.002, 0.0035, p.yaw, 0.8, 0.8, 0.82, 0.95);
    }
  }

  // Soft white bloom under the ribbon
  for (let i = 0; i < M; i += 2) {
    const p = centre[i];
    add(5, p.x, p.y + LIFT - 0.004, p.z, step * 2.2, 0.006, 0.035, p.yaw, 1, 1, 1, 0.09, p.u);
  }

  // Start / finish chequers across the track
  const s = centre[0];
  for (let i = -5; i <= 5; i++) {
    for (let r = 0; r < 2; r++) {
      const on = (i + r) % 2 === 0;
      add(8, s.x + s.nx * i * 0.0095 + s.tx * (r - 0.5) * 0.0095, s.y + LIFT + 0.0025, s.z + s.nz * i * 0.0095 + s.tz * (r - 0.5) * 0.0095, 0.0034, 0.002, 0.0034, s.yaw, on ? 1 : 0.05, on ? 1 : 0.05, on ? 1 : 0.05, 1);
    }
  }

  // Car marker: a ringed pin. Offsets are relative to the car position.
  add(3, 0, 0.03, 0, 0.02, 0.02, 0.02, 0, hue[0], hue[1], hue[2], 1);
  add(3, 0, 0.03, 0, 0.04, 0.04, 0.04, 0, 1, 1, 1, 0.28);
  add(3, 0, 0.002, 0, 0.07, 0.004, 0.07, 0, 1, 1, 1, 0.22);
  add(3, 0, 0.1, 0, 0.004, 0.09, 0.004, 0, 1, 1, 1, 0.5);

  const count = list.length;
  const texels = new Float32Array(count * STRIDE);
  list.forEach((q, i) => {
    texels.set([q.x, q.y, q.z, q.u], i * STRIDE);
    texels.set([q.sx, q.sy, q.sz, q.kind], i * STRIDE + 4);
    texels.set([0, q.qy, 0, q.qw], i * STRIDE + 8);
    texels.set([q.r, q.g, q.b, q.a], i * STRIDE + 12);
  });

  const scene = { id: circuit.id, count, texels, lineStart };
  cache.set(circuit.id, scene);
  return scene;
}

const TAU = Math.PI * 2;

// out = a -> b at t (0..1). Positions, sizes, yaw and colour all interpolate.
export function lerpTexels(out, a, b, t, count) {
  for (let i = 0; i < count; i++) {
    const o = i * STRIDE;
    for (let n = 0; n < 3; n++) out[o + n] = a[o + n] + (b[o + n] - a[o + n]) * t;
    out[o + 3] = b[o + 3];
    for (let n = 4; n < 7; n++) out[o + n] = a[o + n] + (b[o + n] - a[o + n]) * t;
    out[o + 7] = b[o + 7];
    const ya = 2 * Math.atan2(a[o + 9], a[o + 11]);
    const yb = 2 * Math.atan2(b[o + 9], b[o + 11]);
    let d = yb - ya;
    d -= Math.round(d / TAU) * TAU;
    const y = ya + d * t;
    out[o + 8] = 0; out[o + 9] = Math.sin(y / 2); out[o + 10] = 0; out[o + 11] = Math.cos(y / 2);
    for (let n = 12; n < 16; n++) out[o + n] = a[o + n] + (b[o + n] - a[o + n]) * t;
  }
}

// Point on the (possibly mid-morph) racing line, read straight from the live buffer.
export function lineAt(texels, lineStart, u) {
  const f = (((u % 1) + 1) % 1) * M;
  const i = Math.floor(f), t = f - i;
  const a = (lineStart + (i % M)) * STRIDE, b = (lineStart + ((i + 1) % M)) * STRIDE;
  return [
    texels[a] + (texels[b] - texels[a]) * t,
    texels[a + 1] + (texels[b + 1] - texels[a + 1]) * t - 0.006,
    texels[a + 2] + (texels[b + 2] - texels[a + 2]) * t,
  ];
}
