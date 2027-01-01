// The page for the rules of one's own: a row for every setting in CUSTOM, all of them on one screen, presets above and behind a button what nobody
// may have. It opens from the lobby. Every click counts at once for the whole room; whoever is not the host only reads.
import { esc } from '../util.js';
import { BANNABLE, BLOCKS, CUSTOM, PRESETS, cleanRules, sameRules, unused } from '../game/custom.js';
import { $, fill, seg } from './dom.js';
import { arrive } from './motion.js';
import { icon } from './icons.js';
import { picture } from './loadout.js';

/** the two columns, by the headings of their blocks */
const SIDES = [
  ['Loadout', 'Bots'],
  ['Players', 'Match']
];

export class CustomPage {
  constructor({ set, save, sound, game, hud, title }) {
    Object.assign(this, { set, save, sound, game, hud, title });
    this.bans = false; // the page with what is banned is open
    $('cuP').onclick = $('cuL').onclick = e => {
      const { k, v, std, bans } = e.target.closest('button')?.dataset || {};
      if (bans) {
        this.open(true);
        return arrive($('cuB'));
      }
      if (!game.isHost) return;
      if (std) this.change({ [std]: undefined });
      if (k === 'preset') this.put(PRESETS[v][1]);
      else if (k) this.change({ [k]: CUSTOM.find(c => c.key === k).list.find(([x]) => String(x) === v)[0] });
    };
    $('cuB').onclick = e => {
      const { ban } = e.target.closest('button')?.dataset || {},
        L = game.cfg.rules.ban || [];
      if (ban && game.isHost) this.change({ ban: L.includes(ban) ? L.filter(id => id !== ban) : [...L, ban] });
    };
    $('cuR').onclick = () => (this.bans ? this.change({ ban: [] }) : this.put({}));
  }
  change(some) {
    this.put({ ...this.game.cfg.rules, ...some });
  }
  /** these rules from now on, and the ones that come back with the next room */
  put(rules) {
    this.set.custom = cleanRules(rules);
    this.save();
    this.game.setRules({ rules: this.set.custom });
    this.draw();
  }
  enter() {
    this.open(false);
    $('cuL').scrollTop = 0;
  }
  open(bans) {
    this.bans = bans;
    this.title.set(bans ? 'BANNED' : 'CUSTOM');
    this.draw();
    if (bans) $('cuB').scrollTop = 0;
  }
  /** from what is banned back to the rows; returns whether there was a way back */
  up() {
    if (!this.bans || $('custom').hidden) return false;
    this.open(false);
    $('cuL').querySelector('[data-bans]')?.focus({ preventScroll: true });
    arrive([$('cuP'), $('cuL')], { back: true });
    return true;
  }

  // ---------- looks
  draw() {
    const { game, bans } = this,
      { rules } = game.cfg,
      host = game.isHost;
    $('cuP').hidden = $('cuL').hidden = bans;
    $('cuB').hidden = !bans;
    $('cuR').hidden = !host;
    $('cuR').disabled = bans ? !rules.ban : !Object.keys(rules).length;
    $('cuR').textContent = bans ? 'Allow everything' : 'Reset to Standard';
    $('cuH').textContent = host ? '' : 'The host chooses the rules.';
    if (bans) return fill($('cuB'), this.cards(rules.ban || [], host));
    const on = PRESETS.findIndex(([, r]) => sameRules(r, rules)),
      names = PRESETS.map(([name], i) => [i, name]);
    fill($('cuP'), host || on >= 0 ? `<h2>Presets</h2>${seg('preset', on, names, host)}` : '');
    fill($('cuL'), SIDES.map(L => `<div>${L.map(b => this.block(b, rules, host)).join('')}</div>`).join(''));
  }
  block(name, rules, host) {
    const rows = CUSTOM.filter(c => c.block === name).map(c => this.row(c, rules, host));
    if (name === BLOCKS[0]) rows.push(this.banRow(rules.ban || [], host));
    return `<h2>${name}</h2>${rows.join('')}`;
  }
  row(c, rules, host) {
    const { mode, cfg } = this.game,
      { key, std, list, real } = c,
      own = rules[key] !== undefined,
      // with a mode by chance nobody knows yet what it leaves out, and what its numbers are
      why = cfg.anyMode ? '' : unused(c, cfg.mode),
      texts = list.map(([v, text]) => [v, real && !cfg.anyMode && !why ? real(v, mode.plain) : text]);
    return this.strip(c.name, own && host && key, own, why, why ? `<em>${esc(why)}</em>` : seg(key, own ? rules[key] : std, texts, host));
  }
  /** back: the setting that a click on the name puts back */
  strip(name, back, own, why, what) {
    const label = back ? `<button data-std="${back}" title="Back to Standard">${esc(name)}${icon('again')}</button>` : `<span>${esc(name)}</span>`;
    return `<div class="set${own ? ' own' : ''}${why ? ' out' : ''}">${label}${what}</div>`;
  }
  banRow(ban, host) {
    const none = !this.game.cfg.anyMode && this.game.gunGame ? 'Not in Gun Game' : '',
      text = ban.length ? `${ban.length} ${ban.length > 1 ? 'things' : 'thing'}` : 'Nothing';
    const open = `<div class="seg"><button data-bans="1"${ban.length ? ' class="on"' : ''}>${text}${icon('arrow')}</button></div>`;
    return this.strip('Banned', !!ban.length && host && 'ban', ban.length > 0, none, none ? `<em>${none}</em>` : open);
  }
  cards(ban, host) {
    return BANNABLE.map(
      ([name, info, ids]) =>
        `<div><h2>${name}</h2><div>${ids
          .map(id => {
            const out = ban.includes(id);
            return `<button data-ban="${id}" class="bn${out ? ' out' : ''}" aria-pressed="${out}"${host ? '' : ' aria-disabled="true"'}>${picture(id, this.hud.icons)}<b>${esc(info[id].name)}</b>${out ? '<i>Banned</i>' : ''}</button>`;
          })
          .join('')}</div></div>`
    ).join('');
  }
}
