import type { Mix } from './MeshSpatialSolver';

/** Butterworth Q in dB (Web Audio's unit for lowpass/highpass); two in series = Linkwitz-Riley 4th order */
const lr4 = (c: BaseAudioContext, type: 'lowpass' | 'highpass', hz: number) => {
  const [a, b] = [0, 1].map(() => new BiquadFilterNode(c, { type, frequency: hz, Q: -3.0103 }));
  a.connect(b);
  return { in: a, out: b };
};
function reverbIR(c: BaseAudioContext, seed: number) {
  const n = Math.floor(c.sampleRate * 0.35), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  let x = seed || 1;
  for (let i = 0; i < n; i++) { x = (x * 48271) % 2147483647; d[i] = ((x / 2147483647) * 2 - 1) * (1 - i / n) ** 3; }
  return buf;
}
/** stereo in -> mono speaker out. M=(L+R)/2, S=(L-R)/2 */
export class SpeakerGraph {
  input: GainNode; output: GainNode;
  g: Record<'low' | 'center' | 'side' | 'ambience', GainNode>;
  private delay: DelayNode;
  constructor(private c: AudioContext, seed: number, dest: AudioNode = c.destination) {
    const gain = (v = 1) => new GainNode(c, { gain: v });
    this.input = new GainNode(c, { channelCount: 2, channelCountMode: 'explicit' });
    const split = c.createChannelSplitter(2), mid = gain(), sideSum = gain(), l = gain(0.5), r = gain(0.5), inv = gain(-0.5), l2 = gain(0.5);
    this.input.connect(split);
    split.connect(l, 0); split.connect(r, 1); split.connect(l2, 0); split.connect(inv, 1);
    l.connect(mid); r.connect(mid); l2.connect(sideSum); inv.connect(sideSum);
    this.g = { low: gain(0), center: gain(0), side: gain(0), ambience: gain(0) };
    const lp = lr4(c, 'lowpass', 120), hpM = lr4(c, 'highpass', 120), hpS = lr4(c, 'highpass', 120);
    mid.connect(lp.in); lp.out.connect(this.g.low);
    mid.connect(hpM.in); hpM.out.connect(this.g.center);
    sideSum.connect(hpS.in); hpS.out.connect(this.g.side);
    const verb = new ConvolverNode(c, { buffer: reverbIR(c, seed) });
    hpS.out.connect(verb); verb.connect(this.g.ambience);
    this.delay = new DelayNode(c, { maxDelayTime: 0.1 });
    this.output = gain();
    Object.values(this.g).forEach(n => n.connect(this.delay));
    this.delay.connect(this.output).connect(dest);
  }
  apply(m: Mix, when = this.c.currentTime) {
    (['low', 'center', 'side', 'ambience'] as const).forEach(k => this.g[k].gain.setTargetAtTime(m[k], when, 0.03));
    this.delay.delayTime.setTargetAtTime(m.delayMs / 1000, when, 0.03);
  }
}
