// node test/netjoin.mjs ws://127.0.0.1:9001 (or peer:ws://127.0.0.1:9002/peerjs)
// Exercise the transport in two browser contexts without loading a map or using public brokers.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { createServer } from 'node:http';
const broker = process.argv[2] || 'ws://127.0.0.1:9001';
const bundle = await build({
  entryPoints: ['src/net.js'],
  bundle: true,
  write: false,
  globalName: 'transport',
  define: { DEV: 'true', BUILD: '"net-test"' }
});
const browser = await chromium.launch();
const server = createServer((req, res) => res.end('<title>Network test</title>'));
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const errors = [];
  const [host, client] = await Promise.all(
    [0, 1].map(async () => {
      const page = await browser.newPage();
      page.on('pageerror', e => errors.push(e.message));
      page.setDefaultTimeout(10000);
      await page.goto('http://127.0.0.1:' + server.address().port + '/?broker=' + encodeURIComponent(broker));
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.evaluate(() => {
        window.net = new transport.Net();
        window.inbox = [];
        net.onMsg = (_, m) => inbox.push(m.k);
      });
      return page;
    })
  );
  const code = await host.evaluate(async () => {
    const code = await net.host();
    const send = net.sig.send.bind(net.sig);
    window.answers = 0;
    net.sig.send = (to, m) => {
      if (m.t === 'answer' && ++window.answers === 1) return;
      return send(to, m);
    };
    return code;
  });
  await host.waitForFunction(() => net.sig.up);
  await client.evaluate(async code => {
    const abandoned = net.join('ZZZZZZ').catch(e => e.message);
    net.close();
    await net.join(code, { every: 400, patience: 6000, tries: 1 });
    if ((await abandoned) !== 'abort') throw Error('Cancelled join did not abort');
    net.send(0, { k: 'hello' });
  }, code);
  await host.waitForFunction(() => inbox.includes('hello'));
  assert.ok((await host.evaluate(() => answers)) >= 2);
  console.log('ok  joined after cancellation and a lost answer');
  await host.evaluate(() => {
    net.sig.ch[0].ws.close();
  });
  await host.waitForFunction(() => net.sig.disconnected);
  await client.evaluate(() => net.send(0, { k: 'playing' }));
  await host.waitForFunction(() => inbox.includes('playing'));
  await host.waitForFunction(() => net.sig.up && !net.sig.disconnected);
  console.log('ok  broker reconnects while game messages keep flowing');
  await client.evaluate(() => net.close());
  await host.waitForFunction(() => !net.links.size);
  await client.evaluate(async code => {
    await net.join(code, { tries: 1 });
    net.send(0, { k: 'back' });
  }, code);
  await host.waitForFunction(() => inbox.includes('back'));
  assert.deepEqual(errors, []);
  console.log('ok  rejoined the same room');
} finally {
  await browser.close();
  server.close();
}
