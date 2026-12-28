// Banan i det riktiga rummet (passthrough). Spelvärlden ligger still; i stället flyttas och skalas spelaren (rig)
// så att banan ser ut att stå på en fast plats i rummet. Lägena här är i meter i det riktiga rummet.
import * as THREE from 'three';
import { TABLE, TW, TD } from './env.js';
const UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler(), A = new THREE.Vector3(), B = new THREE.Vector3(), H = new THREE.Vector3(), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const yawOf = q => E.setFromQuaternion(q, 'YXZ').y;
export const MIN = .25, MAX = 1.6;
export class Room {
  constructor(saved) { this.pos = new THREE.Vector3(0, clamp(saved?.y || 0, 0, 1.5), -1.5); this.s = clamp(saved?.s || .6, MIN, MAX); this.bed = saved?.b || 0; this.ry = 0; this.pan = 0; this.follow = false; this.hold = null; }
  get size() { return [TW * this.s, TD * this.s]; }
  // Ställ banan framför spelaren, med långsidan mot hen
  front(cam) { const y = yawOf(cam.quaternion), d = TD / 2 * this.s + .5; this.pos.set(cam.position.x - Math.sin(y) * d, this.pos.y, cam.position.z - Math.cos(y) * d); this.ry = this.pan = y; this.follow = false; }
  height(y) { this.pos.y = y < .05 ? 0 : Math.min(1.5, y); }
  // En hand flyttar och vrider, två händer ändrar också storleken. Returnerar true när greppet släpps.
  grab(hands) {
    const n = hands.length; if (!n) { const was = !!this.hold; this.hold = null; return was; }
    const p = A.copy(hands[0].position); let a, len = 1; if (n > 1) { B.copy(hands[1].position).sub(p); a = Math.atan2(-B.z, B.x); len = Math.max(.05, B.length()); p.addScaledVector(B, .5); } else a = yawOf(hands[0].quaternion);
    let h = this.hold; if (!h || h.n !== n || h.c !== hands[0]) h = this.hold = { n, c: hands[0], p: p.clone(), a, len, b: this.pos.clone(), ry: this.ry, s: this.s };
    const s = n > 1 ? clamp(h.s * len / h.len, MIN, MAX) : h.s, d = wrap(a - h.a); B.copy(h.b).sub(h.p); const dy = B.y; B.y = 0; B.applyAxisAngle(UP, d).multiplyScalar(s / h.s);
    this.s = s; this.ry = h.ry + d; this.pos.x = p.x + B.x; this.pos.z = p.z + B.z; this.height(p.y + dy); return false;
  }
  apply(rig, ui, cam, dt) {
    const k = 1 / this.s; rig.scale.setScalar(k); rig.rotation.set(0, -this.ry, 0); H.copy(this.pos).applyAxisAngle(UP, -this.ry).multiplyScalar(k); rig.position.set(-H.x, TABLE - H.y, -H.z);
    // Panelen står bakom banan sett från spelaren och följer med först när man gått en bit runt
    const dx = this.pos.x - cam.position.x, dz = this.pos.z - cam.position.z, want = Math.atan2(-dx, -dz); if (Math.hypot(dx, dz) > .35) { const d = wrap(want - this.pan); if (Math.abs(d) > .7 || this.hold) this.follow = true; if (this.follow) { this.pan += d * Math.min(1, dt * 5); if (Math.abs(d) < .02) this.follow = false; } }
    const r = this.pan - this.ry, c = Math.abs(Math.cos(r)), n = Math.abs(Math.sin(r)), far = Math.max(.35, (TD / 2 * c + TW / 2 * n) * this.s * .9); ui.scale.setScalar(k); ui.rotation.y = r; ui.position.set(-Math.sin(r) * far * k, TABLE - this.pos.y * k, -Math.cos(r) * far * k); this.eye = cam.position.y;
  }
}
