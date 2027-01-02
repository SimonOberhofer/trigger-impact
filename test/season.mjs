// node test/season.mjs [mode,mode ...] [heads=4,8,12] [minutes=20] [skill=hard] [maps=depot,bazaar] [set=...] [all] [any]   bots play whole matches by the real rules in fast
// motion, and everything that says how the game plays is counted: how long a match lasts and how close it ends, how long a life and a wait for the next
// fight are, what kills, and how every weapon, perk, streak and piece of gear does for whoever has it. Somebody at this machine only watches.
// set: other numbers to try, as in "set=PLATES.time=1;WEAPONS.m4.body=22". all: every part of the loadouts, not only the weapons. any: loadouts at random
// instead of what somebody like that would take.
import os from 'os';
import { open } from './_page.mjs';
const args = process.argv.slice(2),
  opt = (key, std) => (args.find(a => a.startsWith(key + '=')) || `${key}=${std}`).slice(key.length + 1),
  ALL = args.includes('all'),
  named = args.find(a => !a.includes('=') && a !== 'all' && a !== 'any'),
  modes = (named || 'ffa,gun,tdm,zones,hot,tags,bomb,infection,juggernaut').split(','),
  heads = opt('heads', '8').split(',').map(Number),
  MIN = +opt('minutes', 20),
  skill = opt('skill', 'hard'),
  maps = opt('maps', 'depot,bazaar,foundry,citadel').split(','),
  set = opt('set', '');

const play = (p, run) =>
  p.evaluate(
    ([{ mode, n, map }, min, skill, set, natures]) => {
      const { game: G, rules, sound } = NG,
        st = { len: [], lead: [], end: [], parts: {}, guns: {}, cause: {}, calls: {}, sum: {} },
        add = (o, key, i, x = 1) => ((o[key] ||= [0, 0, 0])[i] += x),
        sum = (key, x, N = 1) => (((st.sum[key] ||= [0, 0])[0] += x), (st.sum[key][1] += N));
      if (set && !window.__set) {
        const names = [
          'WEAPONS',
          'PLATES',
          'TRAITS',
          'REGEN',
          'THROWS',
          'BLAST',
          'AREAS',
          'STREAKS',
          'PERKS',
          'BONUS',
          'ABILITIES',
          'GADGETS',
          'GEAR',
          'MODES'
        ].filter(k => rules[k]);
        new Function(...names, set)(...names.map(k => rules[k]));
        window.__set = true;
      }
      window.__raf = false;
      sound.play = () => null; // in fast motion they would pile up
      delete G.on;
      if (G.phase !== 'menu') G.clear();
      G.cfg = { ...G.cfg, mode, anyMode: false, bots: n, rules: { skill }, map, rot: 0 };
      G.openLobby({ name: 'S', color: NG.S.color });
      const hurt = new Map(),
        begun = new Map();
      let at = 0;
      const deal = q => Object.assign(q, rules.kitFor(natures ? q.brain.nature : {}));
      const start = () => {
        G.start();
        G.cfg.heads = n; // whoever only watches is nobody
        let i = 0;
        if (G.mode.team) for (const q of G.players.values()) if (q.bot) q.team = i++ % 2;
        G.left = G.mode.time;
        at = G.matchT;
      };
      const on = G.on.bind(G);
      G.on = e => {
        const a = G.players.get(e.b),
          v = G.players.get(e.v ?? e.t);
        if (e.k === 'dmg' && v?.bot && e.b !== e.t) {
          if (!hurt.has(v.id)) hurt.set(v.id, G.time);
          begun.get(v.id)?.first === undefined && begun.has(v.id) && (begun.get(v.id).first = G.time);
        }
        if (e.k === 'sp') (begun.set(e.id, { t: G.time }), hurt.delete(e.id));
        if (e.k === 'kill' && v?.bot) {
          const b = begun.get(v.id);
          if (b) {
            sum('seconds a life', G.time - b.t);
            if (b.first) sum('seconds to the first hit', b.first - b.t);
          }
          if (hurt.has(v.id)) sum('seconds from the first hit to death', G.time - hurt.get(v.id));
          add(st.cause, e.w, 0);
          if (e.ds && a !== v) add(st.cause, e.w, 1, e.ds);
          sum('headshot kills', e.c && e.w !== 'knife' ? 1 : 0);
          if (a?.bot && a !== v && !v.role && !a.role && !G.gunGame) {
            if (rules.WEAPONS[v.s.weapon]) add(st.guns, v.s.weapon, 1);
            if (rules.WEAPONS[e.w]) add(st.guns, e.w, 0);
            for (const [q, i] of [
              [a, 0],
              [v, 1]
            ])
              for (const id of new Set([...Object.values(q.kit), ...q.str, rules.colourOf(q.kit) || 'mix', '*' + q.brain.nature.id].filter(Boolean)))
                add(st.parts, id, i);
          }
        }
        if (e.k === 'sup') {
          sum('streaks used a match', 1, 0);
          add(st.calls, e.u, 0);
        }
        if (e.k === 'plate') sum('plates by hand a match', 1, 0);
        if (e.k === 'hook' && e.p) sum('ropes a match', 1, 0);
        if (e.k === 'hook' && e.c) sum('climbs a match', 1, 0);
        if (e.k === 'kill' && v?.rope) sum('deaths on a rope or an edge a match', 1, 0);
        if (e.k === 'back') sum('put back on the map a match', 1, 0);
        if (e.k === 'pk-' && e.b >= 0) sum('boxes a match', 1, 0);
        if (e.k === 'ms' && e.s?.won && st.round !== e.s.n + ':' + st.len.length) {
          st.round = e.s.n + ':' + st.len.length;
          if (e.s.atk !== undefined) sum('rounds the attack wins', +(e.s.won[0] === e.s.atk));
          add(st.cause, 'round ' + e.s.won[1], 0);
        }
        if (e.k === 'end') {
          st.len.push(+((G.matchT - at) / 60).toFixed(2));
          const s = (G.teamWin ? [...G.teamScore] : G.roster.filter(q => q.bot).map(q => q.score)).sort((x, y) => y - x);
          st.lead.push(s[0] ? +(1 - s[1] / s[0]).toFixed(2) : 0);
          st.end.push(G.left <= 0 ? 'time' : 'score');
          if (mode === 'infection') sum('rounds the survivors win', +(e.win === 0));
          sum(
            'kills a match',
            G.roster.reduce((k, q) => k + q.k, 0)
          );
          for (const q of G.roster) if (q.bot) sum('points a player a match', q.pts);
          for (const k of Object.keys(st.sum).filter(k => / a match$/.test(k) && !/^(kills|points)/.test(k))) sum(k, 0, 1);
        }
        on(e);
        if (e.k === 'kill' && v?.bot) deal(v); // another loadout for every life, or a few good players would decide about the weapons
      };
      start();
      for (let i = 0; i < min * 60 * 30; i++) {
        Object.assign(G.me, { alive: false, respawnAt: 0, readyAt: 0 }); // in nobody's way
        if (G.mode.sides && mode === 'infection' && G.roster.some(q => q.bot && q.team)) G.me.team = 1;
        if (G.phase === 'end') {
          G.replay.reset();
          start();
        }
        G.wait = Math.min(G.wait, 0.05);
        G.update(1 / 30, false);
      }
      return st;
    },
    [run, MIN, skill, set, !args.includes('any')]
  );

const todo = modes.flatMap(mode => heads.flatMap(n => maps.map(map => ({ mode, n, map })))),
  done = [];
let errors = 0;
await Promise.all(
  Array.from({ length: Math.max(1, Math.min(todo.length, os.cpus().length - 1)) }, async () => {
    const { b, p } = await open({ w: 160, h: 90 });
    while (todo.length) {
      const run = todo.shift();
      done.push({ ...run, st: await play(p, run) });
    }
    errors += p.errors.length;
    await b.close();
  })
);
const mean = L => (L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0),
  join = (runs, key) => {
    const o = {};
    for (const { st } of runs) for (const [k, L] of Object.entries(st[key])) o[k] = L.map((x, i) => x + (o[k]?.[i] || 0));
    return o;
  };
for (const mode of modes)
  for (const n of heads) {
    const runs = done.filter(r => r.mode === mode && r.n === n),
      len = runs.flatMap(r => r.st.len).sort((a, b) => a - b),
      end = runs.flatMap(r => r.st.end);
    console.log(
      `\n${mode} with ${n}: ${len.length} matches, ${mean(len).toFixed(1)} min (${len[0]} to ${len.at(-1)}), ${end.filter(x => x === 'time').length} by time, the second ${Math.round(mean(runs.flatMap(r => r.st.lead)) * 100)} % behind`
    );
    console.log(
      Object.entries(join(runs, 'sum'))
        .map(([k, [x, N]]) => `${k} ${(x / (N || 1)).toFixed(N > 1 && x / N < 1 ? 2 : 1)}`)
        .join(', ')
    );
    const cause = Object.entries(join(runs, 'cause')).sort((a, b) => b[1][0] - a[1][0]),
      all = cause.filter(([k]) => !/^round/.test(k)).reduce((s, [, [k]]) => s + k, 0);
    console.log(
      cause
        .map(([k, [x, d]]) => (/^round/.test(k) ? `${k} ${x}` : `${k} ${((100 * x) / all).toFixed(1)}%${d ? `@${Math.round(d / x)}m` : ''}`))
        .join(' ')
    );
    // what one call brings: how many of the kills in the row above are its own
    const calls = Object.entries(join(runs, 'calls')).sort((a, b) => b[1][0] - a[1][0]);
    if (calls.length)
      console.log(
        'calls: ' +
          calls.map(([k, [n]]) => `${k} ${n}${join(runs, 'cause')[k] ? ` (${(join(runs, 'cause')[k][0] / n).toFixed(1)} kills each)` : ''}`).join(' ')
      );
  }
const table = key =>
  Object.entries(join(done, key))
    .filter(([, [k, d]]) => k + d > 30)
    .map(([id, [k, d]]) => [id, k / Math.max(1, d), k, (k / Math.max(1, d)) * Math.sqrt(1 / Math.max(1, k) + 1 / Math.max(1, d))])
    .sort((a, b) => b[1] - a[1])
    .map(([id, r, k, e]) => `${id.padEnd(9)}${r.toFixed(2)} ±${e.toFixed(2)} (${k})`);
const columns = (L, n = 4) => {
  const rows = Math.ceil(L.length / n);
  for (let i = 0; i < rows; i++)
    console.log(
      L.filter((_, j) => j % rows === i)
        .map(s => s.padEnd(30))
        .join('')
    );
};
console.log('\nkills for each death with it in the hand');
columns(table('guns'));
if (ALL) (console.log('\nkills for each death of whoever has it in the loadout'), columns(table('parts')));
process.exit(errors ? 1 : 0);
