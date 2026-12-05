const fs = require('fs');
const path = require('path');

function detectProjectType(dir) {
  const pkgPath = path.join(dir, 'package.json');
  let hasPkg = fs.existsSync(pkgPath);
  let pkg = null;
  let workDir = dir;

  if (!hasPkg) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && !['node_modules', '.git', 'dist', 'build'].includes(entry.name)) {
        const subPkg = path.join(dir, entry.name, 'package.json');
        if (fs.existsSync(subPkg)) {
          workDir = path.join(dir, entry.name);
          pkgPath = subPkg;
          hasPkg = true;
          break;
        }
      }
    }
  }

  if (hasPkg) {
    try {
      pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    } catch (e) {}

    const scripts = pkg?.scripts || {};
    const deps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) };

    let installCmd = 'npm install';
    if (fs.existsSync(path.join(workDir, 'backend', 'package.json')) && fs.existsSync(path.join(workDir, 'frontend', 'package.json'))) {
      installCmd = 'npm install --no-audit && cd backend && npm install --no-audit && cd ../frontend && npm install --no-audit && cd ..';
    } else if (scripts['install-all']) {
      installCmd = scripts['install-all'];
    }

    let startCmd = 'npm start';
    if (scripts.dev) startCmd = 'npm run dev';
    else if (scripts.start) startCmd = 'npm start';
    else if (deps.vite) startCmd = 'npx vite --port PORT --host 0.0.0.0';

    return {
      type: 'node',
      framework: deps.next ? 'next' : deps.react ? 'react' : 'node-generic',
      installCmd,
      startCmd,
      pkg,
      workSubDir: workDir
    };
  }

  const files = fs.readdirSync(dir);
  if (files.includes('requirements.txt') || files.includes('app.py') || files.includes('main.py')) {
    let startCmd = 'python app.py';
    if (files.includes('main.py')) startCmd = 'python main.py';
    if (files.includes('streamlit_app.py')) startCmd = 'streamlit run streamlit_app.py --server.port PORT';

    return {
      type: 'python',
      framework: files.includes('streamlit_app.py') ? 'streamlit' : 'flask',
      installCmd: files.includes('requirements.txt') ? 'pip install -r requirements.txt' : null,
      startCmd,
      workSubDir: dir
    };
  }

  return {
    type: 'unknown',
    framework: 'generic',
    installCmd: null,
    startCmd: 'npm start',
    workSubDir: dir
  };
}

let portCounter = 10000;
function allocatePort() {
  portCounter += Math.floor(Math.random() * 10) + 1;
  if (portCounter > 25000) portCounter = 10000;
  return portCounter;
}

module.exports = {
  detectProjectType,
  allocatePort
};
