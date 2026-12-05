const https = require('https');
https.get('https://codeload.github.com/octocat/Hello-World/zip/refs/heads/master', {headers: {'User-Agent': 'test'}}, res => {
  console.log('Codeload master status:', res.statusCode);
});
https.get('https://codeload.github.com/octocat/Hello-World/zip/refs/heads/main', {headers: {'User-Agent': 'test'}}, res => {
  console.log('Codeload main status:', res.statusCode);
});
