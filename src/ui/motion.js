// How everything on the screen moves, by three rules that know no page by name, so whatever is added later moves like the rest:
//   arrive()       what a page is made of comes in piece by piece, in a wave that runs with the strokes of the cut
//   Marks          the white plate of whatever is chosen leaves the old choice and enters the new one, on the side where the other one lies
//   shift()        whatever changes its place in a list glides there, and what leaves it goes quickly
// Times and curves are MOVE in flow.js. Everything works from the first moment: a click counts while things still move, and only what the
// graphics card moves by itself is moved (place, size, transparency), never the layout.
import { $ } from './dom.js';
import { MOVE, PAGE } from './flow.js';

const ms = s => s * 1000,
  /** one pixel of the menus, like --m in style.css */
  unit = () => Math.max(1, Math.min(innerHeight / 900, innerWidth / 1600));

/** what is one piece, whatever is in it. Everything else is one if it has a ground of its own, or nothing in it */
const WHOLE = 'button, input, label, canvas, svg, img, table, p, h2, h3, output, li',
  /** so many are moved at most; a longer list ends below the window anyway */
  MOST = 90;

/** the pieces these parts of a page are made of, in the order of the page */
function pieces(parts, list = []) {
  for (const c of parts) {
    if (list.length >= MOST) break;
    const r = c.getBoundingClientRect();
    if (!r.width || !r.height || r.top > innerHeight || r.bottom < 0) continue;
    const s = getComputedStyle(c);
    if (s.visibility === 'hidden') continue;
    const whole = !c.firstElementChild || c.matches(WHOLE) || s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.clipPath !== 'none';
    if (!whole) pieces(c.children, list);
    else if (s.animationName === 'none') list.push([c, r]); // what has an entrance of its own keeps it
  }
  return list;
}

const coming = new WeakMap(); // element: how it comes in
const isComing = el => {
  for (; el; el = el.parentElement) if (coming.get(el)?.playState === 'running') return true;
  return false;
};
/** where something will lie once it has come in */
function rest(el) {
  const r = el.getBoundingClientRect();
  let x = r.left;
  for (; el; el = el.parentElement) if (coming.get(el)?.playState === 'running') x -= parseFloat(getComputedStyle(el).translate) || 0;
  return { x, y: r.top, w: r.width, h: r.height };
}
/** the same inside of `home`, so it does not change when that is scrolled */
function place(el, home) {
  const r = rest(el),
    from = rest(home.firstElementChild);
  return { ...r, x: Math.round(r.x - from.x), y: Math.round(r.y - from.y) };
}
/**
 * A page, or parts of one, come in. The wave runs across them from left to right, back: from right to left.
 * sweep: the strokes of the cut uncover them at the same time, so each piece waits until they have passed it.
 */
export function arrive(parts, { back = false, sweep = false } = {}) {
  const all = pieces([parts].flat());
  if (!all.length) return;
  const from = sweep ? 0 : Math.min(...all.map(([, r]) => r.left)),
    wide = sweep ? innerWidth : Math.max(1, Math.max(...all.map(([, r]) => r.left)) - from),
    // the strokes are quick at first and brake later: after half their time they are past three quarters of the window
    time = sweep ? PAGE.time * 0.5 : MOVE.wave,
    way = (back ? 1 : -1) * MOVE.way * unit();
  for (const [el, r] of all) {
    const x = Math.min(1, Math.max(0, ((back ? r.right : r.left) - from) / wide)),
      down = Math.max(0, r.top / innerHeight) * MOVE.wave * 0.5; // a line comes just after the one above it
    coming.get(el)?.cancel();
    coming.set(
      el,
      el.animate([{ opacity: 0, translate: `${way}px 0` }, {}], {
        duration: ms(MOVE.come),
        delay: ms((back ? 1 - x : x) * time + down),
        easing: MOVE.slam,
        fill: 'backwards'
      })
    );
  }
  for (const [el] of all) for (const n of el.matches('.n') ? [el] : el.querySelectorAll('.n')) count(n);
}

/** a number runs up to what it is. Only the first text in it, so its unit stands still beside it */
function count(el) {
  const at = el.firstChild,
    end = at?.nodeType === Node.TEXT_NODE && at.data,
    to = end && /^[\d,]+$/.test(end) ? +end.replaceAll(',', '') : 0;
  if (to < 2) return;
  const since = performance.now(),
    step = () => {
      const t = Math.min(1, (performance.now() - since) / ms(MOVE.count));
      at.data = t < 1 ? Math.round(to * (1 - (1 - t) ** 3)).toLocaleString('en-GB') : end;
      if (t < 1 && at.isConnected) requestAnimationFrame(step);
    };
  step();
}

/**
 * The plate of what is chosen. It watches the menu, so nobody has to tell it that something else was chosen, and it makes no difference whether
 * a page moves a class or writes its buttons anew. A style sheet rule says who has a plate (--plate, see style.css): `in`, it stays inside
 * its button, or `run`, it runs along below all of them.
 */
export class Marks {
  constructor(root) {
    this.root = root;
    this.at = new Map(); // choice: where its plate was
    new MutationObserver(() => this.look()).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  look() {
    if (!document.body.classList.contains('m')) return;
    const seen = new Map();
    for (const on of this.root.querySelectorAll('.on')) {
      const name = Object.keys(on.dataset)[0];
      if (!name) continue;
      const home = on.parentElement.closest('[id]'),
        r = place(on, home);
      if (!r.w) continue;
      const own = on.dataset.k,
        group = own === undefined ? `[data-${name}]` : `[data-k="${own}"]`,
        key = home.id + group,
        was = this.at.get(key);
      seen.set(key, r);
      if (was && (was.x !== r.x || was.y !== r.y) && !isComing(on)) this.move(on, home, group, was, r);
    }
    this.at = seen;
  }
  move(on, home, group, was, r) {
    const kind = getComputedStyle(on, '::before').getPropertyValue('--plate');
    if (!kind) return;
    const o = { duration: ms(MOVE.turn), easing: MOVE.slam, pseudoElement: '::before' },
      dx = was.x + was.w / 2 - r.x - r.w / 2,
      dy = was.y + was.h / 2 - r.y - r.h / 2;
    if (kind === 'run') {
      on.animate(
        [
          { translate: `${was.x - r.x}px 0`, scale: `${was.w / r.w} 1` },
          { translate: '0 0', scale: '1 1' }
        ],
        o
      );
      return;
    }
    const side = k => (Math.abs(dx) > Math.abs(dy) ? `${Math.sign(dx) * k}% 0` : `0 ${Math.sign(dy) * k}%`),
      old = [...home.querySelectorAll(group)].find(el => {
        const { x, y } = place(el, home);
        return x === was.x && y === was.y;
      });
    on.animate(
      [
        { translate: side(101), clipPath: 'none' },
        { translate: '0 0', clipPath: 'none' }
      ],
      o
    );
    old?.animate(
      [
        { translate: '0 0', clipPath: 'none' },
        { translate: side(-101), clipPath: 'none' }
      ],
      o
    );
  }
}

/**
 * Changes a list, and whoever stands at another place afterwards glides there from the old one. key: who somebody is, if the list is
 * written anew; without one it is the element itself.
 */
export function shift(list, change, key = el => el) {
  const was = new Map();
  for (const el of list.children) if (key(el) !== undefined) was.set(key(el), [el.offsetLeft, el.offsetTop]);
  change();
  for (const el of list.children) {
    const [x, y] = was.get(key(el)) || [el.offsetLeft, el.offsetTop],
      dx = x - el.offsetLeft,
      dy = y - el.offsetTop;
    if (dx || dy) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: ms(MOVE.turn), easing: MOVE.slam });
  }
}
/** something leaves a list, and the others close up once it is gone */
export function leave(el) {
  if (!el.isConnected || el.leaving) return;
  el.leaving = true;
  el.animate([{}, { opacity: 0 }], { duration: ms(MOVE.go), fill: 'forwards' }).onfinish = () =>
    el.isConnected && shift(el.parentElement, () => el.remove());
}

/** a value that counts has changed: it knocks once */
export const knock = id => $(id).animate([{ scale: 1.35 }, { scale: 1 }], { duration: ms(MOVE.come), easing: MOVE.slam });
