// The loadout page: the five loadouts at the left, everything in the one that is on beside them, and at the right its three perks and the class
// they make. Behind each part is a page with cards for what fits; all perks share one, where a line is a colour and a full line is a class.
// A thing can be looked at up close with its figures. Parts, cards and lines all come from PARTS, EXTRAS and figures(), so new weapons and
// streaks show up by themselves.
// The same page opens from the menu and over the running match, where a single key picks a loadout and leads straight back.
import { esc } from '../util.js';
import { EXTRAS, NAME_LENGTH, PARTS, barOf, groupsOf, kitOf, played, sameLoadout, withPart } from '../game/loadout.js';
import { TOP_LEVEL, isOpen, opensAt } from '../game/levels.js';
import { figures } from '../game/figures.js';
import { colourOf } from '../game/perks.js';
import { ABILITIES, BONUS, PERKS, WEAPONS, WILDS } from '../weapons/data.js';
import { $, replay } from './dom.js';
import { arrive } from './motion.js';
import { icon, pathOf } from './icons.js';
import { badge, crest } from './badges.js';

/** picture of a weapon, a perk on the plate of its colour, or the icon of anything else */
export const picture = (id, icons) =>
  WEAPONS[id] ? `<img src="${icons[id] || ''}" alt="">` : PERKS[id] ? badge(PERKS[id].col, pathOf(id), 'ic') : icon(id);
/** the colours in the order of the page, the parts with the perks, and which of PARTS opens their common page */
const COLOURS = Object.keys(BONUS),
  TRIO = PARTS.filter(p => p.info === PERKS),
  PERKPAGE = PARTS.indexOf(TRIO[0]),
  /** one entry for each page */
  PAGES = PARTS.map((p, i) => i).filter(i => i === PERKPAGE || PARTS[i].info !== PERKS),
  /** the figures that tell two weapons apart at a glance */
  MAIN = ['Damage', 'Fire rate', 'Range', 'Aiming', 'Movement'];

export const HEADING = 'LOADOUT';
/** cards side by side; four of them stay in one line, or the last would be alone in the next */
const cols = n => (n === 4 ? 4 : Math.min(3, n));
/** does it have a model to look at? Everything else has a sentence instead */
const solid = info => info !== PERKS && info !== WILDS;

export class Loadout {
  constructor(menu) {
    const { set, save, sound, game, local, hud, stage, input, title } = menu;
    Object.assign(this, { menu, set, save, sound, game, local, hud, stage, input, title });
    this.told = null; // the loadout the host knows of
    this.quick = false; // opened with its key during a match
    this.slot = -1; // the part of PARTS whose page is open, -1: the overview
    this.seen = null; // what is on display: { part, id }
    this.near = false; // up close, alone on the screen
    const click = (id, data, then) =>
      ($(id).onclick = e => {
        const b = e.target.closest(`[data-${data}]`);
        if (b) then(b.dataset[data], b);
      });
    click('kits', 'kit', i => this.choose(+i));
    click('sum', 'slot', i => this.open(+i));
    click('tabs', 'slot', i => this.open(+i));
    // a click on a card takes the thing, one more leads back, and one on something locked does nothing; where there is nothing to choose, it
    // shows it up close like the button does
    click('load', 'id', (id, b) => {
      const { key } = this.partOf(id);
      if (b.className !== 'look' || !key) this.inspect(id);
      else if (this.kit[key] === id && this.now[key] === id) this.open(-1);
      else this.equip(id);
    });
    click('view', 'by', by => this.turn(+by));
    $('vEq').onclick = () => {
      this.equip(this.seen.id);
      this.inspect(null);
    };
    $('vBack').onclick = () => this.inspect(null);
    for (const type of ['pointerover', 'focusin'])
      $('load').addEventListener(type, e => {
        const b = e.target.closest('[data-id]');
        if (b) this.display(b.dataset.id);
      });
    const name = $('kitN');
    name.maxLength = NAME_LENGTH;
    name.oninput = () => {
      this.kit.name = name.value;
      this.save();
      this.kits();
    };
    name.onkeydown = e => {
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      e.stopPropagation(); // ends the typing, not the page
      name.blur();
    };
    name.onblur = () => {
      this.kit.name = name.value.trim() || `Loadout ${this.set.kit + 1}`;
      this.save();
      this.draw();
    };
  }
  /** what the player has chosen, locked or not */
  get kit() {
    return kitOf(this.set);
  }
  /** and what of it is played */
  get now() {
    return this.carried(this.kit);
  }
  carried(kit) {
    return played(kit, this.level, id => this.free(id));
  }
  /** without anybody who counts, everything is open */
  get level() {
    return this.menu.progress?.level.level ?? TOP_LEVEL;
  }
  /** in the menu the rules of the last match are still there and mean nothing */
  free(id) {
    return this.game.phase !== 'menu' && this.game.free(id);
  }
  /** the level that opens it, 0 if it is open. In a slot that a wildcard opens it takes that one as well */
  shut(id, part) {
    const own = isOpen(id, this.level) || this.free(id) ? 0 : opensAt(id);
    return part?.more?.includes(id) ? Math.max(own, this.shut(this.kit.wild)) : own;
  }
  /** what is on the open page: the part, or all three with a perk, and what belongs to it without a choice */
  get parts() {
    const part = PARTS[this.slot];
    if (this.rows) return TRIO;
    return part ? [part, ...EXTRAS.filter(p => p.on === part.key)] : [];
  }
  /** everything on it, also what a perk bars: one sees why it is not there to take */
  get ids() {
    return this.parts.flatMap(p => this.shown(p));
  }
  shown(part) {
    return groupsOf(part, this.kit).flatMap(g => g.ids);
  }
  /** the page of the perks is wide: its cards say everything, and at the end of each line stands the class it makes */
  get rows() {
    return PARTS[this.slot]?.info === PERKS;
  }
  /** why nobody has it in the match of this room, see game/custom.js; empty if they may */
  banned(id) {
    const G = this.game;
    if (G.phase === 'menu') return '';
    if (WEAPONS[id] && G.custom('guns') === 'random') return 'Random';
    return G.allows(id) ? '' : 'Banned';
  }
  /** why it is not there to take: nobody has it here, or its level has not come */
  closed(id, part) {
    return !!this.banned(id) || !!this.shut(id, part);
  }
  partOf(id) {
    return this.parts.find(p => this.shown(p).includes(id));
  }

  // ---------- the way through the page
  enter(quick) {
    this.quick = quick;
    this.before = { ...this.kit };
    this.open(-1);
  }
  /** tells a player in the middle of a match when the new choice arrives */
  leave() {
    this.inspect(null);
    this.stage.inFrame(null);
    document.body.classList.remove('sum', 'rows');
    $('shI').hidden = true;
    const G = this.game;
    if (G.phase !== 'play' || sameLoadout(this.before, this.kit)) return;
    this.hud.toast(this.kit.name, G.me?.alive && !G.wait && !G.practice ? 'From your next life' : '');
  }
  heading(slot) {
    return slot === PERKPAGE ? 'Perks' : PARTS[slot].name;
  }
  /** the page of a slot, or the overview with -1 */
  open(slot) {
    const last = this.slot;
    if (PARTS[slot]?.info === PERKS) slot = PERKPAGE;
    this.slot = slot;
    document.body.classList.toggle('sum', slot < 0);
    document.body.classList.toggle('rows', this.rows);
    $('show').hidden = slot < 0 || this.rows;
    this.title.set(slot < 0 ? HEADING : this.heading(slot).toUpperCase());
    this.draw();
    if (slot < 0) {
      $('shI').hidden = true;
      this.seen = null;
      if (last < 0) return;
      $('sum').querySelector(`[data-slot="${last}"]`).focus({ preventScroll: true });
      return arrive([$('kits'), $('sum')], { back: true });
    }
    this.stage.inFrame(null);
    $('load').scrollTop = 0;
    $('load').querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    this.display(this.kit[PARTS[slot].key]);
    if (last !== slot) arrive([...(last < 0 ? [$('tabs')] : []), $('load'), $('show')], { back: slot < last });
  }
  /** one step out: from up close to the cards, from the cards to the overview; returns whether there was one */
  up() {
    if (this.inspect(null)) return true;
    if (this.slot < 0 || $('loadout').hidden) return false;
    this.open(-1);
    return true;
  }
  /** one thing alone on the screen, or back to the cards with null; returns whether there was a way back */
  inspect(id) {
    const was = this.near;
    this.near = !!id;
    if (id) this.display(id);
    if (was === this.near) return was;
    this.stage.near(this.near);
    document.body.classList.toggle('near', this.near);
    $('loadout').hidden = this.near;
    $('view').hidden = !this.near;
    this.title.set((this.near ? this.info.name : this.heading(this.slot)).toUpperCase());
    if (this.near) {
      $($('vEq').hidden ? 'vBack' : 'vEq').focus({ preventScroll: true });
      arrive([$('view'), $('show')]);
    } else {
      this.draw();
      arrive([$('tabs'), $('load'), $('show')], { back: true });
      $('load').querySelector(`.look[data-id="${this.seen.id}"]`)?.focus();
    }
    return was;
  }
  /** the next or previous one up close */
  turn(by) {
    this.sound.ui('move');
    const ids = this.ids.filter(id => solid(this.partOf(id).info));
    this.display(ids[(ids.indexOf(this.seen.id) + by + ids.length) % ids.length]);
  }
  /** a key while the page is open; returns whether the page has done its job */
  key(e) {
    const by = { KeyQ: -1, KeyE: 1, ArrowLeft: this.near && -1, ArrowRight: this.near && 1 }[e.code];
    if (by) {
      if (this.near) this.turn(by);
      else {
        this.sound.ui('move');
        const at = PAGES.indexOf(this.slot);
        this.open(PAGES[at < 0 ? (by > 0 ? 0 : PAGES.length - 1) : (at + by + PAGES.length) % PAGES.length]);
      }
      return false;
    }
    const i = +/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1] - 1;
    if (!this.set.kits[i]) return false;
    this.choose(i);
    if (this.quick) while (this.up());
    return this.quick;
  }

  // ---------- the choice
  choose(i) {
    if (!this.set.kits[i]) return;
    this.set.kit = i;
    this.changed();
    if (this.near || this.slot < 0) return;
    this.display(this.kit[PARTS[this.slot].key]);
  }
  step(by) {
    const n = this.set.kits.length;
    this.choose((this.set.kit + by + n) % n);
  }
  equip(id) {
    const part = this.partOf(id),
      { key } = part;
    if (!key || this.kit[key] === id || barOf(id, this.kit) || this.closed(id, part)) return;
    Object.assign(this.kit, withPart(this.kit, key, id));
    this.changed();
  }
  changed() {
    this.save();
    this.sound.ui('equip');
    if (this.game.phase !== 'menu') this.tell();
    this.redraw();
  }
  /** the loadout for the host, who gets it with the name when a room opens or somebody joins, and from tell() whenever it is another one.
      Asks the rules of the room even before its lobby is there */
  mine() {
    return (this.told = played(this.kit, this.level, id => this.game.free(id)));
  }
  tell() {
    const was = this.told,
      kit = this.mine();
    if (!was || !sameLoadout(was, kit)) this.game.req({ k: 'load', ...kit });
  }
  /** the level or the rules of the room may be others: what is played follows, and so does the page if it is open */
  refresh() {
    const { phase, cfg } = this.game;
    if (phase !== 'menu') this.tell();
    const state = JSON.stringify([this.level, phase, cfg.mode, cfg.rules]);
    if (this.state === state) return;
    this.state = state;
    if (this.menu.screen === 'loadout') this.redraw();
  }

  // ---------- looks
  redraw() {
    this.draw();
    if (this.seen) this.panel();
  }
  draw() {
    this.kits();
    if (document.activeElement !== $('kitN')) $('kitN').value = this.kit.name;
    const all = this.slot < 0;
    $('sum').hidden = !all;
    $('kits').hidden = !all;
    $('tabs').hidden = $('load').hidden = all;
    $('sumB').textContent = all ? 'Done' : 'Back';
    if (all) this.overview();
    else this.cards();
    const G = this.game,
      key = this.input.keys.name(this.input.keys.of('loadout')),
      n = this.set.kits.length;
    $('loadH').textContent = !this.quick
      ? `Keys 1 to ${n} switch between your loadouts.${key ? ` During a match ${key} opens this page.` : ''}`
      : `1 to ${n} picks a loadout and takes you straight back.` + (G.me?.alive && !G.wait ? ' It counts from your next life.' : '');
  }
  /** everything that is carried, on one screen. The first weapon stands in its frame as the model, see Stage.inFrame */
  overview() {
    const { kit, now } = this,
      col = colourOf(now),
      focus = document.activeElement?.closest?.('#sum [data-slot]')?.dataset.slot,
      slot = key => {
        const i = PARTS.findIndex(p => p.key === key),
          { info, name, more: extra, moreName } = PARTS[i],
          // a class puts its ability where the tactical grenade was, which stays chosen for the day it is no class any more
          gives = key === 't2' && col && BONUS[col].gives,
          id = gives || now[key],
          { name: what, desc } = gives ? ABILITIES[gives] : info[id],
          perk = info === PERKS,
          say = !solid(info),
          ban = this.banned(id),
          shut = !gives && this.shut(kit[key], PARTS[i]),
          idle = col && WILDS[id]?.opens === 't2',
          note = gives
            ? `${BONUS[col].name}, in place of ${esc(info[now.t2].name)}`
            : idle
              ? `Does nothing beside the ability of the ${BONUS[col].name}.`
              : '',
          line = ban || note || (say || key === 'pri' ? esc(desc) : ''),
          // what it stands in for, and until when
          wait = shut ? `<span class="lk">${icon('lock')}<em>Level ${shut}, ${esc(info[kit[key]].name)}</em></span>` : '';
        return `<button class="slot${say ? ' say' : ''}${perk ? ' perk' : ''}${ban || idle ? ' out' : ''}${gives ? ' gift' : ''}" style="grid-area:${key}" data-slot="${i}"${
          perk ? ` data-col="${info[id].col}"` : gives ? ` data-col="${col}"` : ''
        }>${key === 'pri' ? '<i id="sumG"></i>' : picture(id, this.hud.icons)}<small>${extra?.includes(id) ? moreName : name}</small><b>${esc(what)}</b>${
          line ? `<span>${line}</span>` : ''
        }${wait}${key === 'pri' ? this.main(id) : ''}</button>`;
      };
    $('sum').innerHTML = PARTS.map(p => slot(p.key)).join('') + this.made(col);
    if (focus) $('sum').querySelector(`[data-slot="${focus}"]`).focus({ preventScroll: true });
    this.stage.show(now.pri);
    this.stage.inFrame($('sumG'), this.quick ? 0.25 : 0);
  }
  /** the figures of a weapon that say what it is for */
  main(id) {
    const lines = figures(id).filter(([name]) => MAIN.includes(name));
    return `<div class="main">${lines.map(([name, , v]) => `<u style="--v:${v}"><em>${name}</em></u>`).join('')}</div>`;
  }
  count(col) {
    return TRIO.filter(p => PERKS[this.now[p.key]]?.col === col).length;
  }
  /** the class the three perks make, or how far each of the three is */
  made(col) {
    if (col) return `<div id="made" class="full" data-col="${col}">${this.klass(col)}</div>`;
    const near = COLOURS.find(c => this.count(c) === 2);
    return `<div id="made"><p>${near ? `One more perk of this colour and you are a <b data-col="${near}">${BONUS[near].name}</b>.` : 'Three perks of one colour make a class. It has an ability in place of the tactical grenade.'}</p><div>${COLOURS.map(
      c =>
        `<div class="cl${c === near ? ' near' : ''}" data-col="${c}">${crest(c)}<b>${BONUS[c].name}</b>${this.pips(c)}<span>${icon(BONUS[c].gives)}${ABILITIES[BONUS[c].gives].name}</span></div>`
    ).join('')}</div></div>`;
  }
  pips(col) {
    const n = this.count(col);
    return `<i class="pips" aria-label="${n} of 3">${'<u></u>'.repeat(n)}${'<s></s>'.repeat(3 - n)}</i>`;
  }
  /** everything about a class: its emblem, what always counts, and the ability with its key */
  klass(col) {
    const { name, desc, gives } = BONUS[col],
      { name: what, desc: how, cd } = ABILITIES[gives];
    return `${crest(col)}<h3>${name}</h3>${this.pips(col)}<p>${esc(desc)}</p><div class="gives">${icon(gives)}<b>${this.input.hint('tactical', true)}${what}<em>${cd} s</em></b><span>${esc(how)}</span></div>`;
  }
  /** the page of a part: the way to all the others, and a card for everything that fits */
  cards() {
    const { kit, now, parts } = this;
    $('tabs').innerHTML = PAGES.map(i => {
      const { key, info } = PARTS[i],
        on = i === this.slot,
        perks = i === PERKPAGE,
        col = colourOf(now),
        gives = key === 't2' && col && BONUS[col].gives,
        what = perks ? (col ? BONUS[col].name : 'Mixed') : gives ? ABILITIES[gives].name : info[now[key]].name,
        pic = perks ? TRIO.map(p => picture(now[p.key])).join('') : picture(gives || now[key], this.hud.icons);
      return `<button data-slot="${i}" class="${on ? 'on' : ''}${perks ? ' trio' : ''}"${gives ? ` data-col="${col}"` : ''} aria-pressed="${on}"><small>${this.heading(i)}</small><b>${esc(what)}</b><i>${pic}</i></button>`;
    }).join('');
    const focus = document.activeElement?.closest?.('#load [data-id]'),
      where = focus && `.${focus.className}[data-id="${focus.dataset.id}"]`,
      html = (part, { name, ids }) =>
        `<div class="part" style="--rows:${Math.ceil(ids.length / cols(ids.length))};--cols:${cols(ids.length)}">${name ? `<h2>${name}</h2>` : ''}<div class="lg">${ids.map(id => this.card(part, id)).join('')}</div></div>`,
      [part, ...ones] = parts,
      col = part.key === 't2' && colourOf(now);
    $('load').innerHTML = this.rows
      ? this.grid()
      : (col
          ? `<p class="note" data-col="${col}">${crest(col)}The ${BONUS[col].name} has <b>${ABILITIES[BONUS[col].gives].name}</b> here. Your grenade counts again with other perks.</p>`
          : '') +
        groupsOf(part, kit)
          .map(g => html(part, g))
          .join('') +
        (ones.length ? `<div class="ones">${ones.map(p => html(p, p)).join('')}</div>` : '');
    if (where) ($('load').querySelector(where) || $('load').querySelector(`.look[data-id="${focus.dataset.id}"]`))?.focus();
  }
  /** all perks: one from each column, and three in one line are a class */
  grid() {
    const full = colourOf(this.now);
    return (
      `<div class="grid">${TRIO.map((p, i) => `<h2>${['First', 'Second', 'Third'][i]} perk</h2>`).join('')}<h2>Three in a line</h2>` +
      COLOURS.map(
        c =>
          TRIO.map(p => `<div class="cell" data-col="${c}">${p.ids.filter(id => PERKS[id].col === c).map(id => this.card(p, id)).join('')}</div>`).join('') + // prettier-ignore
          `<div class="class${c === full ? ' full' : ''}" data-col="${c}">${this.klass(c)}</div>`
      ).join('') +
      '</div>'
    );
  }
  card(part, id) {
    const { key, info, alike } = part,
      { kit, now } = this,
      on = !!key && now[key] === id,
      mine = !!key && kit[key] === id,
      name = esc(info[id].name),
      // it is in another slot already, and the two would change places
      other = !on && alike && PARTS.find(p => p.alike === alike && now[p.key] === id),
      ban = !!key && this.banned(id),
      shut = !!key && !ban && this.shut(id, part),
      bar = !!key && barOf(id, kit),
      no = ban || shut || bar,
      // in the place of one that is locked; a click takes it for good
      until = on && !mine && this.shut(kit[key], part),
      say =
        ban ||
        (shut
          ? `${mine ? 'Chosen, level' : 'Level'} ${shut}${icon('lock')}`
          : until
            ? `Until level ${until}`
            : on
              ? icon('check')
              : other
                ? other.name
                : bar
                  ? 'Not with ' + bar
                  : '');
    return `<div data-k="${key}" class="card${on ? (until ? ' on until' : ' on') : ban ? ' off' : shut ? ' off shut' : other ? ' too' : bar ? ' off' : ''}${solid(info) ? '' : ' say'}"><button class="look" data-id="${id}"${key ? ` aria-pressed="${on}"` : ''}${no ? ' aria-disabled="true"' : ''}>${picture(id, this.hud.icons)}<span>${name}</span>${solid(info) ? '' : `<small>${esc(info[id].desc)}</small>`}</button>${say ? `<i class="eq${shut ? ' lk' : ''}">${say}</i>` : ''}${solid(info) ? `<button class="insp" data-id="${id}" aria-label="Inspect ${name}">Inspect</button>` : ''}</div>`;
  }
  kits() {
    const guns = PARTS.filter(p => p.info === WEAPONS);
    $('kits').innerHTML = this.set.kits
      .map((chosen, i) => {
        const kit = this.carried(chosen),
          col = colourOf(kit),
          on = i === this.set.kit;
        return `<button data-kit="${i}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b><kbd>${i + 1}</kbd><span>${esc(chosen.name)}</span></b><em>${guns.map(({ key }) => picture(kit[key], this.hud.icons)).join('')}</em><i>${
          col ? crest(col) : TRIO.map(p => picture(kit[p.key])).join('')
        }</i></button>`;
      })
      .join('');
  }
  /** what is said about the thing on display */
  get info() {
    return this.seen.part.info[this.seen.id];
  }
  /** puts something on the stage and its figures into the panel */
  display(id) {
    const same = this.seen?.id === id;
    this.seen = { id, part: this.partOf(id) };
    this.stage.show(solid(this.seen.part.info) ? id : null);
    this.panel();
    if (same) return;
    replay($('shN'), 'go');
    if (this.near) this.title.set(this.info.name.toUpperCase());
  }
  panel() {
    const { id, part } = this.seen,
      thing = this.info,
      flat = !solid(part.info),
      own = part.key && this.now[part.key],
      chosen = part.key && this.kit[part.key],
      shut = this.shut(id, part),
      rival = own && own !== id && !flat && figures(own),
      lines = flat ? [] : figures(id);
    $('shI').hidden = !flat || this.rows;
    $('shI').innerHTML = flat ? icon(id) : '';
    $('shI').dataset.col = thing.col || '';
    $('shT').textContent =
      thing.type || (thing.col ? `Perk, ${BONUS[thing.col].name}` : part.streak ? `Streak, ${part.name.toLowerCase()}` : part.name);
    $('shN').textContent = thing.name;
    $('shD').textContent = thing.desc;
    $('shL').hidden = !shut;
    $('shL').className = 'lk';
    $('shL').innerHTML = shut
      ? `${icon('lock')}Opens at level ${shut}${chosen === id && own ? `. Until then you play ${esc(part.info[own].name)}` : ''}`
      : '';
    // the same lines stay where they are, so their bars move from one value to the next
    const names = lines.map(l => l[0]).join();
    if (this.lines !== names) $('shB').innerHTML = lines.map(([name]) => `<span>${name}</span><i></i><b></b>`).join('');
    this.lines = names;
    lines.forEach(([name, text, v], i) => {
      const [, bar, value] = [...$('shB').children].slice(i * 3),
        other = rival && rival.find(l => l[0] === name);
      bar.style.setProperty('--v', v);
      bar.style.setProperty('--own', other ? other[2] : 0);
      bar.classList.toggle('mark', !!other);
      value.textContent = text;
    });
    $('shC').hidden = !rival;
    $('shC').textContent = rival ? `${part.info[own].name}, equipped` : '';
    const { ids } = this;
    $('vN').textContent = `${ids.indexOf(id) + 1} / ${ids.length}`;
    $('vEq').hidden = !part.key || !!barOf(id, this.kit) || this.closed(id, part);
    $('vEq').disabled = chosen === id;
    $('vEq').textContent = chosen === id ? 'Equipped' : 'Equip';
  }
}
