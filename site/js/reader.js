// Learn, attention: hide a word, and a small Transformer finds it again by looking at the others.
// The Transformer runs in the visitor's browser (model.js), so every line, cell and percentage is a real number it has just worked out.
import { $, $$, esc, calm } from './bits.js';

const HUES = ['green', 'amber', 'blue', 'pink'];
// Four sentences, each with three sets of words. The hidden place stays the same, so the answer changes only because the words around it do.
const SAY = [[10, 'the investor filled the form by hand and the ai read it', 'the investor signed the cheque by hand and the ai checked it', 'the investor sent the letter by post and the ai sorted it'],
  [6, 'the order says ravi may not trade shares this year', 'the order says ravi may not open accounts this year', 'the order says ravi may not sell bonds this year'],
  [8, 'one agent writes the code and another agent checks it', 'one agent plans the work and another agent does it', 'one agent draws the page and another agent builds it'],
  [9, 'this email looks like junk but it asks a real question', 'this email looks like junk and it sells a fake prize', 'this email looks like work and it needs a quick answer']].flatMap(([hide, ...L], set) => L.map(s => ({ set, hide, w: s.split(' ') })));
const SHOW = [0, 1, 3, 6], SMALL = new Set('the a it and by this but'.split(' ')); // what it plays by itself, once
const T = { in1: .7, in2: 1.3, up: 1.7, end: 2.2 }, clamp = v => Math.max(0, Math.min(1, v)), ease = v => 1 - (1 - v) ** 3;
const name = (w, i) => { const s = { ai: 'AI', ravi: 'Ravi', kiran: 'Kiran', meera: 'Meera', asha: 'Asha' }[w] || w; return i === 0 ? s[0].toUpperCase() + s.slice(1) : s; };
const list = L => L.map(w => `“<b>${esc(w)}</b>”`).join(', ').replace(/, ([^,]*)$/, ' and $1');

export function reader(host) {
  host.innerHTML = `<div class="r-stage"><canvas aria-hidden="true"></canvas><p class="r-tag" data-l="1" aria-hidden="true">Layer 1</p><p class="r-tag" data-l="2" aria-hidden="true">Layer 2</p>
      <div class="r-out" aria-live="polite"><b></b><span></span></div><div class="r-words" role="group" aria-label="The sentence. Press a word to hide it."></div></div>
    <p class="r-say"></p>
    <div class="r-ctl"><div class="r-heads" role="group" aria-label="Attention heads"><span>Heads</span>${HUES.map((h, i) => `<button type="button" data-h="${i}" data-hue="${h}" aria-pressed="false" aria-label="Show only head ${i + 1}"><i></i></button>`).join('')}</div><button type="button" class="btn soft small r-next"><span>Change words</span></button></div>`;
  const stage = $('.r-stage', host), cv = $('canvas', host), g = cv.getContext('2d'), box = $('.r-words', host), out = $('.r-out', host), say = $('.r-say', host);
  let s = 0, hid = SAY[0].hide, find = null, solo = -1, look = -1, W = 0, H = 0, D = 1, P = null, t0 = 0, t = 0, raf = 0, seen = false, last = 0, px = 0, tx = 0, still = null, turn = 0, wait = 0, touched = false, fresh = 0, col = {}, answered = false, tell = () => {};
  const S = () => SAY[s], R = () => { const k = S().r ??= {}; if (k[hid]) return k[hid]; const r = find(S().w, hid); return k[hid] = { top: r.top, a: r.look.map(l => l.map(h => h.map(v => v * 100))), v: r.inside }; };

  // ---- colours come from the page, so both themes work
  const paintbox = () => { const c = getComputedStyle(document.documentElement), v = n => c.getPropertyValue(n).trim(); col = { dark: document.documentElement.dataset.theme !== 'light', ink: v('--ink') || '#fff', heads: HUES.map(h => v('--' + h)), bg: v('--card') }; still = null; };
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a.toFixed(3)})`; };

  // ---- where things are: the words at the bottom, two layers above them, the answer on top
  const measure = () => {
    const o = stage.getBoundingClientRect(); if (o.width < 40) return; W = o.width; H = o.height; D = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D);
    const C = $$('.r-w', box).map(b => { if (b.offsetParent === box && b.offsetWidth) return { x: box.offsetLeft + b.offsetLeft + b.offsetWidth / 2, y: box.offsetTop + b.offsetTop, w: b.offsetWidth }; const r = b.getBoundingClientRect(); return { x: r.left - o.left + r.width / 2, y: r.top - o.top, w: r.width }; }), n = C.length, row = C.every(c => Math.abs(c.y - C[0].y) < 14), top = Math.min(...C.map(c => c.y)), a = out.getBoundingClientRect(), base = a.bottom - o.top + 26, room = top - base, wide = W > 700;
    const y2 = base + room * (wide ? .33 : .36), y1 = base + room * (wide ? .71 : .75), m = wide ? 70 : 30; P = { C, n, row, wide, y1, y2, top, X: C.map((c, i) => row ? c.x : m + (W - 2 * m) * i / (n - 1)), out: { x: W / 2, y: a.bottom - o.top + 2 }, cell: wide ? 6.4 : 4.6, bar: wide ? 13 : 9.5 };
    [y1, y2].forEach((y, i) => { $(`.r-tag[data-l="${i + 1}"]`, host).style.top = `${(y + (wide ? 25 : 20)).toFixed(0)}px`; }); still = null;
  };

  // ---- the light: one ribbon for each word a head looks at
  const ribbons = () => { const L = [], { C, X, n, y1, y2, cell } = P, r = R(), h1 = cell * 8 + 8; for (let l = 0; l < 2; l++) r.a[l].forEach((row, h) => row.forEach((w, j) => { if (w < 4 || j >= n) return; const x1 = X[hid] + (h - 1.5) * (P.wide ? 7 : 4.6); L.push({ l, h, j, w: w / 100, a: { x: (l ? X[j] : C[j].x) + (h - 1.5) * (P.wide ? 6 : 3.4), y: l ? y1 - h1 : C[j].y - 3 }, b: { x: x1, y: l ? y2 : y1 } }); })); return L.sort((a, b) => a.w - b.w); };
  const move = (p, l) => l === 0 ? 0 : px * (l === 1 ? 7 : 15) * p; // the higher a layer, the more it leans with the pointer
  const at = (r, q) => { const a = r.a, b = r.b, ax = a.x + move(1, r.l), bx = b.x + move(1, r.l + 1), k = Math.abs(a.y - b.y) * .56, u = 1 - q; return { x: u * u * u * ax + 3 * u * u * q * ax + 3 * u * q * q * bx + q * q * q * bx, y: u * u * u * a.y + 3 * u * u * q * (a.y - k) + 3 * u * q * q * (b.y + k) + q * q * q * b.y + (r.h - 1.5) * (P.wide ? 8 : 4.6) * Math.sin(Math.PI * q) }; };
  const trace = (r, to) => { g.beginPath(); for (let i = 0; i <= 26; i++) { const p = at(r, to * i / 26); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } };
  const shown = r => (solo < 0 || r.h === solo) && (look < 0 || r.j === look) ? 1 : .07;

  const plate = (y, l, on) => {
    const w = W * (P.wide ? .95 : .97), d = P.wide ? 23 : 17, dx = move(1, l), x0 = (W - w) / 2 + dx, x1 = x0 + w, i = w * .055, hue = col.heads[0];
    const f = g.createLinearGradient(0, y - d, 0, y + d); f.addColorStop(0, rgba(col.ink, col.dark ? .025 : .03)); f.addColorStop(1, rgba(col.ink, col.dark ? .105 : .09)); g.beginPath(); g.moveTo(x0, y + d); g.lineTo(x0 + i, y - d); g.lineTo(x1 - i, y - d); g.lineTo(x1, y + d); g.closePath(); g.fillStyle = f; g.fill(); g.lineJoin = 'round'; g.lineWidth = 1; g.strokeStyle = rgba(col.ink, col.dark ? .12 : .13); g.stroke();
    g.beginPath(); g.moveTo(x0, y + d); g.lineTo(x1, y + d); g.lineWidth = 2; g.strokeStyle = rgba(col.ink, col.dark ? .3 : .22); g.stroke();
    if (on > 0) { const c = g.createRadialGradient(P.X[hid] + dx, y, 0, P.X[hid] + dx, y, P.wide ? 170 : 100); c.addColorStop(0, rgba(hue, .5 * on * (col.dark ? 1 : .6))); c.addColorStop(1, rgba(hue, 0)); g.save(); g.beginPath(); g.moveTo(x0, y + d); g.lineTo(x0 + i, y - d); g.lineTo(x1 - i, y - d); g.lineTo(x1, y + d); g.clip(); g.fillStyle = c; g.fillRect(x0, y - d, w, 2 * d); g.restore(); }
  };
  // the numbers inside each word, as a small bar of eight cells. Bright means a high number.
  const bar = (j, y, l, on) => {
    const v = R().v[l - 1][j], c = P.cell, w = P.bar, x = P.X[j] + move(1, l) - w / 2, me = j === hid, y0 = y - c * 8 - 4;
    g.beginPath(); g.roundRect(x - 2.5, y0 - 2.5, w + 5, c * 8 + 5, 4); g.fillStyle = me ? rgba(col.bg, 1) : rgba(col.bg, .75); g.fill(); if (me) { g.lineWidth = 1.6; g.strokeStyle = rgba(col.heads[0], .3 + .7 * on); g.stroke(); }
    for (let i = 0; i < 8; i++) { const k = v[i]; g.fillStyle = me ? rgba(col.heads[0], on * (.14 + .86 * k) + (1 - on) * .12) : rgba(col.ink, .07 + .3 * k * k); g.beginPath(); g.roundRect(x, y0 + i * c, w, c - 1.3, 1.4); g.fill(); }
  };
  const glow = (r, to, k) => { const c = col.heads[r.h], w = r.w * (P.wide ? 7.5 : 4.4) + .9; trace(r, to); g.lineCap = 'round'; if (col.dark) { g.lineWidth = w * 3.8; g.strokeStyle = rgba(c, .045 * k); g.stroke(); g.lineWidth = w * 1.9; g.strokeStyle = rgba(c, .1 * k); g.stroke(); } g.globalCompositeOperation = 'source-over'; g.lineWidth = w; g.strokeStyle = rgba(c, (.38 + .6 * r.w) * k); g.stroke(); g.lineWidth = w * .34; g.strokeStyle = rgba('#ffffff', .42 * r.w * k); g.stroke(); if (col.dark) g.globalCompositeOperation = 'lighter'; };

  const scene = (time) => {
    const L = P.lines ??= ribbons(), p1 = ease(clamp(time / T.in1)), p2 = ease(clamp((time - T.in1) / (T.in2 - T.in1))), on1 = clamp((time - T.in1 * .72) / .25), on2 = clamp((time - T.in2 * .86) / .25), up = ease(clamp((time - T.in2) / (T.up - T.in2)));
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    for (let j = 0; j < P.n; j++) { if (j === hid) continue; g.beginPath(); const a = P.C[j], x = P.X[j] + move(1, 1); g.moveTo(a.x, a.y - 3); g.bezierCurveTo(a.x, a.y - 40, x, P.y1 + 46, x, P.y1); g.lineTo(P.X[j] + move(1, 2), P.y2); g.lineWidth = 1; g.strokeStyle = rgba(col.ink, .08); g.stroke(); }
    const layer = l => { const y = l === 1 ? P.y1 : P.y2, on = l === 1 ? on1 : on2; g.globalCompositeOperation = 'source-over'; plate(y, l, on); g.globalCompositeOperation = col.dark ? 'lighter' : 'source-over'; L.filter(r => r.l === l - 1).forEach(r => { const q = l === 1 ? p1 : p2; if (q > 0) glow(r, q, shown(r)); }); g.globalCompositeOperation = 'source-over'; for (let j = 0; j < P.n; j++) bar(j, y, l, on); };
    layer(1); layer(2);
    if (up > 0) { const x = P.X[hid] + move(1, 2), y = P.y2 - P.cell * 8 - 8, o = P.out, ex = x + (o.x - x) * up, r = { l: 2, h: 0, j: hid, w: .55, a: { x: P.X[hid], y }, b: { x: o.x, y: o.y } }; const keep = move; g.globalCompositeOperation = col.dark ? 'lighter' : 'source-over'; const m = (q) => { const u = 1 - q, k = (y - o.y) * .56; return { x: (u * u * u + 3 * u * u * q) * x + (3 * u * q * q + q * q * q) * o.x, y: u * u * u * y + 3 * u * u * q * (y - k) + 3 * u * q * q * (o.y + k) + q * q * q * o.y }; }; [[22, .07], [11, .16], [4.6, .85]].forEach(([w, a], i) => { if (!col.dark && i < 2) return; g.beginPath(); for (let i = 0; i <= 20; i++) { const p = m(up * i / 20); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.lineWidth = w; g.lineCap = 'round'; g.strokeStyle = rgba(col.heads[0], a); g.stroke(); }); P.beam = m; g.globalCompositeOperation = 'source-over'; }
  };
  // small beats of light keep travelling up the ribbons
  const beats = time => { g.globalCompositeOperation = col.dark ? 'lighter' : 'source-over'; P.lines.forEach((r, i) => { if (r.w < .12 || shown(r) < 1) return; const q = ((time * .42 + i * .37) % 1.6); if (q > 1) return; const f = Math.sin(q * Math.PI), p = at(r, q), c = col.dark ? '#ffffff' : col.heads[r.h], z = 1.3 + r.w * 2.6; const h = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, z * 3.4); h.addColorStop(0, rgba(c, .85 * f)); h.addColorStop(.3, rgba(col.heads[r.h], .5 * f)); h.addColorStop(1, rgba(col.heads[r.h], 0)); g.fillStyle = h; g.fillRect(p.x - z * 3.4, p.y - z * 3.4, z * 6.8, z * 6.8); }); g.globalCompositeOperation = 'source-over'; };

  const frame = now => {
    raf = 0; if (!find) return; if (!P || fresh > 0) { fresh--; measure(); } if (!P) return; const dt = Math.min(50, now - last || 16) / 1000; last = now; t += dt; const d = tx - px; px = Math.abs(d) < .004 ? tx : px + d * (1 - Math.exp(-dt * 7));
    if (t < T.end || px !== tx || !still) { scene(t); if (t >= T.end && px === tx && typeof OffscreenCanvas !== 'undefined') { still = new OffscreenCanvas(cv.width, cv.height); still.getContext('2d').drawImage(cv, 0, 0); } } else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(still, 0, 0); g.setTransform(D, 0, 0, D, 0, 0); }
    if (t > T.up - .15 && !answered) answer(); if (t > T.end * .8 && !calm) beats(t); if (seen && !calm && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const go = () => { if (!find) return; if (calm) { t = 9; const put = () => { measure(); if (P) { scene(9); answer(); } }; put(); setTimeout(put, 160); return; } if (!raf && seen && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };

  // ---- the words
  const weights = () => S().w.map((_, j) => { let a = 0, n = 0; R().a.forEach(l => l.forEach((h, k) => { if (solo < 0 || k === solo) { a += h[j] || 0; n += 100; } })); return a / n; });
  const mark = () => { const w = weights(), most = Math.max(...w); $$('.r-w', box).forEach((b, j) => { b.setAttribute('aria-pressed', j === hid); b.style.setProperty('--k', j === hid ? 0 : (w[j] / most * (w[j] > .05)).toFixed(2)); }); $$('[data-h]', host).forEach(b => b.setAttribute('aria-pressed', +b.dataset.h === solo)); const best = w.map((v, j) => [v, S().w[j], j]).filter(x => x[2] !== hid && x[0] > .06).sort((a, b) => b[0] - a[0] + ((SMALL.has(a[1]) && .02) - (SMALL.has(b[1]) && .02))).slice(0, 2).map(x => name(x[1], x[2])); tell = () => { say.innerHTML = `${solo < 0 ? `To find “<b>${esc(name(S().w[hid], hid))}</b>”, it` : `Head ${solo + 1}`} looked ${best.length > 1 || solo < 0 ? 'most ' : ''}at ${best.length ? list(best) : 'the gap itself'}.`; say.classList.add('on'); }; if (answered) tell(); };
  const answer = () => { answered = true; tell(); const [a, ...rest] = R().top, others = rest.filter(x => x[1] >= .01); $('b', out).textContent = name(a[0], hid); $('span', out).textContent = `${Math.round(a[1] * 100)}% sure${others.length ? `, then ${others.map(x => `${name(x[0], hid)} ${Math.round(x[1] * 100)}%`).join(', ')}` : ''}`; out.classList.add('on'); };
  const start = () => { answered = false; say.classList.remove('on'); out.classList.remove('on'); t = 0; if (P) P.lines = null; still = null; mark(); go(); };
  const draw = k => { const was = SAY[s]; s = k % SAY.length; const same = box.children.length && was.set === S().set; box.innerHTML = S().w.map((w, i) => `<button type="button" class="r-w${same && i !== S().hide && w !== was.w[i] ? ' r-new' : ''}" data-w="${i}"><span>${esc(name(w, i))}</span></button>`).join(''); P = null; look = -1; fresh = 8; };
  const hide = i => { hid = i; start(); };
  const auto = () => { clearTimeout(wait); if (touched || calm || turn >= SHOW.length - 1) return; wait = setTimeout(() => { if (!seen || document.hidden || touched) return auto(); turn++; draw(SHOW[turn]); hide(S().hide); auto(); }, 6200); };
  host.addEventListener('click', e => { const w = e.target.closest('[data-w]'), h = e.target.closest('[data-h]'), n = e.target.closest('.r-next'); if (!find || (!w && !h && !n)) return; touched = true; clearTimeout(wait); if (w) hide(+w.dataset.w); if (h) { solo = solo === +h.dataset.h ? -1 : +h.dataset.h; mark(); still = null; if (calm) go(); } if (n) { draw(s + 1); hide(S().hide); } });
  if (matchMedia('(hover:hover)').matches && !calm) { stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); tx = ((e.clientX - r.left) / r.width - .5) * -2; const w = e.target.closest('[data-w]'), k = w && +w.dataset.w !== hid ? +w.dataset.w : -1; if (k !== look) { look = k; still = null; } }); stage.addEventListener('pointerleave', () => { tx = 0; if (look >= 0) { look = -1; still = null; } }); }
  const ro = new ResizeObserver(() => { P = null; still = null; if (find && (calm || !raf)) { measure(); if (P) scene(calm ? 9 : t); } }); ro.observe(stage);
  const begin = () => { if (!find || !seen) return; if (!t0) { t0 = 1; start(); auto(); } else go(); };
  let gone = false; new Promise(r => (window.requestIdleCallback || (f => setTimeout(f, 300)))(() => r(), { timeout: 1200 })).then(() => import('./model.js')).then(m => { if (gone) return; find = m.find; mark(); begin(); }).catch(() => { host.innerHTML = '<p class="c-sorry">This part did not load. Check your connection, then open it again.</p>'; }); // without the model there is nothing true to show
  const io = new IntersectionObserver(L => { const on = L[L.length - 1].isIntersecting; if (on && !seen) { seen = true; begin(); } else if (!on) { seen = false; cancelAnimationFrame(raf); raf = 0; } }, { threshold: .35 }); io.observe(stage);
  const wake = () => go(); document.addEventListener('visibilitychange', wake); const re = () => { paintbox(); if (find && (calm || !raf)) { if (P) scene(calm ? 9 : t); } }; document.addEventListener('themechange', re); document.fonts?.ready.then(() => { P = null; still = null; });
  paintbox(); draw(0);
  return { destroy() { gone = true; clearTimeout(wait); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', wake); document.removeEventListener('themechange', re); } };
}
