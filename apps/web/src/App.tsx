import { useEffect, useRef, useState } from 'react';
import { solve, type Mode, type Speaker, type Tag } from './MeshSpatialSolver';
import { SpeakerGraph } from './audio';
import { Link } from './net';
import { RoomCanvas } from './RoomCanvas';
import { measure } from './calibrate';
import QRCode from 'qrcode';

const btn = 'rounded border border-teal-700 px-3 py-2 hover:bg-teal-950';
const MODES: Mode[] = ['cinema_3d', 'orbit_8d', 'party_sync'];
const place = (id: string, deg: number, tags: Tag[] = ['full']): Speaker =>
  ({ id, x: 2 * Math.sin((deg * Math.PI) / 180), y: 2 * Math.cos((deg * Math.PI) / 180), z: 0, tags });
const PRESETS = [[-30, 30], [-30, 30, 0], [-35, 35, -120, 120], [-30, 30, 0, -120, 120], [-30, 30, 0, -110, 110, 180]];

/** synthetic test: centre voice tone, low pulse, hard-left and hard-right blips */
function testLoop(c: AudioContext) {
  const sr = c.sampleRate, b = c.createBuffer(2, sr * 4, sr);
  for (let i = 0; i < b.length; i++) {
    const t = i / sr, beat = t % 0.5, sec = Math.floor(t);
    const low = 0.3 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-8 * beat);
    const voice = 0.12 * Math.sin(2 * Math.PI * 440 * t) * (sec % 2 ? 0 : Math.sin(Math.PI * (t % 1)));
    const blip = 0.2 * Math.sin(2 * Math.PI * (sec % 4 === 1 ? 900 : 1400) * t) * Math.exp(-10 * (t % 0.25));
    b.getChannelData(0)[i] = low + voice + (sec === 1 ? blip : 0);
    b.getChannelData(1)[i] = low + voice + (sec === 3 ? blip : 0);
  }
  return b;
}

function ModePick({ mode, set }: { mode: Mode; set: (m: Mode) => void }) {
  return <div className="flex gap-2">{MODES.map(m =>
    <button key={m} className={`${btn} ${m === mode ? 'bg-teal-800' : ''}`} onClick={() => set(m)}>{m}</button>)}</div>;
}

function Simulator() {
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [mode, setMode] = useState<Mode>('cinema_3d');
  const audio = useRef<{ c: AudioContext; graphs: Map<string, SpeakerGraph> }>();
  const stop = () => { audio.current?.c.close(); audio.current = undefined; };
  const start = (degs: number[]) => {
    stop();
    const list = degs.map((d, i) => place(`s${i}`, d));
    const c = new AudioContext(), src = new AudioBufferSourceNode(c, { buffer: testLoop(c), loop: true });
    const graphs = new Map(list.map((s, i) => {
      const p = new StereoPannerNode(c, { pan: Math.sin((degs[i] * Math.PI) / 180) });
      p.connect(c.destination);
      const g = new SpeakerGraph(c, i + 7, p);
      src.connect(g.input);
      return [s.id, g] as const;
    }));
    src.start(); audio.current = { c, graphs }; setSpeakers(list);
  };
  useEffect(() => {
    const tick = () => {
      const a = audio.current; if (!a) return;
      const mix = solve(speakers, mode, a.c.currentTime);
      a.graphs.forEach((g, id) => g.apply(mix[id]));
    };
    tick(); const i = setInterval(tick, 50); return () => clearInterval(i);
  }, [speakers, mode]);
  useEffect(() => stop, []);
  const mix = solve(speakers, mode);
  return <section className="space-y-3">
    <div className="flex flex-wrap gap-2">{PRESETS.map((p, i) => <button key={i} className={btn} onClick={() => start(p)}>{p.length} speakers</button>)}</div>
    <ModePick mode={mode} set={setMode} />
    <p>Click a speaker to drop it and hear the others take over. Use headphones.</p>
    {speakers.map(s => <button key={s.id} className={`${btn} block w-full text-left`}
      onClick={() => setSpeakers(v => v.map(x => x.id === s.id ? { ...x, muted: !x.muted } : x))}>
      {mix[s.id].role}: low {mix[s.id].low.toFixed(2)}, centre {mix[s.id].center.toFixed(2)}, side {mix[s.id].side.toFixed(2)}</button>)}
  </section>;
}

function Host({ room }: { room: string }) {
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [mode, setMode] = useState<Mode>('cinema_3d');
  const [status, setStatus] = useState('Connecting');
  const link = useRef<Link>();
  const [levels, setLevels] = useState([0, 0, 0, 0]);
  const [qr, setQr] = useState('');
  const joinUrl = `${location.origin}${location.pathname}?view=node&room=${room}`;
  useEffect(() => { QRCode.toDataURL(joinUrl).then(setQr); }, [joinUrl]);
  const autoAssign = () => setSpeakers(v => {
    const mains = v.filter(s => !s.tags.includes('sub')), angles = PRESETS[mains.length - 2];
    return v.map(s => { const i = mains.indexOf(s); return angles && i >= 0 ? { ...place(s.id, angles[i], s.tags), muted: s.muted } : s; });
  });
  useEffect(() => {
    link.current = new Link(room, 'host', 'host', m => {
      if (m.type === 'closed') setStatus('Disconnected. Reload to reconnect.');
      if (m.type !== 'peers') return;
      setStatus('Connected');
      setSpeakers(old => (m.ids as string[]).map((id, i) => old.find(s => s.id === id) ?? place(id, i % 2 ? 30 : -30)));
    });
    return () => link.current?.ws.close();
  }, [room]);
  useEffect(() => { if (status === 'Connected') link.current?.ws.send(JSON.stringify({ type: 'state', speakers, mode })); }, [speakers, mode, status]);

  const capture = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true,
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: true } as any });
      if (!stream.getAudioTracks().length) return setStatus('No audio. Share a tab and tick "Also share tab audio".');
      const c = new AudioContext({ sampleRate: 48000 });
      const code = `registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Int16Array(4096);this.n=0}
      process([i]){if(!i[0])return true;const L=i[0],R=i[1]||L;for(let k=0;k<L.length;k++){for(const v of[L[k],R[k]])this.b[this.n++]=Math.max(-1,Math.min(1,v))*32767}
      if(this.n===4096){this.port.postMessage(this.b);this.n=0}return true}})`;
      await c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      const tap = new AudioWorkletNode(c, 'tap', { numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
      c.createMediaStreamSource(stream).connect(tap);
      const meter = new SpeakerGraph(c, 1, new GainNode(c, { gain: 0 }));
      c.createMediaStreamSource(stream).connect(meter.input);
      const an = Object.values(meter.g).map(n => { const a = c.createAnalyser(); meter.apply({ low: 1, center: 1, side: 1, ambience: 1, delayMs: 0, role: '' }); n.connect(a); return a; });
      const d = new Float32Array(2048);
      const timer = setInterval(() => setLevels(an.map(a => { a.getFloatTimeDomainData(d); return Math.min(1, Math.sqrt(d.reduce((t, x) => t + x * x, 0) / d.length) * 4); })), 100);
      let pts = 0;
      tap.port.onmessage = e => {
        const l = link.current!, pcm = e.data as Int16Array, ms = (pcm.length / 2 / 48000) * 1000, target = l.now() + 500;
        if (Math.abs(pts - target) > 100) pts = target;
        const buf = new ArrayBuffer(16 + pcm.byteLength), h = new DataView(buf);
        h.setFloat64(0, pts, true); h.setUint32(8, 48000, true);
        new Int16Array(buf, 16).set(pcm);
        if (l.ws.readyState === 1 && l.ws.bufferedAmount < 200000) l.ws.send(buf);
        pts += ms;
      };
      stream.getTracks()[0].onended = () => { clearInterval(timer); c.close(); setStatus('Connected'); };
    } catch { setStatus('Capture was cancelled or blocked. Try again.'); }
  };
  const mix = solve(speakers, mode);
  return <section className="space-y-3">
    <p>Room <b>{room}</b>. {status}. DRM-protected video may capture as silence. Keep the host speakers muted to avoid echo.</p>
    <button className={btn} onClick={capture}>Share tab audio</button>
    <ModePick mode={mode} set={setMode} />
    {qr && <div><img src={qr} alt="Join code" width={140} /><p className="break-all">{joinUrl}</p></div>}
    <p>Lip sync: delay your video by about 500 ms. Sound is buffered that long.</p>
    {['Bass', 'Dialogue', 'Sides', 'Ambience'].map((n, i) => <label key={n} className="flex gap-2"><span className="w-24">{n}</span><meter className="flex-1" value={levels[i]} /></label>)}
    <button className={btn} onClick={autoAssign}>Auto-assign positions</button>
    <RoomCanvas speakers={speakers} mode={mode} move={(id, x, y) => setSpeakers(v => v.map(s => s.id === id ? { ...s, x, y } : s))} />
    {speakers.map(s => <div key={s.id} className="flex flex-wrap items-center gap-2">
      <span className="w-44">{s.id}: {mix[s.id].role}</span>
      <input type="range" min={-180} max={180} aria-label="angle" value={Math.round(Math.atan2(s.x, s.y) * 180 / Math.PI)}
        onChange={e => setSpeakers(v => v.map(x => x.id === s.id ? { ...place(x.id, +e.target.value, x.tags), muted: x.muted } : x))} />
      <select className="bg-slate-800 p-1" value={s.tags[0]} onChange={e => setSpeakers(v => v.map(x => x.id === s.id ? { ...x, tags: [e.target.value as Tag] } : x))}>
        <option>full</option><option>sub</option><option>vocal</option></select>
    </div>)}
  </section>;
}

function Node({ room }: { room: string }) {
  const [info, setInfo] = useState('Tap to join');
  const [offset, setOffset] = useState(0);
  const [trim, setTrim] = useState(1);
  const [power, setPower] = useState('');
  const ctx = useRef<AudioContext>();
  const calibrate = async () => {
    try {
      const ms = await measure(ctx.current!);
      if (!(ms > 0)) return setPower('Chirp not heard. Turn up the speaker and retry.');
      setOffset(Math.round(Math.max(-300, Math.min(300, 200 - ms)))); setPower(`Measured ${ms.toFixed(0)} ms`);
    } catch { setPower('Allow the microphone (needs HTTPS) and retry.'); }
  };
  const ref = useRef({ offset: 0, trim: 1 }); ref.current = { offset, trim };
  const join = async () => {
    const c = new AudioContext();
    await c.resume(); ctx.current = c;
    const lock = async () => {
      const awake = await (navigator as any).wakeLock?.request('screen').then(() => 'on', () => 'off') ?? 'unsupported';
      const b = await (navigator as any).getBattery?.();
      setPower(`Wake lock ${awake}${b ? `, battery ${Math.round(b.level * 100)}%` : ''}`);
    };
    lock(); document.addEventListener('visibilitychange', () => !document.hidden && lock());
    const id = 'n' + Math.random().toString(36).slice(2, 6);
    const g = new SpeakerGraph(c, 1 + Math.floor(Math.random() * 1e6));
    let speakers: Speaker[] = [], mode: Mode = 'cinema_3d', next = 0;
    const link = new Link(room, 'node', id, m => {
      if (m.type === 'state') ({ speakers, mode } = m);
      if (m.type === 'closed') setInfo('Disconnected. Reload to rejoin.');
    }, data => {
      const h = new DataView(data), pts = h.getFloat64(0, true), pcm = new Int16Array(data, 16);
      const ts = c.getOutputTimestamp();
      const local = pts - link.offset + ref.current.offset;
      let when = ts.performanceTime ? ts.contextTime! + (local - ts.performanceTime) / 1000 : c.currentTime + (local - performance.now()) / 1000;
      if (Math.abs(when - next) < 0.02) when = next; // gapless unless drift exceeds 20 ms
      if (when < c.currentTime) return;
      const buf = c.createBuffer(2, pcm.length / 2, h.getUint32(8, true));
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = pcm[i * 2 + ch] / 32768; }
      const src = new AudioBufferSourceNode(c, { buffer: buf });
      src.connect(g.input); src.start(when); next = when + buf.duration;
      const mix = solve(speakers.some(s => s.id === id) ? speakers : [place(id, 0)], mode, pts / 1000)[id];
      if (mix) { g.apply(mix, when); g.output.gain.value = ref.current.trim; setInfo(`${mix.role}, clock round trip ${link.rtt.toFixed(0)} ms`); }
    });
    setInfo('Joined. Waiting for the host to play.');
  };
  return <section className="space-y-4">
    <button className={btn} onClick={join} disabled={info !== 'Tap to join'}>Join room {room}</button>
    <p className="text-2xl">{info}</p>
    <p>{power}</p>
    <button className={btn} onClick={calibrate} disabled={info === 'Tap to join'}>Calibrate with chirp (pause playback first)</button>
    <label className="block">Sync offset {offset} ms<input className="w-full" type="range" min={-300} max={300} value={offset} onChange={e => setOffset(+e.target.value)} /></label>
    <label className="block">Volume<input className="w-full" type="range" min={0} max={1.5} step={0.05} value={trim} onChange={e => setTrim(+e.target.value)} /></label>
  </section>;
}

export default function App() {
  const q = new URLSearchParams(location.search), room = q.get('room') || 'demo', view = q.get('view') || 'sim';
  return <main className="mx-auto max-w-2xl space-y-4 p-4">
    <h1 className="text-3xl font-semibold">AuraMesh 3D</h1>
    {!import.meta.env.VITE_SIM_ONLY && <nav className="flex gap-4 underline">{['sim', 'host', 'node'].map(v => <a key={v} href={`?view=${v}&room=${room}`}>{v}</a>)}</nav>}
    {view === 'host' ? <Host room={room} /> : view === 'node' ? <Node room={room} /> : <Simulator />}
  </main>;
}
