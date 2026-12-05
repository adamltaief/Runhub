const fs = require('fs');
const path = require('path');
const db = require('./db');

const SANDBOX_BASE_DIR = process.env.SANDBOX_BASE_DIR || path.join('C:\\runhub', 'sandboxes');

async function cleanupStaleSandboxes() {
  if (!fs.existsSync(SANDBOX_BASE_DIR)) return;
  try {
    const items = fs.readdirNames ? fs.readdirNames(SANDBOX_BASE_DIR) : fs.readdirSync(SANDBOX_BASE_DIR);
    const activeSessions = await db.all('SELECT id FROM sessions WHERE status IN (?, ?, ?, ?)', ['cloning', 'installing', 'starting', 'running']);
    const activeIds = new Set(activeSessions.map(s => s.id));

    for (const item of items) {
      if (!activeIds.has(item)) {
        const itemPath = path.join(SANDBOX_BASE_DIR, item);
        try {
          fs.rmSync(itemPath, { recursive: true, force: true });
          console.log(`Cleaned up stale sandbox folder: ${item}`);
        } catch (e) {}
      }
    }
  } catch (e) {}
}

module.exports = { cleanupStaleSandboxes };
