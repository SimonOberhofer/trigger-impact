// What a player has gained: the bar beside the podium that counts up by where the XP came from, the level-up that strikes in it, the
// small card in the menu for a level-up nobody has seen yet, and prestige, which has the screen for itself.
// Everything is drawn from the seconds since it began, so a test can step through it, and nothing is touched once it stands.
import { clamp, lerp, rng, smooth } from '../util.js';
import { earnedBetween } from '../game/cards.js';
import { TOP_LEVEL, XP, levelOf, openedBetween, opensAt, OPENS } from '../game/levels.js';
import { PARTS } from '../game/loadout.js';
import { SOURCES } from '../game/points.js';
import { kept } from '../storage.js';
import { PERKS, WILDS } from '../weapons/data.js';
import { $, WHITE, font } from './dom.js';
import { LEAN, METAL, rim, shrink, trace } from './emblems.js';
import { picture } from './loadout.js';
import { MedalShow } from './medals.js';
import { banner, emblem } from './ranks.js';
import { Shards } from './shards.js';

/** { id: account or null, prestige, level }: the last level-up that was seen here */
const SEEN = 'impact-seen';
/** seconds: until a badge has landed, and until it lies still with everything around it */
const SLAM = 0.13,
  REST = 2.6;
/** the light around a badge [bright, full], and how much of everything comes with it, as with the tiers of the medals */
const TIERS = { 1: ['#ffffff', '#9aa7b5'], 2: ['#fffbe8', '#f0b04a'], 3: ['#fffaf0', '#ffd89a'] };
const whole = n => Math.round(n).toLocaleString('en-GB'),
  out = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3),
  /** from 0 to 1, a little too far and back */
  settle = (t, speed = 16) => (t <= 0 ? 0 : 1 - Math.exp(-t * speed * 0.6) * Math.cos(t * speed)),
  /** what is left of a knock */
  knock = (t, speed = 30) => (t <= 0 ? 0 : Math.exp(-t * 9) * Math.sin(t * speed)),
  /** the font as something hits it: narrow, far too wide, and back to its own width */
  width = (t, own) => (t <= 0 ? 50 : own - (own - 50) * Math.exp(-t * 26) + own * 0.3 * Math.exp(-t * 7) * Math.sin(clamp(t * 9, 0, Math.PI)));
const partOf = id => PARTS.find(p => p.ids.includes(id)),
  thing = id => partOf(id).info[id],
  /** has it a model to look at? */
  solid = id => ![PERKS, WILDS].includes(partOf(id).info);

/** the medals know how light runs over metal and how it flashes, here it is the same metal */
const metal = new MedalShow();

/**
 * The badge of a level, px pixels high and wide: a slanted plate of metal with the number on it, gold for the last level. With a prestige
 * its emblem stands above it.
 */
function levelPlate(level, prestige, px) {
  const c = document.createElement('canvas'),
    x = c.getContext('2d');
  c.width = c.height = Math.ceil(px);
  x.scale(px / 100, px / 100);
  if (prestige) x.drawImage(emblem(prestige, px * 0.74), 13, 0, 74, 74);
  const h = prestige ? 19 : 33,
    w = prestige ? 31 : 38,
    colors = METAL[level === TOP_LEVEL ? 2 : 1],
    lean = h * LEAN,
    plate = [[lean - w, -h], [lean + w, -h], [w - lean, h], [-w - lean, h]]; // prettier-ignore
  x.translate(50, prestige ? 79 : 50);
  x.lineJoin = 'miter';
  trace(x, shrink(plate, 1.06));
  x.fillStyle = '#0b0b0c';
  x.fill();
  rim(x, plate, shrink(plate, 0.9), colors);
  rim(x, shrink(plate, 0.9), shrink(plate, 0.83), colors, true);
  trace(x, shrink(plate, 0.83));
  const g = x.createLinearGradient(0, -h, 0, h);
  g.addColorStop(0, '#3c424b');
  g.addColorStop(0.5, '#17191c');
  g.addColorStop(1, '#08080a');
  x.fillStyle = g;
  x.fill();
  x.font = font(900, h * 1.36);
  x.textAlign = 'center';
  x.fillStyle = WHITE;
  const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = x.measureText(level);
  x.fillText(level, 0, (up - down) / 2);
  return c;
}

/** sparks that fly out of a blow, each on a way of its own that only depends on the time */
function sparksOf(n, seed) {
  const r = rng(seed);
  return Array.from({ length: n }, () => {
    const a = r() * 6.283,
      v = 90 + r() * 190;
    return { x: Math.cos(a) * 40, y: Math.sin(a) * 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, T: 0.35 + r() * 0.45 };
  });
}

/** A badge that comes down like a medal: a light behind it, a ring, sparks, a flash, and light that runs over the metal */
class Strike {
  /** img: how it draws the badge, px => canvas; tier: 1 to 3, see TIERS; from: how large it is when it begins to fall */
  constructor(img, tier, from) {
    Object.assign(this, { img, tier, from, sparks: sparksOf(tier * tier * 5 + 5, 7 + tier) });
  }
  picture(px) {
    if (this.px !== px) ((this.px = px), (this.kept = this.img(px)));
    return this.kept;
  }
  /** t: seconds since it began to fall; size: of the badge; u: one unit of the page; d: pixels of the canvas for each of the page; rest: when
   *  the light behind it is gone, Infinity: never */
  draw(x, t, { cx, cy, size, u, d, rest = REST }) {
    if (t < 0) return;
    const { tier } = this,
      [light, full] = TIERS[tier],
      since = t - SLAM,
      hit = since < 0 ? 0 : Math.exp(-since * 11),
      fade = 1 - smooth((since - rest + 0.8) / 0.8),
      img = this.picture(Math.ceil(size * d));
    if (since > 0 && fade > 0) {
      const r = size * (0.7 + 0.2 * tier) * (1 + 0.4 * hit),
        g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, full);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.globalCompositeOperation = 'lighter';
      x.globalAlpha = Math.min(1, fade * (0.14 + 0.1 * tier + 0.5 * hit));
      x.fillStyle = g;
      x.fillRect(cx - r, cy - r, r * 2, r * 2);
      if (tier > 1) {
        x.globalAlpha = fade * 0.26 * out(since / 0.3);
        x.beginPath();
        for (let i = 0; i < 9; i++) {
          const a = t * 0.35 + (i * 6.283) / 9;
          x.moveTo(cx, cy);
          x.lineTo(cx + Math.cos(a - 0.1) * r, cy + Math.sin(a - 0.1) * r);
          x.lineTo(cx + Math.cos(a + 0.1) * r, cy + Math.sin(a + 0.1) * r);
        }
        x.fill();
      }
      // rings run outwards from where it hit, a second one behind the first for more than a level
      for (let i = 0; i < Math.min(2, tier); i++) {
        const w = clamp((since - i * 0.12) / 0.4, 0, 1);
        if (w <= 0 || w >= 1) continue;
        x.globalAlpha = 1 - w;
        x.strokeStyle = light;
        x.lineWidth = (1 - w) * 5 * tier * u;
        x.beginPath();
        x.arc(cx, cy, size * (0.42 + (0.3 + 0.2 * tier) * out(w)), 0, 7);
        x.stroke();
      }
      x.globalCompositeOperation = 'source-over';
    }
    const far = since < 0 ? lerp(this.from, 0.9, Math.pow(clamp(t / SLAM, 0, 1), 1.6)) : 1 - 0.1 * hit * Math.cos(since * 30),
      s = size * far,
      at = [img, cx - s / 2, cy - s / 2, s, s];
    x.globalAlpha = clamp(t / 0.06, 0, 1);
    x.drawImage(...at);
    if (since > 0 && hit > 0.05) metal.white(x, at, hit * 0.8);
    metal.glint(x, ...at, (since - 0.22) / 0.5);
    metal.glint(x, ...at, (since - 1.05) / 0.6);
    x.globalCompositeOperation = 'lighter';
    x.strokeStyle = light;
    for (const p of since > 0 ? this.sparks : []) {
      if (since >= p.T) continue;
      const k = size / 100,
        px = p.x + p.vx * since,
        vy = p.vy + 260 * since,
        py = p.y + p.vy * since + 130 * since * since;
      x.globalAlpha = 1 - since / p.T;
      x.lineWidth = 2.2 * u;
      x.beginPath();
      x.moveTo(cx + px * k, cy + py * k);
      x.lineTo(cx + (px - p.vx * 0.045) * k, cy + (py - vy * 0.045) * k);
      x.stroke();
    }
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
  }
}

/** A canvas over a square of the page that reaches out by `room` on every side while something flies there, and only covers the square after */
class Field {
  constructor(canvas) {
    this.c = canvas;
    this.x = canvas.getContext('2d');
  }
  /** size, room: in pixels of the page. Empties it and puts the origin into the corner of the square */
  begin(size, room) {
    const d = Math.min(2, devicePixelRatio || 1),
      all = size + room * 2,
      px = Math.round(all * d);
    if (this.px !== px) {
      this.px = this.c.width = this.c.height = px;
      Object.assign(this.c.style, { width: all + 'px', height: all + 'px', margin: -room + 'px' });
    }
    this.d = d;
    this.x.setTransform(1, 0, 0, 1, 0, 0);
    this.x.clearRect(0, 0, px, px);
    this.x.setTransform(d, 0, 0, d, room * d, room * d);
    return this.x;
  }
}

/** writes a style only when it is another */
function style(el, name, value) {
  const now = (el.now ||= {});
  if (now[name] === value) return;
  now[name] = value;
  el.style.setProperty(name, value);
}
const text = (el, t) => el.textContent !== t && (el.textContent = t),
  move = (el, x, y, k = 1) => style(el, 'transform', `translate(${x.toFixed(2)}%, ${y.toFixed(2)}%) scale(${k.toFixed(4)})`);

/** what opened, as small tiles; most: how many there is room for */
function tiles(ids, icons, most) {
  const show = ids.length > most ? ids.slice(1 - most) : ids; // the later ones are the better ones
  return (
    show.map(id => `<div${thing(id).col ? ` data-col="${thing(id).col}"` : ''}>${picture(id, icons)}<b>${thing(id).name}</b></div>`).join('') +
    (show.length < ids.length ? `<div><b>and ${ids.length - show.length} more</b></div>` : '')
  );
}

/** Where the XP of a match came from: [name, XP], together exactly `total`. from: points by source as far as this machine has seen them */
export function partsOf(r, from, total) {
  const L = Object.entries(SOURCES).flatMap(([k, name]) => (from?.[k] > 0 ? [[name, from[k]]] : [])),
    known = L.reduce((s, [, n]) => s + n, 0),
    parts = known > r.pts ? [] : L;
  if (r.pts > known || !parts.length) parts.push([parts.length ? 'Other' : 'Points', r.pts - (parts.length ? known : 0)]);
  if (r.done) parts.push(['To the end', XP.end]);
  if (r.done && r.won) parts.push(['Win', XP.win]);
  const all = parts.reduce((s, [, n]) => s + n, 0) || 1;
  let sum = 0,
    given = 0;
  return parts
    .map(([name, n]) => {
      sum += n;
      const xp = Math.round((sum / all) * total) - given;
      given += xp;
      return [name, xp];
    })
    .filter(([, xp]) => xp > 0);
}

/** remembers what has been seen, for the account it belongs to */
const remember = (id, prestige, level) => kept.write(SEEN, { id, prestige, level });

/** seconds: until it begins to count, for each source and at the most, how long it holds its breath before a level-up */
const BEGIN = 0.4,
  EACH = 0.3,
  LONGEST = 2.2,
  BREATH = [0.24, 0.24, 0.46];
/** units of the HUD: the badge, and the room around it for what flies */
const BADGE = 100,
  ROOM = 160;

/** The bar beside the podium. It only ever takes its own strip and the time that is there anyway */
export class Gain {
  constructor({ game, hud }) {
    Object.assign(this, { game, hud });
    this.el = $('gain');
    this.el.innerHTML =
      '<div class="lp"><canvas></canvas></div><canvas id="gainH" role="img"></canvas><b id="gainX"></b>' +
      '<div id="gainB"><i></i><u></u></div><div id="gainS"></div><div id="gainO"></div><p><span></span><span></span></p>';
    this.field = new Field(this.el.querySelector('.lp canvas'));
    this.title = new Shards($('gainH'));
    this.of = null; // the gain that is shown
    // any key goes to the next step: the level-up if there is one, then the end
    const skip = e => !e.repeat && this.live && this.skip();
    addEventListener('keydown', skip);
    addEventListener('mousedown', skip);
  }
  /** gained: { before, after, r } from Progress.add(), or null, then there is nothing to show */
  start(gained) {
    if (gained && this.of === gained) return; // back from the pause menu, it goes on where it is
    this.of = gained;
    const total = gained ? gained.after.xp - gained.before.xp : 0;
    this.el.hidden = this.done = !(total > 0);
    if (this.done) return;
    const { before, after, r } = gained,
      from = levelOf(before.xp).level,
      to = levelOf(after.xp).level,
      parts = partsOf(r, this.game.me?.from, total),
      prestige = after.prestige || 0,
      long = Math.min(LONGEST, 0.5 + EACH * parts.length),
      tier = to === TOP_LEVEL ? 2 : 1;
    let sum = 0;
    const steps = parts.map(([, xp]) => (sum += xp));
    Object.assign(this, { total, parts, steps, from, to, prestige, long, tier, base: before.xp });
    this.up = to > from ? openedBetween(from, to) : null;
    this.counted = BEGIN + long;
    this.hit = this.up ? this.counted + BREATH[tier] : Infinity; // when the badge has landed
    this.end = this.up ? this.hit + REST : this.counted + 0.7;
    this.since = this.game.time;
    this.last = 0;
    this.old = new Map(); // the badges on the way
    this.strike = this.up && new Strike(px => levelPlate(to, prestige, px), tier, 1.5);
    // when each level on the way was passed
    this.passed = [];
    for (let l = from + 1, t = BEGIN; l <= to; l++) {
      while (t < this.counted && levelOf(this.base + this.xpAt(t)).level < l) t += 1 / 120;
      this.passed.push(t);
    }
    const [X, S, O] = ['gainX', 'gainS', 'gainO'].map($);
    text(X, '+0 XP');
    S.innerHTML = parts.map(([name, xp]) => `<div><b>${whole(xp)}</b><small>${name}</small></div>`).join('');
    const next = Object.keys(OPENS).find(id => opensAt(id) > to); // OPENS is in the order of the levels
    O.innerHTML = !this.up
      ? ''
      : this.up.length
        ? tiles(this.up, this.hud.icons, 3)
        : next
          ? `<div>${picture(next, this.hud.icons)}<b>${thing(next).name} at level ${opensAt(next)}</b></div>`
          : '';
    // as many as can be read in full
    for (let most = 2; most && [...O.querySelectorAll('b')].some(b => b.scrollWidth > b.clientWidth); most--)
      O.innerHTML = tiles(this.up || [], this.hud.icons, most);
    const [half, left] = this.el.querySelectorAll('p span');
    text(half, r.humans ? '' : 'Half the XP, because no other player was in the match');
    text(left, '');
    this.title.word = '';
    this.title.set('LEVEL ' + from);
    this.el.classList.toggle('top', tier > 1);
  }
  /** XP that have been counted: one source after the other, each with a swing of its own, and never standing still in between */
  xpAt(t) {
    const n = this.parts.length,
      k = clamp((t - BEGIN) / this.long, 0, 1) * n,
      i = Math.min(n - 1, Math.floor(k));
    return lerp(i ? this.steps[i - 1] : 0, this.steps[i], lerp(k - i, smooth(k - i), 0.65));
  }
  skip() {
    const { t } = this,
      to = t < this.hit - SLAM ? Math.min(this.end, this.hit - SLAM) : this.end;
    this.since -= Math.max(0, to - t);
  }
  /** nobody has to press anything and nothing waits for it */
  get live() {
    return !this.done && !this.el.hidden && !$('finish').hidden && this.t > 0.2;
  }
  get t() {
    return this.game.time - this.since;
  }
  draw() {
    const { el, last, hud, hit } = this,
      { u } = hud.overlay.view;
    if (this.el.hidden || (this.done && this.size === u)) return; // it stands, and the window is as large as it was
    this.size = u;
    const t = Math.min(this.t, this.end + 0.01),
      dt = clamp(t - last, 0, 0.1);
    this.sounds(last, t);
    this.last = t;
    const fell = t - hit,
      count = clamp((t - BEGIN) / this.long, 0, 1),
      xp = this.xpAt(t),
      now = levelOf(this.base + xp),
      base = Math.max(0, this.base - (this.base + xp - now.into)),
      need = now.need || 1,
      away = this.up ? smooth((t - this.counted) / BREATH[this.tier]) : 0, // the sources make room, everything holds its breath
      gather = away * (1 - clamp(fell / 0.05, 0, 1)),
      kick = 9 * this.tier * knock(fell);
    // the strip comes up, and gives way under the badge
    style(el, 'opacity', out(t / 0.18).toFixed(3));
    move(el, -50, 60 * (1 - settle(t, 13)) + kick, 1 - 0.02 * gather);
    // the number, wider the faster it runs
    const speed = count > 0 && count < 1 ? Math.min(1, ((this.xpAt(t) - this.xpAt(t - 0.05)) / this.total) * this.long * 12) : 0;
    this.speed = lerp(this.speed || 0, speed, 1 - Math.exp(-dt * 14));
    const X = $('gainX');
    text(X, `+${whole(xp)} XP`);
    style(X, 'font-stretch', `${(92 + 30 * this.speed).toFixed(1)}%`);
    // the bar: what was there, and what comes on top of it
    const [old, more] = $('gainB').children;
    style(old, 'transform', `scaleX(${now.level > this.from ? 0 : now.need ? (base / need).toFixed(4) : 1})`);
    style(more, 'transform', `scaleX(${now.need ? (now.into / need).toFixed(4) : 1})`);
    style(more, '--hot', (0.85 * this.speed).toFixed(3));
    // the sources light up as they are counted
    [...$('gainS').children].forEach((c, i) => {
      const k = t - BEGIN - (i / this.parts.length) * this.long;
      style(c, 'opacity', ((0.25 + 0.75 * out(k / 0.12)) * (1 - away)).toFixed(3));
      move(c, 0, 26 * (1 - settle(k + 0.1, 18)) - 60 * away);
    });
    [...$('gainO').children].forEach((c, i) => {
      const k = fell - 0.18 - i * 0.08;
      style(c, 'opacity', out(k / 0.12).toFixed(3));
      move(c, -12 * (1 - settle(k, 15)), 0);
    });
    text(
      el.querySelector('p span:last-child'),
      count < 1 || (this.up && fell < 0) ? '' : !now.need ? 'The highest level' : `${whole(now.need - now.into)} XP to level ${now.level + 1}`
    );
    if (this.up && last < hit && t >= hit) this.title.set('LEVEL ' + this.to);
    this.title.resize();
    this.title.draw(dt);
    this.badge(t, u, away);
    if (fell > 0.4 && last - hit <= 0.4) remember(this.game.progress?.id ?? null, this.prestige, this.to);
    if (t >= this.end) this.done = true;
  }
  badge(t, u, away) {
    const still = t >= this.end,
      size = BADGE * u,
      x = this.field.begin(size, still ? 0 : ROOM * u),
      { d } = this.field,
      fall = t - this.hit + SLAM;
    if (fall >= 0) return this.strike.draw(x, fall, { cx: size / 2, cy: size / 2, size, u, d });
    // the number of the level goes on with every one that is passed, and jumps a little
    const i = this.passed.filter(p => p <= t).length,
      level = Math.min(this.from + i, this.up ? this.to - 1 : this.to), // the last one is for the blow
      beat = i && this.from + i < this.to ? Math.exp(-(t - this.passed[i - 1]) * 12) : 0,
      s = size * (1 + 0.1 * beat - 0.12 * away),
      key = level + '/' + Math.ceil(size * d);
    if (!this.old.has(key)) this.old.set(key, levelPlate(level, this.prestige, Math.ceil(size * d)));
    const at = [this.old.get(key), (size - s) / 2, (size - s) / 2, s, s];
    x.globalAlpha = 1 - 0.35 * away;
    x.drawImage(...at);
    if (beat > 0.05) metal.white(x, at, beat * 0.6);
    x.globalAlpha = 1;
  }
  /** each with the picture it belongs to. What was skipped is not made up for, but the level-up itself is always heard */
  sounds(last, t) {
    const { sound } = this.game,
      at = when => last < when && t >= when;
    if (t - last < 0.3)
      this.parts.forEach((_, i) => at(BEGIN + (i / this.parts.length) * this.long) && sound.play('plate', { vol: 0.5, vary: 0.05, wet: 0.1 }));
    if (!at(this.hit)) return;
    sound.play('platein', { vol: 0.8, vary: 0, wet: 0.15 });
    sound.play('captured', { vol: 0.5, vary: 0, wet: 0.2 });
    if (this.tier > 1) sound.play('slam', { vol: 0.35, vary: 0, wet: 0.3 });
  }
}

/** seconds of prestige: the slabs shut, the old badge gathers itself, breaks, its pieces come back together, and the new one strikes */
const SHUT = 0.42,
  GATHER = 1.05,
  BREAK = 1.95,
  FALL = 3,
  WORDS = FALL + SLAM + 0.75,
  READY = WORDS + 0.75;
/** pieces the old badge breaks into, along a side */
const GRID = 6;

/** What waits in the menu: the level-up that nobody has seen, and prestige */
export class Rise {
  constructor(menu) {
    this.menu = menu;
    this.el = $('rise');
    this.mode = ''; // or 'card', 'full'
    this.calm = 0; // seconds the page has been open
    menu.risen = (before, after) => this.prestige(before, after);
    this.el.onclick = e => {
      if (this.mode === 'full') this.press();
      else if (e.target.closest('button')) this.look();
    };
    // the page below hears nothing while prestige has the screen
    addEventListener(
      'keydown',
      e => {
        if (this.mode !== 'full' || /^F\d+$/.test(e.code)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) this.press();
      },
      true
    );
  }
  /** nothing of what lies below can be seen */
  get covers() {
    return this.mode === 'full' && this.t > SHUT && !this.leaving;
  }
  /** with every picture of the menu */
  frame(dt) {
    const { menu } = this;
    if (this.mode === 'full') return this.full(dt);
    if (menu.screen !== 'home') {
      this.calm = 0;
      if (this.mode) this.close();
      return;
    }
    this.calm += dt;
    if (this.mode === 'card') this.card(dt);
    else if (this.calm > 0.9) {
      this.calm = 0.4; // twice a second is enough
      this.missed();
    }
  }
  close() {
    this.mode = this.el.className = '';
    this.el.hidden = true;
    this.el.innerHTML = '';
    this.el.removeAttribute('style'); // the card and prestige share the element
    this.el.now = {};
    this.drawn = 0;
  }

  // ---------- a level-up nobody has seen, because the next match began or the last one was left
  missed() {
    const { progress } = this.menu,
      seen = kept.read(SEEN);
    if (!progress?.known) return;
    const { id, prestige } = progress,
      { level } = progress.level;
    // somebody else, a new way, or the first time here: that is where it begins
    if (!seen || seen.id !== id || seen.prestige !== prestige || !(seen.level <= level)) return remember(id, prestige, level);
    if (seen.level === level) return;
    const ids = openedBetween(seen.level, level);
    this.mode = 'card';
    this.t = 0;
    this.level = level;
    this.show = ids.findLast(solid) || ids.at(-1);
    this.strike = new Strike(px => levelPlate(level, prestige, px), level === TOP_LEVEL ? 2 : 1, 1.5);
    this.el.className = 'won';
    this.el.innerHTML =
      `<div class="lp"><canvas></canvas></div><b>Level ${level}</b><div class="got">${tiles(ids, this.menu.hud.icons, 3)}</div>` +
      (this.show ? `<button class="btn">${solid(this.show) ? 'Inspect' : 'Loadout'}</button>` : '');
    this.field = new Field(this.el.querySelector('canvas'));
    this.el.hidden = false;
  }
  card(dt) {
    const { el, menu } = this,
      last = this.t,
      t = (this.t += dt),
      hit = 0.35 + SLAM,
      leave = smooth((t - 14) / 0.3);
    if (leave >= 1) return this.close();
    // above the panel with the name, wherever that ends; narrow windows have a place of their own in style.css
    const tag = $('tag').getBoundingClientRect();
    style(el, '--above', tag.height ? `${Math.round(innerHeight - tag.top)}px` : '0px');
    style(el, 'opacity', (out(t / 0.15) * (1 - leave)).toFixed(3));
    move(el, 40 * (1 - settle(t, 13)) + 40 * leave, 6 * knock(t - hit));
    if (last < hit && t >= hit) {
      menu.sound.play('platein', { vol: 0.6, vary: 0, wet: 0.15 });
      menu.sound.play('captured', { vol: 0.35, vary: 0, wet: 0.2 });
      remember(menu.progress.id, menu.progress.prestige, this.level);
    }
    if (last > hit + REST) return;
    style(el.querySelector('b'), 'font-stretch', `${width(t - hit, 84).toFixed(1)}%`);
    style(el.querySelector('b'), 'opacity', out((t - hit) / 0.1).toFixed(3));
    [...el.querySelector('.got').children].forEach((c, i) => {
      const k = t - hit - 0.15 - i * 0.08;
      style(c, 'opacity', out(k / 0.12).toFixed(3));
      move(c, -12 * (1 - settle(k, 15)), 0);
    });
    const size = el.querySelector('.lp').clientWidth,
      still = t > hit + REST,
      u = size / BADGE,
      x = this.field.begin(size, still ? 0 : ROOM * u);
    this.strike.draw(x, t - 0.35, { cx: size / 2, cy: size / 2, size, u, d: this.field.d });
  }
  /** the page where it turns on the stage, with the button that puts it into the loadout */
  look() {
    const { menu, show } = this;
    this.close();
    menu.go('loadout');
    menu.loadout.open(PARTS.indexOf(partOf(show)));
    if (solid(show)) menu.loadout.inspect(show);
  }

  // ---------- prestige
  /** before, after: totals. The biggest moment outside a match */
  prestige(before, after) {
    const { el, menu } = this,
      old = before.prestige || 0,
      now = after.prestige || 0,
      got = earnedBetween(before, after),
      color = menu.set.color;
    this.close(); // the card may still be there
    menu.sound.tunes?.load('victory'); // it has to be there when the emblem lands
    this.mode = 'full';
    this.t = 0;
    this.leaving = 0;
    this.now = now;
    this.was = px => (old ? emblem(old, px) : levelPlate(TOP_LEVEL, 0, px));
    this.strike = new Strike(px => emblem(now, px), 3, 2.7);
    this.pieces = null;
    el.className = 'full';
    el.innerHTML =
      `${'<i></i>'.repeat(5)}<canvas id="riseC"></canvas><canvas id="riseH" role="img"></canvas><div id="riseW">` +
      got.map(({ place, id, name }) => (place === 'banner' ? `<div><img src="${banner(id, color)}" alt="" /><b>${name}</b></div>` : '')).join('') +
      `<p>Back to level 1. Everything a prestige brings is yours for good.</p><button class="btn pri">Done</button></div>`;
    el.hidden = false;
    this.title = new Shards($('riseH'));
    this.title.set(old ? 'PRESTIGE ' + old : 'LEVEL ' + TOP_LEVEL);
    remember(menu.progress?.id ?? null, now, 1);
    this.full(0);
  }
  /** the first key goes to the end, the next one closes it */
  press() {
    if (this.leaving) return;
    if (this.t < READY) {
      if (this.t < FALL) this.t = FALL;
      else this.t = READY;
    } else {
      this.leaving = 1e-6;
      this.menu.sound.ui('page');
      if (this.tuned) this.menu.sound.setMusic(this.menu.sound.music); // the menu has its music back
      this.tuned = false;
    }
  }
  full(dt) {
    const { el, menu, title } = this,
      last = this.drawn ?? 0,
      t = (this.t += dt),
      { sound } = menu,
      at = when => last < when && t >= when,
      W = innerWidth,
      H = innerHeight,
      u = Math.min(H / 900, W / 1100),
      d = Math.min(2, devicePixelRatio || 1);
    this.drawn = t;
    if (this.leaving) {
      this.leaving += dt;
      if (this.leaving > 0.42) return this.close();
    }
    // the slabs of every page of the menu, only that they stay shut
    [...el.querySelectorAll(':scope > i')].forEach((s, i) => {
      const late = [0, 0.05, 0.02, 0.08, 0.04][i],
        k = smooth((t - late) / 0.3) * (1 - smooth((this.leaving - late) / 0.3));
      style(s, 'transform', `scaleX(${k.toFixed(4)})`);
    });
    const land = t - FALL - SLAM,
      gather = smooth((t - GATHER) / (BREAK - GATHER)),
      gone = 1 - clamp(this.leaving / 0.12, 0, 1),
      shake = 16 * u * knock(land, 46) + (t < BREAK ? 0 : 7 * u * knock(t - BREAK, 50));
    if (at(0.02)) sound.ui('page');
    if (at(BREAK - 0.72) && t < BREAK) sound.play('charge', { vol: 0.6, vary: 0 });
    if (at(BREAK)) {
      sound.play('platebreak', { vol: 0.8, vary: 0, wet: 0.3 });
      title.set(' '); // its splinters fly, and nothing comes for now
    }
    if (at(FALL + SLAM)) {
      sound.play('slam', { vol: 0.6, vary: 0, wet: 0.3 });
      this.tuned = sound.tune('victory');
      if (!this.tuned) sound.play('win', { vol: 0.8 });
    }
    if (at(FALL + SLAM + 0.12)) title.set('PRESTIGE ' + this.now);
    if (this.word !== title.word || this.high !== H) this.center();
    title.resize();
    style($('riseH'), 'opacity', (smooth((t - 0.3) / 0.2) * gone).toFixed(3));
    move($('riseH'), -50, 0, 1 - 0.05 * gather * (t < BREAK));
    title.draw(clamp(t - last, 0, 0.1));
    [...$('riseW').children].forEach((c, i) => {
      const k = t - WORDS - i * 0.12;
      style(c, 'opacity', (out(k / 0.18) * gone).toFixed(3));
      style(c, 'visibility', k > 0 ? 'visible' : 'hidden');
      style(c, 'transform', `translateY(${(40 * (1 - settle(k, 13))).toFixed(2)}%)`);
    });
    const c = $('riseC'),
      x = c.getContext('2d');
    if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) ((c.width = Math.round(W * d)), (c.height = Math.round(H * d)));
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    x.setTransform(d, 0, 0, d, 0, shake * d);
    x.globalAlpha = 1;
    const size = 300 * u,
      place = { cx: W / 2, cy: H * 0.33, size, u, d, rest: Infinity };
    if (t < BREAK) this.before(x, t, gather, place);
    else if (t < FALL + 0.05) this.broken(x, t, place);
    style(c, 'opacity', gone.toFixed(3));
    if (!gone) return;
    this.strike.draw(x, t - FALL, place);
    // light runs over it again and again for as long as somebody looks
    if (land > 3) {
      const s = size;
      metal.glint(x, this.strike.kept, place.cx - s / 2, place.cy - s / 2, s, s, ((land - 3) % 4) / 0.8);
    }
    // the whole screen flashes as it breaks and as it strikes
    const flash = (t >= BREAK ? 0.35 * Math.exp(-(t - BREAK) * 14) : 0) + (land >= 0 ? 0.6 * Math.exp(-land * 12) : 0);
    if (flash > 0.01) {
      x.globalAlpha = flash;
      x.fillStyle = WHITE;
      x.fillRect(0, -40 * u, W, H + 80 * u);
      x.globalAlpha = 1;
    }
  }
  /** headlines begin at the left of their field, so here the field is as wide as the word */
  center() {
    const el = $('riseH'),
      x = el.getContext('2d');
    this.word = this.title.word;
    this.high = innerHeight;
    if (!this.word.trim()) return; // the splinters of the last one still fly in it
    x.save();
    x.font = font(900, 1000);
    style(el, 'width', `${((x.measureText(this.word).width / 1000) * el.clientHeight * 1.14).toFixed(1)}px`);
    x.restore();
  }
  /** what is there so far comes in, draws itself together and trembles more and more */
  before(x, t, gather, { cx, cy, size, d }) {
    const k = settle(t - 0.3, 12),
      s = size * (0.7 + 0.3 * k) * (1 - 0.16 * gather),
      shiver = gather * gather * size * 0.012,
      at = [this.old(size, d), cx - s / 2 + Math.sin(t * 91) * shiver, cy - s / 2 + Math.cos(t * 77) * shiver, s, s];
    x.globalAlpha = smooth((t - 0.3) / 0.15);
    x.drawImage(...at);
    if (gather > 0.02) metal.white(x, at, 0.7 * gather * gather);
    x.globalAlpha = 1;
  }
  old(size, d) {
    const px = Math.ceil(size * d);
    if (this.oldPx !== px || !this.pieces) {
      this.oldPx = px;
      this.oldImg = this.was(px);
      this.pieces = pieces();
    }
    return this.oldImg;
  }
  /** its splinters fly out, hang in the air, and are drawn back to where the next one lands */
  broken(x, t, { cx, cy, size, d }) {
    const img = this.old(size, d),
      k = (t - BREAK) / (FALL + 0.05 - BREAK),
      far = out(k / 0.5) * (1 - Math.pow(clamp((k - 0.3) / 0.62, 0, 1), 3));
    x.globalAlpha = 1 - smooth((k - 0.88) / 0.12);
    for (const { p, mid, dir, reach, turn } of this.pieces) {
      x.save();
      x.translate(cx + ((mid[0] - 0.5) * (1 - far) + dir[0] * reach * far) * size, cy + ((mid[1] - 0.5) * (1 - far) + dir[1] * reach * far) * size);
      x.rotate(turn * (far + k));
      const s = 1 - 0.55 * smooth((k - 0.45) / 0.55);
      x.scale(s, s);
      x.beginPath();
      for (const [a, b] of p) x.lineTo((a - mid[0]) * size, (b - mid[1]) * size);
      x.closePath();
      x.clip();
      x.drawImage(img, -mid[0] * size, -mid[1] * size, size, size);
      x.restore();
    }
    x.globalAlpha = 1;
  }
}
/** a square cut into triangles like the headlines: corners from 0 to 1, the middle of each, and where it flies */
function pieces() {
  const r = rng(5),
    grid = Array.from({ length: (GRID + 1) ** 2 }, (_, i) => {
      const at = [i % (GRID + 1), Math.floor(i / (GRID + 1))];
      return at.map(v => (v && v < GRID ? v + (r() - 0.5) * 0.7 : v) / GRID);
    }),
    all = [];
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) {
      const q = j * (GRID + 1) + i,
        [a, b, c, e] = [grid[q], grid[q + 1], grid[q + GRID + 2], grid[q + GRID + 1]];
      for (const p of r() < 0.5
        ? [
            [a, b, c],
            [a, c, e]
          ]
        : [
            [a, b, e],
            [b, c, e]
          ]) {
        // prettier-ignore
        const mid = [0, 1].map(n => (p[0][n] + p[1][n] + p[2][n]) / 3),
          angle = Math.atan2(mid[1] - 0.5, mid[0] - 0.5) + (r() - 0.5) * 0.7;
        all.push({ p, mid, dir: [Math.cos(angle) * 1.5, Math.sin(angle)], reach: 0.35 + r() * 0.95, turn: (r() - 0.5) * 7 });
      }
    }
  return all;
}
