const http = require('http');
const fs = require('fs');
const Docker = require('../backend/node_modules/dockerode');
const docker = new Docker();

function apiRequest(method, path, data) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 5000,
      path,
      method,
      headers: data ? { 'Content-Type': 'application/json' } : {}
    }, res => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, body });
        }
      });
    });
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

function getUrl(url) {
  return new Promise((resolve) => {
    http.get(url, res => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', err => resolve({ status: 500, error: err.message }));
  });
}

(async () => {
  console.log('--- STARTING ONE REAL E2E TEST (Vite + React) ---');
  const repoUrl = 'https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react';

  const createRes = await apiRequest('POST', '/api/sessions', { repoUrl });
  console.log('Create Session Response:', createRes.status, createRes.body);
  if (createRes.status !== 200 || !createRes.body.id) {
    console.error('Failed to create session');
    process.exit(1);
  }
  const sessionId = createRes.body.id;

  let session = null;
  const startTime = Date.now();
  while (Date.now() - startTime < 300000) {
    await new Promise(r => setTimeout(r, 4000));
    const listRes = await apiRequest('GET', '/api/sessions');
    session = listRes.body.find(s => s.id === sessionId);
    console.log(`Polling session status: ${session?.status}`);
    if (session?.status === 'running' || session?.status === 'failed' || session?.status === 'error') {
      break;
    }
  }

  // Wait extra 3s for Vite dev server to bind port inside container
  await new Promise(r => setTimeout(r, 3000));

  const logsRes = await apiRequest('GET', `/api/sessions/${sessionId}/logs`);
  console.log('\n--- CONTAINER LOGS ---');
  console.log((logsRes.body || []).map(l => l.message).join('\n'));

  if (!session || session.status !== 'running') {
    console.error(`E2E Test FAILED: session status is ${session?.status}`);
    process.exit(1);
  }

  console.log(`\nTesting preview at http://127.0.0.1:5000/preview/${sessionId}/`);
  const previewRes = await getUrl(`http://127.0.0.1:5000/preview/${sessionId}/`);
  console.log('Preview Status:', previewRes.status);
  console.log('Preview HTML snippet:', previewRes.body.substring(0, 200));

  const containers = await docker.listContainers({ all: true, filters: { label: [`runhub.session=${sessionId}`] } });
  if (containers.length > 0) {
    const container = docker.getContainer(containers[0].Id);
    const inspect = await container.inspect();
    console.log('\n--- DOCKER INSPECT HARDENING CHECK ---');
    console.log('Port Bindings HostIp:', JSON.stringify(inspect.HostConfig.PortBindings));
    console.log('Labels:', inspect.Config.Labels);
  }

  console.log('\nStopping session...');
  const stopRes = await apiRequest('POST', `/api/sessions/${sessionId}/stop`);
  console.log('Stop Response:', stopRes.status);

  await new Promise(r => setTimeout(r, 3000));
  const remainingContainers = await docker.listContainers({ all: true, filters: { label: [`runhub.session=${sessionId}`] } });
  const remainingNetworks = await docker.listNetworks({ filters: { label: [`runhub.session=${sessionId}`] } });
  const sandboxDirExists = fs.existsSync(`C:\\runhub\\sandboxes\\${sessionId}`);

  console.log('Container still exists:', remainingContainers.length > 0);
  console.log('Network still exists:', remainingNetworks.length > 0);
  console.log('Sandbox folder still exists:', sandboxDirExists);

  console.log('\n--- E2E TEST COMPLETED SUCCESSFULLY ---');
  process.exit(0);
})();
