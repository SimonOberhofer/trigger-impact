// node test/mpcustom.mjs [broker]   the rules of one's own with guests: they read them in the lobby and cannot change them, they count for whoever is there and for whoever comes in the middle of the match, and nobody sneaks a banned thing in (servers as in mp.mjs)
import { ok } from './_page.mjs';
import { chooseMap, closeAll, enter, host, join } from './_room.mjs';
const [H, C, D] = await Promise.all([join('Hostine'), join('Clemens'), join('Dora')]);
const code = await host(H);
await enter(C, code);
await C.waitForSelector('#lobby:not([hidden])', { timeout: 20000 });
await chooseMap(H, 'depot');
const RULES = { perks: 0, health: 150, speed: 1.25, pull: 0.6, radar: 'never', killcam: 0, ban: ['m4', 'awm', 'grenade'] };
await H.evaluate(rules => {
  document.querySelector('#cfg [data-k=mode][data-v=tdm]').click();
  document.querySelector('#cfg [data-k=rules][data-v=own]').click();
  NG.menu.custom.put({ ...rules, friends: 1 });
  NG.menu.back();
}, RULES);
const same = p => p.waitForFunction(() => NG.game.cfg.rules.health === 150 && NG.game.cfg.rules.ban?.length === 3, null, { timeout: 5000 });
await same(C);
ok(
  await C.evaluate(() => /^No perks · 150 health/.test(document.querySelector('#cfg [data-go=custom]').textContent)),
  'the guest reads in the lobby what is different'
);
ok(
  await C.evaluate(() => {
    document.querySelector('#cfg [data-go=custom]').click();
    const may = document.querySelectorAll('#cuL button[data-k]').length;
    NG.menu.custom.change({ health: 1 }); // as if somebody had tampered with the page
    NG.menu.back();
    return !may;
  }),
  'and has nothing to click'
);
await H.waitForTimeout(400);
ok(await H.evaluate(() => NG.game.cfg.rules.health === 150), 'nobody but the host changes them');
await C.evaluate(() => NG.game.req({ k: 'load', pri: 'm4', spe: 'awm', t1: 'grenade', p1: 'snap' }));
await H.waitForTimeout(200);
await H.evaluate(() => document.getElementById('bStart').click());
const playing = p => p.waitForFunction(() => NG.game.phase === 'play' && !NG.game.wait && NG.game.me?.alive, null, { timeout: 30000 });
await Promise.all([H, C].map(playing));
await H.evaluate(() => {
  for (const q of NG.game.players.values()) if (q.brain) q.brain.update = () => {};
});
/** what somebody has in the hands and is able to, as their own page sees it */
const life = p =>
  p.evaluate(() => {
    const { me } = NG.game,
      { slots, mv } = NG.local;
    return {
      hp: me.hp,
      perks: [me.kit.p1, me.kit.p2, me.kit.p3].filter(Boolean).length,
      has: [...slots, me.kit.t1, me.kit.t2].filter(Boolean),
      tempo: mv.tempo,
      pull: mv.pull,
      custom: NG.game.custom('radar')
    };
  });
const fits = l => l.hp === 150 && !l.perks && !l.has.some(id => RULES.ban.includes(id)) && l.tempo === 1.25 && l.pull === 0.6 && l.custom === 'never';
const c = await life(C);
ok(fits(c), 'they count for the guest: ' + JSON.stringify(c));

// ---------- in the middle of the match
await enter(D, code);
await playing(D);
await D.waitForTimeout(300); // a new life begins with the next picture
const d = await life(D);
ok(fits(d), 'and for whoever comes late: ' + JSON.stringify(d));
ok(
  await D.evaluate(() => NG.game.roster.filter(q => q.alive).every(q => q.traits.health === 150 && q.hp <= 150)),
  'who also sees the others as they are'
);
const ids = await Promise.all([C, D].map(p => p.evaluate(() => NG.game.myId)));
const friendly = await H.evaluate(([a, b]) => {
  const G = NG.game,
    [A, B] = [a, b].map(id => G.players.get(id));
  B.safe = 0;
  B.team = A.team;
  G.emit({ k: 'team', id: b, t: A.team });
  G.kill(B, A, 'm4', false);
  return [A.score, A.k || 0];
}, ids);
await C.waitForFunction(() => /Friendly fire/.test(document.body.textContent), null, { timeout: 4000 });
ok(friendly.join() === '0,0', 'a friend killed is no point, and the page of the guest says what it was');
await D.waitForFunction(() => !NG.game.me.alive, null, { timeout: 4000 });
ok(await D.evaluate(() => !NG.game.replay.clip), 'no killcam for the guest either');
await D.waitForFunction(() => NG.game.time > NG.game.me.readyAt, null, { timeout: 15000 });
await D.evaluate(() => NG.game.req({ k: 'go' }));
await playing(D);
await D.waitForTimeout(300);
const e = await life(D);
ok(fits(e), 'the next life has the same rules: ' + JSON.stringify(e));
ok(![H, C, D].some(p => p.errors.length), 'no errors');
await closeAll();
process.exit(process.exitCode);
