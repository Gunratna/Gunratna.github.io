// Try it: ID Masking and Bill Reader. Both run in the browser with no server.
import { el, esc, calm, whenSeen, $, $$ } from './util.js';
import { icon } from './icons.js';

const own = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  minus: own('<path d="M5 12h14"/>'),
  differs: own('<path d="M5.500 9.500h13M5.500 14.500h13M15.500 5l-7 14"/>'),
  picture: own('<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><circle cx="8.800" cy="9.800" r="1.500"/><path d="m5 17 4.500-4 3 2.500 3-3L19 16"/>'),
};
let uid = 0;
// timers that all stop together
const clock = () => { const T = new Set(); return { in(ms, fn) { const t = setTimeout(() => { T.delete(t); fn(); }, ms); T.add(t); return t; }, clear() { T.forEach(clearTimeout); T.clear(); } }; };
const watchWidth = (host, root, at = 600) => { const go = w => { if (w) root.classList.toggle('d3-wide', w >= at); }; go(host.clientWidth); const o = new ResizeObserver(L => go(L[L.length - 1].contentRect.width)); o.observe(host); return () => o.disconnect(); };
const seg = (label, names) => `<div class="d3-seg" role="group" aria-label="${label}" data-at="0"><i class="d3-thumb"></i>${names.map(([ic, n], i) => `<button type="button" aria-pressed="${!i}">${ic}<span>${n}</span></button>`).join('')}</div>`;
const segOn = (node, fn) => { const B = $$('button', node); const go = i => { node.dataset.at = i; B.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); }; B.forEach((b, i) => b.addEventListener('click', () => { go(i); fn(i); })); return go; };
const sw = (text) => `<button type="button" class="d3-switch" role="switch" aria-checked="false"><span>${text}</span><i><b></b></i></button>`;
const here = () => (matchMedia('(pointer: coarse)').matches ? 'phone' : 'computer');

/* ------------------------------------------------------------------ finding numbers in text */
const RUN = /\+?\d+(?:(?:[ \u00a0]{1,2}|[ \u00a0]?[-\u2013][ \u00a0]?|\.(?=\d)|[ \u00a0]*\n[ \u00a0]*)\d+)*/g;
const same = (g, n) => g.every(x => x === n);
const kindOf = (g, plus) => { // g = how many digits sit in each group
  const n = g.reduce((a, b) => a + b, 0), key = g.join('-');
  if (plus) return n >= 11 && n <= 13 ? 'plus' : null;
  if (n === 12 && (g.length === 1 || same(g, g[0]) || key === '4-8' || key === '8-4')) return 'id';
  if (n === 16 && (g.length === 1 || same(g, g[0]))) return 'card';
  if (n === 10 && ['10', '5-5', '3-3-4', '4-3-3', '4-6'].includes(key)) return 'phone';
  return null;
};
export function findNumbers(text) {
  const out = [];
  for (const m of text.matchAll(RUN)) {
    const parts = [...m[0].matchAll(/\d+/g)].map(p => ({ s: m.index + p.index, e: m.index + p.index + p[0].length })), plus = m[0][0] === '+';
    const len = a => a.map(p => p.e - p.s), put = (a, kind, pl) => out.push({ kind: kind || 'other', start: a[0].s - (pl ? 1 : 0), end: a[a.length - 1].e, n: len(a).reduce((x, y) => x + y, 0), groups: len(a) });
    const rows = []; parts.forEach((p, i) => { if (i && /\n/.test(text.slice(parts[i - 1].e, p.s))) rows.push([p]); else (rows[rows.length - 1] || (rows.push([]), rows[0])).push(p); });
    const known = rows.some((r, i) => kindOf(len(r), plus && !i)), total = len(parts).reduce((x, y) => x + y, 0);
    // a line break in the middle of a number still counts, unless one of the lines is a full number already
    if (rows.length > 1 && !known && (kindOf(len(parts), plus) || (total === 12 && !plus))) { put(parts, kindOf(len(parts), plus) || 'id', plus); continue; }
    (known || rows.length > 1 ? rows : [parts]).forEach((r, ri) => { let i = 0; const pl = plus && !ri;
      const whole = kindOf(len(r), pl); if (whole || r.length === 1) return put(r, whole, pl);
      // several numbers side by side: split them so that as many groups as possible belong to a full number
      const best = Array(r.length + 1).fill(null); best[r.length] = [0, 0]; for (let a = r.length - 1; a >= 0; a--) { best[a] = [best[a + 1][0], a + 1]; for (let b = r.length; b > a; b--) if (kindOf(len(r.slice(a, b)), pl && !a) && best[b][0] + b - a > best[a][0]) best[a] = [best[b][0] + b - a, b]; }
      if (!best[0][0]) return put(r, null, pl); // one odd number, still being typed
      for (let i = 0; i < r.length; i = best[i][1]) { const c = r.slice(i, best[i][1]), p1 = pl && !i; put(c, kindOf(len(c), p1), p1); } });
  }
  return out.filter(x => x.n >= 4);
}
const why = x => x.kind === 'id' ? '12 digits, so it looks like an ID. The first 8 are covered.' : x.kind === 'plus' ? 'It starts with a plus, so it is a phone number.' : x.n === 11 ? '11 digits. One more and it gets covered.' : x.n === 13 ? '13 digits, one too many for an ID.' : `${x.n} digits, so it is not an ID.`;

/* ------------------------------------------------------------------ finding a number in a picture */
// Looks at real pixels: ink darker than what is around it, joined into marks, then twelve equal marks in a row in groups of four.
const SLACK = .13;
export function findRow(img) {
  const { data: D, width: W, height: H } = img, N = W * H, L = new Uint8Array(N), S = new Float64Array((W + 1) * (H + 1));
  for (let i = 0, p = 0; i < N; i++, p += 4) L[i] = (D[p] * 77 + D[p + 1] * 150 + D[p + 2] * 29) >> 8;
  for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) { r += L[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + r; } }
  const ink = new Uint8Array(N), R = 13;
  for (let y = 0; y < H; y++) { const y0 = Math.max(0, y - R), y1 = Math.min(H, y + R + 1); for (let x = 0; x < W; x++) { const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R + 1), m = S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]; if (L[y * W + x] * (x1 - x0) * (y1 - y0) < m * .74) ink[y * W + x] = 1; } }
  const marks = [], st = new Int32Array(N);
  for (let s = 0; s < N; s++) if (ink[s] === 1) { let k = 0, a = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; st[k++] = s; ink[s] = 2; while (k) { const q = st[--k], x = q % W, y = (q / W) | 0; a++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const z = Y * W + X; if (ink[z] === 1) { ink[z] = 2; st[k++] = z; } } }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, z = Math.max(w, h); if (a > 7 && z > 4 && z < 34 && Math.min(w, h) > 1) marks.push({ x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2, w, h, z }); }
  let best = null;
  for (const a of marks) for (const b of marks) { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (dx <= 0 || Math.abs(dy) > dx * 1.2 || d < a.z * 6.5 || d > a.z * 15 || b.z > a.z * 1.6 || a.z > b.z * 1.6) continue;
    const ux = dx / d, uy = dy / d, row = []; for (const c of marks) { const px = c.x - a.x, py = c.y - a.y, t = px * ux + py * uy, off = Math.abs(py * ux - px * uy); if (off < a.z * .24 && c.z > a.z * .6 && c.z < a.z * 1.65 && t > -a.z * 2.4 && t < d + a.z * 2.4) row.push([t, c, off]); }
    if (row.length !== 12) continue; row.sort((p, q) => p[0] - q[0]); if (row[0][1] !== a || row[11][1] !== b) continue;
    const g = row.slice(1).map((r, i) => r[0] - row[i][0]), sml = [...g].sort((p, q) => p - q), mid = sml[4]; if (!(g[3] > mid * 1.3 && g[7] > mid * 1.3)) continue;
    const pitch = (row[3][0] - row[0][0] + row[7][0] - row[4][0] + row[11][0] - row[8][0]) / 9, wide = (row[11][0] - row[0][0] - pitch * 9) / 2, out = Math.sqrt(row.reduce((q, r, i) => q + (r[0] - row[0][0] - i * pitch - Math.floor(i / 4) * (wide - pitch)) ** 2, 0) / 12) / pitch; if (out > SLACK) continue; // evenly spaced, with two equal wider gaps
    const err = row.reduce((s, r) => s + r[2], 0), score = a.z * 4 - err; if (!best || score > best.score) best = { score, step: pitch, out, angle: Math.atan2(dy, dx), marks: row.map(r => r[1]), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, len: d }; }
  return { row: best, marks };
}

/* ------------------------------------------------------------------ the made-up photos */
const PW = 360, PH = 252;
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const PEOPLE = [
  { id: 'asha', name: 'Asha Demo', digits: '000011112345', desk: ['#6f8791', '#4c616b'], card: '#eef6f2', tint: '#8fd0b4', deep: '#1f6a4f', hair: '#2b2522', skin: '#b97f5c', top: '#e8705a', side: 'left', scene: 'cup' },
  { id: 'ravi', name: 'Ravi Sample', digits: '111100006789', desk: ['#8b8f86', '#62675f'], card: '#fdf1e2', tint: '#f3b56a', deep: '#8a4b10', hair: '#1f1b1a', skin: '#9c6644', top: '#2f6fb5', side: 'right', scene: 'keys' },
  { id: 'lib', name: 'Meera Test', digits: '1234567890', desk: ['#7d8aa0', '#566279'], card: '#eaf2fb', tint: '#8db8ea', deep: '#1c4f8c', hair: '#33231d', skin: '#c48b66', top: '#d9a521', side: 'left', scene: 'book', lib: true },
];
const FONT = 'Flex, "Segoe UI", system-ui, sans-serif';
const put = (g, t, x, y, size, weight, col) => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); };
function face(g, p, x, y, w, h) { g.save(); rr(g, x, y, w, h, 9); g.clip(); g.fillStyle = p.tint; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(x + w * .8, y + h * .15, w * .5, 0, 7); g.fill();
  const cx = x + w / 2; g.fillStyle = p.hair; g.beginPath(); if (p.id === 'ravi') g.ellipse(cx, y + h * .34, w * .25, h * .21, 0, 0, 7); else { g.ellipse(cx, y + h * .44, w * .31, h * .32, 0, 0, 7); } g.fill();
  g.fillStyle = p.top; g.beginPath(); g.ellipse(cx, y + h * 1.06, w * .46, h * .36, 0, 0, 7); g.fill(); g.fillStyle = p.skin; rr(g, cx - w * .09, y + h * .56, w * .18, h * .2, 4); g.fill(); g.beginPath(); g.ellipse(cx, y + h * .46, w * .19, h * .2, 0, 0, 7); g.fill();
  g.fillStyle = p.hair; g.beginPath(); g.ellipse(cx + (p.id === 'ravi' ? 0 : w * .03), y + h * .29, w * .2, h * .085, p.id === 'ravi' ? 0 : -.2, 0, 7); g.fill(); g.restore(); }
function drawPhoto(g, p, tilt, dim, slide = 0, H = PH) {
  const bg = g.createLinearGradient(0, 0, PW, H); bg.addColorStop(0, p.desk[0]); bg.addColorStop(1, p.desk[1]); g.fillStyle = bg; g.fillRect(0, 0, PW, H);
  // things on the desk
  g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
  if (p.scene === 'cup') { g.fillStyle = '#f2f4f5'; g.beginPath(); g.arc(338, 20, 42, 0, 7); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = '#d5dbde'; g.beginPath(); g.arc(338, 20, 33, 0, 7); g.fill(); g.fillStyle = '#6b4630'; g.beginPath(); g.arc(338, 20, 29, 0, 7); g.fill(); g.fillStyle = '#84593f'; g.beginPath(); g.arc(332, 14, 17, 0, 7); g.fill(); }
  if (p.scene === 'keys') { g.translate(22, H - 26); g.rotate(-.5); g.fillStyle = '#e9ecee'; rr(g, -40, -9, 112, 13, 7); g.fill(); g.fillStyle = '#2f6fb5'; rr(g, -40, -9, 34, 13, 7); g.fill(); }
  if (p.scene === 'book') { g.translate(330, H - 16); g.rotate(.22); g.fillStyle = '#d9a521'; rr(g, -46, -40, 120, 90, 6); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = '#f0c95d'; rr(g, -46, -40, 12, 90, 3); g.fill(); }
  g.restore();
  // the card
  const w = 262, h = 166; g.save(); g.translate(PW / 2 + slide, H / 2 + 2); g.rotate(tilt * Math.PI / 180); g.scale(.94, .94); g.save(); g.shadowColor = 'rgba(0,0,0,.42)'; g.shadowBlur = 22; g.shadowOffsetY = 10; g.fillStyle = p.card; rr(g, -w / 2, -h / 2, w, h, 14); g.fill(); g.restore();
  g.save(); rr(g, -w / 2, -h / 2, w, h, 14); g.clip(); g.translate(-w / 2, -h / 2); const flip = p.side === 'right';
  g.globalAlpha = .5; g.fillStyle = p.tint; g.beginPath(); g.arc(flip ? 6 : w - 14, 0, 74, 0, 7); g.fill(); g.globalAlpha = .38; g.beginPath(); g.arc(flip ? 74 : w - 88, -18, 52, 0, 7); g.fill(); g.globalAlpha = 1;
  const fx = flip ? w - 16 - 58 : 16, tx = flip ? 18 : 88; face(g, p, fx, 18, 58, 68);
  put(g, p.lib ? 'Sample library' : 'Sample card', tx, 36, 16, 750, p.deep); put(g, p.name, tx, 60, 15, 650, '#1d2422'); put(g, p.lib ? 'Member since 2024' : 'Born in 1990', tx, 80, 12.5, 500, '#46504c');
  put(g, p.lib ? 'Member number' : 'Number', 18, 112, 12.5, 500, '#46504c');
  g.font = `700 24px ${FONT}`; g.fillStyle = '#161b19'; g.textAlign = 'center'; const G = p.lib ? 5 : 4; [...p.digits].forEach((c, i) => g.fillText(c, 25.500 + i * 16 + Math.floor(i / G) * 11, 143)); g.restore();
  const shine = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); shine.addColorStop(0, 'rgba(255,255,255,.26)'); shine.addColorStop(.35, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(20,30,40,.09)'); g.fillStyle = shine; rr(g, -w / 2, -h / 2, w, h, 14); g.fill(); g.restore();
  const v = g.createRadialGradient(PW * .42, H * .4, 60, PW / 2, H / 2, 240); v.addColorStop(0, 'rgba(8,12,18,0)'); v.addColorStop(1, 'rgba(8,12,18,.34)'); g.fillStyle = v; g.fillRect(0, 0, PW, H);
  if (dim > .01) { const k = g.createLinearGradient(0, 0, PW, H * .6); k.addColorStop(0, `rgba(6,9,16,${.38 * dim})`); k.addColorStop(1, `rgba(6,9,16,${.74 * dim})`); g.fillStyle = k; g.fillRect(0, 0, PW, H); }
}

/* ------------------------------------------------------------------ demo: ID Masking */
const START = 'My ID is 0000 1111 2345. Call me on 12345 67890 about order 20417.';
const TRY = [ // [name, before, the number, after]
  ['Spaces', 'My ID is ', '0000 1111 2345', '.'], ['Dashes', 'ID number: ', '0000-1111-2345', ''], ['Two lines', 'It is on the form as ', '0000 1111\n2345', ', near the top.'],
  ['Phone', 'Please call me on ', '12345 67890', '.'], ['+91 phone', 'My number is ', '+91 12345 67890', '.'], ['Bank card', 'I paid with ', '0000 1111 2222 3333', '.'],
];
function ids(host) {
  const id = 'd3i' + ++uid, t = clock(), type = clock();
  const root = el(`<div class="d3-root" data-hue="pink">
    ${seg('Where the number is', [[icon('chat'), 'In a message'], [I.picture, 'On a photo']])}
    <div class="d3-view" data-v="0">
      <div class="d3-win d3-chat">
        <div class="d3-bar"><span class="d3-av">AD</span><span class="d3-who"><b>Asha Demo</b><small>gets the safe version</small></span><button type="button" class="d3-mini" data-a="reset">${icon('again')}<span>Reset</span></button></div>
        <div class="d3-thread"></div>
        <div class="d3-why"></div>
        <div class="d3-write"><p class="d3-lab" id="${id}h">Try one</p><div class="d3-chips" role="group" aria-labelledby="${id}h">${TRY.map((x, i) => `<button type="button" class="d3-chip" data-i="${i}">${x[0]}</button>`).join('')}</div>
          <label class="d3-lab d3-l2" for="${id}t">Or write your own</label>
          <div class="d3-box"><div class="d3-grow"><div class="d3-mirror" aria-hidden="true"></div><textarea id="${id}t" rows="1" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" maxlength="240" placeholder="Type a message"></textarea></div><button type="button" class="d3-send" aria-label="Send the safe message">${icon('send')}</button></div>
          <p class="d3-priv">${icon('shield')}<span>Nothing you type leaves your ${here()}. Please don't type a real ID number.</span></p>
        </div>
      </div>
      <div class="d3-more">${sw('Show what it looks for')}<div class="d3-shape" hidden></div></div>
      <p class="d3-foot">Really runs in your browser. The real one finds the number on scanned pages, with trained vision models.</p>
    </div>
    <div class="d3-view" data-v="1" hidden>
      <div class="d3-win d3-photo">
        <div class="d3-stage"><canvas class="d3-cv" role="img" aria-label="A made-up card with a 12 digit number, lying on a desk"></canvas></div>
        <div class="d3-side">
          <p class="d3-found" aria-live="polite"></p>
          <div class="d3-slide"><div class="d3-slab"><label for="${id}r">Tilt the photo</label><output></output></div><div class="d3-range"><i class="d3-tick"></i><i class="d3-track"></i><i class="d3-knob"></i><input id="${id}r" type="range" min="-32" max="32" step="1" value="-8"></div></div>
          <div class="d3-acts"><button type="button" class="btn hue d3-cover">${icon('lock')}<span>Cover the number</span></button></div>
          <div class="d3-strip" role="group" aria-label="Pick a photo">${PEOPLE.map((p, i) => `<button type="button" aria-pressed="${!i}" aria-label="Photo ${i + 1}, ${p.lib ? 'a library card' : 'a card for ' + p.name}"><canvas></canvas></button>`).join('')}<button type="button" class="d3-dim" aria-pressed="false">${icon('moon')}<span>Dim light</span></button></div>
        </div>
      </div>
      <div class="d3-more">${sw('Show what it looks for')}<p class="d3-say" hidden></p></div>
      <p class="d3-foot">Really runs in your browser, on a card drawn for this page. It looks at the picture itself each time you move it. The real one uses trained vision models on scans.</p>
    </div>
    <p class="sr" aria-live="polite"></p></div>`);
  host.append(root);
  const V = $$('.d3-view', root), stopW = watchWidth(host, root), live = $('.sr', root);
  let hush = 0; const tell = s => { clearTimeout(hush); hush = t.in(700, () => { if (live.textContent !== s) live.textContent = s; }); };

  /* message */
  const ta = $('textarea', V[0]), thread = $('.d3-thread', V[0]), whyBox = $('.d3-why', V[0]), mirror = $('.d3-mirror', V[0]), shape = $('.d3-shape', V[0]), look = $('.d3-switch', V[0]), send = $('.d3-send', V[0]);
  let sent = [], seen = new Set(), busy = false, open = false;
  const HELLO = 'Hi, send me your ID and I will find your file.';
  const safeHtml = (text, items, fresh = new Set()) => { let h = '', at = 0; for (const x of items) { h += esc(text.slice(at, x.start)); const raw = text.slice(x.start, x.end); if (x.kind === 'id') { let k = 0; h += `<span class="d3-num d3-id"><span class="sr">a number ending in ${raw.replace(/\D/g, '').slice(8)}</span><span aria-hidden="true">${raw.split(/(\s*\n\s*)/).map(part => /\n/.test(part) ? '\n' : `<span class="d3-nw">${[...part].map(c => { if (!/\d/.test(c)) return `<span class="d3-gap">${/\s/.test(c) ? '' : esc(c)}</span>`; const n = k++; return n < 8 ? `<span class="d3-d${fresh.has(x.key) ? ' d3-new' : ''}" style="--i:${n}">${fresh.has(x.key) ? c : '\u00a0'}<i></i></span>` : c; }).join('')}</span>`).join('')}</span></span>`; } else h += `<span class="d3-num d3-nw">${esc(raw).replace(/\n/g, '<br>')}</span>`; at = x.end; } return h + esc(text.slice(at)); };
  const current = items => { const c = ta.selectionStart ?? ta.value.length; return document.activeElement === ta && items.find(x => c >= x.start && c <= x.end) || items.find(x => x.kind === 'id') || items[items.length - 1]; };
  const drawShape = items => { const x = current(items), D = x ? ta.value.slice(x.start, x.end).replace(/\D/g, '') : '', isId = x?.kind === 'id'; shape.innerHTML = `<div class="d3-slots${isId ? ' d3-full' : ''}" aria-hidden="true">${Array.from({ length: Math.max(3, Math.min(4, Math.ceil(D.length / 4))) }, (_, g) => `<span>${[0, 1, 2, 3].map(i => { const n = g * 4 + i, c = D[n]; return `<i class="${c === undefined ? (n > 11 ? 'd3-none' : '') : n > 11 ? 'd3-over' : isId && n < 8 ? 'd3-hid' : 'd3-has'}">${c === undefined || (isId && n < 8) ? '' : c}</i>`; }).join('')}</span>`).join('')}</div><p>${x ? (isId ? 'Twelve digits, so it is covered. The last four stay, so people can still match the file.' : x.kind === 'plus' ? 'A plus in front means a phone number, so it is left alone.' : `This one has ${x.n} digits. It has to be exactly twelve.`) : 'It looks for exactly twelve digits.'}</p><ul><li>${icon('check')}Spaces, dashes and line breaks in between are fine</li><li>${icon('x')}One digit more or less, and it is left alone</li></ul>`; };
  const draw = () => {
    const text = ta.value, items = findNumbers(text), count = {}; items.forEach(x => { const d = x.kind + text.slice(x.start, x.end).replace(/\D/g, ''); count[d] = (count[d] || 0) + 1; x.key = d + count[d]; });
    const fresh = new Set(calm ? [] : items.filter(x => x.kind === 'id' && !seen.has(x.key)).map(x => x.key)); seen = new Set(items.map(x => x.key)); if (fresh.size) t.in(760, () => { $$('.d3-new', thread).forEach(n => { n.classList.remove('d3-new'); n.firstChild.data = '\u00a0'; }); });
    thread.innerHTML = `<div class="d3-b d3-it">${HELLO}</div>` + sent.map(s => s.typing ? '<div class="d3-b d3-it d3-dots" aria-label="Asha is typing"><i></i><i></i><i></i></div>' : `<div class="d3-b ${s.me ? 'd3-me' : 'd3-it d3-in'}">${s.html}</div>`).join('') + (text.trim() ? `<div class="d3-b d3-me d3-live">${safeHtml(text, items, fresh)}</div><p class="d3-stat">Not sent yet</p>` : '');
    whyBox.innerHTML = items.slice(0, 4).map(x => `<div class="d3-r${x.kind === 'id' ? ' d3-on' : ''}"><span class="d3-ri">${icon(x.kind === 'id' ? 'lock' : 'eye')}</span><p><b>${x.kind === 'id' ? 'Ends in ' + esc(text.slice(x.start, x.end).replace(/\D/g, '').slice(8)) : esc(text.slice(x.start, x.end).replace(/\s+/g, ' '))}</b> ${why(x)}</p></div>`).join('') || `<div class="d3-r"><span class="d3-ri">${icon('eye')}</span><p>${text.trim() ? 'No long number in this message, so nothing is covered.' : busy ? 'Only the safe version was sent.' : sent.length ? 'That is all Asha needed. Try another one.' : 'Pick a number below, or write your own message.'}</p></div>`;
    let h = '', at = 0; for (const x of items) { h += esc(text.slice(at, x.start)) + `<mark class="${x.kind === 'id' ? 'd3-hit' : 'd3-miss'}">${esc(text.slice(x.start, x.end))}</mark>`; at = x.end; } mirror.innerHTML = h + esc(text.slice(at)) + '\u200b';
    send.disabled = !text.trim() || busy; if (open) drawShape(items); tell(items.map(why).join(' ') || 'Nothing covered.');
    return items;
  };
  const write = (a, n, b) => { type.clear(); $$('.d3-chip', V[0]).forEach(c => c.classList.remove('d3-sel')); if (calm) { ta.value = a + n + b; draw(); return; } let i = 0; ta.value = a; seen = new Set(); draw(); const go = () => { i++; ta.value = a + n.slice(0, i) + (i >= n.length ? b : ''); draw(); if (i < n.length) type.in(34, go); }; type.in(60, go); };
  ta.value = START; seen = new Set(findNumbers(START).map(x => x.kind + START.slice(x.start, x.end).replace(/\D/g, '') + 1)); draw();
  ta.addEventListener('input', () => { type.clear(); $$('.d3-sel', V[0]).forEach(c => c.classList.remove('d3-sel')); draw(); });
  ['keyup', 'click'].forEach(e => ta.addEventListener(e, () => { if (open) drawShape(findNumbers(ta.value)); }));
  $$('.d3-chip', V[0]).forEach(c => c.addEventListener('click', () => { write(...TRY[c.dataset.i].slice(1)); c.classList.add('d3-sel'); }));
  look.addEventListener('click', () => { open = !open; look.setAttribute('aria-checked', open); V[0].classList.toggle('d3-looking', open); shape.hidden = !open; drawShape(findNumbers(ta.value)); });
  const doSend = () => { if (!ta.value.trim() || busy) return; type.clear(); const text = ta.value.trim(), items = findNumbers(text), I4 = items.filter(x => x.kind === 'id').map(x => text.slice(x.start, x.end).replace(/\D/g, '').slice(8)); sent = [{ me: true, html: safeHtml(text, items) }]; busy = true; ta.value = ''; draw(); $$('.d3-sel', V[0]).forEach(c => c.classList.remove('d3-sel'));
    const reply = I4.length ? `Thanks. I found the file${I4.length > 1 ? 's' : ''} ending in ${I4.join(' and ')}.` : items.some(x => x.kind === 'card') ? 'Got it. Please don\'t send a card number in a chat.' : items.some(x => x.kind === 'phone' || x.kind === 'plus') ? 'Thanks, I will call you.' : 'Thanks, got it.';
    t.in(500, () => { sent = [sent[0], { typing: true }]; draw(); }); t.in(calm ? 600 : 1500, () => { sent = [sent[0], { html: esc(reply) }]; busy = false; draw(); tell('Asha says: ' + reply); }); };
  send.addEventListener('click', doSend); ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && here() === 'computer') { e.preventDefault(); doSend(); } });
  $('[data-a=reset]', V[0]).addEventListener('click', () => { t.clear(); type.clear(); busy = false; sent = []; seen = new Set(); ta.value = START; $$('.d3-sel', V[0]).forEach(c => c.classList.remove('d3-sel')); draw(); });

  // the first time it is on screen, show the covering happen once
  let shown = calm; const stopSeen = whenSeen(thread, on => { if (on && !shown) { shown = true; if (ta.value === START && !sent.length) { seen = new Set(); draw(); } } }, .6);

  /* photo */
  const cv = $('.d3-cv', V[1]), g = cv.getContext('2d'), eyeC = document.createElement('canvas'); eyeC.width = PW; eyeC.height = PH; const eg = eyeC.getContext('2d', { willReadFrequently: true });
  const range = $('input[type=range]', V[1]), knob = $('.d3-knob', V[1]), out = $('output', V[1]), found = $('.d3-found', V[1]), coverBtn = $('.d3-cover', V[1]), strip = $$('.d3-strip button:not(.d3-dim)', V[1]), dimB = $('.d3-dim', V[1]), look2 = $('.d3-switch', V[1]), say = $('.d3-say', V[1]);
  const s = { who: 0, tilt: -20, to: -8, dim: 0, dimTo: 0, slide: 0, on: false, at: 0, cov: Array(8).fill(0), fr: null, frA: 0, see: false, raf: 0, last: 0, res: null };
  const pink = () => (getComputedStyle(root).getPropertyValue('--d3-frame') || '#ff8fc4').trim();
  const paint = now => { const dt = Math.min(50, now - s.last || 16); s.last = now; const p = PEOPLE[s.who], k = calm ? 1 : 1 - Math.exp(-dt / 70); s.tilt += (s.to - s.tilt) * k; s.dim += (s.dimTo - s.dim) * k; s.slide += (0 - s.slide) * k; if (Math.abs(s.to - s.tilt) < .04) s.tilt = s.to; if (Math.abs(s.slide) < .3) s.slide = 0; if (Math.abs(s.dimTo - s.dim) < .01) s.dim = s.dimTo;
    const cw = cv.clientWidth || PW, H = Math.round(Math.max(PH, Math.min(440, PW * (cv.clientHeight || 0) / cw))); if (eyeC.height !== H) eyeC.height = H; drawPhoto(eg, p, s.tilt, s.dim, s.slide, H); const res = s.res = findRow(eg.getImageData(0, 0, PW, H)), row = res.row;
    const wpx = Math.round(cw * Math.min(3, devicePixelRatio || 1)), hpx = Math.round(wpx * H / PW); if (cv.width !== wpx || cv.height !== hpx) { cv.width = wpx; cv.height = hpx; } const z = cv.width / PW; g.setTransform(z, 0, 0, z, 0, 0); drawPhoto(g, p, s.tilt, s.dim, s.slide, H);
    let moving = s.tilt !== s.to || s.slide !== 0 || s.dim !== s.dimTo;
    if (s.see) { const inRow = new Set(row?.marks), A = row ? row.angle : s.tilt * Math.PI / 180, c = Math.cos(A), n = Math.abs(Math.sin(A)), q = c * c - n * n; g.fillStyle = 'rgba(20,28,34,.24)'; // the marks it looked at and left, turned with the card
      for (const m of res.marks) if (!inRow.has(m) && m.z < 24) { const w = Math.max(2.2, Math.min(m.z, (m.w * c - m.h * n) / q)) + 1, h = Math.max(4, Math.min(m.z, (m.h * c - m.w * n) / q)) + 1.6; g.save(); g.translate(m.x, m.y); g.rotate(A); rr(g, -w / 2, -h / 2, w, h, 1.6); g.fill(); g.restore(); } }
    s.frA += ((row ? 1 : 0) - s.frA) * (calm ? 1 : k); if (Math.abs((row ? 1 : 0) - s.frA) > .01) moving = true; else s.frA = row ? 1 : 0;
    if (row) { const goal = { x: row.x, y: row.y, a: row.angle, l: row.len, s: row.step }; if (!s.fr || calm || s.at) s.fr = goal; else { const q = 1 - Math.exp(-dt / 60); for (const n in goal) { s.fr[n] += (goal[n] - s.fr[n]) * q; } if (Math.hypot(goal.x - s.fr.x, goal.y - s.fr.y) + Math.abs(goal.a - s.fr.a) * 60 > .2) moving = true; else s.fr = goal; }
      const f = s.fr, hw = f.l / 2 + f.s * .85, hh = f.s * .98, c = pink(); g.save(); g.translate(f.x, f.y); g.rotate(f.a); const grow = 1 + (1 - s.frA) * .25; g.scale(grow, grow); g.globalAlpha = s.frA;
      if (s.see) { g.restore(); g.save(); g.strokeStyle = c; g.lineWidth = 1.8; for (const m of row.marks) { g.save(); g.translate(m.x, m.y); g.rotate(f.a); rr(g, -f.s * .46, -f.s * .66, f.s * .92, f.s * 1.32, 3); g.stroke(); g.restore(); } g.translate(f.x, f.y); g.rotate(f.a); }
      rr(g, -hw, -hh, hw * 2, hh * 2, 8); g.strokeStyle = 'rgba(10,14,20,.45)'; g.lineWidth = 5; g.stroke(); g.strokeStyle = c; g.lineWidth = 2.8; g.stroke(); g.restore();
      if (s.at) { row.marks.slice(0, 8).forEach((m, i) => { const due = now - s.at - i * 60, u = s.on ? (calm ? 1 : Math.max(0, Math.min(1, due / 240))) : 0; if (u < 1) moving = moving || s.on; if (!u) return; const e = 1 - (1 - u) ** 3, pop = .5 + e * .5 + Math.sin(u * Math.PI) * .16; g.save(); g.translate(m.x, m.y); g.rotate(row.angle); g.translate(0, (1 - e) * -row.step * 1.6); g.scale(pop, pop); g.globalAlpha = Math.min(1, u * 3); g.fillStyle = '#17181b'; rr(g, -row.step * .47, -row.step * .72, row.step * .94, row.step * 1.44, row.step * .3); g.fill(); g.restore(); }); }
    } else s.fr = null;
    facts(row); if (moving) s.raf = requestAnimationFrame(paint); else { s.raf = 0; s.last = 0; } };
  const kick = () => { if (!s.raf && !V[1].hidden) s.raf = requestAnimationFrame(paint); };
  let was = ''; const facts = row => { const deg = row ? Math.round(row.angle * 180 / Math.PI) : 0; out.textContent = Math.abs(s.to) < 1 ? 'Straight' : `${Math.abs(s.to)}° ${s.to < 0 ? 'left' : 'right'}`; const h = !row ? `<span class="d3-ri">${icon('eye')}</span><span><b>No ID number here</b>${PEOPLE[s.who].lib ? 'Ten digits, so it is left alone.' : 'It looks for twelve digits in a row.'}</span>` : s.on ? `<span class="d3-ri d3-ro">${icon('lock')}</span><span><b>Safe to share</b>Eight covered, the last four stay.</span>` : `<span class="d3-ri d3-ro">${icon('scan')}</span><span><b>Found the number</b>Tilt the photo. The frame stays on it.</span>`; if (h !== was) { was = h; found.innerHTML = h; coverBtn.disabled = !row && !s.on; } if (s.see) { const n = s.res.marks.length - (row ? 12 : 0), msg = row ? `Twelve marks of the same height, in one row, in groups of four. It measured a tilt of ${Math.abs(deg)}°, and left the other ${n} marks alone.` : `It looked at ${n} marks. No twelve of them sit in one row in groups of four, so nothing is covered.`; if (say.textContent !== msg) say.textContent = msg; } };
  const setTilt = v => { s.to = Math.max(-32, Math.min(32, Math.round(v))); range.value = s.to; knob.style.left = (s.to + 32) / 64 * 100 + '%'; kick(); };
  range.addEventListener('input', () => setTilt(+range.value));
  let drag = null; const stage = $('.d3-stage', V[1]); stage.addEventListener('pointerdown', e => { drag = [e.clientX, s.to]; stage.setPointerCapture?.(e.pointerId); }); stage.addEventListener('pointermove', e => { if (drag) setTilt(drag[1] + (e.clientX - drag[0]) * .22); }); ['pointerup', 'pointercancel'].forEach(n => stage.addEventListener(n, () => { drag = null; }));
  const setCover = on => { s.on = on; s.at = on ? (performance.now() || 1) : 0; coverBtn.innerHTML = on ? `${icon('eye')}<span>Show it again</span>` : `${icon('lock')}<span>Cover the number</span>`; coverBtn.classList.toggle('hue', !on); coverBtn.classList.toggle('soft', on); kick(); };
  coverBtn.addEventListener('click', () => setCover(!s.on));
  strip.forEach((b, i) => b.addEventListener('click', () => { if (s.who === i) return; s.who = i; s.slide = calm ? 0 : PW * .9; s.fr = null; s.frA = 0; strip.forEach((q, k) => q.setAttribute('aria-pressed', k === i)); cv.setAttribute('aria-label', PEOPLE[i].lib ? 'A made-up library card with a ten digit number, lying on a desk' : 'A made-up card with a 12 digit number, lying on a desk'); setCover(false); }));
  dimB.addEventListener('click', () => { s.dimTo = s.dimTo ? 0 : 1; dimB.setAttribute('aria-pressed', !!s.dimTo); kick(); });
  look2.addEventListener('click', () => { s.see = !s.see; look2.setAttribute('aria-checked', s.see); say.hidden = !s.see; kick(); });
  const thumbs = () => strip.forEach((b, i) => { const c = $('canvas', b); c.width = 216; c.height = 152; const q = c.getContext('2d'); q.setTransform(.6, 0, 0, .6, 0, 0); drawPhoto(q, PEOPLE[i], [-8, 6, -4][i], 0); });
  const again = new ResizeObserver(() => kick()); again.observe(cv);
  document.fonts?.load?.(`700 24px Flex`).then(() => { thumbs(); kick(); }).catch(() => {}); 
  segOn($('.d3-seg', root), i => { V.forEach((v, k) => { v.hidden = k !== i; }); if (i) { setTilt(s.to); thumbs(); s.raf = 0; kick(); } });
  return { destroy() { t.clear(); type.clear(); stopSeen(); stopW(); again.disconnect(); cancelAnimationFrame(s.raf); root.remove(); } };
}

/* ------------------------------------------------------------------ demo: Bill Reader */
const money = n => n.toLocaleString('en-IN');
const PARTS = [['Two digits', /^\d{2}$/, 2], ['Ten letters and numbers', /^[A-Z]{5}\d{4}[A-Z]$/, 10], ['One letter or number', /^[A-Z\d]$/, 1], ['Always a Z', /^Z$/, 1], ['One last check', /^[A-Z\d]$/, 1]];
const FIND = { gst: /\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/, no: /\b[A-Z]{2}-\d{4}\b/, date: /\b\d{2}\/\d{2}\/\d{4}\b/, items: /Items total ([\d,]+)/, tax: /GST 18% ([\d,]+)/, total: /Total to pay Rs ([\d,]+)/, shop: /^[^\n]+/ };
const NAMES = { shop: 'Shop', no: 'Bill number', gst: 'Tax number', date: 'Date', items: 'Items', tax: 'Tax', total: 'Total' };
const HOW = { shop: 'It takes the first line', no: 'Two letters, a dash, four digits', gst: 'Fifteen letters and digits in a fixed order', date: 'Two digits, two digits, then a year', items: 'The number after the words Items total', tax: 'The number after GST 18%', total: 'The number after Total to pay' };
const ORDER = ['shop', 'no', 'gst', 'date', 'items', 'tax', 'total'];
function bills(host) {
  const t = clock(), base = { items: 1000, tax: 180, total: 1180 }; let now = { ...base }, sel = '', phase = 'ready', mode = 0, pat = false, swap = false, caught = new Set();
  const w = (s, l) => s.split(' ').map(x => `<span class="d3-w" style="--l:${l}">${x}</span>`).join(' '), hit = (k, v, l) => `<button type="button" class="d3-f" data-k="${k}" style="--l:${l};--n:${ORDER.indexOf(k)}" aria-label="${NAMES[k]}, ${v}" tabindex="-1"><span>${v}</span></button>`;
  const root = el(`<div class="d3-root" data-hue="lime">
    ${seg('What to do', [[icon('scan'), 'Read the bill'], [icon('swap'), 'Try to fool it']])}
    <div class="d3-two">
      <div class="d3-cam" data-phase="ready"><div class="d3-lens"><i class="d3-cn"></i><i class="d3-cn"></i><i class="d3-cn"></i><i class="d3-cn"></i>
        <div class="d3-bill"><div class="d3-beam"><i></i></div>
          <div class="d3-top"><div>${hit('shop', 'Sample Stores', 0)}<p>${w('12 Example Road', 1)}</p></div><div class="d3-tr"><p>${w('Bill', 0)} ${hit('no', 'SS-1042', 0)}</p><p>${hit('date', '12/03/2026', 1)}</p></div></div>
          <p class="d3-gst">${w('Tax no.', 2)} ${hit('gst', '00DEMOS1234A1Z5', 2)}</p>
          <dl class="d3-items">${[['Notebooks', '4 x 120', '480'], ['Pens, box', '2 x 110', '220'], ['Desk lamp', '1 x 300', '300']].map((r, i) => `<div><dt>${w(r[0], 3 + i)}</dt><dd>${w(r[1], 3 + i)}</dd><dd>${w(r[2], 3 + i)}</dd></div>`).join('')}</dl>
          <dl class="d3-sum"><div><dt>${w('Items total', 6)}</dt><dd>${hit('items', '1,000', 6)}</dd></div><div><dt>${w('GST 18%', 7)}</dt><dd>${hit('tax', '180', 7)}</dd></div><div class="d3-tot"><dt>${w('Total to pay', 8)}</dt><dd>${w('Rs', 8)} ${hit('total', '1,180', 8)}</dd></div></dl>
        </div><i class="d3-flash"></i></div>
        <div class="d3-shut"><p aria-live="polite"></p><button type="button" class="d3-go" aria-label="Take the photo and read the bill"><i></i></button><button type="button" class="d3-mini d3-redo" hidden>${icon('again')}<span>Read again</span></button></div></div>
      <div class="d3-right">
        <div class="d3-pane" data-m="0"><ul class="d3-cells">${ORDER.map(k => `<li data-k="${k}"><button type="button" class="d3-cell" data-k="${k}" aria-pressed="false" disabled><small>${NAMES[k]}</small><b></b></button>${k === 'gst' ? `<button type="button" class="d3-pbtn" aria-expanded="false" disabled>Show the pattern</button>` : ''}</li>${k === 'gst' ? '<li class="d3-pat" hidden></li>' : ''}`).join('')}</ul></div>
        <div class="d3-pane" data-m="1" hidden>
          <div class="d3-steps">${['tax', 'total'].map(k => `<div class="d3-step" data-k="${k}"><span>${NAMES[k]}</span><div><button type="button" data-d="-10" aria-label="${NAMES[k]} down by ten">${I.minus}</button><b></b><button type="button" data-d="10" aria-label="${NAMES[k]} up by ten">${icon('plus')}</button></div></div>`).join('')}</div>
          <div class="d3-res" aria-live="polite"></div>
          <div class="d3-tricks"><p></p>${[['tax', 'Change only the tax'], ['total', 'Change only the total'], ['both', 'Change both, so the sum works']].map(x => `<button type="button" data-t="${x[0]}"><i>${icon('check')}</i><span>${x[1]}</span></button>`).join('')}</div>
        </div>
      </div>
    </div>
    <p class="d3-foot">The photo is a replay with a made-up bill. The patterns and the sum check really run in your browser.</p></div>`);
  host.append(root); const stopW = watchWidth(host, root);
  const cam = $('.d3-cam', root), bill = $('.d3-bill', root), note = $('.d3-shut p', root), go = $('.d3-go', root), redo = $('.d3-redo', root), cells = $$('.d3-cell', root), hits = $$('.d3-f', bill), panes = $$('.d3-pane', root), patBox = $('.d3-pat', root), pbtn = $('.d3-pbtn', root), res = $('.d3-res', root), redoText = $('span', redo);
  const textOf = () => `Sample Stores\n12 Example Road\nBill ${'SS-1042'} 12/03/2026\nTax no. 00DEMOS1234A1Z5\nItems total ${money(now.items)}\nGST 18% ${money(now.tax)}\nTotal to pay Rs ${money(now.total)}`;
  const read = () => { const T = textOf(); return Object.fromEntries(ORDER.map(k => { const m = T.match(FIND[k]); return [k, m ? m[1] || m[0] : '']; })); };
  const setPhase = p => { phase = p; cam.dataset.phase = p; };
  const pick = k => { sel = k; root.classList.toggle('d3-picked', !!k); cells.forEach(c => { c.setAttribute('aria-pressed', c.dataset.k === k); c.parentNode.classList.toggle('d3-sel', c.dataset.k === k); }); hits.forEach(h => { h.classList.remove('d3-lit'); if (h.dataset.k === k) { void h.offsetWidth; h.classList.add('d3-lit'); } }); if (k !== 'gst' && pat) showPat(false); note.innerHTML = k ? HOW[k] : `${icon('check')}7 details found`; };
  const fill = (k, v) => { const c = cells.find(x => x.dataset.k === k); $('b', c).textContent = v; c.disabled = false; c.classList.add('d3-got'); if (k === 'gst') pbtn.disabled = false; hits.forEach(h => { if (h.dataset.k === k) { h.classList.add('d3-got'); h.tabIndex = 0; } }); };
  const blank = () => { t.clear(); sel = ''; showPat(false); root.classList.remove('d3-picked'); cells.forEach(c => { c.disabled = true; c.classList.remove('d3-got'); c.setAttribute('aria-pressed', false); c.parentNode.classList.remove('d3-sel'); $('b', c).textContent = ''; }); pbtn.disabled = true; hits.forEach(h => { h.classList.remove('d3-got', 'd3-lit', 'd3-bad'); h.tabIndex = -1; }); setPhase('ready'); note.textContent = 'Press to read the bill'; go.hidden = false; redo.hidden = true; };
  const finish = () => { const got = read(); ORDER.forEach(k => fill(k, got[k])); setPhase('done'); go.hidden = true; redo.hidden = false; redoText.textContent = 'Read again'; pick(''); };
  const run = () => { blank(); if (calm) return finish(); const got = read(); go.hidden = true; setPhase('read'); note.textContent = 'Reading every word'; t.in(1250, () => { setPhase('keep'); note.textContent = 'Keeping the seven that matter'; }); ORDER.forEach((k, i) => t.in(1350 + i * 150, () => fill(k, got[k]))); t.in(1350 + 7 * 150 + 200, finish); };
  const showPat = on => { pat = on; pbtn.setAttribute('aria-expanded', on); pbtn.textContent = on ? 'Hide the pattern' : 'Show the pattern'; patBox.hidden = !on; root.classList.toggle('d3-patting', on); if (on) { swap = false; drawPat(); } };
  const drawPat = () => { const code = swap ? '0ODEMOS1234A1Z5' : '00DEMOS1234A1Z5'; let at = 0; const P = PARTS.map(([name, re, n]) => { const s = code.slice(at, at + n); at += n; return { name, s, ok: re.test(s) }; }), all = P.every(p => p.ok);
    patBox.innerHTML = `<div class="d3-code" aria-label="${code}">${P.map((p, i) => `<span class="d3-pt${p.ok ? '' : ' d3-off'}" style="flex-grow:${p.s.length}">${[...p.s].map((c, j) => `<i${!p.ok && !/\d/.test(c) ? ' class="d3-odd"' : ''}>${c}</i>`).join('')}</span>`).join('')}</div><ol>${P.map((p, i) => `<li class="${p.ok ? '' : 'd3-off'}"><span>${esc(p.s)}</span>${p.ok ? p.name : 'O is a letter, not a digit'}${icon(p.ok ? 'check' : 'x')}</li>`).join('')}</ol><p class="d3-vd ${all ? '' : 'd3-off'}">${all ? 'All five parts fit, so this is a tax number.' : 'One part does not fit, so it is not taken.'}</p><button type="button" class="btn soft small">${all ? 'Swap a zero for the letter O' : 'Put the zero back'}</button>`; $('button', patBox).addEventListener('click', () => { swap = !swap; drawPat(); }); };
  go.addEventListener('click', run); redo.addEventListener('click', () => { if (mode) { set(base.tax, base.total); $('.d3-step button', root).focus({ preventScroll: true }); } else run(); });
  cells.forEach(c => c.addEventListener('click', () => pick(sel === c.dataset.k ? '' : c.dataset.k)));
  hits.forEach(h => h.addEventListener('click', () => { if (phase === 'done' && !mode) pick(sel === h.dataset.k ? '' : h.dataset.k); }));
  pbtn.addEventListener('click', () => { if (!pat) { pick('gst'); showPat(true); } else showPat(false); });

  /* try to fool it */
  const check = () => { const { items, tax, total } = now, due = Math.round(items * .18), sum = items + tax, rate = tax === due, adds = sum === total; if (rate && adds) return { ok: true, bad: [], say: `Items and tax come to ${money(sum)}, and so does the total. Now try to fool it.` };
    if (adds) return { bad: ['tax'], trick: 'both', say: `The sum works, but 18% of ${money(items)} is ${money(due)}. A person should look.` };
    return { bad: rate ? ['total'] : items + due === total ? ['tax'] : ['tax', 'total'], trick: rate ? 'total' : items + due === total ? 'tax' : '', say: `Items and tax come to ${money(sum)}. The bill says ${money(total)}. A person should look.` }; };
  const showNum = (k, dir) => { const v = money(now[k]); [$(`.d3-step[data-k=${k}] b`, root), $(`.d3-f[data-k=${k}]`, bill)].forEach(n => { n.innerHTML = `<span${dir && !calm ? ` class="${dir > 0 ? 'd3-ru' : 'd3-rd'}"` : ''}>${v}</span>`; }); $(`.d3-f[data-k=${k}]`, bill).setAttribute('aria-label', `${NAMES[k]}, ${v}`); };
  const judge = () => { const c = check(); if (c.trick) caught.add(c.trick); res.className = 'd3-res ' + (c.ok ? 'd3-good' : 'd3-wrong'); res.innerHTML = `<div class="d3-eq"><span>${money(now.items)}<small>Items</small></span><em>+</em><span class="${c.bad.includes('tax') ? 'd3-x' : ''}">${money(now.tax)}<small>Tax</small></span><em>${now.items + now.tax === now.total ? '=' : I.differs}</em><span class="${c.bad.includes('total') ? 'd3-x' : ''}">${money(now.total)}<small>Total</small></span></div><p>${icon(c.ok ? 'check' : 'flag')}<span>${c.say}</span></p>`; redo.hidden = c.ok; redoText.textContent = 'Put it right'; hits.forEach(h => { h.classList.toggle('d3-bad', c.bad.includes(h.dataset.k)); }); note.innerHTML = c.ok ? `${icon('check')}The sum is right` : `${icon('flag')}Needs a person`; cam.classList.toggle('d3-alarm', !c.ok);
    $$('.d3-tricks button', root).forEach(b => b.classList.toggle('d3-done', caught.has(b.dataset.t))); $('.d3-tricks p', root).textContent = caught.size === 3 ? 'All three tricks caught' : caught.size ? `Three tricks to try. ${caught.size} caught so far` : 'Three tricks to try'; };
  const set = (tax, total) => { const a = now.tax, b = now.total; now.tax = Math.max(0, Math.min(990, tax)); now.total = Math.max(0, Math.min(9990, total)); if (now.tax !== a) showNum('tax', now.tax - a); if (now.total !== b) showNum('total', now.total - b); judge(); };
  $$('.d3-step button', root).forEach(b => b.addEventListener('click', () => { const k = b.closest('.d3-step').dataset.k, d = +b.dataset.d; set(now.tax + (k === 'tax' ? d : 0), now.total + (k === 'total' ? d : 0)); }));
  $$('.d3-tricks button', root).forEach(b => b.addEventListener('click', () => { const x = b.dataset.t; set(base.tax + (x === 'total' ? 0 : 10), base.total + (x === 'tax' ? 0 : 10)); }));
  segOn($('.d3-seg', root), i => { mode = i; panes.forEach((p, k) => { p.hidden = k !== i; }); root.classList.toggle('d3-fool', !!i); t.clear(); if (i) { finish(); root.classList.remove('d3-picked'); hits.forEach(h => h.classList.remove('d3-lit')); judge(); } else { cam.classList.remove('d3-alarm'); hits.forEach(h => h.classList.remove('d3-bad')); set0(); finish(); } });
  const set0 = () => { now = { ...base }; showNum('tax'); showNum('total'); };
  showNum('tax'); showNum('total'); blank();
  return { destroy() { t.clear(); stopW(); root.remove(); } };
}
export const demos = { ids, bills };
