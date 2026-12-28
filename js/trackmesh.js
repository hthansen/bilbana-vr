import * as THREE from 'three';
import { Builder, canvasTex, lit, rng, mat4 } from './geo.js';
import { LANE, LINE, SIDES, PIECES } from './track.js';
export const DECK = .009; // vägbanans höjd över bordet
const asphalt = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#8d8f92'; g.fillRect(0, 0, w, h); const r = rng(3);
  for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, q = 30 + r() * 80, v = r() < .5 ? '40,42,46' : '190,190,188'; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const l = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q); l.addColorStop(0, `rgba(${v},.13)`); l.addColorStop(1, `rgba(${v},0)`); g.fillStyle = l; g.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); } }
  for (let i = 0; i < 30000; i++) { const v = 95 + r() * 110 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},.5)`; g.fillRect(r() * w, r() * h, 1 + r() * 1.7, 1 + r() * 1.7); }
  for (let i = 0; i < 1500; i++) { g.fillStyle = r() < .6 ? 'rgba(235,235,230,.55)' : 'rgba(25,26,30,.6)'; g.beginPath(); g.arc(r() * w, r() * h, .7 + r() * 1.3, 0, 7); g.fill(); }
}, { rep: true, aniso: 8 });
const bump = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 7000; i++) { const v = 60 + r() * 140 | 0; g.fillStyle = `rgba(${v},${v},${v},.7)`; g.beginPath(); g.arc(r() * w, r() * h, .8 + r() * 1.5, 0, 7); g.fill(); } }, { rep: true, srgb: false });
const aoTex = canvasTex(4, 64, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(0,0,0,.62)'); l.addColorStop(.35, 'rgba(0,0,0,.24)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); });
const aoMat = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
const M = {
  road: lit(new THREE.MeshStandardMaterial({ map: asphalt, bumpMap: bump, bumpScale: 1.1, vertexColors: true, roughness: .72 })),
  paint: lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide })),
  rail: new THREE.MeshStandardMaterial({ color: '#d5d9dc', metalness: .95, roughness: .28 }),
  slot: new THREE.MeshBasicMaterial({ color: '#050506' }),
};
const checker = canvasTex(64, 16, g => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) & 1 ? '#111' : '#f4f4f4'; g.fillRect(x * 4, y * 4, 4, 4); } });

class Strip { // band längs banan mellan två sidlägen, med egna höjder
  constructor() { this.p = []; this.c = []; this.u = []; this.i = []; }
  add(T, i0, i1, fa, fb, col, step = 1) {
    const N = T.N, C = new THREE.Color(); let prev = -1;
    for (let k = i0; ; k = Math.min(i1, k + step)) {
      const j = T.closed ? k % N : Math.min(k, N - 1), p = T.P[j], r = p.r, up = p.u, wrapFix = T.closed && k >= N && T.odd ? -1 : 1, n = this.p.length / 3, s = p.s + (k >= N ? T.L : 0);
      for (const f of [fa, fb]) { const [o, h] = f(p, wrapFix, k); this.p.push(p.x + r[0] * o + up[0] * h, p.y + r[1] * o + up[1] * h, p.z + r[2] * o + up[2] * h); C.set(typeof col === 'function' ? col(p, k, o) : col); this.c.push(C.r, C.g, C.b); this.u.push(s / .16, o / .16); }
      if (prev >= 0) this.i.push(prev, prev + 1, n, n, prev + 1, n + 1); prev = n; if (k >= i1) break;
    }
  }
  mesh(mat, recv = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = recv; return m;
  }
}
export function buildTrack(T, theme) {
  const G = new THREE.Group(), N = T.N, end = T.closed ? N : N - 1, ROAD = T.road, W = ROAD / 2, CELL = T.cell, GW = T.gw, GH = T.gh, lanes = SIDES.slice(0, T.n), road = new Strip(), paint = new Strip(), rail = new Strip(), slot = new Strip();
  if (end < 2) return G;
  const K = T.P.map((_, i) => { let m = 0; for (let j = -5; j <= 5; j++) m = Math.max(m, Math.abs(T.P[T.closed ? (i + j + N) % N : Math.max(0, Math.min(N - 1, i + j))].k)); return m; });
  const base = new THREE.Color(theme.road || '#6d7075'), tmp = new THREE.Color();
  const shade = (p, k, o) => { const ao = Math.abs(o), lo = Math.abs(p.w) * LANE, near = Math.exp(-Math.pow((T.n > 2 && ao > lo * 2 ? ao - lo * 3 : ao - lo) / .014, 2)), kk = Math.min(1, K[k % N] / 5); return tmp.copy(base).multiplyScalar(1 - near * (.18 + .38 * kk)); };
  const half = T.n > 2 ? [0, .024, LANE, .056, .104, .12, .136, W] : [0, .024, LANE, .056, W], cuts = [...half.slice(1).reverse().map(v => -v), ...half];
  for (let q = 0; q < cuts.length - 1; q++) road.add(T, 0, end, () => [cuts[q], DECK], () => [cuts[q + 1], DECK], shade, 2);
  // Kantlinjer, sidor och undersida
  for (const s of [1, -1]) {
    paint.add(T, 0, end, () => [s * (W - .008), DECK + .0004], () => [s * (W - .0045), DECK + .0004], '#f2f2ee', 2);
    paint.add(T, 0, end, () => [s * W, DECK], p => [s * W, p.lp ? Math.max(DECK - .014, -.001 - p.y) : p.y - p.gnd > .012 ? DECK - .014 : p.gnd - .001 - p.y], '#2b2e33', 2);
  }
  paint.add(T, 0, end, p => [-W, p.lp ? Math.max(DECK - .014, .0004 - p.y) : DECK - .014], p => [W, p.lp ? Math.max(DECK - .014, .0004 - p.y) : DECK - .014], (p, k) => p.lp ? (k / 8 & 1 ? theme.accent : '#eef0f1') : '#1c1e21', 2);
  for (const sd of lanes) {
    slot.add(T, 0, end, (p, f) => [sd * p.w * f * LANE - .0016, DECK + .0006], (p, f) => [sd * p.w * f * LANE + .0016, DECK + .0006], '#000', 2);
    for (const e of [1, -1]) rail.add(T, 0, end, (p, f) => [sd * p.w * f * LANE + e * .0062 - .0013, DECK + .0009], (p, f) => [sd * p.w * f * LANE + e * .0062 + .0013, DECK + .0009], '#fff', 2);
  }
  // Curbs i kurvorna och räcke på utsidan
  const kerb = theme.kerb || ['#d3222a', '#f4f4f0'], stripe = (p, k) => kerb[(k / 3 | 0) & 1], posts = new Builder(M);
  let run = null; const runs = [];
  for (let i = 0; i <= end; i++) { const p = T.P[i % N], sg = i < end && Math.abs(p.k) > .9 && Math.abs(p.w) > .97 ? Math.sign(p.k) : 0; if (run && run.s !== sg) { run.b = i; if (run.b - run.a > 8) runs.push(run); run = null; } if (sg && !run) run = { s: sg, a: i }; }
  for (const r of runs) {
    for (const s of [1, -1]) for (let i = r.a; i < r.b; i += 3) paint.add(T, i, Math.min(r.b, i + 3), () => [s * W, DECK + .0002], () => [s * (W + .0085), DECK - .003], stripe(0, i), 3);
    const o = -r.s * (W + .012), h = .021;
    paint.add(T, r.a, r.b, () => [o, DECK + h], () => [o, DECK + h - .009], (p, k) => (k / 12 | 0) & 1 ? theme.accent : '#eef0f1', 2);
    for (let i = r.a; i < r.b; i += 9) { const p = T.P[i], hh = p.y - p.gnd > .012 ? h + .012 : h + DECK; posts.box('paint', '#8b9096', .003, hh, .003, p.x - Math.sin(p.a) * o * 1.015, p.y + DECK + h - hh / 2, p.z + Math.cos(p.a) * o * 1.015, -p.a); }
  }
  // Låga räcken på broar och ramper, samt pelare
  const lower = new Map(); T.used.forEach((_, c) => { const [x, z, l] = c.split(','), q = x + ',' + z; lower.set(q, Math.min(lower.get(q) ?? 99, +l)); });
  let last = -99;
  for (let i = 0; i < end; i++) {
    const p = T.P[i]; if (p.y - p.gnd < .02 || p.lp) continue;
    if (i - last < 13 + p.y * 14) continue; last = i;
    for (const s of [1, -1]) { const x = p.x - Math.sin(p.a) * s * W * .8, z = p.z + Math.cos(p.a) * s * W * .8, c = Math.round(x / CELL + (GW - 1) / 2) + ',' + Math.round(z / CELL + (GH - 1) / 2), pc = T.pieces.find(q => i >= q.i0 && i < q.i1);
      if (!(lower.get(c) < Math.floor(p.y / T.lh - .02))) posts.cyl('paint', theme.pillar || '#c9ccd0', .005 + p.y * .003, .007 + p.y * .006, p.y - .004, x, p.y / 2 - .001, z, 0, 0, 8); }
  }
  for (const pc of T.pieces) if (PIECES[pc.k].loop) { // stativ som håller loopen
    const P = T.P.slice(pc.i0, pc.i1), at = t => P.reduce((a, b) => Math.abs(b.lp - t) < Math.abs(a.lp - t) ? b : a), m = [at(.25), at(.5), at(.75)], top = m[1], h = top.y + .03, sd = Math.sign(PIECES[pc.k].r);
    for (const [q, e] of [[m[0], 1], [m[2], -1]]) { const fx = Math.cos(q.a), fz = Math.sin(q.a), x = q.x + fx * e * .02 - Math.sin(q.a) * W * 1.12 * sd * e, z = q.z + fz * e * .02 + Math.cos(q.a) * W * 1.12 * sd * e; posts.cyl('paint', theme.pillar || '#c9ccd0', .006, .008, h, x, h / 2, z, 0, 0, 10); posts.cyl('paint', theme.pillar || '#c9ccd0', .02, .024, .004, x, .002, z, 0, 0, 14); const dx = top.x - x, dz = top.z - z, l = Math.hypot(dx, dz); posts.box('paint', theme.accent, l + .012, .008, .012, x + dx / 2, h, z + dz / 2, -Math.atan2(dz, dx)); }
  }
  for (const pc of T.pieces) if (pc.st.lv || PIECES[pc.k].up || PIECES[pc.k].loop) for (const s of [1, -1]) paint.add(T, pc.i0, Math.min(end, pc.i1), () => [s * (W + .001), DECK + .012], () => [s * (W + .001), DECK + .007], theme.accent, 3);
  // Mjuk kontaktskugga där banan möter bordet
  { const P = [], U = [], I = []; for (const s of [1, -1]) for (let i = 0; i < end; i += 2) { const a = T.P[i], b = T.P[Math.min(i + 2, end) % N]; if (a.lp || b.lp) continue; const ay = a.y - a.gnd, hi = Math.max(0, 1 - ay / .09); if (hi <= 0) continue; const n = P.length / 3, wd = .022 + ay * .35; for (const p of [a, b]) for (const [o, v] of [[W - .004, 1 - (1 - hi) * .5], [W + wd, 0]]) { P.push(p.x + p.r[0] * s * o, p.gnd + .0035, p.z + p.r[2] * s * o); U.push(.5, v); } I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const m = new THREE.Mesh(g, aoMat); m.renderOrder = 1; m.userData.noShadow = true; G.add(m); }
  G.add(road.mesh(M.road), paint.mesh(M.paint), rail.mesh(M.rail, false), slot.mesh(M.slot, false));
  // Mållinje och startport
  const p0 = T.P[T.idx(LINE)], line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD - .018, .022), new THREE.MeshStandardMaterial({ map: checker, roughness: .7 }));
  line.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - p0.a); line.position.set(p0.x, DECK + .0005 + p0.y, p0.z); line.receiveShadow = true;
  if (T.P[N - 1].s > LINE) {
    G.add(line); const g = new Builder(M); g.base = mat4(p0.x + Math.cos(p0.a) * .012, 0, p0.z + Math.sin(p0.a) * .012, 0, Math.PI / 2 - p0.a);
    for (const s of [1, -1]) { g.box('paint', '#23272c', .007, .088, .007, s * (W + .014), .044, 0); g.box('paint', '#23272c', .02, .004, .024, s * (W + .014), .002, 0); }
    g.box('paint', theme.accent, ROAD + .04, .021, .009, 0, .094, 0); g.box('paint', '#101215', .092, .014, .004, 0, .094, -.0055); G.add(g.build({ receive: true }));
    G.userData.lamps = [0, 1, 2, 3, 4].map(i => { const m = new THREE.Mesh(new THREE.CircleGeometry(.0052, 14), new THREE.MeshBasicMaterial({ color: '#2a0f10' })); m.position.set((2 - i) * .0165, .094, -.0078).applyMatrix4(g.base); m.rotation.y = -Math.PI / 2 - p0.a; G.add(m); return m; });
  }
  const pg = posts.build({ receive: true }); G.add(pg); G.traverse(o => { if (o.isMesh && !o.userData.noShadow && o.material !== M.slot && o.material !== M.rail) o.castShadow = true; });
  return G;
}
export function disposeTrack(g) { g.removeFromParent(); g.traverse(o => o.geometry?.dispose()); }

// Lediga rutor där miljön kan ställa dekor
export function freeCells(T) {
  const o = []; const { gw, gh, cell } = T; for (let x = 0; x < gw; x++) for (let z = 0; z < gh; z++) if (![0, 1, 2, 3].some(l => T.used.has(`${x},${z},${l}`))) o.push([(x - (gw - 1) / 2) * cell, (z - (gh - 1) / 2) * cell, x * 31 + z * 7]); return o;
}
