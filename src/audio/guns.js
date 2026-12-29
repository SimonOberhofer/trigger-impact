// The shots of every weapon, keyed by weapon id, and what follows them; plus two blasts. The Fusion Rifle mixes a Sound discharge with rifle, actuator and beam recordings.
// A shot is put together while it is fired (`Sound.layers()` in ../audio.js), or one hears the same recording again and again:
// one of several takes of the shot itself, an echo of its class and the bolt, each a little different every time.
// The firearm recordings are in the public domain (CC0): The Free Firearm Sound Library (Ben Jaszczak and others) and the firecrackers
// by rubberduck, both from opengameart.org, .357 and Winchester Magnum from BigSoundBank and a 12 gauge by duesto (freesound.org 156904).
import DATA from './shots.bake.js';
import { bank } from './recorded.js';
import { Filter, SR, shot } from './synth.js';

/** weapon: [takes, seconds of one take, peak, how many times fewer samples], and what was recorded. After a change: node recordings.mjs <folder with the recordings> shots */
export const SHOTS = {
  m4: [6, 0.2, 0.9], // AR-15 from two places
  m16: [6, 0.18, 0.83], // AR-15, a little faster
  ak: [6, 0.22, 0.9], // AK-47 and SKS
  fal: [7, 0.3, 0.86], // Mosin-Nagant, Arisaka and Model 1894
  m249: [7, 0.2, 0.87], // SKS, slower
  mp5: [6, 0.16, 0.86], // Carl Gustaf m/45 and Walther PPQ
  vector: [6, 0.14, 0.94], // Colt 1911 and Walther PPQ
  python: [4, 0.38, 0.88], // .357 Magnum and Smith & Wesson 642
  lever: [4, 0.34, 0.91], // Model 1894 and Arisaka
  r870: [4, 0.36, 0.9], // Mossberg and Model 12 with a 12 gauge by duesto
  aa12: [5, 0.26, 0.86], // Benelli Nova with the same 12 gauge
  awm: [4, 0.48, 0.95], // Tikka hunting rifle, slower, and other hunting rifles
  m79: [3, 0.5, 0.57], // firecracker, slower
  rpg: [2, 1.1, 0.76], // firecracker, slower
  'echo.small': [5, 0.7, 0.29, 2], // pistols
  'echo.rifle': [6, 1, 0.32, 2], // AR-15, AK-47 and SKS
  'echo.heavy': [5, 1.5, 0.29, 2], // Mosin-Nagant, Model 1894 and the shotguns
  fusion: [4, 0.78, 0.94],
  action: [4, 0.12, 0.43] // the bolt runs back and forth (SpringySpringo)
};
/**
 * What belongs to the shot of a weapon besides its takes.
 * echo   the pool of echoes and how loud: fast weapons softly, or their fire becomes one noise
 * bolt   how loud the bolt is, for the hands that fire. Weapons cocked by hand have a movement of their own for it
 */
export const LAYERS = {
  fusion: { echo: ['rifle', 0.62] },
  m4: { echo: ['rifle', 0.5], bolt: 1 },
  m16: { echo: ['rifle', 0.38], bolt: 0.9 },
  ak: { echo: ['rifle', 0.59], bolt: 0.83 },
  fal: { echo: ['heavy', 1.25], bolt: 1.3 },
  m249: { echo: ['rifle', 0.55], bolt: 1.2 },
  mp5: { echo: ['small', 0.34], bolt: 0.8 },
  vector: { echo: ['small', 0.3], bolt: 0.6 },
  python: { echo: ['heavy', 1.4] },
  lever: { echo: ['heavy', 1.5] },
  r870: { echo: ['heavy', 1.8] },
  aa12: { echo: ['heavy', 0.9], bolt: 1.3 },
  awm: { echo: ['heavy', 2.2] },
  m79: { echo: ['small', 0.4] },
  rpg: { echo: ['heavy', 0.9] }
};

const recordings = bank(DATA, SHOTS);

// Keep the AK's initial low punch. Ease the upper mids and pull the tail
// down before the next shot (111 ms). Process each take only at load time.
function akShot() {
  const take = recordings.ak(),
    bite = new Filter(3150, 0.85),
    body = new Filter(560, 0.7);
  for (let i = 0; i < take.length; i++) {
    const x = take[i],
      low = body.go(x),
      tail = Math.min(1, Math.max(0, (i / SR - 0.028) / 0.076));
    bite.go(x);
    take[i] = (0.76 * x + 0.24 * low - 0.16 * bite.band) * (1 - 0.48 * tail);
  }
  return take;
}

export const GUNS = {
  ...recordings,
  ak: akShot,
  // thump: from, to, how fast it falls, decay, volume
  boom: () => shot({ bands: [[70, 450, 0.28, 1.7], [400, 1800, 0.17, 1.3], [1700, 6500, 0.075, 1.05], [6000, 16000, 0.018, 0.86]], rough: 0.9, thump: [125, 34, 9, 0.3, 1.9], drive: 2.6, tail: 0.5, tailV: 0.192, len: 2.1, loud: -10.2 }),
  // the same blast from a small case in the hand: shorter, harder, higher
  frag: () => shot({ bands: [[90, 560, 0.19, 1.5], [500, 2300, 0.12, 1.4], [2000, 7500, 0.055, 1.25], [6000, 16000, 0.02, 1.1]], rough: 0.9, thump: [175, 46, 12, 0.19, 1.6], drive: 2.7, tail: 0.34, tailV: 0.2, len: 1.5, loud: -10.8 })
};
