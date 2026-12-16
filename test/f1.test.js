import test from 'node:test';
import assert from 'node:assert/strict';
import { stageWindow, stepState, isChequered, isFinalSeconds, isLightColor, racePhase, startLightsOffset, GREEN_MS } from '../src/f1.js';
import { START_LEAD_MS } from '../shared/timer.js';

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
const run = (startedAt, mode = 'down') => ({ mode, duration: 30_000, value: 30_000, startedAt });
test('startLightsOffset penceresi', () => {
  assert.equal(startLightsOffset(run(10_000), 10_000 - START_LEAD_MS - 1), null);
  assert.equal(startLightsOffset(run(10_000), 10_000 - START_LEAD_MS), 0);
  assert.equal(startLightsOffset(run(10_000), 10_000), START_LEAD_MS);
  assert.equal(startLightsOffset(run(10_000), 10_000 + GREEN_MS - 1), START_LEAD_MS + GREEN_MS - 1);
  assert.equal(startLightsOffset(run(10_000), 10_000 + GREEN_MS), null);
  assert.equal(startLightsOffset(run(null), 0), null);
  assert.equal(startLightsOffset(run(10_000, 'up'), 9_500), null);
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

test('stepState marks rundown steps', () => {
  assert.equal(stepState(0, 1), 'done');
  assert.equal(stepState(1, 1), 'active');
  assert.equal(stepState(2, 1), 'upcoming');
  assert.equal(stepState(0, -1), 'upcoming');
  assert.equal(stepState(3, -1), 'upcoming');
});

test('stageWindow keeps the active step visible', () => {
  assert.deepEqual(stageWindow(3, 2), [0, 3]);
  assert.deepEqual(stageWindow(12, -1), [0, 5]);
  assert.deepEqual(stageWindow(12, 6), [5, 10]);
  assert.deepEqual(stageWindow(12, 11), [7, 12]);
  assert.deepEqual(stageWindow(0, -1), [0, 0]);
});
