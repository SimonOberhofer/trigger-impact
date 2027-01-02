// What all modes in rounds have in common: one life for each of them, both teams start at their own end of the map, and after a short break it
// begins anew. A mode adds fresh(n), what its state holds at the start of round n, and says when a round is over with finish().
import { V } from '../../util.js';
import { POWER } from '../../weapons/data.js';
import { SEATS } from '../player.js';
import { POINTS } from '../points.js';

/** seconds between two rounds */
const BREAK = 3.5;

/** the two ends of the map: the marked places farthest from each other */
export function ends(G) {
  if (G.world.id === ends.id) return ends.of;
  const S = G.world.map.spawns.map(s => s.p);
  let best = [S[0], S[0]],
    far = -1;
  for (const a of S)
    for (const b of S)
      if (a.distanceTo(b) > far) {
        far = a.distanceTo(b);
        best = [a, b];
      }
  ends.id = G.world.id;
  ends.posts = [];
  return (ends.of = best);
}
/** the places on end i, side by side and the best first, as { p }. They stay the same all match, and so does what is worked out about them */
function posts(G, i) {
  const home = ends(G)[i];
  if (ends.posts[i]) return ends.posts[i];
  const off = at => at.distanceTo(home) + 3 * Math.abs(at.y - home.y),
    L = [];
  for (const { p } of G.nav.good.map(n => ({ p: V(n.x, n.y + 0.05, n.z) })).sort((a, b) => off(a.p) - off(b.p))) {
    if (L.length === SEATS) break;
    if (!L.some(q => q.p.distanceTo(p) < 1.6) && !G.world.col.depth(p)) L.push({ p });
  }
  return (ends.posts[i] = L);
}
export const alive = (G, t) => G.roster.filter(p => p.alive && p.team === t);

/** ms: n the round, ph 'go', whatever a mode has in between, or 'over', won: [team, how] */
export const ROUNDS = {
  begin() {
    this.rule.round.call(this, 0);
  },
  round(n) {
    this.left = this.mode.time;
    this.roundT = 0;
    this.say({ n, ph: 'go', won: null, ...this.rule.fresh.call(this, n) });
    // sweep() has taken away what lay there. `bare`: nothing lies on the map
    this.ammoAt = this.rule.bare ? [] : this.world.map.ammo.map(() => 4);
    // two rounds with the heavy weapon, two without: the sides change every round, so both get it as often
    this.heavyAt = this.rule.bare || (n >> 1) % 2 ? 0 : this.matchT + POWER.first;
    this.countdown(3); // spawn protection starts at GO in every round
    // the first time one after the other: where to look from there is some work
    this.roster.forEach((p, i) => {
      p.respawnAt = n ? 0 : this.time + 0.1 + 0.05 * i;
      if (n) this.spawn(p);
    });
  },
  resume() {
    this.roundT = 2;
    this.nextRound = this.time + BREAK;
  },
  lives() {
    return this.ms?.ph === 'go' && this.roundT < 1;
  },
  /** on the end of the map the mode says, everybody on a place of their own */
  place(p) {
    const L = posts(this, this.rule.home.call(this, p)),
      taken = this.roster.filter(q => q !== p && q.alive).map(q => q.s.p),
      s = L.find(s => !taken.some(q => q.distanceTo(s.p) < 1.6)) || L[0];
    s.look ??= this.nav.outlook(s);
    return s;
  },
  /** nothing of the last round is left */
  sweep() {
    for (const q of [...this.projs]) this.rmProj(q);
    for (const k of this.picks.values()) this.world.scene.remove(k.m);
    this.picks.clear();
    this.soon = null;
    this.strikes = [];
    this.clearAreas();
    this.clearGadgets();
  },
  /** host: team t has won the round */
  finish(t, how) {
    if (this.ms.ph === 'over') return;
    this.teamScore[t]++;
    this.nextRound = this.time + BREAK;
    this.say({ ph: 'over', who: -1, won: [t, how] });
    this.scores();
    this.checkEnd(how === 'out');
  },
  /** everybody: tells it once, after any change, when a round has been won. how: what each way to win is called */
  ended(old, how) {
    const { won } = this.ms;
    if (!won || !old || old.won) return;
    this.ui.round(won[0], how[won[1]]);
    for (const p of this.players.values()) if (p.team === won[0]) p.earn('capture', POINTS.round);
  },
  /** host: whether there is nothing else to do because the round is over, or one team is down */
  resting(dt) {
    const { ms } = this;
    this.roundT += dt;
    if (ms.ph === 'over') {
      this.left = Math.max(1, this.left);
      if (this.time > this.nextRound) this.rule.round.call(this, ms.n + 1);
      return true;
    }
    return false;
  },
  over() {
    const t = this.teamScore.findIndex(n => n >= this.mode.limit);
    return t < 0 ? undefined : t;
  }
};
