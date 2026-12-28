// The account: signing in with Google, and settings that follow the player. The only module that talks to Supabase. Playing never needs
// it, nothing waits for it, and nothing is sent while a match runs.
import { GoTrueClient, isAuthRetryableFetchError } from '@supabase/auth-js';
import { ofPlayer } from './settings.js';
import { cleanName } from './game/player.js';
import { kept, tab } from './storage.js';

/** Public by design: what somebody may do with it is decided by the database, see supabase/migrations */
const KEY = 'sb_publishable_Wf8hsxIzrmhQZN1GzEU-RQ_oj0Nlh03',
  LIVE = 'https://ovfshohdtigctkalrxnd.supabase.co';
/** Only the website has accounts. The file on a disk has no address Google could come back to, and the tests name a server of their own */
const SERVER = DEV ? new URLSearchParams(location.search).get('account') || '' : SITE && location.href.startsWith(SITE) ? LIVE : '';
const LINK = 'impact-account', // { id, at: last change here, sent: the change the account has; null: not compared yet }
  SESSION = 'impact-auth',
  INVITE = 'impact-invite'; // the room code that stood in the address before leaving for Google
/** ms: an answer that takes longer is none; a change waits for the next one; until it is tried again; between two looks at the account */
const PATIENCE = 8000,
  SETTLE = 1500,
  AGAIN = 60000,
  LOOK = 60000;
/** what Google and Supabase put into the address */
const ANSWER = ['code', 'state', 'error', 'error_code', 'error_description'];

const get = (url, o = {}) => fetch(url, { ...o, signal: AbortSignal.timeout(PATIENCE) });

export class Account {
  /**
   * set: the settings; quiet: () => nothing runs that could be disturbed; free: () => the settings may change under the player's hands;
   * take: settings from the account, to be put to use; changed: something to show is different
   * calm: the menu is there, a good moment for whoever else has something to send; parting: that has to go now, before signing out;
   * erased: the account with this id is no more
   */
  constructor({ set, quiet, free, take, changed, calm = () => {}, parting = () => {}, erased = () => {} }) {
    Object.assign(this, { set, quiet, free, take, changed, calm, parting, erased });
    this.on = !!SERVER;
    this.state = 'saved'; // or 'saving', 'away' while the account cannot be reached
    this.trouble = ''; // why signing in or deleting did not work
    this.looked = -Infinity;
    if (!this.on) return;
    this.was = this.mine();
    this.auth = new GoTrueClient({
      url: SERVER + '/auth/v1',
      headers: { apikey: KEY },
      flowType: 'pkce',
      storageKey: SESSION,
      storage: { getItem: k => kept.read(k), setItem: (k, v) => kept.write(k, v), removeItem: k => kept.write(k, null) },
      detectSessionInUrl: false, // returned() does that, before the room looks at the address
      autoRefreshToken: false, // a clock of its own would go on during a match; asking for the session refreshes it
      fetch: get
    });
    addEventListener('visibilitychange', () => document.hidden || this.sync());
  }
  /** in the storage and not in here, because another tab may sign in or out */
  get link() {
    return this.on ? kept.read(LINK) : null;
  }
  get signedIn() {
    return !!this.link;
  }
  mine() {
    return JSON.stringify(ofPlayer(this.set));
  }
  show(state) {
    this.state = state;
    this.changed();
  }

  // ---------- in and out
  /** leaves the page for Google, so only outside a room */
  async signIn() {
    this.trouble = '';
    const q = new URLSearchParams(DEV ? location.search : ''),
      { data, error } = await this.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin + location.pathname + (q.size ? '?' + q : ''), skipBrowserRedirect: true }
      });
    if (error) return this.fail('That did not work. Please try again.');
    tab.write(INVITE, location.hash.slice(1) || null);
    location.assign(data.url);
  }
  /** Reads the answer of Google out of the address and puts back the invitation that stood there. Has to run before anything else looks at
   *  the address */
  returned() {
    if (!this.on) return;
    const q = new URLSearchParams(location.search),
      h = new URLSearchParams(location.hash.slice(1)),
      code = q.get('code'),
      error = q.get('error') || h.get('error');
    if (!code && !error) return;
    for (const k of ANSWER) q.delete(k);
    const invite = tab.read(INVITE);
    tab.write(INVITE, null);
    history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '') + (invite ? '#' + invite : ''));
    this.answer = { code, error };
  }
  /** once the menu stands: finishes signing in, or looks what has changed on another computer. Nobody waits for it */
  async start() {
    if (!this.on) return;
    const { code, error } = this.answer || {};
    this.answer = null;
    if (error) return this.fail(error === 'access_denied' ? 'Signing in was cancelled.' : 'Signing in did not work. Please try again.');
    if (code) {
      this.show('saving');
      const { data, error: x } = await this.auth.exchangeCodeForSession(code).catch(error => ({ error }));
      if (x || !data?.user) {
        this.show('saved');
        return this.fail('Signing in did not work. Please try again.');
      }
      // whoever was signed in before does not matter any more, the settings here are those of a guest for this account
      if (this.link?.id !== data.user.id) this.keep({ id: data.user.id, at: 0, sent: null });
    }
    await this.sync();
  }
  fail(text) {
    this.trouble = text;
    this.changed();
  }
  /** The settings stay on the computer, the account keeps its own */
  async signOut() {
    if (this.link?.at > this.link?.sent) await this.sync();
    await this.parting();
    await this.auth.signOut({ scope: 'local' }).catch(() => {});
    this.forget();
  }
  forget() {
    clearTimeout(this.later);
    kept.write(SESSION, null); // signOut() leaves it there when nobody answers
    kept.write(LINK, null);
    this.show('saved');
  }
  /** for good, with everything that is stored. Returns whether it worked */
  async erase() {
    this.trouble = '';
    const { id } = this.link;
    try {
      await this.ask('rpc/delete_account', {});
    } catch {
      this.fail('Your account was not deleted, because it cannot be reached. Please try again.');
      return false;
    }
    this.erased(id);
    this.forget();
    return true;
  }

  // ---------- keeping both sides the same
  keep(link) {
    kept.write(LINK, link);
  }
  /** after every change of a setting; what belongs to this computer alone does not count */
  touched() {
    if (!this.on) return;
    const now = this.mine(),
      { link } = this;
    if (now === this.was) return;
    this.was = now;
    if (!link || link.sent === null) return; // the first look decides, and there the account wins
    this.keep({ ...link, at: Math.max(Date.now(), link.sent + 1) });
    this.show('saving');
    this.soon(SETTLE);
  }
  soon(ms) {
    clearTimeout(this.later);
    this.later = setTimeout(() => this.sync(), ms);
  }
  /**
   * Sends what has changed here and takes what has changed elsewhere; the later change wins, and the database decides which one that is.
   * At the first sign-in on a computer the account wins, or a browser with nothing but defaults would overwrite it.
   */
  async sync() {
    const link = this.link;
    if (!this.quiet()) return;
    this.calm();
    if (!link) return;
    const first = link.sent === null,
      mine = link.at > link.sent && !first;
    if (this.busy) return void (this.more = true);
    if (!mine && !first && performance.now() - this.looked < LOOK) return;
    this.busy = true;
    try {
      let row = mine ? await this.save(link.at) : (await this.ask('profiles?select=name,color,settings,changed'))[0];
      row ??= await this.save(Date.now());
      this.looked = performance.now();
      this.settle(link, row, first || (mine ? row.changed > link.at : row.changed > link.sent));
      if (this.signedIn) this.show(this.link.at > this.link.sent || this.link.sent === null ? 'saving' : 'saved');
    } catch (x) {
      if (x.message === 'out') this.forget();
      else {
        if (DEV) console.log('account', x.message);
        this.show('away');
        this.soon(AGAIN);
      }
    }
    this.busy = false;
    if (this.more) {
      this.more = false;
      this.soon(SETTLE);
    }
  }
  /** row: what the account has now; theirs: it is not what we have here */
  settle(link, row, theirs) {
    const now = this.link;
    if (now?.id !== link.id) return; // signed out meanwhile
    if (now.at !== link.at) return void this.keep({ ...now, sent: theirs ? now.sent : row.changed }); // changed again meanwhile, that goes next
    if (theirs) {
      if (!this.free()) return void (this.looked = -Infinity); // the front page looks again
      this.take({ ...row.settings, name: row.name, color: row.color });
      this.was = this.mine();
    }
    this.keep({ id: link.id, at: row.changed, sent: row.changed });
  }
  save(at) {
    const { name, color, ...settings } = ofPlayer(this.set);
    return this.ask('rpc/save_profile', { p_name: cleanName(name), p_color: color, p_settings: settings, p_changed: at });
  }
  /** a question to the database, with a body a call. open: one that everybody may ask, so it does not say who it is. Throws 'out' if this
   *  account is signed in no longer, and with a `status` what the database does not like */
  async ask(path, body, open) {
    const headers = { apikey: KEY, 'content-type': 'application/json' };
    if (!open) {
      const { data, error } = await this.auth.getSession();
      if (!data.session) throw new Error(error && isAuthRetryableFetchError(error) ? 'no answer' : 'out');
      headers.authorization = `Bearer ${data.session.access_token}`;
    }
    const r = await get(`${SERVER}/rest/v1/${path}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error(`answer ${r.status}`), { status: r.status });
    return r.status === 204 ? null : r.json();
  }
}
