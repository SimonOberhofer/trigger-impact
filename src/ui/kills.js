// What you have just done, once and in one place: a card below the crosshair that slams in with the kill. The best medal is its badge and its
// headline, the points behind it hold everything together, and the line below says whom it was and lands the other medals one by one.
// Captures, assists and everything else that is worth points uses the same card. It makes no sound: the kill already has one, which stays alone.
import { esc } from '../util.js';
import { MEDALS, medals } from '../game/medals.js';
import { worth } from '../game/points.js';
import { emblem, picture, tints, PICTURE } from './emblems.js';
import { icon } from './icons.js';

/** seconds: how long a card stays by how rare its medal is, and until it is gone */
const STAY = [1.7, 2.1, 2.5, 2.9],
  GONE = 0.25;
/** as many of the other medals have their name written out; the rest are badges alone */
const NAMED = 2;
const IDS = Object.keys(MEDALS);

export class Kills {
  /** el: where the cards live; clock: seconds of the HUD */
  constructor(el) {
    this.el = el;
    this.t = 0;
    this.drawn = 0;
  }
  clear() {
    this.el.replaceChildren();
  }
  /** e: a 'kill' event of our own; who: the name of the victim */
  kill(e, who) {
    const L = medals(e),
      [best, ...rest] = L;
    if (!best) return this.card({ mark: 'skull', title: who, points: worth(e), kill: true });
    const why = best.why?.(e, who) || '';
    this.card({ medal: best, title: best.name, line: [why.includes(who) ? '' : who, why].filter(Boolean), rest, points: worth(e), kill: true });
  }
  /** something else that is worth points; the same thing once more counts up on the card that is still there */
  award(what, whom, points) {
    const now = this.el.firstChild,
      same = now?.what === what + whom && !now.classList.contains('out');
    if (same) points += now.points;
    if (same) now.remove();
    this.card({ mark: what === 'Assist' ? 'room' : 'check', title: what, line: [whom], points, same }).what = what + whom;
  }
  card({ medal, mark, title, line = [], rest = [], points, kill, same }) {
    const tier = medal?.tier || 0,
      el = document.createElement('div');
    el.className = `done t${tier}${kill ? ' kill' : ''}${same ? ' same' : ''}`;
    if (medal) {
      const [light, full] = tints(medal.id);
      el.style.setProperty('--c', light);
      el.style.setProperty('--f', full);
    }
    el.innerHTML =
      `<i></i><div class="pic">${medal ? '' : icon(mark)}</div>` +
      `<div class="say"><h4><span dir="auto">${esc(title)}</span><b>+${points}</b></h4>` +
      (line.length || rest.length ? `<p>${line.map(t => `<span dir="auto">${esc(t)}</span>`).join('')}</p>` : '') +
      '</div>';
    if (medal) el.querySelector('.pic').append(picture(medal.id));
    rest.forEach((m, i) => {
      const u = document.createElement('u');
      u.style.setProperty('--i', i);
      u.append(picture(m.id), i < NAMED ? m.name : '');
      el.querySelector('p').append(u);
    });
    Object.assign(el, { born: this.t, stay: STAY[tier], points });
    this.el.prepend(el);
    while (this.el.childElementCount > 2) this.el.lastChild.remove();
    return el;
  }
  /** low: the scope has the middle of the screen */
  update(dt, low) {
    this.t += dt;
    // every badge is drawn once ahead of its time, one a picture, so that no kill has to wait for it
    if (this.drawn < IDS.length) emblem(IDS[this.drawn++], PICTURE);
    if (this.low !== low) this.el.classList.toggle('low', (this.low = low));
    for (const el of [...this.el.children]) {
      const over = this.t - el.born - el.stay;
      if (over >= GONE) el.remove();
      else if (over >= 0) el.classList.add('out');
    }
  }
}
