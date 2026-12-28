// Kopplingen mellan headsetet och skärmen. PeerJS sköter uppkopplingen, sedan går datan direkt mellan enheterna.
const PRE = 'bilbana-vr-7k2-';
const load = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../lib/peerjs.min.js', import.meta.url); s.onload = ok; s.onerror = no; document.head.append(s); });
export const newCode = () => String(1000 + Math.random() * 9000 | 0);

export class Host {
  constructor(code, on) { this.code = code; this.on = on; this.conns = new Set(); this.status = 'Startar'; this.bc = new BroadcastChannel(PRE + code); this.local = 0; this.bc.onmessage = e => { if (e.data.up) { this.local = performance.now(); on.msg(e.data.up, m => this.bc.postMessage({ down: m })); } }; this.open(); }
  async open() {
    try { await load(); } catch { this.set('Kunde inte ladda kopplingen'); return; } if (this.dead) return;
    const p = this.peer = new window.Peer(PRE + this.code);
    p.on('open', () => { this.tries = 0; this.set('Väntar på telefoner och skärmar'); }); p.on('disconnected', () => { if (!this.dead) setTimeout(() => { try { p.reconnect(); } catch {} }, 3000); });
    p.on('error', e => { if (e.type === 'unavailable-id') { /* koden är kvar från förra gången en liten stund, så försök igen i stället för att byta kod */ p.destroy(); this.tries = (this.tries || 0) + 1; this.set('Startar'); if (this.tries > 15) this.on.newCode?.(); else setTimeout(() => { if (!this.dead) this.open(); }, 5000); } else { this.set('Ingen kontakt med kopplingstjänsten. Kolla nätet.'); if (p.destroyed && !this.dead) setTimeout(() => this.open(), 5000); } });
    p.on('connection', c => { c.on('open', () => { this.conns.add(c); this.set(this.count + (this.count > 1 ? ' anslutna' : ' ansluten')); }); c.on('data', m => this.on.msg(m, r => c.open && c.send(r))); const bye = () => { this.conns.delete(c); this.set(this.count ? this.count + ' kvar anslutna' : 'Enheten kopplades från'); }; c.on('close', bye); c.on('error', bye); });
  }
  set(s) { this.status = s; this.on.status?.(s); }
  get count() { return this.conns.size + (performance.now() - this.local < 4000 && this.local ? 1 : 0); }
  send(m) { for (const c of this.conns) if (c.open && (c.dataChannel?.bufferedAmount || 0) < 60000) c.send(m); if (this.local) this.bc.postMessage({ down: m }); }
  close() { this.dead = true; this.peer?.destroy(); this.bc.close(); }
}
export class Client {
  constructor(code, on) { this.code = code; this.on = on; this.last = 0; this.bc = new BroadcastChannel(PRE + code); this.bc.onmessage = e => { if (e.data.down) { this.viaBC = true; this.got(e.data.down); } }; this.tick = setInterval(() => { this.hi(); if (this.last && performance.now() - this.last > 5000 && !this.dead) { this.last = 0; on.status('Tappade kontakten med headsetet. Försöker igen …'); this.join(); } }, 1500); this.hi(); this.open(); }
  hi() { this.send({ t: 'hi', ...this.on.hello?.() }); }
  got(m) { if (!this.last) this.on.status(''); this.last = performance.now(); this.on.msg(m); }
  async open() { try { await load(); } catch { return; } if (this.dead) return; const p = this.peer = new window.Peer(); p.on('open', () => this.join()); p.on('disconnected', () => { if (!this.dead) setTimeout(() => { try { p.reconnect(); } catch {} }, 3000); }); p.on('error', e => { if (this.viaBC) return; this.on.status(e.type === 'peer-unavailable' ? 'Hittar inget spel med den koden. Kolla att headsetet visar samma kod.' : 'Ingen kontakt med kopplingstjänsten. Kolla nätet.'); clearTimeout(this.re); this.re = setTimeout(() => this.join(), 3000); }); }
  join() { if (this.dead || !this.peer || this.peer.destroyed || this.viaBC) return; try { this.c?.close(); } catch {} if (this.peer.disconnected) return; const c = this.c = this.peer.connect(PRE + this.code, { reliable: false, serialization: 'json' }); c?.on('open', () => this.hi()); c?.on('data', m => this.got(m)); }
  send(m) { this.bc.postMessage({ up: m }); if (this.c?.open) this.c.send(m); }
  close() { this.dead = true; clearInterval(this.tick); clearTimeout(this.re); this.peer?.destroy(); this.bc.close(); }
}
