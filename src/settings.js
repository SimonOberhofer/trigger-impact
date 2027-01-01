// Player settings, kept in localStorage.
import { COLORS, MODES, cleanName } from './game/player.js';
import { readKits } from './game/loadout.js';
import { CUSTOM, cleanRules } from './game/custom.js';
import { mapOf } from './maps/index.js';
import { ACTIONS, KEYSET, RESERVED, moveKeys } from './keys.js';
import { kept } from './storage.js';
import { pick } from './util.js';
const KEY = 'impact',
  OLD = 'nachglut';

const DEFAULTS = {
  name: '',
  named: false, // chosen by the player, not by us
  color: COLORS[1],
  kit: 0, // the loadout in use, one of `kits`
  sens: 1,
  adsSens: 1, // over a plain sight
  scopeSens: 1, // through the scope of the M16 and the AWM
  padSens: 5,
  fov: 100,
  vol: 0.7,
  music: 0.5,
  muteAway: true, // silent while another window or tab is in front
  quality: 'high',
  pace: 1, // a new picture on every, every second, third or fourth refresh of the monitor
  radar: 1.2, // size of the minimap
  showFps: false,
  adsToggle: false,
  crouchToggle: false,
  autoSprint: false,
  invert: false,
  rumble: true,
  shake: 1,
  killcam: true,
  full: true,
  mode: 'ffa', // empty: a different one every round
  bots: 5, // against the computer
  roomBots: 0, // in a room with friends
  skill: 'auto', // against the computer, see `skill` in game/custom.js
  custom: {}, // the last rules of one's own for a room, see game/custom.js; a new room begins with Standard
  mapVote: true, // in a room: everybody chooses the next map (called `vote` while it was off by default)
  map: '', // empty: a different one every round
  keys: {}, // see keys.js
  keyset: KEYSET,
  labels: {}
};
/** what belongs to the computer and not to the player: screen, graphics card, loudspeakers, keyboard. Everything else follows the account */
const HERE = ['vol', 'music', 'quality', 'pace', 'radar', 'showFps', 'full', 'labels'];
/** the settings that follow the player */
export const ofPlayer = S =>
  Object.fromEntries(
    Object.keys(settingsFrom({}))
      .filter(k => !HERE.includes(k))
      .map(k => [k, S[k]])
  );
/** puts settings from elsewhere to use, checked like those from the storage */
export const takeOver = (S, raw) => Object.assign(S, settingsFrom({ ...S, ...ofPlayer({ ...S, ...raw }) }));

/** settings out of anything, wherever it comes from: what is missing, unknown or outdated falls back to the defaults */
export function settingsFrom(raw) {
  const S = { ...DEFAULTS };
  for (const k in DEFAULTS) if (typeof raw[k] === typeof DEFAULTS[k]) S[k] = raw[k];
  if (typeof raw.scopeSens !== 'number') S.scopeSens = S.adsSens; // the two used to be one
  S.custom = cleanRules(raw.custom);
  S.kits = readKits(raw);
  if (!S.kits[S.kit]) S.kit = 0;
  if (![1, 2, 3, 4].includes(S.pace)) S.pace = 1;
  if (!COLORS.includes(S.color)) S.color = DEFAULTS.color;
  if (!mapOf(S.map)) S.map = '';
  if (!CUSTOM.find(c => c.key === 'skill').list.some(([v]) => v === S.skill)) S.skill = DEFAULTS.skill;
  if (S.mode && !Object.hasOwn(MODES, S.mode)) S.mode = DEFAULTS.mode;
  const fits = c => typeof c === 'string' && c.length < 24 && !RESERVED.test(c);
  S.keys = Object.fromEntries(
    Object.entries(S.keys || {}).filter(([a, L]) => Object.hasOwn(ACTIONS, a) && Array.isArray(L) && L.length === 3 && L.every(fits))
  );
  if (raw.keyset !== KEYSET) moveKeys(S.keys, raw.keyset);
  S.keyset = KEYSET;
  S.labels = Object.fromEntries(Object.entries(S.labels || {}).filter(([, c]) => typeof c === 'string' && [...c].length === 1));
  S.name = cleanName(S.name);
  if (raw.named === undefined) S.named = true; // saved before there was a note about it
  S.named &&= !!S.name;
  S.name ||= pick(['Ace', 'Viper', 'Echo', 'Nova', 'Ghost', 'Maverick']);
  return S;
}
export const loadSettings = () => settingsFrom(kept.read(KEY) || kept.read(OLD) || {});
/** nobody has played on this machine yet */
export const neverSaved = () => !kept.read(KEY) && !kept.read(OLD);
export const saveSettings = S => kept.write(KEY, S);
