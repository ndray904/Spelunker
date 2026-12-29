// Rendering: materials, creature models, and the post pipeline.
// The rule the whole look obeys: the lamp makes the cave hallucinate, and
// coral is reserved for things that can hurt you.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { ACTS } from './content.js';
export { THREE };

export const DANGER = new THREE.Color('#ff3a22');
const C = h => new THREE.Color(h);
const NR = 6, NL = 6;

// Uniforms shared by every material
export const U = {
  uT: { value: 0 }, uTrance: { value: 0 }, uP: { value: new THREE.Vector3() }, uLamp: { value: 7 },
  uA: { value: C(ACTS[0].cols[0]) }, uB: { value: C(ACTS[0].cols[1]) }, uC: { value: C(ACTS[0].cols[2]) },
  uAct: { value: 0 }, uCell: { value: new THREE.Vector2(20, 18) }, uWarp: { value: 0 }, uDay: { value: 0 }, uCalm: { value: 1 }, uDetail: { value: 1 },
  uRip: { value: Array.from({ length: NR }, () => new THREE.Vector4(0, 0, 99, 0)) },
  uLt: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uLc: { value: Array.from({ length: NL }, () => new THREE.Color()) },
};
const DAWN = ['#2f74dc', '#f0b455', '#ff7347'].map(C);
const FROM = ACTS.map(a => a.cols.map(C));
export function setDawn(t, act = 2) { ['uA', 'uB', 'uC'].forEach((k, i) => U[k].value.lerpColors(FROM[act][i], DAWN[i], t)); } // the climb ends in daylight
export function buildSteps(list) { const g = new THREE.BoxGeometry(2.98, .14, .3), im = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vW,vN; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: COMMON + 'varying vec3 vW,vN; void main(){ float L=lamp(vW); vec3 c=cyc((vW.x+vW.z)*.045-uT*.04); gl_FragColor=vec4((c*(vN.y>.5?.2:.75)+vec3(.02,.016,.03))*(L*1.5+.03),1.); }' }), list.length * 2), o = new THREE.Object3D(); let i = 0;
  for (const [x, z, dx] of list) for (const h of [-.25, .25]) { o.position.set(x + (dx ? h : 0), .03, z + (dx ? 0 : h)); o.rotation.y = dx ? Math.PI / 2 : 0; o.updateMatrix(); im.setMatrixAt(i++, o.matrix); } im.frustumCulled = false; return im; }
export function buildStairs() { const g = new THREE.Group(), gm = new THREE.BoxGeometry(2.7, 1, .52).translate(0, .5, 0), mt = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vW,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: COMMON + 'varying vec3 vW,vN; void main(){ float L=lamp(vW); vec3 c=cyc(vW.y*.22+vW.x*.03-uT*.05); float e=smoothstep(.1,.02,abs(fract(vW.y*2.2)-.5)); vec3 k=c*(vN.y>.5?.34:.16+e*.7)+vec3(1.,.8,.5)*(vN.y>.5?.1+vW.y*.05:.0); gl_FragColor=vec4(k*(L*1.3+.35),1.); }' });
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(gm, mt); m.position.z = -.9 - i * .5; m.scale.y = .28 * (i + 1); g.add(m); } return g; }
export function buildBeam() { const m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.1, 14, 24, 1, true).translate(0, 7, 0), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying float vY; varying vec3 vN,vV; void main(){ vY=uv.y; vec4 p=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-p.xyz; gl_Position=projectionMatrix*p; }', fragmentShader: 'precision highp float; uniform float uT; varying float vY; varying vec3 vN,vV; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.5); gl_FragColor=vec4(vec3(1.,.86,.6)*f*(1.-vY)*(.5+.06*sin(uT*2.)),1.); }', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.frustumCulled = false; return m; }
let ripI = 0;
export const ripple = (x, z, s = 1) => U.uRip.value[ripI++ % NR].set(x, z, 0, s);
export function setAct(i) { ['uA', 'uB', 'uC'].forEach((k, j) => U[k].value.set(ACTS[i].cols[j])); U.uAct.value = i; }

const COMMON = /* glsl */`
precision highp float;
uniform float uT,uTrance,uLamp,uAct,uCalm,uDetail,uWarp,uDay; uniform vec3 uP,uA,uB,uC; uniform vec2 uCell;
uniform vec4 uRip[${NR}]; uniform vec4 uLt[${NL}]; uniform vec3 uLc[${NL}];
vec3 cyc(float t){ t=fract(t)*3.; float f=smoothstep(0.,1.,fract(t));
  return t<1.?mix(uA,uB,f):t<2.?mix(uB,uC,f):mix(uC,uA,f); }
float lamp(vec3 w){ float d=length(w.xz-uP.xz); return 1./(1.+pow(d/uLamp*1.7,3.)); }
vec3 glows(vec3 w){ vec3 c=vec3(0.); for(int i=0;i<${NL};i++){ float d=length(w.xz-uLt[i].xy); c+=uLc[i]*uLt[i].w/(1.+d*d*.55); } return c; }
float rip(vec2 p){ float s=0.; for(int i=0;i<${NR};i++){ vec4 r=uRip[i]; float d=length(p-r.xy)-r.z*11.; s+=exp(-d*d*1.6)*r.w*max(0.,1.-r.z*1.15); } return s; }
vec2 ripV(vec2 p){ vec2 v=vec2(0.); for(int i=0;i<6;i++){ vec4 r=uRip[i]; vec2 e=p-r.xy; float l=length(e)+.001, d=l-r.z*11.; v+=e/l*exp(-d*d*1.6)*r.w*max(0.,1.-r.z*1.15); } return v; }
float h2(vec2 p){ return fract(sin(dot(p,vec2(12.99,78.23)))*43758.55); }
float h1(float n){ return fract(sin(n*91.345)*47453.5453); }
`;

export const mat = (vs, fs, uniforms = {}, o = {}) => new THREE.ShaderMaterial({
  uniforms: { ...U, ...uniforms }, vertexShader: COMMON + vs, fragmentShader: COMMON + fs, ...o });
export const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

/* ---------- cave ---------- */
const FLOOR_FS = /* glsl */`
uniform sampler2D uMap; uniform vec2 uSize; varying vec3 vW;
// each returns x: line, y: palette index, z: fill
vec3 maze(vec2 q){ float r=length(q)*.95, n=floor(r), f=fract(r), a=atan(q.y,q.x)/6.2832+.5; // closed rings, joined by drifting walls
  float turn=h1(n+3.)+uT*.012*(mod(n,2.)*2.-1.), g=abs(fract(a-turn+.5)-.5)*6.2832*(n+.5);
  float ring=smoothstep(.13,.05,min(f,1.-f)), bar=smoothstep(.12,.04,g)*step(.45,h1(n*7.))*step(.5,n);
  return vec3(max(ring,bar),n*.11-uT*.05,mod(n,2.)); }
vec3 fret(vec2 q){ q*=.82; vec2 a=abs(q)+.0001, c=floor(a), f=fract(a); float s=c.x+c.y;
  float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y)); float hook=step(abs(f.x-.5),.24)*step(abs(f.y-.5),.24);
  hook*=1.-step(abs(f.x-.62),.14)*step(abs(f.y-.38),.14);
  float k=mod(s,3.); float l=k<1.?smoothstep(.1,.03,e):k<2.?hook*.8:smoothstep(.04,.0,abs(max(abs(f.x-.5),abs(f.y-.5))-.3))*.9;
  return vec3(l,s*.075-uT*.07,mod(s,2.)); }
vec3 plume(vec2 q){ float r=length(q)*.72, n=floor(r), f=fract(r), m=max(6.,floor(n*5.)+6.), a=(atan(q.y,q.x)/6.2832+.5)*m+mod(n,2.)*.5+uT*.03*(mod(n,2.)*2.-1.);
  vec2 s=vec2((fract(a)-.5)*1.6,f-.45); float d=length(s*vec2(1.,1.15));
  float l=smoothstep(.07,.02,abs(d-.52))+smoothstep(.06,.02,abs(d-.3))*.7+smoothstep(.16,.1,d);
  return vec3(min(l,1.),n*.09+d*.35-uT*.06,step(d,.52)); }
void main(){
  vec2 p=vW.xz; vec4 m=texture2D(uMap,(p+.5)/uSize); if(m.r<.02) discard;
  float R=rip(p), amp=(.2+uWarp*.42)*uCalm;
  vec2 w=vec2(sin(p.y*.75+uT*.6)+sin(p.y*1.7-uT*.4+p.x*.5),cos(p.x*.7-uT*.5)+cos(p.x*1.5+uT*.33-p.y*.6))*.4*amp;
  vec2 pw=p+w-ripV(p)*.3, q=mod(pw-5.,uCell)-uCell*.5;
  vec3 k=uAct<.5?maze(q):uAct<1.5?fret(q):plume(q);
  float L=lamp(vW), ao=smoothstep(.35,.95,m.r);
  vec3 c=cyc(k.y+uWarp*.2*sin(length(q)*.4-uT*.8));
  vec3 stone=mix(vec3(.018,.016,.03),c*.07,.6)*(1.+k.z*.55);
  if(uDetail>.5){ vec2 b=p*vec2(.8,1.25); b.x+=mod(floor(b.y),2.)*.5+h1(floor(b.y))*.3; vec2 id=floor(b), g=fract(b), e=min(g,1.-g)/vec2(.8,1.25); float t=h2(id), sd=min(e.x,e.y);
    float seam=smoothstep(.015,.05,sd), lip=smoothstep(.05,.075,sd)*smoothstep(.13,.085,sd)*step(.5,g.y);
    float crack=step(.72,t)*smoothstep(.035,.0,abs(g.x-.5+sin(g.y*7.+t*40.)*.13+sin(g.y*19.)*.04)); float grit=h2(floor(p*22.));
    stone*=(.76+t*.5)*(.5+.5*seam)*(1.-crack*.6)*(.86+grit*.28)*(1.+lip*.9); k.x*=.86+.14*seam; }
  vec3 col=stone*(.25+L*2.4)+c*k.x*(m.g*.07+L*(.34+uTrance*.5));
  col+=c*R*(.35+k.x*1.3)+glows(vW)*(.05+k.x*.4+.06*k.z);
  col+=vec3(1.,.78,.45)*L*L*.035;
  gl_FragColor=vec4(col*ao*(.12+.88*m.g),1.);
}`;
const COL_VS = /* glsl */`
varying vec3 vW,vN,vG; varying vec2 vP; varying float vH,vS,vR; attribute vec2 aD;
void main(){ vec4 w=instanceMatrix*vec4(position,1.); if(length(instanceMatrix[3].xz-uP.xz)>24.){ gl_Position=vec4(2.,2.,2.,1.); return; } vR=rip(w.xz); vG=glows(w.xyz); vP=position.xz; w.y+=sin(uT*.7+aD.y*30.)*.05*step(.5,position.y);
  w.y+=vR*.55*step(.1,position.y); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); vH=aD.x; vS=aD.y;
  gl_Position=projectionMatrix*viewMatrix*w; }`;
const COL_FS = /* glsl */`
varying vec3 vW,vN,vG; varying vec2 vP; varying float vH,vS,vR; uniform sampler2D uMap; uniform vec2 uSize;
float hexd(vec2 p){ p=abs(p); return max(p.x*.866+p.y*.5,p.y); }
void main(){ float L=lamp(vW), R=vR; float vis=texture2D(uMap,(vW.xz+.5)/uSize).b;
  float top=step(.5,vN.y); vec3 c;
  float band=vW.y*1.5+sin(vW.x*.6+uT*.3)*.25*uCalm+sin(vW.z*.5-uT*.2)*.25*uCalm;
  c=cyc(band*.16+vS*.12-uT*.03+uWarp*.2);
  float strata=smoothstep(.2,.05,abs(fract(band*1.6)-.5));
  vec3 side=c*(.05+strata*.75)*(.55+.45*vN.z);
  vec3 tp=c*(.12+vS*.14)+vec3(.01,.008,.02);
  if(uDetail>.5){ float h=hexd(vP.yx), kind=fract(vS*7.3); tp*=.8+.35*h2(floor(vW.xz*14.)); tp*=1.-.45*smoothstep(.03,.0,abs(h-.44)); // chipped bevel
    float rim=smoothstep(.47,.54,h); tp+=c*rim*.16; float gl=0.;
    if(kind<.16) gl=smoothstep(.035,.0,abs(length(vP)-.24))+smoothstep(.05,.02,length(vP)); // carved glyphs
    else if(kind<.3) gl=smoothstep(.03,.0,abs(hexd(vP.yx)-.28));
    else if(kind<.42) gl=smoothstep(.03,.0,min(abs(vP.x+vP.y),abs(vP.x-vP.y)))*step(length(vP),.32);
    else if(kind<.52){ float a=atan(vP.y,vP.x), r=length(vP); gl=smoothstep(.12,.0,abs(fract(r*7.-a/6.2832)-.5)-.02)*step(r,.36); }
    tp+=c*gl*(.12+uTrance*.45); side*=.75+.5*h2(vec2(floor(vW.y*9.),floor(atan(vP.y,vP.x)*5.)+vS*50.)); side*=1.-.5*smoothstep(.5,.0,vW.y); }
  vec3 col=mix(side,tp,top)*(L*1.7+.05+uTrance*.08)+c*R*.5+vG*.16;
  col*=exp(-vH*.42)*1.25;
  gl_FragColor=vec4(col*vis,1.); }`;
const TEX = (f) => { const d = new Uint8Array(f.w * f.h * 4), t = new THREE.DataTexture(d, f.w, f.h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

// a hexagonal prism without the bottom nobody sees
function hexCol() { const p = [], P6 = Math.PI / 3; for (let i = 0; i < 6; i++) { const a = i * P6, b = a + P6, v = (t, r, y) => [Math.sin(t) * r, y, Math.cos(t) * r]; p.push(...v(a, .66, -.5), ...v(b, .66, -.5), ...v(b, .64, .5), ...v(a, .66, -.5), ...v(b, .64, .5), ...v(a, .64, .5), 0, .5, 0, ...v(a, .64, .5), ...v(b, .64, .5)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g; }
let kept = false; // the first cave's materials stay alive so shaders are never compiled twice
export function buildCave(f) {
  const g = new THREE.Group(), tex = TEX(f), u = { uMap: { value: tex }, uSize: { value: new THREE.Vector2(f.w, f.h) } };
  const at = (x, y) => x < 0 || y < 0 || x >= f.w || y >= f.h ? 0 : f.grid[y * f.w + x];
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h).rotateX(-Math.PI / 2), mat(`varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`, FLOOR_FS, u));
  fl.position.set(f.w / 2 - .5, 0, f.h / 2 - .5); g.add(fl);
  // basalt columns, rising away from the floor like terraces
  const cols = [];
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    if (at(x, y)) continue;
    let d = 9;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (at(x + i, y + j)) d = Math.min(d, Math.max(Math.abs(i), Math.abs(j)));
    if (d <= 4) cols.push([x, y, d]);
  }
  const geo = hexCol().translate(0, .5, 0); geo.computeVertexNormals();
  const inst = new THREE.InstancedMesh(geo, mat(COL_VS, COL_FS, u), cols.length), m = new THREE.Object3D(), ad = new Float32Array(cols.length * 2);
  cols.forEach(([x, y, d], i) => {
    const r = Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5) % 1, r2 = Math.abs(Math.sin(x * 57.3 + y * 91.7) * 23758.5) % 1;
    m.position.set(x + (d > 1 ? (r - .5) * .3 : 0), 0, y + (d > 1 ? (r2 - .5) * .3 : 0)); m.rotation.y = r2 * 1.05;
    m.scale.set(1, [0, .75, 1.35, 2.1, 2.9][d] + r * .55 * d, 1); m.updateMatrix(); inst.setMatrixAt(i, m.matrix); ad[i * 2] = d - 1; ad[i * 2 + 1] = r;
  });
  geo.setAttribute('aD', new THREE.InstancedBufferAttribute(ad, 2)); inst.frustumCulled = false; g.add(inst);
  // pillars
  const pillars = g.userData.pillars = new Map(), pil = []; for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (at(x, y) === 2) pil.push([x, y]);
  for (const [x, y] of pil) { const p = new THREE.Mesh(model('pillar' + U.uAct.value), creatureMat()); p.position.set(x, 0, y); g.add(p); pillars.set(y * f.w + x, p); }
  // dressing: plants, relics and rubble along the walls, fires at the doors. A handful of draw calls for all of it
  const act = U.uAct.value, spots = {}, fires = g.userData.fires = [], put = (k, x, y, z, s, r) => (spots[k] ||= []).push([x, y, z, s, r]), hsh = (x, y, n) => Math.abs(Math.sin(x * 41.3 + y * 289.1 + n * 17.7) * 9758.5453) % 1;
  const topOf = (x, y) => .75 + (Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5) % 1) * .55;
  for (const o of f.rooms) for (const d of o.doors) for (const s of [-2, 2]) { const x = d.x + d.dy * s, y = d.y + d.dx * s; if (at(x, y) === 0 && f.kind !== 'bottom') { put('fire', x, topOf(x, y), y, 1, 0); fires.push([x, y]); } }
  for (const [x, y, d] of cols) { if (d !== 1 || fires.some(q => q[0] === x && q[1] === y)) continue; const south = at(x, y - 1) || at(x - 1, y - 1) || at(x + 1, y - 1), q = hsh(x, y, 1); if (q < (south ? .1 : .4)) put('deco' + act + (q * 97 % 3 | 0), x, topOf(x, y) - .03, y, (south ? .6 : .85) + hsh(x, y, 2) * .4, hsh(x, y, 3) * 6.28); }
  for (let y = 1; y < f.h - 1; y++) for (let x = 1; x < f.w - 1; x++) if (at(x, y) === 1 && (!at(x + 1, y) || !at(x - 1, y) || !at(x, y - 1) || !at(x, y + 1)) && hsh(x, y, 4) < .3) put('rub' + act, x + (hsh(x, y, 5) - .5) * .5, 0, y + (hsh(x, y, 6) - .5) * .5, .7 + hsh(x, y, 7) * .5, hsh(x, y, 8) * 6.28);
  const deco = g.userData.deco = new THREE.Group(); for (const k in spots) { const L = spots[k], im = new THREE.InstancedMesh(model(k), creatureMat({ PROP: 1 }, u), L.length); L.forEach(([x, y, z, s, r], i) => { m.position.set(x, y, z); m.rotation.set(0, r, 0); m.scale.setScalar(s); m.updateMatrix(); im.setMatrixAt(i, m.matrix); }); im.frustumCulled = false; deco.add(im); } g.add(deco); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
  // eyes that watch from outside the light and close when you come near
  const n = Math.min(26, cols.length >> 5), eg = new THREE.PlaneGeometry(.75, .3), em = new THREE.InstancedMesh(eg, mat(
    `varying vec2 vUv; varying float vO; void main(){ vUv=uv; vec4 o=instanceMatrix*vec4(0.,0.,0.,1.); float s=h1(o.x+o.z*3.); float d=length(o.xz-uP.xz);
      vO=smoothstep(6.,8.5,d)*smoothstep(15.,11.,d)*step(.12,fract(uT*.13+s))*step(.35,fract(uT*.021+s*7.)); vec4 v=viewMatrix*o; v.xy+=position.xy*vec2(1.,vO); gl_Position=projectionMatrix*v; }`,
    `varying vec2 vUv; varying float vO; void main(){ vec2 p=abs(vUv-.5)*vec2(4.,2.)-vec2(1.2,0.); float e=smoothstep(.75,.6,length(p*vec2(1.,1.+abs(p.x)))); float s=smoothstep(.1,.2,abs(p.x));
      gl_FragColor=vec4(mix(uC,vec3(1.),.4)*1.3,e*s*vO*.8); }`, {}, { transparent: true, depthWrite: false }), n);
  for (let i = 0; i < n; i++) { const [x, y, d] = cols[Math.floor(Math.abs(Math.sin(i * 78.233 + cols.length) * 43758.5453) % 1 * cols.length)]; m.position.set(x, d + 1.1, y); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); m.updateMatrix(); em.setMatrixAt(i, m.matrix); }
  em.frustumCulled = false; g.add(em);
  // reveal state lives in the map texture: r floor, g discovered, b nearby walls visible
  const px = tex.image.data;
  for (let i = 0; i < f.grid.length; i++) px[i * 4] = f.grid[i] ? 255 : 0;
  const seen = new Uint8Array(f.grid.length); let grow = [];
  g.userData.reveal = (x0, y0, x1, y1, px0, py0) => {
    for (let y = Math.max(0, y0); y <= Math.min(f.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(f.w - 1, x1); x++) { const i = y * f.w + x; if (!seen[i]) { seen[i] = 1; grow.push([i * 4, -Math.min(.7, Math.hypot(x - px0, y - py0) * .035)]); } } };
  g.userData.grow = dt => { if (!grow.length) return; for (const q of grow) { q[1] += dt * 1.9; const v = q[1] <= 0 ? 0 : q[1] >= 1 ? 255 : q[1] * q[1] * (3 - 2 * q[1]) * 255 | 0; px[q[0] + 1] = px[q[0] + 2] = v; } grow = grow.filter(q => q[1] < 1); tex.needsUpdate = true; };
  g.userData.dispose = () => { g.traverse(o => { if (o.isMesh) { if (!o.geometry.userData.keep) o.geometry.dispose(); if (kept) o.material.dispose(); o.dispose?.(); } }); kept = true; tex.dispose(); };
  return g;
}

/* ---------- models: many primitives merged into one draw call ---------- */
// a box with its edges cut off. The cut faces are marked so they can be painted lighter, the way miniatures are
let plain = false; // scenery drawn by the hundred keeps its simple shapes
function bevel(w, h, d) {
  const S = [w / 2, h / 2, d / 2], m = Math.min(...S); if (plain || m < .034) return new THREE.BoxGeometry(w, h, d);
  const c = Math.min(m * .42, .075), pos = [], edge = [], v = (a, sx, sy, sz) => { const g = [sx, sy, sz]; return g.map((k, i) => k * (S[i] - (i === a ? 0 : c))); };
  const tri = (A, B, C, e) => { const n = [0, 1, 2].map(i => A[i] + B[i] + C[i]), u = B.map((q, i) => q - A[i]), t = C.map((q, i) => q - A[i]), x = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; pos.push(...A, ...(x[0] * n[0] + x[1] * n[1] + x[2] * n[2] > 0 ? [...B, ...C] : [...C, ...B])); edge.push(e, e, e); }, quad = (A, B, C, D, e) => { tri(A, B, C, e); tri(A, C, D, e); };
  for (const a of [0, 1, 2]) { const b = (a + 1) % 3, k = (a + 2) % 3, at = (sa, sb, sk) => { const g = []; g[a] = sa; g[b] = sb; g[k] = sk; return g; };
    for (const q of [1, -1]) { quad(v(a, ...at(q, 1, 1)), v(a, ...at(q, 1, -1)), v(a, ...at(q, -1, -1)), v(a, ...at(q, -1, 1)), 0); for (const r of [1, -1]) quad(v(a, ...at(q, r, 1)), v(a, ...at(q, r, -1)), v(b, ...at(q, r, -1)), v(b, ...at(q, r, 1)), 1); } }
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) tri(v(0, x, y, z), v(1, x, y, z), v(2, x, y, z), 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.userData.edge = edge; return g; }
const P = {
  box: bevel, sph: (r, d) => new THREE.IcosahedronGeometry(r, d ?? (r >= .3 && !plain ? 2 : 1)),
  cone: (r, h, s = 6) => new THREE.ConeGeometry(r, h, s), cyl: (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s),
  tor: (r, t, a = Math.PI * 2) => new THREE.TorusGeometry(r, t, 5, 16, a), oct: r => new THREE.OctahedronGeometry(r),
};
const METAL = new Set(['#ffc21a', '#ffd98a', '#ffc23a', '#ffab14', '#c97f3b', '#e09a4e', '#e6a65c', '#e6f4ff', '#ffe0a0', '#ffd27a', '#c98f00', '#4d4470', '#6d62a0', '#ffc22e', '#ffe6a8', '#c98d4e', '#13a3b5', '#0a7d8c']);
function build(fn) {
  const pos = [], nor = [], col = [], ext = [], out = [], q = new THREE.Vector3(), o = new THREE.Object3D(), c = new THREE.Color();
  fn((g, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = 0, flap = 0) => {
    o.position.set(...p); o.rotation.set(...r); o.scale.set(...s); o.updateMatrix();
    const edge = g.userData.edge, n = (g.index ? g.toNonIndexed() : g).applyMatrix4(o.matrix); n.computeVertexNormals(); c.set(color);
    const A = n.attributes.position.array, N = n.attributes.position.count, metal = METAL.has(color) ? 1 : 0; let y0 = 1e9, y1 = -1e9; for (let i = 1; i < A.length; i += 3) { y0 = Math.min(y0, A[i]); y1 = Math.max(y1, A[i]); }
    n.computeBoundingSphere(); const tiny = Math.min(1, .25 + n.boundingSphere.radius * 4.5); // small parts get a thinner outline
    for (const v of A) pos.push(v); for (const v of n.attributes.normal.array) nor.push(v);
    for (let i = 0; i < N; i++) { q.fromBufferAttribute(n.attributes.position, i).sub(o.position).normalize(); out.push(q.x * tiny, q.y * tiny, q.z * tiny); const k = (.84 + .28 * (A[i * 3 + 1] - y0) / (y1 - y0 + 1e-4)) * (edge?.[i] ? 1.32 : 1), w = edge?.[i] ? .035 : 0; col.push(c.r * k + w, c.g * k + w, c.b * k + w); ext.push(glow, flap, metal); }
  });
  shade(pos, nor, col, ext);
  const b = new THREE.BufferGeometry(), a = (k, v, n) => b.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
  a('position', pos, 3); a('normal', nor, 3); a('aCol', col, 3); a('aExt', ext, 3); a('aOut', out, 3); b.userData.keep = true; b.computeBoundingSphere(); b.boundingSphere.radius += 1; return b;
}
// Shadow in the creases, worked out once per model and stored in its colours, so it costs nothing to draw
const RAYS = Array.from({ length: 12 }, (_, i) => { const y = 1 - (i + .5) / 12 * .85, r = Math.sqrt(1 - y * y), t = i * 2.39996; return [Math.cos(t) * r, y, Math.sin(t) * r]; });
function shade(pos, nor, col, ext) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { const k = i % 3; if (pos[i] < lo[k]) lo[k] = pos[i]; if (pos[i] > hi[k]) hi[k] = pos[i]; }
  const h = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 52 || 1, D = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / h) + 3), G = new Uint8Array(D[0] * D[1] * D[2]), at = (x, y, z) => { const a = (x - lo[0]) / h + 1 | 0, b = (y - lo[1]) / h + 1 | 0, c = (z - lo[2]) / h + 1 | 0; return a < 0 || b < 0 || c < 0 || a >= D[0] || b >= D[1] || c >= D[2] ? -1 : a + D[0] * (b + D[1] * c); };
  for (let i = 0; i < pos.length; i += 9) { const u = [0, 1, 2].map(k => pos[i + 3 + k] - pos[i + k]), v = [0, 1, 2].map(k => pos[i + 6 + k] - pos[i + k]), n = Math.min(40, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v)) / h * 1.3) + 1); for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const j = at(pos[i] + (u[0] * a + v[0] * b) / n, pos[i + 1] + (u[1] * a + v[1] * b) / n, pos[i + 2] + (u[2] * a + v[2] * b) / n); if (j >= 0) G[j] = 1; } }
  const memo = new Map(); for (let i = 0, e = 0; i < pos.length; i += 3, e += 3) { if (ext[e] > .95) continue; const nx = nor[i], ny = nor[i + 1], nz = nor[i + 2], key = (pos[i] / h * 2 | 0) + ',' + (pos[i + 1] / h * 2 | 0) + ',' + (pos[i + 2] / h * 2 | 0) + ',' + (nx * 3 | 0) + (ny * 3 | 0) + (nz * 3 | 0); let k = memo.get(key);
    if (k === undefined) { let sum = 0; const f = Math.abs(ny) < .9 ? [0, 1, 0] : [1, 0, 0]; let tx = f[1] * nz - f[2] * ny, ty = f[2] * nx - f[0] * nz, tz = f[0] * ny - f[1] * nx; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
      for (const [a, y, b] of RAYS) { const dx = tx * a + nx * y + bx * b, dy = ty * a + ny * y + by * b, dz = tz * a + nz * y + bz * b; for (let t = 2; t < 9; t += 1.1) { const j = at(pos[i] + nx * h * .8 + dx * h * t, pos[i + 1] + ny * h * .8 + dy * h * t, pos[i + 2] + nz * h * .8 + dz * h * t); if (j < 0) break; if (G[j]) { sum += 1 - t / 11; break; } } }
      k = 1.12 - .66 * Math.pow(Math.min(1, sum / 12 * 1.35), 1.05); memo.set(key, k); }
    col[i] *= k; col[i + 1] *= k * .97 + .0; col[i + 2] *= Math.min(1, k * 1.06); } }
const RED = '#ff3a22', BONE = '#efe2c4', INK = '#15101f', PI = Math.PI;
const wing = (a, c, w, y, z = 0, edge = RED) => { for (const s of [1, -1]) { a(P.box(w, .05, .55), c, [s * w * .5, y, z], [0, s * -.25, 0], [1, 1, 1], .15, 1); a(P.box(w * .8, .06, .12), edge, [s * w * .62, y, z + .3], [0, s * -.4, 0], [1, 1, 1], .8, 1); } };
// a limb between two joints
const limb = (a, A, B, w, col, h = w) => { const v = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]), l = v.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), v.normalize())); a(P.box(w, h, l), col, A.map((q, i) => (q + B[i]) / 2), [e.x, e.y, e.z]); };
// how he carries the pick: where the end of the handle sits, and which way it points. Both hands are on it
export const GRIP = { p: [-.205, .584, .4], r: [-.368, 1.15, 0] };
const HANDS = [[[.33, .95, .02], [.47, .72, .22], [.185, .75, .57]], [[-.33, .95, .02], [-.45, .68, .2], [-.12, .62, .438]]];
const MODELS = {
  // cream coat, yellow helmet, coral scarf: colours no act uses together, so he reads everywhere
  hero: a => { a(P.cone(.4, .62, 8), '#f6ead0', [0, .6, 0]); a(P.cyl(.4, .46, .16, 8), '#1c8a96', [0, .36, 0]); a(P.cyl(.27, .33, .3, 8), '#f6ead0', [0, .82, 0], [0, 0, 0], [1.2, 1, .9]); a(P.cyl(.345, .36, .09, 8), '#4a2a1c', [0, .6, 0]); a(P.box(.12, .1, .06), '#ffc23a', [0, .6, .35], [0, 0, 0], [1, 1, 1], .4);
    a(P.box(.06, .3, .05), '#1c8a96', [0, .84, .27]); a(P.tor(.23, .085), '#ff4b2e', [0, 1, .01], [PI / 2, 0, 0], [1, 1, 1], .25);
    a(P.box(.42, .46, .24), '#6b3f26', [0, .82, -.36]); a(P.box(.46, .12, .28), '#8a5836', [0, 1.02, -.37]); a(P.tor(.16, .055), '#ffb27a', [0, .8, -.51], [0, 0, 0], [1, 1, 1], .2); a(P.cyl(.075, .075, .5, 6), '#1c8a96', [0, 1.13, -.38], [0, 0, PI / 2]);
    a(P.sph(.25), '#e8b48c', [0, 1.2, .06]); a(P.box(.34, .17, .14), '#5a2d1a', [0, 1.1, .23], [.15, 0, 0]); for (const k of [1, -1]) a(P.box(.06, .08, .04), INK, [k * .1, 1.23, .29]);
    a(P.cyl(.35, .37, .06, 12), '#b86a10', [0, 1.33, .02]); a(new THREE.SphereGeometry(.29, 10, 5, 0, PI * 2, 0, PI / 2), '#ffc22e', [0, 1.35, 0], [0, 0, 0], [1, .92, 1.05]); a(P.box(.1, .07, .52), '#fff6e0', [0, 1.6, -.02]); a(P.box(.09, .22, .06), '#fff6e0', [0, 1.49, .32], [-.5, 0, 0]);
    a(P.cyl(.13, .13, .1, 8), '#3a2418', [0, 1.4, .36], [PI / 2, 0, 0]); a(P.cyl(.09, .1, .12, 8), '#fff0c4', [0, 1.4, .41], [PI / 2, 0, 0], [1, 1, 1], 1.3); },
  twin: a => { const T = { '#57c4cc': '#8a97ff', '#4a2412': '#2f3a78', '#6b3a22': '#39406e', '#5a2d1a': '#39406e', '#f6ead0': '#bccbff', '#1c8a96': '#4a55c9', '#ffc22e': '#8fb0ff', '#b86a10': '#4a5fc0', '#ff4b2e': '#f2f6ff', '#fff0c4': '#d8f3ff', '#6b3f26': '#39406e', '#8a5836': '#59629c', '#ffc23a': '#d8f3ff', '#ffb27a': '#d8f3ff' };
    const b = (q, c, ...r) => a(q, T[c] || c, ...r); MODELS.hero(b); MODELS.free(b); for (const k of [1, -1]) a(P.box(.18, .32, .26), '#39406e', [k * .16, .16, 0]); },
  leg: a => { a(P.cyl(.1, .1, .3, 6), '#34406e', [0, -.13, 0]); a(P.box(.19, .16, .32), '#4a2a1c', [0, -.29, .05]); a(P.box(.2, .05, .33), '#ffc23a', [0, -.36, .05]); },
  tail: a => { a(P.box(.15, .05, .34), '#ff4b2e', [0, 0, -.17], [0, 0, 0], [1, 1, 1], .25); a(P.box(.12, .05, .3), '#e03a22', [0, 0, -.46], [0, 0, 0], [1, 1, 1], .25); },
  free: a => { for (const k of [1, -1]) { a(P.box(.16, .17, .42), '#f6ead0', [k * .34, .82, .12], [.45, k * .15, 0]); a(P.sph(.11), '#8a5836', [k * .32, .72, .33]); } },
  arms: a => { for (const [S, E, H] of HANDS) { limb(a, S, E, .17, '#f6ead0'); limb(a, E, H, .15, '#f6ead0'); a(P.sph(.09), '#f6ead0', E); const c = H.map((q, i) => q + (E[i] - q) * .32); limb(a, c, c.map((q, i) => q + (E[i] - q) * .2), .175, '#4a2a1c'); a(P.sph(.105), '#8a5836', H); a(P.box(.07, .13, .11), '#9c6640', [H[0] + .02, H[1] - .01, H[2] + .06], [.2, .4, -.4]); } },
  swing: a => { for (const [S, E, H] of [[[.32, .2, -.16], [.44, -.02, .1], [.03, 0, .44]], [[-.32, .2, -.16], [-.42, -.04, .02], [-.03, 0, .2]]]) { a(P.sph(.12), '#f6ead0', S); limb(a, S, E, .18, '#f6ead0'); limb(a, E, H, .16, '#f6ead0'); a(P.sph(.095), '#f6ead0', E); const c = H.map((q, i) => q + (E[i] - q) * .3); limb(a, c, c.map((q, i) => q + (E[i] - q) * .18), .185, '#4a2a1c'); a(P.sph(.115), '#8a5836', [0, 0, H[2]]); } },
  mirror: a => { const T = { '#57c4cc': '#a9b3ff', '#4a2412': '#1a1438', '#6b3a22': '#1a1438', '#f6ead0': '#2b2358', '#1c8a96': '#7f8cff', '#ffc22e': '#c9d2ff', '#b86a10': '#5a63b8', '#ff4b2e': '#0d0920', '#fff0c4': RED, '#6b3f26': '#1a1438', '#8a5836': '#3a3170', '#e8b48c': '#d5dbff', '#ffb27a': '#c9d2ff' };
    const b = (q, c, ...r) => a(q, T[c] || c, ...r); MODELS.hero(b); MODELS.arms(b); for (const k of [1, -1]) a(P.box(.18, .3, .26), '#1a1438', [k * .16, .15, 0]); },
  pick: a => { a(P.cyl(.035, .045, 1), '#c98d4e', [0, 0, .5], [PI / 2, 0, 0]); a(P.cone(.075, .55, 4), '#e6f4ff', [.25, 0, .98], [0, 0, -PI / 2], [1, 1, 1], .25); a(P.cone(.075, .55, 4), '#e6f4ff', [-.25, 0, .98], [0, 0, PI / 2], [1, 1, 1], .25); },
  shade: a => { a(P.cone(.42, 1.1, 6), '#4a3fb0', [0, .5, 0], [PI, 0, 0]); a(P.sph(.36, 0), '#6b5fd6', [0, 1.05, 0]); a(P.box(.42, .52, .1), BONE, [0, 1.08, .3], [-.5, 0, 0], [1, 1, 1], .1); for (const s of [1, -1]) a(P.box(.1, .1, .1), RED, [s * .11, 1.16, .33], [-.5, 0, .7], [1, 1, 1], 2); },
  calf: a => { a(P.box(.8, .7, 1.1), '#c97f3b', [0, .72, -.1]); a(P.box(.5, .5, .5), '#e09a4e', [0, .86, .62]); for (const s of [1, -1]) { a(P.cone(.11, .6, 5), BONE, [s * .36, 1.15, .72], [.7, 0, s * -.9], [1, 1, 1], .4); a(P.box(.09, .09, .06), RED, [s * .14, .93, .88], [0, 0, 0], [1, 1, 1], 2.4); for (const z of [.25, -.5]) a(P.cyl(.1, .13, .45, 5), '#8f5526', [s * .27, .22, z], [0, 0, 0], [1, 1, 1], 0, 2); } a(P.tor(.12, .03), '#ffd98a', [0, .7, .9], [0, 0, 0], [1, 1, 1], 1); },
  gorgon: a => { a(P.sph(.45), '#4fae86', [0, .95, 0]); a(P.box(.5, .5, .12), BONE, [0, .93, .4], [0, 0, 0], [1, 1, 1], .3); for (let i = 0; i < 9; i++) { const t = i / 9 * PI * 2; a(P.cone(.1, .7, 5), i % 2 ? '#2f7d5d' : '#79d9ac', [Math.cos(t) * .48, 1.15 + Math.sin(i) * .1, Math.sin(t) * .48 - .05], [Math.sin(t) * 1.1, 0, -Math.cos(t) * 1.1], [1, 1, 1], 0, 4); } for (const s of [1, -1]) a(P.sph(.08), RED, [s * .13, 1, .48], [0, 0, 0], [1, 1, 1], 2.4); a(P.cone(.32, .8, 6), '#2f7d5d', [0, .35, 0], [PI, 0, 0]); },
  bat: a => { a(P.sph(.26), '#7b4bd1', [0, 1.1, 0], [0, 0, 0], [1, 1, 1.2]); for (const s of [1, -1]) { a(P.cone(.1, .34, 4), '#a67cf0', [s * .13, 1.36, .1]); a(P.box(.08, .08, .06), RED, [s * .1, 1.14, .3], [0, 0, 0], [1, 1, 1], 2.4); } wing(a, '#5a2fb0', .85, 1.12); },
  owl: a => { a(P.sph(.44), '#d8c79a', [0, 1.1, 0], [0, 0, 0], [1, 1.15, .9]); for (const s of [1, -1]) { a(P.cyl(.2, .2, .08, 10), '#fff', [s * .19, 1.26, .36], [PI / 2, 0, 0], [1, 1, 1], .5); a(P.cyl(.09, .09, .1, 8), RED, [s * .19, 1.26, .4], [PI / 2, 0, 0], [1, 1, 1], 2); a(P.cone(.09, .3, 4), '#9c8350', [s * .26, 1.66, .1], [0, 0, s * -.4]); } a(P.cone(.08, .2, 4), '#ffb114', [0, 1.1, .45], [PI / 2, 0, 0]); wing(a, '#9c8350', .8, 1.1, 0, '#efe2c4'); },
  skull: a => { a(P.sph(.55), BONE, [0, .95, 0], [0, 0, 0], [1, .95, 1.05]); a(P.box(.55, .3, .45), '#d9c8a2', [0, .45, .2]); for (let i = -2; i <= 2; i++) a(P.box(.07, .16, .06), '#fff', [i * .1, .58, .45]); for (const s of [1, -1]) { a(P.sph(.17), INK, [s * .2, .95, .42]); a(P.sph(.09), RED, [s * .2, .95, .54], [0, 0, 0], [1, 1, 1], 2.4); } for (let i = 0; i < 7; i++) { const t = -1.2 + i * .4; a(P.cone(.09, .6, 4), i % 2 ? '#12b896' : '#c9f52a', [Math.sin(t) * .6, 1.35 + Math.cos(t) * .22, -.15], [-.3, 0, -t], [1, 1, 1], .35); } },
  knife: a => { a(P.sph(.26, 0), '#2c2440', [0, .7, 0]); for (let i = 0; i < 4; i++) { const t = i * PI / 2; a(P.cone(.16, .75, 3), '#4d4470', [Math.sin(t) * .5, .7, Math.cos(t) * .5], [PI / 2, 0, -t], [1, 1, .4]); a(P.box(.05, .05, .6), RED, [Math.sin(t + .24) * .48, .7, Math.cos(t + .24) * .48], [0, t + .1, 0], [1, 1, 1], 1.7); } },
  jackal: a => { a(P.box(.42, .5, 1), '#2a3060', [0, .62, -.1]); a(P.box(.34, .36, .4), '#3a4384', [0, 1, .42]); a(P.box(.18, .18, .4), '#3a4384', [0, .92, .74]); for (const s of [1, -1]) { a(P.cone(.09, .5, 4), '#ffc21a', [s * .13, 1.36, .34], [0, 0, 0], [1, 1, 1], .4); a(P.box(.07, .07, .05), RED, [s * .1, 1.06, .63], [0, 0, 0], [1, 1, 1], 2.4); for (const z of [.25, -.45]) a(P.cyl(.05, .07, .5, 5), '#2a3060', [s * .16, .25, z], [0, 0, 0], [1, 1, 1], 0, 2); } a(P.tor(.24, .06), '#ffc21a', [0, .86, .25], [.5, 0, 0], [1, 1, 1], .5); a(P.cone(.07, .6, 4), '#2a3060', [0, .8, -.75], [-1.2, 0, 0]); },
  eye: a => { a(P.sph(.5, 2), '#fff', [0, 1.1, 0], [0, 0, 0], [1.2, .8, .8], .15); a(P.cyl(.24, .24, .12, 14), '#0a4dff', [0, 1.1, .38], [PI / 2, 0, 0], [1, 1, 1], .8); a(P.cyl(.11, .11, .14, 10), RED, [0, 1.1, .4], [PI / 2, 0, 0], [1, 1, 1], 2.6); a(P.box(1.35, .1, .3), '#ffc21a', [0, 1.56, .1], [.2, 0, 0], [1, 1, 1], .5); a(P.cone(.08, .7, 4), '#ffc21a', [-.35, .55, .1], [PI, 0, -.2], [1, 1, 1], .5); a(P.tor(.18, .05, 5), '#ffc21a', [.5, .62, .1], [0, 0, 0], [1, 1, 1], .5); },
  scarab: a => { a(P.sph(.58), '#0a7d8c', [0, .5, -.05], [0, 0, 0], [1, .65, 1.15], .1); a(P.box(.04, .1, 1.1), '#ffc21a', [0, .86, -.1], [0, 0, 0], [1, 1, 1], .7); a(P.sph(.3), '#0c5561', [0, .5, .65]); for (const s of [1, -1]) { a(P.cone(.08, .5, 4), '#ffc21a', [s * .2, .5, .95], [PI / 2, 0, s * .4], [1, 1, 1], .6); a(P.box(.08, .08, .08), RED, [s * .15, .68, .84], [0, 0, 0], [1, 1, 1], 2.4); for (const z of [.35, 0, -.35]) a(P.box(.5, .06, .07), '#0c5561', [s * .7, .25, z], [0, s * z, s * -.5], [1, 1, 1], 0, 2); } },
  mummy: a => { a(P.cyl(.4, .3, 1.1, 7), BONE, [0, .6, 0]); a(P.sph(.33), '#e0cfa4', [0, 1.35, 0]); for (let i = 0; i < 4; i++) a(P.tor(.4 - i * .02, .035), '#a98d58', [0, .3 + i * .27, 0], [PI / 2 + .15 * (i % 2 ? 1 : -1), 0, 0]); for (const s of [1, -1]) { a(P.box(.18, .18, .75), '#e0cfa4', [s * .42, .95, .3]); a(P.box(.08, .06, .05), RED, [s * .11, 1.4, .31], [0, 0, 0], [1, 1, 1], 2.6); } },
  asterion: a => { a(P.box(1.7, 1.2, 1), '#7b2a52', [0, 1.6, 0]); a(P.box(1.1, .7, .8), '#5b1f45', [0, .8, 0]); for (const s of [1, -1]) { a(P.cyl(.2, .26, .8, 6), '#5b1f45', [s * .35, .35, 0]); if (s < 0) a(P.box(.42, 1.1, .45), '#93355f', [s * 1.05, 1.5, .15], [-.4, 0, s * .2]); a(P.cone(.17, .9, 6), BONE, [s * .68, 2.75, .3], [.2, 0, s * -1.15], [1, 1, 1], .4); a(P.cone(.13, .6, 6), '#fff', [s * 1.08, 3.05, .4], [.3, 0, s * -.15], [1, 1, 1], .7); a(P.box(.13, .1, .08), RED, [s * .2, 2.55, .86], [0, 0, 0], [1, 1, 1], 3); } a(P.box(.75, .7, .7), '#a13e6c', [0, 2.5, .3]); a(P.box(.5, .35, .4), '#d9628f', [0, 2.3, .75]); a(P.tor(.15, .04), '#ffab14', [0, 2.15, .97], [0, 0, 0], [1, 1, 1], 1.4); const H = [1.5, 1.45, .82], at = k => [H[0], H[1] + k * .98, H[2] + k * .2]; limb(a, [1.05, 1.95, .05], [1.45, 1.4, .02], .42, '#93355f'); limb(a, [1.45, 1.4, .02], H, .34, '#93355f'); a(P.sph(.25), '#8a3560', [1.45, 1.4, .02]); limb(a, [1.475, 1.425, .42], [1.49, 1.44, .64], .42, '#ffd98a');
    limb(a, at(-1.2), at(1.3), .11, '#c98d4e'); a(P.box(.32, .34, .3), '#c98d62', H); for (let i = 0; i < 4; i++) a(P.box(.3, .07, .1), '#e0a577', [H[0] + .01, H[1] - .12 + i * .08, H[2] + .17]); a(P.box(.1, .16, .2), '#e0a577', [H[0] - .18, H[1] + .08, H[2] + .06], [0, 0, .4]); limb(a, at(-1.22), at(-1.1), .16, '#ffab14'); a(P.box(.24, .3, .2), '#ffab14', at(1.08), [.2, 0, 0], [1, 1, 1], .3);
    for (const s of [1, -1]) a(P.cyl(.6, .6, .08, 3), '#ffe0a0', [H[0] + s * .42, at(1.08)[1], at(1.08)[2]], [PI / 2 + .2, s * PI / 2, 0], [1, 1, 1], .7); },
  camazotz: a => { a(P.sph(.8), '#3c1b86', [0, 1.7, 0], [0, 0, 0], [.95, 1.2, .9]); a(P.sph(.5), '#5a2fb0', [0, 2.6, .2]); a(P.cone(.22, .7, 4), '#c9f52a', [0, 2.85, .65], [-.2, 0, 0], [1, 1, .5], 1); for (const s of [1, -1]) { a(P.cone(.25, 1, 4), '#7b4bd1', [s * .42, 3.2, .05], [0, 0, s * -.35]); a(P.box(.18, .1, .08), RED, [s * .2, 2.68, .66], [0, 0, s * .3], [1, 1, 1], 3); a(P.cone(.05, .3, 4), '#fff', [s * .14, 2.25, .62], [PI, 0, 0], [1, 1, 1], .8); a(P.box(1.5, .07, 1.1), '#2a1260', [s * 1.35, 2, -.1], [0, s * -.2, 0], [1, 1, 1], .1, 1); a(P.box(1.3, .08, .9), '#5a1bd6', [s * 2.5, 2, -.35], [0, s * -.5, 0], [1, 1, 1], .2, 1); a(P.box(2.6, .1, .12), '#12e0b0', [s * 1.9, 2.03, .42], [0, s * -.12, 0], [1, 1, 1], 1, 1); } for (let i = 0; i < 5; i++) a(P.sph(.14, 0), BONE, [(i - 2) * .28, 1.75 - Math.abs(i - 2) * -.1, .72], [0, 0, 0], [1, 1, 1], .3); },
  apep: a => { a(P.box(1.3, .8, 1.5), '#0f3fae', [0, .9, 0]); a(P.box(1, .5, .9), '#1b5cf0', [0, .8, 1]); a(P.box(1.1, .12, 1), '#ffc21a', [0, 1.35, 0], [0, 0, 0], [1, 1, 1], .6); for (const s of [1, -1]) { a(P.box(.24, .24, .3), RED, [s * .5, 1.2, .72], [0, 0, 0], [1, 1, 1], 3); a(P.cone(.1, .6, 4), '#fff', [s * .3, .42, 1.3], [PI, 0, 0], [1, 1, 1], .8); a(P.box(.6, .1, 1.3), '#f048c8', [s * .95, .95, -.3], [0, s * .35, s * .2], [1, 1, 1], .5); } a(P.sph(.3), '#ffc21a', [0, 1.7, -.1], [0, 0, 0], [1, 1, 1], 1.8); },
  apepseg: a => { a(P.cyl(.75, .75, .95, 8), '#0f3fae', [0, .75, 0], [PI / 2, 0, 0]); a(P.tor(.76, .09), '#ffc21a', [0, .75, .3], [0, 0, 0], [1, 1, 1], .7); a(P.cone(.2, .6, 4), '#f048c8', [0, 1.65, 0], [-.3, 0, 0], [1, 1, 1], .7); },
  pillar0: a => { a(P.cyl(.36, .42, 1.7, 8), '#5a4a86', [0, .85, 0]); a(P.box(1, .2, 1), '#8a6fae', [0, 1.75, 0]); a(P.box(.95, .16, .95), '#46386c', [0, .08, 0]); for (const s of [1, -1]) a(P.tor(.17, .05), '#ffab14', [s * .36, 1.75, .5], [0, 0, 0], [1, 1, 1], .5); },
  pillar1: a => { for (let i = 0; i < 4; i++) a(P.box(1 - i * .16, .42, 1 - i * .16), i % 2 ? '#3a8f78' : '#2b6b62', [0, .21 + i * .42, 0]); a(P.box(.36, .36, .1), '#c9f52a', [0, .65, .46], [0, 0, 0], [1, 1, 1], .6); },
  pillar2: a => { a(P.cyl(.26, .46, 2, 4), '#4a5fa8', [0, 1, 0], [0, PI / 4, 0]); a(P.cone(.38, .4, 4), '#ffc21a', [0, 2.2, 0], [0, PI / 4, 0], [1, 1, 1], .8); a(P.box(.9, .16, .9), '#334380', [0, .08, 0]); },
  altar: a => { a(P.cyl(.75, .95, .5, 6), '#7d6f9a', [0, .25, 0]); a(P.cyl(.55, .55, .12, 6), '#fff0c0', [0, .55, 0], [0, 0, 0], [1, 1, 1], .8); a(P.tor(.8, .04), '#ffd27a', [0, .5, 0], [PI / 2, 0, 0], [1, 1, 1], 1.4); },
  stele: a => { a(P.box(1.1, 1.7, .3), '#6d7f9a', [0, .85, 0]); a(P.cyl(.55, .55, .3, 14), '#6d7f9a', [0, 1.7, 0], [PI / 2, 0, 0]); for (let i = 0; i < 6; i++) a(P.box(.35 + (i * 37 % 5) * .09, .06, .05), '#bfe9ff', [((i * 13) % 3 - 1) * .06, .45 + i * .2, .17], [0, 0, 0], [1, 1, 1], 1.6); },
  orb: a => { a(P.oct(.26), '#fff', [0, 0, 0], [0, 0, 0], [1, 1.4, 1], 1.6); },
  flame: a => { a(P.cone(.17, .5, 6), '#ffd27a', [0, .1, 0], [0, 0, 0], [1, 1, 1], 2.4); a(P.sph(.17), '#ff9c3a', [0, -.12, 0], [0, 0, 0], [1, 1, 1], 1.6); },
};
// second pass of parts, layered on the shapes above. Nothing here is red: red still means danger
const E0 = [0, 0, 0], E1 = [1, 1, 1], more = (k, f) => { const b = MODELS[k]; MODELS[k] = b ? a => { b(a); f(a); } : f; }, round = (n, f) => { for (let i = 0; i < n; i++) f(i / n * PI * 2, i); }, both = f => { f(1); f(-1); };
more('shade', a => { round(8, (t, i) => a(P.box(.13, .62 + i % 3 * .12, .04), i % 2 ? '#352b8c' : '#5a4ec4', [Math.sin(t) * .3, .42, Math.cos(t) * .3 - .05], [0, t, .12], E1, 0, 4)); both(s => { a(P.cyl(.05, .07, .5, 5), '#6b5fd6', [s * .4, .82, .22], [1.1, 0, s * .3]); for (let i = -1; i < 2; i++) a(P.cone(.025, .2, 4), BONE, [s * .4 + i * .06, .72, .52], [1.5, 0, 0], E1, .3); a(P.box(.03, .2, .03), '#8a7bff', [s * .11, .98, .4], [-.5, 0, 0], E1, .8); }); a(P.tor(.37, .05), '#3a3099', [0, 1.05, .06], [.2, 0, 0]); a(P.cone(.2, .5, 5), '#4a3fb0', [0, 1.4, -.16], [-.7, 0, 0]); });
more('calf', a => { for (let i = 0; i < 4; i++) a(P.cone(.09, .26, 4), '#ffd98a', [0, 1.16, .3 - i * .26], [-.4, 0, 0], E1, .35); both(s => { a(P.box(.05, .5, .7), '#e6a65c', [s * .42, .76, -.1]); for (let i = 0; i < 3; i++) a(P.sph(.045, 0), '#ffe6a8', [s * .46, .9, .15 - i * .25], E0, E1, .8); a(P.cone(.08, .25, 4), '#c97f3b', [s * .3, .98, .5], [0, 0, s * -1.5]); for (const z of [.25, -.5]) a(P.box(.2, .1, .22), '#ffd98a', [s * .27, .05, z + .02], E0, E1, .2, 2); }); a(P.cyl(.03, .04, .5, 4), '#8f5526', [0, .7, -.8], [-.7, 0, 0], E1, 0, 4); a(P.box(.3, .1, .06), '#8f5526', [0, .74, .89]); a(P.tor(.36, .05), '#ffd98a', [0, .8, .4], E0, [1, 1, 1], .3); });
more('gorgon', a => { round(9, (t, i) => { a(P.sph(.09, 0), i % 2 ? '#3f9a72' : '#a5f0c9', [Math.cos(t) * .8, 1.3 + Math.sin(i) * .1, Math.sin(t) * .8 - .05], E0, [1, .8, 1.2], 0, 4); a(P.box(.13, .025, .04), '#e8ff8a', [Math.cos(t) * .85, 1.34 + Math.sin(i) * .1, Math.sin(t) * .85 - .05], [0, -t, 0], E1, 1, 4); }); a(P.tor(.34, .13), '#3f9a72', [0, .13, -.05], [PI / 2, 0, 0]); a(P.tor(.22, .1), '#2f7d5d', [0, .32, -.05], [PI / 2, 0, 0]); a(P.cone(.09, .6, 5), '#79d9ac', [.3, .1, -.45], [-1.5, 0, .5], E1, 0, 4); round(10, t => a(P.sph(.05, 0), '#ffd98a', [Math.sin(t) * .33, .66, Math.cos(t) * .33], E0, E1, .7)); both(s => { a(P.box(.16, .035, .05), '#2f7d5d', [s * .14, 1.12, .47], [0, 0, s * -.35]); a(P.cone(.025, .12, 4), '#fff', [s * .07, .76, .47], [PI, 0, 0], E1, .5); }); a(P.box(.2, .035, .03), '#7a2d5a', [0, .81, .47]); });
more('bat', a => { both(s => { for (let i = 0; i < 3; i++) a(P.box(.035, .06, .62 - i * .1), '#a67cf0', [s * (.4 + i * .22), 1.14, -.05 - i * .04], [0, s * (.15 + i * .2), 0], E1, .2, 1); a(P.cone(.05, .2, 4), '#e2c8ff', [s * .13, 1.36, .15], E0, E1, .3); a(P.cone(.03, .16, 4), BONE, [s * .1, .84, 0], [PI, 0, 0]); a(P.cone(.02, .1, 4), '#fff', [s * .05, 1, .28], [PI, 0, 0], E1, .6); }); round(6, t => a(P.cone(.07, .2, 4), '#9466e8', [Math.sin(t) * .18, 1.26, Math.cos(t) * .16 - .05], [Math.cos(t) * .5, 0, -Math.sin(t) * .5])); a(P.box(.1, .06, .08), '#c9a4ff', [0, 1.06, .3]); });
more('owl', a => { for (let r = 0; r < 3; r++) for (let i = -2; i < 3; i++) a(P.cone(.08, .2, 4), r % 2 ? '#b39a62' : '#f3e7c6', [i * .13, .84 + r * .14, .36 - Math.abs(i) * .05 + r * .02], [PI - .3, 0, 0]); for (let i = -2; i < 3; i++) a(P.box(.13, .04, .5), i % 2 ? '#9c8350' : '#6d5a35', [i * .11, .85, -.52], [.25, i * -.22, 0]); both(s => { a(P.box(.26, .06, .08), '#6d5a35', [s * .19, 1.45, .4], [0, 0, s * .4]); for (let i = -1; i < 2; i++) a(P.cone(.03, .16, 4), '#ffb114', [s * .16 + i * .05, .6, .1], [2.6, 0, 0], E1, .4); for (let i = 0; i < 3; i++) a(P.box(.16, .04, .4), i % 2 ? '#d8c79a' : '#6d5a35', [s * (.42 + i * .2), 1.14, -.12], [0, s * .15, 0], E1, 0, 1); a(P.tor(.2, .03), '#6d5a35', [s * .19, 1.26, .41], E0); }); });
more('skull', a => { both(s => { a(P.tor(.15, .055), '#12b896', [s * .6, .82, .05], [0, PI / 2, 0], E1, .5); a(P.box(.3, .07, .1), '#d9c8a2', [s * .2, 1.13, .47], [0, 0, s * -.25]); a(P.box(.05, .28, .04), '#12b896', [s * .36, .74, .38], [0, 0, s * .3], E1, .5); a(P.sph(.13, 0), '#d9c8a2', [s * .34, .72, .32]); }); a(P.cone(.07, .16, 3), INK, [0, .78, .53]); for (let i = -2; i <= 2; i++) a(P.box(.07, .12, .06), '#efe2c4', [i * .1, .42, .43]); a(P.tor(.5, .05), '#8fb02a', [0, 1.2, -.02], [PI / 2, 0, 0], E1, .15); round(7, (t, i) => a(P.sph(.05, 0), i % 2 ? '#ffb114' : '#12b896', [Math.sin(t) * .53, 1.22, Math.cos(t) * .53 - .02], E0, E1, .8)); for (let i = 0; i < 7; i++) { const t = -1.2 + i * .4; a(P.sph(.06, 0), '#fff', [Math.sin(t) * .86, 1.4 + Math.cos(t) * .5, -.24], E0, [1, 1.5, .4], .6, 4); } a(P.box(.03, .3, .03), '#8f7f5c', [.12, 1.35, .38], [-.5, 0, .4]); });
more('knife', a => { a(P.tor(.36, .035), '#8a7bff', [0, .7, 0], [PI / 2, 0, 0], E1, 1.2); a(P.oct(.17), '#c9f52a', [0, .94, 0], E0, E1, .9); for (let i = 0; i < 4; i++) { const t = i * PI / 2 + PI / 4; a(P.cone(.09, .4, 3), '#6d62a0', [Math.sin(t) * .38, .7, Math.cos(t) * .38], [PI / 2, 0, -t], [1, 1, .4], .15); const q = i * PI / 2; a(P.box(.02, .1, .34), '#b9aef0', [Math.sin(q) * .5, .73, Math.cos(q) * .5], [0, q, 0], E1, .5); } });
more('jackal', a => { for (let i = 0; i < 5; i++) a(P.cone(.05, .2, 4), '#4d5bb8', [0, .95 - i * .02, .1 - i * .16], [-.5, 0, 0]); both(s => { for (let i = 0; i < 3; i++) a(P.box(.03, .4, .07), '#ffc21a', [s * .215, .64, .15 - i * .24], E0, E1, .45); a(P.cone(.04, .3, 4), '#fff', [s * .13, 1.36, .37], E0, E1, .3); a(P.cone(.02, .1, 4), '#fff', [s * .06, .81, .88], [PI, 0, 0], E1, .6); a(P.box(.14, .025, .02), '#ffc21a', [s * .14, 1.1, .63], [0, 0, s * .3], E1, .8); for (const z of [.25, -.45]) a(P.box(.13, .07, .18), '#ffc21a', [s * .16, .04, z + .03], E0, E1, .25, 2); }); a(P.box(.09, .07, .06), INK, [0, .97, .95]); a(P.sph(.08, 0), '#2cbcc8', [0, .72, .43], E0, E1, .9); a(P.cone(.07, .22, 4), '#ffc21a', [0, .72, -1.08], [-1.6, 0, 0], E1, .5, 4); round(8, t => a(P.box(.06, .1, .03), '#f048c8', [Math.sin(t) * .26, .8, .27 + Math.cos(t) * .2], [0, t, 0], E1, .5)); });
more('eye', a => { for (let i = -3; i <= 3; i++) a(P.cone(.035, .3, 4), '#0b2a86', [i * .17, 1.56 - Math.abs(i) * .05, .3], [.7, 0, i * -.2]); round(12, t => a(P.box(.03, .16, .03), '#7fb4ff', [Math.sin(t) * .17, 1.1 + Math.cos(t) * .17, .45], [0, 0, -t], E1, 1)); a(P.tor(.82, .03), '#ffc21a', [0, 1.1, -.1], [.5, 0, 0], E1, .9); round(5, t => a(P.oct(.07), '#f048c8', [Math.sin(t) * .82, 1.1 + Math.cos(t) * .72, -.1 + Math.cos(t) * .39], E0, E1, 1)); for (let i = 0; i < 3; i++) a(P.sph(.05 - i * .01, 0), '#2cbcc8', [-.35, .3 - i * .12, .1], E0, E1, 1, 4); a(P.box(1.1, .07, .2), '#c98f00', [0, .72, .16], [-.2, 0, 0], E1, .2); });
more('scarab', a => { both(s => { for (let i = 0; i < 4; i++) a(P.sph(.055, 0), '#ffc21a', [s * .27, .82 - i * .04, .25 - i * .22], E0, E1, .7); a(P.tor(.28, .025, PI), '#2cd6e0', [s * .25, .78, -.15], [PI / 2, 0, s * .4], E1, .6); a(P.box(.05, .05, .4), '#0c5561', [s * .16, .62, 1.05], [-.4, s * .5, 0]); a(P.sph(.05, 0), '#ffc21a', [s * .27, .72, 1.24], E0, E1, .8); a(P.box(.06, .16, .3), '#13a3b5', [s * .56, .45, -.1]); for (const z of [.35, 0, -.35]) a(P.cone(.05, .22, 4), '#ffc21a', [s * .97, .12, z], [0, 0, s * 2.6], E1, .3, 2); }); a(P.cyl(.17, .17, .06, 12), '#ff9d2e', [0, .8, .72], [1, 0, 0], E1, 1.2); a(P.box(.4, .08, .1), '#0a7d8c', [0, .68, .5]); });
more('mummy', a => { round(7, (t, i) => a(P.box(.1, .4 + i % 3 * .15, .03), i % 2 ? '#cbb887' : '#f3e7c6', [Math.sin(t) * .38, .3, Math.cos(t) * .38], [0, t, .1], E1, 0, 4)); both(s => { a(P.box(.05, .03, .5), '#a98d58', [s * .42, 1.05, .3]); for (let i = 0; i < 3; i++) a(P.tor(.12, .02), '#a98d58', [s * .42, .95, .1 + i * .2]); for (let i = -1; i < 2; i++) a(P.box(.04, .05, .16), '#cbb887', [s * .42 + i * .06, .93, .74], E0); a(P.box(.05, .5, .03), '#f3e7c6', [s * .42, .66, .6], E0, E1, 0, 4); }); for (let i = 0; i < 4; i++) a(P.box(.52, .035, .08), i % 2 ? '#a98d58' : '#cbb887', [0, 1.2 + i * .1, .24 - Math.abs(i - 1.5) * .03], [0, 0, (i % 2 ? 1 : -1) * .2]); a(P.cyl(.13, .13, .05, 10), '#ffc21a', [0, .85, .36], [PI / 2, 0, 0], E1, .8); a(P.sph(.06, 0), '#2cbcc8', [0, .85, .4], E0, E1, 1.2); });
more('asterion', a => { round(11, (t, i) => a(P.box(.26, .8, .05), i % 2 ? '#ffab14' : '#3d1433', [Math.sin(t) * .6, .62, Math.cos(t) * .45], [0, t, .08], E1, i % 2 ? .15 : 0, 4)); a(P.box(1.2, .16, .9), '#ffd98a', [0, 1.05, 0], E0, E1, .4); a(P.oct(.2), '#2cbcc8', [0, 1.05, .48], E0, E1, 1); both(s => { for (let i = 0; i < 3; i++) a(P.cone(.1, .4, 5), BONE, [s * (.62 + i * .2), 2.3 - i * .1, -.05], [0, 0, s * -(.2 + i * .35)], E1, .2); a(P.box(.55, .24, .7), '#c98d4e', [s * .95, 2.12, 0], [0, 0, s * -.3], E1, .1); if (s < 0) a(P.cyl(.25, .27, .3, 7), '#ffd98a', [s * 1.12, 1.05, .32], [-.4, 0, s * .2], E1, .3); a(P.box(.42, .16, .5), '#2a0f24', [s * .35, .08, .06]); a(P.box(.05, .5, .04), '#e58ab0', [s * .3, 1.75, .52], [0, 0, s * .5], E1, .25); a(P.cone(.14, .4, 4), '#7b2a52', [s * .5, 2.55, .1], [0, 0, s * -1.7]); a(P.tor(.2, .04), '#ffab14', [s * .72, 2.76, .31], [0, PI / 2, .4], E1, .8); }); for (let i = 0; i < 7; i++) a(P.cone(.16, .55, 4), i % 2 ? '#4a1838' : '#6b2449', [(i - 3) * .16, 2.75 - Math.abs(i - 3) * .06, -.1], [-.9, 0, (i - 3) * -.12], E1, 0, 4); a(P.box(.7, .06, .1), '#5b1f45', [0, 2.7, .66]); });
more('camazotz', a => { for (let i = 0; i < 4; i++) a(P.box(.9 - i * .14, .05, .06), '#7b4bd1', [0, 2.05 - i * .24, .7 - i * .03], E0, E1, .3); both(s => { for (let i = 0; i < 4; i++) a(P.box(.07, .11, 1.3 - i * .16), '#17896f', [s * (1 + i * .62), 2.05, -.2 - i * .06], [0, s * (.05 + i * .16), 0], E1, .15, 1); for (let i = 0; i < 4; i++) a(P.cone(.12, .45, 4), '#2a1260', [s * (.9 + i * .65), 2, -.95 - i * .05], [-1.6, 0, 0], E1, 0, 1); a(P.cone(.14, .7, 4), '#c9a4ff', [s * .42, 3.18, .13], [0, 0, s * -.35], E1, .3); a(P.box(.34, .08, .12), '#2a1260', [s * .22, 2.8, .64], [0, 0, s * .45]); a(P.cyl(.09, .13, .5, 5), '#3c1b86', [s * .3, .75, 0]); for (let i = -1; i < 2; i++) a(P.cone(.05, .3, 4), BONE, [s * .3 + i * .1, .42, .12], [2.4, 0, 0], E1, .4); a(P.tor(.14, .04), '#c9f52a', [s * .62, 2.75, .1], [0, PI / 2, 0], E1, .9); }); round(10, t => a(P.cone(.14, .4, 4), '#6a3cc4', [Math.sin(t) * .55, 2.25, Math.cos(t) * .5], [Math.cos(t) * 1.8, 0, -Math.sin(t) * 1.8], E1, 0, 4)); for (let i = -1; i < 2; i++) a(P.box(.22, .8, .05), i ? '#12e0b0' : '#c9f52a', [i * .24, .9, .5], E0, E1, .3, 4); });
more('apep', a => { for (let i = 0; i < 5; i++) both(s => a(P.cone(.13, .42, 4), '#2cbcc8', [s * .58, 1.28 - i * .02, .5 - i * .3], [-.7, 0, s * -.7], E1, .4)); for (let i = 0; i < 4; i++) a(P.box(.5 - i * .06, .06, .16), i % 2 ? '#ffc21a' : '#f048c8', [0, 1.42 - i * .1, .45 + i * .28], [.25, 0, 0], E1, .5); both(s => { a(P.sph(.08, 0), INK, [s * .22, 1, 1.46]); a(P.box(.05, .05, .5), '#ff9ae4', [s * .07, .55, 1.65], [0, s * .2, 0], E1, .6, 4); a(P.box(.34, .1, .5), '#0b2a86', [s * .5, 1.38, .66], [0, 0, s * -.35]); for (let i = 0; i < 3; i++) a(P.cone(.05, .24, 4), '#fff', [s * .44, .56, .8 + i * .2], [PI, 0, 0], E1, .6); }); round(9, t => a(P.cone(.05, .34, 4), '#ffe08a', [Math.sin(t) * .38, 1.7 + Math.cos(t) * .38, -.14], [0, 0, -t], E1, 1.2)); });
more('apepseg', a => { for (let i = -2; i <= 2; i++) for (const z of [-.25, .12]) a(P.cone(.15, .3, 4), (i + 2) % 2 ? '#1b5cf0' : '#2cbcc8', [Math.sin(i * .5) * .74, .75 + Math.cos(i * .5) * .74, z], [-1.1, 0, i * -.5], E1, .2); both(s => { a(P.sph(.08, 0), '#ffe08a', [s * .72, .95, .3], E0, E1, 1); a(P.cone(.1, .42, 4), '#f048c8', [s * .86, .7, 0], [0, 0, s * -1.7], E1, .4); }); });
more('lethe', a => { a(P.cone(.8, 2.1, 9), '#3f8fa8', [0, 1, 0]); a(P.cone(.95, .9, 9), '#2b6680', [0, .42, 0]); round(12, (t, i) => a(P.box(.2, 1.5 + i % 3 * .25, .05), i % 2 ? '#8fdcea' : '#4fa6bf', [Math.sin(t) * .62, .72, Math.cos(t) * .62], [Math.cos(t) * -.2, t, Math.sin(t) * .2], E1, i % 2 ? .25 : .05, 4)); a(P.cyl(.3, .42, .7, 8), '#57aec6', [0, 1.95, 0]);
  a(P.sph(.36), '#e6f8fb', [0, 2.62, .02], E0, [.9, 1.15, .9]); a(P.box(.44, .62, .1), '#ffffff', [0, 2.6, .3], [-.12, 0, 0], E1, .25); both(s => { a(P.box(.13, .03, .04), RED, [s * .11, 2.66, .37], [0, 0, s * -.22], E1, 2.6); a(P.box(.03, .22, .03), '#7fd4e6', [s * .11, 2.5, .37], E0, E1, .7); a(P.box(.16, .16, .85), '#8fdcea', [s * .42, 1.95, .4], [.1, s * -.35, 0]); a(P.box(.34, .7, .06), '#4fa6bf', [s * .46, 1.6, .3], [0, 0, s * .15], E1, .05, 4); });
  a(P.cyl(.34, .16, .2, 12), '#ffd98a', [0, 1.92, .92], E0, E1, .35); a(P.cyl(.29, .29, .04, 12), '#bff6ff', [0, 2.02, .92], E0, E1, 1.4); round(11, (t, i) => a(P.box(.13, 1.5 + i % 3 * .3, .05), i % 2 ? '#d8f6fb' : '#8fdcea', [Math.sin(t) * .36, 2.15, Math.cos(t) * .3 - .14], [Math.cos(t) * -.35, t, Math.sin(t) * .35], E1, .2, 4)); });
// third pass: faces, hands and armour. Dark sockets sit behind the red eyes, so the eyes stand out at any size
const DK = '#0d0a14', socket = (a, x, y, z, w = .2, h = .15, tilt = 0) => both(s => a(P.box(w, h, .05), DK, [s * x, y, z], [0, 0, s * tilt]));
more('shade', a => { socket(a, .11, 1.15, .335, .17, .17, .7); a(P.box(.07, .17, .07), '#fff4da', [0, 1.06, .385], [-.62, 0, 0]); both(s => { a(P.box(.17, .045, .07), '#fff4da', [s * .115, 1.27, .29], [-.5, 0, s * -.32]); a(P.box(.1, .08, .06), '#e2d2ae', [s * .14, 1.0, .39], [-.5, 0, s * .4]); a(P.sph(.09), '#7f74e6', [s * .4, .77, .43]); a(P.box(.1, .5, .12), '#5a4ec4', [s * .27, 1.02, .2], [-.2, 0, s * .12]); }); a(P.box(.13, .05, .05), DK, [0, .9, .455], [-.5, 0, 0]); a(P.box(.02, .24, .02), '#6b5a44', [.08, 1.24, .315], [-.5, 0, .5]); round(9, t => a(P.box(.09, .11, .06), '#8379ea', [Math.sin(t) * .33, .8, Math.cos(t) * .3 + .02], [.3, t, 0])); });
more('calf', a => { socket(a, .14, .93, .862, .17, .15, 0); both(s => { a(P.box(.2, .07, .12), '#f0b066', [s * .15, 1.03, .85], [.2, 0, s * -.25]); a(P.box(.07, .06, .05), DK, [s * .09, .755, .915]); a(P.cyl(.17, .2, .34, 8), '#b06c30', [s * .3, .46, .25]); a(P.cyl(.2, .22, .36, 8), '#b06c30', [s * .29, .48, -.5]); a(P.box(.03, .56, .03), '#6d3f1b', [s * .41, .74, .3]); a(P.box(.03, .56, .03), '#6d3f1b', [s * .41, .74, -.5]); }); a(P.tor(.13, .032), '#ffd98a', [0, .66, 1.0], [.25, 0, 0], E1, 1); a(P.box(.38, .24, .2), '#e6a65c', [0, .75, .86]); a(P.box(.3, .05, .12), DK, [0, .65, .92]); a(P.box(.3, .1, .16), '#b06c30', [0, .59, .86]); a(P.box(.2, .3, .06), '#ffd98a', [0, 1.06, .86], [-.15, 0, 0], E1, .15); a(P.box(.86, .07, .09), '#8f5526', [0, 1.07, -.1]); });
more('gorgon', a => { socket(a, .13, 1, .455, .19, .17); a(P.box(.07, .16, .08), '#fff4da', [0, .93, .49]); a(P.box(.1, .05, .1), '#e2d2ae', [0, .865, .5]); both(s => { a(P.box(.1, .07, .06), '#e2d2ae', [s * .17, .86, .47], [0, 0, s * .5]); a(P.box(.12, .42, .09), '#3f9a72', [s * .29, .92, .38], [0, 0, s * -.08]); a(P.box(.05, .15, .05), '#a5f0c9', [s * .27, .62, .34], E0, E1, .3); }); a(P.box(.26, .1, .06), DK, [0, .775, .455]); a(P.box(.3, .045, .08), '#c04a86', [0, .725, .47]); a(P.box(.44, .1, .1), '#2f7d5d', [0, 1.2, .4]); a(P.oct(.07), '#ffc21a', [0, 1.22, .47], E0, E1, .8); for (let i = 0; i < 4; i++) a(P.tor(.3 - i * .02, .045), i % 2 ? '#79d9ac' : '#2f7d5d', [0, .22 + i * .1, -.03], [PI / 2, 0, 0]); });
more('bat', a => { a(P.sph(.24), '#8d5ee6', [0, 1.12, .06], E0, [1.05, 1, 1]); socket(a, .11, 1.18, .285, .15, .14, .3); both(s => { a(P.box(.09, .09, .06), RED, [s * .11, 1.18, .315], [0, 0, s * .3], E1, 2.4); a(P.box(.17, .05, .09), '#d9bcff', [s * .12, 1.275, .29], [0, 0, s * .5]); a(P.box(.1, .12, .1), '#c9a4ff', [s * .15, 1.05, .26], [0, s * .4, s * .3]);
  a(P.cone(.13, .46, 4), '#a67cf0', [s * .17, 1.46, .06], [0, 0, s * -.3]); a(P.cone(.075, .34, 4), '#ff9ae4', [s * .17, 1.43, .125], [0, 0, s * -.3], E1, .25); a(P.cone(.032, .19, 4), '#fff', [s * .065, .93, .36], [PI, 0, 0], E1, .7);
  for (let i = 0; i < 4; i++) { a(P.box(.05, .07, .66 - i * .09), '#c9a4ff', [s * (.3 + i * .19), 1.16, -.04 - i * .03], [0, s * (.1 + i * .2), 0], E1, .15, 1); a(P.cone(.11, .26, 3), i % 2 ? '#7a45d8' : '#5a2fb0', [s * (.24 + i * .19), 1.12, -.38 + i * .02], [-1.5, 0, 0], E1, 0, 1); } for (let i = 0; i < 3; i++) a(P.box(.13, .03, .34), '#8a55e8', [s * (.39 + i * .19), 1.155, -.04], [0, s * (.2 + i * .2), 0], E1, .05, 1); a(P.cone(.03, .2, 4), BONE, [s * .44, 1.17, .4], [1.4, 0, 0], E1, .4, 1); a(P.cone(.035, .15, 4), '#ffd98a', [s * .1, .84, .05], [2.8, 0, 0], E1, .2); });
  a(P.box(.2, .11, .14), '#d9bcff', [0, 1.09, .32]); a(P.cone(.055, .17, 3), '#ff9ae4', [0, 1.17, .385], [.15, 0, 0], E1, .3); a(P.box(.17, .11, .08), DK, [0, .985, .33]); a(P.box(.14, .05, .12), '#a67cf0', [0, .91, .31]); for (let r = 0; r < 2; r++) for (let i = -1; i < 2; i++) a(P.cone(.06, .18, 4), r ? '#d9bcff' : '#b48cf5', [i * .09, .85 + r * .08, .17 + r * .04], [PI - .3, 0, 0]); });
more('owl', a => { both(s => { a(P.tor(.235, .045), '#efe2c4', [s * .19, 1.26, .37]); round(8, t => a(P.box(.04, .11, .03), '#b39a62', [s * .19 + Math.sin(t) * .29, 1.26 + Math.cos(t) * .29, .33], [0, 0, -t])); a(P.box(.3, .08, .12), '#4d3e24', [s * .2, 1.49, .4], [0, 0, s * .45]); a(P.cone(.05, .2, 4), '#efe2c4', [s * .26, 1.66, .15], [0, 0, s * -.4]); a(P.cyl(.05, .06, .16, 5), '#ffb114', [s * .16, .66, .08]); }); a(P.cone(.1, .26, 4), '#ffc21a', [0, 1.1, .5], [2.2, 0, 0], E1, .2); a(P.box(.05, .02, .03), DK, [0, 1.16, .52]); a(P.box(.1, .3, .06), '#6d5a35', [0, 1.47, .34], [-.3, 0, 0]); });
more('skull', a => { both(s => { a(P.tor(.17, .045), '#fff4da', [s * .2, .95, .49]); a(P.box(.2, .09, .14), '#fff4da', [s * .33, .76, .42], [0, s * .5, s * .35]); a(P.box(.1, .26, .2), '#c9b78e', [s * .27, .5, .22]); a(P.box(.03, .2, .03), '#6b5a44', [s * .32, 1.32, .36], [-.6, 0, s * .3]); }); a(P.box(.5, .035, .05), DK, [0, .5, .455]); for (let i = -2; i <= 1; i++) a(P.box(.018, .26, .02), DK, [i * .1 + .05, .5, .488]); a(P.box(.32, .1, .1), '#c9b78e', [0, .32, .38]); a(P.oct(.1), '#ff8a3a', [0, 1.27, .52], E0, E1, .7); a(P.box(.04, .12, .05), '#fff4da', [0, .9, .57], [.3, 0, 0]); });
more('knife', a => { for (let i = 0; i < 4; i++) { const t = i * PI / 2; a(P.box(.18, .1, .1), '#ffc21a', [Math.sin(t) * .3, .7, Math.cos(t) * .3], [0, t, 0], E1, .2); a(P.cone(.05, .6, 3), '#e6f4ff', [Math.sin(t) * .56, .77, Math.cos(t) * .56], [PI / 2, 0, -t], [1, 1, .4], .25); } a(P.cyl(.2, .24, .16, 8), '#3a3060', [0, .82, 0]); round(8, t => a(P.sph(.03, 0), '#ffd98a', [Math.sin(t) * .22, .9, Math.cos(t) * .22], E0, E1, .5)); a(P.sph(.09), RED, [0, .72, .24], E0, E1, 1.8); });
more('jackal', a => { socket(a, .1, 1.06, .612, .13, .12); a(P.box(.2, .1, .34), '#4d5bb8', [0, 1.0, .72], [.12, 0, 0]); a(P.box(.17, .035, .3), DK, [0, .865, .8]); a(P.box(.15, .06, .32), '#2a3060', [0, .82, .74]); both(s => { a(P.box(.13, .05, .1), '#7c8cf0', [s * .1, 1.14, .6], [0, 0, s * -.35]); a(P.box(.1, .22, .2), '#4d5bb8', [s * .17, .96, .42]); a(P.box(.14, .34, .3), '#4552a8', [s * .19, .56, .25]); a(P.box(.15, .36, .36), '#4552a8', [s * .19, .56, -.45]); a(P.sph(.02, 0), '#8fa0ff', [s * .04, .98, .98], E0, E1, .6); a(P.cone(.05, .36, 4), '#1a1f45', [s * .13, 1.34, .4]); }); a(P.box(.3, .3, .24), '#4552a8', [0, .84, .2], [.6, 0, 0]); a(P.box(.36, .1, .1), '#ffc21a', [0, 1.19, .42], E0, E1, .3); });
more('eye', a => { both(s => { a(P.box(.62, .07, .16), '#ffc21a', [s * .3, 1.44, .22], [.3, 0, s * -.38], E1, .4); a(P.box(.6, .05, .12), '#ffc21a', [s * .3, .78, .22], [-.3, 0, s * .36], E1, .35); a(P.cone(.06, .3, 4), '#ffc21a', [s * .72, 1.1, .06], [0, 0, s * -1.57], E1, .5); }); a(P.tor(.25, .035), '#06205e', [0, 1.1, .43]); a(P.sph(.035, 0), '#fff', [.08, 1.18, .49], E0, E1, 1.6); for (const q of [-1, 1]) for (let i = 0; i < 3; i++) a(P.box(.16, .012, .012), '#ff9a8a', [q * (.36 + i * .03), 1.05 + i * .07, .29 - i * .02], [0, q * .6, q * (i - 1) * .4], E1, .3); a(P.box(1.45, .06, .1), '#ffe6a8', [0, 1.63, .2], [.2, 0, 0], E1, .3); });
more('scarab', a => { socket(a, .15, .68, .835, .15, .14); a(P.box(.5, .22, .3), '#17b3c6', [0, .58, .5]); a(P.box(.4, .14, .2), '#17b3c6', [0, .52, .88]); a(P.cone(.09, .44, 4), '#ffc21a', [0, .8, 1.0], [.8, 0, 0], E1, .5); 
  both(s => { a(P.box(.08, .08, .06), RED, [s * .15, .68, .87], E0, E1, 2.4); for (const x of [.17, .34]) for (let j = -2; j < 3; j++) { const z = -.14 + j * .15, y = .377 * Math.sqrt(Math.max(.02, 1 - (x / .58) ** 2 - ((z + .05) / .667) ** 2)); a(P.box(.055, .05, .16), x < .2 ? '#ffd98a' : '#2cd6e0', [s * x, .5 + y, z], [j * .22, 0, s * -x * 1.3], E1, .3); } a(P.tor(.56, .04, PI), '#ffc21a', [0, .55, -.05], [PI / 2, 0, s > 0 ? -PI / 2 : PI / 2], [1, 1.12, 1], .3); a(P.box(.16, .07, .13), '#5fe6ee', [s * .16, .785, .82], [0, 0, s * -.35], E1, .1); for (const z of [.35, 0, -.35]) { a(P.sph(.08), '#17b3c6', [s * .52, .38, z], E0, E1, 0, 2); a(P.sph(.065), '#ffc21a', [s * .9, .18, z], E0, E1, .2, 2); } }); });
more('mummy', a => { socket(a, .11, 1.4, .285, .15, .13); a(P.box(.07, .12, .08), '#f3e7c6', [0, 1.33, .33]); a(P.box(.2, .07, .06), DK, [0, 1.19, .3]); for (let i = -1; i < 2; i++) a(P.box(.035, .05, .03), '#fff4da', [i * .06, 1.205, .335]); a(P.box(.26, .08, .14), '#cbb887', [0, 1.12, .27]); both(s => { a(P.box(.17, .06, .1), '#f3e7c6', [s * .12, 1.49, .28], [0, 0, s * -.3]); a(P.box(.3, .22, .3), '#d6c598', [s * .38, 1.05, 0], [0, 0, s * -.35]); a(P.sph(.12), '#cbb887', [s * .42, .95, .66]); a(P.box(.05, .12, .06), '#cbb887', [s * .33, .93, .72]); a(P.box(.05, .5, .05), '#ffc21a', [s * .13, .62, .37], [0, 0, s * .06], E1, .15); }); for (let i = 0; i < 6; i++) a(P.box(.62 - i * .02, .05, .1), i % 2 ? '#b89c66' : '#f3e7c6', [0, .2 + i * .15, .33 - i * .005], [0, 0, (i % 2 ? 1 : -1) * .14]); });
more('asterion', a => { socket(a, .2, 2.55, .83, .24, .19); a(P.box(.46, .1, .16), '#c98d4e', [0, 2.43, .93]); a(P.box(.4, .06, .1), DK, [0, 2.13, .92]); a(P.box(.42, .12, .3), '#a13e6c', [0, 2.06, .78]);
  both(s => { a(P.box(.32, .1, .16), '#c45584', [s * .21, 2.71, .78], [0, 0, s * -.35]); a(P.box(.1, .08, .06), DK, [s * .13, 2.33, .965]); a(P.box(.2, .3, .24), '#c45584', [s * .35, 2.38, .55]); a(P.box(.66, .44, .2), '#93355f', [s * .37, 1.86, .47], [0, 0, s * -.08]); for (let i = 0; i < 2; i++) a(P.box(.32, .2, .12), '#8a3560', [s * .2, 1.52 - i * .24, .5]); a(P.sph(.3), '#a13e6c', [s * 1.03, 1.95, .05]); if (s < 0) a(P.sph(.24), '#8a3560', [s * 1.1, 1.3, .28]); if (s < 0) a(P.box(.3, .24, .3), '#c98d62', [s * 1.18, .9, .52]); if (s < 0) for (let i = 0; i < 4; i++) a(P.box(.065, .2, .12), '#e0a577', [s * 1.18 - .11 + i * .073, .82, .68], [.4, 0, 0]); a(P.box(.44, .3, .5), '#4a1838', [s * .35, .5, .02]); a(P.box(.17, .1, .2), '#8f7f5c', [s * .25, .05, .34]); a(P.box(.17, .1, .2), '#8f7f5c', [s * .45, .05, .34]); a(P.cyl(.19, .19, .1, 7), '#ffd98a', [s * .35, .24, .03], E0, E1, .2); a(P.tor(.13, .035), '#8f7f5c', [s * .5, 2.7, .3], [0, PI / 2, 0]); });
  a(P.box(.9, .06, .06), '#ffd98a', [0, 2.13, .5], [0, 0, .5], E1, .25); a(P.box(.9, .06, .06), '#ffd98a', [0, 2.13, .5], [0, 0, -.5], E1, .25); });
more('camazotz', a => {
  a(P.box(.8, .62, .3), '#8a55e8', [0, 2.62, .46]); socket(a, .22, 2.7, .625, .32, .22, .3); a(P.box(.5, .24, .34), '#a67cf0', [0, 2.44, .6]); a(P.box(.48, .24, .12), DK, [0, 2.27, .72]); a(P.box(.44, .1, .34), '#8a55e8', [0, 2.11, .62], [.12, 0, 0]); a(P.box(.3, .05, .16), '#ff5aa8', [0, 2.18, .74], E0, E1, .25);
  a(P.cone(.2, .55, 4), '#e4ff7a', [0, 2.74, .74], [-.12, 0, 0], [1, 1, .5], .9); for (let i = -2; i < 3; i++) a(P.cone(.03, .11, 4), '#fff', [i * .075, 2.19, .8], E0, E1, .6);
  both(s => { a(P.box(.2, .11, .08), RED, [s * .22, 2.7, .67], [0, 0, s * .3], E1, 3); a(P.box(.38, .12, .2), '#c9a4ff', [s * .25, 2.86, .62], [0, 0, s * .5]); a(P.box(.18, .26, .24), '#a67cf0', [s * .37, 2.45, .5], [0, s * .4, s * -.25]); a(P.cone(.065, .42, 5), '#fff', [s * .17, 2.17, .8], [PI, 0, 0], E1, .9);
    a(P.cone(.27, 1.05, 4), '#8a55e8', [s * .44, 3.22, .06], [0, 0, s * -.35]); a(P.cone(.16, .8, 4), '#ff7ac8', [s * .44, 3.16, .2], [0, 0, s * -.35], E1, .25); a(P.box(.44, .4, .24), '#6a3cc4', [s * .26, 1.98, .56], [0, 0, s * -.12]); for (let i = 0; i < 2; i++) a(P.box(.3, .17, .14), '#5a2fb0', [s * .17, 1.62 - i * .22, .64]); a(P.sph(.3), '#8a55e8', [s * .72, 2.12, .1]); a(P.cyl(.13, .17, .44, 6), '#6a3cc4', [s * .3, .95, .05]);
    for (let i = 0; i < 4; i++) { a(P.box(.12, .15, 1.36 - i * .16), '#c9a4ff', [s * (1 + i * .62), 2.08, -.2 - i * .06], [0, s * (.05 + i * .16), 0], E1, .1, 1); a(P.sph(.12), '#12e0b0', [s * (1 + i * .62), 2.12, .44 - i * .02], E0, E1, .6, 1); } for (let i = 0; i < 4; i++) a(P.box(.46, .13, 1 - i * .12), i % 2 ? '#7a30e0' : '#d11fae', [s * (.72 + i * .62), 2.05, -.24 - i * .06], [0, s * (.02 + i * .16), 0], E1, .12, 1); for (let i = 0; i < 4; i++) a(P.cone(.2, .5, 3), i % 2 ? '#7a30e0' : '#d11fae', [s * (.74 + i * .62), 2.02, -.92 - i * .05], [-1.55, 0, 0], E1, .08, 1); a(P.cone(.08, .5, 4), BONE, [s * 1.0, 2.16, .78], [1.4, 0, 0], E1, .4, 1); });
  for (let i = 0; i < 5; i++) both(s => a(P.box(.035, .05, .04), DK, [(i - 2) * .28 + s * .045, 1.77 + Math.abs(i - 2) * .1, .845])); });
more('apep', a => { both(s => { a(P.box(.36, .32, .06), DK, [s * .5, 1.2, .765]); a(P.box(.14, .3, .4), DK, [s * .66, 1.19, .66]); a(P.box(.4, .14, .6), '#2cbcc8', [s * .5, 1.42, .6], [.1, 0, s * -.35], E1, .1); a(P.box(.2, .24, .9), '#164ad0', [s * .5, .72, .95], [0, s * -.08, 0]); a(P.box(.3, .5, .6), '#0b2f8c', [s * .6, .85, .1]); a(P.sph(.06, 0), '#ffe08a', [s * .5, .98, 1.32], E0, E1, .5); a(P.box(.07, .5, .8), '#ff8ade', [s * 1.25, 1.08, -.4], [0, s * .35, s * .2], E1, .4); }); a(P.box(.86, .08, .84), DK, [0, .56, 1.0]); a(P.box(.8, .14, .8), '#0f3fae', [0, .46, .95], [.1, 0, 0]); a(P.box(.3, .12, .8), '#2f74ff', [0, 1.08, 1.02], [.06, 0, 0]); for (let i = -2; i < 3; i++) a(P.cone(.035, .13, 4), '#fff', [i * .16, .57, 1.38], E0, E1, .6); a(P.tor(.36, .05), '#ffc21a', [0, 1.7, -.1], E0, E1, .9); });
more('apepseg', a => { for (let i = -3; i < 4; i++) a(P.box(.26, .1, .34), i % 2 ? '#164ad0' : '#0b2f8c', [Math.sin(i * .62) * .77, .75 + Math.cos(i * .62) * .77, -.22], [-.12, 0, i * -.62]); a(P.box(.9, .1, .8), '#ffd98a', [0, .08, 0], E0, E1, .05); });
more('hero', a => { both(s => { a(P.box(.11, .045, .06), '#4a2412', [s * .1, 1.29, .29], [0, 0, s * -.15]); a(P.sph(.045), '#e8b48c', [s * .25, 1.19, .07]); a(P.box(.16, .06, .08), '#6b3a22', [s * .08, 1.175, .31], [.15, 0, s * -.25]); a(P.box(.035, .3, .05), '#8a5836', [s * .17, .84, .26], [.1, 0, 0]); }); a(P.sph(.05), '#d99c70', [0, 1.2, .32]); for (let i = -1; i < 2; i++) a(P.box(.06, .12, .06), '#5a2d1a', [i * .09, 1.01, .27], [.2, 0, 0]); round(8, t => a(P.sph(.018, 0), '#ffe6a8', [Math.sin(t) * .355, 1.36, .02 + Math.cos(t) * .355], E0, E1, .3)); a(P.tor(.11, .025), '#8f7f5c', [0, 1.4, .41]); a(P.cyl(.405, .425, .035, 8), '#57c4cc', [0, .43, 0]); });
more('free', a => { for (const k of [1, -1]) { a(P.cyl(.1, .11, .08, 7), '#4a2a1c', [k * .33, .76, .27], [1.1, 0, 0]); a(P.box(.05, .06, .1), '#8a5836', [k * .25, .75, .37]); } });
more('leg', a => { a(P.box(.12, .03, .04), '#e2d2ae', [0, -.2, .2]); a(P.box(.12, .03, .04), '#e2d2ae', [0, -.25, .215]); a(P.box(.18, .06, .1), '#6b3f26', [0, -.3, .18]); });
more('pick', a => { a(P.box(.13, .14, .14), '#8f9bb0', [0, 0, .98]); for (const k of [1, -1]) a(P.box(.2, .03, .05), '#ffffff', [k * .2, .03, 1.0], [0, 0, k * -.12], E1, .3); a(P.cyl(.052, .052, .2, 6), '#6b3f26', [0, 0, .16], [PI / 2, 0, 0]); });
more('lethe', a => { a(P.box(.05, .15, .05), '#e6f4f8', [0, 2.57, .385], [-.12, 0, 0]); a(P.box(.1, .03, .03), '#8fb9c8', [0, 2.41, .375]); both(s => { a(P.box(.15, .025, .04), '#a9d3de', [s * .11, 2.74, .345], [0, 0, s * -.24]); a(P.sph(.09), '#ffffff', [s * .24, 1.92, .86]); for (let i = 0; i < 3; i++) a(P.box(.035, .05, .13), '#ffffff', [s * (.2 + i * .045), 1.88, .95], [0, s * -.5, 0]); a(P.sph(.045, 0), '#bff6ff', [s * .11, 2.37, .39], E0, E1, 1.2); a(P.box(.07, .9, .07), '#e6fbff', [s * .3, 2.3, .28], [.05, 0, s * .1], E1, .25); a(P.sph(.2), '#6cc3d8', [s * .36, 2.08, .08]); }); a(P.tor(.34, .03), '#ffd98a', [0, 2.02, .92], [PI / 2, 0, 0], E1, .5); a(P.tor(.34, .045), '#ffd98a', [0, 2.86, .06], [1.25, 0, 0], E1, .5); a(P.oct(.07), '#bff6ff', [0, 2.93, .38], E0, E1, 1.2); round(9, (t, i) => a(P.sph(.05, 0), '#d8f6fb', [Math.sin(t) * .8, .12 + i % 3 * .05, Math.cos(t) * .8], E0, E1, .5)); });
Object.assign(MODELS, {
  wellhouse: a => { round(14, (t, i) => { for (let r = 0; r < 3; r++) a(P.box(.56, .3, .34), ['#827b6e', '#6f695f', '#918a7b'][(i + r) % 3], [Math.sin(t + r * .22) * 1.2, .15 + r * .3, Math.cos(t + r * .22) * 1.2], [0, t + r * .22, 0]); a(P.box(.6, .1, .44), '#a39b8a', [Math.sin(t) * 1.2, .95, Math.cos(t) * 1.2], [0, t, 0]); });
    a(P.cyl(1.05, 1.05, .04, 18), '#04070a', [0, .5, 0]); a(P.tor(1.05, .03), '#2b3a40', [0, .7, 0], [PI / 2, 0, 0]);
    both(s => { a(P.box(.18, 2.3, .18), '#7a5230', [s * 1.32, 1.15, 0]); a(P.box(.12, .7, .12), '#6b4628', [s * 1.1, 1.85, 0], [0, 0, s * .7]); }); a(P.cyl(.1, .1, 2.7, 8), '#8f6238', [0, 1.95, 0], [0, 0, PI / 2]); for (let i = -3; i <= 3; i++) a(P.tor(.13, .035), '#e8a05a', [i * .1, 1.95, 0], [0, PI / 2, 0]); a(P.box(.05, .4, .05), '#6b4628', [1.52, 1.8, 0]); a(P.box(.26, .06, .06), '#6b4628', [1.64, 1.62, 0]); },
  tree: a => { a(P.cyl(.3, .5, 2.2, 8), '#6e4a2c', [0, 1.1, 0]); round(5, (t, i) => a(P.cone(.16, .9, 5), '#6e4a2c', [Math.sin(t) * .5, .14, Math.cos(t) * .5], [Math.cos(t) * 1.3, 0, -Math.sin(t) * 1.3])); for (const [x, y, z, r, c] of [[0, 3.1, 0, 1.5, '#4f9a3a'], [1.1, 2.7, .5, 1.05, '#63b045'], [-1.1, 2.8, .4, 1.1, '#458a34'], [.2, 2.8, -1.1, 1.1, '#3d7d30'], [.3, 3.9, .1, 1.05, '#7cc552'], [-.5, 2.5, 1.1, .8, '#6dba4a']]) a(P.sph(r, 1), c, [x, y, z], [x, y, z], [1, .82, 1], 0, 0); },
  bush: a => { for (const [x, y, z, r, c] of [[0, .45, 0, .75, '#4c9238'], [.6, .35, .2, .5, '#5fab43'], [-.55, .38, .1, .55, '#417f31'], [.1, .8, -.1, .5, '#74bd4e']]) a(P.sph(r, 1), c, [x, y, z], [x * 3, z * 4, 0]); round(6, (t, i) => a(P.sph(.07, 0), i % 2 ? '#fff3f8' : '#ff9ab8', [Math.sin(t) * .62, .7 + i % 3 * .12, Math.cos(t) * .5], E0, E1, .3)); },
  posy: a => { for (let i = 0; i < 5; i++) { const x = Math.sin(i * 2.3) * .26, z = Math.cos(i * 2.3) * .26, h = .26 + i % 3 * .08, c = ['#ffffff', '#ffd23f', '#ff7d9c', '#8fb7ff', '#ffb35c'][i]; a(P.cyl(.012, .016, h, 4), '#4f9a3a', [x, h / 2, z]); a(P.cyl(.08, .05, .03, 6), c, [x, h, z], [.25, 0, 0], E1, .15); a(P.sph(.03, 0), '#ffc21a', [x, h + .02, z + .01], E0, E1, .3); } },
  moth: a => { both(s => { a(P.box(.2, .015, .2), '#ffffff', [s * .12, 0, .04], [0, s * .4, 0], E1, .3, 1); a(P.box(.13, .015, .13), '#ffd98a', [s * .09, 0, -.12], [0, s * -.3, 0], E1, .2, 1); }); a(P.box(.025, .03, .22), '#5a4632', [0, 0, 0]); },
});
more('pillar0', a => { round(8, t => a(P.box(.06, 1.4, .06), '#7564a6', [Math.sin(t) * .37, .87, Math.cos(t) * .37])); a(P.tor(.41, .05), '#ffab14', [0, .3, 0], [PI / 2, 0, 0], E1, .3); round(4, t => a(P.box(.5, .07, .05), '#ffab14', [Math.sin(t) * .5, 1.8, Math.cos(t) * .5], [0, t, 0], E1, .5)); a(P.box(.7, .07, .7), '#a98fd0', [0, 1.88, 0]); a(P.box(.03, .6, .03), '#2b2145', [.2, 1.2, .37], [0, 0, .3]); });
more('pillar1', a => { round(4, t => { a(P.box(.12, .12, .07), INK, [Math.sin(t) * .48 + Math.cos(t) * .09, .7, Math.cos(t) * .48 - Math.sin(t) * .09], [0, t, 0]); a(P.box(.12, .12, .07), INK, [Math.sin(t) * .48 - Math.cos(t) * .09, .7, Math.cos(t) * .48 + Math.sin(t) * .09], [0, t, 0]); a(P.box(.5, .06, .04), '#5fd0ae', [Math.sin(t) * .35, 1.1, Math.cos(t) * .35], [0, t, 0], E1, .5); }); for (let i = 0; i < 5; i++) a(P.box(.07, .5, .03), '#4f9a3a', [(i - 2) * .16, 1.4, .3 + i % 2 * .1], [.3, 0, 0], E1, 0, 4); a(P.oct(.16), '#c9f52a', [0, 1.85, 0], E0, E1, .9); });
more('pillar2', a => { for (let i = 0; i < 4; i++) round(4, t => a(P.box(.1 + i % 2 * .1, .08, .03), '#ffc21a', [Math.sin(t) * (.3 - i * .03), .5 + i * .35, Math.cos(t) * (.3 - i * .03)], [0, t, 0], E1, .5)); a(P.sph(.13), '#fff0b0', [0, 2.45, 0], E0, E1, 1.4); round(4, t => a(P.cone(.1, .3, 4), '#f048c8', [Math.sin(t) * .42, .28, Math.cos(t) * .42], E0, E1, .4)); });
// wall dressing by world, plus rubble and door fires
Object.assign(MODELS, {
  fire: a => { a(P.cyl(.27, .15, .26, 8), '#4a3220', [0, .5, 0]); a(P.tor(.26, .035), '#a8743a', [0, .63, 0], [PI / 2, 0, 0], E1, .1); round(3, t => a(P.cyl(.03, .04, .5, 4), '#4a3220', [Math.sin(t) * .17, .24, Math.cos(t) * .17], [Math.cos(t) * -.3, 0, Math.sin(t) * .3])); a(P.cone(.17, 1.05, 6), '#ff7a1e', [0, 1.1, -.08], [-.35, 0, 0], E1, .75, 4); a(P.cone(.1, .72, 5), '#ffc24a', [0, 1.02, .04], [-.3, 0, 0], E1, 1, 4); a(P.cone(.05, .4, 5), '#fff3c4', [0, .9, .12], [-.2, 0, 0], E1, 1.4, 4); a(P.cone(.07, .5, 4), '#ff8f2e', [.13, .95, 0], [-.3, 0, -.3], E1, .8, 4); a(P.cone(.07, .42, 4), '#ff8f2e', [-.13, .9, 0], [-.3, 0, .3], E1, .8, 4); },
  deco00: a => { for (const [x, z, h, r] of [[0, 0, .55, .26], [.26, .12, .34, .17], [-.2, .2, .24, .13], [.05, -.26, .4, .16]]) { a(P.cyl(.04, .06, h, 5), '#e8d8ff', [x, h / 2, z]); a(P.cone(r, r * .8, 8), '#d11fae', [x, h + r * .3, z], E0, E1, .4); a(P.tor(r * .8, .025), '#ff9ae4', [x, h, z], [PI / 2, 0, 0], E1, 1); } },
  deco01: a => { a(P.cyl(.13, .2, .3, 8), '#b5602e', [0, .16, 0]); a(P.sph(.24), '#c9713a', [0, .42, 0]); a(P.cyl(.09, .12, .2, 8), '#b5602e', [0, .68, 0]); a(P.tor(.12, .03), '#ffd27a', [0, .78, 0], [PI / 2, 0, 0], E1, .4); both(s => a(P.tor(.1, .025), '#b5602e', [s * .2, .6, 0])); a(P.tor(.235, .03), '#1c1230', [0, .42, 0], [PI / 2, 0, 0]); round(8, t => a(P.box(.06, .06, .03), '#ffd27a', [Math.sin(t) * .24, .5, Math.cos(t) * .24], [0, t, .78], E1, .5)); },
  deco02: a => { for (const [x, z, h, t] of [[0, 0, .8, .1], [.22, .1, .5, -.4], [-.2, .06, .6, .4], [.02, -.2, .42, .2]]) a(P.cone(.12, h, 5), '#5a6bff', [x, h / 2, z], [0, 0, t], E1, .55); a(P.sph(.2, 0), '#2a2350', [0, .05, 0], E0, [1.6, .5, 1.4]); },
  deco10: a => { round(9, (t, i) => a(P.cone(.07, .8, 4), i % 2 ? '#3f9a3a' : '#7fce3a', [Math.sin(t) * .24, .34, Math.cos(t) * .24], [Math.cos(t) * .75, 0, -Math.sin(t) * .75], [1, 1, .4], .05, 4)); a(P.cone(.1, .5, 5), '#c9f52a', [0, .45, 0], E0, E1, .6, 4); },
  deco11: a => { for (const [x, y, z, r] of [[-.17, .16, 0, 0], [.17, .16, .03, .3], [0, .43, 0, -.2]]) { a(P.sph(.18), BONE, [x, y, z]); both(s => a(P.sph(.05, 0), INK, [x + s * .065, y + .01, z + .15])); a(P.box(.14, .07, .08), '#d9c8a2', [x, y - .13, z + .11]); } a(P.cone(.05, .2, 5), '#12e0b0', [0, .7, 0], E0, E1, 1.4, 4); },
  deco12: a => { a(P.box(.42, .8, .24), '#2b6b62', [0, .4, 0]); a(P.box(.5, .1, .3), '#3a8f78', [0, .84, 0]); a(P.box(.26, .26, .05), '#12e0b0', [0, .55, .13], E0, E1, .6); both(s => a(P.box(.05, .05, .06), INK, [s * .06, .59, .15])); a(P.box(.14, .03, .06), INK, [0, .49, .15]); for (let i = 0; i < 3; i++) a(P.box(.06, .4, .03), '#4f9a3a', [-.16 + i * .15, .72, .15], E0, E1, 0, 4); },
  deco20: a => { for (let i = 0; i < 6; i++) { const x = Math.sin(i * 2.4) * .2, z = Math.cos(i * 2.4) * .2, h = .55 + i % 3 * .16; a(P.cyl(.02, .03, h, 4), '#2f8f6a', [x, h / 2, z], E0, E1, 0, 4); a(P.cone(.13, .2, 6), i % 2 ? '#f048c8' : '#ffc21a', [x, h + .06, z], [PI, 0, 0], E1, .5, 4); } },
  deco21: a => { a(P.cyl(.2, .14, .5, 8), '#e6d3a0', [0, .25, 0]); a(P.sph(.18), '#1b5cf0', [0, .6, 0], E0, [1, 1.1, 1]); both(s => a(P.cone(.06, .24, 4), '#ffc21a', [s * .1, .82, 0], E0, E1, .5)); a(P.box(.09, .07, .16), '#0b2a86', [0, .58, .18]); for (let i = 0; i < 3; i++) a(P.tor(.19 - i * .015, .02), '#1b5cf0', [0, .4 - i * .12, 0], [PI / 2, 0, 0], E1, .3); },
  deco22: a => { a(P.cone(.4, .28, 9), '#d99a10', [0, .12, 0], E0, E1, .2); round(11, (t, i) => a(P.cyl(.07, .07, .025, 8), '#ffd84a', [Math.sin(t) * (.16 + i % 3 * .1), .2 - i % 3 * .05, Math.cos(t) * (.16 + i % 3 * .1)], [.6 * Math.cos(t), 0, i], E1, .6)); a(P.oct(.09), '#2cbcc8', [.08, .3, .05], E0, E1, 1); a(P.cyl(.05, .09, .2, 6), '#ffc21a', [-.12, .32, 0], [0, 0, .5], E1, .4); },
  rub0: a => { for (const [x, z, r] of [[0, 0, .13], [.2, .1, .08], [-.17, .12, .1], [.08, -.18, .07]]) a(P.sph(r, 0), '#4a3f70', [x, r * .4, z], [x * 9, z * 9, 0], [1, .7, 1]); a(P.box(.16, .02, .1), '#b5602e', [-.08, .03, -.14], [0, .6, .1]); },
  rub1: a => { a(P.cyl(.025, .025, .34, 5), BONE, [0, .04, 0], [0, .5, PI / 2]); both(s => a(P.sph(.045, 0), BONE, [s * .16, .04, s * -.09])); a(P.sph(.08, 0), '#2b6b62', [.14, .03, .16]); a(P.box(.1, .02, .05), '#7fce3a', [-.15, .03, .15], [0, 1, 0]); a(P.box(.12, .02, .05), '#4f9a3a', [-.06, .03, .2], [0, .3, 0]); },
  rub2: a => { for (let i = 0; i < 4; i++) a(P.cyl(.055, .055, .02, 7), '#ffc21a', [Math.sin(i * 2) * .15, .02 + i % 2 * .015, Math.cos(i * 2) * .15], [i * .1, 0, 0], E1, .35); a(P.sph(.1, 0), '#4a5fa8', [.05, .04, -.14], E0, [1.2, .6, 1]); a(P.sph(.06, 0), '#6d80c8', [-.17, .03, -.1]); },
});
const cache = {};
export const model = k => cache[k] ||= (plain = /^(deco|rub|tree|bush|posy|moth|well|fire|flame|orb)/.test(k), build(MODELS[k]));
const CR_VS = /* glsl */`attribute vec3 aCol; attribute vec3 aExt; varying vec3 vC,vN,vW,vL,vP; varying float vG,vM; uniform float uFlap,uWalk;
void main(){ vC=aCol; vG=aExt.x; vM=aExt.z; vec3 p=position; vP=p; mat4 M=modelMatrix;
#ifdef USE_INSTANCING
  M=modelMatrix*instanceMatrix; if(length(M[3].xz-uP.xz)>22.){ gl_Position=vec4(2.,2.,2.,1.); return; }
#endif
  float ph=M[3].x*3.+M[3].z*5.;
  if(aExt.y>3.5){ float k=.05+length(p.xz)*.12; p.x+=sin(uT*4.6+p.y*4.+position.x*8.+ph)*k; p.z+=cos(uT*3.9+p.y*4.+position.z*8.+ph)*k; } // hair, snakes, cloth, flame
  else if(aExt.y>1.5){ float s=uT*13.+(p.x>0.?0.:3.14)+(p.z>0.?0.:3.14); p.z+=sin(s)*.17*uWalk; p.y+=max(0.,cos(s))*.13*uWalk; } // legs
  else p.y+=sin(uT*uFlap)*aExt.y*abs(p.x)*.55; // wings
  vec4 w=M*vec4(p,1.);
#ifdef PROP
  w.y+=rip(w.xz)*.55*step(.5,M[3].y);
#endif
  vW=w.xyz; vL=glows(vW); vN=normalize(mat3(M)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const CR_FS = /* glsl */`varying vec3 vC,vN,vW,vL,vP; varying float vG,vM; uniform float uFlash,uStone,uWind,uMark,uGhost,uGone,uBlank;
#ifdef PROP
uniform sampler2D uMap; uniform vec2 uSize;
#endif
 uniform vec3 uTint;
void main(){ if(uGone>0.&&h2(floor(gl_FragCoord.xy))<uGone) discard; if(uBlank>0.&&vG>.5&&vP.y<uBlank) discard; float gl0=dot(vC,vec3(.35,.5,.15)); vec3 tC=mix(vC,mix(vec3(.05,.07,.26),vec3(.62,.74,1.05),smoothstep(.02,.72,gl0)),uGhost); vec3 n=normalize(vN), v=normalize(cameraPosition-vW); float l=.35+.5*max(0.,n.y)+.3*max(0.,dot(n,normalize(uP+vec3(0.,1.5,0.)-vW))), L=lamp(vW), r=pow(1.-max(0.,dot(n,v)),2.);
  vec3 c=tC*l*(.24+L*.62)+tC*vG*1.1+cyc(uT*.15+vW.y*.3)*r*(.35+uTrance*.7)+vL*vC*.35;
  if(vM>.5){ float g=max(0.,dot(n,normalize(v+normalize(uP+vec3(1.5,4.,1.)-vW)))); g*=g; g*=g; g*=g; c+=(tC*.5+vec3(.45,.4,.3))*g*g*(.35+L*.9); } // a glint on gold, bronze and steel
  if(uDetail>.5){ c*=.72+.4*smoothstep(-.1,1.1,vP.y); float a=atan(vP.x,vP.z), b=vP.y*3.6+sin(a*4.)*.22; float mk=smoothstep(.07,.02,abs(fract(b)-.5))*step(.35,h1(floor(b)+3.)); c=mix(c,cyc(uT*.1+vP.y*.4)*(.5+uTrance),mk*uMark*(1.-min(1.,vG))*(.3+uTrance*.45)); } // body paint
  c*=mix(vec3(1.),vec3(1.95,1.8,1.45)*(.75+.42*max(0.,n.y))*(1.-.5*min(1.,vG*.6)),uDay);
  c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.8,.9,1.),uStone); c+=uTint*r*1.5; c=mix(c,vec3(1.,.25,.12)*1.6,uWind*.55); c=mix(c,vec3(1.05,1.,.92),uFlash*.85);
#ifdef PROP
  c*=texture2D(uMap,(vW.xz+.5)/uSize).b*(.35+.65*smoothstep(.03,.3,L)+vG*.3);
#endif
  gl_FragColor=vec4(c,1.); }`;
export const creatureMat = (defines, extra) => mat(CR_VS, CR_FS, { ...extra, uWalk: { value: 0 }, uGhost: { value: 0 }, uGone: { value: 0 }, uBlank: { value: 0 }, uMark: { value: defines ? 0 : 1 }, uFlash: { value: 0 }, uStone: { value: 0 }, uWind: { value: 0 }, uFlap: { value: 14 }, uTint: { value: new THREE.Color(0, 0, 0) } }, defines ? { defines } : {});
// creature materials are recycled, so a room full of foes costs nothing to spawn
const spare = [];
const fresh = () => { const m = spare.pop() || creatureMat(), u = m.uniforms; u.uFlash.value = u.uStone.value = u.uWind.value = u.uWalk.value = u.uGhost.value = u.uGone.value = u.uBlank.value = 0; u.uMark.value = 1; u.uFlap.value = 14; u.uTint.value.set(0, 0, 0); return m; };
export const retire = m => { for (const c of m.children) if (c.material !== INKED) spare.push(c.material); spare.push(m.material); m.clear(); };
export const creature = k => { const m = new THREE.Mesh(model(k), fresh()); m.rotation.order = 'YXZ'; return m; };
const INKED = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'attribute vec3 aOut; void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position+aOut*.026,1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(.006,.002,.014,1.); }' });
export const inked = k => { const m = creature(k); m.material.uniforms.uMark.value = 0; m.add(new THREE.Mesh(model(k), INKED)); return m; }; // dark outline, player only
export function buildHero() { // a small rig: body, legs, scarf, arms, pick
  const g = new THREE.Group(), body = inked('hero'), legs = [1, -1].map(k => { const l = inked('leg'); l.position.set(k * .16, .38, 0); return l; }), tail = inked('tail'), arms = inked('arms'), pick = inked('pick'), swing = inked('swing');
  tail.position.set(-.12, 1.02, -.2); body.add(tail, arms); g.add(body, ...legs, pick, swing); swing.visible = false; return { g, body, legs, tail, arms, pick, swing, all: [body, ...legs, tail, arms, swing] }; }

// Draw everything a floor can contain once, off screen, while the fall hides it
export function warm(gl, scene, cam, target, kinds, marks, shots, at) {
  const L = [...kinds, ...Array(Math.max(0, 26 - kinds.length)).fill(kinds[0])].map(k => { const m = creature(k); m.position.set(at.x, 0, at.z); m.frustumCulled = false; scene.add(m); return m; });
  for (const m of marks.pool) { m.userData.was = m.visible; m.visible = true; m.frustumCulled = false; } const n = shots.core.count; shots.halo.count = shots.core.count = 1;
  gl.setRenderTarget(target); gl.render(scene, cam); gl.setRenderTarget(null);
  for (const m of marks.pool) { m.visible = m.userData.was; m.frustumCulled = true; } shots.halo.count = shots.core.count = n; for (const m of L) { scene.remove(m); retire(m); }
}

// The meadow at the top: sun, wind through the grass, a ring of trees
export function buildMeadow(f) { const g = new THREE.Group(), at = (x, y) => x < 0 || y < 0 || x >= f.w || y >= f.h ? 0 : f.grid[y * f.w + x], o = new THREE.Object3D(), C0 = new THREE.Vector2(f.cx, f.cy);
  const WIND = 'float gust(vec2 p){ return .5+.5*sin(p.x*.35+p.y*.22-uT*1.1+sin(p.y*.31+uT*.4)*1.4); } float cloud(vec2 p){ p=p*.075+vec2(uT*.035,uT*.012); return smoothstep(.15,.75,.5+.28*sin(p.x*2.1+sin(p.y*1.7)*1.3)+.24*sin(p.y*2.6-p.x*.9)); }';
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(110, 110).rotateX(-Math.PI / 2), mat('varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }', WIND + `varying vec3 vW; uniform vec2 uC0; void main(){ vec2 p=vW.xz; float n=.5+.25*sin(p.x*.9+sin(p.y*.7)*1.6)+.25*sin(p.y*1.1-p.x*.4), gn=h2(floor(p*16.)); vec3 c=mix(vec3(.05,.17,.025),vec3(.16,.36,.05),n)*(.8+.35*gn); c+=vec3(.12,.17,.03)*gust(p)*.55;
    vec2 q=p-uC0; float path=smoothstep(1.15,.55,abs(q.x+sin(q.y*.7)*.5))*step(-1.2,q.y); c=mix(c,vec3(.42,.32,.17)*(.8+.3*gn),path*.75); float sh=smoothstep(3.1,1.7,length((q-vec2(-5.1,-1.7))*vec2(1.,1.15))); c*=1.-.55*sh; c*=vec3(1.2,1.12,.9)*mix(.72,1.18,cloud(p)); c=mix(c,vec3(.55,.68,.5),smoothstep(16.,34.,length(q))); gl_FragColor=vec4(c,1.); }`, { uC0: { value: C0 } })); gr.position.set(f.cx, 0, f.cy); g.add(gr);
  const N = 5200, bl = new THREE.BufferGeometry(); bl.setAttribute('position', new THREE.Float32BufferAttribute([-.035, 0, 0, .035, 0, 0, 0, 1, 0], 3)); const im = new THREE.InstancedMesh(bl, mat(WIND + 'varying float vY,vS; varying vec2 vP; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vS=h2(instanceMatrix[3].xz); vY=position.y; vP=w.xz; float k=position.y*position.y; vec2 d=w.xz-uP.xz; float l=length(d); w.xz+=(vec2(.2,.09)*gust(w.xz)+normalize(d+.001)*smoothstep(1.,.2,l)*.35)*k; gl_Position=projectionMatrix*viewMatrix*w; }', WIND + 'varying float vY,vS; varying vec2 vP; void main(){ vec3 c=mix(vec3(.06,.2,.03),mix(vec3(.3,.55,.09),vec3(.5,.6,.16),vS),vY); gl_FragColor=vec4(c*vec3(1.2,1.12,.9)*mix(.72,1.18,cloud(vP)),1.); }', {}, { side: THREE.DoubleSide }), N); let k = 0;
  for (let i = 0; i < N * 3 && k < N; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 15.5, x = f.cx + Math.sin(a) * r, z = f.cy + Math.cos(a) * r * .95, q = x - f.cx + Math.sin((z - f.cy) * .7) * .5; if (Math.abs(q) < .95 && z - f.cy > -1.2) continue; if (Math.hypot(x - f.cx, z - f.cy + 3) < 1.7) continue; o.position.set(x, 0, z); o.rotation.set(0, Math.random() * 3.14, 0); o.scale.set(1, .22 + Math.random() * .3, 1); o.updateMatrix(); im.setMatrixAt(k++, o.matrix); } im.count = k; im.frustumCulled = false; g.add(im);
  const many = (kind, L) => { const im = new THREE.InstancedMesh(model(kind), creatureMat(), L.length); im.material.uniforms.uMark.value = 0; L.forEach(([x, z, s, r], i) => { o.position.set(x, 0, z); o.rotation.set(0, r, 0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.frustumCulled = false; g.add(im); return im; }, R = Math.random, tr = [[f.cx - 6, f.cy - 3, 1.25, .4]], bu = [], po = [];
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, r = 12.4 + (i % 3) * 1.9 + R(); if (Math.cos(a) > .8) { bu.push([f.cx + Math.sin(a) * 11.6, f.cy + Math.cos(a) * 10.4, 1 + R() * .4, R() * 6]); continue; } (i % 2 ? tr : bu).push([f.cx + Math.sin(a) * (i % 2 ? r + 1 : 11.4), f.cy + Math.cos(a) * (i % 2 ? r : 10.1), (i % 2 ? 1.15 : 1.1) + R() * .5, R() * 6]); }
  for (let i = 0; i < 60; i++) { const a = R() * 6.283, r = 2.6 + R() * 7.6, x = f.cx + Math.sin(a) * r, z = f.cy + Math.cos(a) * r * .9; if (Math.abs(x - f.cx) < 1.2 && z > f.cy - 1) continue; po.push([x, z, .8 + R() * .6, R() * 6]); }
  many('tree', tr); many('bush', bu); many('posy', po); const well = new THREE.Mesh(model('wellhouse'), creatureMat()); well.material.uniforms.uMark.value = 0; well.position.set(f.cx, 0, f.cy - 3); g.add(well);
  const moths = [0, 1, 2, 3, 4].map(i => { const m = new THREE.Mesh(model('moth'), creatureMat()); m.material.uniforms.uMark.value = 0; m.material.uniforms.uFlap.value = 22 + i * 3; g.add(m); return m; });
  Object.assign(g.userData, { pillars: new Map(), fires: [], deco: new THREE.Group(), reveal() {}, grow() { const t = U.uT.value; moths.forEach((m, i) => { const a = t * (.3 + i * .05) + i * 1.7; m.position.set(f.cx + Math.sin(a) * (3 + i) + Math.sin(t * 2.3 + i) * .4, 1 + Math.sin(t * 1.9 + i * 2) * .4, f.cy + Math.cos(a * 1.3) * (2.5 + i * .8)); m.rotation.y = a + 1.6; }); }, dispose() { g.traverse(q => { if (q.isMesh) { if (!q.geometry.userData.keep) q.geometry.dispose(); q.material.dispose(); q.dispose?.(); } }); } }); return g; }

/* ---------- pooled effects ---------- */
export class Shots { // all bullets in two draw calls: dark halo, bright core
  constructor(scene, n = 320) { const g = new THREE.IcosahedronGeometry(1, 1); this.n = n;
    this.halo = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x050208, side: THREE.BackSide }), n);
    this.core = new THREE.InstancedMesh(g, mat(`varying vec3 vN,vC; void main(){ vN=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*normal); vC=instanceColor; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`,
      `varying vec3 vN,vC; void main(){ float f=smoothstep(.35,.95,normalize(vN).z); float mine=step(.4,vC.g); gl_FragColor=vec4(mix(vC*(1.5+mine*.3),mix(vec3(1.7,.75,.5),vec3(1.9,1.7,1.),mine),f*mix(.55,.8,mine)),1.); }`), n);
    this.core.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    for (const m of [this.halo, this.core]) { m.frustumCulled = false; m.count = 0; scene.add(m); } this.o = new THREE.Object3D(); }
  draw(list) { const n = Math.min(list.length, this.n), o = this.o;
    for (let i = 0; i < n; i++) { const b = list[i], s = b.r * (b.old < .1 ? .5 + b.old * 5 : 1); o.position.set(b.x, .75, b.z); const st = b.mine ? 1.9 : 1; o.rotation.y = b.mine ? Math.atan2(b.vx, b.vz) : 0; o.scale.set(s * 1.45, s * 1.45, s * (st + .45)); o.updateMatrix(); this.halo.setMatrixAt(i, o.matrix); o.scale.set(s, s, s * st); o.updateMatrix(); this.core.setMatrixAt(i, o.matrix); this.core.setColorAt(i, b.col); }
    this.halo.count = this.core.count = n; this.halo.instanceMatrix.needsUpdate = this.core.instanceMatrix.needsUpdate = this.core.instanceColor.needsUpdate = true; } }

export class Sparks {
  constructor(scene, n = 700) { this.n = n; this.i = 0; this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n);
    const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.s = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1));
    this.u = { uPx: { value: 30 } };
    const m = new THREE.Points(g, mat(`attribute vec3 aC; attribute float aS; varying vec3 vC; uniform float uPx; void main(){ vC=aC; vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; gl_PointSize=aS*uPx; }`,
      `varying vec3 vC; void main(){ vec2 p=abs(gl_PointCoord-.5); float d=p.x+p.y; if(d>.5) discard; gl_FragColor=vec4(vC*(1.5-d*1.6),1.); }`, this.u, ADD)); m.frustumCulled = false; scene.add(m); this.col = new THREE.Color(); }
  burst(x, y, z, n, color, sp = 6, size = .22, life = .5, up = 3) { this.col.set(color);
    for (let k = 0; k < n; k++) { const i = this.i = (this.i + 1) % this.n, a = Math.random() * 6.283, s = sp * (.3 + Math.random() * .7);
      this.p.set([x, y, z], i * 3); this.v.set([Math.cos(a) * s, up * (Math.random() * 1.2 - .1), Math.sin(a) * s], i * 3); this.c.set([this.col.r, this.col.g, this.col.b], i * 3); this.s[i] = size * (.6 + Math.random() * .8); this.life[i] = this.max[i] = life * (.5 + Math.random() * .7); } }
  step(dt) { const d = Math.exp(-3.2 * dt); for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) continue; this.life[i] -= dt; const j = i * 3; this.v[j] *= d; this.v[j + 2] *= d; this.v[j + 1] -= 9 * dt;
      this.p[j] += this.v[j] * dt; this.p[j + 1] = Math.max(.06, this.p[j + 1] + this.v[j + 1] * dt); this.p[j + 2] += this.v[j + 2] * dt; if (this.life[i] <= 0) this.s[i] = 0; else this.s[i] *= 1 - dt * 1.2; }
    for (const k of ['position', 'aC', 'aS']) this.g.attributes[k].needsUpdate = true; } }

const FLAT_VS = `varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export class Marks { // floor decals. kind 0 line warning, 1 circle warning, 2 beam, 3 shock ring, 4 slash, 5 portal, 6 seal, 7 aim cone
  constructor(scene, n = 44) { this.pool = []; const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (let i = 0; i < n; i++) { const u = { uK: { value: 0 }, uV: { value: 0 }, uD: { value: 1 }, uCol: { value: new THREE.Color() } };
      const m = new THREE.Mesh(g, mat(FLAT_VS, `varying vec2 vUv; uniform float uK,uV,uD; uniform vec3 uCol; void main(){ vec2 p=vUv; float r=length(p),a=0.; vec3 c=uCol;
        // warnings: amber while it aims, red as it builds, white once the aim is locked
        float hot=smoothstep(.62,.7,uV), blink=smoothstep(.66,.8,uV); vec3 warn=mix(vec3(1.,.62,.05),vec3(1.,.09,.02),smoothstep(.2,.55,uV)); warn=mix(warn,mix(vec3(1.4,.12,.04),vec3(1.35,1.2,.95),blink),hot); float up=.75+uV*.5+hot*.5;
        if(uK>6.5){ float an=abs(atan(p.x,-p.y)); if(r>1.||an>uD) discard; c=warn; a=up*(.12+step(r,uV)*.24+smoothstep(uD-.05/max(r,.12),uD,an)*.55)*smoothstep(1.,.55,r); }
        else if(uK<.5){ float e=smoothstep(.84-hot*.12,.94-hot*.12,abs(p.x)); float f=step(-p.y*.5+.5,uV*1.5); c=warn; a=up*(.12+f*.32+e*.6)*smoothstep(1.,.96,abs(p.y)); }
        else if(uK<1.5){ if(r>1.) discard; c=warn; a=up*(.12+step(r,uV)*.32+smoothstep(.9-hot*.06,.95-hot*.06,r)*.7); }
        else if(uK<2.5){ float k=exp(-p.x*p.x*5.); a=k*(1.-uV)*1.6; c=mix(uCol,vec3(1.),k*k)*2.2; }
        else if(uK<3.5){ float w=.5*(1.-uV)+.02; a=smoothstep(w,0.,abs(r-uV*(1.-w*.4)))*(1.-uV)*1.2; c*=1.9; }
        else if(uK<4.5){ float an=atan(p.x,-p.y)*uD, h=mix(-1.35,1.5,smoothstep(0.,.55,uV)); float t=smoothstep(h-1.9,h,an)*step(an,h); a=t*smoothstep(.42,.62,r)*smoothstep(1.,.93,r)*(1.-smoothstep(.45,1.,uV)); c=mix(uCol,vec3(1.),smoothstep(.82,.95,r)*t*.7)*1.15; }
        else if(uK<5.5){ if(r>1.) discard; float an=atan(p.y,p.x); float s=.5+.5*sin(an*3.+log(r+.02)*7.+uT*3.); c=cyc(log(r+.05)*.35+uT*.12)*(.3+s*1.5); a=smoothstep(1.,.86,r)*uV; c*=smoothstep(.0,.35,r); }
        else { float s=smoothstep(.12,.0,abs(p.y))+.35*smoothstep(1.,.2,abs(p.y)); a=s*uV*(.7+.3*sin(p.x*14.+uT*5.)); c=cyc(p.x*.2+uT*.15)*2.; }
        gl_FragColor=vec4(c,clamp(a,0.,1.)); }`, u, { transparent: true, depthWrite: false })); m.visible = false; m.renderOrder = 2; m.rotation.order = 'YXZ'; m.userData = { life: 0 }; scene.add(m); this.pool.push(m); } }
  // auto: fades by itself over `life`; otherwise the owner drives v and calls free
  get(kind, x, z, sx, sz, rot, color, life, o = {}) { const m = this.pool.find(p => !p.visible) || this.pool[0], u = m.material.uniforms;
    m.visible = true; m.position.set(x, o.y ?? .06, z); m.scale.set(sx, 1, sz); m.rotation.set(0, rot, 0); u.uK.value = kind; u.uV.value = o.v ?? 0; u.uD.value = o.dir ?? 1; u.uCol.value.set(color); m.userData = { life, max: life, hold: !!o.hold }; return m; }
  step(dt) { for (const m of this.pool) if (m.visible && !m.userData.hold) { m.userData.life -= dt; m.material.uniforms.uV.value = 1 - m.userData.life / m.userData.max; if (m.userData.life <= 0) m.visible = false; } }
  clear() { for (const m of this.pool) m.visible = false; } }

export class Motes { // dust and spores that drift round the player, all on the GPU
  constructor(scene, n = 130) { const p = new Float32Array(n * 3).map(() => Math.random()), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.u = { uPx: { value: 30 } };
    const m = this.m = new THREE.Points(g, mat(`varying float vA; varying vec3 vC; uniform float uPx; void main(){ vec3 q=position; vec2 b=vec2(18.,20.); vec2 w=q.xz*b+vec2(uT*(.25+q.y*.4),sin(uT*.3+q.x*30.)*.8); w=mod(w-uP.xz,b)-b*.5+uP.xz; float h=.4+q.y*2.8+sin(uT*.9+q.z*40.)*.25; vA=(.35+.65*sin(uT*1.6+q.x*50.))*lamp(vec3(w.x,0.,w.y)); vC=mix(cyc(q.z+uT*.03),vec3(1.,.85,.6),.4); vec4 v=viewMatrix*vec4(w.x,h,w.y,1.); gl_Position=projectionMatrix*v; gl_PointSize=(.06+q.y*.07)*uPx; }`,
      `varying float vA; varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(vC*max(0.,vA)*(.5-d)*(1.1+uTrance*1.6),1.); }`, this.u, ADD)); m.frustumCulled = false; scene.add(m); } }
export class Shadows { // soft pads under every foe, one draw call
  constructor(scene, n = 48) { this.n = n; const m = this.m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vUv; void main(){ gl_FragColor=vec4(.01,.003,.02,.62*smoothstep(1.,.35,length(vUv))); }', transparent: true, depthWrite: false }), n); m.frustumCulled = false; m.count = 0; m.renderOrder = 1; scene.add(m); this.o = new THREE.Object3D(); }
  draw(foes) { let i = 0; const o = this.o, put = (x, z, r) => { if (i >= this.n) return; o.position.set(x, .035, z); o.scale.set(r, 1, r); o.updateMatrix(); this.m.setMatrixAt(i++, o.matrix); }; for (const e of foes) { put(e.x, e.z, e.r * (e.boss ? 1.25 : 1.5) * Math.min(1, e.age * 5)); if (e.segs) for (const s of e.segs) put(s.x, s.z, .95); } this.m.count = i; this.m.instanceMatrix.needsUpdate = true; } }
export class Thread { // the rope you leave behind. When it fills up it is tidied, never cut short
  constructor(scene, n = 3000) { this.n = n; this.pts = []; const g = this.g = new THREE.BufferGeometry(); this.a = new Float32Array(n * 6); this.b = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.a, 3)); g.setAttribute('aK', new THREE.BufferAttribute(this.b, 1));
    const ix = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
    const m = this.m = new THREE.Mesh(g, mat(`attribute float aK; varying float vK; varying vec3 vW; void main(){ vK=aK; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      `varying float vK; varying vec3 vW; uniform float uHead; void main(){ float age=uHead-vK, p=smoothstep(.86,1.,sin(vK*.35-uT*3.)), a=mix(.16,1.,smoothstep(700.,150.,age)); gl_FragColor=vec4(vec3(1.,.42,.2)*(.32+lamp(vW)*.4+p*1.3*a),a); }`, this.u = { uHead: { value: 0 } }, { side: THREE.DoubleSide, transparent: true, depthWrite: false })); m.frustumCulled = false; scene.add(m); }
  reset(x, z) { this.k = 0; this.pts = [[x, z, 0, 0]]; this.tail = [x, z, 0, 0]; this.dirty = true; this.write(); }
  step(x, z) { const P = this.pts, l = P[P.length - 1]; if (Math.hypot(x - l[0], z - l[1]) > .4) { this.k++; P.push([x, z, Math.sin(this.k * 1.3) * .08, this.k]); if (P.length > this.n - 2) this.tidy(); } this.tail = [x, z, 0, this.k + 1]; this.write(); }
  // drop points that sit on a nearly straight run, but never leave a gap wide enough to cut a corner
  tidy() { for (let tol = .1; this.pts.length > this.n * .6 && tol < 2; tol *= 1.6) { const P = this.pts, out = [P[0]]; for (let i = 1; i < P.length - 1; i++) { const a = out[out.length - 1], p = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; if (l > 2.4 || Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / l > tol) out.push(p); } out.push(P[P.length - 1]); this.pts = out; }
    if (this.pts.length > this.n * .9) this.pts.splice(0, this.pts.length >> 2); this.dirty = true; }
  write() { const P = this.pts, n = P.length + 1, w = .055, from = this.dirty ? 0 : Math.max(0, n - 3);
    for (let i = from; i < n; i++) { const c = P[i] || this.tail, a = P[i - 1] || c, b = P[i + 1] || this.tail; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1, s = c[2]; dx /= l; dz /= l; const j = i * 6, A = this.a;
      A[j] = c[0] - dz * w + dz * s; A[j + 1] = .05; A[j + 2] = c[1] + dx * w - dx * s; A[j + 3] = c[0] + dz * w + dz * s; A[j + 4] = .05; A[j + 5] = c[1] - dx * w - dx * s; this.b[i * 2] = this.b[i * 2 + 1] = c[3]; }
    const p = this.g.attributes.position, k = this.g.attributes.aK; p.addUpdateRange(from * 6, (n - from) * 6); k.addUpdateRange(from * 2, (n - from) * 2); p.needsUpdate = k.needsUpdate = true; this.g.setDrawRange(0, Math.max(0, (n - 1) * 6)); this.u.uHead.value = this.k; this.dirty = false; } }

/* ---------- the shaft: title screen and the fall between floors ---------- */
export function buildShaft() {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .1, 60), u = { uAsp: { value: 1 }, uFall: { value: 0 }, uC2: { value: new THREE.Vector2(0, 0) } };
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(`varying vec2 vUv; void main(){ vUv=position.xy; gl_Position=vec4(position.xy,1.,1.); }`, /* glsl */`
    varying vec2 vUv; uniform float uAsp,uFall; uniform vec2 uC2;
    void main(){ vec2 p=vUv; p.x*=uAsp; p/=min(1.,uAsp)*.5+.5; p-=uC2; float a=atan(p.y,p.x), r=length(p); vec3 col=vec3(0.); float hit=0.;
      float base=floor(uFall), fr=fract(uFall);
      // paper-cut ledges, nearest first
      for(int i=0;i<13;i++){ if(hit>.5) break; float z=float(i)+1.-fr, id=base+float(i), s=h1(id), s2=h1(id+40.);
        float R=2.3/(z*.62+.35); float k=3.+floor(s*4.);
        float n=sin(a*k+s*40.+uT*.12*(s-.5))*.1+sin(a*(k*2.+1.)+s2*50.)*.055+sin(a*17.+s*90.)*.014; n+=sin(a*3.-uT*.3+id)*.035*uCalm;
        float e=R*(1.+n*1.25)-r;
        if(e<0.){ float dp=exp(-z*.13); vec3 c=cyc(id*.137+uT*.015);
          float line=smoothstep(.03,.0,abs(fract(-e/R*4.5+s)-.5)-.03)*.5*smoothstep(-.9,-.02,e/R);
          float edge=smoothstep(.022,.0,-e/R*1.2); float shade=.32+.3*smoothstep(-.5,0.,e/R);
          col=c*(shade+line+edge*1.5)*dp*smoothstep(0.,1.2,z)*.9+vec3(1.,.75,.4)*edge*dp*.12*smoothstep(0.,1.,z); hit=1.; } }
      if(hit<.5) col=mix(vec3(.004,.0,.012),cyc(uT*.03)*.16,smoothstep(.02,.2,r))+vec3(1.,.5,.2)*.0;
      float g=exp(-r*r*6.); col+=vec3(1.,.6,.25)*g*.16; gl_FragColor=vec4(col,1.); }`, u, { depthTest: false, depthWrite: false })); bg.frustumCulled = false; bg.renderOrder = -1; scene.add(bg);
  const hang = new THREE.Group(), rig = buildHero(), pk = rig.pick; pk.position.set(.42, .7, .1); pk.rotation.set(.9, .5, 0); hang.add(rig.g); hang.scale.setScalar(1.25);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 14, 6), mat(`varying float vY; void main(){ vY=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, `varying float vY; void main(){ gl_FragColor=vec4(vec3(1.,.5,.26)*(.6+.4*sin(vY*42.)),1.); }`)); rope.position.y = 7.7; hang.add(rope);
  const piv = new THREE.Group(); piv.position.y = 14; hang.position.y = -14; piv.add(hang); scene.add(piv);
  cam.position.set(0, 9.5, 5.2); cam.lookAt(0, .5, 0);
  rope.visible = false; return { scene, cam, u, piv, hang };
}

/* ---------- post: bloom, hallucination trails, grade ---------- */
export class Post {
  constructor(r) { this.r = r; const o = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }; const T = (d) => new THREE.WebGLRenderTarget(2, 2, { ...o, depthBuffer: !!d });
    this.main = T(1); this.fb = [T(), T()]; this.q = [T(), T()]; this.e = [T(), T()]; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const V = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`, M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + fs, uniforms: u, depthTest: false, depthWrite: false });
    this.mFb = M(`uniform sampler2D tS,tP; uniform float uK,uH; uniform vec2 uC; void main(){ vec3 s=texture2D(tS,vUv).rgb; float l=max(s.r,max(s.g,s.b)); s*=smoothstep(.6,1.3,l)*min(1.,1.5/max(l,.01)); s=mix(vec3(dot(s,vec3(.33))),s,1.35); s=max(s,0.); vec2 p=vUv-uC; float a=.012*uH; p=mat2(cos(a),-sin(a),sin(a),cos(a))*p*(1.-.022*uH); vec3 o=texture2D(tP,p+uC).rgb; o=mix(o,o.gbr,.05*uH)*uK; gl_FragColor=vec4(min(max(s,o),vec3(6.)),1.); }`, { tS: { value: null }, tP: { value: null }, uK: { value: .5 }, uH: { value: 0 }, uC: { value: new THREE.Vector2(.5, .5) } });
    this.mBl = M(`uniform sampler2D tS; uniform vec2 uD; void main(){ vec3 c=texture2D(tS,vUv).rgb*.227; c+=(texture2D(tS,vUv+uD*1.385).rgb+texture2D(tS,vUv-uD*1.385).rgb)*.316; c+=(texture2D(tS,vUv+uD*3.231).rgb+texture2D(tS,vUv-uD*3.231).rgb)*.07; gl_FragColor=vec4(c,1.); }`, { tS: { value: null }, uD: { value: new THREE.Vector2() } });
    this.mOut = M(`uniform sampler2D tS,tQ,tE,tF; uniform float uH,uHurt,uT,uPulse,uFade,uGray,uSun; uniform vec2 uC;
      void main(){ vec2 d=vUv-uC; float r=length(d); vec2 uv=vUv-d*uPulse*.05*sin(r*18.-uPulse*9.); float ca=(.0012+.004*uH*r+uHurt*.012+uPulse*.006);
        vec3 c=vec3(texture2D(tS,uv+d*ca*2.).r,texture2D(tS,uv).g,texture2D(tS,uv-d*ca*2.).b);
        vec3 f=texture2D(tF,uv).rgb; c+=texture2D(tQ,uv).rgb*.34+texture2D(tE,uv).rgb*.36; c+=f*uH*.16*smoothstep(.08,.45,r);
        c*=1.-smoothstep(.45,1.05,length(vUv-.5)*1.25)*.72*(1.-uSun*.75); c+=vec3(1.,.86,.55)*uSun*.16*pow(max(0.,1.-length(vUv-vec2(.92,1.05))*.8),2.); c=mix(c,vec3(dot(c,vec3(.3,.5,.2))),uGray); c=mix(c,c*vec3(1.5,.35,.3)+vec3(.12,.0,.0)*smoothstep(.2,.7,r),uHurt);
        c=1.-exp(-c*1.55); c=pow(c,vec3(1./2.2)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2))+uT)*43758.5)-.5)*.025; gl_FragColor=vec4(c*uFade,1.); }`,
      { tS: { value: null }, tQ: { value: null }, tE: { value: null }, tF: { value: null }, uH: { value: 0 }, uHurt: { value: 0 }, uT: { value: 0 }, uPulse: { value: 0 }, uFade: { value: 1 }, uGray: { value: 0 }, uSun: { value: 0 }, uC: { value: new THREE.Vector2(.5, .5) } }); this.o = this.mOut.uniforms; }
  size(w, h, samples) { this.main.samples = samples; this.main.setSize(w, h); const q = [w >> 2, h >> 2], e = [w >> 3, h >> 3]; this.fb.forEach(t => t.setSize(...q)); this.q.forEach(t => t.setSize(...q)); this.e.forEach(t => t.setSize(...e)); }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  blur(src, pair) { const b = this.mBl.uniforms, [x, y] = pair; b.tS.value = src.texture; b.uD.value.set(1 / x.width, 0); this.pass(this.mBl, x); b.tS.value = x.texture; b.uD.value.set(0, 1 / x.height); this.pass(this.mBl, y); }
  render(scene, cam, dt) { this.r.setRenderTarget(this.main); this.r.clear(); this.r.render(scene, cam); const f = this.mFb.uniforms; this.fb.reverse(); f.tS.value = this.main.texture; f.tP.value = this.fb[1].texture; f.uH.value = this.o.uH.value; f.uK.value = Math.pow(.02 + this.o.uH.value * .22, dt * 8); f.uC.value.copy(this.o.uC.value);
    this.pass(this.mFb, this.fb[0]); this.blur(this.fb[0], this.q); this.blur(this.q[1], this.e); const o = this.o; o.tS.value = this.main.texture; o.tQ.value = this.q[1].texture; o.tE.value = this.e[1].texture; o.tF.value = this.fb[0].texture; this.pass(this.mOut, null); }
}
// Sculpt every creature on the title screen, one at a time between frames, so no floor has to wait for it
{ const todo = ['shade', 'calf', 'gorgon', 'asterion', 'bat', 'owl', 'skull', 'knife', 'camazotz', 'jackal', 'eye', 'scarab', 'mummy', 'apep', 'apepseg', 'mirror', 'twin', 'lethe'], idle = globalThis.requestIdleCallback || (f => setTimeout(f, 60)); const next = () => { const k = todo.shift(); if (k) { model(k); idle(next); } }; setTimeout(next, 500); }
