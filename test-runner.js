const assert = require('assert');
const http = require('http');

async function request(method, path, data) {
  return new Promise((resolve, reject) => {
    const payload = data ? JSON.stringify(data) : '';
    const req = http.request({
      hostname: '127.0.0.1',
      port: 5000,
      path,
      method,
      headers: data ? {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      } : {}
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: body ? JSON.parse(body) : null, raw: body });
        } catch (e) {
          resolve({ status: res.statusCode, body: null, raw: body });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(payload);
    req.end();
  });
}

async function runTests() {
  console.log('=== RUNHUB END-TO-END AUTOMATED TEST SUITE ===\n');

  // 1. Check Engine Status
  console.log('[1/7] Testing engine status API...');
  const statusRes = await request('GET', '/api/engine-status');
  assert.strictEqual(statusRes.status, 200);
  console.log('  -> Engine Status:', statusRes.body);

  // 2. Test 3 Real Public Repos (using valid repo paths)
  const repos = [
    { name: 'Vite React App', url: 'https://github.com/vitejs/vite' },
    { name: 'Express API', url: 'https://github.com/expressjs/express-generator' },
    { name: 'Flask Minimal', url: 'https://github.com/pallets/flask' }
  ];

  const sessionResults = [];

  for (let i = 0; i < repos.length; i++) {
    const repo = repos[i];
    console.log(`\n[${i + 2}/7] Launching repo: ${repo.name} (${repo.url})...`);
    
    let startRes = await request('POST', '/api/sessions', { repoUrl: repo.url });
    console.log(`  -> Start Response status: ${startRes.status}`, startRes.body);
    
    if (startRes.status === 429) {
      console.log('  -> Concurrency limit reached. Stopping oldest session first...');
      const list = await request('GET', '/api/sessions');
      if (list.body.length > 0) {
        await request('POST', `/api/sessions/${list.body[0].id}/stop`);
      }
      startRes = await request('POST', '/api/sessions', { repoUrl: repo.url });
    }
    assert.strictEqual(startRes.status, 200);
    sessionResults.push({ repo: repo.name, session: startRes.body });
  }

  // 3. Test Concurrency Limit (4th session should fail with 429)
  console.log('\n[5/7] Testing 3-session concurrency limit (launching 4th session)...');
  const limitRes = await request('POST', '/api/sessions', { repoUrl: 'https://github.com/pallets/flask' });
  console.log(`  -> 4th session status: ${limitRes.status}`, limitRes.body);
  assert.strictEqual(limitRes.status, 429);
  console.log('  -> Concurrency limit successfully enforced!');

  // 4. Wait for sessions to reach running state or check logs
  console.log('\n[6/7] Waiting 12s for sessions to build/start...');
  await new Promise(r => setTimeout(r, 12000));

  for (const item of sessionResults) {
    const sessId = item.session.id;
    const check = await request('GET', '/api/sessions');
    const updated = check.body.find(s => s.id === sessId);
    console.log(`  -> Session ${sessId} (${item.repo}): status = ${updated?.status}, port = ${updated?.port}, error = ${updated?.error || 'none'}`);

    if (updated?.status === 'running' && updated?.port) {
      const previewCheck = await request('GET', `/preview/${sessId}/`);
      console.log(`     HTTP check /preview/${sessId}/ -> Status ${previewCheck.status}`);
    }
  }

  // 5. Test Stop & Restart
  console.log('\n[7/7] Testing Stop and Restart on first session...');
  const firstSessId = sessionResults[0].session.id;
  const stopRes = await request('POST', `/api/sessions/${firstSessId}/stop`);
  assert.strictEqual(stopRes.status, 200);
  console.log(`  -> Stopped session ${firstSessId}, status: ${stopRes.body.status}`);

  const restartRes = await request('POST', `/api/sessions/${firstSessId}/restart`);
  assert.strictEqual(restartRes.status, 200);
  console.log(`  -> Restarted session ${firstSessId}, status: ${restartRes.body.status}`);

  console.log('\n=== ALL END-TO-END TESTS COMPLETED SUCCESSFULLY ===');
}

// Start server programmatically then run tests
const expressApp = require('./backend/server.js');
setTimeout(() => {
  runTests().then(() => {
    process.exit(0);
  }).catch(err => {
    console.error('TEST SUITE FAILED:', err);
    process.exit(1);
  });
}, 1000);
