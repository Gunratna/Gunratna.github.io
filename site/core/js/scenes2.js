// Scenes 2: email, ids, bills. Small moving pictures of three products, drawn as real screens.
// Every scene is a pure function of time, so it can be paused, resumed or shown at any moment. Only transform and opacity move.
import { el, esc, calm } from './util.js';
import { icon } from './icons.js';

// ---- the player
const EASE = {
  lin: p => p, in: p => p * p * p, out: p => 1 - (1 - p) ** 3, io: p => p < .5 ? 4 * p * p * p : 1 - (2 - 2 * p) ** 3 / 2,
  back: p => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2, spring: p => p >= 1 ? 1 : 1 - Math.exp(-6.5 * p) * Math.cos(9 * p),
};
// A property is [start, [from s, to s, value, ease], ...]. Values may be functions, for places that are measured.
const val = v => typeof v === 'function' ? v() : v;
const at = (list, t) => { let v = val(list[0]); for (let i = 1; i < list.length; i++) { const [a, b, to, e] = list[i]; if (t < a) break; const p = b > a ? Math.min(1, (t - a) / (b - a)) : 1; v += (val(to) - v) * EASE[e || 'out'](p); } return v; };

function stage(host, { hue, name, label, html, length, best, build }) {
  const root = el(`<div class="s2-root s2-${name}" data-hue="${hue}" role="img" aria-label="${esc(label)}"><div class="s2-in" aria-hidden="true">${html}</div></div>`);
  host.replaceChildren(root);
  const parts = [], hooks = []; let u = 17, t = 0, n = 0, raf = 0, last = 0;
  const q = s => root.querySelector(s), qa = s => [...root.querySelectorAll(s)];
  const move = (node, tracks) => { if (node) parts.push({ node, tracks, tf: '', op: '' }); };
  const text = (node, s) => { if (node && node.__s2 !== s) { node.__s2 = s; node.textContent = s; } };
  const draw = () => {
    for (const h of hooks) h(t, n);
    for (const p of parts) {
      const k = p.tracks, x = k.x ? at(k.x, t) * u : 0, y = k.y ? at(k.y, t) * u : 0, r = k.r ? at(k.r, t) : 0, s = k.s ? at(k.s, t) : 1, sy = k.sy ? at(k.sy, t) : 1;
      if (k.x || k.y || k.r || k.s || k.sy) { const tf = `translateX(${x.toFixed(2)}px) translateY(${y.toFixed(2)}px)${k.r ? ` rotate(${r.toFixed(2)}deg)` : ''}${k.s || k.sy ? ` scale(${s.toFixed(4)},${(s * sy).toFixed(4)})` : ''}`; if (tf !== p.tf) p.node.style.transform = p.tf = tf; }
      if (k.o) { const o = at(k.o, t).toFixed(3); if (o !== p.op) p.node.style.opacity = p.op = o; }
    }
  };
  const api = { root, q, qa, move, text, each: f => hooks.push(f) };
  build(api);
  const size = w => { if (!w) return; u = w / 20; root.style.fontSize = u.toFixed(3) + 'px'; draw(); };
  const ro = new ResizeObserver(L => size(L[L.length - 1].contentRect.width)); ro.observe(root);
  if (calm) t = best; size(root.clientWidth || host.clientWidth || 340);
  const tick = now => { raf = requestAnimationFrame(tick); t += Math.min(64, now - last) / 1000; last = now; if (t >= length) { t -= length; n = (n + 1) % 60; } draw(); };
  const pause = () => { cancelAnimationFrame(raf); raf = 0; };
  return {
    ms: length * 1000 - 300, still() { this.seek(best); }, again() { if (calm) return; pause(); t = 0; this.play(); },
    play() { size(root.clientWidth); if (calm || raf) return; last = performance.now(); raf = requestAnimationFrame(tick); }, pause,
    seek(s, loop = 0) { pause(); t = s; n = loop; size(root.clientWidth); draw(); }, // shows one moment, for still pictures
    destroy() { pause(); ro.disconnect(); root.remove(); }, length, best,
  };
}

// ---- email: junk goes to the bin, one is saved, the rest are sorted by what they ask
const MAIL = [
  { real: ['Ravi Sample', 'I moved house'], j1: ['Lucky Draw', 'You won a car'], j2: ['Mega Deals', '90% off today'], ask: ['kiran.t99', 'Still no statement?'], buy: ['Asha Demo', 'Start a new plan'] },
  { real: ['Meera Test', 'My new address'], j1: ['Prize Desk', 'Claim your phone'], j2: ['Hot Offers', 'Last chance today'], ask: ['dev_x07', 'Where is my total?'], buy: ['Omar Trial', 'I want to invest'] },
];
const TRAYS = [['Address change', 'home', 12], ['New investment', 'plus', 8], ['Statement', 'file', 5]];
const ROW0 = 3.3, PITCH = 2.95, TRAY0 = 1, TPITCH = 4.5;
const row = (id, topic) => `<div class="s2-row s2-${id}"><i class="s2-ring"></i><span class="s2-av"><b></b><i class="s2-bad">${icon('trash')}</i><i class="s2-top">${icon(topic)}</i></span><span class="s2-tx"><b></b><span></span></span></div>`;
function email(host) {
  const tray = (k, part) => TRAYS.map(([name, ic], i) => part === 'back' ? `<div class="s2-tb s2-t${i}" style="top:${TRAY0 + i * TPITCH}em"><i></i></div>` : `<div class="s2-tf s2-t${i}" style="top:${TRAY0 + i * TPITCH + .95}em"><b>${name}</b><span class="s2-num"><span class="s2-roll"><i></i><i></i></span></span>${icon(ic)}</div>`).join('');
  return stage(host, {
    hue: 'coral', name: 'email', length: 8.6, best: 5.8,
    label: 'A mail app. Junk emails go to the bin, one real question is pulled back, and each real email is sorted by what it asks for.',
    html: `<div class="s2-win s2-mail"><div class="s2-hd">${icon('mail')}<b>Inbox</b></div></div>${tray(0, 'back')}
      ${row('buy', 'plus')}${row('real', 'home')}${row('j1', 'x')}${row('j2', 'x')}${row('ask', 'file')}
      <div class="s2-bin"><span class="s2-can"><svg class="ico" viewBox="0 0 24 24"><path d="M6.500 8l1 12.500h9l1-12.500M10.200 11.500l.3 5.500M13.800 11.500l-.3 5.500"/></svg><svg class="ico s2-lid" viewBox="0 0 24 24"><path d="M4.500 7h15M9.500 7V4.500h5V7"/></svg></span><b>Junk</b></div>
      ${tray(0, 'front')}<div class="s2-say"><b>Wait, a real question</b></div>`,
    build({ q, qa, move, text, each }) {
      const slot = i => i * PITCH, mid = ROW0 + 1.3, IN = 9.75; // from the middle of a row to the middle of a tray
      const mouth = i => TRAY0 + i * TPITCH + .42 - mid, deep = i => TRAY0 + i * TPITCH + 2.3 - mid;
      const face = (r, bad, top, back) => { // the circle turns from a letter into the decision
        move(q(`${r} .s2-av b`), { o: [1, [(bad ?? top), (bad ?? top) + .12, 0], [back, back, 1]] });
        move(q(`${r} .s2-bad`), { s: [.3, ...(bad != null ? [[bad, bad + .3, 1, 'back']] : []), [back, back, .3]], o: [0, ...(bad != null ? [[bad, bad + .12, 1]] : []), ...(bad != null && top ? [[top, top + .12, 0]] : []), [back, back, 0]] });
        move(q(`${r} .s2-top`), { s: [.3, ...(top ? [[top, top + .34, 1, 'back']] : []), [back, back, .3]], o: [0, ...(top ? [[top, top + .1, 1]] : []), [back, back, 0]] });
      };
      const ring = (r, a, b) => move(q(`${r} .s2-ring`), { o: [0, ...(a ? [[a, a + .15, 1], [b, b + .2, 0]] : [])] });
      const into = (a, i) => ({ x: [a, a + .62, IN, 'io'], y1: [a, a + .62, mouth(i), 'io'], y2: [a + .62, a + .86, deep(i), 'in'], s: [a, a + .62, .37, 'io'], o: [a + .86, a + .88, 0] });
      const f1 = into(2.75, 0), f2 = into(6, 2), f3 = into(6.75, 1), again = 7.55;
      const come = (a, y) => ({ y: [[a, a, y - 1.1], [a, a + .45, y, 'out']], o: [a, a + .25, 1, 'lin'] });
      const c1 = come(again + .35, slot(0)), c2 = come(again + .18, slot(1)), c3 = come(again, slot(2));
      // the first real one
      move(q('.s2-real'), { x: [0, f1.x, [7.4, 7.4, 0]], y: [0, f1.y1, f1.y2, ...c1.y], s: [1, f1.s, [7.4, 7.4, 1]], o: [1, f1.o, c1.o] }); face('.s2-real', null, 2.35, 7.4); ring('.s2-real', 2.35, 3.4);
      // two that are plainly junk
      const toss = (r, i, a, c) => { move(q(r), { x: [0, [a, a + .5, -3.55, 'io'], [7.4, 7.4, 0]], y: [slot(i), [a, a + .5, 8.6, 'io'], ...c.y], r: [0, [a, a + .5, -7, 'io'], [7.4, 7.4, 0]], s: [1, [a, a + .5, .13, 'io'], [7.4, 7.4, 1]], o: [1, [.95 + i * .1, 1.2 + i * .1, .62], [a + .44, a + .52, 0], c.o] }); face(r, .95 + i * .1, null, 7.4); };
      toss('.s2-j1', 1, 1.7, c2); toss('.s2-j2', 2, 1.4, c3);
      // the one that looked like junk
      move(q('.s2-ask'), { x: [0, [4.1, 4.65, -2.7, 'io'], [5.05, 5.5, 0, 'spring'], f2.x], y: [slot(2) - 1.1, [2.15, 2.6, slot(2)], [3.45, 3.85, slot(1), 'io'], [4.1, 4.65, 7.15, 'io'], [5.05, 5.6, slot(1), 'spring'], f2.y1, f2.y2],
        s: [1, [4.1, 4.65, .43, 'io'], [5.05, 5.5, 1, 'back'], f2.s], r: [0, [4.1, 4.65, -5, 'io'], [5.05, 5.4, 0]], o: [0, [2.15, 2.4, 1, 'lin'], [3.85, 4.05, .82], [4.85, 5, 1], f2.o] }); face('.s2-ask', 3.8, 5.1, 7.4); ring('.s2-ask', 5.05, 6.6);
      // a new investment
      move(q('.s2-buy'), { x: [0, f3.x, [7.6, 7.6, 0]], y: [slot(1) - 1.1, [2.4, 2.85, slot(1)], [3.45, 3.85, slot(0), 'io'], f3.y1, f3.y2], s: [1, f3.s, [7.7, 7.7, 1]], o: [0, [2.4, 2.65, 1, 'lin'], f3.o] }); face('.s2-buy', null, 6.4, 7.75); ring('.s2-buy', 6.4, 7.4);
      const hit = [3.58, 7.58, 6.83];
      TRAYS.forEach((_, i) => { const h = hit[i]; move(q(`.s2-tf.s2-t${i}`), { y: [0, [h, h + .09, .16], [h + .09, h + .5, 0, 'spring']] }); move(q(`.s2-tb.s2-t${i}`), { y: [0, [h, h + .09, .16], [h + .09, h + .5, 0, 'spring']] }); move(q(`.s2-tf.s2-t${i} .s2-roll`), { y: [0, [h + .02, h + .32, -1.4, 'back']] }); });
      const lid = [[1.35, 1.5, -26], [2.24, 2.4, 0, 'back'], [4.2, 4.4, -26], [5.3, 5.5, 0, 'back']]; move(q('.s2-lid'), { r: [0, ...lid], y: [0, ...lid.map(([a, b, v, e]) => [a, b, v ? -.1 : 0, e])] });
      move(q('.s2-bin'), { s: [1, [1.88, 1.96, .93], [1.96, 2.12, 1], [2.18, 2.26, .93], [2.26, 2.6, 1, 'spring']] });
      move(q('.s2-say'), { s: [.6, [4.6, 4.95, 1, 'back']], y: [.5, [4.6, 4.9, 0], [6, 6.25, .3, 'in']], o: [0, [4.6, 4.72, 1], [6.05, 6.25, 0]] });
      const names = ['real', 'j1', 'j2', 'ask', 'buy'].map(k => [k, q(`.s2-${k} .s2-av b`), q(`.s2-${k} .s2-tx b`), q(`.s2-${k} .s2-tx span`)]), rolls = qa('.s2-roll').map(r => [...r.children]);
      each((t, n) => { for (const [k, a, b, c] of names) { const m = MAIL[(n + (t > 7.45 && k !== 'ask' && k !== 'buy' ? 1 : 0)) % 2][k]; text(a, m[0][0].toUpperCase()); text(b, m[0]); text(c, m[1]); } rolls.forEach(([a, b], i) => { text(a, String(TRAYS[i][2] + n)); text(b, String(TRAYS[i][2] + n + 1)); }); });
    },
  });
}

// ---- ids: a frame finds the number, eight digits get covered, the lock closes
const PEOPLE = [{ name: 'Asha Demo', no: '000011112345', look: 0 }, { name: 'Ravi Sample', no: '000022226789', look: 1 }];
const HEAD = [
  '<path d="M15 41c-3-22 5-32 17-32s20 10 17 32c-1 6-4 8-7 8H22c-3 0-6-2-7-8z" fill="#33211f"/><path d="M10 66c1-12 9-17 22-17s21 5 22 17z" fill="#f4f1ea"/><path d="M26 40h12v10c0 4-12 4-12 0z" fill="#a86a48"/><path d="M21 28c0-8 4-12 11-12s11 4 11 12-4 17-11 17-11-9-11-17z" fill="#c4835c"/><path d="M20 29c1-10 6-14 13-14 6 0 10 4 11 14-5-1-9-4-11-8-3 5-7 7-13 8z" fill="#33211f"/>',
  '<path d="M10 66c1-12 9-17 22-17s21 5 22 17z" fill="#22303c"/><path d="M26 40h12v10c0 4-12 4-12 0z" fill="#8f5a3c"/><path d="M20 28c0-8 4-13 12-13s12 5 12 13-5 17-12 17-12-9-12-17z" fill="#ad7048"/><path d="M19 29c-2-12 4-18 14-18s14 7 12 18c-1-4-2-7-4-8-6 1-12 0-17-2-3 2-4 5-5 10z" fill="#1f1716"/>',
].map(p => `<svg viewBox="0 0 64 64">${p}</svg>`);
const card = cls => `<div class="s2-card ${cls}"><div class="s2-pic"><i>${HEAD[0]}</i><i>${HEAD[1]}</i></div><div class="s2-who"><b></b><i></i><i></i></div><div class="s2-no">${Array.from({ length: 12 }, (_, i) => `<span class="s2-d${i % 4 === 3 && i < 11 ? ' s2-gap' : ''}"><b></b>${i < 8 ? '<i></i>' : ''}</span>`).join('')}</div></div>`;
const LOCK = '<span class="s2-lock"><svg class="ico s2-shk" viewBox="0 0 24 24"><path d="M8 12.500V8a4 4 0 0 1 8 0v4.500"/></svg><svg class="ico" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9.500" rx="2.500" fill="currentColor"/></svg></span>';
function ids(host) {
  return stage(host, {
    hue: 'pink', name: 'ids', length: 8.2, best: 7.2,
    label: 'A phone app covers the first eight digits of an ID number. The last four stay, and the file is safe to share.',
    html: `<div class="s2-phone"><i class="s2-isl"></i><div class="s2-scr"><b class="s2-title">Cover ID number</b></div></div>${card('s2-old')}${card('s2-new')}
      <i class="s2-c s2-c0"></i><i class="s2-c s2-c1"></i><i class="s2-c s2-c2"></i><i class="s2-c s2-c3"></i>
      <div class="s2-safe s2-not">${LOCK}<b>Number showing</b></div><div class="s2-safe s2-yes">${LOCK}<b>Safe to share</b></div>`,
    build({ q, qa, move, text, each }) {
      move(q('.s2-old'), { x: [0, [1.15, 1.7, -21, 'in']], r: [0, [1.15, 1.7, -9, 'in']] });
      move(q('.s2-new'), { x: [21, [1.55, 2.25, 0, 'out']], r: [9, [1.55, 2.35, 0, 'out']] });
      // corners of the frame: whole card, then the name, then the number
      const boxes = [[2.7, 4.75, 17.3, 10.85], [6.05, 4.95, 13.8, 6.95], [2.6, 8.2, 17.4, 10.95]], C = [[0, 1], [2, 1], [2, 3], [0, 3]];
      C.forEach(([i, j], k) => move(q(`.s2-c${k}`), { x: [boxes[0][i], [2.85, 3.2, boxes[1][i], 'io'], [3.45, 3.85, boxes[2][i], 'back']], y: [boxes[0][j], [2.85, 3.2, boxes[1][j], 'io'], [3.45, 3.85, boxes[2][j], 'back']], o: [0, [2.4, 2.55, 1], [6.05, 6.25, 0]], s: [1.4, [2.4, 2.7, 1, 'back']] }));
      qa('.s2-new .s2-d i').forEach((d, i) => { const a = 4.1 + i * .19; move(d, { y: [-1.5, [a, a + .13, 0, 'in']], s: [1.5, [a, a + .13, 1, 'in'], [a + .13, a + .17, .9], [a + .17, a + .42, 1, 'spring']], o: [0, [a, a + .06, 1]] }); });
      const a = 6.1, open = -.22;
      move(q('.s2-not .s2-shk'), { y: [open] }); move(q('.s2-not'), { o: [0, [1.2, 1.4, 1], [a + .08, a + .2, 0]] });
      move(q('.s2-yes'), { o: [1, [1.2, 1.45, 0], [a, a + .14, 1]], s: [1, [1.45, 1.45, .92], [a, a + .16, 1.03], [a + .3, a + .38, .97], [a + .38, a + .8, 1, 'spring']] });
      move(q('.s2-yes .s2-shk'), { y: [0, [1.5, 1.5, open], [a + .22, a + .34, .05, 'in'], [a + .34, a + .5, 0]] });
      const get = c => ({ name: q(`${c} .s2-who b`), d: qa(`${c} .s2-d b`), pic: qa(`${c} .s2-pic i`) }), A = get('.s2-old'), B = get('.s2-new'); let was = -1;
      const put = (c, p) => { text(c.name, p.name); c.d.forEach((d, i) => text(d, p.no[i])); c.pic.forEach((x, i) => { x.hidden = i !== p.look; }); };
      each((t, n) => { if (n !== was) { was = n; put(A, PEOPLE[n % 2]); put(B, PEOPLE[(n + 1) % 2]); } });
    },
  });
}

// ---- bills: a scan line reads the bill, seven details land in a table
const BILLS = [ // w: how wide each value is in the table, in em, so a tag can start exactly over its words
  { v: ['Sample Stores', '12 Mar 2026', '1042', '00SAMP00', 'Rs 500', 'Rs 90', 'Rs 590'], w: [5.82, 4.82, 1.89, 4.59, 2.74, 2.19, 2.68], items: [['Notebooks', '300'], ['Pens', '200']] },
  { v: ['Demo Traders', '3 Apr 2026', '2087', '00DEMO00', 'Rs 800', 'Rs 144', 'Rs 944'], w: [5.67, 4.32, 1.95, 4.78, 2.74, 2.52, 2.66], items: [['Desk lamp', '650'], ['Bulb', '150']] },
];
const KEYS = ['Shop', 'Date', 'Bill no.', 'Tax no.', 'Amount', 'Tax', 'Total'];
const f = i => `<span class="s2-f"><i></i><b></b></span>`, item = '<p class="s2-it"><span></span><span></span></p>';
const paper = cls => `<div class="s2-bill ${cls}"><p class="s2-big">${f(0)}</p>${[1, 2, 3].map(i => `<p><span>${KEYS[i]}</span>${f(i)}</p>`).join('')}<hr>${item}${item}<hr>${[4, 5].map(i => `<p><span>${KEYS[i]}</span>${f(i)}</p>`).join('')}<p class="s2-big"><span>Total</span>${f(6)}</p></div>`;
// Where each detail sits, in em from the top left of the picture: middle of the line on the bill, and line in the table.
const LINE = [3.2, 4.49, 5.57, 6.65, 10.89, 11.97, 13.26], LEFT = .9, RIGHT = 8, TOP = 3.42, STEP = 1.5, CELL = 13.1;
function bills(host) {
  return stage(host, {
    hue: 'lime', name: 'bills', length: 7.4, best: 6.6,
    label: 'A phone camera looks at a shop bill. Seven details lift off it and land in a table: shop, date, bill number, tax number, amount, tax and total.',
    html: `<div class="s2-phone"><i class="s2-isl"></i><div class="s2-scr s2-cam">${paper('s2-old')}${paper('s2-new')}<i class="s2-beam"></i></div></div>
      <div class="s2-win s2-tab"><div class="s2-hd"><b>Bill details</b><i class="s2-tick">${icon('check')}</i></div>${KEYS.map((k, i) => `<div class="s2-k"><span>${k}</span><i style="width:${[4.6, 4.2, 2, 3.8, 2.8, 2.4, 2.8][i]}em"></i></div>`).join('')}</div>
      ${KEYS.map((_, i) => `<div class="s2-tag" style="top:${TOP + i * STEP}em;z-index:${9 - i}"><b class="s2-plain"></b><b class="s2-pill"></b></div>`).join('')}`,
    build({ q, qa, move, text, each }) {
      move(q('.s2-old'), { y: [0, [1.2, 1.75, -14.5, 'in']] }); move(q('.s2-new'), { y: [14.5, [1.5, 2.12, 0, 'out']] });
      const s0 = 2.2, s1 = 3.3, y0 = 2, y1 = 14.4; move(q('.s2-beam'), { y: [0, [s0, s1, y1 - y0, 'lin']], o: [0, [s0, s0 + .08, 1], [s1 - .08, s1 + .04, 0]] });
      const from = KEYS.map(() => 0), tags = qa('.s2-tag'), marks = qa('.s2-new .s2-f i'), slots = qa('.s2-k i');
      const grow = i => i === 0 || i === 6 ? 1.143 : .905, aim = p => p.w.forEach((w, i) => { const g = w * grow(i) / 2; from[i] = (i === 0 ? LEFT + g : RIGHT - g) - CELL - w / 2; }); // same size as on the bill
      let a = 0;
      tags.forEach((g, i) => {
        const h = s0 + (s1 - s0) * (LINE[i] - y0) / (y1 - y0), s = grow(i), dy = LINE[i] - (TOP + i * STEP + .7); a = Math.max(h + .28, a + .2); const b = a + .6, a0 = a;
        move(marks[i], { o: [0, [h, h + .1, 1]], s: [.8, [h, h + .25, 1, 'back']] });
        move(g, { x: [0, [1.65, 1.65, () => from[i]], [a0 + .08, b, 0, 'io']], y: [0, [1.65, 1.65, dy], [a0, a0 + .16, dy - .22, 'out'], [a0 + .1, b, 0, 'io']], s: [1, [1.65, 1.65, s], [a0, a0 + .16, s * 1.06], [a0 + .16, b, 1, 'io'], [b, b + .07, .95], [b + .07, b + .35, 1, 'spring']], o: [1, [1.2 + i * .035, 1.38 + i * .035, 0], [a0, a0 + .02, 1]] });
        move(g.lastElementChild, { o: [0, [1.65, 1.65, 1], [b + .25, b + .45, 0]] }); move(g.firstElementChild, { o: [1, [1.65, 1.65, 0], [b + .2, b + .3, 1]] });
        move(slots[i], { o: [0, [1.3 + i * .035, 1.5 + i * .035, 1], [b - .15, b, 0]] });
      });
      const done = a + 1; move(q('.s2-tick'), { s: [1, [1.2, 1.4, .3], [done, done + .35, 1, 'back']], o: [1, [1.2, 1.4, 0], [done, done + .1, 1]] });
      const get = c => ({ f: qa(`${c} .s2-f b`), it: qa(`${c} .s2-it span`) }), A = get('.s2-old'), B = get('.s2-new'); let was = -1, shown = -1;
      const put = (c, p) => { c.f.forEach((x, i) => text(x, p.v[i])); c.it.forEach((x, i) => text(x, p.items[i >> 1][i % 2])); };
      each((t, n) => {
        if (n !== was) { was = n; put(A, BILLS[n % 2]); put(B, BILLS[(n + 1) % 2]); }
        const k = (n + (t > 1.6 ? 1 : 0)) % 2; if (k !== shown) { shown = k; aim(BILLS[k]); tags.forEach((g, i) => { text(g.firstElementChild, BILLS[k].v[i]); text(g.lastElementChild, BILLS[k].v[i]); }); }
      });
    },
  });
}
export const scenes = { email, ids, bills };
