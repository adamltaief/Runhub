const https = require('https');
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');

function getJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'RunHub-Engine' } }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode !== 200) return resolve(null);
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve(null);
        }
      });
    }).on('error', () => resolve(null));
  });
}

async function downloadAndExtractRepo(repoUrl, targetDir) {
  let cleanUrl = repoUrl.replace(/\.git$/, '');
  if (!cleanUrl.includes('github.com')) {
    throw new Error('Only GitHub repositories are currently supported for zip extraction.');
  }

  const parts = cleanUrl.split('github.com/')[1].split('/');
  const owner = parts[0];
  const repo = parts[1];

  let branch = 'main';
  let subPath = '';

  const treeIndex = parts.indexOf('tree');
  if (treeIndex !== -1 && parts[treeIndex + 1]) {
    branch = parts[treeIndex + 1];
    subPath = parts.slice(treeIndex + 2).join('/');
  } else {
    // Query GitHub API for default branch
    const repoInfo = await getJson(`https://api.github.com/repos/${owner}/${repo}`);
    if (repoInfo && repoInfo.default_branch) {
      branch = repoInfo.default_branch;
    } else {
      // Fallback test master vs main via codeload
      branch = 'main';
    }
  }

  const zipUrl = `https://codeload.github.com/${owner}/${repo}/zip/refs/heads/${branch}`;

  return new Promise((resolve, reject) => {
    const tmpZip = path.join(targetDir, 'repo.zip');
    const file = fs.createWriteStream(tmpZip);

    const request = (url) => {
      https.get(url, { headers: { 'User-Agent': 'RunHub-Engine' } }, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 307) {
          return request(res.headers.location);
        }
        if (res.statusCode !== 200) {
          if (branch === 'main') {
            // Try master fallback
            branch = 'master';
            return request(`https://codeload.github.com/${owner}/${repo}/zip/refs/heads/master`);
          }
          file.close();
          fs.unlink(tmpZip, () => {});
          return reject(new Error(`Failed to download repo zip: HTTP ${res.statusCode} (Branch: ${branch})`));
        }
        res.pipe(file);
        file.on('finish', () => {
          file.close(async () => {
            try {
              const zip = new AdmZip(tmpZip);
              zip.extractAllTo(targetDir, true);
              fs.unlinkSync(tmpZip);

              const entries = fs.readdirSync(targetDir);
              const subDir = entries.find(e => fs.statSync(path.join(targetDir, e)).isDirectory());
              if (subDir) {
                const extractedPath = path.join(targetDir, subDir);
                const sourceDir = subPath ? path.join(extractedPath, subPath) : extractedPath;

                if (!fs.existsSync(sourceDir)) {
                  return reject(new Error(`Specified subPath not found in repo: ${subPath}`));
                }

                const sourceEntries = fs.readdirSync(sourceDir);
                for (const entry of sourceEntries) {
                  const src = path.join(sourceDir, entry);
                  const dest = path.join(targetDir, entry);
                  if (fs.statSync(src).isDirectory()) {
                    fs.cpSync(src, dest, { recursive: true });
                  } else {
                    fs.copyFileSync(src, dest);
                  }
                }
                fs.rmSync(extractedPath, { recursive: true, force: true });
              }
              resolve();
            } catch (err) {
              reject(err);
            }
          });
        });
      }).on('error', (err) => {
        file.close();
        fs.unlink(tmpZip, () => {});
        reject(err);
      });
    };

    request(zipUrl);
  });
}

module.exports = { downloadAndExtractRepo };
