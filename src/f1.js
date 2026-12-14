import { timerValue } from '../shared/timer.js';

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

// Işıklar yalnız geri sayım başladığında (duraklamadan / sıfırdan çalışmaya geçişte) yanar.
export function shouldStartLights(previous, timer) {
  return previous !== undefined
    && timer.mode === 'down'
    && previous.startedAt === null
    && timer.startedAt !== null;
}
