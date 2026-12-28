// The road of the levels, as wide as the screen: a block for each level with what it brings, below it the way one has come. What is reached has
// a check mark, the own level stands out in white, and the page begins with it in the middle.
import { LOOKS } from '../game/cards.js';
import { OPENS, TOP_LEVEL, opensAt } from '../game/levels.js';
import { PARTS } from '../game/loadout.js';
import { PERKS, STREAKS, THROWS, WEAPONS, WILDS } from '../weapons/data.js';
import { esc } from '../util.js';
import { $, fill } from './dom.js';
import { icon } from './icons.js';
import { picture } from './loadout.js';

const KIND = new Map([
  [WEAPONS, 'Weapon'],
  [THROWS, 'Grenade'],
  [STREAKS, 'Streak'],
  [PERKS, 'Perk'],
  [WILDS, 'Wildcard']
]);
/** how many blocks a click on an arrow goes on */
const STEP = 4;
/** what each level brings: { kind, name, id, place }, place: where on the player card, for parts of it */
const GIFTS = Array.from({ length: TOP_LEVEL }, () => null);
GIFTS[0] = { kind: 'Everybody', name: 'First loadout', id: 'loadout' };
for (const id of Object.keys(OPENS)) {
  const { info } = PARTS.find(p => p.ids.includes(id)),
    { name, col } = info[id];
  GIFTS[opensAt(id) - 1] = { kind: KIND.get(info), name, id, col };
}
for (const [place, table] of Object.entries(LOOKS))
  for (const [id, { name, by }] of Object.entries(table))
    if (by?.level) GIFTS[by.level - 1] = { kind: place === 'title' ? 'Title' : 'Banner', name, id, place };

export class Road {
  constructor({ sound, hud }) {
    this.hud = hud;
    const road = $('road'),
      go = n => {
        const [a, b] = road.children;
        road.scrollBy({ left: n * STEP * (b.offsetLeft - a.offsetLeft), behavior: 'smooth' });
        sound.ui('move');
      };
    $('roadL').onclick = () => go(-1);
    $('roadR').onclick = () => go(1);
    this.go = go;
    for (const id of ['roadL', 'roadR']) $(id).innerHTML = icon('arrow');
    // the wheel of a mouse only knows up and down
    road.addEventListener(
      'wheel',
      e => {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        e.preventDefault();
        road.scrollLeft += e.deltaY;
      },
      { passive: false }
    );
    road.onscroll = () => this.ends();
  }
  /** an arrow is only there while there is something in its direction */
  ends() {
    const { scrollLeft: x, scrollWidth, clientWidth } = $('road');
    $('roadL').disabled = x < 2;
    $('roadR').disabled = x > scrollWidth - clientWidth - 2;
  }
  /** level: from levelOf(), color: of the player, for the banners */
  draw({ level, into, need }, color) {
    const { icons } = this.hud;
    fill(
      $('road'),
      GIFTS.map(({ kind, name, id, place, col }, i) => {
        const n = i + 1,
          got = n <= level,
          look =
            place === 'banner' ? `<img data-banner="${id}" data-color="${esc(color)}" alt="">` : place ? `<q>${esc(name)}</q>` : picture(id, icons),
          // the way from this block to the next one
          way = n < level ? 100 : n === level && need ? Math.round((into / need) * 100) : 0;
        return (
          `<li class="${n === level ? 'now' : got ? 'got' : ''}"${n === level ? ' aria-current="step"' : ''}${col ? ` data-col="${col}"` : ''}>` +
          `<div>${icon(got ? 'check' : 'lock')}${look}<small>${kind}</small><b>${esc(name)}</b></div>` +
          `<p style="--p:${way}%"><span>${n}</span></p></li>`
        );
      }).join('')
    );
    this.ends();
  }
  /** the own level in the middle */
  center() {
    const road = $('road'),
      now = road.querySelector('.now');
    road.scrollLeft = now.offsetLeft + now.offsetWidth / 2 - road.clientWidth / 2;
    this.ends();
  }
}
