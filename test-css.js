const http = require('http');
http.get('http://127.0.0.1:3000', res => {
  let data = '';
  res.on('data', c => data += c);
  res.on('end', () => {
    const cssMatch = data.match(/href="([^"]+\.css)"/);
    if (cssMatch) {
      http.get('http://127.0.0.1:3000' + cssMatch[1], cssRes => {
        console.log('CSS STATUS:', cssRes.statusCode);
      });
    }
  });
});
