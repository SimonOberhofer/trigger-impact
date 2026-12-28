// node test/mpkick.mjs <broker>   two browsers and a real WebRTC connection
import { ok } from './_page.mjs';
import { closeAll, enter, host, join } from './_room.mjs';
try {
  const H = await join('Hostine');
  const C = await join('Clemens');
  const code = await host(H);
  const lobby = () => C.waitForSelector('#lobby:not([hidden])', { timeout: 25000 });
  await enter(C, code);
  await lobby();
  const id = await C.evaluate(() => NG.game.myId);
  ok(!(await C.locator('[data-kick], #lockRoom:visible').count()), 'guests have no moderation controls');
  ok((await H.locator('[data-kick]').count()) === 1, 'only a remote player can be kicked');
  await H.click('[data-kick]');
  ok((await H.textContent('#kickTitle')).includes('Clemens'), 'confirm the intended player');
  await H.keyboard.press('Escape');
  await H.waitForSelector('#kickDialog', { state: 'hidden' });
  await H.click('#lockRoom');
  await C.waitForFunction(() => NG.game.cfg.locked);
  await H.click('[data-kick]');
  await H.click('#kickConfirm');
  await C.waitForFunction(() => NG.menu.screen === 'home' && /kicked/.test(document.getElementById('stat').textContent));
  ok(
    await C.evaluate(() => !NG.net.role && !NG.room.trail && !sessionStorage.getItem('impact-seat')),
    'no host migration or saved seat after a kick'
  );
  ok(
    await H.evaluate(i => !NG.game.players.has(i) && !NG.game.gone.has(i) && NG.game.humans === 1 && NG.game.players.size === 4, id),
    'bots stay and seat is released'
  );
  await C.evaluate(c => (location.hash = c), code);
  await C.waitForFunction(() => /locked/.test(document.getElementById('stat').textContent));
  ok(await H.evaluate(() => NG.game.humans === 1 && NG.net.links.size === 0), 'locked room rejects invite');
  await H.click('#lockRoom');
  await enter(C, code);
  await lobby();
  ok(await H.evaluate(() => NG.game.humans === 2), 'same code works again after unlocking');
  await H.click('[data-kick]');
  await C.click('#bLeave');
  await H.waitForSelector('#kickDialog', { state: 'hidden' });
  ok(await H.evaluate(() => NG.game.humans === 1), 'leaving while confirmation is open cancels it');
  await H.click('#lockRoom');
  await enter(C, code);
  await lobby();
  ok(await C.evaluate(() => NG.game.cfg.locked && !NG.game.isHost), 'known guest can reclaim the seat while locked');
  await H.click('#bLeave');
  await C.waitForFunction(() => NG.game.isHost && !NG.game.hold && NG.net.sig?.up);
  ok(await C.evaluate(() => NG.game.cfg.locked && !document.getElementById('lockRoom').hidden), 'lock and controls pass to the new host');
  await C.click('#lockRoom');
  await enter(H, code);
  await H.waitForSelector('#lobby:not([hidden])');
  await C.waitForSelector('[data-kick="0"]');
  await C.click('[data-kick="0"]');
  await C.click('#kickConfirm');
  await H.waitForFunction(() => NG.menu.screen === 'home' && /kicked/.test(document.getElementById('stat').textContent));
  ok(await C.evaluate(() => NG.game.humans === 1 && NG.game.isHost), 'new host can kick the former host in seat zero');
  ok(!H.errors.length && !C.errors.length, 'no browser errors');
} finally {
  await closeAll();
}
