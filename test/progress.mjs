// node test/progress.mjs   XP, statistics, prestige and balance data in the database: the same numbers as src/game/levels.js, nothing twice, nothing impossible, nobody sees the rows of somebody else. No browser, a few seconds
import { randomUUID } from 'crypto';
import { ok } from './_page.mjs';
import { database } from './_supabase.mjs';
import { TOP_LEVEL, startOf, xpOf } from '../src/game/levels.js';
import { count as add } from '../src/progress.js';

const { db, as, user } = await database(),
  MIN = 60000,
  DAY = 24 * 60 * MIN,
  /** the errcode of the answer, or '' if it was accepted */
  code = (id, sql, args) => as(id, sql, args).then(() => '', x => x.code || 'unknown'), // prettier-ignore
  one = async (id, sql, args) => (await as(id, sql, args))[0].out,
  REPORT = 'select report_match($1) as out',
  BALANCE = 'select report_balance($1) as out',
  send = (id, r) => one(id, REPORT, [r]),
  totals = id => one(id, 'select progress() as out'),
  same = (a, b) => {
    const sorted = v => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : Array.isArray(v) ? v.map(sorted) : v); // prettier-ignore
    return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
  };
/** a match of five minutes, the n-th before now; each has a time of its own */
let n = 0;
const match = more => ({
  id: randomUUID(),
  at: Date.now() - 6 * MIN * n++,
  mode: 'ffa',
  map: 'depot',
  secs: 300,
  won: true,
  done: true,
  humans: true,
  pts: 2500,
  k: 15,
  d: 9,
  a: 3,
  shots: 400,
  hits: 120,
  weapons: { m4: [10, 4], grenade: [3, 0] },
  medals: { headshot: 4, multi2: 2 },
  ...more
});

// ---------- one match
{
  const a = await user(),
    b = await user(),
    EMPTY = { xp: 0, prestige: 0, best: 0, looks: {}, weapons: {}, modes: {}, medals: {}, matches: [] };
  ok(same(await totals(a), EMPTY), 'somebody new has nothing');
  const r = match(),
    t = await send(a, r),
    { weapons, medals, ...kept } = r;
  ok(
    same(t, {
      ...EMPTY,
      xp: xpOf({ ...r, win: r.won }),
      best: 2500,
      weapons,
      medals,
      modes: { ffa: { matches: 1, wins: 1, k: 15, d: 9, a: 3, secs: 300, pts: 2500, shots: 400, hits: 120 } },
      matches: [kept]
    }),
    'a match is counted, and the answer is what progress() promises'
  );
  ok(same(await totals(a), t), 'progress() says the same');
  ok(same(await send(a, r), t) && same(await send(a, { ...r, pts: 9000, at: 5 }), t), 'sent again it changes nothing, whatever stands in it');
  await send(a, match({ won: null, humans: false, pts: 3001, weapons: { m4: [2, 1] }, medals: {} }));
  const u = await send(a, match({ mode: 'tdm', won: false, done: false }));
  ok(same(u.weapons, { m4: [22, 9], grenade: [6, 0] }) && u.best === 3001 && u.medals.headshot === 8, 'weapons, medals and the best match add up');
  ok(u.modes.ffa.matches === 2 && u.modes.ffa.wins === 1 && u.modes.tdm.wins === 0, 'a draw and a match left early are no wins');
  ok(u.matches[1].won === null && u.matches[0].at > u.matches[1].at, 'the list has the newest first, a draw is null');
  ok(same(await totals(b), EMPTY), 'nobody else has any of it');
  ok(!(await code(b, REPORT, [{ ...r }])), 'an id only counts for whoever sent it');

  // ---------- the settings, before and after
  const row = 'select name, color, settings, changed from profiles',
    save = (id, name) => as(id, 'select * from save_profile($1, $2, $3, $4)', [name, '#e5484d', { sens: 2 }, Date.now()]);
  ok(!(await as(a, row)).length, 'before the settings are saved the game still finds an empty account');
  ok((await save(a, 'Ann'))[0].name === 'Ann' && (await as(a, row))[0].settings.sens === 2, 'and the first settings go into it');
  ok(same(await totals(a), u), 'which takes no XP away');
  await save(a, 'Anna');
  ok(same(await totals(a), u), 'neither does saving again');

  // ---------- rights
  const TABLES = ['public.weapons', 'public.modes', 'public.medals', 'public.matches', 'private.counted', 'private.balance', 'private.balance_use', 'private.balance_matches']; // prettier-ignore
  let open = '';
  for (const t of TABLES)
    for (const id of [a, null])
      for (const sql of [`select * from ${t}`, `delete from ${t}`, `insert into ${t} default values`, `truncate ${t}`])
        if ((await code(id, sql)) !== '42501') open += ` ${sql}`;
  ok(!open, 'no table can be read or written past the functions' + open);
  const { rows: bare } = await db.query(
    `select relname from pg_class where relkind = 'r' and relnamespace in ('public'::regnamespace, 'private'::regnamespace) and not relrowsecurity`
  );
  ok(!bare.length, 'and every one has row level security');
  ok((await code(a, 'update profiles set xp = 1e6')) === '42501', 'nobody gives themselves XP');
  const { rows: calls } = await db.query(
    `select p.oid::regprocedure::text f, has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') signed
     from pg_proc p where pronamespace in ('public'::regnamespace, 'private'::regnamespace)`
  );
  const may = who => calls.filter(c => c[who]).map(c => c.f.replace(/\(.*/, '')).sort().join(); // prettier-ignore
  ok(may('anon') === 'report_balance', 'a guest can call the balance data and nothing else: ' + may('anon'));
  ok(
    may('signed') === 'delete_account,prestige,progress,report_balance,report_match,save_looks,save_profile',
    'whoever is signed in only what is meant for them: ' + may('signed')
  );
  ok((await code(a, 'select private.totals($1)', [b])) === '42501', 'nobody asks for the totals of somebody else');

  // ---------- the card
  const looks = { banner: 'dawn', emblem: 'p3', 'skin.m4': 'gold' };
  await as(a, 'select save_looks($1)', [looks]);
  ok(same((await totals(a)).looks, looks) && same((await totals(b)).looks, {}), 'the card is saved for its owner');
  let taken = '';
  for (const bad of [
    null,
    [],
    'x',
    { banner: 5 },
    { banner: null },
    { banner: '<b>' },
    { 'a b': 'x' },
    { banner: 'x'.repeat(25) },
    Object.fromEntries([...Array(200)].map((_, i) => ['k' + i, 'x']))
  ])
    // prettier-ignore
    if ((await code(a, 'select save_looks($1::jsonb)', [JSON.stringify(bad)])) !== 'PT422') taken += ' ' + JSON.stringify(bad);
  ok(!taken, 'a card of another shape is refused' + taken);
  const c = await user();
  await as(c, 'select save_looks($1)', [looks]);
  ok(same((await totals(c)).looks, looks) && !(await as(c, row)).length, 'also before anything else is saved');

  // ---------- away with it
  await as(a, 'select delete_account()');
  const left = [];
  for (const [t, col] of [
    ['public.profiles', 'id'],
    ['public.weapons', 'player'],
    ['public.modes', 'player'],
    ['public.medals', 'player'],
    ['public.matches', 'player'],
    ['private.counted', 'player']
  ])
    // prettier-ignore
    for (const [id, want] of [[a, 0], [b, 1]]) // prettier-ignore
      if (!!(await db.query(`select 1 from ${t} where ${col} = $1`, [id])).rows.length !== !!want) left.push(t);
  ok(!left.length, 'deleting the account deletes all of it, and nothing of anybody else ' + left);
  ok(
    (await code(a, REPORT, [match()])) === '42501' && (await code(a, 'select save_looks($1)', [looks])) === '42501',
    'a session that outlives its account brings nothing back'
  );
  ok((await code(null, REPORT, [match()])) === '42501' && (await code(null, 'select prestige()')) === '42501', 'a guest reports nothing');
}

// ---------- the same numbers as the game
{
  const cases = [];
  for (const done of [true, false])
    for (const win of [true, false])
      for (const humans of [true, false])
        for (let i = 0; i < 40; i++) cases.push({ pts: i < 4 ? i : Math.floor(Math.random() * 20000), done, win, humans });
  const { rows } = await db.query('select private.xp_of(pts, done, win, humans)::int x from jsonb_to_recordset($1) as t (pts bigint, done boolean, win boolean, humans boolean)', [JSON.stringify(cases)]), // prettier-ignore
    wrong = cases.filter((c, i) => xpOf(c) !== rows[i].x);
  ok(rows.length === cases.length && !wrong.length, `XP as in the game, ${cases.length} cases ` + JSON.stringify(wrong.slice(0, 3)));
  const levels = (await db.query('select private.start_of(l)::int x from generate_series(1, 60) l')).rows.map(r => r.x);
  ok(
    levels.every((x, i) => x === startOf(i + 1)),
    'and every level begins at the same number'
  );
  const p = await user();
  let sum = 0;
  for (const c of cases.filter((_, i) => i % 8 === 0)) {
    const { win, ...r } = c;
    sum += xpOf(c);
    if ((await send(p, match({ ...r, won: win }))).xp !== sum) ok(false, 'XP of a whole report: ' + JSON.stringify(c));
  }
  ok((await totals(p)).xp === sum, 'also through whole reports');

  // the browser adds up what waits by itself, see count() in src/progress.js
  const q = await user(),
    some = L => L[Math.floor(Math.random() * L.length)];
  let here = await totals(q),
    apart = 0;
  for (let i = 0; i < 60; i++) {
    const r = match({ mode: some(['ffa', 'tdm', 'gun']), won: some([true, false, null]), done: some([true, false]), humans: some([true, false]), pts: 1000 + i * 7, weapons: { [some(['m4', 'ak', 'awm'])]: [some([1, 5, 9]), 1] }, medals: { [some(['first', 'multi2'])]: 1 } }); // prettier-ignore
    here = add(here, r);
    if (!same(await send(q, r), here)) apart++;
  }
  ok(!apart, 'the browser adds up 60 matches to the same totals as the database');
}

// ---------- what cannot be
{
  const p = await user(),
    before = await totals(p),
    BAD = {
      'no report': null,
      'a list': [],
      'a word': 'x',
      'nothing in it': {},
      'no id': match({ id: undefined }),
      'a wrong id': match({ id: 'abc' }),
      'an id with a line after it': match({ id: randomUUID() + '\n' }),
      'an id that is a number': match({ id: 5 }),
      'a mode that is none': match({ mode: '<b>' }),
      'no mode': match({ mode: null }),
      'a map that is too long': match({ map: 'x'.repeat(30) }),
      'won as a word': match({ won: 'true' }),
      'won missing': match({ won: undefined }),
      'done as a number': match({ done: 1 }),
      'humans missing': match({ humans: undefined }),
      'negative points': match({ pts: -1 }),
      'half a point': match({ pts: 1.5 }),
      'points as text': match({ pts: '100' }),
      'huge points': match({ pts: 1e15 }),
      'points beyond any player': match({ pts: 62001 }),
      'negative kills': match({ k: -5 }),
      'more kills than seconds': match({ k: 400, weapons: {} }),
      'negative deaths': match({ d: -1 }),
      'deaths missing': match({ d: undefined }),
      'huge assists': match({ a: 1e6 }),
      'huge shots': match({ shots: 1e6 }),
      'negative hits': match({ hits: -1 }),
      'less than ten seconds': match({ secs: 9, pts: 100, k: 1, weapons: {} }),
      'a match of a day': match({ secs: 86400 }),
      'negative time': match({ secs: -300 }),
      'more kills with weapons than kills': match({ weapons: { m4: [10, 0], ak: [6, 0] } }),
      'more headshots than kills': match({ weapons: { m4: [3, 4] } }),
      'negative kills that make room for others': match({ weapons: { m4: [100, 0], ak: [-90, 0] } }),
      'a weapon with one number': match({ weapons: { m4: [3] } }),
      'a weapon with an object': match({ weapons: { m4: { k: 1 } } }),
      'a weapon with a name that is none': match({ weapons: { 'a b': [1, 0] } }),
      'weapons as a list': match({ weapons: [[1, 0]] }),
      'no weapons': match({ weapons: undefined }),
      'negative medals': match({ medals: { first: -1 } }),
      'huge medals': match({ medals: { first: 1e9 } }),
      'medals as text': match({ medals: { first: '1' } }),
      'an end next week': match({ at: Date.now() + 7 * DAY }),
      'an end before the game had levels': match({ at: Date.UTC(2020, 0) }),
      'an end that is text': match({ at: 'now' }),
      'far too much of it': match({ medals: Object.fromEntries([...Array(900)].map((_, i) => ['m' + i, 1])) })
    };
  let taken = '';
  for (const [what, r] of Object.entries(BAD)) {
    const c = await code(p, 'select report_match($1::jsonb)', [JSON.stringify(r)]);
    if (c !== 'PT422') taken += ` ${what} (${c || 'accepted'});`;
  }
  // numbers JavaScript would not write
  for (const pts of ['1e100000', '1e400', '-0.0000001'])
    if ((await code(p, 'select report_match($1::jsonb)', [JSON.stringify(match({ pts: 7 })).replace('"pts":7', '"pts":' + pts)])) !== 'PT422')
      taken += ' ' + pts;
  ok(!taken, `${Object.keys(BAD).length} impossible reports are refused for good` + taken);
  ok(same(await totals(p), before), 'and leave nothing behind');
  const soon = match({ at: Date.now() + 10 * MIN });
  ok((await code(p, REPORT, [soon])) === 'PT503', 'an end in ten minutes is worth another try later, the clock is ahead');
  ok(!(await code(p, REPORT, [{ ...soon, at: Date.now() + MIN }])), 'one minute does not matter');
  let names = 0;
  for (let i = 0; i < 6; i++)
    names += !(await code(p, REPORT, [match({ medals: Object.fromEntries([...Array(50)].map((_, j) => [`x${i}_${j}`, 1])) })]));
  ok(names === 3, 'nobody fills the database with invented names');
}

// ---------- what an honest player may do
{
  const p = await user(),
    best = match({ secs: 300, pts: 30000, k: 120, d: 0, weapons: { mp5: [120, 80] }, medals: { multi6: 60, headshot: 80 }, shots: 5400, hits: 5000 }),
    short = match({ secs: 10, pts: 1500, k: 5, d: 1, weapons: { strike: [5, 0] }, medals: { multi5: 1 }, done: false, won: false });
  ok(
    !(await code(p, REPORT, [best])) && !(await code(p, REPORT, [short])),
    'a match far better than any real one counts, and five kills in ten seconds'
  );
  ok(!(await code(p, REPORT, [match({ secs: 1080 * 2, pts: 9000, at: Date.now() - DAY })])), 'and a very long one');
  ok(!(await code(p, REPORT, [match({ weapons: { future9: [1, 0] }, mode: 'another', more: 1, at: Date.now() - 2 * DAY })])), 'weapons and modes that come later need no migration'); // prettier-ignore

  // a guest who signs in after weeks, everything at once and in any order
  const guest = await user(),
    queue = [...Array(70)].map((_, i) => match({ at: Date.now() - 20 * DAY + i * 301000, pts: 1000 + i })),
    mixed = [...queue].sort(() => Math.random() - 0.5);
  let t;
  for (const r of mixed) t = await send(guest, r);
  ok(
    t.modes.ffa.matches === 70 && t.xp === queue.reduce((s, r) => s + xpOf({ ...r, win: r.won }), 0),
    'matches weeks old count, one right after the other, in any order'
  );
  ok(same(t.matches.map(r => r.id), queue.slice(20).reverse().map(r => r.id)), 'the list keeps the newest 50'); // prettier-ignore
  for (const r of mixed) t = await send(guest, r);
  ok(t.modes.ffa.matches === 70, 'sent again none counts twice, also those that are off the list');

  const [first, last] = [queue[0], queue[69]],
    at = (r, ms, more) => match({ at: r.at + ms, ...more });
  ok((await code(guest, REPORT, [at(last, 0)])) === 'PT422', 'two matches at the same time are refused');
  ok(
    (await code(guest, REPORT, [at(last, 100000)])) === 'PT422' && (await code(guest, REPORT, [at(first, -100000)])) === 'PT422',
    'so are two that overlap'
  );
  ok((await code(guest, REPORT, [at(last, -100000, { secs: 20, pts: 100 })])) === 'PT422', 'and one inside another');
  ok(!(await code(guest, REPORT, [at(last, 290000)])), 'ten seconds are only the clock');
  let many = 0;
  const base = Date.now() - 10 * DAY;
  for (let i = 0; i < 40; i++) many += !(await code(guest, REPORT, [match({ at: base + i * 500, secs: 10, pts: 0, k: 0, weapons: {}, medals: {} })]));
  ok(many <= 4, `short matches do not pile up in one moment: ${many} of 40 in half a minute`);
  await db.query(`insert into private.counted select $1, gen_random_uuid(), t, t + 10000 from generate_series($2::bigint, $2::bigint + 399 * 60000, 60000) t`, [guest, base - 5 * DAY]); // prettier-ignore
  ok((await code(guest, REPORT, [match({ at: base - 5 * DAY - MIN * 10 })])) === 'PT422', 'and nobody plays 400 of them in a day');
}

// ---------- calls at the same moment. The local database takes one after the other, so the lock itself can only be read: it has to stand before the first look
{
  const p = await user(),
    list = [...Array(20)].map(() => match());
  await Promise.all([...list, ...list].map(r => send(p, r)));
  const t = await totals(p);
  ok(t.modes.ffa.matches === 20 && t.weapons.m4[0] === 200, 'many at once, each of them twice: every one counts once');
  const { prosrc } = (await db.query(`select prosrc from pg_proc where proname = 'report_match'`)).rows[0];
  ok(prosrc.indexOf('for update') > 0 && prosrc.indexOf('for update') < prosrc.indexOf('from private.counted'), 'the row of the player is locked before anything is looked up'); // prettier-ignore
}

// ---------- prestige
{
  const p = await user(),
    RISE = 'select prestige() as out',
    set = xp => db.query('update public.profiles set xp = $1 where id = $2', [xp, p]);
  ok((await code(p, RISE)) === 'PT422', 'no prestige without a match');
  await as(p, 'select save_looks($1)', [{ banner: 'dawn' }]);
  const was = await send(p, match());
  await set(startOf(TOP_LEVEL) - 1);
  ok((await code(p, RISE)) === 'PT422', 'nor one XP before level 50');
  await set(startOf(TOP_LEVEL));
  const t = await one(p, RISE);
  ok(same(t, { ...was, xp: 0, prestige: 1 }), 'at level 50 it starts over, and everything but the XP stays');
  ok((await code(p, RISE)) === 'PT422' && (await totals(p)).prestige === 1, 'twice in a row it is still one');
  await set(startOf(TOP_LEVEL) + 5000);
  ok((await one(p, RISE)).prestige === 2, 'the next one needs the whole way again');
}

// ---------- balance data
{
  const game = more => ({
      id: randomUUID(),
      version: 'Version 812, 28 Dec 2026',
      mode: 'ffa',
      map: 'depot',
      people: 2,
      bots: 4,
      secs: 300,
      alone: false,
      rules: {},
      parts: { people: { m4: [2, 10, 5, 1], ak: [1, 0, 0, 0] }, bots: { m4: [1, 2, 8, 0], uav: [4, 0, 9, 0] } },
      ...more
    }),
    count = async () => (await db.query('select count(*)::int n from private.balance')).rows[0].n,
    p = await user(),
    first = game({ result: [12, 7] });
  ok(
    !(await code(null, BALANCE, [first])) && !(await code(p, BALANCE, [game({ mode: 'tdm', result: null })])),
    'a guest and a player send balance data'
  );
  await as(null, BALANCE, [first]);
  ok((await count()) === 2, 'sent again it is there once');
  await as(null, BALANCE, [game({ parts: { people: { m4: [2, 30, 5, 2] }, bots: {} } })]);
  await as(null, BALANCE, [game({ version: 'Version 813, 29 Dec 2026', rules: { guns: 'sniper', heal: 0.4, perks: 0, ban: ['uav', 'fire'] } })]);
  const line = async (where, view = 'balance_use') => (await db.query(`select * from private.${view} where ${where}`)).rows,
    [all] = await line(`mode = '*' and version = '*' and side = 'people' and not custom and part = 'm4'`),
    [ffa] = await line(`mode = 'ffa' and version = '*' and side = 'people' and not custom and part = 'ak'`),
    [bots] = await line(`mode = '*' and version = '*' and side = 'bots' and not custom and part = 'm4'`);
  ok(
    all.matches == 3 && all.use == 1 && all.kd == 3.33 && all.wins == 0.667,
    'use, wins and kills per death of a weapon, and on how many matches they rest'
  );
  ok(ffa.matches == 1 && ffa.use == 0.25 && ffa.kd === null, 'by mode, and nothing is divided by zero');
  ok(bots.matches == 2 && bots.use == 0.167 && bots.kd == 0.25, 'bots stand apart');
  ok((await line(`custom and version like 'Version 813%'`)).length > 0, 'custom rules stand apart, and versions');
  ok((await line('true', 'balance_matches')).length === 3, 'and what was played');
  await as(null, BALANCE, [game({ mode: 'gun', rules: { open: 1 } })]);
  ok((await line(`mode = 'gun' and version = '*' and not custom`)).length === 4, 'everything unlocked is no rule that would change the balance');

  let taken = '';
  const parts = { people: {}, bots: {} };
  for (const [what, bad] of Object.entries({
    nothing: null,
    'no id': game({ id: null }),
    'no version': game({ version: undefined }),
    'a version with more in it': game({ version: '<script>' }),
    'a wrong mode': game({ mode: '' }),
    'no map': game({ map: undefined }),
    'nobody in it': game({ people: 0 }),
    'too many bots': game({ bots: 1e6 }),
    'no time': game({ secs: 0 }),
    'alone as text': game({ alone: 'yes' }),
    'no rules': game({ rules: null }),
    'rules inside rules': game({ rules: { a: { b: 1 } } }),
    'a rule with text': game({ rules: { guns: 'my name is ...' } }),
    'a ban with an object': game({ rules: { ban: [{}] } }),
    'a ban with text': game({ rules: { ban: ['a b'] } }),
    'no parts': game({ parts: {} }),
    'no bots in the parts': game({ parts: { people: {} } }),
    'three numbers': game({ parts: { ...parts, people: { m4: [1, 2, 3] } } }),
    'negative kills': game({ parts: { ...parts, people: { m4: [1, -2, 3, 0] } } }),
    'more wins than taken': game({ parts: { ...parts, people: { m4: [1, 2, 3, 2] } } }),
    'text in the numbers': game({ parts: { ...parts, bots: { m4: ['1', 2, 3, 0] } } }),
    'a part with a wrong name': game({ parts: { ...parts, bots: { 'a b': [1, 2, 3, 0] } } }),
    'a result with text': game({ result: ['Ann'] }),
    'a result that is a word': game({ result: 'Ann' }),
    'far too large': game({ parts: { ...parts, bots: Object.fromEntries([...Array(900)].map((_, i) => ['w' + i, [1, 2, 3, 0]])) } })
  }))
    if ((await code(null, 'select report_balance($1::jsonb)', [JSON.stringify(bad)])) !== 'PT422') taken += ` ${what};`;
  ok(!taken && (await count()) === 5, 'what has another shape is refused' + taken);
  // everything the game has, in every match, for both sides
  const full = Object.fromEntries([...Array(80)].map((_, i) => ['partname' + i, [12, 345, 234, 12]]));
  ok(!(await code(null, BALANCE, [game({ parts: { people: full, bots: full } })])), 'the largest real match fits');
  for (let i = 0; i < 260; i++) await as(null, BALANCE, [game()]);
  ok((await count()) === 200, 'a flood ends at 200 an hour, without an error');
}
process.exit();
