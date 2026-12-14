import React, { useEffect, useRef, useState } from 'react';
import { Play, Save, Trash2, Undo2 } from 'lucide-react';
import { MAX_NOTES, NOTES, PRESETS, appendNote, sameNotes as same, syncDraft } from '../shared/alarm.js';
import { playMelody } from './alarmSound.js';
import { loadPiano } from './pianoSamples.js';

const whiteKeys = NOTES.filter(note => !note.includes('#'));
const sharpOf = note => NOTES.includes(note[0] + '#' + note.slice(1)) ? note[0] + '#' + note.slice(1) : null;

export function AlarmPiano({ room }) {
  const saved = room.state.alarm?.notes ?? [];
  const [draft, setDraft] = useState(saved);
  const lastSaved = useRef(saved);
  const audio = useRef(null);

  // Kayıtlı melodi başka yerden değişirse ve taslak dokunulmamışsa taslağı güncelle.
  useEffect(() => {
    const previous = lastSaved.current;
    if (same(saved, previous)) return;
    lastSaved.current = saved;
    setDraft(current => syncDraft(current, previous, saved));
  }, [saved]);

  useEffect(() => () => {
    audio.current?.close().catch(() => {});
    audio.current = null;
  }, []);

  function context() {
    const AudioConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioConstructor) return null;
    try {
      audio.current ??= new AudioConstructor();
    } catch {
      return null;
    }
    return audio.current;
  }

  // Kutuya ilk dokunuşta kayıtları indirmeye başla; tuş bırakılana kadar hazır olabilir.
  function preload() {
    const current = context();
    if (current) loadPiano(current);
  }

  function play(notes) {
    const current = context();
    if (!current) return;
    Promise.all([current.resume(), loadPiano(current)])
      .then(([, samples]) => playMelody(current, notes, samples)).catch(() => {});
  }

  function press(note) {
    play([note]);
    setDraft(current => appendNote(current, note));
  }

  function key(note) {
    // click, kaydırma (pan) sonrasında tetiklenmez; klavyeyle de çalışır.
    return <button key={note} type="button" aria-label={note} onClick={() => press(note)} onKeyDown={event => {
      // Basılı tutulan Enter/Boşluk notayı tekrar tekrar eklemesin.
      if (event.repeat) event.preventDefault();
    }}>{note.startsWith('C') && !note.includes('#') ? <span>{note}</span> : null}</button>;
  }

  return <section className="panel alarm-panel" onPointerDownCapture={preload}>
    <h2>Alarm</h2>
    <div className="alarm-draft" aria-live="polite">
      {draft.length ? draft.map((note, index) => <span key={index} className="chip">{note}</span>) : <span className="muted">Varsayılan bip</span>}
      <span className="alarm-count">{draft.length}/{MAX_NOTES}</span>
    </div>
    <div className="preset-row" role="group" aria-label="Örnek melodiler">
      {PRESETS.map(preset => <button key={preset.name} type="button" onClick={() => {
        setDraft(preset.notes);
        play(preset.notes);
      }}>{preset.name}</button>)}
    </div>
    <div className="piano" role="group" aria-label="Piyano">
      {whiteKeys.map(note => {
        const sharp = sharpOf(note);
        return <div key={note} className="piano-white">
          {key(note)}
          {sharp && <div className="piano-black">{key(sharp)}</div>}
        </div>;
      })}
    </div>
    <div className="button-row alarm-actions">
      <button type="button" onClick={() => play(draft)}><Play size={16} strokeWidth={1.5}/> Dinle</button>
      <button type="button" disabled={!draft.length} onClick={() => setDraft(draft.slice(0, -1))}><Undo2 size={16} strokeWidth={1.5}/> Geri al</button>
      <button type="button" disabled={!draft.length} onClick={() => setDraft([])}><Trash2 size={16} strokeWidth={1.5}/> Temizle</button>
      <button type="button" className="primary" disabled={same(draft, saved)} onClick={() => room.send('alarm:update', { notes: draft })}><Save size={16} strokeWidth={1.5}/> Kaydet</button>
    </div>
    <p className="muted credit">Piyano sesleri: Salamander Grand Piano, Alexander Holm (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>)</p>
  </section>;
}
