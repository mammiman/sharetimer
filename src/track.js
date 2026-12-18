import { CIRCUITS } from './circuits.js';
import { timerValue } from '../shared/timer.js';

export const CIRCUIT_LIMITS_MIN = [3, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180];

// id verilirse o pist; boş ya da bilinmiyorsa süreye göre otomatik.
export function pickCircuit(durationMs, id) {
  const chosen = id && CIRCUITS.find(circuit => circuit.id === id);
  if (chosen) return chosen;
  const minutes = durationMs / 60000;
  const i = CIRCUIT_LIMITS_MIN.findIndex(limit => limit >= minutes);
  return CIRCUITS[i === -1 ? CIRCUIT_LIMITS_MIN.length : i];
}

const cache = new Map();

export function trackGeometry(circuit) {
  const hit = cache.get(circuit.id);
  if (hit) return hit;
  const { pts } = circuit;
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const d = `M ${pts.map(([x, y]) => `${x} ${y}`).join(' L ')} Z`;
  const geometry = { d, pts, cum, total: cum[pts.length] };
  cache.set(circuit.id, geometry);
  return geometry;
}

export function pointAt({ pts, cum, total }, fraction) {
  const f = Math.min(1, Math.max(0, fraction));
  if (f === 0) return pts[0];
  const target = f * total;
  let lo = 0, hi = pts.length;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= target) lo = mid; else hi = mid;
  }
  const a = pts[lo], b = pts[(lo + 1) % pts.length];
  const seg = cum[lo + 1] - cum[lo];
  const t = seg > 0 ? (target - cum[lo]) / seg : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function travelled(timer, now) {
  if (timer.mode === 'clock' || !(timer.duration > 0)) return null;
  const ratio = timerValue(timer, now) / timer.duration;
  return Math.min(1, Math.max(0, timer.mode === 'down' ? 1 - ratio : ratio));
}

// Aynı pistin yumuşatılmış hali (Chaikin köşe kesme: eğri taşma yapmaz), araç da aynı yolu izler.
export function smoothGeometry(circuit, passes = 3) {
  let pts = circuit.pts;
  for (let pass = 0; pass < passes; pass++) {
    pts = pts.flatMap((a, i) => {
      const b = pts[(i + 1) % pts.length];
      return [0.25, 0.75].map(t => [0, 1].map(k => Math.round((a[k] + (b[k] - a[k]) * t) * 100) / 100));
    });
  }
  return trackGeometry({ id: `${circuit.id}:smooth`, pts });
}

const crossingCache = new Map();

// Pistin kendi üstünden geçtiği noktalar: [alttaki oran, üstteki oran]. Yolda sonra gelen kol üstten geçer.
export function crossings(geometry) {
  const hit = crossingCache.get(geometry);
  if (hit) return hit;
  const { pts, cum, total } = geometry;
  const found = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    for (let j = i + 2; j < pts.length; j++) {
      const c = pts[j], d = pts[(j + 1) % pts.length];
      const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
      if (!den) continue;
      const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
      const s = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
      if (t >= 0 && t < 1 && s >= 0 && s < 1) {
        found.push([(cum[i] + t * (cum[i + 1] - cum[i])) / total, (cum[j] + s * (cum[j + 1] - cum[j])) / total]);
      }
    }
  }
  crossingCache.set(geometry, found);
  return found;
}
