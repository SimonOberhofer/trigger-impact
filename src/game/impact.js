// What hits and blasts do to a body besides the damage, and the abilities of the three colours as everybody sees them: ropes, dashes, pulses.
// Every machine moves only the bodies it simulates, so a push is felt at once by whoever gets it.
import { V } from '../util.js';
import { ABILITIES, BLAST, CORE, WEAPONS } from '../weapons/data.js';
import { chestOf, headOf, r2, r3 } from './player.js';
import { Rope } from './rope.js';
import { WIDE } from '../nav.js';

const { hook: HOOK, pulse: PULSE } = ABILITIES,
  UP = V(0, 1, 0);
/** the host believes a hook that is so many metres further away than it can be, and a pulse after this share of its time: both may have been on their way */
const TRUST = { far: 4, soon: 0.25 };
/** metres beyond the edges of the map that still belong to it, seconds somebody out there has to come back; and how far from where one can walk somebody
 *  is still on foot, to the side and up */
const STRAY = { by: 1.5, back: 6 },
  FOOT = { by: 3, high: 2.6 };
const num = x => Number.isFinite(x);

export const Impact = {
  /** times the usual for everything that b does to a body: the push of blasts, and how long a hit slows */
  forceOf: b => (b ? b.traits.force * (b.coreT > 0 ? CORE.force : 1) : 1),
  /** b has hit p by e.w: see `hit` in WEAPONS. A bullet never pushes: Simon wants nobody moved by a weapon */
  moved(p, b, e) {
    const { slow, halt = 0 } = WEAPONS[e.w]?.hit || {},
      { mv } = this.bodyOf(p) || {},
      k = this.forceOf(b);
    if (!mv || e.hp <= 0) return;
    if (slow) mv.slow(slow[0], slow[1] * k);
    if (halt) mv.halt = Math.max(mv.halt, halt * k);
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
  /** where a hook from o along d gets hold, and n away from what it holds on to, or null: not outside of the map, and not higher above the ground than it may */
  grip(o, d) {
    const h = this.world.col.ray(o, d, HOOK.range);
    if (!h || h.dist < 2.5 || this.outside(h.point)) return null;
    const n = this.nav.near(h.point, WIDE);
    if (!n || h.point.y - n.y > (this.mode.low ? FOOT.high : HOOK.high) || n.y - h.point.y > 1.5) return null;
    return { at: h.point.addScaledVector(h.normal, 0.06), n: h.normal.clone() };
  },
  outside(p) {
    const { x, z } = this.world.map.bounds;
    return Math.abs(p.x) > x + STRAY.by || Math.abs(p.z) > z + STRAY.by;
  },
  /** the ground at p that everybody can walk to, null on roofs and the like */
  footing(p) {
    const n = this.nav.near(p);
    return n && Math.hypot(n.x - p.x, n.z - p.z) < FOOT.by && Math.abs(n.y - p.y) < FOOT.high ? n : null;
  },
  /** host: a roof belongs to the map like any other place. Whoever is outside of it sees how long there is to come back, and only then it is over. In a
   *  mode that stays `low` this goes for roofs, too */
  stray(p, dt) {
    const out = !this.practice && this.outside(p.s.p),
      up = !out && this.mode.low && !this.practice && (p.s.grounded ? !this.footing(p.s.p) : p.astray > 0);
    if (!out && !up) {
      if (p.astray) this.emit({ k: 'stray', id: p.id, s: 0 });
      p.astray = 0;
      return;
    }
    if (!p.astray) this.emit({ k: 'stray', id: p.id, s: STRAY.back, up });
    p.astray += dt;
    if (p.astray > STRAY.back) this.kill(p, null, 'fall', false);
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
  /** id is outside of the map, or up where the mode allows nobody, and has s seconds to come back; 0: is back */
  stray(e) {
    const p = this.players.get(e.id);
    if (p) p.away = e.s ? { till: this.time + e.s, up: e.up } : null;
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
