
# EchoGrid

Spatial audio and 3D room-mesh platform organized as a monorepo with web, desktop, mobile, and Python backend services.


## Architecture & Repository Layout

- `apps/web/` — React + TypeScript + Vite frontend featuring spatial/room visualization (`RoomCanvas.tsx`, `MeshSpatialSolver.ts`), audio processing (`audio.ts`), calibration (`calibrate.ts`), networking (`net.ts`), PWA assets (`manifest.json`, `sw.js`), and lag/UI tests (`lag.test.mjs`, `test.mjs`).
- `apps/api/` — Python relay/backend service (`main.py`, `test_relay.py`, `Dockerfile`).
- `apps/ai-upmixer/` — Python AI audio upmixing service (`upmixer.py`, `test_upmixer.py`, `Dockerfile`).
- `apps/host-agent/` — Python host-side agent (`agent.py`).
- `apps/desktop/` — Desktop application wrapper (`main.js`, `package.json`, `icon.png`).
- `apps/mobile/` — Mobile client built with Capacitor (`capacitor.config.json`, `permissions.sh`, `www/index.html`, `assets/icon-only.png`).
- `.github/workflows/` — Automated CI/CD pipelines for Android (`android.yml`) and Desktop (`desktop.yml`).
- Root deployment & test files — `Dockerfile`, `docker-compose.yml`, `render.yaml`, `vercel.json`, `e2e.py`, and `.env.example`.

## Getting Started

### 1. Environment Configuration
Copy `.env.example` to `.env` and populate required secrets/endpoints:

```bash
cp .env.example .env

```

### 2. Local Development (Docker Compose)

If you want to bring up containerized services together:

```bash
docker compose up --build

```

### 3. Web App

```bash
cd apps/web
npm install
npm run dev

```

### 4. Python Services (`api`, `ai-upmixer`, `host-agent`)

Create an isolated environment per service and install dependencies from each service's `requirements.txt`:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

```

### 5. Desktop & Mobile

* **Desktop (`apps/desktop`):** Inspect `package.json` for build/start scripts; CI runs via `.github/workflows/desktop.yml`.
* **Mobile (`apps/mobile`):** Install dependencies (`npm ci`), review `permissions.sh` and `capacitor.config.json`, and sync native projects; CI runs via `.github/workflows/android.yml`.

## Testing

* **Web tests:** `lag.test.mjs` and `test.mjs` in `apps/web/`
* **API relay tests:** `apps/api/test_relay.py`
* **AI upmixer tests:** `apps/ai-upmixer/test_upmixer.py`
* **End-to-end checks:** `e2e.py` at the repository root

## Deployment

* **Web:** `apps/web/Dockerfile`, `vercel.json`
* **Containers / Multi-service:** `Dockerfile`, `docker-compose.yml`, `apps/api/Dockerfile`, `apps/ai-upmixer/Dockerfile`
* **Managed PaaS:** `render.yaml`

```

