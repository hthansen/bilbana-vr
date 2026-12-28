import * as THREE from 'three';
import qrcode from '../lib/qrcode.mjs';
import { Stage, CUES } from './stage.js';
import { Kupe, REAL, EYE } from './kupe.js';
import { ENVS, TABLE } from './env.js';
import { PRESETS, PIECES, LEVEL, Track, analyse, canPlace, complete, randomTrack, dims, topOf, scaleOf } from './track.js';
import { CARS, ASSISTS, NOTES, Race } from './sim.js';
import { Champ, MODES, POINTS } from './champ.js';
import { Panel, C, font, tm, clock } from './ui.js';
import { Sound } from './audio.js';
import { CarView, VIEWS as CAMS } from './views.js';
import { Host, newCode } from './net.js';
import { mat4, Builder, ZK } from './geo.js';
import { bindPads } from './pads.js';
import { Room, MIN, MAX } from './rum.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
await Promise.all([document.fonts.load(font(40, true), 'Åäö1'), document.fonts.load(font(40), 'Åäö1')]).catch(() => {});

// ---------- Inställningar som sparas ----------
const KEY = 'bilbana-vr-1';
const S = Object.assign({ players: 1, mode: 'lopp', tracks: ['ovalen'], laps: 5, env: 'gp', night: false, level: 1, solo: false, zv: .8, zs: 1, hand: 'right', vol: .8, q: 2, qv: 1, fs: 1, cam: 'bana', tv: '', custom: [], p: [{ car: 0, color: null, assist: 'signal' }, { car: 1, color: null, assist: 'signal' }], code: newCode() }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
while (S.p.length < 4) S.p.push({ car: S.p.length, color: null, assist: 'signal' }); if (!ENVS[S.env]) S.env = 'gp'; const room = new Room(S.rum); let ar = false, placeBack = 'home'; const inRoom = () => ar && inXR() && S.env === 'rum', keepRoom = () => { S.rum = { s: +room.s.toFixed(3), y: +room.pos.y.toFixed(3), b: +room.bed.toFixed(3) }; save(); if (!race) preview(); };
// Zoom: hur stor banan ser ut. I VR är det spelaren som växer eller krymper, i det egna rummet ändras banans storlek, på skärmen flyttas kameran
const zoomBy = f => { if (inRoom()) room.s = clamp(room.s * f, MIN, MAX); else if (inXR()) S.zv = clamp(S.zv * f, .25, 2.5); else S.zs = clamp(S.zs * f, .2, 3.5); ui.dirty = true; }, zoomNow = () => Math.round((inRoom() ? room.s / .6 : inXR() ? S.zv : S.zs) * 100) + ' %', zoomStep = f => { zoomBy(f); if (inRoom()) keepRoom(); else save(); };
const perLevel = def => LEVEL * scaleOf(def) * room.s; // ett höjdsteg i riktiga meter
// Bana klar att köra: fyra spår vid fler än två bilar, och i det egna rummet justeras backarna så att toppen hamnar precis på sängen
function fit(def, n = 2) { const d = { ...def }; if (n > 2) d.n = 4; if (inRoom() && room.bed) { const top = topOf(def), lh = top > 1 ? room.bed / (room.s * scaleOf(d) * top) : 0; if (lh >= .07 && lh <= .165) { d.lh = +lh.toFixed(4); d.b = 1; } } return d; }
S.custom = S.custom.filter(t => analyse(t).closed);
const touch = matchMedia('(pointer:coarse)').matches, flat = () => !inXR() && (touch || Math.min(innerWidth, innerHeight) < 620); // pekskärm: menyn ritas platt över hela ytan
if (!S.gv) { S.gv = 1; if (touch) S.q = 1; }
const all = () => [...PRESETS, ...S.custom], byId = id => all().find(t => t.id === id) || PRESETS[0];
S.tracks = S.tracks.filter(id => all().some(t => t.id === id)); if (!S.tracks.length) S.tracks = ['ovalen'];
const COLORS = ['#d8232a', '#ff7a1a', '#f2b705', '#1f8a4c', '#12a5a0', '#1d5bd1', '#6a3fc4', '#e86a92', '#e9e4d4', '#25282d'];
const carOf = i => CARS[S.p[i].car], colOf = i => S.p[i].color || carOf(i).color;

const stage = new Stage($('c')), { renderer: R, scene, board } = stage, snd = new Sound(); snd.vol = S.vol;
const cam = new THREE.PerspectiveCamera(70, 1, .05, 130), rig = new THREE.Group(); rig.add(cam); scene.add(rig);
const ui = new Panel(1400, 880, 1.9), hud = new Panel(960, 300, 1.75), uiRoot = new THREE.Group(); ui.mesh.position.y = 1.74; hud.mesh.position.y = 1.62; uiRoot.add(ui.mesh, hud.mesh); scene.add(uiRoot);

// ---------- Tävling ----------
let screen = 'home', race = null, heat = null, champ = null, phase = '', cnt = 0, lightsOut = 0, doneT = 0, pauseWhy = '', trackPage = 0, build = null, confirmDel = null, result = null, lastCue = [0, 0, 0, 0];
const trackCache = new Map(), makeTrack = d => { const k = [d.x, d.z, d.p, d.g, d.n, d.lh].join(); if (!trackCache.has(k)) { if (trackCache.size > 20) trackCache.clear(); trackCache.set(k, new Track(d)); } return trackCache.get(k); }, champTrack = d => makeTrack(fit(d, S.mode === 'gp' ? S.players : 2));
const human = i => ({ name: 'Spelare ' + (i + 1), car: carOf(i), color: colOf(i), assist: S.p[i].assist, slot: i, human: true });
const grid = l => l.map((d, i) => ({ d: .155, side: i ? -1 : 1, slide: 0, slip: 0, v: 0, state: 'run', brk: 0, cue: 0 }));
const go = s => { screen = s; ui.dirty = true; stage.excite = .15; preview(); };

function preview() { // vad som syns på bordet medan man är i menyerna
  if (race) return; stage.setEnv(S.env, S.night);
  const hs = [...Array(S.players)].map((_, i) => human(i)), n = heat && screen === 'match' ? heat.length : S.players;
  if (screen === 'build') { stage.setTrack(fit(build)); stage.setCars([]); }
  else { stage.setTrack(fit(heat && screen === 'match' ? champ ? champ.track : byId(S.tracks[0]) : byId(S.tracks[S.tracks.length - 1]), n)); const l = heat && screen === 'match' ? heat : hs; stage.setCars(l.map((d, i) => ({ id: d.car.id, color: d.color, num: d.human ? d.slot + 1 : 7 }))); }
  stage.lamps(0); showroom();
}
function showroom() { stage.cars.forEach(m => m.scale.setScalar(1)); }
function begin() { // från bilvalet
  save(); const hs = [...Array(S.players)].map((_, i) => human(i));
  if (S.mode === 'lopp') { champ = null; heat = S.players > 1 ? hs : S.solo ? hs : [hs[0], { name: 'Datorn', car: CARS[(S.p[0].car + 3) % CARS.length], human: false, skill: [.35, .62, .92][S.level] }]; }
  else { champ = new Champ(S.mode, hs, S.level, S.tracks.map(byId), S.laps); heat = champ.next(champTrack); }
  go('match');
}
function startHeat() {
  snd.init(); const def = fit(champ ? champ.track : byId(S.tracks[0]), heat.length), drv = heat.map(d => missing(d) ? { ...d, human: false, name: 'Datorn', skill: [.35, .62, .92][S.level] } : d); stage.setEnv(S.env, S.night); stage.setTrack(def); stage.setCars(drv.map(d => ({ id: d.car.id, color: d.color, num: d.human ? d.slot + 1 : 7 })));
  race = new Race(stage.track, drv, S.laps); phase = 'count'; cnt = -1; lightsOut = 3.5 + .4 + Math.random() * 1.1; doneT = 0; lastCue = [0, 0, 0, 0]; lostT = 0; screen = 'race'; hud.dirty = true; setupVer++; fps.n = 0;
}
function finishHeat() {
  const o = race.order(); result = { rows: o.map(c => ({ name: c.dr.name, slot: c.dr.human ? c.dr.slot : -1, time: c.finish, dnf: c.dnf, best: c.best, crashes: c.crashes })), title: champ ? champ.title : 'Snabblopp', trackName: (champ ? champ.track : byId(S.tracks[0])).name };
  const times = race.cars.map(c => c.finish); race = null; snd.quiet(); if (champ) champ.report(heat, times, champTrack); go('result'); netBoard();
}
function next() { if (champ && !champ.done) { heat = champ.next(champTrack); if (heat) return go('match'); } if (champ) { if (screen !== 'table') { go('table'); netBoard(); stage.excite = 1; return; } } champ = null; heat = null; go('home'); netBoard(); }
function quit() { race = null; champ = null; heat = null; snd.quiet(); go('home'); netBoard(); }
function pause(why = '') { if (race && phase !== 'pause') { pauseWhy = why; race.was = phase; phase = 'pause'; screen = 'pause'; ui.dirty = true; snd.quiet(); } }
function resume() { for (const c of race.cars) if (c.gone) { c.gone = false; if (c.dr.slot > 0 && !local(c.dr.slot) && !remoteAt(c.dr.slot) || missing(c.dr)) c.dr = { ...c.dr, human: false, name: 'Datorn', skill: .5 }; } setupVer++; if (race.was === 'count') cnt = -1; phase = race.was; screen = 'race'; }

// ---------- Paneler ----------
const wizard = (p, step, title) => { p.text(title, 60, 104, 74, { b: true }); if (step) p.text(`Steg ${step} av 2`, 1340, 92, 32, { a: 'right', c: C.dim }); };
const foot = (p, back, label, fn, off) => { p.btn('back', 60, 772, 240, 76, 'Tillbaka', back); if (label) p.btn('next', 980, 762, 360, 90, label, fn, { go: true, off, size: 46 }); };
const VIEWS = {
  home(p) {
    p.text('Bilbana VR', 60, 128, 104, { b: true }); p.map(byId(S.tracks[0]), 1040, 44, 290, 104, C.go, { lw: 8 });
    p.text('Vad vill du köra?', 60, 206, 34, { c: C.dim }); Object.entries(MODES).forEach(([k, m], i) => p.btn(k, 60 + (i % 2) * 400, 226 + (i / 2 | 0) * 142, 384, 126, m.name, () => { S.mode = k; if (k === 'gp' && S.tracks.length < 2) S.tracks = ['ovalen', 'bron', 'storapriset']; go('track'); }, { sub: m.text, size: 48, center: false }));
    p.text('Hur många spelar?', 900, 206, 34, { c: C.dim }); [1, 2, 3, 4].forEach(n => p.btn('pl' + n, 900 + (n - 1) * 112, 226, 104, 84, n, () => { setPlayers(n); preview(); }, { sel: S.players === n, size: 52 })); p.text(['Mot datorn', touch && !inXR() ? 'På samma skärm, eller var sin telefon' : 'En kontroll var, eller egen telefon', 'De andra kör på telefon eller iPad', 'De andra kör på telefon eller iPad'][S.players - 1], 900, 346, 28, { c: C.dim, w: 440 });
    p.btn('scr', 900, 368, 440, 126, 'Anslut telefon eller iPad', () => { openHost(); go('screen'); }, { sub: `Kod ${S.code}` + (host?.count ? `, ${host.count} ansluten` + (host.count > 1 ? 'a' : '') : ''), size: 38 });
    p.btn('build', 60, 526, 784, 104, 'Bygg egen bana', () => { build = fresh(inRoom() ? 1 : 0); go('build'); }, { size: 48 });
    p.btn('set', 900, 526, 440, 104, 'Styrning och ljud', () => go('settings'), { size: 40 });
    p.text(inXR() ? 'Avtryckaren är gasen. Greppknappen på sidan är bromsen.' : touch ? 'Håll fingret på GAS. Dra uppåt för mer fart, nedåt för mindre.' : 'Spelare 1: W gas, S broms.  Spelare 2: ↑ gas, ↓ broms.', 60, 712, 36); p.text(inRoom() ? 'Greppknappen flyttar banan när menyn är uppe. Styrspaken framåt och bakåt zoomar. B eller Y: paus.' : inXR() ? 'Styrspak: framåt och bakåt zoomar, i sidled flyttar dig runt bordet. B eller Y: paus.' : touch ? 'BROMS sitter på andra sidan. Byt kameravy med Vy, zooma med + och –.' : 'Dra med musen för att titta runt, rulla för att zooma. P: paus. V: byt kameravy.', 60, 760, 32, { c: C.dim });
    if (inXR()) p.btn('exit', 1100, 772, 240, 76, 'Lämna VR', () => R.xr.getSession()?.end());
  },
  track(p) {
    const multi = S.mode !== 'lopp'; wizard(p, 1, multi ? 'Välj banor' : 'Välj bana'); if (multi) p.text('Banorna körs i den ordning du väljer dem', 60, 146, 30, { c: C.dim });
    const l = all(), per = 8, pages = Math.ceil(l.length / per); trackPage = Math.min(trackPage, pages - 1);
    l.slice(trackPage * per, trackPage * per + per).forEach((t, i) => { const x = 60 + (i % 4) * 199, y = 170 + (i / 4 | 0) * 256, n = S.tracks.indexOf(t.id), sel = n >= 0; p.btn('t' + t.id, x, y, 188, 242, '', () => { if (!multi) S.tracks = [t.id]; else if (sel) { if (S.tracks.length > 1) S.tracks.splice(n, 1); } else S.tracks.push(t.id); save(); preview(); }, { sel, body: ink => { p.map(t, x + 20, y + 40, 148, 110, ink, { lw: 7 }); p.text(t.name, x + 94, y + 208, 32, { b: true, c: ink, a: 'center', w: 172 }); if (/[oq]/.test(t.p)) p.text('loop', x + 172, y + 34, 24, { a: 'right', c: ink }); if (sel && multi) { p.box(x + 10, y + 10, 46, 46, C.bad, 23); p.text(n + 1, x + 32, y + 45, 34, { b: true, a: 'center' }); } } }); });
    if (pages > 1) { p.btn('pg', 60, 688, 384, 62, `Sida ${trackPage + 1} av ${pages}, visa nästa`, () => trackPage = (trackPage + 1) % pages, { size: 28 }); const own = S.custom.find(t => t.id === S.tracks[S.tracks.length - 1]); if (own) { p.btn('ed', 458, 688, 186, 62, 'Ändra', () => { build = { ...own }; go('build'); }, { size: 28 }); p.btn('del', 658, 688, 186, 62, confirmDel === own.id ? 'Säker?' : 'Ta bort', () => { if (confirmDel !== own.id) { confirmDel = own.id; return; } confirmDel = null; S.custom = S.custom.filter(t => t !== own); S.tracks = S.tracks.filter(t => t !== own.id); if (!S.tracks.length) S.tracks = ['ovalen']; save(); preview(); }, { size: 28 }); } }
    p.step('laps', 900, 60, 440, 'Antal varv', S.laps, () => S.laps = clamp(S.laps - (S.laps > 20 ? 5 : 1), 1, 50), () => S.laps = clamp(S.laps + (S.laps >= 20 ? 5 : 1), 1, 50));
    p.text('Miljö', 900, 218, 30, { c: C.dim }); Object.entries(ENVS).forEach(([k, e], i) => p.btn('e' + k, 900 + (i % 2) * 224, 232 + (i >> 1) * 132, 216, 122, k === 'rum' && ar ? 'Ditt eget rum' : e.name, () => { S.env = k; aligned = false; settle = 0; save(); preview(); }, { sel: S.env === k, off: k === 'rum' && inXR() && !ar, size: 34 }));
    [0, 1].forEach(n => p.btn('n' + n, 900 + n * 224, 508, 216, 70, n ? 'Kväll' : 'Dag', () => { S.night = !!n; save(); preview(); }, { sel: S.night === !!n }));
    if (S.players < 2 || multi) { p.text('Datorns förare', 900, 622, 30, { c: C.dim }); const sl = S.players < 2 && !multi; ['Lätt', 'Medel', 'Svår'].concat(sl ? ['Ingen'] : []).forEach((t, i, a) => { const w = (440 - 8 * (a.length - 1)) / a.length; p.btn('l' + i, 900 + i * (w + 8), 636, w, 70, t, () => { if (i === 3) S.solo = true; else { S.solo = false; S.level = i; } }, { sel: sl && S.solo ? i === 3 : S.level === i, size: 32 }); }); }
    foot(p, () => go('home'), 'Välj bil', () => { save(); go('cars'); });
  },
  cars(p) {
    wizard(p, 2, S.players > 1 ? 'Välj bilar' : 'Välj bil'); const one = S.players === 1 || !local(1), rest = [1, 2, 3].filter(i => i < S.players && !local(i));
    for (let i = 0; i < (one ? 1 : 2); i++) {
      const x = 60 + i * 650, w = 630, s = S.p[i], c = CARS[s.car], mod = d => { s.car = (s.car + d + CARS.length) % CARS.length; s.color = null; save(); preview(); };
      p.box(x, 140, w, 610, '#0f323b', 24); p.box(x, 140, w, 12, C.p[i], 6); p.text('Spelare ' + (i + 1), x + 26, 196, 32, { c: C.p[i] }); if (!touch || inXR()) { if (i) p.text(S.hand === 'right' ? 'vänster kontroll' : 'höger kontroll', x + w - 26, 196, 28, { a: 'right', c: C.dim }); else { p.text('Kontroll:', x + w - 296, 196, 28, { a: 'right', c: C.dim }); [['left', 'Vänster'], ['right', 'Höger']].forEach(([k, t], j) => p.btn('hd' + k, x + w - 282 + j * 134, 160, 126, 50, t, () => { S.hand = k; save(); }, { sel: S.hand === k, size: 28 })); } }
      p.btn('c-' + i, x + 20, 214, 76, 110, '‹', () => mod(-1), { size: 60 }); p.btn('c+' + i, x + w - 96, 214, 76, 110, '›', () => mod(1), { size: 60 }); p.text(c.name, x + w / 2, 272, 66, { b: true, a: 'center' }); p.text(`${c.kind}, ${s.car + 1} av ${CARS.length}`, x + w / 2, 312, 30, { a: 'center', c: C.dim });
      [['Fart', (c.top - 2.4) / .95], ['Gas', (c.acc - 2.5) / 1.45], ['Grepp', (c.grip - 4) / 2], ['Broms', (c.brake - 4.4) / 2.1]].forEach(([t, v], k) => { const X = x + 26 + (k % 2) * 296, Y = 366 + (k / 2 | 0) * 44; p.text(t, X, Y, 28, { c: C.dim }); p.box(X + 84, Y - 18, 190, 16, '#1b4a56', 8); p.box(X + 84, Y - 18, 190 * clamp(v, .12, 1), 16, C.cream, 8); });
      COLORS.forEach((k, j) => { const X = x + 26 + j * 58.5; p.btn('k' + i + j, X, 440, 52, 52, '', () => { s.color = k; save(); preview(); }, { body: () => { p.box(X, 440, 52, 52, k, 14); if (colOf(i) === k || p.over === 'k' + i + j) { p.g.strokeStyle = '#fff'; p.g.lineWidth = 5; p.g.strokeRect(X + 8, 448, 36, 36); } } }); });
      ASSISTS.forEach((a, j) => p.btn('a' + i + j, x + 20 + j * 198, 520, 190, 76, a.name, () => { s.assist = a.id; save(); }, { sel: s.assist === a.id, size: 32 })); p.text(ASSISTS.find(a => a.id === s.assist).text, x + 26, 640, 32); p.text({ auto: 'Snällast. En bra förare utan hjälp är lite snabbare.', signal: 'SLÄPP eller BROMSA syns vid bilen och känns i handen.', off: 'Snabbast när du kan banan.' }[s.assist], x + 26, 684, 28, { c: C.dim });
    }
    if (one) { const t = byId(S.tracks[0]); p.map(t, 760, 170, 540, 330, C.ink, { lw: 13 }); p.text(S.mode === 'lopp' ? t.name : S.tracks.map(k => byId(k).name).join(', '), 1030, 580, 50, { b: true, a: 'center', w: 560 }); p.text(`${MODES[S.mode].name}, ${S.laps} varv. ${ENVS[S.env].name}, ${S.night ? 'kväll' : 'dag'}.`, 1030, 630, 32, { a: 'center', c: C.dim, w: 580 }); }
    if (rest.length) p.text(rest.map(i => `Spelare ${i + 1} ${remoteAt(i) ? 'väljer på sin skärm' : 'är inte ansluten'}`).join('. ') + '.', 330, 820, 28, { c: C.dim, w: 630 }); foot(p, () => go('track'), 'Till start', begin);
  },
  match(p) {
    const t = champ ? champ.track : byId(S.tracks[0]); p.text(champ ? `${MODES[champ.mode].name}: ${champ.title}` : 'Snabblopp', 700, 110, 74, { b: true, a: 'center', w: 1280 }); p.text(`${t.name}, ${S.laps} varv`, 700, 162, 36, { a: 'center', c: C.dim });
    const many = heat.length > 2; heat.forEach((d, i) => { const W = many ? 310 : 400, x = many ? 60 + i * 323 : i ? 940 : 60, col = d.human ? C.p[d.slot] : C.cream; p.box(x, 230, W, 300, '#0f323b', 24); p.box(x, 230, W, 12, col, 6); p.text(d.name, x + W / 2, 330, many ? 50 : 58, { b: true, a: 'center', c: col, w: W - 30 }); p.text(d.car.name, x + W / 2, 384, 40, { a: 'center' }); p.text(missing(d) ? 'Datorn kör om ingen ansluter' : d.human ? ASSISTS.find(a => a.id === d.assist).name : 'Körs av datorn', x + W / 2, 432, 28, { a: 'center', c: missing(d) ? C.go : C.dim, w: W - 20 }); if (d.human) p.text(missing(d) ? 'Inte ansluten' : !local(d.slot) ? 'Kör på sin egen skärm' : solo() && inXR() ? 'Valfri kontroll' : inXR() ? (S.hand === 'right') === !d.slot ? 'Håll höger kontroll' : 'Håll vänster kontroll' : d.slot ? touch ? 'Knapparna till höger' : 'Tangenter: ↑ och ↓' : touch ? S.players > 1 ? 'Knapparna till vänster' : 'Knapparna på skärmen' : 'Tangenter: W och S', x + W / 2, 484, 30, { a: 'center', w: W - 20 }); });
    if (!many) p.map(t, 500, 235, 400, 290, C.ink, { lw: 11 }); if (S.players > 1) p.text(`Anslut fler med koden ${S.code} på ${addr()}`, 700, 600, 32, { a: 'center', c: C.dim, w: 1200 });
    if (S.players > 1) p.btn('scr2', 980, 624, 360, 84, 'Visa anslutna', () => { openHost(); go('screen'); }, { size: 34 }); if (inXR()) [['', 'Vid bordet'], ['inne', 'Sitt i bilen']].forEach(([k, t], i) => p.btn('si' + i, 60 + i * 222, 624, 212, 84, t, () => { S.tv = k; save(); }, { sel: (S.tv === 'inne') === !!i, size: 36 }));
    foot(p, quit, 'Starta!', startHeat);
  },
  pause(p) { p.text('Paus', 700, 200, 120, { b: true, a: 'center' }); if (pauseWhy) p.text(pauseWhy, 700, 262, 38, { a: 'center', c: C.go }); p.btn('r', 420, 320, 560, 120, 'Fortsätt', resume, { go: true, size: 60 }); p.btn('o', 420, 460, 560, 100, 'Kör om loppet', startHeat, { size: 44 }); p.btn('q', 420, 580, 560, 100, champ ? 'Avbryt tävlingen' : 'Till menyn', quit, { size: 44 }); },
  result(p) {
    const w = result.rows[0]; p.text(result.rows.length > 1 ? `${w.name} vinner!` : 'I mål!', 60, 128, 92, { b: true, c: w.slot >= 0 ? C.p[w.slot] : C.ink, w: 1280 }); p.text(`${result.title}, ${result.trackName}, ${S.laps} varv`, 60, 180, 36, { c: C.dim });
    ['Tid', 'Bästa varv', 'Avåkningar'].forEach((t, i) => p.text(t, 780 + i * 270, 262, 30, { c: C.dim, a: 'right' })); const rh = result.rows.length > 2 ? 104 : 130; result.rows.forEach((r, i) => { const y = 286 + i * rh - (rh < 130 ? 8 : 0); p.box(60, y, 1280, rh - 14, i ? '#0f323b' : C.card, 20); p.text(i + 1, 116, y + 80, 74, { b: true, a: 'center', c: r.slot >= 0 ? C.p[r.slot] : C.ink }); p.text(r.name, 180, y + 74, 52, { b: true, w: 400 }); p.text(r.dnf ? 'ej i mål' : clock(r.time), 780, y + 74, 48, { a: 'right' }); p.text(tm(r.best), 1050, y + 74, 48, { a: 'right' }); p.text(r.crashes, 1320, y + 74, 48, { a: 'right' }); });
    if (result.rows.length > 1) p.text(`Avstånd i mål: ${tm(result.rows[1].time - w.time)} sekunder`, 60, result.rows.length > 2 ? 740 : 600, 36, { c: C.dim }); if (!champ) p.btn('again', 640, 762, 320, 90, 'Kör igen', startHeat, { size: 42 }); foot(p, quit, champ ? champ.mode === 'gp' || champ.done ? 'Se ställningen' : 'Vidare' : 'Till menyn', () => { if (champ && champ.mode === 'gp' && !champ.done) go('table'); else next(); });
  },
  table(p) {
    const done = champ.done; p.text(done ? `${champ.champion.name} vinner ${{ cup: 'cupen', gp: 'grand prix', mini: 'turneringen' }[champ.mode]}!` : 'Ställningen', 60, 122, 78, { b: true, w: 1280, c: done && champ.champion.human ? C.p[champ.champion.slot] : C.ink });
    if (champ.mode === 'cup') { const rounds = ['Kvartsfinal', 'Semifinal', 'Final']; champ.bracket.slice(0, 3).forEach((l, r) => { p.text(rounds[r], 60 + r * 435, 190, 32, { c: C.dim }); const n = l.length / 2, gap = 540 / n; for (let i = 0; i < n; i++) { const y = 212 + gap * i + (gap - 118) / 2; p.box(60 + r * 435, y, 410, 118, '#0f323b', 16); [l[i * 2], l[i * 2 + 1]].forEach((d, k) => { const won = champ.bracket[r + 1]?.includes(d); p.text(d.name, 84 + r * 435, y + 48 + k * 50, 38, { b: won, c: d.human ? C.p[d.slot] : won ? C.ink : C.dim, w: 360 }); }); } }); }
    else champ.standings().forEach((d, i) => { const n = champ.drivers.length, h = n > 4 ? 66 : 110, y = 180 + i * (h + 6), m = y + h / 2 + 14; p.box(60, y, 1280, h, d.human ? C.hi : '#0f323b', 14); p.text(i + 1, 110, m, 42, { b: true, a: 'center' }); p.text(d.name, 170, m, 42, { b: d.human, c: d.human ? C.p[d.slot] : C.ink }); p.text(d.car.name, 640, m, 32, { c: C.dim }); p.text(d.wins === 1 ? '1 vinst' : d.wins + ' vinster', 1080, m, 32, { a: 'right', c: C.dim }); p.text(d.pts + ' p', 1310, m, 44, { b: true, a: 'right' }); });
    p.btn('next', 980, 762, 360, 90, done ? 'Till menyn' : 'Nästa lopp', next, { go: true, size: 46 }); if (!done) p.btn('back', 60, 772, 300, 76, 'Avbryt tävlingen', quit, { size: 32 });
  },
  screen(p) {
    const url = new URL('skarm.html?kod=' + S.code, location.href).href; p.text('Anslut telefon eller iPad', 60, 112, 78, { b: true }); p.text('Öppna adressen på telefonen, på samma wifi som headsetet, och skriv koden.', 60, 176, 34); p.text('Koden är alltid densamma, så telefonen minns den till nästa gång.', 60, 220, 34, { c: C.dim });
    p.text(addr(), 60, 296, 44, { b: true, w: 780 }); p.text([...S.code].join(' '), 60, 446, 160, { b: true, c: C.go }); p.text(host?.count ? '' : host?.status || '', 560, 430, 30, { c: C.dim, w: 280 });
    [0, 1, 2, 3].forEach(i => { const on = i < S.players, X = 60 + (i % 2) * 400, Y = 490 + (i >> 1) * 104; p.box(X, Y, 384, 90, '#0f323b', 16); p.box(X, Y, 10, 90, on ? C.p[i] : C.line, 5); p.text('Spelare ' + (i + 1), X + 28, Y + 40, 34, { b: true, c: on ? C.p[i] : C.dim }); p.text(!on ? 'Ledig plats' : !local(i) ? remoteAt(i) ? 'Telefon eller iPad' : 'Väntar på telefon' : inXR() ? 'Kontroll' : 'Här', X + 28, Y + 74, 27, { c: C.dim }); });
    const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), s = Math.floor(400 / (n + 4)), W = s * (n + 4), x = 1340 - W, y = 250; p.box(x, y, W, W, '#fff', 12); p.g.fillStyle = '#000'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) p.g.fillRect(x + (j + 2) * s, y + (i + 2) * s, s, s);
    foot(p, () => go(heat ? 'match' : 'home')); if (!inXR()) p.btn('open', 980, 762, 360, 90, 'Öppna i ny flik', () => window.open(url, '_blank'), { size: 38 });
  },
  settings(p) {
    p.text('Styrning och ljud', 60, 112, 78, { b: true }); p.text('Vilken hand kör spelare 1 med?', 60, 200, 34, { c: C.dim });[['right', 'Höger'], ['left', 'Vänster']].forEach(([k, t], i) => p.btn('h' + k, 60 + i * 250, 218, 236, 90, t, () => { S.hand = k; save(); }, { sel: S.hand === k, size: 42 })); p.text('Spelare 2 får den andra kontrollen.', 60, 352, 30, { c: C.dim });
    p.step('vol', 700, 172, 440, 'Ljud', Math.round(S.vol * 10), () => { S.vol = clamp(+(S.vol - .1).toFixed(1), 0, 1); snd.setVol(S.vol); save(); }, () => { S.vol = clamp(+(S.vol + .1).toFixed(1), 0, 1); snd.setVol(S.vol); save(); });
    p.text('Grafik (skärpan i headsetet ändras nästa gång du startar VR)', 60, 420, 34, { c: C.dim }); ['Bäst flyt', 'Bra', 'Max'].forEach((t, i) => { const k = inXR() ? 'qv' : 'q'; p.btn('q' + i, 60 + i * 200, 438, 188, 90, t, () => { S[k] = i; S.fs = 1; stage.quality(i); save(); }, { sel: S[k] === i, size: 36 }); });
    p.text(inXR() ? 'Din plats (byt med A eller X)' : 'Din plats i headsetet', 700, 360, 34, { c: C.dim }); [['', 'Vid bordet'], ['inne', 'Sitt i bilen'], ['bak', 'Bord och tv']].forEach(([k, t], i) => p.btn('tv' + i, 700 + i * 216, 438, 204, 90, t, () => { S.tv = k; save(); }, { sel: S.tv === k, size: 34 }));
    p.step('zo', 60, 552, 400, 'Zoom', zoomNow(), () => zoomStep(1 / 1.1), () => zoomStep(1.1)); if (inXR() && !inRoom()) p.step('hj', 500, 552, 400, 'Din höjd vid bordet', (lift > 0 ? '+' : '') + Math.round(lift * 100) + ' cm', () => { lift = clamp(lift - .05, -1, 1.5); }, () => { lift = clamp(lift + .05, -1, 1.5); });
    p.text('Ju längre in du trycker avtryckaren, desto fortare går det. Släpp före kurvan och kläm greppknappen för', 60, 706, 32, { w: 1280 }); p.text('att bromsa. För hög fart i kurvan, eller för låg i en loop, och bilen åker av banan.', 60, 744, 32, { w: 1280 }); foot(p, () => go('home'));
  },
  placera(p) {
    p.text('Placera banan i rummet', 60, 112, 78, { b: true }); p.text('Håll in greppknappen på sidan av kontrollen och flytta handen, så följer banan med.', 60, 182, 34); p.text('Greppa med båda händerna och dra isär eller ihop dem för att ändra storleken.', 60, 228, 34);
    const st = d => () => { room.s = clamp(Math.round((room.s + d) * 20) / 20, MIN, MAX); keepRoom(); }, hy = d => () => { room.height(Math.round((room.pos.y + d) * 50) / 50); keepRoom(); }, m = v => v.toFixed(1).replace('.', ',');
    p.step('rs', 60, 300, 600, 'Storlek', `${m(room.size[0])} × ${m(room.size[1])} meter`, st(-.05), st(.05)); p.step('rh', 740, 300, 600, 'Höjd över golvet', room.pos.y ? Math.round(room.pos.y * 100) + ' cm' : 'På golvet', hy(-.02), hy(.02));
    p.btn('rg', 60, 460, 412, 100, 'På golvet', () => { room.height(0); keepRoom(); }, { sel: !room.pos.y, size: 40 }); p.btn('rb', 494, 460, 412, 100, 'I bordshöjd', () => { room.height(.74); keepRoom(); }, { sel: room.pos.y > .5, size: 40 }); p.btn('rf', 928, 460, 412, 100, 'Ställ framför mig', () => room.front(cam), { size: 40 });
    p.text('Styrspaken vrider banan i sidled och zoomar framåt och bakåt. Tryck in den för att ställa banan framför dig.', 60, 274, 30, { c: C.dim });
    p.step('bh', 60, 596, 600, 'Säng eller bord som banan ska upp på', room.bed ? Math.round(room.bed * 100) + ' cm' : 'Ingen', () => { room.bed = room.bed <= .1 ? 0 : +(room.bed - .01).toFixed(2); keepRoom(); }, () => { room.bed = Math.min(1.2, +((room.bed || .44) + .01).toFixed(2)); keepRoom(); }); p.text('Mät höjden: lägg kontrollen på sängen', 740, 660, 34); p.text('och tryck på A eller X.', 740, 702, 34);
    p.btn('next', 980, 762, 360, 90, 'Klar', () => go(placeBack), { go: true, size: 46 });
  },
  build(p) {
    const a = analyse(build), L = makeTrack(build).L; const ks = Object.entries(PIECES), bed = inRoom() && room.bed, big = { ...build, g: build.g ? 0 : 1 }; p.text(build.name === 'Ny bana' ? 'Bygg egen bana' : build.name, 60, 104, 70, { b: true, w: 460 }); p.btn('gr', 540, 60, 208, 62, build.g ? 'Stor yta' : 'Liten yta', () => { build = build.p === 'ss' ? { ...fresh(big.g), id: build.id, name: build.name } : big; preview(); }, { off: build.p !== 'ss' && analyse(big).bad >= 0, size: 30 }); p.text('Tryck på en bit. Den hamnar vid den gula pilen.', 60, 148, 30, { c: C.dim });
    const put = q => { build.p = q; preview(); }; ks.forEach(([k, d], i) => { const x = 60 + (i % 4) * 172, y = 172 + (i / 4 | 0) * 146, ok = !a.closed && canPlace(a.end, k, a.used, dims(build)); p.btn('b' + k, x, y, 160, 136, '', () => put(build.p + k), { off: !ok, body: ink => { p.piece(k, x + 80, y + 54, 62, ink); p.text(d.name, x + 80, y + 122, 25, { a: 'center', c: ink, w: 150 }); } }); });
    p.box(770, 60, 570, 366, '#0f323b', 20); p.map(build, 790, 74, 530, 338, a.closed ? '#7be0a0' : C.ink, { arrow: true, lw: 16 }); if (a.closed) p.text('Banan är klar!', 770, 474, 44, { b: true, c: '#7be0a0' }); else p.text('Banan måste gå ihop innan du kan köra', 770, 470, 32, { c: C.dim }); p.text(L.toFixed(1).replace('.', ',') + ' meter', 1340, 470, 32, { a: 'right', c: C.dim });
    p.btn('un', 770, 496, 180, 80, 'Ångra', () => put(build.p.slice(0, -1)), { off: build.p.length < 3, size: 32 }); p.btn('cl', 965, 496, 180, 80, 'Börja om', () => put('ss'), { size: 32 }); p.btn('rn', 1160, 496, 180, 80, 'Slumpa', () => { const r = randomTrack(); build.x = r.x; build.z = r.z; build.d = 0; build.g = 0; put(r.p); }, { size: 32 });
    p.btn('au', bed ? 1063 : 770, 592, bed ? 277 : 570, 84, nope ? 'Går inte härifrån. Ångra några bitar.' : 'Bygg klart åt mig', () => { const q = complete(build, 3000); nope = q === null; if (q) put(build.p + q); }, { off: a.closed, size: 34 }); if (bed) p.btn('bd', 770, 592, 277, 84, 'Upp till sängen', () => { let s = a.end, q = build.p; const goal = bedLevel(build); for (;;) { const b = analyse({ ...build, p: q }), k = ['U', 'u'].find(k => b.end.lv + PIECES[k].up <= goal && canPlace(b.end, k, b.used, dims(build))); if (!k) { nope = b.end.lv < goal; break; } q += k; } put(q); }, { off: a.closed || a.end.lv >= bedLevel(build), size: 34 }); { const lv = topOf(build), f = fit(build), cm = Math.round(a.end.lv * perLevel(build) * (f.lh || LEVEL) / LEVEL * 100); if (a.end.lv && !a.closed) p.text(inRoom() ? `Höjd nu: ${cm} cm${bed ? `. Sängen: ${Math.round(bed * 100)} cm` : ''}` : `Höjd: ${a.end.lv} steg`, 770, 742, 28, { c: C.go }); else if (bed && lv && !f.b) p.text('Banans topp passar inte sängens höjd', 770, 742, 28, { c: C.go }); } p.btn('back', 60, 772, 240, 76, 'Tillbaka', () => go('home'));
    p.btn('next', 980, 762, 360, 90, 'Spara och kör', () => { let id = build.id; if (id === 'ny') { id = 'egen' + Date.now(); let n = 1; while (S.custom.some(t => t.name === 'Egen bana ' + n)) n++; S.custom.push({ ...build, id, name: 'Egen bana ' + n }); } else S.custom = S.custom.map(t => t.id === id ? { ...build } : t); S.tracks = [id]; S.mode = 'lopp'; trackPage = Math.floor((PRESETS.length + S.custom.findIndex(t => t.id === id)) / 8); save(); go('track'); }, { go: true, off: !a.closed, size: 42 }); if (a.end.lv && !a.closed) p.text('Loop går bara att bygga på marken', 770, 708, 28, { c: C.dim });
  },
};
let nope = false; ui.draw = p => { if (screen !== 'build') nope = false; VIEWS[screen]?.(p); if (inRoom() && ['home', 'track', 'cars', 'match', 'pause', 'build'].includes(screen)) p.btn('plc', screen === 'home' || screen === 'pause' ? 60 : 320, 772, 300, 76, 'Flytta banan', () => { placeBack = screen; go('placera'); }, { size: 34 }); };
hud.draw = (p, g) => {
  if (!race) return; const o = race.order(), n = race.cars.length, lead = o[0]; p.text(phase === 'count' ? 'Gör er redo' : clock(race.time), 480, 62, 52, { b: true, a: 'center' });
  if (n > 2) { race.cars.forEach((c, i) => { const x = 20 + i * 233, w = 221, col = c.dr.human ? C.p[c.dr.slot] : C.cream, pl = o.indexOf(c), first = !pl && phase !== 'count'; p.box(x, 82, w, 200, first ? C.hi : '#0f323b', 18); p.box(x, 82, w, 10, col, 5); p.text(c.dr.name, x + 16, 126, 34, { b: true, c: col, w: w - 30 }); p.text(phase === 'count' ? '' : c.finish ? 'I mål' : pl + 1 + ':a', x + 16, 196, 60, { b: true, c: first ? C.go : C.ink }); p.text(`Varv ${Math.min(S.laps, c.laps + 1)}/${S.laps}`, x + 16, 258, 34); if (c.state === 'off') p.text('Av!', x + w - 14, 192, 36, { b: true, a: 'right', c: C.bad }); }); return; }
  race.cars.forEach((c, i) => { const x = i ? 490 : 20, col = c.dr.human ? C.p[c.dr.slot] : C.cream, first = c === lead && phase !== 'count'; p.box(x, 82, n > 1 ? 450 : 920, 200, first && n > 1 ? C.hi : '#0f323b', 18); p.box(x, 82, 12, 200, col, 6); p.text(c.dr.name, x + 34, 128, 40, { b: true, c: col, w: 230 }); if (n > 1) p.text(first ? 'Leder' : phase === 'count' ? '' : '+' + tm(race.gap()), x + 430, 128, 38, { b: true, a: 'right', c: first ? C.go : C.ink });
    p.text(c.finish ? 'I mål' : `Varv ${Math.min(S.laps, c.laps + 1)}/${S.laps}`, x + 34, 204, 62, { b: true }); p.text('Senaste ' + tm(c.lapTimes[c.lapTimes.length - 1]), x + 34, 258, 30, { c: C.dim }); p.text('Bästa ' + tm(c.best), x + 430, 258, 30, { a: 'right', c: C.dim }); if (c.state === 'off') p.text('Av banan!', x + 430, 200, 40, { b: true, a: 'right', c: C.bad }); });
};

// ---------- Handkontroller ----------
const inXR = () => R.xr.isPresenting, ctr = [0, 1].map(i => { const c = R.xr.getController(i), g = R.xr.getControllerGrip(i); rig.add(c, g); const o = { c, g, src: null, trig: 0, grip: 0, down: false, btn: false, stick: false, hit: null };
  const b = new Builder({ m: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }) }); b.rbox('m', '#1d2126', .034, .115, .04, .012, 0, -.03, .03, 0, -.5); b.rbox('m', '#2b3138', .042, .036, .085, .012, 0, .03, -.012); b.cyl('m', '#14171a', .0035, .0035, .12, 0, -.13, .08, .6, 0, 8); o.hand = b.build(); o.trg = new THREE.Mesh(new THREE.BoxGeometry(.012, .032, .014), new THREE.MeshStandardMaterial({ color: '#ffc21a', roughness: .4 })); o.led = new THREE.Mesh(new THREE.SphereGeometry(.006, 10, 8), new THREE.MeshBasicMaterial({ color: '#234' })); o.led.position.set(0, .052, -.02); o.hand.add(o.trg, o.led); g.add(o.hand);
  o.ray = new THREE.Mesh(new THREE.CylinderGeometry(.0012, .0022, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -.5), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75 })); o.dot = new THREE.Mesh(new THREE.SphereGeometry(.011, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffc21a' })); o.dot.material.transparent = true; for (const m of [o.ray, o.dot]) { m.renderOrder = 9; m.material.depthTest = false; } c.add(o.ray); scene.add(o.dot); o.dot.visible = o.ray.visible = o.hand.visible = false;
  c.addEventListener('connected', e => { o.src = e.data; o.hand.visible = !!e.data.gamepad; }); c.addEventListener('disconnected', () => { o.src = null; o.hand.visible = o.dot.visible = false; }); return o; });
const solo = () => S.players === 1 || !local(1), handOn = h => ctr.some(o => o.src?.gamepad && o.src.handedness === h), slotOf = o => !o.src ? -1 : o.src.handedness === S.hand ? 0 : solo() ? handOn(S.hand) ? -1 : 0 : 1, // ensam förare: bara den valda handen kör, om den kontrollen är igång
  buzz = (slot, v, ms) => { if (!local(slot)) return; for (const o of ctr) if (slotOf(o) === slot) o.src?.gamepad?.hapticActuators?.[0]?.pulse?.(v, ms)?.catch?.(() => {}); };
const ray = new THREE.Raycaster(), M4 = new THREE.Matrix4(), keys = {}; let lostT = 0, seat = 0, seatT = 0, lift = 0, aligned = false, settle = 0, lastPtr = 0;
function pads(dt) {
  const menu = screen !== 'race'; let any = false;
  for (const o of ctr) {
    const gp = o.src?.gamepad, b = gp?.buttons; if (!b) { o.trig = o.grip = 0; o.ray.visible = o.dot.visible = false; continue; } o.trig = b[0]?.value || 0; o.grip = b[1]?.value || 0; const slot = slotOf(o); o.trg.position.set(0, -.002 , -.03 + o.trig * .012); o.trg.material.color.set(slot < 0 ? '#59656b' : C.p[slot]);
    const car = race?.cars.find(c => c.dr.human && c.dr.slot === slot), cue = car && car.dr.assist !== 'off' ? car.cue : 0; o.led.material.color.set(cue === 3 ? '#2fd06a' : cue === 2 ? '#ff2a1c' : cue === 1 ? '#ffb000' : '#1d4a3a');
    const tvb = !!b[4]?.pressed; if (tvb && !o.tb && screen === 'placera' && inRoom()) { const h = o.g.position.y - room.pos.y - .025; room.bed = h < .1 ? 0 : Math.min(1.2, +h.toFixed(2)); keepRoom(); ui.dirty = true; snd.ev({ t: 'click' }); } else if (tvb && !o.tb) { const l = ['', 'inne', 'bak']; S.tv = l[(l.indexOf(S.tv) + 1) % 3]; save(); ui.dirty = true; } o.tb = tvb; const press = !!b[5]?.pressed; if (press && !o.btn && race) screen === 'race' ? pause() : screen === 'pause' && resume(); o.btn = press;
    if (b[3]?.pressed && !o.sc) { if (sits()) head = null; else { aligned = false; settle = 5; } } o.sc = !!b[3]?.pressed; // tryck in styrspaken: ställ om mitt för bordet
    const ax = gp.axes[2] ?? 0, ay = gp.axes[3] ?? 0, st = Math.abs(ax) > .6, up = Math.abs(ay) > .5 && Math.abs(ay) > Math.abs(ax); if (sits()) { if (up) S.sy = clamp((S.sy || 0) - ay * dt * .25, -.3, .3); } else if (st && !up && !o.stick) { if (!inRoom()) seatT += Math.sign(ax) * Math.PI / 6; else if (menu) { room.ry += Math.sign(ax) * Math.PI / 12; keepRoom(); ui.dirty = true; } } o.stick = st;
    if (up && !sits()) { zoomBy(Math.exp(-ay * dt * .9)); o.zoom = true; } else if (o.zoom && !sits()) { o.zoom = false; if (inRoom()) keepRoom(); else save(); } // styrspaken framåt gör banan större, bakåt mindre
    o.ray.visible = menu; o.dot.visible = false; if (menu) { M4.extractRotation(o.c.matrixWorld); ray.ray.origin.setFromMatrixPosition(o.c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(M4); const h = ray.intersectObject(ui.mesh)[0]; o.uv = h?.uv; o.ray.scale.z = h ? h.distance / rig.scale.x : 1.5; o.dot.scale.setScalar(rig.scale.x); if (h) { o.dot.visible = true; o.dot.position.copy(h.point); } }
    const dn = o.trig > (o.down ? .35 : .6); if (dn && !o.down && menu && o.uv) { lastPtr = o.c.id; ui.point(o.uv); ui.render(); if (ui.click()) { snd.init(); snd.ev({ t: 'click' }); o.src.gamepad.hapticActuators?.[0]?.pulse?.(.4, 25); } } o.down = dn; if (menu && o.uv && (o.c.id === lastPtr || !any)) { any = true; o.pick = true; } else o.pick = false;
  }
  if (inRoom()) { const held = menu ? ctr.filter(o => o.src?.gamepad && o.grip > .6) : []; if (room.grab(held.map(o => o.c))) { keepRoom(); ui.dirty = true; } if (held.length) ui.dirty = true; }
  if (inXR() && menu) { const act = ctr.find(o => o.pick && o.c.id === lastPtr) || ctr.find(o => o.pick); ui.point(act?.uv || null); }
}
// Vad föraren får se just nu: körhjälpens signal först, annars omdömet om senaste svängen
const shown = c => c.finish ? 0 : (c.state !== 'off' && c.dr.assist === 'signal' && c.cue) || (c.dr.assist !== 'auto' && c.note) || 0;
function inputs() {
  const v = [[0, 0], [0, 0], [0, 0], [0, 0]], put = (s, t, b) => { v[s][0] = Math.max(v[s][0], t); v[s][1] = Math.max(v[s][1], b); }, dz = x => x < .04 ? 0 : x; for (const o of ctr) if (slotOf(o) >= 0) put(slotOf(o), dz(o.trig), dz(o.grip)); for (const r of remote.values()) if (performance.now() - r.at < 700) put(r.slot, r.g, r.b);
  put(0, keys.KeyW ? 1 : 0, keys.KeyS ? 1 : 0); pad.forEach((p, i) => put(solo() ? 0 : i, p[0], p[1])); put(solo() ? 0 : 1, keys.ArrowUp ? 1 : 0, keys.ArrowDown ? 1 : 0); if (!inXR()) [...(navigator.getGamepads?.() || [])].filter(Boolean).slice(0, 2).forEach((g, i) => put(solo() ? 0 : i, g.buttons[7]?.value || 0, g.buttons[6]?.value || 0));
  return race.cars.map(c => c.dr.human ? v[c.dr.slot] : [0, 0]);
}

// ---------- Pekskärm: glidande gas och broms, platt meny på små skärmar ----------
const pad = bindPads(() => snd.init());
document.addEventListener('touchmove', e => { if ($('start').hidden) e.preventDefault(); }, { passive: false }); for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
$('flat').append(ui.cv); ui.cv.addEventListener('pointerdown', e => { const r = ui.cv.getBoundingClientRect(); snd.init(); ui.point({ x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height }); ui.render(); if (ui.click()) snd.ev({ t: 'click' }); ui.point(null); });
const nearZoom = () => clamp(S.zs, .45, 2.5), nextCam = () => { const l = Object.keys(CAMS); S.cam = l[(l.indexOf(S.cam) + 1) % l.length]; save(); }; $('vy').onclick = e => { nextCam(); e.currentTarget.blur(); }; $('zi').onclick = e => { zoomStep(1.15); e.currentTarget.blur(); }; $('zu').onclick = e => { zoomStep(1 / 1.15); e.currentTarget.blur(); }; $('pa').onclick = e => { pause(); e.currentTarget.blur(); };
const set = (id, k, v) => { const e = $(id); if (e[k] !== v) e[k] = v; };
function overlay() { // allt som ligger ovanpå 3D-bilden när man inte har headsetet på
  const on = $('start').hidden && !inXR(), rc = on && screen === 'race' && !!race, menu = on && screen !== 'race'; set('flat', 'hidden', !(menu && flat())); set('tools', 'hidden', !on || menu && flat()); set('vy', 'hidden', !rc); set('pa', 'hidden', !rc);  set('pads', 'hidden', !(rc && touch)); $('pads').dataset.n = solo() ? 1 : 2; const near = rc && (S.cam !== 'bana' || flat()); set('bar', 'hidden', !near); hud.mesh.visible &&= !near; let k = 0, off = false;
  if (rc) { const c = race.cars.find(q => q.dr.human) || race.cars[0], pl = race.order().indexOf(c), lead = !pl, n = race.cars.length; set('vy', 'textContent', 'Vy: ' + CAMS[S.cam]); set('barp', 'textContent', phase === 'count' ? 'Gör dig redo' : c.finish ? 'I mål!' : n < 2 ? clock(race.time) : lead ? `${c.dr.name} leder` : `${c.dr.name} ligger ${['etta', 'tvåa', 'trea', 'fyra'][pl]}`); set('barl', 'textContent', `Varv ${Math.min(S.laps, c.laps + 1)}/${S.laps}` + (n > 1 && phase !== 'count' ? `, ${lead ? '+' : '–'}${tm(lead ? race.gap() : race.behind(c)).replace('–', '0,00')} s` : '')); $('bar').classList.toggle('lead', lead && n > 1 && phase !== 'count'); if (near && !c.finish) { k = shown(c); off = c.state === 'off' && !k; } }
  set('cue', 'hidden', !k && !off); if (k || off) { set('cue', 'className', off ? 'off' : 'k' + k); set('cue', 'textContent', off ? 'Av banan!' : NOTES[k]); }
}

// ---------- Tv:n i rummet (i headsetet) ----------
const tvRT = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, samples: 2 }), tvCam = new THREE.PerspectiveCamera(60, 16 / 9, .02, 130), tvView = new CarView(stage), tvG = new THREE.Group(), tvM = new THREE.Mesh(new THREE.PlaneGeometry(1.12, .63), new THREE.MeshBasicMaterial({ map: tvRT.texture })); { const b = new Builder({ m: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35 }) }); b.rbox('m', '#111316', 1.2, .71, .05, .02, 0, 0, -.031); tvG.add(b.build(), tvM); } tvG.position.set(-1.62, 1.66, .3); tvG.rotation.y = .5; uiRoot.add(tvG); let tvN = 0;
function drawTV(dt) {
  tvG.visible = inXR() && S.tv === 'bak' && !!race && screen === 'race'; if (!tvG.visible) return; tvN++; if (tvN % 3) return; const i = race.cars.findIndex(c => c.dr.human), hide = [uiRoot, ...ctr.flatMap(o => [o.c, o.g])], was = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const bak = stage.env.bak, bv = bak?.visible; if (bak) bak.visible = true;
  const back = tvView.apply(tvCam, i, race.cars[i], S.tv, dt * 3), t = R.getRenderTarget(), auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.xr.enabled = false; R.setRenderTarget(tvRT); R.clear(); R.render(scene, tvCam); R.xr.enabled = true; R.setRenderTarget(t); R.shadowMap.autoUpdate = auto; back(); if (bak) bak.visible = bv; hide.forEach((o, n) => o.visible = was[n]);
}

// ---------- Sitta i bilen (i headsetet) ----------
// Spelaren krymps till bilens skala och följer med den. Vid en avåkning stannar man kvar på banan, för att snurra med mår man illa av.
const me = () => race.cars.findIndex(c => c.dr.human && local(c.dr.slot)), sits = () => inXR() && S.tv === 'inne' && !!race && screen === 'race' && me() >= 0;
let kupe = null, kupeFor = null, head = null, seated = false; const SP = new THREE.Vector3(), SQ = new THREE.Quaternion(), TURN = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI), HQ = new THREE.Quaternion(), sq = {};
const banner = c => ({ v: c.v, thr: c.thr, brk: c.brk, cue: c.cue, note: shown(c), pace: c.pace, off: c.state === 'off' && c.offT < 1.9, end: !!c.finish, lights: phase === 'count' ? Math.max(0, Math.min(5, cnt / .7 | 0)) : undefined, lap: `${Math.min(S.laps, c.laps + 1)}/${S.laps}`, pos: race.cars.length > 1 ? race.order().indexOf(c) : undefined, gap: race.cars.length > 1 && phase !== 'count' ? race.order()[0] === c ? '+' + race.gap().toFixed(1).replace('.', ',') : '–' + race.behind(c).toFixed(1).replace('.', ',') : '' });
function sitDown(dt) { // anropas efter stage.update, när bilarna står på sina platser
  const on = sits(); if (!on) { if (seated) { seated = false; if (kupe) kupe.g.visible = false; rig.rotation.set(0, 0, 0); cam.near = .05; cam.far = 130; cam.updateProjectionMatrix(); aligned = false; settle = 0; ctr.forEach(o => { o.hand.visible = !!o.src?.gamepad; }); } return; }
  const i = me(), c = race.cars[i], m = stage.cars[i], K = stage.board.scale.x, first = !seated; if (kupeFor !== m) { kupe?.dispose(); kupe = new Kupe(m.userData.color); kupeFor = m; stage.board.add(kupe.g); }
  if (first) { seated = true; head = null; cam.near = .08; cam.far = 130 / (REAL * K); cam.updateProjectionMatrix(); }
  if (c.state !== 'off' || first) { SP.copy(m.position); const t = Math.min(1, dt * (sq.u ? 22 : 14)); if (first || c.wasOff) SQ.copy(m.quaternion); else SQ.slerp(m.quaternion, t); c.wasOff = false; } else c.wasOff = true;
  stage.track.pose(c.d, c.side, sq); m.visible = false; kupe.g.visible = true; kupe.g.position.copy(SP); kupe.g.quaternion.copy(SQ); kupe.update(banner(c), sq.k || 0, c.slide, dt); ctr.forEach(o => { o.hand.visible = false; });
  if (!head) { E.setFromQuaternion(cam.quaternion, 'YXZ'); head = { p: cam.position.clone(), y: E.y }; } const s = REAL * K; rig.scale.setScalar(s);
  rig.quaternion.copy(SQ).multiply(TURN).multiply(HQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -head.y)); H.copy(EYE).applyQuaternion(SQ).add(SP).multiplyScalar(K); H.y += TABLE; rig.position.copy(H).sub(SP2.copy(head.p).setY(head.p.y - (S.sy || 0)).applyQuaternion(rig.quaternion).multiplyScalar(s));
  uiRoot.visible = false; if (stage.env.bak) stage.env.bak.visible = true;
}
const SP2 = new THREE.Vector3();

// ---------- Mus och tangenter på datorn ----------
let yaw = 0, pitch = 0, drag = null; const mp = new THREE.Vector2();
const mouse = e => { const r = $('c').getBoundingClientRect(); mp.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(mp, cam); return ui.mesh.visible ? ray.intersectObject(ui.mesh)[0]?.uv : null; };
const fing = new Map(), nyp = () => { const [a, b] = [...fing.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }; $('c').addEventListener('pointerdown', e => { if (e.pointerType === 'touch') fing.set(e.pointerId, { x: e.clientX, y: e.clientY }); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => fing.delete(e.pointerId));
$('c').addEventListener('pointermove', e => { if (inXR()) return; const f = fing.get(e.pointerId); if (fing.size === 2 && f) { const l = nyp(); f.x = e.clientX; f.y = e.clientY; if (l > 20) zoomStep(nyp() / l); drag = null; return; } if (f) { f.x = e.clientX; f.y = e.clientY; } if (drag) { yaw = clamp(yaw - (e.clientX - drag.x) * .004, -3.2, 3.2); pitch = clamp(pitch + (e.clientY - drag.y) * .003, -.45, .7); drag = { x: e.clientX, y: e.clientY }; return; } $('c').style.cursor = ui.point(mouse(e)) ? 'pointer' : 'grab'; });
$('c').addEventListener('pointerdown', e => { if (inXR()) return; snd.init(); const uv = mouse(e); if (uv) { ui.point(uv); ui.render(); if (ui.click()) { snd.ev({ t: 'click' }); if (e.pointerType !== 'mouse') ui.point(null); return; } } drag = { x: e.clientX, y: e.clientY }; $('c').setPointerCapture(e.pointerId); }); addEventListener('pointerup', () => drag = null); $('c').addEventListener('wheel', e => { zoomStep(Math.exp(-e.deltaY * .0008)); e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => { if (!$('start').hidden) return; keys[e.code] = true; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.key === '+' || e.key === '-') zoomStep(e.key === '+' ? 1.08 : 1 / 1.08); if (e.repeat) return; if (e.code === 'KeyV' && screen === 'race') nextCam(); if (e.code === 'KeyP' || e.code === 'Escape') { if (screen === 'race') pause(); else if (screen === 'pause') resume(); } }); addEventListener('keyup', e => keys[e.code] = false); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ---------- Skärmen för spelare två ----------
let host = null, setupVer = 1, netT = 0, boardMsg = null;
// Telefoner och plattor som kör en egen bil: id -> { slot, g, b, at }
const remote = new Map(), remoteAt = i => { for (const r of remote.values()) if (r.slot === i) return r; return null; }, local = i => i < 2 && !remoteAt(i), missing = d => d.human && d.slot > 1 && !remoteAt(d.slot), addr = () => location.host + location.pathname.replace(/index\.html$/, '');
const fresh = g => ({ id: 'ny', name: 'Ny bana', x: g ? 4 : 3, z: g ? 8 : 5, d: 0, p: 'ss', g }), bedLevel = def => Math.max(2, Math.round(room.bed / (perLevel(def) * 1.2)));
function setPlayers(n) { S.players = n; for (const [id, r] of remote) if (r.slot >= n) remote.delete(id); if (n > 1) openHost(); setupVer++; save(); ui.dirty = true; }
function claim(m) { // en telefon hör av sig ungefär en gång i sekunden och talar om vilken bil den vill ha
  let r = remote.get(m.id); const now = performance.now();
  if (!r) {
    const free = () => [2, 3, 1].find(i => i < S.players && !remoteAt(i)); let slot = free(); if (slot === undefined && !race && screen !== 'match' && !champ && S.players < 4) { S.players++; slot = free(); save(); } if (slot === undefined) return;
    r = { slot, g: 0, b: 0, at: now }; remote.set(m.id, r); setupVer++; ui.dirty = true; if (!race) preview();
  }
  r.at = now; const p = S.p[r.slot], car = clamp(m.car | 0, 0, CARS.length - 1), color = COLORS.includes(m.color) ? m.color : null, assist = ASSISTS.some(a => a.id === m.assist) ? m.assist : 'signal';
  if (!race && (p.car !== car || p.color !== color || p.assist !== assist)) { Object.assign(p, { car, color, assist }); save(); const d = heat?.find(d => d.human && d.slot === r.slot); if (d) Object.assign(d, human(r.slot)); setupVer++; ui.dirty = true; preview(); }
}
function prune() { const now = performance.now(); if (!race) for (const [id, r] of remote) if (now - r.at > 9000) { remote.delete(id); setupVer++; ui.dirty = true; } }
function onNet(m, reply) { if (!m || typeof m !== 'object') return; if (m.t === 'need') reply(setup()); else if (typeof m.id !== 'string') return; else if (m.t === 'hi' && m.drive) claim(m); else if (m.t === 'in') { const r = remote.get(m.id); if (r) { r.g = clamp(+m.g || 0, 0, 1); r.b = clamp(+m.b || 0, 0, 1); r.at = performance.now(); } } else if (m.t === 'bye') { remote.delete(m.id); setupVer++; ui.dirty = true; } }
function openHost() { if (host) return; host = new Host(S.code, { msg: onNet, status: () => { ui.dirty = true; }, newCode: () => { host.close(); host = null; S.code = newCode(); save(); openHost(); ui.dirty = true; } }); }
const setup = () => ({ t: 'setup', v: setupVer, who: Object.fromEntries([...remote].map(([id, r]) => [id, r.slot])), env: S.env, night: S.night, def: stage.def, laps: S.laps, two: S.players > 1, cars: race ? race.cars.map(c => ({ id: c.dr.car.id, color: c.dr.color, num: c.dr.human ? c.dr.slot + 1 : 7, name: c.dr.name, slot: c.dr.human ? c.dr.slot : -1, assist: c.dr.assist, side: c.side })) : [], title: champ ? `${MODES[champ.mode].name}: ${champ.title}` : 'Snabblopp', board: boardMsg });
function netBoard() { boardMsg = screen === 'home' ? null : { title: screen === 'result' ? (result.rows.length > 1 ? `${result.rows[0].name} vinner!` : 'I mål!') : `${champ?.champion?.name || ''} vinner!`, rows: champ && champ.mode !== 'cup' ? champ.standings().map(d => [d.name, d.pts + ' p', d.human ? d.slot : -1]) : (result?.rows || []).map(r => [r.name, r.dnf ? 'ej i mål' : clock(r.time), r.slot]) }; setupVer++; }
const r3 = v => Math.round(v * 1000) / 1000;
function netSend(dt) { if (!host?.count) return; netT += dt; if (netT < (race ? 1 / 30 : .5)) return; netT = 0; host.send({ t: 's', v: setupVer, ph: race ? phase : 'menu', time: r3(race?.time || 0), n: cnt, gap: r3(race?.gap() || 0), lead: race ? race.cars.indexOf(race.order()[0]) : 0, o: race ? race.order().map(c => c.i) : [], gs: race ? race.cars.map(c => r3(race.behind(c))) : [], c: race?.cars.map(c => [r3(c.d), r3(c.v), r3(c.slide), r3(c.slip), c.state === 'off' ? 1 : 0, r3(c.offT), c.off ? [r3(c.off.v), c.off.dir, r3(c.off.d)] : 0, c.brk > .1 ? 1 : 0, c.cue, c.laps, r3(c.best), r3(c.lapTimes[c.lapTimes.length - 1] || 0), r3(c.finish), r3(c.thr), c.dr.assist === 'auto' ? 0 : c.note]) || [] }); }

// ---------- Huvudslingan ----------
let last = 0, hudT = 0, eased = false; const fps = { n: 0, t: 0, low: 0 }, H = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
function tickRace(dt) {
  if (phase === 'pause') return;
  if (phase === 'count') { const n0 = cnt < 0 ? 0 : Math.min(5, cnt / .7 | 0); cnt = cnt < 0 ? .0001 : cnt + dt; const n1 = Math.min(5, cnt / .7 | 0); if (n1 > n0) snd.ev({ t: 'light' }); stage.lamps(n1); if (cnt > lightsOut) { phase = 'race'; race.start(); stage.lamps(0, true); snd.ev({ t: 'go' }); buzz(0, 1, 120); buzz(1, 1, 120); } }
  const inp = inputs(); race.step(dt, inp); if (phase === 'race' && race.time > 3) stage.lamps(0);
  const near = race.cars.length > 1 ? clamp(1 - Math.abs(race.cars[0].d - race.cars[1].d) / 2, 0, 1) : .2; stage.excite = phase === 'count' ? .5 : .3 + near * .5;
  race.cars.forEach((c, i) => {
    const m = stage.cars[i]; snd.engine(i, c.state === 'off' ? 0 : c.v, c.thr, c.state === 'off' ? 0 : c.slip, m ? m.position.x / 1.6 : 0); if (!c.dr.human) return; const s = c.dr.slot;
    if (local(s) && c.state === 'run' && !c.finish) { c.bz = (c.bz || 0) - dt; if (c.bz <= 0) { c.bz = .05; if (c.slip > .9) buzz(s, clamp((c.slip - .8) * 1.4, .15, 1), 55); else if (c.dr.assist === 'signal' && c.cue) buzz(s, c.cue > 1 ? .8 : .35, 45); else if (c.v > .2) buzz(s, .03 + c.v * .025, 50); } }
    if (local(s) && c.dr.assist === 'signal' && c.cue !== lastCue[i]) { if (c.cue > lastCue[i]) snd.ev({ t: 'cue' + c.cue }); lastCue[i] = c.cue; }
  });
  for (const e of race.events.splice(0)) { snd.ev(e); const c = race.cars[e.i]; if (e.t === 'off') { stage.excite = 1; if (c.dr.human) buzz(c.dr.slot, 1, 350); } if (e.t === 'finish' && c.dr.human) buzz(c.dr.slot, .7, 400); if (e.t === 'finish' && race.order()[0] === c) for (let k = 0; k < 4; k++) setTimeout(() => stage.puff((Math.random() - .5) * 2, .5 + Math.random() * .4, (Math.random() - .5), 20, ['#ffc21a', '#ff3d9a', '#35c6ff', '#7be0a0'][k], 1.1), k * 260); hud.dirty = true; }
  if (race.over) { doneT += dt; if (doneT > 1.4) finishHeat(); }
  if (race && phase !== 'pause') { const gone = race.cars.find(c => c.dr.human && c.dr.slot > 0 && !c.finish && (missing(c.dr) || performance.now() - (remoteAt(c.dr.slot)?.at ?? 1e12) > 3000)); if (gone) { gone.gone = true; const r = remoteAt(gone.dr.slot); for (const [id, q] of remote) if (q === r) remote.delete(id); pause(`${gone.dr.name} tappade kontakten. Anslut igen, annars kör datorn.`); } }
  // Tappad handkontroll: pausa i stället för att bilen står still
  if (inXR() && race && phase !== 'pause') { const miss = race.cars.find(c => c.dr.human && local(c.dr.slot) && !ctr.some(o => o.src?.gamepad && slotOf(o) === c.dr.slot)); lostT = miss ? lostT + dt : 0; if (lostT > 1.5) { lostT = 0; pause(`${miss.dr.name}s kontroll har somnat. Tryck på en knapp på den.`); } }
}
function place(dt) { // var spelaren och panelerna står
  uiRoot.visible = true; if (sits() && seated) return;
  const rm = inRoom(), env = stage.env; if (env?.bak) { env.bak.visible = !rm; env.ram.visible = rm && (screen === 'build' || screen === 'placera' || !!room.hold); }
  if (rm) {
    const menu = screen !== 'race'; if (!aligned && ++settle > 6) { room.front(cam); aligned = true; } room.apply(rig, uiRoot, cam, dt); ui.mesh.visible = menu; hud.mesh.visible = !menu; const by = room.pos.y, eye = room.eye;
    ui.mesh.scale.setScalar(.95); ui.mesh.position.y = Math.max(by + .55, eye - .12); ui.mesh.rotation.x = -.04; hud.mesh.scale.setScalar(.55); hud.mesh.position.y = by + .3; hud.mesh.rotation.x = -Math.min(.5, Math.max(0, eye - by - .3) * .4); tvG.scale.setScalar(.6); tvG.position.set(-.9, by + .42, .12); return;
  }
  const zk = inXR() ? 1 / S.zv : 1; if (rig.scale.x !== zk || uiRoot.scale.x !== 1) { rig.scale.setScalar(zk); uiRoot.scale.setScalar(1); hud.mesh.scale.setScalar(1); hud.mesh.position.y = 1.62; tvG.scale.setScalar(1); tvG.position.set(-1.62, 1.66, .3); }
  seat += (seatT - seat) * Math.min(1, dt * 7); const sx = Math.sin(seat), sz = Math.cos(seat), el = (a, b) => [sx * a, sz * b]; const [px, pz] = el(2.1, 1.38); uiRoot.position.set(-px * .98, 0, -pz * .98); uiRoot.rotation.y = seat;
  const menu = screen !== 'race'; ui.mesh.visible = menu && $('start').hidden && !flat(); const big = inXR() ? 1.25 : 1.5; ui.mesh.scale.setScalar(big); ui.mesh.material.depthTest = false; ui.mesh.renderOrder = 8; ui.mesh.position.y = inXR() ? 1.86 : 1.98; hud.mesh.visible = !menu; ui.mesh.rotation.x = -.04; hud.mesh.rotation.x = -.02;
  if (inXR()) { if (!aligned) { cam.getWorldPosition(H); if (++settle > 6) { E.setFromQuaternion(cam.quaternion, 'YXZ'); rig.userData.yaw = -E.y; rig.userData.off = new THREE.Vector3(cam.position.x, 0, cam.position.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -E.y); aligned = true; } } if (aligned) { const o = H.copy(rig.userData.off).applyAxisAngle(THREE.Object3D.DEFAULT_UP, seat).multiplyScalar(zk), far = 1 + Math.max(0, zk - 1) * .85 - Math.max(0, 1 - zk) * .3; rig.rotation.y = rig.userData.yaw + seat; rig.position.set(px * 1.05 * far - o.x, Math.max(0, TABLE * (1 - zk)) + lift * zk, pz * 1.1 * far - o.z); } // golvet ligger kvar vid fötterna när man zoomar ut
    const g = 1 + Math.max(0, zk - 1) * .7, my = 1.86 * (1 + Math.max(0, zk - 1) * .8), eye = rig.position.y + cam.position.y * zk, dist = Math.hypot(rig.position.x, rig.position.z) + 1.4, hy = 1.62 + Math.max(0, zk - 1) * .5, tilt = y => clamp(Math.atan2(y - eye, dist), -.7, .1); // panelerna växer och lutar sig mot ögonen, så att de går att läsa på håll
    ui.mesh.scale.setScalar(1.25 * g); ui.mesh.position.y = my; ui.mesh.rotation.x = tilt(my); hud.mesh.scale.setScalar(g); hud.mesh.position.y = hy; hud.mesh.rotation.x = tilt(hy); }
  else { const a = cam.aspect, wide = Math.max(1, 1.45 / a), d0 = 2.95 / S.zs * (touch && !menu && a > 1 ? .84 : 1) * (a < 1 ? 1.25 : 1), d = Math.max(Math.min(d0, 3.5), d0 / 1.35), ang = seat + yaw, e = Math.min(1.3, .3 + pitch + Math.max(0, d - 3.5) * .035), tY = menu ? 1.52 : 1.1, k = Math.min(1, dt * 5); view.y += (tY - view.y) * k; view.z += ((menu ? -.75 : -.35) - view.z) * k; const tx = Math.sin(ang) * view.z, tz = Math.cos(ang) * view.z; rig.rotation.set(0, 0, 0); rig.position.set(0, 0, 0); cam.position.set(tx + Math.sin(ang) * Math.cos(e) * d, Math.max(.3, view.y + Math.sin(e) * d * (menu ? .55 : 1)), tz + Math.cos(ang) * Math.cos(e) * d); cam.lookAt(tx, view.y, tz); const f = 2 * Math.atan(Math.tan(27 * Math.PI / 180) * wide * d0 / d /* vidga bilden först, backa sedan ut genom väggen, som inte syns utifrån */) * 180 / Math.PI; if (Math.abs(f - cam.fov) > .1) { cam.fov = f; cam.updateProjectionMatrix(); } if (screen === 'cars') cam.updateMatrixWorld(); }
}
const view = { y: 1.28, z: -.75 }, view3 = new CarView(stage); let far = false;
function frame(now) {
  const real = (now - last) / 1000 || .016, dt = Math.min(.05, real); last = now; // Hinner enheten inte med sänks detaljerna ett steg i taget
  fps.t += real; if (race && phase === 'race') fps.n++; else fps.t = fps.n = 0;
  if (fps.t > 1.5) { // på skärmen sänks först upplösningen, i headsetet detaljerna. Räcker inte det sparas en lägre skärpa till nästa gång VR startas
    const got = fps.n / fps.t; fps.t = fps.n = 0;
    if (inXR()) { if (got < (R.xr.getSession()?.frameRate || 72) * .9) { if (stage.q > 0) stage.quality(stage.q - 1); else if (!eased && S.fs > .7) { eased = true; S.fs = +(S.fs - .1).toFixed(2); save(); } R.xr.setFoveation(1); } }
    else if (got < 50) { if (shrink > .8) { shrink -= .2; size(); } else if (stage.q > 0) stage.quality(stage.q - 1); else if (shrink > .6) { shrink -= .2; size(); } }
  }
  pads(dt); if (race) tickRace(dt); place(dt);
  ZK.value = 1 / rig.scale.x; stage.pts.material.size = .012 / rig.scale.x; stage.cueK = seated ? REAL * stage.board.scale.x * 5 : rig.scale.x; const st = race ? race.cars : screen === 'build' ? [] : grid(stage.cars); stage.update(phase === 'pause' && race ? 0 : dt, st, race ? race.cars.map(c => c.dr.human && local(c.dr.slot) ? shown(c) : 0) : []);
  sitDown(dt);
  if (!race && screen === 'cars') stage.cars.forEach((m, i) => { const n = stage.cars.length, K = stage.track.k; m.position.set((i - (n - 1) / 2) * (n > 2 ? .8 : 1.24) / K, .3 / K, -.15 / K); m.rotation.set(.12, now * .0006 + i, 0); m.scale.setScalar(4.6 / K); m.userData.sh.visible = false; }); else if (stage.cars.some(m => m.scale.x > 1.1)) stage.cars.forEach(m => { m.scale.setScalar(1); m.userData.sh.visible = true; });
  hudT += dt; if (hudT > (inXR() && race ? 1 : .25)) { hudT = 0; hud.dirty = true; if (screen === 'screen' || screen === 'match') ui.dirty = true; } if (!seated) hud.mesh.visible ? hud.render() : ui.render();
  prune(); netSend(dt); overlay(); drawTV(dt); let back = null; if (race && !inXR() && S.cam !== 'bana' && phase !== 'pause') { const i = Math.max(0, race.cars.findIndex(c => c.dr.human)); view3.z = nearZoom(); view3.info = banner(race.cars[i]); back = view3.apply(cam, i, race.cars[i], S.cam, dt); far = true; } else if (far) { far = false; cam.near = .05; cam.up.set(0, 1, 0); cam.fov = 1; cam.updateProjectionMatrix(); }
  R.render(scene, cam); back?.();
}
// Ett fel i en enda bild får aldrig stanna spelet: three slutar rita för gott om slingan kastar ett fel
let bad = 0; const tell = t => { $('fel').hidden = !t; $('fel').textContent = t; };
function loop(now) {
  if (lost) return;
  try { frame(now); if (bad && ++good > 120) { bad = good = 0; tell(''); } } catch (e) { good = 0; bad++; if (bad === 1) console.error(e); if (bad === 5) { try { quit(); } catch {} tell('Något gick fel, så loppet avbröts: ' + e.message); } if (bad === 200) tell('Spelet har fastnat. Ladda om sidan. Felet: ' + e.message); }
}
// Enheten kan ta tillbaka grafikminnet, till exempel när en platta har mycket öppet. Då byggs rummet upp igen med lite mindre detaljer.
let good = 0, lost = false; const cv = $('c');
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; pause('Grafiken startades om.'); tell('Grafiken startar om …'); setTimeout(() => { if (lost) tell('Grafiken stannade. Ladda om sidan för att fortsätta.'); }, 5000); });
cv.addEventListener('webglcontextrestored', () => { lost = false; tell(''); shrink = Math.max(.6, shrink - .2); stage.q = Math.max(0, stage.q - 1); stage.envKey = ''; stage.setEnv(S.env, S.night); size(); ui.dirty = hud.dirty = true; last = performance.now(); });
let shrink = 1;
const size = () => { if (inXR()) return; R.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.6 : 2) * shrink); R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();

R.xr.enabled = true; R.xr.setReferenceSpaceType('local-floor');
async function enterVR(rum) {
  snd.init(); ar = rum; if (rum) S.env = 'rum'; else if (S.env === 'rum') S.env = 'gp'; save(); preview(); R.xr.setFramebufferScaleFactor([.8, 1, 1.2][S.qv] * S.fs); stage.quality(S.qv); eased = false; const s = await navigator.xr.requestSession(rum ? 'immersive-ar' : 'immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['bounded-floor'] }); aligned = false; settle = 0; await R.xr.setSession(s); R.xr.setFoveation([1, 1, .6][S.qv]); s.updateTargetFrameRate?.(72)?.catch?.(() => {}); /* 72 bilder i sekunden, jämnt */ $('start').hidden = true; ui.dirty = true; openHost();
  if (rum) R.xr.getReferenceSpace()?.addEventListener('reset', () => { if (inRoom()) { aligned = false; settle = 0; } });
  s.addEventListener('visibilitychange', () => { if (s.visibilityState !== 'visible') pause(); }); s.addEventListener('end', () => { ar = false; pause(); if (screen === 'placera') go('home'); aligned = false; ui.dirty = true; ctr.forEach(o => { o.ray.visible = o.dot.visible = false; }); setTimeout(() => { stage.quality(S.q); size(); $('start').hidden = false; }, 100); });
}
const enter = rum => enterVR(rum).catch(e => { ar = false; $('note').textContent = (rum ? 'Rummet gick inte att visa: ' : 'VR gick inte att starta: ') + e.message; }); $('vr').onclick = () => enter(false); $('rum').onclick = () => enter(true);
$('pc').onclick = () => { snd.init(); $('start').hidden = true; };
$('skarm').onsubmit = e => { e.preventDefault(); location.href = 'skarm.html?kod=' + encodeURIComponent($('kod').value.trim()); };
navigator.xr?.isSessionSupported('immersive-ar').then(ok => { $('rum').hidden = !ok; }).catch(() => {});
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(ok => { $('vr').disabled = !ok; $('note').textContent = ok ? '' : 'Öppna den här sidan i webbläsaren i ditt Quest 2 för att spela i VR.'; }).catch(() => {}); else $('note').textContent = window.isSecureContext ? 'Öppna den här sidan i webbläsaren i ditt Quest 2 för att spela i VR.' : 'VR kräver att sidan öppnas med https.';
document.addEventListener('visibilitychange', () => { if (document.hidden && !inXR()) pause(); });
stage.q = S.q; preview(); for (const t of CUES) if (t) R.initTexture(t); if (S.players > 1) openHost(); $('load').hidden = true; $('ways').hidden = false; R.setAnimationLoop(loop);
if (/[?&]test/.test(location.search)) window.T = { room, scene, S, stage, ui, hud, ctr, cam, rig, R, go, begin, startHeat, frame, get race() { return race; }, get screen() { return screen; }, get champ() { return champ; }, get host() { return host; }, remote, preview, setPlayers, keys, get build() { return build; }, set build(b) { build = b; } };
