// node test/layout.mjs [WxH ...] [pics] [only=loadout,red]   nothing overlaps, nothing is cut off, the text of buttons stands in the middle: every menu page and the match in many window sizes; pics: -> /tmp/l_*.jpg
import { look } from './_look.mjs';
import { ok, open } from './_page.mjs';
const PICS = process.argv.includes('pics'),
  own = process.argv.slice(2).filter(a => /^\d+x\d+$/.test(a)),
  ONLY = process.argv
    .find(a => a.startsWith('only='))
    ?.slice(5)
    .split(','),
  SIZES = own.length ? own : ['1920x1080', '1440x900', '1280x720', '1366x625', '1024x768', '2560x1080', '900x700', '800x600', '1100x520'];

const PAGES = {
  bots: () => NG.menu.row('bots'),
  create: () => NG.menu.row('create'),
  mapsRow: () => NG.menu.row('maps'),
  settRow: () => NG.menu.row('sett'),
  join: () =>
    NG.menu.stat(
      'Room found, but your routers refuse a direct connection. Often helps: a phone hotspot on one side, no VPN, or someone else opens the room.',
      1
    ),
  kit: () => NG.menu.row('loadout'),
  // the overview with a mix, and with three of one colour
  loadout: () => NG.menu.go('loadout'),
  red: () => NG.menu.loadout.choose(1),
  primary: () => NG.menu.loadout.open(0),
  gear: () => (NG.menu.loadout.open(8), NG.menu.loadout.equip('more'), NG.menu.loadout.open(3)),
  ability: () => NG.menu.loadout.open(4),
  perks: () => NG.menu.loadout.open(5),
  wild: () => (NG.menu.loadout.open(8), NG.menu.loadout.equip('both')),
  special: () => NG.menu.loadout.open(1),
  streaks: () => NG.menu.loadout.open(11),
  // up close, with the longest lists of figures and another one equipped
  nearKnife: () => (NG.menu.loadout.open(1), NG.menu.loadout.inspect('knife')),
  nearStreak: () => (NG.menu.back(), NG.menu.loadout.open(11), NG.menu.loadout.inspect('sentry')),
  nearGun: () => (NG.menu.back(), NG.menu.loadout.open(0), NG.menu.loadout.inspect('vector')),
  mapsHome: () => (NG.show('home'), NG.menu.go('maps')),
  // the account with everything there can be, by its tabs
  account() {
    const { menu } = NG,
      many = L => Object.fromEntries(L.map(id => [id, 12345]));
    Object.defineProperty(menu.account, 'signedIn', { get: () => true, configurable: true });
    menu.progress = {
      known: true,
      prestige: 12,
      level: { level: 37, into: 12345, need: 67890 },
      looks: { banner: 'p10', title: 'furniture' },
      totals: {
        xp: 1e6,
        prestige: 12,
        best: 123456,
        weapons: { m4: [12345, 1234], awp: [2345, 234], knife: [345, 0] },
        modes: { ffa: { matches: 1234, wins: 456, k: 12345, d: 6789, a: 1234, secs: 1e6, pts: 1e7, shots: 1e5, hits: 3e4 } },
        medals: many(['headshot', 'noscope', 'collateral']),
        matches: [{ id: 'a', at: Date.now() - 3e6, mode: 'ffa', map: 'depot', won: true, done: true, secs: 400, pts: 12345, k: 28, d: 17, a: 11 }]
      }
    };
    NG.show('home');
    menu.go('account');
  },
  stats: () => NG.menu.page.open('stats'),
  matches: () => NG.menu.page.open('matches'),
  medals: () => NG.menu.page.open('medals'),
  card: () => NG.menu.page.open('card'),
  homeIn: () => NG.show('home'),
  sett: () => (NG.show('home'), NG.menu.go('sett')),
  keys: () => NG.menu.settings.open('keys'),
  sound: () => NG.menu.settings.open('sound'),
  picture: () => NG.menu.settings.open('picture'),
  lobby() {
    const G = NG.game;
    G.cfg = {
      mode: 'ffa',
      anyMode: true,
      bots: 11,
      map: NG.world.def.id,
      rot: 1,
      rules: { perks: 0, health: 150, friends: 1, skill: 'hard', ban: ['awm', 'uav', 'smoke'] }
    };
    NG.net.role = 'host';
    NG.net.code = 'K7PQ2M';
    G.openLobby({ name: 'WWWWWWWWWWWWWWWW', color: NG.S.color, pri: 'ak', spe: 'awm' });
    NG.menu.show('lobby');
    NG.ui.lobby();
  },
  code: () => document.getElementById('codeB').click(),
  custom: () => NG.menu.go('custom'),
  bans: () => NG.menu.custom.open(true),
  maps() {
    NG.show('lobby');
    NG.game.emit({ k: 'cfg', cfg: { ...NG.game.cfg, mode: 'gun', rot: 0 } });
  },
  mapsRoom: () => NG.menu.go('maps'),
  vote() {
    NG.menu.back();
    NG.game.emit({ k: 'cfg', cfg: { ...NG.game.cfg, mode: 'bomb', rot: 2 } });
    NG.game.vote.m = ['overgrowth', 'northwatch', 'terminal']; // the longest names
    NG.game.balance();
    NG.ui.lobby();
  },
  // the match, everything at once
  match() {
    window.__raf = false;
    NG.game.cfg = { ...NG.game.cfg, mode: 'ffa', rot: 0 };
    NG.game.start();
    NG.game.wait = 0;
    NG.show(null);
    document.getElementById('click').hidden = true;
    for (let i = 0; i < 20; i++) NG.frame(1 / 60);
    document.getElementById('big').className = '';
    const G = NG.game,
      [me, o, q] = G.roster;
    me.got = ['jam', 'strike', null];
    NG.local.kit.spare = 'dagger';
    NG.local.bag.spare = 1;
    G.outfit(me, { ...me.kit, p1: 'move', p2: 'unshaken', p3: 'suit' }); // the sign of a bonus
    me.sh = 40;
    NG.local.bareT = -99; // the key for the plates
    me.run = 6;
    NG.hud.kill({ w: 'm4', c: 1, m: 6, st: 5, rv: 3 }, o);
    NG.hud.award('Captured', 'Zone A', 100);
    NG.hud.toast('Remington 870', 'Press Mouse 4');
    for (const [v, b] of [[o, me], [me, o], [q, me], [o, q]]) NG.hud.feed({ w: 'awm', c: 1 }, v, b); // prettier-ignore
    for (let i = 0; i < 3; i++) NG.ui.note('WWWWWWWWWWWWWWWW joined');
    for (let i = 0; i < 3; i++) NG.ui.chat(o, 'does anybody know where they come from all the time');
    NG.S.showFps = true;
    NG.hud.txt('fps', '144 FPS');
    NG.frame(1 / 60);
  },
  dead() {
    const G = NG.game;
    G.kill(G.me, G.roster[1], 'r870', true);
    for (let i = 0; i < 40; i++) NG.frame(1 / 60);
  },
  menuDead: () => NG.menu.quickLoadout(),
  nearDead() {
    NG.menu.loadout.open(1);
    NG.menu.loadout.inspect('fusion');
    for (let i = 0; i < 30; i++) NG.frame(1 / 60);
  },
  pause: () => NG.show('pause'),
  board() {
    NG.show(null);
    document.getElementById('click').hidden = true;
    for (const p of NG.game.roster)
      Object.assign(p, { pts: 12345, k: 20, d: 18, a: 11, dmg: 12888, w: 2 }).from = { kill: 2000, medal: 1250, assist: 440, capture: 300 };
    NG.game.me.hits = 5;
    NG.game.me.shots = 9;
    NG.input.k.add('Tab');
    window.__raf = true;
    window.__f && requestAnimationFrame(window.__f);
  },
  // the headline that says which side one is on, the countdown, and the line below the two places
  bomb() {
    NG.input.k.clear();
    NG.game.cfg = { ...NG.game.cfg, mode: 'bomb', anyMode: false };
    NG.game.start();
    NG.show(null);
    for (let i = 0; i < 20; i++) NG.frame(1 / 60);
  },
  juggernaut() {
    NG.game.cfg = { ...NG.game.cfg, mode: 'juggernaut', anyMode: false };
    NG.game.start();
    NG.game.wait = 0;
    NG.show(null);
    for (let i = 0; i < 20; i++) NG.frame(1 / 60);
  },
  end() {
    NG.input.k.clear();
    NG.game.cfg.rot = 2;
    NG.game.left = 0.01;
    NG.game.replay.finale = () => setTimeout(() => NG.menu.announce(NG.menu.banner), 200); // no film: the result goes to its corner
    Object.defineProperty(NG.game.replay, 'busy', { get: () => false });
    Object.defineProperty(NG.game.winners, 't', { get: () => 9, set() {} }); // the panels are in at once
    // as many awards as there can be
    const G = NG.game;
    const ids = ['spree', 'back', 'still', 'nades', 'damage', 'falls'];
    G.awards = () => G.roster.map((p, i) => [p.id, ids[i % ids.length], 12345]);
  },
  endBoard: () => NG.input.k.add('Tab'),
  // two teams have headlines of their own
  endTeams: () => (NG.game.cfg = { ...NG.game.cfg, mode: 'tdm', heads: 0 })
};
const run = async size => {
  const [w, h] = size.split('x').map(Number),
    { b, p } = await open({
      w,
      h,
      settings: { map: 'depot', bots: 11, name: 'WWWWWWWWWWWWWWWW' },
      init: () => (navigator.keyboard.lock = undefined)
    }),
    all = [];
  // drawing in software takes most of the time, so only the pictures get a drawn world
  await p.evaluate(() => {
    NG.R.draw = NG.R.render;
    NG.R.render = () => {};
  });
  for (const [name, go] of Object.entries(PAGES)) {
    await p.evaluate(go);
    if (ONLY && !ONLY.includes(name)) continue;
    await p.waitForTimeout(name === 'end' || name === 'homeIn' ? 1500 : 250); // the splinters of the last headline have to be gone
    await p.evaluate(() => document.getAnimations().forEach(a => (a.pause(), (a.currentTime = 600))));
    const found = [...new Set(await p.evaluate(look))];
    all.push(...found.map(t => `${size} ${name}: ${t}`));
    if (PICS) await p.evaluate(() => NG.R.draw(0.01));
    if (PICS) await p.screenshot({ path: `/tmp/l_${size}_${name}.jpg`, type: 'jpeg', quality: 80 });
  }
  await b.close();
  const bad = all.filter(t => !t.includes('note:'));
  for (const t of all) console.log(t);
  ok(!bad.length && !p.errors.length, `${size}: ${bad.length} problems`);
};
while (SIZES.length) await Promise.all(SIZES.splice(0, 3).map(run));
