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

  async function publishAudio(session) {
    if (session.audio) return session.audio;
    const participant = session.room.localParticipant;
    if (!participant) throw Error('Ses katılımcısı bulunamadı.');
    const { AudioFrame, AudioSource, LocalAudioTrack, TrackPublishOptions, TrackSource } = await import('@livekit/rtc-node');
    const source = new AudioSource(48_000, 1, 250);
    const track = LocalAudioTrack.createAudioTrack('CoTimer', source);
    try {
      await participant.publishTrack(track, new TrackPublishOptions({ source: TrackSource.SOURCE_MICROPHONE }));
      session.audio = { AudioFrame, source, track };
      return session.audio;
    } catch (error) {
      await track.close(false).catch(() => {});
      await source.close().catch(() => {});
      throw error;
    }
  }

  async function closeAudio(session) {
    if (!session.audio) return;
    const { track, source } = session.audio;
    session.audio = null;
    await track.close(false).catch(() => {});
    await source.close().catch(() => {});
  }

  async function playTone(session) {
    if (session.playing) return false;
    session.playing = true;
    try {
      const { AudioFrame, source } = await publishAudio(session);
      // Give receivers enough time to subscribe when the track had to be republished.
      await new Promise(resolve => setTimeout(resolve, 350));
      const rate = 48_000;
      const samples = 480;
      const notes = [660, 880, 1047];
      for (let frame = 0; frame < 180 && active === session; frame++) {
        const pcm = new Int16Array(samples);
        for (let i = 0; i < samples; i++) {
          const t = (frame * samples + i) / rate;
          const note = t % 0.5;
          if (t >= 1.5 || note >= 0.36) continue;
          const envelope = Math.min(1, note * 50, (0.36 - note) * 12);
          pcm[i] = Math.round(11_000 * envelope * Math.sin(2 * Math.PI * notes[Math.floor(t / 0.5)] * t));
        }
        await source.captureFrame(new AudioFrame(pcm, rate, 1, samples));
      }
      await source.waitForPlayout();
      if (active !== session) return false;
      console.log('CoTimer ses kanalına uyarı gönderdi.');
      return true;
    } catch {
      console.warn('CoTimer sesli uyarıyı çalamadı. Konuşma iznini kontrol edin.');
      return false;
    } finally {
      session.playing = false;
    }
  }

  async function finish(roomId) {
    const session = active;
    if (session && getChannelRoom(session.channel)?.state.id === roomId) await playTone(session);
  }

  async function shutdown() {
    clearInterval(ticker);
    await stop();
  }

  async function handle({ channel, author, content }) {
    const match = /^!timer\s+(join|leave|sound)$/i.exec(content?.trim?.() ?? '');
    if (!match || !channel || !author) return;
    if (pending) return 'Sesli bağlantı kuruluyor. Biraz sonra tekrar dene.';

    const command = match[1].toLowerCase();
    if (command === 'sound') {
      if (active?.channel !== channel) return 'Önce bu kanalda `!timer join` yaz.';
      if (active.owner !== author) return 'Ses testini botu çağıran kişi yapabilir.';
      const timer = getChannelRoom(channel)?.state.timer;
      const status = timer ? ' Sayaç: ' + formatTimer(timer, Date.now()) + '.' : ' Bu kanalda sayaç yok.';
      const played = await playTone(active);
      return (played ? 'Ses testini kanala gönderdim.' : 'Ses gönderilemedi. Bağlan ve Konuş izinlerini kontrol et.') + status;
    }

    if (command === 'leave') {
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
      room.on(RoomEvent.Disconnected, () => {
        if (active?.room !== room) return;
        const session = active;
        active = null;
        closeAudio(session).catch(() => {});
      });
      await room.connect(url, token, { autoSubscribe: false, dynacast: false });
      const session = { channel, owner: author, room };
      active = session;
      connected = true;
      try {
        await publishAudio(session);
        return 'Sesli kanala katıldım. Ses testi için `!timer sound` yaz.';
      } catch {
        console.warn('CoTimer mikrofon kanalını açamadı.');
        return 'Sesli kanala katıldım, ancak ses yayını açılamadı. Konuş iznini kontrol et.';
      }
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
    const session = active;
    const { room } = session;
    try {
      await room.disconnect();
    } finally {
      if (active === session) active = null;
      await closeAudio(session);
    }
  }
}
