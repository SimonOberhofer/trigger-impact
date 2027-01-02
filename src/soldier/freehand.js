// The free hand of a soldier: grenades, those that are sent back, and plates.
import { V, clamp, rnd } from '../util.js';
import { ABILITIES, BLAST, CAUSE, PLATES, THROWN, THROWS } from '../weapons/data.js';
import { primeOf } from '../weapons/clips.js';
import { chestOf } from '../game/player.js';
import { shieldOf } from '../game/perks.js';
import { PRACTICE } from '../game/range.js';

/** what the hand throws: its place in the kit, and its key. A knife out of a kill goes before the grenade */
const HANDS = [
  ['spare', 'grenade'],
  ['t1', 'grenade'],
  ['t2', 'tactical']
];
/** what comes back by itself in the time of its line in THROWS or ABILITIES */
const CHARGED = ['t1', 't2', 'ab'];
/** seconds for which the key to throw back waits for a grenade in reach, and the hands for being free */
const GRASP = 0.45;
/** seconds for which a plate that is in waits for the host to say so */
const WAIT = 0.6;
/** seconds for which a plate is missing and none goes in, until the HUD shows the key for it */
const REMIND = 8;

export const FreeHand = {
  /** grenades and streaks; the grenades charge only while the match runs */
  abilities(charge, I, act) {
    const { G, me, hands } = this;
    if (G.practice) charge *= PRACTICE.charge;
    for (const k of CHARGED)
      if (this.kit[k])
        this.bag[k] = Math.min(1, this.bag[k] + charge * (k === 'ab' ? 1 / ABILITIES[this.kit[k]].cd : me.traits.toss / THROWS[this.kit[k]].cd));
    // a grenade stays in the hand as long as the key is down, and so it does after the match
    if (this.calling?.u === 'strike') this.point(charge, I);
    else if (hands.waiting && hands.main.c.next && charge && !I[this.hand?.[1]]) hands.play(hands.main.c.next, hands.main.pace);
    if (I.useEdge) this.useT = this.t + GRASP;
    // an ability needs no hand: it works in the middle of a reload, too
    if (I.abilityEdge && this.kit.ab && charge && this.bag.ab >= 1 && !this.rope && this.t > this.stunT && this[this.kit.ab]()) this.bag.ab--;
    if (act) return;
    if (this.useT > this.t && charge && this.throwBack()) return;
    if (charge && me.got[I.cast]) this.castStreak(I.cast);
    else
      for (const hand of HANDS) {
        const [key, action] = hand;
        if (I[action + 'Edge'] && this.kit[key] && this.bag[key] >= 1) {
          this.handsFree();
          this.hand = hand;
          return hands.play(primeOf(key, this.kit[key]));
        }
      }
  },
  handsFree() {
    this.cancelReload();
    this.charge = this.burst = 0;
  },
  /** it leaves the hand: a grenade of the loadout, a throwing knife out of a kill, or what was caught */
  toss(key) {
    const back = this.catch,
      id = back || this.kit[key];
    if (!id) return;
    const T = THROWS[id],
      d = this.dir(),
      v = d
        .clone()
        .multiplyScalar(T.speed)
        .add(V(0, T.lift, 0))
        .addScaledVector(this.mv.vel, 0.5),
      [ahead, below] = (!back && T.from) || THROWN,
      eye = this.eye(),
      way = d
        .clone()
        .multiplyScalar(ahead)
        .setY(d.y * ahead - below),
      far = way.length(),
      wall = this.G.world.col.ray(eye, way.normalize(), far + 0.1), // never out of the other side of a wall, or below the ground
      o = eye.addScaledVector(way, wall ? Math.max(0, wall.dist - 0.1) : far);
    this.G.launch(this.me, T.ty, o, v, !!back);
    if (back) this.putBack();
    else this.bag[key]--;
    if (CAUSE[id]) this.shot();
  },
  /** a grenade of the enemy within reach: asks the host for it; true if there is one */
  throwBack() {
    const q = this.G.catchable(this.me);
    if (!q) return false;
    this.useT = 0;
    this.req({ k: 'grab', o: q.id, n: q.n });
    return true;
  },
  /** the host says it is ours: off with it, where the soldier looks */
  caught(ty) {
    if (!this.me?.alive) return;
    this.handsFree();
    this.calling = null;
    this.catch = BLAST[ty].cause;
    this.hands.kit = { ...this.kit, t1: this.catch };
    this.feel('caught');
    this.hands.play('throw');
  },
  /** the hand is empty again */
  putBack() {
    this.catch = '';
    this.hands.kit = this.kit;
  },
  /** a caught grenade that cannot fly any more falls to the ground */
  dropCaught() {
    if (!this.catch) return;
    this.G.launch(this.me, THROWS[this.catch].ty, chestOf(this.me.s), V(rnd(-1, 1), 1, rnd(-1, 1)), true);
    this.putBack();
  },
  /** recharges the grenades by that share of one; a throwing knife out of a kill is no grenade */
  recharge(n) {
    for (const key of ['t1', 't2']) if (this.kit[key]) this.bag[key] = Math.min(1, this.bag[key] + n * this.me.traits.toss);
  },
  // ---------- plates
  /** a plate that is in, but which the host does not know of yet */
  pending() {
    return this.putT > this.t && this.me.sh <= this.putSh;
  },
  /** how far the next plate is, from 0 to 1 */
  going() {
    const { main: m, busy } = this.hands;
    if (this.pending()) return 1;
    return !/^plate/.test(busy) || this.hands.passed('plate') ? 0 : clamp(m.t / m.ev.find(e => e[1] === 'plate')[0], 0, 1);
  },
  /** one plate after the other goes in as long as the key is down. A shot, a reload or whatever else needs the hands ends that; let go of
      the key, and the one in the hand still goes in */
  plating(I, act) {
    const { hands, me } = this,
      { hand, pace } = me.traits;
    const room = hand && me.sh + (this.pending() ? PLATES.hp : 0) < shieldOf(me) - 0.5;
    if (!room || /^plate/.test(hands.busy)) this.bareT = this.t;
    if (/^plate/.test(hands.busy)) {
      if (I.fire || I.fireEdge || I.reload) this.cancelReload();
      else if (I.plate && room && hands.main.t >= hands.main.c.back * hands.main.dur) hands.play('plate2', pace);
      return;
    }
    if (!I.plate || act || !room || I.fire || this.trig > this.t || this.burst || this.charge) return;
    this.cancelReload();
    if (!hands.busy) hands.play('plate', pace);
  },
  /** has a plate that a hand could put in been missing for a while? */
  bare() {
    return this.t - this.bareT > REMIND;
  },
  /** it has clicked into place */
  plated() {
    this.putSh = this.me.sh;
    this.putT = this.t + WAIT;
    this.feel('plated');
    this.req({ k: 'plate' });
  }
};
