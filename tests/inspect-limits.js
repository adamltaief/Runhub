const sandbox = require('../backend/sandbox');
const db = require('../backend/db');
const Docker = require('../backend/node_modules/dockerode');
const docker = new Docker();

(async () => {
  const sessionId = 'test_inspect_' + Math.random().toString(36).substring(2, 8);
  const repoUrl = 'https://github.com/octocat/Hello-World';
  console.log('Starting test session:', sessionId);

  await db.run(
    'INSERT INTO sessions (id, repo_url, status, created_at, last_active) VALUES (?, ?, ?, ?, ?)',
    [sessionId, repoUrl, 'cloning', new Date().toISOString(), new Date().toISOString()]
  );

  sandbox.startSession(sessionId, repoUrl).catch(err => {
    console.error('Session error:', err);
  });

  let containerObj = null;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const sess = sandbox.sessions.get(sessionId);
    if (sess && sess.container) {
      containerObj = sess.container;
      break;
    }
  }

  if (!containerObj) {
    console.error('Container not started by engine in time.');
    process.exit(1);
  }

  const inspect = await containerObj.inspect();
  console.log('--- RUNHUB ENGINE CONTAINER INSPECT ---');
  console.log('Memory:', inspect.HostConfig.Memory);
  console.log('NanoCpus:', inspect.HostConfig.NanoCpus);
  console.log('PidsLimit:', inspect.HostConfig.PidsLimit);
  console.log('CapDrop:', inspect.HostConfig.CapDrop);
  console.log('Privileged:', inspect.HostConfig.Privileged);
  console.log('SecurityOpt:', inspect.HostConfig.SecurityOpt);
  console.log('NetworkMode:', inspect.HostConfig.NetworkMode);
  console.log('Mounts:', inspect.Mounts.map(m => ({ Source: m.Source, Destination: m.Destination, Type: m.Type })));

  console.log('Stopping session through engine...');
  await sandbox.stopSession(sessionId);

  const containers = await docker.listContainers({all: true});
  const foundContainer = containers.find(c => c.Names.some(n => n.includes(sessionId)));
  console.log('Container still exists:', !!foundContainer);

  const networks = await docker.listNetworks();
  const foundNet = networks.find(n => n.Name === `runhub_net_${sessionId}`);
  console.log('Network still exists:', !!foundNet);

  process.exit(0);
})();
