import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright-core');
const root = path.resolve(process.argv[2]);
const config = JSON.parse(await readFile(path.join(root, '_kroacnet/hosts.json'), 'utf8'));
const offline = new Set((process.env.PASEO_OFFLINE_HOSTS ?? '').split(',').filter(Boolean));
assert([...offline].every(name => config.hosts.some(host => host.name === name)));
const serverIdOf = host => host.offer?.serverId ?? host.serverId;
const ids = config.hosts.filter(host => !offline.has(host.name)).map(serverIdOf);
const routed = (process.env.PASEO_ROUTED_HOSTS ?? '').split(',').filter(Boolean);
const daemon = process.env.PASEO_TEST_DAEMON?.match(/^([A-Za-z0-9.-]+):([0-9]{1,5})$/);
const expectedCount = config.hosts.length + routed.length;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer(async (request, response) => {
  try {
    const requested = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (daemon && requested === '/_kroacnet/hosts.json') {
      const local = { ...config, hosts: config.hosts.map(host => host.offer ? host
        : { ...host, endpoint: `127.0.0.1:${server.address().port}`, useTls: false }) };
      response.setHeader('Content-Type', 'application/json');
      response.setHeader('Cache-Control', 'private, no-store');
      return response.end(JSON.stringify(local));
    }
    let file = path.resolve(root, '.' + requested);
    if (!file.startsWith(root + path.sep) && file !== root) throw new Error('Outside root');
    try { if (!(await stat(file)).isFile()) file = path.join(root, 'index.html'); }
    catch { file = path.join(root, 'index.html'); }
    response.setHeader('Content-Type', mime[path.extname(file)] ?? 'application/octet-stream');
    response.setHeader('Cache-Control', 'private, no-store');
    response.end(await readFile(file));
  } catch { response.writeHead(404).end(); }
});
server.on('upgrade', (request, socket, head) => {
  if (!daemon || new URL(request.url, 'http://localhost').pathname !== '/ws') return socket.destroy();
  const upstream = connect(Number(daemon[2]), daemon[1], () => {
    const lines = [`${request.method} ${request.url} HTTP/1.1`];
    for (let i = 0; i < request.rawHeaders.length; i += 2) lines.push(`${request.rawHeaders[i]}: ${request.rawHeaders[i + 1]}`);
    upstream.write(lines.join('\r\n') + '\r\n\r\n');
    upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  const pages = await Promise.all(contexts.map(context => context.newPage()));
  for (let index = 0; index < pages.length; index++) {
    const page = pages[index];
    await page.goto(origin);
    await page.waitForFunction(([expected, labels]) => {
      const runtime = globalThis.__paseoHostRuntimeStore;
      return runtime && expected.every(id => runtime.getSnapshot(id)?.connectionStatus === 'online') &&
        labels.every(label => runtime.getHosts().some(host => host.label === label &&
          runtime.getSnapshot(host.serverId)?.connectionStatus === 'online'));
    }, [ids, routed], { timeout: 45000 });
    const observed = await page.evaluate(() => {
      const runtime = globalThis.__paseoHostRuntimeStore;
      return runtime.getHosts().map(host => ({ name: host.label, serverId: host.serverId,
        status: runtime.getSnapshot(host.serverId).connectionStatus }));
    });
    assert(observed.length >= expectedCount);
    assert.equal(new Set(observed.map(row => row.serverId)).size, observed.length);
    for (const host of config.hosts) assert(observed.some(row => row.name === host.name && row.serverId === serverIdOf(host)));
    console.log(JSON.stringify({ freshBrowser: index + 1, hosts: observed.map(row => ({ name: row.name, status: row.status })) }));
  }
  const clientIds = await Promise.all(pages.map(page => page.evaluate(() => localStorage.getItem('@paseo:client-id-v1'))));
  assert(clientIds[0] && clientIds[1] && clientIds[0] !== clientIds[1]);
  console.log('Independent browser identities preserved.');

  const page = pages[0];
  const saved = await page.evaluate(() => localStorage.getItem('@paseo:daemon-registry'));
  await page.route('**/_kroacnet/hosts.json', route => route.fulfill({ status: 503, body: '' }));
  await page.reload();
  await page.getByText('Couldn’t load hosts.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('@paseo:daemon-registry')), saved);
  assert.equal(await page.evaluate(() => Boolean(globalThis.__paseoHostRuntimeStore)), false);
  console.log('Unavailable configuration preserves stored hosts and blocks app startup.');
  await page.unroute('**/_kroacnet/hosts.json');
  await page.reload();
  await page.waitForFunction(([expected, labels]) => {
    const runtime = globalThis.__paseoHostRuntimeStore;
    return runtime && expected.every(id => runtime.getSnapshot(id)?.connectionStatus === 'online') &&
      labels.every(label => runtime.getHosts().some(host => host.label === label &&
        runtime.getSnapshot(host.serverId)?.connectionStatus === 'online'));
  }, [ids, routed]);
  const reloadedIds = await page.evaluate(() => globalThis.__paseoHostRuntimeStore.getHosts().map(host => host.serverId));
  assert.equal(new Set(reloadedIds).size, reloadedIds.length);
  console.log('Reload recovers without duplicate hosts.');
} catch (error) {
  console.error(`Browser verification failed: ${error.name}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
