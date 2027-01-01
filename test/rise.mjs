// node test/rise.mjs [pics]   what a match has brought: the bar and what it says, a level-up, several at once, the last level, the card in the menu for one that was missed, and prestige, in a page of their own without the game; every size of test/layout.mjs; pics: a strip of each movement -> /tmp/rise_*.jpg
import fs from 'fs';
import esbuild from 'esbuild';
import { chromium } from 'playwright';
import { ROOT, ok } from './_page.mjs';
import { look } from './_look.mjs';
const PICS = process.argv.includes('pics'),
  SIZES = ['1920x1080', '1440x900', '1280x720', '1366x625', '1024x768', '2560x1080', '900x700', '800x600', '1100x520'];

const { outputFiles } = await esbuild.build({
  stdin: {
    contents: `import * as THREE from 'three';
      import { Finish } from './src/ui/finish.js'; import { Rise, partsOf } from './src/ui/rise.js'; import { silhouettes } from './src/ui/silhouettes.js'; import { MODELS } from './src/weapons/models.js';
      import { startOf, xpOf, levelOf } from './src/game/levels.js'; import { MAPS } from './src/maps/index.js';
      import { boardHtml } from './src/ui/board.js';
      const $ = id => document.getElementById(id), heard = [], sound = { play: n => heard.push(n), ui: n => heard.push('ui ' + n), tune: () => false, setMusic() {} };
      const cast = ['Simon', 'WWWWWWWWWWWWWWWW', 'Ben'].map((name, i) => ({ name, score: 20 - i, pts: 2000, p: new THREE.Vector3() }));
      const T = (window.T = { heard, partsOf, startOf, xpOf, levelOf, went: [] });
      const G = (T.game = { time: 0, sound, me: { from: {} }, upNext: { mode: 'ffa', map: MAPS[0].id }, nextIn: 9, vote: { m: MAPS.slice(0, 3).map(m => m.id), by: {} }, votersOf: () => [], mode: { unit: 'Kills' },
        winners: { on: true, t: 9, cast, awards: Array.from({ length: 12 }, () => ({ title: 'kills', color: '#e5484d', name: 'WWWWWWWWWWWWWWWW', n: 12345 })),
          plate: i => [[0.5, 0.688], [0.339, 0.7], [0.661, 0.71]][i] } });
      const hud = (T.hud = { icons: {}, overlay: { view: { u: 1 } }, last: {},
        txt(id, v, html) { if (this.last[id] !== v) { this.last[id] = v; $(id)[html ? 'innerHTML' : 'textContent'] = v; } }, cls: (id, c, on) => $(id).classList.toggle(c, on) });
      const fit = () => { const u = Math.min(1.7, Math.max(0.55, Math.min(innerHeight / 900, innerWidth / 1500))); hud.overlay.view.u = u; document.documentElement.style.setProperty('--u', u + 'px'); };
      addEventListener('resize', fit); fit();
      const progress = (T.progress = { id: null, known: true, prestige: 0, xp: 0, get level() { return levelOf(this.xp); } }); G.progress = progress;
      const menu = (T.menu = { screen: null, sound, progress, hud, set: { color: '#e5484d' }, go: s => T.went.push(s), loadout: { open: i => T.went.push(i), inspect: id => T.went.push(id) } });
      T.finish = new Finish({ game: G, hud, input: { hint: () => '<kbd>Tab</kbd>', voteHint: i => '<kbd>' + (i + 1) + '</kbd>' } });
      T.rise = new Rise(menu);
      /** a match of so many points by source that began with so much XP */
      T.match = (xp, from, more, prestige = 0) => {
        const r = { pts: Object.values(from).reduce((a, b) => a + b, 0), done: true, won: true, humans: true, ...more };
        G.me.from = from; T.finish.presented = null; heard.length = 0; T.finish.gained = { before: { xp, prestige }, after: { xp: xp + xpOf({ ...r, win: r.won }), prestige }, r }; T.finish.draw(true, false, { sub: 'You win' });
      };
      T.step = (sec, d = 1 / 60) => { for (let t = 0; t < sec - 1e-6; t += d) { G.time += d; T.finish.draw(true, false, { sub: 'You win' }); } };
      T.wait = (sec, d = 1 / 60) => { for (let t = 0; t < sec - 1e-6; t += d) T.rise.frame(d); };
      Promise.all(['500 20px', '700 20px', '900 20px'].map(f => document.fonts.load(f + ' Anybody'))).then(async () => { hud.icons ||= {}; const work = silhouettes(new THREE.WebGLRenderer(), Object.keys(MODELS), hud.icons); let q; while (!(q = work.next()).done); await q.value; window.READY = 1; });`,
    resolveDir: ROOT
  },
  bundle: true,
  write: false,
  format: 'iife',
  define: { DEV: 'true', SITE: '""', REPO: '""', RELEASE: '""', BUILD: '""' },
  plugins: [
    {
      name: 'pictures', // the maps have empty ones here
      setup(b) {
        b.onResolve({ filter: /^map-pictures$/ }, () => ({ path: 'map-pictures', namespace: 'none' }));
        b.onLoad({ filter: /./, namespace: 'none' }, () => ({
          contents: `module.exports = Object.fromEntries(require('./src/maps/index.js').MAPS.map(m => [m.id, '']))`,
          resolveDir: ROOT
        }));
      }
    }
  ]
});
const face = fs.readFileSync(ROOT + '/node_modules/@fontsource-variable/anybody/files/anybody-latin-standard-normal.woff2').toString('base64'),
  html = fs
    .readFileSync(ROOT + '/src/index.html', 'utf8')
    .replace(
      '/*CSS*/',
      () =>
        fs.readFileSync(ROOT + '/src/style.css', 'utf8') +
        '#loadS, #title { display: none !important } body { background: linear-gradient(#8792a5, #b79f86 60%, #59636e) }'
    )
    .replace(
      '/*FONT*/',
      `@font-face{font-family:Anybody;font-weight:100 900;font-stretch:50% 150%;ascent-override:85.5%;descent-override:18%;line-gap-override:0%;src:url(data:font/woff2;base64,${face}) format("woff2")}`
    )
    .replace('/*JS*/', () => outputFiles[0].text.replace(/<\/script/g, '<\\/script'));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }),
  errors = [],
  p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on('pageerror', e => errors.push(e.stack));
await p.route('http://rise.test/', r => r.fulfill({ body: html, contentType: 'text/html' }));
await p.goto('http://rise.test/');
await p.waitForFunction('window.READY', null, { timeout: 60000 }).catch(e => (console.log(errors[0]), Promise.reject(e)));
const get = (f, a) => p.evaluate(f, a),
  settled = () => get(() => document.getAnimations().forEach(a => a.effect.getComputedTiming().iterations !== Infinity && a.finish())),
  text = id => get(i => document.getElementById(i).innerText.replace(/\s+/g, ' ').trim(), id);
/** pictures of a movement at these seconds, side by side on one sheet; step: how the page moves on, clip: the part of the page */
const strip = async (name, times, step, clip, cols = 3) => {
  if (!PICS) return;
  const shots = [];
  let t = 0;
  for (const at of times) {
    await get(new Function('d', `T.${step}(d)`), at - t);
    t = at;
    await settled();
    shots.push((await p.screenshot({ clip, type: 'jpeg', quality: 90 })).toString('base64'));
  }
  const q = await b.newPage({ viewport: { width: cols * 620 + 8, height: 400 } });
  await q.setContent(
    `<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;font:14px sans-serif;color:#fff">${shots.map((s, i) => `<div>${times[i]} s<img style="width:100%;display:block" src="data:image/jpeg;base64,${s}"></div>`).join('')}`
  );
  await q.screenshot({ path: `/tmp/rise_${name}.jpg`, fullPage: true, type: 'jpeg', quality: 88 });
  await q.close();
};
const BAR = { x: 330, y: 590, width: 780, height: 310 };

// ---------- the bar
const FROM = { kill: 1400, medal: 450, assist: 120, capture: 300 };
await get(f => T.match(T.startOf(12) + 200, f, {}), FROM);
await strip('bar', [0.1, 0.3, 0.8, 1.4, 2, 3.6], 'step', BAR);
await get(() => T.step(6));
const bar = await get(() => {
  const { before, after, r } = T.finish.gained,
    all = after.xp - before.xp;
  return { all, x: document.getElementById('gainX').textContent, sum: T.partsOf(r, T.game.me.from, all) };
});
ok(
  bar.x === `+${bar.all.toLocaleString('en-GB')} XP` && bar.sum.reduce((s, [, n]) => s + n, 0) === bar.all && bar.sum[0][1] === FROM.kill,
  `counts up to all of it: ${bar.sum.map(L => L.join(' ')).join(', ')}`
);
ok(/XP to level 1\d/.test(await text('gain')), 'and says how far the next level is');
await get(f => T.match(T.startOf(20), f, { humans: false, won: false }), FROM);
await get(() => T.step(6));
ok(/Half the XP/.test(await text('gain')) && !/Win/.test(await text('gainS')), 'half without another player, and said so: ' + (await text('gainX')));
ok(
  await get(() => T.partsOf({ pts: 101, done: true, won: true, humans: false }, { kill: 33, medal: 7 }, 301).reduce((s, [, n]) => s + n, 0) === 301),
  'halves that do not come out even are not lost'
);
ok(await get(() => !T.heard.includes('captured')), 'no level-up where there is none');
const calm = await get(() => {
  let n = 0;
  const o = new MutationObserver(L => (n += L.length));
  o.observe(document.getElementById('gain'), { subtree: true, childList: true, attributes: true, characterData: true });
  T.step(1);
  n += o.takeRecords().length;
  o.disconnect();
  return n;
});
ok(calm === 0, 'nothing is touched once it stands');
await get(() => ((T.finish.gained = null), (T.finish.presented = null), T.step(0.1)));
ok(await get(() => document.getElementById('gain').hidden), 'a match that gives nothing shows nothing');

// ---------- level-ups
const seen = () => get(() => JSON.parse(localStorage.getItem('impact-seen')));
await get(() => localStorage.setItem('impact-seen', JSON.stringify({ id: null, prestige: 0, level: 2 })));
await get(f => T.match(T.startOf(3) - 900, f, {}), FROM);
await get(() => T.step(1));
ok((await seen()).level === 2, 'a level-up nobody has seen yet is still waiting');
await get(() => T.step(6));
ok(
  (await text('gainO')).includes('MP5') && (await seen()).level === (await get(() => T.finish.gain.to)),
  'a level-up shows what has opened: ' + (await text('gainO'))
);
const short = await get(() => {
  const bad = [];
  for (let a = 1; a < 50; a++)
    for (const b of [a + 1, a + 2, a + 4, a + 9].filter(b => b <= 50)) {
      T.match(T.startOf(a), { kill: 2 * (T.startOf(b) - T.startOf(a)) + 1000 }, { humans: false, done: false });
      for (const e of document.querySelectorAll('#gainO b')) if (e.scrollWidth > e.clientWidth) bad.push(a + '-' + b + ' ' + e.textContent);
    }
  return bad;
});
ok(!short.length, 'the names of what has opened can be read: ' + (short.join() || 'every level'));
await get(f => (T.match(T.startOf(3) - 900, f, {}), T.step(7)), FROM);
ok((await get(() => T.heard.filter(n => n === 'captured').length)) === 1, 'several levels are one blow with one sound');
await get(f => T.match(T.startOf(8) - 700, { kill: 900 }, {}), FROM);
await strip('level', [1, 1.8, 1.95, 2, 2.04, 2.08, 2.16, 2.3, 4.6], 'step', BAR);
await get(f => T.match(0, f, {}, 3), { ...FROM, kill: 4200 });
await strip('levels', [1, 2, 2.6, 2.86, 3, 3.3, 5.6], 'step', BAR);
await get(f => T.match(T.startOf(50) - 900, f, {}), FROM);
await strip('top', [2.2, 2.7, 3, 3.05, 3.12, 3.2, 3.4, 3.8, 5.8], 'step', BAR);
await get(f => T.match(T.startOf(8) - 700, f, {}), FROM);
await get(() => T.step(0.5));
await p.keyboard.press('KeyG');
await get(() => T.step(0.2));
ok(await get(() => T.heard.includes('captured')), 'a key goes straight to the level-up');
await p.keyboard.press('KeyG');
await get(() => T.step(0.1));
ok(await get(() => T.finish.gain.done), 'and one more to the end');

// ---------- the card for one that was missed
await get(
  () => (
    (document.getElementById('finish').hidden = true),
    document.body.classList.add('m'),
    (document.getElementById('menu').querySelector('#cols').innerHTML = '')
  )
);
const page = level =>
  get(
    ([level, f]) => {
      T.rise.close();
      T.menu.screen = 'home';
      T.progress.xp = T.startOf(level);
      T.rise.calm = 0;
    },
    [level]
  );
await get(() => localStorage.removeItem('impact-seen'));
await page(30);
await get(() => T.wait(3));
ok((await seen()).level === 30 && (await get(() => document.getElementById('rise').hidden)), 'whoever comes for the first time has missed nothing');
await get(() => localStorage.setItem('impact-seen', JSON.stringify({ id: null, prestige: 0, level: 6 })));
await page(8);
await get(() => T.wait(0.95));
await strip('card', [0.1, 0.3, 0.42, 0.5, 0.6, 0.8, 1.2, 3], 'wait', { x: 980, y: 420, width: 460, height: 480 }, 4);
await get(() => T.wait(3));
ok(/Level 8/.test(await text('rise')) && (await seen()).level === 8, 'a missed level-up comes in the menu: ' + (await text('rise')));
await p.click('#rise button');
ok(
  (await get(() => T.went.join())) === 'loadout,4,butcher' || (await get(() => T.went.join())) === 'loadout,0,ak',
  'and leads to what has opened: ' + (await get(() => T.went.join()))
);
await get(() => T.wait(3));
ok(await get(() => document.getElementById('rise').hidden), 'once');

// ---------- prestige
const rise = n =>
  get(n => T.menu.risen({ xp: T.startOf(50), prestige: n, weapons: {}, medals: {} }, { xp: 0, prestige: n + 1, weapons: {}, medals: {} }), n);
const ALL = [0.2, 0.7, 1.6, 1.92, 2, 2.2, 2.6, 2.9, 3.05, 3.12, 3.2, 3.35, 3.6, 4.1, 5.6],
  FULL = { x: 0, y: 0, width: 1440, height: 900 };
await rise(0);
await strip('prestige1', ALL, 'wait', FULL);
await get(() => T.rise.close());
await rise(4);
await strip('prestige5', ALL, 'wait', FULL);
await get(() => T.wait(8));
ok(await get(() => T.rise.covers), 'prestige has the screen for itself');
await p.keyboard.press('Escape');
await get(() => T.wait(0.6));
ok(await get(() => document.getElementById('rise').hidden && T.rise.mode === ''), 'until a key closes it');
await rise(9);
await get(() => T.wait(0.5));
for (let i = 0; i < 3; i++) await p.keyboard.press('KeyG');
await get(() => T.wait(0.6));
ok(await get(() => document.getElementById('rise').hidden), 'keys go through it quickly');

// ---------- every size
for (const s of SIZES) {
  const [width, height] = s.split('x').map(Number),
    all = [],
    check = async name => {
      await settled();
      all.push(...(await p.evaluate(look)).filter(t => !t.includes('note:') && /gain|rise/i.test(t)).map(t => `${name}: ${t}`));
      if (PICS) await p.screenshot({ path: `/tmp/rise_${s}_${name}.jpg`, type: 'jpeg', quality: 80 });
    };
  await p.setViewportSize({ width, height });
  await get(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); // the page has heard of it
  await get(() => (T.rise.close(), (T.menu.screen = null), document.body.classList.remove('m')));
  await get(f => (T.match(T.startOf(30), f, { humans: false }), T.step(9)), { kill: 24000, medal: 9250, assist: 1440, capture: 3300, wreck: 1000 });
  await check('bar');
  await get(f => (T.match(0, f, {}, 10), T.step(9)), { kill: 9400 });
  await check('levels');
  await get(() => ((document.getElementById('finish').hidden = true), document.body.classList.add('m')));
  await get(() => localStorage.setItem('impact-seen', JSON.stringify({ id: null, prestige: 0, level: 1 })));
  await page(9);
  await get(() => T.wait(5));
  await check('card');
  await rise(6);
  await get(() => T.wait(8));
  // the light lies over all of it on purpose, and the page below cannot be seen
  await get(() => ((document.getElementById('menu').style.visibility = 'hidden'), (document.getElementById('riseC').style.display = 'none')));
  await check('prestige');
  await get(() => (document.getElementById('menu').style.visibility = ''));
  ok(!all.length, `${s}: ${all.length ? all.join('\n     ') : 'nothing overlaps or is cut off'}`);
}
ok(!errors.length, errors[0] || 'no errors');
await b.close();
