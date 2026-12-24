// Learn, fine-tuning: a small network that knew only printed letters is taught handwriting. The ball rolls up its real learning curve,
// and every letter under the handwriting is what the network really read at that point. Trained once, results stored in tuning-data.js.
import { $, $$, calm } from '../bits.js';
import { AT, RIGHT, MIX, LINES } from './fine-tuning-data.js';

const LAST = AT.length - 1, INK = '#12161f', clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, num = n => n.toLocaleString('en-US');
const glide = t => t * t * (3 - 2 * t), hex = h => { const n = parseInt(h.trim().slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), css = (c, a = 1) => `rgba(${c.map(v => Math.round(v)).join(',')},${a})`;
const said = c => c === ',' ? 'a comma' : `“<b>${c}</b>”`, plain = c => c === ',' ? 'a comma' : c;

// ---- the hill: the real scores with their small bumps smoothed, so a ball can roll on it. Level at both ends.
const V = RIGHT.map(r => (r - RIGHT[0]) / (RIGHT[LAST] - RIGHT[0])), raw = t => { const p = clamp(t) * LAST, i = Math.min(LAST - 1, Math.floor(p)); return lerp(V[i], V[i + 1], p - i); };
const HILL = Array.from({ length: 161 }, (_, i) => { let a = 0, n = 0; for (let k = -12; k <= 12; k++) { const w = Math.exp(-((k / 5.2) ** 2)); a += w * raw(i / 100 - .3 + k * .0125); n += w; } return a / n; });
const high = t => { const p = clamp((t + .3) * 100, 0, 159.999), i = Math.floor(p); return lerp(HILL[i], HILL[i + 1], p - i); };

// how much room a letter needs: the pen's own spacing, or less when the letter itself is narrow
const room = g => Math.min(g[3], g[2] - g[1] + 46);

export function play(host) {
  const pics = LINES.map(L => { let x = 0; const s = L.g.map(g => { if (!g) { x += 90; return ''; } const r = room(g), o = `<path transform="translate(${Math.round(x + r / 2 - (g[1] + g[2]) / 2)})" d="${g[0]}"/>`; x += r; return o; }).join(''); return `<svg viewBox="-12 -250 ${x + 24} 330" aria-hidden="true">${s}</svg>`; });
  host.innerHTML = `<div class="l-stage f-hand-stage"><canvas aria-hidden="true"></canvas><span hidden data-hue="coral"></span>
      <div class="f-hand-cols" role="group"></div><p class="f-hand-tag f-hand-foot"><span>Has only seen</span><span>printed letters</span></p><p class="f-hand-tag f-hand-top"><span>Has seen ${num(AT[LAST])}</span><span>handwritten ones</span></p>
      <div class="f-hand-hill"></div><label class="sr" for="f-hand-range">Handwritten letters it has learned from</label><input class="sr f-hand-range" id="f-hand-range" type="range" min="0" max="${LAST}" step="1" value="0"><div class="f-hand-ball"></div><p class="sr" aria-live="polite"></p></div>
    <p class="l-say f-hand-say"></p><div class="l-ctl"><div class="f-hand-pick" role="group" aria-label="Choose the handwriting">${LINES.map((L, i) => `<button type="button" data-line="${i}" aria-label="${L.t}" aria-pressed="${!i}" style="flex-grow:${L.t.length + 3}">${pics[i]}</button>`).join('')}</div></div>`;
  const stage = $('.f-hand-stage', host), cv = $('canvas', host), g = cv.getContext('2d'), cols = $('.f-hand-cols', host), hill = $('.f-hand-hill', host), grab = $('.f-hand-ball', host), range = $('.f-hand-range', host), say = $('.l-say', host), live = $('[aria-live]', host);
  let W = 0, H = 0, D = 1, P = null, C = {}, line = 0, stop = 0, pos = 0, vel = 0, goal = 0, auto = -1, held = false, touched = false, begun = false, seen = false, raf = 0, last = 0, ink = 0, lean = 0, leanTo = 0, spin = 0, fresh = 0, keys = [], picked = -1, byHand = false, base = null;
  const L = () => LINES[line], letters = () => [...L().t].filter(c => c !== ' ');

  // ---- colours come from the page, so both themes work
  const paintbox = () => { const c = getComputedStyle(document.documentElement), v = (n, d) => hex(c.getPropertyValue(n).trim() || d), own = (n, d) => { const x = n && getComputedStyle(n).getPropertyValue('--g').trim(); return hex(/^#\w{6}$/.test(x) ? x : d); };
    C = { dark: document.documentElement.dataset.theme !== 'light', bg: v('--bg', '#17181b'), card: v('--card', '#23252a'), card2: v('--card-2', '#2c2f35'), ink: v('--ink', '#f5f4f1'), blue: own(stage, '#86bdff'), coral: own($('[data-hue=coral]', stage), '#ff9d86'), deep: hex('#1460c4'), font: c.getPropertyValue('--display').trim() || 'sans-serif' }; };

  // ---- where things are
  const measure = () => {
    W = stage.clientWidth; H = stage.clientHeight; if (W < 40) return; D = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D);
    const wide = W > 560, big = wide && H > 480, pad = wide ? 40 : 12, inner = wide ? 26 : 11, py = big ? 30 : wide ? 22 : 14, ph = big ? 138 : wide ? 112 : 86, cap = big ? 74 : wide ? 60 : 46;
    const G = L().g, real = G.filter(Boolean), mean = real.reduce((a, x) => a + room(x), 0) / real.length, w = G.map(x => x ? Math.max(mean * .74, lerp(room(x), mean, .36)) : mean * .46), sum = w.reduce((a, b) => a + b), s = Math.min((Math.min(W - 2 * pad, 980) - 2 * inner) / sum, cap / 200 * 1.12), pw = Math.max(sum * s + 2 * inner, Math.min(W - 2 * pad, wide ? 460 : 236));
    let x = (W - sum * s) / 2; const cell = []; G.forEach((q, i) => { if (q) cell.push({ x, w: w[i] * s, cx: x + w[i] * s / 2, q }); x += w[i] * s; });
    const ky = py + ph + (wide ? 19 : 13), kh = big ? 56 : wide ? 48 : 40, kd = wide ? 9 : 6, r = big ? 27 : wide ? 23 : 18, d = wide ? 58 : 36, yt = ky + kh + kd + r * 2 + (wide ? 32 : 23), yb = H - (wide ? 76 : 55), xa = wide ? W * .16 : 36, xb = W - (wide ? W * .17 : 42), n = wide ? 150 : 96, X = [], Y = [];
    for (let i = 0; i <= n; i++) { const px = -44 + (W + 88) * i / n, t = (px - xa) / (xb - xa); X.push(px); Y.push(yb - (yb - yt) * high(t) ); }
    P = { wide, big, py, ph, pw, px: (W - pw) / 2, s: Math.min(s, cap / 200), line: py + ph * .665, cell, ky, kh, kd, r, d, xa, xb, yt, yb, X, Y, n };
    cols.innerHTML = cell.map((c, i) => `<button type="button" data-k="${i}" style="left:${c.x.toFixed(1)}px;width:${c.w.toFixed(1)}px;top:${py}px;height:${(ky + kh + kd + 6 - py).toFixed(0)}px"></button>`).join(''); hill.style.top = `${ky + kh + kd + 8}px`; grab.style.width = grab.style.height = `${Math.max(60, r * 2 + 20)}px`; label();
  };
  const yAt = x => { const p = clamp((x + 44) / (W + 88) * P.n, 0, P.n - .001), i = Math.floor(p); return lerp(P.Y[i], P.Y[i + 1], p - i); };
  const ballAt = t => { const x = lerp(P.xa, P.xb, t), e = 3, dy = (yAt(x + e) - yAt(x - e)) / (2 * e), m = Math.hypot(1, dy), y = yAt(x) - P.d * .48; return { x: x + dy / m * P.r + lean * 3, y: y - P.r / m, gx: x + lean * 3, gy: y, a: Math.atan(dy) }; };

  // ---- the lit board and the handwriting on it
  const ground = g => {
    const { px, py, pw, ph, wide } = P, r = wide ? 26 : 18, th = wide ? 10 : 7, B = C.blue, W8 = [255, 255, 255];
    if (C.dark) { const h = g.createRadialGradient(W / 2, py + ph * .7, 0, W / 2, py + ph * .7, pw * .72); h.addColorStop(0, css(B, .34)); h.addColorStop(1, css(B, 0)); g.save(); g.translate(0, (py + ph * .7) * .42); g.scale(1, .58); g.fillStyle = h; g.fillRect(0, -H, W, H * 3); g.restore(); }
    g.save(); g.shadowColor = C.dark ? 'rgba(0,0,0,.55)' : 'rgba(40,70,120,.34)'; g.shadowBlur = 26 * D; g.shadowOffsetY = 14 * D; g.fillStyle = css(mix(B, C.deep, C.dark ? .62 : .42)); g.beginPath(); g.roundRect(px, py + th, pw, ph, r); g.fill(); g.restore();
    const f = g.createRadialGradient(W / 2, py + ph * .34, 0, W / 2, py + ph * .34, pw * .62); f.addColorStop(0, css(mix(B, W8, .72))); f.addColorStop(.5, css(mix(B, W8, .42))); f.addColorStop(1, css(mix(B, C.deep, .1))); g.fillStyle = f; g.beginPath(); g.roundRect(px, py, pw, ph, r); g.fill();
    const e = g.createLinearGradient(0, py, 0, py + ph); e.addColorStop(0, 'rgba(255,255,255,.95)'); e.addColorStop(.3, 'rgba(255,255,255,.25)'); e.addColorStop(1, 'rgba(255,255,255,.12)'); g.lineWidth = 1.5; g.strokeStyle = e; g.beginPath(); g.roundRect(px + .75, py + .75, pw - 1.5, ph - 1.5, r - .75); g.stroke();
  };
  const write = g => { const { cell, s } = P; cell.forEach((c, i) => { const q = c.q, k = clamp(ink * (cell.length + 2.2) - i); if (k <= 0) return; c.path ??= new Path2D(q[0]); g.save(); g.translate(c.cx - (q[1] + q[2]) / 2 * s, P.line); g.scale(s, s); if (k < 1) { const e = q[1] - 20 + (q[2] - q[1] + 130) * k; g.beginPath(); g.moveTo(q[1] - 60, -420); g.lineTo(e + 60, -420); g.lineTo(e - 60, 200); g.lineTo(q[1] - 60, 200); g.closePath(); g.clip(); }
    g.translate(0, 7); g.fillStyle = 'rgba(255,255,255,.5)'; g.fill(c.path); g.translate(0, -7); g.fillStyle = INK; g.fill(c.path); g.restore(); }); };
  const sheet = (P0, inked) => { const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const q = o.getContext('2d'); q.setTransform(D, 0, 0, D, 0, 0); ground(q); if (inked) write(q); return { o, P: P0, inked }; };
  const board = () => { const done = ink >= 1; if (!base || base.P !== P || base.inked !== done) base = sheet(P, done); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base.o, 0, 0); g.setTransform(D, 0, 0, D, 0, 0); if (!done) write(g); };

  // ---- the keys: what it reads there. The surer it is, the brighter the key.
  const key = (k, c) => {
    const { ky, kh, kd, wide } = P, gap = wide ? 7 : 3.4, x = c.x + gap / 2 - lean, w = c.w - gap, r = Math.min(wide ? 15 : 10, w * .36), y = ky + k.y, sq = Math.abs(Math.cos(Math.PI * k.f)), dim = C.dark ? mix(C.card2, C.ink, .1) : mix(C.card2, C.bg, .75), hue = mix(C.coral, C.blue, k.right), lit = .1 + .9 * k.lit ** 1.25, face = mix(dim, hue, lit), L1 = face.reduce((a, v, i) => a + (v / 255) ** 2.2 * [.2126, .7152, .0722][i], 0), h = kh * (.12 + .88 * sq), top = y + (kh - h) / 2;
    if (k.lit > .3) { const z = w * 1.5, o = g.createRadialGradient(x + w / 2, ky + kh * .8, 0, x + w / 2, ky + kh * .8, z); o.addColorStop(0, css(hue, (C.dark ? .3 : .34) * (k.lit - .2) * sq)); o.addColorStop(1, css(hue, 0)); g.fillStyle = o; g.fillRect(x + w / 2 - z, ky + kh * .8 - z, 2 * z, 2 * z); }
    g.fillStyle = C.dark ? 'rgba(0,0,0,.42)' : 'rgba(40,60,100,.2)'; g.beginPath(); g.roundRect(x - 1, ky + kd + 1, w + 2, kh + 2, r + 1); g.fill(); // the hole it sits in
    g.fillStyle = css(mix(face, C.dark ? [0, 0, 0] : C.deep, C.dark ? .46 : .28)); g.beginPath(); g.roundRect(x, top + Math.max(0, kd - k.y * .6) * sq, w, h, Math.min(r, h / 2)); g.fill();
    const f = g.createLinearGradient(0, top, 0, top + h); f.addColorStop(0, css(mix(face, [255, 255, 255], C.dark ? .14 + .16 * k.lit : .3))); f.addColorStop(1, css(face)); g.fillStyle = f; g.beginPath(); g.roundRect(x, top, w, h, Math.min(r, h / 2)); g.fill();
    g.lineWidth = 1; g.strokeStyle = `rgba(255,255,255,${C.dark ? .2 + .3 * k.lit : .8})`; g.beginPath(); g.roundRect(x + .5, top + .5, w - 1, h - 1, Math.max(0, Math.min(r, h / 2) - .5)); g.stroke();
    if (sq > .1) { let z = wide ? 33 : 23; g.save(); g.translate(x + w / 2, top + h / 2); g.scale(1, sq); g.font = `720 ${z}px ${C.font}`; const m = g.measureText(k.show).width; if (m > w - 5) g.font = `720 ${z *= (w - 5) / m}px ${C.font}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = L1 > .19 ? INK : C.dark ? css(C.ink) : '#fff'; g.fillText(k.show, 0, k.show === ',' ? z * .2 : z * .355); g.restore(); }
  };

  // ---- the hill, the lit track and the ball
  const along = (dy, from = -44, to = W + 44, k = 1) => { let on = false; for (let i = 0; i <= P.n; i++) { const x = P.X[i]; if (x < from) continue; if (x > to) break; const X = W / 2 + (x - W / 2) * (1 - .03 * dy) + lean * 6 * dy; if (!on) { if (k) g.moveTo(X, P.Y[i] - P.d * dy); else g.lineTo(X, P.Y[i] - P.d * dy); on = true; } else g.lineTo(X, P.Y[i] - P.d * dy); } };
  const land = b => {
    const { X, Y, n, d, wide, yt, r } = P, W8 = [255, 255, 255], top = C.dark ? mix(C.card2, C.blue, .30) : mix(W8, C.blue, .30), hi = C.dark ? mix(top, W8, .30) : W8, lo = C.dark ? mix(C.card2, C.blue, .08) : mix(C.blue, C.deep, .06), low = C.dark ? mix(C.card, C.bg, .4) : mix(W8, C.blue, .10);
    if (C.dark) [[26, .07], [17, .09], [9, .12]].forEach(([w, a]) => { g.beginPath(); along(1); g.lineWidth = w * (wide ? 1.7 : 1); g.strokeStyle = `rgba(4,7,14,${a})`; g.stroke(); }); g.beginPath(); along(1); g.lineTo(X[n], Y[n]); for (let i = n; i >= 0; i--) g.lineTo(X[i], Y[i]); g.closePath(); // the top of the ramp, seen from a little above
    const f = g.createLinearGradient(0, 0, W, 0); for (let i = 0; i <= n; i += 3) { const a = Y[Math.max(0, i - 2)], c = Y[Math.min(n, i + 2)], t = Math.atan2(a - c, X[Math.min(n, i + 2)] - X[Math.max(0, i - 2)]), l = clamp((Math.cos(t - .9) - .58) / .42); f.addColorStop(clamp(X[i] / W), css(l > .5 ? mix(top, hi, (l - .5) * 1.5) : mix(lo, top, l * 2))); } g.fillStyle = f; g.fill();
    g.beginPath(); along(1); g.lineWidth = 1; g.strokeStyle = C.dark ? css(W8, .16) : css(C.deep, .12); g.stroke();
    // the light of the ball on the ramp
    g.save(); g.beginPath(); along(1); g.lineTo(W + 50, H + 4); g.lineTo(-50, H + 4); g.closePath(); g.clip(); const q = g.createRadialGradient(b.gx, b.gy, 0, b.gx, b.gy, r * 4.4); q.addColorStop(0, css(C.dark ? mix(C.blue, W8, .3) : W8, .55)); q.addColorStop(1, css(C.blue, 0)); g.fillStyle = q; g.fillRect(0, 0, W, H); g.restore();
    const z = wide ? 15 : 10, lit = C.dark ? C.blue : mix(C.blue, C.deep, .5); g.lineCap = 'round'; g.lineJoin = 'round'; // a groove, and light in the part already climbed
    g.beginPath(); along(.46); g.lineWidth = z; g.strokeStyle = C.dark ? css(mix(C.bg, C.deep, .16), .72) : css(mix(C.blue, C.deep, .35), .45); g.stroke(); g.save(); g.translate(0, z * .5); g.beginPath(); along(.46); g.lineWidth = 1.2; g.strokeStyle = css(W8, C.dark ? .24 : .9); g.stroke(); g.restore();
    g.beginPath(); along(.46, -44, b.gx); g.lineTo(b.gx, b.gy); g.lineWidth = z * .62; g.strokeStyle = css(lit); g.stroke();
    // the front of the hill
    g.beginPath(); along(0); g.lineTo(W + 50, H + 4); g.lineTo(-50, H + 4); g.closePath(); const v = g.createLinearGradient(0, yt, 0, H); v.addColorStop(0, css(C.dark ? mix(C.card2, C.blue, .17) : mix(W8, C.blue, .52))); v.addColorStop(1, css(low)); g.fillStyle = v; g.fill();
    g.save(); g.clip(); const o = g.createRadialGradient(b.gx, b.gy + d * .4, 0, b.gx, b.gy + d * .4, wide ? 260 : 135); o.addColorStop(0, css(C.blue, C.dark ? .36 : .5)); o.addColorStop(1, css(C.blue, 0)); g.fillStyle = o; g.fillRect(0, 0, W, H); g.restore();
    g.beginPath(); along(0); g.lineWidth = wide ? 2.4 : 1.8; g.strokeStyle = C.dark ? css(mix(C.blue, W8, .6), .62) : '#fff'; g.stroke();
  };
  const ball = b => {
    const r = P.r, W8 = [255, 255, 255]; g.save(); g.translate(b.gx, b.gy + 1); g.rotate(b.a); g.scale(1, .34); const s = g.createRadialGradient(r * .25, 0, 0, r * .25, 0, r * 1.45); s.addColorStop(0, C.dark ? 'rgba(4,8,18,.8)' : 'rgba(20,40,90,.5)'); s.addColorStop(.5, C.dark ? 'rgba(4,8,18,.4)' : 'rgba(20,40,90,.22)'); s.addColorStop(1, 'rgba(4,8,18,0)'); g.fillStyle = s; g.fillRect(-2 * r, -2 * r, 4 * r, 4 * r); g.restore();
    g.save(); g.beginPath(); g.arc(b.x, b.y, r, 0, 7); g.clip(); g.fillStyle = '#fbfaf6'; g.fillRect(b.x - r, b.y - r, 2 * r, 2 * r); g.translate(b.x, b.y); g.rotate(spin); g.lineWidth = r * .24; g.strokeStyle = css(mix(C.blue, C.deep, .55)); g.beginPath(); g.ellipse(0, -r * .1, r * 1.02, r * .42, 0, 0, Math.PI); g.stroke(); g.restore();
    const f = g.createRadialGradient(b.x - r * .36, b.y - r * .44, r * .04, b.x - r * .12, b.y - r * .12, r * 1.14); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(.2, 'rgba(255,255,255,.35)'); f.addColorStop(.5, 'rgba(120,140,190,.1)'); f.addColorStop(.8, 'rgba(36,52,100,.34)'); f.addColorStop(1, 'rgba(8,16,44,.72)'); g.fillStyle = f; g.beginPath(); g.arc(b.x, b.y, r, 0, 7); g.fill();
    const u = g.createRadialGradient(b.x + r * .1, b.y + r * 1.05, 0, b.x + r * .1, b.y + r * 1.05, r * .95); u.addColorStop(0, css(mix(C.blue, W8, .35), .7)); u.addColorStop(1, css(C.blue, 0)); g.save(); g.beginPath(); g.arc(b.x, b.y, r, 0, 7); g.clip(); g.fillStyle = u; g.fillRect(b.x - r, b.y - r, 2 * r, 2 * r); g.restore(); // light coming back from the track
  };
  const draw = () => { const b = ballAt(pos); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); land(b); board(); keys.forEach((k, i) => key(k, P.cell[i])); ball(b); const z = grab.offsetWidth / 2 || 30; grab.style.transform = `translate(${(b.x - z).toFixed(1)}px,${(b.y - z).toFixed(1)}px)`; };

  // ---- what it reads at this point of the hill
  const right = (i, k = stop) => L().r[k][i] === letters()[i], sure = (i, k = stop) => L().s[k][i];
  const label = () => { cols.setAttribute('aria-label', `The words “${L().t}”, and what it reads`); $$('button', cols).forEach((b, i) => b.setAttribute('aria-label', `${plain(letters()[i])}, read as ${plain(L().r[stop][i])}, ${sure(i)}% sure`)); };
  const score = () => `${stop ? `After <b>${num(AT[stop])} examples</b> it` : 'Before any handwriting it'} reads <b>${RIGHT[stop]} of 100</b> letters right.`;
  const words = () => { const T = letters(), w = T.findIndex((_, i) => !right(i)), [a, b] = w >= 0 ? [T[w], L().r[stop][w]] : MIX[stop]; return `${score()} ${w >= 0 ? stop > 4 ? 'Here it still' : 'Here it' : 'Elsewhere it'} takes ${said(a)} for ${said(b)}.`; };
  const speak = html => { say.innerHTML = html; };
  const read = (now = false) => { const T = letters(); T.forEach((c, i) => { const k = keys[i] ??= { show: L().r[stop][i], f: 0, y: 0, v: 0, right: right(i) ? 1 : 0, lit: 0 }, to = L().r[stop][i]; k.goRight = right(i) ? 1 : 0; k.goLit = sure(i) / 100; if (k.next !== to) { k.next = to; if (now) k.show = to; else if (k.show !== to) { k.wait = i * 32; k.turn = 1; } } if (now) Object.assign(k, { right: k.goRight, lit: k.goLit, f: 0, turn: 0, y: k.goRight ? 0 : P?.wide ? 6 : 4 }); }); keys.length = T.length; };
  const spoken = k => `${k ? `After ${num(AT[k])} handwritten letters` : 'Before any handwriting'}, ${RIGHT[k]} of 100 read right. ${L().t} is read as ${L().r[k].split('').map(plain).join(' ')}`;
  const settle = () => { const k = Math.round(clamp(goal) * LAST); range.value = k; range.setAttribute('aria-valuetext', spoken(k)); label(); };
  const arrive = () => { const p = pos * LAST; if (Math.abs(p - stop) < .58) return; stop = Math.round(clamp(p, 0, LAST)); picked = -1; read(); speak(words()); settle(); };

  // ---- movement
  const frame = now => {
    raf = 0; if (!P || fresh > 0) { fresh--; measure(); } if (!P) { go(); return; } const dt = Math.min(34, now - last || 16) / 1000; last = now; let busy = false;
    if (auto >= 0) { auto += dt; const t = clamp((auto - 1.35) / 4.8); goal = t; pos = glide(t) * .5 + t * .5; vel = 0; busy = true; if (t >= 1) { auto = -1; pos = goal = 1; done(); } }
    else { const was = pos, K = held ? 520 : 150, F = held ? 40 : 17; for (let i = 0; i < 2; i++) { vel += ((goal - pos) * K - vel * F) * dt / 2; pos += vel * dt / 2; } if (pos < -.02 || pos > 1.02) { pos = clamp(pos, -.02, 1.02); vel *= -.3; } if (Math.abs(goal - pos) + Math.abs(vel) * .1 > .0006) busy = true; else { pos = goal; vel = 0; } P.was = was; }
    const b = ballAt(pos); if (P.bx !== undefined) spin += (b.gx - P.bx) / Math.cos(b.a) / P.r; P.bx = b.gx; arrive();
    if (ink < 1) { ink = Math.min(1, ink + dt / .75); busy = true; }
    const e = leanTo - lean; if (Math.abs(e) > .004) { lean += e * (1 - Math.exp(-dt * 8)); busy = true; } else lean = leanTo;
    keys.forEach(k => { const c = 1 - Math.exp(-dt * 11), y = k.goRight ? 0 : P.wide ? 6 : 4; if (k.turn) { busy = true; if ((k.wait -= dt * 1000) <= 0) { k.f += dt / .34; if (k.f >= .5 && k.show !== k.next) { k.show = k.next; k.v -= P.wide ? 170 : 120; } if (k.f >= 1) { k.f = 0; k.turn = k.show !== k.next ? 1 : 0; k.wait = 0; } } } else { k.right += (k.goRight - k.right) * c; }
      if (k.f >= .5) k.right = k.goRight; k.lit += (k.goLit - k.lit) * c; k.v += ((y - k.y) * 420 - k.v * 20) * dt; k.y += k.v * dt; if (Math.abs(k.goLit - k.lit) + Math.abs(k.goRight - k.right) > .01 || Math.abs(k.v) > 2 || Math.abs(y - k.y) > .1) busy = true; else { k.lit = k.goLit; k.right = k.goRight; k.y = y; k.v = 0; } });
    draw(); if (busy || fresh > 0) go();
  };
  const go = () => { if (calm) { still(); return; } if (!raf && seen && !document.hidden) raf = requestAnimationFrame(t => { if (t - last > 200) last = t - 16; frame(t); }); };
  const still = () => { measure(); if (!P) return; stop = Math.round(goal * LAST); pos = goal; ink = 1; auto = -1; read(true); if (picked < 0) speak(words()); settle(); draw(); };
  const done = () => { settle(); if (!touched) speak(score() + ' Now pull the ball back down.'); };
  const mine = () => { touched = true; if (auto >= 0) { auto = -1; goal = pos; } };
  const roll = t => { mine(); goal = clamp(t); go(); };
  const rest = () => { held = false; goal = Math.round(clamp(goal) * LAST) / LAST; go(); };

  // ---- the visitor's hand
  const tAt = e => (e.clientX - stage.getBoundingClientRect().left - P.xa) / (P.xb - P.xa); let from = null;
  const down = e => { if (!P || e.button) return; const near = e.currentTarget === grab; byHand = true; from = { x: e.clientX, y: e.clientY, off: near ? pos - tAt(e) : 0, on: near || e.pointerType !== 'touch' }; e.currentTarget.setPointerCapture?.(e.pointerId); if (from.on) { e.preventDefault?.(); held = true; stage.classList.add('f-hand-held'); if (near) mine(); else roll(tAt(e)); } };
  const drag = e => { if (!from) return; if (!from.on && Math.abs(e.clientX - from.x) > 6) { from.on = true; held = true; } if (from.on) roll(tAt(e) + from.off); };
  const up = e => { if (!from) return; const tap = !from.on; from = null; stage.classList.remove('f-hand-held'); if (tap && e.type === 'pointerup') roll(tAt(e)); else if (e.type === 'pointerup') range.focus?.({ preventScroll: true }); if (!tap || e.type === 'pointerup') rest(); };
  [grab, hill].forEach(n => { n.addEventListener('pointerdown', down); n.addEventListener('pointermove', drag); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up); });
  range.addEventListener('input', () => { picked = -1; range.setAttribute('aria-valuetext', spoken(Math.round(range.value))); roll(range.value / LAST); }); range.addEventListener('focus', () => grab.classList.toggle('f-hand-focus', !byHand)); range.addEventListener('keydown', () => { byHand = false; grab.classList.add('f-hand-focus'); }); range.addEventListener('blur', () => grab.classList.remove('f-hand-focus'));
  cols.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; mine(); held = false; goal = stop / LAST; const i = +b.dataset.k, c = letters()[i], a = L().r[stop][i], n = L().g2[stop][i], p = L().s2[stop][i]; picked = i; if (keys[i]) keys[i].v += P.wide ? 260 : 190; const it = c === ',' ? 'comma' : said(c); speak(`${a === c ? `It reads this ${it} right, and is` : `It takes this ${it} for ${said(a)}, and is`} <b>${sure(i)}% sure</b>. ${p >= 1 ? `Its next guess is ${said(n)}, ${p}%.` : 'Nothing else comes close.'}`); live.textContent = say.textContent; go(); });
  host.addEventListener('click', e => { const b = e.target.closest('[data-line]'); if (!b) return; $$('[data-line]', host).forEach(x => x.setAttribute('aria-pressed', x === b)); line = +b.dataset.line; ink = 0; keys = []; picked = -1; measure(); if (auto < 0) goal = stop / LAST; read(); keys.forEach((k, i) => { k.show = L().r[stop][i]; k.next = k.show; k.turn = 0; k.y = -8; }); touched ||= auto < 0; speak(words()); settle(); live.textContent = say.textContent; go(); });
  if (matchMedia('(hover:hover)').matches && !calm) { stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); leanTo = ((e.clientX - r.left) / r.width - .5) * -2; go(); }); stage.addEventListener('pointerleave', () => { leanTo = 0; go(); }); }

  const again = () => { P = null; if (calm) { still(); return; } if (raf) return; if (!begun) keys = letters().map(() => ({ show: '', next: '', f: 0, y: 0, v: 0, right: 1, lit: 0 })); measure(); if (P) draw(); };
  const ro = new ResizeObserver(again); ro.observe(stage);
  const io = new IntersectionObserver(E => { const on = E[E.length - 1].isIntersecting; if (on && !seen) { seen = true; if (!begun) { begun = true; fresh = 4; if (calm) goal = 1; else auto = 0; read(calm); speak(words()); settle(); } go(); } else if (!on && seen) { seen = false; cancelAnimationFrame(raf); raf = 0; } }, { threshold: .35 }); io.observe(stage);
  const wake = () => { if (begun) go(); }, tint = () => { if (raf === true) return; paintbox(); base = null; if (P) draw(); }, re = () => { tint(); setTimeout(tint, 60); }; document.addEventListener('visibilitychange', wake); document.addEventListener('themechange', re); document.fonts?.ready.then(() => { if (P) draw(); });
  paintbox(); speak(words());
  return { destroy() { cancelAnimationFrame(raf); raf = true; ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', wake); document.removeEventListener('themechange', re); } };
}
