// Panelen: en ritad yta som fungerar likadant i VR (peka med kontrollen) och på datorn (mus).
import * as THREE from 'three';
import { Track, PIECES } from './track.js';
export const C = { bg: '#0b2830', card: '#143f4a', hi: '#1d5563', line: '#2b6674', ink: '#fbf7ec', dim: '#a9c6cb', cream: '#f6ecd2', dark: '#0b2028', go: '#ffc21a', p: ['#ffc21a', '#35c6ff', '#7be05a', '#ff7ad1'], bad: '#ff5a4a' };
const fam = "'Barlow Condensed', 'Arial Narrow', sans-serif";
export const font = (s, b) => b ? `italic 800 ${s}px ${fam}` : `600 ${s}px ${fam}`;
const maps = new Map();
function mapPts(def) { const k = def.x + def.p + def.z + (def.g || 0); if (!maps.has(k)) { if (maps.size > 60) maps.clear(); const T = new Track(def); maps.set(k, { p: T.P.filter((_, i) => i % 3 === 0 || i === T.N - 1).map(q => [q.x, q.z, q.y]), c: T.closed, a: T.N ? T.P[T.N - 1] : null, e: T }); } return maps.get(k); }

export class Panel {
  constructor(w, h, width) {
    this.w = w; this.h = h; this.cv = document.createElement('canvas'); this.cv.width = w; this.cv.height = h; this.g = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * h / w), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false })); this.mesh.renderOrder = 5; this.hits = []; this.over = null; this.dirty = true; this.draw = () => {};
  }
  render() {
    if (!this.dirty) return; this.dirty = false; const g = this.g; this.hits = []; g.clearRect(0, 0, this.w, this.h); g.fillStyle = C.bg; g.beginPath(); g.roundRect(0, 0, this.w, this.h, 36); g.fill(); g.textBaseline = 'alphabetic'; this.draw(this, g); this.tex.needsUpdate = true;
  }
  point(uv) { // returnerar true om något går att trycka på
    let id = null; if (uv) { const x = uv.x * this.w, y = (1 - uv.y) * this.h; for (const h of this.hits) if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) id = h.id; }
    if (id !== this.over) { this.over = id; this.dirty = true; } return id !== null;
  }
  click() { const h = this.hits.find(q => q.id === this.over); if (h) { this.dirty = true; h.fn(); return true; } return false; }
  text(t, x, y, s = 34, { b = false, c = C.ink, a = 'left', w } = {}) { const g = this.g; g.font = font(s, b); g.fillStyle = c; g.textAlign = a; g.fillText(t, x, y, w); return g.measureText(t).width; }
  box(x, y, w, h, c = C.card, r = 18) { const g = this.g; g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
  btn(id, x, y, w, h, label, fn, { sel, go, off, sub, size = 36, col, center = true, body } = {}) {
    const hot = this.over === id && !off, g = this.g, ink = off ? '#5d7f86' : go || sel ? C.dark : C.ink; this.box(x, y, w, h, off ? '#10333c' : go ? (hot ? '#ffd65c' : col || C.go) : sel ? C.cream : hot ? C.hi : C.card);
    if (hot) { g.strokeStyle = C.ink; g.lineWidth = 4; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, 16); g.stroke(); }
    if (label) this.text(label, center ? x + w / 2 : x + 26, y + h / 2 + (sub ? -4 : size * .34), size, { b: go || !!sub, c: ink, a: center ? 'center' : 'left', w: w - 36 }); if (sub) this.text(sub, center ? x + w / 2 : x + 26, y + h / 2 + 32, 27, { c: go || sel ? '#3c5258' : C.dim, a: center ? 'center' : 'left', w: w - 40 });
    body?.(ink); if (!off) this.hits.push({ id, x, y, w, h, fn });
  }
  step(id, x, y, w, label, val, dec, inc) { this.text(label, x, y + 28, 30, { c: C.dim }); this.btn(id + '-', x, y + 42, 76, 70, '–', dec, { size: 50 }); this.box(x + 84, y + 42, w - 168, 70, '#0f323b'); this.text(String(val), x + w / 2, y + 93, 46, { b: true, a: 'center' }); this.btn(id + '+', x + w - 76, y + 42, 76, 70, '+', inc, { size: 50 }); }
  map(def, x, y, w, h, col = C.ink, { arrow, lw = 9 } = {}) {
    const m = mapPts(def), g = this.g; if (!m.p.length) return; let a = 9, b = -9, c = 9, d = -9; if (arrow) { b = m.e.gw * m.e.cell / 2 + .12; a = -b; d = m.e.gh * m.e.cell / 2 + .1; c = -d; } else for (const [q, r] of m.p) { a = Math.min(a, q); b = Math.max(b, q); c = Math.min(c, r); d = Math.max(d, r); }
    const s = Math.min(w / (b - a || 1), h / (d - c || 1)), ox = x + (w - (b - a) * s) / 2 - a * s, oy = y + (h - (d - c) * s) / 2 - c * s; g.lineJoin = g.lineCap = 'round';
    const draw = (from, to, lw2, st) => { g.strokeStyle = st; g.lineWidth = lw2; g.beginPath(); for (let i = from; i <= to; i++) { const q = m.p[i % m.p.length]; g[i === from ? 'moveTo' : 'lineTo'](ox + q[0] * s, oy + q[1] * s); } g.stroke(); };
    const n = m.p.length - (m.c ? 0 : 1); draw(0, n, lw, col); let up = -1; for (let i = 0; i <= n; i++) { const hi = m.p[i % m.p.length][2] > .05; if (hi && up < 0) up = i; if ((!hi || i === n) && up >= 0) { draw(up, i, lw * 1.9, 'rgba(0,0,0,.55)'); draw(up, i, lw, col); up = -1; } }
    const q = m.e.P[m.e.idx(.24)]; g.fillStyle = C.bad; g.beginPath(); g.arc(ox + q.x * s, oy + q.z * s, lw * .95, 0, 7); g.fill();
    if (arrow && m.a) { g.save(); g.translate(ox + m.a.x * s, oy + m.a.z * s); g.rotate(m.a.a); g.fillStyle = C.go; g.beginPath(); g.moveTo(32, 0); g.lineTo(4, -17); g.lineTo(4, 17); g.fill(); g.restore(); }
  }
  piece(k, x, y, s, col) { // liten bild av en banbit, framåt = uppåt
    const p = PIECES[k], g = this.g; g.save(); g.translate(x, y); g.strokeStyle = col; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); const S = Math.sign(p.r);
    if (p.turn) { const R = [.5, 1.5, 2.5].indexOf(Math.abs(p.r)) * .22 * s + s * .28; g.moveTo(-S * R / 2, R / 2); g.arc(S * R / 2, R / 2, R, S > 0 ? Math.PI : 0, -Math.PI / 2, S < 0); } else if (p.swap) { g.lineWidth = 6; g.moveTo(-14, s / 2); g.bezierCurveTo(-14, 0, 14, 0, 14, -s / 2); g.moveTo(14, s / 2); g.bezierCurveTo(14, 0, -14, 0, -14, -s / 2); } else if (p.loop) { g.lineWidth = 8; g.moveTo(-s * .55, s * .42); g.lineTo(s * .55, s * .42); g.moveTo(s * .4, s * .02); g.arc(0, s * .02, s * .4, 0, 7); const e = S * s; g.moveTo(e * .58, -s * .12); g.lineTo(e * .72, 0); g.lineTo(e * .58, s * .12); } else if (S) { g.moveTo(-S * s * .22, s / 2); g.bezierCurveTo(-S * s * .22, 0, S * s * .22, 0, S * s * .22, -s / 2); } else { g.moveTo(0, s / 2); g.lineTo(0, -s / 2); if (p.up) { const e = p.up > 0 ? -1 : 1; for (const o of Math.abs(p.up) > 1 ? [.34, .08] : [.22]) { g.moveTo(-13, e * s * o - e * 13); g.lineTo(0, e * s * o); g.moveTo(13, e * s * o - e * 13); g.lineTo(0, e * s * o); } } }
    g.stroke(); g.restore();
  }
}
export const tm = t => t ? t.toFixed(2).replace('.', ',') : '–';
export const clock = t => (t >= 60 ? (t / 60 | 0) + ':' + (t % 60).toFixed(1).padStart(4, '0') : t.toFixed(1)).replace('.', ',');
