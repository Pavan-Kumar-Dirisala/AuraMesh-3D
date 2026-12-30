export class Link {
  ws: WebSocket; offset = 0; rtt = Infinity;
  private samples: { d: number; o: number }[] = [];
  constructor(room: string, role: 'host' | 'node', id: string, onMsg: (m: any) => void, onAudio?: (b: ArrayBuffer) => void) {
    const base = import.meta.env.VITE_API_WS || (import.meta.env.DEV ? `ws://${location.hostname}:8000` : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
    this.ws = new WebSocket(`${base}/ws/${encodeURIComponent(room)}?role=${role}&id=${id}`);
    this.ws.binaryType = 'arraybuffer';
    let timer = 0, n = 0;
    const ping = () => {
      if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ type: 'ping', t0: performance.now() }));
      timer = window.setTimeout(ping, n++ < 10 ? 200 : 2000);
    };
    this.ws.onopen = ping;
    this.ws.onclose = () => { clearTimeout(timer); onMsg({ type: 'closed' }); };
    this.ws.onmessage = e => {
      if (typeof e.data !== 'string') return onAudio?.(e.data);
      const m = JSON.parse(e.data);
      if (m.type !== 'pong') return onMsg(m);
      const t3 = performance.now();
      this.samples = [...this.samples, { d: t3 - m.t0 - (m.t2 - m.t1), o: (m.t1 - m.t0 + m.t2 - t3) / 2 }].slice(-20);
      const best = this.samples.reduce((a, b) => (b.d < a.d ? b : a)); // min-delay filter
      this.offset = best.o; this.rtt = best.d;
    };
  }
  now() { return performance.now() + this.offset; } // server ms
}
