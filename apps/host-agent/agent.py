"""OS loopback publisher. Windows: WASAPI loopback. macOS: route output to BlackHole (Multi-Output).
usage: python agent.py wss://server room [device-name]   | DRM sources may be silent; don't monitor into an open mic."""
import asyncio, json, struct, sys, time
import numpy as np, soundcard as sc, websockets

async def main(server, room, name=None):
    name = name or (str(sc.default_speaker().name) if sys.platform == "win32" else "BlackHole")
    offset, best, pts = 0.0, 1e9, 0.0
    now = lambda: time.monotonic() * 1000
    async with websockets.connect(f"{server}/ws/{room}?role=host&id=host") as ws:
        async def listen():
            nonlocal offset, best
            async for m in ws:
                d = json.loads(m)
                if d["type"] == "pong":
                    t3 = now(); rtt = t3 - d["t0"] - (d["t2"] - d["t1"])
                    if rtt < best:
                        best, offset = rtt, (d["t1"] - d["t0"] + d["t2"] - t3) / 2
        task = asyncio.create_task(listen())
        for _ in range(10):
            await ws.send(json.dumps({"type": "ping", "t0": now()})); await asyncio.sleep(0.1)
        with sc.get_microphone(name, include_loopback=True).recorder(samplerate=48000, channels=2) as rec:
            while not task.done():
                x = await asyncio.to_thread(rec.record, 2048)
                target = now() + offset + 500
                if abs(pts - target) > 100: pts = target
                await ws.send(struct.pack("<dII", pts, 48000, len(x)) + (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
                pts += len(x) / 48

asyncio.run(main(*sys.argv[1:]))
