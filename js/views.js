// Kameravyer som följer en bil: bakifrån, inifrån, tv-kamera och hela banan
import * as THREE from 'three';
import { TABLE } from './env.js';
import { makeCockpit } from './cars.js';
export const VIEWS = { bana: 'Hela banan', bak: 'Bakifrån', inne: 'Inifrån bilen', tv: 'Tv-kamera' };
const A = new THREE.Vector3(), B = new THREE.Vector3(), q = {}, UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), T = new THREE.Matrix4(), S = new THREE.Vector3();
const W = (v, k) => { v.multiplyScalar(k); v.y += TABLE; }; // från banans mått till rummets
export class CarView {
  constructor(stage) { this.st = stage; this.pos = new THREE.Vector3(0, 2, 2); this.look = new THREE.Vector3(); this.cp = null; this.z = 1; }
  // Anropas efter stage.update. Returnerar en funktion som ställer tillbaka bilen efter ritningen.
  apply(cam, i, c, mode, dt) {
    const st = this.st, m = st.cars[i], T0 = st.track, K = st.board.scale.x; let k = Math.min(1, dt * 8), kl = k; const snap = this.mode !== mode || this.car !== m; this.mode = mode; this.car = m; cam.up.copy(UP);
    if (mode === 'inne' && c.state !== 'off') {
      if (!this.cp || this.cpKey !== m) { this.drop(); this.cp = makeCockpit(m.userData.color); this.cpKey = m; m.userData.tilt.add(this.cp); }
      const u = m.userData; T0.pose(c.d + .06, c.side, q); this.steer = (this.steer || 0) + ((q.k || 0) * .22 - (this.steer || 0)) * k; this.cp.userData.wheel.rotation.z = Math.max(-1.6, Math.min(1.6, this.steer));
      u.tilt.updateWorldMatrix(true, false); M.copy(u.tilt.matrixWorld).multiply(T.makeRotationY(Math.PI)); M.decompose(cam.position, cam.quaternion, S); cam.position.copy(A.set(0, .0282, -.0075).applyMatrix4(u.tilt.matrixWorld)); cam.rotateX(.03); cam.near = .003; this.fov(cam, 74);
      this.pos.copy(cam.position); u.body.visible = u.cueS.visible = u.ring.visible = false; for (const f of u.front) f.visible = false; const r = u.rear.visible; u.rear.visible = false; this.cp.visible = true; return () => { u.body.visible = true; u.rear.visible = r; this.cp.visible = false; };
    }
    if (mode === 'tv') { const x = Math.sign(m.position.x || 1) * 1.5 / K, z = (m.position.z > 0 ? 1.18 : -1.18) / K; A.set(x, .42 / K, z); B.copy(m.position); W(A, K); W(B, K); if (this.pos.distanceTo(A) > 1) k = 1; kl = Math.min(1, dt * 14); this.fov(cam, 38); }
    else { // bakifrån; vid en loop klipper vi till en kamera bredvid loopen
      const zz = 1 / this.z, lp = T0.loopAt(c.d, .12) || T0.loopAt(c.d - .34); if (!!lp !== !!this.lp) k = kl = 1; this.lp = !!lp; T0.pose(c.d - .32 * Math.min(zz, 1.6), c.side, q); if (lp) { T0.pose(lp.s + .02, 1, q); A.set(q.x + Math.sin(q.a) * .42 * lp.r, q.y + .21, q.z - Math.cos(q.a) * .42 * lp.r); B.copy(m.position); } else { A.set(q.x, q.y + .19 * zz, q.z); T0.pose(c.d + .2, c.side, q); if (q.lp) { B.copy(m.position); } else B.set(q.x, q.y + .02, q.z); } if (c.state === 'off') B.copy(m.position); W(A, K); W(B, K); this.fov(cam, 64, zz > 1 ? 1 : this.z); }
    m.userData.cueS.visible = m.userData.ring.visible = false; // signalen visas vid skärmkanten i stället
    if (snap) k = kl = 1; this.pos.lerp(A, k); this.look.lerp(B, kl); cam.near = .02; cam.position.copy(this.pos); cam.lookAt(this.look); cam.updateProjectionMatrix(); return () => {};
  }
  fov(cam, f, z = this.z) { f = cam.aspect < 1 ? Math.min(100, f * 1.35) : f; cam.fov = z === 1 ? f : Math.min(112, Math.atan(Math.tan(f * Math.PI / 360) / z) * 360 / Math.PI); cam.updateProjectionMatrix(); }
  drop() { if (this.cp) { this.cp.removeFromParent(); this.cp.traverse(o => { o.geometry?.dispose(); }); Object.values(this.cp.userData.M).forEach(x => x.dispose()); this.cp = null; } }
}
