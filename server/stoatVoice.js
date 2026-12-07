import { formatTimer } from '../shared/timer.js';

const voiceHelp = '\nSesli kanal sohbetinde: `!timer join` ve `!timer leave`.';

export { voiceHelp };

export function createVoiceCommands({ api, headers, getChannelRoom }) {
  let active = null;
  let pending = false;

  let displayed = 'CoTimer';
  let updating = false;
  let nextUpdate = 0;
  const ticker = setInterval(updateName, 2000);
  ticker.unref();

  return { handle, stop, finish, shutdown };

  async function updateName() {
    if (updating || Date.now() < nextUpdate) return;
    const timer = active && getChannelRoom(active.channel)?.state.timer;
    const name = timer?.mode === 'down' ? 'CoTimer • ' + formatTimer(timer, Date.now()) : 'CoTimer';
    if (displayed === name) return;
    updating = true;
    nextUpdate = Date.now() + 2000;
    try {
      const response = await fetch(api + '/users/@me', {
        method: 'PATCH', headers, body: JSON.stringify({ display_name: name }),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) displayed = name;
      else nextUpdate = Date.now() + 15_000;
    } catch {
      nextUpdate = Date.now() + 15_000;
    } finally {
      updating = false;
    }
  }

  async function finish(roomId) {
    const session = active;
    if (!session || getChannelRoom(session.channel)?.state.id !== roomId || session.playing) return;

    let source;
    let track;
    let publication;
    const participant = session.room.localParticipant;
    if (!participant) return;
    session.playing = true;
    try {
      const { AudioFrame, AudioSource, LocalAudioTrack, TrackPublishOptions, TrackSource } = await import('@livekit/rtc-node');
      const rate = 48_000;
      const samples = 480;
      source = new AudioSource(rate, 1);
      track = LocalAudioTrack.createAudioTrack('CoTimer', source);
      publication = await participant.publishTrack(track, new TrackPublishOptions({ source: TrackSource.SOURCE_MICROPHONE }));
      for (let frame = 0; frame < 80 && active === session; frame++) {
        const pcm = new Int16Array(samples);
        for (let i = 0; i < samples; i++) {
          const t = (frame * samples + i) / rate;
          const note = t < 0.3 ? t : t - 0.39;
          if (note < 0 || note >= 0.3) continue;
          const envelope = Math.min(1, note * 50, (0.3 - note) * 12);
          pcm[i] = Math.round(6000 * envelope * Math.sin(2 * Math.PI * (t < 0.3 ? 660 : 880) * t));
        }
        await source.captureFrame(new AudioFrame(pcm, rate, 1, samples));
      }
      await source.waitForPlayout();
    } catch {
      console.warn('CoTimer sesli uyarıyı çalamadı. Konuşma iznini kontrol edin.');
    } finally {
      if (publication?.sid) await participant.unpublishTrack(publication.sid).catch(() => {});
      await track?.close(false).catch(() => {});
      await source?.close().catch(() => {});
      session.playing = false;
    }
  }

  async function shutdown() {
    clearInterval(ticker);
    await stop();
  }

  async function handle({ channel, author, content }) {
    const match = /^!timer\s+(join|leave)$/i.exec(content?.trim?.() ?? '');
    if (!match || !channel || !author) return;
    if (pending) return 'Sesli bağlantı kuruluyor. Biraz sonra tekrar dene.';

    if (match[1].toLowerCase() === 'leave') {
      if (active?.channel !== channel) return 'Bu sesli kanala bağlı değilim.';
      if (active.owner !== author) return 'Botu yalnızca sesli kanala çağıran kişi çıkarabilir.';
      await stop();
      return 'Sesli kanaldan ayrıldım.';
    }

    if (active) {
      return active.channel === channel ? 'Bu sesli kanala zaten bağlıyım.' : 'Başka bir sesli kanala bağlıyım.';
    }

    pending = true;
    let room;
    let connected = false;
    try {
      const response = await fetch(api + '/channels/' + encodeURIComponent(channel) + '/join_call', {
        method: 'POST',
        headers,
        body: '{}',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        if (error.type === 'NotAVoiceChannel' || error.type === 'UnknownNode') {
          return 'Önce bir sesli kanala katıl, ardından o kanalın sohbetine `!timer join` yaz.';
        }
        if (response.status === 403) return 'Bu kanala bağlanma iznim yok.';
        console.warn('Stoat sesli kanal isteği başarısız:', response.status);
        return 'Stoat sesli bağlantı isteğini kabul etmedi.';
      }

      const { url, token } = await response.json();
      if (typeof token !== 'string' || !['wss:', 'https:'].includes(new URL(url).protocol)) {
        return 'Stoat geçerli bir sesli bağlantı bilgisi döndürmedi.';
      }
      const { Room, RoomEvent } = await import('@livekit/rtc-node');
      room = new Room();
      room.on(RoomEvent.Disconnected, () => { if (active?.room === room) active = null; });
      await room.connect(url, token, { autoSubscribe: false, dynacast: false });
      active = { channel, owner: author, room };
      connected = true;
      return 'Sesli kanala katıldım. Ayrılmam için `!timer leave` yaz.';
    } catch {
      console.warn('CoTimer sesli bağlantısı kurulamadı.');
      return 'Sesli kanala bağlanamadım.';
    } finally {
      if (!connected) await room?.disconnect().catch(() => {});
      pending = false;
    }
  }

  async function stop() {
    if (!active) return;
    const { room } = active;
    try {
      await room.disconnect();
    } finally {
      if (active?.room === room) active = null;
    }
  }
}
