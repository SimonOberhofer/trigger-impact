// node test/botaim.mjs   how bots miss with what flies and bursts, whether they find the way there, and when they look through a sight. All of it has to follow
// from the numbers of a weapon, so made-up weapons are tested as well: a new one needs no rules of its own. Without a browser
import { Bot } from '../src/bots.js';
import { lead } from '../src/botarm.js';
import { NATURES } from '../src/botminds.js';
import { BLAST, THROWS, WEAPONS, swapIn } from '../src/weapons/data.js';
import { Soldier } from '../src/soldier.js';
import { HandClock } from '../src/weapons/handclock.js';
import { traitsOf } from '../src/game/perks.js';
import { V, dirFrom } from '../src/util.js';
let bad = 0;
const ok = (good, text) => (console.log(good ? 'ok  ' : 'FAIL', text), (bad += !good));
const bot = skill => {
  const b = Object.assign(Object.create(Bot.prototype), { nature: NATURES.soldier });
  return Object.assign(b, {
    G: { skillOf: () => skill, custom: key => ({ botuse: 'all' })[key] },
    tgt: { s: { p: V(0, 0, -15), v: V(5, 0, 0), crouch: 0 } },
    body: { tied: false, hands: { busy: '' }, inv: {}, t: 1, next: 0 },
    sight: false,
    sightT: 0
  });
};
BLAST.small = { r: 2, gravity: 0 };
BLAST.big = { r: 8, gravity: 0 };
BLAST.high = { r: 2, gravity: 20 };
/** by how many metres it misses a runner on average, 15 m away */
const miss = (w, skill = 1) => {
  const b = bot(skill);
  let sum = 0;
  for (let i = 0; i < 3000; i++) sum += b.miss(15 / w.speed, V(5, 0, 0), BLAST[w.shot]).length();
  return sum / 3000;
};
const small = miss({ shot: 'small', speed: 40 }),
  slow = miss({ shot: 'small', speed: 15 }),
  big = miss({ shot: 'big', speed: 40 }),
  high = miss({ shot: 'high', speed: 40 });
ok(
  slow > small * 1.5 && high > small && big > small * 1.5,
  `slow, high and big shots miss more: ${[small, slow, high, big].map(x => x.toFixed(1))} m`
);
for (const id in WEAPONS)
  if (WEAPONS[id].mode === 'launch') {
    const m = [0, 1, 2].map(s => miss(WEAPONS[id], s)),
      { r } = BLAST[WEAPONS[id].shot];
    ok(
      m[0] > m[1] && m[1] > m[2] && m[1] > r * 0.4 && m[2] < r,
      `${WEAPONS[id].name}: misses by ${m.map(x => x.toFixed(1))} m on Easy, Normal and Hard, blast ${r} m`
    );
  }
// where it looks for that is the way there: thrown on the run and up to somebody on a roof as well
for (const [name, speed, ty, lift] of [
  ...Object.entries(THROWS).map(([id, t]) => [id, t.speed, t.ty, t.lift]),
  ...Object.entries(WEAPONS)
    .filter(([, w]) => w.shot)
    .map(([id, w]) => [id, w.speed, w.shot, 0])
]) {
  let worst = 0;
  // nobody throws a mine at somebody far away, it is laid on the way of whoever comes
  for (const to of ty === 'mine' ? [V(2, 0, -3), V(0, 0, -3)] : [V(3, 0, -9), V(-12, 4, 3), V(0, -2, 16)])
    for (const legs of [V(), V(4, 0, 2)]) {
      const from = V(0, 1.6, 0),
        drift = legs.clone().add(V(0, lift, 0)),
        { gravity } = BLAST[ty],
        { yaw, pitch } = lead(from, to, speed, gravity, drift),
        v = dirFrom(yaw, pitch).multiplyScalar(speed).add(drift);
      let near = 99;
      for (let t = 0; t < 3; t += 0.002)
        near = Math.min(
          near,
          from
            .clone()
            .addScaledVector(v, t)
            .add(V(0, (-gravity * t * t) / 2, 0))
            .distanceTo(to)
        );
      worst = Math.max(worst, near);
    }
  ok(worst < 0.1, `${name} gets where it is meant to: ${worst.toFixed(2)} m beside it`);
}
// how often it thinks of what flies: whatever it is, also a launcher that does not exist yet, only in some fights and once in each
WEAPONS.newLauncher = { ...WEAPONS.m79, shot: 'big' };
for (const spe of ['newLauncher', 'm79', 'awm']) {
  const b = bot(1);
  Object.assign(b.G, { time: 0 });
  Object.assign(b, { p: { kit: { pri: 'm4', spe }, s: {}, traits: traitsOf({}) }, mindTill: 0 });
  Object.assign(b.body, {
    out: () => false,
    mv: { pos: V(0, 0, spe === 'awm' ? 15 : 0) },
    id: 'm4',
    inv: { m4: { mag: 30, res: 9 }, [spe]: { mag: 1, res: 9 } }
  });
  let up = 0,
    shots = 0;
  for (let i = 0; i < 40000; i++) {
    b.G.time += 0.15;
    b.choose();
    if (b.other) b.body.id = b.other;
    if (b.body.id !== spe) continue;
    up++;
    if (WEAPONS[spe].shot) (shots++, b.spent()); // as after a shot
  }
  if (WEAPONS[spe].shot)
    ok(shots > 20 && shots / (b.G.time / 60) < 5, `${spe}: ${(shots / (b.G.time / 60)).toFixed(1)} shots in a minute of fighting`);
  else ok(up === 40000, `${spe} does not fly, a bot takes it whenever the distance is right`);
}
delete WEAPONS.newLauncher;
ok(
  Object.values(WEAPONS).every(w => w.slot !== 1 || w.botUse?.length === 2),
  'every special weapon says from where bots use it'
);
// somebody steps back and forth, and disappears behind a corner again and again
for (const id in WEAPONS) {
  const b = bot(1);
  b.body.w = WEAPONS[id];
  let flips = 0,
    was = false,
    since = 9,
    shortest = 9;
  for (let i = 0; i < 60 * 30; i++) {
    const t = i / 60,
      T = t % 1.1 < 0.25 ? null : { s: { p: V(0, 0, -9 - 5 * Math.sin(t * 6)), crouch: 0 } };
    b.sightT -= 1 / 60;
    since += 1 / 60;
    const now = b.sights(T, V(0, 1.6, 0));
    if (now !== was) (flips++, (shortest = Math.min(shortest, since)), (since = 0));
    was = now;
  }
  if (shortest < 0.45) ok(false, `${id} goes up and down after ${shortest.toFixed(2)} s`);
}
ok(true, 'sights checked for every weapon');
// another weapon: everybody waits for it as long, and for nobody is the sight up before the weapon is
const early = [];
for (const id in WEAPONS)
  for (const p of [{}, { p1: 'quickdraw', p2: 'snap' }]) {
    const from = id === 'm4' ? 'mp5' : 'm4',
      body = Object.assign(new Soldier(null, new HandClock()), { me: { traits: traitsOf(p) }, id: from, next: 0 });
    body.inv = { [from]: { mag: 1, res: 0 }, [id]: { mag: 1, res: 0 } };
    body.hands.set(from);
    body.equip(id);
    const left = body.next - body.t;
    if (Math.abs(left - swapIn(id, body.me.traits.raise)) > 1e-6 || body.ads) early.push(`${id} after ${left} s`);
    while (body.ads < 1) {
      body.t += 1 / 240;
      body.hands.run(1 / 240);
      body.sights(1 / 240, true);
    }
    if (Math.abs(body.t - body.next) > 0.02) early.push(`sight of ${id} ${(body.next - body.t).toFixed(2)} s before it`);
  }
ok(!early.length, 'everybody changes weapons in the same time, the sight comes up with the weapon ' + early);
process.exit(bad ? 1 : 0);
