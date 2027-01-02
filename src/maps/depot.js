// Depot: container yard on a strict grid. Three lanes, a tunnel in the middle and a second route across the container roofs.
import { V } from '../util.js';
import { parts, spawns } from './parts.js';
export default {
  id: 'depot',
  name: 'Depot',
  desc: 'Compact container yard. Three lanes below, one route on top.',
  players: [2, 6],
  view: [
    [-21, 9, -14],
    [0, 1.5, 0]
  ],
  steps: { body: 'stone', top: 'dark' },
  theme: {
    sun: [0.42, 0.72, 0.34],
    shade: [0.9, 0.8, 1.42],
    wet: 0.3,
    sunCol: [4.3, 2.5, 1.15],
    sky: {
      horizon: [1.15, 0.6, 0.3],
      mid: [0.66, 0.4, 0.6],
      zenith: [0.1, 0.16, 0.52],
      ground: [0.42, 0.33, 0.38],
      glow: [0.95, 0.66, 0.5],
      halo: [0.95, 0.55, 0.28],
      cloudLo: [0.66, 0.34, 0.46],
      cloudHi: [1.75, 1.15, 0.82],
      planet: 0,
      stars: 0,
      puffs: 0.65
    },
    sea: { lo: [0.4, 0.3, 0.42], hi: [0.95, 0.68, 0.58] },
    fog: { col: [0.74, 0.5, 0.48], density: 0.002, haze: 0.0026 },
    grade: { lo: [1.0, 0.98, 1.04], hi: [1.02, 1.0, 0.97] },
    glowCol: [3.2, 3.5, 3.8],
    bannerCol: [0.75, 0.55, 0.05],
    land: 'harbour',
    far: [0.36, 0.29, 0.4],
    dusk: 0.7,
    drift: [
      ['dust', [1.0, 0.85, 0.65], 1.4],
      ['sand', [0.55, 0.5, 0.45], 0.4]
    ],
    tex: { stone: 'concrete', floor: 'asphalt', copper: 'ribbed', dark: 'enamel', trim: 'enamel', accent: 'sheet' },
    metal: { copper: 0.3, trim: 0.25 },
    pal: {
      stone: [
        [0.6, 0.54, 0.5],
        [0.47, 0.43, 0.47]
      ],
      floor: [
        [0.37, 0.35, 0.39],
        [0.28, 0.27, 0.34]
      ],
      copper: [
        [0.5, 0.55, 0.66],
        [0.36, 0.38, 0.52]
      ],
      dark: [
        [0.11, 0.13, 0.2],
        [0.09, 0.1, 0.16]
      ],
      trim: [
        [0.95, 0.55, 0.07],
        [0.8, 0.4, 0.05]
      ],
      accent: [
        [0.9, 0.24, 0.04],
        [0.74, 0.17, 0.05]
      ],
      paint: [
        [0.66, 0.085, 0.06],
        [0.46, 0.055, 0.075]
      ],
      paint2: [
        [0.05, 0.33, 0.5],
        [0.05, 0.22, 0.42]
      ],
      wood: [
        [0.62, 0.39, 0.19],
        [0.46, 0.27, 0.15]
      ],
      rock: [
        [0.42, 0.38, 0.42],
        [0.3, 0.28, 0.35]
      ]
    },
    albedo: { stone: [0.8, 0.8, 0.8], floor: [0.62, 0.64, 0.68], paint: [1.0, 0.35, 0.25], paint2: [0.3, 0.6, 1.0], copper: [0.7, 0.74, 0.8] }
  },
  build(kit) {
    const { box, ramp, cyl } = kit,
      { deck, board, container, crate, barrier, pillar, rock, prism, paint, slash, sconce } = parts(kit),
      C = { sym: false },
      deco = { solid: false };
    // yard and boundary walls, too high to climb from any roof
    box(0, -2.1, 0, 46.8, 2.1, 32.8, 'floor', { ...C, b: 0.1, seg: 1 });
    box(0, -2, -15.75, 47, 13.2, 1.5, 'stone', { b: 0.1, seg: 1.4 });
    box(23, -2, 0, 1.6, 13.2, 31, 'stone', { b: 0.1, seg: 1.4 });
    box(0, 11, -15.75, 47.9, 0.3, 1.8, 'copper', { b: 0.05, seg: 3 });
    box(23, 11, 0, 1.9, 0.3, 29.7, 'copper', { b: 0.05, seg: 3 });
    // a dark painted foot along all of them, on the dock as well
    const FOOT = 0.36;
    board('x', -15, -22.2, 22.2, 0, FOOT, 0.05, 'dark');
    board('z', 22.2, -15, -9, 0, FOOT, -0.05, 'dark');
    board('z', 22.2, -9, 15, 1.2, 1.2 + FOOT, -0.05, 'dark');
    board('x', 15, 18.5, 22.2, 1.2, 1.2 + FOOT, -0.05, 'dark');
    // lane markings and roller doors along the long wall
    for (const x of [-17, -8.5, 0, 8.5, 17]) {
      box(x, 0, -14.98, 4.4, 4.2, 0.16, 'copper', { b: 0.03, seg: 1.4, ...deco });
      box(x, 4.2, -14.95, 4.9, 0.35, 0.36, 'accent', { b: 0.04, seg: 3, ...deco });
      for (const s of [-1, 1]) box(x + s * 2.32, 0, -14.95, 0.28, 4.3, 0.34, 'accent', { b: 0.03, seg: 3, ...deco });
      sconce('x', -15, x, 5.05, 1, 2);
    }
    for (const x of [-12.75, -4.25, 4.25, 12.75]) box(x, 0, -14.9, 0.8, 11, 0.5, 'stone', { b: 0.06, seg: 1.4 });
    // orange band around the yard, broken by slanted stripes
    for (const [a, b] of [
      [-22.2, -12.9],
      [-4.1, 4.1],
      [4.4, 6.2],
      [12.9, 22.2]
    ])
      paint(a, b, 6.7, 7.4, -15.02, -14.97);
    for (let i = 0; i < 4; i++) {
      slash('x', -15, -10.6 + i * 1.1, 0.55, 0.8, 6.3, 7.8);
      slash('x', -15, 7 + i * 1.1, 0.55, 0.8, 6.3, 7.8);
      slash('z', 22.2, -13 + i * 1.1, 0.55, 0.8, 6.3, 7.8);
    }
    paint(22.17, 22.22, 6.7, 7.4, -8, 15);
    // conduits along the long wall, one runs down to a switch box
    for (const [y, x0, x1] of [
      [9.3, -12.3, 12.3],
      [9.6, -4, 5.4]
    ])
      cyl((x0 + x1) / 2, y - (x1 - x0) / 2, -14.85, 0.07, 0.07, x1 - x0, 8, 'dark', { ...deco, rz: Math.PI / 2 });
    cyl(5.4, 2.3, -14.85, 0.07, 0.07, 7.3, 8, 'dark', deco);
    for (const y of [4, 6, 8]) box(5.4, y, -14.93, 0.3, 0.1, 0.2, 'dark', { b: 0.01, seg: 4, ...deco });
    box(5.4, 1.5, -14.86, 0.5, 0.8, 0.26, 'dark', { b: 0.03, seg: 3, ...deco });
    // lines on the ground and hatched areas to keep clear
    paint(-21, 18.4, 0, 0.012, -13.15, -13.03);
    const hatch = (x0, x1, z0, z1) => {
      const w = z1 - z0;
      for (const z of [z0, z1]) paint(x0, x1, 0, 0.012, z - 0.06, z + 0.06);
      for (let x = x0; x + w * 0.6 + 0.3 <= x1; x += 0.75)
        prism(
          [
            [x, z1],
            [x + 0.26, z1],
            [x + 0.26 + w * 0.6, z0],
            [x + w * 0.6, z0]
          ],
          -0.02,
          0.011,
          'accent',
          deco
        );
    };
    hatch(14.8, 18.4, -14.7, -13.09);
    hatch(-20.6, -13.4, -14.7, -13.09);
    hatch(16, 18.3, 2.2, 5);
    hatch(4.3, 6.1, 2.6, 5.4);
    // centre: container tunnel with the heavy weapon, another container on the crane hook above it
    container(0, 0, 'x', { open: true, len: 8, mat: 'paint2', ...C });
    container(0, 0, 'z', { y: 7.65, ...C });
    for (const s of [-1, 1]) for (const e of [-1, 1]) box(s * 1.2, 10.5, e * 2.6, 0.07, 1.2, 0.07, 'dark', { ...C, ...deco, b: 0.01, seg: 3 });
    box(0, 11.58, 0, 2.7, 0.2, 5.5, 'dark', { ...C, b: 0.03, seg: 2 });
    box(5.2, 11.5, 0, 0.8, 0.9, 31, 'trim', { b: 0.06, seg: 2 });
    box(0, 11.65, 0, 10.6, 0.5, 1.4, 'trim', { ...C, b: 0.05, seg: 2 });
    for (const z of [-13.7, 13.7]) {
      box(5.2, 0, z, 0.8, 11.6, 0.8, 'trim', { b: 0.06, seg: 1.4 });
      box(5.2, 0, z, 1.2, 0.5, 1.2, 'dark', { b: 0.05, seg: 3, ...deco });
      for (const y of [0.7, 1.15, 1.6]) box(5.2, y, z, 0.84, 0.22, 0.84, 'dark', { b: 0.02, seg: 3, ...deco });
      box(5.2, 10.6, z, 1.2, 0.9, 1, 'trim', { b: 0.06, seg: 3, ...deco });
    }
    // container grid (east half, the west half is rotated)
    // a row of three along each long side with the same gap between them, square to it the ones that lead to the middle
    container(8, -3, 'z');
    container(0, -9.5, 'x', { mat: 'paint' });
    container(0, -9.5, 'x', { y: 2.9, mat: 'paint2' });
    container(10.5, -9.5, 'x', { open: true });
    container(14, 0, 'z', { mat: 'paint2' });
    container(10.5, 9.5, 'x');
    // way up: stacked pallets at the container ends, planks between the roofs
    const pallet = (x, z, h) => {
      crate(x, 0, z, 1.5, h, 1.5);
    };
    pallet(8, 1.3, 1.45);
    pallet(14, 4.35, 1.45);
    pallet(6.2, 9.5, 1.45);
    box(11, 2.78, -2, 3.6, 0.2, 1.8, 'wood', { b: 0.03, seg: 0.8 });
    box(5.2, 2.78, -0.55, 3, 0.2, 1.8, 'wood', { b: 0.03, seg: 0.8 });
    // loading dock on the short side with a canopy
    box(20.35, 0, 3, 3.7, 0.9, 24, 'stone', { b: 0, seg: 1 });
    deck([[18.5, 22.2, -9, 15]], 1.2, {
      th: 0.3,
      mat: 'stone',
      b: 0.05,
      seg: 1,
      under: false,
      open: [
        [18.4, 22.3, -9.1, -8.9],
        [18.4, 18.6, 11.6, 14.2],
        [22.1, 22.3, -10, 16],
        [18, 23, 14.9, 15.1]
      ]
    });
    box(18.46, 0.84, 3, 0.14, 0.3, 24, 'accent', { b: 0.03, seg: 3, ...deco });
    ramp(20.3, -13.6, 0, 20.3, -9, 1.2, 3.2, 'stone', { filled: true });
    ramp(15, 12.9, 0, 18.5, 12.9, 1.2, 2.6, 'stone', { filled: true });
    box(20.2, 5.0, 3, 4.0, 0.3, 22, 'copper', { b: 0.05, seg: 1.2 });
    box(18.17, 4.98, 3, 0.12, 0.36, 22.1, 'accent', { b: 0.03, seg: 3, ...deco });
    for (const z of [-6.6, 0.2, 7]) pillar(18.9, z, 1.2, 3.8, 0.5);
    for (const z of [-3, 3.6, 10]) {
      box(22.12, 1.2, z, 0.16, 3, 3.6, 'copper', { b: 0.03, seg: 1.4, ...deco });
      sconce('z', 22.2, z, 4.55, -1, 2.4);
    }
    box(20.9, 1.2, 0.2, 2.4, 2.4, 0.5, 'stone', { b: 0.05, seg: 1 });
    // barriers: two in front of the dock, the same distance from its middle pillar, one in the middle of each lane between the rows
    barrier(16.9, -5.6, 'z');
    barrier(16.9, 6, 'z');
    barrier(0, -4.75, 'z');
    barrier(3.5, -12.6, 'z', 2.2);
    rock(0, -9, -6, 26, 22, 14);
    rock(0, -9, 6, 26, 22, 14);
    const pads = [kit.pad(V(17, 0, -8.6), V(2, 5.8, -9.5), 1.6), kit.pad(V(-17, 0, 8.6), V(-2, 5.8, 9.5), 1.6)];
    return {
      spawns: spawns(
        [
          [20.3, 1.2, -4.2, Math.PI / 2, 0],
          [20.3, 1.2, 4.4, Math.PI / 2, 0],
          [20.3, 1.2, 13, Math.PI / 2, 0],
          [12, 0, -9.5, Math.PI / 2, 0],
          [8.4, 0, -13.9, Math.PI / 2, 0],
          [10, 0, 13, Math.PI / 2, 0],
          [16.8, 0, 1, 0, 0],
          [-1, 0, -12.6, Math.PI / 2, 0]
        ],
        true
      ),
      pads,
      heavy: V(0, 0.02, 0),
      zones: [V(12, 0, -6), V(0, 0, 0), V(-12, 0, 6)],
      ammo: [V(11, 0, 5), V(-11, 0, -5), V(20.4, 1.2, 8.6), V(-20.4, 1.2, -8.6)],
      bounds: { x: 22, z: 15 },
      killY: -14,
      center: V(5.4, 0, 3.4),
      banners: []
    };
  }
};
