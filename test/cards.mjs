// node test/cards.mjs   the player card: the tables, what is earned when, cards from the network, the longest name on every banner; pictures of all emblems, banners and cards -> /tmp/cards_*.png
import fs from 'fs';
import { chromium } from 'playwright';
import esbuild from 'esbuild';
import { ROOT, ok } from './_page.mjs';
import {
  BANNERS,
  EMBLEMS,
  LOOKS,
  PLAIN,
  TITLES,
  cardOf,
  cleanCard,
  cleanLooks,
  earned,
  earnedBetween,
  howTo,
  progressOf
} from '../src/game/cards.js';
import { OPENS, PRESTIGES, TOP_LEVEL, startOf } from '../src/game/levels.js';
import { MEDALS } from '../src/game/medals.js';
import { WEAPONS } from '../src/weapons/data.js';

// ---------- the tables
const all = Object.values(LOOKS).flatMap(Object.entries),
  by = kind => all.filter(([, e]) => e.by?.[kind]).map(([, e]) => e.by[kind]);
ok(
  by('medal').every(([id, n]) => MEDALS[id] && n > 0) && by('kills').every(([id, n]) => WEAPONS[id] && n > 0),
  'every medal and weapon that is asked for exists'
);
const levels = by('level'),
  taken = [...levels, ...Object.values(OPENS)];
ok(
  new Set(taken).size === taken.length && Array.from({ length: TOP_LEVEL - 1 }, (_, i) => i + 2).every(n => taken.includes(n)),
  'every level brings something, and never two things at once'
);
ok(
  [BANNERS, EMBLEMS].every(T => Array.from({ length: PRESTIGES }, (_, i) => i + 1).every(n => Object.values(T).some(e => e.by?.prestige === n))),
  'every prestige has a banner and an emblem'
);
const names = Object.values(TITLES).map(t => t.name);
ok(new Set(names).size === names.length && names.every(n => n.length <= 21), `${names.length - 1} titles, all different and short`);
ok(
  all.every(([, e]) => !e.by === !howTo(e) && !/undefined|NaN/.test(howTo(e))),
  'each says how one gets it: ' + howTo(TITLES.hunter)
);

// ---------- what is earned
const at = (level, more) => ({ xp: startOf(level), prestige: 0, weapons: {}, medals: {}, ...more });
ok(!earned(BANNERS.lines, at(20)) && earned(BANNERS.lines, at(21)), 'a level gives its banner, the one before does not');
ok(
  earned(BANNERS.steel, at(1, { prestige: 1 })) && !earned(BANNERS.p2, at(1, { prestige: 1 })),
  'a prestige takes nothing away, and gives only its own'
);
ok(!earned(TITLES.hunter, at(50, { medals: { headshot: 99 } })) && earned(TITLES.hunter, at(1, { medals: { headshot: 100 } })), 'medals count');
ok(progressOf(TITLES.faithful, at(1, { weapons: { m4: [120, 30] } })).now === 120, 'kills with a weapon count, and one sees how far it is');
ok(earned(BANNERS.plain, null) && !earned(BANNERS.lines, null) && !earned(BANNERS.p1, {}), 'without any totals there is only the plain card');
ok(
  earnedBetween(at(20), at(23))
    .map(e => e.place + e.id)
    .join() === 'bannerlines,titleregular',
  'what a match has brought, over several levels'
);
ok(!earnedBetween(at(50), at(1, { prestige: 1 })).some(e => LOOKS[e.place][e.id].by.level), 'starting over does not announce the levels again');

// ---------- cards from the network
const plain = JSON.stringify({ b: 'plain', e: 'own', t: 'none', l: 0, p: 0 }),
  bad = [undefined, null, 7, 'x', [], {}, { b: '__proto__', e: 'constructor', t: 'toString' }, { b: {}, e: ['p1'], t: 5, l: '9', p: 3 }, { l: -1, p: 1e9 }, { l: NaN, p: Infinity }, { l: 2.5, b: 'p1' }]; // prettier-ignore
ok(
  bad.every(raw => JSON.stringify(cleanCard(raw)) === plain),
  'whatever comes in, the plain card comes out'
);
const top = { b: 'p10', e: 'p3', t: 'hunter', l: 50, p: 12 };
ok(JSON.stringify(cleanCard({ ...top, more: '<b>' })) === JSON.stringify(top), 'a good card stays as it is, without anything more on it');
ok(
  cleanCard({ ...top, p: 9 }).b === 'plain' && cleanCard({ b: 'lines', l: 20 }).b === 'plain' && cleanCard({ b: 'lines', l: 3, p: 1 }).b === 'lines',
  'what the level and the prestige on it cannot have given is not shown'
);
ok(cleanCard({ l: 9999, p: 1e9 }).l === TOP_LEVEL && cleanCard({ l: 9, p: 1e9 }).p === 999, 'numbers end somewhere');
ok(JSON.stringify(cleanLooks({ banner: 'lines', title: 'x' }, at(5))) === JSON.stringify(PLAIN), 'looks that are not earned are not worn');
ok(cardOf({ banner: 'lines', title: 'hunter' }, 30, 0).b === 'lines', 'looks become a card');

// ---------- in a page
const { outputFiles } = await esbuild.build({
    stdin: {
      contents: `export * from './src/ui/ranks.js'; export * from './src/game/cards.js'; export { emblem as medal } from './src/ui/emblems.js';`,
      resolveDir: ROOT
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'T'
  }),
  face = fs.readFileSync(ROOT + '/node_modules/@fontsource-variable/anybody/files/anybody-latin-standard-normal.woff2').toString('base64'),
  // the same corrections as in build.mjs
  css = `@font-face{font-family:Anybody;font-weight:100 900;font-stretch:50% 150%;ascent-override:85.5%;descent-override:18%;line-gap-override:0%;src:url(data:font/woff2;base64,${face})}
    ${fs.readFileSync(ROOT + '/src/style.css', 'utf8')}
    html,body{height:auto;overflow:visible;background:#24272b} body{padding:16px;--m:1px;--u:1px} .r{display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin-bottom:18px}`;
const browser = await chromium.launch(),
  p = await browser.newPage({ viewport: { width: 1640, height: 900 } }),
  errors = [];
p.on('pageerror', e => errors.push(e.stack));
await p.setContent(`<style>${css}</style><div id="at"></div>`);
await p.evaluate(() => Promise.all([document.fonts.load('900 20px Anybody'), document.fonts.load('700 20px Anybody')]));
await p.addScriptTag({ content: outputFiles[0].text });

const checks = await p.evaluate(() => {
  const box = document.getElementById('at'),
    pixels = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data,
    P = Array.from({ length: 10 }, (_, i) => i + 1);
  // nothing is cut off at the edge
  const cut = P.filter(n =>
    [16, 200].some(px => {
      const d = pixels(T.emblem(n, px));
      for (let i = 0; i < px; i++) for (const [x, y] of [[i, 0], [i, px - 1], [0, i], [px - 1, i]]) if (d[(y * px + x) * 4 + 3] > (px < 40 ? 200 : 60)) return true; // prettier-ignore
    })
  );
  // how much two neighbours differ at 16 px, on the ground they stand on: 0 the same, 1 black against white
  const small = P.map(n => {
      const c = document.createElement('canvas'),
        x = c.getContext('2d');
      c.width = c.height = 16;
      x.fillStyle = '#0b0b0c';
      x.fillRect(0, 0, 16, 16);
      x.drawImage(T.emblem(n, 16), 0, 0);
      return pixels(c);
    }),
    differ = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / (16 * 16 * 3 * 255),
    closest = Math.min(...P.slice(1).map(n => differ(small[n - 2], small[n - 1])));
  const one = T.emblem(3, 64),
    two = T.emblem('p3', 64);
  box.innerHTML = T.cardHtml({ l: 5 }, '<img src=x onerror=boom()>', '"><b>');
  const safe = box.querySelectorAll('img, b').length === 0;
  box.innerHTML = '';
  const both = () => (T.levelBadge({ l: 34, p: 10 }), T.cardHtml({ b: 'p10', l: 50, p: 10 }, 'Simon', '#3e8bff'));
  both();
  const t = performance.now();
  for (let i = 0; i < 200; i++) both();
  return {
    cut,
    closest,
    apart: one !== two && String(pixels(one)) === String(pixels(two)),
    more:
      String(pixels(T.emblem(12, 64))) !== String(pixels(T.emblem(10, 64))) && String(pixels(T.emblem(11, 16))) === String(pixels(T.emblem(10, 16))),
    safe,
    none: T.levelBadge({ l: 0 }) + T.levelBadge(),
    ms: (performance.now() - t) / 200
  };
});
ok(!checks.cut.length, 'no emblem is cut off at its edge ' + checks.cut);
ok(checks.closest > 0.06, `neighbours differ at 16 px, at least by ${checks.closest.toFixed(3)}`);
ok(checks.apart, 'every emblem that is asked for is a canvas of its own');
ok(checks.more, 'after the last prestige the number stands in the last emblem');
ok(checks.safe, 'a name or colour with HTML in it stays text');
ok(!checks.none, 'nobody without a level has a badge');
ok(checks.ms < 0.5, `a badge and a card that are there already take ${checks.ms.toFixed(2)} ms`);

/** every card with the longest name: does it fit, and how well can it be read on what is really behind it */
await p.evaluate(ids => {
  document.getElementById('at').innerHTML =
    '<div class="r">' +
    ids.flatMap(b => ['#f2c230', '#3e8bff'].map(c => T.cardHtml({ b, t: 'furniture', l: 50, p: 10 }, 'W'.repeat(16), c))).join('') +
    '</div>';
}, Object.keys(BANNERS));
const sheet = async name => {
  await p.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
  await p.screenshot({ path: `/tmp/cards_${name}.png`, fullPage: true });
};
await sheet('banners');
const out = await p.evaluate(
  () =>
    [...document.querySelectorAll('.idc')].filter(c => {
      const name = c.querySelector('strong'),
        r = document.createRange();
      r.selectNodeContents(name);
      return r.getBoundingClientRect().right > c.querySelector('em').getBoundingClientRect().left || name.getBoundingClientRect().height < 12;
    }).length
);
ok(!out, 'sixteen wide letters fit beside the level');
// the words away, the shade behind them stays: the brightest spot there decides
await p.addStyleTag({ content: '.idc :is(strong, i) { color: transparent !important; }' });
const shot = (await p.screenshot({ fullPage: true })).toString('base64'),
  contrast = await p.evaluate(async shot => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + shot;
    await img.decode();
    const c = document.createElement('canvas'),
      x = c.getContext('2d'),
      lum = (r, g, b) => [r, g, b].map(v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); // prettier-ignore
    c.width = img.width;
    c.height = img.height;
    x.drawImage(img, 0, 0);
    let worst = 99;
    for (const el of document.querySelectorAll('.idc :is(strong, i)')) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect(),
        d = x.getImageData(r.x + scrollX, r.y + scrollY, r.width, r.height).data,
        text = getComputedStyle(el).fontStyle && (el.tagName === 'I' ? lum(213, 216, 220) : lum(245, 246, 247));
      for (let i = 0; i < d.length; i += 4) worst = Math.min(worst, (text + 0.05) / (lum(d[i], d[i + 1], d[i + 2]) + 0.05));
    }
    return worst;
  }, shot);
ok(contrast > 4.5, `name and title can be read on every banner, contrast at least ${contrast.toFixed(1)}`);

// ---------- pictures
await p.evaluate(() => {
  document.head.lastElementChild.remove();
  const box = document.getElementById('at'),
    P = Array.from({ length: 10 }, (_, i) => i + 1),
    row = (L, style = '') => {
      const d = box.appendChild(document.createElement('div'));
      d.className = 'r';
      d.style = style;
      d.append(...L);
    };
  box.innerHTML = '';
  row([...P, 27].map(n => T.emblem(n, 300)));
  row([...P, 27].map(n => T.emblem(n, 64)));
  row([...['multi2', 'headshot', 'multi4', 'spree', 'untouchable', 'collateral'].map(id => T.medal(id, 64))]);
  row([...P, 27].map(n => T.emblem(n, 32)));
  row(P.map(n => T.emblem(n, 16)));
  row(P.map(n => T.emblem(n, 16)), 'background:#f5f6f7;padding:4px'); // prettier-ignore
  row(P.map(n => Object.assign(T.emblem(n, 16), { style: 'width:128px;image-rendering:pixelated' })));
});
await sheet('emblems');
await p.evaluate(() => {
  const badge = (level, prestige) => T.levelBadge({ l: level, p: prestige }),
    seat = (name, l, q, me = '') =>
      `<div class="seat${me}" style="width:240px"><i class="sw" style="background:#3e8bff"></i><b>${name}</b>${badge(l, q)}</div>`,
    line = (name, l, q, me = '') =>
      `<tr class="${me}" style="--p:40%"><td><div><i class="sw" style="background:#e5484d"></i>${badge(l, q)}<span>${name}</span></div></td><td><b>12</b></td><td>8</td></tr>`,
    card = (o, name, c) => T.cardHtml(o, name, c);
  document.getElementById('at').innerHTML =
    `<div class="r">${seat('Simon', 34, 3)}${seat('Anna', 7, 0)}${seat('Ben', 50, 10, ' me')}${seat('W'.repeat(16), 50, 12)}${seat('Bot', 0, 0)}</div>` +
    `<table style="width:560px;margin-bottom:18px">${line('Simon', 34, 5)}${line('Anna', 7, 0)}${line('Ben', 21, 8, 'me')}${line('W'.repeat(16), 50, 9)}</table>` +
    `<button class="btn" style="margin-bottom:18px">Account ${badge(42, 6)}</button><div class="r">` +
    [
      card(null, 'Bot Viktor', '#a66bff'),
      card({ l: 7 }, 'Anna', '#2fb67c'),
      ...Object.keys(T.BANNERS).map((b, i) => card({ b, e: 'p' + ((i % 10) + 1), t: Object.keys(T.TITLES)[i], l: 50 - i, p: 10 }, 'Simon', ['#e5484d', '#3e8bff', '#f2c230', '#2fb67c'][i % 4])), // prettier-ignore
      card({ b: 'p10', t: 'enough', l: 50, p: 27 }, 'Maximilian', '#f2c230')
    ].join('') +
    '</div>';
});
await sheet('cards');
ok(!errors.length, errors[0] || 'no errors');
await browser.close();
