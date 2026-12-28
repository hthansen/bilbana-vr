// Små verktyg för att bygga modeller i kod och slå ihop dem till få ritanrop.
import * as THREE from 'three';
import { mergeGeometries } from '../lib/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../lib/RoundedBoxGeometry.js';
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();
export const mat4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')).clone(), new THREE.Vector3(s, s, s));

export class Builder {
  constructor(mats) { this.mats = mats; this.lists = {}; this.base = new THREE.Matrix4(); }
  add(mat, geom, color = '#fff', m) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone(); if (m) g.applyMatrix4(m); g.applyMatrix4(this.base);
    const n = g.attributes.position.count; if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const col = new Float32Array(n * 3), old = g.attributes.color; _c.set(color);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r * (old ? old.getX(i) : 1); col[i * 3 + 1] = _c.g * (old ? old.getY(i) : 1); col[i * 3 + 2] = _c.b * (old ? old.getZ(i) : 1); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    (this.lists[mat] ||= []).push(g); return this;
  }
  box(mat, color, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d), color, mat4(x, y, z, rx, ry, rz)); }
  rbox(mat, color, w, h, d, r, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(mat, new RoundedBoxGeometry(w, h, d, 2, r), color, mat4(x, y, z, rx, ry, rz)); }
  cyl(mat, color, r1, r2, h, x, y, z, rx = 0, rz = 0, seg = 16, ry = 0) { return this.add(mat, new THREE.CylinderGeometry(r1, r2, h, seg), color, mat4(x, y, z, rx, ry, rz)); }
  ball(mat, color, r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) { return this.add(mat, new THREE.SphereGeometry(r, seg, Math.max(6, seg * .7 | 0)), color, new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z)); }
  tex(mat, w, h, x, y, z, ry = 0, rx = 0, rep = 0, color = '#fff') { // texturerad yta; rep = meter per upprepning
    const g = new THREE.PlaneGeometry(w, h); if (rep) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / rep, u.getY(i) * h / rep); }
    return this.add(mat, g, color, mat4(x, y, z, rx, ry, 0));
  }
  build(opts = {}) {
    const group = new THREE.Group();
    for (const [k, l] of Object.entries(this.lists)) {
      const mesh = new THREE.Mesh(mergeGeometries(l), this.mats[k]); mesh.name = k; mesh.castShadow = !!opts.cast && !/glow|glas/.test(k); mesh.receiveShadow = !!opts.receive;
      l.forEach(g => g.dispose()); group.add(mesh);
    }
    return group;
  }
}
// Skal genom tvärsnitt: stationer {z, w, y0, y1, r} där r styr hur rund toppen är
export function loft(stations, seg = 20, sub = 5) {
  const S = [], n = stations.length, cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sub + (i === n - 2 ? 1 : 0); j++) {
    const t = j / sub, g = k => stations[Math.max(0, Math.min(n - 1, k))], o = {}; for (const k of ['z', 'w', 'y0', 'y1', 'r']) o[k] = cr(g(i - 1)[k] ?? 3, g(i)[k] ?? 3, g(i + 1)[k] ?? 3, g(i + 2)[k] ?? 3, t); S.push(o);
  }
  const pos = [], idx = [], W = seg + 1;
  for (const s of S) for (let i = 0; i <= seg; i++) {
    const a = Math.PI * i / seg, c = Math.cos(a), n2 = 2 / Math.max(1.4, s.r), x = Math.sign(c) * Math.pow(Math.abs(c), n2) * s.w, y = s.y0 + Math.pow(Math.max(0, Math.sin(a)), n2) * (s.y1 - s.y0);
    pos.push(x, y, s.z);
  }
  for (let j = 0; j < S.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  for (const [j, f] of [[0, 1], [S.length - 1, 0]]) { const c0 = pos.length / 3, s = S[j]; pos.push(0, (s.y0 + s.y1) / 2, s.z); for (let i = 0; i < seg; i++) { const a = j * W + i; f ? idx.push(c0, a, a + 1) : idx.push(c0, a + 1, a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function canvasTex(w, h, draw, { rep, srgb = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Billyktor och takstrålkastare räknas direkt i materialen, mycket billigare än riktiga ljuskällor på Quest 2
// Sken som adderar ljus utan att göra bilden ogenomskinlig, annars blir det svarta rutor mot det riktiga rummet
export const SKEN = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const ZK = { value: 1 }; // punkters storlek när spelaren är skalad
export const LIT = {
  uHP: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uHD: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(1, 0, 0)) }, uHC: { value: [0, 1, 2, 3].map(() => new THREE.Color(0)) },
  uLP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 5, 0, .8)) }, uLC: { value: [0, 1, 2, 3].map(() => new THREE.Color(0)) },
};
export function lit(m) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, LIT);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wpp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wpp=instanceMatrix*wpp;
      #endif
      vWP=(modelMatrix*wpp).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; uniform vec3 uHP[4]; uniform vec3 uHD[4]; uniform vec3 uHC[4]; uniform vec4 uLP[4]; uniform vec3 uLC[4];`)
      .replace('#include <opaque_fragment>', `vec3 xl=vec3(0.);
      for(int i=0;i<4;i++){if(uHC[i].r<=0.)continue;vec3 d=vWP-uHP[i];float l=length(d);xl+=uHC[i]*smoothstep(.8,.985,dot(d,uHD[i])/max(l,.001))/(1.+l*l*3.);}
      for(int i=0;i<4;i++){if(uLC[i].r+uLC[i].g+uLC[i].b<=0.)continue;vec3 d=uLP[i].xyz-vWP;float l=length(d);xl+=uLC[i]*smoothstep(uLP[i].w,min(1.,uLP[i].w+.16),d.y/l)/(1.+l*l*.35);}
      outgoingLight+=diffuseColor.rgb*xl;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lit'; return m;
}
