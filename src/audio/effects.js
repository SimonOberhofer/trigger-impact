// Everything that is not a gunshot: handling noises, hit feedback, movement, interface.
import { SR, Filter, Soft, burst, knock, loop, make, noise, ping, sound, swish, tone } from './synth.js';

/** A latch and a damped metallic ring. Shared by the countdown, notices and offline result cues. */
const signal = (len, loud, strikes) =>
  sound(len, loud, b => {
    for (const [at, f, decay, gain = 1] of strikes) {
      burst(b, at, 1200, 8300, 0.006, 0.57 * gain);
      tone(b, at, f, f, 0, decay, gain);
      tone(b, at, f * 2.013, f * 2.013, 0, decay * 0.36, gain * 0.23);
      tone(b, at, 172, 82, 44, 0.048, gain * 0.55);
    }
  });
/** through the helmet: steel rings, then the bullet is out on the other side. How long it rings, how hard it goes through, how heavy the blow is */
const head = (len, loud, { ring, through, blow }) =>
  sound(
    len,
    loud,
    b => {
      burst(b, 0, 2600, 16000, 0.0018, 2.2, 0, 0.0001);
      // tones and not a knock, which never has the same pitch twice: hit and kill have to be the same steel
      for (const [f, d, v] of [
        [2310, 0.03, 0.8],
        [3480, 0.024, 0.6],
        [5120, 0.014, 0.35]
      ])
        tone(b, 0, f, f, 0, d * ring, v);
      tone(b, 0.004, 2800, 360, 50, 0.022 * ring, 0.6);
      tone(b, 0, 220, 60, 15, 0.08 * ring * ring, blow);
      burst(b, 0.03, 400, 6000, 0.018 * ring, through, 0.4);
      knock(b, 0.03, [[860, 0.02 * ring, 0.3 * through]]);
    },
    1.6
  );

export const EFFECTS = {
  // The mix is already muffled after a blast. Keep the ringing brief, with a soft air tail.
  tinnitus: () =>
    make(1.55, t => (Math.sin(t * 17300) + 0.24 * Math.sin(t * 17328) + 0.1 * noise()) * Math.min(1, t / 0.07) * Math.exp(-t / 0.46), 0.135),
  // something swings past
  whoosh2: () => sound(0.3, -17, b => swish(b, 0, 0.29, [280, 1150, 420], 1, { peak: 0.5, edge: 0.1 })),
  // hits and kills belong together: a hit is the small version of its kill, and its pitch climbs until it meets it (see predict)
  hit: () =>
    sound(0.1, -14.5, b => {
      burst(b, 0, 1500, 11000, 0.002, 1.3);
      burst(b, 0, 400, 3200, 0.009, 0.8);
      knock(b, 0, [
        [1430, 0.01, 0.5],
        [285, 0.013, 0.7]
      ]);
    }),
  crit: () => head(0.24, -15.5, { ring: 0.7, through: 0.8, blow: 0.6 }),
  kill: () =>
    sound(
      0.5,
      -14.5,
      b => {
        burst(b, 0, 1500, 14000, 0.003, 1.6);
        burst(b, 0, 280, 4600, 0.024, 1.3, 0.5);
        tone(b, 0, 200, 68, 13, 0.1, 1.2);
        knock(b, 0, [
          [660, 0.05, 0.55],
          [1430, 0.02, 0.6]
        ]);
      },
      1.5
    ),
  critkill: () => head(0.5, -9.5, { ring: 1, through: 2.1, blow: 1.4 }),
  /** the note behind a kill, higher with every kill of a run */
  confirm: () =>
    sound(0.45, -18, b => {
      tone(b, 0, 1320, 1320, 0, 0.12, 0.5);
      tone(b, 0, 2640, 2640, 0, 0.05, 0.1);
    }),
  hurtshield: () => {
    const l = new Soft();
    return make(
      0.24,
      t =>
        Math.tanh(
          (noise() * Math.exp(-t / 0.003) * 1.1 +
            l.go(noise(), 5200) * Math.exp(-t / 0.018) * 1.6 +
            ping(t, 1240, 0.03, 0.5) +
            ping(t, 1870, 0.022, 0.4) +
            ping(t, 175 - 200 * Math.min(t, 0.3), 0.05, 1.2)) *
            1.5
        ),
      0.65
    );
  },
  /** one step of the healing after a kill */
  heal: () =>
    signal(0.16, -26, [
      [0, 740, 0.034],
      [0.038, 880, 0.026, 0.4]
    ]),
  // The coil tightens, the relay closes just before release.
  charge: () => {
    const b = make(0.72, t => {
      const w = Math.PI * 2 * t,
        k = t / 0.72,
        pulse = 0.7 - 0.3 * Math.cos(w * (10 + 22 * t));
      return k * pulse * (Math.sin(w * 110) * 0.28 + Math.sin(w * 330 + k * Math.sin(w * 110)) * 0.22 + 0.04 * noise());
    });
    burst(b, 0, 800, 6400, 0.018, 0.17);
    burst(b, 0.654, 1500, 9200, 0.012, 0.27);
    return b;
  },
  heavy: () =>
    signal(0.46, -22, [
      [0, 294, 0.07],
      [0.105, 440, 0.085, 0.8]
    ]),
  matchpoint: () =>
    signal(0.48, -21, [
      [0, 440, 0.05],
      [0.095, 440, 0.05],
      [0.19, 587, 0.08]
    ]),
  start: () =>
    signal(0.53, -19, [
      [0, 294, 0.105],
      [0, 880, 0.083, 0.6]
    ]),
  beep: () => signal(0.145, -21, [[0, 587, 0.037]]),
  win: () =>
    signal(0.85, -21, [
      [0, 294, 0.12],
      [0.125, 440, 0.085],
      [0.25, 587, 0.15]
    ]),
  lose: () =>
    signal(0.85, -21, [
      [0, 440, 0.105],
      [0.185, 294, 0.16]
    ]),
  // open wind that comes and goes. It runs all the time, so it stays far behind everything else and leaves pauses
  wind: () =>
    loop(10, b => {
      const w = 6.2832 / 10, // everything that moves repeats with the loop
        cut = new Filter(160, 0.6),
        low = new Filter(700, 0.5),
        leaves = new Filter(2600, 0.6);
      for (let i = 0; i < b.length; i++) {
        const t = i / SR,
          gust = Math.pow(0.5 + 0.3 * Math.sin(w * 2 * t) + 0.2 * Math.sin(w * 5 * t + 1), 1.7);
        if (i % 64 === 0) low.tune(420 + 900 * gust);
        const n = noise();
        cut.go(low.go(n));
        leaves.go(n);
        b[i] = (cut.high * (0.1 + gust) + leaves.band * 0.09 * gust * gust) * 0.16;
      }
    })
};
