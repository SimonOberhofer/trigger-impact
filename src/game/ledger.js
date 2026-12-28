// What the player at this machine has done in a match, for level and statistics (src/progress.js). Every machine counts for its own player,
// from the events everybody sees, so a change of host changes nothing. Whoever comes back into the same match goes on where they were.
import { WEAPONS } from '../weapons/data.js';
import { xpOf } from './levels.js';
import { medals } from './medals.js';
import { colourOf } from './perks.js';
import { tab } from '../storage.js';

/** the report this tab was writing last. For this tab only, like the seat in the room (src/room.js) */
const NOTE = 'impact-going';
/** shorter than that (seconds) is not a match */
const LEAST = 10;
/** what the scoreboard says about a player. The host has the last word on it (`sc`), so it is read there and not added up from the events: whoever
 *  came late does not know who owes whom, works out other medals, and would have other points */
const BOARD = ['pts', 'k', 'd', 'a'],
  /** what only this machine knows, and what begins at nothing with every new Player */
  OWN = ['shots', 'hits'];

/** an id like the database wants it; crypto.randomUUID() is missing on a page without https */
export function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
}
const values = (p, keys) => Object.fromEntries(keys.map(k => [k, p[k] || 0]));

export class Ledger {
  /** progress: takes a report that is not finished (`leave`) and gives it back (`back`) */
  constructor({ game, progress }) {
    Object.assign(this, { game, progress });
    this.open = null;
    this.book = new Book(game);
    // closing the tab, or a reload that may lead back into the match
    addEventListener('pagehide', () => this.shelve());
  }
  /** every event, after the match has dealt with it: only then a kill says what it was worth */
  saw(e) {
    const { game: G, open: o } = this;
    this.book.saw(e);
    if (e.k === 'start') this.begin();
    else if (e.k === 'init') {
      // the same player object means that only the host has changed
      if (G.phase !== 'play') this.leave();
      else if (!o || o.p !== G.me) this.begin(true);
    } else if (e.k === 'lobby') this.leave();
    else if (e.k === 'kill' && o && e.b === G.myId && e.v !== e.b && !e.tk) {
      const w = (o.weapons[e.w] ||= [0, 0]);
      w[0]++;
      if (e.c && e.w !== 'knife') w[1]++; // with the knife it is the back
      for (const { id } of medals(e)) o.medals[id] = (o.medals[id] || 0) + 1;
    }
  }
  /** late: in the middle of a match, and maybe not for the first time */
  begin(late = false) {
    const { game: G } = this;
    this.leave();
    if (G.practice || !G.me) return;
    this.open = {
      id: uuid(),
      p: G.me,
      match: '',
      mode: G.cfg.mode,
      map: G.cfg.map,
      from: values(G.me, BOARD), // a seat that is taken again has its score already
      before: values({}, [...BOARD, ...OWN]), // and what this machine has counted there comes with recall()
      secs: 0,
      humans: false,
      weapons: {},
      medals: {},
      asked: false
    };
    if (!late) this.recall('');
  }
  /** Once it is known which match this is (`match` comes with `init` or `keep`): the report left in it is taken up again, and one from
   *  another match is done */
  recall(match) {
    const o = this.open,
      id = tab.read(NOTE),
      was = id && this.progress.back(id, match);
    o.asked = true;
    if (!was) return;
    o.id = id;
    o.secs += was.secs;
    o.humans ||= was.humans;
    for (const k in o.before) o.before[k] = was.score[k] || 0;
    for (const [w, [k, c]] of Object.entries(was.weapons)) o.weapons[w] = [k + (o.weapons[w]?.[0] || 0), c + (o.weapons[w]?.[1] || 0)];
    for (const [m, n] of Object.entries(was.medals)) o.medals[m] = n + (o.medals[m] || 0);
  }
  /** only while the match runs; the countdown, a break and the films are no time played */
  step(dt) {
    const { game: G, open: o } = this;
    this.book.step(dt);
    if (!o || G.phase !== 'play') return;
    if (G.match) o.match = G.match;
    if (!o.asked && o.match) this.recall(o.match);
    o.humans ||= G.humans > 1;
    if (!G.wait && !G.replay.busy) o.secs += dt;
  }
  /** what the player has done in this match in all */
  score() {
    const { p, from, before } = this.open;
    // the scoreboard comes from the network: whole numbers and none below nothing, whatever the host says
    return Object.fromEntries(Object.keys(before).map(k => [k, Math.max(0, Math.round(before[k] + (p[k] || 0) - (from[k] || 0)) || 0)]));
  }
  /** Preview only. Round the running total so that two odd awards still add up when playing alone. */
  eventXP(points) {
    if (!this.open || this.game.practice) return 0;
    const humans = this.open.humans || this.game.humans > 1,
      total = this.score().pts;
    return xpOf({ pts: total, humans }) - xpOf({ pts: total - points, humans });
  }
  /** the report as it is now, or null if there is too little to tell. won: true, false, or null for a draw */
  report(done, won) {
    const o = this.open;
    if (!o || o.secs < LEAST) return null;
    const { id, mode, map, secs, humans, weapons, medals } = o,
      score = this.score(),
      armed = Object.values(weapons).reduce((n, [k]) => n + k, 0);
    // a host that vanishes in the moment of a kill takes the line on the scoreboard with it, but not the kill
    score.k = Math.max(score.k, armed);
    // a grenade that hits counts as a hit, but throwing it is no shot
    score.hits = Math.min(score.hits, score.shots);
    return { id, at: Date.now(), mode, map, secs: Math.round(secs), won, done, humans, ...score, weapons, medals };
  }
  /** the match is over: the report, once */
  end(won) {
    const r = this.report(true, won);
    this.open = null;
    if (r) tab.write(NOTE, null);
    return r;
  }
  /** out of it before the end */
  leave() {
    this.shelve();
    this.open = null;
  }
  /** puts away what there is so far, with what it takes to go on with it */
  shelve() {
    const r = this.report(false, false);
    if (!r) return;
    const { match, secs, humans, weapons, medals } = this.open;
    tab.write(NOTE, r.id);
    this.progress.leave(r, match, { score: this.score(), secs, humans, weapons, medals });
  }
}

/**
 * What everybody has played with in a whole match, for the balance of the game and without a word about who they were. Everybody keeps it,
 * so that whoever is the host at the end has it, and only the host sends it.
 * parts: { people or bots: { id: [players who had it, kills, deaths, how many of those players won] } }. Weapons count by what was in the
 * hand, everything else and the colour of the perks (or `mix`) by being part of the loadout.
 */
class Book {
  constructor(game) {
    this.game = game;
    this.had = null; // player -> { bot, ids }, only for a match seen from its start
  }
  saw(e) {
    const { game: G } = this;
    if (e.k === 'start') {
      this.had = G.practice ? null : new Map();
      this.secs = 0;
      this.parts = { people: {}, bots: {} };
    } else if (e.k === 'lobby' || (e.k === 'init' && G.phase !== 'play')) this.had = null;
    if (!this.had) return;
    // another loadout during the first countdown: the one before was not played
    if (e.k === 'kit' && !this.secs) this.had.delete(e.id);
    if (e.k === 'sp' || e.k === 'role' || e.k === 'kit') this.mark(G.players.get(e.id));
    if (e.k !== 'kill') return;
    const v = G.players.get(e.v),
      b = G.players.get(e.b);
    this.mark(v, 2, v?.s.weapon);
    if (b && b !== v && !e.tk) this.mark(b, 1, WEAPONS[e.w] ? e.w : null);
  }
  /** p has this loadout; with `at` one more kill (1) or death (2), and w is the weapon of it */
  mark(p, at, w) {
    if (!p) return;
    const own = [...new Set([...Object.values(p.kit), ...p.str])].filter(Boolean),
      worn = own.filter(id => !WEAPONS[id]).concat(p.kit.p1 ? colourOf(p.kit) || 'mix' : []),
      side = this.parts[p.bot ? 'bots' : 'people'];
    if (!this.had.has(p.id)) this.had.set(p.id, { bot: p.bot, ids: new Set() });
    const { ids } = this.had.get(p.id);
    for (const id of [...own, ...worn, ...(w ? [w] : [])]) ids.add(id);
    if (at) for (const id of w ? [...worn, w] : worn) (side[id] ||= [0, 0, 0, 0])[at]++;
  }
  step(dt) {
    const { game: G } = this;
    if (this.had && G.phase === 'play' && !G.wait) this.secs += dt;
  }
  /** the match is over and won by `win`, a team or a player */
  end(win) {
    const { game: G, had, parts } = this,
      secs = Math.round(this.secs);
    this.had = null;
    if (!had || !G.isHost || secs < LEAST) return null;
    const all = [...had.values()],
      people = all.filter(p => !p.bot).length;
    for (const [id, { bot, ids }] of had) {
      const p = G.players.get(id),
        won = p && (G.teamWin ? p.team === win : id === win);
      for (const x of ids) {
        const line = (parts[bot ? 'bots' : 'people'][x] ||= [0, 0, 0, 0]);
        line[0]++;
        if (won) line[3]++;
      }
    }
    return {
      id: uuid(),
      version: RELEASE,
      mode: G.cfg.mode,
      map: G.cfg.map,
      people,
      bots: all.length - people,
      secs,
      alone: people < 2,
      result: G.teamWin ? G.teamScore.map(Math.round) : G.roster.map(p => p.score).sort((a, b) => b - a),
      rules: G.cfg.rules,
      parts
    };
  }
}
