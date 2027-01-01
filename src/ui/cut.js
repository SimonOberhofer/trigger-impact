// The one cut of the game: the picture goes black for a moment, and behind it everything has changed. The films, the podium and the way into a match
// all share it, so none of them ever jumps. It is faded by the browser alone, which goes on while a map is worked out. Between two pages of the menu
// there is none, they only arrive, see motion.js.
import { $ } from './dom.js';
import { esc } from '../util.js';

class Cut {
  state = 'open';
  /** who shut it. Whoever did not may not open it either: the film has ended while the next match already covers the screen */
  by = null;
  get shut() {
    return this.state === 'shut';
  }
  /** the picture goes black and stays so */
  close(by, quick = false) {
    const shut = this.shut;
    this.state = 'shut';
    this.by = by; // the last one who wanted it shut
    if (shut) return;
    this.say();
    this.set(quick ? 'shut now' : 'from');
    if (!quick) this.set('shut');
  }
  /** and it is back. Called in the picture in which everything has changed, and covers it at once if it was not shut */
  open(by) {
    if (!this.shut || this.by !== by) return;
    this.state = 'open';
    this.by = null;
    this.set('open'); // and takes its words along
  }
  /** a word on the black while it is shut; tone: the colour of whoever it is about */
  say(lines = [], tone = '') {
    const html = lines.map((l, i) => `<span style="--i:${i}">${esc(l)}</span>`).join('');
    if (this.said !== html) $('cutT').innerHTML = this.said = html;
    $('cut').style.setProperty('--tone', tone || 'var(--white)');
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
    $('cut').className = cls;
    void $('cut').offsetWidth; // the next change starts from here
  }
}
export const cut = new Cut();
