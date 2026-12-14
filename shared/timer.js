export const MAX_MS = 86_400_000;
export const START_LEAD_MS = 1200;

export function timerValue(timer, now) {
  const elapsed = timer.startedAt === null ? 0 : Math.max(0, now - timer.startedAt);
  return Math.max(0, Math.min(MAX_MS, timer.value + (timer.mode === 'down' ? -elapsed : elapsed)));
}

export function formatTimer(timer, now) {
  if (timer.mode === 'clock') return new Date(now).toLocaleTimeString('tr-TR');
  const value = timerValue(timer, now) / 1000;
  const seconds = timer.mode === 'down' ? Math.ceil(value) : Math.floor(value);
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return parts.map(part => String(part).padStart(2, '0')).join(':');
}

export const themes = {
  gece: ['#15131e', '#f6ecff'], lavanta: ['#251941', '#dfc5ff'],
  kar: ['#f1f3f8', '#181425'], mercan: ['#461c30', '#ffbbbf'],
  okyanus: ['#072237', '#a7e8ff'], orman: ['#10271c', '#c1ffd1'],
  kehribar: ['#30200f', '#ffda87'], neon: ['#191224', '#f3ff87'],
  arduvaz: ['#263447', '#f1f8ff'], geceMavisi: ['#151f52', '#c9d3ff'],
  pembe: ['#ffe8f6', '#68214e'],
};
