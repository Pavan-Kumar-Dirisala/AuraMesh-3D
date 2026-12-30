export type Tag = 'sub' | 'vocal' | 'full';
export type Mode = 'together' | 'cinema_3d' | 'orbit_8d' | 'party_sync';
/** metres, listener at origin, +y = screen, +x = right, z = height above ear */
export interface Speaker { id: string; x: number; y: number; z: number; tags: Tag[]; muted?: boolean }
export interface Mix { low: number; center: number; side: number; ambience: number; delayMs: number; role: string }

const az = (s: Speaker) => Math.atan2(s.x, s.y);
const dist = (s: Speaker) => Math.hypot(s.x, s.y, s.z);
/** scale weights so the sum of squares equals `power` (this is what redistributes on failover) */
const norm = (w: number[], power = 1) => {
  const e = Math.sqrt(w.reduce((a, v) => a + v * v, 0));
  return w.map(v => (e ? (v * Math.sqrt(power)) / e : 0));
};
function roleOf(s: Speaker, subOnly: boolean) {
  if (s.tags.includes('sub') && !subOnly) return 'Subwoofer';
  const d = (az(s) * 180) / Math.PI, a = Math.abs(d), side = d < 0 ? 'left' : 'right';
  const base = a < 20 ? 'Center' : a <= 70 ? `Front ${side}` : a <= 135 ? `Surround ${side}` : 'Rear';
  return s.z > 1 ? `Height ${base.toLowerCase()}` : base;
}

export function solve(all: Speaker[], mode: Mode, t = 0, period = 8): Record<string, Mix> {
  const out: Record<string, Mix> = {};
  all.forEach(s => (out[s.id] = { low: 0, center: 0, side: 0, ambience: 0, delayMs: 0, role: 'Muted' }));
  const live = all.filter(s => !s.muted);
  if (!live.length) return out;
  const mains = live.filter(s => !s.tags.includes('sub'));
  const subOnly = mains.length === 0;
  const isMain = (s: Speaker) => subOnly || !s.tags.includes('sub');
  const subs = live.filter(s => s.tags.includes('sub'));
  const full = live.filter(s => s.tags.includes('full'));
  const lows = subs.length ? subs : full.length ? full : live;
  const low = norm(live.map(s => (lows.includes(s) ? 1 : 0)));
  const far = Math.max(...live.map(dist));
  const stereo = live.filter(isMain).length > 1;
  const pan = live.map(s => (stereo && isMain(s) ? Math.sin(az(s)) : 0));
  const center = norm(live.map(s => isMain(s)
    ? (0.05 + Math.max(0, Math.cos(az(s))) ** 2) * (s.tags.includes('vocal') ? 1.5 : 1) : 0));
  const side = norm(pan, 2);
  const amb = norm(live.map(s => (isMain(s) ? 0.15 + 0.35 * (1 - Math.cos(az(s))) : 0)));
  // orbit: a source circling the listener; same pts gives the same angle on every phone
  const theta = (2 * Math.PI * t) / period;
  const orbit = norm(live.map(s => (isMain(s) ? ((1 + Math.cos(az(s) - theta)) / 2) ** 4 + 0.001 : 0)));

  live.forEach((s, i) => {
    const m: Mix = { low: low[i], center: center[i], side: side[i], ambience: amb[i],
      delayMs: ((far - dist(s)) / 343) * 1000, role: roleOf(s, subOnly) };
    if (mode === 'cinema_3d' && Math.abs(az(s)) > Math.PI / 2) m.delayMs += 10; // precedence: keep dialogue up front
    if (mode === 'party_sync') Object.assign(m, { low: 1, center: isMain(s) ? 1 : 0, side: pan[i], ambience: 0, delayMs: 0 });
    if (mode === 'orbit_8d') Object.assign(m, { center: orbit[i], side: 0, ambience: orbit[i] * 0.4 });
    out[s.id] = m;
  });
  return out;
}
