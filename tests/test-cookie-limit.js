const http = require('http');

function makeRequest(cookie) {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 5000,
      path: '/api/sessions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': cookie || ''
      }
    }, res => {
      let data = '';
      const resCookie = res.headers['set-cookie'] ? res.headers['set-cookie'][0] : cookie;
      res.on('data', c => data += c);
      res.on('end', () => {
        resolve({ status: res.statusCode, cookie: resCookie, body: JSON.parse(data) });
      });
    });
    req.write(JSON.stringify({ repoUrl: 'https://github.com/octocat/Hello-World' }));
    req.end();
  });
}

(async () => {
  console.log('--- TESTING ANONYMOUS COOKIE & SESSIONS LIMIT ---');
  let cookie = null;

  for (let i = 1; i <= 4; i++) {
    const res = await makeRequest(cookie);
    if (res.cookie) cookie = res.cookie;
    console.log(`Session #${i} status: ${res.status}, Cookie: ${res.cookie ? 'SET' : 'NONE'}`);
    if (res.status !== 200) {
      console.log(`Session #${i} error response:`, res.body.error);
    }
  }
})();
