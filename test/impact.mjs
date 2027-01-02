// node test/impact.mjs   what hits do to a body, the grapple and the climb, the pulse, mines, the stun grenade, the jump off a wall, back on the map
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
    // from where a roof is in reach, and how to look at it: some metres away, higher than one can jump
    const roof = (() => {
      for (const n of G.nav.good)
        for (const [, d] of free(new V(n.x, n.y, n.z), 16))
          for (const up of [0.3, 0.5]) {
            const eye = new V(n.x, n.y + 1.66, n.z),
              way = new V(d.x, up, d.z).normalize(),
              e = G.grip(eye, way);
            if (e && e.at.distanceTo(eye) > 7 && e.at.y - n.y > 3.5 && !G.footing(e.stand)) return { ...e, from: new V(n.x, n.y + 0.02, n.z) };
          }
    })();
    const spot = roof.at,
      line = () => !!G.lines.get(me.id)?.rope.all.visible,
      ready = at => {
        place(me, at);
        run(0.6);
        L.bag.ab = 1;
        look(spot);
        run(0.1);
      },
      up1 = (each, most = 4) => {
        let t = 0;
        for (; L.rope && t < most; t += 1 / 60) run(1 / 60, each);
        return t;
      };
    ready(roof.from);
    is(L.ledge?.at.distanceTo(spot) < 0.3, 'whoever looks at an edge sees where the hook will hold');
    const was = L.yaw,
      slid = [];
    for (let i = 0; i < 24; i++) {
      L.yaw = was + 0.004 * i;
      run(1 / 60);
      NG.hud.draw(1 / 60);
      const { k, at, off } = NG.hud.overlay.held;
      slid.push(k && L.ledge && off.length() < 0.01 && at.clone());
    }
    const steps = slid.slice(1).map((q, i) => (q && slid[i] ? q.distanceTo(slid[i]) : 9));
    is(
      steps.every(d => d > 0.001 && d < 0.5),
      'the point slides along the edge in every frame while one turns: ' + Math.max(...steps).toFixed(2)
    );
    L.pitch = 1.4;
    run(0.1);
    press('abilityEdge');
    is(!L.ledge && !L.rope && L.bag.ab === 1, 'there is no hold in the sky, and trying costs nothing');
    look(spot);
    const began = me.s.p.distanceTo(spot),
      mag = L.it.mag;
    press('abilityEdge');
    is(!!L.rope && L.bag.ab < 0.1 && L.rope.at.distanceTo(spot) < 0.3, 'the key sends the hook there');
    run(0.1);
    const filmed = what => G.replay.events.some(x => x.e.k === 'hook' && x.e.id === me.id && x.e[what]);
    is(line() && !L.ledge && filmed('p'), 'its rope is in the picture and on film');
    Object.assign(keys, { fire: true, fireEdge: true });
    let quick = 0,
      hung = 0,
      seen = false,
      t = up1(() => {
        quick = Math.max(quick, L.mv.vel.length());
        hung += L.mv.climb ? 1 / 60 : 0;
        seen ||= hung > 0.05 && line();
      });
    Object.assign(keys, { fire: false, fireEdge: false });
    is(quick > 15 && t < 3.2, `it pulls there, ${began.toFixed(1)} m in ${(t - hung).toFixed(2)} s, ${quick.toFixed(1)} m/s`);
    is(hung > 1 && hung < 1.3 && !seen && filmed('c'), `and over the edge it goes slowly, without a rope: ${hung.toFixed(2)} s`);
    run(0.3);
    is(mag - L.it.mag <= 1, 'without a shot on the way: ' + (mag - L.it.mag));
    run(0.5);
    is(
      Math.abs(me.s.p.y - roof.stand.y) < 0.3 && me.s.grounded,
      `then one stands on the roof: ${me.s.p.y.toFixed(1)} of ${roof.stand.y.toFixed(1)} m`
    );
    const drop = G.dropSpot(me.s.p.clone());
    run(9);
    is(me.alive && !me.away && G.footing(drop), 'one can stay there, and what is dropped there lies where everybody can get it');
    const atEdge = () => {
      ready(roof.from);
      press('abilityEdge');
      for (let i = 0; i < 120 && !L.mv.climb; i++) run(1 / 60);
      run(0.4);
      return !!L.mv.climb;
    };
    const first = atEdge();
    press('jump');
    run(1);
    is(first && !L.rope && !L.mv.climb && me.s.p.y < roof.stand.y - 1, 'a jump lets go of the edge');
    const second = atEdge();
    G.stunAll(me.s.p.clone(), A, rules.BLAST.stun.stun);
    L.bag.ab = 1;
    press('abilityEdge');
    is(second && !L.rope && !L.mv.climb && L.mv.slowT > 1, 'a stun grenade takes the hands off it, slows, and there is no other for a while');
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
    A.sh = 0; // bots change their perks after a death, and with three blue ones the last plate would take it all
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
    me.sh = A.sh = 0;
    G.damage(A, B, 400, false, 'm4', [0, 0, 1]);
    is(me.sh === me.traits.owed * PLATES.hp, 'and whoever of them dies brings plates: ' + me.sh);

    // ---------- the pulse, a streak
    life(me);
    life(A);
    life(B);
    place(me, home);
    place(A, ahead(6));
    place(B, home.clone().setX(home.x + 60));
    me.got = ['pulse', null, null];
    keys.cast = 0;
    run(1 / 60);
    keys.cast = -1;
    run(1);
    const early = tagged(G, me, A);
    run(1);
    is(
      !early && tagged(G, me, A) && !tagged(G, me, B) && !me.got[0],
      'a pulse shows who is near through walls, once, as the thumb comes down on its button'
    );

    // ---------- a mine
    life(me, { t1: 'mine' });
    life(A);
    place(me, home);
    place(A, ahead(12));
    run(0.5);
    look(ahead(4));
    keys.grenadeEdge = true;
    press('grenade');
    delete keys.grenadeEdge;
    let start = null;
    run(3, () => (start ??= G.projs.find(q => q.ty === 'mine')?.p.y));
    const laid = [...G.gadgets.values()].at(-1),
      reach = laid?.s.p.distanceTo(home);
    is(start < home.y + 1.5 && reach > 2 && reach < 5, `a mine leaves the low hand and lies ${reach?.toFixed(1)} m ahead`);
    G.clearGadgets();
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

    // ---------- the heavy weapon in the middle
    life(me);
    for (const k of [...G.picks.values()]) if (k.y === 'heavy') G.awayPick(k);
    G.soon = null;
    G.heavyAt = G.matchT + 8;
    run(0.1);
    const told = G.soon?.t > 7;
    G.heavyAt = G.matchT;
    run(0.1);
    const lies = [...G.picks.values()].find(k => k.y === 'heavy');
    if (lies) {
      me.s.p.copy(lies.p);
      G.take(me, lies.i);
    } // or somebody stands there already
    place(me, home);
    run(0.1);
    is(
      told && !G.soon && G.heavyAt > G.matchT + 90,
      'the heavy weapon is announced, and the next one is a long time off: ' + [told, !!lies, (G.heavyAt - G.matchT).toFixed(0)]
    );

    // ---------- out of the map, and stuck
    life(me);
    place(me, roof.stand);
    G.mode.low = true;
    run(1);
    const sent = me.away?.up && me.alive;
    run(6);
    delete G.mode.low;
    is(sent && me.alive && G.footing(me.s.p), 'not in a mode without roofs: there one is told first, and then taken down');
    const beyond = new V(G.world.map.bounds.x + 4, 6, 0),
      deaths = me.d,
      onMap = () => me.alive && me.d === deaths + 2 && !G.outside(me.s.p) && !!G.footing(me.s.p);
    run(3);
    // not quite still, or it would count as stuck
    for (let i = 0; i < 150; i++) run(1 / 60, () => place(me, beyond.clone().setZ((i % 60) / 60)));
    NG.hud.draw(1 / 60);
    const out = !!me.away && me.alive && document.getElementById('away').textContent;
    for (let i = 0; i < 180 && me.alive; i++) run(1 / 60, () => me.alive && place(me, beyond.clone().setZ((i % 60) / 60)));
    is(/^[12]Out of the map/.test(out) && me.d === deaths + 1, 'out of the map one sees how long there is to come back, and then is dead: ' + out);
    life(me);
    const { bounds } = G.world.map;
    bounds.y = 4;
    is(G.outside(new V(0, 4.5, 0)) && !G.outside(new V(0, 3.5, 0)), 'on top of a map that is one building one is out, too');
    delete bounds.y;
    const sunk = q => {
      run(3);
      q.dmgBy.clear();
      place(q, new V(0, G.world.map.killY - 1, 0));
      run(1);
    };
    sunk(me);
    is(me.d === deaths + 2, 'whoever falls out of the world is dead');
    life(me);
    const lives = A.d;
    sunk(A);
    is(A.d === lives + 1, 'a bot, too');
    const inside = G.nav.good
      .flatMap(n => [new V(1, 0, 0), new V(0, 0, 1)].map(d => [d, G.world.col.ray(new V(n.x, n.y + 1, n.z), d, 20)]))
      .filter(([, h]) => h)
      .map(([d, h]) => h.point.addScaledVector(d, 1))
      .find(c => G.walled(c) && G.walled(c.clone().setY(c.y + 0.3)));
    if (inside) {
      run(3);
      for (let i = 0; i < 180 && !G.footing(me.s.p); i++) run(1 / 60);
      const at = inside.clone().setY(inside.y - 1);
      for (let i = 0; i < 240 && me.rescued < G.time - 1; i++) run(1 / 60, () => me.rescued < G.time - 1 && place(me, at));
      run(0.5);
      is(onMap(), 'whoever is inside of something only goes on where they last stood');
    }
    run(3);
    const kills = B.k;
    G.damage(me, B, 10, false, 'm4', [0, 0, 1]);
    place(me, new V(0, G.world.map.killY - 1, 0));
    run(0.5);
    is(!me.alive && B.k === kills + 1, 'after a hit it is the kill of whoever made them fall');
    return res;
  })
  .catch(e => [[false, e.stack || e.message]]);
for (const [c, t] of out) ok(c, t);
ok(!p.errors.length, 'no errors ' + p.errors.slice(0, 2));
await b.close();
