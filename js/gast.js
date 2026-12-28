// Ett andra (eller tredje, fjärde) Quest som är med i loppet. Värdens headset räknar ut loppet, här visas det från den egna bilen eller från bordet.
import * as THREE from 'three';
import { Panel, C } from './ui.js';
import { Seat, REAL } from './kupe.js';
import { TABLE } from './env.js';
import { CARS, ASSISTS } from './sim.js';
import { PRESETS } from './track.js';
import { Builder, ZK } from './geo.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), M4 = new THREE.Matrix4(), E = new THREE.Euler();
export class Guest {
  constructor(o) {
    Object.assign(this, o); this.gas = this.brake = 0; this.zv = .8; this.sit = true; this.sy = 0; this.off = null; this.n = 0; this.bz = 0; this.ray = new THREE.Raycaster();
    this.rig = new THREE.Group(); this.rig.add(this.cam); this.stage.scene.add(this.rig); this.seat = new Seat(this.stage, this.rig, this.cam); this.R.xr.enabled = true; this.R.xr.setReferenceSpaceType('local-floor');
    const p = this.ui = new Panel(1200, 760, 1.9); p.mesh.visible = false; p.mesh.renderOrder = 8; p.mesh.material.depthTest = false; p.draw = () => this.draw(p); this.stage.scene.add(p.mesh);
  }
  hands() { // skapas först när VR startar
    if (this.ctr) return; this.ctr = [0, 1].map(i => {
      const c = this.R.xr.getController(i), g = this.R.xr.getControllerGrip(i), b = new Builder({ m: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }) }), o = { c, src: null, grip: 0, trig: 0 }; b.rbox('m', '#1d2126', .034, .115, .04, .012, 0, -.03, .03, 0, -.5); b.rbox('m', '#2b3138', .042, .036, .085, .012, 0, .03, -.012); o.hand = b.build(); g.add(o.hand); this.rig.add(c, g);
      const flat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthTest: false }); o.line = new THREE.Mesh(new THREE.CylinderGeometry(.0012, .0022, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -.5), flat('#ffffff')); o.dot = new THREE.Mesh(new THREE.SphereGeometry(.011, 12, 8), flat('#ffc21a')); o.line.renderOrder = o.dot.renderOrder = 9; c.add(o.line); this.stage.scene.add(o.dot); o.hand.visible = o.line.visible = o.dot.visible = false;
      c.addEventListener('connected', e => { o.src = e.data; }); c.addEventListener('disconnected', () => { o.src = null; o.hand.visible = o.line.visible = o.dot.visible = false; }); return o;
    });
  }
  async start() {
    const { R, stage } = this; if (R.xr.isPresenting) return; const s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] }); this.hands(); if (!stage.env) { stage.setEnv('gp', false); stage.setTrack(PRESETS[0]); }
    this.q0 = stage.q; stage.quality(1); R.xr.setFramebufferScaleFactor(1); this.off = null; this.n = 0; this.gas = this.brake = 0; await R.xr.setSession(s); R.xr.setFoveation(1); s.updateTargetFrameRate?.(72)?.catch?.(() => {}); this.ui.dirty = true;
    s.addEventListener('end', () => { this.gas = this.brake = 0; this.seat.leave(); this.ui.mesh.visible = false; this.rig.position.set(0, 0, 0); this.rig.rotation.set(0, 0, 0); this.rig.scale.setScalar(1); ZK.value = 1; stage.pts.material.size = .012; stage.cueK = 1; stage.quality(this.q0); this.ctr.forEach(o => { o.hand.visible = o.line.visible = o.dot.visible = false; }); setTimeout(() => this.done(), 100); });
  }
  read(dt) { // kontrollerna: avtryckaren är gas, greppknappen broms, i vilken hand som helst
    let g = 0, b = 0; for (const o of this.ctr) {
      const k = o.src?.gamepad, q = k?.buttons; if (!q) { o.trig = o.grip = 0; continue; } o.trig = q[0]?.value || 0; o.grip = q[1]?.value || 0; g = Math.max(g, o.trig); b = Math.max(b, o.grip);
      if (q[3]?.pressed && !o.sc) { this.off = null; this.n = 5; this.seat.recenter(); } o.sc = !!q[3]?.pressed; if (q[4]?.pressed && !o.ax) this.sit = !this.sit; o.ax = !!q[4]?.pressed;
      const y = k.axes[3] || 0; if (Math.abs(y) > .5) { if (this.seat.on) this.sy = clamp(this.sy - y * dt * .25, -.3, .3); else this.zv = clamp(this.zv * Math.exp(-y * dt * .9), .25, 2.5); }
    }
    this.gas = g < .04 ? 0 : g; this.brake = b < .04 ? 0 : b;
  }
  frame(dt, m, c) { // anropas efter stage.update
    const { rig, cam, stage, ui, seat } = this, st = this.state(), racing = !!(m && c && st.live && st.live.ph !== 'menu' && !st.msg && st.slot >= 0 && st.info?.cars[st.me]?.slot === st.slot), key = JSON.stringify([st.title, st.sub, st.msg, st.slot, st.live?.ph, this.my, st.info?.board]); if (key !== this.key) { this.key = key; ui.dirty = true; }
    if (racing && this.sit) { seat.ride(m, c, { ...this.banner(c), thr: this.gas, brk: this.brake }, dt, this.sy); } else {
      if (seat.leave()) { this.off = null; this.n = 0; } if (!this.off && ++this.n > 6) { E.setFromQuaternion(cam.quaternion, 'YXZ'); this.off = { p: cam.position.clone().setY(0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -E.y), y: -E.y }; }
      const k = 1 / this.zv, far = 1 + Math.max(0, k - 1) * .85 - Math.max(0, 1 - k) * .3, o = this.off; rig.scale.setScalar(k); rig.rotation.set(0, o?.y || 0, 0); rig.position.set(-(o?.p.x || 0) * k, Math.max(0, TABLE * (1 - k)), 1.52 * far - (o?.p.z || 0) * k); const g = 1 + Math.max(0, k - 1) * .7; ui.mesh.scale.setScalar(1.2 * g); ui.mesh.position.set(0, 1.9 * (1 + Math.max(0, k - 1) * .8), -1.35);
    }
    const menu = !racing || st.live.ph === 'pause' && !seat.on; ui.mesh.visible = menu; ZK.value = 1 / rig.scale.x; stage.pts.material.size = .012 / rig.scale.x; stage.cueK = seat.on ? REAL * stage.board.scale.x * 5 : rig.scale.x; rig.updateMatrixWorld(true); this.point(menu); if (menu) ui.render();
    if (racing && c.state !== 'off' && (this.bz -= dt) <= 0) { this.bz = .05; const v = c.slip > .9 ? clamp((c.slip - .8) * 1.4, .15, 1) : c.cue === 2 && this.my.assist === 'signal' ? .8 : c.v > .2 ? .03 + c.v * .025 : 0; if (v) for (const o of this.ctr) if (o.trig > .04 || o.grip > .04) o.src?.gamepad?.hapticActuators?.[0]?.pulse?.(v, 50)?.catch?.(() => {}); }
  }
  point(menu) {
    let uv = null; for (const o of this.ctr) {
      const on = !!o.src?.gamepad; o.hand.visible = on && !this.seat.on; o.line.visible = on && menu; o.dot.visible = false; if (!on) continue; let h = null;
      if (menu) { M4.extractRotation(o.c.matrixWorld); this.ray.ray.origin.setFromMatrixPosition(o.c.matrixWorld); this.ray.ray.direction.set(0, 0, -1).applyMatrix4(M4); h = this.ray.intersectObject(this.ui.mesh)[0]; o.line.scale.z = h ? h.distance / this.rig.scale.x : 1.5; if (h) { o.dot.visible = true; o.dot.position.copy(h.point); o.dot.scale.setScalar(this.rig.scale.x); if (!uv || o.trig > .1) uv = h.uv; } }
      const dn = o.trig > (o.down ? .35 : .6); if (dn && !o.down && h) { this.ui.point(h.uv); this.ui.render(); if (this.ui.click()) this.click(); } o.down = dn;
    }
    if (menu) this.ui.point(uv);
  }
  draw(p) {
    const st = this.state(), my = this.my, c = CARS[my.car] || CARS[0], ok = st.slot >= 0 && !st.msg, change = f => () => { f(); this.changed(); }; p.text(ok ? st.title || 'Ansluten' : st.info && !st.msg ? 'Alla platser är tagna' : 'Ansluter', 60, 110, 78, { b: true, c: ok ? C.p[st.slot] : C.ink, w: 1080 }); p.text(st.msg || (ok ? st.sub : 'Be den som är värd att välja fler spelare.'), 60, 166, 34, { c: C.dim, w: 1080 });
    const out = () => p.btn('ut', 860, 650, 280, 76, 'Lämna VR', () => this.R.xr.getSession()?.end()); out(); if (!ok) return; if (st.info?.board) { st.info.board.rows.slice(0, 7).forEach((r, i) => { p.text(`${i + 1}. ${r[0]}`, 60, 250 + i * 54, 42, { b: r[2] === st.slot, c: r[2] >= 0 ? C.p[r[2]] : C.ink }); p.text(r[1], 1140, 250 + i * 54, 42, { a: 'right' }); }); return; }
    if (st.live?.ph !== 'menu') return; p.btn('c-', 60, 220, 90, 120, '‹', change(() => { my.car = (my.car + CARS.length - 1) % CARS.length; my.color = null; }), { size: 60 }); p.btn('c+', 1050, 220, 90, 120, '›', change(() => { my.car = (my.car + 1) % CARS.length; my.color = null; }), { size: 60 }); p.text(c.name, 600, 290, 76, { b: true, a: 'center' }); p.text(`${c.kind}, ${my.car + 1} av ${CARS.length}`, 600, 334, 32, { a: 'center', c: C.dim });
    this.colors().forEach((k, j) => { const X = 60 + j * 109; p.btn('k' + j, X, 372, 98, 70, '', change(() => { my.color = k; }), { body: () => { p.box(X, 372, 98, 70, k, 14); if ((my.color || c.color) === k || p.over === 'k' + j) { p.g.strokeStyle = '#fff'; p.g.lineWidth = 6; p.g.strokeRect(X + 9, 381, 80, 52); } } }); });
    ASSISTS.forEach((a, j) => p.btn('a' + j, 60 + j * 364, 474, 352, 80, a.name, change(() => { my.assist = a.id; }), { sel: my.assist === a.id, size: 36 })); [['Sitt i bilen', true], ['Vid bordet', false]].forEach(([t, v], i) => p.btn('s' + i, 60 + i * 290, 650, 278, 76, t, () => { this.sit = v; }, { sel: this.sit === v, size: 34 })); p.text('Avtryckaren är gasen, greppknappen på sidan är bromsen. A eller X byter plats.', 60, 612, 32, { c: C.dim, w: 1080 });
  }
}
