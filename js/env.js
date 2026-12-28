// De tre miljöerna, dag och kväll. Allt byggs i kod så att spelet laddar snabbt.
import * as THREE from 'three';
import { Builder, canvasTex, lit, rng, mat4, LIT, ZK } from './geo.js';
import { freeCells } from './trackmesh.js';
export const TABLE = .78, TW = 3.34, TD = 2.14;
export const ENVS = {
  gp: { name: 'Grand prix', text: 'Arena med läktare och publik', theme: { accent: '#ffc21a', road: '#6f7277' } },
  arbetsrum: { name: 'Arbetsrummet', text: 'Banan på arbetsbordet', theme: { accent: '#2f7fd0', road: '#75777a' } },
  arkad: { name: 'Arkadhallen', text: 'Neon, spelmaskiner och full fart', theme: { accent: '#ff3d9a', road: '#4b4d5c', kerb: ['#17d6d0', '#f4f4f0'], pillar: '#6a5cff' } },
  rum: { name: 'Utan bakgrund', text: 'Banan i ditt eget rum', theme: { accent: '#ffc21a', road: '#6f7277' } },
};
const F = (s, w = 800, i = 'italic ') => `${i}${w} ${s}px 'Barlow Condensed', sans-serif`;
const std = (o) => lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, ...o }));
const lam = (o) => lit(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }));
const glow = (o = {}) => new THREE.MeshBasicMaterial({ vertexColors: true, ...o });

const wood = (base, dark, planks = 5) => canvasTex(512, 512, (g, w, h) => {
  const r = rng(planks * 9 + 1); for (let p = 0; p < planks; p++) {
    const y = p * h / planks, ph = h / planks; g.fillStyle = base; g.fillRect(0, y, w, ph); g.fillStyle = `rgba(0,0,0,${r() * .16})`; g.fillRect(0, y, w, ph);
    g.save(); g.beginPath(); g.rect(0, y, w, ph); g.clip(); g.strokeStyle = dark;
    for (let i = 0; i < 26; i++) { g.globalAlpha = .06 + r() * .17; g.lineWidth = .6 + r() * 2; const yy = y + r() * ph, a = r() * 5; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, yy + Math.sin(x / w * Math.PI * 2 + a) * 3 + Math.sin(x / w * Math.PI * 6 + a) * 1.5); g.stroke(); }
    g.restore(); g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y, w, 1.5); const x = r() * w; g.fillRect(x, y, 1.5, ph);
  }
}, { rep: true });
const noise = (base, spread, dots = 7000, size = 256, len = 2) => canvasTex(size, size, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rng(8); for (let i = 0; i < dots; i++) { const d = (r() - .5) * spread; g.fillStyle = d > 0 ? `rgba(255,255,255,${d})` : `rgba(0,0,0,${-d})`; g.fillRect(r() * w, r() * h, 1 + r(), 1 + r() * len); }
}, { rep: true });
const sky = (stops, extra) => canvasTex(1024, 512, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h * .56); stops.forEach(([a, c]) => l.addColorStop(a, c)); g.fillStyle = l; g.fillRect(0, 0, w, h); extra?.(g, w, h); });
function dome(tex, r = 60) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -10; return m; }
const cloud = (g, x, y, s, r, c) => { for (let i = 0; i < 16; i++) { const a = x + (r() - .5) * s * 3, b = y + (r() - .5) * s * .5, q = s * (.25 + r() * .4), d = g.createRadialGradient(a, b, 0, a, b, q); d.addColorStop(0, c); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(a - q, b - q, q * 2, q * 2); } };

function people(list, night, scale = 1) { // publik: små figurer som hoppar i skuggprogrammet
  const tex = canvasTex(128, 64, g => { for (const k of [0, 1]) { const x = 32 + k * 64; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - 15, 28, 30, 36, 9); g.fill(); g.fillStyle = k ? '#c98f68' : '#f0c6a0'; g.beginPath(); g.arc(x, 17, 10.5, 0, 7); g.fill(); g.fillStyle = k ? '#2a1c14' : '#6b4a26'; g.beginPath(); g.arc(x, 14, 11, Math.PI, 0); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); if (k) { g.moveTo(x - 12, 33); g.lineTo(x - 23, 10); g.moveTo(x + 12, 33); g.lineTo(x + 23, 10); } else { g.moveTo(x - 14, 34); g.lineTo(x - 20, 52); g.moveTo(x + 14, 34); g.lineTo(x + 20, 52); } g.stroke(); } });
  const g = new THREE.PlaneGeometry(.46 * scale, .46 * scale); g.translate(0, .23 * scale, 0);
  const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: .5, side: THREE.DoubleSide }), uT = { value: 0 }, uE = { value: 1 };
  m.onBeforeCompile = s => { s.uniforms.uT = uT; s.uniforms.uE = uE; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;uniform float uE;').replace('#include <uv_vertex>', '#include <uv_vertex>\nfloat ph=instanceMatrix[3][0]*7.3+instanceMatrix[3][2]*3.1;\n#ifdef USE_MAP\nvMapUv.x=vMapUv.x*.5+step(.5,fract(ph*1.7))*.5;\n#endif').replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.y+=abs(sin(uT*5.+ph))*${(.075 * scale).toFixed(4)}*uE;`); };
  const im = new THREE.InstancedMesh(g, m, list.length), r = rng(4), C = new THREE.Color(), pal = ['#e23b3b', '#ffd23f', '#2f7fd0', '#f4f4f0', '#ff8a2b', '#27ae72', '#1c2a52', '#e86a92'];
  list.forEach((p, i) => { im.setMatrixAt(i, mat4(p[0], p[1], p[2], 0, p[3])); im.setColorAt(i, C.set(pal[r() * pal.length | 0]).multiplyScalar(.75 + r() * .3)); }); im.frustumCulled = false; im.userData = { uT, uE }; return im;
}
const board = (words, bg, fg, w = 512, h = 64) => canvasTex(w, h, g => { const n = words.length; words.forEach((t, i) => { g.fillStyle = bg[i % bg.length]; g.fillRect(i * w / n, 0, w / n, h); g.fillStyle = fg[i % fg.length]; g.font = F(h * .72); g.textAlign = 'center'; g.fillText(t, (i + .5) * w / n, h * .77, w / n * .9); }); }, { rep: true });

const shared = t => { t.userData.shared = true; return t; };
const aoT = shared(canvasTex(8, 128, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(.6, 'rgba(0,0,0,.14)'); l.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = l; g.fillRect(0, 0, w, h); }));
const underT = shared(canvasTex(256, 160, (g, w, h) => { g.filter = 'blur(16px)'; g.fillStyle = 'rgba(0,0,0,.82)'; g.fillRect(34, 34, w - 68, h - 68); }));
const haloT = shared(canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.3, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }));
// Mörkare hörn och mjuk skugga under bordet. room = [bredd, djup, höjd, mitt i z] eller null utomhus
function ambient(G, room) {
  const flat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o }), b = new Builder({ ao: flat({ map: aoT }), un: flat({ map: underT }) });
  b.tex('un', TW * 1.5, TD * 1.6, 0, .012, 0, 0, -Math.PI / 2);
  if (room) {
    const [W, D, H, Z] = room, e = .012, pl = (w, h, m) => b.add('ao', new THREE.PlaneGeometry(w, h), '#fff', m);
    for (const s of [1, -1]) {
      pl(W, .7, mat4(0, .35, Z - s * (D / 2 - e), 0, s > 0 ? 0 : Math.PI)); pl(D, .7, mat4(-s * (W / 2 - e), .35, Z, 0, s * Math.PI / 2));
      pl(W, .8, mat4(0, .014, Z - s * (D / 2 - .4), -Math.PI / 2, s > 0 ? Math.PI : 0)); pl(D, .8, mat4(-s * (W / 2 - .4), .015, Z, -Math.PI / 2, -s * Math.PI / 2));
      pl(W, .5, mat4(0, H - .25, Z - s * (D / 2 - e), 0, s > 0 ? 0 : Math.PI, Math.PI)); pl(D, .5, mat4(-s * (W / 2 - e), H - .25, Z, 0, s * Math.PI / 2, Math.PI));
    }
  }
  const g = b.build(); g.children.forEach(m => m.renderOrder = 1); G.add(g);
}
// Sken runt lampor och neon: [x, y, z, storlek, färg, styrka]
function halos(G, list) {
  if (!list.length) return; const g = new THREE.BufferGeometry(), c = new THREE.Color(), at = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  at('position', list.flatMap(l => l.slice(0, 3)), 3); at('color', list.flatMap(l => { c.set(l[4]).multiplyScalar(l[5]); return [c.r, c.g, c.b]; }), 3); at('sz', list.map(l => l[3]), 1);
  const m = new THREE.PointsMaterial({ map: haloT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, size: 1 });
  m.onBeforeCompile = s => { s.uniforms.uZK = ZK; s.vertexShader = s.vertexShader.replace('uniform float size;', 'uniform float size;uniform float uZK;attribute float sz;').replace('gl_PointSize = size;', 'gl_PointSize = size*sz*uZK;'); };
  const p = new THREE.Points(g, m); p.userData.extra = true; p.frustumCulled = false; G.add(p);
}

function tableLegs(b, mat, col, ap) { for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(mat, col, .09, TABLE - .05, .09, x * (TW / 2 - .1), (TABLE - .05) / 2, z * (TD / 2 - .1)); b.box(mat, ap, TW - .1, .09, TD - .1, 0, TABLE - .09, 0); }

function gp(night) {
  const G = new THREE.Group(), r = rng(21), up = [];
  const M = { gräs: lam({ map: noise('#5e9a3f', .34, 12000, 256, 5) }), plan: lam({ map: canvasTex(2048, 1312, (g, w, h) => { // klippt gräs med ränder, slitna fläckar och fina strån
    const q = rng(4); for (let i = 0; i < 14; i++) { g.fillStyle = i & 1 ? '#66a544' : '#548d38'; g.fillRect(i * w / 14, 0, w / 14 + 1, h); }
    for (let i = 0; i < 130; i++) { const x = q() * w, y = q() * h, s = 50 + q() * 170, c = ['120,150,60', '40,92,34', '150,150,80'][q() * 3 | 0], l = g.createRadialGradient(x, y, 0, x, y, s); l.addColorStop(0, `rgba(${c},.22)`); l.addColorStop(1, `rgba(${c},0)`); g.fillStyle = l; g.fillRect(x - s, y - s, s * 2, s * 2); }
    for (let i = 0; i < 90000; i++) { g.fillStyle = ['rgba(30,70,22,.4)', 'rgba(160,205,96,.32)', 'rgba(70,120,40,.4)'][q() * 3 | 0]; g.fillRect(q() * w, q() * h, 1 + q(), 2 + q() * 5); }
  }, { aniso: 8 }) }), mark: lam({ map: canvasTex(512, 512, (g, w, h) => { // betongplattor med fogar, fläckar och däckspår
    const q = rng(6); g.fillStyle = '#92959a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(${q() < .5 ? '0,0,0' : '255,255,255'},.05)`; g.fillRect((i & 1) * 256, (i >> 1) * 256, 256, 256); }
    for (let i = 0; i < 14000; i++) { const d = (q() - .5) * .3; g.fillStyle = d > 0 ? `rgba(255,255,255,${d})` : `rgba(0,0,0,${-d})`; g.fillRect(q() * w, q() * h, 1.5, 1.5); }
    g.strokeStyle = 'rgba(40,42,48,.55)'; g.lineWidth = 3; for (const k of [0, 256]) { g.beginPath(); g.moveTo(k + 1, 0); g.lineTo(k + 1, h); g.moveTo(0, k + 1); g.lineTo(w, k + 1); g.stroke(); }
    g.strokeStyle = 'rgba(20,20,24,.16)'; g.lineWidth = 9; for (const o of [0, 34]) { g.beginPath(); g.moveTo(60 + o, 40); g.bezierCurveTo(120 + o, 200, 260 + o, 260, 330 + o, 470); g.stroke(); }
  }, { rep: true, aniso: 8 }) }), bas: lam({}), färg: std({ roughness: .5 }), skylt: lam({ map: board(['VARVET', 'SLADD & CO', 'GASOLIN', 'KURVA', 'TURBO TAGE'], ['#d3222a', '#f4f4f0', '#ffc21a', '#123a7a', '#1d1f23'], ['#fff', '#d3222a', '#151515', '#fff', '#ffc21a'], 1024, 48) }), glow: glow(), tak: new THREE.MeshBasicMaterial({ color: night ? '#2c3350' : '#aeb6be' }) };
  const b = new Builder(M);
  b.tex('mark', 60, 60, 0, 0, 0, 0, -Math.PI / 2, 4, '#ffffff'); b.tex('gräs', 60, 24, 0, .004, -22, 0, -Math.PI / 2, 1.5);
  // Plattformen som banan ligger på
  b.rbox('färg', '#e8eaec', TW + .12, .1, TD + .12, .03, 0, TABLE - .056, 0); b.box('färg', '#c3222a', TW + .06, .16, TD + .06, 0, TABLE - .19, 0); b.box('färg', '#23272c', TW - .3, TABLE - .26, TD - .3, 0, (TABLE - .26) / 2, 0);
  b.tex('plan', TW, TD, 0, TABLE, 0, 0, -Math.PI / 2);
  // Depån mellan bordet och läktarna: linjer, barriärer, däckstaplar, tält och teambilar
  for (const s of [-1, 1]) { b.box('färg', '#f4f4f0', 15, .004, .1, 0, .006, s * 3.1); b.box('färg', '#ffc21a', 15, .004, .06, 0, .006, s * 3.32); }
  for (let i = 0; i < 9; i++) b.box('färg', '#f4f4f0', .06, .004, 1.5, -6 + i * 1.5, .006, -4.1);
  for (let i = 0; i < 22; i++) b.rbox('färg', i & 1 ? '#f4f4f0' : '#c3222a', .66, .5, .22, .05, -7.35 + i * .7, .25, -5.6);
  for (const [x, z] of [[-6.4, -2.4], [6.4, -2.4], [-6.6, 2.2], [6.6, 2.2]]) for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) b.add('bas', new THREE.TorusGeometry(.2, .085, 7, 16), k === 1 ? '#e8e8e4' : '#1b1c1f', mat4(x, .09 + k * .16, z + i * .58, Math.PI / 2));
  for (const [x, c] of [[-4.7, '#1d4e9e'], [4.7, '#c3222a']]) { b.rbox('färg', c, 2.6, 1.25, 1, .08, x, 1, -4.5); b.box('färg', '#f4f4f0', 2.62, .16, 1.02, x, .85, -4.5); b.rbox('färg', '#f4f4f0', .75, 1, .96, .12, x + 1.75, .85, -4.5); b.box('färg', '#15181c', .1, .4, .8, x + 2.1, 1.08, -4.5); for (const o of [-1, -.6, 1.7]) for (const q of [-.42, .42]) b.cyl('bas', '#17181a', .21, .21, .16, x + o, .21, -4.5 + q, Math.PI / 2, 0, 16); }
  for (const [x, c] of [[-1.9, '#ffc21a'], [1.9, '#2f9e5a']]) { b.add('färg', new THREE.ConeGeometry(1.15, .55, 4), c, mat4(x, 1.72, -4.5, 0, Math.PI / 4)); for (const p of [-.78, .78]) for (const q of [-.78, .78]) b.cyl('bas', '#d5d9dc', .025, .025, 1.46, x + p, .73, -4.5 + q, 0, 0, 8); b.rbox('färg', '#23272c', 1.1, .5, .4, .04, x, .25, -4.4); }
  // Läktare runt om, hög bakom banan och lägre på sidorna
  const crowd = [], stand = (cx, cz, ry, len, rows, y0 = .5) => {
    const base = b.base.clone(); b.base = mat4(cx, 0, cz, 0, ry);
    for (let i = 0; i < rows; i++) { const y = y0 + i * .42, z = -i * .72; b.box('bas', i & 1 ? '#b9bec4' : '#cdd1d6', len, .42, .72, 0, y - .21, z); b.box('bas', i % 3 ? '#1d4e9e' : '#c3222a', len - .4, .05, .3, 0, y + .16, z - .1);
      for (let x = -len / 2 + .5; x < len / 2 - .4; x += .52) if (r() < .86 && Math.abs((x + len / 2) % 6 - 3) > .35) { const v = new THREE.Vector3(x + r() * .12, y + .02, z + .12).applyMatrix4(b.base); crowd.push([v.x, v.y, v.z, ry]); } }
    const top = y0 + rows * .42, zb = -rows * .72; b.box('bas', '#8d939a', len, top + 2.4, .25, 0, (top + 2.4) / 2, zb - .2); b.box('tak', '#fff', len + .6, .14, rows * .72 + 1, 0, top + 2.45, zb / 2, 0, -.07); b.box('färg', '#c3222a', len + .6, .4, .1, 0, top + 2.3, .55);
    for (let x = -len / 2; x <= len / 2; x += len / 5) b.box('bas', '#6d737a', .14, 2.6, .14, x, top + 1.1, zb * .72); b.tex('skylt', len, .5, 0, .28, .38, 0, 0); if (night) for (let x = -len / 2 + 1; x < len / 2; x += 2) b.box('glow', '#fff3d0', .9, .05, .16, x, top + 2.22, .3); b.base = base;
  };
  stand(0, -7.6, 0, 19, 9); stand(-9.6, -1.2, Math.PI / 2 - .12, 12, 7); stand(9.6, -1.2, -Math.PI / 2 + .12, 12, 7); stand(0, 9.5, Math.PI, 17, 5);
  // Depåbyggnad och strålkastarmaster
  for (const s of [-1, 1]) for (const z of [-7.4, 5.6]) { b.cyl('bas', '#aab0b6', .09, .15, 9, s * 7.6, 4.5, z, 0, 0, 10); b.base = mat4(s * 7.6, 9, z, 0, Math.atan2(-s, z > 0 ? -1 : 1)); b.box('bas', '#5a6067', 2.1, 1.1, .16, 0, .2, 0, 0, .35); for (let i = 0; i < 4; i++) for (const j of [0, 1]) b.box(night ? 'glow' : 'färg', night ? '#fffbe6' : '#eef1f3', .4, .4, .05, -.75 + i * .5, -.05 + j * .5, .12 + (.5 - j) * .16, 0, .35); b.base = new THREE.Matrix4(); }
  for (let i = 0; i < 26; i++) { const x = -5.6 + i * .46; b.box('färg', '#f4f4f0', .03, .3, .03, x, 6.95, -13.8); }
  const crowdM = people(crowd, night); G.add(b.build()); G.add(crowdM); up.push((t, e) => { crowdM.userData.uT.value = t; crowdM.userData.uE.value += (e - crowdM.userData.uE.value) * .04; });
  // Vimplar
  const fl = new Builder({ v: lam({ side: THREE.DoubleSide }) }), cs = ['#ffc21a', '#d3222a', '#2f7fd0', '#ffffff']; for (const [ax, az, bx, bz] of [[-7.6, -7.4, 7.6, -7.4], [-7.6, -7.4, -7.6, 5.6], [7.6, -7.4, 7.6, 5.6]]) for (let i = 1; i < 34; i++) { const t = i / 34, y = 7.2 - Math.sin(t * Math.PI) * 1.4, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.15, 0, 0, .15, 0, 0, 0, -.38, 0], 3)); g.computeVertexNormals(); fl.add('v', g, cs[i & 3], mat4(ax + (bx - ax) * t, y, az + (bz - az) * t, 0, ax === bx ? Math.PI / 2 : 0)); } G.add(fl.build());
  ambient(G, null); if (night) halos(G, [-1, 1].flatMap(s => [-7.4, 5.6].map(z => [s * 7.45, 9.1, z * .97, 5.5, '#fff0c8', .9])));
  G.add(dome(night ? sky([[0, '#050a1e'], [.6, '#12204a'], [1, '#4a3a6a']], (g, w, h) => { for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${r() * .8})`; g.fillRect(r() * w, r() * h * .45, 1.2, 1.2); } }) : sky([[0, '#2f7fd6'], [.7, '#8fc4ee'], [1, '#dcecf5']], (g, w, h) => { for (let i = 0; i < 11; i++) cloud(g, r() * w, h * (.2 + r() * .24), 34 + r() * 36, r, 'rgba(255,255,255,.55)'); g.fillStyle = '#4d7a4a'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * .492 - Math.sin(x / w * 12.566) * 6 - Math.sin(x / w * 37.7) * 3); g.lineTo(w, h); g.fill(); })));
  return { G, up, sun: night ? ['#b9ccff', 1.15, 3, 6, 3.4] : ['#fff1d6', 3.0, 3.2, 6, 3.4], hemi: night ? ['#7d92d8', '#2a2f3c', .75] : ['#cfe5ff', '#8d9280', 1.5], lamps: night ? [[-1.2, 3.2, -.7, '#fff2d2', .8], [1.2, 3.2, -.7, '#fff2d2', .8], [-1.2, 3.2, .8, '#fff2d2', .6], [1.2, 3.2, .8, '#fff2d2', .6]] : [], decor: 'gp', exp: night ? 1.05 : .95 };
}

function room(b, W, D, H, zc, wall, floorRep) { b.tex('golv', W, D, 0, 0, zc, 0, -Math.PI / 2, floorRep); b.tex('vägg', W, H, 0, H / 2, zc - D / 2, 0, 0, 0, wall); b.tex('vägg', W, H, 0, H / 2, zc + D / 2, Math.PI, 0, 0, wall); b.tex('vägg', D, H, -W / 2, H / 2, zc, Math.PI / 2, 0, 0, wall); b.tex('vägg', D, H, W / 2, H / 2, zc, -Math.PI / 2, 0, 0, wall); }

function arbetsrum(night) {
  const G = new THREE.Group(), r = rng(12), up = [], W = 7.4, D = 6.4, H = 2.75, Z = .1, back = Z - D / 2;
  const M = { golv: std({ map: wood('#a8784a', '#4a2c12', 7), roughness: .42, bumpMap: wood('#a8a8a8', '#303030', 7), bumpScale: 1.2 }), vägg: lam({ map: noise('#ffffff', .06) }), trä: std({ map: wood('#c79a63', '#6b4420', 3), roughness: .38, bumpMap: wood('#a8a8a8', '#303030', 3), bumpScale: 1 }), bas: std({ roughness: .7 }), metall: std({ roughness: .3, metalness: .9 }), matta: lam({ map: canvasTex(512, 384, g => { g.fillStyle = '#23445c'; g.fillRect(0, 0, 512, 384); g.strokeStyle = '#d9a441'; g.lineWidth = 9; g.strokeRect(20, 20, 472, 344); g.strokeStyle = '#b5432e'; g.lineWidth = 16; g.strokeRect(40, 40, 432, 304); g.fillStyle = '#e8dcc0'; for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { g.save(); g.translate(94 + i * 54, 88 + j * 52); g.rotate(.785); g.fillRect(-9, -9, 18, 18); g.restore(); } }) }), glow: glow(), tak: new THREE.MeshBasicMaterial({ color: night ? '#4a3f38' : '#d9d5cb' }) };
  const pic = (t, draw, w = 256, h = 256) => { M[t] = lam({ map: canvasTex(w, h, draw) }); };
  pic('ute', (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); (night ? [[0, '#0c1638'], [.65, '#3a3f78'], [1, '#d9784a']] : [[0, '#5aa7e6'], [1, '#d8ecf6']]).forEach(([a, c]) => l.addColorStop(a, c)); g.fillStyle = l; g.fillRect(0, 0, w, h); if (!night) for (let i = 0; i < 4; i++) cloud(g, r() * w, h * (.15 + r() * .3), 26, r, 'rgba(255,255,255,.6)'); for (let i = 0; i < 9; i++) { const x = i * 60 - 10, hh = 60 + r() * 60; g.fillStyle = night ? '#141a30' : ['#c96f4a', '#e2b86a', '#b5533c', '#d9d2c2'][i & 3]; g.fillRect(x, h - hh, 56, hh); g.fillStyle = night ? '#0d1122' : '#6a4a3e'; g.beginPath(); g.moveTo(x - 3, h - hh); g.lineTo(x + 28, h - hh - 22); g.lineTo(x + 59, h - hh); g.fill(); for (let a = 0; a < 3; a++) for (let c = 0; c < 4; c++) { g.fillStyle = night ? (r() < .5 ? '#ffd27a' : '#222a48') : '#e9f3f8'; g.fillRect(x + 8 + a * 16, h - hh + 8 + c * 22, 9, 13); } } }, 512, 256);
  M.ute = new THREE.MeshBasicMaterial({ map: M.ute.map, vertexColors: true });
  pic('affisch', (g, w, h) => { g.fillStyle = '#d9402e'; g.fillRect(0, 0, w, h); g.fillStyle = '#f7e9cf'; g.beginPath(); g.arc(w * .5, h * .42, w * .34, 0, 7); g.fill(); g.fillStyle = '#17324d'; g.beginPath(); g.moveTo(20, h * .62); g.quadraticCurveTo(w * .3, h * .36, w * .6, h * .42); g.lineTo(w * .93, h * .53); g.lineTo(w * .93, h * .62); g.fill(); g.fillStyle = '#111'; for (const x of [.24, .77]) { g.beginPath(); g.arc(w * x, h * .62, w * .09, 0, 7); g.fill(); } g.fillStyle = '#f7e9cf'; g.font = F(66); g.textAlign = 'center'; g.fillText('STORA PRISET', w / 2, h * .85, w * .88); }, 256, 340);
  pic('affisch2', (g, w, h) => { g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b4f8f'; for (let i = 0; i < 7; i++) { g.save(); g.translate(w / 2, h * .4); g.rotate(i * .9); g.fillRect(-9, 0, 18, h); g.restore(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, h * .4, 74, 0, 7); g.fill(); g.fillStyle = '#d9402e'; g.font = F(112); g.textAlign = 'center'; g.fillText('7', w / 2 - 6, h * .4 + 38); g.fillStyle = '#111'; g.font = F(54); g.fillText('FULL GAS', w / 2, h * .9); }, 256, 340);
  pic('skärm', (g, w, h) => { g.fillStyle = '#0f1b2b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#35c6ff'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); g.moveTo(50, 180); g.lineTo(200, 180); g.quadraticCurveTo(240, 180, 230, 140); g.quadraticCurveTo(220, 100, 170, 110); g.quadraticCurveTo(120, 120, 120, 70); g.quadraticCurveTo(110, 30, 60, 50); g.quadraticCurveTo(10, 80, 20, 140); g.closePath(); g.stroke(); g.fillStyle = '#ffc21a'; g.font = F(34); g.fillText('VARVTIDER', 270, 50); g.fillStyle = '#fff'; g.font = F(28, 600, ''); ['4,218', '4,304', '4,377', '4,512'].forEach((t, i) => g.fillText(`${i + 1}.  ${t}`, 270, 90 + i * 34)); }, 420, 236); M.skärm = new THREE.MeshBasicMaterial({ map: M.skärm.map, vertexColors: true });
  pic('hål', (g, w, h) => { g.fillStyle = '#b98d5b'; g.fillRect(0, 0, w, h); g.fillStyle = '#5f4022'; for (let x = 8; x < w; x += 16) for (let y = 8; y < h; y += 16) { g.beginPath(); g.arc(x, y, 1.9, 0, 7); g.fill(); } }, 256, 256);
  const b = new Builder(M); room(b, W, D, H, Z, night ? '#8fa3a0' : '#b9cbc4', 1.8); b.tex('tak', W, D, 0, H, Z, 0, Math.PI / 2); b.tex('matta', 4.6, 3.4, 0, .008, .15, 0, -Math.PI / 2);
  for (const s of [-1, 1]) { b.box('bas', '#f4f2ec', .03, .13, D, s * (W / 2 - .015), .065, Z); b.box('bas', '#f4f2ec', W, .13, .03, 0, .065, Z + s * (D / 2 - .015)); }
  // Arbetsbordet
  b.box('trä', '#fff', TW + .08, .05, TD + .08, 0, TABLE - .025, 0); tableLegs(b, 'trä', '#c9a57c', '#c9a57c'); b.tex('trä', TW + .08, TD + .08, 0, TABLE + .0006, 0, 0, -Math.PI / 2, 1.1);
  b.box('bas', '#1f5a4c', TW - .12, .002, TD - .12, 0, TABLE + .001, 0);
  // Fönster på höger vägg, bänk och hålskiva bakom banan
  b.tex('ute', 2.5, 1.35, W / 2 - .02, 1.6, .1, -Math.PI / 2); for (const z of [-1.18, -.02 - .3, .54, 1.38]) b.box('bas', '#fbfaf6', .06, 1.45, .06, W / 2 - .03, 1.6, z); for (const y of [.92, 1.6, 2.28]) b.box('bas', '#fbfaf6', .07, .06, 2.6, W / 2 - .03, y, .1); b.box('bas', '#fbfaf6', .24, .04, 2.7, W / 2 - .12, .9, .1);
  for (const [z, h, c] of [[-.8, .22, '#c9603c'], [-.5, .3, '#e8e0cf'], [.9, .26, '#3f6f8f']]) { b.cyl('bas', c, .075, .055, .13, W / 2 - .13, .985, z); for (let i = 0; i < 13; i++) { const a = i * 2.4; b.ball('bas', i & 1 ? '#3f7d3c' : '#5b9a48', .05, W / 2 - .13 + Math.cos(a) * .06, 1.07 + (i / 13) * h, z + Math.sin(a) * .06, 1.3, .45, .9, 7); } }
  b.box('trä', '#e9c79a', 4.6, .05, .62, -.5, .92, back + .33); for (const x of [-2.7, -.5, 1.7]) b.box('bas', '#33424c', .06, .9, .58, x, .45, back + .33); for (let i = 0; i < 3; i++) { b.box('bas', '#33424c', .95, .24, .56, -2.15, .17 + i * .27, back + .33); b.box('metall', '#cfd4d8', .3, .02, .02, -2.15, .22 + i * .27, back + .62); }
  b.tex('hål', 1.5, .95, -1.95, 1.62, back + .03); M.hål.map.wrapS = M.hål.map.wrapT = THREE.RepeatWrapping;
  for (let i = 0; i < 5; i++) { b.cyl('bas', ['#d9402e', '#2f7fd0', '#f2c230', '#2f9e5a', '#1d1f23'][i], .017, .015, .11, -2.55 + i * .1, 1.88, back + .06, 0, 0, 8); b.cyl('metall', '#c9ced2', .006, .006, .16 + i * .02, -2.55 + i * .1, 1.75, back + .06, 0, 0, 6); }
  for (let i = 0; i < 6; i++) { const x = -1.92 + i * .095, h = .34 - i * .035; b.box('metall', '#b8bec4', .024, h, .012, x, 1.86 - h / 2, back + .05); b.add('metall', new THREE.TorusGeometry(.024, .009, 6, 12, 4.4), '#b8bec4', mat4(x, 1.88, back + .05, 0, 0, 2.5)); }
  b.cyl('trä', '#d9b07a', .017, .02, .34, -2.35, 1.4, back + .06, 0, Math.PI / 2, 8); b.rbox('metall', '#6a7076', .05, .13, .05, .01, -2.17, 1.4, back + .06); b.box('metall', '#cfd4d8', .5, .1, .006, -1.62, 1.36, back + .05, 0, 0, .06); b.rbox('bas', '#d9402e', .13, .11, .04, .02, -1.34, 1.35, back + .05);
  b.rbox('bas', '#17191c', .88, .52, .04, .015, -.3, 1.36, back + .3); b.tex('skärm', .83, .47, -.3, 1.36, back + .322); b.cyl('bas', '#17191c', .02, .02, .2, -.3, 1.04, back + .27); b.box('bas', '#17191c', .28, .015, .2, -.3, .955, back + .3); b.rbox('bas', '#e9ebec', .44, .02, .14, .008, -.3, .957, back + .52);
  for (let i = 0; i < 4; i++) b.rbox('bas', ['#d9402e', '#2f7fd0', '#e8e0cf', '#f2c230'][i], .3 - i * .02, .055, .22, .008, .55 + (i & 1) * .02, .975 + i * .056, back + .33, i * .1); b.cyl('bas', '#e8e0cf', .042, .038, .1, .95, .995, back + .42); for (let i = 0; i < 6; i++) b.cyl('bas', ['#d9402e', '#f2c230', '#2f7fd0'][i % 3], .004, .004, .17, .95 + Math.cos(i) * .02, 1.08, back + .42 + Math.sin(i) * .02, Math.cos(i) * .12, Math.sin(i) * .15, 6);
  b.tex('affisch', .62, .82, -3.05, 1.62, back + .03 + .0); b.tex('affisch', .72, .96, -W / 2 + .02, 1.62, .9, Math.PI / 2); b.tex('affisch2', .72, .96, -W / 2 + .02, 1.62, -.05, Math.PI / 2);
  // Bokhylla
  const bx = 2.75; b.box('trä', '#e0bd8e', 1.3, 2.1, .03, bx, 1.05, back + .02); for (const x of [-.65, .65]) b.box('trä', '#e0bd8e', .035, 2.1, .32, bx + x, 1.05, back + .17); for (let s = 0; s < 6; s++) { const y = .06 + s * .405; b.box('trä', '#e0bd8e', 1.3, .03, .32, bx, y, back + .17); if (s < 5) for (let x = -.6; x < .56;) { if (r() < .1) { x += .13; continue; } const w = .022 + r() * .035, h = .2 + r() * .13; b.box('bas', ['#b5432e', '#23445c', '#d9a441', '#3f6f5a', '#e8dcc0', '#6a4a7a', '#1d1f23', '#c9603c'][r() * 8 | 0], w, h, .2, bx + x + w / 2, y + .015 + h / 2, back + .16, 0, 0, r() < .08 ? .12 : 0); x += w + .003; } }
  // Stol, golvlampa och soffa bakom spelaren
  b.rbox('bas', '#c9603c', 1.9, .4, .8, .1, -1.4, .3, Z + D / 2 - .55); b.rbox('bas', '#c9603c', 1.9, .5, .22, .1, -1.4, .66, Z + D / 2 - .2); for (const s of [-1, 1]) b.rbox('bas', '#b5533a', .24, .55, .8, .09, -1.4 + s * .95, .38, Z + D / 2 - .55); b.rbox('bas', '#e8dcc0', .42, .4, .14, .06, -1.95, .68, Z + D / 2 - .42, .2, -.25); b.rbox('bas', '#23445c', .42, .4, .14, .06, -.95, .68, Z + D / 2 - .42, -.2, -.25);
  // Skrivbordslampa på banbordet och taklampa
  for (const x of [-.75, .75]) { b.cyl('bas', '#1d1f23', .006, .006, .5, x, H - .25, -.1, 0, 0, 6); b.add('bas', new THREE.CylinderGeometry(.05, .24, .2, 24, 1, true), '#1f5a4c', mat4(x, H - .56, -.1)); b.ball('glow', night ? '#ffe2a6' : '#fff8e6', .055, x, H - .6, -.1); } M.bas.side = THREE.DoubleSide;
  if (night) { b.box('glow', '#ff8b3d', 4.5, .012, .012, -.5, 1.0 - .11, back + .62); }
  G.add(b.build({ cast: false, receive: true })); ambient(G, [W, D, H, Z]); halos(G, night ? [[-.75, H - .62, -.1, 1.1, '#ffcf87', .8], [.75, H - .62, -.1, 1.1, '#ffcf87', .8], [-.3, 1.36, back + .4, 1.3, '#4fb4e8', .22]] : []);
  return { G, up, sun: night ? ['#ffd9a0', 1.1, .4, 5, .9] : ['#fff0d8', 2.4, 4.4, 4.6, 1.1], hemi: night ? ['#c9b9b4', '#6a4a30', 1.0] : ['#eef4ff', '#a08262', 1.5], lamps: night ? [[-.75, H - .56, -.1, '#ffd394', 3.1], [.75, H - .56, -.1, '#ffd394', 3.1]] : [], decor: 'room', exp: night ? 1.05 : .95 };
}

function arkad(night) {
  const G = new THREE.Group(), r = rng(33), up = [], W = 10, D = 8.4, H = 3.3, Z = -.4, back = Z - D / 2, on = night ? 1 : .8;
  const carpet = canvasTex(512, 512, g => { g.fillStyle = '#1b1238'; g.fillRect(0, 0, 512, 512); const c = ['#ff3d9a', '#17d6d0', '#ffc21a', '#6a5cff', '#3ddc6a']; for (let i = 0; i < 90; i++) { g.save(); g.translate(20 + r() * 472, 20 + r() * 472); g.rotate(r() * 6); g.strokeStyle = g.fillStyle = c[i % 5]; g.lineWidth = 5; const k = i % 4; if (!k) { g.beginPath(); g.arc(0, 0, 11, 0, 5); g.stroke(); } else if (k === 1) { g.beginPath(); g.moveTo(-15, 0); g.lineTo(-5, -9); g.lineTo(5, 9); g.lineTo(15, 0); g.stroke(); } else if (k === 2) { g.beginPath(); g.moveTo(0, -11); g.lineTo(10, 8); g.lineTo(-10, 8); g.fill(); } else g.fillRect(-4, -4, 8, 8); g.restore(); } }, { rep: true });
  const M = { golv: lam({ map: carpet }), vägg: new THREE.MeshBasicMaterial({ vertexColors: true, map: canvasTex(512, 256, g => { const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, '#2a1a5e'); l.addColorStop(.6, '#3a1f78'); l.addColorStop(1, '#6a1f6e'); g.fillStyle = l; g.fillRect(0, 0, 512, 256); for (const [x, c] of [[60, 'rgba(255,61,154,.5)'], [256, 'rgba(23,214,208,.28)'], [450, 'rgba(255,61,154,.5)']]) { const q = g.createRadialGradient(x, 40, 0, x, 40, 170); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 512, 256); } g.strokeStyle = 'rgba(255,255,255,.05)'; for (let x = 0; x < 512; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } }) }), bas: std({ roughness: .45 }), svart: std({ roughness: .18, metalness: .3 }), glow: glow() };
  const b = new Builder(M); room(b, W, D, H, Z, night ? '#8a8a8a' : '#ffffff', 2.2); b.tex('vägg', W, D, 0, H, Z, 0, Math.PI / 2, 0, night ? '#3a3a3a' : '#777777');
  // Bord med ljuslist och rutnät
  b.rbox('svart', '#15131f', TW + .1, .09, TD + .1, .03, 0, TABLE - .047, 0); b.box('svart', '#1d1930', TW - .5, TABLE - .1, TD - .5, 0, (TABLE - .1) / 2, 0); const cy = '#17d6d0', pk = '#ff3d9a';
  for (const s of [-1, 1]) { b.box('glow', s > 0 ? pk : cy, TW + .09, .016, .012, 0, TABLE - .05, s * (TD / 2 + .05)); b.box('glow', s > 0 ? pk : cy, .012, .016, TD + .09, s * (TW / 2 + .05), TABLE - .05, 0); b.box('glow', s > 0 ? pk : cy, TW - .48, .02, .01, 0, .05, s * (TD / 2 - .245)); }
  const grid = canvasTex(256, 256, g => { g.fillStyle = '#1a1638'; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(126,112,255,.95)'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256); g.strokeStyle = 'rgba(23,214,208,.2)'; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke(); }, { rep: true }); M.nät = std({ map: grid, roughness: .22, metalness: .2 }); b.tex('nät', TW, TD, 0, TABLE + .001, 0, 0, -Math.PI / 2, .3);
  // Spelmaskiner med rörliga skärmar (en delad textur)
  const at = canvasTex(512, 128, () => {}), ag = at.image.getContext('2d'); at.generateMipmaps = false; at.minFilter = THREE.LinearFilter; ag.scale(.5, .5); const cols = ['#ff3d9a', '#17d6d0', '#ffc21a', '#6a5cff', '#3ddc6a', '#ff7a2b', '#35c6ff', '#e23b3b'], names = ['RYMDKURVA', 'KUBFALL', 'NEONRALLY', 'ORMEN', 'METEOR', 'BLOCKAD', 'TURBO 84', 'SPÖKJAKT'];
  M.sk = new THREE.MeshBasicMaterial({ map: at }); const marq = canvasTex(1024, 64, g => names.forEach((n, i) => { g.fillStyle = cols[i]; g.fillRect(i * 128, 0, 128, 64); g.fillStyle = '#12091f'; g.font = F(34); g.textAlign = 'center'; g.fillText(n, i * 128 + 64, 44, 116); })); M.mq = new THREE.MeshBasicMaterial({ map: marq });
  const quad = (mat, w, h, k, m) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, (k + u.getX(i)) / 8); b.add(mat, g, '#fff', m); };
  const cab = (x, z, ry, k) => {
    const o = b.base.clone(); b.base = o.clone().multiply(mat4(x, 0, z, 0, ry)); const c = cols[k];
    b.box('bas', '#1a1626', .66, .86, .62, 0, .43, 0); b.box('bas', '#1a1626', .66, 1.0, .34, 0, 1.34, -.14); b.box('bas', c, .025, 1.86, .74, -.345, .94, 0); b.box('bas', c, .025, 1.86, .74, .345, .94, 0); b.box('bas', '#26213a', .64, .06, .34, 0, .9, .24, 0, .18); quad('sk', .54, .46, k, new THREE.Matrix4().multiplyMatrices(b.base.clone().invert(), b.base).multiply(mat4(0, 1.25, .062, -.16)));
    b.box('bas', '#1a1626', .66, .22, .52, 0, 1.76, 0); quad('mq', .6, .17, k, mat4(0, 1.76, .264)); b.ball('glow', '#ff3b30', .024, -.17, .995, .28); b.cyl('bas', '#ddd', .007, .007, .07, -.17, .955, .28, 0, 0, 6); for (let i = 0; i < 3; i++) b.cyl('glow', cols[(k + i) % 5], .017, .017, .014, .04 + i * .07, .94, .27, .18, 0, 10); b.box('glow', c, .5, .01, .01, 0, .06, .315); b.box('glow', '#ff7a2b', .05, .07, .01, .1, .5, .313); b.box('glow', '#ff7a2b', .05, .07, .01, -.1, .5, .313); b.base = o;
  };
  for (let i = 0; i < 4; i++) { cab(-4.3 + i * .86, back + .5, .04, i); cab(1.75 + i * .86, back + .5, -.04, 7 - i); } for (let i = 0; i < 6; i++) { cab(-W / 2 + .5, -2.4 + i * .92, Math.PI / 2, (i + 3) % 8); cab(W / 2 - .5, -2.4 + i * .92, -Math.PI / 2, (i + 6) % 8); }
  // Neonskyltar och rör i taket
  const neon = (pts, c, m) => b.add('glow', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'catmullrom', .1), 40, .018, 6), c, m); for (let i = 0; i < 5; i++) { const z = back + 1 + i * 1.6; b.box('glow', i & 1 ? cy : pk, W - 1, .03, .03, 0, H - .06, z); }
  neon([[-1.1, 0], [-.6, 0], [-.35, .25], [.3, .25], [.6, 0], [1.1, 0]], pk, mat4(-3, 2.55, back + .04)); neon([[-.55, .02], [-.42, .14], [-.28, .02], [-.42, -.1], [-.55, .02]], cy, mat4(-3, 2.5, back + .05)); neon([[.28, .02], [.42, .14], [.55, .02], [.42, -.1], [.28, .02]], cy, mat4(-3, 2.5, back + .05)); neon([[-.3, .4], [.1, .4], [-.12, .05], [.24, .05], [-.2, -.4]], '#ffc21a', mat4(3, 2.6, back + .04));
  for (const s of [-1, 1]) { const m = canvasTex(512, 128, g => { g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, 512, 128); g.font = F(104); g.textAlign = 'center'; g.shadowColor = s > 0 ? pk : cy; g.shadowBlur = 18; g.fillStyle = '#fff'; g.fillText(s > 0 ? 'SPELA' : 'FULL GAS', 256, 98); g.fillText(s > 0 ? 'SPELA' : 'FULL GAS', 256, 98); }); const q = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .55), new THREE.MeshBasicMaterial({ map: m, transparent: true, depthWrite: false })); q.position.set(s * (W / 2 - .06), 2.6, -.2); q.rotation.y = -s * Math.PI / 2; G.add(q); }
  G.add(b.build({ receive: true }));
  ambient(G, [W, D, H, Z]); const hl = [];
  for (let i = 0; i < 4; i++) for (const [x, c] of [[-4.3 + i * .86, cols[i]], [1.75 + i * .86, cols[7 - i]]]) hl.push([x, 1.5, back + .85, 1.5, c, .3]);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) hl.push([s * (W / 2 - .85), 1.5, -2.4 + i * .92, 1.5, cols[(i + (s < 0 ? 3 : 6)) % 8], .3]);
  for (let i = -3; i <= 3; i++) hl.push([-3 + i * .36, 2.62, back + .1, .8, pk, .28]); hl.push([3, 2.6, back + .1, 1.4, '#ffc21a', .35]);
  for (const s of [-1, 1]) for (let i = -2; i < 3; i++) hl.push([s * (W / 2 - .1), 2.6, -.2 + i * .45, 1.1, s > 0 ? pk : cy, .3]);
  halos(G, night ? hl : hl.map(h => [...h.slice(0, 5), h[5] * .5]));
  let next = 0; const draw = t => { for (let k = 0; k < 8; k++) { const x = k * 128, q = rng((t * 3 | 0) * 9 + k); ag.fillStyle = ['#0b0620', '#041a24', '#1c1004', '#0c0a2a'][k & 3]; ag.fillRect(x, 0, 128, 256); ag.fillStyle = cols[(k + 2) % 8]; if (k % 3 === 0) { for (let i = 0; i < 22; i++) ag.fillRect(x + q() * 124, q() * 250, 3, 9); ag.beginPath(); ag.moveTo(x + 64 + Math.sin(t * 2 + k) * 40, 200); ag.lineTo(x + 46 + Math.sin(t * 2 + k) * 40, 236); ag.lineTo(x + 82 + Math.sin(t * 2 + k) * 40, 236); ag.fill(); } else if (k % 3 === 1) { for (let i = 0; i < 8; i++) for (let j = 0; j < 12; j++) if (q() < j / 13) { ag.fillStyle = cols[(i + j) % 8]; ag.fillRect(x + i * 16 + 1, 64 + j * 16 + 1, 14, 14); } } else { ag.fillStyle = '#2d2a55'; ag.beginPath(); ag.moveTo(x + 58, 110); ag.lineTo(x + 70, 110); ag.lineTo(x + 126, 256); ag.lineTo(x + 2, 256); ag.fill(); ag.fillStyle = '#ffc21a'; for (let i = 0; i < 6; i++) { const z = ((i + t * 3) % 6) / 6; ag.fillRect(x + 64 - z * 4, 110 + z * z * 146, z * 8, z * 16); } ag.fillStyle = cols[k]; ag.fillRect(x + 48 + Math.sin(t + k) * 14, 206, 32, 16); } ag.fillStyle = '#fff'; ag.font = F(26); ag.fillText(String((t * 40 | 0) * (k + 3) % 99990).padStart(5, '0'), x + 8, 34); } at.needsUpdate = true; };
  draw(1); up.push((t, e) => { if (t > next) { next = t + .5; draw(t); } });
  return { G, up, sun: night ? ['#b7a4ff', .75, 1, 5, 1.6] : ['#fff2e2', 2.1, 1, 5, 1.6], hemi: night ? ['#8a5cff', '#d03a86', .85] : ['#efe6ff', '#8f6aa8', 1.6], lamps: night ? [[-1.1, 2.7, 0, '#ff6ab4', 1.6], [1.1, 2.7, 0, '#4fe3df', 1.6]] : [], decor: 'arkad', exp: night ? 1.05 : .95 };
}

const DECOR = {
  gp(b, x, z, r) {
    const k = r(); if (k < .5) for (let i = 0; i < 5; i++) { const a = x + (r() - .5) * .2, c = z + (r() - .5) * .2, h = .06 + r() * .05; b.cyl('d', '#6b4a2c', .004, .006, h * .5, a, h * .25, c, 0, 0, 5); if (r() < .5) { b.ball('d', r() < .5 ? '#3f8a3a' : '#5aa246', h * .38, a, h * .72, c, 1, 1.05, 1, 8); b.ball('d', '#4c9440', h * .26, a + h * .2, h * .6, c + h * .1, 1, 1, 1, 7); } else for (let j = 0; j < 3; j++) b.cyl('d', '#2f6d3c', .001, h * (.36 - j * .08), h * .42, a, h * (.45 + j * .24), c, 0, 0, 7); }
    else if (k < .72) { b.box('d', '#eceff1', .2, .05, .1, x, .025, z); b.box('d', '#c3222a', .21, .006, .13, x, .053, z + .012); for (let i = 0; i < 4; i++) b.box('d', '#3a4650', .036, .034, .004, x - .072 + i * .048, .02, z + .05); b.box('d', '#9fb6c6', .12, .025, .06, x, .068, z - .01); }
    else if (k < .88) for (let i = 0; i < 3; i++) { const a = x - .07 + i * .07; b.cyl('d', ['#ffc21a', '#f4f4f0', '#2f7fd0'][i], .002, .034, .024, a, .05, z, 0, 0, 4, .78); b.box('d', '#ffffff', .042, .036, .042, a, .019, z); }
    else { for (let i = 0; i < 4; i++) { b.box('d', i & 1 ? '#c3222a' : '#f4f4f0', .19, .014, .025, x, .007 + i * .014, z + .04 - i * .025); for (let j = 0; j < 9; j++) { const a = x - .08 + j * .02; b.cyl('d', ['#ffc21a', '#2f7fd0', '#e23b3b', '#fff'][(i + j) % 4], .005, .005, .015, a, .022 + i * .014, z + .04 - i * .025, 0, 0, 6); b.ball('d', '#f0c6a0', .0042, a, .034 + i * .014, z + .04 - i * .025, 1, 1, 1, 6); } } }
  },
  room(b, x, z, r) {
    const k = r() * 6 | 0, a = r() * 3; if (k === 0) { b.cyl('d', '#f4f1e8', .042, .036, .09, x, .045, z, 0, 0, 20); b.cyl('d', '#3a2010', .038, .038, .002, x, .0895, z, 0, 0, 20); b.add('d', new THREE.TorusGeometry(.024, .006, 8, 16), '#f4f1e8', mat4(x + .046, .048, z)); }
    else if (k === 1) { b.box('d', '#23445c', .15, .012, .2, x, .006, z, a); b.box('d', '#f7f4ea', .142, .01, .192, x, .008, z, a); b.box('d', '#d9a441', .15, .003, .2, x, .015, z, a); b.cyl('d', '#f2c230', .004, .004, .16, x + .02, .021, z, Math.PI / 2, 0, 6, a + .6); }
    else if (k === 2) for (let i = 0; i < 7; i++) b.box('d', ['#d9402e', '#f2c230', '#2f7fd0', '#2f9e5a'][r() * 4 | 0], .032, .019, .016, x + (r() - .5) * .16, .0095, z + (r() - .5) * .16, r() * 3);
    else if (k === 3) { b.cyl('d', '#d9402e', .032, .032, .1, x, .05, z, 0, 0, 18); b.cyl('d', '#c9ced2', .026, .026, .012, x, .106, z, 0, 0, 18); b.box('d', '#f4f1e8', .002, .04, .05, x, .05, z + .02); b.cyl('d', '#e7c08a', .006, .006, .15, x + .07, .006, z, Math.PI / 2, 0, 8, .5); b.box('d', '#c9ced2', .01, .006, .03, x + .11, .006, z + .064, .5); }
    else if (k === 4) for (let i = 0; i < 3; i++) { b.cyl('d', '#2f7d3a', .001, .03, .08, x - .06 + i * .06, .055, z + (i & 1) * .05, 0, 0, 10); b.cyl('d', '#8a5a2c', .005, .005, .02, x - .06 + i * .06, .01, z + (i & 1) * .05, 0, 0, 6); }
    else { b.rbox('d', '#1d1f23', .078, .009, .155, .004, x, .005, z, a); b.box('d', '#5fb3e6', .07, .001, .14, x, .0101, z, a); }
  },
  arkad(b, x, z, r) {
    const c = ['#ff3d9a', '#17d6d0', '#ffc21a', '#6a5cff', '#3ddc6a'], k = r() * 4 | 0; if (k === 0) for (let i = 0; i < 4; i++) { const h = .05 + r() * .15, a = x - .08 + i * .053, q = z + (r() - .5) * .1; b.box('d', '#181430', .042, h, .042, a, h / 2, q); for (let j = 0; j < h / .02 - 1; j++) for (const s of [-.011, .011]) if (r() < .7) b.box('dg', c[(i + j) % 5], .009, .008, .043, a + s, .014 + j * .02, q); b.box('dg', c[i], .043, .002, .043, a, h, q); }
    else if (k === 1) for (let i = 0; i < 3; i++) b.add('dg', new THREE.TorusGeometry(.035 + i * .026, .0025, 6, 4), c[i], mat4(x, .004 + i * .03, z, Math.PI / 2, 0, .785));
    else if (k === 2) for (let i = 0; i < 12; i++) b.cyl('d', '#f2b72e', .012, .012, .003, x + (i > 6 ? (r() - .5) * .12 : 0), i > 6 ? .002 : .002 + i * .0032, z + (i > 6 ? (r() - .5) * .12 : 0), 0, 0, 14);
    else { b.box('d', '#ece8ff', .07, .07, .07, x, .035, z, r()); b.cyl('dg', c[1], .012, .012, .003, x, .071, z, 0, 0, 12); }
  },
};
// Utan bakgrund. I headsetet syns det riktiga rummet, så `bak` döljs där. På en skärm är den en tom studio.
function rum(night) {
  const G = new THREE.Group(), bak = new THREE.Group(), c = night ? ['#3a4152', '#20242e'] : ['#dfe3e6', '#aeb6bc'];
  bak.add(dome(canvasTex(16, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, c[0]); l.addColorStop(.5, c[1]); l.addColorStop(1, c[1]); g.fillStyle = l; g.fillRect(0, 0, w, h); }), 20));
  const golv = new THREE.Mesh(new THREE.CircleGeometry(19.9, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c[1] })); golv.position.y = TABLE - .004; bak.add(golv);
  const sk = new THREE.Mesh(new THREE.PlaneGeometry(TW + .4, TD + .4).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: night ? .3 : .38, depthWrite: false })); sk.position.y = TABLE + .0008; sk.receiveShadow = true;
  // Ram som visar hur stor plats banan får, syns bara när man bygger eller flyttar
  const b = new Builder({ ram: glow() }), y = TABLE + .003; for (const s of [-1, 1]) { b.box('ram', '#ffc21a', TW, .004, .014, 0, y, s * TD / 2); b.box('ram', '#ffc21a', .014, .004, TD, s * TW / 2, y, 0); } const ram = b.build(); ram.visible = false;
  G.add(bak, sk, ram);
  return { G, bak, ram, up: [], sun: night ? ['#b9c6ea', .6, 1, 5, 1.4] : ['#fff8ee', 2.4, 1, 5, 1.4], hemi: night ? ['#7584a8', '#3a3846', .9] : ['#ffffff', '#b9b2a8', 1.5], lamps: [], decor: '', exp: 1 };
}
export function buildDecor(kind, T) {
  if (!DECOR[kind]) return new THREE.Group();
  const b = new Builder({ d: lit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false })), dg: glow() });
  for (const [x, z, s] of freeCells(T)) { const r = rng(s * 77 + 5); if (r() < .82) DECOR[kind](b, x, z, r); } const G = b.build({ cast: true, receive: true }); if (kind === 'gp') G.add(tufts(T)); return G;
}
function tufts(T) { // grästuvor längs banan, ett enda ritanrop
  const g = new THREE.BufferGeometry(), P = [], C = [], I = [], N = [], r = rng(91), at = [];
  for (let i = 0; i < 5; i++) { const a = i * 2.51, x = Math.cos(a) * .004, z = Math.sin(a) * .004, w = .0016, h = .009 + (i % 3) * .003, n = i * 3; P.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x * 2, h, z * 2); C.push(.5, .62, .4, .5, .62, .4, .95, 1, .75); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0); I.push(n, n + 1, n + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
  const near = (x, z) => { let m = 9; for (let i = 0; i < T.N; i += 4) { const p = T.P[i]; m = Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2); } return Math.sqrt(m); };
  for (let i = 0; i < 9000 && at.length < 3200; i++) { const x = (r() - .5) * (TW - .06) / T.k, z = (r() - .5) * (TD - .06) / T.k, d = near(x, z), e = T.road / 2 + .032; if (d > e && r() < Math.exp(-(d - e) * 4) + .12) at.push([x, z]); }
  const im = new THREE.InstancedMesh(g, lit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), at.length), c = new THREE.Color();
  at.forEach(([x, z], i) => { im.setMatrixAt(i, mat4(x, .001, z, 0, r() * 6, 0, .7 + r() * .8)); im.setColorAt(i, c.setHSL(.24 + r() * .06, .5, .26 + r() * .14)); }); im.receiveShadow = true; im.frustumCulled = false; im.userData.extra = true; return im;
}
export function buildEnv(id, night) {
  const e = { gp, arbetsrum, arkad, rum }[id](night); LIT.uLC.value.forEach((c, i) => { const l = e.lamps[i]; if (l) { c.set(l[3]).multiplyScalar(l[4]); LIT.uLP.value[i].set(l[0], l[1], l[2], .72); } else c.setRGB(0, 0, 0); });
  e.dispose = () => { e.G.removeFromParent(); e.G.traverse(o => { o.geometry?.dispose(); if (o.material) { if (!o.material.map?.userData.shared) o.material.map?.dispose(); o.material.bumpMap?.dispose(); o.material.dispose(); } }); }; return e;
}
