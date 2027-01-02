// The arm shield as it is seen: a curved pane of thin lines with a rim, held up by the emitter on the forearm. One can look through it from both sides,
// it lights up where something hits it, and as a whole when it has made a plate of what it caught.
import * as THREE from 'three';
import { CLOCK } from '../blaze.js';
import { ABILITIES } from './data.js';

const { arc } = ABILITIES.shield;
/** metres: how far away from the body it stands, from where to where it goes up, and into how many pieces it is bent */
export const PANE = { r: 0.78, from: 0.35, to: 1.95 };
const TURN = (arc * Math.PI) / 180,
  WIDE = TURN * PANE.r; // half of it, along the curve

const geometry = new THREE.CylinderGeometry(PANE.r, PANE.r, PANE.to - PANE.from, 36, 1, true, Math.PI - TURN, 2 * TURN).translate(
  0,
  (PANE.from + PANE.to) / 2,
  0
);
const look = {
  vertexShader: `varying vec2 q;void main(){q=(uv-.5)*vec2(${(2 * WIDE).toFixed(3)},${(PANE.to - PANE.from).toFixed(3)});gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  // up: how far it is open, full: 1 right after a plate was made, hit: where it was struck last and how long ago, near: how much of it its owner sees
  fragmentShader: `uniform vec3 color;uniform float up,full,near,time;uniform vec3 hit;varying vec2 q;
    float cell(vec2 p,out vec2 id){const vec2 s=vec2(1.,1.7320508);vec4 c=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5,h=vec4(p-c.xy*s,p-(c.zw+.5)*s);
      vec2 a=dot(h.xy,h.xy)<dot(h.zw,h.zw)?h.xy:h.zw;id=dot(h.xy,h.xy)<dot(h.zw,h.zw)?c.xy:c.zw+.5;a=abs(a);return .5-max(dot(a,s*.5),a.x);}
    void main(){
      const vec2 half_=vec2(${WIDE.toFixed(3)},${((PANE.to - PANE.from) / 2).toFixed(3)});
      vec2 open=half_*vec2(smoothstep(0.,.7,up),.25+.75*smoothstep(.3,1.,up)),d=abs(q)-open+.14;
      float edge=min(max(d.x,d.y),0.)+length(max(d,0.))-.14;
      if(edge>0.)discard;
      vec2 id;float w=cell(q/.115,id)*.115,px=fwidth(q.y)*1.2,
        luck=fract(sin(dot(id,vec2(12.99,78.23)))*43758.5),
        alive=.75+.25*sin(time*3.+luck*6.28),
        line=1.-smoothstep(.0016,.0016+px,w),
        rim=1.-smoothstep(.006,.006+px,-edge),
        glowing=exp(edge*9.),
        blow=exp(-hit.z*5.)*exp(-dot(q-hit.xy,q-hit.xy)*9.),
        ring=exp(-hit.z*6.)*exp(-pow((length(q-hit.xy)-hit.z*2.6)*16.,2.));
      float v=line*alive*(.2+.5*glowing)+rim*1.7+glowing*.09+.012+blow*(.7+2.*line)+ring*.5+full*full*(.12+line);
      gl_FragColor=vec4(color*v*near,1.);
    }`
};
/** a shield of its own, at the feet of whoever holds it and looking ahead like them */
export function wardMesh() {
  const m = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      ...look,
      uniforms: {
        color: { value: new THREE.Color() },
        up: { value: 1 },
        full: { value: 0 },
        near: { value: 1 },
        hit: { value: new THREE.Vector3(0, 0, 9) },
        time: CLOCK
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  m.frustumCulled = false;
  m.renderOrder = 5;
  return m;
}
