// Menu screens and the way between them: home, loadout, maps, pause, settings.
import { CUT, PAGE, styleFlow } from './flow.js';
import { arrive, Marks } from './motion.js';
import { slash, sweep } from './slash.js';
import { COLORS, MODES, SEATS } from '../game/player.js';
import { MAPS, mapOf } from '../maps/index.js';
import { EVEN } from '../game/vote.js';
import { PARTS } from '../game/loadout.js';
import { CUSTOM } from '../game/custom.js';
import { $ } from './dom.js';
import { icon } from './icons.js';
import { NAME } from './logo.js';
import { Shards } from './shards.js';
import { HEADING, Loadout, picture } from './loadout.js';
import { WEAPONS } from '../weapons/data.js';
import { Maps } from './maps.js';
import { CustomPage } from './custom.js';
import { Settings, settingOf } from './options.js';
import { pictureOf } from './mapcard.js';
import { esc } from '../util.js';
import { AccountPage } from './account.js';
import { reportButton } from './report.js';
import { Rise } from './rise.js';

/** the one of the lobby is the mode that comes next, see lobby.js */
const TITLES = { home: NAME, lobby: '', loadout: HEADING, maps: 'MAPS', custom: 'CUSTOM', pause: 'PAUSED', sett: 'SETTINGS', account: 'ACCOUNT' };
/** [id, name] of every mode, for the pickers */
export const MODE_LIST = Object.entries(MODES).map(([k, m]) => [k, m.short || m.name]);
/** how many bots one can ask for */
export const BOTS = Array.from({ length: SEATS - 1 }, (_, i) => i + 1);

/** home rows: [key, label, icon, details]. The first button in the details is the action of the row */
const ROWS = [
  ['create', 'Create room', 'room', '<div class="facts" id="plan"></div><button id="bHost" class="btn">Open room</button>'],
  [
    'join',
    'Join room',
    'join',
    '<form id="fJoin"><input id="code" maxlength="7" placeholder="Code" aria-label="Room code" autocomplete="off" spellcheck="false"><button class="btn">Join</button></form><p id="stat" role="status"></p>'
  ],
  [
    'bots',
    'Play against bots',
    'bot',
    '<div class="opts" id="quick"></div><div class="pair"><button id="bSolo" class="btn">Start match</button><button id="bRange" class="btn">Shooting range</button></div>'
  ],
  ['loadout', 'Loadout', 'loadout', '<div id="kit"></div><button class="btn" data-go="loadout">Change</button>'],
  ['maps', 'Maps', 'map', '<div id="peek"></div><button class="btn" data-go="maps">Open</button>'],
  ['sett', 'Settings', 'settings', '<div class="facts" id="now"></div><button class="btn" data-go="sett">Open</button>']
];

export class Menu {
  constructor(ctx) {
    Object.assign(this, ctx); // set, save, sound, net, game, world, local, hud, stage, input, R, pace, capture, resume, account
    styleFlow();
    this.screen = 'home';
    this.from = {}; // screen: the one it was opened from
    this.titles = { ...TITLES };
    this.title = new Shards($('title'));
    this.home();
    this.colors();
    $('verT').textContent = RELEASE;
    reportButton(this);
    this.settings = new Settings(this);
    this.loadout = new Loadout(this);
    this.maps = new Maps(this);
    this.custom = new CustomPage(this);
    this.page = new AccountPage(this);
    this.rise = new Rise(this);
    new Marks($('menu'));
    for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => this.back();
    document.body.addEventListener('click', e => {
      this.sound.init();
      const to = e.target.closest('[data-go]');
      if (to) this.go(to.dataset.go);
      if (e.target.closest('button')) this.sound.ui('press');
    });
    $('title').addEventListener('pointerdown', e => {
      this.title.hit(e.clientX, e.clientY, 1.5);
      this.sound.init();
      this.sound.play('hit', { vol: 0.45 });
    });
    $('title').addEventListener('pointermove', e => this.title.hit(e.clientX, e.clientY, 0.05));
    addEventListener('keydown', e => this.keys(e));
  }
  /** settings and the like remember where they were opened from */
  go(s) {
    this.from[s] = this.screen;
    this.show(s);
  }
  /** where the page was opened from: another page, or the running match (null) */
  back() {
    if (this.loadout.up() || this.custom.up()) return; // first out of the pages within the page
    const to = this.from[this.screen];
    if (to === null) this.resume();
    else this.show(to || 'home');
  }
  /** the loadout over the running match, with one key and without the pause menu in between */
  quickLoadout() {
    this.from.loadout = null;
    this.show('loadout');
  }
  /** the match has begun: pages opened in the lobby lead into it from now on */
  begun() {
    for (const s in this.from) if (this.from[s] === 'lobby') this.from[s] = null;
  }
  /** null hides the menu */
  show(s, covered = false) {
    const was = this.screen,
      quick = s === 'loadout' && this.from.loadout === null;
    if (was === 'loadout' && s !== was) this.loadout.leave();
    if (was === 'maps' && s !== was) this.maps.leave();
    if (was === 'sett' && s !== was) this.settings.leave();
    if (s !== 'lobby' && $('kickDialog').open) $('kickDialog').close();
    if (was === 'account' && s !== was) this.page.leave();
    this.screen = s;
    clearTimeout(this.going);
    // the page stays until the cut has covered it
    if (!s && covered && !slash.shut) this.going = setTimeout(() => this.dress(s), CUT.close * 1000);
    else this.dress(s);
    const back = !s || this.from[was] === s;
    if (s) {
      if (!this.game.loading) slash.clear(); // a page has the screen to itself
      this.title.set(this.titles[s], back);
      if (s === 'home') this.refresh();
      if (s === 'loadout') this.loadout.enter(quick);
      if (s === 'maps') this.maps.enter();
      if (s === 'sett') this.settings.enter();
      if (s === 'custom') this.custom.enter();
      if (s === 'account') this.page.enter();
      if (s === 'home' || s === 'lobby') this.account.sync(); // what was changed during the match
    }
    const cut = !covered && was !== s && !quick && !(was === 'loadout' && this.loadout.quick && !s);
    if (cut) {
      sweep($('menu'), back);
      this.sound.ui(PAGE.cue);
    }
    if (s && !covered && was !== s) arrive($('menu'), { back, sweep: cut });
  }
  /** what stands on the page with this screen */
  dress(s) {
    for (const q in TITLES) $(q).hidden = q !== s;
    $('tag').hidden = $('bAcc').hidden = s !== 'home';
    $('ver').hidden = !['home', 'lobby', 'pause'].includes(s);
    $('invite').hidden = s !== 'lobby' && !(s === 'pause' && this.net.role);
    $('show').hidden = s !== 'loadout';
    $('mapB').hidden = s !== 'maps';
    document.body.classList.toggle('m', !!s);
    if (s) return;
    if (this.banner)
      this.title.set(this.banner); // back to the result of the match
    else this.title.forget();
  }
  /** another headline for a page, also while it is open */
  headline(s, word) {
    this.titles[s] = word;
    if (this.screen === s) this.title.set(word);
  }
  stat(t, err) {
    $('stat').textContent = t || '';
    $('stat').classList.toggle('err', !!err);
    if (t) this.row('join');
  }

  // ---------- home
  home() {
    $('rows').innerHTML = ROWS.map(
      ([k, name, ic, more], i) =>
        `<div class="rw" data-r="${k}" style="--i:${i}${name.length > 12 ? ';--wide:84%' : name.length > 9 ? ';--wide:122%' : ''}"><button class="rh">${icon(ic)}<span>${name}</span></button><div class="rd">${more}</div></div>`
    ).join('');
    for (const r of document.querySelectorAll('.rw')) {
      r.addEventListener('pointerenter', () => this.row(r.dataset.r));
      r.addEventListener('focusin', () => this.row(r.dataset.r));
      r.querySelector('.rh').onclick = () => {
        if (r.dataset.r === 'join') $('code').focus();
        else r.querySelector('.rd > button').click();
      };
    }
    this.row(ROWS[0][0]);
  }
  row(k) {
    if (this.on === k) return;
    // a half-typed code keeps its row open while the mouse travels
    if (this.on === 'join' && $('code').value && document.activeElement === $('code') && k !== 'join') return;
    this.on = k;
    for (const r of document.querySelectorAll('.rw')) r.classList.toggle('on', r.dataset.r === k);
    this.sound.ui('move');
  }
  keys(e) {
    if ((e.target.tagName === 'INPUT' && e.target.type !== 'range') || e.repeat) return;
    if (this.screen === 'loadout' && this.loadout.key(e)) return this.back();
    if (this.screen === 'maps') return this.maps.key(e);
    if (this.screen === 'sett') return this.settings.key(e);
    if (this.screen === 'account') return this.page.key(e);
    if (this.screen !== 'home' || !/^Arrow(Up|Down)$/.test(e.key)) return;
    const L = ROWS.map(r => r[0]),
      i = (L.indexOf(this.on) + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length;
    document.querySelector(`[data-r=${L[i]}] .rh`).focus();
    e.preventDefault();
  }
  /** everything on the home screen that depends on the settings */
  refresh() {
    const S = this.set,
      kit = this.loadout.now;
    for (const b of $('cols').children) (b.classList.toggle('on', b.dataset.c === S.color), b.setAttribute('aria-pressed', b.dataset.c === S.color));
    this.page.strip();
    // weapons with their names, all the rest as icons
    const guns = PARTS.filter(p => p.info === WEAPONS),
      show = ({ key, info }) => {
        const { name, col } = info[kit[key]],
          img = picture(kit[key], this.hud.icons);
        return info === WEAPONS ? `<div>${img}<span>${name}</span></div>` : `<div title="${name}"${col ? ` data-col="${col}"` : ''}>${img}</div>`;
      };
    $('kit').innerHTML = `${guns.map(show).join('')}<div class="rest">${PARTS.filter(p => !guns.includes(p))
      .map(show)
      .join('')}</div>`;
    const facts = L => L.map(([name, value]) => `<span>${name}</span><b>${esc(value)}</b>`).join('');
    // what a room begins with, see config() in main.js
    $('plan').innerHTML = facts([
      ['Mode', MODE_LIST.find(([k]) => k === S.mode)?.[1] || 'Random'],
      ['Bots', S.roomBots === EVEN ? 'Even teams' : S.roomBots || 'Off'],
      ['Map', S.mapVote ? 'Vote' : mapOf(S.map)?.name || 'Random'],
      ['Rules', 'Standard']
    ]);
    $('now').innerHTML = facts(['sens', 'quality', 'vol', 'fov'].map(k => settingOf(k, S)));
    this.some ??= Math.floor(Math.random() * MAPS.length); // others at every start, the same while one goes through the menu
    $('peek').innerHTML = [...new Set([mapOf(S.map), ...MAPS.slice(this.some), ...MAPS])]
      .filter(Boolean)
      .slice(0, 4)
      .map(m => `<button data-go="maps"><img src="${pictureOf(m.id)}" alt=""><b>${esc(m.name)}</b></button>`)
      .join('');
    const cycle = (k, label, list) => {
      const i = Math.max(
        0,
        list.findIndex(o => o[0] === S[k])
      );
      return `<div class="cy" data-k="${k}"><span>${label}</span><button data-d="-1" aria-label="${label}: previous">${icon('back')}</button><b>${list[i][1]}</b><button data-d="1" aria-label="${label}: next">${icon('arrow')}</button></div>`;
    };
    const lists = { mode: [['', 'Random'], ...MODE_LIST], bots: BOTS.map(n => [n, String(n)]), skill: CUSTOM.find(c => c.key === 'skill').list };
    $('quick').innerHTML =
      cycle('mode', 'Mode', lists.mode) +
      cycle('bots', 'Bots', lists.bots) +
      cycle('skill', 'Difficulty', lists.skill) +
      `<div class="cy" data-k="map"><span>Map</span><button data-go="maps"><b>${mapOf(S.map)?.name || 'Random'}</b>${icon('arrow')}</button></div>`;
    for (const b of $('quick').querySelectorAll('[data-d]'))
      b.onclick = () => {
        const k = b.parentNode.dataset.k,
          L = lists[k],
          i = L.findIndex(o => o[0] === S[k]);
        S[k] = L[(i + +b.dataset.d + L.length) % L.length][0];
        this.save();
        this.refresh();
        $('quick').querySelector(`[data-k=${k}] [data-d="${b.dataset.d}"]`).focus();
      };
  }
  /** the colour, below the soldier who wears it */
  colors() {
    const S = this.set;
    $('cols').innerHTML = COLORS.map(
      (c, i) => `<button style="background:${c}" data-c="${c}" aria-label="Colour ${i + 1}">${icon('check')}</button>`
    ).join('');
    // Growing a swatch moves its neighbours under the pointer. Only real movement should change the preview.
    const strip = $('cols');
    let hot, x, y;
    const preview = b => {
      hot?.classList.remove('hot');
      hot = b;
      hot?.classList.add('hot');
    };
    strip.onpointermove = e => {
      if (e.pointerType === 'touch' || (x === e.clientX && y === e.clientY)) return;
      x = e.clientX;
      y = e.clientY;
      const b = e.target.closest('button');
      if (b && b !== hot) preview(b);
    };
    strip.onpointerleave = () => {
      x = y = undefined;
      preview(null);
    };
    for (const b of strip.children)
      b.onclick = () => {
        this.sound.ui('equip');
        S.color = b.dataset.c;
        this.save();
        this.refresh();
      };
  }

  /** nothing of the world can be seen right now, so nobody has to draw it */
  get covered() {
    return (this.screen === 'maps' && this.maps.covered) || this.rise.covers;
  }
  frame(dt) {
    if (this.screen === 'maps') this.maps.frame();
    if (this.screen || this.banner) this.title.draw(dt);
    this.rise.frame(dt);
  }
  /** a word in splinters over the running game, for the end of a match. An open page keeps its own headline until it closes, see show() */
  announce(word, alone = false) {
    this.banner = word;
    document.body.classList.toggle('e', !!word);
    document.body.classList.toggle('a', !!word && alone); // large in the middle, over the last moment of the match
    if (this.screen) return;
    if (word) this.title.set(word, false, true);
    else this.title.forget();
  }
}
