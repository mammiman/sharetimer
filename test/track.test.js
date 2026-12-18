import test from 'node:test';
import assert from 'node:assert/strict';
import { pickCircuit, trackGeometry, smoothGeometry, pointAt, travelled, crossings } from '../src/track.js';
import { CIRCUITS } from '../src/circuits.js';

test('pickCircuit follows the duration bands', () => {
  assert.equal(pickCircuit(60_000).id, 'at-1969');
  assert.equal(pickCircuit(180_000).id, 'at-1969');
  assert.equal(pickCircuit(180_001).id, 'it-1922');
  assert.equal(pickCircuit(30 * 60_000).id, 'gb-1948');
  assert.equal(pickCircuit(60 * 60_000).id, 'jp-1962');
  assert.equal(pickCircuit(100 * 3_600_000).id, 'sg-2008');
});
test('pickCircuit honours a chosen circuit', () => {
  assert.equal(pickCircuit(60_000, 'tr-2005').id, 'tr-2005');
  assert.equal(pickCircuit(60_000, '').id, 'at-1969');
  assert.equal(pickCircuit(60_000, 'yok').id, 'at-1969');
});
test('CIRCUITS data is well formed', () => {
  assert.equal(CIRCUITS.length, 40);
  assert.equal(new Set(CIRCUITS.map(c => c.id)).size, 40);
  for (const c of CIRCUITS) {
    assert.ok(c.pts.length > 50);
    assert.ok(c.pts.every(([x, y]) => Number.isInteger(x) && x >= 0 && x <= 1000 && y >= 0 && y <= c.h));
  }
  assert.equal(CIRCUITS[11].name, 'SİNGAPUR');
});
test('pointAt starts and ends on the start line', () => {
  const g = trackGeometry(CIRCUITS[0]);
  assert.deepEqual(pointAt(g, 0), CIRCUITS[0].pts[0]);
  assert.deepEqual(pointAt(g, 1).map(Math.round), CIRCUITS[0].pts[0]);
  assert.deepEqual(pointAt(g, -1), pointAt(g, 0));
  assert.ok(g.d.startsWith('M') && g.d.endsWith('Z'));
});
test('travelled fraction per mode', () => {
  assert.equal(travelled({ mode: 'down', duration: 100_000, value: 25_000, startedAt: null }, 0), 0.75);
  assert.equal(travelled({ mode: 'up', duration: 100_000, value: 25_000, startedAt: null }, 0), 0.25);
  assert.equal(travelled({ mode: 'up', duration: 100_000, value: 500_000, startedAt: null }, 0), 1);
  assert.equal(travelled({ mode: 'clock', duration: 100_000, value: 0, startedAt: null }, 0), null);
  assert.equal(travelled({ mode: 'down', duration: 0, value: 0, startedAt: null }, 0), null);
});

test('only Suzuka crosses over itself; the later branch goes over', () => {
  const found = CIRCUITS.filter(circuit => crossings(smoothGeometry(circuit)).length > 0);
  assert.deepEqual(found.map(circuit => circuit.id), ['jp-1962']);
  const [[under, over]] = crossings(smoothGeometry(found[0]));
  assert.ok(under < over);
});
