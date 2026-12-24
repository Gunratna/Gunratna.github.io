// One day of work: one document, then the view moves back until all 15,000 of a day are in sight. Every one is really drawn, none is a picture of many.
// The day's number is from the resume. A minute and an hour are plain averages of it, and the documents themselves are made up.
import { $, $$, el, calm, icon } from './bits.js';

const DAY = 15000, STOPS = [1, Math.round(DAY / 1440), DAY / 24, DAY], EVERY = 86400 / DAY; // about 10 a minute, 625 an hour, one every 5.76 seconds
const SAY = [['One', 'document'], ['A minute', 'documents in a minute'], ['An hour', 'documents in an hour'], ['A day', 'documents in a day']];
const CW = 1, CH = 1.34, SW = .84, SH = 1.14; // one place in the pile, and the sheet that lies in it
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), num = n => Math.round(n).toLocaleString('en-US'), smooth = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, dice = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// ---- the five kinds of page, each drawn once at three sizes: a form, an order, an email, an ID and a bill
const HUE = ['#86bdff', '#ffc56e', '#ff9d86', '#ffa3cf', '#d9e772'], INK = '#23262c', GREY = '#c9c7c0', PAPER = '#f6f4ef';
let hand = null; // real handwriting for the form, once it has arrived
const wrote = (g, i, x, y, tall) => { const L = hand[i], k = tall / 200; let at = x; L.g.forEach(c => { if (!c) { at += 80 * k; return; } g.save(); g.translate(at - c[1] * k, y); g.scale(k, k); g.fillStyle = '#17469b'; g.fill(new Path2D(c[0])); g.restore(); at += Math.min(c[3], c[2] - c[1] + 40) * k; }); };
function sheet(kind, w) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(w); c.height = Math.round(w * SH / SW); const u = w / 100, h = c.height / u, hue = HUE[kind]; g.scale(u, u);
  const box = (x, y, a, b, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect ? g.roundRect(x, y, a, b, r) : g.rect(x, y, a, b); g.fill(); }, line = (x, y, a, f = GREY, b = 4.4) => box(x, y, a, b, b / 2, f);
  const pen = (x, y, a, seed) => { g.strokeStyle = '#1c4fa3'; g.lineWidth = 2.3; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y); for (let i = 1; i <= a / 2.2; i++) g.lineTo(x + i * 2.2, y + Math.sin(i * 1.7 + seed) * (2.4 + 2.6 * dice(seed * 9 + i))); g.stroke(); };
  box(0, 0, 100, h, 7, PAPER);
  if (kind === 0) { const text = w > 300, put = (t, x, y, z, f) => { g.fillStyle = f; g.font = `600 ${z}px Flex, "Segoe UI", sans-serif`; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); }; text ? put('Sample form', 10, 18, 9.500, INK) : line(10, 11, 44, INK, 6);
    [['Name', 0], ['Amount', 1], ['Date', 2], ['Nominee', 3]].forEach(([t, n], i) => { const y = 27 + i * 26.500; text ? put(t, 10, y + 5, 5.600, '#6d7079') : line(10, y, 22 + 6 * (i % 2)); box(10, y + 8, 80, 14.500, 3.5, '#e4eefb'); hand ? wrote(g, n, 15, y + 18.500, 7.800) : pen(15, y + 15, [46, 28, 54, 36][i], i + 1); }); }
  if (kind === 1) { line(26, 11, 48, INK, 6); [28, 37, 46, 55, 64, 78, 87, 96, 105].forEach((y, i) => line(10, y, i === 4 || i === 8 ? 44 : 80)); box(8, 52.500, 84, 9.500, 3, hue); line(12, 55, 74, INK); g.strokeStyle = hue; g.lineWidth = 3.4; g.beginPath(); g.arc(76, h - 17, 9, 0, 7); g.stroke(); }
  if (kind === 2) { g.fillStyle = hue; g.beginPath(); g.arc(19, 20, 9, 0, 7); g.fill(); line(34, 13, 38, INK, 5.4); line(34, 23.500, 26); [43, 52, 61, 70].forEach((y, i) => line(10, y, [80, 74, 80, 40][i])); box(10, 88, 42, 17, 8.500, hue); line(18, 94.300, 26, INK); }
  if (kind === 3) { box(10, 14, 80, 62, 8, hue); box(17, 23, 22, 27, 4, PAPER); g.fillStyle = GREY; g.beginPath(); g.arc(28, 32, 5.4, 0, 7); g.fill(); box(20, 40, 16, 10, 5, GREY); line(46, 26, 34, INK, 5.4); line(46, 37, 24, 'rgba(35,38,44,.45)'); [18, 28, 38, 48].forEach(x => box(x, 60, 7.500, 8, 2, INK)); line(62, 62, 20, INK); [90, 100, 110].forEach((y, i) => line(10, y, [80, 66, 42][i])); }
  if (kind === 4) { box(0, 0, 100, 23, 7, hue); box(0, 12, 100, 11, 0, hue); line(10, 9, 36, INK, 6); [36, 47, 58, 69].forEach((y, i) => { line(10, y, [40, 30, 46, 34][i]); line(74, y, 16); }); line(10, 84, 80, INK, 1.600); line(10, 92, 26, INK, 6); line(66, 92, 24, INK, 6); }
  return c;
}
const TEN = [0, 2, 1, 4, 3, 1, 2, 0, 4, 3], kindOf = i => TEN[i] ?? Math.floor(dice(i) * 5), kept = {};
const tiles = w => kept[w] ??= [0, 1, 2, 3, 4].map(k => sheet(k, w));

export function day(host) {
  const root = el(`<section class="k-day" aria-label="One day of my work"><div class="kd-stage"><canvas aria-hidden="true"></canvas><p class="kd-num"><b>1</b><span>document</span></p></div>
    <div class="kd-under"><div class="kd-stops" role="group" aria-label="How much of the day to show">${SAY.map(([n], i) => `<button type="button" data-stop="${i}" aria-pressed="${!i}">${n}</button>`).join('')}</div><p class="kd-say"></p></div><p class="sr" aria-live="polite"></p></section>`);
  host.append(root); const stage = $('.kd-stage', root), cv = $('canvas', root), g = cv.getContext('2d'), big = $('.kd-num b', root), small = $('.kd-num span', root), say = $('.kd-say', root), live = $('[aria-live]', root);
  let W = 0, H = 0, D = 1, cx = 0, cy = 0, fitW = 0, fitH = 0, XY = null, BOX = null, zoom = null, wide = false, far = null, U = 0, U0 = 0, U1 = 0, t0 = 0, len = 0, raf = 0, stop = 0, touched = false, on = false, timer = 0, tick = 0, C = {}, gone = false; const glow = [];

  const colours = () => { const s = getComputedStyle(document.documentElement), v = (n, d) => s.getPropertyValue(n).trim() || d, light = document.documentElement.dataset.theme === 'light'; C = { page: light ? '#ffffff' : PAPER, edge: light ? 'rgba(24,30,44,.16)' : 'rgba(0,0,0,.35)', dots: light ? ['#a9bfdb', '#d9c08f', '#dbaca0', '#d99dbd', '#bcc46f'] : ['#dce8f6', '#f6ead3', '#f8dfd8', '#f8c9df', '#e8ecb6'], done: light ? '#0b7f50' : '#74dfa8', ink: v('--ink', '#fff') }; };
  // Whole rows at every distance: 1, then 5 by 2 (4 by 3 on a phone, less two), 25 by 25, and 150 by 100 (125 by 120 on a phone). Each document knows when, on the way out, it comes into sight.
  const measure = () => {
    const w = stage.clientWidth, h = stage.clientHeight; if (w < 40 || (w === W && h === H)) return !!XY; const was = wide; W = w; H = h; wide = W > 760; D = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D);
    fitW = wide ? W * .57 : W - 24; fitH = wide ? H - 48 : H - 118; cx = wide ? W - fitW / 2 - 32 : W / 2; cy = wide ? H / 2 : 100 + fitH / 2; far = null;
    BOX = wide ? [[0, 0, .5, .5], [0, .5, 2.5, 1], [0, 0, 12.5, 12.5], [-.5, -.5, 75, 50]] : [[0, 0, .5, .5], [.5, 1, 2, 1.5], [0, 0, 12.5, 12.5], [0, -.5, 62.5, 60]]; // middle across, middle down, half the width, half the height
    zoom = BOX.map(([, , a, b], k) => Math.log(Math.min(fitW / (2 * a * CW), fitH / (2 * b * CH)) * (k ? 1 : .98))); if (XY && was === wide) return true;
    const out = [], take = (x, y, t) => out.push([x, y, t]), inside = ([a, b, c, d], x, y) => Math.abs(x - a) < c && Math.abs(y - b) < d; take(0, 0, 0);
    (wide ? [[0, 1], [-1, 0], [1, 0], [-1, 1], [1, 1], [-2, 0], [2, 0], [-2, 1], [2, 1]] : [[1, 0], [0, 1], [1, 1], [-1, 0], [2, 0], [-1, 1], [2, 1], [-1, 2], [0, 2]]).forEach(([x, y], n) => take(x, y, (n + 1) / 10));
    for (const k of [2, 3]) { const [a, b, c, d] = BOX[k], [, , c0, d0] = BOX[k - 1]; for (let y = Math.ceil(b - d); y < b + d; y++) for (let x = Math.ceil(a - c); x < a + c; x++) if (k === 3 ? !inside(BOX[2], x, y) : !out.some(o => o[0] === x && o[1] === y)) take(x, y, k - 1 + clamp(Math.max(Math.log(Math.abs(x - a) / c0) / Math.log(c / c0), Math.log(Math.abs(y - b) / d0) / Math.log(d / d0)), .001, .998)); }
    out.sort((p, q) => p[2] - q[2]); XY = new Float32Array(out.length * 3); out.forEach((o, n) => XY.set(o, n * 3)); return true;
  };
  const SOFT = .07, seen = u => { const k = Math.min(2, Math.floor(u)), e = u - k; return { k, s: Math.exp(zoom[k] + (zoom[k + 1] - zoom[k]) * e), x: BOX[k][0] + (BOX[k + 1][0] - BOX[k][0]) * e, y: (BOX[k][1] + (BOX[k + 1][1] - BOX[k][1]) * e) * CH, now: k + e * (1 + SOFT), n: Math.exp(Math.log(STOPS[k]) + Math.log(STOPS[k + 1] / STOPS[k]) * e) }; };

  function pile(q, v) {
    const { s, now, k: full } = v, w = SW * s, h = SH * s, ox = cx - v.x * s, oy = cy - v.y * s, N = XY.length / 3;
    if (w * D < 14) { // too small to read: a plain sheet each, in the light shade of its kind
      const p = C.dots.map(() => new Path2D()); for (let i = 0; i < N; i++) { const t = XY[i * 3 + 2]; if (t >= now) break; const k = t <= full ? 1 : clamp((now - t) / SOFT), x = ox + XY[i * 3] * s, y = oy + XY[i * 3 + 1] * CH * s; if (x < -w || x > W + w || y < -h || y > H + h) continue; p[kindOf(i)].rect(x - w * k / 2, y - h * k / 2, w * k, h * k); } p.forEach((x, i) => { q.fillStyle = C.dots[i]; q.fill(x); }); return;
    }
    const T = tiles(w * D > 260 ? 720 : w * D > 90 ? 260 : 80); q.imageSmoothingQuality = 'high';
    for (let i = 0; i < N; i++) { const t = XY[i * 3 + 2]; if (t >= now && i) break; const k = t <= full ? 1 : clamp((now - t) / SOFT), x = ox + XY[i * 3] * s, y = oy + XY[i * 3 + 1] * CH * s; if (x < -w || x > W + w || y < -h || y > H + h) continue; const a = w * (.6 + k * .4), b = h * (.6 + k * .4); q.globalAlpha = k; if (w > 22) { q.fillStyle = C.edge; q.beginPath(); q.roundRect ? q.roundRect(x - a / 2, y - b / 2 + w * .025, a, b, w * .07) : q.rect(x - a / 2, y - b / 2, a, b); q.fill(); } q.drawImage(T[kindOf(i)], x - a / 2, y - b / 2, a, b); } q.globalAlpha = 1;
  }
  const draw = () => {
    if (!measure()) return; const v = seen(U), n = v.n, rest = !raf && U === 3; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    if (rest || glow.length) { if (!far) { far = document.createElement('canvas'); far.width = cv.width; far.height = cv.height; const q = far.getContext('2d'); q.setTransform(D, 0, 0, D, 0, 0); pile(q, seen(3)); } g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(far, 0, 0); g.setTransform(D, 0, 0, D, 0, 0); } else pile(g, v);
    const now = performance.now(), { s, x: mx, y: my } = v; for (let i = glow.length - 1; i >= 0; i--) { const e = glow[i], t = (now - e.at) / 2600; if (t >= 1 || !rest) { glow.splice(i, 1); continue; } const up = t < .16 ? t / .16 : 1 - (t - .16) / .84, k = 1 + up * (W > 760 ? 3.4 : 4.6), x = cx + (XY[e.i * 3] - mx) * s, y = cy + (XY[e.i * 3 + 1] * CH - my) * s; g.fillStyle = C.done; g.globalAlpha = clamp(.25 + up); g.beginPath(); const w = SW * s * k, h = SH * s * k; g.roundRect ? g.roundRect(x - w / 2, y - h / 2, w, h, w * .12) : g.rect(x - w / 2, y - h / 2, w, h); g.fill(); g.globalAlpha = 1; } // one more page read, at the real average pace
    big.textContent = num(n);
  };
  const words = () => { small.textContent = SAY[stop][1]; $$('[data-stop]', root).forEach((b, i) => b.setAttribute('aria-pressed', i === stop)); };
  const since = () => { const n = Math.floor(performance.now() / 1000 / EVERY); return n < 2 ? '' : ` About <b>${num(n)}</b> since you opened this site.`; };
  const speak = () => { say.innerHTML = ['One document, like the forms, orders and bills my systems read.', 'Spread evenly over a day, that is one about every six seconds.', 'One person would have less than six seconds for each.', `More than 15,000 a day, for 23 fund houses.${since()}`][stop]; };
  const step = now => { raf = 0; const t = clamp((now - t0) / len); U = U0 + (U1 - U0) * smooth(t); if (t < 1 && !gone) raf = requestAnimationFrame(step); else { U = U1; settle(); } draw(); };
  const settle = () => { speak(); live.textContent = `${num(STOPS[stop])} ${SAY[stop][1]}`; clearInterval(tick); if (stop === 3 && !calm) tick = setInterval(() => { if (!on || document.hidden || raf) return; glow.push({ i: Math.floor(Math.random() * DAY), at: performance.now() }); speak(); pulse(); }, EVERY * 1000); clearTimeout(timer); if (!touched && on && stop < 3 && !calm) timer = setTimeout(() => go(stop + 1), stop ? 1900 : 1300); };
  const pulse = () => { if (raf || gone) return; draw(); if (glow.length) requestAnimationFrame(pulse); };
  const go = i => { stop = i; words(); clearTimeout(timer); U0 = U; U1 = i; glow.length = 0; if (calm || document.hidden) { U = U1; settle(); draw(); return; } t0 = performance.now(); len = 900 + 900 * Math.abs(U1 - U0); if (!raf) raf = requestAnimationFrame(step); };

  root.addEventListener('click', e => { const b = e.target.closest('[data-stop]'); if (!b) return; touched = true; go(+b.dataset.stop); });
  const io = new IntersectionObserver(E => { on = E[E.length - 1].isIntersecting; if (on && !raf) { if (!touched && stop < 3) settle(); } else if (!on) clearTimeout(timer); }, { threshold: .45 }); io.observe(stage);
  const ro = new ResizeObserver(() => { if (measure() && !raf) draw(); }); ro.observe(stage); const repaint = () => { colours(); far = null; draw(); }; document.addEventListener('themechange', repaint);
  hand || import('./learn/fine-tuning-data.js').then(m => { hand = m.LINES; Object.values(kept).forEach(T => { T[0] = null; }); for (const w in kept) kept[w][0] = sheet(0, +w); if (!gone && !raf) draw(); }).catch(() => {});
  colours(); if (calm) { stop = 3; U = U0 = U1 = 3; } words(); speak(); requestAnimationFrame(draw);
  return { destroy() { gone = true; cancelAnimationFrame(raf); clearTimeout(timer); clearInterval(tick); io.disconnect(); ro.disconnect(); document.removeEventListener('themechange', repaint); root.remove(); } };
}
