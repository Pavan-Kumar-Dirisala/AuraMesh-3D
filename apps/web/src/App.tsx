import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import QrScanner from 'qr-scanner';
import { solve, type Mode, type Speaker, type Tag } from './MeshSpatialSolver';
import { SpeakerGraph } from './audio';
import { Link } from './net';
import { RoomCanvas } from './RoomCanvas';
import { measure } from './calibrate';

const MODES: [Mode, string, string][] = [['together', 'Listen together', 'Same stereo song on every device'],
  ['cinema_3d', 'Cinema 3D', 'Each speaker takes a position'], ['orbit_8d', 'Orbit 8D', 'Sound circles the room'], ['party_sync', 'Party', 'Loud and even']];
const PRESETS = [[-30, 30], [-30, 30, 0], [-35, 35, -120, 120], [-30, 30, 0, -120, 120], [-30, 30, 0, -110, 110, 180]];
const desktop = /Electron/.test(navigator.userAgent);
const place = (id: string, deg: number, tags: Tag[] = ['full']): Speaker =>
  ({ id, x: 2 * Math.sin((deg * Math.PI) / 180), y: 2 * Math.cos((deg * Math.PI) / 180), z: 0, tags });
const go = (view: string, room = '') => location.assign(`?view=${view}${room && `&room=${encodeURIComponent(room)}`}`);
const newCode = () => Math.random().toString(36).slice(2, 8);

function Home() {
  return <section className="space-y-4 text-center">
    <div className="rings" aria-hidden />
    <p className="text-lg">Every phone and speaker in the room, playing as one.</p>
    <button className="choice bg-coral text-ink" onClick={() => go('host')}><b>Host</b><span>Play music from this computer</span></button>
    <button className="choice bg-surface" onClick={() => go('node')}><b>Partner</b><span>Scan the host’s code and listen</span></button>
  </section>;
}

function Host() {
  const [room] = useState(() => new URLSearchParams(location.search).get('room') || localStorage.getItem('room') || newCode());
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [mode, setMode] = useState<Mode>('together');
  const [online, setOnline] = useState(false);
  const [live, setLive] = useState(false);
  const [error, setError] = useState('');
  const [qr, setQr] = useState('');
  const link = useRef<Link>(); const stop = useRef(() => {});
  const url = `${location.origin}/?view=node&room=${room}`;
  useEffect(() => {
    localStorage.setItem('room', room);
    QRCode.toDataURL(url, { margin: 1, width: 360 }).then(setQr);
    link.current = new Link(room, 'host', 'host', m => {
      if (m.type === 'closed') { setOnline(false); setError('Connection lost. Reload the page.'); }
      if (m.type !== 'peers') return;
      setOnline(true);
      setSpeakers(old => (m.ids as string[]).map((id, i) => old.find(s => s.id === id) ?? place(id, i % 2 ? 30 : -30)));
    });
    return () => { stop.current(); link.current?.ws.close(); };
  }, []);
  useEffect(() => { if (online) link.current?.ws.send(JSON.stringify({ type: 'state', speakers, mode })); }, [speakers, mode, online]);

  const share = async () => {
    try {
      setError('');
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, systemAudio: 'include',
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: true } } as any);
      if (!stream.getAudioTracks().length) { stream.getTracks().forEach(t => t.stop()); return setError('No audio came through. Choose “Entire screen” and switch on system audio.'); }
      const c = new AudioContext({ sampleRate: 48000 });
      const code = `registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Int16Array(4096);this.n=0}
      process([i]){if(!i[0])return true;const L=i[0],R=i[1]||L;for(let k=0;k<L.length;k++){for(const v of[L[k],R[k]])this.b[this.n++]=Math.max(-1,Math.min(1,v))*32767}
      if(this.n===4096){this.port.postMessage(this.b);this.n=0}return true}})`;
      await c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      const tap = new AudioWorkletNode(c, 'tap', { numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
      c.createMediaStreamSource(stream).connect(tap);
      let pts = 0;
      tap.port.onmessage = e => {
        const l = link.current!, pcm = e.data as Int16Array, target = l.now() + 500;
        if (Math.abs(pts - target) > 100) pts = target;
        const buf = new ArrayBuffer(16 + pcm.byteLength), h = new DataView(buf);
        h.setFloat64(0, pts, true); h.setUint32(8, 48000, true); new Int16Array(buf, 16).set(pcm);
        if (l.ws.readyState === 1 && l.ws.bufferedAmount < 200000) l.ws.send(buf);
        pts += pcm.length / 96;
      };
      stop.current = () => { stop.current = () => {}; stream.getTracks().forEach(t => t.stop()); c.close(); setLive(false); };
      stream.getTracks().forEach(t => (t.onended = () => stop.current()));
      setLive(true);
    } catch { setError('Sharing was cancelled or blocked. Try again.'); }
  };
  const autoArrange = () => setSpeakers(v => v.map((s, i) => ({ ...place(s.id, PRESETS[v.length - 2]?.[i] ?? (i * 360) / v.length, s.tags) })));
  const mix = solve(speakers, mode);
  return <div className="space-y-4">
    <section className="card text-center">
      <h2>1. Invite partners</h2>
      {qr && <img className="mx-auto w-48 rounded-xl" src={qr} alt="QR code to join" />}
      <p>Or enter code <b className="text-aqua text-xl">{room}</b></p>
      <button className="btn" onClick={() => navigator.clipboard.writeText(url)}>Copy invite link</button>
      <p>{online ? `${speakers.length} connected` : 'Connecting to server…'}</p>
    </section>
    <section className="card">
      <h2>2. Play</h2>
      <button className="choice bg-coral text-ink" onClick={live ? () => stop.current() : share}><b>{live ? 'Stop sharing' : 'Share computer audio'}</b></button>
      {!desktop && <p>In the pop-up pick “Entire screen” and turn on system audio. If your browser doesn’t offer it, use the EchoGrid desktop app.</p>}
      <p>Turn this computer’s speakers low to avoid an echo. Video will run about half a second ahead.</p>
      {error && <p role="alert" className="text-coral">{error}</p>}
    </section>
    <section className="card">
      <h2>3. Choose a sound</h2>
      <div className="grid grid-cols-2 gap-2">{MODES.map(([m, name, about]) =>
        <button key={m} aria-pressed={m === mode} className="tile" onClick={() => setMode(m)}><b>{name}</b><span>{about}</span></button>)}</div>
    </section>
    {mode !== 'together' && speakers.length > 0 && <section className="card">
      <h2>Arrange your room</h2>
      <p>Drag each speaker to where it sits.</p>
      <RoomCanvas speakers={speakers} mode={mode} move={(id, x, y) => setSpeakers(v => v.map(s => s.id === id ? { ...s, x, y } : s))} />
      <button className="btn" onClick={autoArrange}>Arrange automatically</button>
      {speakers.map(s => <label key={s.id} className="flex justify-between">{mix[s.id].role} ({s.id})
        <select className="bg-ink rounded p-1" value={s.tags[0]} onChange={e => setSpeakers(v => v.map(x => x.id === s.id ? { ...x, tags: [e.target.value as Tag] } : x))}>
          <option value="full">Full range</option><option value="vocal">Voices</option><option value="sub">Bass</option></select></label>)}
    </section>}
  </div>;
}

function Scan() {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!on) return;
    const s = new QrScanner(video.current!, r => {
      try { const room = new URL(r.data).searchParams.get('room'); if (room) { s.stop(); go('node', room); } } catch { setError('That isn’t an EchoGrid code.'); }
    }, { preferredCamera: 'environment', highlightScanRegion: true });
    s.start().catch(() => setError('Camera unavailable. Type the code instead.'));
    return () => s.destroy();
  }, [on]);
  return <section className="card text-center">
    <h2>Join a host</h2>
    <video ref={video} className={on ? 'w-full rounded-xl' : 'hidden'} />
    {!on && <button className="choice bg-coral text-ink" onClick={() => setOn(true)}><b>Scan QR code</b></button>}
    <input className="bg-ink w-full rounded-xl p-3 text-center" placeholder="Or type the room code" value={code} onChange={e => setCode(e.target.value.trim().toLowerCase())} />
    <button className="btn" disabled={!code} onClick={() => go('node', code)}>Join with code</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}

function Node({ room }: { room: string }) {
  const [joined, setJoined] = useState(false);
  const [info, setInfo] = useState('Connect your speaker or earphones, then tap start.');
  const [note, setNote] = useState('');
  const [offset, setOffset] = useState(0);
  const [trim, setTrim] = useState(1);
  const ref = useRef({ offset, trim }); ref.current = { offset, trim };
  const ctx = useRef<AudioContext>();
  const join = async () => {
    setJoined(true);
    const c = new AudioContext(); ctx.current = c; await c.resume();
    const lock = () => (navigator as any).wakeLock?.request('screen').catch(() => {});
    lock(); document.addEventListener('visibilitychange', () => !document.hidden && lock());
    const id = 'n' + newCode().slice(0, 4);
    const g = new SpeakerGraph(c, 1 + Math.floor(Math.random() * 1e6));
    let speakers: Speaker[] = [], mode: Mode = 'together', next = 0;
    const link = new Link(room, 'node', id, m => {
      if (m.type === 'state') ({ speakers, mode } = m);
      if (m.type === 'closed') setInfo('Disconnected. Reload to rejoin.');
    }, data => {
      const h = new DataView(data), pts = h.getFloat64(0, true), pcm = new Int16Array(data, 16);
      const ts = c.getOutputTimestamp(), local = pts - link.offset + ref.current.offset;
      let when = ts.performanceTime ? ts.contextTime! + (local - ts.performanceTime) / 1000 : c.currentTime + (local - performance.now()) / 1000;
      if (Math.abs(when - next) < 0.02) when = next;
      if (when < c.currentTime) return;
      const buf = c.createBuffer(2, pcm.length / 2, h.getUint32(8, true));
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = pcm[i * 2 + ch] / 32768; }
      const src = new AudioBufferSourceNode(c, { buffer: buf });
      src.connect(mode === 'together' ? g.output : g.input); src.start(when); next = when + buf.duration;
      const mix = solve(speakers.some(s => s.id === id) ? speakers : [place(id, 0)], mode, pts / 1000)[id];
      g.apply(mix, when); g.output.gain.value = ref.current.trim;
      setInfo(mode === 'together' ? 'Playing in stereo' : `You are ${mix.role.toLowerCase()}`);
    });
    setInfo('Ready. Waiting for the host to play.');
  };
  const calibrate = async () => {
    try {
      const ms = await measure(ctx.current!);
      if (!(ms > 0)) return setNote('Didn’t hear the chirp. Turn the speaker up and retry.');
      setOffset(Math.round(Math.max(-300, Math.min(300, 200 - ms)))); setNote(`Synced. Delay measured: ${ms.toFixed(0)} ms`);
    } catch { setNote('Allow the microphone and retry.'); }
  };
  return <section className="card text-center">
    <p>Room <b className="text-aqua">{room}</b></p>
    <div className={joined ? 'rings live' : 'rings'} aria-hidden />
    <p className="text-xl" aria-live="polite">{info}</p>
    {!joined ? <button className="choice bg-coral text-ink" onClick={join}><b>Start listening</b></button> : <>
      <label className="block">Volume<input type="range" min={0} max={1.5} step={0.05} value={trim} onChange={e => setTrim(+e.target.value)} /></label>
      <label className="block">Timing {offset} ms<input type="range" min={-300} max={300} value={offset} onChange={e => setOffset(+e.target.value)} /></label>
      <button className="btn" onClick={calibrate}>Auto-sync with a chirp</button><p>{note}</p></>}
  </section>;
}

export default function App() {
  const q = new URLSearchParams(location.search), view = q.get('view'), room = q.get('room');
  return <main className="mx-auto max-w-md space-y-4 p-4">
    <header className="flex items-center justify-between"><a href="/" className="brand">EchoGrid</a>{view && <a href="/" className="underline">Home</a>}</header>
    {view === 'host' ? <Host /> : view === 'node' ? (room ? <Node room={room} /> : <Scan />) : <Home />}
  </main>;
}
