import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';

const PORT = '3917';
const base = 'http://127.0.0.1:' + PORT;
let server, controller, viewer, joined;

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

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, STOAT_BOT_TOKEN: '' } });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', chunk => { if (String(chunk).includes('ShareTimer hazır.')) resolve(); });
    server.once('exit', code => reject(Error('Sunucu kapandı: ' + code)));
  });
  const room = await (await fetch(base + '/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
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

test('yeni oda boş alarmla başlar', () => {
  assert.deepEqual(joined.state.alarm, { notes: [] });
});

test('yönetici melodiyi kaydeder ve yayın gelir', async () => {
  const state = nextState(viewer);
  const ack = await controller.timeout(3000).emitWithAck('alarm:update', { notes: ['C5', 'E5', 'G5'] });
  assert.deepEqual(ack, { ok: true });
  assert.deepEqual((await state).alarm.notes, ['C5', 'E5', 'G5']);
});

test('geçersiz melodi reddedilir', async () => {
  for (const notes of [Array(13).fill('C5'), ['H9'], '<script>', null]) {
    assert.equal((await controller.timeout(3000).emitWithAck('alarm:update', { notes })).error, 'Geçersiz alarm melodisi.');
  }
});

test('sinyal türü: flaşlı mesaj cue, sıfıra ayarlama end', async () => {
  let state = nextState(viewer);
  await controller.timeout(3000).emitWithAck('message:send', { text: 'x', large: false, flash: true });
  assert.equal((await state).signal.kind, 'cue');
  await controller.timeout(3000).emitWithAck('timer:configure', { mode: 'down', duration: 30_000 });
  state = nextState(viewer);
  await controller.timeout(3000).emitWithAck('timer:adjust', { delta: -60_000 });
  assert.equal((await state).signal.kind, 'end');
});

test('izleyici değiştiremez', async () => {
  assert.equal((await viewer.timeout(3000).emitWithAck('alarm:update', { notes: [] })).error, 'Bu işlem için yönetici yetkisi gerekli.');
});
