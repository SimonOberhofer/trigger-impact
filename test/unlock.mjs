// node test/unlock.mjs [pics]   the loadout opens by level: what is played in place of a locked part at every level, who is asked for no level, and what the page, a room and a match make of it; pics: -> /tmp/unlock_*.jpg
import { ok, open, run } from './_page.mjs';
import { PARTS, cleanLoadout, idsOf, played, randomLoadout, readKits, sameLoadout } from '../src/game/loadout.js';
import { OPENS, TOP_LEVEL, isOpen } from '../src/game/levels.js';
import { Custom, PRESETS, cleanRules, summary } from '../src/game/custom.js';
import { colourOf } from '../src/game/perks.js';
import { WEAPONS } from '../src/weapons/data.js';

// ---------- what is played
const levels = Array.from({ length: TOP_LEVEL }, (_, i) => i + 1),
  /** nothing empty, nothing locked, and what was chosen and may be there is there */
  wrong = (m, level) => {
    const was = JSON.stringify(m),
      now = played(m, level),
      bad = PARTS.filter(p => {
        const [own, id] = [m[p.key], now[p.key]];
        return !id || !isOpen(id, level) || (own !== id && isOpen(own, level) && idsOf(p, now).includes(own));
      }).map(p => `${p.key} ${m[p.key]} > ${now[p.key]}`);
    if (JSON.stringify(m) !== was) bad.push('the choice itself has changed');
    if (!sameLoadout(now, cleanLoadout(now))) bad.push('the host makes something else of it');
    return bad.length ? [`level ${level}: ${bad}`] : [];
  };
const kits = readKits({}),
  holes = kits.flatMap(k => levels.flatMap(l => wrong(k, l)));
ok(!holes.length, `the five loadouts at every level: no empty slot, nothing locked, everything that is open stays ${holes.slice(0, 3)}`);
ok(
  ['', 'red', 'blue', 'green', ''].every((c, i) => (colourOf(played(kits[i], 1)) || '') === c),
  'at level 1 there is a loadout for every colour'
);
ok(
  kits.every(k => sameLoadout(played(k, TOP_LEVEL), k)),
  'and at the top all five are themselves'
);
const many = Array.from({ length: 4000 }, () => wrong(randomLoadout(), 1 + Math.floor(Math.random() * TOP_LEVEL))).flat();
ok(!many.length, `so do 4000 by chance ${many.slice(0, 3)}`);

// ---------- where nobody asks
/** a match with these rules, as far as the rules go */
const match = (rules, mode = 'ffa') =>
    Object.assign(Object.create(Custom), { cfg: { mode, rules: cleanRules(rules) }, practice: mode === 'range', gunGame: mode === 'gun' }),
  asks = (G, id) => !G.free(id),
  locked = Object.keys(OPENS);
ok(
  locked.every(id => asks(match({}), id)),
  'a normal match asks for the level of everything'
);
ok(!locked.some(id => asks(match({ open: 1 }), id) || asks(match({}, 'range'), id) || asks(match({}, 'gun'), id)), 'not with everything unlocked, on the range or in Gun Game'); // prettier-ignore
for (const guns of ['random', 'sniper', 'shotgun', 'revolver', 'knife'])
  if (!locked.every(id => asks(match({ guns }), id) === !WEAPONS[id])) ok(false, `${guns}: only weapons ask for no level`);
ok(summary({ open: 1 }) === 'Everything unlocked' && !summary({ open: 1 }, 'gun') && !('open' in cleanRules({ open: 0 })), 'the rule is off by itself, and the summary says it'); // prettier-ignore
ok(!PRESETS.some(([, r]) => 'open' in r), 'no preset touches it');

// ---------- the page
const { b, p } = await open({ level: null, w: 1280, h: 720, settings: { bots: 3, map: 'depot', mode: 'ffa', roomBots: 3, kit: 1 } }),
  js = (f, a) => p.evaluate(f, a),
  pic = async name => {
    if (!process.argv.includes('pics')) return;
    await p.waitForTimeout(900);
    await p.screenshot({ path: `/tmp/unlock_${name}.jpg`, quality: 90, type: 'jpeg' });
  };
/** as if the matches so far had given that level */
const at = level => js(level => ((NG.menu.progress = { level: { level, into: 0, need: 1 } }), NG.menu.loadout.refresh()), level);
if (!process.argv.includes('pics')) await js(() => (NG.R.render = () => {}));
await at(1);
await js(() => NG.menu.go('loadout'));
const sum = await js(() => document.querySelector('#sum [data-slot="0"]').textContent);
ok(/M4A1/.test(sum) && /Level 32, KRISS Vector/.test(sum), 'the overview shows what is played and what it stands in for: ' + sum);
await pic('sum');
await js(() => NG.menu.loadout.open(0));
const text = id => js(id => document.querySelector(`.card:has([data-id=${id}])`).textContent, id),
  chosen = () => js(() => NG.menu.loadout.kit.pri);
ok(/Level 7$|Level 7Inspect/.test(await text('ak')) && /Chosen, level 32/.test(await text('vector')) && /Until level 32/.test(await text('m4')), 'the cards say at which level they open'); // prettier-ignore
await pic('cards');
for (const id of ['ak', 'vector']) await js(id => document.querySelector('.look[data-id=' + id + ']').click(), id);
ok((await chosen()) === 'vector' && (await js(() => NG.menu.loadout.slot)) === 0, 'a click on something locked does nothing');
await js(() => document.querySelector('.insp[data-id=ak]').click());
const near = await js(() => [NG.menu.loadout.near, document.getElementById('vEq').hidden, document.getElementById('shL').textContent]);
ok(near[0] && near[1] && near[2] === 'Opens at level 7', 'it can be looked at up close, without the button to equip it: ' + near[2]);
await pic('near');
await p.keyboard.press('Enter');
ok((await chosen()) === 'vector', 'nor does Enter');
await js(() => NG.menu.loadout.inspect(null));
await js(() => ((NG.menu.loadout.kit.p1 = 'butcher'), NG.menu.loadout.open(5)));
await pic('perks');
await at(8);
ok(/Butcher/.test(await js(() => document.querySelector('.card.on').textContent)), 'a new level opens the page that is on screen');
const wild = await js(() => {
  const L = NG.menu.loadout;
  Object.assign(L.kit, { wild: 'both', spe: 'ak' });
  L.open(1);
  return [L.now.spe, document.querySelector('.card:has([data-id=ak])').textContent];
});
ok(wild[0] === 'r870' && /Chosen, level 15/.test(wild[1]), 'a second primary weapon waits for its wildcard: ' + wild);
await js(() => NG.menu.show('home'));
const stored = await js(() => (NG.menu.save(), JSON.parse(localStorage.getItem('impact')).kits[1].pri));
ok(stored === 'vector', 'the settings keep the choice');

// ---------- a room and a match
await at(1);
await js(() => {
  NG.net.role = 'host';
  NG.S.custom = {};
  document.getElementById('bSolo').click();
  NG.game.emit({ k: 'lobby' });
});
const mine = () => js(() => [NG.game.me.pri, NG.game.me.s3].join());
ok((await mine()) === 'm4,drone', 'the room gets what is open: ' + (await mine()));
await js(() => NG.menu.custom.put({ open: 1 }));
ok((await mine()) === 'vector,drive', 'everything unlocked counts at once: ' + (await mine()));
await js(() => NG.menu.custom.put({ guns: 'sniper' }));
ok((await mine()) === 'vector,drone', 'where the rules choose the weapons only those ask for no level: ' + (await mine()));
await js(() => NG.menu.custom.put({}));
ok((await mine()) === 'm4,drone', 'and back: ' + (await mine()));
await at(50);
ok((await mine()) === 'vector,drive', 'a level opens things between two matches: ' + (await mine()));
await at(1);
await js(() => (NG.menu.custom.put({ open: 1 }), NG.menu.show('lobby'), NG.menu.go('custom')));
ok(await js(() => /Everything unlocked/.test(document.querySelector('#cuL .own').textContent)), 'the rule is a row on the page');
await pic('custom');
await js(() => (NG.menu.custom.put({}), document.getElementById('bQuit').click(), document.getElementById('bRange').click()));
await run(p, 1, '', false);
const range = await js(() => [NG.game.practice, NG.local.slots[0], NG.menu.loadout.shut('ak')]);
ok(range[0] && range[1] === 'vector' && !range[2], 'on the range everything can be tried: ' + range[1]);
await js(() => document.getElementById('bQuit').click());
ok(await js(() => NG.menu.loadout.now.pri === 'm4'), 'and afterwards it is locked again');
ok(!p.errors.length, 'no errors');
await b.close();
