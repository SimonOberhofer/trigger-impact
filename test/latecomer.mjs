// node test/latecomer.mjs   somebody joins while the best three stand on the podium: sees them with names, awards and the vote, and gets into the next match; also if that one begins before the map of the podium is there (servers as in mp.mjs)
import { ok } from './_page.mjs';
import { closeAll, enter, host, join } from './_room.mjs';
const [H, C, D] = await Promise.all([join('Host'), join('Guest'), join('Late')]);
const code = await host(H);
await H.evaluate(() => Object.assign(NG.game.cfg, { mode: 'tdm', anyMode: false, map: 'depot', rot: 2 }));
await H.click('#bStart');
await H.waitForFunction(() => NG.game.phase === 'play' && NG.game.me?.alive && !NG.game.wait, null, { timeout: 30000 });
/** ends the match, blue ahead, and skips the films; the podium stands for so many seconds */
const end = sec =>
  H.evaluate(sec => {
    const G = NG.game;
    for (const p of G.roster) p.tally['with.awm'] = 3;
    G.teamScore = [5, 2];
    G.left = 0.001;
    G.tickHost(0.01);
    G.endAt = G.time + sec;
    G.nextIn = sec;
    G.replay.stop();
  }, sec);
await end(40);
await enter(C, code);
await C.waitForFunction(() => NG.game.phase === 'end' && NG.game.winners.on, null, { timeout: 20000 });
ok(1, 'whoever comes in at the podium sees it');
const stand = p =>
  p.evaluate(() => {
    const { winners: w, vote, upNext: n } = NG.game;
    return JSON.stringify([w.cast.map(c => [c.id, c.name, c.weapon, c.pts]), w.awards.map(a => [a.id, a.name, a.title, a.n]), n.mode, vote.m]);
  });
ok((await stand(H)) === (await stand(C)), 'the same as everybody else: ' + (await stand(C)));
await C.evaluate(() => (document.getElementById('click').hidden = true));
await C.waitForFunction(() => document.getElementById('finish').classList.contains('in'), null, { timeout: 8000 });
const said = await C.evaluate(() => [NG.menu.banner, document.getElementById('finS').textContent, document.querySelectorAll('#awards li').length]);
ok(said[0] === 'MATCH OVER' && /^Your team (wins|loses)$/.test(said[1]) && said[2] > 0, 'with the result and the awards: ' + said);
ok(await C.evaluate(() => !document.getElementById('vote').hidden), 'and the vote');
await C.evaluate(() => NG.game.req({ k: 'vote', i: 1 }));
await H.waitForFunction(() => Object.values(NG.game.vote.by).includes(1), null, { timeout: 5000 });
ok(1, 'where their voice counts');
await H.evaluate(() => (NG.game.endAt = NG.game.time));
const plays = p => p.waitForFunction(() => NG.game.phase === 'play' && NG.game.me?.alive && !NG.game.winners.on, null, { timeout: 40000 });
await Promise.all([plays(H), plays(C)]);
const where = p => p.evaluate(() => [NG.world.id, NG.game.cfg.map, NG.game.cfg.mode].join());
ok((await where(H)) === (await where(C)), 'then both are in the next match: ' + (await where(C)));

// the match goes on before the third one has the map of the podium
await D.evaluate(() => {
  const G = NG.game,
    step = G.stepLoad,
    on = G.on;
  window.maps = [];
  G.stepLoad = function () {
    if (this.late?.[0].ph !== 'end') step.call(this); // as slow as it gets
  };
  G.on = function (e) {
    if (e.k === 'load') window.waited = !!this.late;
    on.call(this, e);
  };
  const { ui } = G,
    was = ui.onLoad;
  ui.onLoad = l => (l && maps.push(l.map), was(l));
});
await H.waitForFunction(() => !NG.game.wait, null, { timeout: 9000 });
await end(40);
await enter(D, code);
await D.waitForFunction(() => NG.game.late?.[0].ph === 'end', null, { timeout: 20000 }).catch(() => 0);
await H.evaluate(() => (NG.game.endAt = NG.game.time));
await Promise.all([plays(H), plays(D)]);
ok(await D.evaluate(() => window.waited), 'the next match begins while the map of the podium is still worked out');
ok((await where(H)) === (await where(D)), `whoever was too late for it goes straight on: ${await D.evaluate(() => maps.join(', then '))}`);
ok(![H, C, D].some(p => p.errors.length), 'no errors');
await closeAll();
process.exit(process.exitCode);
