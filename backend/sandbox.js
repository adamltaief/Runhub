const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec, spawn } = require('child_process');
const Docker = require('dockerode');
const { detectProjectType, allocatePort } = require('./detector');
const { downloadAndExtractRepo } = require('./ziploader');
const { cleanupStaleSandboxes } = require('./cleaner');
const db = require('./db');

const sessions = new Map();
let wsClients = new Map();

function setWsClients(clients) {
  wsClients = clients;
}

const SANDBOX_BASE_DIR = process.env.SANDBOX_BASE_DIR || path.join('C:\\runhub', 'sandboxes');
if (!fs.existsSync(SANDBOX_BASE_DIR)) {
  fs.mkdirSync(SANDBOX_BASE_DIR, { recursive: true });
}

let DOCKER_AVAILABLE = false;
let docker = null;
try {
  docker = new Docker();
} catch (e) {
  docker = null;
}

async function checkDocker() {
  if (!docker) return false;
  return new Promise((resolve) => {
    docker.ping((err) => {
      if (err) {
        DOCKER_AVAILABLE = false;
        resolve(false);
      } else {
        DOCKER_AVAILABLE = true;
        resolve(true);
      }
    });
  });
}

let ENGINE_MODE = process.env.ENGINE || 'auto';
(async () => {
  const hasDocker = await checkDocker();
  DOCKER_AVAILABLE = hasDocker;
  if (process.env.ENGINE === 'native') {
    ENGINE_MODE = 'native';
  } else if (process.env.ENGINE === 'docker') {
    ENGINE_MODE = hasDocker ? 'docker' : 'native';
  } else {
    ENGINE_MODE = hasDocker ? 'docker' : 'native';
  }
  console.log(`RunHub Sandbox Engine initialized in [${ENGINE_MODE.toUpperCase()}] mode (Docker available: ${hasDocker})`);
})();

async function broadcastLog(sessionId, message) {
  const timestamp = new Date().toISOString();
  console.log(`[${sessionId}] ${message}`);
  try {
    await db.run('INSERT INTO logs (session_id, message, timestamp) VALUES (?, ?, ?)', [sessionId, message, timestamp]);
  } catch (e) {}

  const clients = wsClients.get(sessionId);
  if (clients) {
    for (const client of clients) {
      if (client.readyState === 1) {
        client.send(JSON.stringify({ type: 'log', message, timestamp }));
      }
    }
  }
}

async function updateStatus(sessionId, status, extra = {}) {
  const now = new Date().toISOString();
  const fields = ['status = ?', 'last_active = ?'];
  const values = [status, now];

  if (extra.port !== undefined) {
    fields.push('port = ?');
    values.push(extra.port);
  }
  if (extra.error !== undefined) {
    fields.push('error = ?');
    values.push(extra.error);
  }

  values.push(sessionId);
  await db.run(`UPDATE sessions SET ${fields.join(', ')} WHERE id = ?`, values);

  const updated = await db.get('SELECT * FROM sessions WHERE id = ?', [sessionId]);
  const clients = wsClients.get(sessionId);
  if (clients) {
    for (const client of clients) {
      if (client.readyState === 1) {
        client.send(JSON.stringify({ type: 'status', session: updated }));
      }
    }
  }
}

async function startSession(sessionId, repoUrl, customEnv = {}) {
  const sessionDir = path.join(SANDBOX_BASE_DIR, sessionId);
  if (!fs.existsSync(sessionDir)) {
    fs.mkdirSync(sessionDir, { recursive: true });
  }

  try {
    await broadcastLog(sessionId, `Cloning repository ${repoUrl} via GitHub Archive...`);
    await downloadAndExtractRepo(repoUrl, sessionDir);

    await broadcastLog(sessionId, 'Detecting project type...');
    const projectInfo = detectProjectType(sessionDir);
    await broadcastLog(sessionId, `Detected project type: ${projectInfo.type} (WorkDir: ${projectInfo.workSubDir})`);

    if (projectInfo.type === 'unknown') {
      const errMsg = 'Unknown project type: package.json or python files not found at root or standard subdirectories.';
      await broadcastLog(sessionId, `ERROR: ${errMsg}`);
      await updateStatus(sessionId, 'failed', { error: errMsg });
      sessions.delete(sessionId);
      return;
    }

    const assignedPort = allocatePort();
    await updateStatus(sessionId, 'installing', { port: assignedPort });

    const hasDocker = await checkDocker();
    const currentEngine = (hasDocker && ENGINE_MODE !== 'native') ? 'docker' : 'native';

    if (currentEngine === 'docker') {
      await runDockerSession(sessionId, sessionDir, projectInfo, assignedPort, customEnv);
    } else {
      await runNativeSession(sessionId, sessionDir, projectInfo, assignedPort, customEnv);
    }

  } catch (err) {
    await broadcastLog(sessionId, `ERROR: ${err.message}`);
    await updateStatus(sessionId, 'error', { error: err.message });
    sessions.delete(sessionId);
  }
}

async function runDockerSession(sessionId, sessionDir, projectInfo, port, customEnv) {
  await broadcastLog(sessionId, 'Starting container with Docker engine (Node 20, strict hardening)...');
  const imageName = 'node:20-alpine';
  
  await new Promise((resolve, reject) => {
    docker.pull(imageName, (err, stream) => {
      if (err) return reject(err);
      docker.modem.followProgress(stream, (err2) => {
        if (err2) reject(err2);
        else resolve();
      });
    });
  });

  const envList = Object.entries({
    PORT: String(port),
    HOST: '0.0.0.0',
    ...customEnv
  }).map(([k, v] => `${k}=${v}`);

  const workRelDir = path.relative(sessionDir, projectInfo.workSubDir).replace(/\\/g, '/');
  const containerWorkingDir = workRelDir ? `/app/${workRelDir}` : '/app';

  const startCmd = (projectInfo.startCmd || 'npm start').replace(/PORT/g, port);
  const fullCommand = `sh -c "if [ ! -d node_modules ]; then npm install --no-audit --prefer-offline; fi && ${startCmd}"`;

  const networkName = `runhub_net_${sessionId}`;
  let net = docker.getNetwork(networkName);
  try {
    await net.inspect();
  } catch (e) {
    net = await docker.createNetwork({ Name: networkName, Driver: 'bridge' });
  }

  const containerName = `runhub_${sessionId}`;
  const container = await docker.createContainer({
    name: containerName,
    Image: imageName,
    Cmd: ['sh', '-c', fullCommand],
    WorkingDir: containerWorkingDir,
    Labels: {
      'runhub': '1',
      'runhub.session': sessionId
    },
    HostConfig: {
      Binds: [`${path.resolve(sessionDir)}:/app`],
      PortBindings: {
        [`${port}/tcp`]: [{ HostIp: '127.0.0.1', HostPort: String(port) }]
      },
      NanoCpus: 1000000000,
      Memory: 1024 * 1024 * 1024,
      PidsLimit: 256,
      Privileged: false,
      CapDrop: ['ALL'],
      SecurityOpt: ['no-new-privileges:true'],
      NetworkMode: networkName
    },
    Env: envList
  });

  await container.start();
  sessions.set(sessionId, { type: 'docker', container, sessionDir, port, networkName });
  
  const logStream = await container.logs({ follow: true, stdout: true, stderr: true });
  logStream.on('data', (chunk) => {
    const rawMsg = chunk.toString('utf8').trim();
    const cleanMsg = rawMsg.replace(/^[\x00-\x1f]{8}/, '');
    broadcastLog(sessionId, cleanMsg);
  });

  await updateStatus(sessionId, 'running');
  await broadcastLog(sessionId, `Docker container started successfully on 127.0.0.1:${port}.`);
}

async function runNativeSession(sessionId, sessionDir, projectInfo, port, customEnv) {
  const targetWorkDir = projectInfo.workSubDir || sessionDir;
  await broadcastLog(sessionId, `Starting session in Native mode (workDir: ${targetWorkDir})...`);

  const installCmd = projectInfo.installCmd;
  let startCmd = (projectInfo.startCmd || 'npm start').replace(/PORT/g, port);

  const safeEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME || process.env.USERPROFILE,
    TEMP: process.env.TEMP || process.env.TMP,
    PORT: String(port),
    HOST: '127.0.0.1',
    FORCE_COLOR: '1',
    ...customEnv
  };

  const executeCommand = (cmdStr, cwd, timeoutMs = 180000) => {
    return new Promise((resolve, reject) => {
      broadcastLog(sessionId, `Executing: ${cmdStr}`);
      const child = spawn(cmdStr, {
        cwd,
        env: safeEnv,
        shell: true,
        windowsHide: true
      });

      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        broadcastLog(sessionId, `Timeout reached (${timeoutMs}ms), terminating process tree...`);
        exec(`taskkill /PID ${child.pid} /T /F`, () => {});
        reject(new Error('Command execution timed out'));
      }, timeoutMs);

      child.stdout.on('data', (data) => {
        broadcastLog(sessionId, data.toString('utf8').trim());
      });

      child.stderr.on('data', (data) => {
        broadcastLog(sessionId, data.toString('utf8').trim());
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) return;
        resolve();
      });
    });
  };

  try {
    if (installCmd) {
      await updateStatus(sessionId, 'installing', { port });
      await executeCommand(installCmd, targetWorkDir, 240000);
    }

    await updateStatus(sessionId, 'starting', { port });
    await broadcastLog(sessionId, `Starting app with: ${startCmd} in ${targetWorkDir}`);

    const child = spawn(startCmd, {
      cwd: targetWorkDir,
      env: safeEnv,
      shell: true,
      windowsHide: true
    });

    child.stdout.on('data', (data) => {
      broadcastLog(sessionId, data.toString('utf8').trim());
    });

    child.stderr.on('data', (data) => {
      broadcastLog(sessionId, data.toString('utf8').trim());
    });

    child.on('error', (err) => {
      broadcastLog(sessionId, `Process error: ${err.message}`);
    });

    child.on('close', (code) => {
      broadcastLog(sessionId, `Process exited with code ${code}`);
    });

    sessions.set(sessionId, { type: 'native', child, sessionDir, port });
    await updateStatus(sessionId, 'running');
    await broadcastLog(sessionId, `Native session running successfully on port ${port}. Preview available at /preview/${sessionId}`);

  } catch (err) {
    await broadcastLog(sessionId, `ERROR in native execution: ${err.message}`);
    await updateStatus(sessionId, 'error', { error: err.message });
    sessions.delete(sessionId);
  }
}

async function stopSession(sessionId) {
  await broadcastLog(sessionId, 'Stopping session...');
  const sess = sessions.get(sessionId);
  if (sess) {
    if (sess.type === 'docker' && sess.container) {
      try {
        await sess.container.stop({ t: 2 });
        await sess.container.remove();
      } catch (e) {}

      if (sess.networkName) {
        try {
          const net = docker.getNetwork(sess.networkName);
          await net.remove();
        } catch (e) {}
      }
    } else if (sess.type === 'native' && sess.child) {
      try {
        if (sess.child.pid) {
          exec(`taskkill /PID ${sess.child.pid} /T /F`, () => {});
        }
      } catch (e) {}
    }
    sessions.delete(sessionId);
  } else {
    try {
      const dbSess = await db.get('SELECT port FROM sessions WHERE id = ?', [sessionId]);
      if (dbSess && dbSess.port) {
        exec(`for /f "tokens=5" %a in ('netstat -aon ^| findstr :${dbSess.port}') do taskkill /f /pid %a`, () => {});
      }
      if (docker) {
        const containers = await docker.listContainers({ all: true, filters: { label: [`runhub.session=${sessionId}`] } });
        for (const cInfo of containers) {
          const c = docker.getContainer(cInfo.Id);
          await c.stop({ t: 2 }).catch(() => {});
          await c.remove().catch(() => {});
        }
        const networks = await docker.listNetworks({ filters: { label: [`runhub.session=${sessionId}`] } });
        for (const nInfo of networks) {
          const net = docker.getNetwork(nInfo.Id);
          await net.remove().catch(() => {});
        }
      }
    } catch (e) {}
  }

  const sessionDir = path.join(SANDBOX_BASE_DIR, sessionId);
  if (fs.existsSync(sessionDir)) {
    try {
      fs.rmSync(sessionDir, { recursive: true, force: true });
    } catch (e) {}
  }

  await updateStatus(sessionId, 'stopped');
  await broadcastLog(sessionId, 'Session stopped and cleaned up.');
}

async function cleanupOrphans() {
  console.log('Cleaning up orphan sessions and containers by label...');
  await db.run('UPDATE sessions SET status = ? WHERE status IN (?, ?, ?, ?)', ['stopped', 'cloning', 'installing', 'starting', 'running']).catch(() => {});
  
  if (docker) {
    try {
      const containers = await docker.listContainers({ all: true, filters: { label: ['runhub=1'] } });
      for (const cInfo of containers) {
        const c = docker.getContainer(cInfo.Id);
        await c.stop({ t: 2 }).catch(() => {});
        await c.remove().catch(() => {});
      }
      const networks = await docker.listNetworks({ filters: { label: ['runhub=1'] } });
      for (const nInfo of networks) {
        const net = docker.getNetwork(nInfo.Id);
        await net.remove().catch(() => {});
      }
    } catch (e) {}
  }

  await cleanupStaleSandboxes();
}

module.exports = {
  startSession,
  stopSession,
  cleanupOrphans,
  setWsClients,
  sessions,
  get ENGINE_MODE() { return ENGINE_MODE; },
  get DOCKER_AVAILABLE() { return DOCKER_AVAILABLE; }
};
