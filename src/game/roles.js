// Some modes have players who are not like the others. What makes them different is numbers here, and nothing asks for the mode.
import { shieldOf, traitsOf } from './perks.js';
import { lifeOf } from './loadout.js';

/**
 * gear    what a life starts with, instead of the own loadout; no streaks
 * ab      its ability instead of the one everybody has, '' for none
 * speed   times the usual one, size: of the body and of what hits it
 * traits  what is not as in TRAITS, tough: how much health and shield are worth, by the number of enemies (LIFE is the usual)
 * regen   false: the health does not come back by itself
 * endless no end of ammunition, because they cannot pick any up
 * marked  everybody knows where they are
 */
const ROLES = {
  infected: { name: 'Infected', gear: { pri: 'knife', t1: 'dagger' }, ab: 'dash', speed: 1.16, traits: { plates: 0, heft: 0.35 }, tough: () => 240 },
  juggernaut: {
    name: 'Juggernaut',
    gear: { pri: 'm249' },
    ab: '',
    speed: 0.94,
    size: 1.28,
    tough: n => 750 + 375 * n,
    regen: false,
    endless: true,
    traits: { hand: false, kill: 1, help: 0, heft: 0.2 },
    marked: true
  }
};
const NONE = {};
export const roleOf = p => ROLES[p.role] || NONE;
/** the ability is nobody's choice: everybody has the grapple, except for a role with one of its own */
export const abilityOf = p => roleOf(p).ab ?? 'hook';

export const Roles = {
  /** everybody: from now on p is that, '' for nobody special */
  become(p, r = '') {
    p.role = ROLES[r] ? r : '';
    p.s.big = roleOf(p).size || 1;
  },
  /** host: in the middle of a life, with everything that belongs to it */
  turn(p, r) {
    this.become(p, r);
    this.emit({ k: 'role', id: p.id, r, ...this.gear(p) });
  },
  /** everybody: what p has in this life */
  outfit(p, kit) {
    p.kit = { ...kit, ab: abilityOf(p) };
    p.traits = traitsOf(kit, this.altered, roleOf(p).traits);
  },
  /** everybody: what p has from now on, out of an event of the host */
  equipped(p, e) {
    this.outfit(p, lifeOf(e));
    this.setStreaks(p, e);
    p.s.weapon = e.pri;
  },
  /** what damage is worth on somebody with a role */
  thick(p) {
    const { tough } = roleOf(p);
    return tough ? (p.traits.health + shieldOf(p)) / tough(this.roster.filter(q => this.enemy(p, q)).length) : 1;
  }
};
export const ROLE_EVENTS = {
  /** p is somebody else all of a sudden */
  role(e) {
    const p = this.players.get(e.id);
    if (!p) return;
    this.become(p, e.r);
    this.equipped(p, e);
    p.hp = p.traits.health;
    p.sh = shieldOf(p);
    this.fx.spawnIn(p.s.p, this.rgb(p));
    this.bodyOf(p)?.arm(p.kit);
    this.recolor();
  }
};
