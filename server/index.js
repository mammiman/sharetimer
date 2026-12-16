import express from 'express';
import { createServer } from 'node:http';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createStoatHandler, startStoatBot } from './stoat.js';
import { MAX_MS, START_LEAD_MS, timerValue, themes } from '../shared/timer.js';
import { CIRCUITS } from '../src/circuits.js';
import { validNotes } from '../shared/alarm.js';

const app = express();
const server = createServer(app);
const io = new Server(server, { maxHttpBufferSize: 16_384 });
let stoatBot;
const rooms = new Map();
const codes = new Map();
const proToken = process.env.PRO_ACCESS_TOKEN;
const initialTimer = (mode = 'down', duration = 300_000) => ({
  mode, duration, value: mode === 'down' ? duration : 0, startedAt: null,
});

function validToken(candidate, expected) {
  if (typeof candidate !== 'string' || !expected) return false;
  const left = Buffer.from(candidate);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

app.use(express.json({ limit: '4kb' }));
function createRoom(duration = 300_000, plan = 'free') {
  if (rooms.size >= 10_000) return null;
  let code;
  do code = String(randomInt(100_000, 1_000_000)); while (codes.has(code));
  const id = randomBytes(12).toString('hex');
  const controllerToken = randomBytes(32).toString('hex');
  const state = {
    id, code, plan,
    revision: 0, timer: initialTimer('down', duration), message: null, signal: null,
    appearance: { theme: 'gece', bg: '', fg: '', progress: true, output: 'normal' },
    rundown: [], activeItem: null, alarm: { notes: [] }, circuit: '',
  };
  rooms.set(id, { controllerToken, state, touchedAt: Date.now(), timeout: null });
  codes.set(code, id);
  return rooms.get(id);
}

app.post('/api/rooms', (req, res) => {
  const hasPro = validToken(req.body?.proKey, proToken);
  if (req.body?.proKey && !hasPro) return res.status(403).json({ error: 'Pro anahtarı geçersiz.' });
  const room = createRoom(undefined, hasPro ? 'pro' : 'free');
  if (!room) return res.status(503).json({ error: 'Oda kapasitesi dolu.' });
  const { id, code } = room.state;
  res.status(201).json({ id, code, controllerToken: room.controllerToken });
});

app.get('/api/rooms/code/:code', (req, res) => {
  const id = codes.get(req.params.code);
  if (!id) return res.status(404).json({ error: 'Bu kodla bir oda bulunamadı.' });
  res.json({ id });
});

function publish(room) {
  room.state.revision += 1;
  room.touchedAt = Date.now();
  io.to(room.state.id).emit('sync:state', snapshot(room));
}

function snapshot(room) {
  return { ...room.state, serverTime: Date.now() };
}

function signal(state, at, kind = 'end') {
  state.signal = { id: randomBytes(8).toString('hex'), at, kind };
}

function loadRundownItem(state, item, startedAt = null) {
  state.activeItem = item.id;
  state.timer = initialTimer('down', item.duration);
  state.timer.startedAt = startedAt;
}

function finish(room, at, advance = true) {
  const { state } = room;
  const index = state.rundown.findIndex(item => item.id === state.activeItem);
  const next = advance && index >= 0 ? state.rundown[index + 1] : null;
  if (next) loadRundownItem(state, next, at);
  else {
    state.timer.value = 0;
    state.timer.startedAt = null;
  }
  signal(state, at);
  schedule(room);
  publish(room);
  stoatBot?.finish(state.id).catch(() => {});
}
function schedule(room) {
  clearTimeout(room.timeout);
  const { timer } = room.state;
  if (timer.mode !== 'down' || timer.startedAt === null) return;
  const end = timer.startedAt + timer.value;
  room.timeout = setTimeout(() => finish(room, end), Math.max(0, end - Date.now()));
  room.timeout.unref();
}

const color = value => typeof value === 'string' && (value === '' || /^#[a-f\d]{6}$/i.test(value));
const validDuration = value => Number.isInteger(value) && value >= 1000 && value <= MAX_MS;

const commands = {
  'timer:start'(state, _, now) {
    const { timer } = state;
    if (timer.startedAt !== null || timer.mode === 'clock') return;
    if (timer.mode === 'down' && !timer.value) timer.value = timer.duration;
    timer.startedAt = timer.mode === 'down' && timer.value === timer.duration ? now + START_LEAD_MS : now;
  },
  'timer:pause'(state, _, now) {
    state.timer.value = timerValue(state.timer, now);
    state.timer.startedAt = null;
  },
  'timer:reset'(state) {
    state.timer = initialTimer(state.timer.mode, state.timer.duration);
    state.signal = null;
  },
  'timer:set-part'(state, { part, value }, now) {
    const { timer } = state;
    if (timer.mode === 'clock') throw Error('Güncel saat düzenlenemez.');
    if (!['hours', 'minutes', 'seconds'].includes(part) || !Number.isInteger(value) || value < 0) throw Error('Geçersiz süre.');
    const current = timerValue(timer, now) / 1000;
    const seconds = timer.mode === 'down' ? Math.ceil(current) : Math.floor(current);
    const hours = Math.floor(seconds / 3600);
    const limit = part === 'hours' ? 24 : 59;
    if (value > limit) throw Error('Geçersiz süre.');
    const units = { hours: 3600, minutes: 60, seconds: 1 };
    const currentParts = { hours, minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60 };
    const next = seconds + (value - currentParts[part]) * units[part];
    if (next * 1000 > MAX_MS) throw Error('Süre 24 saati aşamaz.');
    if (timer.mode === 'down' && !state.activeItem && timer.startedAt === null && timer.value === timer.duration && next > 0) {
      timer.duration = next * 1000;
    }
    timer.value = next * 1000;
    if (timer.startedAt !== null) timer.startedAt = Math.max(now, timer.startedAt);
  },
  'timer:adjust'(state, data, now) {
    if (![-60_000, -10_000, 10_000, 60_000].includes(data.delta)) throw Error('Geçersiz süre farkı.');
    const { timer } = state;
    if (timer.mode === 'clock') return;
    const fresh = timer.mode === 'down' && !state.activeItem && timer.startedAt === null && timer.value === timer.duration;
    timer.value = Math.max(0, Math.min(MAX_MS, timerValue(timer, now) + data.delta));
    if (fresh && timer.value > 0) timer.duration = timer.value;
    if (timer.mode === 'down' && timer.value === 0) {
      timer.startedAt = null;
      signal(state, now);
    } else if (timer.startedAt !== null) timer.startedAt = Math.max(now, timer.startedAt);
  },
  'timer:configure'(state, data) {
    if (!['up', 'down', 'clock'].includes(data.mode) || !validDuration(data.duration)) throw Error('Geçersiz mod veya süre.');
    state.timer = initialTimer(data.mode, data.duration);
    state.activeItem = null;
    state.signal = null;
  },
  'message:send'(state, data, now) {
    if (typeof data.text !== 'string' || data.text.length > 200) throw Error('Mesaj en fazla 200 karakter olabilir.');
    state.message = data.text.trim() ? { text: data.text.trim(), large: data.large === true } : null;
    if (data.flash === true) signal(state, now + 250, 'cue');
  },
  'appearance:update'(state, data) {
    const { theme, bg, fg, progress, output } = data;
    if (!Object.hasOwn(themes, theme) || !color(bg) || !color(fg) || typeof progress !== 'boolean' ||
        !['normal', 'chroma', 'transparent'].includes(output)) throw Error('Geçersiz görünüm.');
    state.appearance = { theme, bg, fg, progress, output };
  },
  'circuit:set'(state, data) {
    if (data.id !== '' && !CIRCUITS.some(circuit => circuit.id === data.id)) throw Error('Geçersiz parkur.');
    state.circuit = data.id;
  },
  'alarm:update'(state, data) {
    if (!validNotes(data.notes)) throw Error('Geçersiz alarm melodisi.');
    state.alarm = { notes: [...data.notes] };
  },
  'rundown:add'(state, data) {
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!name || name.length > 80 || !validDuration(data.duration) || state.rundown.length >= 40) throw Error('Geçersiz sıra öğesi veya liste dolu.');
    state.rundown.push({ id: randomBytes(8).toString('hex'), name, duration: data.duration });
  },
  'rundown:remove'(state, data) {
    state.rundown = state.rundown.filter(item => item.id !== data.id);
    if (state.activeItem === data.id) state.activeItem = null;
  },
  'rundown:move'(state, data) {
    if (![1, -1].includes(data.direction)) throw Error('Geçersiz yön.');
    const index = state.rundown.findIndex(item => item.id === data.id);
    const target = index + data.direction;
    if (index < 0 || target < 0 || target >= state.rundown.length) return;
    [state.rundown[index], state.rundown[target]] = [state.rundown[target], state.rundown[index]];
  },
  'rundown:start'(state, _, now) {
    const first = state.rundown[0];
    if (!first) throw Error('Sıraya en az bir zamanlayıcı ekleyin.');
    loadRundownItem(state, first, now + START_LEAD_MS);
    state.signal = null;
  },
  'rundown:select'(state, data, now) {
    const item = state.rundown.find(entry => entry.id === data.id);
    if (!item) throw Error('Sıra öğesi bulunamadı.');
    if (data.start === true && state.plan !== 'pro') throw Error('Hızlı geçiş Pro özelliğidir.');
    const wasStopped = state.timer.startedAt === null;
    loadRundownItem(state, item, data.start === true ? (wasStopped ? now + START_LEAD_MS : now) : null);
    state.signal = null;
  },
};

function applyCommand(room, event, data = {}) {
  const now = Date.now();
  const { timer } = room.state;
  if (timer.mode === 'down' && timer.startedAt !== null && timer.startedAt + timer.value <= now) {
    finish(room, timer.startedAt + timer.value);
  }
  const current = room.state.timer;
  const priorValue = timerValue(current, now);
  const wasRunning = current.startedAt !== null;
  commands[event](room.state, data ?? {}, now);
  if ((event === 'timer:adjust' || event === 'timer:set-part') && current.mode === 'down' && priorValue > 0 && current.value === 0) {
    finish(room, now, wasRunning);
    return;
  }
  schedule(room);
  publish(room);
}

io.on('connection', socket => {
  socket.on('sync:ping', ack => { if (typeof ack === 'function') ack(Date.now()); });
  socket.on('room:join', (data, ack) => {
    if (typeof ack !== 'function') return;
    const room = rooms.get(data?.roomId);
    if (!room) return ack({ error: 'Oda bulunamadı veya süresi doldu.' });
    if (socket.data.roomId) socket.leave(socket.data.roomId);
    room.touchedAt = Date.now();
    socket.data.roomId = room.state.id;
    socket.data.controller = validToken(data.controllerToken, room.controllerToken);
    socket.join(room.state.id);
    ack({ state: snapshot(room), controller: socket.data.controller });
  });

  for (const event of Object.keys(commands)) {
    socket.on(event, (data, ack) => {
      if (typeof ack !== 'function') return;
      const room = rooms.get(socket.data.roomId);
      if (!room || !socket.data.controller) return ack({ error: 'Bu işlem için yönetici yetkisi gerekli.' });
      try {
        applyCommand(room, event, data);
        ack({ ok: true });
      } catch (error) {
        ack({ error: error.message });
      }
    });
  }
});

setInterval(() => {
  for (const [id, room] of rooms) {
    if (Date.now() - room.touchedAt < MAX_MS || io.sockets.adapter.rooms.has(id)) continue;
    clearTimeout(room.timeout);
    codes.delete(room.state.code);
    rooms.delete(id);
  }
}, 60_000).unref();

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
app.use(express.static(dist));
app.get('/{*path}', (_, res) => res.sendFile('index.html', { root: dist }));
server.listen(Number(process.env.PORT ?? 3001), '0.0.0.0', () => {
  console.log('ShareTimer hazır.');
});

if (process.env.STOAT_BOT_TOKEN) {
  const publicUrl = new URL(process.env.PUBLIC_BASE_URL ?? '');
  if (publicUrl.protocol !== 'https:' || publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash ||
      publicUrl.username || publicUrl.password) {
    throw Error('PUBLIC_BASE_URL bir HTTPS site adresi olmalı.');
  }
  const stoat = createStoatHandler({
    publicOrigin: publicUrl.origin,
    createRoom,
    getRoom: id => rooms.get(id),
    applyCommand,
  });
  stoatBot = startStoatBot({ token: process.env.STOAT_BOT_TOKEN, ...stoat });
  server.on('close', stoatBot.stop);
}