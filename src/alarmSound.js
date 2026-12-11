import { noteFrequency } from '../shared/alarm.js';

const NOTE_LENGTH = 0.3;
const NOTE_STEP = 0.34;

function tone(context, frequency, at, length, { type = 'sine', gain = 0.15 } = {}) {
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  volume.gain.setValueAtTime(gain, at);
  volume.gain.exponentialRampToValueAtTime(0.001, at + length - 0.02);
  oscillator.connect(volume).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + length);
}

// Mesaj flaşı ve boş alarm için kısa uyarı tonu.
export function playBeep(context) {
  tone(context, 740, context.currentTime, 0.44);
}

// Odanın alarm melodisi; boşsa bip.
export function playMelody(context, notes) {
  if (!notes.length) return playBeep(context);
  const start = context.currentTime;
  notes.forEach((note, index) => {
    tone(context, noteFrequency(note), start + index * NOTE_STEP, NOTE_LENGTH, { type: 'triangle', gain: 0.18 });
  });
}
