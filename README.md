# AuraMesh 3D, stage 1
```mermaid
flowchart LR
  H[Host tab capture] -- PCM + pts --> A[FastAPI relay + clock]
  H -- layout + mode --> A
  A --> P[Phone: solver + Web Audio graph] --> S[Bluetooth speaker]
```
## Local
`docker compose up --build`, then open http://localhost:5173

On the host computer use `http://localhost:5173/?view=host&room=demo` (capture needs localhost or HTTPS; use Chrome or Edge).
On phones use `http://<host-LAN-IP>:5173/?view=node&room=demo`.
Wake Lock needs HTTPS, so over plain LAN HTTP turn off auto-lock on the phone.

## Cloud
1. Render: New > Blueprint > this repo (uses render.yaml).
2. Vercel: `npx vercel env add VITE_API_WS production` (value `wss://<api>.onrender.com`), then `npx vercel --prod`.

## Limits
- No authentication: anyone with the room code can join, or host if no host is connected.
- Raw PCM is about 1.5 Mbit/s per phone.
- Bluetooth latency differs per speaker: set each phone's sync offset by ear.

## Host agent
From apps/host-agent: `pip install -r requirements.txt`, `python agent.py wss://<server> demo`. It replaces the browser host; without a saved layout each phone plays a centre mix.

## Not wired up
The stem worker (apps/ai-upmixer) is tested on its own but does not feed live playback yet.
