import { START_LEAD_MS, timerValue } from '../shared/timer.js';

// Geri sayımın kalan oranına göre aşama: yeşil > 0,5; sarı 0,2–0,5; kırmızı < 0,2.
export function racePhase(timer, now) {
  if (timer.mode !== 'down' || !(timer.duration > 0)) return null;
  const ratio = timerValue(timer, now) / timer.duration;
  if (ratio > 0.5) return 'green';
  if (ratio >= 0.2) return 'yellow';
  return 'red';
}

// Geri sayımda son 10 saniye (sıfır hariç).
export function isFinalSeconds(timer, now) {
  if (timer.mode !== 'down') return false;
  const remaining = timerValue(timer, now);
  return remaining > 0 && remaining <= 10_000;
}

// Geri sayım bitti: süre > 0 ve kalan tam olarak sıfır.
export function isChequered(timer, now) {
  if (timer.mode !== 'down' || !(timer.duration > 0)) return false;
  return timerValue(timer, now) === 0;
}

// Yeşil ışığın ekranda kalma süresi.
export const GREEN_MS = 500;

// Başlangıç ışıkları penceresindeyse (startedAt − START_LEAD_MS … startedAt + GREEN_MS) sekansın
// başından geçen ms; değilse null.
export function startLightsOffset(timer, now) {
  if (timer.mode !== 'down' || timer.startedAt === null) return null;
  const offset = now - (timer.startedAt - START_LEAD_MS);
  return offset >= 0 && offset < START_LEAD_MS + GREEN_MS ? offset : null;
}

// Arka plan rengi açık mı (göreli parlaklık > 0,4)? Geçersiz değer için false.
export function isLightColor(hex) {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(typeof hex === 'string' ? hex.trim() : '');
  if (!match) return false;
  let digits = match[1];
  if (digits.length === 3) digits = [...digits].map(c => c + c).join('');
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(digits.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4;
}

// Sıra adımının durumu: aktif adımdan öncekiler 'done', aktif 'active', sonrakiler 'upcoming'.
// activeIndex aktif adım yoksa -1; hepsi 'upcoming' olur.
export function stepState(index, activeIndex) {
  if (activeIndex < 0) return 'upcoming';
  if (index < activeIndex) return 'done';
  return index === activeIndex ? 'active' : 'upcoming';
}

// Ekranda gösterilecek sıra aralığı [başlangıç, bitiş): aktif adım mümkünse ikinci sırada.
export function stageWindow(length, activeIndex, size = 5) {
  const start = Math.max(0, Math.min(activeIndex - 1, length - size));
  return [start, Math.min(length, start + size)];
}
