import { noteFrequency, sampleFor } from '../shared/alarm.js';

const NOTE_LENGTH = 0.3;
const NOTE_STEP = 0.34;
const RING = 1.6;
const PIANO_GAIN = 0.8;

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

// Kaydı perdesini kaydırarak çalar; nota bir süre tınlar, sonra söner.
function pianoNote(context, buffer, rate, at) {
  const source = context.createBufferSource();
  const volume = context.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  volume.gain.setValueAtTime(PIANO_GAIN, at);
  volume.gain.setValueAtTime(PIANO_GAIN, at + RING - 0.4);
  volume.gain.exponentialRampToValueAtTime(0.001, at + RING);
  source.connect(volume).connect(context.destination);
  source.start(at);
  source.stop(at + RING);
}

// Mesaj flaşı ve boş alarm için kısa uyarı tonu.
export function playBeep(context) {
  tone(context, 740, context.currentTime, 0.44);
}

// Odanın alarm melodisi; boşsa bip. samples: dosya adı → AudioBuffer (yüklendiyse).
export function playMelody(context, notes, samples) {
  if (!notes.length) return playBeep(context);
  const start = context.currentTime;
  notes.forEach((note, index) => {
    const at = start + index * NOTE_STEP;
    const { file, rate } = sampleFor(note);
    const buffer = samples?.get(file);
    if (buffer) pianoNote(context, buffer, rate, at);
    else tone(context, noteFrequency(note), at, NOTE_LENGTH, { type: 'triangle', gain: 0.18 });
  });
}
