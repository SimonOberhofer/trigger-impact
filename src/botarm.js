// The free hand of a bot: which of its two grenades it throws, when, where to, the one it sends back, and the streaks it calls. No grenade
// has rules of its own here, everything follows from its numbers in THROWS, BLAST and AREAS. As everything a bot does it ends in keys.
import { V, rnd } from './util.js';
import { ABILITIES, AREAS, BLAST, THROWS } from './weapons/data.js';
import { chestOf } from './game/player.js';
import { graded } from './botminds.js';
import { shieldOf } from './game/perks.js';

/**
 * How a bot misses with anything that flies, by level (see LEVELS):
 * `guess` is the share by which it is wrong about where somebody runs meanwhile and how far the shot drops, so slow shots and high arcs miss more;
 * `loose` is the share of the blast it is content to be off by, because a big blast invites sloppy aim.
 */
const MISS = { guess: [1.1, 0.8, 0.5, 0.3], loose: [1.25, 0.95, 0.65, 0.5] };
/**
 * How keen a bot is on everything that flies, thrown or fired, whatever it carries: `will` is the share of its fights in which it thinks
 * of it at all, by level. One such thought lasts `mind` seconds, and after one shot or throw it is used up: the rest is up to the gun.
 */
const KEEN = { will: [0.35, 0.55, 0.65, 0.7], mind: [9, 15] };
/** how many of them send a grenade back that lies in reach, and how many look away from a flash, by level */
const ALERT = { back: [0.16, 0.5, 0.75, 0.9], shy: [0.15, 0.5, 0.8, 0.95] };
/** seconds between two throws of one kind, on top of the time until there is a new one */
const AGAIN = [8, 26];
/**
 * When a bot uses its ability. A rope has to save a way of `far` metres, the anchor lies so many metres `up` and no more than `by`
 * from the place on its way; then it does not think of it for `again` seconds. A dash takes it to somebody who is `near` metres further away
 * than its weapon likes, or out of a fight. The shield goes up when somebody has hit it `just` seconds ago and no more than that share of its plates is
 * `left`; `hold` is how many do not shoot into the shield of somebody else, by level
 */
const SLING = { far: [10, 24], up: [2.2, 4, 0.6], roof: [0.1, -0.3, 0.6], by: 4, again: [3, 7], deg: 2.5, most: 1, climb: 2.5 },
  DASH = { near: [3, 12], again: [1, 3] },
  WARD = { again: [1, 4], just: 0.35, left: 0.8, hold: [0.1, 0.5, 0.8, 0.95] };
/** seconds between two looks along a throw, and up to which one it is looked for */
const STEP = 0.05,
  FAR = 2.6;
/** degrees by which a throw may be off when it leaves the hand, and seconds after which it does so in any case */
const STEADY = { deg: 3, most: 0.55 };
/** seconds for which a spot where somebody disappeared is still worth a grenade */
const LOST = 2.5;
/** anywhere in a circle of r around nothing */
const around = r => {
  const a = rnd(6.283),
    k = r * Math.sqrt(Math.random());
  return V(Math.cos(a) * k, 0, Math.sin(a) * k);
};

/**
 * Where to look so that something leaves `from` and gets to `to`, on the flatter of the two ways; as far as it goes if that is out of
 * reach. It flies with `speed` where one looks, plus `drift`, which is what the throw and the own legs add
 */
export function lead(from, to, speed, gravity, drift = V()) {
  const x = to.x - from.x,
    y = to.y - from.y,
    z = to.z - from.z,
    // after t seconds: what is left for the speed to cover, compared with what it does
    gap = t => {
      way.set(x - drift.x * t, y - drift.y * t + (gravity * t * t) / 2, z - drift.z * t);
      return way.length() - speed * t;
    },
    way = V();
  let at = 0,
    least = Infinity;
  for (let t = STEP; t < FAR; t += STEP) {
    const g = gap(t);
    if (g < least) [at, least] = [t, g];
    if (g <= 0) break;
  }
  if (least <= 0) for (let lo = at - STEP, hi = at, i = 0; i < 6; i++) gap((at = (lo + hi) / 2)) > 0 ? (lo = at) : (hi = at);
  gap(at);
  return { yaw: Math.atan2(-way.x, -way.z), pitch: Math.atan2(way.y, Math.hypot(way.x, way.z)) };
}

export const BotArm = {
  /** is this a fight for something that flies? Made up once and kept for a while, or every new glance at somebody would be another chance */
  keen() {
    const { time } = this.G;
    if (this.G.custom('head') || this.G.custom('botuse') === 'guns') return false;
    if (time > this.mindTill) {
      this.mind = Math.random() < graded(KEEN.will, this.level) * this.nature.throws;
      this.mindTill = time + rnd(...KEEN.mind);
    }
    return this.mind;
  },
  /** it has had its shot */
  spent() {
    this.mind = false;
    this.mindTill = this.G.time + rnd(...KEEN.mind);
  },
  /** how far off it is after t seconds in the air towards somebody who runs with v; r: how big the blast is */
  miss(t, v, { r, gravity }) {
    const { level } = this;
    return around(graded(MISS.loose, level) * r + graded(MISS.guess, level) * (Math.hypot(v.x, v.z) * t + (gravity * t * t) / 2));
  },
  /** gets one of its two ready if that helps now */
  useHand() {
    const { G, p, body } = this,
      { busy } = body.hands;
    if (G.gunGame || this.nade || this.errand || this.back || (busy && busy !== 'draw') || (!this.tgt && !this.mem)) return;
    const get = (key, action, id) => {
      const T = THROWS[id],
        at = this.aimFor(T, BLAST[T.ty]);
      if (!at || (key !== 'spare' && G.custom('friends') && this.beside(at.p, BLAST[T.ty].r || 5))) return false;
      this.grip(action, T, at);
      return true;
    };
    if (body.bag.spare > 0) return void get('spare', 'grenade', 'dagger');
    if (!this.keen()) return;
    for (const [key, action] of [
      ['t2', 'tactical'],
      ['t1', 'grenade']
    ]) {
      if (!THROWS[body.kit[key]] || body.bag[key] < 1 || this[key] > 0 || !get(key, action, body.kit[key])) continue;
      this[key] = (rnd(...AGAIN) + THROWS[body.kit[key]].cd) / p.traits.toss; // for ever if they never come back
      return this.spent();
    }
  },
  /** from now on the key `action` is down for T, which is meant for { p, v } */
  grip(action, T, at) {
    this.nade = { action, T, at, off: this.wide(T, at), t: 0 };
  },
  /** the grenade in the hand: the key stays down until the arm points the right way */
  lobs(dt, I, eye) {
    const n = this.nade,
      { hands } = this.body;
    if (!n) return null;
    n.t += dt;
    n.up ||= /^prime/.test(hands.busy);
    if (n.up ? !/^(prime|throw)/.test(hands.busy) || hands.passed('release') : n.t > 0.4) return (this.nade = null);
    n.at = this.aimFor(n.T, BLAST[n.T.ty]) || n.at;
    const aim = this.throwAt(eye, n.T, n.at, n.off);
    if (hands.waiting) n.late = (n.late || 0) + dt;
    I[n.action] = !(hands.waiting && (this.apart(aim) < STEADY.deg || n.late > STEADY.most));
    return aim;
  },
  /** where to look so that T gets to { p, v } */
  throwAt(eye, T, { p, v }, off) {
    const B = BLAST[T.ty],
      to = p
        .clone()
        .addScaledVector(v, p.distanceTo(eye) / T.speed)
        .add(off);
    if (B.bounce) to.lerp(eye, 0.12); // it rolls on
    return lead(
      eye,
      to,
      T.speed,
      B.gravity,
      this.mv.vel
        .clone()
        .multiplyScalar(0.5)
        .setY(this.mv.vel.y / 2 + T.lift)
    );
  },
  /** how far beside it a throw goes */
  wide(T, { p, v }) {
    const B = BLAST[T.ty];
    return this.miss(p.distanceTo(this.mv.pos) / T.speed, v, { gravity: B.gravity, r: (B.r || B.stun?.r || AREAS[B.leaves]?.r || B.reach) * 0.5 });
  },
  /** { p, v }: what to throw it at now, and how that moves; nothing if this is not the moment for it */
  aimFor(T, B) {
    const G = this.G,
      me = this.mv.pos,
      foe = this.tgt?.alive ? this.tgt : null,
      far = p => {
        const d = p.distanceTo(me);
        return d > T.bot[0] && d < T.bot[1];
      },
      still = V();
    if (AREAS[B.leaves]?.hides) {
      // between us and whoever is stronger
      if (!foe || !this.hide || !far(foe.s.p)) return null;
      return { p: me.clone().lerp(foe.s.p, 0.45), v: still };
    }
    if (foe) return this.seen > 0.5 && far(foe.s.p) ? { p: B.direct && !B.r ? chestOf(foe.s) : foe.s.p.clone(), v: foe.s.v } : null;
    // round the corner after somebody who has just gone there: only what does not need to hit
    const M = this.mem;
    if (!M || (B.direct && !B.r) || G.time - M.t > LOST || !far(M.p) || Math.random() > 0.3) return null;
    return { p: M.p.clone(), v: still };
  },
  /** a grenade in reach: some are quick enough to send it back */
  catchIt() {
    const q = !this.body.tied && !this.back && this.G.catchable(this.p);
    if (!q || this.tried === q) return;
    this.tried = q;
    if (Math.random() >= graded(ALERT.back, this.level)) return;
    this.nade = null;
    this.back = { q, T: THROWS[BLAST[q.ty].cause], by: this.G.players.get(q.id), t: 0 };
  },
  /** turns to where it goes, takes it out of the air, and off with it */
  returns(dt, I, eye) {
    const b = this.back,
      { body } = this;
    if (!b) return null;
    b.t += dt;
    b.has ||= !!body.catch;
    if (b.has ? !body.catch : b.t > 0.8 || !this.G.projs.includes(b.q)) return (this.back = null);
    const foe = this.tgt?.alive ? this.tgt : b.by,
      at = foe ? { p: foe.s.p, v: foe.s.v } : { p: b.q.p, v: V() };
    b.off ||= this.wide(b.T, at);
    const aim = this.throwAt(eye, b.T, at, b.off);
    I.use = !b.has && (this.apart(aim) < 25 || b.t > 0.35);
    return aim;
  },
  /** the streak it wants to call: the key, then whatever its device needs. The laser pointer has to be aimed and clicked, a flare needs open ground */
  calls(dt, I, eye, T) {
    const e = this.errand,
      { body, p } = this,
      { hands } = body,
      tier = p.got.indexOf(e?.u);
    if (!e) return null;
    e.t += dt;
    e.on ||= hands.busy === e.u;
    if (tier < 0 || (e.on ? !body.tied : e.t > 1.5)) return (this.errand = null);
    if (T) e.at = T.s.p.clone();
    const aim =
        e.u === 'crate'
          ? { yaw: body.yaw, pitch: -0.5 }
          : (e.u === 'strike' || e.u === 'slam') && e.at
            ? { yaw: Math.atan2(eye.x - e.at.x, eye.z - e.at.z), pitch: Math.atan2(e.at.y - eye.y, Math.hypot(e.at.x - eye.x, e.at.z - eye.z)) }
            : null,
      there = !aim || this.apart(aim) < (e.u === 'slam' ? 40 : 5);
    if (!e.on && there) I.cast = tier;
    if (hands.busy !== 'strike') return aim;
    if (e.t > 5)
      I.cast = tier; // nobody to aim at any more: away with it
    else I.fire = hands.waiting && there && this.keys.up('fire');
    return aim;
  },
  /** the ability of its loadout: the key, and for the rope where to look */
  ability(dt, I, go, T) {
    const { body, G, p } = this,
      id = body.kit.ab;
    if (this.sling?.over && (body.rope || this.sling.up)) return this.climbs(dt, go);
    if (!ABILITIES[id] || body.bag.ab < 1 || body.t < body.stunT || G.custom('botuse') === 'guns') return (this.sling = null);
    if (this.sling) return this.slings(dt, I);
    if (body.tied || this.ab > 0) return null;
    if (id === 'shield') {
      // somebody in front of it is shooting at it, and there is room for what it catches
      if (!T || T.gadget || G.time - p.lastHit > WARD.just || p.sh > shieldOf(p) * WARD.left || G.lastHitter(p, WARD.just) !== T) return null;
      I.ability = true;
      this.ab = rnd(...WARD.again);
    } else if (id === 'dash') {
      const d = T ? T.s.p.distanceTo(this.mv.pos) - body.w.bot[0] * this.nature.near : 0,
        wants = this.hide ? !!T : T && d > DASH.near[0] && d < DASH.near[1];
      if (!wants || (!go.x && !go.z) || !this.floor(go.x * 3.5, go.z * 3.5, 3)) return null;
      I.ability = true;
      this.ab = rnd(...DASH.again);
    } else {
      this.ab = 0.5;
      const up = (!T || this.hide) && this.eaves(),
        at = up || ((!T || this.hide) && this.anchor());
      if (at) this.sling = { at, t: 0, over: up && this.mem.p.clone() };
    }
    return null;
  },
  /** would it only feed the shield of T? Whoever is good enough notices, once for each of them */
  feeds(T) {
    if (!T.ward || !this.G.wards(T, this.body.id, this.body.dir())) return false;
    if (this.seenWard !== T.ward) [this.seenWard, this.holdsFire] = [T.ward, Math.random() < graded(WARD.hold, this.level)];
    return this.holdsFire;
  },
  /** on its rope up to the edge of a roof and over it, see lift() in physics.js */
  climbs(dt, go) {
    const { mv, body, sling: s } = this,
      way = s.over.clone().sub(mv.pos),
      pitch = Math.atan2(way.y, Math.hypot(way.x, way.z));
    s.t = s.up ? s.t + dt : 0;
    s.up = true;
    way.setY(0).normalize();
    go.x = way.x;
    go.z = way.z;
    if (s.t > SLING.climb || (!body.rope && !mv.vault && mv.grounded)) {
      this.sling = null;
      this.ab = rnd(...SLING.again);
    }
    return { yaw: Math.atan2(-way.x, -way.z), pitch };
  },
  /** the edge of the roof on which it last saw somebody: up there, too */
  eaves() {
    const q = this.mem?.p,
      eye = this.body.eye();
    if (!q || q.y < eye.y + 1 || this.G.footing(q)) return null;
    for (const up of SLING.roof) {
      const at = this.G.grip(eye, q.clone().setY(q.y + up).sub(eye).normalize())?.at; // prettier-ignore
      if (at && at.y > q.y - 1.2 && Math.hypot(at.x - q.x, at.z - q.z) < SLING.far[0]) return at;
    }
    return null;
  },
  /** a place to hook that is further along its way, seen from here */
  anchor() {
    const eye = this.body.eye(),
      me = this.mv.pos;
    for (let i = Math.min(this.path?.length - 1, this.pi + 24); i > this.pi + 5; i -= 3) {
      const n = this.path[i],
        d = Math.hypot(n.x - me.x, n.z - me.z);
      if (d < SLING.far[0] || d > SLING.far[1]) continue;
      for (const up of SLING.up) {
        const way = V(n.x, n.y + up, n.z)
            .sub(eye)
            .normalize(),
          at = this.G.grip(eye, way)?.at;
        if (at && Math.hypot(at.x - n.x, at.z - n.z) < SLING.by && at.distanceTo(eye) > SLING.far[0]) return at;
      }
    }
    return null;
  },
  /** turns to the anchor, and off it goes; the way begins anew where it lands */
  slings(dt, I) {
    const s = this.sling,
      eye = this.body.eye(),
      aim = { yaw: Math.atan2(eye.x - s.at.x, eye.z - s.at.z), pitch: Math.atan2(s.at.y - eye.y, Math.hypot(s.at.x - eye.x, s.at.z - eye.z)) };
    s.t += dt;
    if (this.body.rope || s.t > SLING.most) {
      this.sling = null;
      this.ab = rnd(...SLING.again);
      this.repath = 1.2;
    } else if (this.apart(aim) < SLING.deg) I.tactical = true;
    return aim;
  },
  /** where to look so that a flash about to go off does not blind it; the own one it knows about */
  flare(eye) {
    const { G, p } = this,
      q = G.projs.find(q => {
        const B = BLAST[q.ty];
        return (
          B.dazzle &&
          (q.fuse >= 0 || q.t > B.last - 0.6) &&
          q.p.distanceTo(eye) < B.dazzle.r &&
          (q.id === p.id || G.harms(G.players.get(q.id) || p, p))
        );
      });
    if (!q) return null;
    if (this.glint !== q) {
      this.glint = q;
      this.shy = q.id === p.id || Math.random() < graded(ALERT.shy, this.level);
    }
    return this.shy ? { yaw: Math.atan2(q.p.x - eye.x, q.p.z - eye.z), pitch: 0 } : null;
  }
};
