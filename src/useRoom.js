import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

export function useRoom(roomId, controllerToken) {
  const socketRef = useRef(null);
  const clock = useRef({ offset: Date.now() - performance.now(), samples: [] });
  const [state, setState] = useState(null);
  const [online, setOnline] = useState(false);
  const [controller, setController] = useState(false);
  const [latency, setLatency] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!roomId) return;
    const socket = io();
    socketRef.current = socket;
    let generation = 0;
    let alive = true;
    const ping = () => {
      if (!socket.connected) return;
      const started = performance.now();
      const run = generation;
      socket.timeout(3000).emit('sync:ping', (failed, serverTime) => {
        if (failed || !alive || generation !== run || typeof serverTime !== 'number') return;
        const ended = performance.now();
        const rtt = ended - started;
        const samples = clock.current.samples;
        samples.push({ rtt, offset: serverTime - (started + ended) / 2 });
        if (samples.length > 8) samples.shift();
        clock.current.offset = samples.reduce((best, sample) => sample.rtt < best.rtt ? sample : best).offset;
        setLatency(Math.round(rtt));
      });
    };
    const ingest = next => {
      if (!clock.current.samples.length) clock.current.offset = next.serverTime - performance.now();
      setState(previous => previous && previous.revision > next.revision ? previous : next);
    };
    socket.on('connect', () => {
      generation++;
      clock.current.samples = [];
      const run = generation;
      ping();
      socket.timeout(5000).emit('room:join', { roomId, controllerToken }, (failure, reply) => {
        if (!alive || run !== generation) return;
        if (failure || reply?.error) {
          setError(reply?.error ?? 'Odayla bağlantı kurulamadı.');
          return;
        }
        setError('');
        setController(reply.controller);
        ingest(reply.state);
        setOnline(true);
        ping();
      });
    });
    socket.on('sync:state', ingest);
    socket.on('connect_error', () => setError('Sunucuya ulaşılamıyor. Yeniden bağlanılıyor…'));
    socket.on('disconnect', () => {
      generation++;
      setOnline(false);
      setLatency(null);
    });
    const interval = setInterval(ping, 4000);
    document.addEventListener('visibilitychange', ping);
    return () => {
      alive = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', ping);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomId, controllerToken]);

  function send(event, data = {}) {
    const socket = socketRef.current;
    if (!socket?.connected || !online) return setError('Bağlantı yeniden kurulduğunda tekrar deneyin.');
    setError('');
    socket.timeout(5000).emit(event, data, (failure, reply) => {
      if (failure || reply?.error) setError(reply?.error ?? 'Sunucudan yanıt gelmedi. Bağlantı yavaş olabilir ya da sunucu bu işlemi henüz desteklemiyor olabilir.');
    });
  }

  return { state, online, controller, latency, error, send, clock };
}

export function useClock(clock, active = true) {
  const [now, setNow] = useState(() => clock ? performance.now() + clock.current.offset : Date.now());
  useEffect(() => {
    const tick = () => setNow(clock ? performance.now() + clock.current.offset : Date.now());
    tick();
    if (!active) return;
    const interval = setInterval(tick, 32);
    return () => clearInterval(interval);
  }, [clock, active]);
  return now;
}
