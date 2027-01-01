// node test/arena.mjs — deterministic checks on combat, scoring and the next match.
import assert from 'node:assert/strict';
import { Soldier } from '../src/soldier.js';
import { WEAPONS } from '../src/weapons/data.js';
import { Combat } from '../src/game/combat.js';
import { Host } from '../src/game/host.js';
import { EVENTS } from '../src/game/events.js';
import { Vote } from '../src/game/vote.js';
import { Perks } from '../src/game/perks.js';
import { Player, MODES, forHeads } from '../src/game/player.js';
import { CIRCLE } from '../src/game/ground.js';
import { HOT } from '../src/game/rules/hotzone.js';
import { V } from '../src/util.js';

let beam = 0; // shots to a kill, the same at every rate
for (const hz of [20, 30, 45, 60, 90, 120, 144, 240]) {
  const w = WEAPONS.beam;
  let hp = 300,
    shots = 0;
  const gun = Object.assign(Object.create(Soldier.prototype), {
    id: 'beam',
    inv: { beam: { mag: w.mag, res: 0 } },
    hands: { passed: () => false, fire() {} },
    feel() {},
    shot() {},
    kick() {},
    burst: 0,
    bolts: 0,
    t: 0,
    charge: 0,
    trig: 0,
    next: 0,
    heat: 0,
    fire() {
      this.onTarget = true;
      shots++;
      hp -= Math.round(w.body * (1 + w.ramp * this.heat));
    }
  });
  for (let i = 0; i < 3 * hz && hp > 0; i++) {
    gun.t += 1 / hz;
    gun.shootLogic(1 / hz, { fire: true, fireEdge: gun.ready }, false, null);
  }
  assert.equal(shots, (beam ||= shots), `Beam at ${hz} Hz`);
}
const f = WEAPONS.fusion;
assert.ok(f.body * (f.pellets - 1) >= 300 && f.body * (f.pellets - 2) < 300);
for (const [mode, table] of Object.entries(MODES))
  for (const field of ['limits', 'times']) {
    if (!table[field] || table.rounds) continue;
    for (let n = 3; n <= 12; n++) assert.ok(forHeads(table[field], n) >= forHeads(table[field], n - 1), mode);
  }
const p = new Player(1, {}),
  q = new Player(2, {}),
  bot = new Player(3, {});
Object.assign(p, { alive: true, hp: 100, sh: 0, team: 0, safe: 10, got: ['slam', 'drive'] });
bot.bot = true;
const game = Object.assign(Object.create(Vote), {
  players: new Map([
    [1, p],
    [2, q],
    [3, bot]
  ]),
  roster: [p, q, bot],
  myId: 1,
  time: 1,
  phase: 'play',
  emit(e) {
    EVENTS[e.k].call(this, e);
  },
  custom: () => false,
  thick: () => 1
});
Host.handle.call(game, 1, { k: 'slap', s: 1 });
assert.equal(p.safe, 0);
EVENTS.sup.call(game, { id: 1, u: 'drive' });
EVENTS.sup.call(game, { id: 1, u: 'slam' });
const hit = () => Perks.worn.call(game, p, 100, 'm4', false).d;
assert.equal(hit(), 40);
game.time += 1.5;
assert.equal(hit(), 65);
game.time += 15;
assert.equal(hit(), 100);
game.custom = () => true;
assert.equal(Perks.worn.call(game, p, 100, 'knife', true).d, 0);
let pellet = 0;
const scan = () => ({ end: V(), hit: { p: q, crit: pellet++ === 0, t: 1, pt: V() } });
const shot = Combat.shoot.call({ scan, custom: () => true }, p, V(), V(0, 0, -1), 'aa12');
assert.equal(shot.hits[0].d, WEAPONS.aa12.crit);
const hill = {
  ms: { t: 30, held: [0, 0] },
  zones: [{ p: V(), floor: new Float32Array(CIRCLE.turns * CIRCLE.rings) }],
  roster: [p],
  teamScore: [0, 0]
};
p.s.p.set(0, 0, 0);
HOT.tick.call(hill, 0.99);
p.team = 1;
HOT.tick.call(hill, 0.02);
assert.deepEqual(hill.teamScore, [0, 0]);
p.team = 0;
HOT.tick.call(hill, 0.01);
assert.deepEqual(hill.teamScore, [1, 0]);
let started = false;
Object.assign(game, {
  phase: 'end',
  endAt: 100,
  goOn() {
    started = true;
  }
});
for (const id of [1, 1, 3]) Host.handle.call(game, id, { k: 'readyNext' });
Host.tickHost.call(game, 0.01);
assert.equal(game.readyCount, 1);
assert.ok(!started);
Host.handle.call(game, 2, { k: 'readyNext' });
Host.tickHost.call(game, 0.01);
assert.ok(started);
console.log('Arena checks passed');
