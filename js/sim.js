// Fysik och tävlingslogik. Ingen grafik här, så allt kan testas i Node.
import { LINE, SIDES } from './track.js';

export const CARS = [
  { id: 'pilen', name: 'Pilen', kind: 'Formelbil', acc: 3.5, top: 3.1, grip: 5.6, brake: 6.2, color: '#d8232a' },
  { id: 'natthok', name: 'Natthöken', kind: 'Långloppsbil', acc: 3.1, top: 3.3, grip: 5.4, brake: 5.8, color: '#1d5bd1' },
  { id: 'blixten', name: 'Blixten', kind: 'GT-bil', acc: 3.2, top: 3.0, grip: 5.3, brake: 6.0, color: '#f2b705' },
  { id: 'grusvargen', name: 'Grusvargen', kind: 'Rallybil', acc: 3.9, top: 2.7, grip: 5.5, brake: 6.4, color: '#1f8a4c' },
  { id: 'kulan', name: 'Kulan', kind: 'Racer från 60-talet', acc: 3.0, top: 2.9, grip: 5.9, brake: 5.6, color: '#e9e4d4' },
  { id: 'raggarn', name: 'Raggarn', kind: 'Cruiser från 50-talet', acc: 3.7, top: 3.2, grip: 4.7, brake: 5.2, color: '#e86a92' },
  { id: 'neonet', name: 'Neonet', kind: 'Framtidens elbil', acc: 4.0, top: 3.15, grip: 5.2, brake: 5.6, color: '#12a5a0' },
  { id: 'polisen', name: 'Polisen', kind: 'Polisbil med blåljus', acc: 3.4, top: 3.15, grip: 5.2, brake: 6.3, color: '#e9e4d4' },
  { id: 'bubblan', name: 'Bubblan', kind: 'Liten rund folkbil', acc: 3.6, top: 2.65, grip: 5.8, brake: 6.0, color: '#ff7a1a' },
  { id: 'titan', name: 'Titan', kind: 'Monstertruck', acc: 4.1, top: 2.75, grip: 5.0, brake: 5.8, color: '#6a3fc4' },
  { id: 'dundret', name: 'Dundret', kind: 'Racinglastbil', acc: 3.3, top: 2.95, grip: 5.3, brake: 6.5, color: '#1d5bd1' },
  { id: 'eldkastaren', name: 'Eldkastaren', kind: 'Hot rod med öppen motor', acc: 3.95, top: 3.25, grip: 4.75, brake: 5.3, color: '#25282d' },
];
export const ASSISTS = [
  { id: 'auto', name: 'Autobroms', text: 'Bilen bromsar själv före kurvorna' },
  { id: 'signal', name: 'Signal', text: 'Du får veta när du ska släppa' },
  { id: 'off', name: 'Ingen hjälp', text: 'Du sköter allt själv' },
];
// Besked till föraren: 1-3 är körhjälpens signal, 4-6 är omdömet efter en sväng
export const NOTES = ['', 'SLÄPP', 'BROMSA', 'GASA', 'PERFEKT!', 'FÖR LÅNGSAMT', 'FÖR FORT'];
export const LOOP_V = .8;               // under den här farten faller bilen när den hänger upp och ned
const PEDAL = .38; // förarens broms jämfört med bilens fulla kraft. Full kraft stannar bilen på en halv sekund, och det går inte att dosera
const REACT = .25; // förarens reaktionstid i sekunder
const COAST = 1.3, OFF_TIME = 2.2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Race {
  // drivers: [{car, assist, human, skill, name}] – ett till fyra stycken. Förare 0 startar i spår +1.
  constructor(track, drivers, laps, rnd = Math.random) {
    this.track = track; this.laps = laps; this.time = 0; this.rnd = rnd; this.events = []; this.over = false; this.running = false;
    this.cars = drivers.map((dr, i) => {
      const c = dr.car, side = dr.side || SIDES[i], car = {
        dr, c, i, side, d: LINE - .085, v: 0, slide: 0, stress: 0, slip: 0, state: 'run', offT: 0, laps: 0, lapStart: 0, lapTimes: [], best: 0, finish: 0,
        thr: 0, brk: 0, press: 0, cue: 0, crashes: 0, note: 0, noteT: 0, turn: null, blunder: 0, nextBlunder: 4 + rnd() * 10, lim: {},
      };
      for (const s of [side, -side]) car.lim[s] = { coast: track.limits(s, c.grip * .9, COAST * 1.5), brake: track.limits(s, c.grip * .84, dr.human && dr.assist !== 'auto' ? (c.brake * PEDAL + COAST) * .85 : c.brake * .72), max: track.limits(s, c.grip, 99) };
      return car;
    });
  }
  start() { this.running = true; }
  progress(car) { return car.d - LINE; }
  order() {
    return [...this.cars].sort((a, b) => (a.finish || 1e9) - (b.finish || 1e9) || b.d - a.d);
  }
  behind(car) { const a = this.order()[0]; return a === car ? 0 : a.finish && car.finish ? car.finish - a.finish : Math.max(0, a.d - car.d) / Math.max(1, (a.v + car.v) / 2 || 1); } // sekunder efter ledaren
  gap() { // sekunder mellan ettan och tvåan
    if (this.cars.length < 2) return 0; const [a, b] = this.order();
    if (a.finish && b.finish) return b.finish - a.finish;
    return Math.max(0, a.d - b.d) / Math.max(1, (a.v + b.v) / 2 || 1);
  }
  aiInput(car, dt, lim, i) {
    const sk = car.dr.skill ?? .8; car.nextBlunder -= dt;
    if (car.nextBlunder < 0) { car.blunder = .5; car.nextBlunder = 5 + this.rnd() * 14 * (.4 + sk); }
    car.blunder = Math.max(0, car.blunder - dt);
    const f = (.74 + .25 * sk) * (car.blunder ? 1 + .22 * (1.1 - sk) : 1), p = this.track.P[i], t = Math.max(lim.brake[i] * f, p.lp && p.lp < .7 ? 1.6 : 0);
    return car.v > t * 1.03 ? [0, 1] : [clamp((t - car.v) * 6, 0, 1), 0];
  }
  // Omdöme när svängen är slut: för fort om bakvagnen släppte, för långsamt om det fanns mycket fart kvar att ta ut
  judge(car, dt, q, lim, i) {
    const t = car.turn; if (Math.abs(q.k) > .7 && !q.lp) { const m = t || (car.turn = { n: 0, s: 0, top: 0, gap: 0, d: car.d }); m.gap = 0; m.n += dt; m.s += dt * Math.min(1.1, car.v / lim.brake[i]); m.top = Math.max(m.top, car.slip); return; }
    if (!t || (t.gap += car.v * dt) < .05) return; car.turn = null; if (car.d - t.d < .2) return;
    car.note = t.top > 1.1 ? 6 : t.s / t.n < .84 ? 5 : 4; car.noteT = 1.2; this.events.push({ t: 'turn', i: car.i, r: car.note });
  }
  step(dt, inputs) {
    if (this.over) return; if (this.running) this.time += dt;
    const T = this.track, q = this._q || (this._q = {});
    for (const car of this.cars) {
      const { c, dr } = car; let [thr, brk] = inputs[car.i] || [0, 0];
      T.pose(car.d, car.side, q); const lim = car.lim[q.lane], i = q.i; if (car.note && (car.noteT -= dt) <= 0) car.note = 0;
      if (car.state === 'off') {
        car.offT += dt; car.v = 0; car.thr = thr; car.cue = 0;
        if (car.offT > OFF_TIME) { car.state = 'run'; car.slide = car.stress = car.slip = 0; this.events.push({ t: 'back', i: car.i }); }
        continue;
      }
      if (!this.running) { car.thr = thr; car.brk = brk; continue; }
      if (car.finish) { const near = T.loopAt(car.d, .7), t = near ? 1.7 : Math.min(.9, lim.brake[i] * .6); thr = car.v < t ? near ? 1 : .5 : 0; brk = car.v > t * 1.1 ? .6 : 0; }
      else if (!dr.human) [thr, brk] = this.aiInput(car, dt, lim, i);
      else { // trycket byggs upp på en knapp halv sekund och släpper direkt. Nära stillastående avtar det, så att bilen rullar ut
        car.press += clamp(brk - car.press, -9 * dt, 2.4 * dt); brk = car.press * PEDAL * Math.min(1, .4 + car.v / 1.5);
      }
      // Körhjälp: 1 = släpp, 2 = bromsa
      car.cue = 0;
      if (dr.human && !car.finish) {
        // Signalen räknar med att det tar en stund innan man hinner reagera: bilen har då kommit längre och kanske ökat farten
        const pv = car.v + REACT * (thr > .05 ? Math.max(0, thr * c.acc * 1.25 * (1 - car.v / c.top) - q.g * 2.2) : 0), a1 = T.idx((car.d + pv * REACT) % T.L), a2 = T.idx((car.d + pv * (REACT + .1)) % T.L);
        if (car.v > Math.min(lim.brake[i], lim.brake[a1], lim.brake[a2])) car.cue = 2; else if (pv > Math.min(lim.coast[i], lim.coast[a1], lim.coast[a2])) car.cue = 1;
        const loop = T.loopAt(car.d, .22); if (loop && (q.lp ? q.lp < .6 && car.v < 1.15 : loop.to > 0 && car.v < 1.35)) car.cue = 3; // 3 = gasa, annars orkar bilen inte runt
        if (q.lp && q.lp < .7 && car.cue < 3) car.cue = 0;
        if (dr.assist === 'auto' && q.lp && q.lp < .7) { if (car.v < 1.5) { thr = Math.max(thr, 1); brk = 0; } }
        else if (dr.assist === 'auto') {
          const t = Math.min(lim.brake[i], lim.brake[T.idx((car.d + car.v * .03) % T.L)]);
          if (car.v > t) { thr = 0; brk = Math.max(brk, clamp((car.v - t) * 14, .25, 1)); } else thr = Math.min(thr, clamp((t - car.v) * 9, 0, 1));
        }
      }
      car.thr = thr; car.brk = brk; car.pace = car.v / Math.min(c.top * .92, lim.brake[i]); // 1 = så fort det går utan att bilen släpper
      let a = thr * c.acc * (1 - car.v / c.top) * (thr > 0 ? 1.25 : 0);
      if (thr < .05) a -= COAST; a -= brk * c.brake; a -= q.g * 2.2;
      car.v = clamp(car.v + a * dt, 0, 6);
      if (car.v < .02 && thr < .05) car.v = 0;
      // Sidkraft i kurvan: över 1 börjar bakvagnen släppa
      const kl = q.k / (1 - q.k * q.o); car.slip = car.v * car.v * Math.abs(kl) / c.grip;
      car.slide += (clamp((car.slip - .55) * 1.1, 0, .95) * -Math.sign(q.k) - car.slide) * Math.min(1, dt * 11);
      if (car.slip > 1) car.stress += (car.slip - 1) * 9 * dt + dt * .6; else car.stress = Math.max(0, car.stress - dt * 2.5);
      if (q.lp && ((q.u[1] < -.1 && car.v < LOOP_V) || (q.u[1] < .5 && car.v < .45))) car.stress += dt * 14;
      if (dr.human && !car.finish) this.judge(car, dt, q, lim, i);
      car.d += car.v * dt / Math.max(.3, 1 - q.k * q.o);
      if (car.finish && q.lp) car.stress = 0;
      if (car.stress > 1 && !car.finish) {
        car.state = 'off'; car.offT = 0; car.crashes++; if (!q.lp) { car.note = 6; car.noteT = 2; } car.turn = null; car.off = { v: car.v, dir: -Math.sign(q.k) || 1, d: car.d }; car.v = 0;
        const loop = q.lp && T.loopAt(car.d); if (loop) { car.off.v = .25; car.d = Math.max(LINE - .085, car.d + loop.to - .3); } // ny ansats före loopen
        this.events.push({ t: 'off', i: car.i }); continue;
      }
      const lapNew = Math.floor((car.d - LINE) / T.L);
      if (lapNew > car.laps && !car.finish) {
        const tt = this.time - car.lapStart; car.lapTimes.push(tt); car.lapStart = this.time; car.laps = lapNew;
        const rec = !car.best || tt < car.best; if (rec) car.best = tt;
        if (car.laps >= this.laps) { car.finish = this.time; this.events.push({ t: 'finish', i: car.i }); }
        else this.events.push({ t: 'lap', i: car.i, time: tt, rec: rec && car.laps > 1, last: car.laps === this.laps - 1 });
      }
    }
    // I spårbytet korsas spåren: den som ligger bakom får lämna plats
    for (let m = 0; m < this.cars.length; m++) for (let o = m + 1; o < this.cars.length; o++) {
      const a = this.cars[m], b = this.cars[o]; let g = (a.d - b.d) % T.L; if (g > T.L / 2) g -= T.L; if (g < -T.L / 2) g += T.L;
      if (Math.abs(g) < .15 && a.state === 'run' && b.state === 'run') {
        const back = g < 0 ? a : b, front = g < 0 ? b : a; T.pose(back.d, back.side, q);
        if (Math.abs(q.w) < .85 && back.v > front.v * .8) { if (back.v - front.v > .25) this.events.push({ t: 'bump', i: back.i }); back.v = front.v * .8; }
      }
    }
    const first = this.order()[0];
    if (this.cars.every(c => c.finish) || (first.finish && this.time - first.finish > 15)) {
      this.over = true;
      for (const c of this.cars) if (!c.finish) { c.finish = this.time + (this.laps * T.L - this.progress(c)) / 1.3; c.dnf = true; }
      this.events.push({ t: 'over' });
    }
  }
}

export function simulate(track, drivers, laps, rnd) {
  const r = new Race(track, drivers.map(d => ({ ...d, human: false })), laps, rnd); r.start(); let n = 0;
  while (!r.over && n++ < 200000) r.step(1 / 60, []);
  return r;
}
