// The head of a bot: where it goes, whom it sees and what it wants to do about it. It has the same body as everybody else (soldier.js)
// and works it through keys alone (botkeys.js); nothing in here may touch the match in any other way.
import { V, clamp, rnd, pick, angDiff, damp, dirFrom } from './util.js';
import { WEAPONS, HEAVY, BLAST, LIFE, PLATES, PRIMARY, THROWS } from './weapons/data.js';
import { headOf, chestOf } from './game/player.js';
import { aimsAt, lacks, tagged } from './game/perks.js';
import { spotIn } from './game/zones.js';
import { clipOf, clipTime } from './weapons/clips.js';
import { HandClock } from './weapons/handclock.js';
import { Soldier } from './soldier.js';
import { Keypad } from './botkeys.js';
import { BotArm, lead } from './botarm.js';
import { graded, natureFor, skillAt } from './botminds.js';
const NAMES = [
  'Tom',
  'Jack',
  'Max',
  'Sam',
  'Leo',
  'Ben',
  'Alex',
  'Kate',
  'Nick',
  'Emma',
  'Luke',
  'Mia',
  'Ryan',
  'Zoe',
  'Owen',
  'Finn',
  'Ruby',
  'Cole',
  'Nora',
  'Jake'
];
/** "Bot Tom": a name nobody in the match has yet */
export const botName = used => pick(NAMES.map(n => 'Bot ' + n).filter(n => !used.has(n)));
/** below this much health a bot looks for cover, for so many seconds, `bare`: the same without a plate if it has some to put in. calm: how many
    of them do, by level */
const COVER = { hp: 45, bare: 85, time: 5.5, calm: [0.15, 0.45, 0.7, 0.8] };
/** seconds without an enemy in view until a bot thinks of its plates, by level */
const PLATING = [2, 1.2, 0.7, 0.5];
/** share of its usual wish to aim at the head with a weapon that kills an unhurt enemy there with one shot: nobody likes to die like that all the time */
const SUDDEN = 0.35;
/** a detour around the side: only on ways of so many metres, so far beside the middle of the straight one, and no more than so many times as long */
const FLANK = { from: 14, side: [9, 18], most: 2.1 };
/** places a bot compares before it settles in one, how close it has to be to stay, and seconds for which it looks one way from there */
const POST = { tries: 9, near: 1.3, look: [1.4, 3] };
/** metres by which a bot is wrong about where somebody is whom it cannot see, by what its radar shows (see radarOf) */
const VAGUE = { uav: 0, '': 9, jam: 25 };
const DEG = Math.PI / 180;
/** how long the sight stays up at least once it is up (on top of the time it takes), and stays down once it is down (seconds) */
const SIGHT = { up: 0.7, down: 0.5 };
/** nobody holds the trigger for ever: about so many shots, then the finger comes off for so many seconds, and longer the slower a bot fires (`fire`) */
const PULL = { shots: 8, rest: 0.32 };
/** from how far away a weapon needs its sight: where shots from the hip begin to stray past the middle of a body */
const sightFrom = w => clamp(0.2 / Math.tan(Math.max(0.01, w.spread - w.adsSpread) * DEG), 3, 14);

/** by so many metres the distance has to be wrong for the weapon in hand before a bot changes it: that costs time it may not have */
const STAY = 4;
/** how much an ammunition box is worth to a bot whose reserve is empty, against somebody it could go for, see goal() */
const NEEDY = 20;
/** seconds from the key until a slash arrives */
const CUT = clipTime('knife', 'slash') * clipOf('knife', 'slash').ev.find(e => e[1] === 'cut')[0];
const TIMERS = ['think', 'cd', 'wait', 'strT', 'repath', 'hop', 'crouchT', 'sightT', 'lone'];
const yawTo = (a, b) => Math.atan2(a.x - b.x, a.z - b.z),
  pitchTo = (a, b) => Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));

/** what others hear of the body of a bot, and what its head is told; called with the body as `this` */
const NOTICED = {
  pad(pad) {
    this.G.sound.play('pad', { pos: pad.a, vol: 0.2, quiet: 25 });
  },
  charging(first) {
    if (first) this.hum = this.G.sound.play('charge', { pos: this.eye(), vol: 0.3, quiet: 30 });
  },
  uncharged() {
    this.hum?.stop();
  },
  equip() {
    this.hum?.stop();
  },
  bolts() {
    this.head.fired();
  },
  pickup() {
    this.head.path = null;
  }
};
class Body extends Soldier {
  constructor(G, p, head) {
    super(G.world.col, new HandClock());
    Object.assign(this, { G, me: p, head });
  }
  feel(what, ...of) {
    NOTICED[what]?.apply(this, of);
  }
}

export class Bot {
  /** nature: what it is like, one of NATURES */
  constructor(G, p, nature = natureFor([])) {
    this.G = G;
    this.p = p;
    this.nature = nature;
    this.body = new Body(G, p, this);
    this.keys = new Keypad();
    this.safe = V();
  }
  get mv() {
    return this.body.mv;
  }
  /** e: what the hands get, as for everybody */
  spawn(pos, yaw, e) {
    this.body.spawn(pos, yaw, e);
    Object.assign(this, {
      path: null,
      pi: 0,
      tgt: null,
      seen: 0,
      mem: null,
      think: rnd(0.3),
      repath: 0,
      strafe: 1,
      strT: 0,
      cd: 0.4, // until it pulls the trigger again
      pull: 0, // seconds for which it still holds it
      ex: 0,
      ey: 0,
      gx: 0,
      gy: 0,
      t1: rnd(6, 16), // until it thinks of throwing again
      t2: rnd(3, 12),
      ab: rnd(3, 12),
      wait: rnd(2, 5), // before it thinks of its streaks
      nade: null, // what the free hand is about to throw, see lobs()
      back: null, // what it is about to send back, see returns()
      sling: null, // where its hook is about to go, see ability()
      errand: null, // the streak it is about to call, see calls()
      news: null, // whom it still has to tell its side about
      stuck: 0,
      hop: rnd(3),
      crouchT: 0,
      aimHead: false,
      zone: undefined,
      call: null, // a place a teammate has marked, and until when
      sight: false, // looks through it, see sights()
      sightT: 0,
      lone: 0, // until it thinks of its plates, see plates()
      other: '', // the weapon it wants instead
      calm: Math.random(),
      mind: false, // whether it feels like throwing or launching something, and until when, see keen()
      mindTill: 0,
      off: V(), // how far beside the target the next shot goes that flies
      hide: null, // where to and until when
      post: null, // a good place it stays in for a while, see watch()
      gaze: 0, // which way it looks from there, and until when
      gazeT: 0,
      ducked: null, // the grenade it has already run from
      tried: null, // and the one it has thought about sending back
      last: pos.clone()
    });
    this.safe.copy(pos);
  }
  /** the way to the nearest ammunition once the first weapon is down to its last rounds; null if there is no need or none lies anywhere */
  supplies() {
    const { G, p, body } = this,
      i = body.inv[body.slots[0]];
    if (i.res > 0 || i.mag > WEAPONS[body.slots[0]].mag / 2) return null;
    const far = k => k.p.distanceTo(this.mv.pos);
    return [...G.picks.values()].filter(k => k.y === 'brick' && G.fits(p, k)).sort((a, b) => far(a) - far(b))[0]?.p;
  }
  goal() {
    const G = this.G,
      p = this.p,
      me = this.mv.pos;
    if (this.call && (G.time > this.call.till || this.call.p.distanceTo(me) < 2.5)) this.call = null;
    if (this.call) return this.call.p;
    const at = this.supplies() || G.ask('aim', p, this); // what the mode is about
    if (at) return at;
    const close = !!this.mem && this.mem.p.distanceTo(me) < 12;
    if (G.zones.length && !close) return this.zoneGoal();
    if (this.nature.hold && !close) return this.watch();
    let best = null,
      bs = -1;
    const c = (pos, s) => {
      s /= 8 + pos.distanceTo(me);
      if (s > bs) {
        bs = s;
        best = pos;
      }
    };
    for (const k of G.picks.values())
      c(k.p, !G.fits(p, k) || !this.body.wants(k.y) ? 0 : k.y !== 'brick' ? (THROWS[k.y] ? 20 : 60) : 4 + NEEDY * this.body.need);
    if (G.soon && !p.role) c(V(G.world.map.heavy.x, G.world.map.heavy.y, G.world.map.heavy.z), 40);
    // look where somebody was last seen, but do not wait around once there
    if (this.mem && (G.time - this.mem.t > 7 || this.mem.p.distanceTo(me) < 1.8)) this.mem = null;
    if (this.mem) c(this.mem.p, 40);
    // it has a rough idea of where everybody is, enough to keep a match going
    const radar = VAGUE[G.radarOf(p)],
      about = q => {
        const off = G.unseen(q) ? VAGUE.jam : radar;
        return q.s.p.clone().add(V(rnd(-off, off), 0, rnd(-off, off)));
      };
    for (const q of G.players.values()) if (q.alive && G.enemy(p, q)) c(about(q), G.time - (q.lastKill || -99) < 5 ? 26 : 16);
    return Math.random() < 0.25 || !best ? this.somewhere() : best;
  }
  /** weak in front of somebody stronger, or with a grenade at its feet: finds a place out of reach and stays there for a while */
  seekCover() {
    const { G, p, tgt: T } = this,
      me = this.mv.pos;
    if (
      this.hide &&
      (G.time > this.hide.till || (!this.hide.nade && !this.hide.fire && p.hp > p.traits.health * 0.7 && !(lacks(p) && p.sh < PLATES.hp * 2)))
    )
      this.hide = this.path = null;
    if (this.hide && T?.alive && !this.path?.[this.pi]) {
      // found all the same: now it fights to the end
      this.hide = null;
      this.calm = 2;
    }
    if (this.hot(me) && !this.hide?.fire) this.runTo(n => !this.hot(n), { till: G.time + 1.2, fire: true });
    const calm = this.calm <= graded(COVER.calm, this.level) - this.nature.nerve;
    if (!calm && !p.traits.spot) return;
    const near = q => BLAST[q.ty].fuse && q !== this.ducked && q.p.distanceTo(me) < BLAST[q.ty].r,
      nade = G.projs.find(q => near(q) && (q.id === p.id ? q.fuse >= 0 : G.harms(G.players.get(q.id) || p, p)));
    if (nade) {
      this.ducked = nade;
      this.runTo(n => n.distanceTo(nade.p) > BLAST[nade.ty].r, { till: G.time + 1.5, nade });
    } else if (
      calm &&
      !this.hide &&
      T?.alive &&
      !T.gadget &&
      p.hp < ((lacks(p) && p.sh <= 0 ? COVER.bare : COVER.hp) * p.traits.health) / 100 &&
      T.hp + T.sh > p.hp + p.sh &&
      T.s.p.distanceTo(me) > 5
    ) {
      const eye = headOf(T.s);
      this.runTo(n => !G.world.col.los(eye, n.setY(n.y + 1.2)), { till: G.time + COVER.time });
    }
  }
  /** does the ground at p burn for it? */
  hot(p) {
    const z = this.G.areas.length && this.G.burns(p);
    return !!z && (z.by === this.p.id || this.G.harms(this.G.players.get(z.by) || this.p, this.p));
  }
  /** the nearest of a few places around here that will do */
  runTo(good, hide) {
    const me = this.mv.pos;
    let best = null;
    for (let i = 0; i < 16; i++) {
      const a = rnd(6.283),
        r = rnd(3, 13),
        n = this.G.nav.near(V(me.x + Math.cos(a) * r, me.y, me.z + Math.sin(a) * r)),
        at = n && V(n.x, n.y, n.z);
      if (at && (!best || at.distanceTo(me) < best.distanceTo(me)) && good(at.clone())) best = at;
    }
    if (!best) return;
    this.hide = hide;
    this.route(best);
  }
  /** stays on one zone until it is taken, then heads for the next that needs somebody */
  zoneGoal() {
    const { zones, time, players } = this.G,
      t = this.p.team,
      safe = z => z.o === t && !z.x && Math.abs(z.c) > 0.95;
    if (this.zone === undefined || safe(zones[this.zone]) || time > this.zoneTill) {
      let bs = -1;
      zones.forEach((z, i) => {
        let s = (safe(z) ? (this.nature.hold ? 1.1 : 0.35) : z.o === t ? 1.4 : 1) * rnd(0.7, 1.3); // some like to guard what they have
        for (const q of players.values()) if (q !== this.p && q.team === t && q.alive && q.brain?.zone === i) s *= 0.55;
        s /= 14 + z.p.distanceTo(this.mv.pos);
        if (s > bs) {
          bs = s;
          this.zone = i;
        }
      });
      this.zoneTill = time + rnd(14, 22);
    }
    return spotIn(zones[this.zone], 2);
  }
  update(dt) {
    const { body, keys } = this,
      eye = body.eye(),
      I = keys.want();
    for (const k of [...TIMERS, 't1', 't2', 'ab']) this[k] -= dt;
    if (this.think <= 0) {
      this.think = 0.12 + rnd(0.06);
      this.perceive(eye);
      this.catchIt();
      this.seekCover();
      this.useHand();
      this.choose();
    }
    const T = this.tgt?.alive ? this.tgt : null,
      go = { x: 0, z: 0 }, // where to run, in world directions
      node = this.travel(I, go);
    this.unstick(dt, I, T);
    I.ads = this.sights(T, eye);
    const look = T ? this.fight(dt, T, eye, I, go, node) : this.roam(dt, I),
      // what the free hand is doing decides where to look, and nothing is more urgent than a flash
      aim = this.flare(eye) || this.returns(dt, I, eye) || this.lobs(dt, I, eye) || this.calls(dt, I, eye, T) || this.ability(dt, I, go, T) || look;
    if (this.other && this.other !== body.id) I.slot = body.slots.indexOf(this.other);
    this.plates(I, T);
    if (this.kneels(T)) I.use = true;
    this.stayOnMap(I, go);
    this.steer(dt, I, go, aim);
    body.update(dt, keys.press(I, dt));
  }
  /** the match stands still, before it starts and after it ends: lets go of everything */
  rest(dt) {
    this.nade = this.back = this.errand = null;
    this.body.update(dt, this.keys.press(this.keys.want(), dt));
  }
  /** turns towards where it wants to look, as fast as it is able to, and walks where it wants to go */
  steer(dt, I, go, aim) {
    const { body, sk } = this;
    if (aim) {
      const k = 1 - Math.exp(-sk.turn * dt),
        most = sk.turn * 1.1 * dt,
        [yaw, pitch] = this.astray(aim);
      I.yaw = clamp(yaw * k, -most, most);
      I.pitch = clamp(pitch * k, -most, most);
    }
    const sn = Math.sin(body.yaw + I.yaw),
      cs = Math.cos(body.yaw + I.yaw);
    I.x = go.x * cs - go.z * sn;
    I.z = go.x * sn + go.z * cs;
    I.sprint &&= I.z <= -0.5;
  }
  /** how far the weapon still points away from there, in radians */
  astray({ yaw, pitch }) {
    const { body } = this;
    return [angDiff(body.yaw + body.rec[1], yaw), pitch - body.pitch - body.rec[0]];
  }
  /** the same as one angle in degrees */
  apart(aim) {
    return Math.hypot(...this.astray(aim)) / DEG;
  }
  /** how good it is right now, on the scale of LEVELS */
  get level() {
    return this.G.skillOf(this.p);
  }
  get sk() {
    return skillAt(this.level);
  }
  /** picks the enemy to deal with, or remembers where one was */
  perceive(eye) {
    const G = this.G,
      p = this.p,
      me = this.mv.pos,
      sk = this.sk;
    let best = null,
      bs = 1e9;
    for (const q of p.blindT > G.time ? [] : G.targets()) {
      if (!q.alive || !G.enemy(p, q)) continue;
      const c = chestOf(q.s),
        d = c.distanceTo(me),
        a = Math.abs(angDiff(this.body.yaw, yawTo(me, c)));
      if (d > (q.G?.seen || 70) || (a > 1.25 && d > 7 && this.tgt !== q && !(G.now() - q.spotT < 700 && d < 30))) continue;
      if (!G.inSight(eye, c) && !G.inSight(eye, headOf(q.s))) continue;
      const s = d * (this.tgt === q ? 0.65 : 1) * (1 + a * 0.3) * (q.gadget ? (q.G.seen ? 4 : 1.6) : 1);
      if (s < bs) {
        bs = s;
        best = q;
      }
    }
    if (best && best !== this.tgt) {
      this.seen = 0;
      const e = sk.err * (1 + rnd(0.6));
      this.ex = rnd(-1, 1) * e;
      this.ey = rnd(-0.5, 0.7) * e;
      const { crit, mode } = this.body.w;
      this.aimHead = !!G.custom('head') || Math.random() < sk.head * (crit >= LIFE && mode !== 'launch' ? SUDDEN : 1);
      if (!best.gadget && G.curious(p)) this.news = best;
    } else if (!best && this.tgt) {
      this.remember(this.tgt);
      if (!this.hide) this.path = null;
    }
    this.tgt = best;
    const q = best || G.lastHitter(p, 1);
    if (q) return this.remember(q);
    for (const q of p.tags.size || p.traits.sense ? G.players.values() : []) {
      if (!q.alive || !G.enemy(p, q)) continue;
      if (tagged(G, p, q)) return this.remember(q);
      // it knows that somebody aims at it, but not from where
      if (p.traits.sense && !this.mem && aimsAt(G, q, p)) return (this.mem = { p: this.around(q.s.p, VAGUE['']), t: G.time });
    }
  }
  /** somebody of the own side has marked an enemy or a place */
  told(at, foe) {
    if (foe) this.mem = { p: at.clone(), t: this.G.time };
    else this.call = { p: at.clone(), till: this.G.time + 12 };
    this.path = null;
  }
  remember(q) {
    this.mem = { p: q.s.p.clone(), t: this.G.time };
  }
  route(to) {
    const { nav } = this.G,
      me = this.mv.pos;
    this.pi = 1;
    this.path = nav.path(me, to);
    const L = Math.hypot(to.x - me.x, to.z - me.z);
    if (this.hide || !this.path || L < FLANK.from || Math.random() > this.nature.flank) return;
    // around the side, if that is no journey
    const k = (Math.random() < 0.5 ? -1 : 1) * rnd(...FLANK.side),
      via = V((me.x + to.x) / 2 - ((to.z - me.z) / L) * k, (me.y + to.y) / 2, (me.z + to.z) / 2 + ((to.x - me.x) / L) * k),
      n = nav.near(via),
      there = n && nav.path(me, n),
      on = there && there.length < this.path.length * FLANK.most && nav.path(n, to);
    if (on && there.length + on.length < this.path.length * FLANK.most + 6) this.path = [...there, ...on.slice(1)];
  }
  /** for those who like to wait: a place from where one sees far, and another one after a while or once somebody has found it */
  watch() {
    const { G, nature } = this,
      me = this.mv.pos;
    if (this.post && G.time < this.post.till && !(this.p.lastHit > this.post.from)) return this.post.p;
    let best = null;
    for (let i = 0; i < POST.tries; i++) {
      const at = this.somewhere(),
        eye = at.clone().setY(at.y + 1.6),
        views = Array.from({ length: 12 }, (_, i) => {
          const yaw = (i * Math.PI) / 6;
          return { yaw, d: Math.min(nature.see, G.world.col.ray(eye, dirFrom(yaw, 0), nature.see)?.dist ?? nature.see) };
        }).sort((a, b) => b.d - a.d),
        // a few long ways to look, walls behind the back, high up, and not on the other side of the map
        worth = views[0].d + views[1].d + views[2].d - 0.5 * views.slice(6).reduce((s, v) => s + v.d, 0) + 3 * at.y - 0.5 * at.distanceTo(me);
      if (!best || worth > best.worth) best = { worth, p: at, ways: views.slice(0, 3).map(v => v.yaw) };
    }
    const walk = best.p.distanceTo(me) / 5;
    this.post = { ...best, from: G.time + walk, till: G.time + walk + rnd(...nature.hold) };
    return best.p;
  }
  /** has it got there, and nothing else to do? */
  get posted() {
    const { post, G } = this;
    return !!post && !this.hide && !this.call && !this.mem && G.time < post.till && post.p.distanceTo(this.mv.pos) < POST.near;
  }
  /** a place within r metres of p */
  around(p, r) {
    const a = rnd(6.283),
      k = rnd(0.2, 1) * r;
    return p.clone().add(V(Math.cos(a) * k, 0, Math.sin(a) * k));
  }
  somewhere() {
    const n = pick(this.G.nav.good);
    return V(n.x, n.y, n.z);
  }
  /** follows the path to the current goal; returns the next node */
  travel(inp, go) {
    const mv = this.mv,
      me = mv.pos;
    if (this.posted && this.p.lastHit < this.post.from) return null;
    if (!this.hide && (!this.path || this.pi >= this.path.length || this.repath <= 0)) {
      this.route(this.goal());
      this.repath = rnd(2.5, 5);
    }
    let node = this.path?.[this.pi];
    while (node && Math.hypot(node.x - me.x, node.z - me.z) < 0.62 && Math.abs(node.y - me.y) < 1.1) node = this.path[++this.pi];
    if (!node) return null;
    if (!this.hide && this.hot(node) && !this.hot(me)) return null; // waits, or finds another way, see unstick()
    const dx = node.x - me.x,
      dz = node.z - me.z,
      L = Math.hypot(dx, dz) || 1,
      steer = mv.launched ? 0.1 : 1;
    go.x = (dx / L) * steer;
    go.z = (dz / L) * steer;
    if (mv.grounded) inp.jump = node.k === 2 && ((L < 2.6 && node.y > me.y + 0.5) || (L > 1.5 && L < 3.4));
    else inp.jump = mv.jumps < 2 && node.y > me.y + 0.3 && mv.vel.y < 0.5 && !mv.launched;
    return node;
  }
  /** no progress: hop, then try another way */
  unstick(dt, inp, T) {
    if (this.mv.pos.distanceTo(this.last) >= 0.35) {
      this.stuck = 0;
      this.last.copy(this.mv.pos);
      return;
    }
    this.stuck += dt;
    if (this.stuck <= 0.7 || T || this.hide || this.posted) return;
    inp.jump = true;
    if (this.stuck <= 1.6) return;
    this.stuck = 0;
    this.route(this.somewhere());
    this.repath = 3;
  }
  /** an enemy in view: keep the distance the weapon likes, aim, shoot, use abilities */
  fight(dt, T, eye, I, go, node) {
    const { mv, sk, body } = this,
      me = mv.pos,
      w = body.w,
      c = this.aimHead ? headOf(T.s) : chestOf(T.s),
      d = c.distanceTo(eye),
      fx = (c.x - me.x) / d,
      fz = (c.z - me.z) / d,
      blade = w.mode === 'blade',
      like = w.bot[0] * this.nature.near,
      far = d > w.r1 * 1.1 && w.mode !== 'launch'; // from here the weapon does next to nothing: closer, and fast
    this.seen += dt;
    if (!this.hide) this.dance(I, go, fx, fz, blade ? +(d > like) : clamp((d - like) / 5, -1, 1), blade ? null : node);
    if (blade || far) I.sprint = d > 3 && mv.grounded;
    I.crouch = this.crouchT > 0;
    const aim = this.waver(dt, w.mode === 'launch' ? this.lob(T, d, eye) : { yaw: yawTo(eye, c), pitch: pitchTo(eye, c) }, T, d, fx, fz);
    if (body.tied || this.nade || this.errand) return aim; // one hand is busy
    const off = this.apart(aim);
    if (this.news === T && off < 1.5) {
      I.ping = true;
      this.news = null;
    }
    if (far && !body.charge) return aim;
    if (body.charge || (this.seen > sk.react && off < (blade ? 40 : Math.max(2.2, 22 / d)))) this.attack(dt, I, T, d, eye);
    if (this.wait < 0) this.useStreak(T, d);
    return aim;
  }
  /** the sight comes up for somebody far away and stays there for a while, also when they are gone behind a corner for a moment */
  sights(T, eye) {
    const { w } = this.body,
      from = sightFrom(w);
    if (this.body.tied || w.mode === 'blade') return (this.sight = false);
    const d = T ? chestOf(T.s).distanceTo(eye) : 0,
      want = T ? d > (this.sight ? from * 0.75 : from) : false;
    if (want === this.sight || this.sightT > 0) return this.sight;
    this.sightT = want ? w.ads + SIGHT.up : SIGHT.down;
    return (this.sight = want);
  }
  /** footwork in a fight: closer or away (ap), sideways, now and then a jump; never over an edge */
  dance(inp, go, fx, fz, ap, node) {
    const mv = this.mv,
      me = mv.pos,
      sk = this.sk;
    if (this.strT <= 0) {
      this.strT = rnd(0.35, 1.1);
      this.strafe = Math.random() < 0.5 ? -1 : 1;
      if (Math.random() < 0.15) this.crouchT = 0.5;
    }
    let sx = fx * ap - fz * this.strafe * sk.str,
      sz = fz * ap + fx * this.strafe * sk.str;
    if (ap > 0.6 && node) {
      sx = go.x + sx * 0.5;
      sz = go.z + sz * 0.5;
    }
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl;
    sz /= sl;
    const look = 1.2 + Math.hypot(mv.vel.x, mv.vel.z) * 0.12,
      ground = this.floor(sx * look, sz * look, 3.5);
    if (mv.grounded && (!ground || this.G.world.col.ray(V(me.x, me.y + 0.6, me.z), V(sx, 0, sz), 0.8))) {
      this.strafe *= -1;
      this.strT = 0.5;
      if (!ground) {
        sx = -sx;
        sz = -sz;
      }
    }
    go.x = sx;
    go.z = sz;
    if (this.hop < 0 && mv.grounded && this.floor(sx * 4, sz * 4, 4) && this.floor(sx * 2.5, sz * 2.5, 4)) {
      this.hop = rnd(1.6, 5) / sk.str;
      inp.jump = true;
    }
  }
  /** nobody aims perfectly: what is in the way settles, and grows with how fast somebody moves sideways */
  waver(dt, { yaw, pitch }, T, d, fx, fz) {
    const sk = this.sk,
      vt = T.s.v.clone().sub(this.mv.vel),
      lat = Math.abs(vt.x * fz - vt.z * fx) / Math.max(d, 3),
      n = sk.err * 0.3 + (lat * 3.2) / sk.settle + (T.s.grounded ? 0 : 0.5);
    this.gx = damp(this.gx, rnd(-1, 1) * n * 5, 5, dt);
    this.gy = damp(this.gy, rnd(-1, 1) * n * 3, 5, dt);
    this.ex = damp(this.ex, 0, sk.settle, dt);
    this.ey = damp(this.ey, 0, sk.settle, dt);
    return { yaw: yaw + (this.ex + this.gx) * DEG, pitch: pitch + (this.ey + this.gy) * DEG };
  }
  /** uses one of the streaks it has earned, if this is a good moment for it; T is missing while nobody is in view */
  useStreak(T, d) {
    if (this.G.custom('botuse') !== 'all' || this.errand || this.nade || this.back) return;
    const u = this.p.got.find(u => u && this.wants(u, T, d));
    if (!u) return;
    this.wait = rnd(3, 8);
    this.errand = { u, t: 0 };
  }
  wants(u, T, d) {
    if (this.G.airspace(this.p, u)) return false;
    if (u === 'uav' || u === 'jam' || u === 'pulse') return !T; // nobody looks at a phone in a fight, and whoever is in front of it needs no pulse
    if (u === 'ammo') return (this.body.need > 0.5 || ['t1', 't2'].every(k => this.body.bag[k] < 0.5)) && (!T || d > 12);
    if (u === 'drive') return T && d < 26;
    if (u === 'slam') return T && d < 6.5 && this.mv.grounded;
    if (u === 'strike') return T && d > 10 && this.seen > 0.6;
    if (u === 'sentry') return (!T || d > 8) && this.mv.grounded && !!this.G.standAt(this.mv.pos, this.body.yaw);
    if (u === 'crate') return !T && this.mv.grounded && !!this.G.skySpot(this.mv.pos);
    return true;
  }
  /** nobody in view: look along the path, or to where somebody just was */
  roam(dt, inp) {
    const G = this.G,
      mv = this.mv,
      me = mv.pos,
      path = this.path,
      fresh = this.mem && G.time - this.mem.t < 2.5 && path?.length < 40,
      at = fresh ? this.mem.p : path?.[Math.min(this.pi + 3, path.length - 1)];
    if (this.wait < 0 && !this.body.hands.busy) this.useStreak();
    if (!fresh && this.posted) {
      if ((this.gazeT -= dt) <= 0) [this.gazeT, this.gaze] = [rnd(...POST.look), this.gaze + 1];
      inp.crouch = this.calm < 0.4 && mv.grounded;
      return { yaw: this.post.ways[this.gaze % this.post.ways.length], pitch: -0.03 };
    }
    inp.sprint = !fresh && mv.grounded;
    if (inp.sprint && path?.length - this.pi > 7 && Math.random() < dt * 0.22) this.crouchT = 0.7;
    inp.crouch = this.crouchT > 0 && mv.grounded;
    if (!at || Math.hypot(at.x - me.x, at.z - me.z) < 0.5) return null;
    return { yaw: yawTo(me, at), pitch: clamp(pitchTo(me, at), -0.4, 0.4) * 0.7 };
  }
  /** nobody in view: a plate as soon as there has been peace for a while and there are rounds in the magazine, then more rounds */
  plates(I, T) {
    const { p, body } = this,
      { busy } = body.hands,
      { w, it } = body;
    if (T) this.lone = graded(PLATING, this.level);
    if (T || this.nade || this.errand || this.back) return;
    I.plate = this.lone <= 0 && lacks(p) && it.mag > 0 && (!busy || /^plate/.test(busy));
    I.reload = !I.plate && !busy && w.mode !== 'blade' && it.res > 0 && it.mag < w.mag * 0.6;
  }
  /** is there something to do on the ground right here, and nobody else at it? Then it holds the key, whatever else happens around it */
  kneels(T) {
    const { G, p } = this,
      what = !this.body.tied && G.ask('deed', p),
      who = G.players.get(G.ms?.who);
    return !!what && (!T || (what === 'defuse' && G.left < 7)) && (!who || who === p);
  }
  /** knocked or stepped over an edge: steer back to where there was ground, with the second jump if it is left */
  stayOnMap(inp, go) {
    const mv = this.mv,
      me = mv.pos;
    if (mv.grounded) {
      this.safe.copy(me);
      return;
    }
    if (mv.launched || this.floor(0, 0, 9) || this.floor(mv.vel.x * 0.5, mv.vel.z * 0.5, 9)) return;
    const bx = this.safe.x - me.x,
      bz = this.safe.z - me.z,
      L = Math.hypot(bx, bz) || 1;
    go.x = bx / L;
    go.z = bz / L;
    inp.sprint = false;
    if (mv.vel.y < -2) inp.jump = true;
  }
  /** ground below a point next to the bot */
  floor(dx, dz, depth) {
    const me = this.mv.pos;
    return this.G.world.col.ray(V(me.x + dx, me.y + 0.5, me.z + dz), V(0, -1, 0), depth);
  }
  /** which weapon for this moment; the key for it is pressed in update() */
  choose() {
    const { G, body, tgt: T } = this,
      { busy } = body.hands,
      { inv, id: now } = body;
    this.other = '';
    if (G.gunGame || body.tied || this.nade || this.errand) return;
    // somebody who has just gone behind a corner still counts, or it would change weapons and back at every corner
    const at = T?.s.p || this.mem?.p,
      d = at ? at.distanceTo(this.mv.pos) : 15,
      { pri, spe: S } = this.p.kit;
    let w = pri;
    // empty in front of somebody's nose: the blade is faster than a magazine
    if (T && d < (now === 'knife' ? 7 : 4.5) && inv[w].mag <= 0) {
      if (now !== 'knife') this.other = 'knife';
      return;
    }
    const may = id => !WEAPONS[id].shot || (!!T && this.keen()), // what flies is for the odd fight, not for every one
      full = id => inv[id]?.mag > 0 || (id === now && inv[id].res > 0);
    if (full(HEAVY) && T && d > 6 && may(HEAVY)) w = HEAVY;
    else if (PRIMARY.includes(S)) {
      // two primary weapons: the one for this distance, or the other one while that is empty
      const off = id => Math.abs(WEAPONS[id].bot[0] - d) + (inv[id].mag > 0 ? 0 : 99) - (id === now ? STAY : 0);
      if (off(S) < off(pri)) w = S;
    } else if (WEAPONS[S]?.botUse && full(S)) {
      const [from, to] = WEAPONS[S].botUse,
        stay = now === S ? STAY : 0;
      if (d > from - stay && d < to + stay && may(S)) w = S;
    }
    // the last round is gone: the other one, or the blade
    if (body.out(w)) w = body.slots.slice(0, 2).find(id => id && !body.out(id)) || 'knife';
    // not in the middle of a reload, and not before the last one is up
    if (w !== now && (!busy || busy === 'draw') && body.t >= body.next) this.other = w;
  }
  /** the knife: swings in reach, the slow stab for a back that is turned */
  stab(I, T, d) {
    const w = this.body.w;
    // the blade needs a moment to get there, and so do the legs
    const way = chestOf(T.s).sub(this.body.eye()).normalize(),
      closer = Math.max(0, this.mv.vel.dot(way) - T.s.v.dot(way)) * CUT;
    if (d - closer > w.r0 * 0.95 || !this.keys.up('fire') || !this.keys.up('ads')) return;
    const heavy = this.G.cut(this.p, T, true).back && Math.random() < 0.6;
    I[heavy ? 'ads' : 'fire'] = true;
    this.cd = (heavy ? w.stab.every : 60 / w.rpm) * this.sk.fire + w.bot[1] - CUT; // the pause is between two cuts, and the first one is late
  }
  /** one of the own side stands in the line of fire, or so close to the target that a blast would get them too */
  inWay(eye, dir, d) {
    const { G, p } = this,
      q = G.scan(p, eye, dir).hit?.p,
      r = BLAST[this.body.w.shot]?.r;
    return (!!q && !G.enemy(p, q)) || (!!r && this.beside(eye.clone().addScaledVector(dir, d), r));
  }
  /** is a friend, or the bot itself, within r of a place */
  beside(at, r) {
    return this.G.roster.some(q => q.alive && !this.G.enemy(this.p, q) && q.s.p.distanceTo(at) < r);
  }
  /** where to look so that something fired from o comes down at T, or beside it, see miss() */
  lob(T, d, o) {
    const { speed, shot } = this.body.w,
      to = T.s.p
        .clone()
        .addScaledVector(T.s.v, d / speed)
        .add(this.off);
    to.y += 0.4;
    return lead(o, to, speed, BLAST[shot].gravity);
  }
  /** the trigger, for somebody who is d metres away and roughly where the weapon points */
  attack(dt, I, T, d, eye) {
    const { body, sk } = this,
      { w, it, hands } = body,
      { busy } = hands;
    if (this.cd > 0 || body.ward || this.feeds(T)) return;
    if (w.mode === 'blade') return this.stab(I, T, d);
    // a shot breaks off what the hands are doing, but only shells one by one and a plate are worth that
    const stops = /^(rin|rshell|plate)/.test(busy);
    if (it.mag <= 0 || (busy && !stops && busy !== 'draw' && busy !== 'rout')) return;
    if (this.sight && body.ads < 0.9 && !stops) return; // it waits for its sight
    if (d > w.r1 * 1.25 || (w.mode === 'launch' && d < 5)) return;
    if (this.G.custom('friends') && this.inWay(eye, body.dir(), d)) return;
    if (w.mode === 'charge') return void (I.fire = true); // and it stays down, also when the aim slips for a moment
    if (w.mode === 'auto' || w.mode === 'beam') {
      const each = 60 / w.rpm;
      if (this.pull <= 0) this.pull = this.held = PULL.shots * each * rnd(0.5, 1.5);
      I.fire = true;
      if ((this.pull -= dt) <= 0) this.cd = PULL.rest + this.held * (sk.fire - 1);
      return;
    }
    if (!this.keys.up('fire') || (!body.ready && !stops)) return;
    I.fire = true;
    this.fired();
    if (w.mode === 'launch') {
      this.cd = 2.4;
      this.spent();
      this.off = this.miss(d / w.speed, T.s.v, BLAST[w.shot]);
    }
    if (w.bolt) {
      this.ex += rnd(-1, 1) * sk.err;
      this.ey += sk.err * 0.5;
    }
  }
  /** a shot is out, and the finger rests for as long as this one needs */
  fired() {
    const { w } = this.body;
    this.cd = (60 / w.rpm) * this.sk.fire + w.bot[1];
  }
}
Object.assign(Bot.prototype, BotArm);
