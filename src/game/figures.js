// What the loadout page says about a thing in numbers. Everything is read from the balance data, so a changed value or a new
// weapon or streak shows up by itself. A line: [name, value in words, length of its bar from 0 to 1, longer is better]
import { AREAS, BLAST, GADGETS, LIFE, STREAKS, THROWS, TIERS, WEAPONS } from '../weapons/data.js';
import { reloadTime } from '../weapons/clips.js';

const num = v => String(+v.toFixed(v < 10 ? 1 : 0)),
  metres = v => `${num(v)} m`,
  seconds = v => `${v.toFixed(v < 1 ? 2 : v < 10 ? 1 : 0)} s`,
  percent = v => `${Math.round(v * 100)} %`;
/** what a hit does to a body, in a few words: see `hit` in WEAPONS */
const EFFECTS = [
  ['push', v => (v < 0 ? 'Pulls closer' : v < 3 ? 'Shoves' : v < 8 ? 'Knocks back' : 'Throws'), v => Math.abs(v) / 11],
  ['slow', ([k]) => `Slows by ${percent(1 - k)}`, ([k]) => 1 - k],
  ['melt', v => `${percent(v - 1)} more to plates`, v => v - 1],
  ['jolt', () => 'Ruins the aim', v => v / 2.5],
  ['halt', () => 'Stops a sprint', v => v]
];
/** small values would hardly show beside the biggest, so the bars grow with the root */
const share = (v, most) => Math.min(1, Math.sqrt(v / most));

const damage = (name, v, n = 1) => [name, n > 1 ? `${n} x ${num(v)}` : num(v), share(v * n, LIFE)],
  range = v => ['Range', metres(v), share(v, 90)],
  blast = b => [damage('Damage', b.dmg), ['Blast radius', metres(b.r), share(b.r, 10)]],
  rate = v => ['Fire rate', `${Math.round(v)} rpm`, share(v, 1100)],
  speed = v => ['Movement', percent(v), Math.min(1, Math.max(0.04, (v - 0.8) / 0.4))];

/** rounds a minute with the trigger held down */
const roundsPerMinute = w => (w.mode === 'burst' ? w.rpm * w.burst : w.mode === 'charge' ? 60 / (60 / w.rpm + w.charge) : w.rpm);

function weapon(id, w) {
  if (w.mode === 'blade')
    return [
      damage('Slash', w.body),
      damage('Slash from behind', w.crit),
      damage('Stab', w.stab.dmg),
      damage('Stab from behind', w.stab.back),
      ['Reach', metres(w.r0), share(w.r0, 4)],
      speed(w.move)
    ];
  const reload = reloadTime(id);
  return [
    ...(w.shot
      ? blast(BLAST[w.shot])
      : [damage('Damage', w.body, w.pellets), damage('Headshot', w.crit, w.pellets), range(w.r0), rate(roundsPerMinute(w))]),
    ['Magazine', w.reserve ? `${w.mag} / ${w.reserve}` : String(w.mag), share(w.mag, 100)],
    ['Reload', seconds(reload), Math.max(0.04, 1 - reload / 5.5)],
    ['Aiming', seconds(w.ads), Math.max(0.04, 1 - w.ads / 0.58)],
    ...EFFECTS.filter(([key]) => w.hit?.[key])
      .slice(0, 1)
      .map(([key, say, size]) => ['On a hit', say(w.hit[key]), Math.min(1, size(w.hit[key]))]),
    ...(w.agile ? [['On the move', 'Just as accurate', 1]] : []),
    ...(w.pierce ? [['Goes through', percent(w.pierce), w.pierce]] : []),
    speed(w.move)
  ];
}
function streak(id, s) {
  const g = GADGETS[id],
    b = Object.values(BLAST).find(b => b.cause === id),
    kills = TIERS[s.tier],
    out = [['Kills in one life', String(kills), kills / TIERS.at(-1)]];
  if (s.dur >= 5) out.push(['Lasts', seconds(s.dur), share(s.dur, 60)]);
  if (s.shells) out.push(['Shells', String(s.shells), share(s.shells, 10)]);
  if (b) out.push(...blast(b));
  if (s.range) out.push(['Called in within', metres(s.range), share(s.range, 90)]);
  if (g) out.push(['Health', String(g.hp), share(g.hp, 660)], damage('Damage', g.dmg), range(g.range), rate(g.rpm));
  if (s.stay) out.push(['Waits for', seconds(s.stay), share(s.stay, 60)]);
  if (s.speed) out.push(speed(s.speed));
  if (s.heal) out.push(['Healing', `${s.heal} a second`, share(s.heal, 40)]);
  if (s.resist) out.push(['Protection', percent(1 - s.resist), 1 - s.resist]);
  return out;
}
function throwable({ ty, cd, speed: fast }) {
  const b = BLAST[ty],
    a = AREAS[b.leaves],
    out = [];
  if (b.r) out.push(...blast(b));
  if (b.direct) out.push(damage(b.r ? 'On somebody' : 'Damage', b.direct + b.dmg));
  if (a?.dmg) out.push(['Damage', `${num(a.dmg / a.every)} a second`, share(a.dmg / a.every, LIFE)]);
  if (b.dazzle)
    out.push(
      ['Blinds for', `up to ${seconds(b.dazzle.time)}`, share(b.dazzle.time, 6)],
      ['Blinds within', metres(b.dazzle.r), share(b.dazzle.r, 30)]
    );
  if (b.stun) out.push(['Slows for', `up to ${seconds(b.stun.time)}`, share(b.stun.time, 6)], ['Radius', metres(b.stun.r), share(b.stun.r, 10)]);
  if (a) out.push(['Radius', metres(a.r), share(a.r, 10)], ['Lasts', seconds(a.dur), share(a.dur, 20)]);
  out.push(['Goes off', b.fuse ? `${seconds(b.fuse)} after it lands` : 'When it hits', b.fuse ? Math.max(0.04, 1 - b.fuse / 1.6) : 1]);
  out.push(['Throwing speed', `${fast} m/s`, share(fast, 40)], ['Comes back after', seconds(cd), Math.max(0.04, 1 - cd / 30)]);
  return out;
}

/** the lines for a weapon, a streak or a grenade */
export const figures = id => (WEAPONS[id] ? weapon(id, WEAPONS[id]) : STREAKS[id] ? streak(id, STREAKS[id]) : throwable(THROWS[id]));
