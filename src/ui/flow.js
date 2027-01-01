// The beats of everything that changes on the screen, in seconds. CSS takes them from here (`styleFlow`), so picture, sound and camera share one clock.
/**
 * Everything that is not a cut, in the menus and in the HUD. touch: the answer to a finger, turn: something changes where it is, come: it arrives,
 * go: it leaves, always faster than it came. A page arrives as a wave, wave: from its first piece to the last, way: how far each comes (pixels of
 * the menu), count: a number runs up. slam: arrives fast and brakes hard, the one curve for all of it.
 */
export const MOVE = { touch: 0.1, turn: 0.2, come: 0.3, go: 0.14, wave: 0.1, count: 0.5, way: 26, slam: 'cubic-bezier(.12,.9,.2,1)' };
/** between two pages of the menu: how long the headline takes to become another one, and the old one to go */
export const PAGE = { time: 0.2, exit: 0.14, cue: 'page' };
/** the picture goes black and comes back, see cut.js. quick: what stands beside a film comes in, say: how long words on the black take to open up; sting: how long it stays black for them, slam: as they land */
export const CUT = { close: 0.2, open: 0.34, quick: 0.3, say: 0.9, sting: 1, cue: 'whoosh2', slam: 'plate' };
/** the cover while a map is worked out lies on the black of the cut; lift: how far its words come up, leave: seconds until they are gone */
export const COVER = { leave: 0.12, lift: '1.5vh', cue: 'page' };
/** the end of a match: the result alone over the last moment, which goes on that slowly, then the look at whoever has the best play; hit: when they aim and their medals begin to land, each: one after the other */
export const END = { result: 2.2, drag: 0.22, hero: 3.4, hit: 0.85, each: 0.2, opener: 'hero' };
/** the podium: seconds until the panels come, the way of the camera, and the awards one after the other */
export const STAND = { alone: 2, approach: 2.6, first: 0.12, step: 0.07, impact: 0.13, cue: 'plate' };
/** into the match: the flight from above into one's own eyes, and how far away it begins (metres) */
export const ARRIVE = { time: 1.5, far: 26, near: 5 };

export function styleFlow() {
  const root = document.documentElement.style;
  root.setProperty('--slam', MOVE.slam);
  for (const [name, group] of Object.entries({ move: MOVE, page: PAGE, cut: CUT, cover: COVER, end: END, stand: STAND }))
    for (const [key, value] of Object.entries(group))
      if (typeof value === 'number' || key === 'lift') root.setProperty(`--${name}-${key}`, typeof value === 'number' ? value + 's' : value);
}
