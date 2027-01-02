// The arm shield: who has one up, what it stops, and how everybody sees and hears it. When it goes up and down is the business of its owner
// (soldier/ability.js), what it has caught that of the host.
import { V, clamp, dirFrom } from '../util.js';
import { ABILITIES, BLASTS, LIFE, PLATES, WEAPONS } from '../weapons/data.js';
import { PANE, wardMesh } from '../weapons/ward.js';
import { shieldOf } from './perks.js';
import { chestOf, onBody, r2 } from './player.js';

const { shield: SHIELD } = ABILITIES,
  UP = V(0, 1, 0),
  /** seconds in which it opens, and in which it is gone again */
  OPEN = 0.16,
  SHUT = 0.14,
  /** the owner looks through it all the time: so much of it is left for them */
  OWN = 0.42,
  OURS = [0.35, 1.2, 3.2],
  THEIRS = [3.4, 0.5, 0.35],
  /** the host allows the next one after this share of its time, and takes one down that has been up for so many seconds too long */
  TRUST = { soon: 0.25, late: 0.6 },
  /** steeper than this nothing is stopped: a shot from a roof goes over it */
  STEEP = 0.8;
/** what it stops: every bullet, also those of sentries and drones */
const STOPS = new Set([...Object.keys(WEAPONS).filter(id => id !== 'knife' && !BLASTS.has(id)), 'sentry', 'drone']);

export const Ward = {
  /** does the shield of v stop a hit by w that flies along d? */
  wards(v, w, d) {
    if (!v.ward || v.gadget || !STOPS.has(w) || Math.abs(d.y) > STEEP) return false;
    const f = dirFrom(v.s.yaw, 0);
    return -(d.x * f.x + d.z * f.z) > Math.cos((SHIELD.arc * Math.PI) / 180) * Math.hypot(d.x, d.z);
  },
  /** host: a hit that got no further than the shield. Enough of them make a plate, as long as there is room for one */
  block(v, by, d, q, at) {
    const all = v.ward.took + Math.min(d, LIFE),
      n = Math.floor(all / SHIELD.plate);
    v.ward.took = all - n * SHIELD.plate;
    v.sh = Math.min(Math.max(v.sh, shieldOf(v)), v.sh + n * PLATES.hp);
    this.emit({ k: 'block', t: v.id, b: by.id, sh: Math.round(v.sh), ...(n && { n }), q: q.map(r2), ...(at && { p: onBody(at) }) });
  },
  /** everybody: a hit by something that flies along d shows on the shield of v */
  struckWard(v, at, d, own) {
    const pane = this.panes.get(v.id),
      f = dirFrom(v.s.yaw, 0),
      to = at.clone().sub(v.s.p),
      // from the body back to where it came through the pane
      back = Math.max(0, PANE.r - (to.x * f.x + to.z * f.z)) / Math.max(0.3, -(d.x * f.x + d.z * f.z)),
      p = at.clone().addScaledVector(d, -back);
    if (pane) pane.hit.set((d.x * f.z - d.z * f.x) * back * -1, clamp(p.y - v.s.p.y, PANE.from, PANE.to) - (PANE.from + PANE.to) / 2, 0);
    this.fx.sparks(p, d.clone().negate(), 7, this.sideOf(v), 4, 0.025, 0.3);
    this.sound.play('shieldhit', own ? { vol: 0.5, rate: 0.72, wet: 0.1 } : { pos: p, vol: 0.55, rate: 0.72, ref: 4 });
  },
  sideOf(p) {
    return this.me && this.enemy(this.me, p) ? THEIRS : OURS;
  },
  stepWards(dt) {
    for (const p of this.players.values()) {
      const w = p.ward;
      if (!w) continue;
      w.t += dt;
      if (!p.alive) p.ward = null;
      else if (this.isHost && w.t > SHIELD.most + TRUST.late) this.emit({ k: 'ward', id: p.id });
    }
  },
  /** everybody: all the shields there are, with the ones that are just going out */
  showWards(dt) {
    const film = !!this.replay.clip || this.winners.on;
    for (const p of this.players.values()) if (p.ward && !this.panes.has(p.id)) this.panes.set(p.id, this.newPane());
    for (const [id, pane] of this.panes) {
      const p = this.players.get(id);
      if (!p || (!p.ward && pane.up <= 0)) {
        this.dropPane(pane);
        this.panes.delete(id);
        continue;
      }
      this.showPane(pane, p.s, !!p.ward, this.sideOf(p), id === this.myId, dt);
      pane.m.visible = !film;
    }
  },
  newPane() {
    const m = wardMesh();
    this.world.scene.add(m);
    return { m, up: 0, full: 0, hit: m.material.uniforms.hit.value };
  },
  dropPane({ m }) {
    this.world.scene.remove(m);
    m.material.dispose();
  },
  /** s: of whoever holds it, on: is it up, own: seen out of their eyes */
  showPane(pane, s, on, color, own, dt) {
    const { m, hit } = pane,
      u = m.material.uniforms;
    pane.up = clamp(pane.up + (on ? dt / OPEN : -dt / SHUT), 0, 1);
    hit.z += dt;
    u.up.value = pane.up;
    pane.full = Math.max(0, pane.full - dt * 1.6);
    u.full.value = pane.full;
    u.near.value = own ? OWN : 1;
    u.color.value.setRGB(...color);
    m.position.copy(s.p).addScaledVector(UP, -0.45 * s.crouch);
    m.rotation.y = s.yaw;
  }
};
export const WARD_REQUESTS = {
  /** with on it goes up, without it is put away */
  ward(p, m) {
    if (!m.on) return void (p.ward && this.emit({ k: 'ward', id: p.id }));
    if (!p.alive || p.kit.ab !== 'shield' || p.ward || this.phase !== 'play' || (this.time < p.wardT && !this.practice)) return;
    p.wardT = this.time + SHIELD.cd * TRUST.soon;
    p.safe = 0;
    this.emit({ k: 'ward', id: p.id, on: 1 });
  }
};
export const WARD_EVENTS = {
  ward(e) {
    const p = this.players.get(e.id);
    if (!p) return;
    p.ward = e.on ? { t: 0, took: 0 } : null;
    if (p.id !== this.myId) this.sound.play('platein', { pos: chestOf(p.s), vol: e.on ? 0.8 : 0.4, rate: e.on ? 1.25 : 0.9, ref: 5 });
  },
  /** the shield of t has caught a hit of b, and with n it has made plates of what it caught: sh is the shield they have by now */
  block(e) {
    const p = this.players.get(e.t);
    if (!p) return;
    const own = p.id === this.myId,
      d = V(...e.q),
      at = e.p ? V(...e.p).add(p.s.p) : chestOf(p.s);
    p.sh = e.sh;
    if (e.b !== this.myId || !this.local.sawBlock()) this.struckWard(p, at, d, own);
    if (!e.n) return;
    const pane = this.panes.get(p.id);
    if (pane) pane.full = 1;
    if (own) this.local.feel('caughtPlate');
    else this.sound.play('platein', { pos: at, vol: 0.5, ref: 4 });
  }
};
