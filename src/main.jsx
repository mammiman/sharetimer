import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import {
  ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clipboard, Eye,
  ListOrdered, Maximize, MessageSquare, Monitor, Music, Pause, Play, Plus,
  RotateCcw, Share2, SlidersHorizontal, Timer, Trash2, Volume2, X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Capacitor } from '@capacitor/core';
import { Share as NativeShare } from '@capacitor/share';
import { formatTimer, MAX_MS, themes, timerValue } from '../shared/timer.js';
import { useClock, useRoom } from './useRoom.js';
import { racePhase, isFinalSeconds, isChequered, isLightColor, startLightsOffset, stepState } from './f1.js';
import { StartLights, reducedMotion } from './StartLights.jsx';
import { playBeep, playMelody } from './alarmSound.js';
import RaceTrack from './RaceTrack.jsx';
import { AlarmPiano } from './AlarmPiano.jsx';
import { loadPiano } from './pianoSamples.js';
import './style.css';

const themeNames = ['Gece', 'Lavanta', 'Kar', 'Mercan', 'Okyanus', 'Orman', 'Kehribar', 'Neon', 'Arduvaz', 'Gece mavisi', 'Pembe'];
const tokenKey = id => 'sharetimer:controller:' + id;
const modes = { down: 'Geri sayım', up: 'İleri sayım', clock: 'Güncel saat' };
const roomsKey = 'sharetimer:rooms';

// Android uygulamasında mobil arayüz. Tarayıcıda denemek için adrese ?app ekle.
const isApp = (() => {
  if (Capacitor.isNativePlatform()) return true;
  try {
    if (new URLSearchParams(location.search).has('app')) sessionStorage.setItem('sharetimer:app', '1');
    return sessionStorage.getItem('sharetimer:app') === '1';
  } catch {
    return false;
  }
})();
if (isApp) document.documentElement.classList.add('app');

async function request(path, options) {
  const response = await fetch('/api' + path, options);
  const data = await response.json();
  if (!response.ok) throw Error(data.error ?? 'İşlem tamamlanamadı');
  return data;
}

function savedRooms() {
  try {
    const list = JSON.parse(localStorage.getItem(roomsKey));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function storeRooms(list) {
  try { localStorage.setItem(roomsKey, JSON.stringify(list.slice(0, 20))); } catch {}
}

function rememberRoom({ id, code }) {
  storeRooms([{ id, code, at: Date.now() }, ...savedRooms().filter(room => room.id !== id)]);
}

async function createRoom(proKey = '') {
  const room = await request('/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ proKey }) });
  localStorage.setItem(tokenKey(room.id), room.controllerToken);
  rememberRoom(room);
  location.assign('/controller/' + room.id);
}

function Brand() {
  return <a className="brand" href="/">
    <span className="brand-mark" aria-hidden="true"><i/><i/><i/></span>
    ShareTimer
  </a>;
}

function Modal({ title, close, children }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} onCancel={close} onClick={event => { if (event.target === dialog.current) close(); }}>
    <div className="dialog-body">
      <div className="section-head"><h2>{title}</h2><button className="icon" aria-label="Kapat" onClick={close}><X size={16} strokeWidth={1.5}/></button></div>
      {children}
    </div>
  </dialog>;
}

function JoinForm({ initial = '', autoFocus = true }) {
  const [code, setCode] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function join(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { id } = await request('/rooms/code/' + code);
      location.assign('/viewer/' + id);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }
  return <form className="stack" onSubmit={join}>
    <label>6 haneli oda kodu<input className="code-input" autoFocus={autoFocus} inputMode="numeric" autoComplete="off" required pattern="[0-9]{6}" maxLength={6} placeholder="000000" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))}/></label>
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={busy}>Odaya katıl</button>
  </form>;
}

const previewSteps = [
  { id: 'open', name: 'Açılış ve karşılama', duration: 300_000 },
  { id: 'talk', name: 'Ana konuşma', duration: 1_200_000 },
  { id: 'qa', name: 'Soru ve cevap', duration: 600_000 },
];

function StagePreview() {
  const [active, setActive] = useState(0);
  const [timer, setTimer] = useState({ mode: 'down', duration: 300_000, value: 300_000, startedAt: null });
  const now = useClock(null, timer.startedAt !== null);
  const value = timerValue(timer, now);
  const running = timer.startedAt !== null && value > 0;
  const phase = racePhase(timer, now);
  const digits = formatTimer(timer, now);

  function toggle() {
    const time = Date.now();
    setTimer({
      ...timer,
      value: running ? timerValue(timer, time) : value || timer.duration,
      startedAt: running ? null : time,
    });
  }

  function selectStep(index) {
    const step = previewSteps[index];
    setActive(index);
    setTimer({ mode: 'down', duration: step.duration, value: step.duration, startedAt: null });
  }

  return <div className="stage-preview">
    <div className="preview-head">
      <span className="preview-room">Oda <b>482910</b></span>
      <span className="status ok"><i/>Bağlı · 12 ms</span>
    </div>
    <div className={'preview-screen' + (phase ? ' phase-' + phase : '')}>
      <RaceTrack timer={timer} now={now} label="Sahne önizleme ilerlemesi">
        <div className="preview-digits">{digits}</div>
      </RaceTrack>
      <div className="preview-bar">
        <span className="preview-step-label">{previewSteps[active].name}</span>
        <div className="button-row">
          <button type="button" className="primary compact-btn" onClick={toggle}>
            {running ? <Pause size={16} strokeWidth={1.5}/> : <Play size={16} strokeWidth={1.5}/>}
            {running ? 'Duraklat' : 'Önizlemeyi başlat'}
          </button>
          <button type="button" className="icon compact-btn" aria-label="Sıfırla" onClick={() => setTimer({ ...timer, startedAt: null, value: timer.duration })}>
            <RotateCcw size={16} strokeWidth={1.5}/>
          </button>
        </div>
      </div>
    </div>
    <div className="preview-rundown" role="group" aria-label="Örnek akış adımları">
      {previewSteps.map((step, index) => <button
        key={step.id}
        type="button"
        className={'preview-row ' + stepState(index, active)}
        aria-pressed={active === index}
        onClick={() => selectStep(index)}>
        <span className="mono-num">{String(index + 1).padStart(2, '0')}</span>
        <span className="step-dot" aria-hidden="true"/>
        <span className="preview-row-name">{step.name}</span>
        <span className="mono-num">{formatTimer({ mode: 'down', value: step.duration, startedAt: null }, 0)}</span>
      </button>)}
    </div>
  </div>;
}

const savedAt = new Intl.DateTimeFormat('tr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Landing() {
  const [join, setJoin] = useState(false);
  const [proKey, setProKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rooms, setRooms] = useState(savedRooms);

  async function create(accessKey = '') {
    setBusy(true);
    setError('');
    try {
      await createRoom(accessKey);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  function forget(id) {
    const next = rooms.filter(room => room.id !== id);
    storeRooms(next);
    setRooms(next);
  }

  return <>
    <header className="top-shell">
      <div className="wrap top">
        <Brand/>
        <nav className="top-nav" aria-label="Ana menü">
          <a className="nav-link" href="#ozellikler">Özellikler</a>
          <button type="button" className="nav-link" onClick={() => setJoin(true)}>Kod ile katıl</button>
          <button type="button" className="primary nav-btn" disabled={busy} onClick={() => create()}>Zamanlayıcı oluştur</button>
        </nav>
      </div>
    </header>
    <main className="wrap landing">
      <section className="hero-split">
        <div className="hero-copy">
          <div className="hero-kicker"><span className="sig-dot" aria-hidden="true"/>Kayıt gerektirmeyen canlı senkron</div>
          <h1>Her ekranda aynı saniyeyi gösteren sahne sayacı</h1>
          <p className="hero-sub">Odayı açın, bağlantıyı veya altı haneli kodu paylaşın. Konuşmacı, reji ve yayın ekranları hesap açmadan aynı anda akar</p>
          <div className="hero-actions">
            <button className="primary hero-btn" disabled={busy} onClick={() => create()}>Zamanlayıcı oluştur</button>
            <button className="hero-btn" onClick={() => setJoin(true)}>Kod ile katıl</button>
          </div>
          {error && <p role="alert" className="error">{error}</p>}
        </div>
        <div className="hero-visual" aria-label="Etkileşimli sahne önizlemesi">
          <StagePreview/>
        </div>
      </section>

      {rooms.length > 0 && <section className="recent-section" aria-labelledby="recent-heading">
        <div className="section-bar">
          <h2 id="recent-heading">Son odalar</h2>
          <span className="muted-meta">Bu tarayıcıda oluşturuldu</span>
        </div>
        <ul className="recent-grid">
          {rooms.slice(0, 6).map(room => <li key={room.id}>
            <a href={'/controller/' + room.id}>
              <span className="recent-code">Oda <b>{room.code}</b></span>
              <span className="recent-date">{savedAt.format(room.at)}</span>
            </a>
            <button type="button" className="icon ghost-btn" aria-label={'Oda ' + room.code + ' kaydını sil'} onClick={() => forget(room.id)}>
              <X size={16} strokeWidth={1.5}/>
            </button>
          </li>)}
        </ul>
      </section>}

      <section className="bento-features" id="ozellikler" aria-label="Özellikler">
        <article className="feature-card feature-wide">
          <h2>Yayın ve sahne çıkışları</h2>
          <p>İzleyici adresini OBS içine şeffaf katman veya yeşil perde olarak ekleyin ya da diğer pencerelerin üstünde duran mini sayacı açın. Konuşmacıya gönderdiğiniz anlık sahne mesajları ve flaş uyarıları gecikmeden ekrana düşer</p>
          <div className="compat-row" aria-label="Uyumlu ortamlar">
            <span>OBS Studio</span><span>Zoom</span><span>Google Meet</span><span>YouTube Live</span><span>Stoat</span>
          </div>
        </article>
        <article className="feature-card">
          <h2>Kalkış ışıkları ve pist</h2>
          <p>Geri sayım başlarken 1,2 saniyelik beşli ışık sekansı tüm ekranları aynı başlangıç anına kilitler ve süreye göre seçilen 12 pistte ilerlemeyi gösterir</p>
        </article>
        <article className="feature-card">
          <h2>12 notalık piyano alarmı</h2>
          <p>Süre bittiğinde tüm izleyicilerde aynı anda çalan uyarıyı gerçek Salamander Grand Piano kayıtları üzerinden kendi melodinizle kaydedin</p>
        </article>
      </section>

      <footer className="site-footer">
        <Brand/>
        <div className="footer-actions">
          <button type="button" className="nav-link" onClick={() => setJoin(true)}>Kod ile katıl</button>
          <details className="pro-disclosure">
            <summary>Pro erişimi</summary>
            <form className="pro-popover stack" onSubmit={event => { event.preventDefault(); create(proKey); }}>
              <label>Pro anahtarı<input type="password" required value={proKey} onChange={event => setProKey(event.target.value)}/></label>
              <button className="primary" disabled={busy}>Pro oda oluştur</button>
            </form>
          </details>
        </div>
      </footer>
    </main>
    {join && <Modal title="Odaya katıl" close={() => setJoin(false)}><JoinForm/></Modal>}
  </>;
}

function MobileHome() {
  const [rooms, setRooms] = useState(savedRooms);
  const [proKey, setProKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function create(accessKey = '') {
    setBusy(true);
    setError('');
    try {
      await createRoom(accessKey);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }
  function forget(id) {
    const next = rooms.filter(room => room.id !== id);
    storeRooms(next);
    setRooms(next);
  }
  return <div className="app-screen">
    <header className="app-bar"><Brand/></header>
    <main className="app-content stack">
      <section className="app-card app-hero">
        <h1>Yeni sahne sayacı</h1>
        <p className="muted">Odayı açın ve altı haneli kodu paylaşın. Tüm ekranlar aynı anda akar</p>
        <button className="primary big" disabled={busy} onClick={() => create()}><Plus size={16} strokeWidth={1.5}/> Zamanlayıcı oluştur</button>
        {error && <p role="alert" className="error">{error}</p>}
      </section>
      <section className="app-card">
        <h2 className="app-card-title">Koda katıl</h2>
        <JoinForm autoFocus={false}/>
      </section>
      {rooms.length > 0 && <section>
        <h2 className="list-title">Son odalar</h2>
        <ul className="room-list">{rooms.map(room => <li key={room.id}>
          <a href={'/controller/' + room.id}>
            <span><strong>Oda {room.code}</strong><small>{savedAt.format(room.at)}</small></span>
            <ChevronRight size={16} strokeWidth={1.5}/>
          </a>
          <button className="icon ghost" aria-label={'Oda ' + room.code + ' listeden kaldır'} onClick={() => forget(room.id)}><X size={16} strokeWidth={1.5}/></button>
        </li>)}</ul>
      </section>}
      <details className="app-pro"><summary>Pro erişimi</summary>
        <form className="stack" onSubmit={event => { event.preventDefault(); create(proKey); }}>
          <label>Pro anahtarı<input type="password" required value={proKey} onChange={event => setProKey(event.target.value)}/></label>
          <button disabled={busy}>Pro oda oluştur</button>
        </form>
      </details>
    </main>
  </div>;
}

function Status({ room }) {
  return <span className={'status ' + (room.online ? 'ok' : '')}><i/>{room.online ? 'Bağlı' + (room.latency === null ? '' : ' · ' + room.latency + ' ms') : 'Bağlantı bekleniyor'}</span>;
}

function OverlayLink({ id, compact = false, variant }) {
  const href = '/overlay/' + id;
  const linkOnly = variant === 'link';
  return <a className={linkOnly ? 'nav-link' : compact ? 'button icon' : 'button'} href={href} target="_blank" rel="noreferrer"
    aria-label="Mini sayaç aç" onClick={event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const popup = window.open(href, '_blank', 'popup,width=420,height=230');
      if (!popup) return;
      popup.opener = null;
      event.preventDefault();
    }}>{linkOnly ? 'Mini sayaç' : <><Monitor size={16} strokeWidth={1.5}/>{compact ? '' : 'Mini sayaç'}</>}</a>;
}

function ClockDisplay({ room, overlay }) {
  const { timer, appearance } = room.state;
  const now = useClock(room.clock, timer.startedAt !== null || timer.mode === 'clock');
  const [flash, setFlash] = useState(false);
  // Işıklar yalnız "silahlanmış" startedAt için gösterilir: gördüğümüz startedAt en az 200 ms ileride ise.
  // Devam ettirmede startedAt ≈ now olduğundan silahlanmaz.
  const armedStart = useRef(null);
  const syncedNow = performance.now() + room.clock.current.offset;
  if (timer.startedAt !== null && timer.startedAt - syncedNow >= 200) armedStart.current = timer.startedAt;
  const [audioEnabled, setAudioEnabled] = useState(false);
  const audio = useRef(null);
  const seen = useRef(new Set());
  const flashTimeout = useRef(null);
  const { signal } = room.state;
  const endAt = timer.mode === 'down' && timer.startedAt !== null ? timer.startedAt + timer.value : null;

  const [pip, setPip] = useState(null);
  const [pipError, setPipError] = useState('');
  const pipWindow = useRef(null);

  async function pinOverlay() {
    try {
      const pinned = await window.documentPictureInPicture.requestWindow({ width: 420, height: 230 });
      pipWindow.current = pinned;
      pinned.document.title = 'ShareTimer · Mini sayaç';
      pinned.document.documentElement.lang = 'tr';
      for (const sheet of document.querySelectorAll('style, link[rel="stylesheet"]')) {
        const copy = pinned.document.importNode(sheet, true);
        if (sheet instanceof HTMLLinkElement) copy.href = sheet.href;
        pinned.document.head.append(copy);
      }
      pinned.addEventListener('pagehide', () => {
        pipWindow.current = null;
        setPip(null);
      }, { once: true });
      setPipError('');
      setPip(pinned.document.body);
    } catch {
      setPipError('Üstte sabitleme açılamadı');
    }
  }

  async function enableAudio() {
    const AudioConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioConstructor) return;
    audio.current ??= new AudioConstructor();
    try {
      await audio.current.resume();
      setAudioEnabled(true);
      loadPiano(audio.current).then(loaded => { pianoSamples.current = loaded; });
    } catch {
      setAudioEnabled(false);
    }
  }

  useEffect(() => () => {
    clearTimeout(flashTimeout.current);
    pipWindow.current?.close();
    audio.current?.close().catch(() => {});
  }, []);

  const alarmNotes = useRef([]);
  const pianoSamples = useRef(null);
  alarmNotes.current = room.state.alarm?.notes ?? [];
  const countdownNear = endAt !== null && now >= endAt - 950;
  useEffect(() => {
    const schedule = (at, kind) => {
      if (at === null || at === undefined || seen.current.has(at)) return;
      const delay = at - (performance.now() + room.clock.current.offset);
      if (delay < -1500) return;
      return setTimeout(() => {
        if (seen.current.has(at)) return;
        seen.current.add(at);
        if (seen.current.size > 40) seen.current.delete(seen.current.values().next().value);
        clearTimeout(flashTimeout.current);
        setFlash(true);
        flashTimeout.current = setTimeout(() => setFlash(false), 850);
        const context = audio.current;
        if (context?.state !== 'running') return;
        if (kind === 'cue') playBeep(context);
        else playMelody(context, alarmNotes.current, pianoSamples.current);
      }, Math.max(0, delay));
    };
    const cue = schedule(signal?.at, signal?.kind ?? 'end');
    const countdown = countdownNear ? schedule(endAt, 'end') : undefined;
    return () => {
      clearTimeout(cue);
      clearTimeout(countdown);
    };
  }, [signal?.at, signal?.kind, endAt, countdownNear, room.clock]);
  const [bg, fg] = themes[appearance.theme];
  const defaultDark = appearance.output === 'normal' && !appearance.bg && appearance.theme === 'gece';
  const background = appearance.output === 'transparent' ? 'transparent' : appearance.output === 'chroma' ? '#00ff00' : defaultDark ? '#0f1117' : appearance.bg || bg;
  const phase = racePhase(timer, now);
  const chroma = appearance.output === 'chroma';
  const lightBg = !chroma && appearance.output !== 'transparent' && isLightColor(background);
  const viewerClass = ['viewer', defaultDark && 'viewer-default', overlay && 'mini-viewer', flash && 'flash', chroma && 'out-chroma', lightBg && 'light-bg', phase && `phase-${phase}`,
    isFinalSeconds(timer, now) && 'final', isChequered(timer, now) && 'chequered'].filter(Boolean).join(' ');
  const lightsOffset = armedStart.current === timer.startedAt && startLightsOffset(timer, now) !== null && !reducedMotion() ? startLightsOffset(timer, now) : null;
  const digitsEl = <div className="viewer-digits" style={{ '--digits': formatTimer(timer, now).length }}>{formatTimer(timer, now)}</div>;
  const screen = <main className={viewerClass} style={{ '--viewer-bg': background, '--viewer-fg': appearance.fg || (defaultDark ? '#eef0f5' : fg) }}>
    {lightsOffset !== null && <StartLights key={timer.startedAt} startedAt={timer.startedAt} offset={lightsOffset}/>}
    <div className="viewer-content">
      {appearance.progress && timer.mode !== 'clock' && !overlay ? <RaceTrack timer={timer} now={now} label="Zamanlayıcı ilerlemesi">{digitsEl}</RaceTrack> : <>
        {digitsEl}
        {appearance.progress && timer.mode !== 'clock' && <progress aria-label="Zamanlayıcı ilerlemesi" max={timer.duration} value={timerValue(timer, now)}/>}
      </>}
      {room.state.message && <p role="status" className={room.state.message.large ? 'cue large' : 'cue'}>{room.state.message.text}</p>}
    </div>
    <div className="viewer-bar"><Status room={room}/><div className="button-row">
      {isApp && <button className="icon" aria-label="Geri" onClick={() => history.length > 1 ? history.back() : location.assign('/')}><ChevronLeft size={16} strokeWidth={1.5}/></button>}
      {!overlay && !isApp && <OverlayLink id={room.state.id} compact/>}
      {overlay && window.documentPictureInPicture && !pip && <button onClick={pinOverlay}><Monitor size={16} strokeWidth={1.5}/> Üstte tut</button>}
      <button onClick={enableAudio} disabled={audioEnabled}><Volume2 size={16} strokeWidth={1.5}/> {audioEnabled ? 'Ses açık' : 'Sesi aç'}</button>
      {!overlay && !isApp && <button className="icon" aria-label="Tam ekran" onClick={() => {
        const change = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
        change?.catch(() => {});
      }}><Maximize size={16} strokeWidth={1.5}/></button>}
    </div></div>
    {pipError && <p role="alert" className="pip-error">{pipError}</p>}
  </main>;

  return pip ? <>
    <main className="center"><button onClick={() => pipWindow.current?.close()}>Mini sayacı bu pencereye al</button></main>
    {createPortal(screen, pip)}
  </> : screen;
}

function Share({ state, close }) {
  const url = location.origin + '/viewer/' + state.id;
  const [qr, setQr] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(url, { width: 208, margin: 2 }).then(image => {
      if (alive) setQr(image);
    }).catch(() => { if (alive) setNotice('QR kod oluşturulamadı'); });
    return () => { alive = false; };
  }, [url]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Bağlantı kopyalandı');
    } catch {
      const input = document.querySelector('#viewer-link');
      input.select();
      setNotice(document.execCommand('copy') ? 'Bağlantı kopyalandı' : 'Bağlantıyı seçili alandan kopyalayın');
    }
  }
  return <Modal title="Odayı paylaş" close={close}><div className="share-body">
    {qr && <img src={qr} alt="İzleyici bağlantısı QR kodu" width="180" height="180"/>}
    <div><span className="muted">Oda kodu</span><div className="room-code">{state.code}</div></div>
    <label>İzleyici bağlantısı<input id="viewer-link" value={url} readOnly onFocus={event => event.target.select()}/></label>
    {isApp && <button className="primary" onClick={() => NativeShare.share({
      title: 'ShareTimer', text: 'ShareTimer odasına katıl. Oda kodu: ' + state.code, url,
    }).catch(() => {})}><Share2 size={16} strokeWidth={1.5}/> Paylaş</button>}
    <button className={isApp ? '' : 'primary'} onClick={copy}><Clipboard size={16} strokeWidth={1.5}/> Bağlantıyı kopyala</button>
    {notice && <p role="status" className="muted-meta">{notice}</p>}
  </div></Modal>;
}

function Panel({ title, children }) {
  return <section className="panel"><h2>{title}</h2>{children}</section>;
}

function DurationFields({ duration }) {
  const totalSeconds = Math.floor(duration / 1000);
  function clearError(event) {
    event.currentTarget.form.elements.durationSeconds.setCustomValidity('');
  }

  return <div className="duration-fields" role="group" aria-label="Süre">
    <label>Saat<input name="durationHours" inputMode="numeric" pattern="[0-9]{1,2}" maxLength={2}
      defaultValue={Math.floor(totalSeconds / 3600)} required onInput={clearError}
      onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()}/></label>
    <label>Dakika<input name="durationMinutes" inputMode="numeric" pattern="[0-9]{1,2}" maxLength={2}
      defaultValue={Math.floor(totalSeconds / 60) % 60} required onInput={clearError}
      onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()}/></label>
    <label>Saniye<input name="durationSeconds" inputMode="numeric" pattern="[0-9]{1,2}" maxLength={2}
      defaultValue={String(totalSeconds % 60).padStart(2, '0')} required onInput={clearError}
      onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()}/></label>
  </div>;
}

function readDuration(form, data) {
  const seconds = Number(data.get('durationSeconds'));
  const minutes = Number(data.get('durationMinutes'));
  const hours = Number(data.get('durationHours'));
  const duration = (hours * 3600 + minutes * 60 + seconds) * 1000;
  const field = form.elements.durationSeconds;
  if (minutes > 59 || seconds > 59) field.setCustomValidity('Dakika ve saniye 0 ile 59 arasında olmalı');
  else if (duration < 1000 || duration > MAX_MS) field.setCustomValidity('Süre 1 saniye ile 24 saat arasında olmalı');
  return field.reportValidity() ? duration : null;
}

function EditableTimerDigits({ timer, now, send }) {
  const [edit, setEdit] = useState(null);
  const cancel = useRef(false);
  const display = formatTimer(timer, now);
  if (timer.mode === 'clock') return <div className="control-digits">{display}</div>;
  const [seconds, minutes, hours = '00'] = display.split(':').reverse();

  function commit() {
    if (cancel.current || !edit) return;
    const limit = edit.part === 'hours' ? 24 : 59;
    const value = Number(edit.value);
    setEdit(null);
    if (edit.value && Number.isInteger(value) && value >= 0 && value <= limit && value !== Number(edit.original)) {
      send('timer:set-part', { part: edit.part, value });
    }
  }

  function segment(part, value, label) {
    if (edit?.part === part) {
      return <input className="digit-field" aria-label={label} inputMode="numeric" autoFocus
        value={edit.value} onFocus={event => event.currentTarget.select()}
        onChange={event => setEdit({ ...edit, value: event.currentTarget.value.replace(/\D/g, '').slice(0, 2) })}
        onBlur={commit} onKeyDown={event => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') {
            cancel.current = true;
            setEdit(null);
          }
        }}/>;
    }
    return <button className="digit-field" type="button" aria-label={label} onClick={() => {
      cancel.current = false;
      setEdit({ part, value, original: value });
    }}>{value}</button>;
  }

  return <div className="control-digits editable-digits">
    {segment('hours', hours, 'Saati düzenle')}<span aria-hidden="true">:</span>
    {segment('minutes', minutes, 'Dakikayı düzenle')}<span aria-hidden="true">:</span>
    {segment('seconds', seconds, 'Saniyeyi düzenle')}
  </div>;
}

function TimerControls({ room }) {
  const { timer } = room.state;
  const now = useClock(room.clock, timer.startedAt !== null || timer.mode === 'clock');
  const running = timer.startedAt !== null;
  return <Panel title="Zamanlayıcı">
    <EditableTimerDigits key={timer.mode} timer={timer} now={now} send={room.send}/>
    <div className="button-row timer-actions">
      <button className="primary" disabled={timer.mode === 'clock'} onClick={() => room.send(running ? 'timer:pause' : 'timer:start')}>{running ? <Pause size={16} strokeWidth={1.5}/> : <Play size={16} strokeWidth={1.5}/>} {running ? 'Duraklat' : 'Başlat'}</button>
      <button onClick={() => room.send('timer:reset')}><RotateCcw size={16} strokeWidth={1.5}/> Sıfırla</button>
    </div>
    <div className="adjust">{[-60, -10, 10, 60].map(delta => <button key={delta} disabled={timer.mode === 'clock'} onClick={() => room.send('timer:adjust', { delta: delta * 1000 })}>{delta < 0 ? '−' : '+'}{Math.abs(delta) === 60 ? '1 dk' : '10 sn'}</button>)}</div>
    <form className="inline-form duration-form" key={timer.mode + timer.duration} onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const duration = readDuration(form, data);
      if (duration !== null) room.send('timer:configure', { mode: data.get('mode'), duration });
    }}>
      <label>Mod<select name="mode" defaultValue={timer.mode}>{Object.entries(modes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <DurationFields duration={timer.duration}/>
      <button>Uygula</button>
    </form>
  </Panel>;
}

function CueControls({ room }) {
  const [text, setText] = useState('');
  const [large, setLarge] = useState(false);
  const [flash, setFlash] = useState(false);
  return <Panel title="Canlı mesaj">
    <form className="stack" onSubmit={event => { event.preventDefault(); room.send('message:send', { text, large, flash }); }}>
      <label>İzleyici mesajı<textarea maxLength={200} placeholder="Örn. Son konuşmacı hazır olsun" value={text} onChange={event => setText(event.target.value)}/></label>
      <div className="button-row"><label className="check"><input type="checkbox" checked={large} onChange={event => setLarge(event.target.checked)}/> Büyük metin</label><label className="check"><input type="checkbox" checked={flash} onChange={event => setFlash(event.target.checked)}/> Ekran flaşı ve ses</label></div>
      <div className="button-row"><button className="primary" disabled={!text.trim() && !flash}>Gönder</button><button type="button" onClick={() => { setText(''); room.send('message:send', { text: '' }); }}>Temizle</button></div>
    </form>
  </Panel>;
}

function Appearance({ room }) {
  const appearance = room.state.appearance;
  const [draft, setDraft] = useState(appearance);
  const [bg, fg] = themes[draft.theme];
  const update = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  return <Panel title="Görünüm"><form className="stack" onSubmit={event => { event.preventDefault(); room.send('appearance:update', draft); }}>
    <div className="inline-form"><label>Tema<select value={draft.theme} onChange={event => setDraft({ ...draft, theme: event.target.value, bg: '', fg: '' })}>{Object.keys(themes).map((theme, index) => <option key={theme} value={theme}>{themeNames[index]}</option>)}</select></label>
    <label>Arka plan<input type="color" value={draft.bg || bg} onChange={event => update('bg', event.target.value)}/></label>
    <label>Yazı<input type="color" value={draft.fg || fg} onChange={event => update('fg', event.target.value)}/></label></div>
    <label>Çıkış<select value={draft.output} onChange={event => update('output', event.target.value)}><option value="normal">Normal</option><option value="transparent">OBS · Şeffaf</option><option value="chroma">OBS · Yeşil perde</option></select></label>
    <label className="check"><input type="checkbox" checked={draft.progress} onChange={event => update('progress', event.target.checked)}/> Pist ve ilerleme göstergesi</label>
    <button>Görünümü uygula</button>
  </form></Panel>;
}

function Rundown({ room }) {
  const { rundown, plan, activeItem } = room.state;
  const activeIndex = rundown.findIndex(item => item.id === activeItem);
  return <Panel title="Zamanlayıcı sırası">
    {rundown.length === 0 && <p className="muted">Akış için süre adımları ekleyin</p>}
    {rundown.length > 0 && <button className="primary rundown-start" onClick={() => room.send('rundown:start')}><Play size={16} strokeWidth={1.5}/> Sırayı başlat</button>}
    {rundown.length > 0 && <ul className="rundown">
      {rundown.map((item, index) => <li key={item.id} aria-current={activeItem === item.id ? 'step' : undefined} className={'step ' + stepState(index, activeIndex)}>
        <span className="step-no">{String(index + 1).padStart(2, '0')}</span>
        <span className="step-dot" aria-hidden="true"/>
        <div className="step-body">
          <strong>{item.name}</strong>
          <span className="step-time">{formatTimer({ mode: 'down', value: item.duration, startedAt: null }, 0)}</span>
        </div>
        <div className="button-row">
          <button className="compact-btn" onClick={() => room.send('rundown:select', { id: item.id, start: plan === 'pro' })}>{plan === 'pro' ? 'Başlat' : 'Yükle'}</button>
          <button className="icon compact-btn" disabled={index === 0} aria-label="Yukarı taşı" onClick={() => room.send('rundown:move', { id: item.id, direction: -1 })}><ChevronUp size={16} strokeWidth={1.5}/></button>
          <button className="icon compact-btn" disabled={index === rundown.length - 1} aria-label="Aşağı taşı" onClick={() => room.send('rundown:move', { id: item.id, direction: 1 })}><ChevronDown size={16} strokeWidth={1.5}/></button>
          <button className="icon compact-btn" aria-label="Sil" onClick={() => room.send('rundown:remove', { id: item.id })}><Trash2 size={16} strokeWidth={1.5}/></button>
        </div>
      </li>)}
    </ul>}
    <form className="inline-form duration-form" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const duration = readDuration(form, data);
      if (duration === null) return;
      room.send('rundown:add', { name: data.get('name'), duration });
      form.reset();
    }}>
      <label>Başlık<input name="name" placeholder="Açılış konuşması" maxLength={80} required/></label>
      <DurationFields duration={300_000}/>
      <button><Plus size={16} strokeWidth={1.5}/> Ekle</button>
    </form>
  </Panel>;
}

function Controller({ room }) {
  const [share, setShare] = useState(false);
  return <>
    <header className="top-shell">
      <div className="app-wrap top">
        <div className="ctl-context">
          <Brand/>
          <span className="top-sep" aria-hidden="true"/>
          <span className="ctl-room">Oda <b>{room.state.code}</b></span>
          {room.state.plan === 'pro' && <span className="plan-tag">Pro</span>}
          <Status room={room}/>
        </div>
        <nav className="top-nav" aria-label="Oda bağlantıları">
          <a className="nav-link" href={'/viewer/' + room.state.id} target="_blank" rel="noreferrer">İzleyici</a>
          <OverlayLink id={room.state.id} variant="link"/>
          <button type="button" className="primary nav-btn" onClick={() => setShare(true)}><Share2 size={16} strokeWidth={1.5}/> Paylaş</button>
        </nav>
      </div>
    </header>
    <main className="app-wrap workspace">
      {room.error && <p role="alert" className="error">{room.error}</p>}
      {room.controller ? <fieldset disabled={!room.online} className="controller-grid">
        <div className="stack"><TimerControls room={room}/><Rundown room={room}/></div>
        <div className="stack"><CueControls room={room}/><AlarmPiano room={room}/><Appearance room={room}/></div>
      </fieldset> : <p role="alert" className="error">Bu odayı yönetmek için odayı oluşturduğunuz tarayıcıyı kullanın</p>}
      {share && <Share state={room.state} close={() => setShare(false)}/>}
    </main>
  </>;
}

const appTabs = [
  ['timer', Timer, 'Sayaç'],
  ['rundown', ListOrdered, 'Sıra'],
  ['cue', MessageSquare, 'Mesaj'],
  ['alarm', Music, 'Alarm'],
  ['look', SlidersHorizontal, 'Görünüm'],
];

function MobileController({ room }) {
  const [tab, setTab] = useState('timer');
  const [share, setShare] = useState(false);
  const { id, code } = room.state;
  useEffect(() => {
    if (room.controller) rememberRoom({ id, code });
  }, [room.controller, id, code]);
  const panels = {
    timer: <TimerControls room={room}/>, rundown: <Rundown room={room}/>,
    cue: <CueControls room={room}/>, alarm: <AlarmPiano room={room}/>, look: <Appearance room={room}/>,
  };
  return <div className="app-screen has-tabs">
    <header className="app-bar">
      <a className="button icon ghost" href="/" aria-label="Ana sayfa"><ChevronLeft size={18} strokeWidth={1.5}/></a>
      <div className="app-title"><strong>Oda {code}</strong><Status room={room}/></div>
      <a className="button icon ghost" href={'/viewer/' + id} aria-label="İzleyici ekranı"><Eye size={18} strokeWidth={1.5}/></a>
      <button className="icon ghost" aria-label="Paylaş" onClick={() => setShare(true)}><Share2 size={18} strokeWidth={1.5}/></button>
    </header>
    <main className="app-content">
      {room.error && <p role="alert" className="error">{room.error}</p>}
      {room.controller ? <fieldset disabled={!room.online} className="app-fieldset">
        {appTabs.map(([key]) => <div key={key} hidden={tab !== key}>{panels[key]}</div>)}
      </fieldset> : <p role="alert" className="error">Bu odayı yönetmek için odayı oluşturduğunuz cihazı kullanın</p>}
    </main>
    {room.controller && <nav className="tab-bar" aria-label="Kontrol bölümleri">
      {appTabs.map(([key, Icon, label]) => <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
        <Icon size={18} strokeWidth={1.5}/><span>{label}</span>
      </button>)}
    </nav>}
    {share && <Share state={room.state} close={() => setShare(false)}/>}
  </div>;
}

function RoomPage({ id, control, overlay }) {
  const room = useRoom(id, control ? localStorage.getItem(tokenKey(id)) : undefined);
  if (room.state && control) return isApp ? <MobileController room={room}/> : <Controller room={room}/>;
  if (room.state) return <ClockDisplay room={room} overlay={overlay}/>;
  return <main className="center"><Brand/><p role="status" className="muted">{room.error || 'Odaya bağlanılıyor'}</p></main>;
}

function OpenCode({ code }) {
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    request('/rooms/code/' + code).then(({ id }) => {
      if (alive) location.replace('/viewer/' + id);
    }).catch(failure => { if (alive) setError(failure.message); });
    return () => { alive = false; };
  }, [code]);
  return <main className="center"><Brand/><p role="status" className="muted">{error || 'Oda açılıyor'}</p>{error && <JoinForm initial={code}/>}</main>;
}

const path = location.pathname.split('/').filter(Boolean);
let page = <main className="center"><Brand/><p className="muted">Sayfa bulunamadı</p><a className="button" href="/">Ana sayfa</a></main>;
if (!path.length) page = isApp ? <MobileHome/> : <Landing/>;
if (path.length === 2 && ['viewer', 'controller', 'overlay'].includes(path[0])) page = <RoomPage id={path[1]} control={path[0] === 'controller'} overlay={path[0] === 'overlay'}/>;
if (path.length === 1 && /^\d{6}$/.test(path[0])) page = <OpenCode code={path[0]}/>;
createRoot(document.getElementById('root')).render(page);
