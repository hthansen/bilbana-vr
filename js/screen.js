// Telefon, platta eller dator som är med i spelet: ritar loppet ur den egna bilens vinkel, och kan köra den bilen.
import * as THREE from 'three';
import { Stage } from './stage.js';
import { Client } from './net.js';
import { CarView, VIEWS } from './views.js';
import { Sound } from './audio.js';
import { TABLE } from './env.js';
import { CARS, ASSISTS, NOTES } from './sim.js';
import { bindPads } from './pads.js';
import { tm, C } from './ui.js';
import { Guest } from './gast.js';
const $ = id => document.getElementById(id); await Promise.all(["italic 800 40px 'Barlow Condensed'", "600 40px 'Barlow Condensed'"].map(f => document.fonts.load(f, 'Å1'))).catch(() => {});
const stage = new Stage($('c')), R = stage.renderer, cam = new THREE.PerspectiveCamera(58, 1, .02, 130), snd = new Sound(); let sound = false;
const KEY = 'bilbana-vr-telefon', my = Object.assign({ kod: '', car: Math.random() * CARS.length | 0, color: null, assist: 'signal' }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })()), keep = () => { try { localStorage.setItem(KEY, JSON.stringify(my)); } catch {} };
const id = (() => { let v; try { v = sessionStorage.getItem(KEY); if (!v) sessionStorage.setItem(KEY, v = Math.random().toString(36).slice(2, 12)); } catch { v = Math.random().toString(36).slice(2, 12); } return v; })(), keys = {}; let drive = false, slot = -1, inT = 0, lastIn = '';
let net = null, info = null, live = null, cars = [], me = 0, ver = -1, vy = 0, last = 0, lastCue = 0, lastN = 0, lastPh = '', asked = 0; const VY = ['bak', 'inne', 'tv', 'bana'], cv = new CarView(stage), pos = new THREE.Vector3(0, 1.9, 2), look = new THREE.Vector3(0, .8, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), q = {};
function size() { if (R.xr.isPresenting) return; R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } addEventListener('resize', size); size();

function setup(m) {
  info = m; ver = m.v; stage.setEnv(m.env, m.night); stage.setTrack(m.def); stage.setCars(m.cars.map(c => ({ id: c.id, color: c.color, num: c.num })));
  slot = drive ? m.who?.[id] ?? -1 : 1; me = m.cars.findIndex(c => c.slot === slot); if (me < 0) me = Math.max(0, m.cars.findIndex(c => c.slot === 0)); garage(); cars = m.cars.map(c => ({ side: c.side, d: .155, v: 0, slide: 0, slip: 0, state: 'run', offT: 0, brk: 0, cue: 0 })); document.body.style.setProperty('--me', C.p[drive && slot >= 0 ? slot : Math.max(0, m.cars[me]?.slot ?? 0)]);
  const b = $('board'); b.replaceChildren(); if (m.board) { const h = document.createElement('h2'); h.textContent = m.board.title; b.append(h); m.board.rows.forEach((r, i) => { const d = document.createElement('div'); if (r[2] >= 0) d.className = 's' + r[2]; for (const t of [`${i + 1}. ${r[0]}`, r[1]]) { const s = document.createElement('span'); s.textContent = t; d.append(s); } b.append(d); }); }
}
function onMsg(m) {
  if (m.t === 'setup') return setup(m); if (m.t !== 's') return; live = m; live.at = performance.now(); 
  if (m.v !== ver) { if (performance.now() - asked > 400) { asked = performance.now(); net.send({ t: 'need' }); } return; }
  $('join').hidden = true; $('hud').hidden = $('tools').hidden = false;
  m.c.forEach((a, i) => { const c = cars[i]; if (!c) return; c.td = a[0]; c.v = a[1]; c.ts = a[2]; c.slip = a[3]; const st = a[4] ? 'off' : 'run'; if (st !== c.state) { c.state = st; if (st === 'off') { c.offT = a[5]; if (sound) snd.ev({ t: 'off' }); } } if (a[6]) c.off = { v: a[6][0], dir: a[6][1], d: a[6][2] }; c.brk = a[7]; c.cue = a[8]; c.laps = a[9]; c.best = a[10]; c.lastLap = a[11]; c.finish = a[12]; c.thr = a[13]; c.note = a[14]; c.pace = a[15] || undefined; if (Math.abs(c.td - c.d) > .5) c.d = c.td; });
  hud(m);
}
function hud(m) {
  const c = cars[me], ci = info.cars[me], menu = m.ph === 'menu', mine = ci?.slot === slot, pl = Math.max(0, (m.o || []).indexOf(me)), gap = pl ? m.gs?.[me] ?? m.gap : m.gap, many = info.cars.length > 2, ORD = ['etta', 'tvåa', 'trea', 'fyra'], who = mine ? 'Du' : ci?.name, p = $('pos'); $('board').hidden = !menu || !info.board; p.hidden = menu && !!info.board; $('low').hidden = menu; const [b, s] = p.children, lead = m.lead === me; p.classList.toggle('lead', !menu && m.ph !== 'count' && lead && info.cars.length > 1);
  let t = '', u = info.title; if (menu) { t = drive && slot >= 0 ? 'Du är spelare ' + (slot + 1) : 'Väntar på start'; u = 'Loppet startas i headsetet'; } else if (drive && !mine) { t = 'Du vilar det här loppet'; u = info.title; } else if (m.ph === 'count') { t = 'Gör er redo'; } else if (m.ph === 'pause') t = 'Paus'; else if (info.cars.length < 2) { t = c.finish ? 'I mål!' : who + ' kör'; } else if (c.finish) { t = lead ? who + ' vann!' : who + ' kom ' + ORD[pl]; u = `${tm(gap)} sekunder ${lead ? 'före' : 'efter'}`; } else { const o = info.cars[many ? m.o?.[pl ? 0 : 1] ?? 0 : 1 - me]; t = lead ? who + ' leder!' : who + ' ligger ' + ORD[pl]; u = `${tm(gap)} sekunder ${lead ? 'före' : 'efter'} ${o.name}`; }
  if (b.textContent !== t) b.textContent = t; if (s.textContent !== u) s.textContent = u; $('garage').hidden = !(drive && menu) || !!info.board; $('pads').hidden = !(drive && c && mine && !menu); if (!c) return; $('lap').textContent = `${Math.min(info.laps, (c.laps || 0) + 1)}/${info.laps}`; $('lastt').textContent = tm(c.lastLap); $('best').textContent = tm(c.best);
  const n0 = c.state !== 'off' && ci.assist === 'signal' && c.cue || c.note || 0, k = m.ph === 'race' && !c.finish && ci.slot >= 0 ? n0 ? 'k' + n0 : c.state === 'off' ? 'off' : '' : '', e = $('cue'); e.hidden = !k; if (k) { e.className = k; e.textContent = n0 ? NOTES[n0] : 'Av banan!'; }
  if (drive && mine && c.cue === 2 && lastCue !== 2 && ci.assist === 'signal') navigator.vibrate?.(60);
  if (sound) { if (ci.assist === 'signal' && c.cue > lastCue) snd.ev({ t: 'cue' + c.cue }); if (m.ph === 'race' && lastPh === 'count') snd.ev({ t: 'go' }); } lastCue = c.cue; lastPh = m.ph;
  const n = m.ph === 'count' ? Math.max(0, Math.min(5, m.n / .7 | 0)) : 0; if (n > lastN && sound) snd.ev({ t: 'light' }); lastN = n; stage.lamps(n, m.ph === 'race' && m.time < 3);
}
function minimap() { const g = $('map').getContext('2d'), P = stage.track.P; g.clearRect(0, 0, 300, 200); const K = stage.track.k, X = x => 150 + x * 88 * K, Z = z => 100 + z * 88 * K; g.strokeStyle = '#fbf7ec'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); P.forEach((p, i) => i % 3 || g.lineTo(X(p.x), Z(p.z))); g.closePath(); g.stroke(); stage.cars.forEach((m, i) => { g.fillStyle = info.cars[i].slot >= 0 ? C.p[info.cars[i].slot] : '#ff5a4a'; g.beginPath(); g.arc(X(m.position.x), Z(m.position.z), i === me ? 13 : 9, 0, 7); g.fill(); g.strokeStyle = '#0b2830'; g.lineWidth = 3; g.stroke(); }); }
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; const xr = R.xr.isPresenting; if (xr) guest.read(dt); sendInput(now); if (xr && !info) { guest.frame(dt); R.render(stage.scene, cam); return; } if (info) {
    const run = live && live.ph === 'race', stale = !live || performance.now() - live.at > 600; cars.forEach(c => { if (c.td === undefined) return; if (c.state === 'off') { c.d = c.td; if (run && !stale) c.offT += dt; } else { if (run && !stale) { c.d += c.v * dt; c.td += c.v * dt; } c.d += (c.td - c.d) * Math.min(1, dt * 14); c.slide += ((c.ts || 0) - c.slide) * Math.min(1, dt * 16); } });
    const menu = !live || live.ph === 'menu'; stage.excite = run ? .5 : .15; stage.update(live?.ph === 'pause' ? 0 : dt, cars, info.cars.map((c, i) => c.slot >= 0 && live?.ph === 'race' && !cars[i].finish ? (c.assist === 'signal' && cars[i].cue) || cars[i].note || 0 : 0)); const m = stage.cars[me], c = cars[me]; let back = null; if (xr) { if (sound) cars.forEach((c, i) => snd.engine(i, run && !stale && c.state !== 'off' ? c.v : 0, c.thr || 0, run ? c.slip : 0, i === me ? 0 : .5)); guest.frame(dt, m, c); R.render(stage.scene, cam); return; } cv.info = c && banner(c); const v = menu || !m || !stage.track.closed ? 'bana' : VY[vy]; let k = Math.min(1, dt * 7);
    if (v === 'bana') { const a = menu ? now * .00008 : 0, d = 2.35 * Math.max(1, 1.5 / cam.aspect); A.set(Math.sin(a) * d, TABLE + 1.35, Math.cos(a) * d); B.set(0, TABLE - .05, menu ? 0 : .12); if (v !== frame.v) k = 1; cam.up.set(0, 1, 0); cam.fov = 50; cam.near = .02; pos.lerp(A, k); look.lerp(B, k); cam.position.copy(pos); cam.lookAt(look); cam.updateProjectionMatrix(); } else back = cv.apply(cam, me, c, v, dt);
    frame.v = v; if (!menu) minimap();
    if (sound) { cars.forEach((c, i) => snd.engine(i, run && !stale && c.state !== 'off' ? c.v : 0, c.thr || 0, run ? c.slip : 0, i === me ? 0 : .5)); }
    R.render(stage.scene, cam); back?.();
  }
}
// Det instrumentpanelen i bilen visar
const banner = c => { const ci = info.cars[me], n = info.cars.length, pl = Math.max(0, (live?.o || []).indexOf(me)), sek = (pl ? live?.gs?.[me] ?? live?.gap : live?.gap) || 0; return { v: c.v || 0, thr: c.thr || 0, brk: c.brk || 0, cue: c.cue, note: (c.state !== 'off' && ci?.assist === 'signal' && c.cue) || c.note || 0, pace: c.pace, off: c.state === 'off' && c.offT < 1.9, end: !!c.finish, lights: live?.ph === 'count' ? Math.max(0, Math.min(5, live.n / .7 | 0)) : undefined, lap: `${Math.min(info.laps, (c.laps || 0) + 1)}/${info.laps}`, pos: n > 1 ? pl : undefined, gap: n > 1 && live?.ph === 'race' ? (pl ? '–' : '+') + sek.toFixed(1).replace('.', ',') : '' }; };
// ---------- Köra i VR med ett eget headset ----------
const guest = new Guest({ stage, R, cam, my, colors: () => COLORS, changed: () => changed(), banner, state: () => ({ info, live, slot, me, msg: $('join').hidden ? '' : $('msg').textContent, title: $('pos').children[0].textContent, sub: $('pos').children[1].textContent }), click: () => { if (sound) snd.ev({ t: 'click' }); }, done: () => { size(); net?.hi(); } });
const goVR = () => { if (!sound) $('ljud').click(); guest.start().then(() => net?.hi()).catch(e => { $('msg').textContent = $('info').textContent = 'VR gick inte att starta: ' + e.message; }); };
navigator.xr?.isSessionSupported('immersive-vr').then(ok => { $('fvr').hidden = $('gvr').hidden = !ok; if (ok) document.querySelector('#f button[value=kor]').className = ''; }).catch(() => {}); $('gvr').onclick = goVR;
// ---------- Köra med telefonen ----------
const pad = bindPads(() => { if (!sound) $('ljud').click(); });
function sendInput(now) { // gas och broms ungefär 30 gånger i sekunden medan man kör
  if (!drive || !net || slot < 0 || !live || live.ph === 'menu' || now - inT < 32) return; const g = Math.max(pad[0][0], guest.gas, keys.KeyW || keys.ArrowUp ? 1 : 0), b = Math.max(pad[0][1], guest.brake, keys.KeyS || keys.ArrowDown ? 1 : 0), s = g + ',' + b;
  if (s === lastIn && now - inT < 90) return; lastIn = s; inT = now; net.send({ t: 'in', id, g: Math.round(g * 100) / 100, b: Math.round(b * 100) / 100 });
}
addEventListener('keydown', e => { keys[e.code] = true; }); addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const COLORS = ['#d8232a', '#ff7a1a', '#f2b705', '#1f8a4c', '#12a5a0', '#1d5bd1', '#6a3fc4', '#e86a92', '#e9e4d4', '#25282d'], hello = () => ({ id, drive, vr: R.xr.isPresenting, car: my.car, color: my.color, assist: my.assist }), changed = () => { keep(); garage(); net?.hi(); };
function garage() { // välj bil, färg och körhjälp på den egna skärmen
  const c = CARS[my.car] || CARS[0], n = document.createElement('small'); n.textContent = `${c.kind}, ${my.car + 1} av ${CARS.length}`; $('bil').replaceChildren(c.name, n); $('info').textContent = drive && info && slot < 0 ? 'Alla platser är tagna. Be den som har headsetet att välja fler spelare.' : '';
  $('farg').replaceChildren(...COLORS.map(k => { const b = document.createElement('button'); b.style.background = k; b.style.setProperty('--f', k); b.className = (my.color || c.color) === k ? 'on' : ''; b.setAttribute('aria-label', 'Färg ' + k); b.onclick = () => { my.color = k; changed(); }; return b; }));
  $('hjalp').replaceChildren(...ASSISTS.map(a => { const b = document.createElement('button'); b.textContent = a.name; b.className = my.assist === a.id ? 'on' : ''; b.onclick = () => { my.assist = a.id; changed(); }; return b; }));
}
const step = d => () => { my.car = (my.car + d + CARS.length) % CARS.length; my.color = null; changed(); }; $('fore').onclick = step(-1); $('nasta').onclick = step(1);
function join(code) { if (!/^\d{4}$/.test(code)) { $('msg').textContent = 'Koden är fyra siffror.'; return; } net?.close(); $('kod').value = my.kod = code; keep(); document.body.classList.toggle('kor', drive); $('msg').textContent = 'Ansluter till headsetet …'; net = new Client(code, { msg: onMsg, hello, status: s => { if (s) { $('msg').textContent = s; $('join').hidden = false; $('garage').hidden = $('pads').hidden = true; } } }); }
$('f').onsubmit = e => { e.preventDefault(); const val = e.submitter?.value; drive = val !== 'titta'; const code = $('kod').value.trim(); if (val === 'vr' && /^\d{4}$/.test(code)) goVR(); join(code); }; addEventListener('pagehide', () => { if (drive) net?.send({ t: 'bye', id }); });
document.addEventListener('touchmove', e => { if (drive && $('join').hidden) e.preventDefault(); }, { passive: false }); for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
$('vy').onclick = () => { vy = (vy + 1) % 4; $('vy').textContent = 'Vy: ' + VIEWS[VY[vy]]; }; addEventListener('keydown', e => { if (e.code === 'KeyV') $('vy').click(); });
$('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()?.catch?.(() => {});
$('ljud').onclick = () => { sound = !sound; if (sound) snd.init(); else snd.quiet(); snd.out && snd.setVol(sound ? .8 : 0); $('ljud').textContent = sound ? 'Ljud av' : 'Ljud på'; }; navigator.wakeLock?.request('screen').catch(() => {});
$('kod').value = new URLSearchParams(location.search).get('kod') || my.kod; R.setAnimationLoop(frame); if (/[?&]test/.test(location.search)) window.T = { R, frame, stage, pad, guest, cam, get slot() { return slot; }, get live() { return live; }, get info() { return info; }, get cars() { return cars; } };
