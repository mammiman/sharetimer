import test from 'node:test';
import assert from 'node:assert/strict';
import { NOTES, PRESETS, SAMPLE_FILES, appendNote, noteFrequency, sameNotes, sampleFor, syncDraft, validNotes } from '../shared/alarm.js';

test('piyano kayıtları: 9 dosya, her nota en yakın kayıttan çalar', () => {
  assert.deepEqual(SAMPLE_FILES, ['C4', 'Ds4', 'Fs4', 'A4', 'C5', 'Ds5', 'Fs5', 'A5', 'C6']);
  assert.deepEqual(sampleFor('C4'), { file: 'C4', rate: 1 });
  assert.deepEqual(sampleFor('D#5'), { file: 'Ds5', rate: 1 });
  const up = sampleFor('C#4');
  assert.equal(up.file, 'C4');
  assert.ok(Math.abs(up.rate - 2 ** (1 / 12)) < 1e-12);
  const down = sampleFor('D4');
  assert.equal(down.file, 'Ds4');
  assert.ok(Math.abs(down.rate - 2 ** (-1 / 12)) < 1e-12);
  for (const note of NOTES) {
    const { rate } = sampleFor(note);
    assert.ok(rate >= 2 ** (-1 / 12) - 1e-12 && rate <= 2 ** (1 / 12) + 1e-12, note);
  }
});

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