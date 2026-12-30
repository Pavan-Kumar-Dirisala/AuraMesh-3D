import asyncio, json, subprocess, sys, time, websockets

async def recv(ws, kind):
    while True:
        m = await asyncio.wait_for(ws.recv(), 3)
        if kind == "bin" and isinstance(m, bytes): return m
        if isinstance(m, str) and json.loads(m)["type"] == kind: return json.loads(m)

async def main():
    u = "ws://127.0.0.1:8765/ws/t?"
    async with websockets.connect(u + "role=host&id=host") as h:
        async with websockets.connect(u + "role=node&id=a") as a:
            assert (await recv(h, "peers"))["ids"] in ([], ["a"])
            await a.send(json.dumps({"type": "ping", "t0": 1}))
            p = await recv(a, "pong"); assert p["t2"] >= p["t1"]
            await h.send(json.dumps({"type": "state", "speakers": [], "mode": "party_sync"}))
            assert (await recv(a, "state"))["mode"] == "party_sync"
            await h.send(b"x" * 8208); assert len(await recv(a, "bin")) == 8208
        while (await recv(h, "peers"))["ids"]: pass
    print("relay ok")

srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "main:app", "--port", "8765", "--log-level", "error"])
try:
    time.sleep(2); asyncio.run(main())
finally:
    srv.terminate()
