// node test/impact.mjs   what hits do to a body, and the abilities of the three colours: rope, dash, pulse; the stun grenade, the jump off a wall
import { open, ok, solo } from './_page.mjs';
const { b, p } = await open({ w: 480, h: 270, settings: { bots: 3, map: 'depot' } });
await solo(p);
const out = await p
  .evaluate(() => {
    const { game: G, local: L, rules } = NG,
      { ABILITIES, PLATES, WEAPONS, tagged } = rules,
      res = [],
      is = (c, t) => res.push([!!c, t]),
      keys = {},
      poll = NG.input.poll.bind(NG.input),
      run = (s, each) => {
        for (let i = 0; i < Math.round(s * 60); i++) {
          NG.world.update(1 / 60);
          NG.step(1 / 60, true);
          each?.();
        }
      };
    NG.input.poll = () => ({ ...poll(), ...keys });
    const press = (k, s = 1 / 60) => {
        keys[k] = true;
        run(s);
        delete keys[k];
      },
      me = G.me,
      bots = [...G.players.values()].filter(q => q.bot),
      [A, B] = bots,
      V = me.s.p.clone().constructor;
    for (const q of bots) q.brain.update = dt => q.brain.body.act(dt, { x: 0, z: 0, slot: -1, cast: -1 });
    // open ground under the sky
    const up = new V(0, 1, 0),
      n = G.nav.good
        .filter(n => n.y < 0.5 && !G.world.col.ray(new V(n.x, n.y + 1, n.z), up, 20))
        .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0],
      home = new V(n.x, n.y + 0.02, n.z),
      free = (o, n = 32) =>
        Array.from({ length: n }, (_, i) => new V(-Math.sin((i / n) * 6.283), 0, -Math.cos((i / n) * 6.283)))
          .map(d => [G.world.col.ray(o.clone().add(new V(0, 1, 0)), d, 60)?.dist ?? 60, d])
          .sort((a, b) => b[0] - a[0]),
      f = free(home)[0][1];
    const life = (q, what = {}) => {
      Object.assign(
        q,
        rules.cleanLoadout({ p1: 'butcher', p2: 'move', p3: 'spotter', wild: 'ghost', pri: 'm4', spe: 'r870', t1: 'grenade', t2: 'flash', ...what })
      );
      if (q.alive) G.kill(q, q === B ? A : B, 'm4', false);
      for (const x of G.roster) x.score = 0;
      G.time += 1;
      G.spawn(q);
      for (let i = 0; i < 200 && !q.alive; i++) run(0.1);
      q.safe = 0;
    };
    const place = (q, at) => {
        const { mv } = G.bodyOf(q);
        mv.reset(at, 0);
        q.s.p.copy(at);
      },
      look = at => {
        const d = at.clone().sub(L.eye());
        L.yaw = Math.atan2(-d.x, -d.z);
        L.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
        L.rec = [0, 0];
        L.recT = [0, 0];
      },
      three = (a, b, c) => ({ p1: a, p2: b, p3: c }),
      ahead = d => home.clone().addScaledVector(f, d);

    // ---------- hits
    life(me);
    life(A);
    // the whole of a shot in the body of somebody, and where it has moved them half a second later
    const pushed = id => {
      const w = WEAPONS[id];
      place(A, ahead(4));
      run(0.3);
      const from = A.s.p.clone();
      A.hp = 100;
      A.sh = 200;
      G.damage(A, me, w.body * (w.mode === 'charge' ? 1 : w.pellets || 1), false, id, f.toArray());
      run(0.5);
      return A.s.p.distanceTo(from);
    };
    const far = Object.keys(WEAPONS).filter(id => !WEAPONS[id].shot && pushed(id) > 0.02);
    is(!far.length, 'no weapon pushes whoever it hits' + (far.length ? ', but ' + far : ''));
    place(A, ahead(4));
    run(0.3);
    G.damage(A, me, 18, false, 'm249', f.toArray());
    const held = A.brain.mv.slowK;
    is(held === WEAPONS.m249.hit.slow[0] && A.brain.mv.slowT > 0, 'the machine gun slows');
    A.sh = 200;
    G.damage(A, me, 20, false, 'vector', f.toArray());
    const melted = 200 - A.sh;
    A.sh = 200;
    G.damage(A, me, 20, false, 'm4', f.toArray());
    is(melted === Math.round(20 * WEAPONS.vector.hit.melt) && A.sh === 180, 'the Vector melts plates: ' + [melted, 200 - A.sh]);
    place(me, home);
    L.equip('r870');
    run(1.5);
    const jump = shoot => {
      place(me, home);
      run(0.6);
      L.pitch = -1.5;
      press('jump');
      let top = 0;
      run(0.25);
      if (shoot) Object.assign(keys, { fire: true, fireEdge: true });
      run(1 / 60);
      Object.assign(keys, { fire: false, fireEdge: false });
      run(0.7, () => (top = Math.max(top, me.s.p.y - home.y)));
      return top;
    };
    const shells = L.it.mag,
      [low, high] = [jump(false), jump(true)];
    is(
      L.it.mag < shells && Math.abs(high - low) < 0.05,
      `nor whoever fires it: a jump of ${low.toFixed(2)} m, ${high.toFixed(2)} m with a shot of the 870`
    );
    place(me, home);
    run(0.5);
    me.hp = 100;
    me.sh = 200;
    const s0 = me.sh;
    let top = 0;
    G.explode(me, { ty: 'r', n: 999, p: home.clone().addScaledVector(f, 0.3), v: new V(), m: A.av.g.clone() });
    run(0.8, () => (top = Math.max(top, me.s.p.y - home.y)));
    is(
      top > 2 && me.alive && me.sh + me.hp > 120,
      `a rocket at the own feet throws high and does not kill: ${top.toFixed(1)} m, ${s0 + 100 - me.sh - me.hp} damage`
    );

    // ---------- green
    life(me, three('suit', 'move', 'unshaken'));
    is(
      me.kit.ab === 'hook' && me.kit.t2 === 'flash',
      'the ability has its place beside both grenades, whatever the perks: ' + [me.kit.ab, me.kit.t2]
    );
    place(me, home);
    run(0.5);
    const spot = (() => {
      for (const up of [0.25, 0.15, 0.05, 0])
        for (const [, d] of free(home)) {
          const way = new V(d.x, up, d.z).normalize(),
            at = G.grip(L.eye(), way)?.at;
          if (at && at.distanceTo(L.eye()) > 9) return at;
        }
    })();
    look(spot);
    const began = me.s.p.distanceTo(spot),
      mag = L.it.mag;
    press('abilityEdge');
    is(!!L.rope && L.bag.ab < 0.1, 'the key sends the hook');
    const line = () => G.lines.get(me.id)?.rope.all.visible;
    run(0.1);
    is(line() && G.replay.events.some(x => x.e.k === 'hook' && x.e.id === me.id && x.e.p), 'its rope is in the picture and on film');
    Object.assign(keys, { fire: true, fireEdge: true });
    let quick = 0,
      t = 0;
    while (L.rope && t < 3) {
      run(1 / 60, () => (quick = Math.max(quick, L.mv.vel.length())));
      t += 1 / 60;
    }
    Object.assign(keys, { fire: false, fireEdge: false });
    is(me.s.p.distanceTo(spot) < 2.5 && quick > 15 && t < 2, `it pulls there, ${began.toFixed(1)} m in ${t.toFixed(2)} s, ${quick.toFixed(1)} m/s`);
    const coils = line();
    run(0.5);
    is(coils && !line(), 'let go of, the rope comes back and is gone');
    is(mag - L.it.mag <= 1, 'without a shot on the way: ' + (mag - L.it.mag));
    place(me, home);
    run(0.6);
    L.bag.ab = 1;
    look(spot);
    press('abilityEdge');
    run(0.45);
    const on = !!L.mv.tow;
    G.stunAll(me.s.p.clone(), A, rules.BLAST.stun.stun);
    L.bag.ab = 1;
    press('abilityEdge');
    is(
      on && !L.rope && !L.mv.tow && L.mv.slowT > 1,
      'a stun grenade cuts the rope, slows, and there is no other for a while: ' + [on, !!L.rope, !!L.mv.tow, L.mv.slowT]
    );
    me.sh = 10;
    me.hp = 100;
    G.damage(me, B, 300, true, 'awm', [0, 0, 1]);
    const once = me.hp;
    me.sh = 10;
    G.damage(me, B, 300, true, 'awm', [0, 0, 1]);
    is(once === 100 && me.hp === 100 && !me.sh, 'the last plate takes the rest, every time');

    // ---------- red
    life(me, three('butcher', 'quickdraw', 'snap'));
    place(me, home);
    run(0.6);
    life(A);
    me.sh = 0;
    L.it.mag = 2;
    G.damage(A, me, 400, false, 'm4', [0, 0, 1]);
    is(
      me.kit.ab === 'hook' && me.sh === 4 * PLATES.hp && L.it.mag === 30,
      'three red perks: a kill brings all plates and a full magazine, and no other ability: ' + [me.kit.ab, me.sh, L.it.mag]
    );

    // ---------- blue
    life(me, three('sense', 'supplier', 'spotter'));
    life(A);
    life(B);
    place(me, home);
    place(A, ahead(6));
    place(B, ahead(6));
    G.damage(A, me, 10, false, 'm4', [0, 0, 1]);
    me.sh = 0;
    G.damage(A, B, 400, false, 'm4', [0, 0, 1]);
    is(me.sh === me.traits.owed * PLATES.hp, 'and whoever of them dies brings plates: ' + me.sh);

    // ---------- the pulse, a streak
    life(me);
    life(A);
    life(B);
    place(me, home);
    place(A, ahead(6));
    place(B, ahead(6));
    B.s.p.y -= 60;
    me.got = ['pulse', null, null];
    keys.cast = 0;
    run(1 / 60);
    keys.cast = -1;
    is(tagged(G, me, A) && !tagged(G, me, B) && !me.got[0], 'a pulse shows who is near through walls, once');

    // ---------- the shield
    life(me, { ab: 'shield' });
    place(me, home);
    run(0.6);
    L.yaw = Math.atan2(-f.x, -f.z);
    run(0.1);
    me.sh = 50;
    const front = [-f.x, 0, -f.z],
      shots = n => [0, 0, 0, 0].slice(0, n).forEach(() => G.damage(me, A, 50, false, 'm4', front));
    press('abilityEdge');
    is(!!L.ward && !!me.ward && L.bag.ab < 0.1, 'the key raises the shield');
    shots(4);
    is(me.hp === 100 && me.sh === 50 + 2 * PLATES.hp, 'bullets from the front become plates: ' + me.sh);
    G.damage(me, A, 30, false, 'm4', [f.x, 0, f.z]);
    G.damage(me, A, 30, false, 'knife', front);
    G.damage(me, A, 30, false, 'grenade', front);
    is(me.sh === 60, 'from behind, by a knife or a blast it does not help: ' + me.sh);
    me.sh = 200;
    shots(4);
    is(me.sh === 200, 'and never more plates than there is room for');
    const full = L.it.mag;
    Object.assign(keys, { fire: true, fireEdge: true });
    run(1 / 60);
    keys.fireEdge = false;
    const shut = !L.ward && !me.ward && L.it.mag === full;
    run(0.4);
    keys.fire = false;
    is(shut && L.it.mag < full, 'the trigger puts it away, and a moment later the weapon fires');
    L.bag.ab = 1;
    press('abilityEdge');
    me.wardT = 0;
    run(0.1);
    L.bag.ab = 1;
    press('abilityEdge');
    press('abilityEdge');
    run(2);
    is(!L.ward && !me.ward && !G.panes.size, 'after its time it is gone by itself');

    // ---------- a mine
    life(me, { t1: 'mine' });
    life(A);
    place(me, home);
    place(A, ahead(12));
    run(0.5);
    const lay = () => {
        G.boomFx(ahead(3), 'mine', me.id);
        return [...G.gadgets.values()].at(-1);
      },
      one = lay();
    run(1.5);
    place(me, ahead(3));
    run(1);
    is(one.alive && me.sh === 200, 'a mine leaves its owner alone');
    place(me, home);
    place(A, ahead(4));
    run(0.1);
    const woke = one.tgt === A && one.alive;
    run(0.6);
    const hurt = 300 - A.hp - A.sh;
    is(woke && !one.alive && hurt > 100 && A.alive, 'it clicks, then it goes off under an enemy and does not kill at full health: ' + hurt);
    const two = [lay(), lay(), lay()];
    is(!two[0].alive && two[1].alive && two[2].alive, 'two at a time, the oldest goes');
    G.damage(two[1], A, 50, false, 'm4', [0, 0, 1]);
    is(!two[1].alive, 'and it can be shot');
    G.clearGadgets();

    // ---------- off a wall
    life(me);
    // a wall high enough, and nothing else close to it
    const clear = (h, d) => G.world.col.ray(home.clone().add(new V(0, h, 0)), d, 60)?.dist ?? 60,
      [near, d] = free(home).find(([n, d]) => n > 4 && n < 50 && [0.3, 2, 3].every(h => Math.abs(clear(h, d) - n) < 0.1));
    place(me, home.clone().addScaledVector(d, near - 0.5));
    run(0.4);
    L.yaw = Math.atan2(-d.x, -d.z);
    keys.z = -1;
    press('jump');
    run(0.2);
    keys.z = 1;
    press('jump');
    run(0.05);
    const off = L.mv.vel.x * L.mv.wallX + L.mv.vel.z * L.mv.wallZ;
    delete keys.z;
    is(off > 6, 'the second jump kicks off the wall: ' + off.toFixed(1) + ' m/s');

    // ---------- the core in the middle
    life(me);
    life(A);
    place(A, ahead(6));
    G.soon = null;
    G.powerN = 1;
    G.heavyAt = G.matchT + 8;
    run(0.1);
    const told = G.soon?.y === 'core' && G.soon.t > 7;
    G.heavyAt = G.matchT;
    run(0.1);
    const lies = [...G.picks.values()].find(k => k.y === 'core');
    if (lies) {
      me.s.p.copy(lies.p);
      G.take(me, lies.i);
    } // or somebody stands there already
    place(me, home);
    L.bag.t1 = 0;
    run(0.5);
    is(
      told && !G.soon && me.coreT > 15 && L.bag.t1 > 0.1,
      'the Impact Core is announced, and grenades come back at once: ' + [told, !!lies, me.coreT.toFixed(1), A.coreT.toFixed(1), L.bag.t1.toFixed(2)]
    );
    is(G.forceOf(me) > 2 * G.forceOf(B) && G.haste(me, 'm4') > 1, 'whoever has it hits harder and runs faster');
    me.coreT = 0;

    // ---------- up onto a roof, and out of the map
    life(me, three('suit', 'move', 'unshaken'));
    const roof = (() => {
      for (const n of G.nav.good)
        for (const d of [new V(1, 0, 0), new V(-1, 0, 0), new V(0, 0, 1), new V(0, 0, -1)]) {
          const eye = new V(n.x, n.y + 1.6, n.z),
            wall = G.world.col.ray(eye, d, 12);
          if (!wall || wall.dist < 4 || Math.abs(wall.normal.y) > 0.3) continue;
          const top = G.world.col.ray(
            wall.point
              .clone()
              .addScaledVector(d, 1.2)
              .setY(n.y + 9),
            up.clone().negate(),
            9
          );
          if (!top || top.normal.y < 0.8 || top.point.y - n.y < 3.5 || G.footing(top.point) || G.outside(top.point)) continue;
          const edge = wall.point
              .clone()
              .addScaledVector(d, 0.05)
              .setY(top.point.y - 0.2),
            hold = G.grip(eye, edge.clone().sub(eye).normalize());
          if (hold && Math.abs(hold.n.y) < 0.3 && hold.at.distanceTo(edge) < 0.3) return { from: new V(n.x, n.y + 0.02, n.z), edge, y: top.point.y };
        }
    })();
    place(me, roof.from);
    run(0.6);
    L.bag.ab = 1;
    look(roof.edge);
    press('abilityEdge');
    keys.z = -1;
    run(1.2);
    delete keys.z;
    run(0.5);
    is(me.s.p.y > roof.y - 0.1 && me.s.grounded, `a hook in the edge of a roof takes one up there: ${me.s.p.y.toFixed(1)} of ${roof.y.toFixed(1)} m`);
    const drop = G.dropSpot(me.s.p.clone());
    run(9);
    is(me.alive && !me.away && G.footing(drop), 'one can stay there, and what is dropped there lies where everybody can get it');
    G.mode.low = true;
    run(1);
    const sent = me.away?.up && me.alive;
    run(6);
    delete G.mode.low;
    is(sent && !me.alive, 'not in a mode without roofs: there one is told first');
    life(me);
    const beyond = new V(G.world.map.bounds.x + 4, 6, 0),
      stay = s => run(s, () => place(me, beyond));
    stay(4);
    NG.hud.draw(1 / 60);
    const out = !!me.away && me.alive && document.getElementById('away').textContent;
    place(me, home);
    run(0.2);
    const back = !me.away && me.alive;
    stay(7);
    is(/^[1-3]Outside/.test(out) && back && !me.alive, 'outside of the map one sees how long there is to come back: ' + out);
    return res;
  })
  .catch(e => [[false, e.stack || e.message]]);
for (const [c, t] of out) ok(c, t);
ok(!p.errors.length, 'no errors ' + p.errors.slice(0, 2));
await b.close();
