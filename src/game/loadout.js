// Loadouts: what they are made of, and the five a player has at hand.
import { ABILITIES, BONUS, DEFAULT_LOADOUT, HEAVY, PERKS, PRIMARY, SPECIAL, STREAKS, THROWS, TIERS, WEAPONS, WILDS } from '../weapons/data.js';
import { pick } from '../util.js';
import { isOpen } from './levels.js';

const thrown = slot => Object.keys(THROWS).filter(id => THROWS[id].slot === slot);
/** The parts of a loadout in the order of the menu: key in every message and setting, heading, what there is to choose from
    and where that is described. life: it counts for a whole life, and everybody has to know it. alike: parts with the same
    word never hold the same thing. more: what a wildcard lets in as well, and what that is called. A new part is one more line here; menu, storage, network and bots go through this list. */
export const PARTS = [
  { key: 'pri', name: 'Primary', ids: PRIMARY, info: WEAPONS, life: true, alike: 'gun' },
  { key: 'spe', name: 'Special', ids: SPECIAL, more: PRIMARY, moreName: 'Primary', info: WEAPONS, life: true, alike: 'gun' },
  { key: 't1', name: 'Lethal', ids: thrown(0), info: THROWS, life: true, alike: 'throw' },
  { key: 't2', name: 'Tactical', ids: thrown(1), more: thrown(0), moreName: 'Lethal', info: THROWS, life: true, alike: 'throw' },
  { key: 'ab', name: 'Ability', ids: Object.keys(ABILITIES).filter(id => !ABILITIES[id].role), info: ABILITIES, life: true },
  ...[1, 2, 3].map(n => ({ key: 'p' + n, name: 'Perk ' + n, ids: Object.keys(PERKS).filter(id => PERKS[id].slot === n), info: PERKS, life: true })),
  { key: 'wild', name: 'Wildcard', ids: Object.keys(WILDS), info: WILDS, life: true },
  ...TIERS.map((kills, i) => ({
    key: 's' + (i + 1),
    name: `${kills} Kills`,
    ids: Object.keys(STREAKS).filter(id => STREAKS[id].tier === i),
    info: STREAKS,
    streak: true
  }))
];
/** what nobody has to choose: only to look at, on the page of the part `on` */
export const EXTRAS = [
  { on: 'spe', name: 'Always with you', ids: ['knife'], info: WEAPONS },
  { on: 'spe', name: 'Found in a match', ids: [HEAVY], info: WEAPONS }
];
/** the things to choose from for a part of m, in groups that share a heading: [{ name, ids, col }] */
export function groupsOf(part, m) {
  if (part.info === PERKS) return Object.keys(BONUS).map(col => ({ col, ids: part.ids.filter(id => PERKS[id].col === col) }));
  const more = opened(part, m);
  return [{ name: more ? part.name : '', ids: part.ids }, ...(more ? [{ name: part.moreName, ids: part.more }] : [])];
}
/** what everybody starts with: a mixed one, one for every colour, whose perks are open from the start, and another mixed one */
const KITS = [
  { name: 'Assault', ...DEFAULT_LOADOUT },
  {
    name: 'Rusher',
    pri: 'vector',
    spe: 'r870',
    t1: 'fire',
    t2: 'flash',
    ab: 'hook',
    p1: 'sledge',
    p2: 'quickdraw',
    p3: 'snap',
    wild: 'ghost',
    s1: 'uav',
    s2: 'slam',
    s3: 'drive'
  },
  {
    name: 'Marksman',
    pri: 'm16',
    spe: 'awm',
    t1: 'sticky',
    t2: 'smoke',
    ab: 'shield',
    p1: 'sense',
    p2: 'hush',
    p3: 'blank',
    wild: 'ghost',
    s1: 'jam',
    s2: 'strike',
    s3: 'sentry'
  },
  {
    name: 'Breacher',
    pri: 'ak',
    spe: 'aa12',
    t1: 'grenade',
    t2: 'stun',
    ab: 'shield',
    p1: 'glide',
    p2: 'move',
    p3: 'unshaken',
    wild: 'ghost',
    s1: 'ammo',
    s2: 'slam',
    s3: 'drone'
  },
  {
    name: 'Duelist',
    pri: 'python',
    spe: 'lever',
    t1: 'grenade',
    t2: 'stun',
    ab: 'hook',
    p1: 'butcher',
    p2: 'mend',
    p3: 'snap',
    wild: 'both',
    s1: 'jam',
    s2: 'crate',
    s3: 'drive'
  }
];
export const NAME_LENGTH = 12;

const opened = ({ key, more }, m) => !!more && WILDS[m?.wild]?.opens === key,
  /** what decides about the others */
  RULES = PARTS.filter(p => p.info === WILDS || p.info === PERKS);
/** the name of the perk in m that does not allow `id` beside it, if there is one */
export const barOf = (id, m) => PERKS[RULES.map(({ key }) => m?.[key]).find(k => PERKS[k]?.bars?.includes(id))]?.name;
/** what there is to choose from for a part of m: with the wildcard that opens it also its `more`, without what a perk bars */
export const idsOf = (part, m) => (opened(part, m) ? [...part.ids, ...part.more] : part.ids).filter(id => !barOf(id, m));
/** only the parts of a loadout, unknown ones and whatever is there twice replaced; for everything from the network or from storage.
    may: what is allowed at all (see custom.js); a part for which nothing is left stays empty */
export function cleanLoadout(m, may = () => true) {
  const kit = {};
  for (const part of new Set([...RULES, ...PARTS])) {
    const alike = PARTS.filter(q => part.alike && q.alike === part.alike && q !== part),
      ids = idsOf(part, kit).filter(id => may(id) && !alike.some(q => kit[q.key] === id)),
      own = m?.[part.key],
      // something of the same sort comes in its place, and rather nothing that another part asks for
      rest = [DEFAULT_LOADOUT[part.key], ...(part.more?.includes(own) ? part.more : []), ...ids];
    kit[part.key] = [own, ...rest.filter(id => !alike.some(q => m?.[q.key] === id)), ...rest].find(id => ids.includes(id)) ?? '';
  }
  return kit;
}
/** what somebody of this level carries of the loadout m: what is still locked has the starting part in its place, or another open one.
    free: what nobody asks a level for, see custom.js. The loadout itself stays as it was chosen, so all of it comes back with the levels */
export const played = (m, level, free = () => false) => cleanLoadout(m, id => isOpen(id, level) || free(id));
/** m with something else in one part. Whatever has it already gets what was here in return */
export function withPart(m, key, id) {
  const { alike } = PARTS.find(p => p.key === key),
    other = alike && PARTS.find(p => p.alike === alike && p.key !== key && m[p.key] === id);
  return cleanLoadout({ ...m, ...(other && { [other.key]: m[key] }), [key]: id });
}
export function randomLoadout() {
  const m = {};
  // Draw without replacement. Repairing duplicates afterwards would favour the defaults.
  for (const part of [...PARTS].reverse()) {
    const ids = idsOf(part, m);
    m[part.key] = pick(part.alike ? ids.filter(id => !PARTS.some(q => q.alike === part.alike && m[q.key] === id)) : ids);
  }
  return cleanLoadout(m);
}
export const sameLoadout = (a, b) => PARTS.every(({ key }) => a[key] === b[key]);

/** what older versions have saved: the ultimate is the streak of its tier, and every perk goes to the slot it belongs to */
const upgrade = m => {
  if (!m) return m;
  const perks = [m.p1, m.p2, m.p3].filter(id => PERKS[id]),
    sorted = Object.fromEntries(perks.toReversed().map(id => ['p' + PERKS[id].slot, id]));
  return { ...(STREAKS[m.ult] && { ['s' + (STREAKS[m.ult].tier + 1)]: m.ult }), ...m, ...(perks.length && { p1: '', p2: '', p3: '' }), ...sorted };
};

/** the five loadouts out of storage; raw may be anything. Before there were five, the settings held the parts of a single one */
export function readKits(raw) {
  const kits = KITS.map((kit, i) => {
    const own = raw.kits?.[i],
      name = typeof own?.name === 'string' ? own.name.trim().slice(0, NAME_LENGTH) : '';
    return { name: name || kit.name, ...cleanLoadout(own ? { ...kit, ...upgrade(own) } : kit) };
  });
  const old = cleanLoadout(upgrade(raw));
  if (!raw.kits && raw.pri && !sameLoadout(old, kits[0])) kits[0] = { name: 'Custom', ...old };
  return kits;
}
/** the loadout a player has chosen, from the settings */
export const kitOf = set => set.kits[set.kit];
/** what counts for a whole life, out of a loadout or an event */
export const lifeOf = m => Object.fromEntries(PARTS.filter(p => p.life).map(({ key }) => [key, m[key]]));
