import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';
import { START_LEAD_MS } from '../shared/timer.js';

const PORT = '3918';
const base = 'http://127.0.0.1:' + PORT;
let server, controller, viewer, joined, roomId;

function connect(roomId, controllerToken) {
  const socket = io(base, { transports: ['websocket'] });
  return new Promise((resolve, reject) => {
    socket.once('connect_error', reject);
    socket.once('connect', async () => {
      const ack = await socket.emitWithAck('room:join', { roomId, controllerToken });
      resolve({ socket, ack });
    });
  });
}

const nextState = socket => new Promise(resolve => socket.once('sync:state', resolve));

// Yayınların sırası garanti olmadığı için koşulu sağlayan ilk durumu bekle.
function stateWhere(socket, check) {
  return new Promise(resolve => {
    const listen = state => {
      if (!check(state)) return;
      socket.off('sync:state', listen);
      resolve(state);
    };
    socket.on('sync:state', listen);
  });
}

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, STOAT_BOT_TOKEN: '' } });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', chunk => { if (String(chunk).includes('ShareTimer hazır.')) resolve(); });
    server.once('exit', code => reject(Error('Sunucu kapandı: ' + code)));
  });
  const room = await (await fetch(base + '/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
  roomId = room.id;
  const owner = await connect(room.id, room.controllerToken);
  controller = owner.socket;
  joined = owner.ack;
  viewer = (await connect(room.id)).socket;
});

after(() => {
  controller?.close();
  viewer?.close();
  server?.kill();
});

const send = (event, data = {}) => controller.timeout(3000).emitWithAck(event, data);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 150, `${actual} !~ ${expected}`);

async function startFrom(mode, duration) {
  await send('timer:configure', { mode, duration });
  const t0 = Date.now();
  const seen = stateWhere(viewer, st => st.timer.startedAt !== null);
  await send('timer:start');
  return { t0, state: await seen };
}

test('sıfırdan başlatma 1200 ms ileri', async () => {
  const { t0, state } = await startFrom('down', 30_000);
  near(state.timer.startedAt, t0 + START_LEAD_MS);
  assert.equal(state.timer.value, 30_000);
});

test('devam ettirme hemen başlar', async () => {
  await startFrom('down', 30_000);
  await sleep(START_LEAD_MS + 300);
  await send('timer:pause');
  const t0 = Date.now();
  const seen = stateWhere(viewer, st => st.timer.startedAt !== null);
  await send('timer:start');
  const { timer } = (await seen);
  near(timer.startedAt, t0);
  assert.ok(timer.value < 30_000);
});

test('bekleme sırasında duraklat, sonra başlat yine ileri', async () => {
  await startFrom('down', 30_000);
  const paused = stateWhere(viewer, st => st.timer.startedAt === null);
  await send('timer:pause');
  assert.equal((await paused).timer.value, 30_000);
  const t0 = Date.now();
  const seen = stateWhere(viewer, st => st.timer.startedAt !== null);
  await send('timer:start');
  near((await seen).timer.startedAt, t0 + START_LEAD_MS);
});

test('süre dolmuş sayaç sıfırdan başlar', async () => {
  await send('timer:configure', { mode: 'down', duration: 30_000 });
  await send('timer:adjust', { delta: -60_000 });
  const t0 = Date.now();
  const seen = stateWhere(viewer, st => st.timer.startedAt !== null);
  await send('timer:start');
  const { timer } = await seen;
  assert.equal(timer.value, 30_000);
  near(timer.startedAt, t0 + START_LEAD_MS);
});

test('bekleme sırasında +10 sn başlangıcı korur', async () => {
  const { state } = await startFrom('down', 30_000);
  const adjusted = stateWhere(viewer, st => st.timer.value === 40_000);
  await send('timer:adjust', { delta: 10_000 });
  const { timer } = await adjusted;
  assert.equal(timer.startedAt, state.timer.startedAt);
  assert.ok(timer.startedAt > Date.now());
});

test('bekleme sırasında saniye düzenleme başlangıcı korur', async () => {
  const { state } = await startFrom('down', 30_000);
  const edited = stateWhere(viewer, st => st.timer.value === 40_000);
  await send('timer:set-part', { part: 'seconds', value: 40 });
  assert.equal((await edited).timer.startedAt, state.timer.startedAt);
});

test('ileri sayımda bekleme yok', async () => {
  const t0 = Date.now();
  const { state } = await startFrom('up', 30_000);
  near(state.timer.startedAt, t0);
});

test('sıra başlatma 1200 ms ileri', async () => {
  await send('rundown:add', { name: 'A', duration: 20_000 });
  const t0 = Date.now();
  const seen = stateWhere(viewer, st => st.activeItem && st.timer.startedAt !== null);
  await send('rundown:start');
  const { timer } = await seen;
  near(timer.startedAt, t0 + START_LEAD_MS);
  assert.equal(timer.value, 20_000);
});

test('hiç çalışmamış sayaçta +1 dk süreyi günceller, başlatma yine ileri', async () => {
  await send('timer:configure', { mode: 'down', duration: 30_000 });
  await send('timer:adjust', { delta: 60_000 });
  const t0 = Date.now();
  const seen = stateWhere(viewer, st => st.timer.startedAt !== null);
  await send('timer:start');
  const { timer } = await seen;
  near(timer.startedAt, t0 + START_LEAD_MS);
  assert.equal(timer.duration, 90_000);
  assert.equal(timer.value, 90_000);
});
