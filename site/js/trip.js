// The picture beside the question box on Home. Three real questions take turns; what is drawn comes from what the assistant did with them (trips.js).
// A picture is { cls, html(x), time(x) -> { say, end }, draw(g, W, H, t, x, look), dom(root, t, x) }. Everything follows from t, so it can stop, jump and stand still.
import { TRIPS } from './trips.js';
import { $, $$, el, esc, calm, icon } from './bits.js';

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), span = (t, a, b) => clamp((t - a) / (b - a)), mix = (a, b, t) => a + (b - a) * t;
export const inOut = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, out = t => 1 - (1 - t) ** 3, spring = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-5.4 * t) * Math.cos(7.6 * t); // spring goes a little past and settles
export const HUE = { green: '#74dfa8', amber: '#ffc56e', blue: '#86bdff', coral: '#ff9d86', pink: '#ffa3cf', lime: '#d9e772' }, INK = '#141518', PAPER = '#f6f4ef';
export const tone = (hex, to, k) => { const f = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, a = f(hex), b = f(to); return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], k))).join(',')})`; };
export const box = (g, x, y, w, h, r) => { g.beginPath(); r = Math.max(0, Math.min(r, w / 2, h / 2)); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
export const FONT = 'Flex, "Segoe UI", system-ui, sans-serif';
export const lines = (g, text, w) => { const L = ['']; text.split(' ').forEach(x => { const s = `${L[L.length - 1]} ${x}`.trim(); if (g.measureText(s).width > w && L[L.length - 1]) L.push(x); else L[L.length - 1] = s; }); return L; };
// the same words in the same number of lines, but none much shorter than the others
export const even = (g, text, w) => { const n = lines(g, text, w).length; if (n < 2) return lines(g, text, w); let a = w / n, b = w; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; lines(g, text, m).length > n ? a = m : b = m; } return lines(g, text, b); };
export const first = x => { const s = x.text.split(/(?<=[.!?]) /); return x.by === 'no' ? s[1] : s[0]; };
// the site's own line icons, drawn on the canvas: 24 by 24, round ends
const parts = {}; export const mark = (g, name, x, y, size, color, width = 2) => { const P = parts[name] ??= [...el(`<div>${icon(name)}</div>`).querySelectorAll('path,circle,rect')].map(n => { const a = k => +n.getAttribute(k) || 0, p = new Path2D(n.tagName === 'path' ? n.getAttribute('d') : undefined); if (n.tagName === 'circle') p.arc(a('cx'), a('cy'), a('r'), 0, 7); if (n.tagName === 'rect') p.roundRect ? p.roundRect(a('x'), a('y'), a('width'), a('height'), a('rx')) : p.rect(a('x'), a('y'), a('width'), a('height')); return p; }); g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.strokeStyle = color; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; P.forEach(p => g.stroke(p)); g.restore(); };

export function trip(host, onAsk, pic) {
  const root = el(`<div class="as-box tp ${pic.cls}"><button type="button" class="tp-card"><span class="sr"></span><span class="tp-in" aria-hidden="true"></span></button><div class="as-dots" aria-hidden="true">${TRIPS.map(() => '<i></i>').join('')}</div></div>`), inside = $('.tp-in', root); host.append(root);
  let n = 0, x = TRIPS[0], t = 0, last = 0, raf = 0, on = false, gone = false, wait = 0, W = 0, H = 0, D = 1, cv, g;
  const fit = () => { if (!cv) return false; const w = cv.clientWidth, h = cv.clientHeight; if (w < 40) return false; if (w !== W || h !== H || cv.width !== Math.round(w * D)) { W = w; H = h; D = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D); } return true; };
  const draw = () => { if (!fit()) return; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); pic.draw(g, W, H, t, x); pic.dom(root, t, x, W, H); };
  const put = i => { n = i; x = TRIPS[i]; W = 0; inside.innerHTML = pic.html(x); cv = $('canvas', root); g = cv.getContext('2d'); $('.sr', root).textContent = `Ask: ${x.q}`; $$('.as-dots i', root).forEach((d, k) => d.classList.toggle('on', k === i)); };
  const go = () => { if (!raf && on && !gone && !calm && !document.hidden) { last = 0; raf = requestAnimationFrame(step); } };
  const step = now => { raf = 0; t += Math.min(.05, last ? (now - last) / 1000 : 0); last = now; const end = pic.time(x).end; draw(); if (t < end) { raf = requestAnimationFrame(step); return; } wait = setTimeout(turn, 4600); };
  const turn = () => { clearTimeout(wait); if (!on || gone || document.hidden) return; if (root.matches(':hover,:focus-within')) { wait = setTimeout(turn, 1200); return; } put((n + 1) % TRIPS.length); t = 0; go(); };
  $('.tp-card', root).addEventListener('click', () => onAsk(x.q));
  const seen = () => { const was = on; if (!was || document.hidden) return clearTimeout(wait); t >= pic.time(x).end ? (clearTimeout(wait), wait = setTimeout(turn, 1600)) : go(); };
  const io = new IntersectionObserver(L => { on = L[L.length - 1].isIntersecting; seen(); }, { threshold: .35 }); io.observe(root); document.addEventListener('visibilitychange', seen);
  const ro = new ResizeObserver(() => { if (!raf) draw(); }); put(0); ro.observe(inside); if (calm) t = 99; requestAnimationFrame(draw); document.fonts?.ready.then(() => { if (!raf && !gone) draw(); });
  host.trip = { at(i, s) { cancelAnimationFrame(raf); raf = 0; clearTimeout(wait); on = false; gone = true; if (i !== n) put(i); t = s; draw(); }, time: i => pic.time(TRIPS[i]) }; // for taking pictures of one moment
  return { destroy() { gone = true; cancelAnimationFrame(raf); clearTimeout(wait); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', seen); root.remove(); } };
}
