import * as THREE from 'three';
import qrcode from '../lib/qrcode.mjs';
import { Stage } from './stage.js';
import { ENVS, TABLE } from './env.js';
import { PRESETS, PIECES, Track, analyse, advance, canPlace, complete, randomTrack, cellsOf } from './track.js';
import { CARS, ASSISTS, Race } from './sim.js';
import { Champ, MODES, POINTS } from './champ.js';
import { Panel, C, font, tm, clock } from './ui.js';
import { Sound } from './audio.js';
import { CarView, VIEWS as CAMS } from './views.js';
import { Host, newCode } from './net.js';
import { mat4, Builder } from './geo.js';
import { Room, MIN, MAX } from './rum.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
await Promise.all([document.fonts.load(font(40, true), 'Åäö1'), document.fonts.load(font(40), 'Åäö1')]).catch(() => {});

// ---------- Inställningar som sparas ----------
const KEY = 'bilbana-vr-1';
const S = Object.assign({ players: 1, mode: 'lopp', tracks: ['ovalen'], laps: 5, env: 'gp', night: false, level: 1, solo: false, hand: 'right', vol: .8, q: 2, cam: 'bana', tv: '', custom: [], p: [{ car: 0, color: null, assist: 'signal' }, { car: 1, color: null, assist: 'signal' }], code: newCode() }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
if (!ENVS[S.env]) S.env = 'gp'; const room = new Room(S.rum); let ar = false, placeBack = 'home'; const inRoom = () => ar && inXR() && S.env === 'rum', keepRoom = () => { S.rum = { s: +room.s.toFixed(3), y: +room.pos.y.toFixed(3) }; save(); };
S.custom = S.custom.filter(t => analyse(t).closed);
const touch = matchMedia('(pointer:coarse)').matches, flat = () => !inXR() && (touch || Math.min(innerWidth, innerHeight) < 620); // pekskärm: menyn ritas platt över hela ytan
const all = () => [...PRESETS, ...S.custom], byId = id => all().find(t => t.id === id) || PRESETS[0];
S.tracks = S.tracks.filter(id => all().some(t => t.id === id)); if (!S.tracks.length) S.tracks = ['ovalen'];
const COLORS = ['#d8232a', '#ff7a1a', '#f2b705', '#1f8a4c', '#12a5a0', '#1d5bd1', '#6a3fc4', '#e86a92', '#e9e4d4', '#25282d'];
const carOf = i => CARS[S.p[i].car], colOf = i => S.p[i].color || carOf(i).color;

const stage = new Stage($('c')), { renderer: R, scene, board } = stage, snd = new Sound(); snd.vol = S.vol;
const cam = new THREE.PerspectiveCamera(70, 1, .05, 130), rig = new THREE.Group(); rig.add(cam); scene.add(rig);
const ui = new Panel(1400, 880, 1.9), hud = new Panel(960, 300, 1.75), uiRoot = new THREE.Group(); ui.mesh.position.y = 1.74; hud.mesh.position.y = 1.62; uiRoot.add(ui.mesh, hud.mesh); scene.add(uiRoot);

// ---------- Tävling ----------
let screen = 'home', race = null, heat = null, champ = null, phase = '', cnt = 0, lightsOut = 0, doneT = 0, pauseWhy = '', trackPage = 0, build = null, confirmDel = null, result = null, lastCue = [0, 0];
const trackCache = new Map(), makeTrack = d => { const k = d.x + ',' + d.z + d.p; if (!trackCache.has(k)) { if (trackCache.size > 20) trackCache.clear(); trackCache.set(k, new Track(d)); } return trackCache.get(k); };
const human = i => ({ name: 'Spelare ' + (i + 1), car: carOf(i), color: colOf(i), assist: S.p[i].assist, slot: i, human: true });
const grid = l => l.map((d, i) => ({ d: .155, side: i ? -1 : 1, slide: 0, slip: 0, v: 0, state: 'run', brk: 0, cue: 0 }));
const go = s => { screen = s; ui.dirty = true; stage.excite = .15; preview(); };

function preview() { // vad som syns på bordet medan man är i menyerna
  if (race) return; stage.setEnv(S.env, S.night);
  if (screen === 'build') { stage.setTrack(build); stage.setCars([]); }
  else { stage.setTrack(heat && screen === 'match' ? champ ? champ.track : byId(S.tracks[0]) : byId(S.tracks[S.tracks.length - 1])); const l = heat && screen === 'match' ? heat : S.players > 1 ? [human(0), human(1)] : [human(0)]; stage.setCars(l.map((d, i) => ({ id: d.car.id, color: d.color, num: d.human ? d.slot + 1 : 7 }))); }
  stage.lamps(0); showroom();
}
function showroom() { stage.cars.forEach(m => m.scale.setScalar(1)); }
function begin() { // från bilvalet
  save(); const hs = S.players > 1 ? [human(0), human(1)] : [human(0)];
  if (S.mode === 'lopp') { champ = null; heat = S.players > 1 ? hs : S.solo ? hs : [hs[0], { name: 'Datorn', car: CARS[(S.p[0].car + 3) % CARS.length], human: false, skill: [.35, .62, .92][S.level] }]; }
  else { champ = new Champ(S.mode, hs, S.level, S.tracks.map(byId), S.laps); heat = champ.next(makeTrack); }
  go('match');
}
function startHeat() {
  snd.init(); const def = champ ? champ.track : byId(S.tracks[0]); stage.setEnv(S.env, S.night); stage.setTrack(def); stage.setCars(heat.map(d => ({ id: d.car.id, color: d.color, num: d.human ? d.slot + 1 : 7 })));
  race = new Race(stage.track, heat, S.laps); phase = 'count'; cnt = -1; lightsOut = 3.5 + .4 + Math.random() * 1.1; doneT = 0; lastCue = [0, 0]; lostT = 0; screen = 'race'; hud.dirty = true; setupVer++; fps.n = 0;
}
function finishHeat() {
  const o = race.order(); result = { rows: o.map(c => ({ name: c.dr.name, slot: c.dr.human ? c.dr.slot : -1, time: c.finish, dnf: c.dnf, best: c.best, crashes: c.crashes })), title: champ ? champ.title : 'Snabblopp', trackName: (champ ? champ.track : byId(S.tracks[0])).name };
  const times = race.cars.map(c => c.finish); race = null; snd.quiet(); if (champ) champ.report(heat, times, makeTrack); go('result'); netBoard();
}
function next() { if (champ && !champ.done) { heat = champ.next(makeTrack); if (heat) return go('match'); } if (champ) { if (screen !== 'table') { go('table'); netBoard(); stage.excite = 1; return; } } champ = null; heat = null; go('home'); netBoard(); }
function quit() { race = null; champ = null; heat = null; snd.quiet(); go('home'); netBoard(); }
function pause(why = '') { if (race && phase !== 'pause') { pauseWhy = why; race.was = phase; phase = 'pause'; screen = 'pause'; ui.dirty = true; snd.quiet(); } }
function resume() { if (race.was === 'count') cnt = -1; phase = race.was; screen = 'race'; }

// ---------- Paneler ----------
const wizard = (p, step, title) => { p.text(title, 60, 104, 74, { b: true }); if (step) p.text(`Steg ${step} av 2`, 1340, 92, 32, { a: 'right', c: C.dim }); };
const foot = (p, back, label, fn, off) => { p.btn('back', 60, 772, 240, 76, 'Tillbaka', back); if (label) p.btn('next', 980, 762, 360, 90, label, fn, { go: true, off, size: 46 }); };
const VIEWS = {
  home(p) {
    p.text('Bilbana VR', 60, 128, 104, { b: true }); p.map(byId(S.tracks[0]), 1040, 44, 290, 104, C.go, { lw: 8 });
    p.text('Vad vill du köra?', 60, 206, 34, { c: C.dim }); Object.entries(MODES).forEach(([k, m], i) => p.btn(k, 60 + (i % 2) * 400, 226 + (i / 2 | 0) * 142, 384, 126, m.name, () => { S.mode = k; if (k === 'gp' && S.tracks.length < 2) S.tracks = ['ovalen', 'bron', 'storapriset']; go('track'); }, { sub: m.text, size: 48, center: false }));
    p.text('Hur många spelar?', 900, 206, 34, { c: C.dim }); [1, 2].forEach(n => p.btn('pl' + n, 900 + (n - 1) * 228, 226, 212, 126, n === 1 ? 'En' : 'Två', () => { S.players = n; if (n === 2) openHost(); save(); preview(); }, { sel: S.players === n, sub: n === 1 ? 'mot datorn' : touch && !inXR() ? 'på samma skärm' : 'en kontroll var', size: 48 }));
    p.btn('scr', 900, 368, 440, 126, 'Skärm för spelare 2', () => { openHost(); go('screen'); }, { sub: host ? host.status : 'Egen bild i en webbläsare', size: 42 });
    p.btn('build', 60, 526, 784, 104, 'Bygg egen bana', () => { build = { id: 'ny', name: 'Ny bana', x: 3, z: 5, d: 0, p: 'ss' }; go('build'); }, { size: 48 });
    p.btn('set', 900, 526, 440, 104, 'Styrning och ljud', () => go('settings'), { size: 40 });
    p.text(inXR() ? 'Avtryckaren är gasen. Greppknappen på sidan är bromsen.' : touch ? 'Håll fingret på GAS. Dra uppåt för mer fart, nedåt för mindre.' : 'Spelare 1: W gas, S broms.  Spelare 2: ↑ gas, ↓ broms.', 60, 712, 36); p.text(inXR() ? 'Styrspak: flytta dig runt bordet, tryck in den för att hamna rätt. B eller Y: paus.' : touch ? 'BROMS sitter på andra sidan. Byt kameravy med knappen Vy.' : 'Dra med musen för att titta runt. P: paus. V: byt kameravy.', 60, 760, 32, { c: C.dim });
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
    wizard(p, 2, S.players > 1 ? 'Välj bilar' : 'Välj bil'); const one = S.players === 1;
    for (let i = 0; i < S.players; i++) {
      const x = 60 + i * 650, w = 630, s = S.p[i], c = CARS[s.car], mod = d => { s.car = (s.car + d + CARS.length) % CARS.length; s.color = null; save(); preview(); };
      p.box(x, 140, w, 610, '#0f323b', 24); p.box(x, 140, w, 12, C.p[i], 6); p.text('Spelare ' + (i + 1), x + 26, 196, 32, { c: C.p[i] }); p.text(S.hand === 'right' === !i ? 'höger kontroll' : 'vänster kontroll', x + w - 26, 196, 28, { a: 'right', c: C.dim });
      p.btn('c-' + i, x + 20, 214, 76, 110, '‹', () => mod(-1), { size: 60 }); p.btn('c+' + i, x + w - 96, 214, 76, 110, '›', () => mod(1), { size: 60 }); p.text(c.name, x + w / 2, 272, 66, { b: true, a: 'center' }); p.text(c.kind, x + w / 2, 312, 30, { a: 'center', c: C.dim });
      [['Fart', (c.top - 2.4) / .95], ['Gas', (c.acc - 2.5) / 1.45], ['Grepp', (c.grip - 4) / 2], ['Broms', (c.brake - 4.4) / 2.1]].forEach(([t, v], k) => { const X = x + 26 + (k % 2) * 296, Y = 366 + (k / 2 | 0) * 44; p.text(t, X, Y, 28, { c: C.dim }); p.box(X + 84, Y - 18, 190, 16, '#1b4a56', 8); p.box(X + 84, Y - 18, 190 * clamp(v, .12, 1), 16, C.cream, 8); });
      COLORS.forEach((k, j) => { const X = x + 26 + j * 58.5; p.btn('k' + i + j, X, 440, 52, 52, '', () => { s.color = k; save(); preview(); }, { body: () => { p.box(X, 440, 52, 52, k, 14); if (colOf(i) === k || p.over === 'k' + i + j) { p.g.strokeStyle = '#fff'; p.g.lineWidth = 5; p.g.strokeRect(X + 8, 448, 36, 36); } } }); });
      ASSISTS.forEach((a, j) => p.btn('a' + i + j, x + 20 + j * 198, 520, 190, 76, a.name, () => { s.assist = a.id; save(); }, { sel: s.assist === a.id, size: 32 })); p.text(ASSISTS.find(a => a.id === s.assist).text, x + 26, 640, 32); p.text({ auto: 'Snällast. En bra förare utan hjälp är lite snabbare.', signal: 'SLÄPP eller BROMSA syns vid bilen och känns i handen.', off: 'Snabbast när du kan banan.' }[s.assist], x + 26, 684, 28, { c: C.dim });
    }
    if (one) { const t = byId(S.tracks[0]); p.map(t, 760, 170, 540, 330, C.ink, { lw: 13 }); p.text(S.mode === 'lopp' ? t.name : S.tracks.map(k => byId(k).name).join(', '), 1030, 580, 50, { b: true, a: 'center', w: 560 }); p.text(`${MODES[S.mode].name}, ${S.laps} varv. ${ENVS[S.env].name}, ${S.night ? 'kväll' : 'dag'}.`, 1030, 630, 32, { a: 'center', c: C.dim, w: 580 }); }
    foot(p, () => go('track'), 'Till start', begin);
  },
  match(p) {
    const t = champ ? champ.track : byId(S.tracks[0]); p.text(champ ? `${MODES[champ.mode].name}: ${champ.title}` : 'Snabblopp', 700, 110, 74, { b: true, a: 'center', w: 1280 }); p.text(`${t.name}, ${S.laps} varv`, 700, 162, 36, { a: 'center', c: C.dim });
    heat.forEach((d, i) => { const x = i ? 940 : 60, col = d.human ? C.p[d.slot] : C.cream; p.box(x, 230, 400, 300, '#0f323b', 24); p.box(x, 230, 400, 12, col, 6); p.text(d.name, x + 200, 330, 58, { b: true, a: 'center', c: col, w: 370 }); p.text(d.car.name, x + 200, 384, 40, { a: 'center' }); p.text(d.human ? ASSISTS.find(a => a.id === d.assist).name : 'Körs av datorn', x + 200, 432, 30, { a: 'center', c: C.dim }); if (d.human) p.text(inXR() ? (S.hand === 'right') === !d.slot ? 'Håll höger kontroll' : 'Håll vänster kontroll' : d.slot ? touch ? 'Knapparna till höger' : 'Tangenter: ↑ och ↓' : touch ? S.players > 1 ? 'Knapparna till vänster' : 'Knapparna på skärmen' : 'Tangenter: W och S', x + 200, 484, 32, { a: 'center' }); });
    p.map(t, 500, 235, 400, 290, C.ink, { lw: 11 }); if (S.players > 1) p.text(host?.count ? 'Skärmen för spelare 2 är ansluten' : 'Ingen skärm för spelare 2 är ansluten än', 700, 600, 32, { a: 'center', c: host?.count ? '#7be0a0' : C.dim });
    if (S.players > 1 && !host?.count) p.btn('scr2', 520, 624, 360, 70, 'Anslut skärm', () => { openHost(); go('screen'); }, { size: 34 }); foot(p, quit, 'Starta!', startHeat);
  },
  pause(p) { p.text('Paus', 700, 200, 120, { b: true, a: 'center' }); if (pauseWhy) p.text(pauseWhy, 700, 262, 38, { a: 'center', c: C.go }); p.btn('r', 420, 320, 560, 120, 'Fortsätt', resume, { go: true, size: 60 }); p.btn('o', 420, 460, 560, 100, 'Kör om loppet', startHeat, { size: 44 }); p.btn('q', 420, 580, 560, 100, champ ? 'Avbryt tävlingen' : 'Till menyn', quit, { size: 44 }); },
  result(p) {
    const w = result.rows[0]; p.text(result.rows.length > 1 ? `${w.name} vinner!` : 'I mål!', 60, 128, 92, { b: true, c: w.slot >= 0 ? C.p[w.slot] : C.ink, w: 1280 }); p.text(`${result.title}, ${result.trackName}, ${S.laps} varv`, 60, 180, 36, { c: C.dim });
    ['Tid', 'Bästa varv', 'Avåkningar'].forEach((t, i) => p.text(t, 780 + i * 270, 262, 30, { c: C.dim, a: 'right' })); result.rows.forEach((r, i) => { const y = 286 + i * 130; p.box(60, y, 1280, 114, i ? '#0f323b' : C.card, 20); p.text(i + 1, 116, y + 80, 74, { b: true, a: 'center', c: r.slot >= 0 ? C.p[r.slot] : C.ink }); p.text(r.name, 180, y + 74, 52, { b: true, w: 400 }); p.text(r.dnf ? 'ej i mål' : clock(r.time), 780, y + 74, 48, { a: 'right' }); p.text(tm(r.best), 1050, y + 74, 48, { a: 'right' }); p.text(r.crashes, 1320, y + 74, 48, { a: 'right' }); });
    if (result.rows.length > 1) p.text(`Avstånd i mål: ${tm(result.rows[1].time - w.time)} sekunder`, 60, 600, 36, { c: C.dim }); if (!champ) p.btn('again', 640, 762, 320, 90, 'Kör igen', startHeat, { size: 42 }); foot(p, quit, champ ? champ.mode === 'gp' || champ.done ? 'Se ställningen' : 'Vidare' : 'Till menyn', () => { if (champ && champ.mode === 'gp' && !champ.done) go('table'); else next(); });
  },
  table(p) {
    const done = champ.done; p.text(done ? `${champ.champion.name} vinner ${{ cup: 'cupen', gp: 'grand prix', mini: 'turneringen' }[champ.mode]}!` : 'Ställningen', 60, 122, 78, { b: true, w: 1280, c: done && champ.champion.human ? C.p[champ.champion.slot] : C.ink });
    if (champ.mode === 'cup') { const rounds = ['Kvartsfinal', 'Semifinal', 'Final']; champ.bracket.slice(0, 3).forEach((l, r) => { p.text(rounds[r], 60 + r * 435, 190, 32, { c: C.dim }); const n = l.length / 2, gap = 540 / n; for (let i = 0; i < n; i++) { const y = 212 + gap * i + (gap - 118) / 2; p.box(60 + r * 435, y, 410, 118, '#0f323b', 16); [l[i * 2], l[i * 2 + 1]].forEach((d, k) => { const won = champ.bracket[r + 1]?.includes(d); p.text(d.name, 84 + r * 435, y + 48 + k * 50, 38, { b: won, c: d.human ? C.p[d.slot] : won ? C.ink : C.dim, w: 360 }); }); } }); }
    else champ.standings().forEach((d, i) => { const n = champ.drivers.length, h = n > 4 ? 66 : 110, y = 180 + i * (h + 6), m = y + h / 2 + 14; p.box(60, y, 1280, h, d.human ? C.hi : '#0f323b', 14); p.text(i + 1, 110, m, 42, { b: true, a: 'center' }); p.text(d.name, 170, m, 42, { b: d.human, c: d.human ? C.p[d.slot] : C.ink }); p.text(d.car.name, 640, m, 32, { c: C.dim }); p.text(d.wins === 1 ? '1 vinst' : d.wins + ' vinster', 1080, m, 32, { a: 'right', c: C.dim }); p.text(d.pts + ' p', 1310, m, 44, { b: true, a: 'right' }); });
    p.btn('next', 980, 762, 360, 90, done ? 'Till menyn' : 'Nästa lopp', next, { go: true, size: 46 }); if (!done) p.btn('back', 60, 772, 300, 76, 'Avbryt tävlingen', quit, { size: 32 });
  },
  screen(p) {
    const url = new URL('skarm.html?kod=' + S.code, location.href).href; p.text('Skärm för spelare 2', 60, 112, 78, { b: true }); p.text('Öppna spelet på en dator eller platta på samma wifi. Välj "Skärm för spelare 2"', 60, 176, 34); p.text('och skriv koden, eller skanna rutan med en telefon eller platta.', 60, 220, 34);
    p.text('Kod', 60, 312, 34, { c: C.dim }); p.text([...S.code].join(' '), 60, 462, 170, { b: true, c: C.go }); p.text(location.host + location.pathname.replace(/index\.html$/, ''), 60, 534, 34, { c: C.dim, w: 760 }); p.text(host?.status || '', 60, 622, 44, { b: true, c: host?.count ? '#7be0a0' : C.ink });
    const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), s = Math.floor(400 / (n + 4)), W = s * (n + 4), x = 1340 - W, y = 270; p.box(x, y, W, W, '#fff', 12); p.g.fillStyle = '#000'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) p.g.fillRect(x + (j + 2) * s, y + (i + 2) * s, s, s);
    foot(p, () => go(heat ? 'match' : 'home')); if (!inXR()) p.btn('open', 980, 762, 360, 90, 'Öppna i ny flik', () => window.open(url, '_blank'), { size: 38 });
  },
  settings(p) {
    p.text('Styrning och ljud', 60, 112, 78, { b: true }); p.text('Vilken hand kör spelare 1 med?', 60, 200, 34, { c: C.dim });[['right', 'Höger'], ['left', 'Vänster']].forEach(([k, t], i) => p.btn('h' + k, 60 + i * 250, 218, 236, 90, t, () => { S.hand = k; save(); }, { sel: S.hand === k, size: 42 })); p.text('Spelare 2 får den andra kontrollen.', 60, 352, 30, { c: C.dim });
    p.step('vol', 700, 172, 440, 'Ljud', Math.round(S.vol * 10), () => { S.vol = clamp(+(S.vol - .1).toFixed(1), 0, 1); snd.setVol(S.vol); save(); }, () => { S.vol = clamp(+(S.vol + .1).toFixed(1), 0, 1); snd.setVol(S.vol); save(); });
    p.text('Grafik (skärpan i headsetet ändras nästa gång du startar VR)', 60, 420, 34, { c: C.dim }); ['Bäst flyt', 'Bra', 'Max'].forEach((t, i) => p.btn('q' + i, 60 + i * 200, 438, 188, 90, t, () => { S.q = i; stage.quality(i); save(); }, { sel: S.q === i, size: 36 }));
    p.text(inXR() ? 'TV i rummet (knapp A eller X)' : 'TV i rummet (i headsetet)', 700, 360, 34, { c: C.dim }); [['', 'Av'], ['inne', 'Inifrån bilen'], ['bak', 'Bakifrån']].forEach(([k, t], i) => p.btn('tv' + i, 700 + i * 216, 438, 204, 90, t, () => { S.tv = k; save(); }, { sel: S.tv === k, size: 34 }));
    p.text('Så kör du', 60, 600, 34, { c: C.dim }); p.text('Ju längre in du trycker avtryckaren, desto fortare går det. Släpp före kurvan och kläm', 60, 642, 34); p.text('greppknappen för att bromsa. För hög fart i kurvan, eller för låg i en loop, och bilen', 60, 684, 34); p.text('åker av banan. Den ställs tillbaka efter ett par sekunder.', 60, 726, 34); foot(p, () => go('home'));
  },
  placera(p) {
    p.text('Placera banan i rummet', 60, 112, 78, { b: true }); p.text('Håll in greppknappen på sidan av kontrollen och flytta handen, så följer banan med.', 60, 182, 34); p.text('Greppa med båda händerna och dra isär eller ihop dem för att ändra storleken.', 60, 228, 34);
    const st = d => () => { room.s = clamp(Math.round((room.s + d) * 20) / 20, MIN, MAX); keepRoom(); }, hy = d => () => { room.height(Math.round((room.pos.y + d) * 50) / 50); keepRoom(); }, m = v => v.toFixed(1).replace('.', ',');
    p.step('rs', 60, 300, 600, 'Storlek', `${m(room.size[0])} × ${m(room.size[1])} meter`, st(-.05), st(.05)); p.step('rh', 740, 300, 600, 'Höjd över golvet', room.pos.y ? Math.round(room.pos.y * 100) + ' cm' : 'På golvet', hy(-.02), hy(.02));
    p.btn('rg', 60, 460, 412, 100, 'På golvet', () => { room.height(0); keepRoom(); }, { sel: !room.pos.y, size: 40 }); p.btn('rb', 494, 460, 412, 100, 'I bordshöjd', () => { room.height(.74); keepRoom(); }, { sel: room.pos.y > .5, size: 40 }); p.btn('rf', 928, 460, 412, 100, 'Ställ framför mig', () => room.front(cam), { size: 40 });
    p.text('Styrspaken vrider banan i sidled och höjer eller sänker den lite i taget.', 60, 636, 34, { c: C.dim }); p.text('Tryck in styrspaken för att ställa banan framför dig igen.', 60, 682, 34, { c: C.dim });
    p.btn('next', 980, 762, 360, 90, 'Klar', () => go(placeBack), { go: true, size: 46 });
  },
  build(p) {
    const a = analyse(build), L = makeTrack(build).L; p.text(build.name === 'Ny bana' ? 'Bygg egen bana' : build.name, 60, 104, 70, { b: true }); p.text('Tryck på en bit. Den hamnar vid den gula pilen.', 60, 148, 30, { c: C.dim });
    const put = q => { build.p = q; preview(); }; Object.entries(PIECES).forEach(([k, d], i) => { const x = 60 + (i % 4) * 172, y = 172 + (i / 4 | 0) * 146, ok = !a.closed && canPlace(a.end, k, a.used); p.btn('b' + k, x, y, 160, 136, '', () => put(build.p + k), { off: !ok, body: ink => { p.piece(k, x + 80, y + 54, 62, ink); p.text(d.name, x + 80, y + 122, 25, { a: 'center', c: ink, w: 150 }); } }); });
    p.box(770, 60, 570, 366, '#0f323b', 20); p.map(build, 790, 74, 530, 338, a.closed ? '#7be0a0' : C.ink, { arrow: true, lw: 16 }); if (a.closed) p.text('Banan är klar!', 770, 474, 44, { b: true, c: '#7be0a0' }); else p.text('Banan måste gå ihop innan du kan köra', 770, 470, 32, { c: C.dim }); p.text(L.toFixed(1).replace('.', ',') + ' meter', 1340, 470, 32, { a: 'right', c: C.dim });
    p.btn('un', 770, 496, 180, 80, 'Ångra', () => put(build.p.slice(0, -1)), { off: build.p.length < 3, size: 32 }); p.btn('cl', 965, 496, 180, 80, 'Börja om', () => put('ss'), { size: 32 }); p.btn('rn', 1160, 496, 180, 80, 'Slumpa', () => { const r = randomTrack(); build.x = r.x; build.z = r.z; put(r.p); }, { size: 32 });
    p.btn('au', 770, 592, 570, 84, nope ? 'Går inte härifrån. Ångra några bitar.' : 'Bygg klart åt mig', () => { const q = complete(build, 3000); nope = q === null; if (q) put(build.p + q); }, { off: a.closed, size: 36 }); p.btn('back', 60, 772, 240, 76, 'Tillbaka', () => go('home'));
    p.btn('next', 980, 762, 360, 90, 'Spara och kör', () => { let id = build.id; if (id === 'ny') { id = 'egen' + Date.now(); let n = 1; while (S.custom.some(t => t.name === 'Egen bana ' + n)) n++; S.custom.push({ ...build, id, name: 'Egen bana ' + n }); } else S.custom = S.custom.map(t => t.id === id ? { ...build } : t); S.tracks = [id]; S.mode = 'lopp'; trackPage = Math.floor((PRESETS.length + S.custom.findIndex(t => t.id === id)) / 8); save(); go('track'); }, { go: true, off: !a.closed, size: 42 }); if (a.end.lv && !a.closed) p.text('Loop går bara att bygga på marken', 770, 716, 28, { c: C.dim });
  },
};
let nope = false; ui.draw = p => { if (screen !== 'build') nope = false; VIEWS[screen]?.(p); if (inRoom() && ['home', 'track', 'cars', 'match', 'pause', 'build'].includes(screen)) p.btn('plc', screen === 'home' || screen === 'pause' ? 60 : 320, 772, 300, 76, 'Flytta banan', () => { placeBack = screen; go('placera'); }, { size: 34 }); };
hud.draw = (p, g) => {
  if (!race) return; const o = race.order(), n = race.cars.length, lead = o[0]; p.text(phase === 'count' ? 'Gör er redo' : clock(race.time), 480, 62, 52, { b: true, a: 'center' });
  race.cars.forEach((c, i) => { const x = i ? 490 : 20, col = c.dr.human ? C.p[c.dr.slot] : C.cream, first = c === lead && phase !== 'count'; p.box(x, 82, n > 1 ? 450 : 920, 200, first && n > 1 ? C.hi : '#0f323b', 18); p.box(x, 82, 12, 200, col, 6); p.text(c.dr.name, x + 34, 128, 40, { b: true, c: col, w: 230 }); if (n > 1) p.text(first ? 'Leder' : phase === 'count' ? '' : '+' + tm(race.gap()), x + 430, 128, 38, { b: true, a: 'right', c: first ? C.go : C.ink });
    p.text(c.finish ? 'I mål' : `Varv ${Math.min(S.laps, c.laps + 1)}/${S.laps}`, x + 34, 204, 62, { b: true }); p.text('Senaste ' + tm(c.lapTimes[c.lapTimes.length - 1]), x + 34, 258, 30, { c: C.dim }); p.text('Bästa ' + tm(c.best), x + 430, 258, 30, { a: 'right', c: C.dim }); if (c.state === 'off') p.text('Av banan!', x + 430, 200, 40, { b: true, a: 'right', c: C.bad }); });
};

// ---------- Handkontroller ----------
const inXR = () => R.xr.isPresenting, ctr = [0, 1].map(i => { const c = R.xr.getController(i), g = R.xr.getControllerGrip(i); rig.add(c, g); const o = { c, g, src: null, trig: 0, grip: 0, down: false, btn: false, stick: false, hit: null };
  const b = new Builder({ m: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }) }); b.rbox('m', '#1d2126', .034, .115, .04, .012, 0, -.03, .03, 0, -.5); b.rbox('m', '#2b3138', .042, .036, .085, .012, 0, .03, -.012); b.cyl('m', '#14171a', .0035, .0035, .12, 0, -.13, .08, .6, 0, 8); o.hand = b.build(); o.trg = new THREE.Mesh(new THREE.BoxGeometry(.012, .032, .014), new THREE.MeshStandardMaterial({ color: '#ffc21a', roughness: .4 })); o.led = new THREE.Mesh(new THREE.SphereGeometry(.006, 10, 8), new THREE.MeshBasicMaterial({ color: '#234' })); o.led.position.set(0, .052, -.02); o.hand.add(o.trg, o.led); g.add(o.hand);
  o.ray = new THREE.Mesh(new THREE.CylinderGeometry(.0012, .0022, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -.5), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75 })); o.dot = new THREE.Mesh(new THREE.SphereGeometry(.011, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffc21a' })); c.add(o.ray); scene.add(o.dot); o.dot.visible = o.ray.visible = o.hand.visible = false;
  c.addEventListener('connected', e => { o.src = e.data; o.hand.visible = !!e.data.gamepad; }); c.addEventListener('disconnected', () => { o.src = null; o.hand.visible = o.dot.visible = false; }); return o; });
const slotOf = o => o.src ? (o.src.handedness === S.hand ? 0 : 1) : -1, buzz = (slot, v, ms) => { for (const o of ctr) if (slotOf(o) === slot || S.players === 1) o.src?.gamepad?.hapticActuators?.[0]?.pulse?.(v, ms)?.catch?.(() => {}); };
const ray = new THREE.Raycaster(), M4 = new THREE.Matrix4(), keys = {}; let lostT = 0, seat = 0, seatT = 0, lift = 0, aligned = false, settle = 0, lastPtr = 0;
function pads(dt) {
  const menu = screen !== 'race'; let any = false;
  for (const o of ctr) {
    const gp = o.src?.gamepad, b = gp?.buttons; if (!b) { o.trig = o.grip = 0; o.ray.visible = o.dot.visible = false; continue; } o.trig = b[0]?.value || 0; o.grip = b[1]?.value || 0; const slot = slotOf(o); o.trg.position.set(0, -.002 , -.03 + o.trig * .012); o.trg.material.color.set(C.p[S.players === 1 ? 0 : slot]);
    const car = race?.cars.find(c => c.dr.human && (c.dr.slot === slot || S.players === 1)), cue = car && car.dr.assist !== 'off' ? car.cue : 0; o.led.material.color.set(cue === 3 ? '#2fd06a' : cue === 2 ? '#ff2a1c' : cue === 1 ? '#ffb000' : '#1d4a3a');
    const tvb = !!b[4]?.pressed; if (tvb && !o.tb) { const l = ['', 'inne', 'bak']; S.tv = l[(l.indexOf(S.tv) + 1) % 3]; save(); ui.dirty = true; } o.tb = tvb; const press = !!b[5]?.pressed; if (press && !o.btn && race) screen === 'race' ? pause() : screen === 'pause' && resume(); o.btn = press;
    if (b[3]?.pressed && !o.sc) { aligned = false; settle = 5; } o.sc = !!b[3]?.pressed; // tryck in styrspaken: ställ om mitt för bordet
    const ax = gp.axes[2] ?? 0, ay = gp.axes[3] ?? 0, st = Math.abs(ax) > .6 || Math.abs(ay) > .75; if (st && !o.stick && inRoom()) { if (menu) { if (Math.abs(ax) > .6) room.ry += Math.sign(ax) * Math.PI / 12; else room.height(room.pos.y - Math.sign(ay) * .02); keepRoom(); ui.dirty = true; } } else if (st && !o.stick) { if (Math.abs(ax) > .6) seatT += Math.sign(ax) * Math.PI / 6; else lift = clamp(lift - Math.sign(ay) * .08, -.4, .9); } o.stick = st;
    o.ray.visible = menu; o.dot.visible = false; if (menu) { M4.extractRotation(o.c.matrixWorld); ray.ray.origin.setFromMatrixPosition(o.c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(M4); const h = ray.intersectObject(ui.mesh)[0]; o.uv = h?.uv; o.ray.scale.z = h ? h.distance / rig.scale.x : 1.5; o.dot.scale.setScalar(rig.scale.x); if (h) { o.dot.visible = true; o.dot.position.copy(h.point); } }
    const dn = o.trig > (o.down ? .35 : .6); if (dn && !o.down && menu && o.uv) { lastPtr = o.c.id; ui.point(o.uv); ui.render(); if (ui.click()) { snd.init(); snd.ev({ t: 'click' }); o.src.gamepad.hapticActuators?.[0]?.pulse?.(.4, 25); } } o.down = dn; if (menu && o.uv && (o.c.id === lastPtr || !any)) { any = true; o.pick = true; } else o.pick = false;
  }
  if (inRoom()) { const held = menu ? ctr.filter(o => o.src?.gamepad && o.grip > .6) : []; if (room.grab(held.map(o => o.c))) { keepRoom(); ui.dirty = true; } if (held.length) ui.dirty = true; }
  if (inXR() && menu) { const act = ctr.find(o => o.pick && o.c.id === lastPtr) || ctr.find(o => o.pick); ui.point(act?.uv || null); }
}
function inputs() {
  const v = [[0, 0], [0, 0]], put = (s, t, b) => { v[s][0] = Math.max(v[s][0], t); v[s][1] = Math.max(v[s][1], b); }, dz = x => x < .04 ? 0 : x; for (const o of ctr) if (o.src) put(S.players === 1 ? 0 : slotOf(o), dz(o.trig), dz(o.grip));
  put(0, keys.KeyW ? 1 : 0, keys.KeyS ? 1 : 0); pad.forEach((p, i) => put(S.players === 1 ? 0 : i, p[0], p[1])); put(S.players === 1 ? 0 : 1, keys.ArrowUp ? 1 : 0, keys.ArrowDown ? 1 : 0); if (!inXR()) [...(navigator.getGamepads?.() || [])].filter(Boolean).slice(0, 2).forEach((g, i) => put(S.players === 1 ? 0 : i, g.buttons[7]?.value || 0, g.buttons[6]?.value || 0));
  return race.cars.map(c => c.dr.human ? v[c.dr.slot] : [0, 0]);
}

// ---------- Pekskärm: glidande gas och broms, platt meny på små skärmar ----------
const pad = [[0, 0], [0, 0]];
for (const el of document.querySelectorAll('.pad')) {
  const i = +el.dataset.p, k = +el.dataset.k, fill = el.querySelector('i'); let id = null;
  const set = v => { pad[i][k] = v; fill.style.transform = `scaleY(${v})`; }, at = e => { const r = el.getBoundingClientRect(); set(clamp(.25 + .75 * (r.bottom - r.height * .12 - e.clientY) / (r.height * .7), .12, 1)); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; el.setPointerCapture(id); snd.init(); at(e); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === id) { id = null; set(0); } }); el.addEventListener('contextmenu', e => e.preventDefault());
}
document.addEventListener('touchmove', e => { if ($('start').hidden) e.preventDefault(); }, { passive: false }); for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
$('flat').append(ui.cv); ui.cv.addEventListener('pointerdown', e => { const r = ui.cv.getBoundingClientRect(); snd.init(); ui.point({ x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height }); ui.render(); if (ui.click()) snd.ev({ t: 'click' }); ui.point(null); });
const nextCam = () => { const l = Object.keys(CAMS); S.cam = l[(l.indexOf(S.cam) + 1) % l.length]; save(); }; $('vy').onclick = e => { nextCam(); e.currentTarget.blur(); }; $('pa').onclick = e => { pause(); e.currentTarget.blur(); };
const set = (id, k, v) => { const e = $(id); if (e[k] !== v) e[k] = v; };
function overlay() { // allt som ligger ovanpå 3D-bilden när man inte har headsetet på
  const on = $('start').hidden && !inXR(), rc = on && screen === 'race' && !!race, menu = on && screen !== 'race'; set('flat', 'hidden', !(menu && flat())); set('tools', 'hidden', !rc); set('pads', 'hidden', !(rc && touch)); $('pads').dataset.n = S.players; const near = rc && (S.cam !== 'bana' || flat()); set('bar', 'hidden', !near); hud.mesh.visible &&= !near; let k = 0, off = false;
  if (rc) { const c = race.cars.find(q => q.dr.human), lead = race.order()[0] === c, n = race.cars.length; set('vy', 'textContent', 'Vy: ' + CAMS[S.cam]); set('barp', 'textContent', phase === 'count' ? 'Gör dig redo' : c.finish ? 'I mål!' : n < 2 ? clock(race.time) : lead ? `${c.dr.name} leder` : `${c.dr.name} ligger tvåa`); set('barl', 'textContent', `Varv ${Math.min(S.laps, c.laps + 1)}/${S.laps}` + (n > 1 && phase !== 'count' ? `, ${lead ? '+' : '–'}${tm(race.gap()).replace('–', '0,00')} s` : '')); $('bar').classList.toggle('lead', lead && n > 1 && phase !== 'count'); if (near && !c.finish) { off = c.state === 'off'; k = c.dr.assist === 'signal' ? c.cue : 0; } }
  set('cue', 'hidden', !k && !off); if (k || off) { set('cue', 'className', off ? 'off' : 'k' + k); set('cue', 'textContent', off ? 'Av banan!' : ['', 'SLÄPP', 'BROMSA', 'GASA'][k]); }
}

// ---------- Tv:n i rummet (i headsetet) ----------
const tvRT = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, samples: 2 }), tvCam = new THREE.PerspectiveCamera(60, 16 / 9, .02, 130), tvView = new CarView(stage), tvG = new THREE.Group(), tvM = new THREE.Mesh(new THREE.PlaneGeometry(1.12, .63), new THREE.MeshBasicMaterial({ map: tvRT.texture })); { const b = new Builder({ m: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35 }) }); b.rbox('m', '#111316', 1.2, .71, .05, .02, 0, 0, -.031); tvG.add(b.build(), tvM); } tvG.position.set(-1.62, 1.66, .3); tvG.rotation.y = .5; uiRoot.add(tvG); let tvN = 0;
function drawTV(dt) {
  tvG.visible = inXR() && !!S.tv && !!race && screen === 'race'; if (!tvG.visible) return; tvN++; if (tvN % 3) return; const i = race.cars.findIndex(c => c.dr.human), hide = [uiRoot, ...ctr.flatMap(o => [o.c, o.g])], was = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const bak = stage.env.bak, bv = bak?.visible; if (bak) bak.visible = true;
  const back = tvView.apply(tvCam, i, race.cars[i], S.tv, dt * 3), t = R.getRenderTarget(), auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.xr.enabled = false; R.setRenderTarget(tvRT); R.clear(); R.render(scene, tvCam); R.xr.enabled = true; R.setRenderTarget(t); R.shadowMap.autoUpdate = auto; back(); if (bak) bak.visible = bv; hide.forEach((o, n) => o.visible = was[n]);
}

// ---------- Mus och tangenter på datorn ----------
let yaw = 0, pitch = 0, zoom = 1, drag = null; const mp = new THREE.Vector2();
const mouse = e => { const r = $('c').getBoundingClientRect(); mp.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(mp, cam); return ui.mesh.visible ? ray.intersectObject(ui.mesh)[0]?.uv : null; };
$('c').addEventListener('pointermove', e => { if (inXR()) return; if (drag) { yaw = clamp(yaw - (e.clientX - drag.x) * .004, -3.2, 3.2); pitch = clamp(pitch + (e.clientY - drag.y) * .003, -.45, .7); drag = { x: e.clientX, y: e.clientY }; return; } $('c').style.cursor = ui.point(mouse(e)) ? 'pointer' : 'grab'; });
$('c').addEventListener('pointerdown', e => { if (inXR()) return; snd.init(); const uv = mouse(e); if (uv) { ui.point(uv); ui.render(); if (ui.click()) { snd.ev({ t: 'click' }); if (e.pointerType !== 'mouse') ui.point(null); return; } } drag = { x: e.clientX, y: e.clientY }; $('c').setPointerCapture(e.pointerId); }); addEventListener('pointerup', () => drag = null); $('c').addEventListener('wheel', e => { zoom = clamp(zoom + e.deltaY * .0006, .55, 1.35); e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => { if (!$('start').hidden) return; keys[e.code] = true; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.repeat) return; if (e.code === 'KeyV' && screen === 'race') nextCam(); if (e.code === 'KeyP' || e.code === 'Escape') { if (screen === 'race') pause(); else if (screen === 'pause') resume(); } }); addEventListener('keyup', e => keys[e.code] = false); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ---------- Skärmen för spelare två ----------
let host = null, setupVer = 1, netT = 0, boardMsg = null;
function openHost() { if (host) return; host = new Host(S.code, { msg: (m, reply) => { if (m?.t === 'need') reply(setup()); }, status: () => { ui.dirty = true; }, newCode: () => { host.close(); host = null; S.code = newCode(); save(); openHost(); ui.dirty = true; } }); }
const setup = () => ({ t: 'setup', v: setupVer, env: S.env, night: S.night, def: stage.def, laps: S.laps, two: S.players > 1, cars: race ? race.cars.map(c => ({ id: c.dr.car.id, color: c.dr.color, num: c.dr.human ? c.dr.slot + 1 : 7, name: c.dr.name, slot: c.dr.human ? c.dr.slot : -1, assist: c.dr.assist, side: c.side })) : [], title: champ ? `${MODES[champ.mode].name}: ${champ.title}` : 'Snabblopp', board: boardMsg });
function netBoard() { boardMsg = screen === 'home' ? null : { title: screen === 'result' ? (result.rows.length > 1 ? `${result.rows[0].name} vinner!` : 'I mål!') : `${champ?.champion?.name || ''} vinner!`, rows: champ && champ.mode !== 'cup' ? champ.standings().map(d => [d.name, d.pts + ' p', d.human ? d.slot : -1]) : (result?.rows || []).map(r => [r.name, r.dnf ? 'ej i mål' : clock(r.time), r.slot]) }; setupVer++; }
const r3 = v => Math.round(v * 1000) / 1000;
function netSend(dt) { if (!host) return; netT += dt; if (netT < (race ? 1 / 30 : .5)) return; netT = 0; host.send({ t: 's', v: setupVer, ph: race ? phase : 'menu', time: r3(race?.time || 0), n: cnt, gap: r3(race?.gap() || 0), lead: race ? race.cars.indexOf(race.order()[0]) : 0, c: race?.cars.map(c => [r3(c.d), r3(c.v), r3(c.slide), r3(c.slip), c.state === 'off' ? 1 : 0, r3(c.offT), c.off ? [r3(c.off.v), c.off.dir, r3(c.off.d)] : 0, c.brk > .1 ? 1 : 0, c.cue, c.laps, r3(c.best), r3(c.lapTimes[c.lapTimes.length - 1] || 0), r3(c.finish), r3(c.thr)]) || [] }); }

// ---------- Huvudslingan ----------
let last = 0, hudT = 0; const fps = { n: 0, t: 0, low: 0 }, H = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
function tickRace(dt) {
  if (phase === 'pause') return;
  if (phase === 'count') { const n0 = cnt < 0 ? 0 : Math.min(5, cnt / .7 | 0); cnt = cnt < 0 ? .0001 : cnt + dt; const n1 = Math.min(5, cnt / .7 | 0); if (n1 > n0) snd.ev({ t: 'light' }); stage.lamps(n1); if (cnt > lightsOut) { phase = 'race'; race.start(); stage.lamps(0, true); snd.ev({ t: 'go' }); buzz(0, 1, 120); buzz(1, 1, 120); } }
  const inp = inputs(); race.step(dt, inp); if (phase === 'race' && race.time > 3) stage.lamps(0);
  const near = race.cars.length > 1 ? clamp(1 - Math.abs(race.cars[0].d - race.cars[1].d) / 2, 0, 1) : .2; stage.excite = phase === 'count' ? .5 : .3 + near * .5;
  race.cars.forEach((c, i) => {
    const m = stage.cars[i]; snd.engine(i, c.state === 'off' ? 0 : c.v, c.thr, c.state === 'off' ? 0 : c.slip, m ? m.position.x / 1.6 : 0); if (!c.dr.human) return; const s = c.dr.slot;
    if (c.state === 'run' && !c.finish) { c.bz = (c.bz || 0) - dt; if (c.bz <= 0) { c.bz = .05; if (c.slip > .9) buzz(s, clamp((c.slip - .8) * 1.4, .15, 1), 55); else if (c.dr.assist === 'signal' && c.cue) buzz(s, c.cue > 1 ? .8 : .35, 45); else if (c.v > .2) buzz(s, .03 + c.v * .025, 50); } }
    if (c.dr.assist === 'signal' && c.cue !== lastCue[i]) { if (c.cue > lastCue[i]) snd.ev({ t: 'cue' + c.cue }); lastCue[i] = c.cue; }
  });
  for (const e of race.events.splice(0)) { snd.ev(e); const c = race.cars[e.i]; if (e.t === 'off') { stage.excite = 1; if (c.dr.human) buzz(c.dr.slot, 1, 350); } if (e.t === 'finish' && c.dr.human) buzz(c.dr.slot, .7, 400); if (e.t === 'finish' && race.order()[0] === c) for (let k = 0; k < 4; k++) setTimeout(() => stage.puff((Math.random() - .5) * 2, .5 + Math.random() * .4, (Math.random() - .5), 20, ['#ffc21a', '#ff3d9a', '#35c6ff', '#7be0a0'][k], 1.1), k * 260); hud.dirty = true; }
  if (race.over) { doneT += dt; if (doneT > 1.4) finishHeat(); }
  // Tappad handkontroll: pausa i stället för att bilen står still
  if (inXR() && race && phase !== 'pause') { const miss = race.cars.find(c => c.dr.human && !(S.players === 1 ? ctr.some(o => o.src?.gamepad) : ctr.some(o => o.src?.gamepad && slotOf(o) === c.dr.slot))); lostT = miss ? lostT + dt : 0; if (lostT > 1.5) { lostT = 0; pause(`${miss.dr.name}s kontroll har somnat. Tryck på en knapp på den.`); } }
}
function place(dt) { // var spelaren och panelerna står
  const rm = inRoom(), env = stage.env; if (env?.bak) { env.bak.visible = !rm; env.ram.visible = rm && (screen === 'build' || screen === 'placera' || !!room.hold); }
  if (rm) {
    const menu = screen !== 'race'; if (!aligned && ++settle > 6) { room.front(cam); aligned = true; } room.apply(rig, uiRoot, cam, dt); ui.mesh.visible = menu; hud.mesh.visible = !menu; const by = room.pos.y, eye = room.eye;
    ui.mesh.scale.setScalar(.95); ui.mesh.position.y = Math.max(by + .55, eye - .12); ui.mesh.rotation.x = -.04; hud.mesh.scale.setScalar(.55); hud.mesh.position.y = by + .3; hud.mesh.rotation.x = -Math.min(.5, Math.max(0, eye - by - .3) * .4); tvG.scale.setScalar(.6); tvG.position.set(-.9, by + .42, .12); return;
  }
  if (rig.scale.x !== 1) { rig.scale.setScalar(1); uiRoot.scale.setScalar(1); hud.mesh.scale.setScalar(1); hud.mesh.position.y = 1.62; tvG.scale.setScalar(1); tvG.position.set(-1.62, 1.66, .3); }
  seat += (seatT - seat) * Math.min(1, dt * 7); const sx = Math.sin(seat), sz = Math.cos(seat), el = (a, b) => [sx * a, sz * b]; const [px, pz] = el(2.1, 1.38); uiRoot.position.set(-px * .98, 0, -pz * .98); uiRoot.rotation.y = seat;
  const menu = screen !== 'race'; ui.mesh.visible = menu && $('start').hidden && !flat(); const big = inXR() ? 1.25 : 1.5; ui.mesh.scale.setScalar(big); ui.mesh.position.y = inXR() ? 1.86 : 1.98; hud.mesh.visible = !menu; ui.mesh.rotation.x = -.04; hud.mesh.rotation.x = -.02;
  if (inXR()) { if (!aligned) { cam.getWorldPosition(H); if (++settle > 6) { E.setFromQuaternion(cam.quaternion, 'YXZ'); rig.userData.yaw = -E.y; rig.userData.off = new THREE.Vector3(cam.position.x, 0, cam.position.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -E.y); aligned = true; } } if (aligned) { const o = H.copy(rig.userData.off).applyAxisAngle(THREE.Object3D.DEFAULT_UP, seat); rig.rotation.y = rig.userData.yaw + seat; rig.position.set(px * 1.05 - o.x, lift, pz * 1.1 - o.z); } }
  else { const a = cam.aspect, wide = Math.max(1, 1.45 / a), d = 2.95 * zoom * (touch && !menu && a > 1 ? .84 : 1) * (a < 1 ? 1.25 : 1), ang = seat + yaw, e = .3 + pitch, tY = menu ? 1.52 : 1.1, k = Math.min(1, dt * 5); view.y += (tY - view.y) * k; view.z += ((menu ? -.75 : -.35) - view.z) * k; const tx = Math.sin(ang) * view.z, tz = Math.cos(ang) * view.z; rig.rotation.set(0, 0, 0); rig.position.set(0, 0, 0); cam.position.set(tx + Math.sin(ang) * Math.cos(e) * d, Math.max(.3, view.y + Math.sin(e) * d * (menu ? .55 : 1)), tz + Math.cos(ang) * Math.cos(e) * d); cam.lookAt(tx, view.y, tz); const f = 2 * Math.atan(Math.tan(27 * Math.PI / 180) * wide) * 180 / Math.PI; if (Math.abs(f - cam.fov) > .1) { cam.fov = f; cam.updateProjectionMatrix(); } if (screen === 'cars') cam.updateMatrixWorld(); }
}
const view = { y: 1.28, z: -.75 }, view3 = new CarView(stage); let far = false;
function frame(now) {
  const real = (now - last) / 1000 || .016, dt = Math.min(.05, real); last = now; // Hinner enheten inte med sänks detaljerna ett steg i taget
  fps.t += real; if (race && phase === 'race') fps.n++; else fps.t = fps.n = 0; if (fps.t > 3) { const want = inXR() ? (R.xr.getSession()?.frameRate || 72) * .87 : 45; if (fps.n / fps.t < want && stage.q > 0) { stage.quality(stage.q - 1); if (inXR()) R.xr.setFoveation(1); } fps.t = fps.n = 0; }
  pads(dt); if (race) tickRace(dt); place(dt);
  const st = race ? race.cars : screen === 'build' ? [] : grid(stage.cars); stage.update(phase === 'pause' && race ? 0 : dt, st, race ? race.cars.map(c => c.dr.human && c.dr.assist === 'signal') : []);
  if (!race && screen === 'cars') stage.cars.forEach((m, i) => { m.position.set(S.players > 1 ? (i ? .62 : -.62) : 0, .3, -.15); m.rotation.set(.12, now * .0006 + i, 0); m.scale.setScalar(4.6); m.userData.sh.visible = false; }); else if (stage.cars[0]?.scale.x > 1.1) stage.cars.forEach(m => { m.scale.setScalar(1); m.userData.sh.visible = true; });
  hudT += dt; if (hudT > .25) { hudT = 0; hud.dirty = true; if (screen === 'screen' || screen === 'match') ui.dirty = true; } if (hud.mesh.visible) hud.render(); else ui.render();
  netSend(dt); overlay(); drawTV(dt); let back = null; if (race && !inXR() && S.cam !== 'bana' && phase !== 'pause') { const i = Math.max(0, race.cars.findIndex(c => c.dr.human)); back = view3.apply(cam, i, race.cars[i], S.cam, dt); far = true; } else if (far) { far = false; cam.near = .05; cam.up.set(0, 1, 0); cam.fov = 1; cam.updateProjectionMatrix(); }
  R.render(scene, cam); back?.();
}
const size = () => { if (inXR()) return; R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();

R.xr.enabled = true; R.xr.setReferenceSpaceType('local-floor');
async function enterVR(rum) {
  snd.init(); ar = rum; if (rum) S.env = 'rum'; else if (S.env === 'rum') S.env = 'gp'; save(); preview(); R.xr.setFramebufferScaleFactor([.85, 1.1, 1.25][S.q]); stage.quality(S.q); const s = await navigator.xr.requestSession(rum ? 'immersive-ar' : 'immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['bounded-floor'] }); aligned = false; settle = 0; await R.xr.setSession(s); R.xr.setFoveation([1, .7, .4][S.q]); $('start').hidden = true; ui.dirty = true;
  if (rum) R.xr.getReferenceSpace()?.addEventListener('reset', () => { if (inRoom()) { aligned = false; settle = 0; } });
  s.addEventListener('visibilitychange', () => { if (s.visibilityState !== 'visible') pause(); }); s.addEventListener('end', () => { ar = false; pause(); if (screen === 'placera') go('home'); aligned = false; ui.dirty = true; ctr.forEach(o => { o.ray.visible = o.dot.visible = false; }); setTimeout(() => { size(); $('start').hidden = false; }, 100); });
}
const enter = rum => enterVR(rum).catch(e => { ar = false; $('note').textContent = (rum ? 'Rummet gick inte att visa: ' : 'VR gick inte att starta: ') + e.message; }); $('vr').onclick = () => enter(false); $('rum').onclick = () => enter(true);
$('pc').onclick = () => { snd.init(); $('start').hidden = true; };
$('skarm').onsubmit = e => { e.preventDefault(); location.href = 'skarm.html?kod=' + encodeURIComponent($('kod').value.trim()); };
navigator.xr?.isSessionSupported('immersive-ar').then(ok => { $('rum').hidden = !ok; }).catch(() => {});
if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(ok => { $('vr').disabled = !ok; $('note').textContent = ok ? '' : 'Öppna den här sidan i webbläsaren i ditt Quest 2 för att spela i VR.'; }).catch(() => {}); else $('note').textContent = window.isSecureContext ? 'Öppna den här sidan i webbläsaren i ditt Quest 2 för att spela i VR.' : 'VR kräver att sidan öppnas med https.';
document.addEventListener('visibilitychange', () => { if (document.hidden && !inXR()) pause(); });
stage.q = S.q; preview(); if (S.players > 1) openHost(); $('load').hidden = true; $('ways').hidden = false; R.setAnimationLoop(frame);
if (/[?&]test/.test(location.search)) window.T = { room, scene, S, stage, ui, hud, ctr, cam, rig, R, go, begin, startHeat, frame, get race() { return race; }, get screen() { return screen; }, get champ() { return champ; }, get host() { return host; }, keys, set build(b) { build = b; } };
