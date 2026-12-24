// Picture 2: the small neural network at work. The words press on it like keys, its 64 neurons rise by how active they really were,
// and all of it points at one of nine topics, by the chance the model really gave it.
import { $, esc } from './bits.js';
import { clamp, span, mix, inOut, out, spring, HUE, INK, tone, box, FONT, first, mark } from './trip.js';

const TOPIC = [['agents', 'code', 'green', 'AI coding team'], ['search', 'search', 'amber', 'Trading ban search'], ['forms', 'pen', 'blue', 'Handwriting reader'], ['email', 'mail', 'coral', 'Inbox'], ['ids', 'id', 'pink', 'ID cover'], ['bills', 'bill', 'lime', 'Bill reader'], ['me', 'person', 'green', 'Me'], ['idea', 'bulb', 'amber', 'An idea in AI'], ['else', 'x', 'coral', 'Something else']];
const GO = .7, EACH = .17, top = x => TOPIC.reduce((a, b) => x.about[b[0]] > x.about[a[0]] ? b : a), read = x => GO + x.words.length * EACH + .75, COLS = 16, ROWS = 4;
const typed = x => x.q.split(' '), hex = c => `#${c.match(/\d+/g).map(v => (+v).toString(16).padStart(2, '0')).join('')}`; // tone() answers rgb(), and takes hex

export const deep = {
  cls: 'tp-deep',
  html: x => `<span class="tp-win"><canvas></canvas><span class="tp-slip"><span class="tp-a"><b>${esc(x.title)}</b><span>${esc(first(x))}</span></span></span></span><span class="tp-foot"><span class="tp-say"></span></span>`,
  time: x => { const r = read(x); return { point: r, pick: r + .55, answer: r + 1.35, end: r + 2.6 }; },
  dom(root, t, x) {
    const T = this.time(x), k = spring(span(t, T.answer, T.answer + .8)), slip = $('.tp-slip', root), say = $('.tp-say', root), [id, , , name] = top(x);
    slip.style.transform = `translateY(${((1 - k) * 130).toFixed(1)}%)`; slip.style.opacity = span(t, T.answer, T.answer + .15);
    const s = t < T.point - .4 ? 'The question goes in, word by word' : t < T.pick ? '64 neurons light up' : t < T.answer ? 'They agree on what it is about' : x.by === 'no' ? 'Not my work and not AI, so it stops here' : 'So the right answer comes out'; if (say.textContent !== s) say.textContent = s;
  },
  draw(g, W, H, t, x) {
    const T = this.time(x), wide = W > 430, [win, , wh] = top(x), hue = HUE[wh], cx = W / 2;
    g.save(); box(g, 0, 0, W, H, wide ? 26 : 20); g.clip(); const bg = g.createRadialGradient(cx, H * .42, 10, cx, H * .42, W * .8); bg.addColorStop(0, tone('#23272c', hue, .1)); bg.addColorStop(1, '#141619'); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.translate(0, (wide ? 52 : 40) * (1 - inOut(span(t, T.answer - .4, T.answer + .3)))); // it moves up to make room for the answer
    // the words of the question, as keys
    const words = typed(x), gap = wide ? 7 : 5.5, long = q => { g.font = `680 ${q}px ${FONT}`; return words.reduce((a, w) => a + g.measureText(w).width + q * 1.35 + gap, -gap); }; let z = wide ? 18.5 : 15.5; while (wide && z > 15.5 && long(z) > W - 26) z -= .5; const kh = z * 2.05, KW = words.map(w => { g.font = `680 ${z}px ${FONT}`; return g.measureText(w).width + z * 1.35; }), rows = [[]]; let run = 0; words.forEach((w, i) => { if (run + KW[i] > W - 28 && rows[rows.length - 1].length) { rows.push([]); run = 0; } rows[rows.length - 1].push(i); run += KW[i] + gap; });
    const keys = [], y0 = wide ? 26 : 15; rows.forEach((r, j) => { let px = cx - (r.reduce((a, i) => a + KW[i], 0) + gap * (r.length - 1)) / 2; r.forEach(i => { keys[i] = { x: px, y: y0 + j * (kh + gap + 3), w: KW[i] }; px += KW[i] + gap; }); });
    const under = y0 + rows.length * (kh + gap + 3), HW = W * (wide ? .43 : .45), DZ = wide ? 74 : 46, YA = under + DZ + (wide ? 82 : 46) + (rows.length > 1 ? 0 : wide ? 22 : 16), HB = wide ? 74 : 44, P = (u, v, h) => { const p = 1 / (1 + .46 * v); return [cx + u * HW * p, YA - DZ * (1 - p) / (1 - 1 / 1.46) - h * p]; };
    const heat = i => x.words[i]?.[1] || 0, sum = x.words.reduce((a, w) => a + w[1], 0), hit = i => GO + i * EACH;
    const poly = (L, f) => { g.beginPath(); L.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fillStyle = f; g.fill(); };
    const pc = `${Math.min(99, Math.round(x.about[win] * 100))}%`, label = TOPIC.find(q => q[0] === win)[3];
    // the floor the neurons stand on
    const floor = [P(-1.06, -.12, 0), P(1.06, -.12, 0), P(1.06, 1.1, 0), P(-1.06, 1.1, 0)], low = wide ? 9 : 6; poly([floor[0], floor[1], [floor[1][0], floor[1][1] + low], [floor[0][0], floor[0][1] + low]], '#0d0f11'); poly(floor, '#1c2024');
    // light from each word, as wide as the network and as strong as the model looked at it
    g.globalCompositeOperation = 'lighter'; keys.forEach((k, i) => { const e = out(span(t, hit(i), hit(i) + .3)), a = heat(i) * e * (.55 - .3 * span(t, T.point, T.pick)); if (a < .01) return; const by = k.y + kh, l = g.createLinearGradient(0, by, 0, YA - DZ * .4), c = tone(hue, '#000000', .15).replace('rgb(', 'rgba(').replace(')', ''); l.addColorStop(0, `${c},${(a * .34).toFixed(3)})`); l.addColorStop(1, `${c},0)`); const s = .28 + .5 * heat(i), m = (k.x + k.w / 2 - cx) / HW * .75; for (const f of [1, .82, .64]) { const mid = k.x + k.w / 2, hw = (k.w / 2 - 5) * f; poly([[mid - hw, by], [mid + hw, by], P(Math.min(1, m + s * f), .1, 0), P(Math.max(-1, m - s * f), .1, 0)], l); } }); g.globalCompositeOperation = 'source-over';
    // 64 neurons
    const wave = span(t, T.point - .15, T.pick), cw = 2 / COLS, cd = 1 / ROWS;
    for (let r = ROWS - 1; r >= 0; r--) for (let o = 0; o < COLS; o++) { const c = o % 2 ? COLS - 1 - (o - 1) / 2 : o / 2, j = r * COLS + c, u = -1 + (c + .5) * cw; let a = 0; x.words.forEach(([, k], i) => { const kx = ((keys[i]?.x || 0) + (keys[i]?.w || 0) / 2 - cx) / HW; a += k / sum * spring(span(t, hit(i) + .08 + Math.abs(u - kx) * .16, hit(i) + .85 + Math.abs(u - kx) * .16)); });
      const lit = clamp(x.cells[j]) ** .8 * a, push = Math.max(0, 1 - Math.abs(wave * 1.5 - .25 - (1 - r / ROWS)) * 3.2) * (wave > 0 && wave < 1 ? 1 : 0), h = (wide ? 5 : 3.4) + HB * lit + push * lit * 7, m = .12 * cw, n = .13 * cd, u0 = u - cw / 2 + m, u1 = u + cw / 2 - m, v0 = r * cd + n, v1 = (r + 1) * cd - n, q = clamp(lit * 1.5), shade = '#2a3037';
      const A = P(u0, v0, 0), B = P(u1, v0, 0), a1 = P(u0, v0, h), b1 = P(u1, v0, h), c1 = P(u1, v1, h), d1 = P(u0, v1, h), sideL = u > 0; const face = hex(tone(shade, hue, q)), dark = tone(face, '#0a0c0e', .62);
      poly(sideL ? [A, a1, d1, P(u0, v1, 0)] : [B, b1, c1, P(u1, v1, 0)], dark);
      const l = g.createLinearGradient(0, a1[1], 0, A[1] + 1); l.addColorStop(0, tone(face, '#0a0c0e', .2)); l.addColorStop(1, tone(face, '#0a0c0e', .58)); poly([A, B, b1, a1], l); poly([a1, b1, c1, d1], tone(face, '#ffffff', .07 + .5 * q + .3 * push * q)); }
    // everything points at one topic
    g.font = `750 ${z * 1.04}px ${FONT}`; const N = TOPIC.length, tw = Math.min(wide ? 40 : 29, (W - 30) / N - 6), pw = g.measureText(label).width + g.measureText(pc).width + tw * 1.28 + z * 2.4, step = Math.min((W - (wide ? 40 : 22)) / N, tw * 1.28), YB = YA + (wide ? 66 : 44), tx = i => cx + (i - (N - 1) / 2) * step, wi = TOPIC.findIndex(q => q[0] === win), fun = inOut(span(t, T.point, T.pick)), pick = spring(span(t, T.pick - .1, T.pick + .6));
    if (fun > 0) { const by = YA + low, ey = mix(by, YB - tw * .3, fun), hl = mix(HW * .98, mix(tw * .5, pw * .46, out(span(t, T.pick + .12, T.pick + .5))), fun), mx = mix(cx, clamp(tx(wi), pw / 2 + 10, W - pw / 2 - 10), fun), l = g.createLinearGradient(0, by, 0, ey), c = hue; l.addColorStop(0, tone(c, '#141619', .82)); l.addColorStop(1, tone(c, '#141619', .3)); g.beginPath(); g.moveTo(cx - HW * .98, by); const xa = Math.max(cx - HW * .93, mx - hl), xb = Math.min(cx + HW * .93, mx + hl); g.bezierCurveTo(cx - HW * .95, mix(by, ey, .6), xa, mix(by, ey, .4), xa, ey); g.lineTo(xb, ey); g.bezierCurveTo(xb, mix(by, ey, .4), cx + HW * .95, mix(by, ey, .6), cx + HW * .98, by); g.closePath(); g.fillStyle = l; g.fill(); }
    // nine topics, and the one it chose opens up to its name
    const open = out(span(t, T.pick + .12, T.pick + .5));
    const tile = i => { const [id, ic, h] = TOPIC[i], on = i === wi, e = on ? pick : 0, c = HUE[h], hh = tw * (1 + .28 * e), ww = on ? mix(hh, pw, open) : tw, X = clamp(tx(i) - ww / 2, wide ? 20 : 10, W - (wide ? 20 : 10) - ww), Y = YB - hh / 2 - 3 * e, dep = (wide ? 6 : 4.5), dim = mix(.7, .87, fun), r = hh * .31;
      box(g, X, Y + dep, ww, hh, r); g.fillStyle = tone(c, '#0c0e10', on ? mix(.88, .42, clamp(e)) : .9); g.fill(); box(g, X, Y, ww, hh, r); g.fillStyle = tone(c, '#1a1d21', on ? mix(dim, 0, clamp(e)) : dim); g.fill(); mark(g, ic, X + hh / 2, Y + hh / 2, hh * .54, on && e > .4 ? INK : tone(c, '#1a1d21', .2 + .4 * fun), 2.3);
      if (on && open > .02) { g.save(); box(g, X, Y, ww, hh, r); g.clip(); g.globalAlpha = open; g.font = `750 ${z * 1.04}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = INK; g.fillText(label, X + hh * .94, Y + hh * .53); g.textAlign = 'right'; g.fillText(pc, X + pw - z * .95, Y + hh * .53); g.restore(); } };
    TOPIC.forEach((q, i) => i !== wi && tile(i)); tile(wi);
    // the keys last: they press down by how much the model looked at them
    keys.forEach((k, i) => { const inn = spring(span(t, i * .035, i * .035 + .5)), e = spring(span(t, hit(i) - .05, hit(i) + .5)), a = heat(i), dep = wide ? 6 : 4.5, down = dep * .8 * a * clamp(e), q = a * clamp(e), Y = k.y + down - (1 - inn) * 60; box(g, k.x, k.y + dep - (1 - inn) * 60, k.w, kh, kh * .32); g.fillStyle = tone('#0b0d0f', hue, .1 + .35 * q); g.fill(); box(g, k.x, Y, k.w, kh, kh * .32); g.fillStyle = tone('#3a3f47', hue, clamp(q)); g.fill(); g.font = `680 ${z}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = q > .42 ? INK : '#f2f0ea'; g.fillText(words[i], k.x + k.w / 2, Y + kh * .52); });
    g.restore();
  },
};
