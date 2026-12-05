const Docker = require('./backend/node_modules/dockerode');
const docker = new Docker();
(async () => {
  try {
    const existing = await docker.listNetworks({filters: {name: ['test_net']}});
    if (existing.length > 0) {
      const netObj = docker.getNetwork(existing[0].Id);
      await netObj.remove();
    }
  } catch (e) {}

  const net = await docker.createNetwork({Name: 'test_net', Driver: 'bridge'});
  const container = await docker.createContainer({
    Image: 'node:20-alpine',
    Cmd: ['sleep', '60'],
    HostConfig: {
      NanoCpus: 1000000000,
      Memory: 1073741824,
      PidsLimit: 256,
      CapDrop: ['ALL'],
      Privileged: false,
      NetworkMode: 'test_net'
    }
  });
  await container.start();
  const inspect = await container.inspect();
  console.log('Memory:', inspect.HostConfig.Memory);
  console.log('NanoCpus:', inspect.HostConfig.NanoCpus);
  console.log('PidsLimit:', inspect.HostConfig.PidsLimit);
  console.log('CapDrop:', inspect.HostConfig.CapDrop);
  console.log('Privileged:', inspect.HostConfig.Privileged);
  console.log('NetworkMode:', inspect.HostConfig.NetworkMode);
  console.log('Mounts:', inspect.Mounts);
  await container.stop();
  await container.remove();
  await net.remove();
  console.log('Cleanup complete.');
})();
