// The badges of the medals, drawn here and nowhere else. Each is a plate cut in two by the slant of the logo, bright above and deep below, in the colour of
// its family, with a white symbol large enough to be read beside the crosshair. What is rare carries the strokes of the logo on both sides: one in
// silver, two in gold. Everything lies on a square from -50 to 50. Each badge is drawn once per size and kept.
import { clamp, lerp } from '../util.js';
import { MEDALS } from '../game/medals.js';
import { SKULL, SKULL_CRACK, SKULL_FACE, SKULL_SHADE, iconPath } from './icons.js';

/** colour of the field [light, full, deep] and outline of the plate, half of it, from the top to the bottom */
const FAMILY = {
  aim: { col: ['#ff8a7a', '#f02f35', '#8e0c18'], half: [[0, -47], [37, -30], [37, 12], [0, 47]] }, // prettier-ignore
  multi: { col: ['#ffe08a', '#ffa51f', '#b25a00'], half: [[0, -42], [28, -42], [48, 0], [28, 42], [0, 42]] }, // prettier-ignore
  streak: { col: ['#d9b8ff', '#8e49ff', '#4517a3'], half: [[0, -48], [14, -36], [40, -40], [40, 20], [0, 48]] }, // prettier-ignore
  rival: { col: ['#a9d2ff', '#2f7dff', '#0f3c9e'], half: [[0, -42], [40, -42], [40, 4], [22, 34], [0, 46]] }, // prettier-ignore
  feat: { col: ['#9ffbee', '#14b8b0', '#04625f'], half: [[0, -48], [44, -4], [44, 4], [0, 48]] }, // prettier-ignore
  blast: { col: ['#ffc79a', '#ff6a1f', '#a83303'], half: [[0, -42], [26, -42], [42, -26], [42, 26], [26, 42], [0, 42]] }, // prettier-ignore
  steel: { col: ['#dbe4ee', '#7c8c9e', '#37434f'], half: [[0, -46], [32, -34], [32, 30], [0, 46]] } // prettier-ignore
};
/** metal of the rim by tier: in the dark and in the light */
export const METAL = [null, [[62, 70, 80], [236, 242, 248]], [[112, 66, 14], [255, 232, 160]], [[126, 96, 60], [255, 250, 232]]]; // prettier-ignore
/** the same for a medal: steel, silver, gold */
const RIM = [null, [[46, 52, 60], [188, 198, 208]], [[92, 102, 114], [250, 252, 255]], [[150, 84, 6], [255, 228, 124]]]; // prettier-ignore
const LIGHT = [-0.5, -0.87],
  BLACK = '#0b0b0c';

const P = d => new Path2D(d);
// symbols that the icon set does not have, 24 px high like the icons
const KNIFE = P('M12 0L15.2 5.500V14.500H8.800V5.500zM6.500 15.500H17.500V18H13.900V24H10.100V18H6.500z'),
  DROP = P('M12 0.500L16 7 19.500 13V17.500L16 22 12 23.500 8 22 4.500 17.500V13L8 7zM8 14.500L7.500 17 10 20 11.500 20 9.500 17z'),
  GHOST = P('M12 1L18 3.500 20.500 9V22.500L16.800 19.500 14.400 22.500 12 19.500 9.600 22.500 7.200 19.500 3.500 22.500V9L6 3.500zM7.500 8.500V13L11 11.500V9.500zM16.500 8.500V13L13 11.500V9.500z'), // prettier-ignore
  HEART = P('M12 22.500L2 12V6L6 2H9.500L12 5 14.500 2H18L22 6V12zM3.500 11H8L10 7.500 12.500 15 14.500 11H20.500V9.300H13.500L12.600 11 10.200 4.500 7 9.300H3.500z'), // prettier-ignore
  POWER = P('M10.200 0.500H13.800V12H10.200zM7.500 3.500V7.800L5.500 11V15L9 18.800H15L18.500 15V11L16.500 7.800V3.500L20 5.800 22.500 10.200V16.500L16.800 22.800H7.200L1.500 16.500V10.200L4 5.800z'), // prettier-ignore
  TURN = P('M2 9L9 2V6H17L22 11V14H18V12L15.500 10H9V16zM22 15L15 22V18H7L2 13V11L6 11V12L8.500 14H15V9.500z'),
  RISE = P('M1 19.500L8 11.500 12 15.500 17 8.500 13.500 7 22.500 2 23 12.500 19.800 10.200 12.300 20.800 8 16.500 4 21.500z'),
  FLAME = P('M12.500 0L14 6 18 10.500 18.500 7.500 21 13V17.500L17.500 22 14.500 23.500 16 19.500 12 14 8.500 19.500 9.800 23.500 6.500 22 3 17.500V12.500L6.500 7.500 7.500 11z'), // prettier-ignore
  BOLT = P('M14.500 0L4 13.500H10.500L7.500 24 20 9.500H13z'),
  CROWN = P('M1 6L7 11.500 12 2 17 11.500 23 6 20.500 18H3.500zM3.500 19.500H20.500V22.500H3.500z'),
  FAR = P('M12 0.500L15.200 1 14.700 3.600A8.800 8.800 0 0 0 9.300 3.600L8.800 1zM11 5.500H13V9H11zM23.500 12L23 15.200 20.400 14.700A8.800 8.800 0 0 0 20.400 9.300L23 8.800zM18.500 11V13H15V11zM12 23.500L8.800 23 9.300 20.400A8.800 8.800 0 0 0 14.700 20.400L15.200 23zM13 18.500H11V15H13zM.500 12L1 8.800 3.600 9.300A8.800 8.800 0 0 0 3.600 14.700L1 15.200zM5.500 13V11H9V13zM12 10.200L13.800 12 12 13.800 10.200 12z'), // prettier-ignore
  HORNS = P('M-9 -8L-15 -11 -16.500 -19 -10.500 -14.500 -5 -13zM9 -8L15 -11 16.500 -19 10.500 -14.500 5 -13z');

/** a symbol with light from above and its shadow on the enamel; s: size, turn: degrees */
export function sym(x, path, s = 2.2, { dx = 0, dy = 0, turn = 0, mid = 12, tint } = {}) {
  x.save();
  x.translate(dx, dy);
  x.rotate((turn * Math.PI) / 180);
  x.scale(s, s);
  x.translate(-mid, -mid);
  x.save();
  x.translate(0.5, 1.1);
  x.fillStyle = 'rgba(0,0,0,.5)';
  x.fill(path, 'evenodd');
  x.restore();
  const [u, v] = [Math.sin((turn * Math.PI) / 180) * 12, Math.cos((turn * Math.PI) / 180) * 12], // down, however it is turned
    g = x.createLinearGradient(mid - u, mid - v, mid + u, mid + v);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.5, tint || '#f0f3f6');
  g.addColorStop(0.52, tint || '#cfd6de');
  g.addColorStop(1, tint || '#aab4c0');
  x.fillStyle = g;
  x.fill(path, 'evenodd');
  x.restore();
}
/** the skull of this game, s: size; dark: what is dark in it */
export function skull(x, s, dx, dy, dark, crack) {
  x.save();
  x.translate(dx, dy);
  x.scale(s, s);
  x.lineJoin = 'miter';
  x.strokeStyle = dark;
  x.lineWidth = 3;
  x.stroke(SKULL);
  x.fillStyle = '#fff';
  x.fill(SKULL);
  x.fillStyle = '#b4bdc8';
  x.fill(SKULL_SHADE);
  x.fillStyle = dark;
  x.fill(SKULL_FACE);
  if (crack) x.fill(SKULL_CRACK);
  x.restore();
}
const skulls = (s, at) => (x, dark) => at.forEach(([dx, dy, k = 1]) => skull(x, s * k, dx, dy, dark));
/** a symbol of a medal: flat and white with a black edge, its lower half in the shade like the plate behind it */
function mark(x, path, s, { dx = 0, dy = 0, turn = 0, mid = 12 } = {}) {
  const put = f => {
    x.save();
    x.translate(dx, dy);
    x.rotate((turn * Math.PI) / 180);
    x.scale(s, s);
    x.translate(-mid, -mid);
    f();
    x.restore();
  };
  x.lineJoin = 'round';
  put(() => {
    x.strokeStyle = x.fillStyle = BLACK;
    x.lineWidth = 7 / s;
    x.stroke(path);
  });
  put(() => ((x.fillStyle = '#ffffff'), x.fill(path, 'evenodd')));
  x.save();
  below(x);
  x.clip();
  put(() => ((x.fillStyle = '#c9d1da'), x.fill(path, 'evenodd')));
  x.restore();
}
const own = (path, s, o) => x => mark(x, typeof path === 'string' ? iconPath(path) : path, s, o);

/** every medal: its family and what is on it */
const LOOK = {
  multi2: ['multi', skulls(1.32, [[-15, 0], [15, 0]])], // prettier-ignore
  multi3: ['multi', skulls(1.2, [[-18, 8], [18, 8], [0, -8, 1.12]])], // prettier-ignore
  multi4: ['multi', skulls(1.02, [[0, -21], [-23, 0], [23, 0], [0, 17, 1.2]])], // prettier-ignore
  multi5: ['multi', skulls(0.94, [[-14, -20], [14, -20], [-25, 9], [25, 9], [0, 12, 1.42]])], // prettier-ignore
  multi6: ['multi', (x, dark) => (skulls(0.8, [[0, -27], [-24, -16], [24, -16], [-25, 14], [25, 14]])(x, dark), skull(x, 1.75, 0, 8, dark, true))], // prettier-ignore
  spree: ['streak', own(FLAME, 2.35)],
  unstoppable: ['streak', own(BOLT, 2.5)],
  untouchable: ['streak', own(CROWN, 2.35)],
  collateral: [
    'aim',
    (x, dark) => {
      skulls(1.3, [[-15, 1], [15, 1]])(x, dark); // prettier-ignore
      // the bullet, right through both
      for (const [fill, h] of [
        [dark, 5],
        ['#ffd77a', 2.2]
      ]) {
        // prettier-ignore
        trace(x, [[-36, -8 - h * 0.4], [22, -8 - h], [36, -8], [22, -8 + h], [-36, -8 + h * 0.4]]); // prettier-ignore
        x.fillStyle = fill;
        x.fill();
      }
    }
  ],
  noscope: ['aim', own('noscope', 2.25, { dy: -3 })],
  headshot: ['aim', (x, dark) => skull(x, 2, 0, -2, dark, true)],
  longshot: ['aim', own(FAR, 2.25, { dy: -3 })],
  first: ['aim', own(DROP, 2.3, { dy: -4 })],
  backstab: ['steel', own(KNIFE, 2.35, { turn: 180, dy: -2 })],
  blade: ['steel', own(KNIFE, 2.4, { turn: 40 })],
  airborne: ['feat', own('air', 2.2)],
  fall: ['feat', own('fall', 2.1)],
  afterlife: ['feat', own(GHOST, 2.25)],
  close: ['feat', own(HEART, 2.25, { dy: 2 })],
  comeback: ['feat', own(RISE, 2.2)],
  bullseye: ['steel', own('dagger', 2.3)],
  sentback: [
    'blast',
    (x, dark) => (
      mark(x, TURN, 2.5, { dy: 1 }),
      x.beginPath(),
      x.arc(0, 1, 12, 0, 7),
      (x.fillStyle = dark),
      x.fill(),
      mark(x, iconPath('grenade'), 0.95, { dy: 1 })
    )
  ],
  attached: ['blast', own('sticky', 2.2)],
  burnt: ['blast', own('fire', 2.25)],
  dazzled: ['feat', own('flash', 2.25)],
  slam: ['blast', own('slam', 2.25)],
  strike: ['blast', own('strike', 2.3)],
  crushed: ['blast', own('crate', 2.3)],
  shutdown: ['rival', own(POWER, 2.2, { dy: -1 })],
  shutdown2: ['rival', own(POWER, 2.2, { dy: -1 })],
  revenge: ['rival', (x, dark) => (mark(x, KNIFE, 2.2, { turn: 38, dy: -2 }), mark(x, KNIFE, 2.2, { turn: -38, dy: -2 }))],
  payback: ['rival', own(TURN, 2.15, { dy: -2 })],
  nemesis: ['rival', (x, dark) => (mark(x, HORNS, 1.75, { mid: 0, dy: 4 }), skull(x, 1.75, 0, 4, dark))],
  avenger: ['rival', (x, dark) => (mark(x, KNIFE, 2.3, { dy: -2 }), wings(x))]
};
/** two strokes on each side of the blade */
function wings(x) {
  x.fillStyle = '#dfe5ec';
  for (const s of [-1, 1])
    for (const [y, w] of [
      [-12, 17],
      [-2, 13]
    ]) {
      // prettier-ignore
      x.beginPath();
      for (const [px, py] of [[11, y + 8], [11 + w, y - 4], [11 + w - 2, y + 4], [11, y + 14]]) x.lineTo(px * s, py); // prettier-ignore
      x.fill();
    }
}

export const outline = half => [...half, ...half.filter(([x]) => x).reverse().map(([x, y]) => [-x, y])], // prettier-ignore
  shrink = (L, k) => L.map(([x, y]) => [x * k, y * k]),
  trace = (x, L) => {
    x.beginPath();
    for (const [px, py] of L) x.lineTo(px, py);
    x.closePath();
  },
  mix = ([a, b], k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k))})`;

/** a rim out of one flat piece per edge, each as bright as it faces the light; dent: it leads inwards */
export function rim(x, from, to, metal, dent) {
  from.forEach((a, i) => {
    const j = (i + 1) % from.length,
      b = from[j],
      n = [b[1] - a[1], a[0] - b[0]],
      l = Math.hypot(...n) || 1,
      k = ((n[0] * LIGHT[0] + n[1] * LIGHT[1]) / l) * (dent ? -1 : 1);
    trace(x, [a, b, to[j], to[i]]);
    x.fillStyle = x.strokeStyle = mix(metal, clamp(0.5 + 0.5 * k, 0, 1) ** 1.3);
    x.lineWidth = 0.4;
    x.fill();
    x.stroke();
  });
}
// ---------- single pieces of the same metal, for what is not a plate: the emblems of prestige and the banners.
// A piece is [points clockwise, where each of them goes on the ridge]
const turned = (L, deg, [cx, cy]) => {
  const a = (deg * Math.PI) / 180,
    [c, s] = [Math.cos(a), Math.sin(a)];
  return L.map(([x, y]) => [x * c - y * s + cx, x * s + y * c + cy]);
};
/** the same piece on the other side of x = 0; turned round, so that the light still comes from the same side */
const mirrored = piece => piece.map(L => L.map(([x, y]) => [-x, y]).reverse());
/** how far a stroke leans, as on the logo */
export const LEAN = 0.3;
/** a blade that points away from `at`: from r to R, w: half its width */
export const blade = (deg, r, R, w, at = [0, 0]) => {
  const m = r + (R - r) * 0.3;
  return [turned([[r, 0], [m, -w], [R, 0], [m, w]], deg, at), turned([[r, 0], [m, 0], [R, 0], [m, 0]], deg, at)]; // prettier-ignore
};
/** a feather: narrow at its root, its end cut at a slant */
export const feather = (deg, r, R, w, at = [0, 0]) => [
  turned([[r, -w * 0.5], [R, -w], [R - w * 1.8, w], [r, w * 0.6]], deg, at), // prettier-ignore
  turned([[r + w, 0], [R - w * 0.9, 0], [R - w * 1.7, w * 0.35], [r + w, w * 0.1]], deg, at) // prettier-ignore
];
/** a stroke of the logo, h: half its height, w: half its width */
export const stroke = (cx, h, w, cy = 0) => {
  const at = (y, side) => [cx - y * LEAN + side, y + cy];
  return [
    [at(-h, -w), at(-h, w), at(h, w), at(h, -w)],
    [at(w - h, 0), at(w - h, 0), at(h - w, 0), at(h - w, 0)]
  ];
};
/** pieces with a black edge around each; colors: one of METAL */
export function pieces(x, colors, L, edge = 5) {
  for (const [out, ridge] of L) {
    trace(x, out);
    x.strokeStyle = BLACK;
    x.lineWidth = edge;
    x.stroke();
    rim(x, out, ridge, colors);
  }
}
export const pairs = L => L.flatMap(p => [p, mirrored(p)]);
/** plates and stones: half their outline, from the top to the bottom */
export const DIAMOND = [[0, -1], [0.8, 0], [0, 1]], // prettier-ignore
  OCTAGON = [[0, -1], [0.42, -1], [1, -0.42], [1, 0.42], [0.42, 1], [0, 1]]; // prettier-ignore
/** a black stone in a setting, R: half its height */
export function stone(x, R, [cx, cy], setting, half = DIAMOND) {
  const out = outline(half),
    at = k => out.map(([px, py]) => [px * R * k + cx, py * R * k + cy]);
  pieces(x, setting, [[at(1), at(0.84)]]);
  rim(x, at(0.84), at(0.74), setting, true);
  trace(x, at(0.74));
  x.fillStyle = dark(x, R, cx, cy);
  x.fill();
}
/** light on something black */
export function dark(x, R, cx, cy) {
  const g = x.createLinearGradient(cx - R * 0.5, cy - R * 0.6, cx + R * 0.4, cy + R * 0.6);
  g.addColorStop(0, '#3c424b');
  g.addColorStop(0.5, '#15171a');
  g.addColorStop(1, '#050506');
  return g;
}

/** the strokes of the logo beside the plate of a rare medal: [distance from the plate, half its height, half its width], the first one behind it */
const WINGS = [null, [], [[8, 30, 5.5]], [[8, 36, 6.5], [22, 24, 4.5]]]; // prettier-ignore
function wing(x, tier, half, metal) {
  const wide = Math.max(...half.map(([px]) => px));
  for (const [gap, h, w] of WINGS[tier])
    for (const s of [-1, 1]) {
      const [out, ridge] = stroke(s * (wide + gap), h, w);
      trace(x, out);
      x.strokeStyle = BLACK;
      x.lineWidth = 7;
      x.stroke();
      rim(x, out, ridge, metal);
    }
}
/** the line in which a plate is cut: everything below it is in the shade */
const below = x => trace(x, [[LEAN * 60 + 2, -60], [90, -60], [90, 60], [-LEAN * 60 + 2, 60]]); // prettier-ignore
/** the badge of a medal on a square from -50 to 50; the strokes reach out to 84 */
function draw(x, id) {
  const { tier } = MEDALS[id],
    [family, symbol] = LOOK[id],
    { col, half } = FAMILY[family],
    metal = RIM[tier],
    out = outline(half),
    field = shrink(out, 0.87);
  x.lineJoin = 'miter';
  wing(x, tier, half, metal);
  trace(x, out);
  x.strokeStyle = x.fillStyle = BLACK;
  x.lineWidth = 7;
  x.stroke();
  x.fill();
  rim(x, out, shrink(out, 0.91), metal);
  x.save();
  trace(x, field);
  x.clip();
  const g = x.createLinearGradient(-20, -46, 10, 46);
  g.addColorStop(0, col[0]);
  g.addColorStop(0.45, col[1]);
  g.addColorStop(1, col[1]);
  x.fillStyle = g;
  x.fillRect(-60, -60, 120, 120);
  below(x);
  x.fillStyle = col[2];
  x.fill();
  // where it is cut, the edge catches the light
  trace(x, [[LEAN * 60, -60], [LEAN * 60 + 2.5, -60], [-LEAN * 60 + 2.5, 60], [-LEAN * 60, 60]]); // prettier-ignore
  x.fillStyle = col[0];
  x.fill();
  x.restore();
  symbol(x, col[2]);
}

/** half the width of a drawing, strokes included */
export const REACH = 84;
const kept = new Map();
/** the finished badge as a canvas, px: how many pixels the plate is high */
export function emblem(id, px) {
  const key = id + Math.round(px);
  if (!kept.has(key)) {
    if (kept.size > 90) kept.clear(); // the window has changed its size many times
    const c = document.createElement('canvas'),
      x = c.getContext('2d');
    c.width = c.height = Math.ceil((px * REACH * 2) / 100);
    x.scale(px / 100, px / 100);
    x.translate(REACH, REACH);
    draw(x, id);
    kept.set(key, c);
  }
  return kept.get(key);
}
/** how many pixels the plate of a picture on a page is high */
export const PICTURE = 96;
/** the same for a page: a canvas of its own, as high as the text around it */
export function picture(id) {
  const c = document.createElement('canvas'),
    img = emblem(id, PICTURE);
  c.width = c.height = img.width;
  c.getContext('2d').drawImage(img, 0, 0);
  c.className = 'medal';
  return c;
}
/** the colours of a medal, for its name and its light */
export const tints = id => FAMILY[LOOK[id][0]].col;

let scratch;
/** a picture with a band of light across it (k: from 0 to 1), as if the metal were turned */
export function glint(x, img, px, py, w, h, k, a = 0.85) {
  if (k <= 0 || k >= 1) return;
  const c = (scratch ||= document.createElement('canvas')),
    s = c.getContext('2d');
  if (c.width < img.width || c.height < img.height) {
    c.width = Math.max(c.width, img.width);
    c.height = Math.max(c.height, img.height);
  }
  s.globalCompositeOperation = 'copy';
  s.drawImage(img, 0, 0);
  s.globalCompositeOperation = 'source-in';
  const W = img.width,
    H = img.height,
    band = H * 0.3,
    at = lerp(-band - H * 0.3, W + band + H * 0.3, k),
    g = s.createLinearGradient(at - band, 0, at + band, H * 0.3);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.45, `rgba(255,255,255,${a})`);
  g.addColorStop(0.55, `rgba(255,255,255,${a})`);
  g.addColorStop(0.7, 'rgba(255,255,255,0)');
  g.addColorStop(0.78, `rgba(255,255,255,${a * 0.5})`);
  g.addColorStop(0.86, 'rgba(255,255,255,0)');
  s.fillStyle = g;
  s.fillRect(0, 0, W, H);
  x.drawImage(c, 0, 0, W, H, px, py, w, h);
}
/** a picture flashes as it lands; at: what drawImage() takes */
export function flash(x, at, a) {
  const alpha = x.globalAlpha;
  x.globalCompositeOperation = 'lighter';
  x.globalAlpha = alpha * a;
  x.drawImage(...at);
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = alpha;
}
