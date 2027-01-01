// Every sound of the game by its name, and how it is made.
import { DESIGNED } from './designed.js';
import { EFFECTS } from './effects.js';
import { FOUNDS } from './found.js';
import { GUNS, SHOTS } from './guns.js';
import { HANDLING } from './handling.js';
import { MOVEMENT, MOVES } from './movement.js';
import { SR, loudest, seed } from './synth.js';

export const BANK = { ...GUNS, ...EFFECTS, ...HANDLING, ...MOVEMENT, ...DESIGNED, ...FOUNDS };
/** sounds that come in quick succession exist in several takes and never repeat the one before */
const TAKES = { boom: 2, frag: 3 },
  takesOf = n => MOVES[n]?.[0] || SHOTS[n]?.[0] || TAKES[n] || 1,
  /** needed as soon as the menu is there */
  FIRST = ['ui', 'uiok', 'page', 'all.magin', 'wind'];

/** makes all of them, one with every step: { name, takes: [samples], rate, lead: seconds to its loudest moment, not for shots, where nobody asks } */
export function* sounds() {
  for (const name of new Set([...FIRST, ...Object.keys(BANK)])) {
    seed(name);
    const takes = [];
    let rate = SR;
    for (let n = takesOf(name); n > 0; n--) {
      const d = BANK[name]();
      rate = SR * (d.speed || 1);
      takes.push(d);
    }
    yield { name, takes, rate, lead: name in GUNS ? undefined : loudest(takes[0]) / rate };
  }
}
