// Ammo boxes and the heavy weapon lying in the map.
import * as THREE from 'three';
import { WIDE } from '../nav.js';
import { V, rnd } from '../util.js';
import { HEAVY, POWER, STREAKS, THROWS } from '../weapons/data.js';
import { weaponModel } from '../weapons/models.js';
import { prop } from '../weapons/props.js';
import { shieldOf } from './perks.js';
import { chestOf, r3 } from './player.js';

const FLARE = 0.7; // seconds until a flare lies there, about
/** metres from the feet in which something is picked up */
const REACH = { wide: 1.35, high: 1.7 };
/** metres around the place of a box within which somebody counts as waiting for the next one */
const WAITS = 12;
/** seconds until something has come up out of the ground, and until it is in the hands of whoever took it */
const COME = 0.35,
  GO = 0.22;
/** a Supply Drop under its parachute: how far it swings, in radians, and how far above it the middle of that swing is */
const SWING = { most: 0.075, high: 6 };

export const Pickups = {
  /** where something falls to from p: never onto a roof, where hardly anybody gets it */
  dropSpot(p) {
    const low = this.world.map.low,
      h = p.y > low - 0.1 && this.world.col.ray(p.clone().add(V(0, 0.6, 0)), V(0, -1, 0), 14);
    if (h && h.normal.y > 0.5 && h.point.y > low && this.footing(h.point)) return h.point;
    const n = this.nav.near(p, WIDE);
    return n ? V(n.x, n.y, n.z) : V(0, 3.6, 0);
  },
  /** more: b, whose Supply Drop it is, and f, the seconds until it has come down */
  addPick(y, p, ttl = 0, slot = -1, more) {
    const i = this.pkid++;
    this.emit({ k: 'pk', i, y, p: r3(p), ...more });
    const k = this.picks.get(i);
    k.ttl = ttl ? this.time + ttl : 0;
    k.slot = slot;
    return k;
  },
  /** host: a place of the map gets its next box, but not while whoever took the last one waits there for it: nobody can live on one box */
  restock() {
    this.ammoAt.forEach((t, i) => {
      const at = this.world.map.ammo[i],
        by = this.players.get(this.ammoBy[i]);
      if (!t || this.matchT <= t || (by?.alive && by.s.p.distanceTo(at) < WAITS)) return;
      this.ammoAt[i] = 0;
      this.addPick('brick', at, 0, i);
    });
  },
  /** host: what comes to the middle of the map next, the heavy weapon and the core in turns */
  power() {
    const at = this.world.map.heavy;
    if (!this.heavyAt || !at || this.matchT < this.heavyAt - POWER.soon) return;
    if (!this.soon) {
      const L = ['heavy', 'core'].filter(y => this.allows(y === 'heavy' ? HEAVY : y));
      if (!L.length) return (this.heavyAt = 0);
      this.powerN ??= Math.floor(rnd(2));
      this.emit({ k: 'soon', y: L[this.powerN++ % L.length], s: Math.max(0, this.heavyAt - this.matchT) });
    }
    if (this.matchT < this.heavyAt) return;
    this.heavyAt = 0;
    this.addPick(this.soon.y, at);
  },
  take(p, i) {
    const k = this.picks.get(i);
    if (!k || k.fall > 0 || !p.alive || p.s.p.distanceTo(k.p) > 4 || !this.fits(p, k)) return;
    if (k.slot >= 0) [this.ammoAt[k.slot], this.ammoBy[k.slot]] = [this.matchT + 22, p.id];
    if (k.y === 'heavy' || k.y === 'core') this.heavyAt = this.matchT + POWER.every;
    if (k.y === 'heavy' || k.y === 'crate') p.crated = k.y === 'crate';
    this.emit({ k: 'pk-', i, b: p.id });
    if (k.y === 'crate') [p.hp, p.sh] = [p.traits.health, shieldOf(p)];
    this.ask('took', p, k);
  },
  /** a grenade that lies there is only for somebody who carries this kind, and who has no weapons of their own cannot use what is for them */
  fits(p, { y }) {
    return y === 'tag' || (THROWS[y] ? p.kit.t1 === y || p.kit.t2 === y || (y === 'dagger' && p.traits.spare > 0) : !p.role);
  },
  mkPick(e) {
    const g = new THREE.Group();
    let m;
    if (e.y === 'heavy') {
      m = weaponModel(HEAVY).group;
      m.scale.setScalar(1.25);
      m.rotation.z = 0.3;
    } else if (e.y === 'core') {
      m = prop('core');
      m.scale.setScalar(1.8); // it is seen from the other end of the map
      m.rotation.z = 0.25;
    } else m = prop(e.y === 'brick' ? 'ammo' : e.y, e.tm !== undefined && e.tm !== this.own);
    if (e.y === 'tag') m.scale.setScalar(1.3); // nothing else points at it, so it has to be found by itself
    if (THROWS[e.y]) m.rotation.set(-1.1, rnd(6.28), 0); // it sticks in the ground
    g.add(m);
    g.position.copy(this.world.afloat(V(...e.p)));
    this.world.scene.add(g);
    this.picks.set(e.i, { i: e.i, y: e.y, p: V(...e.p), m: g, in: m, t: rnd(5), came: 0, ask: 0, by: e.b, team: e.tm, fall: e.f || 0 });
  },
  /** it is gone for everybody at once, and still seen on its way to whoever took it, p. Without p it goes back into the ground */
  awayPick(k, p) {
    this.picks.delete(k.i);
    this.leaving.push({ k, p, t: 0, from: k.m.position.clone() });
  },
  clearPicks() {
    for (const k of [...this.picks.values(), ...this.leaving.map(l => l.k)]) this.world.scene.remove(k.m);
    this.picks.clear();
    this.leaving = [];
  },
  stepLeaving(dt) {
    this.leaving = this.leaving.filter(l => {
      const t = Math.min(1, (l.t += dt) / GO),
        { m, in: thing } = l.k;
      // it is pulled, so it starts slowly and arrives fast
      if (l.p?.alive && l.k.y !== 'crate') m.position.lerpVectors(l.from, chestOf(l.p.s).sub(V(0, thing.position.y + 0.25, 0)), t * t);
      m.scale.setScalar(Math.max(0.01, 1 - t ** 3));
      if (t === 1) this.world.scene.remove(m);
      return t < 1;
    });
  },
  /** a Supply Drop on its way down; true once it lies there */
  landed(k, dt) {
    const S = STREAKS.crate,
      was = k.fall;
    k.fall = Math.max(0, was - dt);
    k.in.position.y = (k.fall / S.fall) * S.height;
    // it swings on its lines, comes to rest over the ground, and jumps once when it hits it
    const a = SWING.most * Math.sin(k.fall * 1.9 + k.i) * Math.min(1, k.fall / 0.8);
    k.in.rotation.set(0, k.i + k.fall * 0.5, a, 'ZYX');
    k.in.position.x = a * SWING.high;
    if (!k.fall) {
      k.lies = (k.lies ?? (was ? 0 : 1)) + dt;
      k.in.position.y = 0.16 * Math.abs(Math.sin(k.lies * 11)) * Math.max(0, 1 - k.lies / 0.55) ** 2;
    }
    k.in.getObjectByName('chute').visible = k.fall > 0;
    if (k.fall) {
      // red smoke tells everybody to stay clear of the spot, as soon as the flare is there
      if (k.fall < S.fall - FLARE && Math.random() < dt * 30) this.fx.smoke(k.p, V(0, 1, 0), 1, 0.7, 1.2, [0.85, 0.2, 0.15], 0.4);
      return false;
    }
    if (was) {
      this.sound.play('crate', { pos: k.p, vol: 1, ref: 12 });
      this.fx.smoke(k.p, V(0, 1, 0), 14, 1.3, 1, [0.5, 0.48, 0.45], 0.4);
      this.local.shakeAt(k.p, 4);
      if (this.isHost) this.crush(k);
    }
    return true;
  },
  stepPicks(dt) {
    if (this.soon) this.soon.t -= dt;
    this.stepLeaving(dt);
    const near = this.roster.filter(p => p.alive && this.bodyOf(p)).map(p => [p, this.bodyOf(p)]); // whoever is simulated here picks up for themselves
    for (const k of [...this.picks.values()]) {
      k.t += dt;
      if (k.y === 'crate' && !this.landed(k, dt)) continue;
      if (THROWS[k.y]) k.in.position.y = 0.1;
      else if (k.y !== 'crate') {
        k.in.rotation.y = k.t * 1.4;
        k.in.position.y = (k.y === 'heavy' || k.y === 'core' ? 0.95 : 0.42) + Math.sin(k.t * 2.4) * 0.07;
        // up out of the ground, a little too far, and back
        k.came = Math.min(1, k.came + dt / COME);
        const c = k.came - 1;
        k.m.scale.setScalar(Math.max(0.01, 1 + 2.7 * c ** 3 + 1.7 * c * c));
      }
      if (Math.random() < dt * (['heavy', 'core', 'crate'].includes(k.y) ? 14 : 5))
        this.fx.spawn({
          p: k.p.clone().add(V(rnd(-0.3, 0.3), 0.1, rnd(-0.3, 0.3))),
          v: V(0, rnd(0.5, 1.4), 0),
          life: 1,
          r: k.y === 'brick' ? 0.7 : 3,
          g: 3,
          b: k.y === 'brick' ? 1.2 : 3.2,
          s0: 0.025,
          s1: 0.004
        });
      k.ask -= dt;
      for (const [p, body] of near)
        if (
          k.ask <= 0 &&
          Math.hypot(p.s.p.x - k.p.x, p.s.p.z - k.p.z) < REACH.wide &&
          Math.abs(p.s.p.y - k.p.y) < REACH.high &&
          this.fits(p, k) &&
          body.wants(k.y)
        ) {
          k.ask = 0.35;
          this.says(p, { k: 'take', i: k.i });
        }
    }
  }
};
