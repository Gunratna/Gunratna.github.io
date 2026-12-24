// Learn, tokens: a solid slab of text, a blade of light, and the pieces GPT-2 really cuts it into.
// Every cut and every number comes from tokens-data.js, which holds GPT-2's own list and a small byte pair encoder. Nothing here is written in advance but the examples.
import { $, $$, esc, calm } from '../bits.js';

const HUES = ['coral', 'amber', 'lime', 'green', 'blue', 'pink'], INK = [20, 21, 24], WHITE = [255, 255, 255], BLACK = [0, 0, 0];
const READY = [['A sentence', ['The investor signed the cheque', 'I love samosas and filter coffee', 'The robot read the handwritten note']], ['A name', ['Gunratna Borkar', 'Asha Demo', 'Ravi Sample']], ['A long word', ['antidisestablishmentarianism', 'unbelievably tokenized', 'hippopotamus']]];
const SIN = Math.sin(.53), COS = Math.cos(.53), clamp = v => Math.max(0, Math.min(1, v)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const enc = new TextEncoder(), dec = new TextDecoder(), cuts = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null, letters = s => cuts ? [...cuts.segment(s)].map(x => x.segment) : [...s];
const JOINED = /[\u0300-\u036f\u0590-\u109f\u1780-\u17ff\u200d\ufe0f]|[\u{1f000}-\u{1faff}]/u, RIGHT = /[\u0590-\u08ff]/, PICTURE = /\p{Extended_Pictographic}/u; // letters that lean on each other are drawn whole and then sliced
// A spring for every moving number: v is where it is, s its speed, t where it wants to be.
const spring = v => ({ v, s: 0, t: v }), step = (p, dt, k, c) => { p.s += (k * (p.t - p.v) - c * p.s) * dt; p.v += p.s * dt; };

export function play(host) {
  host.innerHTML = `<div class="l-stage t-stage"><canvas aria-hidden="true"></canvas><div class="t-keys" role="group" aria-label="The pieces. Press one to read about it."></div>${HUES.map(h => `<i hidden data-hue="${h}"></i>`).join('')}</div>
    <p class="l-say t-say"></p>
    <form class="l-ctl t-ctl"><label class="sr" for="t-box">Type anything</label><input class="t-box" id="t-box" type="text" maxlength="60" placeholder="Type anything" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
      <div class="t-ready" role="group" aria-label="Or try one of these">${READY.map(([n], i) => `<button type="button" class="btn soft small" data-k="${i}">${n}</button>`).join('')}</div><span class="sr" aria-live="polite"></span></form>`;
  const stage = $('.t-stage', host), cv = $('canvas', host), g = cv.getContext('2d'), keys = $('.t-keys', host), say = $('.t-say', host), aloud = $('[aria-live]', host), input = $('.t-box', host);
  let tok = null, T = null, L = null, P = [], gone = [], W = 0, H = 0, D = 1, dark = true, hue = [], raf = 0, last = 0, seen = false, started = false, touched = false, middle = true, dead = false, picked = -1, over = -1, down = -1, blade = null, timer = 0, later = 0, due = false, turn = READY.map(() => 0), fs = spring(0), lean = spring(0), light = spring(.28), fam = 'sans-serif', M = {};
  turn[0] = 1;

  // ---------- reading the text
  const measure = s => M[s] ??= (g.font = `720 100px ${fam}`, g.letterSpacing = '-2px', g.measureText(s).width / 100);
  const wordByWord = text => { const L = []; let at = 0, word = 0; for (const [w] of text.matchAll(text === READY[0][1][0] ? /The| [^ ]{3}(?!que)[^ ]*| che|que/g : / ?[^ ]+| /g)) L.push({ id: -1, from: at, to: at += enc.encode(w).length, word: word++ }); return L; }; // only for the size of the solid slab, until the list has arrived
  const read = text => {
    const by = enc.encode(text), raw = tok ? tok.encode(text) : wordByWord(text), units = [], list = []; let u = null;
    raw.forEach((r, i) => {
      const b = by.subarray(r.from, r.to), blank = b.every(x => x === 32), space = !blank && b[0] === 32;
      if (!u || blank || space || u.blank) units.push(u = { blank, from: r.from + (space ? 1 : 0), to: r.to, p: [] }); u.to = r.to;
      const p = { ...r, i, u, space, blank }; u.p.push(p); list.push(p);
    });
    let n = 0; for (const u of units) { u.n = n; if (!u.blank) n += Math.max(1, Math.ceil(u.p.length / 2)); }
    for (const u of units) { // where every byte of a word starts, in em
      u.s = dec.decode(by.subarray(u.from, u.to)); u.x = [0]; u.g = []; let so = '', at = 0; if (u.blank) { u.w = 0; u.x = Array(u.to - u.from + 1).fill(0); continue; }
      for (const c of letters(u.s)) { const n = enc.encode(c).length, a = measure(so), z = measure(so += c); for (let k = 1; k <= n; k++) u.x[at + k] = a + (z - a) * k / n; u.g.push([at, at + n, c]); at += n; } u.w = u.x[at];
      const torn = u.p.some(p => { const a = Math.max(0, p.from - u.from), z = p.to - u.from; return u.g.some(([s, e]) => (a > s && a < e) || (z > s && z < e)); }); u.slice = torn || JOINED.test(u.s); u.right = RIGHT.test(u.s);
    }
    for (const p of list) { const u = p.u, a = Math.max(0, p.from - u.from), z = p.to - u.from; p.e0 = u.x[a]; p.e1 = u.x[z]; p.part = u.g?.find(([s, e]) => (a > s && a < e) || (z > s && z < e)); p.s = p.blank ? '' : u.slice ? '' : dec.decode(by.subarray(u.from + a, u.from + z)); p.name = p.blank ? '' : p.part ? p.part[2] : dec.decode(by.subarray(u.from + a, u.from + z)); p.num = p.id < 0 ? '' : String(p.id); }
    return { text, by, units, list };
  };

  // ---------- where the pieces go
  const shape = () => { const k = clamp((W - 340) / 820); return { k, skirt: 25 + 13 * k, num: 15.8 + 4.2 * k, max: 54 + 54 * k, in: 5 + 4 * k, out: 12 + 12 * k, far: 960 + 1700 * k, edge: 13 + 17 * k }; };
  const place = (T, size, C, small) => { // rows of keys at one type size
    const skirt = small ? C.skirt * .62 : C.skirt, h = skirt / SIN, F = size * (small ? 1.44 : 1.36), gap = (skirt + (small ? 7 : 9 + 7 * C.k)) / COS, room = (W - 2 * C.edge) / 1.125, pad = size * (small ? .24 : .27), dent = size * .085, rows = []; let row = null, broken = 0; g.font = `650 ${C.num}px ${fam}`; g.letterSpacing = '0px';
    const wide = p => { const t = (p.e1 - p.e0) * size, n = small || !p.num ? 0 : p.num.length * C.num * .585 + 15; p.ow = Math.max(t + 2 * pad + (p.space ? dent : 0), n, small ? 24 : 40); p.ot = p.space ? Math.max(pad + dent, (p.ow - t + dent) / 2) : (p.ow - t) / 2; return p.ow; };
    for (const u of T.units) { const w = u.p.reduce((s, p) => s + wide(p), 0) + C.in * (u.p.length - 1), fits = row && row.w + C.out + w <= room; if (!fits) rows.push(row = { w: -C.out, p: [] }); let first = true; for (const p of u.p) { const gp = first ? C.out : C.in; if (row.p.length && row.w + gp + p.ow > room) { rows.push(row = { w: -C.out, p: [] }); if (!first) broken++; } const at = row.w + (row.p.length ? gp : C.out); p.ox = at; row.w = at + p.ow; row.p.push(p); first = false; } }
    const n = rows.length, tall = ((n - 1) * (F + gap) + F) * COS + skirt; return { size, rows, F, h, skirt, gap, pad, dent, small, broken, tall, C, r: Math.min(F * .3, 11 + 11 * C.k) };
  };
  const canvas = () => { cv.width = Math.round(W * D); cv.height = Math.round(H * D); };
  const arrange = T => { // the examples sit in the middle. Typed text starts from the left, so what is there already stays there
    const C = shape(), base = stage.dataset.h ??= stage.clientHeight || 300, room = base - 34; let best = null, back = null; H = +base;
    for (const k of [1, .93, .86, .8, .74, .68, .62, .57, .53]) { const A = place(T, Math.max(26, C.max * k), C, false); if (A.tall > room) continue; back ??= A; if (!A.broken) { best = A; break; } if (k < .7) break; }
    best ??= back; if (!best) for (const s of [29, 25, 22, 20]) { best = place(T, s * (1 + .2 * C.k), C, true); if (best.tall <= room) break; } // too many pieces for the numbers: the keys get smaller and a press shows the number
    best = place(T, best.size, C, best.small); const tall = Math.max(+base, Math.ceil(best.tall + 34)); if (tall !== stage.clientHeight) stage.style.height = tall === +base ? '' : tall + 'px'; H = tall; if (W && cv.height !== Math.round(H * D)) canvas();
    const { rows, F, gap, size, pad } = best, n = rows.length, open = Math.max(0, ...rows.map(r => r.w)), sp = size * .27, edge = size * .36; let wide = 0;
    rows.forEach((r, k) => { let x = 0; r.p.forEach((p, j) => { p.row = k; p.y0 = (k - n / 2) * F; p.oy = (k - (n - 1) / 2) * (F + gap) - F / 2; p.ox -= (middle ? r.w : open) / 2; const s = j && (p.space || p.blank) ? sp : 0; p.sx = x; p.st = s; x += s + (p.e1 - p.e0) * size; p.sw = x - p.sx; }); r.t = x; wide = Math.max(wide, x); });
    const slab = Math.min(W / 1.1 - 2 * C.edge * .7, Math.max(wide + 2 * edge, size * 2.4)), left = -slab / 2; rows.forEach(r => { const side = middle ? (slab - r.t) / 2 : edge; r.p.forEach(p => { p.sx += left + side; }); const a = r.p[0], z = r.p[r.p.length - 1]; if (a) { a.st += side; a.sw += side; a.sx = left; z.sw = -left - z.sx; } });
    return Object.assign(best, { slab, n, top: -n * F / 2 });
  };

  // ---------- the pieces that move
  const tint = p => { const k = p.u.n + (p.i - p.u.p[0].i) * .5; return mix(hue[Math.floor(k) % 6], hue[Math.floor(k + 1) % 6], k % 1); }; // every word has a colour. When a word breaks, its pieces fade towards the next ones
  const born = (p, v) => Object.assign(p, { x: spring(v.x), y: spring(v.y), w: spring(v.w), tx: spring(v.tx), z: spring(v.z ?? 0), o: spring(v.o ?? 1), a: 1, heat: 0, c: v.c || tint(p), ...v.more });
  const aim = p => { const o = p.o.t; p.x.t = o ? p.ox : p.sx + (L.rows[p.row]?.push || 0); p.y.t = o ? p.oy : p.y0; p.w.t = o ? p.ow : p.sw; p.tx.t = o ? p.ot : p.st; p.z.t = !o ? 0 : p.i === down ? -L.h * .3 : p.i === picked ? L.h * .42 : p.i === over ? L.h * .16 : 0; };
  const aimAll = () => { // the part that is still solid only moves when the free pieces need the room
    L.rows.forEach(r => { r.push = 0; const k = r.p.findIndex(p => !p.o.t); if (k > 0) r.push = Math.max(0, r.p[k - 1].ox + r.p[k - 1].ow + L.C.in - r.p[k].sx); }); P.forEach(aim); fs.t = L.size;
  };
  const snap = () => { P.forEach(p => { [p.x, p.y, p.w, p.tx, p.z, p.o].forEach(s => { s.v = s.t; s.s = 0; }); p.a = 1; p.heat = 0; p.c = tint(p); }); fs.v = fs.t; fs.s = 0; gone = []; };
  const leave = () => { gone = P.map(p => ({ ...p, z: { ...p.z }, y: { ...p.y }, L, fs: fs.v })); };
  const hop = (p, k = 1) => { p.z.s += L.h * 5.2 * k; p.heat = Math.max(p.heat, k); };

  // a new text on a solid slab, then the blade
  const present = (text, wait) => {
    clearTimeout(timer); due = false; blade = null; picked = over = down = -1; if (P.length) leave(); middle = true; T = read(text); L = arrange(T); P = T.list; const o = calm && tok ? 1 : 0, drop = gone.length ? L.h * 1.5 : 0; P.forEach(p => born(p, { x: p.sx, y: p.y0, w: p.sw, tx: p.st, o, z: drop, more: { a: drop ? 0 : 1 } })); fs.v = L.size; fs.s = 0; aimAll(); buttons(); hush();
    if (calm) { snap(); draw(); if (tok) tell(); return; } if (tok && wait >= 0) timer = setTimeout(cut, wait); go();
  };
  const cut = () => { if (!P.length || dead) return; if (!tok) return; if (!seen || document.hidden) { due = true; return; } const a = -L.slab / 2; blade = { t: 0, from: a - 70, to: -a + 46, x: a - 70, long: 700 + 420 * clamp(L.slab / 900) + 60 * L.n }; go(); };
  const resume = () => { if (due) { due = false; timer = setTimeout(cut, 260); } go(); };
  const settle = () => { blade = null; P.forEach(p => { p.o.t = 1; }); aimAll(); buttons(); };

  // the same text with a letter more or less: what is still the same stays where it is
  const edit = text => {
    clearTimeout(timer); due = false; const fresh = !touched || !P.length; touched = true; picked = over = down = -1;
    middle = false; const N = read(text); if (!tok) { T = N; L = arrange(T); P = T.list; P.forEach(p => born(p, { x: p.sx, y: p.y0, w: p.sw, tx: p.st, o: 0 })); fs.v = L.size; aimAll(); if (calm) { snap(); draw(); } go(); return; }
    if (blade) settle(); const was = P, A = T?.by || [], B = N.by, size = fs.v || 1; let s = 0, e = 0; if (!fresh) { while (s < A.length && s < B.length && A[s] === B[s]) s++; while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++; } else leave();
    const put = c => c <= s ? c : c >= A.length - e ? c + B.length - A.length : null, old = fresh ? [] : was.map(p => { let a = put(p.from), z = put(p.to); if (a === null) a = s; if (z === null) z = B.length - e; return { p, a, z: Math.max(a, z) }; }).filter(q => q.z > q.a), used = new Set();
    const inside = (p, at) => p.x.v + p.tx.v + (p.u.x[Math.max(0, Math.min(p.u.to, at) - p.u.from)] - p.e0) * size;
    T = N; L = arrange(T); P = T.list; if (fresh || !was.length) fs.v = L.size;
    P.forEach(p => {
      const O = old.filter(q => q.a < p.to && q.z > p.from), main = O.slice().sort((a, b) => Math.min(b.z, p.to) - Math.max(b.a, p.from) - Math.min(a.z, p.to) + Math.max(a.a, p.from))[0];
      if (!main) { born(p, { x: p.ox, y: p.oy, w: p.ow, tx: p.ot, z: L.h * .9, more: { a: 0 } }); return; }
      const near = O.filter(q => Math.abs(q.p.y.v - main.p.y.v) < 4), a = near[0], z = near[near.length - 1], shift = q => q.p.from - q.a, x0 = a.a >= p.from ? a.p.x.v : inside(a.p, p.from + shift(a)), x1 = z.z <= p.to ? z.p.x.v + z.p.w.v : inside(z.p, p.to + shift(z)), m = main.p;
      born(p, { x: x0, y: m.y.v, w: Math.max(8, x1 - x0), tx: a.a >= p.from ? a.p.tx.v : 0, z: used.has(m) ? m.z.v * .4 : m.z.v, c: m.c, more: { a: m.a, heat: m.heat } }); p.z.s = used.has(m) ? 0 : m.z.s; p.y.s = m.y.s; if (!used.has(m)) { p.x.s = m.x.s; p.w.s = m.w.s; }
      if (a.a < p.from || z.z > p.to) hop(p, .8); else if (near.length > 1) { p.z.s -= L.h * 3; p.heat = .5; } used.add(m);
    });
    aimAll(); if (calm) { snap(); draw(); } buttons(); tell(); go();
  };

  // ---------- light and depth
  let soft = null; const softBox = () => { soft = document.createElement('canvas'); soft.width = soft.height = 120; const s = soft.getContext('2d'); s.shadowColor = dark ? '#000' : 'rgb(74,40,52)'; s.shadowBlur = 17; s.shadowOffsetX = 400; s.fillStyle = '#000'; s.fillRect(-380, 20, 80, 80); }; // one blurred square, stretched under every piece
  const look = () => { const d = document.documentElement; dark = d.dataset.theme !== 'light'; hue = $$('i[data-hue]', stage).map(n => { const v = getComputedStyle(n).getPropertyValue('--g').trim(); return /^#[0-9a-f]{6}$/i.test(v) ? rgb(v) : [255, 157, 134]; }); fam = getComputedStyle(d).getPropertyValue('--display').trim() || 'sans-serif'; fam = fam.replace(/,|$/, ',"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"$&'); softBox(); };
  const at = (x, y, z) => { const up = z - L.h, s = L.C.far / (L.C.far - y * SIN - up * COS); return [W / 2 + (x + lean.v * (up * .16 - 7)) * s, H / 2 - L.skirt / 2 + (y * COS - up * SIN) * s, s]; }; // a camera that looks down at the table
  const ring = (x0, y0, x1, y1, z, [a, b, c, d], bite = 0) => { const pts = [], arc = (cx, cy, r, from) => { if (r < .6) { pts.push(at(cx, cy, z)); return; } for (let i = 0; i <= 6; i++) { const q = from + Math.PI / 2 * i / 6; pts.push(at(cx + Math.cos(q) * r, cy + Math.sin(q) * r, z)); } }; arc(x0 + a, y0 + a, a, Math.PI); arc(x1 - b, y0 + b, b, -Math.PI / 2); arc(x1 - c, y1 - c, c, 0); arc(x0 + d, y1 - d, d, Math.PI / 2); if (bite > .4) for (let i = 0; i <= 8; i++) { const q = Math.PI * (.5 - i / 8); pts.push(at(x0 + Math.cos(q) * bite, (y0 + y1) / 2 + Math.sin(q) * bite * 1.12, z)); } return pts; };
  const line = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
  const hull = pts => { const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = L => { const o = []; for (const p of L) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; }; return [...half(s), ...half(s.reverse())]; };
  const lay = (x, y, z, tall = 1) => { const p = at(x, y, z), a = at(x + 1, y, z), b = at(x, y + 1, z); g.setTransform(D * (a[0] - p[0]), D * (a[1] - p[1]), D * (b[0] - p[0]) * tall, D * (b[1] - p[1]) * tall, D * p[0], D * p[1]); }; // from here on, drawing lies flat on the piece
  const flat = () => g.setTransform(D, 0, 0, D, 0, 0);

  const body = b => { // one solid block: shaded sides, a lit top, the text on the top, the number on the front
    const { p, A } = b, one = p[0], end = p[p.length - 1], o = b.o, x0 = one.x.v, x1 = end.x.v + end.w.v, lift = Math.max(0, one.z.v), top = A.h + one.z.v, loose = k => { const q = A.rows[k]?.p; return !q || q[q.length - 1].o.t; }, first = !b.solid || loose(one.row - 1), lastRow = !b.solid || loose(one.row + 1), y0 = one.y.v - (first ? 0 : 1.6), y1 = one.y.v + A.F, r = Math.min(A.r, (x1 - x0) / 2), cl = b.solid && one.i !== A.rows[one.row].p[0].i ? 3 : r, R = b.solid ? [first ? cl : 0, first ? r : 0, lastRow ? r : 0, lastRow ? cl : 0] : [r, r, r, r];
    const bite = one.space || one.blank ? clamp(o) * b.fs * .125 : 0, face = ring(x0, y0, x1, y1, top, R, bite), foot = ring(x0, y0, x1, y1, lift, R), col = b.c, f0 = at(x0, y1, top)[1], f1 = at(x0, y1, lift)[1]; g.globalAlpha = b.a;
    line(hull(first ? [...face, ...foot] : [...ring(x0, y0 + 5, x1, y1, top, R), ...ring(x0, y0 + 5, x1, y1, lift, R)])); let G = g.createLinearGradient(0, f0 - 2, 0, f1 + 1); G.addColorStop(0, css(mix(col, BLACK, dark ? .44 : .3))); G.addColorStop(.8, css(mix(col, BLACK, dark ? .62 : .43))); G.addColorStop(1, css(mix(col, BLACK, dark ? .54 : .36))); g.fillStyle = G; g.fill();
    const l = at(x0, y1, lift)[0], m = at(x1, y1, lift)[0], turn = Math.min(.45, r * .9 / Math.max(1, m - l)); G = g.createLinearGradient(l, 0, m, 0); G.addColorStop(0, 'rgba(0,0,0,.34)'); G.addColorStop(turn, 'rgba(0,0,0,0)'); G.addColorStop(1 - turn, 'rgba(0,0,0,0)'); G.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = G; g.fill();
    if (b.heat > .02) { g.fillStyle = css(mix(col, WHITE, .5), b.heat * .5); g.fill(); }
    line(face); g.fillStyle = css(col); g.fill();
    const s0 = clamp(b.solid ? (one.y.v - A.top) / (A.n * A.F) : 0), s1 = clamp(b.solid ? (one.y.v + A.F - A.top) / (A.n * A.F) : 1), t0 = at(x0, y0, top)[1], sheen = q => .34 * (1 - q) ** 1.5; G = g.createLinearGradient(0, t0, 0, f0); G.addColorStop(0, css(WHITE, sheen(s0))); G.addColorStop(.5, css(WHITE, sheen((s0 + s1) / 2))); G.addColorStop(1, css(WHITE, sheen(s1))); g.fillStyle = G; g.fill();
    const lx = light.v * W; G = g.createRadialGradient(lx, H * .12, 0, lx, H * .12, W * (W > 700 ? .34 : .62)); G.addColorStop(0, css(WHITE, .26)); G.addColorStop(1, css(WHITE, 0)); g.fillStyle = G; g.fill();
    if (blade) { const bx = at(blade.x, one.y.v + A.F / 2, top)[0], reach = 80 + 50 * A.C.k; if (bx > l - reach && bx < m + reach) { G = g.createLinearGradient(bx - reach, 0, bx + reach, 0); G.addColorStop(0, css(WHITE, 0)); G.addColorStop(.5, css(WHITE, .75 * blade.on)); G.addColorStop(1, css(WHITE, 0)); g.fillStyle = G; g.fill(); } }
    if (b.heat > .02) { g.fillStyle = css(WHITE, b.heat * .42); g.fill(); }
    // the lit edge: a bright line where the top turns down to the front, a thin one along the back
    g.lineJoin = g.lineCap = 'round'; const edge = (pts, dy, w, c) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1] + dy) : g.moveTo(p[0], p[1] + dy)); g.stroke(); }, full = ring(x0, y0, x1, y1, top, R.map(v => Math.max(.6, v)));
    if (first) edge(full.slice(3, 11), .6, 1.1, css(WHITE, .5)); if (lastRow) edge(full.slice(15, 26), -.4, 1.9 + A.C.k * .8, css(mix(col, WHITE, .72), .95));
    if (bite > .4) edge(face.slice(28, 33), 0, 1.2 + A.C.k * .5, css(mix(col, WHITE, .72), .9 * clamp(o))); // the notch is the space
    const size = b.fs; for (const q of p) letter(q, A, size, top, b.a, o);
    if (one.num && !A.small && o > .4) { const c = at((x0 + x1) / 2, y1, lift + (top - lift) * .5), k = clamp((o - .4) / .5) * clamp((top - lift) / A.h * 1.6 - .5); g.globalAlpha = b.a * k; g.font = `650 ${(A.C.num * c[2]).toFixed(1)}px ${fam}`; g.letterSpacing = '0px'; g.textAlign = 'center'; g.fillStyle = css(mix(col, WHITE, dark ? .5 : .82)); g.fillText(one.num, c[0], c[1] + A.C.num * .36 + (1 - k) * 5); g.textAlign = 'left'; }
    g.globalAlpha = 1;
  };
  const letter = (p, A, size, top, alpha, o) => {
    if (p.u.blank) return; const u = p.u, y = p.y.v + A.F * .5, x = p.x.v + p.tx.v, mid = p.x.v + p.w.v / 2; lay(mid, y, top); g.globalAlpha = alpha;
    g.font = `720 ${size.toFixed(2)}px ${fam}`; g.letterSpacing = `${(-.02 * size).toFixed(2)}px`; const base = size * .315, ink = (s, dx) => { if (!PICTURE.test(s)) { g.fillStyle = css(WHITE, .3); g.fillText(s, dx, base + Math.max(1, size * .02)); } g.fillStyle = css(INK); g.fillText(s, dx, base); }; lay(mid, y, top, 1.09);
    if (!u.slice) ink(p.s, x - mid); else if (o < .05) { if (p === u.p[0] || p.row !== u.p[p.i - u.p[0].i - 1]?.row) { const all = u.p[0].row === u.p[u.p.length - 1].row; if (all) ink(u.s, x - mid); else shard(); } } else shard();
    function shard() { const a = u.right ? u.w - p.e1 : p.e0; g.save(); g.beginPath(); g.rect(x - mid, -A.F, (p.e1 - p.e0) * size, A.F * 2); g.clip(); ink(u.s, x - mid - a * size); g.restore(); }
    flat();
  };
  const shade = b => { // the soft shadow on the table and a little of the piece's own colour next to it
    const { p, A } = b, x0 = p[0].x.v, x1 = p[p.length - 1].x.v + p[p.length - 1].w.v, y0 = p[0].y.v, y1 = y0 + A.F, z = Math.max(0, p[0].z.v), far = 1 + z / A.h * 1.6, k = A.C.k;
    const c = at((x0 + x1) / 2, y1 + 6, 0), rx = (x1 - x0) * .62 + 26, ry = 34 + 26 * k; g.save(); g.translate(c[0], c[1]); g.scale(1, ry / rx); const G = g.createRadialGradient(0, 0, 0, 0, 0, rx); G.addColorStop(0, css(b.c, (dark ? .2 : .4) * b.a)); G.addColorStop(1, css(b.c, 0)); g.fillStyle = G; g.fillRect(-rx, -rx, 2 * rx, 2 * rx); g.restore();
    const a0 = at(x0, y0, 0), a1 = at(x1, y1, 0), cast = (grow, drop, a) => { const e = grow * 2, l = Math.min(at(x0, y0, 0)[0], at(x0, y1, 0)[0]) - grow, t = a0[1] - grow + drop, w = Math.max(a1[0], at(x1, y0, 0)[0]) + grow - l, h = a1[1] + grow + drop - t, ex = Math.min(e, w / 2), ey = Math.min(e, h / 2); g.globalAlpha = a * b.a; [[0, 40, l, ex], [40, 40, l + ex, w - 2 * ex], [80, 40, l + w - ex, ex]].forEach(([sx, sw, dx, dw]) => { [[0, t, ey], [40, t + ey, h - 2 * ey], [80, t + h - ey, ey]].forEach(([sy, dy, dh]) => { if (dw > .2 && dh > .2) g.drawImage(soft, sx, sy, sw, 40, dx, dy, dw, dh); }); }); g.globalAlpha = 1; };
    cast((22 + 16 * k) * far, (15 + 12 * k) * far, (dark ? .62 : .34) / far); cast(6 + 3 * k, 4 + 2 * k + z * .3, (dark ? .6 : .36) / (far * far));
  };
  const beam = () => { // the blade: a thin sheet of light
    const on = blade.on, x = blade.x, a = at(x, L.top - 30, L.h)[0], z = at(x, -L.top + 40, L.h * .4)[0], y0 = 6, y1 = H - 6, w = 2.4 + 1.4 * L.C.k, c = hue[0], glow = 62 + 60 * L.C.k; g.save(); g.translate((a + z) / 2, H / 2); g.transform(1, 0, (z - a) / H, 1, 0, 0); g.scale(1, H * .56 / glow); const G = g.createRadialGradient(0, 0, 0, 0, 0, glow); [[0, .5], [.25, .26], [.6, .07], [1, 0]].forEach(([q, k]) => G.addColorStop(q, css(mix(c, WHITE, dark ? .35 : 0), k * on * (dark ? 1 : 1.3)))); g.fillStyle = G; g.fillRect(-glow, -glow, 2 * glow, 2 * glow); g.restore();
    const V = g.createLinearGradient(0, y0, 0, y1); [[0, 0], [.16, 1], [.84, 1], [1, 0]].forEach(([q, k]) => V.addColorStop(q, css(WHITE, k * on))); const E = g.createLinearGradient(0, y0, 0, y1); [[0, 0], [.16, .8], [.84, .8], [1, 0]].forEach(([q, k]) => E.addColorStop(q, css(c, k * on)));
    [[w * 3.4, E], [w, V]].forEach(([q, s]) => { g.beginPath(); g.moveTo(a, y0); g.quadraticCurveTo((a + z) / 2 + q, H / 2, z, y1); g.quadraticCurveTo((a + z) / 2 - q, H / 2, a, y0); g.fillStyle = s; g.fill(); });
  };
  const draw = () => {
    if (!L || !W) return; flat(); g.clearRect(0, 0, W, H); const B = [];
    for (const p of gone) B.push({ p: [p], A: p.L, c: p.c, a: p.a, o: p.o.v, heat: 0, fs: p.fs, solid: false });
    for (const p of P) { const b = B[B.length - 1], solid = !p.o.t && p.o.v < .04, c = mix(hue[0], p.c, clamp(p.o.v)); if (b && b.solid && solid && b.p[0].row === p.row && !b.old) b.p.push(p); else B.push({ p: [p], A: L, c, a: p.a, o: p.o.v, heat: p.heat, fs: fs.v, solid }); }
    B.sort((a, b) => a.p[0].y.v - b.p[0].y.v); B.forEach(b => { if (!b.solid || b.p[0].row === L.n - 1) shade(b); else { const s = { ...b, a: b.a * .4 }; shade(s); } }); const plain = !P.length; if (plain) blankSlab(); B.forEach(body); if (blade) beam();
  };
  const blankSlab = () => { const w = L.C.max * 3.4, p = { x: spring(-w / 2), y: spring(-L.C.max * .65), w: spring(w), tx: spring(0), z: spring(0), o: spring(1), u: { blank: true }, blank: false, i: 0, row: 0, num: '' }, A = { ...L, F: L.C.max * 1.3, r: 11 + 11 * L.C.k, h: L.h, top: -L.C.max * .65, n: 1, rows: [{ p: [p] }] }, b = { p: [p], A, c: hue[0], a: 1, o: 1, heat: 0, fs: 10, solid: false }; shade(b); body(b); };

  // ---------- time
  const frame = now => {
    raf = 0; if (dead || !L) return; const dt = Math.min(.034, (now - (last || now - 16)) / 1000); last = now; let busy = false;
    if (blade) { blade.t += dt * 1000 / blade.long; const q = clamp(blade.t), e = q < .5 ? 2 * q * q : 1 - 2 * (1 - q) ** 2; blade.x = blade.from + (blade.to - blade.from) * (.35 * q + .65 * e); blade.on = clamp(q * 7) * clamp((1 - q) * 7); let hit = false;
      L.rows.forEach(r => r.p.forEach((p, j) => { const n = r.p.length, edge = j === n - 1 ? (n > 1 ? p.sx : p.sx + p.sw * .5) : p.sx + p.sw; if (!p.o.t && blade.x > edge + (r.push || 0)) { p.o.t = 1; hop(p); hit = true; } })); if (hit) aimAll(); if (blade.t >= 1) { settle(); tell(); } busy = true; }
    const run = (s, k, c, near = .04) => { if (s.v === s.t && !s.s) return; step(s, dt / 2, k, c); step(s, dt / 2, k, c); if (Math.abs(s.v - s.t) < near && Math.abs(s.s) < near * 12) { s.v = s.t; s.s = 0; } else busy = true; };
    for (const p of P) { run(p.x, 330, 27); run(p.w, 460, 34); run(p.tx, 330, 27); run(p.y, 300, 25); run(p.z, 380, 21); run(p.o, 260, 32, .004); if (p.a < 1) { p.a = Math.min(1, p.a + dt * 9); busy = true; } if (p.heat > 0) { p.heat = p.heat < .02 ? 0 : p.heat * Math.exp(-dt * 5.5); busy = true; } const c = p.tint ??= tint(p); if (p.c.some((v, i) => Math.abs(v - c[i]) > .6)) { p.c = mix(p.c, c, 1 - Math.exp(-dt * 9)); busy = true; } else p.c = c; }
    if (gone.length) { gone.forEach(p => { p.a -= dt * 6.5; p.z.v -= dt * L.h * 3; p.y.v += dt * 60; }); gone = gone.filter(p => p.a > 0); busy = true; }
    run(fs, 330, 27); run(lean, 90, 19, .002); run(light, 70, 17, .001); draw(); if (busy && seen && !document.hidden) raf = requestAnimationFrame(frame); else last = 0;
  };
  const go = () => { if (calm) { draw(); return; } if (!raf && !dead && seen && !document.hidden) raf = requestAnimationFrame(frame); };

  // ---------- the words
  const q = s => `“<b>${esc(s)}</b>”`, short = s => s.length > 14 ? s.slice(0, 12) + '…' : s, nth = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`, many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const chunks = () => { const C = []; T.list.forEach(p => { (C[p.word] ??= []).push(p); }); return C.map(p => { const s = dec.decode(T.by.subarray(p[0].from, p[p.length - 1].to)).trim(); return { p, s, word: /^\p{L}+$/u.test(s), digits: /^\p{N}+$/u.test(s) }; }).filter(c => c.s); };
  const story = () => {
    if (!T.list.length) return 'Type a word and watch it being cut.'; const C = chunks(), words = T.units.filter(u => /[\p{L}\p{N}]/u.test(u.s)).length, n = T.list.length, torn = T.list.find(p => p.part), long = C.filter(c => (c.word) && c.p.length > 1).sort((a, b) => b.p.length - a.p.length)[0], figure = C.find(c => c.digits && c.p.length > 1), whole = C.filter(c => c.word);
    const count = words ? `<b>${many(words, 'word')}</b> ${words === 1 && n === 1 ? 'stayed' : 'became'} <b>${many(n, 'token')}</b>.` : `That is <b>${many(n, 'token')}</b>.`; let more = '';
    if (L.small) more = 'Tap a piece to see its number.';
    else if (torn) { const u = torn.u, [a, z, s] = torn.part, k = u.p.filter(p => p.from - u.from < z && p.to - u.from > a).length; more = `${q(s)} is one character, but it takes ${k} pieces.`; }
    else if (long) more = words === 1 ? 'It is a rare word, so it is built from smaller pieces.' : `${q(short(long.s))} is rare, so it takes ${long.p.length} pieces.`;
    else if (figure) more = `Long numbers get cut too: ${q(short(figure.s))} takes ${figure.p.length} pieces.`;
    else if (n > words && words) { const mark = C.find(c => !c.word && !c.digits), u = mark?.p[0].u; if (mark && /^'\p{L}/u.test(mark.s) && u.s !== mark.s) more = `${q(short(u.s))} is cut at the apostrophe.`; else if (mark) more = `Marks like ${q(short(mark.s))} are pieces too.`; else if (T.list.some(p => p.blank)) more = 'An extra space is a piece too.'; }
    else { const twice = whole.find((c, i) => whole.some((d, j) => j < i && d.p[0].id === c.p[0].id)), pair = whole.find((c, i) => whole.some((d, j) => j < i && d.s !== c.s && d.s.toLowerCase() === c.s.toLowerCase())); if (pair) { const f = whole.find(d => d.s !== pair.s && d.s.toLowerCase() === pair.s.toLowerCase()); more = `Capitals matter: ${q(f.s)} and ${q(pair.s)} are different pieces.`; } else if (twice) more = `${q(twice.s)} gets the same number both times.`; else if (whole.length === 1 && C.length === 1) more = whole[0].s.length < 2 ? 'Every single letter has a number.' : `${q(whole[0].s)} is common enough to stay whole.`; else if (whole.length) more = 'Every word here is common enough to stay whole.'; }
    return `${count} ${more}`;
  };
  const fact = p => {
    if (p.blank) return `This piece is only a space, number <b>${p.id}</b> on the list.`; const c = chunks().find(c => c.p.includes(p)), n = c ? c.p.length : 1, k = c ? c.p.indexOf(p) + 1 : 1;
    if (p.part) { const u = p.u, [a, z, s] = p.part, S = u.p.filter(x => x.from - u.from < z && x.to - u.from > a); return `${q(s)} is stored in ${S.length} pieces. This is the ${nth(S.indexOf(p) + 1)}, number <b>${p.id}</b>.`; }
    const head = `${q(short(p.name))} is number <b>${p.id}</b>`; if (n > 1) return `${head}. It is the ${nth(k)} of ${n} pieces in ${c.s.length > 14 ? 'this word' : `“${esc(c.s)}”`}.`;
    if (p.id < 256) return `${head}. Every letter and mark is on the list, so any text can be cut.`; if (p.id < 1256) return `${head}. It is so common that it was the ${nth(p.id - 255)} piece ever joined.`; if (c?.word) return p.space ? `${head}, a whole word. The notch is the space before it.` : `${head}. It is common enough to stay whole.`; return `${head} on the list.`;
  };
  const speak = html => { say.innerHTML = html; say.classList.remove('off'); clearTimeout(later); later = setTimeout(() => { aloud.textContent = say.textContent; }, 700); }, hush = () => say.classList.add('off'), tell = () => speak(picked >= 0 && P[picked] ? fact(P[picked]) : story());

  // ---------- touch, keys, typing
  const buttons = () => { // real buttons lie over the pieces, exactly where the pieces come to rest
    const on = tok && !P.some(p => !p.o.t) ? P : []; while (keys.children.length > on.length) keys.lastChild.remove(); while (keys.children.length < on.length) { const b = document.createElement('button'); b.type = 'button'; keys.append(b); }
    const l = lean.v; lean.v = 0; on.forEach((p, i) => { const b = keys.children[i], a = at(p.ox, p.oy, L.h), z = at(p.ox + p.ow, p.oy + L.F, 0), z2 = at(p.ox + p.ow, p.oy + L.F, L.h), x = Math.min(a[0], at(p.ox, p.oy + L.F, L.h)[0]), r = Math.max(z[0], z2[0]); b.style.cssText = `left:${x.toFixed(1)}px;top:${a[1].toFixed(1)}px;width:${(r - x).toFixed(1)}px;height:${(z[1] - a[1]).toFixed(1)}px`; b.dataset.i = i; b.setAttribute('aria-pressed', i === picked); b.setAttribute('aria-label', `${p.blank ? 'space' : p.part ? 'part of ' + p.name : p.name}, number ${p.id}`); }); lean.v = l;
  };
  const poke = () => { if (!L) return; aimAll(); $$('button', keys).forEach((b, i) => b.setAttribute('aria-pressed', i === picked)); if (calm) { snap(); draw(); } go(); };
  const key = e => { const b = e.target.closest?.('.t-keys button'); return b ? +b.dataset.i : -1; };
  keys.addEventListener('click', e => { const i = key(e); if (i < 0) return; touched = true; picked = picked === i ? -1 : i; down = -1; tell(); poke(); });
  keys.addEventListener('pointerdown', e => { down = key(e); poke(); }); const up = () => { if (down >= 0) { down = -1; poke(); } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  if (matchMedia('(hover:hover)').matches) { stage.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const i = key(e); if (i !== over) { over = i; poke(); } if (calm) return; const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; lean.t = (x - .5) * -2; light.t = x; go(); }); stage.addEventListener('pointerleave', () => { over = -1; lean.t = 0; light.t = .28; poke(); }); }
  host.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = +b.dataset.k, L = READY[k][1]; let t = L[turn[k]++ % L.length]; if (t === T?.text) t = L[turn[k]++ % L.length]; input.value = ''; started = true; touched = false; present(t, 620); });
  input.addEventListener('input', () => { started = true; edit(input.value); });
  $('form', host).addEventListener('submit', e => { e.preventDefault(); if (!P.length || !tok) return; if (matchMedia('(hover:none)').matches) input.blur(); if (calm || blade) return; clearTimeout(timer); picked = over = down = -1; P.forEach(p => { p.o.t = 0; }); aimAll(); buttons(); hush(); go(); timer = setTimeout(cut, 520); }); // Enter closes the pieces again and cuts once more

  // ---------- start, sizes, theme
  const size = () => { const w = stage.clientWidth; if (w < 40) return false; W = w; D = Math.min(2, devicePixelRatio || 1); M = {}; delete stage.dataset.h; stage.style.height = ''; return true; };
  const fit = () => { if (!size()) return; if (!T) T = read(READY[0][1][0]); const open = P.length ? P.map(p => p.o.t) : [], was = P; T = read(T.text); L = arrange(T); P = T.list; if (blade) { blade = null; open.fill(1); tell(); } P.forEach((p, i) => born(p, { x: 0, y: 0, w: 0, tx: 0, o: calm && tok ? 1 : was.length === P.length ? open[i] : +(tok && touched) })); aimAll(); snap(); canvas(); buttons(); draw(); };
  const solid = wait => { T = read(T.text); L = arrange(T); P = T.list; P.forEach(p => born(p, { x: p.sx, y: p.y0, w: p.sw, tx: p.st, o: 0 })); aimAll(); snap(); draw(); timer = setTimeout(cut, wait); }; // the list is here: the same slab, now with its real cuts
  const begin = () => { if (!tok || !seen || started || !W) return; started = true; look(); if (calm) { fit(); tell(); } else solid(700); };
  look(); const ro = new ResizeObserver(() => { const w = stage.clientWidth; if (Math.abs(w - W) > .5) fit(); else if (L && cv.height !== Math.round(H * D)) { canvas(); draw(); } }); ro.observe(stage);
  const io = new IntersectionObserver(E => { seen = E[E.length - 1].isIntersecting; if (seen) { begin(); resume(); } else { cancelAnimationFrame(raf); raf = 0; last = 0; } }, { threshold: .35 }); io.observe(stage);
  const wake = () => { if (!document.hidden) resume(); }, paint = () => { look(); P.forEach(p => { p.c = p.tint = tint(p); }); draw(); }; document.addEventListener('visibilitychange', wake); document.addEventListener('themechange', paint);
  document.fonts?.load?.(`720 40px ${fam.split(',')[0]}`).then(() => { if (!dead) fit(); }).catch(() => {}); fit(); hush();
  const slow = setTimeout(() => { say.textContent = 'Getting the list of 50,257 pieces.'; say.classList.remove('off'); }, 2500);
  import('./tokens-data.js').then(async m => { await m.load(); if (dead) return; clearTimeout(slow); tok = m; if (started) { const t = T.text; if (touched) edit(t); else if (calm) { fit(); tell(); } else solid(300); } else begin(); }).catch(() => { clearTimeout(slow); if (!dead) { say.innerHTML = 'The list of pieces did not load. Check your connection, then open this again.'; say.classList.remove('off'); } });
  return { destroy() { dead = true; clearTimeout(slow); clearTimeout(timer); clearTimeout(later); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); document.removeEventListener('visibilitychange', wake); document.removeEventListener('themechange', paint); } };
}
