// node test/finish.mjs [pics]   the end of a match: who gets which award, then final kill, Play of the Game and podium in this order, the panels beside it, the vote, and the next match; pics: one picture of each -> /tmp/f_*.jpg
import { ok, open, run, solo } from './_page.mjs';
import { Replay } from '../src/replay.js';

// Guest packets can arrive together even when two different players made the kills.
const last = { e: { b: 2 }, kill: 10, from: 6 },
  highlight = { e: { b: 1 }, kill: 10, from: 8 };
ok(
  Replay.prototype.programme.call({ final: last, next: highlight }, true).length === 2 && highlight.from === 8,
  'two kills in one frame keep both films'
);
ok(Replay.prototype.programme.call({ final: last, next: { ...last } }, true).length === 1, 'one event still plays once');
const PICS = process.argv.includes('pics');
const { b, p } = await open({ w: 1440, h: 810, settings: { quality: PICS ? 'high' : 'low', bots: 5, map: 'blossom', killcam: false } });
const get = (f, a) => p.evaluate(f, a);
const until = async (cond, sec) => {
  for (let t = 0; t < sec; t += 0.1) {
    if (await get(c => new Function('G', 'NG', `return ${c}`)(NG.game, NG), cond)) return true;
    await run(p, 0.1, '', false);
  }
  return false;
};
/** what plays after a moment with the frames of the game itself; the file has no music beside it, so a silent piece stands in */
const music = async () => {
  await get(() => {
    const { ctx, tunes } = NG.sound;
    tunes.ready.menu ||= ctx.createBuffer(1, ctx.sampleRate * 97, ctx.sampleRate);
    tunes.ready.replay ||= ctx.createBuffer(1, ctx.sampleRate * 20, ctx.sampleRate);
    NG.R.render = () => {}; // drawing in software would keep the page busy for a long time afterwards
    window.__raf = true;
    window.__f && requestAnimationFrame(window.__f);
  });
  await p.waitForTimeout(500);
  return get(() => {
    window.__raf = false;
    delete NG.R.render;
    const { tunes, hushed } = NG.sound;
    return tunes.now ? tunes.name + (hushed > 0.9 ? ' alone' : '') : null; // the background of the map is gone under it
  });
};
/** a picture of the page as it is, with every animation done */
const shot = async name => {
  if (!PICS) return;
  await run(p, 1 / 60);
  await get(() => document.getAnimations().forEach(a => a.effect.getComputedTiming().iterations !== Infinity && a.finish()));
  await p.screenshot({ path: `/tmp/f_${name}.jpg`, type: 'jpeg', quality: 88 });
};
// Keyboard input is injected below. A headless browser can deny pointer lock after the first frame.
await get(() => (NG.input.lock = async () => true));
await solo(p);
if (!PICS) await get(() => (NG.R.gl.domElement.style.display = 'none')); // showing it takes a machine without a graphics card longer than everything else
await run(p, 0.5, '', false);
await get(() => {
  const S = NG.game.sound,
    play = S.play.bind(S);
  window.heard = [];
  S.play = (n, o) => (heard.push(n), play(n, o));
});

// ---------- awards
const awards = await get(() => {
  const G = NG.game,
    R = G.roster,
    was = R.map(q => [q, q.bot, q.tally]),
    give = (bots, tallies) => {
      R.forEach((q, i) => Object.assign(q, { bot: bots[i], tally: tallies[i] || {}, k: 0, a: 0, d: 0, dmg: 0 }));
      return G.awards().map(([id, t, n]) => [R.findIndex(q => q.id === id), t, n]);
    },
    A = [false, false, false, true, true, true],
    out = {
      // the first is best at two things, the second only at one of them after that
      each: give(A, [{ head: 9, far: 80 }, { far: 60, falls: 3 }, {}, { nades: 20 }, { streaks: 5 }, {}]),
      full: give(Array(6).fill(false), [{ head: 9 }, { head: 8 }, {}, {}, {}, {}]),
      tie: give(A, [{ falls: 2 }, { falls: 2 }, {}, {}, {}, {}])
    };
  R[1].k = 4;
  out.some = G.awards().find(([id]) => id === R[1].id);
  for (const [q, bot, tally] of was) Object.assign(q, { bot, tally, k: 0 });
  return out;
});
const who = L => L.map(a => a[0]);
ok(
  new Set(who(awards.each)).size === awards.each.length && new Set(awards.each.map(a => a[1])).size === awards.each.length,
  'one award each, and nothing twice'
);
ok(
  [0, 1, 2].every(i => who(awards.each).includes(i)),
  'every player has one: ' + JSON.stringify(awards.each)
);
ok(who(awards.each).includes(3) && who(awards.each).includes(4), 'bots fill the places that are free');
ok(awards.full.length === 6 && awards.full.find(a => a[0] === 0)[1] === 'head', 'six players, six awards, the headshots go to who has most');
ok(!awards.tie.some(a => a[1] === 'falls'), 'nobody is the best with the same number as somebody else');
ok(awards.some[1] === 'kills' && awards.some[2] === 4, 'without anything special the kills count');

// ---------- the counting itself
const tally = await get(() => {
  const G = NG.game,
    [A, B] = G.roster.filter(q => q.bot);
  for (const q of [A, B]) q.alive || G.spawn(q);
  A.tally = {};
  G.kill(B, A, 'awm', true);
  G.spawn(B);
  G.kill(B, A, 'knife', false);
  G.spawn(B);
  B.tally = {};
  G.kill(B, null, 'fall', false);
  G.spawn(B);
  return { head: A.tally.head, hands: A.tally.hands, falls: B.tally.falls, gun: A.tally['with.awm'] };
});
ok(tally.head === 1 && tally.hands === 1 && tally.falls === 1 && tally.gun === 1, 'headshots, knife and falls are counted: ' + JSON.stringify(tally));

/** ends the match; `late`: seconds between the best kills and the last one, 0: the best is the last, null: time runs out */
const finish = async late => {
  await get(() => {
    const G = NG.game;
    for (const q of G.players.values()) if (q.brain) q.brain.update = () => {}; // nobody disturbs
    G.wait = 0;
    G.me.safe = 99;
  });
  await run(p, 3, '', false);
  // three in a row by one of them
  for (let i = 0; i < 3; i++) {
    await get(i => {
      const G = NG.game,
        [A, ...L] = G.roster.filter(q => q.bot);
      if (!A.alive) G.spawn(A);
      if (!L[i].alive) G.spawn(L[i]);
      G.kill(L[i], A, 'm4', true);
    }, i);
    await run(p, 0.6, '', false);
  }
  if (late) {
    await run(p, late, '', false);
    await get(() => {
      const G = NG.game,
        [A, B] = G.roster.filter(q => q.bot);
      for (const q of [A, B]) q.alive || G.spawn(q);
    });
    await run(p, 2, '', false);
  }
  return get(late => {
    const G = NG.game,
      [A, B, C] = G.roster.filter(q => q.bot),
      kinds = (window.kinds = []),
      play = G.replay.play;
    G.replay.play = function (c) {
      kinds.push(c.kind);
      return play.call(this, c);
    };
    if (late === null) G.left = 0.001;
    else {
      const [k, v] = late ? [B, A] : [A, C];
      for (const q of [k, v]) q.alive || G.spawn(q);
      if (late) G.matchT = 150;
      k.score = G.mode.limit - 1;
      G.kill(v, k, 'awm', true);
      if (G.phase === 'play') G.checkEnd(true);
    }
    window.over = { at: G.time, s: late === null ? 0 : G.nextIn };
    return G.phase;
  }, late);
};

await get(() => {
  const W = NG.game.winners,
    build = W.build;
  W.build = function () {
    const t = performance.now();
    build.call(this);
    window.built = performance.now() - t;
  };
});
// ---------- the last kill is not the best one: both are shown
ok((await finish(9)) === 'end', 'the match ends with a kill');
await run(p, 0.6);
await shot('result');
ok((await music()) === null, 'no music of the menu over the films');
ok(await until('G.replay.clip?.kind === "final"', 3), 'first the final kill');
ok(await get(() => /Final Kill/i.test(document.getElementById('cam').textContent)), 'it says so');
const lead = await get(() => NG.game.replay.final.kill - NG.game.replay.final.from);
ok(lead > 3, `it starts ${lead.toFixed(1)} s before the kill`);
await until('G.replay.t > G.replay.clip.kill - 0.06', 8);
ok(await get(() => NG.game.replay.grip > 0.8), 'in slow motion');
await shot('final');
ok(
  (await until('G.replay.sting > 0', 6)) && /Play of.*the Game/.test(await get(() => document.getElementById('slashT').textContent)),
  'the next one is announced'
);
ok(await until('G.replay.clip?.kind === "best"', 1.2), 'then the Play of the Game');
ok(await get(() => NG.game.replay.outside), 'which begins with a look at who did it');
await run(
  p,
  1.9,
  `const { replay: r } = NG.game, { av } = r.ghosts.get(r.clip.by), p = r.star.p.clone();
   av.g.updateMatrixWorld();
   (window.walk ||= []).push({ p, feet: ['ftL', 'ftR'].map(n => av.b[n].getWorldPosition(p.clone())) });`,
  false
);
const came = await get(() => {
  const way = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    firm = (q, i) => q.feet[i].y - q.p.y < 0.085;
  let slid = 0;
  walk.slice(1).forEach((q, k) => [0, 1].forEach(i => firm(q, i) && firm(walk[k], i) && (slid += way(q.feet[i], walk[k].feet[i]))));
  return { way: way(walk[0].p, walk.at(-1).p), slid };
});
ok(came.way > 1.5, `and comes walking, ${came.way.toFixed(1)} m`);
ok(came.slid < 0.05 * came.way, `on feet that do not slide: ${(came.slid * 100).toFixed(0)} cm`);
await run(p, 1 / 60);
ok(await get(() => (d => d > 0.8 && d < 3.5)(NG.game.replay.star.p.distanceTo(NG.R.camera.position))), 'until it is close before the camera');
await shot('hero');
ok((await music())?.startsWith('replay'), 'the best play has its own score');
await until('!G.replay.hero', 3);
await until('G.replay.t > G.replay.clip.kill - 0.02', 12);
await run(p, 0.15);
await shot('best');
ok(await until('!G.replay.busy', 8), 'the films end');
ok((await get(() => heard.filter(n => n === 'slowdown').length)) === 2, 'each film slows down with a sound');
ok(await get(() => (heard.length = 0) || NG.game.winners.on), 'and there is the podium');
const start = await get(() => window.built);
ok((await music()) === 'menu alone', 'with the music of the menu');
ok(start < 120, `without a hitch: ${start.toFixed(0)} ms`);
await run(p, 0.6);
ok(await get(() => !document.getElementById('finish').hidden && !document.getElementById('finish').classList.contains('in')), 'at first alone');
ok((await get(() => [...document.querySelectorAll('#plates > div')].filter(d => !d.hidden).length)) === 3, 'three names');
await shot('podium');
/** the headline before, during and after a look at the pause menu; meanwhile runs while it is open */
const paused = meanwhile =>
  get(f => {
    const { menu } = NG,
      out = [menu.title.word];
    NG.show('pause');
    new Function('NG', f)(NG);
    out.push(menu.title.word);
    NG.show(null);
    return [...out, menu.title.word].join();
  }, meanwhile);
const said = await get(() => NG.menu.banner);
ok(['VICTORY', 'DEFEAT'].includes(said) && (await paused('')) === `${said},PAUSED,${said}`, `a pause at the podium leaves ${said} as it was`);
ok((await paused('NG.menu.announce("DRAW")')) === `${said},PAUSED,DRAW`, 'a result that comes during the pause waits for its end');
await get(said => NG.menu.announce(said), said);
await run(p, 2.4);
ok(await get(() => document.getElementById('finish').classList.contains('in')), 'after two seconds awards and the next match come in');
const panel = await get(() => ({
  awards: document.querySelectorAll('#awards li').length,
  mode: document.getElementById('nextH').textContent,
  map: document.getElementById('nextM').textContent,
  up: NG.game.upNext
}));
ok(panel.awards > 0 && panel.awards <= 6 && panel.mode && panel.map, `awards: ${panel.awards}, next: ${panel.mode}`);
await shot('awards');
await paused('NG.finish.draw(false, false)'); // coming back must not sound the awards again
const left = await get(() => NG.game.nextIn);
const podium = left + (await get(() => NG.game.winners.t));
ok(Math.abs(podium - 9) < 1.25, `podium including time spent reading awards: ${podium.toFixed(1)} s`);
await get(() => (NG.game.upNext.mode = 'ffa'));
panel.up.mode = 'ffa'; // so that a kill can end that one too
ok(await until('G.phase === "play"', left + 1), 'the next match starts');
ok(await get(up => NG.world.def.id === up.map && NG.game.cfg.mode === up.mode, panel.up), 'the one that was announced');
ok(await get(() => !NG.game.winners.on && NG.game.players.size > 1), 'the podium is gone');
ok((await music()) === null, 'and its music too');
ok((await get(() => kinds.join())) === 'final,best', 'nothing was shown twice');
ok((await get(() => heard.filter(n => n === 'plate').length)) === panel.awards, 'every award locks in place with one');

// ---------- the last kill is the best one: shown once
await finish(0);
ok((await get(() => NG.game.replay.reel.join())) === 'best', 'a final kill that is the best one is shown once');
await get(() => {
  const S = NG.game.sound,
    play = S.play;
  if (!S.buf.hero) throw Error('Missing replay intro');
  window.cut = heard.length = 0;
  S.play = (n, o) => {
    const v = play(n, o);
    return n === 'hero' ? { stop: () => (window.cut++, v?.stop()) } : v;
  };
});
await until('G.replay.hero', 4);
ok(
  await get(() => heard.includes('hero') && !heard.slice(heard.indexOf('hero')).includes('whoosh2') && !cut),
  'the look at who did it has a sound of its own'
);
await get(() => NG.game.replay.stop());
ok(await get(() => cut === 1), 'which ends when it is skipped');
await get(() => {
  NG.game.upNext.mode = 'ffa';
  NG.game.endAt = NG.game.time;
});
await until('G.phase === "play"', 2);

// ---------- time runs out, with a vote
await get(() => (NG.game.cfg.rot = 2));
await finish(null);
await run(p, 0.1, '', false);
ok((await get(() => NG.game.replay.reel.join())) === 'best', 'no final kill if the time ran out');
await get(() => NG.game.replay.stop()); // straight to the podium
await run(p, 0.1);
await get(() => NG.input.edge.add('Digit2'));
await run(p, 0.1);
ok((await get(() => Object.keys(NG.game.vote.by).length)) === 0, 'no vote before the maps can be seen');
await run(p, 3.2);
await get(() => NG.input.edge.add('Digit2'));
await run(p, 0.1);
ok(await get(() => Object.values(NG.game.vote.by)[0] === 1), 'then the key votes');
await shot('vote');
const pick = await get(() => NG.game.vote.m[1]);
await run(p, 3);
ok(await get(() => NG.finish.gain.done && NG.game.nextIn > 2), 'there is time left after XP');
await get(() => NG.input.edge.add('Space'));
ok(await until('G.phase === "play"', 2), 'the next match starts');
ok((await get(() => NG.world.def.id)) === pick, 'on the map with the most votes');
ok(!p.errors.length, 'no errors');
await b.close();
