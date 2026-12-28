// The player card: a banner, an emblem and a title, and what each of them asks for. How they look is in ui/ranks.js and ui/banners.js.
// What is worn is only ids, so whoever receives a card needs nothing but these tables.
import { WEAPONS } from '../weapons/data.js';
import { PRESTIGES, TOP_LEVEL, levelOf } from './levels.js';
import { MEDALS } from './medals.js';

/**
 * by: how it is earned, one of
 * level: n; prestige: n; medal: [id, how many]; kills: [weapon, how many]. Without it everybody has it.
 * The first of each table is what somebody wears who has chosen nothing. The levels are the ones at which no part of the loadout
 * opens (OPENS in levels.js), so that every level brings something.
 */
export const BANNERS = {
  plain: { name: 'Plain' },
  lines: { name: 'Double Line', by: { level: 21 } },
  hazard: { name: 'Keep Out', by: { level: 25 } },
  vents: { name: 'Hot Air', by: { level: 28 } },
  shrapnel: { name: 'Shrapnel', by: { level: 31 } },
  range: { name: 'Zeroed In', by: { level: 34 } },
  tread: { name: 'Tread Plate', by: { level: 37 } },
  tracer: { name: 'Tracer Fire', by: { level: 42 } },
  steel: { name: 'Cut Steel', by: { level: 47 } },
  tally: { name: 'Keeping Count', by: { medal: ['multi5', 5] } },
  skulls: { name: 'Heads Up', by: { medal: ['headshot', 250] } },
  through: { name: 'Through and Through', by: { medal: ['collateral', 25] } },
  crowns: { name: 'Long May It Last', by: { medal: ['untouchable', 10] } },
  p1: { name: 'First Cut', by: { prestige: 1 } },
  p2: { name: 'Both Barrels', by: { prestige: 2 } },
  p3: { name: 'Black Stone', by: { prestige: 3 } },
  p4: { name: 'Crossed Blades', by: { prestige: 4 } },
  p5: { name: 'Open Wings', by: { prestige: 5 } },
  p6: { name: 'Gold Rush', by: { prestige: 6 } },
  p7: { name: 'North Star', by: { prestige: 7 } },
  p8: { name: 'Full Plumage', by: { prestige: 8 } },
  p9: { name: 'Eclipse', by: { prestige: 9 } },
  p10: { name: 'Impact', by: { prestige: 10 } }
};

/** `own` always follows the prestige: nothing at first, then the emblem of it. The others are for whoever liked an earlier one more */
export const EMBLEMS = {
  own: { name: 'My Prestige' },
  ...Object.fromEntries(Array.from({ length: PRESTIGES }, (_, i) => ['p' + (i + 1), { name: 'Prestige ' + (i + 1), by: { prestige: i + 1 } }]))
};

export const TITLES = {
  none: { name: 'No Title' },
  regular: { name: 'Regular', by: { level: 23 } },
  still: { name: 'Still Here', by: { level: 26 } },
  news: { name: 'Bad News', by: { level: 29 } },
  problem: { name: 'Known Problem', by: { level: 33 } },
  rules: { name: 'House Rules', by: { level: 36 } },
  impress: { name: 'Hard to Impress', by: { level: 39 } },
  day: { name: 'No Day Off', by: { level: 40 } },
  furniture: { name: 'Part of the Furniture', by: { level: 44 } },
  far: { name: 'Too Far to Stop', by: { level: 45 } },
  one: { name: 'One to Go', by: { level: 49 } },
  // how somebody plays
  hunter: { name: 'Headhunter', by: { medal: ['headshot', 100] } },
  glass: { name: 'Who Needs Glass', by: { medal: ['noscope', 25] } },
  two: { name: 'Two for One', by: { medal: ['collateral', 5] } },
  group: { name: 'Group Discount', by: { medal: ['multi3', 25] } },
  empty: { name: 'Empty Server', by: { medal: ['multi6', 1] } },
  roll: { name: 'On a Roll', by: { medal: ['spree', 50] } },
  today: { name: 'Not Today', by: { medal: ['untouchable', 3] } },
  early: { name: 'Early Bird', by: { medal: ['first', 25] } },
  behind: { name: 'Behind You', by: { medal: ['backstab', 50] } },
  distance: { name: 'Long Distance', by: { medal: ['longshot', 50] } },
  sender: { name: 'Return to Sender', by: { medal: ['sentback', 10] } },
  meet: { name: 'Knife to Meet You', by: { medal: ['bullseye', 50] } },
  clingy: { name: 'Clingy', by: { medal: ['attached', 25] } },
  barbecue: { name: 'Barbecue', by: { medal: ['burnt', 50] } },
  post: { name: 'Heavy Post', by: { medal: ['crushed', 3] } },
  gap: { name: 'Mind the Gap', by: { medal: ['fall', 10] } },
  business: { name: 'Unfinished Business', by: { medal: ['afterlife', 10] } },
  hair: { name: 'By a Hair', by: { medal: ['close', 50] } },
  memory: { name: 'Good Memory', by: { medal: ['revenge', 25] } },
  again: { name: 'You Again', by: { medal: ['nemesis', 50] } },
  party: { name: 'Party Pooper', by: { medal: ['shutdown', 50] } },
  bloomer: { name: 'Late Bloomer', by: { medal: ['comeback', 25] } },
  // what they play it with
  faithful: { name: 'Old Faithful', by: { kills: ['m4', 500] } },
  talker: { name: 'Close Talker', by: { kills: ['mp5', 500] } },
  blink: { name: "Don't Blink", by: { kills: ['vector', 500] } },
  kicks: { name: 'Kicks Back', by: { kills: ['ak', 500] } },
  three: { name: 'Rule of Three', by: { kills: ['m16', 500] } },
  slow: { name: 'Slow and Heavy', by: { kills: ['fal', 500] } },
  belt: { name: 'Belt Fed', by: { kills: ['m249', 500] } },
  reasons: { name: 'Six Reasons', by: { kills: ['python', 250] } },
  noon: { name: 'High Noon', by: { kills: ['lever', 250] } },
  door: { name: 'Door Opener', by: { kills: ['r870', 250] } },
  crowd: { name: 'Crowd Control', by: { kills: ['aa12', 250] } },
  enough: { name: 'One Is Enough', by: { kills: ['awm', 250] } },
  bloop: { name: 'Bloop', by: { kills: ['m79', 250] } },
  charge: { name: 'Fully Charged', by: { kills: ['fusion', 250] } },
  sunburn: { name: 'Sunburn', by: { kills: ['beam', 250] } },
  overkill: { name: 'Overkill', by: { kills: ['rpg', 100] } },
  quiet: { name: 'Quiet Type', by: { kills: ['knife', 100] } }
};

/** place in `looks` and what can stand there */
export const LOOKS = { banner: BANNERS, emblem: EMBLEMS, title: TITLES };
/** what somebody wears who has chosen nothing */
export const PLAIN = Object.fromEntries(Object.entries(LOOKS).map(([place, table]) => [place, Object.keys(table)[0]]));

/** kind of condition: how far somebody is with it. A prestige starts the levels over but takes nothing away: they were all reached once */
const REACHED = {
  level: (n, t) => (t.prestige > 0 ? TOP_LEVEL : levelOf(t.xp || 0).level),
  prestige: (n, t) => t.prestige || 0,
  medal: ([id], t) => t.medals?.[id] || 0,
  kills: ([id], t) => t.weapons?.[id]?.[0] || 0
};
const SAY = {
  level: n => `Reach level ${n}`,
  prestige: n => `Reach prestige ${n}`,
  medal: ([id, n]) => (n > 1 ? `Earn the medal ${MEDALS[id].name} ${n} times` : `Earn the medal ${MEDALS[id].name}`),
  kills: ([id, n]) => `${n} kills with the ${WEAPONS[id].name}`
};
const rule = ({ by }) => (by ? Object.entries(by)[0] : null),
  needs = want => (Array.isArray(want) ? want[1] : want);

/** { now, need } of an entry: how far somebody is. totals: as in src/progress.js, or null for somebody without any */
export function progressOf(entry, totals) {
  const r = rule(entry);
  if (!r) return { now: 1, need: 1 };
  const [kind, want] = r,
    need = needs(want);
  return { now: Math.min(need, totals ? REACHED[kind](want, totals) : 0), need };
}
export function earned(entry, totals) {
  const { now, need } = progressOf(entry, totals);
  return now >= need;
}
/** one line on how to get it, '' for what everybody has */
export function howTo(entry) {
  const r = rule(entry);
  return r ? SAY[r[0]](r[1]) : '';
}
/** what a match has brought: [{ place, id, name }] */
export const earnedBetween = (before, after) =>
  Object.entries(LOOKS).flatMap(([place, table]) =>
    Object.entries(table)
      .filter(([, entry]) => !earned(entry, before) && earned(entry, after))
      .map(([id, { name }]) => ({ place, id, name }))
  );

const known = (table, id, plain) => (typeof id === 'string' && Object.hasOwn(table, id) ? id : plain),
  whole = (n, max) => (Number.isInteger(n) && n >= 0 ? Math.min(n, max) : 0);
/** more often than this nobody starts over; it only keeps the number short */
const MOST = 999;

/** `looks` out of anything, with nothing in it that is not in the tables, or not earned when totals are given */
export const cleanLooks = (raw, totals) =>
  Object.fromEntries(
    Object.entries(LOOKS).map(([place, table]) => {
      const id = known(table, raw?.[place], PLAIN[place]);
      return [place, totals && !earned(table[id], totals) ? PLAIN[place] : id];
    })
  );
/** the card as it goes to the others: { b, e, t, l, p } */
export const cardOf = (looks, level, prestige) => {
  const { banner, emblem, title } = cleanLooks(looks);
  return cleanCard({ b: banner, e: emblem, t: title, l: level, p: prestige });
};
/**
 * A card out of anything, from the network or from storage. Level 0 is nobody's: bots, and whoever sent none.
 * What a level or a prestige gives has to fit the ones on the card. Medals and kills are not on it, there the sender is believed.
 */
export function cleanCard(raw) {
  const l = whole(raw?.l, TOP_LEVEL),
    p = l && whole(raw?.p, MOST),
    fits = (place, id) => {
      const entry = LOOKS[place][known(LOOKS[place], id, PLAIN[place])],
        n = entry.by?.level,
        q = entry.by?.prestige;
      return (n && !p && l < n) || (q && p < q) ? PLAIN[place] : known(LOOKS[place], id, PLAIN[place]);
    };
  return { b: fits('banner', raw?.b), e: fits('emblem', raw?.e), t: fits('title', raw?.t), l, p };
}
