// node test/custom.mjs [rules|presets|lobby] [pics]   the rules of one's own: every value of every setting does what it says, for the player and for bots, what comes from the network is checked, and the row and the page in the lobby; pics: -> /tmp/custom_*.jpg
import { readFileSync, readdirSync } from 'node:fs';
import { ok, open, ROOT } from './_page.mjs';
import { BANNABLE, CUSTOM, PRESETS, cleanRules, sameRules, summary } from '../src/game/custom.js';
import { ABILITIES, THROWS, TIERS, TRAITS, WEAPONS } from '../src/weapons/data.js';

const part = name => !['rules', 'presets', 'lobby'].some(q => q !== name && process.argv.includes(q)) || process.argv.includes(name);
// ---------- the table
const keys = CUSTOM.map(c => c.key),
  ids = BANNABLE.flatMap(([, , L]) => L);
ok(
  new Set([...keys, 'ban']).size === keys.length + 1 && new Set(ids).size === ids.length,
  `${keys.length} settings and ${ids.length} things to ban, none twice`
);
for (const { key, std, list } of CUSTOM) {
  const vals = list.map(([v]) => v),
    good =
      vals.includes(std) &&
      new Set(vals.map(String)).size === vals.length &&
      list.every(([v, name, said, does]) => name && (said || v === std) && Object.keys(does || {}).every(t => t in TRAITS));
  if (!good) ok(false, `${key}: a value of Standard, no value twice, words for every other one, numbers that TRAITS has`);
}
const code = readdirSync(ROOT + '/src', { recursive: true })
  .filter(f => f.endsWith('.js'))
  .map(f => readFileSync(`${ROOT}/src/${f}`, 'utf8'))
  .join('\n');
const idle = CUSTOM.filter(c => !c.list.some(l => l[3]) && !code.includes(`custom('${c.key}')`) && !code.includes(`c('${c.key}')`));
ok(!idle.length, 'every setting is read somewhere ' + idle.map(c => c.key));
ok(
  PRESETS.every(([, r]) => Object.keys(r).length === Object.keys(cleanRules(r)).length),
  'presets only hold what exists and is not Standard'
);
ok(
  new Set(PRESETS.map(([, r]) => JSON.stringify(cleanRules(r)))).size === PRESETS.length && !PRESETS.some(([, r]) => sameRules(r, {})),
  'and no two are the same'
);
const junk = JSON.parse(
  '{"guns":"bow","health":100,"speed":"2","pull":0.6,"head":true,"x":1,"__proto__":{"perks":0},"ban":["awm","awm","knife","nothing",{}]}'
);
ok(JSON.stringify(cleanRules(junk)) === '{"pull":0.6,"ban":["awm"]}', 'only what exists comes through: ' + JSON.stringify(cleanRules(junk)));
ok(
  [undefined, null, 7, 'x', [], { ban: 'awm' }, { ban: {} }].every(x => JSON.stringify(cleanRules(x)) === '{}'),
  'and nothing at all is Standard'
);
ok(
  summary({}) === '' &&
    summary({ perks: 0, health: 50 }) === 'No perks · 50 health' &&
    summary({ ban: ['awm'] }) === `No ${WEAPONS.awm.name}` &&
    / · \d+ more$/.test(summary(PRESETS[1][1])),
  'the summary: ' + summary(PRESETS[1][1])
);
ok(
  summary({ friends: 1, head: 1 }, 'ffa') === 'Headshots only' && summary({ perks: 0, ban: ids }, 'gun') === '',
  'it leaves out what does not count in the mode'
);

// ---------- the match
const { b, p } = await open({ w: 1440, h: 810, settings: { bots: 5, map: 'depot', quality: 'medium', roomBots: 3, mode: 'ffa' } });
const js = (f, a) => p.evaluate(f, a);
await js(() => {
  window.__raf = false;
  NG.R.draw = NG.R.render;
  NG.R.render = () => {};
  document.getElementById('bSolo').click();
  NG.show(null);
  document.getElementById('click').hidden = true;
  const { game: G, local: L } = NG,
    keys = {},
    poll = NG.input.poll.bind(NG.input);
  NG.input.poll = () => ({ ...poll(), ...keys });
  window.T = {
    keys,
    run(s, each) {
      for (let i = 0; i < Math.round(s * 60); i++) {
        NG.world.update(1 / 60);
        NG.step(1 / 60, true);
        NG.fx.update(1 / 60);
        NG.hud.draw(1 / 60);
        each?.();
      }
    },
    /** a match with these rules; the bots stand still unless asked for */
    play(rules, mode = 'ffa', think = false) {
      for (const k in keys) delete keys[k];
      G.emit({ k: 'lobby' });
      G.cfg = { ...G.cfg, mode, bots: 5, map: 'depot', rot: 0, rules: NG.rules.cleanRules(rules) };
      G.fillBots();
      G.start();
      G.wait = 0;
      NG.show(null);
      document.getElementById('click').hidden = true;
      const bots = G.roster.filter(q => q.bot);
      for (const q of bots) think ? delete q.brain.update : (q.brain.update = () => {});
      for (let i = 0; i < 50 && (!i || G.roster.some(q => !q.alive)); i++) T.run(0.1);
      for (const q of G.roster) q.safe = 0;
      return [G.me, ...bots];
    },
    /** the next life of q with that loadout */
    life(q, m = {}) {
      Object.assign(q, m);
      if (q.alive) G.kill(q, null, 'fall', false);
      G.spawn(q);
      for (let i = 0; i < 100 && !q.alive; i++) T.run(0.1);
      q.safe = 0;
      return q.kit;
    },
    /** a hit of a on v, and what it took */
    hit(v, a, d, crit = false, w = 'm4') {
      const was = v.hp + v.sh;
      G.damage(v, a, d, crit, w, v.s.p.toArray());
      return was - v.hp - v.sh;
    }
  };
});
const kits = (rules, n = 1) =>
  js(
    ([rules, n]) => {
      const L = T.play(rules),
        out = [];
      for (let i = 0; i < n; i++)
        for (const q of L)
          out.push({
            ...(i ? T.life(q) : q.kit),
            hand: [...NG.local.slots],
            str: q.need.join(' '),
            ids: [...q.str],
            p: q.traits,
            real: [q.p1, q.p2, q.p3].join()
          });
      return out;
    },
    [rules, n]
  );
if (part('rules')) {
  const std = await kits({});
  ok(
    std.every(k => k.pri && k.t1 && k.t2 && k.p1 && k.str === TIERS.join(' ')),
    'Standard: everybody has all of it'
  );
  for (const [guns, test] of Object.entries({
    sniper: w => w.fullScope,
    shotgun: w => /shotgun/i.test(w.type),
    revolver: w => w.type === 'Revolver',
    knife: w => w === WEAPONS.knife
  })) {
    const L = await kits({ guns }, 2),
      all = L.flatMap(k => [k.pri, k.spe]).filter(id => id && id !== 'knife');
    ok(
      L.every(k => test(WEAPONS[k.pri])) &&
        all.every(id => test(WEAPONS[id])) &&
        L[0].hand.includes('knife') &&
        new Set(L[0].hand.filter(Boolean)).size === L[0].hand.filter(Boolean).length,
      `${guns}: ${[...new Set(all.length ? all : ['knife'])]}`
    );
  }
  const dice = await kits({ guns: 'random' }, 4);
  ok(
    new Set(dice.map(k => k.pri)).size > 4 && new Set(dice.filter((_, i) => i % 6 === 0).map(k => k.pri)).size > 1,
    'random: another weapon in every life'
  );
  for (const [nades, slots] of Object.entries({ lethal: [0], tactical: [1], none: [] })) {
    const L = await kits({ nades });
    ok(
      L.every(k => [k.t1, k.t2].filter(Boolean).every(id => slots.includes(ABILITIES[id] ? 1 : THROWS[id].slot))) &&
        L.some(k => k.t1 || k.t2) === !!slots.length,
      `grenades ${nades}: ${[...new Set(L.flatMap(k => [k.t1, k.t2]))].filter(Boolean)}`
    );
  }
  ok(
    (await kits({ perks: 0 })).every(k => !k.p1 && !k.p2 && !k.p3 && k.real.length > 5),
    'no perks, and the loadout of everybody stays as they chose it'
  );
  ok(
    (await kits({ wilds: 0 })).every(k => !k.wild),
    'no wildcards'
  );
  ok(
    (await kits({ streaks: 0 })).every(k => !k.str),
    'no streaks'
  );
  ok(
    (await kits({ steps: 'few' })).every(k => k.str === '2 3 5') && (await kits({ steps: 'many' })).every(k => k.str === '5 10 15'),
    'streaks at 2 3 5 and at 5 10 15'
  );
  const own = std[0],
    ban = [own.pri, own.t1, own.p1, own.ids[0]];
  const less = (await kits({ ban }))[0];
  ok(
    less.pri && less.pri !== own.pri && less.t1 !== own.t1 && !ban.includes(less.p1) && !less.ids.includes(own.ids[0]),
    `banned ${ban}: ${[less.pri, less.t1 || '-', less.p1 || '-', less.ids]} instead`
  );
  const all = (await kits({ ban: ids })).every(k => k.pri === 'knife' && !k.t1 && !k.t2 && !k.p1 && !k.wild && !k.ids.length);
  ok(all, 'with everything banned there is the knife');

  const out = await js(() => {
    const { game: G, local: L } = NG,
      res = [],
      is = (c, t) => res.push([!!c, t]),
      near = (a, b, e = 0.06) => Math.abs(a - b) <= Math.abs(b) * e;
    // ---------- how much one takes
    for (const health of [1, 50, 150, 200]) {
      const [me, A] = T.play({ health });
      A.sh = me.sh = 0;
      const full = me.hp === health && A.hp === health;
      T.hit(A, me, health - 1);
      const left = A.alive && A.hp === 1;
      T.hit(A, me, 1);
      is(full && (health === 1 || left) && !A.alive, `${health} health, for a bot as well`);
    }
    const heals = heal => {
      const L = T.play({ heal }).slice(0, 2);
      for (const q of L) ((q.hp = 10), (q.sh = 0), (q.lastHit = -99));
      T.run(0.5);
      return L.map(q => q.hp - 10);
    };
    const one = heals(1);
    for (const heal of [0, 0.4, 2.5])
    is(heals(heal).every((d, i) => Math.abs(d - one[i] * heal) < 1), `health comes back ${heal} times as fast`); // prettier-ignore
    for (const plates of [0, 2, 6]) {
      const all = T.play({ plates });
      is(
        all.every(q => q.sh === plates * NG.rules.PLATES.hp),
        plates + ' plates'
      );
    }
    for (const refit of ['kills', 'none']) {
      const [me, A, B] = T.play({ refit });
      me.sh = 0;
      T.keys.plate = true;
      T.run(3);
      const byHand = me.sh;
      G.kill(A, me, 'm4', false);
      is(!byHand && me.sh > 0 === (refit === 'kills'), `plates come back: ${refit}`);
      B.sh = 0;
      B.lastHit = G.time - 60;
      delete B.brain.update;
      B.brain.perceive = () => {};
      T.run(2);
      is(B.sh === 0, 'and a bot puts none in');
      delete B.brain.perceive;
    }
    {
      const [me, A, B] = T.play({ head: 1 });
      is(
        !T.hit(A, me, 40) && T.hit(A, me, 40, true) === 40 && !T.hit(me, B, 40) && !T.hit(A, me, 90, false, 'grenade'),
        'headshots only: nothing else does anything'
      );
      is(!B.brain.keen?.(), 'and bots throw nothing');
      G.kill(A, null, 'fall', false);
      is(!A.alive, 'a fall still kills');
    }

    // ---------- how one moves: a line with nothing in the way
    const flat = (() => {
      const me = T.play({})[0],
        V = me.s.p.clone().constructor;
      let best = [0];
      for (const s of G.world.map.spawns)
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * 6.283,
            h = G.world.col.ray(s.p.clone().add(new V(0, 0.5, 0)), new V(-Math.sin(a), 0, -Math.cos(a)), 40)?.dist ?? 40;
          if (h > best[0]) best = [h, a, s.p.clone()];
        }
      return best;
    })();
    const walk = rules => {
      const me = T.play(rules)[0];
      T.life(me, { pri: 'm4' });
      L.mv.reset(flat[2], flat[1]);
      L.yaw = flat[1];
      L.pitch = 0;
      T.keys.z = -1;
      T.run(0.4);
      const from = L.mv.pos.clone();
      T.run(0.5);
      T.keys.z = 0;
      const way = L.mv.pos.distanceTo(from);
      T.run(0.8);
      const floor = L.mv.pos.y;
      let top = 0,
        air = 0;
      T.keys.jump = true;
      T.run(0.05);
      T.keys.jump = false;
      T.run(2, () => ((top = Math.max(top, L.mv.pos.y - floor)), (air += L.mv.grounded ? 0 : 1 / 60)));
      return { way, top, air };
    };
    const usual = walk({});
    for (const speed of [0.85, 1.25, 2]) {
      const { way } = walk({ speed });
      is(near(way, usual.way * speed, 0.08), `speed ${speed}: ${way.toFixed(2)} m instead of ${usual.way.toFixed(2)} m`);
    }
    const low = walk({ pull: 0.6 });
    is(
      low.top > usual.top * 1.4 && low.air > usual.air * 1.3,
      `low gravity: ${low.top.toFixed(1)} m up and ${low.air.toFixed(1)} s in the air, not ${usual.top.toFixed(1)} m and ${usual.air.toFixed(1)} s`
    );

    // ---------- grenades
    const back = again => {
      const [me] = T.play({ again });
      T.life(me, { t1: 'grenade' });
      L.bag.t1 = 0;
      T.run(1);
      return L.bag.t1;
    };
    const pace = back(1);
    for (const again of [0, 0.5, 2]) is(near(back(again), pace * again, 0.03), `grenades come back ${again} times as fast`);

    // ---------- the match
    {
      T.play({});
      const { limit, time, back } = G.mode;
      T.play({ score: 1.5, time: 0.5, back: 2 });
      is(
        G.mode.limit === Math.round(limit * 1.5) && G.mode.time === time / 2 && G.mode.back === back * 2,
        `score ${limit} to ${G.mode.limit}, ${time} s to ${G.mode.time} s, back after ${G.mode.back} s`
      );
      is(near(G.left, G.mode.time, 0.05), 'and the clock begins there: ' + G.left.toFixed(0));
      const [me, A] = T.play({ back: 0.3, killcam: 0 });
      G.kill(me, A, 'm4', false);
      is(L.dead?.cam === 'over', 'no killcam');
      T.run(back * 0.3 + 0.1);
      G.handle(me.id, { k: 'go' });
      T.run(0.1);
      is(me.alive, 'and back in the match right after the short wait');
      T.play({ score: 0.5 });
      const goal = G.mode.limit;
      me.score = goal - 1;
      G.me.score = goal - 1;
      G.kill(
        G.roster.find(q => q.bot && q.alive),
        G.me,
        'm4',
        false
      );
      T.run(0.1);
      is(G.phase === 'end', `with half the score the match is over at ${goal}`);
    }
    // ---------- friends
    for (const friends of [0, 1]) {
      const [me, ...bots] = T.play({ friends }, 'tdm'),
        F = bots.find(q => q.team === me.team),
        E = bots.find(q => q.team !== me.team);
      me.score = 3;
      G.teamScore[me.team] = 3;
      const took = T.hit(F, me, 30);
      is(
        took === (friends ? 30 : 0) && T.hit(E, me, 30) === 30,
        friends ? 'friendly fire: the own side takes it as well' : 'without friendly fire nothing happens to the own side'
      );
      if (!friends) continue;
      const pts = me.pts;
      T.hit(F, me, 500);
      is(
        !F.alive && me.score === 2 && G.teamScore[me.team] === 2 && !(me.pts > pts) && !me.k,
        'who kills one of the own side loses a point and gets nothing'
      );
      const at = E.s.p.clone();
      is(E.brain.beside(at, 3) && G.harms(me, F) && !G.harms(me, me), 'bots know who stands beside the target');
    }
    // ---------- what one sees
    const dots = radar => {
      const [me, A] = T.play({ radar });
      A.s.p.copy(me.s.p).x += 5;
      A.spotT = G.now();
      const n = () => {
        let c = 0;
        const x = new Proxy(
          {},
          { get: (_, k) => (k === 'canvas' ? {} : (...a) => (k === 'arc' && a[2] < 12 && c++, { addColorStop() {} })), set: () => true }
        );
        NG.hud.overlay.radar.draw(x, { W: 1440, H: 810, u: 1 }, me);
        return c;
      };
      A.alive = false;
      const none = n();
      A.alive = true;
      const loud = n() - none;
      G.radarOf = () => 'uav';
      const flown = n() - none;
      delete G.radarOf;
      return [loud, flown].join(' ');
    };
    const seen = ['loud', 'uav', 'never'].map(dots).join();
    is(seen === '1 5,0 5,0 0', 'on the minimap when loud and with a UAV: Standard both, then only with a UAV, then never: ' + seen);
    // ---------- RPG and bots
    for (const heavy of [1, 0]) {
      const [me, A] = T.play({ heavy });
      G.powerN = 0; // the RPG comes first, then the core
      G.heavyAt = 0.01;
      G.matchT = 1;
      T.run(0.1);
      const lies = [...G.picks.values()].some(q => q.y === 'heavy');
      const { inv } = A.brain.body;
      A.brain.body.pickup({ y: 'crate' });
      is(lies === !!heavy && !!inv.rpg === !!heavy, heavy ? 'the RPG lies on the map' : 'no RPG, not even out of a crate');
    }
    for (const skill of ['easy', 'hard', 'mixed']) {
      const [, ...bots] = T.play({ skill }),
        L = bots.map(q => G.skillOf(q));
      is(skill === 'mixed' ? new Set(L).size > 2 : L.every(s => s === { easy: 0, hard: 2 }[skill]), `bots ${skill}: ${L}`);
    }
    for (const botuse of ['few', 'guns']) {
      const [, A] = T.play({ botuse });
      let used = 0;
      A.got = ['uav', null, null];
      A.brain.wants = () => (used++, true);
      A.brain.useStreak();
      delete A.brain.wants;
      is(!used, `bots ${botuse}: they keep their streaks to themselves`);
    }
    return res;
  });
  for (const [good, text] of out) ok(good, text);
}
// ---------- whole matches: nothing breaks, and bots get along with it
if (part('presets')) {
  for (const [name, rules] of PRESETS) {
    const r = await js(rules => {
      const L = T.play(rules, 'ffa', true);
      let kills = 0;
      NG.game.me.safe = 1e9;
      T.run(35);
      for (const q of L) kills += q.k;
      return { kills, falls: L.reduce((n, q) => n + q.d, 0) - kills };
    }, rules);
    ok(r.kills > 0 && r.falls <= 1 && !p.errors.length, `${name}: ${r.kills} kills in 35 s, ${r.falls} falls`);
  }
  const ff = await js(() => {
    const L = T.play({ friends: 1 }, 'tdm', true);
    let own = 0;
    const kill = NG.game.kill;
    NG.game.kill = function (v, by, ...a) {
      own += !!by && by !== v && !this.enemy(by, v);
      return kill.call(this, v, by, ...a);
    };
    T.run(60);
    delete NG.game.kill;
    return [own, L.reduce((n, q) => n + q.k, 0)];
  });
  ok(ff[0] <= ff[1] / 4, `friendly fire: ${ff[0]} of the own side and ${ff[1]} enemies killed by bots in a minute`);
}
// ---------- the lobby
if (part('lobby')) {
  await js(() => {
    window.__raf = true;
    window.__f && requestAnimationFrame(window.__f);
    NG.game.emit({ k: 'lobby' });
    NG.net.role = 'host';
    NG.net.code = 'K7PQ2M';
    NG.S.custom = {};
    NG.game.setRules({ mode: 'ffa', anyMode: false, bots: 3, rules: {} });
    NG.menu.show('lobby');
    NG.ui.lobby();
  });
  const pic = name =>
    process.argv.includes('pics') && p.waitForTimeout(700).then(() => p.screenshot({ path: `/tmp/custom_${name}.jpg`, quality: 90, type: 'jpeg' }));
  const rules = () => js(() => JSON.stringify(NG.game.cfg.rules));
  const lit = s => p.$$eval(`${s} .on`, L => L.map(q => q.textContent.trim()).join());
  ok((await lit('#cfg .own')) === 'Standard' && !(await p.$('#cfg [data-go=custom]')), 'a room begins with Standard');
  await p.click('#cfg [data-k=rules][data-v=own]');
  ok(await p.isVisible('#custom'), 'Custom opens the page');
  await p.click('#cuL [data-k=perks][data-v="0"]');
  await p.click('#cuL [data-k=health][data-v="150"]');
  await p.click('#cuL [data-k=radar][data-v=uav]');
  ok((await rules()) === '{"perks":0,"health":150,"radar":"uav"}', 'every click counts at once: ' + (await rules()));
  ok((await p.$$('#cuL .own')).length === 3, 'what is different is marked');
  await pic('page');
  await p.click('#cuL [data-std=health]');
  ok((await rules()) === '{"perks":0,"radar":"uav"}', 'a click on the name puts it back');
  ok((await p.textContent('#cuL')).includes('Only with two teams'), 'what does not count in the mode says so');
  await p.click('#cuL [data-bans]');
  await p.click('#cuB [data-ban=awm]');
  await p.click('#cuB [data-ban=uav]');
  await p.click('#cuB [data-ban=uav]');
  ok((await rules()) === '{"perks":0,"radar":"uav","ban":["awm"]}', 'a card bans a thing, once more allows it');
  await pic('bans');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400); // the page takes it a moment later
  ok((await p.isVisible('#cuL')) && !(await p.isVisible('#cuB')), 'Escape goes back to the rows');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400); // the page takes it a moment later
  ok(await p.isVisible('#lobby'), 'and to the lobby');
  ok(
    (await lit('#cfg .own')) === 'Custom' &&
      (await p.textContent('#cfg [data-go=custom]')) === `No perks · Minimap only with a UAV · No ${WEAPONS.awm.name}`,
    'which says what is different'
  );
  await pic('lobby');
  await p.click('#lobby [data-go=loadout]');
  await js(() => NG.menu.loadout.open(1));
  const card = await js(() => {
    const L = NG.menu.loadout,
      was = L.kit.spe,
      text = [...document.querySelectorAll('#loadout .card')].filter(q => /Banned/.test(q.textContent)).map(q => q.textContent);
    L.equip('awm');
    return [text.length, L.kit.spe === was || was === 'awm'];
  });
  ok(card[0] === 1 && card[1], 'the loadout says so, and does not take it');
  await pic('loadout');
  await js(() => NG.show('lobby'));
  await p.click('#cfg [data-k=rules][data-v=""]');
  ok((await rules()) === '{}', 'back to Standard with one click');
  await p.click('#cfg [data-k=rules][data-v=own]');
  ok((await rules()) === '{"perks":0,"radar":"uav","ban":["awm"]}', 'and back to the own rules with the next');
  for (const i of PRESETS.keys()) {
    await p.click(`#cuP [data-v="${i}"]`);
    if ((await lit('#cuP')) !== PRESETS[i][0]) ok(false, 'preset ' + PRESETS[i][0]);
  }
  await p.click('#cuR');
  ok((await rules()) === '{}' && (await p.isDisabled('#cuR')), 'Reset puts back all of it');
  await js(() => (NG.menu.custom.put({ head: 1, ban: ['uav'] }), (NG.game.isHost = false), NG.ui.lobby(), NG.menu.custom.draw()));
  const guest = await js(() => [
    document.querySelectorAll('#cuL [data-k]:is(button), #cuL [data-std]').length,
    document.getElementById('cuH').textContent,
    document.getElementById('cuR').hidden
  ]);
  ok(!guest[0] && guest[1] && guest[2], 'a guest can read it and change nothing: ' + guest[1]);
  await js(() => NG.menu.custom.open(true));
  await js(() => document.querySelector('#cuB [data-ban=awm]').click());
  ok((await rules()) === '{"head":1,"ban":["uav"]}', 'not even on the cards');
}
ok(!p.errors.length, 'no errors');
await b.close();
