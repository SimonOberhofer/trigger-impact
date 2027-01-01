// The rules of a match that the host can change in the lobby: one table, and what the match, the page (src/ui/custom.js) and the storage read from
// it. Standard is no rule at all. A new setting is one more line here and the place that reads it with custom(), or `does` if TRAITS has a number for it.
import { BONUS, HEAVY, PERKS, PRIMARY, SPECIAL, STREAKS, THROWS, TIERS, WEAPONS, WILDS } from '../weapons/data.js';
import { pick } from '../util.js';
import { cleanLoadout, lifeOf } from './loadout.js';
import { colourOf } from './perks.js';
import { MODES } from './player.js';
import { LEVELS, RIVAL } from '../botminds.js';
import { clamp } from '../util.js';
import { kept } from '../storage.js';

const TEAMS = { teams: true };
/** where the browser keeps the level of the adaptive difficulty */
const RIVAL_KEY = 'impact-rival';
/**
 * key    name in `cfg.rules`, std: its value in Standard, which is never written down there
 * block  heading on the page, name: of the row
 * list   what there is to choose: [value, button, what the summary says, what it changes in TRAITS]
 * not    modes that have rules of their own for it, teams: only where there are two even ones
 * real   the button in numbers of the mode: (value, { limit, time }) => text
 */
// prettier-ignore
export const CUSTOM = [
  {
    key: 'guns', block: 'Loadout', name: 'Weapons', std: 'own', not: ['gun'],
    list: [['own', 'Own'], ['random', 'Random', 'Random weapons'], ['sniper', 'Snipers', 'Snipers only'], ['shotgun', 'Shotguns', 'Shotguns only'], ['revolver', 'Revolvers', 'Revolvers only'], ['knife', 'Knives', 'Knives only']]
  },
  { key: 'open', block: 'Loadout', name: 'Everything unlocked', std: 0, not: ['gun', 'fight'], list: [[1, 'On', 'Everything unlocked'], [0, 'Off']] },
  {
    key: 'nades', block: 'Loadout', name: 'Grenades', std: 'all', not: ['gun'],
    list: [['all', 'All'], ['lethal', 'Lethal', 'Lethal grenades only'], ['tactical', 'Tactical', 'Tactical grenades only'], ['none', 'Off', 'No grenades']]
  },
  {
    key: 'again', block: 'Loadout', name: 'Grenades come back', std: 1, not: ['gun'],
    list: [[0.5, 'Slow', 'Grenades come back slowly', { toss: 0.5 }], [1, 'Normal'], [2, 'Fast', 'Grenades come back fast', { toss: 2 }], [0, 'Never', 'Each grenade once a life', { toss: 0 }]]
  },
  { key: 'perks', block: 'Loadout', name: 'Perks', std: 1, not: ['gun'], list: [[1, 'On'], [0, 'Off', 'No perks']] },
  { key: 'wilds', block: 'Loadout', name: 'Wildcards', std: 1, not: ['gun'], list: [[1, 'On'], [0, 'Off', 'No wildcards']] },
  { key: 'streaks', block: 'Loadout', name: 'Streaks', std: 1, not: ['gun', 'fight'], list: [[1, 'On'], [0, 'Off', 'No streaks']] },
  {
    key: 'steps', block: 'Loadout', name: 'Kills for streaks', std: 'usual', not: ['gun', 'fight'],
    list: [['few', '2 3 5', 'Streaks at 2, 3 and 5 kills'], ['usual', TIERS.join(' ')], ['many', '5 10 15', 'Streaks at 5, 10 and 15 kills']]
  },
  { key: 'heavy', block: 'Loadout', name: 'Power-ups on the map', std: 1, not: ['gun', 'fight'], list: [[1, 'On'], [0, 'Off', 'No power-ups']] },

  {
    key: 'health', block: 'Players', name: 'Health', std: 100,
    list: [1, 50, 100, 150, 200].map(health => [health, String(health), `${health} health`, { health }])
  },
  {
    key: 'heal', block: 'Players', name: 'Health comes back', std: 1,
    list: [[0, 'Off', 'No healing', { heal: 0 }], [0.4, 'Slow', 'Slow healing', { heal: 0.4 }], [1, 'Normal'], [2.5, 'Fast', 'Fast healing', { heal: 2.5 }]]
  },
  {
    key: 'plates', block: 'Players', name: 'Plates', std: 4,
    list: [0, 2, 4, 6].map(plates => [plates, plates ? String(plates) : 'Off', plates ? `${plates} plates` : 'No plates', { plates }])
  },
  {
    key: 'refit', block: 'Players', name: 'Plates come back', std: 'all',
    list: [['all', 'By hand and kills'], ['kills', 'Kills', 'Plates only for kills', { hand: false }], ['none', 'Off', 'Lost plates stay lost', { hand: false, kill: 0, help: 0, owed: 0, feast: 0 }]]
  },
  { key: 'head', block: 'Players', name: 'Headshots only', std: 0, not: ['gun', 'infection'], list: [[1, 'On', 'Headshots only'], [0, 'Off']] },
  {
    key: 'speed', block: 'Players', name: 'Speed', std: 1,
    list: [[0.85, 'Slow', 'Slow feet'], [1, 'Normal'], [1.25, 'Fast', 'Fast feet'], [2, 'Double', 'Double speed']]
  },
  { key: 'pull', block: 'Players', name: 'Gravity', std: 1, list: [[0.6, 'Low', 'Low gravity'], [1, 'Normal']] },

  {
    key: 'score', block: 'Match', name: 'Score to win', std: 1, not: ['infection'], real: (v, { limit }) => String(scaled(limit, v)),
    list: [[0.5, 'Half', 'Half the score'], [1, 'Normal'], [1.5, 'More', 'Half as much score again'], [2, 'Double', 'Double the score']]
  },
  {
    key: 'time', block: 'Match', name: 'Time', std: 1, real: (v, { time }) => `${+((time * v) / 60).toFixed(1)} min`,
    list: [[0.5, 'Half', 'Half the time'], [1, 'Normal'], [2, 'Double', 'Double the time']]
  },
  { key: 'back', block: 'Match', name: 'Respawn', std: 1, not: ['bomb', 'fight'], list: [[0.3, 'Fast', 'Fast respawn'], [1, 'Normal'], [2, 'Slow', 'Slow respawn']] },
  { key: 'friends', block: 'Match', name: 'Friendly fire', std: 0, ...TEAMS, list: [[1, 'On', 'Friendly fire'], [0, 'Off']] },
  {
    key: 'radar', block: 'Match', name: 'Enemies on minimap', std: 'loud',
    list: [['loud', 'When loud'], ['uav', 'With a UAV', 'Minimap only with a UAV'], ['never', 'Never', 'No enemies on the minimap']]
  },
  { key: 'killcam', block: 'Match', name: 'Killcam', std: 1, list: [[1, 'On'], [0, 'Off', 'No killcam']] },

  {
    key: 'skill', block: 'Bots', name: 'Difficulty', std: 'auto',
    list: [['auto', 'Adaptive'], ...LEVELS.map(l => [l, l[0].toUpperCase() + l.slice(1), `Bots: ${l}`]), ['mixed', 'Mixed', 'Bots: mixed']]
  },
  {
    key: 'botuse', block: 'Bots', name: 'Bots use', std: 'all', not: ['gun'],
    list: [['all', 'Everything'], ['few', 'No streaks', 'Bots without streaks'], ['guns', 'Guns only', 'Bots with guns only']]
  }
];
export const BLOCKS = [...new Set(CUSTOM.map(c => c.block))];
const ROW = Object.fromEntries(CUSTOM.map(c => [c.key, c]));

/** one click for all of it: [name, rules] */
export const PRESETS = [
  ['Guns only', { nades: 'none', perks: 0, wilds: 0, streaks: 0, heavy: 0 }],
  ['Tactical', { streaks: 0, heavy: 0, health: 50, heal: 0.4, plates: 2, radar: 'never', killcam: 0 }],
  ['Headshots', { nades: 'none', streaks: 0, heavy: 0, head: 1 }],
  ['Snipers', { guns: 'sniper', heavy: 0 }],
  ['Revolvers', { guns: 'revolver', nades: 'none', heavy: 0 }],
  ['Knives', { guns: 'knife', nades: 'none', streaks: 0, heavy: 0 }],
  ['Low gravity', { pull: 0.6 }],
  ['Double speed', { speed: 2 }]
];

/** which weapons a choice of `guns` lets in; what is not in here lets in all of them */
const KINDS = { sniper: w => !!w.fullScope, shotgun: w => /shotgun/i.test(w.type), revolver: w => w.type === 'Revolver', knife: () => false },
  STEPS = { few: [2, 3, 5], usual: TIERS, many: [5, 10, 15] };
/** what can be banned one by one: [heading, table, ids]. The knife is always there */
export const BANNABLE = [
  ['Weapons', WEAPONS, [...PRIMARY, ...SPECIAL]],
  ['Grenades', THROWS, Object.keys(THROWS)],
  ['Wildcards', WILDS, Object.keys(WILDS)], // stands beside the grenades
  ['Perks', PERKS, Object.keys(PERKS)],
  ['Streaks', STREAKS, Object.keys(STREAKS)]
];
const BANS = new Map(BANNABLE.flatMap(([, info, ids]) => ids.map(id => [id, info[id].name])));

/** a limit times v, never so low that the first kill ends it */
export const scaled = (limit, v) => (v === 1 ? limit : Math.max(2, Math.round(limit * v)));
/** why a mode leaves a setting out, or nothing if it counts there */
export const unused = ({ not, teams }, mode) =>
  not?.includes(mode) ? `Not in ${MODES[mode].name}` : teams && !MODES[mode]?.team ? 'Only with two teams' : '';

/** only what is in the table and not Standard anyway, in its order; for everything from the network or from storage */
export function cleanRules(raw) {
  const rules = {};
  for (const { key, std, list } of CUSTOM) {
    const v = raw && Object.hasOwn(raw, key) ? raw[key] : std;
    if (v !== std && list.some(([x]) => x === v)) rules[key] = v;
  }
  const ban = Array.isArray(raw?.ban) ? [...BANS.keys()].filter(id => raw.ban.includes(id)) : [];
  if (ban.length) rules.ban = ban;
  return rules;
}
/** cfg as it came from the host, with rules that exist */
export const cleanCfg = cfg => ({ ...cfg, rules: cleanRules(cfg.rules) });
export const sameRules = (a, b) => JSON.stringify(cleanRules(a)) === JSON.stringify(cleanRules(b));

/** what is not Standard in a few words, for `mode` or for any of them; empty if nothing is */
export function summary(rules, mode, most = 4) {
  const L = CUSTOM.filter(c => rules?.[c.key] !== undefined && !(mode && unused(c, mode))).map(c => c.list.find(([v]) => v === rules[c.key])?.[2]),
    { ban = [] } = rules || {};
  if (ban.length && mode !== 'gun') L.push(ban.length > 2 ? `${ban.length} things banned` : `No ${ban.map(id => BANS.get(id)).join(' and no ')}`);
  const said = L.filter(Boolean);
  return said.slice(0, most).join(' · ') + (said.length > most ? ` · ${said.length - most} more` : '');
}

export const Custom = {
  /** what counts in this match for one of the settings */
  custom(key) {
    const { rules, mode } = this.cfg,
      v = rules?.[key];
    if (key === 'ban') return mode === 'gun' || !v ? [] : v;
    return v === undefined || unused(ROW[key], mode) ? ROW[key].std : v;
  },
  /** may anybody have that in this match: a weapon, a grenade, a perk, a wildcard, a streak */
  allows(id) {
    const c = key => this.custom(key);
    if (c('ban').includes(id)) return false;
    if (id === HEAVY || id === 'core') return !!c('heavy');
    if (WEAPONS[id]) return KINDS[c('guns')]?.(WEAPONS[id]) ?? true;
    if (THROWS[id]) return c('nades') === 'all' || c('nades') === ['lethal', 'tactical'][THROWS[id].slot];
    if (PERKS[id]) return !!c('perks');
    if (WILDS[id]) return !!c('wilds');
    if (STREAKS[id]?.air && c('radar') === 'never') return false; // nothing for them to show or to hide
    return !!c('streaks');
  },
  /** does nobody ask for the level of that in this match: on the range, in Gun Game, with everything unlocked, or a weapon where the rules choose them */
  free(id) {
    return this.practice || this.gunGame || !!this.custom('open') || (!!WEAPONS[id] && this.custom('guns') !== 'own');
  },
  /** the numbers of TRAITS that are others for everybody in this match */
  get altered() {
    return Object.assign(
      {},
      ...CUSTOM.map(({ key, list }) => list.find(([v]) => v === this.custom(key))?.[3]),
      !this.allows('dagger') && { spare: 0 }
    );
  },
  /** host: what p carries in the next life. What is not allowed gives way to something that is, or to nothing; the choice of the player stays as it is */
  issue(p) {
    const may = id => this.allows(id),
      any = ids => pick(ids.filter(may)),
      kit = cleanLoadout(this.custom('guns') === 'random' ? { ...p, pri: any(PRIMARY), spe: any(SPECIAL) } : p, may);
    // the only weapon is the first one, and the knife is always there
    if (!kit.pri) [kit.pri, kit.spe] = [kit.spe || 'knife', ''];
    if (!kit.spe && kit.pri !== 'knife') kit.spe = 'knife';
    // three perks of one colour bring something of their own in the place of the tactical grenade, where there are any
    const own = BONUS[colourOf(kit)]?.gives;
    return { ...lifeOf(kit), ...(own && ['all', 'tactical'].includes(this.custom('nades')) && { t2: own }) };
  },
  /** host: the streaks p can earn, [id, kills] */
  ladder(p) {
    const steps = STEPS[this.custom('steps')],
      kit = cleanLoadout(p, id => this.allows(id));
    return ['s1', 's2', 's3'].map((key, i) => [kit[key], steps[i]]).slice(0, this.tiers);
  },
  /** may a do something to b: the enemy, and with friendly fire the own side too. A machine only ever fires at the enemy */
  harms(a, b) {
    return this.enemy(a, b) || (a !== b && !a.owner && !b.owner && !!this.custom('friends'));
  },
  /** how good a bot is, on the scale of LEVELS */
  skillOf(p) {
    const skill = this.custom('skill');
    if (skill === 'mixed') return p.id % LEVELS.length;
    if (skill !== 'auto') return LEVELS.indexOf(skill);
    return this.roster.some(q => !q.bot && !this.enemy(p, q)) ? Math.min(this.rival, RIVAL.mate) : this.rival;
  },
  /** host: the level of the adaptive difficulty */
  get rival() {
    return (this.rivalAt ??= clamp(+(kept.read(RIVAL_KEY) ?? RIVAL.from) || 0, 0, RIVAL.most));
  },
  /** host: b has brought v down. One of them is a person and the other a bot, or it says nothing */
  measure(b, v) {
    if (b.bot === v.bot || b.role || v.role || this.custom('skill') !== 'auto' || this.practice) return;
    this.rivalAt = clamp(this.rival + (v.bot ? RIVAL.win : -RIVAL.lose), 0, RIVAL.most);
    kept.write(RIVAL_KEY, +this.rivalAt.toFixed(2));
  }
};
