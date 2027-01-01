// node test/nametag.mjs [pics]   level and card where one sees the others: seats of the lobby, scoreboard, killcam, Play of the Game, podium; what a guest sends is checked; pics: -> /tmp/tag_*.jpg
import { ok, open } from './_page.mjs';
const PICS = process.argv.includes('pics');
const { b, p } = await open({
  level: null,
  url: process.env.DEV_PAGE,
  w: 1440,
  h: 810,
  settings: { roomBots: 0, mode: 'ffa', map: '', mapVote: false }
});
const js = (f, a) => p.evaluate(f, a),
  pic = async name => PICS && (await p.waitForTimeout(700), await p.screenshot({ path: `/tmp/tag_${name}.jpg`, quality: 88, type: 'jpeg', timeout: 60000 })); // prettier-ignore
await js(() => {
  NG.R.render = () => {};
  NG.net.host = async () => ((NG.net.role = 'host'), (NG.net.sig = { up: true, close() {} }), (NG.net.code = 'K7PQ2M')); // a room without the network
  NG.net.send = (id, m) => ((window.sent ||= []), sent.push(m));
  NG.net.ready = () => {};
});
// ---------- the name: on the page of the account, and whoever is invited without one is asked there
await js(() => {
  const { join } = NG.net;
  NG.net.join = async c => {
    window.joined = c;
    NG.net.join = join;
    throw new Error('notfound');
  };
  NG.S.named = false;
  location.hash = 'K7PQ2M';
});
await p.waitForSelector('#account:not([hidden])');
ok(
  await js(() => document.activeElement.id === 'name' && /invited/.test(document.getElementById('acT').textContent)),
  'who has no name is asked for it'
);
await p.keyboard.type('Simon');
await p.keyboard.press('Enter');
await p.waitForFunction(() => window.joined);
ok(await js(() => joined === 'K7PQ2M' && !document.getElementById('home').hidden && NG.S.name === 'Simon'), 'and Enter leads into the room');
ok(/^Simon/.test(await js(() => document.getElementById('bAcc').textContent)), 'the front page has the name');
await js(() => (history.replaceState(null, '', location.pathname), NG.game.clear(), NG.show('home'), document.getElementById('bHost').click()));
await p.waitForSelector('#lobby:not([hidden])');
await js(() => {
  window.__raf = false; // from here on nothing moves by itself
  const G = NG.game;
  G.welcome(1, { name: 'Anna', color: '#e5484d', card: { b: 'p3', e: 'own', t: 'hunter', l: 34, p: 3 } });
  G.welcome(2, { name: 'Ben', card: { b: '"><img src=x>', e: 'p9', t: 7, l: 9999, p: -1 } });
  G.welcome(3, { name: 'Cleo' });
  G.addPlayer(91, { name: 'Bot Viktor', bot: true });
  G.ui.lobby();
});
const seat = id => js(id => document.querySelector(`#roster [data-p="${id}"]`).textContent.trim(), id);
ok((await seat(0)) === 'Simon1' && (await seat(1)) === 'Anna34', 'the seats show the level');
ok((await seat(3)) === 'Cleo' && (await seat(91)) === 'Bot Viktor', 'nothing beside somebody without one, and beside a bot');
ok(
  await js(() => JSON.stringify(NG.game.players.get(2).card) === JSON.stringify({ b: 'plain', e: 'own', t: 'none', l: 50, p: 0 })),
  'a card that cannot be is put right'
);
ok(await js(() => sent.some(m => m.pl?.some(q => q.card?.l === 34 && q.card.b === 'p3'))), 'who comes in gets the cards of the others');
await pic('lobby');
await js(() => {
  NG.game.handle(1, { k: 'card', card: { b: 'p4', l: 1, p: 4 } });
  NG.game.handle(3, { k: 'card', card: 'x' });
});
ok((await seat(1)) === 'Anna1' && (await seat(3)) === 'Cleo', 'a new card shows at once');
await js(() => {
  const r = { id: 'a', at: Date.now(), mode: 'ffa', map: 'depot', won: true, done: true, humans: true, secs: 400, pts: 9000, k: 1, d: 1, a: 0 };
  NG.progress.add(r);
});
ok(await js(() => NG.game.me.card.l === NG.progress.level.level && NG.game.me.card.l > 1), 'the room sees the own new level');

// ---------- the match
await js(() => {
  NG.game.start();
  NG.game.wait = 0;
});
await js(() => {
  const G = NG.game,
    a = G.players.get(1);
  NG.game.handle(1, { k: 'card', card: { b: 'p4', e: 'own', t: 'hunter', l: 34, p: 4 } });
  document.getElementById('menu').hidden = true;
  NG.show(null);
  NG.hud.died({ w: 'm4', hp: 40, c: 1, ds: 12 }, a);
  NG.hud.replay({ kind: 'cam', name: a.name, color: a.color, card: a.card, weapon: 'm4', medals: [], kills: 1 });
});
ok(/Anna/.test(await js(() => document.querySelector('#deadP .idc').textContent)), 'the killcam shows whose it is');
const boxes = () =>
  js(() => {
    const r = q => document.querySelector(q).getBoundingClientRect(),
      c = r('#deadP .idc'),
      t = ['#deadT', '#deadW'].map(q => {
        const g = document.createRange();
        g.selectNodeContents(document.querySelector(q));
        return g.getBoundingClientRect();
      });
    return c.left >= 0 && c.bottom <= innerHeight && t.every(q => !q.width || q.left > c.right);
  });
for (const [width, height] of [
  [1440, 810],
  [1100, 520],
  [800, 600],
  [2560, 1080]
]) {
  // prettier-ignore
  await p.setViewportSize({ width, height });
  ok(await boxes(), `and stands clear of the words at ${width} x ${height}`);
}
await p.setViewportSize({ width: 1440, height: 810 });
await pic('killcam');
await js(() => {
  const a = NG.game.players.get(1);
  document.getElementById('dead').hidden = true;
  NG.hud.replay({ kind: 'best', hero: true, name: a.name, color: a.color, card: a.card, weapon: 'm4', medals: [{ id: 'multi3', name: 'Triple Kill' }], kills: 3 }); // prettier-ignore
});
ok(/Anna.*34/s.test(await js(() => document.querySelector('#cam section .idc').textContent)), 'the Play of the Game begins with the card');
await pic('best');
await js(() => {
  NG.hud.replay(null);
  document.getElementById('click').hidden = true;
});
await js(() => NG.input.k.add('Tab'));
await js(() => NG.frame(1 / 60));
ok(
  (await js(() => [...document.querySelectorAll('#board tr')].filter(r => r.querySelector('.lvl')).length)) === 3,
  'the scoreboard has the level of everybody who has one'
);
await pic('board');
ok(!p.errors.length, 'no errors');
await b.close();
