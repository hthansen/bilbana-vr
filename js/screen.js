// Spelare tvås egen bild: tar emot läget från headsetet och ritar loppet ur den egna bilens vinkel.
import * as THREE from 'three';
import { Stage } from './stage.js';
import { Client } from './net.js';
import { Sound } from './audio.js';
import { TABLE } from './env.js';
import { tm, C } from './ui.js';
const $ = id => document.getElementById(id); await Promise.all(["italic 800 40px 'Barlow Condensed'", "600 40px 'Barlow Condensed'"].map(f => document.fonts.load(f, 'Å1'))).catch(() => {});
const stage = new Stage($('c')), R = stage.renderer, cam = new THREE.PerspectiveCamera(58, 1, .02, 130), snd = new Sound(); let sound = false;
let net = null, info = null, live = null, cars = [], me = 0, ver = -1, vy = 0, last = 0, lastCue = 0, lastN = 0, lastPh = '', asked = 0; const VY = ['följ bilen', 'hela banan', 'tv-kamera'], pos = new THREE.Vector3(0, 1.9, 2), look = new THREE.Vector3(0, .8, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), q = {};
function size() { R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } addEventListener('resize', size); size();

function setup(m) {
  info = m; ver = m.v; stage.setEnv(m.env, m.night); stage.setTrack(m.def); stage.setCars(m.cars.map(c => ({ id: c.id, color: c.color, num: c.num })));
  me = m.cars.findIndex(c => c.slot === 1); if (me < 0) me = Math.max(0, m.cars.findIndex(c => c.slot === 0)); cars = m.cars.map(c => ({ side: c.side, d: .155, v: 0, slide: 0, slip: 0, state: 'run', offT: 0, brk: 0, cue: 0 })); document.body.style.setProperty('--me', C.p[m.cars[me]?.slot === 1 ? 1 : 0]);
  const b = $('board'); b.replaceChildren(); if (m.board) { const h = document.createElement('h2'); h.textContent = m.board.title; b.append(h); m.board.rows.forEach((r, i) => { const d = document.createElement('div'); if (r[2] >= 0) d.className = 's' + r[2]; for (const t of [`${i + 1}. ${r[0]}`, r[1]]) { const s = document.createElement('span'); s.textContent = t; d.append(s); } b.append(d); }); }
}
function onMsg(m) {
  if (m.t === 'setup') return setup(m); if (m.t !== 's') return; live = m; live.at = performance.now(); 
  if (m.v !== ver) { if (performance.now() - asked > 400) { asked = performance.now(); net.send({ t: 'need' }); } return; }
  $('join').hidden = true; $('hud').hidden = $('tools').hidden = false;
  m.c.forEach((a, i) => { const c = cars[i]; if (!c) return; c.td = a[0]; c.v = a[1]; c.ts = a[2]; c.slip = a[3]; const st = a[4] ? 'off' : 'run'; if (st !== c.state) { c.state = st; if (st === 'off') { c.offT = a[5]; if (sound) snd.ev({ t: 'off' }); } } if (a[6]) c.off = { v: a[6][0], dir: a[6][1] }; c.brk = a[7]; c.cue = a[8]; c.laps = a[9]; c.best = a[10]; c.lastLap = a[11]; c.finish = a[12]; c.thr = a[13]; if (Math.abs(c.td - c.d) > .5) c.d = c.td; });
  hud(m);
}
function hud(m) {
  const c = cars[me], ci = info.cars[me], menu = m.ph === 'menu', mine = ci?.slot === 1, who = mine ? 'Du' : ci?.name, p = $('pos'); $('board').hidden = !menu || !info.board; p.hidden = menu && !!info.board; $('low').hidden = menu; const [b, s] = p.children, lead = m.lead === me; p.classList.toggle('lead', !menu && m.ph !== 'count' && lead && info.cars.length > 1);
  let t = '', u = info.title; if (menu) { t = 'Väntar på start'; u = 'Loppet startas i headsetet'; } else if (m.ph === 'count') { t = 'Gör er redo'; } else if (m.ph === 'pause') t = 'Paus'; else if (info.cars.length < 2) { t = c.finish ? 'I mål!' : who + ' kör'; } else if (c.finish) { t = lead ? who + ' vann!' : who + ' kom tvåa'; u = `${tm(m.gap)} sekunder ${lead ? 'före' : 'efter'}`; } else { t = lead ? who + ' leder!' : who + ' ligger tvåa'; u = `${tm(m.gap)} sekunder ${lead ? 'före' : 'efter'} ${info.cars[1 - me].name}`; }
  if (b.textContent !== t) b.textContent = t; if (s.textContent !== u) s.textContent = u; if (!c) return; $('lap').textContent = `${Math.min(info.laps, (c.laps || 0) + 1)}/${info.laps}`; $('lastt').textContent = tm(c.lastLap); $('best').textContent = tm(c.best);
  const k = m.ph === 'race' && !c.finish ? c.state === 'off' ? 'off' : ci.assist === 'signal' && c.cue ? 'k' + c.cue : '' : '', e = $('cue'); e.hidden = !k; if (k) { e.className = k; e.textContent = { off: 'Av banan!', k1: 'SLÄPP', k2: 'BROMSA' }[k]; }
  if (sound) { if (ci.assist === 'signal' && c.cue > lastCue) snd.ev({ t: 'cue' + c.cue }); if (m.ph === 'race' && lastPh === 'count') snd.ev({ t: 'go' }); } lastCue = c.cue; lastPh = m.ph;
  const n = m.ph === 'count' ? Math.max(0, Math.min(5, m.n / .7 | 0)) : 0; if (n > lastN && sound) snd.ev({ t: 'light' }); lastN = n; stage.lamps(n, m.ph === 'race' && m.time < 3);
}
function minimap() { const g = $('map').getContext('2d'), P = stage.track.P; g.clearRect(0, 0, 300, 200); const X = x => 150 + x * 88, Z = z => 100 + z * 88; g.strokeStyle = '#fbf7ec'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); P.forEach((p, i) => i % 3 || g.lineTo(X(p.x), Z(p.z))); g.closePath(); g.stroke(); stage.cars.forEach((m, i) => { g.fillStyle = info.cars[i].slot >= 0 ? C.p[info.cars[i].slot] : '#ff5a4a'; g.beginPath(); g.arc(X(m.position.x), Z(m.position.z), i === me ? 13 : 9, 0, 7); g.fill(); g.strokeStyle = '#0b2830'; g.lineWidth = 3; g.stroke(); }); }
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; if (info) {
    const run = live && live.ph === 'race', stale = !live || performance.now() - live.at > 600; cars.forEach(c => { if (c.td === undefined) return; if (c.state === 'off') { c.d = c.td; if (run && !stale) c.offT += dt; } else { if (run && !stale) { c.d += c.v * dt; c.td += c.v * dt; } c.d += (c.td - c.d) * Math.min(1, dt * 14); c.slide += ((c.ts || 0) - c.slide) * Math.min(1, dt * 16); } });
    const menu = !live || live.ph === 'menu'; stage.excite = run ? .5 : .15; stage.update(live?.ph === 'pause' ? 0 : dt, cars, info.cars.map(c => c.assist === 'signal' && c.slot >= 0)); const m = stage.cars[me], c = cars[me]; let v = menu || !m || !stage.track.closed ? 1 : vy, k = Math.min(1, dt * 7);
    if (v === 0) { stage.track.pose(c.d - .34, c.side, q); A.set(q.x, q.y + TABLE + .2, q.z); stage.track.pose(c.d + .22, c.side, q); B.set(q.x, q.y + TABLE + .02, q.z); cam.fov = 62; } else if (v === 1) { const a = menu ? now * .00008 : 0, d = 2.35 * Math.max(1, 1.5 / cam.aspect); A.set(Math.sin(a) * d, TABLE + 1.35, Math.cos(a) * d); B.set(0, TABLE - .05, menu ? 0 : .12); cam.fov = 50; } else { const x = Math.sign(m.position.x || 1) * 1.45, z = m.position.z > 0 ? 1.2 : -1.2; A.set(x, TABLE + .42, z); B.copy(m.position).y += TABLE; cam.fov = 38; k = pos.distanceTo(A) > 1 ? 1 : k; }
    if (v !== frame.v) { k = 1; frame.v = v; } pos.lerp(A, k); look.lerp(B, v === 2 ? Math.min(1, dt * 12) : k); cam.position.copy(pos); cam.lookAt(look); cam.updateProjectionMatrix(); if (!menu) minimap();
    if (sound) { cars.forEach((c, i) => snd.engine(i, run && !stale && c.state !== 'off' ? c.v : 0, c.thr || 0, run ? c.slip : 0, i === me ? 0 : .5)); snd.ambient(stage.env.sound, stage.excite); }
    R.render(stage.scene, cam);
  }
}
function join(code) { if (!/^\d{4}$/.test(code)) { $('msg').textContent = 'Koden är fyra siffror.'; return; } net?.close(); $('kod').value = code; $('msg').textContent = 'Ansluter till headsetet …'; net = new Client(code, { msg: onMsg, status: s => { if (s) { $('msg').textContent = s; $('join').hidden = false; } } }); }
$('f').onsubmit = e => { e.preventDefault(); join($('kod').value.trim()); };
$('vy').onclick = () => { vy = (vy + 1) % 3; $('vy').textContent = 'Vy: ' + VY[vy]; }; addEventListener('keydown', e => { if (e.code === 'KeyV') $('vy').click(); });
$('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()?.catch?.(() => {});
$('ljud').onclick = () => { sound = !sound; if (sound) snd.init(); else snd.quiet(); snd.out && snd.setVol(sound ? .8 : 0); $('ljud').textContent = sound ? 'Ljud av' : 'Ljud på'; }; navigator.wakeLock?.request('screen').catch(() => {});
const kod = new URLSearchParams(location.search).get('kod'); if (kod) join(kod); R.setAnimationLoop(frame); if (/[?&]test/.test(location.search)) window.T = { R, frame, stage, get cars() { return cars; } };
