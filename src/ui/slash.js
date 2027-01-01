// The one cut of the game: the two strokes of the logo drive across the picture with a black field between them, and behind it everything has changed.
// The films, the podium and the way into a match all share it, so none of them ever jumps. It is moved by the browser alone, which goes on while a map
// is worked out. What a click opens is uncovered by the same strokes without the field, see sweep().
import { $ } from './dom.js';
import { esc } from '../util.js';
import { PAGE } from './flow.js';

class Slash {
  state = 'open';
  /** who shut it. Whoever did not may not open it either: the film has ended while the next match already covers the screen */
  by = null;
  get shut() {
    return this.state === 'shut';
  }
  /** the field drives in from the left and stays */
  close(by, quick = false) {
    const shut = this.shut;
    this.state = 'shut';
    this.by = by; // the last one who wanted it shut
    if (shut) return;
    this.say();
    this.set(quick ? 'shut now' : 'from');
    if (!quick) this.set('shut');
  }
  /** and out on the right. Called in the picture in which everything has changed, and covers it at once if it was not shut */
  open(by) {
    if (!this.shut || this.by !== by) return;
    this.state = 'open';
    this.by = null;
    this.set('open'); // and takes its words along
  }
  /** a word on the field while it is shut; tone: the colour of whoever it is about */
  say(lines = [], tone = '') {
    const html = lines.map((l, i) => `<span style="--i:${i}">${esc(l)}</span>`).join('');
    if (this.said !== html) $('slashT').innerHTML = this.said = html;
    $('slash').style.setProperty('--tone', tone || 'var(--white)');
  }
  /** gone without a trace, because something else takes the whole screen */
  clear(by) {
    if (by && this.by !== by) return;
    this.state = 'open';
    this.by = null;
    this.say();
    this.set('');
  }
  set(cls) {
    $('slash').className = cls;
    void $('slash').offsetWidth; // the next change starts from here
  }
}
export const slash = new Slash();

/** the slant of everything that is cut: 12 degrees, over half the height of the window */
const LEAN = '10.63vh';
/**
 * Another page of the menu: it is there at once, and the strokes uncover it on their way from left to right, or back again. The picture of the
 * game behind it stays as it is.
 */
export function sweep(page, back) {
  const at = ['-16vh', 'calc(100vw + 12vh)'],
    far = back ? '300vw' : '-200vw',
    o = { duration: PAGE.time * 1000, easing: PAGE.ease };
  if (back) at.reverse();
  page.animate(
    at.map(x => ({ clipPath: `polygon(${far} -1vh, calc(${x} + ${LEAN}) -1vh, calc(${x} - ${LEAN}) 101vh, ${far} 101vh)` })),
    o
  );
  const line = $('wipe').firstElementChild;
  line.animate(
    at.map(x => ({ transform: `translateX(${x}) skewX(-12deg)`, visibility: 'visible' })),
    o
  );
}
