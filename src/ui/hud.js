// The HUD: score, health, ammunition, abilities, countdown, kill lines, the replay titles and the kill feed. Canvas parts live in overlay.js.
import { CUT } from './flow.js';
import { clamp, esc, smooth } from '../util.js';
import { BONUS, CAUSE, QUICK, RUSH, STREAKS, WEAPONS } from '../weapons/data.js';
import { colourOf } from '../game/perks.js';
import { medals } from '../game/medals.js';
import { ranking, worth } from '../game/points.js';
import { CASTS, SLOTS } from '../keys.js';
import { $, replay } from './dom.js';
import { icon, iconUrl } from './icons.js';
import { picture } from './emblems.js';
import { cardHtml } from './ranks.js';
import { Overlay } from './overlay.js';
import { Frame } from './frame.js';
import { Objective } from './objective.js';

const chip = (text, big) => `<span class="chip${big ? ' big' : ''}">${esc(text)}</span>`;

export class Hud {
  constructor(ctx) {
    Object.assign(this, ctx);
    this.frame = new Frame();
    this.overlay = new Overlay($('ov'), { ...ctx, frame: this.frame });
    this.overlay.objective = this.objective = new Objective(this);
    this.icons = Object.fromEntries(Object.keys(CAUSE).map(k => [k, iconUrl(k)]));
    this.last = {};
    this.t = 0;
    this.resize();
  }
  /** works out what the radar shows of a map, bit by bit */
  plans() {
    return this.overlay.radar.prepare();
  }
  resize() {
    const u = clamp(Math.min(innerHeight / 900, innerWidth / 1500), 0.55, 1.7); // the kill feed needs its place beside the score
    document.documentElement.style.setProperty('--u', u + 'px');
    this.overlay.resize(innerWidth, innerHeight, u);
  }
  // DOM writes only when a value has changed
  txt(id, v, html) {
    if (this.last[id] === v) return;
    this.last[id] = v;
    $(id)[html ? 'innerHTML' : 'textContent'] = v;
  }
  sty(id, p, v) {
    const k = id + p;
    if (this.last[k] === v) return;
    this.last[k] = v;
    $(id).style.setProperty(p, v);
  }
  cls(id, c, on) {
    const k = id + '.' + c;
    if (this.last[k] === on) return;
    this.last[k] = on;
    $(id).classList.toggle(c, on);
  }

  // ---------- events
  spawned() {
    this.overlay.dirs = [];
    this.overlay.vitals.reset();
    $('dead').hidden = true;
  }
  hit(p, d, crit, at, shield) {
    this.overlay.hit(p, d, crit, at, shield);
  }
  mark(k, w) {
    this.overlay.mark(k, w);
  }
  /** damage taken; p is where it came from, or null */
  hurt(d, p) {
    this.overlay.hurt(d, p);
  }
  kill(e, v) {
    this.overlay.medals.add(medals(e), m => m.why?.(e, v.name) || '');
    const critical = e.c && e.w !== 'knife';
    this.award(e.c ? (critical ? 'Headshot' : 'Backstab') : 'Killed', v.name, worth(e), critical ? 'headshot' : 'skull');
  }
  /** One line per event. The kill score already includes the medals. */
  award(what, whom, points, mark = what === 'Assist' ? 'room' : 'check') {
    const list = $('points'),
      row = document.createElement('div'),
      xp = this.game.ledger.eventXP(points),
      gain = xp ? `<strong>+${xp}<i>XP</i></strong>` : '';
    row.className = 'reward';
    row.born = this.t;
    row.innerHTML = `${icon(mark)}<span>${esc(what)}</span><b dir="auto">${esc(whom)}</b><small>+${points} PTS</small>${gain}`;
    list.prepend(row);
    if (list.childElementCount > 2) list.lastChild.remove();
    this.cls('points', 'low', this.local.scoped > 0.5);
  }
  rewards() {
    const list = $('points');
    if (!list.firstChild) return;
    this.cls('points', 'low', this.local.scoped > 0.5);
    for (const row of list.children) {
      const age = this.t - row.born;
      if (age >= 2.1 && !row.classList.contains('out')) row.classList.add('out');
    }
    while (list.lastChild && this.t - list.lastChild.born >= 2.4) list.lastChild.remove();
  }
  /** a short line; a headline has the place to itself, so the line comes after it */
  toast(a, b) {
    clearTimeout(this.later);
    if (
      $('big')
        .getAnimations()
        .some(x => x.playState === 'running')
    ) {
      this.later = setTimeout(() => this.toast(a, b), 200);
      return;
    }
    $('toast').innerHTML = `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}`;
    replay($('toast'));
  }
  feed(e, v, b) {
    const me = this.game.me,
      ic = this.icons[e.w],
      col = p => (p === me ? 'me' : this.game.sided ? (p.team === me?.team ? 'al' : 'en') : '');
    const d = document.createElement('div');
    d.className = 'fi' + (v === me || b === me ? ' mine' : '');
    // who, how (in the air), with what, how (no scope, headshot), whom
    d.innerHTML = [
      b && b !== v && `<b class="${col(b)}">${esc(b.name)}</b>`,
      e.ai && icon('air'),
      ic && `<img src="${ic}" alt="${esc(WEAPONS[e.w]?.name || CAUSE[e.w] || '')}">`,
      e.ns && icon('noscope'),
      e.c && e.w !== 'knife' && icon('headshot'),
      `<b class="${col(v)}">${esc(v.name)}</b>`
    ]
      .filter(Boolean)
      .join('');
    $('feed').append(d);
    while ($('feed').children.length > 5) $('feed').firstChild.remove();
    setTimeout(() => d.remove(), 5000);
  }
  died(e, b) {
    const w = WEAPONS[e.w]?.name || CAUSE[e.w] || '',
      me = this.game.me,
      other = b && b !== me;
    $('dead').hidden = false;
    $('deadT').innerHTML = other ? `Killed by <b>${esc(b.name)}</b>` : e.w === 'fall' ? 'You fell' : e.w ? 'You killed yourself' : 'You are out';
    $('deadP').innerHTML = other ? cardHtml(b.card, b.name, this.game.colorOf(b)) : '';
    $('deadW').textContent = other
      ? `${w}${e.c ? (e.w === 'knife' ? ', in the back' : ', headshot') : ''}${e.ds >= 20 ? ` from ${e.ds} m` : ''}. ${e.gh ? 'Was already dead' : `${e.hp} health left`}`
      : e.w === 'fall'
        ? ''
        : w;
    if (other) {
      const mine = me.against(b.id),
        his = b.against(me.id);
      $('deadV').innerHTML =
        `<span>You</span><b class="${mine.k > his.k ? 'on' : ''}">${mine.k}</b><b class="${his.k > mine.k ? 'on' : ''}">${his.k}</b><span>${esc(b.name)}</span>` +
        (his.run > 1 ? `<small>Killed you ${his.run === 2 ? 'twice' : his.run + ' times'} in a row</small>` : '');
    } else $('deadV').innerHTML = '';
    this.deadAt = this.t;
    this.respawn = e.rs ?? this.game.mode.back;
  }
  /** the keys that skip a replay */
  skip() {
    const I = this.input,
      click = I.keys.of('fire') === 'M0' ? 'click' : I.hint('fire');
    return (I.usingPad ? I.hint('jump') : [I.hint('jump'), click].filter(Boolean).join(' or ')) + ': ';
  }
  /** title of a replay, or null when it is over: { kind, name, color, weapon, medals, kills, hero }. With `hero` the best one first
   *  shows who did it; { on } goes on from there */
  replay(r) {
    this.hush();
    this.overlay.wipe();
    this.frame.cut();
    // `hero` lasts as long as the look at who did it, so it goes with it when that is skipped.
    this.opening?.stop();
    if (r?.on) {
      this.opening = null;
      return $('cam').classList.remove('hero');
    }
    this.opening = r?.hero ? this.sound.play(CUT.opener, { vol: 0.8, vary: 0, wet: 0.1 }) : null;
    if (r && !this.opening) this.sound.play(CUT.cue, { vol: 0.3, rate: 0.6, wet: 0.3 });
    $('cam').hidden = !r;
    this.cls('dead', 'cam', r?.kind === 'cam');
    if (!r) return;
    const best = r.kind === 'best',
      medals = r.medals.slice(0, 3),
      weapon = WEAPONS[r.weapon]?.name || CAUSE[r.weapon];
    $('cam').className = `${r.kind}${r.hero ? ' hero' : ''}`;
    // a mark for every kill of the best film, they fill up as it goes
    $('cam').innerHTML =
      r.kind === 'cam'
        ? chip('Killcam', 1)
        : `${chip(best ? 'Play of the Game' : 'Final Kill', 1)}<div><b><span>${esc(r.name)}</span></b><p>${best && r.kills > 1 ? `<i class="pips">${'<u></u>'.repeat(r.kills)}</i>` : ''}${esc([weapon, ...medals.map(m => m.name)].join(', '))}</p><p>${this.skip()}Skip</p></div>` +
          (best
            ? `<section><h2><span>Play of</span><span>the Game</span></h2>${cardHtml(r.card, r.name, r.color)}<p>${r.kills > 1 ? `${r.kills} kills, ` : ''}${esc(weapon)}</p></section>`
            : '');
    for (const at of $('cam').querySelectorAll('div b, section')) for (const m of medals) if (r.kind !== 'cam') at.append(picture(m.id));
  }
  /** one more kill of whoever the film is about */
  filmed() {
    $('cam').querySelector('.pips u:not(.on)')?.classList.add('on');
  }
  /** 3, 2, 1, go in the middle of the screen */
  countdown() {
    const n = this.game.phase === 'play' ? Math.ceil(this.game.wait) : 0;
    if (n === (this.count || 0)) return;
    const over = !n && this.game.phase === 'play' && this.count;
    this.count = n;
    if (!n && !over) return void ($('count').className = '');
    $('count').textContent = n || 'Go';
    replay($('count'), n ? 'on' : 'on go');
    // the music swells for a second and a half and is loudest at the start
    if (n === 2) this.swell = this.game.wait >= 1.47 && this.sound.tune('start', this.game.wait - 1.47);
    if (n || !this.swell) this.sound.play(n ? 'beep' : 'start', { vol: n ? 0.8 : 0.6, vary: 0, wet: 0.1 });
    if (!n) this.swell = false;
  }
  /** no points and medals on top of the final scoreboard */
  hush() {
    this.overlay.medals.clear();
    $('points').replaceChildren();
  }
  /** wipes everything a match leaves behind */
  clear() {
    $('hud').classList.add('off');
    this.frame.reset();
    this.R.final.u.film.value = 0;
    this.cls('top', 'film', false);
    $('count').className = '';
    this.count = 0;
    this.last['hud.off'] = true;
    $('feed').innerHTML = '';
    this.hush();
    this.overlay.clear();
  }

  // ---------- every frame
  draw(dt) {
    this.t += dt;
    const G = this.game,
      clip = G.replay.clip,
      lost = G.phase === 'play' && !!G.me && !G.me.alive && !$('dead').hidden && this.t - this.deadAt > 0.3,
      // a killcam is grey, the last kill of a match only where time almost stands still
      film = clip ? { cam: 1, final: 0.6 * G.replay.grip, best: 0 }[clip.kind] : lost ? 0.6 : 0;
    this.frame.update(dt, lost || !!clip, G.replay.closing, film);
    this.R.final.u.film.value = this.frame.film;
    if (this.frame.lid !== this.lastLid) {
      this.lastLid = this.frame.lid;
      const opacity = (1 - smooth(this.frame.lid * 1.45)).toFixed(3);
      for (const id of ['cam', 'dead', 'finish']) this.sty(id, 'opacity', opacity);
      this.sty('title', '--reveal', opacity);
    }
    this.cls('top', 'film', lost || !!clip || G.winners.on);
    this.overlay.draw(dt);
    if (G.phase !== 'play' && G.phase !== 'end') return;
    const me = G.me,
      on = !!me?.alive && G.phase === 'play';
    this.cls('hud', 'off', !on);
    this.score(me);
    this.death(me);
    const { busy, end } = this.overlay.medals;
    this.sty('toast', 'top', busy ? `calc(${Math.round(end)} * var(--u))` : ''); // the medals have the better place
    this.objective.dom();
    this.countdown();
    this.rewards();
    if (!on || !this.local.it) return;
    this.ammo();
    const L = this.local;
    for (const [id, key, action] of [
      ['ag', 't1', 'grenade'],
      ['at', 't2', 'tactical']
    ]) {
      const own = L.kit[key];
      this.cls(id, 'none', !own);
      if (own) this.ability(id, L.bag[key], own, action, Math.floor(L.bag[key]));
    }
    // a knife out of a kill lies on top of the grenade and is thrown first
    const { spare } = L.bag;
    this.cls('ak', 'none', !(spare >= 1));
    this.cls('ag', 'under', spare >= 1);
    if (spare >= 1) this.ability('ak', 1, L.kit.spare, 'grenade', spare);
    // the bonus of the colour fills up like a grenade until it can happen again
    const { rest } = me.traits;
    this.cls('ac', 'none', !rest);
    if (rest) {
      const col = colourOf(me.kit);
      this.ability('ac', 1 - clamp((me.restT - this.game.time) / rest, 0, 1), col);
      this.sty('ac', '--c', `var(--${col})`);
    }
    const bare = L.bare();
    this.cls('ap', 'none', !bare);
    if (bare) this.ability('ap', 1, 'plate', 'plate');
    this.streaks(me);
  }
  score(me) {
    const G = this.game,
      s = Math.max(0, Math.ceil(G.left));
    this.txt('time', s < Infinity ? `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}` : '');
    this.cls('time', 'hot', s <= 30 && G.phase === 'play');
    if (!me) return;
    let L, R;
    if (G.teamWin) {
      const side = (t, own) => ({ n: G.side(t).name, v: G.teamScore[t], c: G.side(t).color, own });
      L = side(me.team, 1);
      R = side(1 - me.team);
    } else {
      const o = ranking(G).find(p => p !== me);
      L = { n: 'You', v: me.score, c: me.color };
      R = { n: o?.name || '', v: o?.score || 0, c: o?.color || '#888' };
    }
    const full = G.cfg.mode === 'infection' ? Math.max(1, L.v + R.v) : G.mode.limit;
    for (const [k, q] of [
      ['a', L],
      ['b', R]
    ]) {
      this.txt('s' + k, String(q.v));
      this.txt('n' + k, q.n);
      this.sty('b' + k, 'width', Math.min(100, (q.v / full) * 100) + '%');
      this.sty('b' + k, 'background', q.c);
    }
    this.cls('top', 'lead', L.v > R.v);
    this.cls('top', 'trail', L.v < R.v);
  }
  death(me) {
    if ($('dead').hidden || !me) return;
    const s = Math.max(0, me.readyAt - this.game.time);
    const cam = this.game.replay.busy ? this.skip() : '',
      text = me.alive
        ? ''
        : this.game.mode.rounds
          ? `${cam && cam + 'Skip. '}You are out until the next round`
          : cam
            ? cam + 'Skip'
            : s > 0
              ? `Respawn available in ${(Math.ceil(s * 10) / 10).toFixed(1)}`
              : this.local.dead?.went
                ? 'Respawning'
                : `${this.input.hint('jump')} Respawn`;
    const kit = !me.alive && !this.game.gunGame && this.input.hint('loadout');
    this.txt('deadC', text + (kit ? ` <span>${kit} Loadout</span>` : ''), true);
    this.sty('dead', '--p', s ? clamp(1 - s / this.respawn, 0, 1).toFixed(3) : '1');
    if (me.alive || this.game.phase !== 'play') $('dead').hidden = true;
  }
  ammo() {
    const L = this.local,
      w = L.w,
      it = L.it;
    const blade = w.mode === 'blade';
    this.txt('mag', blade ? '' : String(it.mag));
    this.sty('mag', '--w', Math.round(62 + 58 * Math.min(1, it.mag / w.mag)) + '%'); // digits get squeezed as the magazine empties
    this.cls('mag', 'low', !blade && it.mag <= w.mag * 0.25);
    this.txt('res', blade || it.res === Infinity ? '' : String(it.res));
    this.cls('res', 'low', it.res < w.reserve / 2); // from here on the radar shows the boxes
    this.txt('wn', w.name);
    const [what, over] = [
      [STREAKS.drive.name, (L.driveT - L.t) / STREAKS.drive.dur],
      ['Fast reload', (L.quickT - L.t) / QUICK.dur],
      [BONUS.red.name, (L.me.rushT - this.game.time) / RUSH],
      ['', 0]
    ].find(([what, left]) => left > 0 || !what);
    this.txt('ovrT', what);
    this.cls('ammo', 'over', over > 0);
    this.sty('ovr', '--g', Math.min(1, over).toFixed(2));
    const ic = this.icons[L.id];
    if (this.last.wi !== ic) {
      this.last.wi = ic;
      $('wi').src = ic || '';
    }
    const other = L.slots
      .filter(s => s && s !== L.id && WEAPONS[s].mode !== 'blade')
      .map(
        s =>
          `<div>${this.input.hint(SLOTS[L.slots.indexOf(s)], true)}<img src="${this.icons[s] || ''}" alt="${WEAPONS[s].name}"><span>${L.inv[s].mag}${L.inv[s].res === Infinity ? '' : ' / ' + L.inv[s].res}</span></div>`
      )
      .join('');
    this.txt('oth', other, true);
  }
  /** the ladder on the right, a step per streak: its name or what is missing, its key, and beside it a rung per kill on the way there */
  streaks(me) {
    const { need, got, str, run } = me,
      pad = this.input.usingPad,
      now = this.local.readyTier(),
      other = this.local.otherTier(),
      next = need.findIndex(n => run < n);
    this.cls('sts', 'none', !need.length && now < 0);
    for (let i = 0; i < 3; i++) {
      const id = 'st' + i,
        u = got[i] || str[i];
      this.cls(id, 'none', !u);
      if (!u) continue;
      // every streak has its own key; a controller only one for the white plate and one to choose
      const key = pad ? [now === i && 'super', other === i && 'streak'].find(Boolean) : CASTS[i],
        from = need[i - 1] || 0,
        left = need[i] - run;
      let text = '',
        rungs = '';
      if (got[i]) text = `<b>${STREAKS[u].name}</b>`;
      else if (i === next) text = `<span>${left} more kill${left > 1 ? 's' : ''}</span>`;
      for (let n = from; n < (need[i] || 0); n++) rungs += n < run ? '<i class="on"></i>' : '<i></i>';
      this.txt(id, `${text}${key ? this.input.hint(key, true) : ''}<div class="plate">${icon(u)}</div><div class="rungs">${rungs}</div>`, true);
      this.cls(id, 'rdy', !!got[i]);
      this.cls(id, 'key', pad ? i === now : !!got[i]);
      this.cls(id, 'used', !got[i] && left <= 0);
    }
  }
  /** n: how many there are, for what can be counted */
  ability(id, v, picture, action, n) {
    this.txt(id, `<span>${icon(picture)}${n === undefined ? '' : `<b>${n}</b>`}</span>` + (action ? this.input.hint(action, true) : ''), true);
    this.sty(id, '--p', v.toFixed(2));
    this.cls(id, 'rdy', v >= 1);
  }
}
