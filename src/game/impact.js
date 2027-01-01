// What a hit does to a body besides the damage, and the abilities of the three colours as everybody sees them: ropes, dashes, pulses.
// Every machine moves only the bodies it simulates, so a push is felt at once by whoever gets it.
import { V } from '../util.js';
import { ABILITIES, BLAST, CORE, WEAPONS } from '../weapons/data.js';
import { chestOf, headOf, r2, r3 } from './player.js';
import { Rope } from './rope.js';

const { hook: HOOK, pulse: PULSE } = ABILITIES,
  UP = V(0, 1, 0);
/** share of its height at which a hit still pushes up or down: a shot from a roof must not nail anybody to the floor */
const FLAT = 0.35;
/** the host believes a hook that is so many metres further away than it can be, and a pulse after this share of its time: both may have been on their way */
const TRUST = { far: 4, soon: 0.25 };
/** metres from where one can walk, seconds until somebody up there is told, and until they fall */
const STRAY = { by: 3, high: 2.6, told: 2, most: 7 };
const num = x => Number.isFinite(x);

export const Impact = {
  /** times the usual push of everything that comes from b */
  forceOf: b => (b ? b.traits.force * (b.coreT > 0 ? CORE.force : 1) : 1),
  /** b has hit p by e.w with e.d damage from the direction `dir`: see `hit` in WEAPONS */
  moved(p, b, e, dir) {
    const w = WEAPONS[e.w],
      body = this.bodyOf(p);
    if (!w?.hit || !body?.mv || e.hp <= 0) return;
    const { push = 0, lift = 0, slow, halt = 0 } = w.hit,
      k = Math.min(1, e.d / (w.body * (w.mode === 'charge' ? 1 : w.pellets || 1))) * p.traits.heft * this.forceOf(b);
    if (push)
      body.mv.shove(
        V(dir.x, dir.y * FLAT, dir.z)
          .multiplyScalar(push * k)
          .addScaledVector(UP, lift * k)
      );
    if (slow) body.mv.slow(slow[0], slow[1] * this.forceOf(b));
    if (halt) body.mv.halt = Math.max(body.mv.halt, halt);
  },
  /** something went off at c, thrown or fired by `by` */
  blasted(p, c, ty, by) {
    const { r, push } = BLAST[ty],
      body = this.bodyOf(p);
    if (!p.alive || !push || !body?.mv) return;
    const way = chestOf(p.s).sub(c),
      L = way.length();
    if (L > r + 1) return;
    way.y += 0.7; // off the ground, or the push would end in the soles
    body.mv.shove(way.normalize().multiplyScalar(push * (p === by ? 1.25 : 1) * (1 - 0.75 * (L / (r + 1))) * p.traits.heft * this.forceOf(by)));
  },
  /** host: a stun grenade at p; who threw it is not spared */
  stunAll(p, by, { r, time }) {
    if (!by || this.phase !== 'play') return;
    const from = p.clone().addScaledVector(UP, 0.25);
    for (const v of this.players.values()) {
      if (!v.alive || (v !== by && !this.harms(by, v))) continue;
      const at = chestOf(v.s),
        d = at.distanceTo(from);
      if (d > r || (!this.world.col.los(from, at) && !this.world.col.los(from, headOf(v.s, V())))) continue;
      this.emit({ k: 'stun', t: v.id, b: by.id, s: r2(time * (1 - 0.5 * (d / r)) * (v.sh > 0 ? v.traits.dazzle : 1)) });
    }
  },
  /** where a hook from o along d gets hold, or null: never where nobody could walk below it, that is outside of the map */
  grip(o, d) {
    const h = this.world.col.ray(o, d, HOOK.range);
    if (!h || h.dist < 2.5) return null;
    const n = this.nav.near(h.point);
    if (!n || Math.hypot(n.x - h.point.x, n.z - h.point.z) > 3 || h.point.y - n.y > HOOK.high || n.y - h.point.y > 1.5) return null;
    return h.point.addScaledVector(h.normal, 0.06);
  },
  /** host: nobody stays on a roof or outside of the walls, where neither bots nor bullets are meant to get. First they are told, then it is over */
  stray(p, dt) {
    const { x, y, z } = p.s.p,
      n = p.s.grounded && !this.practice && this.nav.near(p.s.p),
      on = n === false || (n && Math.hypot(n.x - x, n.z - z) < STRAY.by && Math.abs(n.y - y) < STRAY.high);
    if (on) {
      if (p.s.grounded) p.astray = 0;
      return;
    }
    const was = p.astray;
    p.astray += dt;
    if (was < STRAY.told && p.astray >= STRAY.told) this.emit({ k: 'stray', id: p.id, s: STRAY.most - STRAY.told });
    if (p.astray >= STRAY.most) this.kill(p, null, 'fall', false);
  },
  /** the dust a dash leaves behind */
  gust(p, v) {
    const back = V(v.x, 0, v.z).normalize().negate();
    this.fx.smoke(p.clone().setY(p.y + 0.3), back, 5, 0.3, 0.5);
  },
  /** everybody: the ropes in the air. Each player keeps one, also for the moment in which it comes back */
  showRopes(dt) {
    for (const [id, line] of this.lines) if (!this.players.get(id)?.alive) this.slack(line);
    for (const p of this.players.values()) {
      const own = p.id === this.myId,
        r = own ? this.local.rope : p.rope;
      let line = this.lines.get(p.id);
      if (!p.alive || (!r && !line?.at)) continue;
      if (!line) this.lines.set(p.id, (line = { rope: new Rope(this.world.scene), at: null, t: 0, off: -1 }));
      if (r) {
        const from = this.ropeFrom(p);
        Object.assign(line, { at: r.at, off: -1, t: own ? r.t : (this.now() - r.since) / 1000 - r.at.distanceTo(r.from) / HOOK.fly });
        if (line.t > 0) this.reel(p.id, own ? null : from);
      } else line.off = Math.max(0, line.off) + dt;
      if (!line.rope.show({ ...line, from: this.ropeFrom(p), color: this.colorOf(p) }, this.local.cam.position) && !r) line.at = null;
    }
  },
  slack(line) {
    line.at = null;
    line.rope.hide();
  },
  /** where the rope leaves the body of p: out of the fist that holds it, and out of the vest when there is none */
  ropeFrom(p) {
    const own = p.id === this.myId;
    if (own) return this.local.vm.ropeWorld(this.local.cam) || this.local.winch();
    return p.av?.holdRope(!!p.rope) || chestOf(p.s);
  },
  /** the winch runs as long as this is called. pos: where, null for one's own */
  reel(id, pos) {
    this.sound.hold(`reel${id}`, 'ropereel', pos ? { pos, ref: 3, vol: 0.55, keep: 0.1 } : { vol: 0.5, wet: 0.05, keep: 0.1 });
  },
  /** what is heard when a hook flies from `from` to `at`, or is let go of without `at`; own: in the ears of whoever does it */
  ropeHeard(from, at, own) {
    const here = own ? {} : { pos: from, ref: 4 },
      { sound } = this;
    if (!at) return void sound.play('ropeoff', { ...here, vol: 0.7 });
    const delay = at.distanceTo(from) / HOOK.fly;
    sound.play('ropeshot', { ...here, vol: own ? 0.75 : 0.9 });
    sound.play('ropehit', { pos: at, ref: own ? 9 : 5, vol: 1, delay });
    sound.play('ropetight', { ...here, vol: 0.7, delay: delay + 0.03 });
  }
};
export const IMPACT_REQUESTS = {
  /** with p the hook flies there, without it the rope is gone */
  hook(p, m) {
    if (!m.p) return this.emit({ k: 'hook', id: p.id }, p.id);
    const ok = Array.isArray(m.p) && m.p.length === 3 && m.p.every(num) && p.alive && p.kit.t2 === 'hook';
    if (!ok || V(...m.p).distanceTo(p.s.p) > HOOK.range + TRUST.far) return;
    p.safe = 0;
    this.emit({ k: 'hook', id: p.id, p: m.p }, p.id);
  },
  dash(p) {
    if (p.alive && p.kit.t2 === 'dash') this.emit({ k: 'dash', id: p.id }, p.id);
  },
  pulse(p) {
    if (!p.alive || p.kit.t2 !== 'pulse' || this.time < p.pulseT) return;
    p.pulseT = this.time + PULSE.cd * TRUST.soon;
    const near = this.roster.filter(q => q.alive && this.enemy(p, q) && !q.traits.blank && q.s.p.distanceTo(p.s.p) < PULSE.r).map(q => q.id);
    this.emit({ k: 'pulse', id: p.id, p: r3(p.s.p), t: near });
  }
};
export const IMPACT_EVENTS = {
  /** p is where nobody should be, and has s seconds to come back */
  stray(e) {
    if (e.id === this.myId) this.local.hud.tell('Come back down', `${e.s} seconds`);
  },
  hook(e) {
    const p = this.players.get(e.id);
    if (!p) return;
    const held = p.rope,
      from = chestOf(p.s);
    p.rope = e.p ? { at: V(...e.p), from, since: this.now() } : null;
    if (e.p || held) this.ropeHeard(from, p.rope?.at);
  },
  dash(e) {
    const p = this.players.get(e.id);
    if (!p) return;
    this.sound.play('leap', { pos: p.s.p, vol: 0.5, rate: 1.4, ref: 4 });
    this.gust(p.s.p, p.s.v);
  },
  /** t can hardly move or aim for s seconds */
  stun(e) {
    const p = this.players.get(e.t);
    if (!p) return;
    p.stunT = Math.max(p.stunT, this.time + e.s);
    p.stunBy = e.b;
    if (e.b !== e.t) this.supplied(this.players.get(e.b), true);
    this.bodyOf(p)?.stunned?.({ time: e.s, slow: BLAST.stun.stun.slow });
    if (e.b === this.myId && e.t !== e.b) this.local.hud.mark('body', Math.min(1, e.s / 2));
    if (e.t !== this.myId) this.fx.sparks(chestOf(p.s), UP, 14, [1.5, 3, 5], 3);
  },
  /** t: who is close enough to be seen for a while. They notice it */
  pulse(e) {
    const p = this.players.get(e.id);
    if (!p) return;
    for (const id of e.t) p.tags.set(id, this.time + p.traits.mark);
    this.fx.ball(V(...e.p).setY(e.p[1] + 1), PULSE.r, [0.25, 0.7, 1.6], 0.55);
    if (p.id === this.myId) this.local.feel('pulsed', e.t.length);
    else this.sound.play('ping', { pos: p.s.p, vol: 0.8, rate: 0.55, ref: 8, wet: 0.6 });
    if (e.t.includes(this.myId)) this.ui.note(`${p.name} sees you through the walls`);
  }
};
