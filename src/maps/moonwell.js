// Moonwell: tight two-storey ring around an open shaft. Made for 1v1.
import * as THREE from 'three';
import { V } from '../util.js';
import { launchVel } from '../physics.js';
import { parts, spawns } from './parts.js';
export default {
  id: 'moonwell',
  name: 'Moonwell',
  desc: 'Tight two-storey ring around a bottomless shaft. Built for duels.',
  players: [2, 4],
  view: [
    [9, 6.5, 7],
    [-3, 1.5, -3]
  ],
  steps: { body: 'stone', top: 'copper' },
  theme: {
    sun: [0.34, 0.84, 0.42],
    wet: 0.5,
    shade: [0.66, 0.86, 1.34],
    sunCol: [2.3, 2.75, 3.3],
    sky: {
      horizon: [0.2, 0.3, 0.46],
      mid: [0.07, 0.14, 0.32],
      zenith: [0.016, 0.04, 0.14],
      ground: [0.08, 0.095, 0.14],
      glow: [0.34, 0.42, 0.56],
      halo: [0.42, 0.54, 0.76],
      cloudLo: [0.1, 0.14, 0.28],
      cloudHi: [0.5, 0.66, 0.92],
      planet: 0.8,
      stars: 1,
      puffs: 0.2
    },
    sea: { lo: [0.045, 0.06, 0.1], hi: [0.25, 0.32, 0.44] },
    drift: [
      ['spark', [1.5, 1.3, 2.6], 0.8],
      ['dust', [0.75, 0.8, 1], 1]
    ],
    fog: { col: [0.1, 0.17, 0.3], density: 0.005, haze: 0.0025, shafts: 0.008 },
    grade: { lo: [0.95, 1, 1.05], hi: [1.02, 1.0, 0.97] },
    pal: {
      stone: [
        [0.5, 0.52, 0.57],
        [0.33, 0.39, 0.5]
      ],
      floor: [
        [0.27, 0.3, 0.37],
        [0.18, 0.22, 0.3]
      ],
      copper: [[0.3, 0.29, 0.31], [0.22, 0.24, 0.27], 0.7],
      dark: [[0.13, 0.135, 0.155], [0.1, 0.11, 0.13], 0.1],
      rock: [
        [0.27, 0.28, 0.32],
        [0.18, 0.2, 0.24]
      ],
      trim: [[0.74, 0.76, 0.8], [0.54, 0.57, 0.63], 0.95],
      leaf: [
        [0.03, 0.34, 0.32],
        [0.1, 0.48, 0.38]
      ],
      water: [
        [0.05, 0.12, 0.3],
        [0.1, 0.24, 0.44]
      ],
      cloth: [
        [0.45, 0.1, 0.48],
        [0.3, 0.07, 0.4]
      ]
    },
    // above 1 on purpose: lifts the bounce light so nobody hides in black corners
    albedo: {
      stone: [1.24, 1.26, 1.34],
      floor: [1.14, 1.16, 1.26],
      leaf: [0.4, 0.8, 0.8],
      copper: [1.25, 1.2, 1.3],
      dark: [0.72, 0.72, 0.8],
      rock: [0.5, 0.5, 0.7],
      cloth: [1.2, 0.5, 1.3],
      trim: [1.35, 1.35, 1.5]
    },
    lamps: 0.7,
    glowCol: [1.9, 1.5, 3.5],
    bannerCol: [0.24, 0.13, 0.4],
    far: [0.22, 0.25, 0.32]
  },
  build(kit) {
    const { box, ramp, cyl, glow, fall } = kit,
      { deck, edging, sill, board, cover, pillar, wall, rock, arch, sconce, creeper, stem } = parts(kit, { foot: { mat: 'dark', h: 0.3, t: 0.05 } }),
      C = { sym: false },
      H = 3.4;
    // one floor around the shaft, whose rim is copper except where the bridges begin
    edging(
      deck([[-15, 15, -13.5, 13.5]], 0, {
        th: 2,
        mat: 'floor',
        holes: [[-4.5, 4.5, -4.5, 4.5]],
        open: [[-1.25, 1.25, -4.6, 4.6]],
        b: 0.05,
        seg: 0.8,
        ...C
      }),
      { mat: 'copper', up: 0.02, down: 0.42, t: 0.2 }
    );
    glow(4.24, -0.3, 0, 0.06, 0.09, 7.6);
    glow(-2.9, -0.3, -4.24, 2.6, 0.09, 0.06);
    glow(2.9, -0.3, -4.24, 2.6, 0.09, 0.06);
    // island and narrow bridges across the shaft
    cyl(0, -1.4, 0, 1.3, 2.35, 1.45, 8, 'dark', { ...C, ry: Math.PI / 8 });
    cyl(0, 0.05, 0, 1.2, 1.2, 0.04, 32, 'trim', { ...C, solid: false });
    box(0, -0.55, -3.125, 2.5, 0.55, 2.75, 'stone', { b: 0, seg: 0.5 });
    sill('x', -4.5, -1.25, 1.25, 0, { mat: 'copper', w: 0.4, up: 0.02 });
    for (const s of [-1, 1]) glow(s * 1.27, -0.3, -3.3, 0.05, 0.08, 2.2);
    // outer walls: solid base, slit windows above the gallery
    box(15, -2, 0, 2, 6.7, 28, 'stone', { b: 0.1, seg: 1 });
    box(0, -2, -13, 28, 6.7, 2, 'stone', { b: 0.1, seg: 1 });
    {
      const slits = (n, L, f) => {
        const w = (L - (n - 1) * 0.56) / n;
        for (let i = 0; i < n; i++) f(-L / 2 + w / 2 + i * (w + 0.56), w);
      };
      slits(6, 28, (p, w) => box(15, 4.7, p, 1.7, 4.7, w, 'stone', { b: 0.12, seg: 1 }));
      slits(6, 28.4, (p, w) => box(p, 4.7, -13, w, 4.7, 1.7, 'stone', { b: 0.12, seg: 1 }));
    }
    box(15, 9.4, 0, 2.1, 1.1, 28.2, 'stone', { b: 0.1, seg: 1 });
    box(0, 9.4, -13, 28, 1.1, 2.1, 'stone', { b: 0.1, seg: 1 });
    box(13.93, 9.2, 0, 0.3, 0.4, 24, 'copper', { b: 0.05, solid: false });
    box(0, 9.2, -11.93, 27.6, 0.4, 0.3, 'copper', { b: 0.05, solid: false });
    board('z', 14, -12, 12, 0, 0.28, -0.05, 'dark');
    board('x', -12, -14, 14, 0, 0.28, 0.05, 'dark');
    // gallery ring: long east deck, north arm, and a ramp that closes the loop
    edging(
      deck(
        [
          [9.5, 14, -12, 12],
          [-2.5, 9.5, -12, -9]
        ],
        H,
        {
          th: 0.45,
          seg: 0.8,
          open: [
            [-3, 14.1, -12.1, -11.9],
            [13.9, 14.1, -13, 13],
            [9, 14.1, 11.9, 12.1]
          ]
        }
      ),
      { mat: 'copper', up: -0.08, down: 0.5, t: 0.16, gaps: [[9.4, 9.6, 9.1, 12.1]] }
    );
    glow(9.32, H - 0.3, 0, 0.05, 0.07, 15);
    glow(3.4, H - 0.3, -8.83, 10, 0.07, 0.05);
    ramp(3.2, 10.5, 0, 9.55, 10.5, H, 2.7);
    // ground floor: broken wall between outer corridor and shaft
    // the opening in the middle of each side looks at a column
    wall('z', 9.6, -5.4, -1.8, 0, H - 0.35, 0.7);
    wall('z', 9.6, 1.8, 5.4, 0, H - 0.35, 0.7);
    wall('x', -9.1, 1.8, 5.4, 0, H - 0.35, 0.7);
    for (const [x, z] of [
      [9.6, -8.9],
      [9.6, 8.75]
    ])
      pillar(x, z, 0, H - 0.45, 0.85);
    // cover beside the columns, turned from side to side around the shaft
    cover(7.1, 3.7, 1.1, 2.4, 1.2);
    cover(3.7, -7.1, 2.4, 1.1, 1.2);
    box(12.95, 0, -5.4, 2.1, H - 0.45, 0.7, 'stone', { b: 0.06, seg: 0.7 });
    box(10.75, 0, 5.4, 1.7, H - 0.45, 0.7, 'stone', { b: 0.06, seg: 0.7 });
    cover(12.9, 0, 1.3, 1.3, 1.2);
    box(0, 0, -11.2, 0.7, H - 0.45, 1.6, 'stone', { b: 0.06, seg: 0.7 });
    for (const [z, d] of [
      [-9, 4],
      [-1.6, 5],
      [8.5, 5]
    ]) {
      glow(13.95, 2.3, z, 0.06, 0.1, d);
    }
    glow(5, 2.3, -11.95, 7, 0.1, 0.06);
    // four columns carry the cross beams and split the view across the shaft
    for (const [x, z] of [
      [7.2, 0],
      [0, -7.3]
    ]) {
      box(x, 0, z, 1.5, 9.05, 1.5, 'stone', { b: 0.12, seg: 0.8 });
      box(x, 0, z, 1.85, 0.35, 1.85, 'dark', { b: 0.05, ...{ solid: false } });
      box(x, 8.6, z, 1.9, 0.4, 1.9, 'copper', { b: 0.06, solid: false });
    }
    glow(6.42, 2.2, 0, 0.05, 2.6, 0.1);
    glow(0, 2.2, -6.52, 0.1, 2.6, 0.05);
    // gallery cover and the pier that cuts the long sight line
    box(12.95, H, 0, 2.1, 6, 1.3, 'stone', { b: 0.1, seg: 0.8 });
    box(12.95, H, 0, 2.3, 0.35, 1.55, 'dark', { b: 0.05, solid: false });
    for (const z of [-4.2, 4.2]) cover(9.85, z, 0.5, 3.6, 1.05, H);
    cover(3.6, -9.3, 3.2, 0.5, 1.05, H);
    cover(12.9, -6.6, 1.2, 1.2, 1.3, H);
    cover(12.9, 6.6, 1.2, 1.2, 1.3, H);
    // hanging moon clock above the island
    cyl(0, 3.3, 0, 1.0, 1.3, 5.8, 8, 'dark', { ...C, ry: Math.PI / 8 });
    for (const y of [3.65, 5.4, 7.2, 8.6]) cyl(0, y, 0, 1.42, 1.42, 0.16, 8, 'copper', { ...C, ry: Math.PI / 8 });
    // it gets wider towards the top, and the lights lie on it
    for (const [y, r] of [
      [4.1, 1],
      [5.8, 1.08]
    ]) {
      glow(r, y, 0, 0.16, 1.1, 0.1);
      glow(0, y, r, 0.1, 1.1, 0.16);
    }
    box(0, 9.0, 0, 28.4, 0.7, 0.8, 'copper', { ...C, b: 0.08 });
    box(0, 9.02, -6.3, 0.76, 0.66, 12, 'copper', { b: 0.08 });
    {
      const g = new THREE.TorusGeometry(3.3, 0.16, 8, 48);
      kit.add(kit.xf(g, 0, 9.35, 0, 0, Math.PI / 2), 'trim', C);
    }
    // a second ring with little moons around the clock
    {
      const g = new THREE.TorusGeometry(2.3, 0.09, 8, 44);
      kit.add(kit.xf(g, 0, 7.9, 0, 0.6, Math.PI / 2 - 0.42), 'trim', C);
      // what holds it runs through the clock
      kit.add(kit.xf(new THREE.CylinderGeometry(0.05, 0.05, 4.6, 6), 0, 7.9, 0, 0.6, Math.PI / 2 - 0.42), 'trim', C);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257,
          b = new THREE.SphereGeometry(i ? 0.2 : 0.42, 14, 10);
        b.deleteAttribute('uv');
        kit.add(kit.xf(b, Math.cos(a) * 3.3, 9.35, Math.sin(a) * 3.3), i ? 'trim' : 'glow', { ...C, solid: false });
      }
    }
    // the well: water runs down all four walls of the shaft into the dark, crystals grow between it
    box(4.75, -13.5, 0, 0.5, 11.6, 10, 'stone', { b: 0, seg: 2.5 });
    box(0, -13.5, -4.75, 9, 11.6, 0.5, 'stone', { b: 0, seg: 2.5 });
    fall(4.38, -13, 2.7, 0.08, 12.5, 2.4);
    fall(4.38, -13, -3, 0.08, 12.5, 1.5);
    fall(3.1, -13, -4.38, 1.9, 12.5, 0.08);
    fall(-3.1, -13, -4.38, 1.9, 12.5, 0.08);
    const crystal = (x, y, z, s, nx, nz) => {
      for (const [u, v, h, r] of [
        [0, 0, 1.5, 0.16],
        [0.26, 0.1, 1, 0.12],
        [-0.24, 0.16, 1.1, 0.13],
        [0.06, -0.24, 0.8, 0.1],
        [-0.3, -0.2, 0.6, 0.08]
      ]) {
        // every one grows out of the wall with its foot
        const [rx, rz, l] = [0.5 * nz - v, -0.5 * nx - u * 0.6, (h * s) / 2],
          [px, py, pz] = [x + (nx ? -nx * 0.14 : u * s), y + v * s, z + (nz ? -nz * 0.14 : u * s)];
        cyl(px - Math.sin(rz) * l, py + Math.cos(rz) * Math.cos(rx) * l - l, pz + Math.cos(rz) * Math.sin(rx) * l, r * s, 0.02, l * 2, 6, 'glow', {
          rx,
          rz
        });
      }
    };
    crystal(4.4, -2.3, -0.6, 0.9, -1, 0);
    crystal(4.4, -4.6, 0.9, 1.3, -1, 0);
    crystal(-1.6, -3, -4.4, 1.1, 0, 1);
    // warm lamps in the corridors against all the blue, creepers from the galleries and the walls
    for (const z of [-9.6, 1.6, 9.6]) sconce('z', 14, z, 2.55, -1, 0.9);
    sconce('x', -12, 6.5, 2.55, 1, 0.9);
    for (const [x, y, z, nx, nz, d] of [
      [9.45, H, -6.6, -1, 0, 1.7],
      [9.45, H, 8.4, -1, 0, 1.3],
      [6.8, H, -8.95, 0, 1, 1.6],
      [-1.4, H, -8.95, 0, 1, 1.2],
      [13.95, 9.4, 4.6, -1, 0, 3.4],
      [13.95, 9.4, -10.4, -1, 0, 2.6],
      [4.6, 9.4, -11.95, 0, 1, 3],
      [-6.4, 9.4, -11.95, 0, 1, 2.2]
    ])
      creeper(x, y, z, nx, nz, d);
    // outside: silhouettes seen through the slits and above the rim
    cyl(20, -8, -9, 1.7, 1.0, 27, 6, 'stone');
    cyl(20, 19, -9, 1.3, 0.05, 4, 6, 'copper');
    arch(18.6, 5, 4.6, Math.PI / 2, 3, 8.5, 0.5);
    for (const s of [-1, 1]) stem(18.6, 5 + s * 4.6, 0.55, 3.1, 'stone');
    rock(0, -9, -11, 17, 22, 8);
    rock(0, -9, 11, 17, 22, 8);
    rock(13, -8, 0, 7, 19, 13);
    rock(-13, -8, 0, 7, 19, 13);
    const pads = [];
    for (const s of [1, -1]) {
      const a = V(7.3 * s, 0, -6.4 * s),
        b = V(-10.8 * s, H, 0);
      pads.push({ a, b, v: launchVel(a, b, 1.9), r: 1.05 });
    }
    return {
      spawns: spawns(
        [
          [12.4, 0, -10.6, Math.PI, 0],
          [12.3, 0, 10.5, 0, 0],
          [6.6, 0, -10.7, Math.PI / 2, 0],
          [12.7, H, -10.4, Math.PI, 0],
          [12.7, H, 10.2, 0, 0],
          [12.6, 0, 2.6, Math.PI / 2, 0],
          [2.6, H, -10.9, -Math.PI / 2, 0]
        ],
        true
      ),
      pads,
      heavy: V(0, 0.1, 0),
      zones: [V(8, 0, -8), V(0, 0.1, 0), V(-8, 0, 8)],
      ammo: [V(12.2, 0, -2.6), V(-12.2, 0, 2.6), V(12.2, H, -4.6), V(-12.2, H, 4.6)],
      bounds: { x: 15, z: 13 },
      killY: -14,
      center: V(0, 0, 0),
      banners: [
        [11.75, 9.1, -11.85, 1.3, 3.6, 0],
        [-11.75, 9.1, 11.85, 1.3, 3.6, Math.PI],
        [13.88, 9.1, -6, 1.2, 3.4, -Math.PI / 2],
        [-13.88, 9.1, 6, 1.2, 3.4, Math.PI / 2]
      ]
    };
  }
};
