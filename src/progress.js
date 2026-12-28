// The way of the player: matches that are finished, what they add up to, and level, prestige and card from it. A match waits in the storage of the
// browser until there is an account and an answer, so nothing is lost without either of them. A guest has only what waits here, and the
// first sign-in moves it over.
import { TOP_LEVEL, levelOf, xpOf } from './game/levels.js';
import { kept } from './storage.js';

/** One entry for each match and not a list of them: two tabs would write over the list of the other. match: { to: account or null for a
 *  guest, r: the report, hold: the match it was left in, open: what it takes to go on with it }, balance: the report itself */
const MATCH = 'impact-match-',
  BALANCE = 'impact-balance-',
  COPY = 'impact-progress'; // { id, t: totals the account had last, worn: how many changes of the card wait }
/** ms: calm in the menu before anything is sent; until it is tried again; between two looks at the account */
const SETTLE = 1500,
  AGAIN = 60000,
  LOOK = 60000,
  /** so long somebody may come back into a match they have left, and no longer than a match takes */
  HOLD = 10 * 60000;
/** So many wait at most, or the storage is full some day (about half a kilobyte each). The way to the last level takes a fraction of it */
const MOST = { [MATCH]: 1000, [BALANCE]: 50 };
/** the last matches that are kept one by one */
const LAST = 50;
/** what the database answers to something it will never want, see private.refuse() in supabase/migrations; 400 is one that cannot even be read.
 *  Everything else may be better later */
const REFUSED = [400, 422];

const empty = () => ({ xp: 0, prestige: 0, weapons: {}, modes: {}, medals: {}, best: 0, matches: [], looks: {} }),
  MODE = { matches: 0, wins: 0, k: 0, d: 0, a: 0, secs: 0, pts: 0, shots: 0, hits: 0 };

/** adds a match to totals, by the rules of report_match() in supabase/migrations */
export function count(t, r) {
  const { weapons = {}, medals = {}, ...line } = r,
    m = (t.modes[r.mode] ||= { ...MODE });
  t.xp += xpOf({ ...r, win: r.won });
  t.best = Math.max(t.best, r.pts);
  m.matches++;
  if (r.done && r.won) m.wins++;
  for (const k of ['k', 'd', 'a', 'secs', 'pts', 'shots', 'hits']) m[k] += r[k] || 0;
  for (const [id, [k, heads]] of Object.entries(weapons)) {
    const w = (t.weapons[id] ||= [0, 0]);
    w[0] += k;
    w[1] += heads;
  }
  for (const [id, n] of Object.entries(medals)) t.medals[id] = (t.medals[id] || 0) + n;
  t.matches = [line, ...t.matches].sort((a, b) => b.at - a.at).slice(0, LAST);
  return t;
}

export class Progress {
  /** quiet: () => nothing runs that could be disturbed; changed: something to show is different */
  constructor({ account, quiet, changed }) {
    Object.assign(this, { account, quiet, changed });
    this.sum = null; // the totals, until something changes
    this.looked = -Infinity;
    // another tab has finished a match, or signed in or out
    addEventListener('storage', e => (!e.key || /^impact-(match-|progress|account)/.test(e.key)) && this.moved());
  }

  // ---------- what there is
  /** the account that everything belongs to, or null for a guest */
  get id() {
    return this.account.link?.id ?? null;
  }
  get copy() {
    const c = kept.read(COPY);
    return c?.t && c.id === this.id ? c : null;
  }
  /** what the account has and what still waits for it; for a guest what waits. Never changed once given out */
  get totals() {
    const { id } = this;
    if (this.sum?.id === id) return this.sum.t;
    const t = Object.assign(empty(), structuredClone(this.copy?.t)),
      there = new Set(t.matches.map(r => r.id)); // sent, and the tab was closed before the entry was gone
    for (const { r } of this.waiting(id)) if (!there.has(r.id)) count(t, r);
    this.sum = { id, t };
    return t;
  }
  get level() {
    return levelOf(this.totals.xp);
  }
  get prestige() {
    return this.totals.prestige;
  }
  get looks() {
    return this.totals.looks || {};
  }
  /** the account has been asked at least once on this computer, so the totals are all there is */
  get known() {
    return !this.id || !!this.copy;
  }
  get canPrestige() {
    return !!this.copy && this.level.level === TOP_LEVEL;
  }
  /** the entries that belong to this account and those of a guest, the oldest first */
  waiting(id) {
    return kept
      .keys(MATCH)
      .map(key => ({ ...kept.read(key), key }))
      .filter(e => e.r?.id && Number.isFinite(e.r.pts) && (e.to === null || e.to === id))
      .sort((a, b) => a.r.at - b.r.at);
  }
  /** something here is different */
  moved() {
    this.sum = null;
    this.stale = true;
    if (!this.quiet()) return; // nobody sees it, and there is no time to spare in a match
    this.stale = false;
    this.changed();
  }

  // ---------- what comes in
  /** a finished match. Returns the totals without and with it, for the end of the match */
  add(r) {
    kept.write(MATCH + r.id, null); // left in the middle and gone on with
    this.sum = null;
    const before = this.totals,
      after = count(structuredClone(before), r);
    this.put(MATCH, r.id, { to: this.id, r });
    this.moved();
    return { before, after, r };
  }
  /** a match that was left. It counts, but waits a while before it is sent: the way may lead back into it */
  leave(r, match, open) {
    this.put(MATCH, r.id, { to: this.id, r, ...(match && { hold: match, open }) });
    this.moved();
  }
  /** back in `match`: what it takes to go on with the report, which is none any more until it comes again. In any other match it is done */
  back(id, match) {
    const e = kept.read(MATCH + id);
    if (!e?.hold) return null;
    const same = e.hold === match;
    kept.write(MATCH + id, same ? null : { to: e.to, r: e.r });
    this.moved();
    return same ? e.open : null;
  }
  /** the host, about a whole match and nobody in it. Goes to the database without the account */
  balance(b) {
    if (this.account.on) this.put(BALANCE, b.id, b);
  }
  put(kind, id, entry) {
    const all = kept.keys(kind),
      age = key => kept.read(key)?.r?.at ?? 0;
    if (all.length >= MOST[kind]) kept.write(all.map(key => [key, age(key)]).reduce((a, b) => (b[1] < a[1] ? b : a))[0], null);
    kept.write(kind + id, entry);
  }

  // ---------- the account
  /** the menu is there, or something about the account is different */
  follow() {
    const { id } = this;
    if (this.was !== id) {
      this.was = id;
      this.looked = -Infinity;
      if (kept.read(COPY) && !this.copy) kept.write(COPY, null); // signed out
      this.sum = null;
    }
    if (this.stale) this.moved();
    this.soon(SETTLE);
  }
  /** the account is deleted, and with it goes what still waited for it */
  purge(id) {
    for (const key of kept.keys(MATCH)) if (kept.read(key)?.to === id) kept.write(key, null);
  }
  soon(ms) {
    if (!this.account.on) return;
    clearTimeout(this.later);
    this.later = setTimeout(() => this.sync(), ms);
  }
  /** Sends what waits, then looks what the account has. all: also what somebody could still go back to. Only one runs at a time */
  async sync(all = false) {
    while (this.busy) {
      await this.busy;
      if (!all) return;
    }
    if (!this.account.on || !this.quiet()) return;
    this.busy = this.run(all).catch(x => this.fail(x));
    await this.busy;
    this.busy = null;
  }
  fail(x) {
    if (x.message === 'out') return this.account.forget();
    if (DEV) console.log('progress', x.message);
    this.soon(AGAIN);
  }
  async run(all) {
    for (const key of kept.keys(BALANCE)) {
      if (!this.quiet()) return;
      await this.deliver(key, 'report_balance', { p_match: kept.read(key) }, true);
    }
    const { id } = this,
      here = () => this.quiet() && this.id === id;
    if (!id) return;
    let rest = Infinity;
    // whoever signs in first on this computer gets the matches of the guest, all of them at once
    const L = this.waiting(id);
    for (const { key, ...e } of L) if (e.to === null) kept.write(key, { ...e, to: id });
    for (const { key, r, hold } of L) {
      const left = hold ? r.at + HOLD - Date.now() : 0;
      if (left > 0 && left <= HOLD && !all) rest = Math.min(rest, left);
      else if (here()) await this.deliver(key, 'report_match', { p_report: r });
      else return;
    }
    const { worn, t } = this.copy || {};
    if (worn && here()) {
      await this.ask('save_looks', { p_looks: t.looks });
      const now = this.copy;
      if (now) kept.write(COPY, { ...now, worn: now.worn - worn });
    }
    if (performance.now() - this.looked > LOOK && here()) {
      this.got(id, await this.ask('progress', {}), true);
      this.looked = performance.now();
    }
    if (rest < Infinity) this.soon(rest);
  }
  /** open: for everybody, without saying who asks */
  ask(fn, body, open) {
    return this.account.ask('rpc/' + fn, body, open);
  }
  /** sends an entry and takes it out. One that the database does not want would stand in the way for ever */
  async deliver(key, fn, body, open) {
    const { id } = this;
    try {
      const t = await this.ask(fn, body, open);
      if (t) this.got(id, t);
    } catch (x) {
      if (!REFUSED.includes(x.status)) throw x;
      if (DEV) console.log('refused', fn, x.message);
    }
    kept.write(key, null);
    this.moved();
  }
  /** totals from the account. asked: they were asked for just now. The answer to a report may have been overtaken by that to a later one of
   *  another tab, and matches never become fewer */
  got(id, t, asked) {
    if (!t?.modes || this.id !== id) return;
    const { copy } = this,
      n = x => Object.values(x.modes).reduce((sum, m) => sum + m.matches, 0);
    if (copy && !asked && n(t) < n(copy.t)) return;
    kept.write(COPY, { id, t: { ...empty(), ...t, ...(copy?.worn && { looks: copy.t.looks }) }, worn: copy?.worn || 0 });
    this.moved();
  }

  // ---------- prestige and card
  /** starts over at level 1 with one prestige more. Everything that waits has to be there first, or it would count for the way after it.
   *  Returns whether it worked */
  async rise() {
    if (!this.canPrestige) return false;
    await this.sync(true);
    const { id, prestige } = this;
    if (!this.canPrestige || this.waiting(id).length) return false;
    const go = async fn => this.got(id, await this.ask(fn, {}), true);
    try {
      await go('prestige');
    } catch {
      // the answer may have been lost on the way back, after it was done
      await go('progress').catch(() => {});
    }
    return this.prestige > prestige;
  }
  /** looks: { banner, emblem, title }, or some of them */
  wear(looks) {
    const { copy } = this;
    if (!copy) return;
    kept.write(COPY, { ...copy, t: { ...copy.t, looks: { ...copy.t.looks, ...looks } }, worn: (copy.worn || 0) + 1 });
    this.moved();
    this.soon(SETTLE);
  }
}
