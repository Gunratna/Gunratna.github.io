// The name. Its letters are elastic: they swell where you point or touch, and the others give way, so a line never changes its length.
import { calm } from '../core/js/util.js';

// How wide each letter is (in em, at weight 760) when the font is at 25%, 100% and 151% width. Measured once from the font file.
const W = { G: [.472, .7905, 1.144], u: [.4655, .6345, .919], n: [.465, .6345, .9125], r: [.3165, .449, .662], a: [.437, .6045, .932], t: [.3015, .4245, .7065], B: [.4595, .657, 1.063], o: [.4415, .626, .9455], k: [.446, .6095, .877] };
const EM = 4.72, TIGHT = -.018, // the style sheet sets the letters so that each line is 4.72 em long
  wide = (c, w) => { const [a, b, d] = W[c]; return (w < 100 ? a + (b - a) * (w - 25) / 75 : b + (d - b) * (w - 100) / 51) + TIGHT; }, keep = w => Math.max(25, Math.min(151, w));

// Finds the common width that makes a line fill `em`, with extra given to some letters.
const sum = (chars, w) => chars.reduce((s, c) => s + wide(c, w), 0);
const fit = (chars, extra, room) => { let lo = -140, hi = 260; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; chars.reduce((s, c, k) => s + wide(c, keep(m + extra[k])), 0) > room ? hi = m : lo = m; } return chars.map((c, k) => keep(lo + extra[k])); };

export function elasticName(node, text) {
  node.setAttribute('aria-label', text); node.innerHTML = text.split(' ').map(w => `<span aria-hidden="true">${[...w].map((c, k) => `<i style="--k:${(k / (w.length - 1)).toFixed(2)}">${c}</i>`).join('')}</span>`).join('');
  const lines = [...node.children].map(l => ({ l, chars: [...l.textContent], el: [...l.children], now: [], x: [] }));
  let base = 25; const long = lines.reduce((a, b) => sum(a.chars, 100) > sum(b.chars, 100) ? a : b).chars; while (base < 151 && sum(long, base) < EM) base += .25; lines.forEach(L => { L.room = sum(L.chars, base); });
  let raf = 0, last = 0, wave = null, point = null;
  const paint = L => { let x = 0; L.el.forEach((n, k) => { n.style.setProperty('--w', L.now[k].toFixed(1) + '%'); const a = wide(L.chars[k], L.now[k]); L.x[k] = (x + a / 2) / EM; x += a; }); };
  const goal = (L, t) => { // extra width for each letter
    const e = L.chars.map(() => 0);
    if (wave !== null) { const p = (t - wave) / 1250, i = lines.indexOf(L); if (p < 1.25) L.x.forEach((x, k) => { const d = x - (p * 1.7 - .35 - i * .12); e[k] += 84 * Math.exp(-(d * d) / .016); }); else wave = null; }
    if (point) { const r = L.l.getBoundingClientRect(), dy = Math.max(0, Math.abs(point.y - (r.top + r.height / 2)) - r.height / 2) / (r.height || 1), k = 96 * Math.exp(-dy * dy * 2.4); L.x.forEach((x, n) => { const d = x - (point.x - r.left) / (r.width || 1); e[n] += k * Math.exp(-(d * d) / .02); }); }
    return e;
  };
  const frame = t => {
    raf = 0; const dt = last ? Math.min(40, t - last) : 16; last = t; let busy = wave !== null;
    lines.forEach(L => { const to = fit(L.chars, goal(L, t), L.room), k = 1 - Math.exp(-dt / 70); let moved = false; L.now = L.now.map((w, i) => { const d = to[i] - w; if (Math.abs(d) > .15) { moved = true; return w + d * k; } return to[i]; }); if (moved || busy) paint(L); busy ||= moved; });
    if (busy && node.isConnected) raf = requestAnimationFrame(frame); else last = 0;
  };
  const wake = () => { raf ||= requestAnimationFrame(frame); };
  lines.forEach(L => { L.now = fit(L.chars, L.chars.map(() => 0), L.room); paint(L); });
  const size = () => { node.style.removeProperty('--fit'); const k = node.clientWidth / Math.max(...lines.map(L => L.l.scrollWidth)); if (k < .995) node.style.setProperty('--fit', k.toFixed(3)); }; size(); document.fonts?.ready.then(() => { if (node.isConnected) size(); }); // people with larger system text still see the whole name
  const at = e => { point = { x: e.clientX, y: e.clientY }; wake(); }, off = () => { if (point) { point = null; wake(); } };
  if (!calm) { node.addEventListener('pointermove', at); node.addEventListener('pointerdown', at); node.addEventListener('pointerleave', off); node.addEventListener('pointercancel', off); addEventListener('pointerup', off); }
  return { wave() { if (!calm) { wave = performance.now(); wake(); } }, destroy() { cancelAnimationFrame(raf); removeEventListener('pointerup', off); } };
}
