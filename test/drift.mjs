// node test/drift.mjs [part ...] [minutes=6]   is the balance still as Simon approved it? Bots play full matches in fast motion, all loadouts dealt by chance, and
// every number is held against its range in USUAL. A number fails only if chance alone cannot explain it, so more minutes find smaller changes. Parts: fight, team, infection, bomb; without a name all of them. all: prints everything that was counted.
// A change on purpose moves the range, a change by accident moves the knob back
import os from 'os';
import { open, ok } from './_page.mjs';
const args = process.argv.slice(2),
  ALL = args.includes('all'),
  want = args.filter(a => a !== 'all' && !/^minutes=/.test(a)),
  MIN = +(args.find(a => /^minutes=/.test(a)) || 'minutes=6').slice(8),
  /** every part on more than one map, or the map decides. times: so many times the minutes, because a round gives only one number */
  RUNS = [
    { part: 'fight', mode: 'ffa', bots: 7, map: 'depot' },
    { part: 'fight', mode: 'ffa', bots: 7, map: 'bazaar' },
    { part: 'team', mode: 'tdm', bots: 11, map: 'foundry' },
    { part: 'team', mode: 'tdm', bots: 11, map: 'citadel' },
    { part: 'infection', mode: 'infection', bots: 7, map: 'depot', times: 2 },
    { part: 'infection', mode: 'infection', bots: 7, map: 'skyline', times: 2 },
    { part: 'bomb', mode: 'bomb', bots: 9, map: 'depot' },
    { part: 'bomb', mode: 'bomb', bots: 9, map: 'suburb' }
  ].filter(r => !want.length || want.includes(r.part));

/**
 * Parts (joined by + where one alone has too few), what it is, what is counted and out of what (nothing: the number brings its own), from and to, and where to turn it. `with` is the share
 * of kills among the kills and deaths of whoever has it: 0.5 is as good as everybody else. Measured over half an hour of each map
 */
const USUAL = [
  ['fight team', 'Bloodrush', 'with red', '', 0.44, 0.57, 'BONUS.red, RUSH'],
  ['fight team', 'Overwatch', 'with blue', '', 0.43, 0.56, 'BONUS.blue'],
  ['fight team', 'Bulwark', 'with green', '', 0.45, 0.58, 'BONUS.green, `pace` first'],
  ['fight team', 'three perks of different colours', 'with mix', '', 0.42, 0.55, 'the bonuses'],
  ['fight team', 'Remington 870', 'with r870', '', 0.48, 0.65, 'r870 in WEAPONS'],
  ['fight team', 'Molotov', 'with fire', '', 0.43, 0.57, 'fire in AREAS: dmg, r'],
  ['fight team', 'Sticky Bomb', 'with sticky', '', 0.43, 0.56, 'sticky in BLAST'],
  ['fight+team', 'kills for each Molotov', 'kills by fire', 'thrown fire', 0.04, 0.18, 'fire in AREAS: dmg, r'],
  ['fight+team', 'kills for each Sticky Bomb', 'kills by sticky', 'thrown sticky', 0.06, 0.18, 'sticky in BLAST: fuse, dmg, r, reach'],
  ['fight+team', 'kills for each frag', 'kills by grenade', 'thrown grenade', 0.07, 0.2, 'g in BLAST'],
  ['fight team bomb', 'grenades sent back', 'grenades sent back', '', 0.05, 0.16, 'CATCH, `back` in BLAST, ALERT for bots'],
  ['fight team', 'fights begun with all plates', 'fights begun with all plates', '', 0.52, 0.72, 'PLATES, kill and help in TRAITS'],
  ['fight team', 'plates by hand a minute', 'plates by hand a minute', '', 0.25, 0.6, 'PLATES.time'],
  ['fight team', 'killed by one shot, unhurt', 'killed at once', '', 0, 0.03, 'see `all`'],
  ['infection', 'rounds the survivors win', 'rounds won by the survivors', '', 0.2, 0.55, '`times` of infection in MODES'],
  ['bomb', 'rounds the attack wins', 'rounds won by the attack', '', 0.42, 0.68, 'the times at the top of rules/bomb.js'],
  ['bomb', 'rounds with a bomb planted', 'rounds with a bomb planted', '', 0.45, 0.75, 'PLANT'],
  ['bomb', 'bombs defused', 'bombs defused', '', 0.1, 0.4, 'DEFUSE, BURNS']
];

const play = async (p, run) => {
  const st = await p.evaluate(
    ([min, { part, mode, bots, map }]) => {
      const { game: G, rules, sound } = NG,
        { PERKS, PARTS, BLAST, randomLoadout, colourOf } = rules,
        st = {},
        /** n of N */
        add = (key, n, N = 0) => {
          const s = (st[key] ||= [0, 0]);
          s[0] += n;
          s[1] += N;
        },
        of = c => Object.keys(PERKS).filter(id => PERKS[id].col === c),
        any = L => L[Math.floor(Math.random() * L.length)],
        fight = part === 'fight' || part === 'team';
      window.__raf = false;
      sound.play = () => null; // in fast motion they would pile up
      delete G.on;
      if (G.phase !== 'menu') G.clear();
      G.cfg = { ...G.cfg, mode, anyMode: false, bots, rules: {}, map, rot: 0 };
      G.openLobby({ name: 'S', color: NG.S.color });
      G.start();
      // every colour as often as the others and as a mix; everything else by chance
      const deal = q => {
        const m = randomLoadout(),
          c = any(['red', 'blue', 'green', 'mix']);
        while (c === 'mix' && colourOf(m)) Object.assign(m, randomLoadout());
        if (c !== 'mix') of(c).forEach((id, i) => (m['p' + (i + 1)] = id));
        for (const { key } of PARTS) q[key] = m[key];
      };
      const traces = q => [colourOf(q.kit) || 'mix', ...new Set([q.kit.spe, q.kit.t1, q.kit.t2])],
        most = q => q.traits.health + rules.shieldOf(q),
        full = new Map(), // since when somebody is no longer unhurt
        hurt = new Map();
      let round = 0;
      if (fight) for (const q of G.players.values()) if (q.bot) deal(q);
      const on = G.on.bind(G);
      G.on = e => {
        const a = G.players.get(e.b),
          v = G.players.get(e.v ?? e.t);
        if (e.k === 'kill' && v?.bot && a?.bot && a !== v) {
          // kills of all kills and deaths: 0.5 is as good as the average
          if (fight) for (const key of traces(v)) add(`with ${key}`, 0, 1);
          if (fight) for (const key of traces(a)) add(`with ${key}`, 1, 1);
          add(`kills by ${e.w}`, 1);
          if (e.bk) add('kills by a grenade sent back', 1);
          const once = G.time - (full.get(v.id) ?? -9) < 0.2;
          add('killed at once', +once, 1);
          if (once) add(`at once by ${e.w}`, 1);
        }
        if (e.k === 'dmg' && v?.bot && e.b !== e.t) {
          if (G.time - (hurt.get(v.id) ?? -9) > 4) add('fights begun with all plates', +(G.time - (full.get(v.id) ?? -9) < 0.2), 1);
          hurt.set(v.id, G.time);
        }
        if (e.k === 'proj') {
          if (e.bk) add('grenades sent back', 1);
          else add(`thrown ${BLAST[e.ty].cause}`, 1);
          if (BLAST[e.ty].back && !e.bk) add('grenades sent back', 0, 1);
        }
        if (e.k === 'plate') add('plates by hand a minute', 1);
        if (e.k === 'held' && e.w === 'planted') add('bombs defused', 0, 1);
        if (e.k === 'ms' && e.s?.won && e.s.n !== round) {
          round = e.s.n;
          const [t, how] = e.s.won;
          add('rounds won by the attack', +(t === e.s.atk), 1);
          add('rounds with a bomb planted', +(e.s.i >= 0), 1);
          if (how === 'defused') add('bombs defused', 1);
        }
        if (e.k === 'end') {
          if (mode === 'infection') {
            add('rounds won by the survivors', +(e.win === 0), 1);
            add('seconds to the last survivor', e.win === 0 ? G.mode.time : G.mode.time - G.left, 1);
          }
          round = 0;
        }
        on(e);
        if (e.k === 'kill' && v?.bot && fight) deal(v);
        if (e.k === 'kill' && fight) {
          for (const q of G.players.values()) q.score = q.kills = 0; // the match never ends
          G.teamScore = [0, 0];
        }
      };
      for (let i = 0; i < min * 60 * 30; i++) {
        // I am in nobody's way
        Object.assign(G.me, { alive: false, respawnAt: fight ? 1e9 : 0 });
        if (mode === 'infection' && G.roster.some(q => q.bot && q.team)) G.me.team = 1;
        if (fight) G.left = 300;
        if (G.phase === 'end') G.endAt = G.time - 1;
        for (const q of G.players.values()) if (q.bot && q.alive && q.hp + q.sh >= most(q)) full.set(q.id, G.time);
        G.wait = Math.min(G.wait, 0.05);
        G.update(1 / 30, false);
        if (i % 30 === 0)
          for (const q of G.players.values()) if (q.bot && q.alive && q.kit?.pri !== 'knife') add('plates by hand a minute', 0, 1 / 60);
      }
      return st;
    },
    [MIN * (run.times || 1), run]
  );
  return { ...run, st };
};

// a few pages at a time, one processor stays free
const todo = [...RUNS],
  done = [];
let errors = 0;
await Promise.all(
  Array.from({ length: Math.max(1, Math.min(todo.length, os.cpus().length - 1)) }, async () => {
    const { b, p } = await open({ w: 160, h: 90 }); // takes longer than a run, so each is used again and again
    while (todo.length) done.push(await play(p, todo.shift()));
    errors += p.errors.length;
    await b.close();
  })
);
const sum = {};
for (const { part, st } of done)
  for (const [key, [n, N]] of Object.entries(st)) {
    const s = ((sum[part] ||= {})[key] ||= [0, 0]);
    s[0] += n;
    s[1] += N;
  }
for (const [parts, text, key, per, low, high, knob] of USUAL)
  for (const part of parts.split(' ')) {
    const L = part.split('+').flatMap(x => sum[x] || []),
      count = (k, i) => L.reduce((n, st) => n + (st[k]?.[i] || 0), 0);
    if (!L.length) continue;
    const n = count(key, 0),
      N = per ? count(per, 0) : count(key, 1),
      share = N ? n / N : 0,
      edge = Math.max(0.02, Math.min(high, Math.max(low, share))),
      chance = 3 * Math.sqrt((edge * (1 - edge)) / Math.max(N, 1)); // how far it alone may move the number
    if (N < 10) console.log('  - ', `${part}: ${text}: only ${Math.round(N)} of them, more minutes are needed`);
    else
      ok(
        share > low - chance && share < high + chance,
        `${part}: ${text}: ${share.toFixed(2)} (${low} to ${high}, chance ${chance.toFixed(2)}, from ${Math.round(N)}). Knob: ${knob}`
      );
  }
if (ALL)
  for (const [part, st] of Object.entries(sum)) {
    console.log(`-- ${part}`);
    for (const [k, [n, N]] of Object.entries(st).sort())
      console.log(k.padEnd(34), N ? `${(n / N).toFixed(3)} (${Math.round(n)} of ${Math.round(N)})` : n);
  }
ok(!errors, 'no errors');
