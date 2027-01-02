// Whoever fights in a match: a body, two hands, what they carry, and everything that can be done with it. A person and a bot are both
// one of these. Nobody gets anything done but through act(), and all that goes into it are keys and how far the view turns: so whatever
// a person cannot do, a bot cannot do either. Local (local.js) adds what one sees, hears and feels of the own body, Bot (bots.js) a head.
import { V, clamp, damp, dirFrom, rnd } from './util.js';
import { Mover } from './physics.js';
import { HEAVY, QUICK, STREAKS, THROWS, WEAPONS, sightStep } from './weapons/data.js';
import { ABLE } from './weapons/clips.js';
import { roleOf } from './game/roles.js';
import { setAct } from './game/acts.js';
import { idle } from './keys.js';
import { Gunplay } from './soldier/gunplay.js';
import { FreeHand } from './soldier/freehand.js';
import { Calling } from './soldier/calling.js';
import { Ability } from './soldier/ability.js';

/** a new life takes its weapon up in so much of the usual time: it may fire at once and must not look as if it could not */
const START = 0.6;
/** degrees a second by which a stunned hand drifts */
const SWAY = 38;
const D = Math.PI / 180,
  /** as far up and down as anybody can look, and as recoil can take it */
  UPRIGHT = 1.53,
  MOST = 1.55;
/** hangs somewhere: in the air for so many seconds and not moved by so many metres */
const HUNG = { time: 2.5, by: 0.15 };
/** what turns the view: a mouse, a stick, or both numbers as they are */
const LOOK = ['pad', 'lx', 'ly', 'px', 'py', 'yaw', 'pitch'];

/**
 * G, the game, and me, the player whose body it is, come from whoever makes one.
 * hands is a HandClock: how long everything takes that they do.
 *
 * keys, for act():
 * x, z                                        where to walk, seen from the body; yaw, pitch: by how much the view turns
 * sprint, crouch, fire, ads, plate, use       held down; crouchEdge, fireEdge, adsEdge, useEdge: just pressed
 * ability                                     abilityEdge: just pressed
 * grenade, tactical                           the same: up with it as long as it is held, and away with grenadeEdge, tacticalEdge first
 * jump, reload, ping, inspect                 just pressed
 * slot, cast                                  the weapon and the streak whose key was just pressed, -1 for none; swap: one further or back
 */
export class Soldier {
  constructor(world, hands) {
    this.mv = new Mover(world);
    this.hungAt = V();
    this.hands = hands;
    hands.onEvent = e => this.happened(e);
    this.t = 0;
    this.yaw = this.pitch = 0;
    this.rec = [0, 0]; // what recoil adds to where the weapon points: up, left
    this.recT = [0, 0]; // and where that is heading
    this.recHold = 0;
    this.ads = 0; // 1: the sight is up
    this.bloom = 0;
    this.loose = 1;
    this.inv = {}; // { mag, res } of every weapon
    this.slots = [];
    this.kit = {}; // the grenades of this life, by their place in the loadout
    this.stock();
    this.putT = this.putSh = 0; // see pending()
    this.bareT = 0; // see bare()
    this.catch = ''; // a grenade out of the air that is about to fly back
    this.useT = 0;
    this.quickT = 0;
    this.feet = {}; // what the Mover gets, the same one for every frame
    this.calling = null; // { u, at }: the streak whose device is in the hand
  }
  /** what the one whose body it is notices of it; nobody looks out of this one */
  feel() {}
  /** a request to the host, who checks it like any other */
  req(m) {
    this.G.handle(this.me.id, m);
  }
  /** where shots, throws and looks start from */
  eye() {
    const e = this.mv.pos.clone();
    e.y += this.mv.eye * (this.me.s.big || 1);
    return e;
  }
  /** where the weapon points */
  dir() {
    return dirFrom(this.yaw + this.rec[1], clamp(this.pitch + this.rec[0], -MOST, MOST));
  }
  get w() {
    return WEAPONS[this.id];
  }
  get it() {
    return this.inv[this.id];
  }
  /** the hands or the whole body are busy with something that nothing else may interrupt */
  get tied() {
    return ABLE.has(this.hands.busy);
  }
  /** are the hands free to keep firing, even between shots? */
  get canFire() {
    const { busy, sprint } = this.hands;
    return !this.rope && (!busy || (busy === 'draw' && this.t >= this.next) || busy === 'rout') && !sprint;
  }
  get ready() {
    return this.canFire && this.t >= this.next;
  }
  /** few rounds left, more in the pocket and the hands free */
  get low() {
    return this.it.mag <= this.w.mag * 0.25 && this.it.res > 0 && !this.hands.busy;
  }
  /** a headshot kill gives five seconds of faster reloads */
  get quick() {
    return (Math.max(this.quickT, this.driveT) > this.t ? QUICK.pace : 1) * this.me.traits.reload;
  }
  /** all the grenades there is room for; what is not whole is how far the next one is. A knife out of a kill stays with whoever says so */
  stock(spare = 0) {
    this.bag = { t1: 1, t2: 1, ab: 1, spare };
  }
  /** somewhere else in the middle of a life, see rescue() */
  put(p, yaw) {
    this.mv.reset(p, yaw);
    this.yaw = yaw;
    this.pitch = 0;
    this.rope = null;
    this.fell = false;
    this.hungT = 0;
    this.feel('put');
  }
  /** e: what the hands get, `pri`, `spe`, `t1` and `t2`; only the first one in Gun Game */
  spawn(p, yaw, e) {
    this.mv.reset(p, yaw);
    this.yaw = yaw;
    this.pitch = 0;
    this.rec = [0, 0];
    this.recT = [0, 0];
    this.fell = false;
    this.hungT = 0;
    this.leapT = this.superT = this.driveT = 0;
    this.useT = this.putT = 0;
    this.rope = null; // see ability.js
    this.stunT = 0;
    this.bareT = this.t;
    this.stock();
    this.sprintLock = 0;
    this.arm(e);
  }
  /** fresh weapons in both hands, and nothing left of what the old ones were doing */
  arm({ pri, spe, t1, t2 }) {
    this.hands.kit = this.kit = { t1, t2, ab: this.me.kit.ab, ...(this.me.traits.spare && { spare: 'dagger' }) };
    this.calling = null;
    this.catch = '';
    this.ads = 0;
    this.bloom = 0;
    this.loose = 1;
    this.next = this.burst = this.bolts = this.charge = this.trig = 0;
    this.wantR = false;
    this.quickT = 0;
    this.gift = null;
    const all = this.G.practice; // the heavy weapon belongs to it
    this.inv = {};
    for (const id of [pri, spe, all && HEAVY, 'knife']) if (id) this.inv[id] = this.loaded(id);
    this.heat = this.stabT = 0;
    this.slots = [pri, spe === 'knife' ? null : spe || null, spe ? 'knife' : null, all ? HEAVY : null];
    this.id = pri;
    this.hands.set(pri, false, START);
    this.lastId = spe || pri;
  }
  /** a weapon as it comes into the hand. Where nobody can pick up ammunition there is no end of it */
  loaded(id) {
    const { mag, reserve = Infinity } = WEAPONS[id],
      { practice, gunGame } = this.G;
    return { mag, res: practice || gunGame || roleOf(this.me).endless ? Infinity : reserve };
  }
  /** Gun Game: this weapon replaces the one in hand, as soon as the hands are free */
  give(id) {
    this.gift = id;
  }
  unwrap() {
    const id = this.gift;
    this.gift = null;
    this.cancelReload();
    this.inv = { [id]: this.loaded(id) };
    this.slots = [id, null, null, null];
    this.equip(id);
    this.lastId = id;
    this.feel('gift');
  }
  /** the weapons that take ammunition out of a box */
  get fed() {
    return this.slots.slice(0, 2).filter(s => this.inv[s]?.res < Infinity);
  }
  needsAmmo() {
    return this.fed.some(s => this.inv[s].res < WEAPONS[s].reserveMax);
  }
  /** how much of the ammunition it came with a weapon has used up, 0 to 1, for the one that has least left */
  get need() {
    return Math.max(0, ...this.fed.map(s => 1 - this.inv[s].res / WEAPONS[s].reserve));
  }
  /** not a single round left for this weapon */
  out(id) {
    const i = this.inv[id];
    return !i || (i.mag <= 0 && i.res <= 0);
  }
  /** is there room for what lies there? */
  wants(y) {
    if (y === 'brick') return this.needsAmmo();
    if (y === 'tag') return true;
    return !THROWS[y] || !!this.free(y);
  }
  /** the place in the kit where there is room for one more y */
  free(y) {
    return Object.keys(this.kit).find(k => this.kit[k] === y && this.bag[k] < 1);
  }
  pickup(k) {
    this.feel('pickup', k.y);
    if (k.y === 'tag') return;
    if (k.y === 'core') return void this.feel('core');
    if (THROWS[k.y]) {
      const key = this.free(k.y);
      if (key) this.bag[key] = Math.min(1, this.bag[key] + 1);
    } else if (k.y === 'brick') {
      const got = [];
      for (const s of this.fed) {
        const i = this.inv[s],
          { reserveMax, brick } = WEAPONS[s],
          n = Math.min(brick, reserveMax - i.res);
        if (n > 0) got.push([s, n]);
        i.res += Math.max(0, n);
      }
      if (got.length) this.feel('rounds', got); // nothing if this is another life since asking for it, see roles.js
    } else {
      if (this.G.allows(HEAVY)) {
        this.inv[HEAVY] = { mag: WEAPONS[HEAVY].mag, res: WEAPONS[HEAVY].reserve };
        this.slots[3] = HEAVY;
        this.feel('heavy');
      }
      if (k.y === 'crate') {
        for (const s of this.slots.slice(0, 2)) if (s) this.refill(s);
        this.stock(this.bag.spare);
      }
    }
  }
  /** all the ammunition a weapon can take */
  refill(id) {
    const w = WEAPONS[id],
      i = this.inv[id];
    i.mag = w.mag;
    if (i.res !== Infinity) i.res = w.reserveMax ?? w.reserve; // the heavy weapon carries nothing but what is in it
  }
  /** what a kill brings the one who made it; e: the event */
  rewarded(e) {
    const { spare, load } = this.me.traits;
    this.recharge(0.12);
    if (e.w === 'knife' && spare) this.bag.spare = spare;
    if (e.fe && this.w.mode !== 'blade') {
      this.load(load);
      // a reload that has begun goes on as long as there is room
      if (this.it.mag >= this.w.mag && !/^plate/.test(this.hands.busy)) this.cancelReload();
    }
    if (e.c && WEAPONS[e.w] && e.w !== 'knife') this.quickT = this.t + QUICK.dur;
  }
  /** a hit shakes the aim; e: the event. Returns how much */
  flinch(e) {
    const k = clamp(e.d / 60, 0.3, 1.2) * (e.sh > 0 || e.br ? this.me.traits.jolt : 1) * (WEAPONS[e.w]?.hit?.jolt || 1);
    this.recT[0] += rnd(0.5, 1) * D * k;
    this.recT[1] += rnd(-0.7, 0.7) * D * k;
    return k;
  }
  /** whatever has not left the hand yet stays there, and its charge with it */
  die() {
    this.dropCaught();
    this.letGo();
    this.hands.stop();
    this.calling = null;
    this.charge = this.burst = this.bolts = this.superT = 0;
  }
  // ---------- frame
  update(dt, I) {
    this.t += dt;
    this.act(dt, I);
  }
  /** the keys as somebody means them; whoever can choose what a key does has a say here, see Local */
  plain(I) {
    return I;
  }
  /** everything somebody alive does in dt seconds with the keys I */
  act(dt, I) {
    const { G, me, mv, hands } = this;
    // after the match and during the countdown one can still look around
    if (G.wait) I = idle(I, ...LOOK, 'ads', 'adsEdge', 'slot', 'swap');
    else if (G.phase !== 'play') I = idle(I, ...LOOK);
    I = this.plain(I, dt);
    const deed = !!(I.use && !this.catch && G.ask('deed', me) && !G.catchable(me));
    if (deed !== this.deed) this.req({ k: 'use', on: +(this.deed = deed) });
    if (deed) I = { ...idle(I, ...LOOK), crouch: true }; // on one knee, both hands on it
    let act = this.tied;
    const wantAds = I.ads && this.w.mode !== 'blade',
      still = /^plate/.test(hands.busy) && !me.traits.run, // both hands are at the vest
      sprint = I.sprint && !wantAds && !I.fire && this.t > this.sprintLock && !act && !still && !this.charge,
      turned = this.turnBy(I);
    if (this.gift && !act) this.unwrap();
    this.onRope(dt, I);
    this.walk(dt, I, sprint);
    this.abilities(G.phase === 'play' && !G.wait ? dt : 0, I, act);
    act = this.tied; // a streak may have started just now
    this.plating(I, act);
    this.change(I, act);
    const busy = hands.busy;
    if (I.ping && !G.wait) {
      const m = G.meant(me, this.eye(), this.dir());
      if (m) this.req({ k: 'ping', ...m });
    }
    if (I.reload || this.wantR) this.reload();
    if (this.it.mag <= 0 && this.it.res > 0 && this.t > this.next + 0.12 && !I.fireEdge && !busy) this.reload();
    if (I.inspect && !busy && this.ads < 0.1) hands.play('inspect');
    if (busy === 'inspect' && (I.fire || wantAds || sprint)) this.cancelReload();
    this.sights(dt, wantAds && !act && !this.rope && (!busy || busy === 'inspect' || busy === 'draw') && hands.sprint < 0.6 && !mv.sprinting);
    this.shootLogic(dt, I, act, busy);
    this.settle(dt);
    this.show(dt, I, turned);
    mv.show(me.s);
    // others and the film see where the weapon points, not where it would without its recoil
    me.s.yaw += this.rec[1];
    me.s.pitch = clamp(me.s.pitch + this.rec[0], -MOST, MOST);
    me.s.ads = this.ads > 0.5;
    me.s.weapon = this.id;
    if (this.shown !== hands.main) setAct(me.s, (this.shown = hands.main)?.name);
    // the launcher is thrown away once it is empty, in the hand or not
    const tube = this.inv[HEAVY];
    if (tube && tube.mag <= 0 && tube.res <= 0 && !act && (this.id !== HEAVY || this.t > this.next)) {
      if (this.id === HEAVY) this.equip(this.lastId === HEAVY || !this.inv[this.lastId] ? this.slots[0] : this.lastId);
      this.slots[3] = null;
      delete this.inv[HEAVY];
    }
  }
  /** the hands go on with what they do */
  show(dt) {
    this.hands.update(dt, { sprint: this.mv.sprinting || !!this.rope, raise: this.me.traits.raise });
  }
  /** the view turns; returns by how much */
  turnBy({ yaw = 0, pitch = 0 }) {
    // pulling down against the recoil uses it up first
    if (pitch < 0 && this.recT[0] > 0) {
      const c = Math.min(this.recT[0], -pitch);
      this.recT[0] -= c;
      this.rec[0] -= c;
      pitch += c;
    }
    this.mv.yaw = this.yaw += yaw;
    this.mv.pitch = this.pitch = clamp(this.pitch + pitch, -UPRIGHT, UPRIGHT);
    return { yaw, pitch };
  }
  walk(dt, I, sprint) {
    const { G, mv, feet: inp } = this,
      { map } = G.world;
    inp.x = I.x;
    inp.z = I.z;
    inp.jump = I.jump;
    inp.crouch = I.crouch;
    inp.crouchEdge = I.crouchEdge;
    inp.sprint = sprint;
    inp.ads = this.ads > 0.4;
    mv.tempo = G.custom('speed');
    mv.pull = G.custom('pull');
    mv.glide = this.me.traits.glide;
    mv.speedMul = this.w.move * (this.driveT > this.t ? STREAKS.drive.speed : 1) * (roleOf(this.me).speed || 1) * G.haste(this.me, this.id);
    const moved = mv.advance(inp, dt, h => {
      if (this.superT <= 0) return;
      this.superT -= h;
      if (this.superT < 0.3) mv.vel.set(mv.vel.x * 0.98, -30, mv.vel.z * 0.98);
      if (this.superT <= 0) this.landSlam();
    });
    // a key press between two steps waits for the next one
    if (!moved) {
      if (inp.jump) mv.jumpBuf = 0.13;
      if (inp.crouchEdge) mv.wantSlide = true;
    }
    const pad = mv.launch(map.pads);
    if (pad) this.feel('pad', pad);
    for (const e of mv.ev) this.feel(e, mv);
    mv.ev.length = 0;
    this.feel('walk', dt);
    // in the air and yet not going anywhere: it hangs between two things
    this.hungT = mv.grounded || this.rope || G.wait || mv.pos.distanceTo(this.hungAt) > HUNG.by ? 0 : this.hungT + dt;
    if (!this.hungT) this.hungAt.copy(mv.pos);
    if (this.hungT > HUNG.time) {
      this.hungT = 0;
      this.req({ k: 'fall' });
    }
    if (mv.pos.y >= map.killY) return;
    if (!this.fell) this.req({ k: 'fall' });
    this.fell = true;
    mv.vel.set(0, 0, 0);
    mv.pos.y = map.killY + 0.01;
  }
  /** another weapon, by its key or one further */
  change(I, act) {
    const { busy: does } = this.hands,
      free = !act || /^prime/.test(does) || does === 'mark' || !!STREAKS[does]; // what is only in the hand can be put away again
    if (free && I.slot >= 0) this.equip(this.slots[I.slot]);
    else if (free && I.swap) {
      // the knife has its own key; from there the wheel leads back to what was in hand before
      const L = this.slots.filter(s => s && s !== 'knife');
      this.equip(this.id === 'knife' ? this.lastId : L[(L.indexOf(this.id) + (I.swap > 0 ? 1 : -1) + L.length) % L.length]);
    }
  }
  /** raising and lowering the sights */
  sights(dt, up) {
    this.ads = sightStep(this.ads, dt, up, this.id, this.me.traits.ads, this.hands.busy === 'draw' ? this.next - this.t : 0);
    this.feel('sights', up);
  }
  /** after a shot the weapon comes to rest again: its spread, and its recoil, which rises quickly and returns slowly */
  settle(dt) {
    const w = this.w;
    // stunned: the weapon drifts where it wants
    if (this.stunT > this.t) for (let i = 0; i < 2; i++) this.recT[i] += Math.sin(this.t * (5.3 + i * 2.1) + i) * SWAY * D * dt;
    this.bloom = Math.max(0, this.bloom - dt * (w.mode === 'semi' ? 5.5 : 4.2) * (this.t > this.next ? 1.4 : 0.4));
    if (this.t - this.kickT > 0.3) this.loose = 1;
    for (let i = 0; i < 2; i++) {
      this.recT[i] = damp(this.recT[i], 0, this.t < this.recHold ? 0 : w.kickRet, dt);
      this.rec[i] = damp(this.rec[i], this.recT[i], 48, dt);
    }
  }
}
Object.assign(Soldier.prototype, Gunplay, FreeHand, Calling, Ability);
