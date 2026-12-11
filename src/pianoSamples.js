import { SAMPLE_FILES } from '../shared/alarm.js';

const loads = new WeakMap();

// Piyano kayıtlarını bu ses bağlamı için bir kez indirir ve çözer.
// Sonuç: dosya adı → AudioBuffer. İnmeyen kayıtlar haritada olmaz, o notalar sentezle çalar.
export function loadPiano(context) {
  if (!loads.has(context)) {
    loads.set(context, Promise.all(SAMPLE_FILES.map(async file => {
      try {
        const response = await fetch('/piano/' + file + '.mp3');
        if (!response.ok) return null;
        return [file, await context.decodeAudioData(await response.arrayBuffer())];
      } catch {
        return null;
      }
    })).then(entries => new Map(entries.filter(Boolean))));
  }
  return loads.get(context);
}
