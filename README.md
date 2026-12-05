# RunHub — Instant GitHub Sandbox Runner

RunHub is a complete self-hosted web platform that allows you to instantly clone, build, and run any public or private GitHub repository inside an isolated sandbox environment with zero local setup.

## Stack
- **Frontend**: React + Vite + Tailwind CSS (Modern UI)
- **Backend**: Node.js + Express + WebSocket (ws) + SQLite (better-sqlite3 / sqlite3)
- **Sandbox Engine**: Isolated workspace manager with automatic framework detection (Vite, React, Express, Python Flask/FastAPI/Streamlit, Static HTML) and resource limits/timeouts.
- **Reverse Proxy**: Built-in HTTP proxy routing `/preview/:sessionId/*` directly to the running sandbox process.

---

## Prerequisites
- Node.js (v18+ recommended)
- Git

---

## Setup & Quick Start (Windows)

1. Clone or open the project folder at `C:\runhub`.
2. Double-click **`start-runhub.bat`** in `C:\runhub`, OR run manually:

### Manual Start:
```bash
# Terminal 1: Backend
cd C:\runhub\backend
npm install
npm start

# Terminal 2: Frontend
cd C:\runhub\frontend
npm install
npm run dev -- --port 3000
```

3. Open your browser and navigate to **`http://localhost:3000`**.

---

## Features
1. **GitHub URL Input**: Paste any repository URL (supports optional branch).
2. **Auto-Detection**: Automatically detects Node.js, Python, or static sites, installs dependencies, and boots the dev server.
3. **Live Streaming Console & Preview**: Watch build logs and server output live via WebSockets, and interact with your app in the live embedded iframe preview.
4. **Session Lifecycle**: Auto-shutdown timer (30 minutes), concurrent session limits, stop/restart controls, and history tracking.
