import { createVoiceCommands, voiceHelp } from './stoatVoice.js';
import { formatTimer, MAX_MS } from '../shared/timer.js';

const help = 'ShareTimer: `!timer 15m` oluşturur. `!timer link` izleyici bağlantısını verir. Yönetici: `!timer start`, `pause`, `reset`, `close`.';
const actions = new Map([['start', 'timer:start'], ['pause', 'timer:pause'], ['reset', 'timer:reset'], ['close', 'timer:pause']]);

export function createStoatHandler({ publicOrigin, createRoom, getRoom, applyCommand }) {
  const channels = new Map();

  return { handle, getChannelRoom, timerMessage };

  function getChannelRoom(channel) {
    return getRoom(channels.get(channel)?.id);
  }

  function handle({ channel, author, content }) {
    if (typeof content !== 'string' || !channel || !author) return;
    const match = /^!timer(?:\s+(.*))?$/i.exec(content.trim());
    if (!match) return;
    const command = match[1]?.toLowerCase() ?? 'help';
    if (command === 'help') return help + voiceHelp;

    const session = channels.get(channel);
    let room = session && getRoom(session.id);
    if (session && !room) channels.delete(channel);

    const duration = /^(\d{1,5})(s|m|h)$/.exec(command);
    if (duration) {
      if (room) return 'Bu kanalda zaten bir zamanlayıcı var. Bağlantı için `!timer link`.';
      const ms = Number(duration[1]) * { s: 1000, m: 60_000, h: 3_600_000 }[duration[2]];
      if (ms < 1000 || ms > MAX_MS) return 'Süre 1 saniye ile 24 saat arasında olmalı.';
      room = createRoom(ms);
      if (!room) return 'Oda kapasitesi dolu.';
      channels.set(channel, { id: room.state.id, owner: author });
      return { content: timerMessage(room), roomId: room.state.id };
    }

    if (command !== 'link' && !actions.has(command)) return help + voiceHelp;
    if (!room) return 'Bu kanalda zamanlayıcı yok. Oluşturmak için `!timer 15m`.';
    if (command === 'link') return { content: timerMessage(room), roomId: room.state.id };
    if (session.owner !== author) return 'Sayacı yalnızca oluşturan kişi yönetebilir.';
    applyCommand(room, actions.get(command));
    if (command === 'close') {
      channels.delete(channel);
      return 'Zamanlayıcı duraklatıldı ve kanaldaki oda bağlantısı kaldırıldı.';
    }
    const status = { start: 'Başlatıldı', pause: 'Duraklatıldı', reset: 'Sıfırlandı' }[command];
    return status + ' • ' + formatTimer(room.state.timer, Date.now());
  };

  function timerMessage(room) {
    const { timer } = room.state;
    const remaining = formatTimer(timer, Date.now());
    const status = timer.startedAt !== null ? 'Çalışıyor' : timer.value === 0 ? 'Süre doldu' : 'Bekliyor';
    return '**Kalan süre: ' + remaining + '** • ' + status + '\n' + viewerLink(room)
      + '\n\x60!timer start\x60 · \x60!timer pause\x60 · \x60!timer reset\x60';
  }

  function viewerLink(room) {
    return 'İzleyici: ' + publicOrigin + '/viewer/' + room.state.id + '\nOda kodu: `' + room.state.code + '`';
  }
}

export function startStoatBot({ token, base = 'https://stoat.chat/api', handle, getChannelRoom, timerMessage }) {
  const api = base.replace(/\/+$/, '');
  const headers = { 'X-Bot-Token': token, 'Content-Type': 'application/json' };
  const voice = createVoiceCommands({ api, headers, getChannelRoom });
  let delay = 1000;
  let stopped = false;
  let socket;
  let reconnect;
  let heartbeat;
  let deadline;
  let ready = false;
  let lastPong = 0;

  const timerPosts = new Map();
  const timerTicker = setInterval(() => {
    for (const [channel, post] of timerPosts) {
      const room = getChannelRoom(channel);
      if (room?.state.id !== post.roomId) {
        timerPosts.delete(channel);
        continue;
      }
      if (!post.pending && Date.now() >= post.retryAt) updateTimerPost(channel, post, timerMessage(room));
    }
  }, 2000);
  timerTicker.unref();

  async function updateTimerPost(channel, post, content) {
    if (content === post.content) return;
    post.pending = true;
    try {
      const response = await fetch(messagePath(channel) + '/' + encodeURIComponent(post.messageId), {
        method: 'PATCH', headers, body: JSON.stringify({ content }), signal: AbortSignal.timeout(5000),
      });
      if (response.ok) post.content = content;
      else if (response.status === 404 || response.status === 403) {
        if (timerPosts.get(channel) === post) timerPosts.delete(channel);
      } else post.retryAt = Date.now() + 15_000;
    } catch {
      post.retryAt = Date.now() + 15_000;
    } finally {
      post.pending = false;
    }
  }

  function messagePath(channel) {
    return api + '/channels/' + encodeURIComponent(channel) + '/messages';
  }

  async function reply(channel, result) {
    const content = typeof result === 'string' ? result : result.content;
    const response = await fetch(messagePath(channel), {
      method: 'POST', headers, body: JSON.stringify({ content }), signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error('Stoat mesaj yanıtı: ' + response.status);
    if (!result.roomId || timerPosts.get(channel)?.roomId === result.roomId) return;
    const { _id: messageId } = await response.json();
    if (typeof messageId === 'string' && getChannelRoom(channel)?.state.id === result.roomId) {
      timerPosts.set(channel, { roomId: result.roomId, messageId, content, pending: false, retryAt: 0 });
    }
  }

  function retry() {
    clearInterval(heartbeat);
    clearTimeout(deadline);
    ready = false;
    if (stopped) return;
    reconnect = setTimeout(connect, delay);
    delay = Math.min(60_000, delay * 2);
  }

  async function connect() {
    try {
      const response = await fetch(api, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw Error('Stoat API durum kodu: ' + response.status);
      const { ws } = await response.json();
      if (stopped) return;
      const url = new URL(ws);
      if (url.protocol !== 'wss:') throw Error('Stoat için güvenli WebSocket gerekli.');
      url.searchParams.set('version', '1');
      url.searchParams.set('format', 'json');
      socket = new WebSocket(url);
      deadline = setTimeout(() => socket.close(), 15_000);
      socket.addEventListener('open', () => {
        socket.send(JSON.stringify({ type: 'Authenticate', token }));
      });
      function processEvent(data) {
        if (!data) return;
        if (data.type === 'Bulk' && Array.isArray(data.v)) {
          data.v.forEach(processEvent);
          return;
        }
        if (data.type === 'Ready' && !ready) {
          ready = true;
          delay = 1000;
          lastPong = Date.now();
          clearTimeout(deadline);
          heartbeat = setInterval(() => {
            if (Date.now() - lastPong > 45_000) return socket.close();
            if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'Ping', data: Date.now() }));
          }, 15_000);
          console.log('Stoat botu bağlı.');
        }
        if (data.type === 'Pong') lastPong = Date.now();
        if (data.type === 'Error') socket.close();
        if (!ready || data.type !== 'Message') return;
        voice.handle(data).then(voiceReply => {
          const content = voiceReply ?? handle(data);
          if (content) return reply(data.channel, content);
        }).catch(() => console.warn('Stoat komut yanıtı gönderilemedi.'));
      }
      socket.addEventListener('message', event => {
        let data;
        try { data = JSON.parse(event.data); } catch { return; }
        processEvent(data);
      });
      socket.addEventListener('close', retry, { once: true });
      socket.addEventListener('error', () => socket.close(), { once: true });
    } catch (error) {
      console.warn('Stoat bağlantısı kurulamadı:', error.message);
      retry();
    }
  }

  connect();
  return { finish: voice.finish, stop };

  function stop() {
    stopped = true;
    clearInterval(timerTicker);
    clearTimeout(reconnect);
    clearTimeout(deadline);
    clearInterval(heartbeat);
    socket?.close();
    voice.shutdown().catch(() => {});
  };
}
