// The banners behind a name, drawn here and nowhere else: black, white and grey, slanted cuts and metal. The one colour in each is handed
// in, it is the player's or the side's. Everything lies on W x H; the emblem stands on the left, so what there is to see is on the right.
import { DIAMOND, LEAN, METAL, OCTAGON, blade, feather, mix, outline, pieces, skull, stone, stroke, sym, trace } from './emblems.js';
import { BANNERS } from '../game/cards.js';
import { iconPath } from './icons.js';

export const W = 480,
  H = 100;
const [, STEEL, GOLD, IVORY] = METAL,
  /** metal that stays in the background */
  DULL = [[20, 22, 25], [98, 104, 112]], // prettier-ignore
  /** where the middle of most pictures is: between a short name and the level */
  MID = [318, 50];

/** the colour in the light, as it is, and in the shade */
function shades(color) {
  const n = /^#[0-9a-f]{6}$/i.test(color) ? parseInt(color.slice(1), 16) : 0x7f848b,
    c = [n >> 16, (n >> 8) & 255, n & 255];
  return { light: mix([c, [255, 255, 255]], 0.45), full: mix([c, c], 0), deep: mix([c, [11, 11, 12]], 0.62), rgb: c.join() };
}
/** a slanted strip over the full height, at: its middle, w: how wide */
function strip(x, at, w, fill, y0 = 0, y1 = H) {
  const px = y => at + (H / 2 - y) * LEAN;
  trace(x, [[px(y0) - w / 2, y0], [px(y0) + w / 2, y0], [px(y1) + w / 2, y1], [px(y1) - w / 2, y1]]); // prettier-ignore
  x.fillStyle = fill;
  x.fill();
}
/** light of the colour behind something */
function glow(x, { rgb }, [cx, cy], R, a = 0.8) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.5, `rgba(${rgb},${a * 0.35})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
}
/** a plate with a flat top: every edge as bright as it faces the light */
const plate = (L, k = 0.86) => {
  const n = L.length,
    cx = L.reduce((s, p) => s + p[0], 0) / n,
    cy = L.reduce((s, p) => s + p[1], 0) / n;
  return [L, L.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k])];
};
const move = (piece, [dx, dy]) => piece.map(L => L.map(([x, y]) => [x + dx, y + dy]));
const fan = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/** metal rails above and below: only what prestige gives has them */
function rails(x, metal) {
  for (const y of [0, H - 5]) {
    const g = x.createLinearGradient(0, 0, W, 0);
    [0.35, 0.95, 0.5, 1, 0.4].forEach((k, i) => g.addColorStop(i / 4, mix(metal, k)));
    x.fillStyle = g;
    x.fillRect(0, y, W, 5);
    x.fillStyle = '#0b0b0c';
    x.fillRect(0, y ? y - 2 : 5, W, 2);
  }
}

const DRAW = {
  plain(x) {
    strip(x, 330, 34, 'rgba(255,255,255,.05)');
    strip(x, 376, 34, 'rgba(255,255,255,.05)');
  },
  lines(x, c) {
    pieces(x, STEEL, [stroke(300, 70, 14, 50)], 6);
    strip(x, 348, 28, c.full);
    strip(x, 338, 7, c.light);
  },
  hazard(x, c) {
    for (const [y0, y1] of [[0, 15], [85, 100]]) for (let i = 0; i < 19; i++) strip(x, 10 + i * 28, 15, i > 14 ? c.full : '#b9bfc7', y0, y1); // prettier-ignore
    x.fillStyle = '#0b0b0c';
    for (const y of [15, 82]) x.fillRect(0, y, W, 3);
  },
  vents(x, c) {
    glow(x, c, [330, 60], 170, 1);
    for (let i = 0; i < 12; i++) {
      const at = 200 + i * 25,
        g = x.createLinearGradient(at - 9, 0, at + 9, 0);
      g.addColorStop(0, '#8b929b');
      g.addColorStop(0.22, '#3d434b');
      g.addColorStop(1, '#17191c');
      strip(x, at, 18, g);
    }
  },
  shrapnel(x, c) {
    glow(x, c, [440, 50], 210, 0.55);
    // [where, how large, how far turned]
    const L = [[226, 22, 5, 20], [246, 74, 7, 140], [268, 40, 9, 75], [292, 82, 10, 10], [300, 18, 12, 200], [330, 54, 17, 40], [356, 14, 13, 100], [364, 88, 18, 250], [398, 44, 25, 160], [430, 90, 24, 20], [440, 10, 22, 80], [470, 50, 30, 120]]; // prettier-ignore
    L.forEach(([px, py, r, turn], i) => {
      const at = (a, k) => [px + Math.cos(((turn + a) * Math.PI) / 180) * r * k, py + Math.sin(((turn + a) * Math.PI) / 180) * r * k];
      pieces(x, i % 4 === 1 ? c.metal : STEEL, [plate([at(0, 1.5), at(115, 0.8), at(215, 1.1)], 0.3)], 3);
    });
  },
  range(x, c) {
    x.lineJoin = 'miter';
    for (const [r, w, col] of [
      [96, 2, '#33383f'],
      [72, 9, '#2b3036'],
      [48, 3, '#7d848d'],
      [30, 8, c.full]
    ]) {
      // prettier-ignore
      trace(x, move([outline(OCTAGON).map(([a, b]) => [a * r, b * r])], MID)[0]);
      x.strokeStyle = col;
      x.lineWidth = w;
      x.stroke();
    }
    x.fillStyle = '#d3d8de';
    x.fillRect(MID[0] - 150, 49, 126, 2);
    x.fillRect(MID[0] + 24, 49, 138, 2);
    x.fillRect(MID[0] - 1, 0, 2, 26);
    x.fillRect(MID[0] - 1, 74, 2, 26);
    pieces(x, c.metal, [plate(outline(DIAMOND).map(([a, b]) => [MID[0] + a * 14, 50 + b * 14]), 0.2)], 4); // prettier-ignore
  },
  tread(x, c) {
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 22; i++) {
        const a = (i + j) % 2 ? 45 : -45,
          at = [i * 24 + 6, j * 24 + 2],
          bar = blade(a, -13, 13, 4, at);
        bar[0] = [blade(a, -13, 0, 4, at)[0][0], ...bar[0].slice(1)];
        pieces(x, i > 12 && i < 15 ? c.metal : DULL, [bar], 1);
      }
  },
  tracer(x, c) {
    // [height, where the head is, length, thickness]
    for (const [y, head, len, w, own] of [
      [14, 300, 190, 2],
      [24, 452, 300, 3, 1],
      [37, 372, 150, 2],
      [50, 330, 260, 4.5, 1],
      [61, 470, 210, 2],
      [71, 282, 160, 2],
      [80, 408, 330, 3.5],
      [90, 350, 120, 2, 1]
    ]) {
      // prettier-ignore
      const g = x.createLinearGradient(head - len, 0, head, 0),
        rgb = own ? c.rgb : '200,206,213';
      g.addColorStop(0, `rgba(${rgb},0)`);
      g.addColorStop(0.9, `rgba(${rgb},.95)`);
      g.addColorStop(1, '#fff');
      trace(x, [[head - len, y], [head - 8, y - w], [head + 6, y], [head - 8, y + w]]); // prettier-ignore
      x.fillStyle = g;
      x.fill();
    }
  },
  steel(x, c) {
    x.fillStyle = c.full;
    x.fillRect(180, 0, W, H);
    // large plates with the colour in the gaps between them
    const L = [[[-10, -10], [236, -10], [206, 110], [-10, 110]], [[243, -10], [330, -10], [274, 62], [226, 58]], [[224, 66], [276, 70], [306, 110], [213, 110]], [[339, -10], [404, -10], [372, 110], [316, 110], [282, 66]], [[411, -10], [490, -10], [490, 40], [396, 48]], [[394, 56], [490, 48], [490, 110], [380, 110]]]; // prettier-ignore
    pieces(x, DULL, L.map(p => plate(p, 0.93)), 1); // prettier-ignore
    L.forEach((p, i) => {
      trace(x, plate(p, 0.93)[1]);
      const g = x.createLinearGradient(p[0][0], 0, p[0][0] + 130, 100);
      g.addColorStop(0, ['#1e2125', '#5b626b', '#343940', '#4a5058', '#6a717a', '#2c3036'][i]);
      g.addColorStop(1, '#17191c');
      x.fillStyle = g;
      x.fill();
    });
  },
  tally(x, c) {
    pieces(x, STEEL, fan(4, i => stroke(262 + i * 30, 34, 7, 50))); // prettier-ignore
    pieces(x, c.metal, [[[[222, 68], [386, 24], [389, 34], [225, 78]], [[228, 71], [383, 30], [383, 30], [228, 71]]]]); // prettier-ignore
  },
  skulls(x, c) {
    for (let i = 0; i < 7; i++) {
      const own = i === 3;
      if (own) glow(x, c, [214 + i * 40, 50], 74, 0.9);
      x.globalAlpha = own ? 1 : 0.3;
      skull(x, own ? 2.9 : 2.3, 214 + i * 40, own ? 49 : 54, own ? c.deep : '#0b0b0c', own);
    }
    x.globalAlpha = 1;
  },
  through(x, c) {
    for (const px of [262, 318, 374]) skull(x, 2.5, px, 52, '#17191c');
    glow(x, c, [410, 40], 90, 0.7);
    pieces(x, c.metal, [[[[180, 38], [396, 33], [424, 40], [396, 47], [180, 42]], [[182, 40], [398, 40], [420, 40], [398, 40], [182, 40]]]], 4); // prettier-ignore
  },
  crowns(x, c) {
    for (let i = 0; i < 6; i++) sym(x, iconPath('crown'), 1.7, { dx: 218 + i * 50, dy: i % 2 ? 24 : 78, tint: '#4a5058' });
    glow(x, c, MID, 90, 0.9);
    sym(x, iconPath('crown'), 3.2, { dx: MID[0], dy: MID[1] });
  },

  p1(x, c) {
    glow(x, c, MID, 150, 0.7);
    pieces(x, STEEL, [stroke(MID[0], 78, 26, 50)], 8);
    rails(x, STEEL);
  },
  p2(x, c) {
    glow(x, c, MID, 160, 0.8);
    pieces(x, STEEL, [stroke(286, 78, 20, 50), stroke(350, 78, 20, 50)], 8);
    rails(x, STEEL);
  },
  p3(x, c) {
    for (const dx of [-104, 104]) stone(x, 44, [MID[0] + dx, 50], STEEL);
    glow(x, c, MID, 120, 0.9);
    stone(x, 74, MID, STEEL);
    pieces(x, c.metal, [stroke(MID[0] - 10, 25, 6, 50), stroke(MID[0] + 10, 25, 6, 50)], 1);
    rails(x, STEEL);
  },
  p4(x, c) {
    glow(x, c, MID, 170, 0.8);
    pieces(x, GOLD, [-152, -28, 152, 28].map(a => blade(a, 16, 150, 15, MID)), 6); // prettier-ignore
    pieces(x, c.metal, [plate(outline(DIAMOND).map(([a, b]) => [MID[0] + a * 30, 50 + b * 30]), 0.3)], 6); // prettier-ignore
    rails(x, GOLD);
  },
  p5(x, c) {
    glow(x, c, [MID[0], 80], 170, 0.8);
    for (const [a, R] of [[2, 132], [14, 146], [26, 150], [40, 134]]) wing(x, GOLD, a, R, 11, [MID[0], 88]); // prettier-ignore
    stone(x, 34, [MID[0], 62], GOLD);
    rails(x, GOLD);
  },
  p6(x, c) {
    glow(x, c, [MID[0], 100], 190, 1);
    pieces(x, GOLD, [0, 180, -20, -160, -40, -140, -61, -119, -90].map((a, i) => blade(a, 20, i > 5 ? 100 : 158, 13, [MID[0], 100])), 6); // prettier-ignore
    rails(x, GOLD);
  },
  p7(x, c) {
    glow(x, c, MID, 190, 0.8);
    pieces(x, GOLD, [-150, -30, 150, 30, -120, -60, 120, 60].map(a => blade(a, 14, 96, 9, MID)), 5); // prettier-ignore
    pieces(x, IVORY, [-90, 90].map(a => blade(a, 10, 64, 14, MID)), 5); // prettier-ignore
    pieces(x, IVORY, [0, 180].map(a => blade(a, 10, 170, 15, MID)), 5); // prettier-ignore
    pieces(x, c.metal, [plate(outline(DIAMOND).map(([a, b]) => [MID[0] + a * 21, 50 + b * 21]), 0.3)], 5); // prettier-ignore
    rails(x, IVORY);
  },
  p8(x, c) {
    glow(x, c, MID, 190, 0.8);
    for (const [a, R] of [[-26, 118], [-14, 142], [-2, 158], [10, 166], [22, 160], [35, 130]]) wing(x, IVORY, a, R, 10, [MID[0], 62]); // prettier-ignore
    for (const [a, R] of [[-16, 70], [2, 82], [20, 84], [40, 74]]) wing(x, GOLD, a, R, 9, [MID[0], 58]); // prettier-ignore
    stone(x, 36, MID, IVORY);
    rails(x, IVORY);
  },
  p9(x, c) {
    glow(x, c, MID, 230, 1);
    pieces(x, IVORY, fan(24, i => blade(i * 15 + 7.5, 40, i % 2 ? 78 : 150, 7, MID)), 4); // prettier-ignore
    stone(x, 45, MID, GOLD, OCTAGON);
    glow(x, c, [MID[0] - 16, 32], 26, 0.8);
    rails(x, IVORY);
  },
  p10(x, c) {
    const light = x.createRadialGradient(...MID, 6, ...MID, 190);
    light.addColorStop(0, '#fff');
    light.addColorStop(0.2, c.light);
    light.addColorStop(0.55, c.full);
    light.addColorStop(1, c.deep);
    x.fillStyle = light;
    x.fillRect(0, 0, W, H);
    // it broke from the middle: rays of cracks, and rings of plates between them that lie the closer the farther out they are
    const RAYS = [0, 21, 38, 62, 97, 124, 146, 163, 184, 203, 222, 251, 281, 305, 324, 341],
      RING = [15, 46, 98, 176, 360];
    for (let j = 0; j < RING.length - 1; j++)
      RAYS.forEach((a, i) => {
        const b = RAYS[i + 1] ?? 360,
          gap = 2.6 - j * 0.35,
          jag = k => 1 + 0.13 * Math.sin(k * 7.3 + j * 2.1),
          at = (deg, r, side) => {
            const w = (deg * Math.PI) / 180;
            return [MID[0] + Math.cos(w) * r * 1.15 - Math.sin(w) * side * gap, 50 + Math.sin(w) * r * 0.9 + Math.cos(w) * side * gap];
          },
          [r, R] = [RING[j] + gap, RING[j + 1] - gap],
          L = [at(a, r * jag(a), 1), at(a, R * jag(a), 1), at(b, R * jag(b), -1), at(b, r * jag(b), -1)];
        pieces(x, [GOLD, IVORY, GOLD, DULL][j], [plate(L, j > 2 ? 0.95 : 0.55)], 1.5);
        if (j < 3) return;
        trace(x, plate(L, 0.95)[1]);
        x.fillStyle = i % 2 ? '#24282d' : '#1b1e22';
        x.fill();
      });
    rails(x, IVORY);
  }
};
/** the same feather to both sides, a: degrees above the horizon */
function wing(x, metal, a, R, w, [cx, cy]) {
  const right = feather(-a, 12, R, w);
  pieces(x, metal, [right, right.map(L => L.map(([px, py]) => [-px, py]).reverse())].map(p => move(p, [cx, cy])), 5); // prettier-ignore
}

/** draws a banner on W x H */
export function paint(x, id, color) {
  const c = shades(color),
    rail = BANNERS[id].by?.prestige ? 7 : 0,
    g = x.createLinearGradient(0, 0, W * 0.5, H * 2);
  c.metal = [c.deep, c.light].map(s => s.match(/\d+/g).map(Number));
  g.addColorStop(0, '#2b2f35');
  g.addColorStop(0.5, '#1a1c20');
  g.addColorStop(1, '#101113');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.lineJoin = 'miter';
  x.miterLimit = 3;
  DRAW[id](x, c);
  // the emblem stands on quiet ground
  const calm = x.createLinearGradient(90, 0, 230, 0);
  calm.addColorStop(0, 'rgba(16,17,19,.92)');
  calm.addColorStop(1, 'rgba(16,17,19,0)');
  x.fillStyle = calm;
  x.fillRect(0, rail, 230, H - rail * 2);
  // whose it is, along the cut at the left, as on every plate with a name
  strip(x, 20, 10, c.full, rail, H - rail);
}
