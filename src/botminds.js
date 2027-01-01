// Who a bot is: how good, and what it is like. Two tables that the head of a bot (bots.js, botarm.js) reads, nothing in here acts.
import { clamp, lerp, pick } from './util.js';
import { PARTS, cleanLoadout, idsOf, randomLoadout } from './game/loadout.js';

/** the difficulties from worst to best. A bot can stand anywhere between two of them, so everything that depends on it is asked with graded() */
export const LEVELS = ['easy', 'normal', 'hard', 'brutal'];
/** a value for every level, and the one for level x in between */
export const graded = (list, x) => {
  const i = clamp(Math.floor(x), 0, list.length - 2);
  return lerp(list[i], list[i + 1], clamp(x - i, 0, 1));
};
/**
 * react  seconds from seeing somebody to the first shot, turn: how fast it turns
 * err    degrees by which the first aim is off, settle: how quickly that gets less
 * head   share of its fights in which it aims at the head
 * fire   times the usual pause between two shots, str: how hard it is to hit on its feet
 */
const SKILL = {
  react: [0.5, 0.3, 0.2, 0.13],
  turn: [5.5, 9, 12.5, 17],
  err: [5.2, 3.1, 1.9, 1.2],
  settle: [1.7, 2.7, 3.8, 5],
  head: [0.08, 0.24, 0.4, 0.58],
  fire: [1.32, 1.1, 1, 1],
  str: [0.5, 0.85, 1, 1.1]
};
/** every number of SKILL for level x, worked out once for each tenth of a level */
const KNOWN = new Map();
export function skillAt(x) {
  const k = Math.round(x * 10);
  if (!KNOWN.has(k)) KNOWN.set(k, Object.fromEntries(Object.entries(SKILL).map(([n, L]) => [n, graded(L, k / 10)])));
  return KNOWN.get(k);
}

/**
 * The adaptive difficulty: one level for everybody who stands against people. It goes up with every bot they bring down and down with every time
 * a bot gets one of them, so it comes to rest where a person makes `lose / win` kills for each death. It is remembered from match to match.
 * mate: bots on the own side never get better than that, or they would win the match by themselves
 */
export const RIVAL = { from: 1, win: 0.05, lose: 0.1, most: 3, mate: 1.2 };

/**
 * What a bot is like. Every one plays by the same rules and with the same keys, only its taste is another.
 * near    times the distance its weapon likes, nerve: how much less likely it is to run for cover than others
 * throws  times the usual wish to throw something
 * flank   share of its longer ways that lead around the side
 * hold    seconds it stays in a good place before it looks for another one, as long as the mode asks for nothing else; see: how far it wants to look from there
 * pri, spe, perks, t2, gear   what it likes to carry; whatever is missing is left to chance
 */
export const NATURES = {
  rusher: {
    near: 0.7,
    nerve: 0.45,
    throws: 0.7,
    flank: 0.1,
    pri: ['mp5', 'vector', 'mp5', 'ak'],
    spe: ['r870', 'aa12', 'r870', 'fusion'],
    perks: 'red',
    gear: ['dash', 'stim', 'hook']
  },
  flanker: {
    near: 0.9,
    nerve: 0.1,
    throws: 0.8,
    flank: 0.65,
    pri: ['mp5', 'vector', 'm4', 'python'],
    spe: ['fusion', 'aa12', 'r870', 'beam'],
    wild: 'ghost',
    gear: ['hook', 'dash', 'pulse']
  },
  soldier: {
    near: 1,
    nerve: 0,
    throws: 1,
    flank: 0.25,
    pri: ['m4', 'ak', 'm16', 'fal', 'm4'],
    spe: ['r870', 'beam', 'fusion', 'm79'],
    gear: ['stim', 'dash', 'pulse']
  },
  marksman: {
    near: 1.25,
    nerve: -0.2,
    throws: 0.5,
    flank: 0.15,
    hold: [7, 14],
    see: 34,
    pri: ['m16', 'fal', 'lever', 'python'],
    spe: ['awm', 'awm', 'beam'],
    perks: 'blue',
    gear: ['mine', 'pulse', 'hook']
  },
  anchor: {
    near: 1.05,
    nerve: -0.1,
    throws: 0.9,
    flank: 0,
    hold: [5, 10],
    see: 20,
    pri: ['m249', 'm249', 'ak', 'fal'],
    spe: ['r870', 'aa12', 'm79'],
    perks: 'green',
    gear: ['mine', 'stim']
  },
  bomber: {
    near: 1,
    nerve: 0.1,
    throws: 2.2,
    flank: 0.2,
    pri: ['m4', 'ak', 'lever'],
    spe: ['m79', 'm79', 'fusion'],
    wild: 'more',
    p3: 'supplier',
    gear: ['mine', 'pulse', 'stim']
  }
};
for (const id in NATURES) NATURES[id].id = id;
/** how often each of them turns up */
const CROWD = ['rusher', 'rusher', 'flanker', 'flanker', 'soldier', 'soldier', 'soldier', 'marksman', 'anchor', 'bomber'];
/** a nature that few of the others have */
export function natureFor(others) {
  const two = [pick(CROWD), pick(CROWD)],
    n = id => others.filter(o => o === id).length;
  return NATURES[n(two[0]) <= n(two[1]) ? two[0] : two[1]];
}
/** chance that a part of a loadout is what its nature likes; a colour of the perks as a whole */
const TASTE = 0.8;
/** a loadout for somebody like that */
export function kitFor(nature) {
  const kit = randomLoadout();
  if (nature.wild && Math.random() < TASTE) kit.wild = nature.wild;
  for (const key of ['pri', 'spe', 'gear']) {
    const part = PARTS.find(p => p.key === key),
      L = part && nature[key]?.filter(id => idsOf(part, kit).includes(id));
    if (L?.length && Math.random() < TASTE) kit[key] = pick(L);
  }
  if (nature.perks && Math.random() < TASTE) {
    const { ids, info } = PARTS.find(p => p.key === 'p1');
    ids.filter(id => info[id].col === nature.perks).forEach((id, i) => (kit['p' + (i + 1)] = id));
  } else if (nature.p3) kit.p3 = nature.p3;
  return cleanLoadout(kit);
}
