# RunHub 🚀

Secure, instant developer sandbox runner built with Node.js, Express, Docker, and React. RunHub allows users to instantly spin up, preview, and manage GitHub repositories in secure, containerized or native developer sandboxes with real-time log streaming and strict resource isolation.

---

## Architecture & Features

- **Dual Engine Architecture**: Automatically detects Docker availability (`docker.ping()`) and defaults to **Docker mode** with graceful fallback to **Native mode**.
- **Hardened Container Security**: 
  - Strict resource constraints: **1 CPU** (`NanoCpus: 1,000,000,000`), **1 GB RAM** (`Memory: 1,024 MB`), and PIDs limit (`PidsLimit: 256`).
  - Container isolation: Capabilities dropped (`CapDrop: ['ALL']`), privilege escalation prevented (`SecurityOpt: ['no-new-privileges:true']`, `Privileged: false`), and isolated bridge networks (`runhub_net_<sessionId>`).
  - Localhost binding: Containers bind only to `127.0.0.1`.
- **Robust GitHub Downloader (`ziploader.js`)**: Automatically detects default branches via GitHub API or codeload, supporting repository URLs and `/tree/<branch>/<subpath>` structures.
- **Project Type Detection (`detector.js`)**: Automatically identifies Node.js (Vite, React, Next.js, Express) and Python (Flask, Streamlit) projects. Unknown project types gracefully fail with custom command retry options.
- **Single-Origin & Session Limits**: Backend serves the built frontend SPA at root (`/`), proxying `/api`, `/preview`, and `ws://` connections. Enforces a strict 3-session concurrent limit per anonymous visitor cookie.
- **Real-Time Log Streaming**: Live console log streaming via native WebSockets.

---

## Project Structure

```text
C:\runhub
├── backend/
│   ├── server.js       # Main Express server, API routes, WebSocket server & proxy
│   ├── sandbox.js      # Docker / Native sandbox execution & hardening engine
│   ├── detector.js     # Project framework & build/start command detector
│   ├── ziploader.js    # Robust GitHub archive downloader & extractor
│   ├── cleaner.js      # Stale sandbox folder and orphan cleanup
│   └── db.js           # SQLite database for sessions and logs
├── frontend/
│   ├── src/            # React + Vite frontend source code
│   └── dist/           # Production build served by backend
├── tests/              # E2E tests, cookie limits, and container inspection scripts
├── start-runhub.bat    # Windows startup script
└── README.md           # Documentation
```

---

## Getting Started & Installation

### Prerequisites
- Node.js (v18+)
- Docker Desktop (running)

### 1. Install Dependencies
```bash
cd C:\runhub
npm install
cd backend && npm install
cd ../frontend && npm install
```

### 2. Build Frontend
```.bat
cd C:\runhub\frontend
npm run build
```

### 3. Run RunHub
Simply run the startup script:
```.bat
C:\runhub\start-runhub.bat
```
Or start manually:
```bash
cd C:\runhub\backend
node server.js
```
Open your browser at: **`http://localhost:5000`**

---

## API Endpoints

- `GET /api/health` — Returns engine mode (`docker` / `native`), Docker availability, and bind host.
- `GET /api/engine-status` — Returns engine configuration and active session limits.
- `GET /api/sessions` — Lists all active and recent sandbox sessions.
- `POST /api/sessions` — Launches a new session (Body: `{ repoUrl: "https://github.com/..." }`).
- `POST /api/sessions/:id/stop` — Stops and cleans up a session container/process and sandbox directory.
- `POST /api/sessions/:id/restart` — Restarts a session.
- `GET /api/sessions/:id/logs` — Retrieves historical console logs for a session.
- `GET /preview/:id/*` — HTTP & WebSocket reverse proxy forwarding traffic to the running sandbox port.

---

## Testing

Run validation scripts located in `tests/`:
- **Container Limit & Hardening Inspection**: `node tests/inspect-limits.js`
- **Cookie Session Limit Test**: `node tests/test-cookie-limit.js`
- **End-to-End Vite/React Test**: `node tests/e2e-one.js`

---

## License

MIT
