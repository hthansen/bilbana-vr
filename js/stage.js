// Scenen som både headsetet och spelare tvås skärm ritar: miljö, bana, bilar och effekter.
import * as THREE from 'three';
import { LIT, SKEN, canvasTex } from './geo.js';
import { Track } from './track.js';
import { buildTrack, disposeTrack, DECK } from './trackmesh.js';
import { buildEnv, buildDecor, ENVS, TABLE } from './env.js';
import { NOTES } from './sim.js';
import { makeCar, disposeCar, carLights } from './cars.js';
export const cueCol = ['#ffffff', '#ffb000', '#ff2a1c', '#2fd06a', '#2fd06a', '#8fd3ff', '#ff7a1a'];
const V = new THREE.Vector3(), BX = new THREE.Vector3(), BY = new THREE.Vector3(), BZ = new THREE.Vector3(), MB = new THREE.Matrix4();
const cueW = i => i === 5 ? 440 : i > 3 ? 320 : 256, cueTex = NOTES.map((t, i) => t && canvasTex(cueW(i), 96, g => { const w = cueW(i); g.fillStyle = cueCol[i]; g.beginPath(); g.roundRect(4, 4, w - 8, 88, 20); g.fill(); g.fillStyle = i !== 2 ? '#0d1a08' : '#fff'; g.font = "italic 800 70px 'Barlow Condensed', sans-serif"; g.textAlign = 'center'; g.fillText(t, w / 2 - 3, 73); }));

export const CUES = cueTex;
export class Stage {
  constructor(canvas) {
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; R.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene(); this.board = new THREE.Group(); this.board.position.y = TABLE; this.scene.add(this.board);
    this.sun = new THREE.DirectionalLight(); this.sun.castShadow = true; const c = this.sun.shadow.camera; c.left = -2.1; c.right = 2.1; c.top = 1.9; c.bottom = -1.9; c.near = 1; c.far = 12; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .004; this.sun.target.position.y = TABLE;
    this.hemi = new THREE.HemisphereLight(); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.cars = []; this.t = 0; this.excite = .15; this.cueK = 1; this.q = 2; this.night = false; this.pm = new THREE.PMREMGenerator(R);
    // Gnistor och damm
    const n = this.pn = 90; this.pv = [...Array(n)].map(() => ({ l: 0, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0 })); this.pi = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-9), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .012, vertexColors: true, transparent: true, depthWrite: false, ...SKEN })); this.pts.frustumCulled = false; this.board.add(this.pts);
  }
  setEnv(id, night) {
    if (this.envKey === id + night) return; this.envKey = id + night; this.env?.dispose(); this.night = night; this.envId = id;
    const e = this.env = buildEnv(id, night); this.scene.add(e.G); this.renderer.toneMappingExposure = e.exp;
    this.sun.color.set(e.sun[0]); this.sun.intensity = e.sun[1]; this.sun.position.set(e.sun[2], e.sun[3], e.sun[4]); this.hemi.color.set(e.hemi[0]); this.hemi.groundColor.set(e.hemi[1]); this.hemi.intensity = e.hemi[2];
    // Ljusramper som bara syns i reflexerna, så att lacken får tydliga blänk
    const soft = new THREE.Group(), lj = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(night ? '#cfdcff' : '#fff6e6').multiplyScalar(k * (night ? .45 : 1)), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 1.05, 0); soft.add(m); };
    lj(3.4, .5, 0, 3.3, .9, 9); lj(3.4, .35, 0, 3.2, -1.1, 7); lj(.4, 2.2, 2.6, 2.1, .4, 5); lj(.4, 2.2, -2.6, 2.1, -.3, 5); this.scene.add(soft);
    this.scene.environment = null; this.board.visible = false; const old = this.envRT; this.envRT = this.pm.fromScene(this.scene, .015, .1, 80, { size: 256, position: new THREE.Vector3(0, 1.05, 0) }); old?.dispose(); this.board.visible = true; soft.removeFromParent(); soft.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
    this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = night ? .75 : .7;
    this.renderer.setClearColor({ gp: night ? '#0d1530' : '#a9d3ee', arbetsrum: night ? '#1b2428' : '#c3d0cb', arkad: '#0d0820' }[id] || '#000000'); // syns bara när man zoomat ut utanför rummet
    if (this.def) { const d = this.def; this.def = null; this.setTrack(d); }
  }
  setTrack(def) {
    const same = this.def && ['p', 'x', 'z', 'g', 'n', 'lh', 'b'].every(k => this.def[k] === def[k]); if (same) return this.track; this.def = { ...def };
    if (this.tm) disposeTrack(this.tm); if (this.dm) { this.dm.removeFromParent(); this.dm.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
    this.track = new Track(def); this.board.scale.setScalar(this.track.k); this.tm = buildTrack(this.track, ENVS[this.envId].theme); this.dm = buildDecor(this.env.decor, this.track); this.board.add(this.tm, this.dm); this.quality(this.q); return this.track;
  }
  setCars(list) { // [{id, color, num}]
    const key = JSON.stringify(list); if (key === this.carKey) return; this.carKey = key; this.cars.forEach(disposeCar);
    this.cars = list.map(c => { const m = makeCar(c.id, c.color, c.num), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cueTex[1], depthTest: false })); s.scale.set(.1, .0375, 1); s.visible = false; s.renderOrder = 9; m.add(s); m.userData.cueS = s; this.board.add(m); return m; }); this.quality(this.q);
  }
  // Detaljnivå: 2 = rörliga skuggor, gräs och ljussken, 1 = fasta skuggor, 0 = enklast
  quality(q) { this.q = q; const R = this.renderer; R.shadowMap.needsUpdate = true; this.cars.forEach(m => m.userData.body.traverse(o => { if (o.isMesh) o.castShadow = q > 1; })); this.env?.G.traverse(o => { if (o.userData.extra) o.visible = q > 0; }); this.dm?.traverse(o => { if (o.userData.extra) o.visible = q > 0; }); }
  lamps(n, green) { this.tm?.userData.lamps?.forEach((l, i) => l.material.color.set(green ? '#2dff5e' : i < n ? '#ff1f14' : '#2a0f10')); }
  puff(x, y, z, n, col, sp) { for (let i = 0; i < n; i++) { const p = this.pv[this.pi = (this.pi + 1) % this.pn]; p.l = .35 + Math.random() * .4; p.x = x; p.y = y; p.z = z; p.vx = (Math.random() - .5) * sp; p.vy = Math.random() * sp * .8; p.vz = (Math.random() - .5) * sp; p.c = col; } }
  // states: ett per bil {d, side, slide, slip, state, offT, off, brk, v}. showCue: besked ovanför varje bil (nummer i NOTES)
  update(dt, states, showCue = []) {
    if (this.q > 1 && (this.sn = !this.sn)) this.renderer.shadowMap.needsUpdate = true; // rörliga skuggor ritas om varannan bild
    this.t += dt; const K = this.board.scale.x; this.env?.up.forEach(f => f(this.t, this.excite)); const T = this.track, q = this._q || (this._q = {});
    this.cars.forEach((m, i) => {
      const s = states?.[i], u = m.userData; m.visible = !!s; const hc = LIT.uHC.value[i]; if (!s || !T?.closed) { m.visible = false; hc?.setRGB(0, 0, 0); return; }
      T.pose(s.d, s.side, q); let x = q.x, y = q.y + DECK, z = q.z, ry = Math.PI / 2 - q.a, rx = -Math.atan(q.g || 0), rz = 0, sl = s.slide || 0;
      if (s.state === 'off') {
        const X = x, Y = y, Z = z; if (s.off.d !== undefined && s.off.d !== s.d) { T.pose(s.off.d, s.side, q); x = q.x; y = q.y + DECK; z = q.z; ry = Math.PI / 2 - q.a; }
        const t = s.offT, v = Math.min(2.4, s.off.v), k = Math.min(t, .75), out = s.off.dir * .45, ca = Math.cos(q.a), sa = Math.sin(q.a), h0 = y;
        const e = 1 - Math.exp(-k * 3.2), fx = ca * v * .28 * e - sa * out * e, fz = sa * v * .28 * e + ca * out * e; let hy = h0 + 1.1 * k - 4.6 * k * k; const rest = .003 + (q.gnd || 0), cx = Math.max(-1.6 / K, Math.min(1.6 / K, x + fx)), cz = Math.max(-1 / K, Math.min(1 / K, z + fz)); hy = Math.max(rest, hy); if (t > .5) hy = Math.max(hy, rest);
        const roll = Math.min(1, k / .6), b = Math.max(0, (t - 1.55) / .65), eb = b * b * (3 - 2 * b);
        x = cx + (X - cx) * eb; z = cz + (Z - cz) * eb; y = hy + (Y - hy) * eb + Math.sin(eb * Math.PI) * .12; ry += (-s.off.dir * 2.4 * roll) * (1 - eb); rz = (Math.PI * 2 * roll) * (b ? 1 - eb : 1); sl = 0;
        if (s.offT < .05 && !u.boom) { u.boom = true; this.puff(x, y + .01, z, 26, '#ffcf6a', .9); }
      } else { u.boom = false; if (s.slip > 1 && s.v > .4) { if (Math.random() < .6) this.puff(x - Math.cos(q.a) * .05, y + .008, z - Math.sin(q.a) * .05, 1, '#8a8a90', .16); } }
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ');
      const lp = q.u && s.state !== 'off'; if (lp) { BY.set(...q.u); BX.set(-q.r[0], -q.r[1], -q.r[2]); BZ.crossVectors(BX, BY); m.quaternion.setFromRotationMatrix(MB.makeBasis(BX, BY, BZ)); m.position.set(q.x, q.y, q.z).addScaledVector(BY, DECK); x = m.position.x; y = m.position.y; z = m.position.z; } u.tilt.rotation.z = rz - sl * .1; u.tilt.position.set(0, 0, 0);
      // Bakvagnen glider ut runt styrpinnen fram
      u.tilt.rotation.y = -sl * .75; u.tilt.position.set(Math.sin(sl * .75) * .045, 0, .045 - Math.cos(sl * .75) * .045); u.sh.rotation.z = -sl * .75; u.sh.visible = s.state !== 'off' || s.offT > 2;
      carLights(m, this.night, s.brk > .1 && s.state !== 'off');
      const cue = showCue[i] || 0, z0 = .062 * this.cueK / K; u.cueS.visible = cue > 0; u.ring.visible = cue > 0 && cue < 4 && s.state !== 'off'; if (cue) { u.ring.material.color.set(cueCol[cue]); u.cueS.material.map = cueTex[cue]; u.cueS.scale.set(z0 * cueW(cue) / 96, z0, 1); u.cueS.position.set(0, .05 + z0 * .75, 0); }
      if (this.night && hc) { const f = lp ? V.copy(BZ).addScaledVector(BY, -.13).normalize() : V.set(Math.sin(ry + u.tilt.rotation.y), -.13, Math.cos(ry + u.tilt.rotation.y)).normalize(); LIT.uHD.value[i].copy(f); LIT.uHP.value[i].set((x + f.x * .03) * K, (y + .024) * K + TABLE, (z + f.z * .03) * K); hc.set('#ffedc4').multiplyScalar(s.state === 'off' ? .6 : 2.6); } else hc?.setRGB(0, 0, 0);
    });
    for (let i = this.cars.length; i < 4; i++) LIT.uHC.value[i].setRGB(0, 0, 0);
    const P = this.pts.geometry.attributes.position, C = this.pts.geometry.attributes.color, c = this._c || (this._c = new THREE.Color());
    this.pv.forEach((p, i) => { if (p.l <= 0) { P.setY(i, -9); return; } p.l -= dt; p.vy -= dt * 2.2; p.x += p.vx * dt; p.y = Math.max(.004, p.y + p.vy * dt); p.z += p.vz * dt; P.setXYZ(i, p.x, p.y, p.z); c.set(p.c).multiplyScalar(Math.max(0, p.l * 1.6)); C.setXYZ(i, c.r, c.g, c.b); }); P.needsUpdate = C.needsUpdate = true;
  }
}
