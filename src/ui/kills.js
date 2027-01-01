// What you do, said once and where it belongs, with nothing around the crosshair:
//   lines   at the bottom: what happened, in a few words. Whom you killed, what you took, what an ability or a pickup did, with its points
//   medals  at the top: what was special about it, a badge with its name and nothing else
// What happens to everybody is not in here: the news of the match are Hud.toast(), above the medals. It makes no sound, the kill has one.
import { esc } from '../util.js';
import { MEDALS, medals } from '../game/medals.js';
import { worth } from '../game/points.js';
import { emblem, picture, tints, PICTURE } from './emblems.js';
import { icon } from './icons.js';
import { leave, shift } from './motion.js';

/** seconds: how long a line stays, and a medal by how rare it is */
const LINE = 2.4,
  MEDAL = [0, 2.4, 2.9, 3.6];
/** at most so many at once, the oldest goes first */
const LINES = 3,
  ROW = 5;
const IDS = Object.keys(MEDALS),
  /** of these only the best one counts, so the next one takes the place of the last: Double Kill, Triple Kill */
  kin = id => id.replace(/\d+$/, '');

export class Kills {
  /** lines, row: where they live; the clock is that of the HUD */
  constructor(lines, row) {
    Object.assign(this, { lines, row, t: 0, drawn: 0 });
  }
  clear() {
    this.lines.replaceChildren();
    this.row.replaceChildren();
  }
  /** e: a 'kill' event of our own; who: the name of the victim */
  kill(e, who) {
    this.line({ mark: 'skull', title: who, points: worth(e), kill: true });
    const L = medals(e).slice(0, ROW);
    if (L.length) this.medals(L);
  }
  /** something else that is worth points; the same thing once more counts up on the line that is still there */
  award(what, whom, points) {
    this.line({ mark: what === 'Assist' ? 'room' : 'check', title: what, sub: whom, points, key: what + whom });
  }
  /** an answer without points: what an ability did, what was picked up, what is ready */
  tell(title, sub, mark) {
    this.line({ mark, title, sub, key: title });
  }
  line({ mark, title, sub = '', points = 0, kill, key }) {
    const old = key && [...this.lines.children].find(el => el.key === key && !el.leaving),
      el = old || document.createElement('div');
    if (old) points += old.points;
    Object.assign(el, { key, points, until: this.t + LINE });
    el.className = `line${kill ? ' kill' : ''}`;
    el.innerHTML =
      `${mark ? icon(mark) : ''}<b dir="auto">${esc(title)}</b>` +
      (sub ? `<span dir="auto">${esc(sub)}</span>` : '') +
      (points ? `<em>+${points}</em>` : '');
    if (old) return;
    shift(this.lines, () => {
      this.lines.prepend(el);
      while (this.lines.childElementCount > LINES) this.lines.lastChild.remove();
    });
  }
  /** of one kill, the best one first; they land in this order */
  medals(L) {
    shift(this.row, () =>
      L.forEach((m, i) => {
        const old = [...this.row.children].find(el => kin(el.medal) === kin(m.id) && !el.leaving),
          el = document.createElement('div'),
          times = old?.medal === m.id ? old.times + 1 : 1,
          [light, full] = tints(m.id);
        el.className = `honour t${m.tier}`;
        Object.assign(el, { medal: m.id, times, until: this.t + MEDAL[m.tier] });
        el.style.cssText = `--c:${light};--f:${full};--i:${i}`;
        el.innerHTML = `<div></div><b>${m.name}${times > 1 ? `<em>x${times}</em>` : ''}</b>`;
        el.firstChild.append(picture(m.id));
        if (old) old.replaceWith(el);
        else this.row.append(el);
        while (this.row.childElementCount > ROW) this.row.firstChild.remove();
      })
    );
  }
  update(dt) {
    this.t += dt;
    // every badge is drawn once ahead of its time, one a picture, so that no kill has to wait for it
    if (this.drawn < IDS.length) emblem(IDS[this.drawn++], PICTURE);
    for (const list of [this.lines, this.row]) for (const el of list.children) if (this.t > el.until) leave(el);
  }
}
