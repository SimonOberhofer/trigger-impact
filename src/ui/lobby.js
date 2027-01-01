// The room before a match. The headline is the mode that comes next, below it the rules, which only the host can change. At the bottom
// all seats, at the top right the way in for friends, which the pause menu shows as well.
import { esc } from '../util.js';
import { SEATS } from '../game/player.js';
import { EVEN } from '../game/vote.js';
import { mapOf } from '../maps/index.js';
import { cleanRules, summary } from '../game/custom.js';
import { $, fill, seg as choices, swatch } from './dom.js';
import { shift } from './motion.js';
import { levelBadge } from './ranks.js';
import { icon } from './icons.js';
import { BOTS, MODE_LIST } from './menu.js';
import { mapCard } from './mapcard.js';
import { OPEN } from './maps.js';
import { voteHtml } from './vote.js';
import { inviteLink } from '../room.js';

/** what stands there while the code is hidden, so that nobody reads it off a stream or over a shoulder */
const HIDDEN = '••••••';

export class Lobby {
  constructor({ game, net, set, save, menu }) {
    Object.assign(this, { game, net, set, save, menu });
    this.shown = ''; // the code that the player wants to see; a new room starts hidden again
    this.here = new Set();
    this.entering = new Set();
    $('codeB').onclick = () => {
      this.shown = this.open ? '' : net.code;
      this.invite();
    };
    this.copies($('codeC'), () => net.code);
    this.copies($('linkC'), () => inviteLink(net.code));
    $('cfg').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.vote) return game.req({ k: 'vote', i: +b.dataset.vote });
      if (b.dataset.k && game.isHost) this.choose(b.dataset.k, b.dataset.v);
    };
    $('lockRoom').onclick = () => {
      if (game.canManage()) game.setRules({ locked: !game.cfg.locked });
    };
    const dialog = $('kickDialog');
    $('kickCancel').onclick = () => dialog.close();
    $('kickConfirm').onclick = () => {
      const p = this.target;
      dialog.close();
      game.kick(p);
    };
    dialog.onclose = () => {
      if (!dialog.open) this.target = null;
    };
    $('roster').onclick = e => {
      const { out, add, side, kick } = e.target.closest('button')?.dataset || {};
      if (kick) {
        const p = game.players.get(+kick);
        if (!game.canKick(p)) return;
        this.target = p;
        $('kickTitle').textContent = `Kick ${p.name}?`;
        $('kickHint').textContent = game.cfg.locked
          ? 'They can only join again after you unlock the room.'
          : 'They can rejoin with the code or link. Lock the room first to prevent this.';
        return dialog.showModal();
      }
      if (side) game.req({ k: 'team', t: 1 - game.me.team });
      if (out || add) this.bots(+out);
    };
  }
  get open() {
    return !!this.net.code && this.shown === this.net.code;
  }
  /** the code is covered again */
  cover() {
    this.shown = '';
    this.invite();
  }
  /** a button that copies something and says so itself */
  copies(b, text) {
    const label = b.textContent;
    let timer;
    b.onclick = async () => {
      if (!this.net.code) return;
      let done = 'Copied';
      try {
        await navigator.clipboard.writeText(text());
      } catch {
        done = 'Not allowed';
        this.shown = this.net.code; // then it has to be read
        this.invite();
      }
      b.textContent = done;
      clearTimeout(timer);
      timer = setTimeout(() => (b.textContent = label), 1800);
    };
  }
  /** the link of a new room is on the clipboard at once: nobody opens one to sit in it alone. Where the browser does not allow it, the button is there */
  async share() {
    const { code } = this.net;
    try {
      await navigator.clipboard.writeText(inviteLink(code));
    } catch {
      return;
    }
    this.sent = code;
    this.status();
  }
  invite() {
    const { code } = this.net,
      { open } = this,
      text = !code ? '------' : open ? code : HIDDEN;
    $('codeB').innerHTML = `<span>${esc(text)}</span>${icon(open ? 'hide' : 'show')}`;
    $('codeB').setAttribute('aria-label', open ? `Room code ${code}. Hide it` : 'Show the room code');
    $('codeB').title = open ? 'Hide the code' : 'Show the code';
    $('codeB').classList.toggle('open', open);
    $('codeC').disabled = $('linkC').disabled = !code;
  }
  status() {
    const { game, net } = this;
    const lock = $('lockRoom');
    lock.hidden = !game.isHost;
    lock.disabled = !game.canManage();
    lock.textContent = game.cfg.locked ? 'Unlock room' : 'Lock room';
    lock.title = game.cfg.locked ? 'Allow new players to join' : 'Keep new players out, including during the match';
    $('lstat').textContent =
      this.hold ||
      (game.cfg.locked
        ? 'Room locked. Only returning players can join.'
        : !game.isHost
          ? 'Waiting for the host to start.'
          : !net.role
            ? ''
            : net.sig?.up
              ? this.sent === net.code
                ? 'Room is open. The link is copied, just send it to your friends. They can join at any time.'
                : 'Room is open. Send your friends the link, or tell them the code.'
              : this.offline
                ? 'No connection to the matchmaking service. Check your internet or ad blocker.'
                : net.sig?.disconnected
                  ? 'Reconnecting to matchmaking. Current players can keep playing.'
                  : 'Opening the room');
  }
  draw() {
    const { game, menu } = this;
    if ($('kickDialog').open && !game.canKick(this.target)) $('kickDialog').close();
    if (game.phase !== 'lobby') return;
    const few = game.players.size < 2;
    menu.headline('lobby', (few && game.cfg.mode === 'ffa' ? 'Free for All' : game.mode.name).toUpperCase());
    $('lnext').textContent = few && game.cfg.mode === 'ffa' ? 'With two players it is a duel.' : game.mode.desc;
    this.invite();
    this.rules();
    this.seats();
    $('bStart').hidden = !game.isHost;
    $('bStart').disabled = game.hold;
    $('bStart').textContent = few ? 'Start with bots' : 'Start match';
    $('bMaps').hidden = game.isHost; // the host gets there by choosing one
    this.status();
  }

  // ---------- the rules
  rules() {
    const { game } = this,
      C = game.cfg,
      host = game.isHost,
      bots = game.botsIn(C.mode),
      room = SEATS - game.humans,
      own = summary(C.rules, '', 3); // empty: nothing is different from Standard
    const seg = (k, now, list) => choices(k, now, list, host),
      row = (name, what) => `<div class="row"><h2>${name}</h2>${what}</div>`,
      /** pressed once more it draws again */
      random = on => ['', on && host ? `Random${icon('again')}` : 'Random', on ? 'title="Draw again"' : ''],
      map = mapOf(C.map),
      how = ['pick', '', 'vote'][C.rot];
    const html =
      row(
        'Mode',
        seg('mode', C.anyMode ? '' : C.mode, [random(C.anyMode), ...MODE_LIST.map(([id, name]) => [id, name, id === C.mode ? 'data-next' : ''])])
      ) +
      row('Map', seg('msel', how, [random(!how), [OPEN[1][0], OPEN[1][1]], ['pick', 'Choose']])) +
      `<div class="vote">${game.vote ? voteHtml(game) : map ? `${mapCard(map, 'data-go="maps"')}<p>${esc(map.desc)}</p>` : ''}</div>` +
      row(
        'Bots',
        seg('bots', C.bots > 0 ? bots : C.bots, [
          [0, 'Off'],
          [EVEN, 'Even teams', 'title="A bot joins only while the teams would be uneven"'],
          ...BOTS.map(n => [n, n, n > room ? 'disabled' : ''])
        ])
      ) +
      row('Rules', `<div class="own">${seg('rules', own ? 'own' : '', [['', 'Standard'], ['own', 'Custom']])}${own ? `<button data-go="custom" title="${esc(summary(C.rules, C.anyMode ? '' : C.mode, 99))}">${esc(own)}</button>` : ''}</div>`); // prettier-ignore
    fill($('cfg'), html);
  }
  choose(k, v) {
    const { game, set, menu } = this,
      C = game.cfg;
    if (k === 'msel') {
      if (v === 'pick') return menu.go('maps');
      if (v || C.rot !== 1) return menu.maps.choose(v);
      return game.setRules({ map: game.draw(C).map });
    }
    if (k === 'rules') {
      // the page opens with the rules of last time already on
      if (!v || !Object.keys(C.rules).length) game.setRules({ rules: v ? cleanRules(set.custom) : {} });
      if (v) menu.go('custom');
      return;
    }
    let change;
    if (k === 'mode') {
      set.mode = v;
      change = v ? { mode: v, anyMode: false } : { mode: game.drawMode(C.mode), anyMode: true };
    } else {
      set.roomBots = +v;
      change = { bots: +v };
    }
    this.save();
    game.setRules(change);
  }
  /** one bot more, or this one less */
  bots(out) {
    const { game, set } = this,
      now = game.roster.filter(p => p.bot).length;
    if (!game.canManage() || (out && !game.players.get(out)?.bot)) return;
    if (out) game.drop(out);
    set.roomBots = now + (out ? -1 : 1);
    this.save();
    game.setRules({ bots: set.roomBots });
  }

  // ---------- the seats
  /** only somebody new slides into a seat, and nobody while the page opens */
  seats() {
    shift(
      $('roster'),
      () => fill($('roster'), this.seatsHtml()),
      el => el.dataset.p
    );
    // A single update can add several players and rebuild every seat before the browser paints.
    const ids = new Set(this.game.players.keys());
    if (this.menu.screen === 'lobby') {
      for (const id of ids) if (!this.here.has(id)) this.entering.add(id);
      for (const id of this.entering) $('roster').querySelector(`[data-p="${id}"]`)?.classList.add('in');
      if (this.entering.size) queueMicrotask(() => this.entering.clear());
    }
    this.here = ids;
  }
  seatsHtml() {
    const { game } = this,
      host = game.isHost,
      L = game.roster.sort((a, b) => a.bot - b.bot || a.id - b.id);
    const action = p => {
        if (game.canKick(p)) return `<button data-kick="${p.id}" aria-label="Kick ${esc(p.name)}" title="Kick player">${icon('leave')}</button>`;
        if (p.bot && host) return `<button data-out="${p.id}" aria-label="Remove ${esc(p.name)}" title="Remove">${icon('close')}</button>`;
        return '';
      },
      seat = p =>
        `<div class="seat${p.id === game.myId ? ' me' : ''}" data-p="${p.id}" style="--c:${game.colorOf(p)}">${swatch(game.colorOf(p))}<b>${esc(p.name)}</b>${levelBadge(p.card)}${
          p.id === game.hostId ? icon('host') : p.bot && !host ? icon('bot') : ''
        }${action(p)}</div>`,
      /** the first free one is where the host puts another bot */
      free = (n, add) =>
        Array.from({ length: Math.max(0, n) }, (_, i) =>
          i || !add || !host ? '<div class="seat free"></div>' : `<button class="seat free" data-add="1">${icon('bot')}Add bot</button>`
        ).join('');
    if (!game.mode.team) return L.map(seat).join('') + free(SEATS - L.length, true);
    const sides = [game.own, 1 - game.own].map(t => ({ t, L: L.filter(p => p.team === t) })),
      [a, b] = sides.map(s => s.L.length),
      full = L.length >= SEATS,
      next = game.pickTeam(), // where the next one goes
      half = s =>
        `<div class="half"><h2 style="color:${game.side(s.t).color}">${game.side(s.t).name}</h2>${s.L.map(seat).join('')}${free(SEATS / 2 - s.L.length, !full && s.t === next)}</div>`;
    return `${half(sides[0])}<div class="vs"><p>${a} against ${b}</p><button class="btn" data-side="1">Switch team</button></div>${half(sides[1])}`;
  }
}
