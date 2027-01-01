// What is special about a kill. The same table feeds the medals on the screen, the points and the choice of the best kill of a round.

/** unanswered kills after which somebody is your nemesis */
const NEMESIS = 3;
/**
 * name; points; tier: 1 normal, 2 rare, 3 epic, which decides how big it enters and how it sounds;
 * how: what one has to do for it, for the page of the medals; in a fight only the name is shown.
 * How each one looks is in ui/emblems.js. Where two are worth the same, the one listed first counts more.
 */
export const MEDALS = {
  // how many in a row
  multi6: { name: 'Annihilation', points: 250, tier: 3, how: '6 kills in a row' },
  multi5: { name: 'Penta Kill', points: 200, tier: 3, how: '5 kills in a row' },
  multi4: { name: 'Quad Kill', points: 150, tier: 2, how: '4 kills in a row' },
  multi3: { name: 'Triple Kill', points: 100, tier: 2, how: '3 kills in a row' },
  multi2: { name: 'Double Kill', points: 50, tier: 1, how: '2 kills in a row' },
  // how many in one life
  untouchable: { name: 'Untouchable', points: 250, tier: 3, how: '12 kills in one life' },
  unstoppable: { name: 'Unstoppable', points: 150, tier: 2, how: '8 kills in one life' },
  spree: { name: 'Killing Spree', points: 100, tier: 2, how: '5 kills in one life' },
  // how it was done
  collateral: { name: 'Collateral', points: 100, tier: 3, how: 'Two with one bullet' },
  noscope: { name: 'No Scope', points: 100, tier: 2, how: 'A sniper, not aimed' },
  crushed: { name: 'Dead Weight', points: 100, tier: 2, how: 'Under your Supply Drop' },
  first: { name: 'First Blood', points: 100, tier: 2, how: 'First kill of the match' },
  headshot: { name: 'Headshot Kill', points: 50, tier: 1, how: 'The last hit to the head' },
  backstab: { name: 'Backstab', points: 50, tier: 1, how: 'The knife from behind' },
  longshot: { name: 'Longshot', points: 50, tier: 1, how: 'From 38 metres or more' },
  blade: { name: 'Blade Work', points: 25, tier: 1, how: 'With the knife' },
  airborne: { name: 'Airborne', points: 25, tier: 1, how: 'While in the air' },
  sentback: { name: 'No Thanks', points: 75, tier: 2, how: 'With their own grenade' },
  bullseye: { name: 'Bullseye', points: 50, tier: 1, how: 'With a thrown knife' },
  attached: { name: 'Attached', points: 50, tier: 1, how: 'A sticky bomb on them' },
  burnt: { name: 'Well Done', points: 25, tier: 1, how: 'With fire' },
  dazzled: { name: 'Lights Out', points: 25, tier: 1, how: 'They were blinded' },
  slam: { name: 'Ground Zero', points: 25, tier: 1, how: 'By landing on them' },
  strike: { name: 'Special Delivery', points: 25, tier: 1, how: 'With an airstrike' },
  fall: { name: 'Long Way Down', points: 25, tier: 1, how: 'They fell to their death' },
  afterlife: { name: 'Afterlife', points: 25, tier: 1, how: 'You were already dead' },
  close: { name: 'Close Call', points: 25, tier: 1, how: 'With hardly any health left' },
  // who it was
  shutdown2: { name: 'Shutdown', points: 150, tier: 2, how: 'Ended a long streak' },
  shutdown: { name: 'Shutdown', points: 75, tier: 1, how: 'Ended a streak' },
  revenge: { name: 'Revenge', points: 75, tier: 2, how: 'They had you three times' },
  nemesis: { name: 'Nemesis', points: 50, tier: 1, how: 'Three times the same one' },
  avenger: { name: 'Avenger', points: 50, tier: 1, how: 'They had just killed one of us' },
  comeback: { name: 'Comeback', points: 50, tier: 1, how: 'First kill in a long time' },
  payback: { name: 'Payback', points: 25, tier: 1, how: 'They got you last time' }
};
for (const [id, m] of Object.entries(MEDALS)) m.id = id;
const ORDER = Object.keys(MEDALS),
  STREAK = { 5: 'spree', 8: 'unstoppable', 12: 'untouchable' };

/** the medal for so many kills in quick succession, if there is one */
export const multi = n => (n >= 2 ? MEDALS['multi' + Math.min(n, 6)] : null);
/**
 * e: a 'kill' event with everything the host has written into it (see `credit` in host.js), `rv`, the unanswered kills it pays back,
 * and `run`, the killer's own. The best one comes first.
 */
export function medals(e) {
  const L = [multi(e.m), MEDALS[STREAK[e.st]], ...skill(e)],
    add = (when, id) => when && L.push(MEDALS[id]);
  add(e.fb, 'first');
  add(e.cb, 'comeback');
  add(e.av && !e.rv, 'avenger');
  add(e.rv > 0, e.rv >= NEMESIS ? 'revenge' : 'payback');
  add(e.run === NEMESIS, 'nemesis');
  return best(L.filter(Boolean));
}
/** the part of it that everybody can see in the kill itself */
export function skill(e) {
  const L = [],
    add = (when, id) => when && L.push(MEDALS[id]);
  add(e.co > 1, 'collateral');
  add(e.ns, 'noscope');
  add(e.c, e.w === 'knife' ? 'backstab' : 'headshot');
  add(!e.c && e.w === 'knife', 'blade');
  add(e.ds >= 38 && e.w !== 'fall', 'longshot');
  add(e.sd, e.sd > 1 ? 'shutdown2' : 'shutdown');
  add(e.ai, 'airborne');
  add(e.bk, 'sentback');
  add(e.w === 'dagger', 'bullseye');
  add(e.on, 'attached');
  add(e.w === 'fire', 'burnt');
  add(e.bl, 'dazzled');
  add(e.w === 'slam', 'slam');
  add(e.w === 'strike', 'strike');
  add(e.w === 'crate', 'crushed');
  add(e.w === 'fall', 'fall');
  add(e.gh, 'afterlife');
  add(e.lo, 'close');
  return best(L);
}
const best = L => L.sort((a, b) => b.tier - a.tier || b.points - a.points || ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
