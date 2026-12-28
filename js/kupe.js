// Kupén: det man ser när man sitter i bilen. Ratt med händer, armar, ben och en instrumentpanel som visar fart och omdöme.
// Måtten är bilmodellens egna, 1 enhet är ungefär 36 centimeter i verkligheten.
import * as THREE from 'three';
import { Builder, loft, mat4 } from './geo.js';
import { NOTES } from './sim.js';
import { TABLE } from './env.js';
export const UNIT = .0092, REAL = UNIT / .36, EYE = new THREE.Vector3(0, .0282, -.0075), KMH = 105; // REAL: hur många av banans meter det går på en meter i kupén
const COL = ['', '#ffb000', '#ff2a1c', '#2fd06a', '#2fd06a', '#8fd3ff', '#ff7a1a'], UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const F = (s, b = true) => b ? `italic 800 ${s}px 'Barlow Condensed', 'Arial Narrow', sans-serif` : `600 ${s}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
const ORD = ['1:a', '2:a', '3:a', '4:a'];

class Dash { // instrumentpanelen, ritas bara om när något på den har ändrats
  constructor() {
    const c = this.cv = document.createElement('canvas'); c.width = 768; c.height = 256; this.g = c.getContext('2d'); this.t = 1; this.key = '';
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
  }
  set(d, dt) {
    this.t += dt; const top = d.off ? 'off' : d.end ? 'end' : d.lights !== undefined ? 'L' + d.lights : d.note || 0; if (this.t < .1 && top === this.top) return; this.top = top; this.t = 0;
    const kmh = Math.round(d.v * KMH / 2) * 2, pace = d.v < .2 ? .4 : d.pace ?? (d.cue === 1 || d.cue === 2 || d.note === 6 ? 1.15 : d.cue === 3 || d.note === 5 ? .55 : .9), px = Math.round(clamp((pace - .4) / .9, 0, 1) * 40), key = [top, kmh, px, d.thr > .05, d.brk > .05, d.lap, d.pos, d.gap].join(); if (key === this.key) return; this.key = key;
    const g = this.g, box = (x, y, w, h, c, r = 10) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }, txt = (t, x, y, s, c = '#fbf7ec', a = 'left', b = true) => { g.font = F(s, b); g.fillStyle = c; g.textAlign = a; g.fillText(t, x, y); };
    g.fillStyle = '#07161b'; g.fillRect(0, 0, 768, 256);
    // Överst: omdömet, körhjälpens signal eller startljusen
    if (d.lights !== undefined) for (let i = 0; i < 5; i++) { g.fillStyle = i < d.lights ? '#ff2a1c' : '#3a1516'; g.beginPath(); g.arc(204 + i * 90, 48, 34, 0, 7); g.fill(); }
    else if (d.off) { box(8, 8, 752, 84, '#ff2a1c'); txt('AV BANAN', 384, 76, 80, '#fff', 'center'); }
    else if (d.end) { box(8, 8, 752, 84, '#ffc21a'); txt('I MÅL', 384, 76, 80, '#0b2028', 'center'); }
    else if (d.note) { box(8, 8, 752, 84, COL[d.note]); txt(NOTES[d.note], 384, 76, 80, d.note === 2 ? '#fff' : '#0d1a08', 'center'); }
    else { // mätare som hela tiden visar om farten är för låg, lagom eller för hög
      const on = pace > 1.03 ? 2 : pace < .72 ? 0 : 1, X = 24, W = 720, a = X + W * (.72 - .4) / .9, b = X + W * (1.03 - .4) / .9; [[X, a - 5, '#8fd3ff', 'LÅNGSAMT'], [a, b - 5, '#2fd06a', 'PERFEKT'], [b, X + W, '#ff7a1a', 'FORT']].forEach(([l, r, c, t], i) => { g.globalAlpha = i === on ? 1 : .28; box(l, 20, r - l, 60, c); txt(t, (l + r) / 2, 65, 44, '#07161b', 'center'); }); g.globalAlpha = 1;
      const x = X + W * px / 40; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, 78); g.lineTo(x - 13, 100); g.lineTo(x + 13, 100); g.fill();
    }
    txt(kmh, 236, 224, 138, '#fff', 'right'); txt('km/h', 246, 224, 40, '#a9c6cb', 'left', false);
    [['GAS', d.thr, '#ffc21a'], ['BROMS', d.brk, '#ff5a4a']].forEach(([t, v, c], i) => box(350, 124 + i * 54, 130, 44, v > .05 ? c : '#143038') || txt(t, 415, 158 + i * 54, 34, v > .05 ? '#0b2028' : '#5d7f86', 'center'));
    if (d.pos !== undefined) txt(ORD[d.pos], 744, 176, 76, d.pos ? '#fbf7ec' : '#ffc21a', 'right'); if (d.lap) txt('Varv ' + d.lap, 744, 226, 44, '#a9c6cb', 'right', false); if (d.gap) txt(d.gap, 500, 176, 46, '#fbf7ec');
    this.tex.needsUpdate = true;
  }
}

export class Kupe {
  constructor(color) {
    this.color = color; const g = this.g = new THREE.Group(), std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), M = this.M = { lack: std({ roughness: .3, metalness: .3 }), matt: std({ roughness: .75 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) }, b = new Builder(M), dark = '#17191c';
    // Huv, instrumentbräda, stolpar och speglar
    b.add('lack', loft([{ z: 7, w: 2, y0: .6, y1: 1.35, r: 4 }, { z: 5, w: 2.4, y0: .6, y1: 1.8, r: 4 }, { z: 1.9, w: 2.5, y0: .6, y1: 2.02, r: 4 }], 20), color); for (const s of [1, -1]) b.box('lack', '#ffffff', .28, .02, 4.2, s * .5, 1.98, 4, 0, .09);
    b.rbox('matt', '#1b1d20', 4.9, 1.5, .8, .16, 0, 1.3, 1.75); b.rbox('matt', '#0f1113', 2.56, .96, .3, .1, 0, 2.31, 1.47, 0, .16);
    for (const s of [1, -1]) {
      b.box('matt', dark, .13, 3.1, .15, s * 2.3, 3.1, 1.2, 0, -.42); b.rbox('lack', color, .5, .32, .26, .08, s * 2.72, 2.3, 1.6); b.box('glow', '#9fc4d6', .4, .23, .01, s * 2.72, 2.3, 1.465);
      b.rbox('lack', color, .22, 1.45, 3.9, .1, s * 2.42, 1.3, -.5); b.rbox('matt', '#24272b', .1, 1.1, 3.5, .05, s * 2.27, 1.3, -.4); b.cyl('matt', '#5a6066', .05, .05, 3.9, s * 1.9, 2.1, -2.2, 0, 0, 10); // dörrar och störtbåge
      b.cyl('matt', '#5a6066', .045, .045, 3.0, s * 2.08, 4.02, -.9, Math.PI / 2, 0, 10); b.cyl('matt', '#3a4046', .1, .12, .5, s * 1.35, 2.05, 1.3, Math.PI / 2, 0, 14); b.cyl('glow', '#0c2c36', .085, .085, .02, s * 1.35, 2.05, 1.045, Math.PI / 2, 0, 14);
    }
    b.box('matt', dark, 4.4, .13, .34, 0, 4.45, .62); b.cyl('matt', '#5a6066', .05, .05, 3.9, 0, 4.03, -2.2, 0, Math.PI / 2, 10); b.box('matt', '#121416', 4.6, .08, 5, 0, .58, -.6);
    // Stol och ben
    b.rbox('matt', '#23262a', 1.5, 2.3, .4, .15, 0, 1.85, -1.75, 0, -.12); b.rbox('matt', '#23262a', 1.5, .35, 1.6, .15, 0, .8, -.8); for (const s of [1, -1]) { b.rbox('matt', color, .2, 1.7, .5, .08, s * .78, 1.75, -1.55, 0, -.12); b.cyl('matt', '#2a3a55', .2, .26, 1.5, s * .38, 1.2, -.1, Math.PI / 2 - .22, 0, 14); b.cyl('matt', '#2a3a55', .15, .19, 1.3, s * .42, 1.0, 1.05, Math.PI / 2 + .5, 0, 12); }
    g.add(b.build());
    this.dash = new Dash(); const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .8), new THREE.MeshBasicMaterial({ map: this.dash.tex, toneMapped: false })); scr.position.set(0, 2.32, 1.305); scr.rotation.set(-.16, Math.PI, 0, 'YXZ'); g.add(scr); this.scr = scr;
    // Ratten med handskar, allt vrids tillsammans
    const w = new Builder(M), R = .56; w.add('matt', new THREE.TorusGeometry(R, .062, 10, 36), '#111214'); w.rbox('matt', '#24272b', .44, .3, .1, .05, 0, -.02, .02); w.box('matt', '#3a3e43', .92, .1, .04, 0, 0, .02); w.box('matt', '#3a3e43', .1, .46, .04, 0, -.26, .02); w.box('glow', '#ffc21a', .09, .135, .135, 0, R, 0); for (const [x, c] of [[-.13, '#ff5a4a'], [.13, '#2fd06a']]) w.cyl('glow', c, .035, .035, .03, x, .05, -.04, Math.PI / 2, 0, 10);
    for (const s of [1, -1]) { const x = s * R, gl = '#e9e4d4', da = '#2a2d31';
      w.rbox('matt', gl, .2, .36, .24, .08, x + s * .08, .01, .02, s * .15); w.rbox('matt', da, .03, .26, .16, .012, x + s * .185, .01, .0, s * .15); // handrygg
      for (let i = 0; i < 4; i++) { w.rbox('matt', gl, .2, .078, .09, .035, x - s * .01, .135 - i * .083, .1); w.rbox('matt', gl, .08, .074, .14, .034, x - s * .1, .135 - i * .083, .02); } // fingrar runt rattkransen
      w.rbox('matt', gl, .09, .27, .09, .04, x - s * .035, .13, -.095, 0, .1, s * .35); w.cyl('matt', color, .115, .125, .12, x + s * .11, -.1, -.17, 1.1, 0, 14); }
    const wh = this.wheel = new THREE.Group(); wh.add(w.build()); wh.rotation.order = 'YXZ'; wh.position.set(0, 1.62, .74); g.add(wh); this.spin = 0;
    // Armar: två delar var, böjs så att de når från axeln till handen
    this.arms = [1, -1].map(s => { const part = (r1, r2) => { const q = new Builder(M); q.cyl('matt', '#2a3a55', r1, r2, 1, 0, .5, 0, 0, 0, 14); q.box('matt', color, .05, 1, r1 * 1.9, s * r1 * .82, .5, 0); const m = q.build(); g.add(m); return m; }; return { s, up: part(.15, .19), lo: part(.115, .16), sh: new THREE.Vector3(s * .6, 2.2, -.95) }; });
    g.scale.setScalar(UNIT); g.traverse(o => { o.frustumCulled = false; }); this.pose(0);
  }
  pose(a) {
    this.spin = a; this.wheel.rotation.set(.28, 0, a); this.wheel.updateMatrix(); const L = .95;
    for (const m of this.arms) {
      A.set(m.s * .67, -.14, -.22).applyMatrix4(this.wheel.matrix); D.copy(A).sub(m.sh); const l = Math.min(D.length(), L * 1.98), k = Math.sqrt(Math.max(0, L * L - l * l / 4)); D.normalize(); P.set(m.s * .75, -1, -.1).addScaledVector(D, -P.dot(D)).normalize(); B.copy(m.sh).addScaledVector(D, l / 2).addScaledVector(P, k);
      for (const [o, p, q] of [[m.up, m.sh, B], [m.lo, B, A]]) { o.position.copy(p); P.copy(q).sub(p); o.scale.set(1, P.length(), 1); o.quaternion.setFromUnitVectors(UP, P.normalize()); }
    }
  }
  // k: kurvans krökning där bilen är, slide: hur mycket bakvagnen släpper (då rattar man emot)
  update(d, k, slide, dt) { const want = clamp(k * .2 + slide * .8, -1.15, 1.15); this.pose(this.spin + (want - this.spin) * Math.min(1, dt * 9)); this.dash.set(d, dt); }
  dispose() { this.g.removeFromParent(); this.g.traverse(o => o.geometry?.dispose()); this.dash.tex.dispose(); this.scr.material.dispose(); Object.values(this.M).forEach(m => m.dispose()); }
}

// Sätter spelaren i bilen: krymper hen till bilens skala och låter hen följa med. Vid en avåkning stannar man kvar på banan, för att snurra med mår man illa av.
const TURN = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI), HQ = new THREE.Quaternion(), E = new THREE.Euler(), H = new THREE.Vector3();
export class Seat {
  constructor(stage, rig, cam) { this.stage = stage; this.rig = rig; this.cam = cam; this.on = false; this.head = null; this.k = null; this.for = null; this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.o = {}; }
  recenter() { this.head = null; }
  leave() { if (!this.on) return false; this.on = false; if (this.k) this.k.g.visible = false; this.rig.rotation.set(0, 0, 0); this.cam.near = .05; this.cam.far = 130; this.cam.updateProjectionMatrix(); return true; }
  // Anropas efter stage.update, när bilarna står på sina platser. c: bilens läge, info: det panelen visar, sy: hur mycket högre man vill sitta
  ride(m, c, info, dt, sy = 0) {
    const { stage, rig, cam } = this, K = stage.board.scale.x, first = !this.on, s = REAL * K; if (this.for !== m) { this.k?.dispose(); this.k = new Kupe(m.userData.color); this.for = m; stage.board.add(this.k.g); }
    if (first) { this.on = true; this.head = null; cam.near = .08; cam.far = 130 / s; cam.updateProjectionMatrix(); }
    if (c.state !== 'off' || first) { this.p.copy(m.position); if (first || this.off) this.q.copy(m.quaternion); else this.q.slerp(m.quaternion, Math.min(1, dt * (this.o.u ? 22 : 14))); this.off = false; } else this.off = true;
    stage.track.pose(c.d, c.side, this.o); m.visible = false; const g = this.k.g; g.visible = true; g.position.copy(this.p); g.quaternion.copy(this.q); this.k.update(info, this.o.k || 0, c.slide || 0, dt);
    if (!this.head) { E.setFromQuaternion(cam.quaternion, 'YXZ'); this.head = { p: cam.position.clone(), y: E.y }; } rig.scale.setScalar(s);
    rig.quaternion.copy(this.q).multiply(TURN).multiply(HQ.setFromAxisAngle(UP, -this.head.y)); H.copy(EYE).applyQuaternion(this.q).add(this.p).multiplyScalar(K); H.y += TABLE; rig.position.copy(H).sub(A.copy(this.head.p).setY(this.head.p.y - sy).applyQuaternion(rig.quaternion).multiplyScalar(s)); if (stage.env.bak) stage.env.bak.visible = true;
  }
}
