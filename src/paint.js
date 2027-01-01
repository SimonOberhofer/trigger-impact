// The painted look of a map (`paint` in its theme): brush strokes that lie on the surfaces themselves, never over the finished picture, so that
// joints, edges, signs and soldiers stay as sharp as without them.

/** shared by every material that can be painted. on: whether the map is, dabs: the picture of DABS */
export const PAINT = { painted: { value: 0 }, dabs: { value: null } };

/**
 * Strokes laid over each other like a painter does it: six layers of dabs, in each of them one per cell of a grid, and the topmost one counts.
 * r: how light a stroke is, the same all over it, g: the hairs of the brush in it, b, a: the slope of the thick paint. Tiles, 14 cells wide.
 */
export const DABS = `
vec2 dab(vec2 uv){ float N=14.,tone=.5,hair=.5; vec2 rag=(vec2(vn(uv*90.,90.),vn(uv*90.+31.,90.))-.5)*.10;
 for(int k=0;k<6;k++){ float fk=float(k); vec2 p=uv*N+fk*vec2(.37,.61),c=floor(p); float top=-1.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 id=c+vec2(i,j),w=mod(id,N)+fk*17.; float r=h21(w+1.3),t=h21(w+5.1); if(r<.28||r<top)continue;
   float a=.42+(h21(w+9.7)-.5)*.9,ca=cos(a),sa=sin(a); vec2 q=p-id-.5-(vec2(t,h21(w+2.9))-.5)*.8; q=vec2(q.x*ca+q.y*sa,-q.x*sa+q.y*ca);
   float h=vn2(vec2(q.y*13.+t*50.,q.x*1.3+40.),vec2(512.)),len=.95+.35*t+(h-.5)*.34,wide=.24+.10*r; q+=rag;
   if(abs(q.x)<len&&abs(q.y)<wide*(1.-.35*pow(abs(q.x)/len,4.))){ top=r; tone=h21(w+13.); hair=h*.55+.45*(1.-pow(abs(q.y)/wide,2.)); } } }
 return vec2(tone,hair); }`;

/** on a surface: `brush(at)` takes a place in metres, already turned flat, and the size of the tile */
export const BRUSH = `
#define PAINTED
uniform float painted; uniform sampler2D dabs;
vec4 brush(vec2 at,float tile){return texture2D(dabs,at/tile);}
/** what a stroke does to a colour: dark ones are cooler, light ones warmer */
vec3 stroke(float tone){return mix(vec3(.84,.83,.95),vec3(1.14,1.10,1.0),tone);}`;
