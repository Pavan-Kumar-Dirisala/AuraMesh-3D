import asyncio, json, os, time
from fastapi.staticfiles import StaticFiles
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI()
rooms: dict = {}  # in memory: run exactly one worker/instance
ms = lambda: time.monotonic() * 1000

def push(q: asyncio.Queue, item):
    if q.full():
        q.get_nowait()  # slow phone: drop oldest, never stall the room
    q.put_nowait(item)

async def sender(ws: WebSocket, q: asyncio.Queue):
    while True:
        item = await q.get()
        if isinstance(item, bytes):
            await ws.send_bytes(item)
        else:
            await ws.send_text(json.dumps(item))

def announce(room):
    if room["host"]:
        push(room["host"], {"type": "peers", "ids": list(room["nodes"])})

@app.get("/health")
def health():
    return {"ok": True}

@app.on_event("startup")
def web():
    if os.path.isdir("static"):
        app.mount("/", StaticFiles(directory="static", html=True))

@app.websocket("/ws/{code}")
async def socket(ws: WebSocket, code: str, role: str, id: str):
    await ws.accept()
    room = rooms.setdefault(code, {"host": None, "nodes": {}, "state": None})
    if role == "host" and room["host"]:
        return await ws.close(code=4001)
    q: asyncio.Queue = asyncio.Queue(maxsize=50)
    task = asyncio.create_task(sender(ws, q))
    if role == "host":
        room["host"] = q
    else:
        room["nodes"][id] = q
        if room["state"]:
            push(q, room["state"])
    announce(room)
    try:
        while True:
            msg = await ws.receive()
            t1 = ms()
            if msg["type"] == "websocket.disconnect":
                break
            if msg.get("bytes") is not None:
                if role == "host":
                    for n in room["nodes"].values():
                        push(n, msg["bytes"])
                continue
            data = json.loads(msg["text"])
            if data["type"] == "ping":
                push(q, {"type": "pong", "t0": data["t0"], "t1": t1, "t2": ms()})
            elif data["type"] == "state" and role == "host":
                room["state"] = data
                for n in room["nodes"].values():
                    push(n, data)
    except WebSocketDisconnect:
        pass
    finally:
        task.cancel()
        if role == "host":
            room["host"] = None
        elif room["nodes"].get(id) is q:
            del room["nodes"][id]
        announce(room)
        if not room["host"] and not room["nodes"]:
            rooms.pop(code, None)
