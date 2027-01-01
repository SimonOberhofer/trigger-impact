// The end of a match around the podium: names on the blocks, after a moment the awards on the left and what comes next on the right.
// What the player has gained in the match stands with them, see rise.js.
import { STAND } from './flow.js';
import { esc } from '../util.js';
import { AWARDS } from '../game/awards.js';
import { MEDALS } from '../game/medals.js';
import { MODES } from '../game/player.js';
import { mapOf } from '../maps/index.js';
import { $, swatch } from './dom.js';
import { picture } from './emblems.js';
import { mapCard } from './mapcard.js';
import { levelBadge } from './ranks.js';
import { Gain } from './rise.js';
import { castFrom, voteHtml } from './vote.js';

/** seconds the best three have the picture to themselves */
const ALONE = STAND.alone;
/** so many kinds of medals have their place */
const EARNED = 10;

export class Finish {
  constructor({ game, hud, input }) {
    Object.assign(this, { game, hud, input });
    this.open = false; // the vote can be seen, so the keys count
    this.gained = null; // { before, after, r } from Progress.add(), null: this match gives nothing
    this.gain = new Gain({ game, hud });
    castFrom($('next'), game);
  }
  /** the line below the headline, from the last moment of the match on. score: [ours, theirs] of two teams */
  result({ sub, score }) {
    $('finS').innerHTML = (score ? `<b>${score[0]}</b><i></i><b>${score[1]}</b>` : '') + `<span>${esc(sub)}</span>`;
  }
  /** on: the films are over and no menu is in the way; board: the scoreboard covers everything */
  draw(on, board) {
    const { game: G, hud } = this,
      { winners: stand } = G,
      show = on && !board;
    $('finish').hidden = !show;
    if (!on) return void (this.open = false);
    const beside = !stand.on || stand.t > ALONE;
    if (beside && show && this.presented !== stand.awards) this.enter();
    this.open = beside;
    if (!show) return;
    this.plates();
    hud.cls('finish', 'in', beside);
    if (!beside) return;
    this.next();
    this.gain.draw();
  }
  /** what does not change any more */
  enter() {
    const { winners: stand } = this.game;
    this.presented = stand.awards;
    this.gain.start(this.gained);
    this.medals(this.gained?.r.medals);
    $('awards').innerHTML = stand.awards
      .map(
        (a, i) =>
          `<li class="${a.me ? 'me' : ''}" style="--i:${i}"><b>${AWARDS[a.title].name}</b><span>${swatch(a.color)}${esc(a.name)}</span><small>${AWARDS[a.title].text(a.n)}</small></li>`
      )
      .join('');
    // each of them locks in place, as they come in style.css
    stand.awards.forEach((_, i) =>
      this.game.sound.play(STAND.cue, { vol: 0.8, delay: STAND.first + STAND.impact + i * STAND.step, vary: 0.06, wet: 0.1 })
    );
  }
  /** what the player has earned in the match: a badge for each kind of medal, the rarest first */
  medals(own = {}) {
    const L = Object.values(MEDALS).filter(m => own[m.id] > 0);
    L.sort((a, b) => b.tier - a.tier || b.points - a.points);
    $('earned').innerHTML = L.length ? `<p>Your medals</p>` : '';
    L.slice(0, EARNED).forEach((m, i) => {
      const d = document.createElement('div');
      d.style.setProperty('--i', i);
      d.append(picture(m.id));
      if (own[m.id] > 1) d.append(`×${own[m.id]}`);
      $('earned').append(d);
    });
  }
  plates() {
    const { winners: stand, mode } = this.game,
      P = $('plates').children;
    for (let i = 0; i < 3; i++) {
      const c = stand.on && stand.cast[i];
      P[i].hidden = !c;
      if (!c) continue;
      const [x, y] = stand.plate(i, (this.at ||= c.p.clone()));
      P[i].style.transform = `translate(${(x * innerWidth).toFixed(1)}px, ${(y * innerHeight).toFixed(1)}px) translate(-50%, -50%)`;
      const team = this.game.teamWin,
        n = team ? c.pts : c.score,
        unit = team ? 'points' : mode.unit === 'Kills' ? (n === 1 ? 'kill' : 'kills') : mode.unit.toLowerCase();
      this.hud.txt(
        `plate${i}`,
        `<i>${i + 1}</i><b>${esc(c.name)}</b>${levelBadge(c.card)}<small>${unit === 'weapon' ? `${unit} ${n}` : `${n} ${unit}`}</small>`,
        true
      );
    }
  }
  next() {
    const { game: G, hud } = this,
      { mode, map } = G.upNext || {},
      def = mapOf(map);
    hud.txt('nextH', MODES[mode]?.name || '');
    hud.txt('nextT', G.nextIn > 0 ? `Next match in ${Math.ceil(G.nextIn)}` : '');
    $('vote').hidden = !G.vote;
    if (G.vote) hud.txt('vote', voteHtml(G, this.input), true);
    $('nextM').hidden = !!G.vote || !def;
    if (def && !G.vote) hud.txt('nextM', mapCard(def, 'tabindex="-1"'), true);
    const action = G.humans === 1 ? 'Next match' : `Ready ${G.readyCount}/${G.humans}`;
    const next = this.gain.done ? `${G.me?.readyNext ? '' : this.input.hint('jump')} ${action}` : '';
    hud.txt('finK', `${next} ${this.input.hint('score')} Scoreboard`, true);
  }
}
