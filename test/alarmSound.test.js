import test from 'node:test';
import assert from 'node:assert/strict';
import { playBeep, playMelody } from '../src/alarmSound.js';

// Web Audio'nun yalnızca çağrıları kaydeden küçük bir taklidi.
function recorder() {
  const tones = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  return {
    tones,
    currentTime: 10,
    destination: {},
    createGain: () => ({ gain: param(), connect: target => target }),
    createOscillator() {
      const tone = { frequency: param(), type: 'sine', connect: target => target,
        start(at) { tone.start = at; }, stop(at) { tone.stop = at; } };
      tones.push(tone);
      return tone;
    },
  };
}

test('boş melodi varsayılan bip çalar', () => {
  const context = recorder();
  playMelody(context, []);
  assert.equal(context.tones.length, 1);
  assert.equal(context.tones[0].frequency.value, 740);
});

test('playBeep 740 Hz, 0,44 sn', () => {
  const context = recorder();
  playBeep(context);
  assert.equal(context.tones[0].start, 10);
  assert.ok(Math.abs(context.tones[0].stop - 10.44) < 1e-9);
});

test('melodi notaları 0,34 sn arayla sırayla çalar', () => {
  const context = recorder();
  playMelody(context, ['A4', 'C5', 'A5']);
  assert.deepEqual(context.tones.map(tone => Math.round(tone.frequency.value * 100) / 100), [440, 523.25, 880]);
  assert.deepEqual(context.tones.map(tone => Math.round(tone.start * 100) / 100), [10, 10.34, 10.68]);
  assert.ok(context.tones.every(tone => tone.type === 'triangle'));
  assert.ok(Math.abs(context.tones[0].stop - 10.3) < 1e-9);
});
