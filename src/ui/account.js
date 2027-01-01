// The page of the account, the one place for everything about oneself: level and what comes next, statistics, the last matches, medals and
// the player card, and with it signing in and out, saving and deleting. A guest has the level, the rest shows what an account is for.
import { MODES } from '../game/player.js';
import { MEDALS } from '../game/medals.js';
import { LOOKS, cardOf, cleanLooks, earned, howTo, progressOf } from '../game/cards.js';
import { TOP_LEVEL, levelOf } from '../game/levels.js';
import { mapOf } from '../maps/index.js';
import { STREAKS, THROWS, WEAPONS } from '../weapons/data.js';
import { esc } from '../util.js';
import { $, fill, seg } from './dom.js';
import { arrive } from './motion.js';
import { picture as medal } from './emblems.js';
import { icon } from './icons.js';
import { picture } from './loadout.js';
import { banner, cardHtml, emblem, stripHtml } from './ranks.js';
import { Road } from './road.js';

const SAVED = { saved: 'Saved', saving: 'Saving', away: 'Cannot be reached. It is tried again by itself.' };
const GUEST = 'Your level, name, colour, loadouts, keys and habits follow you to every computer. Playing never needs an account.';
/** nobody counts anything: the page shows a beginning */
const NOTHING = { totals: {}, level: levelOf(0), prestige: 0, looks: {} };
/** ms of a frame for drawing banners */
const STEP = 8;

/** the tabs: [id, name, what a guest reads there instead] */
const TABS = [
  ['overview', 'Overview'],
  ['stats', 'Statistics', 'Your statistics are kept in your account.'],
  ['matches', 'Matches', 'Your last 50 matches are kept in your account.'],
  ['medals', 'Medals', 'Your medals are kept in your account.'],
  ['card', 'Card', 'Your player card is kept in your account.']
];

/** what is chosen on the page of the card */
const PLACES = [
  ['banner', 'Banner'],
  ['emblem', 'Emblem'],
  ['title', 'Title']
];
/** everything one can kill with that has a name of its own */
const ARMS = { ...WEAPONS, ...THROWS, ...STREAKS };
const whole = n => Math.round(n || 0).toLocaleString('en-GB'),
  share = (n, of) => (of ? Math.min(100, Math.round((n / of) * 100)) + ' %' : '-'),
  ratio = (k, d) => ((k || 0) / Math.max(1, d || 0)).toFixed(2),
  /** 7 min, 12 h 30 min */
  span = secs => {
    const min = Math.round((secs || 0) / 60),
      h = Math.floor(min / 60);
    return h ? `${whole(h)} h ${min % 60} min` : `${min} min`;
  },
  /** when it was, and from a week on the day */
  ago = at => {
    const min = Math.max(0, Math.floor((Date.now() - at) / 60000)),
      days = Math.floor(min / 1440);
    if (min < 1) return 'Now';
    if (min < 60) return `${min} min ago`;
    if (min < 1440) return `${Math.floor(min / 60)} h ago`;
    return days < 7 ? `${days} ${days > 1 ? 'days' : 'day'} ago` : new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
const resultOf = r => (!r.done ? 'Left' : r.won === null ? 'Draw' : r.won ? 'Win' : 'Loss');
/** heads: headings; rows: [cells, how much of the strip is filled] */
const table = (heads, rows) =>
  `<table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows
    .map(
      ([cells, part]) => `<tr${part === undefined ? '' : ` style="--p:${Math.round(part * 100)}%"`}>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`
    )
    .join('')}</tbody></table>`;

export class AccountPage {
  constructor(menu) {
    this.menu = menu;
    this.tab = TABS[0][0];
    this.note = '';
    [[this.place]] = PLACES;
    this.road = new Road(menu);
    const { account, sound } = menu,
      press = (id, then) => ($(id).onclick = then);
    // without accounts there is only the level, so there is nothing to go through
    $('acTabs').hidden = !account.on;
    if (!account.on) menu.headline('account', 'LEVEL');
    $('acTabs').innerHTML = TABS.map(([id, name]) => `<button data-tab="${id}">${name}</button>`).join('');
    $('acTabs').onclick = e => {
      const { tab } = e.target.dataset;
      if (tab) this.open(tab);
    };
    $('acL').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      const { v, wear } = b.dataset;
      if ('in' in b.dataset) account.signIn();
      else if ('rise' in b.dataset) this.ask();
      else if (wear) this.wear(wear);
      else if (v) {
        this.place = v;
        this.draw();
        $('acL').querySelector(`[data-v="${v}"]`).focus({ preventScroll: true });
      }
    };
    $('name').oninput = e => {
      const { set } = menu;
      set.name = e.target.value;
      set.named = true;
      menu.save();
      this.strip();
    };
    press('acIn', () => account.signIn());
    press('acOut', async () => {
      $('acOut').disabled = true; // what is not saved yet goes first
      await account.signOut();
      $('acOut').disabled = false;
    });
    press('acDel', () => $('eraseDialog').showModal());
    press('eraseNo', () => $('eraseDialog').close());
    press('eraseYes', async () => {
      $('eraseYes').disabled = true;
      if (await account.erase()) sound.ui('equip');
      $('eraseYes').disabled = false;
      $('eraseDialog').close();
    });
    press('riseNo', () => $('riseDialog').close());
    press('riseYes', () => this.rise());
    this.draw();
  }
  /** what has been reached */
  get got() {
    return this.menu.progress || NOTHING;
  }
  enter() {
    this.open(this.tab);
  }
  leave() {
    this.note = '';
    for (const id of ['eraseDialog', 'riseDialog']) if ($(id).open) $(id).close();
  }
  /** somebody without a name was invited: note says so, and Enter goes on with `then` */
  askName(note, then) {
    const name = $('name');
    this.note = note;
    this.open(TABS[0][0]);
    name.focus();
    name.select();
    name.onkeydown = e => e.key === 'Enter' && this.note && then();
  }
  open(tab) {
    const at = id => TABS.findIndex(([t]) => t === id),
      by = at(tab) - at(this.tab);
    this.tab = tab;
    this.draw();
    $('acL').scrollTop = 0;
    if (tab === TABS[0][0]) this.road.center();
    if (by) arrive([$('acName'), $('acL'), $('way')], { back: by < 0 });
  }
  /** the same keys as on the loadout page */
  key(e) {
    if (this.tab === TABS[0][0] && /^Arrow(Left|Right)$/.test(e.code) && e.target !== $('name')) return this.road.go(e.code === 'ArrowLeft' ? -1 : 1);
    const by = { KeyQ: -1, KeyE: 1 }[e.code];
    if (!by || $('acTabs').hidden || document.querySelector('dialog[open]')) return;
    this.menu.sound.ui('move');
    this.open(TABS[(TABS.findIndex(([id]) => id === this.tab) + by + TABS.length) % TABS.length][0]);
  }

  // ---------- prestige
  /** says what it means; only the second click does it */
  ask() {
    const { prestige } = this.got;
    $('riseTitle').textContent = `Begin prestige ${prestige + 1}?`;
    $('riseT').textContent = '';
    $('riseDialog').showModal();
  }
  async rise() {
    const { menu, got } = this,
      before = got.totals;
    $('riseYes').disabled = true;
    const done = await got.rise();
    $('riseYes').disabled = false;
    if (!done) return ($('riseT').textContent = 'Nothing has changed, because your account cannot be reached. Please try again.');
    $('riseDialog').close();
    this.draw();
    menu.risen?.(before, got.totals);
  }

  // ---------- looks
  /** the way to this page, top right on the front page */
  strip() {
    const { account, set } = this.menu,
      { level, prestige, known } = this.got;
    fill(
      $('bAcc'),
      stripHtml(cardOf(this.worn, level.level, prestige), {
        name: account.signedIn || set.named || !account.on ? set.name : 'Guest',
        guest: account.on && !account.signedIn,
        color: set.color,
        part: level.level === TOP_LEVEL ? 1 : level.into / level.need,
        known: known !== false
      })
    );
  }
  /** something of the account or of the progress is different. The strip is on the front page, the rest only shows while the page is open */
  draw() {
    const { account, screen } = this.menu,
      here = account.signedIn;
    this.strip();
    if (screen !== 'account') return;
    const first = this.tab === TABS[0][0],
      [, , locked] = TABS.find(([id]) => id === this.tab);
    for (const b of $('acTabs').children) {
      b.classList.toggle('on', b.dataset.tab === this.tab);
      b.setAttribute('aria-pressed', b.dataset.tab === this.tab);
    }
    fill(
      $('acL'),
      locked && !here
        ? `<div class="need"><p class="lk">${icon('lock')}${locked}</p><button class="btn pri" data-in>Sign in with Google</button></div>`
        : this[this.tab]()
    );
    // medals and emblems are drawn on a canvas, so they come after the text
    for (const el of $('acL').querySelectorAll('[data-medal]:empty')) el.append(medal(el.dataset.medal));
    for (const el of $('acL').querySelectorAll('[data-rank]:empty')) el.append(emblem(+el.dataset.rank || el.dataset.rank, 192)); // a prestige or an id
    $('way').hidden = $('acName').hidden = !first;
    $('account').classList.toggle('wide', first);
    if (first) this.road.draw(this.got.level, this.menu.set.color);
    this.paint();
    if (document.activeElement !== $('name')) $('name').value = this.menu.set.name;
    $('acT').textContent = account.trouble || this.note;
    $('acT').classList.toggle('say', !account.trouble);
    $('acIn').hidden = !first || here || !account.on;
    $('acOut').hidden = $('acDel').hidden = !first || !here;
  }
  /** The pictures of the banners, a few in every frame: all of them at once hold the page up for seconds. What was drawn before is there
   *  at once */
  paint() {
    cancelAnimationFrame(this.next);
    if (this.menu.screen !== 'account') return;
    const from = performance.now();
    for (const img of $('account').querySelectorAll('[data-banner]:not([src])')) {
      if (performance.now() - from > STEP) return void (this.next = requestAnimationFrame(() => this.paint()));
      img.src = banner(img.dataset.banner, img.dataset.color);
    }
  }
  overview() {
    const {
        menu: { account },
        got: { level, prestige }
      } = this,
      here = account.signedIn,
      top = level.level === TOP_LEVEL;
    return (
      `<div id="acLv">${prestige ? `<i data-rank="${prestige}"></i>` : ''}` +
      `<b>Level ${level.level}</b>${prestige ? `<em>Prestige ${prestige}</em>` : ''}` +
      `<u><s style="width:${top ? 100 : (level.into / level.need) * 100}%"></s></u><small>${top ? 'The highest level' : `${whole(level.into)} of ${whole(level.need)} XP`}</small></div>` +
      (top ? this.top(here) : '') +
      (!here && account.on ? `<p>${GUEST}</p>` : '') +
      (account.on
        ? `<p>${here ? SAVED[account.state] + ' &nbsp; ' : ''}<a href="${SITE}privacy.html" target="_blank" rel="noopener">What is stored, and where</a></p>`
        : '')
    );
  }
  /** at the highest level: the way to start over */
  top(here) {
    if (!this.menu.account.on) return '<p>Everything is open.</p>';
    return `<h2>Prestige</h2><div class="need"><p${here ? '' : ' class="lk"'}>${
      here
        ? 'Everything is open. You can start over at level 1, one prestige higher.'
        : icon('lock') + 'Everything is open. With an account you can start over, one prestige higher.'
    }</p>${here ? '<button class="btn pri" data-rise>Prestige</button>' : ''}</div>`;
  }
  /** the line of an empty page. Before the first answer nobody knows whether it is empty */
  nothing(text) {
    return `<p>${this.got.known === false ? 'Your account has not answered yet. It is tried again by itself.' : text}</p>`;
  }
  stats() {
    const { totals: t } = this.got,
      modes = Object.entries(t.modes || {}).filter(([id, m]) => MODES[id] && m.matches),
      sum = k => modes.reduce((n, [, m]) => n + (m[k] || 0), 0),
      arms = Object.entries(t.weapons || {})
        .filter(([id, [k]]) => ARMS[id] && k)
        .sort(([, a], [, b]) => b[0] - a[0]),
      best = arms.find(([id]) => WEAPONS[id])?.[0],
      fact = ([name, value, more = '']) => `<div><small>${name}</small><b class="n">${value}</b>${more}</div>`,
      { icons } = this.menu.hud;
    if (!modes.length) return this.nothing('Your first match begins this page.');
    return (
      `<div id="acF">${[
        ['Matches', whole(sum('matches'))],
        ['Wins', `${whole(sum('wins'))}<i>${share(sum('wins'), sum('matches'))}</i>`],
        ['K/D', ratio(sum('k'), sum('d'))],
        ['Accuracy', share(sum('hits'), sum('shots'))],
        ['Time played', span(sum('secs'))],
        ['Best match', `${whole(t.best)}<i>points</i>`],
        ['Favourite weapon', best ? esc(WEAPONS[best].name) : 'None', best ? picture(best, icons) : '']
      ]
        .map(fact)
        .join('')}</div>` +
      (arms.length
        ? '<h2>By weapon</h2>' +
          table(
            ['Weapon', 'Kills', 'Headshots', ''],
            arms.map(([id, [k, heads = 0]]) => [
              [`<div><i>${picture(id, icons)}</i><span>${esc(ARMS[id].name)}</span></div>`, `<b>${whole(k)}</b>`, whole(heads), share(heads, k)],
              k / arms[0][1][0]
            ])
          )
        : '') +
      '<h2>By mode</h2>' +
      table(
        ['Mode', 'Matches', 'Wins', 'K/D', 'Time'],
        modes
          .sort(([, a], [, b]) => b.matches - a.matches)
          .map(([id, m]) => [
            [MODES[id].name, `<b>${whole(m.matches)}</b>`, share(m.wins || 0, m.matches), ratio(m.k, m.d), span(m.secs)],
            m.matches / Math.max(...modes.map(([, o]) => o.matches))
          ])
      )
    );
  }
  matches() {
    const L = this.got.totals.matches || [];
    if (!L.length) return this.nothing('Your last 50 matches will be here.');
    return table(
      ['Match', 'Result', 'Points', 'K', 'D', 'A', 'When'],
      L.map(r => [
        [
          `<div><span>${MODES[r.mode]?.name || ''}</span><small>${esc(mapOf(r.map)?.name || '')}</small></div>`,
          r.won ? `<b>${resultOf(r)}</b>` : resultOf(r),
          `<b>${whole(r.pts)}</b>`,
          r.k,
          r.d,
          r.a,
          ago(r.at)
        ]
      ])
    );
  }
  medals() {
    const own = this.got.totals.medals || {},
      ids = Object.keys(MEDALS);
    return `<h2>${ids.filter(id => own[id]).length} of ${ids.length}</h2><div id="acM">${ids
      .map(
        id =>
          `<div${own[id] ? '' : ' class="none"'}><i data-medal="${id}"></i><b>${MEDALS[id].name}</b><p>${MEDALS[id].how}</p><small>${whole(own[id])}</small></div>`
      )
      .join('')}</div>`;
  }
  // the card
  get worn() {
    return cleanLooks(this.got.looks, this.got.totals);
  }
  /** a click on what is locked does nothing, how to get it stands there already */
  wear(id) {
    const { place, worn } = this;
    if (worn[place] === id || !earned(LOOKS[place][id], this.got.totals)) return;
    this.got.wear({ ...worn, [place]: id });
    this.menu.sound.ui('equip');
    const { scrollTop } = $('acW');
    this.draw();
    $('acW').scrollTop = scrollTop;
    $('acW').querySelector(`[data-wear="${id}"]`).focus({ preventScroll: true });
  }
  card() {
    const { place, worn, got } = this,
      { totals, level, prestige } = got,
      { name, color } = this.menu.set,
      show = {
        banner: id => `<img data-banner="${id}" data-color="${esc(color)}" alt="">`,
        // the one of the prestige is only a shadow of the first until there is one
        emblem: id =>
          id !== 'own' ? `<i data-rank="${id}"></i>` : prestige ? `<i data-rank="${prestige}"></i>` : '<i data-rank="1" class="later"></i>',
        title: () => ''
      }[place],
      tile = ([id, entry]) => {
        const open = earned(entry, totals),
          on = worn[place] === id,
          { now, need } = progressOf(entry, totals);
        return `<button data-wear="${id}" class="${on ? 'on' : open ? '' : 'none'}" aria-pressed="${on}"${open ? '' : ' aria-disabled="true"'}>${show(id)}<b>${esc(entry.name || 'No title')}</b>${open ? '' : `<small>${esc(howTo(entry))}</small><em class="lk">${icon('lock')}${whole(now)} / ${whole(need)}</em>`}</button>`;
      },
      // what can be worn comes first
      all = Object.entries(LOOKS[place]),
      own = all.filter(([, e]) => earned(e, totals));
    return (
      `<div id="acC">${cardHtml(cardOf(worn, level.level, prestige), name, color)}${seg('place', place, PLACES)}</div>` +
      `<div id="acW" class="${place}">${[...own, ...all.filter(e => !own.includes(e))].map(tile).join('')}</div>`
    );
  }
}
