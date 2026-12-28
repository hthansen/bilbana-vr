// Banan: bitar på ett rutnät, mittlinje, spår, färdiga banor, automatisk stängning.
export const CELL = 0.3, LEVEL = 0.1, LANE = 0.04, MAXLV = 20;
// Rutnätet: liten yta eller stor (def.g). Fler än två bilar (def.n) ger fyra spår, bredare väg och större rutor.
export const dims = def => def.g ? [15, 9] : [10, 6], cellOf = def => def.n > 2 ? .45 : CELL, roadOf = def => def.n > 2 ? .332 : .172;
export const SIDES = [1, -1, 3, -3];    // bilarnas spår: antal LANE från mitten
export const LINE = 0.24;               // mållinjens läge på första biten
const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];

// f = framåt, r = åt höger, turn = ny riktning, up = höjdändring (i rutor resp. nivåer)
export const PIECES = {
  s: { name: 'Rak', f: 1, r: 0, turn: 0 },
  x: { name: 'Spårbyte', f: 2, r: 0, turn: 0, swap: true },
  l: { name: 'Snäv vänster', f: .5, r: -.5, turn: -1 },
  r: { name: 'Snäv höger', f: .5, r: .5, turn: 1 },
  L: { name: 'Vänster', f: 1.5, r: -1.5, turn: -1 },
  R: { name: 'Höger', f: 1.5, r: 1.5, turn: 1 },
  G: { name: 'Vid vänster', f: 2.5, r: -2.5, turn: -1 },
  H: { name: 'Vid höger', f: 2.5, r: 2.5, turn: 1 },
  c: { name: 'S-kurva vänster', f: 2, r: -1, turn: 0 },
  d: { name: 'S-kurva höger', f: 2, r: 1, turn: 0 },
  o: { name: 'Loop vänster', f: 2, r: -1, turn: 0, loop: true },
  q: { name: 'Loop höger', f: 2, r: 1, turn: 0, loop: true },
  u: { name: 'Uppför', f: 2, r: 0, turn: 0, up: 1 },
  n: { name: 'Nedför', f: 2, r: 0, turn: 0, up: -1 },
  U: { name: 'Brant uppför', f: 2, r: 0, turn: 0, up: 3 },
  N: { name: 'Brant nedför', f: 2, r: 0, turn: 0, up: -3 },
};
export const LOOP_R = .13;              // loopens radie i meter
const smooth = t => t * t * (3 - 2 * t);
const smoother = t => t * t * t * (t * (6 * t - 15) + 10);

// Punkt på biten i bitens egna koordinater (rutor): framåt, höger, höjd, spårläge
function local(p, t) {
  if (p.turn) {
    const R = Math.abs(p.r), a = t * Math.PI / 2;
    return [R * Math.sin(a), Math.sign(p.r) * R * (1 - Math.cos(a)), 0, 1];
  }
  return [p.f * t, p.r * smoother(t), (p.up || 0) * t, p.swap ? 1 - 2 * smooth(t) : 1];
}
const plen = p => p.turn ? Math.abs(p.r) * Math.PI / 2 : Math.hypot(p.f, p.r);

// Läge = var nästa bit börjar: mitten av rutans kant, i rutor
export function startState(def) { return { x: def.x - DX[def.d] * .5, z: def.z - DZ[def.d] * .5, d: def.d, lv: 0 }; }
const toWorld = (st, f, r) => [st.x + DX[st.d] * f - DZ[st.d] * r, st.z + DZ[st.d] * f + DX[st.d] * r];
export function advance(st, k) {
  const p = PIECES[k], [x, z] = toWorld(st, p.f, p.r);
  return { x, z, d: (st.d + p.turn + 4) % 4, lv: st.lv + (p.up || 0) };
}
export function cellsOf(st, k) {
  const p = PIECES[k], out = new Set();
  if (p.loop) { // loopen tar 2 x 2 rutor på alla nivåer den når
    for (const f of [.5, 1.5]) for (const r of [0, Math.sign(p.r)]) { const [x, z] = toWorld(st, f, r); for (const l of [0, 1, 2, 3]) out.add(Math.round(x) + ',' + Math.round(z) + ',' + l); }
    return [...out];
  }
  const n = Math.ceil(plen(p) * 14);
  for (let i = 0; i <= n; i++) {
    const t = Math.min(.998, Math.max(.002, i / n)), a = local(p, t), b = local(p, Math.min(1, t + .001));
    let tf = b[0] - a[0], tr = b[1] - a[1]; const m = Math.hypot(tf, tr) || 1; tf /= m; tr /= m;
    for (const o of [-.27, 0, .27]) {
      const [x, z] = toWorld(st, a[0] - tr * o, a[1] + tf * o);
      const c = Math.round(x) + ',' + Math.round(z);
      if (p.up) { const h = st.lv + a[2]; out.add(c + ',' + Math.floor(h)); out.add(c + ',' + Math.ceil(h)); } else out.add(c + ',' + st.lv);
    }
  }
  return [...out];
}
const inside = (c, [w, h]) => { const [x, z] = c.split(',').map(Number); return x >= 0 && z >= 0 && x < w && z < h; };
export function canPlace(st, k, used, dm) {
  const lv = st.lv + (PIECES[k].up || 0); if (PIECES[k].loop && st.lv) return false;
  return lv >= 0 && lv <= MAXLV && cellsOf(st, k).every(c => inside(c, dm) && !used.has(c));
}
export const same = (a, b) => Math.abs(a.x - b.x) < .01 && Math.abs(a.z - b.z) < .01 && a.d === b.d && a.lv === b.lv;

export function analyse(def) {
  const start = startState(def), used = new Map(), dm = dims(def); let st = start, bad = -1;
  [...def.p].forEach((k, i) => {
    if (bad >= 0) return;
    if (!PIECES[k] || !canPlace(st, k, used, dm)) { bad = i; return; }
    cellsOf(st, k).forEach(c => used.set(c, i)); st = advance(st, k);
  });
  return { start, end: st, used, bad, closed: bad < 0 && def.p.length > 3 && same(st, start) };
}
// Hittar bitar som leder tillbaka till start (kortaste väg först)
export function complete(def, limit = 60000) {
  const a = analyse(def); if (a.bad >= 0) return null; if (a.closed) return '';
  const dm = dims(def), goal = a.start, h = s => (Math.abs(s.x - goal.x) + Math.abs(s.z - goal.z)) + (s.d !== goal.d ? 1 : 0) + s.lv * (s.lv > 2 ? .7 : 2);
  const heap = [[h(a.end), a.end, '', new Set(a.used.keys())]], seen = new Map(); let n = 0;
  while (heap.length && n++ < limit) {
    let bi = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[bi][0]) bi = i;
    const [, st, path, used] = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
    for (const k of st.lv > 2 ? 'NsLRlr' : st.lv ? 'nsLRlr' : 'sLRlrGHcd') {
      if (!canPlace(st, k, used, dm)) continue;
      const e = advance(st, k), np = path + k; if (same(e, goal)) return np;
      const key = [e.x, e.z, e.d, e.lv].join(), c = seen.get(key) || 0; if (c > 3) continue; seen.set(key, c + 1);
      const u = new Set(used); cellsOf(st, k).forEach(q => u.add(q));
      heap.push([np.length * .9 + h(e), e, np, u]);
    }
  }
  return null;
}
export function randomTrack(rnd = Math.random) {
  for (let tries = 0; tries < 200; tries++) {
    const def = { x: 2 + (rnd() * 3 | 0), z: 5, d: 0, p: 'ss' }, len = 5 + (rnd() * 9 | 0);
    for (let i = 0; i < len; i++) {
      const a = analyse(def), bag = [...(a.end.lv ? 'nnsLR' : 'ssLRLRlrGHcdxuoq')].filter(k => canPlace(a.end, k, a.used, dims(def)) && !(k === 'x' && def.p.includes('x')) && !('oq'.includes(k) && /[oq]/.test(def.p)));
      if (!bag.length) break; def.p += bag[rnd() * bag.length | 0];
    }
    const c = complete(def, 400);
    if (c !== null) { def.p += c; if (def.p.length > 13) return def; }
  }
  return { ...PRESETS[0] };
}

export const topOf = def => { let st = startState(def), m = 0; for (const k of def.p) { st = advance(st, k); m = Math.max(m, st.lv); } return m; };
// Banans skala: rutnätet fyller alltid samma bordsyta
export const scaleOf = def => 3 / (dims(def)[0] * cellOf(def));

export class Track {
  constructor(def) {
    this.def = def; const a = analyse(def); this.closed = a.closed; this.used = a.used; const [GW, GH] = [this.gw, this.gh] = dims(def), CELL = this.cell = cellOf(def), LH = def.lh || LEVEL; this.lh = LH; this.road = roadOf(def); this.n = def.n > 2 ? 4 : 2; this.k = 3 / (GW * CELL); let top = 0;
    this.pieces = []; const P = []; let st = a.start;
    for (const k of def.p) {
      const p = PIECES[k], n = Math.max(6, Math.round(plen(p) * CELL / .012)), i0 = P.length;
      if (p.loop) { // raksträcka in, ett varv runt med förskjutning i sidled, raksträcka ut
        const R = LOOP_R, len = p.f * CELL + 2 * Math.PI * R, m = Math.round(len / .012), half = p.f * CELL / 2, F = [DX[st.d], DZ[st.d]];
        for (let i = 0; i < m; i++) {
          const s = len * i / m, th = Math.max(0, Math.min(2 * Math.PI, (s - half) / R)), on = th > 0 && th < 2 * Math.PI, f = (s <= half ? s : on ? half + R * Math.sin(th) : s - 2 * Math.PI * R) / CELL;
          const [x, z] = toWorld(st, f, p.r * smooth(th / 2 / Math.PI)), sn = on ? Math.sin(th) : 0;
          P.push({ x: (x - (GW - 1) / 2) * CELL, z: (z - (GH - 1) / 2) * CELL, y: st.lv * LH, ly: on ? R * (1 - Math.cos(th)) : 0, w: 1, lp: on ? th / 2 / Math.PI : 0, ha: Math.atan2(F[1], F[0]), u: on ? [-F[0] * sn, Math.cos(th), -F[1] * sn] : null });
        }
      } else for (let i = 0; i < n; i++) {
        const [f, r, up, w] = local(p, i / n), [x, z] = toWorld(st, f, r);
        P.push({ x: (x - (GW - 1) / 2) * CELL, z: (z - (GH - 1) / 2) * CELL, y: (st.lv + up) * LH, w, flat: !p.up && st.lv });
      }
      this.pieces.push({ k, st, i0, i1: P.length }); st = advance(st, k); top = Math.max(top, st.lv);
    }
    // Vid udda antal spårbyten fortsätter bilen i det andra spåret nästa varv
    let sign = 1; for (const pc of this.pieces) { for (let i = pc.i0; i < pc.i1; i++) P[i].w *= sign; if (PIECES[pc.k].swap) sign = -sign; }
    this.odd = sign < 0;
    if (!this.closed) { const [x, z] = [st.x, st.z]; P.push({ x: (x - (GW - 1) / 2) * CELL, z: (z - (GH - 1) / 2) * CELL, y: st.lv * LH, w: P.length ? P[P.length - 1].w : 1 }); }
    this.P = P; this.top = top; const N = this.N = P.length, C = this.closed; let s = 0;
    const at = i => C ? P[(i + N * 2) % N] : P[Math.max(0, Math.min(N - 1, i))];
    // Runda av krönen där en backe börjar och slutar. gnd = höjden på det banan vilar på (golvet, eller sängen om def.b)
    { const Y = P.map((_, i) => { let m = 0; for (let j = -10; j <= 10; j++) m += at(i + j).y; return m / 21; }); P.forEach((p, i) => { p.gnd = def.b && top && p.flat === top && Y[i] > top * LH - .012 ? top * LH - .0001 : 0; p.y = Math.max(p.gnd, Y[i]) + (p.ly || 0); }); }
    for (let i = 0; i < N; i++) {
      const p = P[i], q = at(i + 1), o = at(i - 1); p.s = s; if (C || i < N - 1) s += Math.hypot(q.x - p.x, q.z - p.z, q.y - p.y);
      p.a = Math.atan2(q.z - o.z, q.x - o.x);
    }
    this.L = s;
    const wrap = v => Math.atan2(Math.sin(v), Math.cos(v)), ds = i => { const p = at(i), q = at(i + 1); return Math.hypot(q.x - p.x, q.z - p.z, q.y - p.y) || .01; };
    for (let i = 0; i < N; i++) { const p = P[i]; p.k = wrap(at(i + 1).a - at(i - 1).a) / (ds(i) + ds(i - 1)); p.g = (at(i + 1).y - at(i - 1).y) / (ds(i) + ds(i - 1)); }
    // Riktningar i rummet: f framåt, u uppåt, r åt höger. Utanför looparna är u rakt upp.
    for (let i = 0; i < N; i++) {
      const p = P[i]; if (p.ha !== undefined) { p.a = p.ha; p.k = 0; }
      if (!p.u) { p.u = [0, 1, 0]; p.r = [-Math.sin(p.a), 0, Math.cos(p.a)]; continue; }
      const o = at(i - 1), q = at(i + 1), t = [q.x - o.x, q.y - o.y, q.z - o.z], u = p.u, r = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], m = Math.hypot(...r); p.r = r.map(v => v / m);
    }
    this.ds = s / N;
  }
  idx(s) { // binärsökning: sista provet med P.s <= s
    const P = this.P; let a = 0, b = P.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (P[m].s <= s) a = m; else b = m - 1; } return a;
  }
  // Läge för en bil: total sträcka d (kan vara flera varv), startsida ±1
  pose(d, side, out = {}) {
    const L = this.L, lap = Math.floor(d / L), s = d - lap * L, i = this.idx(s), p = this.P[i], j = (i + 1) % this.N, q = this.P[j];
    const len = (j ? q.s : L) - p.s || 1, t = (s - p.s) / len, sd = this.odd && (lap & 1) ? -side : side;
    const wq = !j && this.odd ? -q.w : q.w, w = p.w + (wq - p.w) * t, o = sd * w * LANE;
    let da = q.a - p.a; da = Math.atan2(Math.sin(da), Math.cos(da)); const a = p.a + da * t;
    out.lp = p.lp || 0;
    if (p.lp) {
      const mix = (u, v) => { const r = [0, 1, 2].map(n => u[n] + (v[n] - u[n]) * t), m = Math.hypot(...r); return r.map(e => e / m); }; out.u = mix(p.u, q.u); out.r = mix(p.r, q.r);
      out.x = p.x + (q.x - p.x) * t + out.r[0] * o; out.y = p.y + (q.y - p.y) * t + out.r[1] * o; out.z = p.z + (q.z - p.z) * t + out.r[2] * o;
    } else { out.u = null; out.x = p.x + (q.x - p.x) * t - Math.sin(a) * o; out.z = p.z + (q.z - p.z) * t + Math.cos(a) * o; out.y = p.y + (q.y - p.y) * t; }
    out.gnd = p.gnd; out.a = a + Math.atan2(sd * (wq - p.w) * LANE, len); out.k = p.k; out.g = p.g; out.o = o; out.w = w; out.i = i; out.lane = sd;
    return out;
  }
  // Loopen närmast framför (eller runt) sträckan d, eller null
  loopAt(d, ahead = 0) { const s = ((d % this.L) + this.L) % this.L; for (const pc of this.pieces) if (PIECES[pc.k].loop) { const a = this.P[pc.i0].s, b = pc.i1 < this.N ? this.P[pc.i1].s : this.L; let q = a - s; if (q < -(b - a)) q += this.L; if (q <= ahead) return { to: q, s: a, r: Math.sign(PIECES[pc.k].r) }; } return null; }
  // Högsta säkra fart längs banan för ett spår, räknat baklänges från kurvorna
  limits(side, grip, decel) {
    const N = this.N, P = this.P, v = new Float32Array(N);
    for (let i = 0; i < N; i++) { const o = side * P[i].w * LANE, k = Math.abs(P[i].k / (1 - P[i].k * o)); v[i] = Math.min(9, Math.sqrt(grip / Math.max(k, .01))); }
    for (let n = 2 * N; n-- > 0;) { const i = n % N, j = (i + 1) % N; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * Math.max(.25, decel + P[i].g * 2.2) * this.ds)); }
    return v;
  }
}

export const PRESETS = [
  { id: 'ovalen', name: 'Ovalen', x: 2, z: 5, d: 0, p: 'sxsssLssLssssssLssL' },
  { id: 'bonan', name: 'Bönan', x: 2, z: 5, d: 0, p: 'sssxsLLssrLGssl' },
  { id: 'bron', name: 'Bron', x: 3, z: 5, d: 0, p: 'sssuLLsnLlssLGGssl' },
  { id: 'harnalen', name: 'Hårnålen', x: 3, z: 5, d: 0, p: 'ssxLdLlHcRssllsssslss' },
  { id: 'bergochdal', name: 'Berg och dal', x: 4, z: 5, d: 0, p: 'ssGsslxGLuLLsLRnllsss' },
  { id: 'loopen', name: 'Loopen', x: 3, z: 5, d: 0, p: 'sssoLLssusLnls' },
  { id: 'dubbelloopen', name: 'Dubbelloopen', x: 2, z: 5, d: 0, p: 'ssossLLssqGssl' },
  { id: 'storapriset', name: 'Stora Priset', x: 2, z: 5, d: 0, p: 'ssxGLsuLLssLRllnsssGssl' },
];
