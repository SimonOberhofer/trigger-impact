// node test/ledger.mjs [count|queue|match]   what a match leaves behind, or one part alone: counting it through reloads and a new host, the queue with and without an account and in two tabs, one real match
import { chromium } from 'playwright';
import esbuild from 'esbuild';
import { ROOT, ok, open, run, solo } from './_page.mjs';
import { database, supabase } from './_supabase.mjs';
import { xpOf } from '../src/game/levels.js';
const PARTS = ['count', 'queue', 'match'],
  part = n => !PARTS.some(a => process.argv.includes(a)) || process.argv.includes(n),
  /** what a finished match of the tests is worth, see P.match */
  EACH = xpOf({ pts: 2000, done: true, win: true, humans: true }),
  data = await database(),
  S = await supabase(data);

if (part('count') || part('queue')) {
  const { outputFiles } = await esbuild.build({
    stdin: {
      contents: `import { Account } from './src/account.js'; import { Progress } from './src/progress.js'; import { Ledger, uuid } from './src/game/ledger.js';
        import { Player } from './src/game/player.js'; import { settingsFrom } from './src/settings.js'; import { xpOf, startOf } from './src/game/levels.js';
        const P = (window.P = { quiet: true, xpOf, startOf, uuid, drawn: 0 });
        P.a = new Account({ set: settingsFrom({ name: 'Anna', named: true }), quiet: () => P.quiet, free: () => true, take() {}, changed: () => P.p.follow(),
          calm: () => P.p.follow(), parting: () => P.p.sync(true), erased: id => P.p.purge(id) });
        P.p = new Progress({ account: P.a, quiet: () => P.quiet, changed: () => P.drawn++ });
        /** a match as far as the ledger looks at it: me is player 1, 2 is a bot, 3 somebody else */
        P.room = ({ match = 'M1', me = 1, score = {} } = {}) => {
          const G = (P.G = { players: new Map(), myId: me, isHost: true, phase: 'play', wait: 0, match, cfg: { mode: 'ffa', map: 'depot', rules: {} }, replay: { busy: false },
            teamScore: [0, 0], teamWin: false, humans: 1,
            get me() { return this.players.get(this.myId); }, get roster() { return [...this.players.values()]; } });
          for (const id of [me, 2, 3]) G.players.set(id, new Player(id, { bot: id === 2, name: 'P' + id }));
          Object.assign(G.me, score);
          return (P.l = new Ledger({ game: G, progress: P.p }));
        };
        P.kill = (v = 2, more = {}) => { const b = P.G.me; b.k++; b.pts += 100; b.shots += 4; b.hits += 2; P.l.saw({ k: 'kill', b: b.id, v, w: 'm4', m: 1, st: 1, ds: 9, ...more }); };
        P.play = s => { for (let i = 0; i < s * 10; i++) P.l.step(0.1); };
        /** a finished match out of nothing */
        P.match = more => ({ id: uuid(), at: (P.at = (P.at || Date.now() - 10 * 86400000) + 400000), mode: 'ffa', map: 'depot', secs: 300, won: true, done: true, humans: true, pts: 2000, k: 9, d: 5, a: 1,
          shots: 90, hits: 30, weapons: { m4: [8, 3] }, medals: { headshot: 3 }, ...more });
        P.a.returned(); P.a.start().then(() => (P.ready = true));`,
      resolveDir: ROOT
    },
    bundle: true,
    write: false,
    format: 'iife',
    define: { DEV: 'true', SITE: '""', RELEASE: '"Test version"' },
    external: ['map-pictures']
  });
  S.html = `<body><script>${outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script>`;
  const browser = await chromium.launch(),
    errors = [],
    tabOf = async context => {
      const p = await context.newPage();
      p.on('pageerror', e => errors.push(e.stack));
      await p.goto(S.page);
      await p.waitForFunction('P.ready');
      return p;
    },
    get = (p, js) => p.evaluate(js),
    again = async p => (await p.reload(), p.waitForFunction('P.ready'));

  // ---------- counting
  if (part('count')) {
    const p = await tabOf(await browser.newContext());
    await get(
      p,
      `P.quiet = false; P.room().saw({ k: 'start' }); P.G.wait = 3; P.play(20); P.G.wait = 0; P.play(30); P.G.replay.busy = true; P.play(20); P.G.replay.busy = false;
       P.kill(2, { c: 1 }); P.kill(3, { w: 'knife', c: 1 }); P.G.me.pts += 40; P.l.saw({ k: 'kill', b: 1, v: 1, w: 'fall' }); P.l.saw({ k: 'kill', b: 1, v: 3, w: 'm4', tk: 1 }); P.l.saw({ k: 'kill', b: 3, v: 2, w: 'm4' });`
    );
    let r = await get(p, `P.l.report(true, true)`);
    ok(r.secs === 30, 'neither countdown nor killcam is time played');
    ok(JSON.stringify(r.weapons) === '{"m4":[1,1],"knife":[1,0]}', 'only own kills of enemies, and a stab in the back is no headshot');
    ok(r.medals.headshot === 1 && r.medals.backstab === 1 && r.pts === 240 && r.k === 2, 'medals from the events, points from the scoreboard');
    ok(
      !r.humans && (await get(p, `P.G.humans = 2, P.play(1), P.G.humans = 1, P.play(1), P.l.report(true, true).humans`)),
      'a friend counts, also after leaving'
    );
    // a new host: the same player object, and an init event
    await get(p, `P.l.saw({ k: 'init' }), P.kill()`);
    ok((await get(p, `P.l.report(true, true).k`)) === 3, 'a change of host changes nothing');
    ok((await get(p, `P.G.me.hits = 999, P.l.report(true, true)`)).hits === 12, 'never more hits than shots');
    await get(p, `P.G.me.hits = 6`);
    // the page is reloaded; the seat has kept its score and got an assist meanwhile, shots begin at nothing
    await again(p);
    ok((await get(p, `P.p.totals.modes.ffa.k`)) === 3, 'closing the tab keeps the match');
    await get(
      p,
      `P.quiet = false; P.room({ match: '', score: { k: 3, pts: 380, d: 1 } }).saw({ k: 'init' }); P.play(5); P.kill(); P.G.match = 'M1'; P.play(5)`
    );
    r = await get(p, `P.l.report(true, null)`);
    ok(
      r.k === 4 && r.pts === 440 && r.weapons.m4[0] === 3 && r.shots === 16 && r.secs === 42 && r.humans,
      'back in the same match it goes on, once it is known which one it is'
    );
    ok((await get(p, `P.p.totals.xp`)) === 0, 'and what was put away is no match of its own any more');
    ok((await get(p, `P.p.add(P.l.end(null)).after.modes.ffa.matches + ':' + P.l.end(true)`)) === '1:null', 'the end counts once');
    // a match that is left, and another one after it
    await get(p, `P.room({ match: 'M2' }).saw({ k: 'start' }); P.play(12); P.kill(); P.l.leave(); P.first = P.p.totals`);
    ok((await get(p, `P.first.matches[0].done + ':' + P.first.modes.ffa.matches`)) === 'false:2', 'leaving early gives a report without the end');
    await get(p, `P.room({ match: 'M3' }).saw({ k: 'init' }); P.play(12); P.kill(); P.kill()`);
    ok((await get(p, `P.l.report(true, true).k`)) === 2, 'another match does not go on with it');
    ok((await get(p, `P.p.add(P.l.end(true)).after.modes.ffa.matches`)) === 3, 'both stay');
    ok((await get(p, `P.room().saw({ k: 'start' }), P.play(8), P.kill(), P.l.end(true)`)) === null, 'a few seconds are not a match');
    ok((await get(p, `P.room(), P.G.practice = true, P.l.saw({ k: 'start' }), P.play(60), P.l.end(true)`)) === null, 'nor is the shooting range');
    // for the balance
    const b = await get(
      p,
      `P.room().saw({ k: 'start' }); for (const id of [1, 2, 3]) P.l.saw({ k: 'sp', id }); P.play(20); P.kill(2); P.kill(2, { w: 'grenade' }); P.B = P.l.book.end(1)`
    );
    ok(b.people === 2 && b.bots === 1 && b.secs === 20 && !b.alone, 'the balance knows how many there were');
    ok(b.parts.people.m4.join() === '2,1,0,1' && b.parts.bots.m4.join() === '1,0,2,0', 'and what each weapon has done, people and bots apart');
    ok(b.parts.people.grenade.join() === '2,2,0,1', 'a grenade counts for having it in the loadout');
    ok(!/"(name|code|P\d)/.test(JSON.stringify(b)), 'nobody is named in it');
    ok((await get(p, `P.room().saw({ k: 'init' }), P.play(20), P.l.book.end(1)`)) === null, 'half a match is none for the balance');
    ok((await get(p, `P.room().saw({ k: 'start' }), P.play(20), P.G.isHost = false, P.l.book.end(1)`)) === null, 'and guests leave it to the host');
  }

  // ---------- the queue
  if (part('queue')) {
    const c = await browser.newContext(),
      a = await tabOf(c),
      me = await data.user(),
      other = await data.user(),
      /** as after coming back from Google */
      signIn = (p, id) =>
        p.evaluate(id => {
          const session = { access_token: id, refresh_token: id, token_type: 'bearer', expires_at: Date.now() / 1000 + 3600, user: { id } };
          localStorage.setItem('impact-auth', JSON.stringify(JSON.stringify(session)));
          localStorage.setItem('impact-account', JSON.stringify({ id, at: 0, sent: null }));
          return P.a.sync().then(() => P.p.sync());
        }, id),
      has = async id => (await data.as(id, 'select progress() as out'))[0].out,
      waits = p => get(p, `Object.keys(localStorage).filter(k => k.startsWith('impact-match-')).length`),
      calls = fn => S.calls.filter(x => x.endsWith(fn)).length,
      balances = async () => (await data.db.query('select * from private.balance')).rows;
    const got = await get(a, `P.p.add(P.match())`);
    ok(got.before.xp === 0 && got.after.xp === EACH && got.r.pts === 2000, 'a match says what was before and after it');
    ok((await get(a, `P.p.level.level > 1 && !P.p.canPrestige && P.p.known`)) && !calls('report_match'), 'a guest has a level, and nothing is sent');
    // two tabs of one browser
    const b = await tabOf(c);
    await get(b, 'P.at = Date.now() - 5 * 86400000'); // nobody plays two at once
    await Promise.all([a, b].map(p => get(p, `for (let i = 0; i < 20; i++) P.p.add(P.match({ mode: 'tdm' }))`)));
    await a.waitForTimeout(300);
    ok((await get(a, `P.p.totals.modes.tdm.matches`)) === 40 && (await get(b, `P.p.totals.xp`)) === 41 * EACH, 'two tabs lose nothing of each other');
    // the host of a match without an account
    await get(a, `P.room().saw({ k: 'start' }), P.l.saw({ k: 'sp', id: 1 }), P.play(20), P.kill(), P.p.balance(P.l.book.end(1)), P.p.sync()`);
    ok((await balances()).length === 1 && !calls('report_match'), 'the balance is sent without an account');
    // a match is left, and somebody signs in: everything else goes over
    await get(a, `P.p.add(P.match({ secs: -1 })), P.p.leave(P.match({ at: Date.now(), done: false, won: false }), 'M9', {})`);
    const before = await get(a, `P.p.totals`);
    await Promise.all([signIn(a, me), signIn(b, me)]);
    await get(a, 'P.p.sync()');
    let t = await has(me);
    ok(t.xp === 41 * EACH && t.modes.tdm.matches === 40, 'the first sign-in moves over what the guest had, once');
    ok((await waits(a)) === 1 && t.modes.ffa.matches === 1, 'what is refused does not stand in the way, what was just left waits');
    ok((await get(a, `P.p.totals.xp`)) === t.xp + 2000 && before.xp > t.xp, 'but counts here already');
    await get(a, `P.quiet = false, P.p.add(P.match({ at: Date.now() - 3600000 }))`);
    const n = S.calls.length;
    await get(a, `P.p.sync()`);
    ok(S.calls.length === n, 'nothing is sent during a match');
    S.down = true;
    await get(a, `P.quiet = true, P.p.sync()`);
    ok((await waits(a)) === 2, 'nothing is lost without an answer');
    ok((await get(a, `P.p.rise()`)) === false, 'and nobody starts over');
    await get(a, `P.a.signOut()`);
    ok(
      (await get(a, `P.p.totals.xp + ':' + P.p.id + ':' + localStorage.getItem('impact-progress')`)) === '0:null:null',
      'signed out the guest begins at nothing'
    );
    S.down = false;
    await get(a, `P.p.add(P.match({ mode: 'gun', at: Date.now() - 7200000 }))`);
    await signIn(a, other);
    t = await has(other);
    ok(t.modes.gun?.matches === 1 && !t.modes.ffa && (await waits(a)) === 2, 'what waits for one account never goes to another');
    await get(a, `P.a.signOut()`);
    await signIn(a, me);
    ok((await has(me)).xp === 42 * EACH, 'it goes as soon as the right one is back');
    // prestige and card
    await data.db.query('update profiles set xp = $1 where id = $2', [await get(a, 'P.startOf(50)'), me]);
    await get(a, `P.p.looked = -1e9, P.p.sync()`);
    ok(await get(a, `P.p.canPrestige`), 'at the highest level one can start over');
    ok((await get(a, `P.p.rise().then(x => x + ':' + P.p.prestige + ':' + P.p.level.level)`)) === 'true:1:1', 'and does');
    ok((await waits(a)) === 0 && (await has(me)).xp === 0, 'what waited has gone first');
    await get(a, `P.p.wear({ banner: 'plain' }), P.p.wear({ title: 'rookie' }), P.p.sync()`);
    ok(
      JSON.stringify((await has(me)).looks) === '{"title":"rookie","banner":"plain"}' && (await get(a, 'P.p.looks.banner')) === 'plain',
      'the card is saved'
    );
    // Hold the first card upload while another tab edits and starts its own sync.
    await get(
      a,
      `P.send = P.p.ask.bind(P.p);
      P.p.ask = async (...args) => {
        if(args[0] === 'save_looks') await new Promise(resolve => P.release = resolve);
        return P.send(...args);
      };
      P.p.wear({title:'first'}); P.upload = P.p.sync(); true`
    );
    await a.waitForFunction('P.release !== undefined');
    await get(b, `P.p.wear({title:'second'}); P.upload = P.p.sync(); true`);
    await get(a, 'P.release(); P.upload');
    await get(b, 'P.upload');
    ok((await has(me)).looks.title === 'second' && (await get(b, 'P.p.copy.worn')) === 0, 'a late save cannot clear the next card edit');
    // many months as a guest
    const g = await tabOf(await browser.newContext()),
      ms = await get(
        g,
        `for (let i = 0; i < 1010; i++) P.p.add(P.match({ at: 1e12 + i })); const t0 = performance.now(); P.p.sum = null; P.p.totals; performance.now() - t0`
      ),
      size = await get(g, `Object.entries(localStorage).reduce((n, [k, v]) => n + k.length + v.length, 0)`);
    ok((await waits(g)) === 1000 && size < 1e6, `a queue does not grow for ever: ${Math.round(size / 1000)} KB, added up in ${Math.round(ms)} ms`);
    ok(
      await get(
        g,
        `!JSON.stringify(P.p.totals.matches[0]).includes('weapons') && P.p.totals.matches.length === 50 && P.p.totals.matches[0].at === 1e12 + 1009`
      ),
      'the last 50 matches, newest first'
    );
  }
  ok(!errors.length, errors[0] || 'no errors');
  await browser.close();
  S.html = null;
}

// ---------- a real match against bots, with a server for the balance
if (part('match')) {
  const { b, p } = await open({ level: null, url: S.page, w: 320, h: 180, settings: { name: 'Anna', mode: 'ffa', bots: 3, killcam: false } });
  await p.evaluate(() => (NG.R.render = () => {}));
  await solo(p);
  await run(p, 1, '', false);
  // stands out of the way and shoots by asking the host, as a hit does
  await run(
    p,
    40,
    `const G = NG.game, me = G.me, v = G.roster.find(q => q.bot && q.alive);
     if (me.alive) { me.hp = 100; NG.local.mv.pos.set(0, 25, 0); NG.local.mv.vel.set(0, 0, 0); }
     if (i % 60 === 0 && v && me.alive && me.k < 5) { v.safe = 0; me.shots++; me.hits++; G.damage(v, me, 420, true, 'm4', [0, 0, 1], {}); }`,
    false
  );
  const mid = await p.evaluate(() => ({ k: NG.game.me.k, phase: NG.game.phase, gained: NG.finish.gained }));
  await p.evaluate(() => {
    NG.game.left = 0;
    if (NG.game.phase === 'play') NG.game.checkEnd();
  });
  const r = await p.evaluate(() => ({ g: NG.finish.gained, k: NG.game.me.k, pts: NG.game.me.pts, d: NG.game.me.d, from: NG.game.me.from }));
  console.log('  ', JSON.stringify(mid), JSON.stringify(r.g?.r));
  ok(mid.phase === 'play' && !mid.gained && r.k > 0, 'nothing about XP while it runs');
  ok(
    r.g?.r.k === r.k && r.g.r.pts === r.pts && r.g.r.d === r.d && r.g.r.weapons.m4[0] === r.k && r.g.r.weapons.m4[1] === r.k,
    'the report says what the scoreboard says'
  );
  ok(r.g?.r.done && !r.g.r.humans && r.g.after.xp > 0 && r.g.r.medals.headshot === r.k, 'played to the end, alone, with its medals');
  await p.evaluate(() => document.getElementById('bQuit').click());
  ok(await p.evaluate(() => NG.progress.totals.modes.ffa.matches === 1), 'leaving after the end does not count again');
  for (let i = 0; i < 60 && !(await data.db.query('select 1 from private.balance where bots = 3')).rows.length; i++) await p.waitForTimeout(250);
  const { rows } = await data.db.query('select * from private.balance where bots = 3');
  ok(rows.length === 1 && rows[0].alone && rows[0].people === 1 && rows[0].parts.people.m4[1] === r.k, 'one summary for the balance has arrived');
  ok(!p.errors.length, 'no errors');
  await b.close();
}
S.close();
process.exit();
