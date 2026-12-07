const voiceHelp = '\nSesli kanal sohbetinde: `!timer join` ve `!timer leave`.';

export { voiceHelp };

export function createVoiceCommands({ api, headers }) {
  let active = null;
  let pending = false;

  return { handle, stop };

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
