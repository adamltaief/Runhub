const http = require('http');
http.get({
  hostname: '127.0.0.1',
  port: 5000,
  path: '/api/health',
  headers: { 'Origin': 'http://localhost:3000' }
}, res => {
  console.log('STATUS:', res.statusCode);
  console.log('CORS HEADER:', res.headers['access-control-allow-origin']);
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => console.log('BODY:', data));
});
