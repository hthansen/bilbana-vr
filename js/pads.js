// Glidande gas och broms på pekskärm. Returnerar [[gas, broms], [gas, broms]] som uppdateras löpande.
export function bindPads(first) {
  const pad = [[0, 0], [0, 0]], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  for (const el of document.querySelectorAll('.pad')) {
    const i = +el.dataset.p, k = +el.dataset.k, fill = el.querySelector('i'); let id = null;
    const set = v => { pad[i][k] = v; fill.style.transform = `scaleY(${v})`; }, at = e => { const r = el.getBoundingClientRect(); set(clamp(.25 + .75 * (r.bottom - r.height * .12 - e.clientY) / (r.height * .7), .12, 1)); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; el.setPointerCapture(id); first(); at(e); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === id) { id = null; set(0); } }); el.addEventListener('contextmenu', e => e.preventDefault());
  }
  return pad;
}
