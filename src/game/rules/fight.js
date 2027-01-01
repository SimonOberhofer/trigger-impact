// Gunfight: short rounds with one life, and everybody has the same. Every second round all of them get another loadout, a class of one colour with
// it, and both teams play it from both ends of the map. If time runs out, the zone in the middle decides, and then whoever has more left.
import { PERKS, WEAPONS, BONUS } from '../../weapons/data.js';
import { pick } from '../../util.js';
import { lifeOf, randomLoadout } from '../loadout.js';
import { shieldOf } from '../perks.js';
import { crewOf, spotIn } from '../zones.js';
import { ROUNDS, alive, ends } from './rounds.js';

/** seconds for the zone at the end, and for which a team has to have it for itself */
const LAST = 20,
  HOLD = 3;
/** what a round won is called, by how it was won */
const HOW = { out: 'Everybody is down', zone: 'The zone is taken', left: 'More health left' };

/** a loadout by chance with three perks of one colour */
const draw = () => {
  const col = pick(Object.keys(BONUS)),
    perk = slot => pick(Object.keys(PERKS).filter(id => PERKS[id].col === col && PERKS[id].slot === slot));
  return { ...randomLoadout(), p1: perk(1), p2: perk(2), p3: perk(3), wild: 'ghost', col };
};
/** the zone of the map that is equally far from both ends */
const middle = G => {
  const [a, b] = ends(G),
    off = z => Math.abs(z.distanceTo(a) - z.distanceTo(b));
  return G.world.map.zones.reduce((best, z) => (off(z) < off(best) ? z : best));
};
const names = ({ kit, col }) => [kit.pri, kit.spe].map(id => WEAPONS[id]?.name).filter(Boolean).concat(BONUS[col]?.name || []).join(', '); // prettier-ignore

export const FIGHT = {
  ...ROUNDS,
  bare: true,
  /** ms: kit what everybody has, col its colour; ph 'go', 'zone' or 'over' */
  fresh(n) {
    if (n % 2) return {};
    const { col, ...kit } = draw();
    return { kit: lifeOf(this.issue(kit)), col: this.allows(kit.p1) ? col : '' };
  },
  gear() {
    return { ...this.ms.kit };
  },
  home(p) {
    return (p.team + this.ms.n) % 2;
  },
  spots() {
    return this.ms?.ph === 'zone' ? [{ p: middle(this), l: 'A' }] : [];
  },
  changed(old) {
    const { ms } = this;
    if (!old || old.n !== ms.n) {
      if (old) this.rule.sweep.call(this);
      this.setZones();
      if (this.left < this.mode.time - 1) this.ui.news(`Round ${ms.n + 1}`, names(ms));
      else this.ui.begins(ms.n ? `Round ${ms.n + 1}` : this.mode.name, names(ms), 'loadout');
    }
    if (ms.ph === 'zone' && old?.ph !== 'zone') {
      this.setZones();
      this.ui.news('Overtime', 'Take the zone in the middle');
    }
    if (ms.won && old && !old.won) this.ui.round(ms.won[0], HOW[ms.won[1]]);
  },
  tick(dt) {
    const { ms } = this,
      end = (t, how) => this.rule.finish.call(this, t, how);
    if (!ms || this.rule.resting.call(this, dt)) return;
    // a second or so after the start everybody is there
    if (this.roundT > 1.5) {
      const n = [0, 1].map(t => alive(this, t).length);
      if (!n[0] || !n[1]) return end(n[0] ? 0 : 1, 'out');
    }
    if (ms.ph === 'zone') this.rule.hold.call(this, dt, end);
    if (this.left > 0 || this.ms.ph === 'over') return;
    if (ms.ph === 'go') {
      this.left = LAST;
      return this.say({ ph: 'zone' });
    }
    this.left = 0;
    const rest = [0, 1].map(t => alive(this, t).reduce((s, p) => s + (p.hp + p.sh) / (p.traits.health + shieldOf(p)), 0));
    end(rest[0] === rest[1] ? pick([0, 1]) : rest[0] > rest[1] ? 0 : 1, 'left');
  },
  hold(dt, end) {
    const [z] = this.zones,
      [a, b] = crewOf(this, z).map(c => c.length),
      side = b && !a ? 1 : a && !b ? -1 : 0;
    z.x = a && b ? 1 : 0;
    // back to nobody as soon as somebody of the others has it, and slowly when it is left alone
    if (side) z.c = z.c * side < 0 ? 0 : z.c + (side * dt) / HOLD;
    else if (!z.x) z.c -= Math.sign(z.c) * Math.min(Math.abs(z.c), dt / HOLD / 2);
    if (Math.abs(z.c) >= 1) end(z.c > 0 ? 1 : 0, 'zone');
  },
  aim(p, brain) {
    return this.ms.ph === 'zone' ? spotIn(this.zones[0], 1.6) : undefined;
  },
  under() {
    const { ms } = this;
    return ms ? { icon: 'loadout', text: ms.ph === 'zone' ? 'Take the zone' : `Round ${ms.n + 1}, ${names(ms)}` } : '';
  }
};
