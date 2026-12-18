import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal, flushSync } from 'react-dom';
import {
  ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clipboard, Eye,
  ArrowRight, ListOrdered, Maximize, MessageSquare, Monitor, Music, Pause, Play, Plus,
  RotateCcw, Share2, SlidersHorizontal, Timer, Trash2, X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Capacitor } from '@capacitor/core';
import { Share as NativeShare } from '@capacitor/share';
import { formatTimer, MAX_MS, themes, timerValue } from '../shared/timer.js';
import { useClock, useRoom } from './useRoom.js';
import { racePhase, isFinalSeconds, isChequered, isLightColor, startLightsOffset, stepState } from './f1.js';
import { StartLights, reducedMotion } from './StartLights.jsx';
import { playBeep, playMelody } from './alarmSound.js';
import StageProgress from './StageProgress.jsx';
import SegmentClock from './SegmentClock.jsx';
import UiButton from './UiButton.jsx';
import { CIRCUITS } from './circuits.js';
import SplatTrack from './SplatTrack.jsx';
import { AlarmPiano } from './AlarmPiano.jsx';
import { loadPiano } from './pianoSamples.js';
import './style.css';
import './modern.css';
import './motion.css';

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

function F1Mark() {
  return <svg className="f1-mark" viewBox="0 0 54 20" width="44" height="16" aria-hidden="true">
    <path d="M12 2H37L32 8H15L11 18H2L12 2Z" fill="#e10600"/>
    <path d="M18 11H31L26 18H13L18 11Z" fill="#e10600"/>
    <path d="M40 2H52L41 18H31L40 2Z" fill="#e10600"/>
  </svg>;
}

function Brand() {
  return <a className="brand" href="/"><F1Mark/><span>ShareTimer</span></a>;
}

function Modal({ title, close, children }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} onCancel={close} onClick={event => { if (event.target === dialog.current) close(); }}>
    <div className="dialog-body">
      <div className="section-head"><h2>{title}</h2><button className="icon" aria-label="Kapat" onClick={close}><X size={16} strokeWidth={1.75}/></button></div>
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

const gpPresets = [
  { id: 'jp', country: 'Suzuka', subtitle: 'Ana etkinlik ve konferans', range: '60 dk · tam oturum', duration: 60 * 60_000, flag: 'jp' },
  { id: 'it', country: 'Monza', subtitle: 'Hızlı sunum sayacı', range: '5 dk · kısa tur', duration: 5 * 60_000, flag: 'it' },
  { id: 'bh', country: 'Sakhir', subtitle: 'Lightning talk', range: '15 dk · tek konuşma', duration: 15 * 60_000, flag: 'bh' },
  { id: 'gb', country: 'Silverstone', subtitle: 'Panel ve yayın akışı', range: '30 dk · canlı yayın', duration: 30 * 60_000, flag: 'gb' },
  { id: 'be', country: 'Spa', subtitle: 'Atölye ve oturum', range: '45 dk · uzun etap', duration: 45 * 60_000, flag: 'be' },
  { id: 'mc', country: 'Monaco', subtitle: 'Maraton yayın', range: '120 dk · tam yayın', duration: 120 * 60_000, flag: 'mc' },
];

const heroRundown = [
  ['01', 'etap', 'Açılış', '05:00', 5 * 60_000],
  ['02', 'etap', 'Konuşma 1', '20:00', 20 * 60_000],
  ['03', 'etap', 'Konuşma 2', '30:00', 30 * 60_000],
  ['04', 'etap', 'Soru-cevap', '15:00', 15 * 60_000],
  ['05', 'etap', 'Ana oturum', '60:00', 60 * 60_000],
];

const savedAt = new Intl.DateTimeFormat('tr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function FlagBadge({ kind, large = false }) {
  return <span className={'gp-flag flag-' + kind + (large ? ' large' : '')} aria-hidden="true"/>;
}

function SiteNav({ links, children }) {
  return <header className="site-nav">
    <div className="wrap nav-inner">
      <Brand/>
      <nav className="nav-links" aria-label="Ana menü">{links}</nav>
      <div className="nav-actions">{children}</div>
    </div>
  </header>;
}

function Landing() {
  const [join, setJoin] = useState(false);
  const [proModal, setProModal] = useState(false);
  const [proKey, setProKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rooms, setRooms] = useState(savedRooms);
  const [selectedGp, setSelectedGp] = useState(0);
  const [hoverGp, setHoverGp] = useState(null);
  const [activeStage, setActiveStage] = useState(1);
  const [timer, setTimer] = useState({ mode: 'down', duration: 60 * 60_000, value: 42 * 60_000 + 18_000, startedAt: null });
  const now = useClock(null, timer.startedAt !== null);
  const value = timerValue(timer, now);
  const running = timer.startedAt !== null && value > 0;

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

  function togglePreview() {
    const time = Date.now();
    setTimer({
      ...timer,
      value: running ? timerValue(timer, time) : value || timer.duration,
      startedAt: running ? null : time,
    });
  }

  function pickPreset(index) {
    const preset = gpPresets[index];
    setSelectedGp(index);
    setTimer({ mode: 'down', duration: preset.duration, value: Math.round(preset.duration * 0.72), startedAt: Date.now() });
  }

  function pickStage(index) {
    const [, , , , ms] = heroRundown[index];
    setActiveStage(index);
    const match = gpPresets.findIndex(item => item.duration === ms);
    if (match !== -1) setSelectedGp(match);
    setTimer({ mode: 'down', duration: ms, value: ms, startedAt: Date.now() });
  }

  function forget(id) {
    const next = rooms.filter(room => room.id !== id);
    storeRooms(next);
    setRooms(next);
  }

  return <>
    <SiteNav links={<>
      <a href="#pist">Pist</a>
      <a href="#ozellikler">Özellikler</a>
      <a href="#katil">Katıl</a>
      <a href="#platformlar">Yayın</a>
    </>}>
      <button type="button" className="ghost-btn" onClick={() => setJoin(true)}>Odaya katıl</button>
      <UiButton disabled={busy} onClick={() => create()}>Oluştur</UiButton>
    </SiteNav>

    <main>
      <section className="hero" id="pist">
        <div className="hero-scene">
          <SplatTrack timer={timer} now={now} previewDuration={hoverGp === null ? undefined : gpPresets[hoverGp].duration} label="Pist üzerinde canlı önizleme"/>
        </div>
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="pill"><span className="live-dot" aria-hidden="true"/>Canlı senkron etkinlik sayacı</p>
            <h1>Her ekranda<br/>aynı saniye.</h1>
            <p className="lede">Sunumları, canlı yayınları ve konuşmacıları tek bağlantıyla eşzamanlı tutun. Kayıt ya da kurulum gerekmez.</p>
            <div className="hero-actions">
              <UiButton disabled={busy} onClick={() => create()}>
                {busy ? 'Oda açılıyor…' : 'Zamanlayıcı oluştur'}<ArrowRight size={18} strokeWidth={2}/>
              </UiButton>
              <UiButton onClick={() => setJoin(true)}>Odaya katıl</UiButton>
            </div>
            {error && <p role="alert" className="error">{error}</p>}
          </div>
          <button type="button" className="hero-hud" onClick={togglePreview} aria-label={running ? 'Önizlemeyi duraklat' : 'Önizlemeyi başlat'}>
            <SegmentClock className={`hud-time phase-${racePhase(timer, now)}`} text={formatTimer(timer, now)}/>
            <span className="hud-action">{running ? <Pause size={14} strokeWidth={2}/> : <Play size={14} strokeWidth={2}/>}{running ? 'Duraklat' : 'Canlı önizle'}</span>
          </button>
        </div>

        <div className="wrap">
          <div className="dock">
            <div className="dock-tracks" role="group" aria-label="Pist seçimi" onPointerLeave={() => setHoverGp(null)} onBlur={() => setHoverGp(null)}>
              {gpPresets.map((item, index) => <button key={item.id} type="button" className="gp-chip" aria-pressed={index === selectedGp} onPointerEnter={() => setHoverGp(index)} onFocus={() => setHoverGp(index)} onClick={() => pickPreset(index)}>
                <FlagBadge kind={item.flag}/>
                <span><b>{item.country}</b><small>{item.range}</small></span>
              </button>)}
            </div>
            <ol className="dock-stages" aria-label="Örnek etkinlik akışı">
              {heroRundown.map(([no, tag, title, dur], index) => <li key={no} className={index === activeStage ? 'active' : index < activeStage ? 'done' : ''}>
                <button type="button" onClick={() => pickStage(index)}>
                  <span className="st-no">{no} {tag}</span>
                  <span className="st-dot" aria-hidden="true"/>
                  <span className="st-name">{title}</span>
                  <span className="st-dur">{dur}</span>
                </button>
              </li>)}
            </ol>
          </div>
        </div>
      </section>

      <section className="wrap facts" aria-label="Öne çıkanlar">
        <div><b>6 haneli kod</b><span>Anında giriş</span></div>
        <div><b>OBS çıkışı</b><span>Şeffaf ve yeşil perde</span></div>
        <div><b>5 ışıklı kalkış</b><span>F1 sekansı</span></div>
        <div><b>12 nota alarm</b><span>Gerçek piyano</span></div>
      </section>

      <section className="wrap section" id="ozellikler" aria-labelledby="box-title">
        <header className="section-title">
          <h2 id="box-title">Sahne kontrolü</h2>
          <p>Konuşmacı ve reji, aynı saniyede.</p>
        </header>
        <div className="bento">
          <article className="card bento-lead">
            <div className="f1-visual-card" aria-hidden="true">
              <div className="f1-lights-demo">
                <span className="lit"/><span className="lit"/><span className="lit"/><span className="lit"/><span/>
              </div>
              <SegmentClock className="f1-visual-readout" text="00:04:58"/>
              <div className="f1-visual-cue">Son konuşmacı sahneye hazır olsun</div>
            </div>
            <h3>Beş ışıklı kalkış ve anlık sahne mesajlarıyla tüm ekibi aynı saniyede kilitleyin.</h3>
            <p>Konuşmacı ve reji arasında sıfır karmaşa.</p>
          </article>
          <article className="card">
            <div className="f1-mini-graphic obs-graphic" aria-hidden="true"><span>OBS</span><b>chroma / alpha</b></div>
            <p>İzleyici adresini OBS Browser Source olarak ekleyin; şeffaf katman veya yeşil perde çıkışıyla yayına doğrudan bindirin.</p>
          </article>
          <article className="card">
            <div className="f1-mini-graphic piano-graphic" aria-hidden="true"><i/><i/><i className="acc"/><i/><i/><i className="acc"/><i/></div>
            <p>Süre bittiğinde tüm izleyicilerde aynı anda çalan 12 notalık Salamander Grand Piano melodisi oluşturun.</p>
          </article>
          <article className="card card-row">
            <div className="f1-mini-badge" aria-hidden="true"><Monitor size={22} strokeWidth={1.75}/><span>PiP</span></div>
            <p>Mini sayaç penceresini diğer uygulamaların üstüne sabitleyin; sekme kapansa bile süre göz önünde kalsın.</p>
          </article>
          <article className="card card-row">
            <div className="f1-mini-badge" aria-hidden="true"><ListOrdered size={22} strokeWidth={1.75}/><span>Akış</span></div>
            <p>Oturum sırasını önceden dizin; bir konuşma bittiğinde sıradaki sayaç otomatik olarak başlasın.</p>
          </article>
        </div>
      </section>

      <section className="wrap section" id="katil" aria-labelledby="insiders-title">
        <header className="section-title">
          <h2 id="insiders-title">Hızlı giriş</h2>
          <p>Kodla katılın, son odanıza dönün ya da sohbetten başlatın.</p>
        </header>
        <div className="join-grid">
          <div className="card">
            <h3>6 haneli kod ile katıl</h3>
            <p className="f1-card-note">Yöneticinin paylaştığı kodu girerek izleyici ekranını açın.</p>
            <JoinForm autoFocus={false}/>
          </div>

          <div className="card">
            <h3>Son odalarım</h3>
            {rooms.length > 0 ? <ul className="f1-saved-list">
              {rooms.slice(0, 4).map(room => <li key={room.id}>
                <a href={'/controller/' + room.id}>
                  <strong>Oda {room.code}</strong>
                  <small>{savedAt.format(room.at)}</small>
                </a>
                <button type="button" className="icon ghost-btn" aria-label={'Oda ' + room.code + ' kaydını kaldır'} onClick={() => forget(room.id)}>
                  <X size={16} strokeWidth={1.75}/>
                </button>
              </li>)}
            </ul> : <div className="f1-empty-rooms">
              <p className="f1-card-note">Bu tarayıcıda henüz kayıtlı oda yok. Tek tıkla yeni bir kontrol masası açın.</p>
              <button type="button" className="primary" disabled={busy} onClick={() => create()}>Yeni oda oluştur</button>
            </div>}
          </div>

          <div className="card">
            <h3>Stoat bot ve sesli kanal</h3>
            <p className="f1-card-note">Sohbet kanalında komutla oda açın, sesli kanalda kalan süreyi canlı görün.</p>
            <div className="f1-cmd-list">
              <code>!timer 15m</code>
              <code>!timer start</code>
              <code>!timer join</code>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer className="site-footer" id="platformlar">
      <div className="wrap footer-inner">
        <div className="footer-brand">
          <Brand/>
          <p>Uyumlu platformlar</p>
          <ul aria-label="Uyumlu yayın platformları">
            <li>OBS Studio</li><li>Zoom</li><li>Google Meet</li><li>YouTube Live</li><li>Stoat Chat</li>
          </ul>
          <p className="credit">3D araç modeli: <a href="https://github.com/akshaatsingh/Undercut" target="_blank" rel="noreferrer">shunqi</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> (renk değiştirildi, karelere çevrildi)</p>
        </div>
        <nav className="footer-links" aria-label="Alt menü">
          <button type="button" onClick={() => create()} disabled={busy}>Zamanlayıcı oluştur</button>
          <button type="button" onClick={() => setJoin(true)}>Odaya katıl</button>
          <a href="#pist">Pist telemetrisi</a>
          <a href="#ozellikler">Sahne kontrolü</a>
          <a href="#katil">Stoat komutları</a>
          <button type="button" onClick={() => setProModal(true)}>Pro erişimi</button>
        </nav>
      </div>
    </footer>

    {join && <Modal title="Odaya katıl" close={() => setJoin(false)}><JoinForm/></Modal>}
    {proModal && <Modal title="Pro erişimi" close={() => setProModal(false)}>
      <form className="stack" onSubmit={event => { event.preventDefault(); create(proKey); }}>
        <label>Pro erişim anahtarı<input type="password" required value={proKey} onChange={event => setProKey(event.target.value)}/></label>
        <button className="primary" disabled={busy}>Pro oda oluştur</button>
      </form>
    </Modal>}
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
        <h1>YENİ ZAMANLAYICI</h1>
        <p className="muted">Odayı açın, altı haneli kodu paylaşın. Tüm ekranlar aynı anda akar.</p>
        <button className="primary big" disabled={busy} onClick={() => create()}><Plus size={18} strokeWidth={1.75}/> ZAMANLAYICI OLUŞTUR</button>
        {error && <p role="alert" className="error">{error}</p>}
      </section>
      <section className="app-card">
        <h2 className="app-card-title">KODA KATIL</h2>
        <JoinForm autoFocus={false}/>
      </section>
      {rooms.length > 0 && <section>
        <h2 className="list-title">ODALARIM</h2>
        <ul className="room-list">{rooms.map(room => <li key={room.id}>
          <a href={'/controller/' + room.id}>
            <span><strong>ODA {room.code}</strong><small>{savedAt.format(room.at)}</small></span>
            <ChevronRight size={18} strokeWidth={1.75}/>
          </a>
          <button className="icon ghost" aria-label={'Oda ' + room.code + ' listeden kaldır'} onClick={() => forget(room.id)}><X size={16} strokeWidth={1.75}/></button>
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
  const strip = variant === 'strip';
  return <a className={strip ? undefined : compact ? 'button icon' : 'button'} href={href} target="_blank" rel="noreferrer"
    aria-label="Mini sayaç aç" onClick={event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const popup = window.open(href, '_blank', 'popup,width=420,height=230');
      if (!popup) return;
      popup.opener = null;
      event.preventDefault();
    }}>{strip ? 'Mini sayaç' : <><Monitor size={16} strokeWidth={1.75}/>{compact ? '' : 'Mini sayaç'}</>}</a>;
}

function ClockDisplay({ room, overlay }) {
  const { timer, appearance } = room.state;
  const now = useClock(room.clock, timer.startedAt !== null || timer.mode === 'clock');
  const [flash, setFlash] = useState(false);
  const armedStart = useRef(null);
  const syncedNow = performance.now() + room.clock.current.offset;
  if (timer.startedAt !== null && timer.startedAt - syncedNow >= 200) armedStart.current = timer.startedAt;
  const [audioBlocked, setAudioBlocked] = useState(false);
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

  // Ses kendiliğinden açılır. Tarayıcı otomatik sesi engellerse ilk dokunuş ya da tuş yeterlidir.
  useEffect(() => {
    const AudioConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioConstructor) return undefined;
    const context = new AudioConstructor();
    audio.current = context;
    const sync = () => setAudioBlocked(context.state !== 'running');
    const unlock = () => context.resume().then(sync).catch(() => {});
    const events = ['pointerdown', 'keydown', 'touchend'];
    events.forEach(name => window.addEventListener(name, unlock));
    context.addEventListener('statechange', sync);
    sync();
    unlock();
    loadPiano(context).then(loaded => { pianoSamples.current = loaded; });
    return () => {
      events.forEach(name => window.removeEventListener(name, unlock));
      context.removeEventListener('statechange', sync);
      context.close().catch(() => {});
    };
  }, []);

  useEffect(() => () => {
    clearTimeout(flashTimeout.current);
    pipWindow.current?.close();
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
  const f1Default = appearance.output === 'normal' && !appearance.bg && appearance.theme === 'gece';
  const background = appearance.output === 'transparent' ? 'transparent' : appearance.output === 'chroma' ? '#00ff00' : f1Default ? '#000000' : appearance.bg || bg;
  const phase = racePhase(timer, now);
  const chroma = appearance.output === 'chroma';
  const lightBg = !chroma && appearance.output !== 'transparent' && isLightColor(background);
  const viewerClass = ['viewer', f1Default && 'f1-viewer', overlay && 'mini-viewer', flash && 'flash', chroma && 'out-chroma', appearance.output === 'transparent' && 'out-transparent', lightBg && 'light-bg', phase && `phase-${phase}`,
    isFinalSeconds(timer, now) && 'final', isChequered(timer, now) && 'chequered'].filter(Boolean).join(' ');
  const lightsOffset = armedStart.current === timer.startedAt && startLightsOffset(timer, now) !== null && !reducedMotion() ? startLightsOffset(timer, now) : null;
  const digitsEl = <SegmentClock text={formatTimer(timer, now)}/>;
  const screen = <main className={viewerClass} style={{ '--viewer-bg': background, '--viewer-fg': appearance.fg || (f1Default ? '#ffffff' : fg) }}>
    {lightsOffset !== null && <StartLights key={timer.startedAt} startedAt={timer.startedAt} offset={lightsOffset}/>}
    <div className="viewer-content">
      {appearance.progress && timer.mode !== 'clock' && !overlay ? <StageProgress timer={timer} now={now} rundown={room.state.rundown} activeItem={room.state.activeItem} circuitId={room.state.circuit} flat={appearance.output !== 'normal' || lightBg}>{digitsEl}</StageProgress> : <>
        {digitsEl}
        {appearance.progress && timer.mode !== 'clock' && <progress aria-label="Zamanlayıcı ilerlemesi" max={timer.duration} value={timerValue(timer, now)}/>}
      </>}
      {room.state.message && <p role="status" className={room.state.message.large ? 'cue large' : 'cue'}>{room.state.message.text}</p>}
    </div>
    <div className="viewer-bar"><Status room={room}/><div className="button-row">
      {isApp && <button className="icon" aria-label="Geri" onClick={() => history.length > 1 ? history.back() : location.assign('/')}><ChevronLeft size={16} strokeWidth={1.75}/></button>}
      {!overlay && !isApp && <OverlayLink id={room.state.id} compact/>}
      {overlay && window.documentPictureInPicture && !pip && <button onClick={pinOverlay}><Monitor size={16} strokeWidth={1.75}/> Üstte tut</button>}
      {audioBlocked && <span className="muted">Alarm sesi için ekrana bir kez dokunun</span>}
      {!overlay && !isApp && <button className="icon" aria-label="Tam ekran" onClick={() => {
        const change = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
        change?.catch(() => {});
      }}><Maximize size={16} strokeWidth={1.75}/></button>}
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
  return <Modal title="ODAYI PAYLAŞ" close={close}><div className="share-body">
    {qr && <img src={qr} alt="İzleyici bağlantısı QR kodu" width="180" height="180"/>}
    <div><span className="muted">ODA KODU</span><div className="room-code">{state.code}</div></div>
    <label>İzleyici bağlantısı<input id="viewer-link" value={url} readOnly onFocus={event => event.target.select()}/></label>
    {isApp && <button className="primary" onClick={() => NativeShare.share({
      title: 'ShareTimer', text: 'ShareTimer odasına katıl. Oda kodu: ' + state.code, url,
    }).catch(() => {})}><Share2 size={16} strokeWidth={1.75}/> Paylaş</button>}
    <button className={isApp ? '' : 'primary'} onClick={copy}><Clipboard size={16} strokeWidth={1.75}/> Bağlantıyı kopyala</button>
    {notice && <p role="status" className="muted">{notice}</p>}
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
      <UiButton disabled={timer.mode === 'clock'} onClick={() => room.send(running ? 'timer:pause' : 'timer:start')}>{running ? <Pause size={16} strokeWidth={1.75}/> : <Play size={16} strokeWidth={1.75}/>} {running ? 'Duraklat' : 'Başlat'}</UiButton>
      <button onClick={() => room.send('timer:reset')}><RotateCcw size={16} strokeWidth={1.75}/> Sıfırla</button>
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
      <label>İzleyici mesajı<textarea maxLength={200} placeholder="Örn. Son konuşmacı sahneye hazır olsun" value={text} onChange={event => setText(event.target.value)}/></label>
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
  return <Panel title="Görünüm"><label>Parkur<select value={room.state.circuit} onChange={event => room.send('circuit:set', { id: event.target.value })}>
    <option value="">Otomatik (süreye göre)</option>
    {[...CIRCUITS].sort((a, b) => a.name.localeCompare(b.name, 'tr')).map(circuit => <option key={circuit.id} value={circuit.id}>{circuit.name}</option>)}
  </select></label><form className="stack" onSubmit={event => { event.preventDefault(); room.send('appearance:update', draft); }}>
    <div className="inline-form"><label>Tema<select value={draft.theme} onChange={event => setDraft({ ...draft, theme: event.target.value, bg: '', fg: '' })}>{Object.keys(themes).map((theme, index) => <option key={theme} value={theme}>{themeNames[index]}</option>)}</select></label>
    <label>Arka plan<input type="color" value={draft.bg || bg} onChange={event => update('bg', event.target.value)}/></label>
    <label>Yazı<input type="color" value={draft.fg || fg} onChange={event => update('fg', event.target.value)}/></label></div>
    <label>Çıkış<select value={draft.output} onChange={event => update('output', event.target.value)}><option value="normal">Normal</option><option value="transparent">OBS · Şeffaf</option><option value="chroma">OBS · Yeşil perde</option></select></label>
    <label className="check"><input type="checkbox" checked={draft.progress} onChange={event => update('progress', event.target.checked)}/> Pist ve ilerleme haritası</label>
    <button>Görünümü uygula</button>
  </form></Panel>;
}

function Rundown({ room }) {
  const { rundown, plan, activeItem } = room.state;
  const activeIndex = rundown.findIndex(item => item.id === activeItem);
  return <Panel title="Oturum sırası">
    {rundown.length === 0 && <p className="muted">Etkinlik akışı için süre etapları ekleyin</p>}
    {rundown.length > 0 && <button className="primary rundown-start" onClick={() => room.send('rundown:start')}><Play size={16} strokeWidth={1.75}/> Sırayı başlat</button>}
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
          <button className="icon compact-btn" disabled={index === 0} aria-label="Yukarı taşı" onClick={() => room.send('rundown:move', { id: item.id, direction: -1 })}><ChevronUp size={16} strokeWidth={1.75}/></button>
          <button className="icon compact-btn" disabled={index === rundown.length - 1} aria-label="Aşağı taşı" onClick={() => room.send('rundown:move', { id: item.id, direction: 1 })}><ChevronDown size={16} strokeWidth={1.75}/></button>
          <button className="icon compact-btn" aria-label="Sil" onClick={() => room.send('rundown:remove', { id: item.id })}><Trash2 size={16} strokeWidth={1.75}/></button>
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
      <label>Etap adı<input name="name" placeholder="Açılış konuşması" maxLength={80} required/></label>
      <DurationFields duration={300_000}/>
      <button><Plus size={16} strokeWidth={1.75}/> Ekle</button>
    </form>
  </Panel>;
}

function Controller({ room }) {
  const [share, setShare] = useState(false);
  return <>
    <SiteNav links={<>
      <a href="/">Ana sayfa</a>
      <a href={'/viewer/' + room.state.id} target="_blank" rel="noreferrer">İzleyici</a>
      <OverlayLink id={room.state.id} variant="strip"/>
    </>}>
      <button type="button" className="primary" onClick={() => setShare(true)}><Share2 size={16} strokeWidth={1.75}/> Paylaş</button>
    </SiteNav>

    <main className="wrap workspace">
      <header className="ctl-head">
        <div>
          <p className="pill"><span className="live-dot" aria-hidden="true"/>{room.state.plan === 'pro' ? 'Pro plan' : 'Canlı senkron'}</p>
          <h1>Oda {room.state.code}</h1>
        </div>
        <div className="ctl-meta">
          <Status room={room}/>
          <button type="button" onClick={() => setShare(true)}>QR ve kod</button>
        </div>
      </header>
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
  const [dir, setDir] = useState('forward');
  function openTab(next) {
    const index = key => appTabs.findIndex(item => item[0] === key);
    setDir(index(next) < index(tab) ? 'back' : 'forward');
    setTab(next);
  }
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
      <a className="button icon ghost" href="/" aria-label="Ana sayfa"><ChevronLeft size={20} strokeWidth={1.75}/></a>
      <div className="app-title"><strong>ODA {code}</strong><Status room={room}/></div>
      <a className="button icon ghost" href={'/viewer/' + id} aria-label="İzleyici ekranı"><Eye size={18} strokeWidth={1.75}/></a>
      <button className="icon ghost" aria-label="Paylaş" onClick={() => setShare(true)}><Share2 size={18} strokeWidth={1.75}/></button>
    </header>
    <main className="app-content">
      {room.error && <p role="alert" className="error">{room.error}</p>}
      {room.controller ? <fieldset disabled={!room.online} className="app-fieldset" data-dir={dir}>
        {appTabs.map(([key]) => <div key={key} hidden={tab !== key}>{panels[key]}</div>)}
      </fieldset> : <p role="alert" className="error">Bu odayı yönetmek için odayı oluşturduğunuz cihazı kullanın</p>}
    </main>
    {room.controller && <nav className="tab-bar" aria-label="Kontrol bölümleri">
      {appTabs.map(([key, Icon, label]) => <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => openTab(key)}>
        <Icon size={18} strokeWidth={1.75}/><span>{label}</span>
      </button>)}
    </nav>}
    {share && <Share state={room.state} close={() => setShare(false)}/>}
  </div>;
}

function RoomPage({ id, control, overlay }) {
  const room = useRoom(id, control ? localStorage.getItem(tokenKey(id)) : undefined);
  if (room.state && control) return isApp ? <MobileController room={room}/> : <Controller room={room}/>;
  if (room.state) return <ClockDisplay room={room} overlay={overlay}/>;
  return <main className="center"><Brand/><p role="status" className="muted">{room.error || 'Odaya bağlanılıyor…'}</p></main>;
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
  return <main className="center"><Brand/><p role="status" className="muted">{error || 'Oda açılıyor…'}</p>{error && <JoinForm initial={code}/>}</main>;
}

const path = location.pathname.split('/').filter(Boolean);
let page = <main className="center"><Brand/><p className="muted">Sayfa bulunamadı</p><a className="button" href="/">Ana sayfa</a></main>;
if (!path.length) page = isApp ? <MobileHome/> : <Landing/>;
if (path.length === 2 && ['viewer', 'controller', 'overlay'].includes(path[0])) page = <RoomPage id={path[1]} control={path[0] === 'controller'} overlay={path[0] === 'overlay'}/>;
if (path.length === 1 && /^\d{6}$/.test(path[0])) page = <OpenCode code={path[0]}/>;
// Sayfa geçişi boş ekrana denk gelmesin diye ilk çizim senkron yapılır.
const root = createRoot(document.getElementById('root'));
flushSync(() => root.render(page));
