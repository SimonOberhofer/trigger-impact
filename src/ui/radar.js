// The radar in the corner: walls, buildings and cover around the player as seen from above, friends, loud enemies, zones and pickups.
import { clamp } from '../util.js';
import { BLOCK, EDGE, FLOOR, LOWER, STAIRS } from '../plans.js';
import { zoneView } from '../game/zones.js';
import { roleOf } from '../game/roles.js';
import { BLUE, RED, WHITE, font } from './dom.js';
/** an ammunition box: green like the light it leaves behind when it is taken */
const AMMO = '#4de666';

/** radius on the screen at size 1, which the style sheet knows as well */
export const RADAR = 66;
/** how many metres it covers: more on a large map */
const SEES = [26, 36];

/** how bright the kinds of cells of a plan are, see plans.js */
const LIGHT = { [FLOOR]: 0.17, [STAIRS]: 0.3, [LOWER]: 0.07, [BLOCK]: 0.03, [EDGE]: 0.62 };

/** the picture of one floor */
function paint({ w, h, cells }) {
  const c = document.createElement('canvas'),
    x = c.getContext('2d'),
    img = x.createImageData((c.width = w), (c.height = h));
  for (let i = 0; i < cells.length; i++) {
    img.data.fill(255, i * 4, i * 4 + 3);
    img.data[i * 4 + 3] = (LIGHT[cells[i]] ?? 0) * 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}

export class Radar {
  constructor({ cam, game, local }) {
    Object.assign(this, { cam, game, local });
  }
  /** the plan of the floor the player is on; whoever jumps or walks up stairs does not make it flicker */
  planAt(y) {
    this.meet(this.game.nav);
    const off = p => Math.abs(p.y - y),
      best = this.plans.reduce((a, b) => (off(b) < off(a) ? b : a));
    if (!this.plan || (off(best) < off(this.plan) - 0.5 && this.local.mv.grounded)) this.plan = best;
    return this.plan;
  }
  /** another map */
  meet(nav) {
    if (this.nav === nav) return;
    this.nav = nav;
    this.plans = nav.plans.map(p => ({ ...p, c: paint(p) }));
    this.plan = null;
  }
  /** all floors before the match */
  prepare() {
    this.meet(this.game.nav);
  }
  /** the beam of a UAV going round */
  sweep(x, cx, cy, r) {
    const a = performance.now() * 0.003;
    x.fillStyle = WHITE;
    for (let i = 0; i < 6; i++) {
      x.globalAlpha = 0.16 - i * 0.025;
      x.beginPath();
      x.moveTo(cx, cy);
      x.arc(cx, cy, r, a - (i + 1) * 0.16, a - i * 0.16);
      x.fill();
    }
    x.globalAlpha = 1;
  }
  /** nothing but noise: an enemy Counter-UAV */
  static(x, cx, cy, r, u) {
    x.save();
    x.beginPath();
    x.arc(cx, cy, r, 0, 7);
    x.clip();
    x.fillStyle = WHITE;
    for (let i = 0; i < 46; i++) {
      x.globalAlpha = 0.1 + Math.random() * 0.35;
      x.fillRect(cx + (Math.random() * 2 - 1) * r, cy + (Math.random() * 2 - 1) * r, (4 + Math.random() * 20) * u, 1.6 * u);
    }
    x.restore();
  }
  draw(x, { H, u }, me) {
    const G = this.game,
      { bounds } = G.world.map,
      r = RADAR * this.local.set.radar * u,
      cx = 40 * u + r,
      cy = H - 40 * u - r,
      yaw = this.local.yaw,
      R = clamp(Math.hypot(bounds.x, bounds.z) * 0.68, ...SEES),
      at = me.s.p;
    x.globalAlpha = 1;
    x.fillStyle = 'rgba(8,8,9,.5)';
    x.beginPath();
    x.arc(cx, cy, r, 0, 7);
    x.fill();
    const plan = this.planAt(at.y),
      k = (r * 0.93) / R;
    x.save();
    x.clip();
    x.translate(cx, cy);
    x.rotate(yaw);
    x.scale(k, k);
    x.drawImage(plan.c, -plan.X - at.x, -plan.Z - at.z, 2 * plan.X, 2 * plan.Z);
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,.24)';
    x.lineWidth = 1.2 * u;
    x.beginPath();
    x.arc(cx, cy, r, 0, 7);
    x.moveTo(cx + r * 0.5, cy);
    x.arc(cx, cy, r * 0.5, 0, 7);
    x.stroke();
    const f = this.cam.aspect > 1.2 ? 0.82 : 0.6;
    x.fillStyle = 'rgba(255,255,255,.07)';
    x.beginPath();
    x.moveTo(cx, cy);
    x.arc(cx, cy, r, -Math.PI / 2 - f, -Math.PI / 2 + f);
    x.fill();
    const pt = (p, c, s, dy) => {
      const dx = p.x - me.s.p.x,
        dz = p.z - me.s.p.z,
        L = Math.hypot(dx, dz),
        k = Math.min(1, L / R) * r * 0.93,
        a = Math.atan2(dx, -dz) + yaw;
      const px = cx + Math.sin(a) * k,
        py = cy - Math.cos(a) * k;
      pt.x = px;
      pt.y = py;
      x.fillStyle = c;
      x.beginPath();
      if (dy > 2) {
        x.moveTo(px, py - s * 1.3);
        x.lineTo(px + s * 1.1, py + s);
        x.lineTo(px - s * 1.1, py + s);
      } else if (dy < -2) {
        x.moveTo(px, py + s * 1.3);
        x.lineTo(px + s * 1.1, py - s);
        x.lineTo(px - s * 1.1, py - s);
      } else x.arc(px, py, s, 0, 7);
      x.fill();
    };
    // ammunition only shows for whoever is running out of it
    for (const k of G.picks.values())
      if ((k.y !== 'brick' || this.local.need > 0.5) && k.p.distanceTo(me.s.p) < R * 1.6)
        pt(k.p, k.y === 'tag' ? G.side(k.team).color : k.y === 'brick' ? AMMO : WHITE, (k.y === 'brick' ? 2.4 : 3) * u, 0);
    for (const q of zoneView(G)) {
      pt(q.z.p, q.own, 7.5 * u, 0);
      const { x: zx, y: zy } = pt;
      x.font = font(900, 11 * u);
      x.textAlign = 'center';
      x.fillStyle = '#0b0b0c';
      x.fillText(q.l, zx, zy + 4 * u);
    }
    for (const m of G.pings) {
      const c = m.foe ? RED : WHITE,
        wave = (m.t * 1.4) % 1;
      pt(m.p, c, 2.6 * u, 0);
      x.globalAlpha = 1 - wave;
      x.strokeStyle = c;
      x.lineWidth = 1.5 * u;
      x.beginPath();
      x.arc(pt.x, pt.y, (3 + 8 * wave) * u, 0, 7);
      x.stroke();
      x.globalAlpha = 1;
    }
    const n = performance.now(),
      seen = me.alive ? G.radarOf(me) : '';
    if (seen === 'uav') this.sweep(x, cx, cy, r);
    for (const g of G.gadgets.values())
      if (!G.enemy(me, g) && g.s.p.distanceTo(me.s.p) < R) {
        x.globalAlpha = 0.6;
        pt(g.s.p, BLUE, 2.6 * u, 0);
        x.globalAlpha = 1;
      }
    const how = G.custom('radar'),
      brisk = 6.8 * G.custom('speed');
    if (me.alive)
      for (const p of G.players.values()) {
        if (p === me || !p.alive) continue;
        const en = G.enemy(me, p),
          d = p.s.p.distanceTo(me.s.p);
        if (!en) {
          pt(p.s.p, BLUE, 3.6 * u, p.s.p.y - me.s.p.y);
          continue;
        }
        if (seen === 'jam' || (how !== 'loud' && !roleOf(p).marked && (how === 'never' || !seen))) continue;
        // walking stays off the radar, sprinting, sliding, jumping and shooting do not
        const loud =
          roleOf(p).marked || (!G.unseen(p) && (seen || Math.hypot(p.s.v.x, p.s.v.z) > brisk || Math.abs(p.s.v.y) > 3 || n - p.spotT < 900));
        if (loud) p.rad = n;
        const a = 1 - (n - (p.rad || 0)) / 900;
        if (a > 0 && (seen || roleOf(p).marked || d < R)) {
          x.globalAlpha = a;
          pt(p.s.p, RED, 4 * u, p.s.p.y - me.s.p.y);
          x.globalAlpha = 1;
        }
      }
    if (seen === 'jam') this.static(x, cx, cy, r, u);
    x.fillStyle = WHITE;
    x.beginPath();
    x.moveTo(cx, cy - 5 * u);
    x.lineTo(cx + 4 * u, cy + 4 * u);
    x.lineTo(cx - 4 * u, cy + 4 * u);
    x.fill();
  }
}
