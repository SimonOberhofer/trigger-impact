// Domination: three circles on the ground. Standing in one alone takes it, every zone held brings points.
import * as THREE from 'three';
import { clamp, damp } from '../util.js';
import { CIRCLE, drawingOf, onGround, placeIn } from './ground.js';

/** take seconds for one player from neutral to owned, crew speed-up per extra player, fade seconds back when left alone, every seconds per point */
const ZONE = { take: 3.5, crew: 0.5, most: 3, fade: 7, every: 2, worth: 2 };
/** how clear the line around it is */
const RIM = 0.85;
export const LETTERS = ['A', 'B', 'C'];

/** does p stand on its ground? */
export const within = (z, p) => p.alive && onGround(z.floor, z.p, p.s.p);
/** somewhere on its ground, at most r metres from the middle */
export const spotIn = (z, r) => placeIn(z.floor, z.p, r);

/** ground, rim and the glow above it in one: `kind` and `k` come from drawingOf() in ground.js */
const LOOK = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  forceSinglePass: true, // back and front never cover each other
  vertexShader: 'attribute vec3 kind;varying vec3 v;void main(){v=kind;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 v;uniform vec3 col;uniform float fill,line;
    void main(){if(v.x<.5&&v.y>fill)discard;gl_FragColor=vec4(col,v.x<.5?.16*v.z:v.x<1.5?line:pow(1.-v.y,2.)*.34);}`
};

/** who of the two teams is in it */
export const crewOf = (G, z) => [0, 1].map(t => G.roster.filter(p => p.team === t && within(z, p)));

/**
 * zones[i]: p centre, l letter, o owner (-1 nobody, 0 or 1 a team), c hold from -1 (all team 0) to 1 (all team 1), x contested.
 * Everybody has them; only the host changes them.
 */
export const Zones = {
  /** for the map just loaded; none in the other modes */
  setZones() {
    this.dropZones();
    this.zoneT = 0; // seconds since the last point
    const { zones, grounds } = this.world.map,
      L = this.cfg.mode === 'zones' ? zones.map((p, i) => ({ p, l: LETTERS[i] })) : this.ask('spots') || [];
    this.zones = L.map(z => {
      const floor = grounds[zones.indexOf(z.p)];
      return { o: -1, c: 0, x: 0, ...z, floor, m: this.zoneMesh(z.p, floor) };
    });
  },
  dropZones() {
    for (const { m } of this.zones || []) {
      this.world.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    this.zones = [];
  },
  zoneMesh(p, floor) {
    const all = drawingOf(floor, this.world.col.depth(p)),
      three = from =>
        new THREE.Float32BufferAttribute(
          all.flatMap(q => q.slice(from, from + 3)),
          3
        ),
      geo = new THREE.BufferGeometry().setAttribute('position', three(0)).setAttribute('kind', three(3));
    const m = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({ ...LOOK, uniforms: { col: { value: new THREE.Color(1, 1, 1) }, fill: { value: 0 }, line: { value: RIM } } })
    );
    m.position.copy(p);
    this.world.scene.add(m);
    return m;
  },
  /** one that no match ever clears away, see stock.js */
  sampleZone() {
    return this.zoneMesh(new THREE.Vector3(), new Float32Array(CIRCLE.turns * CIRCLE.rings));
  },
  /** what a new host or a late guest needs to know */
  modeState() {
    return { z: this.zones.map(z => [z.o, Math.round(z.c * 100) / 100, z.x]), t: this.zoneT, ms: this.ms };
  },
  setModeState(m) {
    if (m?.ms) this.setRuleState(m.ms, true);
    m?.z?.forEach((s, i) => this.zones[i] && ([this.zones[i].o, this.zones[i].c, this.zones[i].x] = s));
    this.zoneT = m?.t || 0;
  },
  // ---------- rules (host)
  tickZones(dt) {
    if (!this.zones.length) return;
    if (this.cfg.mode === 'zones') {
      this.zones.forEach((z, i) => this.tickZone(z, i, dt));
      this.zoneT += dt;
      if (this.zoneT >= ZONE.every) {
        this.zoneT -= ZONE.every;
        for (const z of this.zones) if (z.o >= 0) this.teamScore[z.o]++;
      }
    }
    this.zoneSend = (this.zoneSend || 0) - dt;
    if (this.zoneSend <= 0) {
      this.zoneSend = 0.15;
      const e = { k: 'zn', z: this.modeState().z, ts: this.teamScore },
        now = JSON.stringify(e);
      if (now !== this.zoneSent) this.emit(e);
      this.zoneSent = now;
    }
    this.checkEnd();
  },
  tickZone(z, i, dt) {
    const crew = crewOf(this, z),
      n = crew.map(c => c.length);
    z.x = n[0] && n[1] ? 1 : 0;
    if (z.x) return;
    if (!n[0] && !n[1]) {
      // left alone it slides back to its owner, or to neutral
      const home = z.o < 0 ? 0 : z.o * 2 - 1,
        d = home - z.c;
      z.c += clamp(d, -dt / ZONE.fade, dt / ZONE.fade);
      return;
    }
    const t = n[1] ? 1 : 0,
      side = t * 2 - 1,
      speed = (1 + ZONE.crew * (Math.min(n[t], ZONE.most) - 1)) / ZONE.take;
    z.c = clamp(z.c + side * speed * dt, -1, 1);
    if (z.o === 1 - t && z.c * side >= 0) z.o = -1;
    if (z.o === t || z.c !== side) return;
    z.o = t;
    for (const p of crew[t]) p.score += ZONE.worth;
    this.emit({ k: 'cap', z: i, t, by: crew[t].map(p => p.id) });
    for (const p of crew[t]) {
      this.advance(p); // as good as a kill
      this.helped(p);
    }
    this.scores();
  },
  // ---------- looks
  showZones(dt) {
    const me = this.me;
    for (const z of this.zones) {
      const { col, fill, line } = z.m.material.uniforms,
        c = z.o < 0 ? '#ffffff' : this.side(z.o).color;
      z.m.visible = this.phase === 'play' || (this.phase === 'end' && !this.winners.on);
      if (z.col !== c) col.value.set((z.col = c));
      fill.value = damp(fill.value, Math.abs(z.c), 10, dt); // the ground fills up while somebody takes the zone
      line.value = z.x ? 0.5 + 0.35 * Math.sin(this.time * 14) : RIM;
      z.mine = !!me && within(z, me);
    }
  }
};
/** letter, colour and hold of every zone, for HUD and radar */
export const zoneView = G =>
  G.zones.map(z => ({ z, l: z.l, own: z.o < 0 ? '#f6f3ee' : G.side(z.o).color, to: G.side(z.c > 0 ? 1 : 0).color, k: Math.abs(z.c) }));
