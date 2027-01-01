// node test/account.mjs [sql|sync|menu] [pics]   accounts, or one part alone: who may read and write what in the database, signing in and settings that follow the player, the pages and a match; pics: -> /tmp/ac_*.jpg
import { ROOT, ok, open, solo } from './_page.mjs';
import { chromium } from 'playwright';
import esbuild from 'esbuild';
import { database, supabase } from './_supabase.mjs';
import { look } from './_look.mjs';
import { levelOf, startOf } from '../src/game/levels.js';
const PICS = process.argv.includes('pics'),
  part = n => !['sql', 'sync', 'menu'].some(a => process.argv.includes(a)) || process.argv.includes(n),
  data = await database(),
  { as, user } = data,
  refused = (id, sql, args) => as(id, sql, args).then(() => false, () => true); // prettier-ignore

// ---------- the database
if (part('sql')) {
  const [a, b] = [await user(), await user()],
    SAVE = 'select * from save_profile($1, $2, $3, $4)',
    now = Date.now(),
    save = (id, name, at, settings = { sens: 1 }, color = '#e5484d') => as(id, SAVE, [name, color, settings, at]);
  ok((await save(a, 'Ann', now - 5000))[0].name === 'Ann' && (await save(b, 'Ben', now - 5000))[0].name === 'Ben', 'everybody saves their own row');
  ok((await as(a, 'select name from profiles')).map(r => r.name).join() === 'Ann', 'and sees nobody else');
  ok((await save(a, 'Old', now - 9000))[0].name === 'Ann', 'an earlier change does not replace a later one');
  ok((await save(a, 'Later', now + 1e9))[0].changed <= Date.now() + 1000, 'a clock that is ahead does not win for ever');
  ok(await refused(null, 'select * from profiles'), 'without an account nothing can be read');
  ok((await refused(null, SAVE, ['x', '#e5484d', {}, now])) && (await refused(null, 'select delete_account()')), 'or called');
  ok(await refused(a, `insert into profiles values ($1, 'x', '#e5484d', '{}', 1)`, [await user()]), 'nobody writes past the function');
  ok((await refused(a, `update profiles set name = 'x'`)) && (await refused(a, 'delete from profiles')), 'neither changing nor deleting');
  const late = now + 2e9;
  ok(await refused(a, SAVE, ['x'.repeat(17), '#e5484d', {}, late]), 'a name that is too long is refused');
  ok(
    (await refused(a, SAVE, ['x', 'red', {}, late])) && (await refused(a, SAVE, ['x', '#e5484d', '[]', late])),
    'so are a wrong colour and wrong settings'
  );
  ok(await refused(a, SAVE, ['x', '#e5484d', { x: 'y'.repeat(20001) }, late]), 'and too much of them');
  await as(a, 'select delete_account()');
  const left = (await data.db.query('select id from profiles union select id from auth.users')).rows.map(r => r.id);
  ok(!left.includes(a) && left.includes(b), 'deleting an account takes everything of it, and only of it');
}
const S = await supabase(data),
  me = await user(),
  row = async () => (await data.db.query('select * from profiles where id = $1', [me])).rows[0],
  until = async (f, ms = 10000) => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) if (await f()) return true;
    return false;
  };

// ---------- signing in and keeping both sides the same: the account alone in a page, without the game
if (part('sync')) {
  const { outputFiles } = await esbuild.build({
    stdin: {
      contents: `import { Account } from './src/account.js'; import { settingsFrom, takeOver } from './src/settings.js'; import { kept } from './src/storage.js';
        const S = settingsFrom(kept.read('impact') || { name: window.name, named: true, sens: window.name === 'Anna' ? 2.5 : 1, vol: window.name === 'Anna' ? 0.3 : 0.9 }), P = (window.P = { S, quiet: true, free: true });
        P.save = more => { Object.assign(S, more); kept.write('impact', S); P.a.touched(); };
        P.a = new Account({ set: S, quiet: () => P.quiet, free: () => P.free, take: raw => { takeOver(S, raw); kept.write('impact', S); }, changed() {} });
        P.save(); P.a.returned(); P.a.start().then(() => (P.ready = true));`,
      resolveDir: ROOT
    },
    bundle: true,
    write: false,
    format: 'iife',
    define: { DEV: 'true', SITE: '""' },
    external: ['map-pictures']
  });
  S.html = `<body><script>${outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script>`;
  const browser = await chromium.launch(),
    errors = [],
    /** a computer of its own */
    computer = async name => {
      const p = await (await browser.newContext()).newPage();
      p.on('pageerror', e => errors.push(e.stack));
      await p.addInitScript(n => (window.name = n), name);
      await p.goto(S.page + '#K7PQ2M');
      await p.waitForFunction('P.ready');
      return p;
    },
    signIn = async p => {
      await p.evaluate(() => (P.a.signIn(), (P.ready = false)));
      await p.waitForFunction(() => !location.search.includes('code=') && window.P?.ready, null, { timeout: 15000 });
    },
    get = (p, js) => p.evaluate(js),
    saved = p => p.waitForFunction(() => P.a.signedIn && P.a.state === 'saved', null, { timeout: 15000 }),
    [a, b] = [await computer('Anna'), await computer('Other')];
  ok(!S.calls.length && !(await get(a, 'P.a.signedIn')), 'a guest asks nothing of the database');
  await signIn(a);
  ok(/cancelled/.test(await get(a, 'P.a.trouble')) && !(await get(a, 'P.a.signedIn')), 'who cancels at Google is told so and stays a guest');
  ok(await get(a, `location.hash === '#K7PQ2M' && !/error/.test(location.href)`), 'an invitation survives the way there and back');
  S.who = me;
  await signIn(a);
  await saved(a);
  ok(await get(a, `location.hash === '#K7PQ2M' && !/code=/.test(location.href)`), 'the answer of Google does not stay in the address');
  const r = await row();
  ok(r.name === 'Anna' && r.settings.sens === 2.5, 'the first sign-in saves what was there');
  ok(!('vol' in r.settings) && !('quality' in r.settings), 'what belongs to the computer is not sent');
  await signIn(b);
  await saved(b);
  ok((await get(b, '[P.S.name, P.S.sens, P.S.vol].join()')) === 'Anna,2.5,0.9', 'on another computer the account wins, but not for the volume');
  await get(b, `P.save({ sens: 3, keys: { reload: ['KeyL', '', 'P2'] } })`);
  ok(await until(async () => (await row()).settings.sens === 3), 'a change is sent by itself');
  await get(a, 'P.a.looked = -1e9, P.free = false, P.a.sync()');
  ok((await get(a, 'P.S.sens')) === 2.5, 'nothing changes under the hands of somebody who is in the middle of something');
  await get(a, 'P.free = true, P.a.sync()');
  ok((await get(a, 'P.S.sens + P.S.keys.reload[0]')) === '3KeyL', 'and the other computer has it, keys included');
  const before = (await row()).changed;
  await get(a, 'P.save({ vol: 0.5 })');
  await a.waitForTimeout(2000);
  ok((await row()).changed === before, 'turning the volume sends nothing');
  const n = S.calls.length;
  await get(a, 'P.quiet = false, P.save({ sens: 1.5 })');
  await a.waitForTimeout(2000);
  ok(S.calls.length === n, 'nothing is sent during a match');
  await get(a, 'P.quiet = true, P.a.sync()');
  ok((await row()).settings.sens === 1.5, 'but after it');
  // both change something before either has looked: the later one counts
  await get(b, 'P.quiet = false, P.save({ sens: 0.5 })');
  await a.waitForTimeout(20);
  await get(a, 'P.save({ sens: 0.6 }), P.a.sync()');
  await get(b, 'P.quiet = true, P.a.sync()');
  ok((await row()).settings.sens === 0.6 && (await get(b, 'P.S.sens')) === 0.6, 'the later change wins on both sides');
  S.down = true;
  await get(a, 'P.save({ sens: 0.7 }), P.a.sync()');
  ok((await get(a, 'P.a.state + P.S.sens + P.a.signedIn')) === 'away0.7true', 'out of reach, the change stays here and nobody is signed out');
  ok(
    !(await get(a, 'P.a.erase()')) && /not deleted/.test(await get(a, 'P.a.trouble')),
    'and an account that could not be deleted is not called deleted'
  );
  S.down = false;
  await get(a, 'P.a.sync()');
  ok((await row()).settings.sens === 0.7, 'it is sent once there is an answer again');
  await get(a, 'P.save({ sens: 0.8 }), P.a.signOut()');
  ok(
    (await get(a, `localStorage.getItem('impact-auth') + P.S.name + P.a.signedIn`)) === 'nullAnnafalse',
    'signing out leaves the settings and no way in'
  );
  ok((await row()).settings.sens === 0.8, 'what was not saved yet goes first');
  ok(await get(b, 'P.a.erase()'), 'deleting');
  ok(!(await row()) && !(await get(b, 'P.a.signedIn')), 'a deleted account is gone, here and there');
  ok(!errors.length, errors[0] || 'no errors');
  await browser.close();
  S.html = null;
}

// ---------- in the game
if (part('menu')) {
  S.who = me;
  await user(me);
  const { b, p } = await open({ level: null, url: S.page, w: 1000, h: 640, settings: { name: 'Anna', named: true } }),
    text = id => p.evaluate(i => document.getElementById(i).textContent, id),
    pic = async n => {
      if (!PICS) return;
      await p.waitForTimeout(700);
      await p.evaluate(() => NG.R.draw(0.01));
      await p.screenshot({ path: `/tmp/ac_${n}.jpg`, type: 'jpeg', quality: 85 });
    },
    TABS = ['overview', 'stats', 'matches', 'medals', 'card'],
    /** fixed numbers instead of those of the player, so that every page has something to show; null: the real ones again */
    totals = t =>
      p.evaluate(
        ([t, level, first]) => {
          const { menu } = NG;
          window.real ??= { p: menu.progress, risen: menu.risen };
          menu.progress = t
            ? {
                totals: t,
                level,
                looks: {},
                canPrestige: true,
                get prestige() {
                  return this.totals.prestige;
                },
                wear(looks) {
                  this.looks = looks;
                },
                async rise() {
                  if (!window.reached) return false;
                  this.totals = { ...this.totals, xp: 0, prestige: this.totals.prestige + 1 };
                  this.level = first;
                  return true;
                }
              }
            : window.real.p;
          menu.page.draw();
        },
        [t, t && levelOf(t.xp), levelOf(0)]
      ),
    tab = id => p.click(`[data-tab=${id}]`),
    /** every tab in several window sizes, by the rules of layout.mjs */
    fits = async who => {
      const bad = [];
      for (const [width, height] of [
        [1920, 1080],
        [1280, 720],
        [1024, 768],
        [800, 600]
      ]) {
        // prettier-ignore
        await p.setViewportSize({ width, height });
        for (const id of TABS) {
          await tab(id);
          await p.waitForTimeout(250);
          await p.evaluate(() => document.getAnimations().forEach(a => (a.pause(), (a.currentTime = 600))));
          bad.push(...(await p.evaluate(look)).filter(t => !t.startsWith('note:')).map(t => `${width}x${height} ${id}: ${t}`));
          if (width === 1280) await pic(`${who}_${id}`);
        }
      }
      await p.setViewportSize({ width: 1000, height: 640 });
      await tab('overview');
      for (const t of new Set(bad)) console.log(t);
      ok(!bad.length, `${who}: every tab fits into every window`);
    },
    EMPTY = { xp: 0, prestige: 0, weapons: {}, modes: {}, medals: {}, best: 0, matches: [], looks: {} },
    line = { matches: 60, wins: 20, k: 900, d: 600, a: 100, secs: 27000, pts: 90000, shots: 9000, hits: 2700 },
    FULL = {
      ...EMPTY,
      xp: 1e6,
      prestige: 3,
      best: 14250,
      weapons: { m4: [500, 120], awm: [1234, 700], fire: [88, 0], knife: [61, 0], strike: [40, 0] },
      modes: { ffa: line, bomb: line, juggernaut: { ...line, matches: 1, wins: 0 } },
      medals: { headshot: 820, multi6: 1, spree: 33 },
      matches: Array.from({ length: 50 }, (_, i) => ({
        id: 'm' + i,
        at: Date.now() - i * i * 4e6,
        mode: ['ffa', 'bomb', 'juggernaut'][i % 3],
        map: ['overgrowth', 'northwatch', 'terminal'][i % 3],
        won: [true, false, null][i % 3],
        done: i !== 4,
        humans: true,
        secs: 400,
        pts: 12345,
        k: 28,
        d: 17,
        a: 11
      }))
    };
  // drawing in software takes most of the time, so only the pictures get a drawn world
  await p.evaluate(() => {
    NG.R.draw = NG.R.render;
    NG.R.render = () => {};
  });
  ok(/^AnnaLevel 1.*Sign in$/.test(await text('bAcc')), 'a guest is offered to sign in');
  await pic('home');
  await p.click('#bAcc');
  await pic('guest');
  ok(await p.evaluate(() => !document.getElementById('acIn').hidden && document.getElementById('acDel').hidden), 'and has nothing to delete');
  await totals({ ...EMPTY, xp: startOf(4) + 10 });
  ok(/Level 4/.test(await text('acL')), 'a guest sees the level');
  const road = () =>
    p.evaluate(() => {
      const L = [...document.querySelectorAll('#road li')],
        el = document.getElementById('road'),
        now = L.findIndex(q => q.className === 'now'),
        [a, b] = [el, L[now]].map(q => q.getBoundingClientRect());
      return {
        n: L.length,
        full: L.every(q => q.querySelector('b').textContent),
        got: L.filter(q => q.className === 'got').length,
        now: now + 1,
        awm: L[4].textContent,
        seen: b.left >= a.left - 1 && b.right <= a.right + 1
      };
    });
  let R = await road();
  ok(R.n === 50 && R.full && /WeaponAWM5/.test(R.awm), 'the road has something at every level');
  ok(R.got === 3 && R.now === 4 && R.seen, 'what is reached has its mark, and the own level can be seen');
  await fits('guest');
  await tab('stats');
  ok(/kept in your account.*Sign in/.test(await text('acL')), 'and what an account is for in the place of the rest');
  await p.keyboard.press('KeyQ');
  ok((await p.evaluate(() => document.querySelector('#acTabs .on').dataset.tab)) === 'overview', 'Q and E go through the tabs');
  await totals(null);
  // as after coming back from Google
  await data.as(me, 'select save_profile($1, $2, $3, $4)', [
    'Berta',
    '#e5484d',
    { sens: 3, fov: 90, keys: { reload: ['KeyL', '', 'P2'] } },
    Date.now()
  ]);
  await p.evaluate(id => {
    const session = { access_token: id, refresh_token: id, token_type: 'bearer', expires_at: Date.now() / 1000 + 3600, user: { id } };
    localStorage.setItem('impact-auth', JSON.stringify(JSON.stringify(session)));
    localStorage.setItem('impact-account', JSON.stringify({ id, at: 0, sent: null }));
    return NG.account.sync();
  }, me);
  ok(/Saved/.test(await text('acL')) && (await p.inputValue('#name')) === 'Berta', 'the page says who and that everything is saved');
  ok(await p.evaluate(() => NG.R.hfov === 90 && NG.input.keys.map.reload[0] === 'KeyL'), 'the running game has the new view and keys');
  await pic('in');
  await totals(EMPTY);
  await fits('empty');
  await tab('stats');
  ok(/first match/.test(await text('acL')), 'without a match the statistics are one line');
  await totals(FULL);
  await fits('full');
  await tab('overview');
  R = await road();
  ok(R.now === (await p.evaluate(() => NG.menu.progress.level.level)) && R.got === R.now - 1 && R.seen, 'and later on the road begins there');
  await tab('stats');
  await p.waitForFunction(() => /Matches121/.test(document.getElementById('acL').textContent), null, { timeout: 8000, polling: 100 }).catch(() => {}); // they count up
  const stats = await text('acL');
  ok(/Matches121Wins4033 %K\/D1.50Accuracy30 %Time played22 h 30 min.*AWM/.test(stats), 'the figures are added up from all modes');
  await tab('card');
  await p.click('[data-wear=p3]');
  ok((await p.evaluate(() => NG.menu.progress.looks.banner)) === 'p3', 'a click wears what is earned');
  await p.click('[data-wear=p4]', { force: true }); // it says that it is locked, a player can still click it
  ok(
    await p.evaluate(() => NG.menu.progress.looks.banner === 'p3' && /Reach prestige 4/.test(document.querySelector('[data-wear=p4]').textContent)),
    'and what is not says how to get it'
  );
  await tab('overview');
  await p.click('[data-rise]');
  await pic('rise');
  ok(
    (await p.evaluate(() => NG.menu.progress.prestige)) === 3 && /Locked again.*Stays/s.test(await text('riseHint')),
    'prestige says first what it costs'
  );
  await p.click('#riseYes');
  await p.waitForFunction(() => document.getElementById('riseT').textContent);
  ok(
    await p.evaluate(() => NG.menu.progress.prestige === 3 && document.getElementById('riseDialog').open),
    'out of reach nothing changes, and it says so'
  );
  await p.evaluate(() => ((window.reached = true), (NG.menu.risen = (a, b) => (window.risen = [a.prestige, b.prestige, b.xp].join()))));
  await p.click('#riseYes');
  ok(await until(() => p.evaluate(() => window.risen === '3,4,0')), 'the second click does it, and the animation hears of both sides');
  ok(/Level 1Prestige 4/.test(await text('acL')), 'and the page begins again');
  await p.evaluate(() => (NG.menu.risen = window.real.risen));
  await totals(null);
  await p.click('#account [data-back]');
  ok((await text('bAcc')) === 'BertaLevel1', 'so does the front page');
  await solo(p);
  const n = S.calls.length;
  await p.evaluate(() => ((NG.S.sens = 1.5), NG.menu.save()));
  await p.waitForTimeout(2000);
  ok(S.calls.length === n, 'nothing is sent during a match');
  await p.evaluate(() => document.getElementById('bQuit').click());
  ok(await until(async () => (await row()).settings.sens === 1.5), 'but after it');
  await p.evaluate(() => NG.menu.go('account'));
  await p.click('#acDel');
  await pic('erase');
  await p.click('#eraseYes');
  ok(await until(async () => !(await row())), 'the button deletes the account');
  ok(!p.errors.length, 'no errors');
  await b.close();
}
S.close();
process.exit();
