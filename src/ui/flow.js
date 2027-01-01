// The beats of everything that changes on the screen, in seconds. CSS takes them from here (`styleFlow`), so picture, sound and camera share one clock.
/** between two pages of the menu: the strokes of the logo run across and uncover the next page */
export const PAGE = { time: 0.36, exit: 0.2, ease: 'cubic-bezier(.3,.55,.25,1)', cue: 'page' };
/** every other cut, see slash.js. say: how long words on the field take to open up; sting: how long the field stays shut for them, slam: as they land */
export const CUT = { close: 0.2, open: 0.34, quick: 0.3, say: 0.9, sting: 1, cue: 'whoosh2', slam: 'plate' };
/** the cover while a map is worked out lies on the field of the cut; lift: how far its words come up, leave: seconds until they are gone */
export const COVER = { leave: 0.12, lift: '1.5vh', cue: 'page' };
/** the end of a match: the result alone over the last moment, which goes on that slowly, then the look at whoever has the best play; hit: when they aim and their medals begin to land, each: one after the other */
export const END = { result: 2.2, drag: 0.22, hero: 3.4, hit: 0.85, each: 0.2, opener: 'hero' };
/** the podium: seconds until the panels come, the way of the camera, and the awards one after the other */
export const STAND = { alone: 2, approach: 2.6, first: 0.12, step: 0.07, impact: 0.13, cue: 'plate' };
/** into the match: the flight from above into one's own eyes, and how far away it begins (metres) */
export const ARRIVE = { time: 1.5, far: 26, near: 5 };

export function styleFlow() {
  for (const [name, group] of Object.entries({ page: PAGE, cut: CUT, cover: COVER, end: END, stand: STAND }))
    for (const [key, value] of Object.entries(group))
      if (typeof value === 'number' || ['ease', 'lift'].includes(key))
        document.documentElement.style.setProperty(`--${name}-${key}`, typeof value === 'number' ? value + 's' : value);
}
