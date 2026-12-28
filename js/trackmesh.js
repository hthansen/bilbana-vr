import * as THREE from 'three';
import { Builder, canvasTex, lit, rng, mat4 } from './geo.js';
import { ROAD, LANE, LEVEL, LINE, CELL, GW, GH, PIECES } from './track.js';
export const DECK = .009; // vägbanans höjd över bordet
const asphalt = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8d8f92'; g.fillRect(0, 0, w, h); const r = rng(3);
  for (let i = 0; i < 9000; i++) { const v = 95 + r() * 110 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},.5)`; g.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); }
}, { rep: true });
const M = {
  road: lit(new THREE.MeshStandardMaterial({ map: asphalt, vertexColors: true, roughness: .78 })),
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
      const j = T.closed ? k % N : Math.min(k, N - 1), p = T.P[j], rx = -Math.sin(p.a), rz = Math.cos(p.a), wrapFix = T.closed && k >= N && T.odd ? -1 : 1, n = this.p.length / 3, s = p.s + (k >= N ? T.L : 0);
      for (const f of [fa, fb]) { const [o, h] = f(p, wrapFix, k); this.p.push(p.x + rx * o, p.y + h, p.z + rz * o); C.set(typeof col === 'function' ? col(p, k, o) : col); this.c.push(C.r, C.g, C.b); this.u.push(s / .16, o / .16); }
      if (prev >= 0) this.i.push(prev, prev + 1, n, n, prev + 1, n + 1); prev = n; if (k >= i1) break;
    }
  }
  mesh(mat, recv = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = recv; return m;
  }
}
export function buildTrack(T, theme) {
  const G = new THREE.Group(), N = T.N, end = T.closed ? N : N - 1, W = ROAD / 2, road = new Strip(), paint = new Strip(), rail = new Strip(), slot = new Strip();
  if (end < 2) return G;
  const K = T.P.map((_, i) => { let m = 0; for (let j = -5; j <= 5; j++) m = Math.max(m, Math.abs(T.P[T.closed ? (i + j + N) % N : Math.max(0, Math.min(N - 1, i + j))].k)); return m; });
  const base = new THREE.Color(theme.road || '#6d7075'), tmp = new THREE.Color();
  const shade = (p, k, o) => { const near = Math.exp(-Math.pow((Math.abs(o) - Math.abs(p.w) * LANE) / .014, 2)), kk = Math.min(1, K[k % N] / 5); return tmp.copy(base).multiplyScalar(1 - near * (.18 + .38 * kk)); };
  const cuts = [-W, -.056, -LANE, -.024, 0, .024, LANE, .056, W];
  for (let q = 0; q < 8; q++) road.add(T, 0, end, () => [cuts[q], DECK], () => [cuts[q + 1], DECK], shade, 2);
  // Kantlinjer, sidor och undersida
  for (const s of [1, -1]) {
    paint.add(T, 0, end, () => [s * (W - .008), DECK + .0004], () => [s * (W - .0045), DECK + .0004], '#f2f2ee', 2);
    paint.add(T, 0, end, () => [s * W, DECK], p => [s * W, p.y > .012 ? DECK - .014 : -.001 - p.y], '#2b2e33', 2);
  }
  paint.add(T, 0, end, () => [-W, DECK - .014], () => [W, DECK - .014], '#1c1e21', 4);
  for (const sd of [1, -1]) {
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
    for (let i = r.a; i < r.b; i += 9) { const p = T.P[i], hh = p.y > .012 ? h + .012 : h + DECK; posts.box('paint', '#8b9096', .003, hh, .003, p.x - Math.sin(p.a) * o * 1.015, p.y + DECK + h - hh / 2, p.z + Math.cos(p.a) * o * 1.015, -p.a); }
  }
  // Låga räcken på broar och ramper, samt pelare
  const lower = new Set(); T.used.forEach((_, c) => { if (c.endsWith(',0')) lower.add(c.slice(0, -2)); });
  let last = -99;
  for (let i = 0; i < end; i++) {
    const p = T.P[i]; if (p.y < .02) continue;
    if (i - last < 13) continue; last = i;
    for (const s of [1, -1]) { const x = p.x - Math.sin(p.a) * s * W * .8, z = p.z + Math.cos(p.a) * s * W * .8, c = Math.round(x / CELL + (GW - 1) / 2) + ',' + Math.round(z / CELL + (GH - 1) / 2), pc = T.pieces.find(q => i >= q.i0 && i < q.i1);
      if (PIECES[pc.k].up || !lower.has(c)) posts.cyl('paint', theme.pillar || '#c9ccd0', .005, .007, p.y - .004, x, p.y / 2 - .001, z, 0, 0, 8); }
  }
  for (const pc of T.pieces) if (pc.st.lv || PIECES[pc.k].up) for (const s of [1, -1]) paint.add(T, pc.i0, Math.min(end, pc.i1), () => [s * (W + .001), DECK + .012], () => [s * (W + .001), DECK + .007], theme.accent, 3);
  G.add(road.mesh(M.road), paint.mesh(M.paint), rail.mesh(M.rail, false), slot.mesh(M.slot, false));
  // Mållinje och startport
  const p0 = T.P[T.idx(LINE)], line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD - .018, .022), new THREE.MeshStandardMaterial({ map: checker, roughness: .7 }));
  line.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - p0.a); line.position.set(p0.x, DECK + .0005 + p0.y, p0.z); line.receiveShadow = true;
  if (T.P[N - 1].s > LINE) {
    G.add(line); const g = new Builder(M); g.base = mat4(p0.x + Math.cos(p0.a) * .012, 0, p0.z + Math.sin(p0.a) * .012, 0, Math.PI / 2 - p0.a);
    for (const s of [1, -1]) { g.box('paint', '#23272c', .007, .088, .007, s * (W + .014), .044, 0); g.box('paint', '#23272c', .02, .004, .024, s * (W + .014), .002, 0); }
    g.box('paint', theme.accent, ROAD + .04, .021, .009, 0, .094, 0); g.box('paint', '#101215', .092, .014, .004, 0, .094, -.0055); G.add(g.build({ receive: true }));
    G.userData.lamps = [0, 1, 2, 3, 4].map(i => { const m = new THREE.Mesh(new THREE.CircleGeometry(.0052, 14), new THREE.MeshBasicMaterial({ color: '#2a0f10' })); m.position.set((i - 2) * .0165, .094, -.0078).applyMatrix4(g.base); m.rotation.y = -Math.PI / 2 - p0.a; G.add(m); return m; });
  }
  const pg = posts.build({ receive: true }); G.add(pg); G.traverse(o => { if (o.isMesh && o.material !== M.slot && o.material !== M.rail) o.castShadow = true; });
  return G;
}
export function disposeTrack(g) { g.removeFromParent(); g.traverse(o => o.geometry?.dispose()); }

// Lediga rutor där miljön kan ställa dekor
export function freeCells(T) {
  const o = []; for (let x = 0; x < GW; x++) for (let z = 0; z < GH; z++) if (!T.used.has(`${x},${z},0`) && !T.used.has(`${x},${z},1`)) o.push([(x - (GW - 1) / 2) * CELL, (z - (GH - 1) / 2) * CELL, x * 31 + z * 7]); return o;
}
