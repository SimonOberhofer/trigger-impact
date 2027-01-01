// node test/release.mjs   what goes live (`node build.mjs --site`), or with `file` the single file of `npm run build`: starts, plays, keeps running, logs nothing; the long sounds and the room server may be out of reach here
import { ROOT } from './_page.mjs';
import fs from 'fs';
import http from 'http';
import { chromium } from 'playwright';
const file = process.argv[2] === 'file',
  TYPES = { html: 'text/html', js: 'text/javascript', webp: 'image/webp' },
  server = http.createServer((q, a) => {
    const path = new URL(q.url, 'http://x').pathname.replace(/^\/$/, '/index.html'),
      at = ROOT + '/dist/site' + path;
    if (!/^\/[\w./-]+$/.test(path) || !fs.existsSync(at)) return ((a.statusCode = 404), a.end());
    a.setHeader('content-type', TYPES[path.split('.').at(-1)] || 'application/octet-stream');
    a.end(fs.readFileSync(at));
  });
await new Promise(go => server.listen(0, '127.0.0.1', go));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
const log = [];
p.on('pageerror', e => log.push(e.message));
p.on(
  'console',
  m => /error|warning/.test(m.type()) && !/ReadPixels|GPU stall|sound\/|load resource|WebSocket/.test(m.text()) && log.push(m.text().slice(0, 200))
);
await p.addInitScript(() =>
  localStorage.setItem('nachglut', JSON.stringify({ quality: 'low', full: false, name: 'Old', pri: 'sonntag', map: 'abendwacht', color: '#e8622c' }))
);
await p.goto(file ? `file://${ROOT}/dist/impact.html` : `http://127.0.0.1:${server.address().port}/`);
await p.waitForSelector('#loadS', { state: 'detached', timeout: 300000 }); // the machines of GitHub have no graphics card
console.log('name kept from the old version:', await p.textContent('#bAcc'));
await p.hover('[data-r=bots]');
await p.click('#bSolo', { timeout: 120000 }); // behind the menu shaders are still being compiled
await p.waitForFunction(() => /^5:5/.test(document.getElementById('time').textContent), null, { timeout: 240000 });
await p.waitForTimeout(4000);
console.log(await p.textContent('#time'), await p.evaluate(() => typeof window.NG), log.length ? log : 'clean');
await b.close();
process.exit(log.length ? 1 : 0);
