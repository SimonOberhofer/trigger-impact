// A map as a picture with its name and how many players it is made for: the same card on the map screen, in the lobby and in the vote.
import * as PICTURES from 'map-pictures'; // taken and packed by the build, see pictures.mjs
import { addressOf } from '../store.js';
import { esc } from '../util.js';
import { icon } from './icons.js';

const urls = {};
/** address of the picture of a map; the shooting range has none */
export const pictureOf = id => {
  const pic = PICTURES[id];
  return (urls[id] ||= !pic ? '' : pic.file ? addressOf(pic) : URL.createObjectURL(new Blob([pic], { type: 'image/webp' })));
};

/** attrs: what a click means; hint stands before the name, more on the picture */
export const mapCard = ({ id, name, players: [from, to], beta }, attrs, { on = false, hint = '', more = '' } = {}) =>
  `<button class="map${on ? ' on' : ''}" ${attrs}><img src="${pictureOf(id)}" alt=""><span>${hint}<b>${esc(name)}</b><small>${icon('you')}${from}-${to}</small></span>${beta ? '<i>Beta</i>' : ''}${more}</button>`;
