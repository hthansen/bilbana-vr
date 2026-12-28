// Cup, grand prix och miniturnering
import { CARS, simulate } from './sim.js';
const NAMES = ['Alma Rask', 'Bosse Kurva', 'Greta Gas', 'Nils Broms', 'Svea Sladd', 'Tage Turbo', 'Ylva Varv', 'Otto Spår'];
export const MODES = {
  lopp: { name: 'Snabblopp', text: 'Ett lopp, en till fyra bilar' },
  cup: { name: 'Cup', text: 'Åtta förare, förloraren åker ut' },
  gp: { name: 'Grand prix', text: 'Flera banor, poäng efter varje' },
  mini: { name: 'Miniturnering', text: 'Fyra förare, alla möter alla' },
};
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4];
const SK = [.35, .62, .9];

export class Champ {
  constructor(mode, humans, level, tracks, laps, rnd = Math.random) {
    this.mode = mode; this.laps = laps; this.tracks = tracks; this.rnd = rnd; this.round = 0; this.done = false; this.last = null;
    const n = mode === 'mini' ? 4 : 8, names = [...NAMES].sort(() => rnd() - .5);
    this.drivers = [...Array(n)].map((_, i) => humans[i] ? { ...humans[i], human: true, slot: i, id: i, pts: 0, wins: 0, time: 0 } :
      { id: i, name: names[i], human: false, car: CARS[(i * 5 + 2) % CARS.length], skill: Math.min(1, SK[level] + (rnd() - .5) * .22), pts: 0, wins: 0, time: 0 });
    if (mode === 'cup') { // människorna hamnar så långt från varandra som möjligt
      const ai = this.drivers.filter(d => !humans[d.id]), h = this.drivers.filter(d => humans[d.id]);
      const o = [h[0], ai.shift(), h[2] || ai.shift(), ai.shift(), h[1] || ai.shift(), ai.shift(), h[3] || ai.shift(), ai.shift()];
      this.bracket = [o]; this.heats = pairs(o);
    } else if (mode === 'mini') this.heats = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]].map(([a, b]) => [this.drivers[a], this.drivers[b]]).sort((a, b) => 0);
    else this.gpRound();
    this.heat = 0; this.results = [];
  }
  gpRound() {
    const h = this.drivers.filter(d => d.human), ai = this.drivers.filter(d => !d.human);
    this.heats = [h.length > 1 ? h : [h[0], ai[this.round % ai.length]]];
  }
  get track() { return this.tracks[(this.mode === 'cup' ? this.round : this.mode === 'gp' ? this.round : this.heat) % this.tracks.length]; }
  get title() {
    if (this.mode === 'cup') return ['Kvartsfinal', 'Semifinal', 'Final'][this.round];
    if (this.mode === 'gp') return `Deltävling ${this.round + 1} av ${this.tracks.length}`;
    return `Heat ${this.heat + 1} av ${this.heats.length}`;
  }
  // Nästa heat som en människa kör. Datorernas egna heat räknas ut direkt.
  next(makeTrack) {
    while (!this.done) {
      const h = this.heats[this.heat];
      if (h.some(d => d.human)) return h;
      const r = simulate(makeTrack(this.track), h, this.laps, this.rnd); this.report(h, r.cars.map(c => c.finish), makeTrack);
    }
    return null;
  }
  report(h, times, makeTrack) {
    const w = times[0] <= times[1] ? 0 : 1; this.results.push({ a: h[0], b: h[1], w: h[w], round: this.round });
    if (this.mode === 'mini') { h[w].pts += 3; h[w].wins++; h.forEach((d, i) => d.time += times[i]); }
    if (this.mode === 'gp') {
      const t = new Map(h.map((d, i) => [d, times[i]])), rest = this.drivers.filter(d => !t.has(d)), tr = makeTrack(this.track);
      for (const d of rest) t.set(d, simulate(tr, [d], this.laps, this.rnd).cars[0].finish);
      this.last = [...t].sort((a, b) => a[1] - b[1]); this.last.forEach(([d], i) => { d.pts += POINTS[i]; if (!i) d.wins++; });
    }
    if (++this.heat < this.heats.length) return;
    if (this.mode === 'mini') this.done = true;
    else if (this.mode === 'gp') { if (++this.round >= this.tracks.length) this.done = true; else { this.heat = 0; this.gpRound(); } }
    else {
      const win = this.results.filter(r => r.round === this.round).map(r => r.w); this.bracket.push(win);
      if (win.length === 1) { this.done = true; this.champion = win[0]; } else { this.round++; this.heat = 0; this.heats = pairs(win); }
    }
    if (this.done && this.mode !== 'cup') this.champion = this.standings()[0];
  }
  standings() { return [...this.drivers].sort((a, b) => b.pts - a.pts || b.wins - a.wins || a.time - b.time); }
}
const pairs = l => l.reduce((o, d, i) => (i % 2 ? o[o.length - 1].push(d) : o.push([d]), o), []);
