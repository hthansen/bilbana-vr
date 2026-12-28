import assert from 'node:assert/strict';
import { PRESETS, Track, analyse, complete, randomTrack } from '../js/track.js';
import { CARS, Race, simulate } from '../js/sim.js';
import { Champ } from '../js/champ.js';
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const run = (T, dr, laps, inp, max = 400) => { const r = new Race(T, dr, laps, rnd); r.start(); while (!r.over && r.time < max) r.step(1 / 72, inp(r)); return r; };
for (const p of PRESETS) {
  assert(analyse(p).closed, p.name + ' är inte sluten'); const T = new Track(p);
  for (const side of [1, -1]) { let a = T.pose(0, side), last = { ...a }; for (let d = 0; d < 2 * T.L; d += .005) { T.pose(d, side, a); assert(Math.hypot(a.x - last.x, a.z - last.z, a.y - last.y) < .012, p.name + ' hopp vid ' + d); Object.assign(last, a); } }
  const row = [];
  for (const c of CARS) {
    const auto = run(T, [1, 2].map(() => ({ car: c, assist: 'auto', human: true })), 5, () => [[1, 0], [1, 0]]);
    assert.equal(auto.cars[0].crashes + auto.cars[1].crashes, 0, `${p.name}/${c.name}: autobroms ska aldrig köra av`); assert(auto.over && auto.time < 120);
    const off = run(T, [{ car: c, assist: 'off', human: true }], 3, () => [[1, 0]]); assert(off.cars[0].crashes > 0, `${p.name}/${c.name}: full gas måste ge avåkning`);
    // Den som följer signalen (släpper vid 1, bromsar vid 2) ska klara sig
    const sig = run(T, [{ car: c, assist: 'signal', human: true }], 3, r => { const q = r.cars[0].cue; return [[q === 1 || q === 2 ? 0 : 1, q === 2 ? 1 : 0]]; }); assert.equal(sig.cars[0].crashes, 0, `${p.name}/${c.name}: signalen kom för sent`);
    // Skicklig förare utan hjälp ska kunna slå autobromsen
    const pro = run(T, [{ car: c, assist: 'off', human: true }], 5, r => { const k = r.cars[0], q = T.pose(k.d, k.side), t = q.lp && q.lp < .7 ? 2 : k.lim[q.lane].brake[q.i] * 1.055; return [k.v > t ? [0, 1] : [1, 0]]; });
    row.push([auto.cars[0].best, pro.cars[0].best, off.cars[0].best || 0, pro.cars[0].crashes].map(v => +v.toFixed(2)).join('/'));
  }
  console.log(p.name.padEnd(13), T.L.toFixed(1) + 'm', T.odd ? 'byter' : '     ', 'auto/proffs/fullgas/avåkn', row.join('  '));
}
// Loop: för låg fart ska ge fall, ny ansats ska gå att köra klart, och bilen ska hänga upp och ned högst upp
{ const T = new Track(PRESETS.find(p => p.id === 'loopen')), slow = run(T, [{ car: CARS[0], assist: 'off', human: true }], 2, r => { const k = r.cars[0]; return [[k.crashes ? .9 : T.pose(k.d, k.side).lp ? 0 : k.v < 1.2 ? .5 : 0, 0]]; }, 14); assert(slow.cars[0].crashes >= 1, 'för sakta i loopen måste ge fall');
  assert(T.P.some(p => p.u[1] < -.99 && p.y > .25)); for (const p of T.P) { const d = p.u[0] * p.r[0] + p.u[1] * p.r[1] + p.u[2] * p.r[2]; assert(Math.abs(d) < .01); }
  const off = run(T, [{ car: CARS[4], assist: 'off', human: true }], 1, r => { const k = r.cars[0], q = T.pose(k.d, k.side); return [[k.v > k.lim[q.lane].brake[q.i] && !q.lp ? 0 : 1, 0]]; }, 60); assert(off.cars[0].laps >= 1, 'ska kunna ta sig runt'); }
const T = new Track(PRESETS[1]);
for (const sk of [.35, .62, .9, 1]) { const r = simulate(T, [{ car: CARS[0], skill: sk }], 20, rnd).cars[0]; console.log('dator', sk, 'snitt', (r.finish / 20).toFixed(2), 'bäst', r.best.toFixed(2), 'avåkn', r.crashes); }
for (const mode of ['cup', 'gp', 'mini']) for (const nh of [1, 2]) {
  const hum = [0, 1].slice(0, nh).map(i => ({ name: 'S' + i, car: CARS[i] })), c = new Champ(mode, hum, 1, PRESETS.slice(0, 3), 3, rnd), mk = d => new Track(d); let n = 0, h;
  while ((h = c.next(mk))) { assert(h.length === 2); n++; c.report(h, h.map(d => d.human ? 8 + d.id : 25), mk); assert(n < 20); }
  assert(c.done && c.champion.id === 0, mode); console.log(mode, nh, 'spelare:', n, 'heat, vinnare', c.champion.name);
  if (mode === 'cup' && nh === 2) assert.equal(n, 5);
}
// Fyra bilar på fyra spår: autobroms klarar alla banor, och ingen hoppar mellan spåren
for (const p of PRESETS) { const T4 = new Track({ ...p, n: 4 }), r = run(T4, [0, 1, 2, 3].map(i => ({ car: CARS[i], assist: 'auto', human: true })), 3, () => [[1, 0], [1, 0], [1, 0], [1, 0]]); assert(r.over && r.cars.every(c => !c.crashes && c.laps === 3), p.name + ' med fyra bilar'); assert.equal(new Set(r.cars.map(c => c.side)).size, 4); }
// Upp på sängen och ner igen
{ const d = { x: 4, z: 8, d: 0, g: 1, p: 'ssUUuu', lh: .12, b: 1 }, q = complete(d, 3000); assert(q !== null, 'ska gå att bygga klart från sängen'); d.p += q; assert(analyse(d).closed); console.log('säng', d.p); const T5 = new Track(d); assert(T5.P.some(p => p.gnd > .9)); for (let i = 1; i < T5.N; i++) assert(Math.abs(T5.P[i].y - T5.P[i - 1].y) < .014);
  for (const assist of ['auto', 'signal']) for (const c of CARS) { const r = run(T5, [{ car: c, assist, human: true }], 3, r => { const q = r.cars[0].cue; return [assist === 'auto' ? [1, 0] : [q ? 0 : 1, q === 2 ? 1 : 0]]; }); assert(r.over && !r.cars[0].crashes, 'sängen ' + assist + ' ' + c.name); } }
// Omdömet efter en sväng
{ const T6 = new Track(PRESETS[0]), judge = f => { const n = {}; const r = new Race(T6, [{ car: CARS[0], assist: 'off', human: true }], 5, rnd); r.start(); while (!r.over && r.time < 90) { const k = r.cars[0], q = T6.pose(k.d, k.side), l = k.lim[q.lane].brake, t = Math.min(l[q.i], l[T6.idx((k.d + k.v * .3) % T6.L)]) * f; r.step(1 / 72, [k.v > t ? [0, 1] : [1, 0]]); for (const e of r.events.splice(0)) if (e.t === 'turn') n[e.r] = (n[e.r] || 0) + 1; } return n; };
  const slow = judge(.7), good = judge(1), fast = judge(1.13); console.log('svängar långsam/lagom/fort', slow, good, fast); assert(slow[5] && !slow[4] && !slow[6]); assert(good[4] && !good[5] && !good[6]); assert(fast[6]); }
// Bromsen ska gå att dosera: ett kort tryck saktar in lite, och bilen tvärstannar aldrig
for (const c of CARS) { const T7 = new Track(PRESETS[0]), stop = tid => { const r = new Race(T7, [{ car: c, assist: 'off', human: true }], 9, rnd); r.start(); const k = r.cars[0]; k.v = 2.5; k.d = .2; let t = 0; while (t < tid && k.v > .05) { k.stress = 0; r.step(1 / 72, [[0, 1]]); t += 1 / 72; } return [t, k.v]; }; assert(stop(.15)[1] > 2.1, c.name + ': kort tryck tog för mycket'); const t = stop(9)[0]; assert(t > .7 && t < 1.4, c.name + ': bromssträckan ' + t); }
for (let i = 0; i < 40; i++) assert(analyse(randomTrack(rnd)).closed);
assert.equal(complete({ x: 2, z: 5, d: 0, p: 'sssss' }) !== null, true);
console.log('Alla test gick igenom');
