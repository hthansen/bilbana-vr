import * as THREE from 'three';
import { Builder, loft, canvasTex, mat4 } from './geo.js';
import { CARS } from './sim.js';
// Bilarna byggs i centimeter längs z (fram = +z) och skalas till meter. Skala ungefär 1:32.
const DARK = '#16181b', RUB = '#141414', CHR = '#d9dde0';

function wheel(b, x, z, r, w, rim, spokes = 5) {
  const s = Math.sign(x);
  b.add('matt', new THREE.TorusGeometry(r - w * .32, w * .34, 8, 22), RUB, mat4(x + s * w * .16, r, z, 0, Math.PI / 2)); b.add('matt', new THREE.TorusGeometry(r - w * .32, w * .34, 8, 22), RUB, mat4(x - s * w * .16, r, z, 0, Math.PI / 2));
  b.cyl('matt', RUB, r - .02, r - .02, w * .62, x, r, z, 0, Math.PI / 2, 22); b.cyl('metall', '#5a5e63', r * .66, r * .66, w * 1.02, x, r, z, 0, Math.PI / 2, 18);
  for (let i = 0; i < spokes; i++) b.box('metall', rim, .08, r * 1.25, r * .2, x + s * w * .5, r, z, 0, i * Math.PI / spokes);
  b.cyl('metall', rim, r * .2, r * .2, .12, x + s * w * .54, r, z, 0, Math.PI / 2, 10);
}
const wheels4 = (b, tx, zf, zr, r, w, rim, sp, rr = r, rw = w) => { for (const s of [1, -1]) { wheel(b, s * tx, zf, r, w, rim, sp); wheel(b, s * tx, zr, rr, rw, rim, sp); } };
const lamps = (b, x, y, z, rx, ry, rz2, zb, yb, wb = 1, hb = .3) => { for (const s of [1, -1]) { b.ball('fram', '#fff', 1, s * x, y, z, rx, ry, rz2, 10); b.rbox('bak', '#ff2a1c', wb, hb, .2, .08, s * (x - .1), yb, zb); } };
const arches = (b, x, zs, r) => { for (const z of zs) for (const s of [1, -1]) b.cyl('matt', '#0a0a0b', r, r, .3, s * x, r * .86, z, 0, Math.PI / 2, 22); };
const driver = (b, y, z, col) => { b.ball('lack', col, .62, 0, y, z, 1, 1.05, 1.1); b.box('glas', '#111', 1, .3, .5, 0, y + .05, z + .42); };

const BUILD = {
  pilen(b, c) {
    b.add('lack', loft([{ z: 7.4, w: .35, y0: .75, y1: 1.1 }, { z: 6, w: .55, y0: .6, y1: 1.35 }, { z: 3, w: .95, y0: .5, y1: 1.85 }, { z: .8, w: 1.15, y0: .45, y1: 2.1 }, { z: -2, w: 1.05, y0: .45, y1: 2.3 }, { z: -5, w: .7, y0: .5, y1: 1.6 }, { z: -6.4, w: .4, y0: .7, y1: 1.2 }]), c);
    for (const s of [1, -1]) b.add('lack', loft([{ z: 1.9, w: .5, y0: .45, y1: 1.45, r: 5 }, { z: .5, w: .8, y0: .42, y1: 1.6, r: 5 }, { z: -2.5, w: .7, y0: .42, y1: 1.35, r: 4 }, { z: -4.6, w: .25, y0: .45, y1: .9 }], 14), c, mat4(s * 1.55)), b.box('matt', DARK, .9, .8, .1, s * 1.55, .95, 1.85);
    b.add('lack', loft([{ z: -.3, w: .5, y0: 1.8, y1: 3.1 }, { z: -1.5, w: .5, y0: 1.8, y1: 3 }, { z: -4.5, w: .12, y0: 1.4, y1: 2.2 }], 12), '#ffffff'); b.ball('matt', '#050505', .3, 0, 2.7, -.25, 1.1, .8, .3);
    b.ball('matt', '#050505', .7, 0, 1.95, .55, 1, .45, 1.6); driver(b, 2.25, .3, '#ffd21f');
    b.add('matt', new THREE.TorusGeometry(.85, .09, 6, 16, Math.PI), DARK, mat4(0, 2.05, .75, -1.25)); b.box('matt', DARK, .12, .6, .12, 0, 2.2, 1.5, 0, .5);
    b.rbox('lack', '#ffffff', 5.8, .12, 1.3, .05, 0, .55, 7); b.rbox('lack', c, 5.6, .1, .6, .05, 0, .85, 6.6); for (const s of [1, -1]) b.box('lack', c, .1, .75, 1.6, s * 2.9, .75, 7), b.box('lack', c, .1, 1.7, 1.5, s * 2.15, 2.1, -6.6);
    b.rbox('lack', '#ffffff', 4.3, .12, 1, .05, 0, 2.75, -6.5); b.rbox('lack', c, 4.3, .1, .6, .05, 0, 2.3, -6.9); b.box('matt', DARK, .2, 1.6, .5, 0, 1.7, -6.3); b.box('matt', DARK, 4.4, .1, 8, 0, .4, -1.2);
    for (const s of [1, -1]) for (const z of [4.9, -4.6]) { b.cyl('matt', DARK, .07, .07, 2, s * 1.6, 1.2, z + .35, 0, Math.PI / 2, 6); b.cyl('matt', DARK, .07, .07, 2, s * 1.6, .8, z - .35, 0, Math.PI / 2, 6); }
    wheels4(b, 2.55, 4.9, -4.6, 1.15, 1.2, '#d8b04a', 5, 1.2, 1.5);
    b.ball('fram', '#fff', .16, .55, 1, 6.7); b.ball('fram', '#fff', .16, -.55, 1, 6.7); b.box('bak', '#ff2a1c', .5, .7, .15, 0, 1.3, -6.75);
    return { y: 1.75, z: 3.1, s: 1.1, rx: -1.35 };
  },
  natthok(b, c) {
    b.add('lack', loft([{ z: 7.2, w: 2.6, y0: .45, y1: .8, r: 6 }, { z: 6.2, w: 2.95, y0: .38, y1: 1.2, r: 6 }, { z: 3.5, w: 3, y0: .35, y1: 1.6, r: 6 }, { z: 0, w: 2.9, y0: .35, y1: 1.5, r: 6 }, { z: -4, w: 3, y0: .35, y1: 1.85, r: 6 }, { z: -6.6, w: 2.9, y0: .5, y1: 1.75, r: 6 }, { z: -7.2, w: 2.7, y0: .8, y1: 1.6, r: 6 }], 24), c);
    b.add('glas', loft([{ z: 3, w: .9, y0: 1.2, y1: 1.45 }, { z: 1.4, w: 1.35, y0: 1.2, y1: 2.55, r: 2.4 }, { z: -.4, w: 1.35, y0: 1.2, y1: 2.85, r: 2.4 }, { z: -2.5, w: 1.0, y0: 1.2, y1: 2.55 }, { z: -4.8, w: .5, y0: 1.2, y1: 2 }], 18), '#fff');
    b.add('lack', loft([{ z: .1, w: 1.0, y0: 2.3, y1: 2.93 }, { z: -1.6, w: .8, y0: 2.2, y1: 2.9 }, { z: -6.6, w: .1, y0: 1.6, y1: 2.6 }], 12), c); b.box('lack', c, .12, 1.4, 4.2, 0, 2.2, -5.2);
    for (const s of [1, -1]) { b.add('lack', loft([{ z: 6.6, w: .5, y0: .8, y1: 1.1 }, { z: 4.7, w: .75, y0: .8, y1: 2.0 }, { z: 2.4, w: .5, y0: .8, y1: 1.5 }], 12), c, mat4(s * 2.15)); b.add('lack', loft([{ z: -2, w: .5, y0: .8, y1: 1.6 }, { z: -4.5, w: .8, y0: .8, y1: 2.15 }, { z: -7, w: .6, y0: .8, y1: 1.7 }], 12), c, mat4(s * 2.1)); b.box('lack', '#fff', .1, 1.1, 1.3, s * 2.85, 2.5, -7); b.box('lack', '#ff6a13', .03, .3, 6, s * 2.98, 1, -.3); }
    b.rbox('lack', '#fff', 5.8, .14, 1.2, .06, 0, 3, -7); b.box('matt', DARK, 5.6, .12, 1, 0, .38, 7.2); b.box('matt', DARK, 5, .5, .3, 0, .7, -7.2);
    arches(b, 2.85, [4.7, -4.5], 1.35); wheels4(b, 2.55, 4.7, -4.5, 1.18, 1, '#22262a', 7);
    for (const s of [1, -1]) { for (const k of [0, 1, 2]) b.ball('fram', '#fff', .24, s * (1.7 + k * .42), 1.12, 6.45 - k * .16); b.box('bak', '#ff2a1c', .2, .9, .15, s * 2.5, 1.35, -7.22); }
    return { y: 1.62, z: 4.6, s: 1.7, rx: -1.45 };
  },
  blixten(b, c) {
    b.add('lack', loft([{ z: 6.8, w: 2.3, y0: .5, y1: 1.2, r: 5 }, { z: 6, w: 2.75, y0: .4, y1: 1.65, r: 5 }, { z: 3, w: 2.9, y0: .38, y1: 2.05, r: 5 }, { z: 0, w: 2.8, y0: .38, y1: 2.1, r: 5 }, { z: -4, w: 3, y0: .4, y1: 2.35, r: 5 }, { z: -6.2, w: 2.85, y0: .55, y1: 2.3, r: 5 }, { z: -6.8, w: 2.6, y0: .8, y1: 2.0, r: 5 }], 24), c);
    b.add('glas', loft([{ z: 2.8, w: 1.9, y0: 1.7, y1: 2 }, { z: .9, w: 2.05, y0: 1.7, y1: 3.35, r: 3.4 }, { z: -1.6, w: 1.95, y0: 1.7, y1: 3.45, r: 3.4 }, { z: -5.2, w: 1.7, y0: 1.7, y1: 2.35, r: 3 }], 20), '#fff');
    b.add('lack', loft([{ z: .75, w: 1.6, y0: 3.1, y1: 3.62, r: 4 }, { z: -1.8, w: 1.6, y0: 3.1, y1: 3.68, r: 4 }, { z: -3.2, w: 1.5, y0: 2.8, y1: 3.36, r: 4 }], 14), c);
    for (const s of [1, -1]) { b.box('lack', '#111', .5, .03, 5.0, s * .55, 2.1, 4.1, 0, .11); b.box('lack', '#111', .5, .04, 2.6, s * .55, 3.665, -.9, 0, -.02); b.rbox('lack', c, .6, .35, .4, .1, s * 2.75, 2.55, 1.6); b.box('matt', DARK, .12, .9, .3, s * 1.5, 2.8, -6.2); b.box('matt', DARK, .1, .3, 5, s * 2.9, .5, 0); }
    b.rbox('matt', DARK, 5.4, .14, 1.1, .06, 0, 3.3, -6.4); b.rbox('matt', DARK, 5.2, .14, .7, .06, 0, .45, 6.7); b.rbox('matt', '#0c0c0d', 3, .55, .3, .1, 0, .95, 6.68);
    arches(b, 2.88, [4.2, -4.1], 1.5); wheels4(b, 2.5, 4.2, -4.1, 1.32, 1, CHR, 5); lamps(b, 2.05, 1.45, 6.15, .55, .3, .4, -6.75, 1.75, 1.3, .25);
    return { y: 1.5, z: -1.2, s: 1.35, side: 2.86 };
  },
  grusvargen(b, c) {
    b.add('lack', loft([{ z: 6, w: 2.3, y0: .8, y1: 1.7, r: 7 }, { z: 5.4, w: 2.6, y0: .7, y1: 2.2, r: 7 }, { z: 2.4, w: 2.65, y0: .65, y1: 2.5, r: 7 }, { z: -2, w: 2.65, y0: .65, y1: 2.65, r: 7 }, { z: -5.2, w: 2.6, y0: .8, y1: 2.6, r: 7 }, { z: -5.8, w: 2.4, y0: 1, y1: 2.3, r: 7 }], 24), c);
    b.add('glas', loft([{ z: 2.5, w: 2.15, y0: 2.2, y1: 2.5, r: 6 }, { z: 1.2, w: 2.1, y0: 2.2, y1: 3.9, r: 5 }, { z: -3, w: 2.05, y0: 2.2, y1: 4, r: 5 }, { z: -5, w: 2.1, y0: 2.2, y1: 2.8, r: 6 }], 20), '#fff');
    b.add('lack', loft([{ z: 1.1, w: 1.85, y0: 3.6, y1: 4.16, r: 5 }, { z: -3.2, w: 1.85, y0: 3.6, y1: 4.26, r: 5 }], 14), '#ffffff'); b.rbox('lack', '#fff', 1, .5, 1, .1, 0, 4.3, .2);
    for (const s of [1, -1]) { b.box('lack', '#ffffff', .06, .55, 8, s * 2.65, 1.5, -.2); b.rbox('lack', c, .5, .45, .4, .1, s * 2.55, 2.95, 1.7); b.box('matt', '#b51e22', .1, .9, .9, s * 2.4, .7, -5.2); b.box('lack', c, .12, 1.1, 1, s * 2.05, 3.7, -5.3); }
    b.rbox('lack', c, 4.6, .16, 1.1, .06, 0, 4.2, -5.6); b.rbox('matt', DARK, 3.6, .8, .3, .1, 0, 1.4, 5.95); for (const k of [-1.35, -.45, .45, 1.35]) { b.cyl('metall', CHR, .42, .36, .3, k, 2.35, 5.75, Math.PI / 2); b.ball('fram', '#fff', .36, k, 2.35, 5.85, 1, 1, .4); }
    arches(b, 2.5, [3.7, -3.7], 1.5); wheels4(b, 2.3, 3.7, -3.7, 1.35, .95, '#f4f4f0', 6); lamps(b, 1.95, 1.75, 5.75, .45, .32, .35, -5.75, 2, .7, .5);
    return { y: 1.75, z: -.3, s: 1.5, side: 2.7 };
  },
  kulan(b, c) {
    b.add('lack', loft([{ z: 7, w: .5, y0: .9, y1: 1.6 }, { z: 6.2, w: .85, y0: .65, y1: 2.05 }, { z: 3, w: 1.15, y0: .5, y1: 2.45 }, { z: 0, w: 1.3, y0: .5, y1: 2.55 }, { z: -3, w: 1.15, y0: .55, y1: 2.6 }, { z: -6, w: .6, y0: .9, y1: 2.1 }, { z: -7, w: .15, y0: 1.3, y1: 1.6 }], 22), c);
    b.add('lack', new THREE.TorusGeometry(.66, .15, 8, 18), '#c4262b', mat4(0, 1.32, 6.75)); b.ball('matt', '#070707', .58, 0, 1.32, 6.78, 1, 1, .3);
    b.box('lack', '#c4262b', .7, .04, 6, 0, 2.42, 3, 0, .085); b.ball('matt', '#1a0f0a', .95, 0, 2.5, -.1, .95, .4, 1.4); driver(b, 3, -.35, '#c4262b');
    b.add('glas', new THREE.CylinderGeometry(.85, 1, .7, 16, 1, true, -1.2, 2.4), '#fff', mat4(0, 2.75, .7));
    for (const s of [1, -1]) { b.cyl('metall', CHR, .16, .13, 7.4, s * 1.25, 1.35, -4, Math.PI / 2, 0, 10); for (const k of [0, 1, 2]) b.cyl('metall', CHR, .1, .1, .9, s * .95, 1.6, -2 - k * .7, 0, s * -.9, 8); for (const z of [4.6, -4.2]) { b.cyl('metall', CHR, .08, .08, 1.7, s * 1.7, 1.45, z + .2, 0, Math.PI / 2, 6); b.cyl('metall', CHR, .08, .08, 1.7, s * 1.7, 1.05, z - .2, 0, Math.PI / 2, 6); } b.ball('fram', '#fff', .24, s * .95, 1.75, 5.7); b.cyl('metall', CHR, .27, .2, .5, s * .95, 1.75, 5.5, Math.PI / 2); }
    b.ball('bak', '#ff2a1c', .22, 0, 1.75, -6.75); wheels4(b, 2.55, 4.6, -4.2, 1.28, .75, CHR, 9, 1.42, .95);
    return { y: 2.0, z: 3.2, s: 1.25, side: 1.18 };
  },
  raggarn(b, c) {
    b.add('lack', loft([{ z: 7.6, w: 2.5, y0: .9, y1: 2, r: 7 }, { z: 6.6, w: 2.8, y0: .7, y1: 2.35, r: 6 }, { z: 2.5, w: 2.85, y0: .6, y1: 2.45, r: 6 }, { z: -3, w: 2.85, y0: .6, y1: 2.5, r: 6 }, { z: -7, w: 2.7, y0: .75, y1: 2.3, r: 6 }, { z: -7.8, w: 2.5, y0: 1, y1: 2, r: 6 }], 24), c);
    b.add('glas', loft([{ z: 2.6, w: 2.2, y0: 2.2, y1: 2.5, r: 5 }, { z: 1.4, w: 2.1, y0: 2.2, y1: 3.65, r: 4 }, { z: -2, w: 2.05, y0: 2.2, y1: 3.75, r: 4 }, { z: -3.5, w: 2.05, y0: 2.2, y1: 2.55, r: 5 }], 20), '#fff'); b.add('lack', loft([{ z: 1.3, w: 1.9, y0: 3.4, y1: 3.9, r: 4 }, { z: -2.3, w: 1.9, y0: 3.35, y1: 3.98, r: 4 }], 14), '#fbf6ea');
    for (const s of [1, -1]) {
      b.add('lack', loft([{ z: -2.5, w: .3, y0: 1.9, y1: 2.45 }, { z: -5.5, w: .32, y0: 1.9, y1: 3.1 }, { z: -8.1, w: .12, y0: 2.3, y1: 3.75 }], 12), c, mat4(s * 2.45)); b.box('metall', CHR, .08, .16, 13, s * 2.86, 1.75, -.4); b.add('lack', new THREE.BoxGeometry(.05, .5, 5), '#fbf6ea', mat4(s * 2.85, 2.05, -4.6));
      b.cyl('metall', CHR, .42, .42, .3, s * 1.95, 1.95, 7.35, Math.PI / 2); b.ball('fram', '#fff', .36, s * 1.95, 1.95, 7.5, 1, 1, .5); b.add('bak', new THREE.ConeGeometry(.2, .7, 10), '#ff2a1c', mat4(s * 2.45, 2.75, -8.1, -Math.PI / 2)); b.ball('metall', CHR, .45, s * 1.1, 1.1, 7.8, 1, 1, .8);
    }
    b.rbox('metall', CHR, 5.7, .5, .5, .2, 0, 1.05, 7.65); b.rbox('metall', CHR, 5.6, .55, .5, .2, 0, 1.15, -7.9); for (let i = 0; i < 9; i++) b.box('metall', CHR, .12, .5, .2, -1.2 + i * .3, 1.65, 7.55); b.box('matt', DARK, 3, .55, .1, 0, 1.65, 7.45);
    arches(b, 2.7, [4.7, -4.5], 1.35); wheels4(b, 2.45, 4.7, -4.5, 1.3, .85, CHR, 8); for (const s of [1, -1]) for (const z of [4.7, -4.5]) b.add('matt', new THREE.TorusGeometry(.98, .11, 6, 22), '#f3efe4', mat4(s * 2.86, 1.3, z, 0, Math.PI / 2));
    return { y: 1.25, z: 0, s: .95, side: 2.89 };
  },
};
const blob = canvasTex(64, 128, (g, w, h) => { g.filter = 'blur(7px)'; g.fillStyle = '#000'; g.fillRect(13, 13, w - 26, h - 26); });
const glowTex = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });

export function makeCar(id, color, num = 1) {
  const spec = CARS.find(c => c.id === id) || CARS[0], M = {
    lack: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, metalness: .3, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.35 }), matt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }),
    metall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .55 }), glas: new THREE.MeshStandardMaterial({ color: '#0b1116', roughness: .06, metalness: .4, envMapIntensity: 1.6, side: THREE.DoubleSide }),
    fram: new THREE.MeshBasicMaterial({ color: '#c9d0d6' }), bak: new THREE.MeshBasicMaterial({ color: '#7a120d' }),
  };
  const b = new Builder(M), n = BUILD[spec.id](b, color || spec.color), nt = canvasTex(128, 128, g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = "italic 800 92px 'Barlow Condensed', sans-serif"; g.textAlign = 'center'; g.fillText(num, 60, 97); });
  M.nr = new THREE.MeshStandardMaterial({ map: nt, transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2 });
  const p = new THREE.CircleGeometry(n.s / 1.6, 20);
  if (n.side) for (const s of [1, -1]) b.add('nr', p, '#fff', mat4(s * (n.side + .03), n.y, n.z, 0, s * Math.PI / 2)); else b.add('nr', p, '#fff', mat4(0, n.y + .42, n.z, n.rx, Math.PI));
  const body = b.build(), root = new THREE.Group(), tilt = new THREE.Group(); body.scale.setScalar(.0092); tilt.add(body); root.add(tilt);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(.075, .165), new THREE.MeshBasicMaterial({ map: blob, transparent: true, opacity: .55, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = .0012; sh.renderOrder = 1; root.add(sh);
  const glow = (c, x, y, z, s) => { const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); g.position.set(x, y, z); g.scale.setScalar(s); g.visible = false; tilt.add(g); return g; };
  const front = [glow('#fff1cf', .014, .016, .07, .05), glow('#fff1cf', -.014, .016, .07, .05)], rear = glow('#ff2a10', 0, .018, -.07, .06);
  // Ring under bilen som visar körhjälpens signal
  const ring = new THREE.Mesh(new THREE.RingGeometry(.082, .095, 40), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = .006; ring.visible = false; root.add(ring);
  root.userData = { spec, color: color || spec.color, body, tilt, sh, ring, front, rear, M, night: false };
  return root;
}
// Förarplatsen som syns i vyn inifrån bilen
export function makeCockpit(color) {
  const M = { lack: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .4, metalness: .3, clearcoat: 1, clearcoatRoughness: .05 }), matt: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) }, b = new Builder(M), g = new THREE.Group();
  b.add('lack', loft([{ z: 7, w: 2, y0: .6, y1: 1.35, r: 4 }, { z: 5, w: 2.5, y0: .6, y1: 1.85, r: 4 }, { z: 2, w: 2.6, y0: .6, y1: 2.12, r: 4 }], 20), color); for (const s of [1, -1]) b.box('lack', '#ffffff', .28, .02, 4.2, s * .5, 2.03, 4, 0, .1);
  b.rbox('matt', '#1b1d20', 5, 1.6, .9, .15, 0, 1.38, 1.75); b.rbox('matt', '#101214', 1.5, .5, .35, .12, 0, 2.2, 1.5); b.box('glow', '#0c2c36', 1.2, .3, .02, 0, 2.24, 1.31); b.box('glow', '#ffc21a', .5, .06, .025, -.28, 2.3, 1.3); b.box('glow', '#35c6ff', .3, .06, .025, .35, 2.2, 1.3);
  for (const s of [1, -1]) { b.box('matt', '#17191c', .14, 3.3, .16, s * 2.35, 3.2, 1.25, 0, -.42); b.rbox('lack', color, .5, .32, .3, .08, s * 2.75, 2.35, 1.7); } b.box('matt', '#17191c', 5, .16, .4, 0, 4.75, .75); g.add(b.build());
  const w = new Builder(M); w.add('matt', new THREE.TorusGeometry(.62, .085, 8, 28), '#0f1012', mat4()); w.box('matt', '#2a2d31', 1.15, .12, .06, 0, 0, 0); w.box('matt', '#2a2d31', .12, .6, .06, 0, -.3, 0); w.box('glow', '#ffc21a', .1, .1, .1, 0, .62, 0); const wh = w.build(); wh.position.set(0, 1.98, 1.05); wh.rotation.x = .25; g.add(wh); g.scale.setScalar(.0092); g.userData = { wheel: wh, M }; return g;
}
export function carLights(car, night, brake) {
  const u = car.userData; for (const g of u.front) g.visible = night; u.rear.visible = night || brake; u.rear.scale.setScalar(brake ? .09 : .045);
  u.M.fram.color.set(night ? '#fffbe8' : '#c9d0d6'); u.M.bak.color.set(brake ? '#ff4a2a' : night ? '#d3200f' : '#7a120d');
}
export function disposeCar(car) { car.removeFromParent(); car.traverse(o => { o.geometry?.dispose(); if (o.material && !o.isSprite) { if (o.material === car.userData.M.nr) o.material.map.dispose(); o.material.dispose(); } }); }
export { glowTex };
