// What a player has reached, as pictures: the emblems of prestige, the level beside a name, and the player card.
// The emblems are of the metal of the medals, but no plate with a picture on it: the two strokes of the logo, and blades that grow around
// them. They have no colour of their own, only metal and black, so nobody takes one for a medal. Every picture is drawn once and kept.
import { PRESTIGES } from '../game/levels.js';
import { BANNERS, PLAIN, TITLES, cleanCard } from '../game/cards.js';
import { esc } from '../util.js';
import { H, W, paint } from './banners.js';
import { DIAMOND, METAL, OCTAGON, blade, dark, feather, outline, pairs, pieces, stone, stroke, trace } from './emblems.js';
import { WHITE, font } from './dom.js';
import { icon } from './icons.js';

/** the metal of small emblems has less shadow in it, or they turn to mud */
const bright = ([a, b]) => [a.map((v, i) => v + (b[i] - v) * 0.3), b];
const [, STEEL, GOLD, IVORY] = METAL,
  /** below this height an emblem is a few large pieces instead of many: the rest would only be noise */
  SMALL = 40,
  /** the longest tips with their black edge just reach the side of the picture */
  FIT = 0.93;

/** the pieces of a small emblem; a heart without a hole in it is one more cut stone */
const small = (x, colors, L) => pieces(x, bright(colors), L, 7);
const gem = (R, cy = 0) => [1, 0.12].map(k => outline(DIAMOND).map(([px, py]) => [px * R * k, py * R * k + cy]));
/** a frame around a black hole */
function hole(x, R, colors, half) {
  const at = k => outline(half).map(([px, py]) => [px * R * k, py * R * k]);
  small(x, colors, [[at(1), at(0.66)]]);
  trace(x, at(0.66));
  x.fillStyle = dark(x, R, 0, 0);
  x.fill();
}
/** the black stone in the middle with the two strokes on it, or, after the last emblem, with the number of the prestige */
function heart(x, R, cy, setting, strokes, { half = DIAMOND, n = 0 } = {}) {
  stone(x, R, [0, cy], setting, half);
  if (!n) return pieces(x, strokes, [-1, 1].map(s => stroke(s * R * 0.155, R * 0.36, R * 0.09, cy)), 1); // prettier-ignore
  x.font = font(900, n > 99 ? R * 0.62 : R * 0.86);
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  x.fillStyle = WHITE;
  const { actualBoundingBoxAscent: up, width } = x.measureText(n);
  x.save();
  x.translate(0, cy + up / 2);
  x.scale(Math.min(1, (R * 1.3) / width), 1);
  x.fillText(n, 0, 0);
  x.restore();
}
/** a long groove in a stroke */
function groove(x, cx) {
  const [out] = stroke(cx, 27, 3);
  pieces(x, [[8, 9, 11], [120, 130, 141]], [[out, stroke(cx, 24, 1)[0]]], 1); // prettier-ignore
}

/** one for each prestige, on a square from -50 to 50, from the back to the front: [large, small] */
const DRAW = [
  [
    x => (pieces(x, STEEL, [stroke(0, 45, 16)]), groove(x, 0)), //
    x => small(x, STEEL, [stroke(0, 45, 15)])
  ],
  [
    x => (pieces(x, STEEL, [stroke(-17, 45, 12.5), stroke(17, 45, 12.5)]), groove(x, -17), groove(x, 17)),
    x => small(x, STEEL, [stroke(-17, 45, 11), stroke(17, 45, 11)])
  ],
  [
    x => heart(x, 46, 0, STEEL, STEEL), //
    x => hole(x, 46, STEEL, DIAMOND)
  ],
  [
    x => {
      pieces(x, GOLD, pairs([blade(-45, 10, 63, 10), blade(45, 10, 63, 10)]));
      heart(x, 33, 0, GOLD, GOLD);
    },
    x => small(x, GOLD, [...pairs([blade(-45, 10, 62, 13), blade(45, 10, 62, 13)]), gem(26)])
  ],
  [
    x => {
      pieces(x, GOLD, pairs([feather(27, 8, 39, 6, [0, 8]), feather(0, 10, 45, 7, [0, 7]), feather(-29, 10, 50, 8, [0, 3])]));
      heart(x, 34, 9, GOLD, GOLD);
    },
    x => small(x, GOLD, [...pairs([feather(8, 8, 45, 9, [0, 8]), feather(-30, 10, 52, 10, [0, 5])]), gem(27, 10)])
  ],
  [
    x => {
      pieces(x, GOLD, pairs([feather(12, 8, 45, 7, [0, 17]), blade(-26, 12, 50, 8, [0, 17]), blade(-58, 14, 62, 8, [0, 17])]));
      pieces(x, GOLD, [blade(-90, 12, 63, 9, [0, 17])]);
      heart(x, 29, 17, GOLD, GOLD);
    },
    x => small(x, GOLD, [...pairs([-12, -52].map(a => blade(a, 12, a < -12 ? 62 : 46, 10, [0, 17]))), blade(-90, 12, 63, 10, [0, 17]), gem(24, 17)])
  ],
  [
    x => {
      pieces(x, GOLD, Array.from({ length: 8 }, (_, i) => blade(i * 45 + 22.5, 14, 37, 6))); // prettier-ignore
      pieces(x, IVORY, [-135, -45, 45, 135].map(a => blade(a, 10, 45, 8))); // prettier-ignore
      pieces(x, IVORY, [-90, 90, 0, 180].map(a => blade(a, 10, 46, 10))); // prettier-ignore
      heart(x, 27, 0, IVORY, GOLD);
    },
    x => small(x, IVORY, [...Array.from({ length: 8 }, (_, i) => blade(i * 45, 10, 46, 10)), gem(20)])
  ],
  [
    x => {
      pieces(x, IVORY, [blade(90, 10, 51, 10, [0, -4])]);
      pieces(x, IVORY, pairs([[38, 34, 6, 1], [12, 43, 6.5, -1], [-14, 46, 7, -3], [-40, 55, 8, -4]].map(([a, R, w, y]) => feather(a, 9, R, w, [0, y])))); // prettier-ignore
      heart(x, 28, -3, IVORY, GOLD);
    },
    x => {
      small(x, IVORY, [blade(90, 10, 51, 11, [0, -4]), ...pairs([feather(6, 10, 45, 9, [0, -3]), feather(-38, 10, 55, 11, [0, -4])])]);
      small(x, GOLD, [gem(24, -3)]);
    }
  ],
  [
    x => {
      const rays = side => Array.from({ length: 8 }, (_, i) => blade(i * 45 + side * 22.5, 20, 46, side ? 7 : 8));
      pieces(x, GOLD, Array.from({ length: 16 }, (_, i) => blade(i * 22.5 + 11.25, 20, 36, 5))); // prettier-ignore
      pieces(x, IVORY, [...rays(1), ...rays(0)]);
      heart(x, 29, 0, GOLD, IVORY, { half: OCTAGON });
    },
    x => {
      small(x, GOLD, Array.from({ length: 8 }, (_, i) => blade(i * 45, 18, 47, 11))); // prettier-ignore
      hole(x, 35, IVORY, OCTAGON);
    }
  ],
  [
    (x, n) => {
      pieces(x, GOLD, pairs([[-50, 52], [-70, 51], [64, 45], [38, 42]].map(([a, R]) => blade(a, 10, R, 7, [0, 2])))); // prettier-ignore
      pieces(x, IVORY, pairs([[30, 38, 6], [8, 43, 6.5], [-14, 46, 7], [-36, 53, 8]].map(([a, R, w]) => feather(a, 9, R, w, [0, 2])))); // prettier-ignore
      pieces(x, IVORY, [blade(-90, 10, 49, 9, [0, 2]), blade(90, 10, 42, 9, [0, 2])]);
      heart(x, n ? 27 : 24, 2, GOLD, IVORY, { half: OCTAGON, n });
    },
    x => {
      small(x, GOLD, pairs([blade(-66, 10, 50, 9, [0, 2])]));
      small(x, IVORY, pairs([feather(28, 8, 44, 9, [0, 3]), feather(-8, 10, 45, 9, [0, 2]), feather(-40, 10, 56, 9)]));
      small(x, GOLD, [blade(-90, 10, 45, 9), blade(90, 10, 45, 11), gem(25, 3)]);
    }
  ]
];

/** something drawn once for each key; many keys come together only when the window has changed its size many times */
const keeper = most => {
  const kept = new Map();
  return (key, make) => {
    if (!kept.has(key)) {
      if (kept.size >= most) kept.clear();
      kept.set(key, make());
    }
    return kept.get(key);
  };
};
const drawings = keeper(60),
  urls = keeper(120);
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  draw(c.getContext('2d', { willReadFrequently: true })); // most are read back at once, which takes the graphics card half a second
  return c;
}
/** 1 to PRESTIGES, whatever is asked for: a number, or an id of EMBLEMS */
const step = which => Math.min(PRESTIGES, Math.max(1, Math.floor(typeof which === 'string' ? +which.slice(1) : which) || 1));
function drawing(n, px, number) {
  return drawings([n, px, number].join(), () =>
    canvas(px, px, x => {
      x.scale((px / 100) * FIT, (px / 100) * FIT);
      x.translate(50 / FIT, 50 / FIT);
      x.lineJoin = 'miter';
      x.miterLimit = 3;
      DRAW[n - 1][+(px < SMALL)](x, number);
    })
  );
}
/** what stands in the last emblem once the prestige goes on after it */
const beyond = which => (typeof which === 'number' && which > PRESTIGES ? Math.floor(which) : 0);
/**
 * The emblem of a prestige as a canvas of its own, px pixels high and wide. which: a prestige, or an id of EMBLEMS like 'p3'.
 * Above PRESTIGES it is the last one with the number in it.
 */
export const emblem = (which, px) => canvas(px, px, x => x.drawImage(drawing(step(which), Math.ceil(px), beyond(which)), 0, 0));
/** the same as the address of a picture, for HTML that is written again and again */
const emblemUrl = (which, px) => urls(`${which} ${px}`, () => drawing(step(which), px, beyond(which)).toDataURL());
/** the address of the picture of a banner; color: the one colour in it */
export const banner = (id, color) =>
  urls(`${id} ${color}`, () =>
    canvas(W * 3, H * 3, x => {
      x.scale(3, 3);
      paint(x, Object.hasOwn(BANNERS, id) ? id : 'plain', color);
    }).toDataURL('image/jpeg', 0.92)
  );

/** pixels of the emblem beside a name for one of the screen, so that it is as sharp there as the text */
const BESIDE = 18;
/** level and prestige beside a name. Nothing for somebody without a level: bots, and whoever sent none */
export function levelBadge(card) {
  const { l: level, p: prestige } = cleanCard(card);
  if (!level) return '';
  const px = Math.min(SMALL - 1, Math.round(BESIDE * (window.devicePixelRatio || 1))),
    say = `Level ${level}${prestige ? `, prestige ${prestige}` : ''}`;
  return `<i class="lvl" title="${say}" aria-label="${say}">${prestige ? `<img src="${emblemUrl(prestige, px)}" alt="" />` : ''}<u>${level}</u></i>`;
}

/** sizes on the card in em, a tenth of its height: the name, and how much room it has */
const NAME = 3,
  ROOM = 26.4;
let ruler;
/** the size of a name, so that even the widest one is there in full, and whether it has to be narrow for it */
function fit(name) {
  ruler ||= document.createElement('canvas').getContext('2d');
  const wide = stretch => {
      ruler.font = font(900, 100);
      ruler.fontStretch = stretch; // a browser that does not know it measures too much, never too little
      return ruler.measureText(name).width / 100;
    },
    full = ROOM / (wide('normal') || 1);
  return full >= NAME ? [NAME, 100] : [Math.min(NAME, ROOM / wide('condensed')), 75];
}
/**
 * The player card as HTML. card: anything, it is cleaned here; name: as it is; color: of the player or their side.
 * 1em is a tenth of its height, so a place says how large it is with font-size.
 */
export function cardHtml(card, name, color) {
  const { b, e, t, l, p } = cleanCard(card),
    which = e === 'own' ? p : +e.slice(1),
    [size, stretch] = fit(name),
    title = t === PLAIN.title ? '' : TITLES[t].name;
  return `<figure class="idc${BANNERS[b].by?.prestige ? ' rails' : ''}" style="background-image:url(${banner(b, color)})">${which ? `<img src="${emblemUrl(which, 256)}" alt="" />` : ''}<figcaption><strong style="font-size:${size.toFixed(2)}em;font-stretch:${stretch}%">${esc(name)}</strong>${title ? `<i>${esc(title)}</i>` : ''}</figcaption>${l ? `<em aria-label="Level ${l}">${l}</em>` : ''}</figure>`;
}
/**
 * The strip on the front page: who one is, the level and how far it is to the next one (part, 0 to 1). A guest is offered to sign in. known: false until the account has answered for the first time, nobody knows the level before that.
 */
export function stripHtml(card, { name, color, part, guest, known = true }) {
  const { e, t, l, p } = cleanCard(card),
    which = e === 'own' ? p : +e.slice(1),
    title = t === PLAIN.title ? '' : TITLES[t].name,
    more = guest ? `Level ${l}` : title;
  return (
    (which ? `<img src="${emblemUrl(which, 128)}" alt="" />` : `<i style="color:${esc(color)}">${icon('you')}</i>`) +
    `<span><b${name.length > 11 ? ' class="long"' : ''}>${esc(name)}</b>${more ? `<small>${esc(more)}</small>` : ''}</span>` +
    (guest ? '<strong>Sign in</strong>' : known ? `<em><small>Level</small>${l}</em>` : '') +
    (known ? `<u><s style="width:${part * 100}%"></s></u>` : '')
  );
}
