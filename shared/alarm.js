const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Alarm piyanosunun tuşları: C4'ten C6'ya, diyezler dahil.
export const NOTES = [4, 5].flatMap(octave => NAMES.map(name => name + octave)).concat('C6');
export const MAX_NOTES = 12;

const known = new Set(NOTES);

export function noteFrequency(note) {
  const index = NOTES.indexOf(note);
  return 440 * 2 ** ((index - NOTES.indexOf('A4')) / 12);
}

export function validNotes(notes) {
  return Array.isArray(notes) && notes.length <= MAX_NOTES && notes.every(note => known.has(note));
}

// Taslağa nota ekler; sınır doluysa aynı listeyi döndürür.
export function appendNote(notes, note) {
  return notes.length >= MAX_NOTES ? notes : [...notes, note];
}

export function sameNotes(left, right) {
  return left.length === right.length && left.every((note, index) => note === right[index]);
}

// Kayıtlı melodi değişince: taslak eski kayıtla aynıysa (dokunulmamışsa) yeni kaydı al.
export function syncDraft(draft, previousSaved, nextSaved) {
  return sameNotes(draft, previousSaved) ? nextSaved : draft;
}

export const PRESETS = [
  { name: 'Yükselen', notes: ['C5', 'E5', 'G5', 'C6'] },
  { name: 'Alçalan', notes: ['C6', 'G5', 'E5', 'C5'] },
  { name: 'Kapı zili', notes: ['E5', 'C5', 'E5', 'C5'] },
  { name: 'Üçlü uyarı', notes: ['A5', 'A5', 'A5'] },
  { name: 'Gong', notes: ['C4', 'G4', 'C5'] },
  { name: 'Neşeli', notes: ['C5', 'D5', 'E5', 'G5', 'E5', 'G5', 'C6'] },
];
