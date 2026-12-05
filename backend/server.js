const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const cors = require('cors');
const path = require('path');
const httpProxy = require('http-proxy');
const cookieParser = require('cookie-parser');
const db = require('./db');
const sandbox = require('./sandbox');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '127.0.0.1';
const MAX_SESSIONS = parseInt(process.env.MAX_CONCURRENT_SESSIONS || '3', 10);

const allowedOrigins = ['http://localhost:3000', 'http://localhost:5000', 'http://127.0.0.1:3000', 'http://127.0.0.1:5000'];
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

app.use(express.json());
app.use(cookieParser());

// Anonymous session cookie middleware for 3-session limit per visitor
app.use((req, res, next) => {
  let visitorId = req.cookies.runhub_visitor;
  if (!visitorId) {
    visitorId = 'visitor_' + Math.random().toString(36).substring(2, 12);
    res.cookie('runhub_visitor', visitorId, { maxAge: 30 * 24 * 60 * 60 * 1000, httpOnly: true });
  }
  req.visitorId = visitorId;
  next();
});

const wsClients = new Map();

wss.on('connection', (ws, req) => {
  const urlParams = new URLSearchParams(req.url.replace('/?', ''));
  const sessionId = urlParams.get('sessionId');

  if (sessionId) {
    ws.sessionId = sessionId;
    if (!wsClients.has(sessionId)) {
      wsClients.set(sessionId, new Set());
    }
    wsClients.get(sessionId).add(ws);
  }

  ws.on('close', () => {
    if (ws.sessionId && wsClients.has(ws.sessionId)) {
      wsClients.get(ws.sessionId).delete(ws);
    }
  });
});

sandbox.setWsClients(wsClients);

app.get('/api/health', (req, res) => {
  res.json({
    engine: sandbox.ENGINE_MODE,
    dockerAvailable: sandbox.DOCKER_AVAILABLE,
    bind: HOST
  });
});

app.get('/api/engine-status', (req, res) => {
  res.json({
    engine: sandbox.ENGINE_MODE,
    dockerAvailable: sandbox.DOCKER_AVAILABLE,
    maxSessions: MAX_SESSIONS,
    bind: HOST
  });
});

app.get('/api/sessions', async (req, res) => {
  try {
    const rows = await db.all('SELECT * FROM sessions ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions', async (req, res) => {
  const { repoUrl, envVars } = req.body;
  if (!repoUrl) {
    return res.status(400).json({ error: 'repoUrl is required' });
  }

  try {
    // Check 3 active sessions limit per visitor (or globally if visitorId is tracked)
    const activeRows = await db.all('SELECT COUNT(*) as count FROM sessions WHERE status IN (?, ?, ?, ?)', ['cloning', 'installing', 'starting', 'running']);
    const activeCount = activeRows[0]?.count || 0;
    if (activeCount >= MAX_SESSIONS) {
      return res.status(429).json({ error: `Maximum concurrent sessions limit reached (${MAX_SESSIONS}). Stop existing sessions to start a new one.` });
    }

    const sessionId = 'sess_' + Math.random().toString(36).substring(2, 10);
    const now = new Date().toISOString();

    await db.run(
      'INSERT INTO sessions (id, repo_url, status, created_at, last_active) VALUES (?, ?, ?, ?, ?)',
      [sessionId, repoUrl, 'cloning', now, now]
    );

    sandbox.startSession(sessionId, repoUrl, envVars).catch((err) => {
      console.error(`Session ${sessionId} crashed:`, err);
    });

    const newSession = await db.get('SELECT * FROM sessions WHERE id = ?', [sessionId]);
    res.json(newSession);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions/:id/stop', async (req, res) => {
  const { id } = req.params;
  try {
    await sandbox.stopSession(id);
    const session = await db.get('SELECT * FROM sessions WHERE id = ?', [id]);
    res.json(session || { id, status: 'stopped' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions/:id/restart', async (req, res) => {
  const { id } = req.params;
  try {
    const session = await db.get('SELECT * FROM sessions WHERE id = ?', [id]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    await sandbox.stopSession(id);
    
    await db.run('UPDATE sessions SET status = ?, error = NULL, last_active = CURRENT_TIMESTAMP WHERE id = ?', ['cloning', id]);
    
    sandbox.startSession(id, session.repo_url).catch((err) => {
      console.error(`Session ${id} restart crashed:`, err);
    });

    const updated = await db.get('SELECT * FROM sessions WHERE id = ?', [id]);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sessions/:id/logs', async (req, res) => {
  const { id } = req.params;
  try {
    const logs = await db.all('SELECT message, timestamp FROM logs WHERE session_id = ? ORDER BY id ASC', [id]);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const proxy = httpProxy.createProxyServer({ ws: true });

proxy.on('error', (err, req, res) => {
  if (res && res.writeHead && !res.headersSent) {
    try {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end('Bad gateway / preview connection error: ' + err.message);
    } catch (e) {}
  }
});

app.use('/preview/:id', async (req, res, next) => {
  const { id } = req.params;
  const session = sandbox.sessions.get(id) || await db.get('SELECT * FROM sessions WHERE id = ?', [id]);
  
  if (!session || session.status !== 'running' || !session.port) {
    return res.status(503).json({ error: 'Session is not running or port not assigned yet.' });
  }

  const targetPort = session.port;
  req.url = req.url.replace(new RegExp(`^/preview/${id}`), '') || '/';
  
  proxy.web(req, res, { target: `http://127.0.0.1:${targetPort}` }, (err) => {
    if (err) {
      next(err);
    }
  });
});

server.on('upgrade', async (req, socket, head) => {
  const match = req.url.match(/^\/preview\/([^/]+)(.*)/);
  if (match) {
    const sessionId = match[1];
    const session = sandbox.sessions.get(sessionId) || await db.get('SELECT * FROM sessions WHERE id = ?', [sessionId]);
    if (session && session.status === 'running' && session.port) {
      req.url = match[2] || '/';
      proxy.ws(req, socket, head, { target: `http://127.0.0.1:${session.port}` }, (err) => {
        if (err) socket.destroy();
      });
      return;
    }
  }
});

// Serve frontend dist at root with SPA fallback (does not intercept /api, /preview, /ws)
const frontendDist = path.join('C:\\runhub', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/preview')) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

sandbox.cleanupOrphans();

server.listen(PORT, HOST, () => {
  console.log(`RunHub backend engine running on http://${HOST}:${PORT} [Engine: ${sandbox.ENGINE_MODE}]`);
});
