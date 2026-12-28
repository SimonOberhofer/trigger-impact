// node test/ammo.mjs [minutes=3] [map,map ...]   ammunition: the rules of the reserve, then bot matches: does it last for a normal life, how often is somebody
// dry, and are there enough boxes to fill it up again?
import { open, ok } from './_page.mjs';
const args = process.argv.slice(2),
  MIN = +(args.find(a => /^minutes=/.test(a)) || 'minutes=3').slice(8),
  only = args.find(a => !/=/.test(a))?.split(','),
  RUNS = [
    { mode: 'ffa', bots: 5, map: 'depot' },
    { mode: 'ffa', bots: 7, map: 'bazaar' },
    { mode: 'tdm', bots: 11, map: 'foundry' },
    { mode: 'tdm', bots: 11, map: 'highvale' },
    { mode: 'zones', bots: 9, map: 'mill' },
    { mode: 'bomb', bots: 9, map: 'suburb' },
    { mode: 'infection', bots: 7, map: 'depot' }
  ].filter(r => !only || only.includes(r.map));
const { b, p } = await open({ w: 320, h: 180, settings: { name: 'S', mode: 'ffa', bots: 1, map: 'depot' } });

// ---------- the rules
const checks = await p.evaluate(() => {
  const { game: G, rules, local: L } = NG,
    { WEAPONS } = rules,
    res = [],
    is = (c, t) => res.push([!!c, t]),
    /** starts a match and gives the own player this loadout */
    begin = (mode, kit) => {
      if (G.phase !== 'menu') G.clear();
      G.cfg = { ...G.cfg, mode, anyMode: false, bots: 1, rules: {}, map: 'depot', rot: 0 };
      G.openLobby({ name: 'S', color: NG.S.color });
      G.start();
      G.wait = 0;
      Object.assign(G.me, kit);
      G.spawn(G.me);
    },
    normal = Object.keys(WEAPONS).filter(id => WEAPONS[id].slot < 2);
  window.__raf = false;
  NG.sound.play = () => null;
  const bad = normal.filter(id => {
    const { reserve, reserveMax, brick } = WEAPONS[id];
    return !(reserve > 0 && brick > 0 && reserveMax >= reserve && [reserve, reserveMax, brick].every(Number.isInteger));
  });
  is(!bad.length, 'every primary and special weapon has a reserve, room for more and rounds in a box ' + bad);
  begin('ffa', { pri: 'm4', spe: 'r870', wild: 'ghost' });
  const { m4, r870 } = L.inv;
  is(m4.res === WEAPONS.m4.reserve && r870.res === WEAPONS.r870.reserve, 'a life starts with the reserve of both weapons');
  m4.mag = 10;
  L.load();
  is(m4.mag === 30 && m4.res === WEAPONS.m4.reserve - 20, 'a reload takes only what is missing out of the reserve');
  Object.assign(m4, { mag: 0, res: 7 });
  L.load();
  is(m4.mag === 7 && m4.res === 0, 'the last magazine is not full');
  L.reload();
  is(!L.hands.busy?.startsWith('reload'), 'and after it there is nothing to reload');
  Object.assign(r870, { res: WEAPONS.r870.reserveMax });
  is(L.wants('brick'), 'a box is wanted as long as one of the two has room');
  L.pickup({ y: 'brick' });
  is(m4.res === WEAPONS.m4.brick && r870.res === WEAPONS.r870.reserveMax, 'it fills the one that has room and never more than fits');
  m4.res = WEAPONS.m4.reserveMax;
  is(!L.wants('brick') && L.need === 0, 'whoever is full leaves it for others');
  // one place of the map, and somebody who stays there
  begin('ffa', { pri: 'm4', spe: 'r870' });
  const spot = NG.world.map.ammo[0],
    lies = () => [...G.picks.values()].some(k => k.slot === 0),
    wait = sec => {
      for (let i = 0; i < sec * 30; i++) {
        G.matchT += 1 / 30;
        G.restock();
      }
    };
  wait(5);
  is(lies(), 'the first boxes come after a few seconds');
  L.inv.m4.res = 0;
  G.me.s.p.copy(spot);
  G.take(G.me, [...G.picks.values()].find(k => k.slot === 0).i);
  is(!lies() && L.inv.m4.res === WEAPONS.m4.brick, 'a box at its place fills the reserve');
  wait(60);
  is(!lies(), 'no further one while whoever took it waits there');
  G.me.s.p.x += 30;
  wait(1);
  is(lies(), 'but as soon as they have gone');
  begin('gun', {});
  is(L.it.res === Infinity, 'Gun Game has no boxes and no end of ammunition');
  begin('juggernaut', { pri: 'm4' });
  G.turn(G.me, 'juggernaut');
  is(L.it.res === Infinity, 'nor has the Juggernaut, who cannot pick any up');
  return res;
});
for (const [c, t] of checks) ok(c, t);

// ---------- the matches
const play = ([min, { mode, bots, map }]) => {
  const { game: G, rules } = NG,
    { WEAPONS, PRIMARY } = rules,
    st = {
      lives: 0,
      dryLives: 0,
      sec: 0,
      dry: 0,
      low: 0,
      near: [],
      lies: 0,
      n: 0,
      over: 0,
      shots: 0,
      kills: 0,
      drops: 0,
      fixed: 0,
      taken: 0,
      late: 0,
      waits: [],
      span: 0
    };
  delete G.on;
  if (G.phase !== 'menu') G.clear();
  G.cfg = { ...G.cfg, mode, anyMode: false, bots, rules: {}, map, rot: 0 };
  G.openLobby({ name: 'S', color: NG.S.color });
  G.start();
  const was = new Set(), // who has been dry in this life
    fired = new Map(), // rounds of the first weapon in this life
    since = new Map(), // since when somebody is low
    on = G.on.bind(G);
  G.on = e => {
    const v = G.players.get(e.v),
      a = G.players.get(e.b),
      k = e.k === 'pk-' && G.picks.get(e.i);
    if (e.k === 'pk' && e.y === 'brick') st.drops++;
    if (k?.y === 'brick') st[e.b < 0 ? 'late' : 'taken']++;
    if (e.k === 'fire' && PRIMARY.includes(e.w)) {
      st.shots++;
      if (e.w === G.players.get(e.id)?.kit.pri) fired.set(e.id, (fired.get(e.id) || 0) + 1);
    }
    if (e.k === 'kill' && v?.bot) {
      st.lives++;
      st.dryLives += +was.delete(v.id);
      since.delete(v.id);
      const w = WEAPONS[v.kit.pri];
      st.over += +((fired.get(v.id) || 0) > w.mag + w.reserve);
      fired.delete(v.id);
      if (a?.bot && PRIMARY.includes(e.w)) st.kills++;
    }
    on(e);
  };
  for (let i = 0; i < min * 60 * 30; i++) {
    Object.assign(G.me, { alive: false, respawnAt: 1e9 });
    if (mode === 'infection' && G.roster.some(q => q.bot && q.team)) G.me.team = 1;
    if (G.phase === 'end') G.endAt = G.time - 1;
    G.wait = Math.min(G.wait, 0.05);
    G.update(1 / 30, false);
    if (i % 15 || G.phase !== 'play' || G.matchT < 5) continue; // the first boxes come after four seconds
    const boxes = [...G.picks.values()].filter(k => k.y === 'brick');
    st.lies += boxes.length;
    st.n++;
    for (const q of G.players.values()) {
      const body = q.brain?.body,
        pri = body?.slots[0];
      if (!q.alive || !body || q.role || !PRIMARY.includes(pri)) continue;
      st.sec += 0.5;
      const out = body.out(pri),
        low = body.inv[pri].res < WEAPONS[pri].reserve / 2;
      st.near.push(Math.min(99, ...boxes.map(k => k.p.distanceTo(q.s.p))));
      if (out) ((st.dry += 0.5), was.add(q.id));
      if (low) {
        st.low += 0.5;
        if (!since.has(q.id)) since.set(q.id, G.time);
      } else if (since.has(q.id)) {
        st.waits.push(G.time - since.get(q.id));
        since.delete(q.id);
      }
    }
  }
  st.map = G.world.map.ammo.length;
  return st;
};
const mid = (L, q = 0.5) => (L.length ? [...L].sort((a, b) => a - b)[Math.floor(L.length * q)] : 0),
  pc = x => (x * 100).toFixed(1) + ' %';
for (const run of RUNS) {
  const s = await p.evaluate(play, [MIN, run]);
  console.log(
    `${run.mode} on ${run.map}, ${run.bots} bots: ${s.lives} lives of ${(s.sec / s.lives).toFixed(0)} s, ${(s.shots / s.kills).toFixed(0)} shots a kill | low ${pc(s.low / s.sec)} of the time, dry ${pc(s.dry / s.sec)}, in ${pc(s.dryLives / s.lives)} of lives; ${pc(s.over / s.lives)} of lives fired more than they began with`
  );
  console.log(
    `     boxes: ${s.map} places, ${(s.lies / s.n).toFixed(1)} lie there at a time, ${s.drops} came, ${s.taken} taken, ${s.late} timed out | the nearest is ${mid(s.near).toFixed(0)} m away (nine of ten: ${mid(s.near, 0.9).toFixed(0)} m), who was low had more again after ${mid(s.waits).toFixed(0)} s`
  );
  ok(s.dry / s.sec < 0.03, 'normal play does not run dry');
  ok(mid(s.near, 0.9) < 25, 'there is a box within reach nearly everywhere');
}
ok(!p.errors.length, 'no errors');
await b.close();
