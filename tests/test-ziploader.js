const { downloadAndExtractRepo } = require('../backend/ziploader');
const { detectProjectType } = require('../backend/detector');
const fs = require('fs');
const path = require('path');

(async () => {
  const testDir = path.join('C:\\runhub', 'tests', 'temp_dl');
  if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
  fs.mkdirSync(testDir, { recursive: true });

  const urls = [
    'https://github.com/octocat/Hello-World',
    'https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react'
  ];

  for (const url of urls) {
    const subDir = path.join(testDir, Math.random().toString(36).substring(2, 8));
    fs.mkdirSync(subDir, { recursive: true });
    try {
      console.log(`\nTesting download: ${url}`);
      await downloadAndExtractRepo(url, subDir);
      const proj = detectProjectType(subDir);
      console.log(`Download SUCCESS! Detected Type: ${proj.type}, Framework: ${proj.framework}, WorkDir: ${proj.workSubDir}`);
    } catch (err) {
      console.log(`Download FAILED: ${err.message}`);
    }
  }

  if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
})();
