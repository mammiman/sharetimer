import test from 'node:test';
import assert from 'node:assert/strict';
import { isChequered, isFinalSeconds, isLightColor, racePhase, shouldStartLights } from '../src/f1.js';

const down = (value, startedAt = null, duration = 100_000) => ({ mode: 'down', duration, value, startedAt });
test('racePhase eşikleri', () => {
  assert.equal(racePhase(down(60_000), 0), 'green');
  assert.equal(racePhase(down(50_000), 0), 'yellow');
  assert.equal(racePhase(down(20_000), 0), 'yellow');
  assert.equal(racePhase(down(19_999), 0), 'red');
  assert.equal(racePhase(down(60_000, 1000), 51_000), 'red'); // çalışırken zaman ilerler
});
test('racePhase yalnız geri sayımda', () => {
  assert.equal(racePhase({ ...down(5000), mode: 'up' }, 0), null);
  assert.equal(racePhase({ ...down(5000), mode: 'clock' }, 0), null);
  assert.equal(racePhase(down(0, null, 0), 0), null);
});
test('isFinalSeconds', () => {
  assert.equal(isFinalSeconds(down(10_000), 0), true);
  assert.equal(isFinalSeconds(down(10_001), 0), false);
  assert.equal(isFinalSeconds(down(0), 0), false);
  assert.equal(isFinalSeconds({ ...down(5000), mode: 'up' }, 0), false);
});
test('isChequered', () => {
  assert.equal(isChequered(down(0), 0), true);
  assert.equal(isChequered(down(5000, 0), 5000), true);
  assert.equal(isChequered(down(5000), 0), false);
  assert.equal(isChequered(down(0, null, 0), 0), false);
  assert.equal(isChequered({ ...down(0), mode: 'up' }, 0), false);
});
test('shouldStartLights', () => {
  assert.equal(shouldStartLights(down(5000), down(5000, 1)), true);
  assert.equal(shouldStartLights(undefined, down(5000, 1)), false);
  assert.equal(shouldStartLights(null, down(5000, 1)), false);
  assert.equal(shouldStartLights(down(5000, 1), down(5000, 1)), false);
  assert.equal(shouldStartLights({ ...down(0), mode: 'up' }, { ...down(0, 1), mode: 'up' }), false);
});
test('isLightColor', () => {
  assert.equal(isLightColor('#f1f3f8'), true);
  assert.equal(isLightColor('#ffe8f6'), true);
  assert.equal(isLightColor('#15131e'), false);
  assert.equal(isLightColor('#0b0b0d'), false);
  assert.equal(isLightColor(''), false);
  assert.equal(isLightColor('transparent'), false);
  assert.equal(isLightColor(undefined), false);
});
