// node test/same.mjs   a bot can do what a player can, and nothing else: its head only ever presses keys, those keys are pressed as fast as fingers are,
// and the same keys make the body of the player and that of a bot do exactly the same things at the same moments
import fs from 'fs';
import path from 'path';
import { ROOT, ok, open, solo } from './_page.mjs';
import { Keypad } from '../src/botkeys.js';

// ---------- what the head may touch: it reads the match and wants keys, it never writes anything but its own thoughts
const head = ['bots.js', 'botarm.js', 'botkeys.js'].map(f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')).join('\n'),
  acts =
    /\b(?:G|this\.G)\.(?:launch|shoot|sendShot|says|handle|req|emit|castStreak|strike|area|damage|putIn|take|ping|boomFx)\(|\bsetAct\b|\.impulse\(/g,
  writes = /\b(?:body|hands|mv|vel|inv|bag|it)(?:\.\w+)+ (?:[-+*/|&?]{0,2}=(?!=|>)|[-+]{2})/g,
  thoughts = head.slice(head.indexOf('export class Bot {')).replace(/\bthis\.body = new Body\(.*/, '');
ok(!thoughts.match(acts), 'the head of a bot does nothing in the match by itself: ' + (thoughts.match(acts) || 'nothing found'));
const wrote = thoughts.match(writes) || [];
ok(!wrote.length, 'and writes nothing into its body: ' + (wrote.join() || 'nothing found'));

// ---------- fingers
const pad = new Keypad(),
  dt = 1 / 240;
let taps = 0,
  shots = 0;
for (let i = 0; i < 240 * 10; i++) {
  const I = pad.press({ ...pad.want(), jump: true, fire: pad.up('fire') }, dt);
  taps += I.jump;
  shots += I.fireEdge;
}
ok(taps / 10 < 11.5 && shots / 10 < 11.5, `however much it wants to, it presses a key ${taps / 10} times a second and clicks ${shots / 10} times`);

const { b, p } = await open({ w: 480, h: 270, settings: { mode: 'ffa', map: 'depot', bots: 3 } });
await solo(p);
// ---------- the same keys, first for the player and then for a bot
const out = await p.evaluate(() => {
  const { game: G, local: L } = NG,
    A = G.roster.find(q => q.bot),
    H = 1 / 60,
    res = [],
    V = A.s.p.constructor,
    kits = [
      { pri: 'm4', spe: 'r870', t1: 'grenade', t2: 'flash' },
      { pri: 'm16', spe: 'fusion', t1: 'sticky', t2: 'smoke' },
      { pri: 'lever', spe: 'beam', t1: 'fire', t2: 'dagger' },
      { pri: 'python', spe: 'awm', t1: 'dagger', t2: 'flash' },
      { pri: 'fal', spe: 'm79', t1: 'grenade', t2: 'smoke' },
      { pri: 'm249', spe: 'aa12', t1: 'grenade', t2: 'sticky' },
      { pri: 'vector', spe: 'ak', t1: 'fire', t2: 'flash' }
    ];
  Object.assign(L.set, { autoSprint: false, adsToggle: false, crouchToggle: false });
  for (const q of G.roster) if (q !== G.me && q !== A) G.drop(q.id);
  A.brain.update = () => {};
  // chance and whatever comes back from the world would be another for each of them
  const chance = Math.random;
  G.damage = G.boomFx = () => {};
  G.catchable = () => null;
  G.practice; // the match is a real one, not the range
  /** a made-up player, the same one for every seed: keys that go down and up again at any time */
  const typist = seed => {
    let s = seed * 7919 + 1;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647,
      left = {},
      down = {},
      hold = {
        fire: [0.05, 0.9, 0.5],
        ads: [0.3, 1.5, 1],
        sprint: [0.5, 2, 1],
        crouch: [0.1, 1, 2.5],
        plate: [0.3, 3, 4],
        grenade: [0.05, 1.4, 5],
        tactical: [0.05, 1.4, 6],
        use: [0.05, 0.2, 5]
      };
    let way = [0, 0, 0];
    return () => {
      const I = { slot: -1, cast: -1, swap: 0, yaw: (r() - 0.5) * 0.06, pitch: (r() - 0.5) * 0.03 };
      if ((way[2] -= H) < 0) way = [Math.round(r() * 2 - 1), r() < 0.6 ? -1 : Math.round(r() * 2 - 1), 0.3 + r()];
      [I.x, I.z] = way;
      for (const k in hold) {
        const was = !!down[k];
        if ((left[k] = (left[k] ?? r() * 2) - H) < 0) {
          down[k] = !was;
          left[k] = was ? r() * 2 * hold[k][2] : hold[k][0] + r() * (hold[k][1] - hold[k][0]);
        }
        I[k] = !!down[k];
        I[k + 'Edge'] = I[k] && !was;
      }
      for (const [k, every] of [
        ['jump', 1.5],
        ['reload', 3],
        ['inspect', 9],
        ['ping', 6]
      ])
        I[k] = r() < H / every;
      if (r() < H / 2.5) I.slot = Math.floor(r() * 4);
      if (r() < H / 5) I.cast = Math.floor(r() * 3);
      if (r() < H / 6) I.swap = r() < 0.5 ? 1 : -1;
      return I;
    };
  };
  const start = G.me.s.p.clone(),
    clock = G.time;
  /** what q goes through in 40 seconds of it, frame by frame */
  const live = (q, body, seed) => {
    const log = [],
      asked = [],
      type = typist(seed),
      { handle } = G;
    G.projs = [];
    G.strikes = [];
    for (const g of [...G.gadgets.values()]) G.rmGadget(g);
    G.time = clock;
    G.wait = 0;
    body.t = 0;
    q.kit = kits[seed % kits.length];
    q.traits = { ...q.traits, ...G.me.traits };
    Object.assign(q, {
      sh: 0,
      hp: 100,
      got: ['uav', 'crate', 'drive'],
      uavT: 0,
      jamT: 0,
      driveT: 0,
      plateT: -9,
      rushT: 0,
      pings: [],
      role: '',
      s: Object.assign(q.s, { act: 0 })
    });
    if (seed % 3 === 1) q.got = ['ammo', 'strike', 'sentry'];
    if (seed % 3 === 2) q.got = ['jam', 'slam', 'drone'];
    body.shown = null;
    Object.assign(body, { deed: false, kickT: -9, row: 0, sprintLock: 0, ch: null });
    body.spawn(start.clone(), 0.4, q.kit);
    G.handle = function (id, m) {
      if (id === q.id) asked.push([m.k, m.w || m.u || m.ty || m.s || '', body.t.toFixed(4)].join(' '));
      return handle.call(this, id, m);
    };
    const { emit } = G;
    G.emit = function (e, ...of) {
      if (e.k === 'fire' || e.k === 'proj') e.id === q.id && (body === L || asked.push([e.k, e.w || e.ty, body.t.toFixed(4)].join(' ')));
      return emit.call(this, e, ...of);
    };
    Math.random = () => 0.5;
    for (let i = 0; i < 60 * 40; i++) {
      const I = type();
      G.time += H;
      if (body === L) L.act(((L.t += H), H), I);
      else body.update(H, I);
      const { mv, bag, it } = body;
      if (Math.abs(mv.pos.x) > 200 || mv.pos.y < G.world.map.killY + 1) mv.reset(start.clone(), 0.4);
      log.push([i, body.id, it.mag, it.res, bag.t1.toFixed(5), bag.t2.toFixed(5), body.hands.busy, body.ads.toFixed(5), body.hands.sprint.toFixed(5), body.charge.toFixed(4),
        q.sh, body.recT[0].toFixed(6), body.rec[1].toFixed(6), q.s.yaw.toFixed(5), q.s.pitch.toFixed(5), ...mv.pos.toArray().map(x => x.toFixed(4)), q.got.join('/')].join(' ')); // prettier-ignore
    }
    Math.random = chance;
    delete G.handle;
    delete G.emit;
    return { log, asked };
  };
  const look = L.look;
  L.look = (dt, I) => ({ yaw: I.yaw, pitch: I.pitch });
  for (let seed = 0; seed < kits.length; seed++) {
    const me = live(G.me, L, seed),
      bot = live(A, A.brain.body, seed),
      n = me.log.findIndex((l, i) => l !== bot.log[i]),
      a = me.asked.findIndex((l, i) => l !== bot.asked[i]);
    res.push({
      kit: Object.values(kits[seed]).join(),
      n,
      me: me.log[n],
      bot: bot.log[n],
      asked: me.asked.length,
      a: a < 0 && me.asked.length !== bot.asked.length ? 'one of them asked for more' : a < 0 ? '' : me.asked[a] + ' | ' + bot.asked[a],
      kinds: [...new Set(me.asked.map(x => x.split(' ')[0]))].join()
    });
  }
  L.look = look;
  return res;
});
for (const r of out) {
  ok(r.n < 0, `${r.kit}: 40 seconds of keys do the same in both bodies${r.n < 0 ? '' : `, up to frame ${r.n}:\n  ${r.me}\n  ${r.bot}`}`);
  ok(!r.a && r.asked > 20, `and the host hears the same of both, ${r.asked} times (${r.kinds}) ${r.a}`);
}
ok(!p.errors.length, 'no errors');
await b.close();
