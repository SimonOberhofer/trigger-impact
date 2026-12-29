// Seconds. CSS takes its clock from the same beats as sound, camera and the cover.
export const PAGE = { time: 0.24, exit: 0.15, travel: '1.4vw', ease: 'cubic-bezier(.2,.8,.25,1)', cue: 'page' };
export const COVER = { close: 0.18, open: 0.35, lift: '1.5vh', cue: 'page' };
export const CUT = { close: 0.24, open: 0.45, quick: 0.3, intro: 1.8, hero: 3.4, hit: 0.85, cue: 'whoosh2', opener: 'hero' };
export const STAND = { alone: 2, approach: 3, first: 0.12, step: 0.07, impact: 0.13, cue: 'plate' };

export function styleFlow() {
  for (const [name, group] of Object.entries({ page: PAGE, cover: COVER, cut: CUT, stand: STAND })) {
    for (const [key, value] of Object.entries(group)) {
      if (typeof value === 'number' || ['travel', 'ease', 'lift'].includes(key))
        document.documentElement.style.setProperty(`--${name}-${key}`, typeof value === 'number' ? value + 's' : value);
    }
  }
}
