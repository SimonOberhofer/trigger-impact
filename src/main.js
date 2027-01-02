// Start-up, the glue between menu, network and match, and the frame loop.
import { Renderer } from './render.js';
import { World } from './world.js';
import { FX } from './fx.js';
import { Haze } from './haze.js';
import { Blaze } from './blaze.js';
import { Sound } from './audio.js';
import { Litter } from './litter.js';
import { ViewModel } from './weapons/viewmodel.js';
import { Surveyor, fetchAhead, makeBodies, makeSounds } from './crew.js';
import { Input } from './input.js';
import { Capture } from './capture.js';
import { Net } from './net.js';
import { Room } from './room.js';
import { Game } from './game.js';
import { Local } from './local.js';
import { DRAWN, RANGE } from './maps/index.js';
import { LETTERS } from './game/zones.js';
import * as minds from './botminds.js';
import * as loadouts from './game/loadout.js';
import { cardOf, cleanLooks } from './game/cards.js';
import { cleanName } from './game/player.js';
import * as custom from './game/custom.js';
import { POINTS, ranking } from './game/points.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { Lobby } from './ui/lobby.js';
import { Stage } from './ui/stage.js';
import { boardHtml } from './ui/board.js';
import { remember } from './ui/report.js';
import { Finish } from './ui/finish.js';
import { Veil } from './ui/veil.js';
import { $, FONT, replay } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { cardHtml } from './ui/ranks.js';
import { breath, failed, loaded, step as loading } from './ui/loading.js';
import { Pace, Tally } from './pace.js';
import { Effort } from './effort.js';
import { Stock } from './stock.js';
import * as data from './weapons/data.js';
import * as perks from './game/perks.js';

import { loadSettings, neverSaved, saveSettings, takeOver } from './settings.js';
import { Account } from './account.js';
import { Progress } from './progress.js';
import { Ledger } from './game/ledger.js';
import { retell } from './ui/options.js';
import { V, esc, pick } from './util.js';

if (!DEV) console.debug = () => {};
const address = new URL(location);
if (address.searchParams.has('again')) (address.searchParams.delete('again'), history.replaceState(null, '', address)); // the page had to ask twice, see build.mjs
async function boot() {
  // first of all the other threads get their work, they need longest
  const surveyor = new Surveyor(),
    first = pick(DRAWN).id; // a different view behind the menu every time
  surveyor.ask(first);
  await Promise.race([
    Promise.all(['500 20px', '700 20px', '900 20px'].map(f => document.fonts.load(`${f} ${FONT}`))),
    new Promise(r => setTimeout(r, 1500))
  ]);
  loading('models');
  await breath();
  const newHere = neverSaved(),
    S = loadSettings(),
    save = () => {
      saveSettings(S);
      account.touched();
    },
    bodies = makeBodies(),
    canvas = $('gl');
  // the page can be left or another tab can sign in while all of this is only being made
  let made = false;
  const quiet = () => made && ['menu', 'lobby'].includes(game.phase);
  const account = new Account({
    set: S,
    quiet,
    free: () => game.phase === 'menu' && ['home', 'account'].includes(menu.screen) && document.activeElement !== $('name'),
    take: raw => {
      takeOver(S, raw);
      saveSettings(S);
      retell(menu);
      if (menu.screen === 'home') menu.refresh();
    },
    changed: () => {
      if (!made) return;
      menu.page.draw();
      progress.follow();
    },
    calm: () => progress.follow(),
    parting: () => progress.sync(true),
    erased: id => progress.purge(id)
  });
  account.returned();
  let R;
  try {
    R = new Renderer(canvas);
  } catch {
    return failed('Your browser offers no WebGL. Turn on hardware acceleration or use a current Chrome, Edge or Firefox.');
  }
  R.hfov = S.fov;
  if (S.quality !== 'high') R.setQuality(S.quality);
  const sound = new Sound();
  sound.vol = S.vol;
  sound.music = S.music;
  const heard = makeSounds(sound, breath);
  await breath();
  const world = new World(R.gl, R.scene),
    fx = new FX(R.scene, world, R.camera),
    vm = new ViewModel(R, sound),
    net = new Net(),
    input = new Input(canvas, S),
    cam = R.camera,
    pace = new Pace(S),
    effort = new Effort({ R, set: S, pace, note: t => ui.note(t) }),
    tally = new Tally(),
    haze = new Haze(R.scene, cam, world),
    blaze = new Blaze(R.scene, cam),
    progress = new Progress({ account, quiet, changed: () => made && (menu.page.draw(), menu.loadout.refresh(), tellCard()) }),
    ctx = { R, world, fx, haze, blaze, sound, vm, net, input, cam, pace, effort, tally, set: S, save, progress },
    ui = {},
    game = new Game({ ...ctx, ui, surveyor }),
    local = new Local({ ...ctx, game, hud: null }),
    hud = new Hud({ ...ctx, game, local });
  fx.litter = new Litter(R.scene, world, sound);
  local.hud = hud;
  game.local = local;
  const ledger = (game.ledger = new Ledger({ game, progress }));
  const stage = new Stage({ ...ctx, game }),
    menu = new Menu({ ...ctx, game, local, hud, stage, account }),
    lobby = new Lobby({ ...ctx, game, menu }),
    finish = new Finish({ game, hud, input }),
    veil = new Veil(game);
  stage.kit = () => menu.loadout.now;

  const inMatch = () => game.phase === 'play' || game.phase === 'end',
    card = () => cardOf(cleanLooks(progress.looks, progress.totals), progress.level.level, progress.prestige),
    /** drawing a card for the first time takes a moment, so all of them are drawn before somebody dies */
    drawCards = () => game.players.forEach(p => cardHtml(p.card, p.name, game.colorOf(p))),
    /** the others in the room see a level more or another card at once */
    tellCard = () => {
      const now = card();
      if (game.me && JSON.stringify(now) !== JSON.stringify(game.me.card)) game.req({ k: 'card', card: now });
    },
    me = () => ({ name: cleanName(S.name) || 'Player', color: S.color, card: card(), ...menu.loadout.mine() });
  let chatOpen = false,
    result = null,
    matchPoint = false,
    lastCall = false; // both are announced once per match
  const fresh = () => {
    result = finish.gained = null;
    matchPoint = lastCall = false;
  };

  // ---------- in and out of the running match
  const capture = new Capture({
    input,
    set: S,
    onLost: () => {
      if (menu.screen === null && inMatch() && !input.usingPad && !chatOpen) pause();
    },
    onFail: () => {
      if (!input.locked && menu.screen === null && !input.usingPad) $('click').hidden = false;
    }
  });
  const resume = (covered = false) => {
    sound.init();
    menu.show(null, covered === true);
    $('click').hidden = true;
    input.edge.clear(); // the key that closed the menu does nothing in the match
    return capture.take();
  };
  const pause = () => {
    capture.release();
    $('click').hidden = true;
    lobby.cover(); // whoever pauses may be streaming
    $('bToLobby').hidden = !game.isHost || game.practice;
    menu.show('pause');
  };
  const quickLoadout = () => {
    if (game.gunGame) return hud.toast('Gun Game', 'One kill per weapon. Finish with the knife');
    capture.release();
    $('click').hidden = true;
    menu.quickLoadout();
  };
  menu.resume = resume;
  menu.from.pause = null; // the way back from there is the match
  menu.capture = capture;
  input.onPadStart = () => {
    if (menu.screen === null) {
      if (inMatch()) pause();
    } else if (inMatch()) menu.back();
  };
  $('click').onclick = $('bRes').onclick = resume;
  addEventListener('beforeunload', e => {
    // leaving would hurt others, and Ctrl+W is one slip away while sliding forward
    if (inMatch() && (!net.alone || input.k.has('ControlLeft'))) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // ---------- starting, hosting, joining, leaving
  const config = () => ({
    mode: S.mode || 'ffa',
    anyMode: !S.mode,
    bots: S.roomBots,
    map: S.map || pick(DRAWN).id,
    rot: S.mapVote ? 2 : S.map ? 0 : 1,
    rules: {}
  });
  const begin = async () => {
    stage.clear();
    const taken = resume(true);
    // loading the map keeps the page busy, and the click must not grow old before it has opened full screen
    if (S.full && !capture.full) await Promise.race([taken, new Promise(r => setTimeout(r, 2500))]);
    if (game.phase === 'lobby') game.goOn();
  };
  const alone = cfg => {
    room.giveUp();
    net.close();
    game.cfg = { ...config(), rot: S.map ? 0 : 1, ...cfg };
    game.openLobby(me());
    // friends can come in at any time; the range stays private
    if (!game.practice) room.announce();
    begin();
  };
  $('bSolo').onclick = () => alone({ bots: S.bots, rules: custom.cleanRules({ skill: S.skill }) });
  $('bRange').onclick = () => alone({ mode: 'range', anyMode: false, map: RANGE.id, rot: 0, bots: 7 });
  $('bStart').onclick = () => {
    // nobody is here yet: bots keep the host busy, and friends drop into the running match
    if (game.players.size < 2) game.setRules({ bots: S.bots });
    begin();
  };
  $('bHost').onclick = () => room.open(undefined, false, true);
  const leaveMatch = () => {
    for (const id of ['top', 'board', 'dead', 'cam', 'click', 'finish']) $(id).hidden = true;
    result = null;
    ui.onHold(null);
    menu.announce(null);
    hud.clear();
  };
  const leave = msg => {
    ledger.leave();
    room.quit();
    room.away();
    game.clear();
    game.phase = 'menu';
    game.isHost = true;
    game.myId = 0;
    capture.release();
    leaveMatch();
    menu.show('home');
    menu.stat(msg || '', !!msg);
  };
  $('bLeave').onclick = $('bQuit').onclick = () => leave();
  $('bToLobby').onclick = () => game.emit({ k: 'lobby' });

  const room = new Room({ net, game, menu, lobby, ui, me, leave, set: S, config });

  // ---------- what the match tells the interface
  const big = (t, s, sign) => {
    $('big').innerHTML = `${sign ? icon(sign) : ''}${esc(t)}<small>${esc(s || '')}</small>`;
    $('toast').className = '';
    replay($('big'), sign ? 'on long' : 'on');
  };
  /** who has won, in a line: w is a team or a player of this name */
  const outcome = (w, name) => {
    if (!game.teamWin) return w === game.myId ? 'You win' : `${name || 'Nobody'} wins`;
    const { names } = game.mode;
    return w < 0 ? 'Nobody wins' : names ? `${names[w]} win` : `Your team ${w === game.me?.team ? 'wins' : 'loses'}`;
  };
  Object.assign(ui, {
    /** the way into a match begins (see game/arrival.js) or is over (null) */
    onLoad(l) {
      if (l)
        room.arrived?.(); // the host has answered, the rest is up to this machine
      else if (menu.screen === null && !input.locked && !input.usingPad) capture.take(); // the mouse was let go meanwhile
      veil.show(l);
    },
    /** the map could not be built. Rather out in the open than half a match */
    onStuck: () => leave('The map could not be loaded. Please reload the page.'),
    lobby() {
      menu.loadout.refresh(); // another rule can open or lock a part
      drawCards();
      lobby.draw();
      if (menu.screen === 'maps') menu.maps.draw();
      if (menu.screen === 'custom') menu.custom.draw();
    },
    toLobby() {
      capture.release();
      leaveMatch();
      lobby.draw();
      menu.show('lobby');
    },
    /** the match stands still while the room changes hands */
    onHold(title, sub) {
      $('hold').hidden = !title || !inMatch();
      $('hold').innerHTML = title ? `<b>${esc(title)}</b><p>${esc(sub)}</p>` : '';
      lobby.hold = title ? `${title}. ${sub}.` : '';
      lobby.draw();
    },
    /** back in the same match, or the match goes on */
    onResume() {
      room.arrived?.();
      if (!game.hold) ui.onHold(null);
      else ui.onHold('The room has a new host', 'Waiting for the others');
      $('bToLobby').hidden = !game.isHost;
    },
    onInit() {
      room.arrived?.();
      room.seated();
      menu.loadout.refresh();
      ui.onHold(null);
      menu.stat('');
      if (inMatch()) {
        drawCards();
        remember({ game, world, net });
        tally.clear();
        $('top').hidden = false;
        stage.clear();
        local.reset();
        fresh();
        const end = game.winners.result;
        if (end) {
          // they come in at the podium and have not played, so they neither win nor lose
          result = { text: 'MATCH OVER', sub: outcome(end.win, end.name) };
          finish.result(result);
          menu.announce(result.text);
        }
        menu.show(null, true);
        $('click').hidden = false;
      } else {
        lobby.draw();
        menu.show('lobby');
      }
    },
    onStart() {
      menu.loadout.refresh(); // the mode may only be drawn now
      drawCards();
      stage.clear();
      local.reset();
      fresh();
      menu.announce(null);
      $('board').hidden = true;
      $('top').hidden = false;
      $('feed').innerHTML = '';
      menu.begun();
      if (['lobby', 'maps', 'custom'].includes(menu.screen)) {
        menu.show(null, true);
        capture.take();
      }
      remember({ game, world, net });
      tally.clear();
      big(world.def.name, `${game.mode.name}. ${game.mode.desc}`);
    },
    onEnd(w) {
      const team = game.teamWin,
        won = team ? w === game.me?.team : w === game.myId;
      result = {
        text: team && w < 0 ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT',
        sub: won && !game.mode.names ? 'You win' : outcome(w, game.players.get(w)?.name),
        score: team && [game.me?.team || 0, 1 - (game.me?.team || 0)].map(t => game.teamScore[t])
      };
      hud.mourn = result.text === 'DEFEAT';
      const report = ledger.end(team && w < 0 ? null : won),
        balance = ledger.book.end(w);
      finish.gained = report && progress.add(report); // for the end of the match
      if (balance) progress.balance(balance);
      if (!sound.tune(won ? 'victory' : 'defeat')) sound.play(won ? 'win' : 'lose', { vol: 0.9 });
      $('dead').hidden = true;
      hud.hush();
      $('toast').className = $('big').className = ''; // the headline takes their place
      clearTimeout(hud.later);
      finish.result(result);
      menu.announce(result.text, true);
    },
    score() {
      const last = game.mode.limit - 1;
      if (game.phase !== 'play' || matchPoint) return;
      let who;
      if (game.teamWin) {
        const t = game.mode.point ? game.teamScore.indexOf(last) : -1;
        if (t >= 0) who = t === game.me?.team ? 'We need one more' : 'They need one more';
      } else {
        const [t] = ranking(game);
        if (t?.score === last) who = t.id === game.myId ? 'One more!' : `${t.name} needs one more`;
      }
      if (!who) return;
      matchPoint = true;
      hud.toast('Match point', who);
      if (lastCall || !sound.tune('point')) sound.play('matchpoint', { vol: 0.5, vary: 0 });
    },
    note(t) {
      const d = document.createElement('div');
      d.textContent = t;
      $('notes').append(d);
      setTimeout(() => d.remove(), 4500);
    },
    /** somebody else calls in a streak */
    called(p, what) {
      ui.note(`${game.me && game.enemy(game.me, p) ? 'Enemy' : 'Friendly'} ${what}`);
    },
    /** something about the goal of the match, in a line and with a sound */
    news(title, sub) {
      hud.toast(title, sub);
      sound.play('captured', { vol: 0.4, wet: 0.2, vary: 0 });
    },
    /** a round begins: which side one is on this time. It stays for the whole countdown, and in the first round takes the place of
     *  the map's name */
    begins(title, sub, sign) {
      hud.hush(); // what the last round brought has made room
      big(title, sub, sign);
      sound.play('captured', { vol: 0.4, wet: 0.2, vary: 0 });
    },
    /** a round is over; t: the team that has won it */
    round(t, how) {
      const ours = t === game.me?.team;
      big(ours ? 'Round won' : 'Round lost', how);
      sound.play(ours ? 'captured' : 'lost', { vol: 0.6, wet: 0.2, vary: 0 });
    },
    tell(what, p) {
      const me = p === game.me;
      if (what === 'infected')
        big(me ? 'You are infected' : 'Infected', me ? 'Get them all with your knife' : `${p.name} has turned. Stay away and stay together`);
      if (what === 'last') big(me ? 'You are the last one' : 'One left', me ? 'Hold out until the time is up' : `Only ${p.name} is still standing`);
      if (what === 'juggernaut') {
        if (me) big('Juggernaut', 'They are all after you. Every kill is a point');
        else hud.toast(`${p.name} is the Juggernaut`, 'Bring it down');
      }
      sound.play(what === 'last' ? 'heavy' : 'turned', { vol: 0.6 });
    },
    captured({ z, t, by }) {
      const ours = t === game.me?.team;
      if (by.includes(game.myId)) {
        hud.award('Captured', `Zone ${LETTERS[z]}`, POINTS.capture);
      } else hud.toast(`${ours ? 'We have' : 'They have'} ${LETTERS[z]}`, '');
      sound.play(ours ? 'captured' : 'lost', { vol: 0.45, wet: 0.2, vary: 0 });
    },
    feed: (e, v, b) => hud.feed(e, v, b),
    sting: color => hud.sting(color),
    /** a replay begins (see Hud.replay) or ends (null) */
    replay(r) {
      hud.replay(r);
      if (result) menu.announce(r || game.replay.busy ? null : result.text);
    },
    points(what, whom, n) {
      hud.award(what, whom, n);
    },
    chat(p, t) {
      const d = document.createElement('div');
      d.innerHTML = `<b style="color:${game.colorOf(p)}">${esc(p.name)}</b> ${esc(t)}`;
      $('chl').append(d);
      while ($('chl').children.length > 6) $('chl').firstChild.remove();
      setTimeout(() => d.remove(), 9000);
    }
  });

  // ---------- chat
  const closeChat = () => {
    $('chi').hidden = true;
    chatOpen = input.typing = false;
  };
  // in a window the browser takes Esc for itself and only frees the mouse; in full screen it arrives here
  input.onKey = e => {
    if ($('kickDialog').open) return;
    if (e.code !== 'Escape' || game.loading || performance.now() - capture.freed < 250) return;
    if (menu.screen === null) inMatch() && pause();
    else if (menu.screen !== 'pause' && menu.from[menu.screen] === undefined) capture.leave();
    // the browser frees the mouse once more at the end of this key press, so in a window it is taken a moment later
    else setTimeout(() => menu.screen && menu.back(), capture.full ? 0 : 150);
  };
  const openChat = () => {
    chatOpen = input.typing = true;
    input.k.clear();
    $('chi').hidden = false;
    $('chi').value = '';
    $('chi').focus();
  };
  $('chi').onkeydown = e => {
    e.stopPropagation();
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    const t = $('chi').value.trim();
    if (e.key === 'Enter' && t) game.req({ k: 'chat', t });
    $('chi').blur();
  };
  $('chi').onblur = () => {
    closeChat();
    if (!input.locked && inMatch() && !menu.screen) $('click').hidden = false;
  };

  // ---------- network
  const safely = fn => {
    try {
      fn();
    } catch (e) {
      console.error(e);
    }
  };
  net.onSignal = () => lobby.draw();
  net.onMsg = (id, m) =>
    safely(() => {
      if (game.isHost) {
        game.handle(id, m);
        if (m?.k === 'hello' && net.links.size) room.seated(); // from now on a reload leads back: somebody is waiting
      } else if (m && m.k) game.on(m);
    });
  net.onState = (id, b) => safely(() => game.gotState(id, b));

  // ---------- silent while another window or tab is in front
  const listen = () => sound.setAway(S.muteAway && (document.hidden || !document.hasFocus()));
  for (const e of ['focus', 'blur']) addEventListener(e, listen);
  document.addEventListener('visibilitychange', listen);
  listen();

  // ---------- frame loop
  addEventListener('resize', () => {
    R.resize();
    hud.resize();
    menu.title.resize();
  });
  let last = performance.now(),
    simLast = last;
  /** its own key closes the loadout again; on the controller LB and RB switch, A and B close */
  const loadoutKeys = I => {
    const pad = input.padHit,
      by = pad ? pad[5] - pad[4] : 0;
    if (by) menu.loadout.step(by);
    if (!menu.loadout.quick || !(I.loadout || pad?.[0] || pad?.[1])) return;
    if (I.loadout) while (menu.loadout.up()); // the key leads back into the match from anywhere on the page
    menu.back();
  };
  /** alone against bots a menu stops the match. With others in the room it goes on, and so it does behind the loadout key */
  const paused = () => !game.loading && inMatch() && net.alone && menu.screen !== null && !(menu.screen === 'loadout' && menu.loadout.quick);
  const step = (dt, vis) => {
    // behind the cover there is time, over a menu half of what there is between two pictures, and next to nothing beside the films
    game.work(game.loading ? 45 : !vis ? 50 : inMatch() ? 2.5 : Math.max(4, 500 / (pace.rate || 60)));
    if (!stock.done) stock.work(game.loading || !vis ? 30 : 3);
    let I = input.poll();
    if (I.chat && !chatOpen && inMatch() && !menu.screen && !net.alone) openChat();
    if (I.loadout && menu.screen === null && !chatOpen && game.phase === 'play') quickLoadout();
    else if (menu.screen === 'loadout') loadoutKeys(I);
    if (menu.screen !== null || chatOpen || !$('click').hidden) I = input.idle(I);
    if (paused()) return I;
    game.update(dt, vis);
    if (I.jump && finish.open && finish.gain.done && !I.score && game.phase === 'end' && !game.me?.readyNext) game.req({ k: 'readyNext' });
    if (I.vote >= 0 && finish.open && game.vote) game.req({ k: 'vote', i: I.vote });
    if (inMatch() && !game.hold && !game.loading) local.update(dt, I);
    if (game.phase === 'play' && game.left < 30 && !lastCall) {
      lastCall = true;
      hud.toast('30 seconds left');
      sound.tune('final');
    }
    return I;
  };
  /** the weapon in front of the picture: in the own life and through the eyes of a killer */
  const hands = () => !game.winners.on && (game.replay.clip ? !game.replay.outside : !!game.me?.alive && !local.approach.on);
  const menuView = dt => {
    R.final.u.hurt.value = R.final.u.low.value = R.final.u.flash.value = R.final.u.scope.value = R.final.u.kill.value = R.final.u.serum.value = 0;
    sound.setLow(0);
    if (menu.screen === 'maps') stage.survey(dt);
    else
      stage.scene(
        dt,
        menu.screen === 'home' || menu.screen === 'lobby' ? menu.screen : menu.screen === 'loadout' ? 'loadout' : stage.last || 'home',
        hud.overlay
      );
    if (menu.screen === 'home' || menu.screen === 'lobby') stage.last = menu.screen;
    sound.listener(cam.position, V(0, 0, -1).applyQuaternion(cam.quaternion));
  };
  /** what lies over the whole picture: the scoreboard while its key is held, and the end of the match */
  const panels = (play, score) => {
    const board = play && menu.screen === null && score;
    $('board').classList.toggle('res', !!result);
    if (board) hud.txt('board', boardHtml(game, net, result), true);
    $('board').hidden = !board;
    finish.draw(!!result && play && menu.screen === null && !game.replay.busy, board);
  };
  const goingOn = {}; // for the report on how a match ran
  const frame = now => {
    requestAnimationFrame(frame);
    if (!pace.tick(now)) return;
    const real = (now - last) / 1000,
      dt = Math.min(real, 0.1);
    last = now;
    if (dt <= 0) return;
    simLast = performance.now();
    const still = paused();
    if (!still) world.update(dt * game.drag);
    const I = step(dt, true),
      play = inMatch();
    veil.frame(menu.screen === 'maps');
    world.lightPads(play || game.loading);
    if (game.loading) return menu.frame(dt); // it draws its own pictures
    R.vmVisible = play && hands();
    if (!still) hud.draw(dt);
    if (!play) menuView(dt);
    stage.rackUp(dt, menu.screen === 'loadout');
    if (!still) fx.update(dt * game.drag);
    panels(play, I.score);
    menu.frame(dt);
    if (play && !still) sound.hums(world.map.hums, p => world.col.los(p, cam.position));
    sound.setScene(play ? world.def.sounds || world.id : null);
    sound.setEnding(play ? game.winners.on || game.replay.backing : 0, !game.winners.on);
    if (!menu.covered) R.render(dt);
    hud.txt('fps', S.showFps ? `${pace.fps} FPS` : '');
    if (play && menu.screen === null && document.hasFocus()) {
      effort.tick(real);
      goingOn['With smoke or fire'] = game.areas.length > 0;
      goingOn['In smoke'] = haze.inside > 0;
      goingOn['Films and podium'] = game.replay.busy || game.winners.on;
      tally.add(real * 1000, performance.now() - simLast, goingOn);
    } else effort.clear();
  };
  // the driver has thrown everything away, and what was drawn once on the card is gone for good
  R.gl.domElement.addEventListener('webglcontextlost', () => {
    capture.release();
    veil.broken();
  });
  // keeps the match alive for everyone else when this tab is in the background
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
    w.onmessage = () => {
      const n = performance.now();
      if (n - simLast < 90) return;
      let dt = Math.min((n - simLast) / 1000, 0.5);
      simLast = last = n;
      for (; dt > 0; dt -= 0.05) if (inMatch() || game.phase === 'lobby') step(Math.min(dt, 0.05), false);
    };
  } catch {
    // without a worker the match simply pauses with the tab
  }

  const stock = (game.stock = new Stock({
    R,
    world,
    fx,
    vm,
    cam,
    game,
    bodies,
    icons: hud.icons,
    onIcons: () => menu.screen === 'loadout' && menu.loadout.redraw()
  }));
  if (DEV)
    window.NG = {
      account,
      progress,
      ledger,
      finish,
      game,
      local,
      net,
      room,
      S,
      R,
      vm,
      hud,
      input,
      fx,
      world,
      ui,
      menu,
      stage,
      pace,
      stock,
      rules: { ...data, ...loadouts, ...perks, ...custom, ...minds },
      step,
      resume,
      capture,
      show: s => menu.show(s),
      sound,
      frame: dt => {
        world.update(dt);
        const I = step(dt, true);
        fx.update(dt);
        hud.draw(dt);
        if (inMatch()) panels(true, I.score);
        R.vmVisible = hands();
        R.render(dt);
      }
    };
  await bodies;
  loading('map');
  game.setMap(first, true);
  while (game.coming) (game.work(30), await breath());
  menuView(0.001); // puts the soldier on the stage, so that he is warmed up as well
  loading('graphics');
  const mine = menu.loadout.now;
  await stock.first(loadouts.PARTS.filter(p => p.info === data.WEAPONS).map(p => mine[p.key]));
  await breath();
  menuView(0.001);
  R.vmVisible = false;
  R.render(0.001);
  if (newHere) effort.begin(R.time());
  await breath();
  menu.show('home');
  menu.frame(0); // the headline has to be there before the loading screen lets go of it
  if (!room.invitation()) room.reloaded();
  made = true;
  if (!surveyor.worker) await heard; // no other thread: then the menu waits for the sounds
  heard.then(fetchAhead);
  account.start().then(() => account.trouble && menu.screen === 'home' && game.phase === 'menu' && menu.go('account'));
  if (DEV) {
    // the tests begin with everything there is
    for (; !stock.done; await breath()) stock.work(200);
    stock.draw();
  }
  await breath();
  requestAnimationFrame(t => {
    last = t;
    requestAnimationFrame(frame);
    loaded();
    if (DEV) window.READY = 1;
  });
}

boot().catch(e => {
  console.error(e);
  failed('Something went wrong while starting. Please reload the page.');
});
