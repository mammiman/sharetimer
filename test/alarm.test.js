import test from 'node:test';
import assert from 'node:assert/strict';
import { NOTES, PRESETS, appendNote, noteFrequency, sameNotes, syncDraft, validNotes } from '../shared/alarm.js';

test('nota tablosu C4–C6, 25 nota', () => {
  assert.equal(NOTES.length, 25);
  assert.equal(NOTES[0], 'C4');
  assert.equal(NOTES.at(-1), 'C6');
  assert.ok(NOTES.includes('C#4') && NOTES.includes('A#5'));
});

test('frekanslar', () => {
  assert.equal(noteFrequency('A4'), 440);
  assert.ok(Math.abs(noteFrequency('C4') - 261.63) < 0.01);
  assert.ok(Math.abs(noteFrequency('C6') - 1046.5) < 0.01);
});

test('validNotes', () => {
  assert.equal(validNotes([]), true);
  assert.equal(validNotes(['C5', 'E5', 'G5']), true);
  assert.equal(validNotes(Array(12).fill('C5')), true);
  assert.equal(validNotes(Array(13).fill('C5')), false);
  assert.equal(validNotes(['H9']), false);
  assert.equal(validNotes(['B3']), false);
  assert.equal(validNotes('C5'), false);
  assert.equal(validNotes([5]), false);
});

test('örnek melodiler geçerli ve adlı', () => {
  assert.deepEqual(PRESETS.map(preset => preset.name), ['Yükselen', 'Alçalan', 'Kapı zili', 'Üçlü uyarı', 'Gong', 'Neşeli']);
  for (const preset of PRESETS) assert.ok(preset.notes.length > 0 && validNotes(preset.notes), preset.name);
});

test('appendNote 12 notada durur ve listeyi değiştirmez', () => {
  const draft = ['C5'];
  assert.deepEqual(appendNote(draft, 'E5'), ['C5', 'E5']);
  assert.deepEqual(draft, ['C5']);
  const full = Array(12).fill('C5');
  assert.equal(appendNote(full, 'E5'), full);
});
test('sameNotes sırayı ve uzunluğu karşılaştırır', () => {
  assert.equal(sameNotes(['C5', 'E5'], ['C5', 'E5']), true);
  assert.equal(sameNotes(['C5', 'E5'], ['E5', 'C5']), false);
  assert.equal(sameNotes(['C5'], ['C5', 'E5']), false);
});

test('syncDraft dokunulmamış taslağı yeni kayda çeker, düzenleneni korur', () => {
  const previous = ['C5'];
  const next = ['C4', 'G4', 'C5'];
  assert.deepEqual(syncDraft(['C5'], previous, next), next);
  assert.deepEqual(syncDraft(['C5', 'E5'], previous, next), ['C5', 'E5']);
});