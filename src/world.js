// The map as you see and touch it: meshes, light, banners and launch pads. What they are made of comes from survey.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LIGHTS, themeOf } from './mapkit.js';
import { MAPS, mapOf } from './maps/index.js';
import { survey } from './survey.js';
import { Surfaces, NOISE } from './surfaces.js';
import { Space } from './space.js';
import { Drift } from './drift.js';
import { Backdrop } from './backdrop.js';
import { Shade } from './shade.js';
import { Collider } from './physics.js';
import { V, finish } from './util.js';
import { padMesh } from './weapons/gadgets.js';
import { glowMat } from './weapons/materials.js';
import { isClear, surfaceOf } from './theme.js';
const DOWN = V(0, -1, 0),
  /** the light of every map: strength of the sun; what the shade gets of the baked light is in surfaces.js */
  SUN = 0.92;

export class World {
  /** without a map there is nothing to see or touch yet, until enter() or load() */
  constructor(renderer, scene, mapId) {
    this.scene = scene;
    this.gl = renderer;
    this.time = { value: 0 };
    this.sun = V(0, 1, 0);
    this.col = new Collider(new THREE.BoxGeometry(0.01, 0.01, 0.01).toNonIndexed());
    this.id = null;
    this.group = null;
    this.banU = { value: new THREE.Color() };
    this.space = new Space();
    this.surf = new Surfaces(renderer, this);
    this.backdrop = new Backdrop(scene, this.time, this.sun);
    const L = (this.light = new THREE.DirectionalLight(0xffffff, 1));
    this.surf.shared.sunM.value = L.shadow.matrix;
    L.castShadow = true;
    L.shadow.mapSize.set(4096, 4096);
    L.shadow.camera.near = 5;
    L.shadow.camera.far = 150;
    L.shadow.bias = -0.0004;
    L.shadow.normalBias = 0.035;
    L.shadow.radius = 2.2;
    scene.add(L, L.target);
    this.shade = new Shade(renderer, L);
    scene.fog = new THREE.FogExp2(0xffffff, 0.004);
    this.drift = new Drift(scene, this.surf.shared);
    this.drift.shared.shade.value = L.shadow.map.texture;
    this.mats = this.surf.mats;
    scene.userData.prepare = R => this.prepare(R);
    if (mapId) this.load(mapId);
  }
  /** another map, all of it at once */
  load(id) {
    const def = mapOf(id) || MAPS[0];
    if (this.id === def.id) return false;
    this.enter(finish(survey(def)));
    return true;
  }
  /** Swaps geometry, light and sky in place; the collider object stays the same so nobody holds a stale one. */
  enter(found) {
    const { id, map, col, space, flora, cells, low } = found,
      def = mapOf(id),
      T = themeOf(def),
      { scene } = this,
      group = this.build(T, found);
    Object.assign(this, { id: def.id, def, theme: T, map, flora, cells });
    this.col.take(col);
    this.space.use(space);
    this.sun.set(...T.sun).normalize();
    if (this.group) {
      scene.remove(this.group);
      this.group.traverse(o => o.geometry?.dispose());
    }
    this.group = group;
    scene.add(group);
    this.backdrop.apply(T);
    this.banU.value.setRGB(...T.bannerCol);
    this.surf.apply(T);
    // one for all maps: it brings shaders of its own
    const pm = (this.pm ||= new THREE.PMREMGenerator(this.gl)),
      old = this.envRT;
    this.envRT = pm.fromScene(this.backdrop.env, 0.02);
    this.env = scene.environment = this.envRT.texture;
    old?.dispose();
    scene.fog.color.setRGB(...T.fog.col);
    scene.fog.density = T.fog.density;
    this.shine(T.sunCol, map.bounds);
    flora.root(this);
    this.drift.load(T.drift);
    this.banners(map.banners);
    this.pads();
    this.shade.set(group, low);
  }
  /** sunlight, with a shadow area that just covers the map */
  shine(S, bounds) {
    const L = this.light,
      mx = Math.max(...S),
      c = L.shadow.camera,
      e = Math.hypot(bounds.x, bounds.z) * 0.5 + 17,
      // on a large map that is too little: the corners of its box as the light sees them
      side = V(0, 1, 0).cross(this.sun).normalize(),
      over = V().crossVectors(this.sun, side),
      reach = v => bounds.x * Math.abs(v.x) + bounds.z * Math.abs(v.z) + 10 * Math.abs(v.y) + 1,
      [w, h] = [Math.max(e, reach(side)), Math.max(e * 0.87, reach(over))];
    L.color.setRGB(S[0] / mx, S[1] / mx, S[2] / mx);
    L.intensity = mx * SUN * Math.PI;
    L.position.copy(this.sun).multiplyScalar(75);
    c.left = -w;
    c.right = w;
    c.top = h;
    c.bottom = -h;
    c.updateProjectionMatrix();
  }
  /** one mesh per material, and everything solid once more, see survey.js */
  build(theme, { pieces, outline, cells }) {
    const group = new THREE.Group();
    this.blank ||= new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, fog: false });
    for (const { slot, geo, first } of [...pieces, outline]) {
      const mesh = new THREE.Mesh(geo, slot ? this.mats[slot] : this.blank);
      if (slot) {
        mesh.receiveShadow = !LIGHTS[slot];
        mesh.castShadow = !LIGHTS[slot] && slot !== 'rock' && !isClear(theme, slot);
        // front faces cast it too: with back faces alone a thin line of sun runs along the ceiling of every room
        mesh.material.shadowSide = THREE.DoubleSide;
      } else mesh.renderOrder = -10;
      mesh.matrixAutoUpdate = false;
      if (first) cells.watch(mesh, first);
      group.add(mesh);
    }
    return group;
  }
  banners(spots) {
    if (!spots.length) return;
    const gs = spots.map(([x, y, z, w, h, ry], i) => {
      const g = new THREE.PlaneGeometry(w, h, 6, 14);
      g.translate(0, -h / 2, 0);
      const n = g.attributes.position.count,
        k = new Float32Array(n),
        ph = new Float32Array(n).fill(i * 1.7);
      for (let j = 0; j < n; j++) k[j] = -g.attributes.position.getY(j) / h;
      g.setAttribute('k', new THREE.BufferAttribute(k, 1));
      g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
      g.setAttribute(
        'wh',
        new THREE.BufferAttribute(
          new Float32Array(n * 2).map((_, j) => (j % 2 ? h : w)),
          2
        )
      );
      g.rotateY(ry);
      g.translate(x, y, z);
      return g;
    });
    const m = new THREE.Mesh(mergeGeometries(gs), (this.banM ||= this.bannerMat()));
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    this.group.add(m);
  }
  bannerMat() {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.7 });
    mat.onBeforeCompile = s => {
      s.uniforms.time = this.time;
      s.uniforms.bc = this.banU;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float k,ph; attribute vec2 wh; uniform float time; varying vec2 vB,size;')
        .replace('#include <begin_vertex>', 'vB=uv; size=wh; vec3 transformed=position+normal*(sin(time*1.7+ph+k*5.+uv.x*2.)*.14*k+.05+.1*k);');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec2 vB; varying vec2 size; uniform vec3 bc; ${NOISE}\nfloat within(float d){float w=fwidth(d);return smoothstep(w,-w,d);}`
        )
        .replace(
          '#include <map_fragment>',
          `
        vec2 q=vB; float cut=q.y-.12*abs(q.x-.5)*2.; if(cut<.0)discard; float bd=min(min(q.x,1.-q.x),1.-q.y); vec3 cl=bc*(.8+.3*fbm(q*vec2(5.,9.),32.)); vec2 th=fract(q*vec2(90.,150.)); cl*=mix(1.,.72+.56*th.x*th.y,clamp(1.-60.*fwidth(q.x),0.,1.)); cl*=1.-.35*smoothstep(.75,0.,q.y)*fbm(q*vec2(9.,2.)+7.,32.);
        float lum=dot(bc,vec3(.3,.6,.1)); vec3 ink=lum>.32?bc*.16:vec3(.86); ink*=.75+.3*th.x*th.y;
        // a hem, and the two strokes of the logo, upright whatever the cloth measures
        cl=mix(cl,ink,smoothstep(.006,.0,abs(bd-.08)-.008)*.8); vec2 c=(q-vec2(.5,.58))*size; float w=min(size.x,size.y)*.5,a=c.x-c.y*.36,mk=max(within(abs(a+w*.19)-w*.13)*within(abs(c.y)-w*.56),within(abs(a-w*.19)-w*.13)*within(abs(c.y)-w*.45)); cl=mix(cl,ink,mk); diffuseColor.rgb=cl;`
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.10;');
    };
    return mat;
  }
  /** one of every material that some map has, for stock.js */
  samples() {
    const { surf, backdrop, drift } = this,
      { white, light } = (this.padParts ||= this.buildPad());
    return [...Object.values(this.mats), ...surf.samples(), ...backdrop.samples(), drift.sample, (this.banM ||= this.bannerMat()), white, light];
  }
  /** the columns of light over the launch pads: in the menu the camera may stand right in one */
  lightPads(on) {
    if (this.padParts) this.padParts.light.visible = on;
  }
  /** launch pads: a ring, a column of light and an arrow towards the landing spot */
  pads() {
    const P = (this.padParts ||= this.buildPad()),
      flat = m => {
        m.rotation.x = Math.PI / -2;
        m.position.y = 0.15;
        return m;
      };
    for (const p of this.map.pads) {
      const g = new THREE.Group(),
        base = P.base.clone(),
        beam = new THREE.Mesh(P.beam, P.light),
        arrow = new THREE.Group();
      g.position.copy(p.a);
      base.traverse(o => o.isMesh && ([o.castShadow, o.receiveShadow] = [false, true]));
      beam.position.y = 1;
      arrow.add(flat(new THREE.Mesh(P.arrow, P.white)));
      arrow.rotation.y = Math.atan2(p.a.x - p.b.x, p.a.z - p.b.z);
      g.add(base, beam, arrow);
      this.group.add(g);
    }
  }
  buildPad() {
    const white = glowMat(1.9, 2.1, 2.4),
      arrow = new THREE.Shape(
        [
          [-0.28, -0.12],
          [0, 0.28],
          [0.28, -0.12],
          [0.14, -0.12],
          [0, 0.08],
          [-0.14, -0.12]
        ].map(q => new THREE.Vector2(...q))
      );
    return {
      base: padMesh(white),
      beam: new THREE.CylinderGeometry(0.85, 0.72, 1.7, 40, 1, true),
      arrow: new THREE.ShapeGeometry(arrow),
      white,
      light: new THREE.ShaderMaterial({
        uniforms: { time: this.time },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 u;uniform float time;void main(){float b=fract(u.y*2.5-time*1.6);float a=(1.-u.y)*(1.-u.y)*(.25+.75*smoothstep(.75,1.,b));gl_FragColor=vec4(vec3(1.1,1.25,1.4)*a*.8,1.);}'
      })
    };
  }
  /** something stands on the map for a while that was not built with it, see plinths.js; null: it is gone */
  stand(stand) {
    this.space.put(stand);
    this.flora.part(stand);
  }
  sunAt(p) {
    return this.col.ray(p, this.sun, 90) ? 0 : 1;
  }
  /** what the ground under these feet is made of */
  ground(p) {
    if (this.col.depth(p) > 0.06) return 'water';
    const h = this.col.ray(V(p.x, p.y + 0.3, p.z), DOWN, 1.2);
    return h ? surfaceOf(this.theme, h.mat) : 'stone';
  }
  /** this place, or the surface of the water above it: for things that float */
  afloat(p) {
    return p.clone().setY(p.y + this.col.depth(p));
  }
  update(dt) {
    this.time.value += dt;
  }
  /** right before a picture is taken: what depends on the camera and on who stands where */
  prepare({ camera, quality, final, wanted }) {
    const { lo, hi } = this.theme.grade;
    final.grade(lo, hi);
    this.shade.all = !!wanted;
    this.space.stand(this.scene, camera.position);
    this.flora.show(camera, quality, this.surf.shared.sown.value);
    this.surf.shared.rich.value = quality === 'low' ? 0 : 1;
    this.drift.follow(camera, this.light.shadow.map?.texture, quality);
  }
}
