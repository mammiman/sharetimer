import React, { useEffect, useMemo, useRef, useState } from 'react';
import Track3D from './Track3D.jsx';
import { travelled } from './track.js';
import { stageWindow, stepState } from './f1.js';
import { formatTimer } from '../shared/timer.js';

// Ekran yenileme hızında akan saat. Alarm zamanlaması useClock'ta kalır (rAF arka planda durur).
function useFrameNow(now, running) {
  const [frame, setFrame] = useState(now);
  // Fark yalnız `now` değişince ölçülür; her çizimde ölçülürse saat yerinde sayar.
  const offset = useMemo(() => now - performance.now(), [now]);
  const latest = useRef(offset);
  latest.current = offset;
  useEffect(() => {
    if (!running) return undefined;
    let raf = requestAnimationFrame(function tick() {
      setFrame(performance.now() + latest.current);
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [running]);
  return running ? Math.max(frame, now) : now;
}

const length = ms => formatTimer({ mode: 'down', value: ms, startedAt: null }, 0);

// Ana sayfadaki akış şeridinin izleyici hali: aktif etap süre ilerledikçe dolar.
function StageBar({ rundown, activeItem, timer, fraction }) {
  const activeIndex = rundown.findIndex(item => item.id === activeItem);
  const single = rundown.length === 0;
  const [start, end] = stageWindow(rundown.length, activeIndex);
  const stages = single
    ? [{ id: 'timer', name: 'İlerleme', duration: timer.duration, state: 'active' }]
    : rundown.slice(start, end).map((item, i) => ({ ...item, state: stepState(start + i, activeIndex) }));

  return <ol className="stage-bar" aria-label="Etkinlik akışı">
    {stages.map(stage => <li key={stage.id} className={stage.state} aria-current={stage.state === 'active' ? 'step' : undefined}>
      <span className="stage-line" aria-hidden="true">
        <i style={{ transform: `scaleX(${stage.state === 'done' ? 1 : stage.state === 'active' ? fraction : 0})` }}/>
      </span>
      <span className="stage-name">{stage.name}</span>
      <span className="stage-dur">{single ? `%${Math.floor(fraction * 100)} · ${length(stage.duration)}` : length(stage.duration)}</span>
    </li>)}
  </ol>;
}

export default function StageProgress({ timer, now, rundown, activeItem, circuitId, flat, children }) {
  const frameNow = useFrameNow(now, timer.startedAt !== null);
  return <div className="stage-progress">
    {/* Zemin, gölge ve parlama yalnız koyu zeminde; yeşil perde, şeffaf ve açık temada sade çizim. */}
    <Track3D flat={flat} timer={timer} now={frameNow} circuitId={circuitId} label="Zamanlayıcı ilerlemesi"/>
    <div className="time-panel">{children}</div>
    <StageBar rundown={rundown} activeItem={activeItem} timer={timer} fraction={travelled(timer, frameNow) ?? 0}/>
  </div>;
}
