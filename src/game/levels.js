// Levels: what a match gives, how long the way to the next level is, and which part of the loadout opens where. The database works
// with the same numbers (supabase/migrations), test/progress.mjs compares the two.
import { DEFAULT_LOADOUT } from '../weapons/data.js';

export const TOP_LEVEL = 50;
/** XP are the points of the match and something for staying to the end and for winning. `end` also evens out the modes: short matches bring few
 *  points, but there are more of them in an hour. alone: how much of it counts without another human */
export const XP = { end: 500, win: 250, alone: 0.5 };
export const xpOf = ({ pts, done, win, humans }) => Math.round((pts + (done ? XP.end + (win ? XP.win : 0) : 0)) * (humans ? 1 : XP.alone));

/** XP from this level to the next: one match at first, and every step a little longer. With other people a match brings about 3500 XP in the
 *  modes with kills in one go and about 2400 in the ones with rounds (measured with bots, eight in a match), so level 10 takes about 6 of them and
 *  level 50 about 110 */
const FIRST = 1000,
  MORE = 240;
const stepOf = level => FIRST + MORE * (level - 1);
/** XP at which a level begins */
export const startOf = level => (level - 1) * FIRST + (MORE * (level - 1) * (level - 2)) / 2;
/** { level, into: XP since it began, need: XP it takes; 0 at the top } */
export function levelOf(xp) {
  let level = 1;
  while (level < TOP_LEVEL && xp >= startOf(level + 1)) level++;
  return { level, into: xp - startOf(level), need: level < TOP_LEVEL ? stepOf(level) : 0 };
}

/** The level at which a part opens; what is not in here is open from the start. A part that is live only ever moves to a lower level,
 *  or somebody would lose what they have earned. The last level belongs to the biggest streak in the game */
export const OPENS = {
  flash: 2,
  mp5: 3,
  jam: 4,
  awm: 5,
  mend: 6,
  ak: 7,
  butcher: 8,
  crate: 9,
  spotter: 10,
  m16: 11,
  fire: 12,
  suit: 13,
  aa12: 14,
  both: 15,
  smoke: 16,
  python: 17,
  ammo: 18,
  dagger: 19,
  m79: 20,
  supplier: 22,
  fal: 24,
  slam: 27,
  drill: 30,
  vector: 32,
  sentry: 35,
  m249: 38,
  lever: 41,
  ghost: 43,
  beam: 46,
  fusion: 48,
  drive: 50
};
for (const id of Object.values(DEFAULT_LOADOUT)) if (OPENS[id]) throw new Error('everybody starts with ' + id);
export const opensAt = id => OPENS[id] || 1;
export const isOpen = (id, level) => opensAt(id) <= level;
/** what the levels after `from` up to and with `to` have opened */
export const openedBetween = (from, to) => Object.keys(OPENS).filter(id => OPENS[id] > from && OPENS[id] <= to);
/** emblems there are; after the last one the number goes on and the emblem stays */
export const PRESTIGES = 10;
