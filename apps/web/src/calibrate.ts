/** sample index in rec where ref matches best (cross-correlation) */
export function lag(rec: Float32Array, ref: Float32Array) {
  let best = 0, at = 0;
  for (let l = 0; l + ref.length <= rec.length; l++) {
    let s = 0;
    for (let i = 0; i < ref.length; i++) s += rec[l + i] * ref[i];
    if (Math.abs(s) > best) { best = Math.abs(s); at = l; }
  }
  return at;
}
/** play a chirp through the speaker, hear it on the phone mic, return latency in ms */
export async function measure(c: AudioContext) {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const sr = c.sampleRate, ref = new Float32Array(Math.floor(sr * 0.05));
  ref.forEach((_, i) => { const t = i / sr; ref[i] = Math.sin(2 * Math.PI * (1000 * t + 40000 * t * t)); });
  const buf = c.createBuffer(1, ref.length, sr); buf.copyToChannel(ref, 0);
  const src = new AudioBufferSourceNode(c, { buffer: buf }), rec = new Float32Array(sr);
  const tap = c.createScriptProcessor(1024, 1, 1), input = c.createMediaStreamSource(mic);
  let n = 0, start = 0;
  await new Promise<void>(done => {
    tap.onaudioprocess = e => {
      if (!start) { start = e.playbackTime + 0.1; src.connect(c.destination); src.start(start); }
      const d = e.inputBuffer.getChannelData(0), from = Math.round((e.playbackTime - start) * sr);
      for (let i = 0; i < d.length; i++) if (from + i >= 0 && from + i < sr) { rec[from + i] = d[i]; n++; }
      if (from + d.length >= sr) done();
    };
    input.connect(tap); tap.connect(c.destination);
  });
  tap.onaudioprocess = null; tap.disconnect(); input.disconnect(); mic.getTracks().forEach(t => t.stop());
  return n ? (lag(rec, ref) / sr) * 1000 : NaN;
}
