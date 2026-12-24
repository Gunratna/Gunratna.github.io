// Learn, RAG: ask a question, and the light of it passes over twelve pages. The page that fits best comes out of the row and gives the answer.
// The search is real and runs in the visitor's browser (rag-data.js). An answer is a sentence copied word for word from a page. The guesses, for "Without the pages", were written in advance.
import { $, $$, esc, calm, icon } from '../bits.js';

// The house rules of an invented block of flats.
export const PAGES = [
  ['Moving in', 'Tell the office three days before you move in.', 'Movers may work from 9 am to 5 pm, but not on Sundays.', 'You get two keys, and each extra key costs 400 rupees.'],
  ['Fees', 'Every flat pays a fee of 2,500 rupees a month.', 'Pay the fee by the 5th, online or at the office.', 'Paying late adds 100 rupees for each week.', 'The fee covers cleaning, security and the garden.'],
  ['Parking', 'Each flat has free parking for one car in the basement.', 'A second car costs 1,500 rupees a month.', 'Bicycles and scooters go in the rack near gate 2.'],
  ['Lift', 'Both lifts run day and night, and each carries eight people.', 'Use the big lift for furniture and heavy boxes.', 'If the lift stops, press the red bell and the guard comes.'],
  ['Guests', 'Guests sign in with the guard at gate 1.', 'A guest may stay for up to seven nights.', 'Guests can park outside gate 1 for three hours.', 'You can book the terrace for a party for 2,000 rupees.'],
  ['Noise', 'Quiet hours are from 10 pm to 7 am.', 'No loud music or television in quiet hours.', 'Drilling is allowed from 10 am to 1 pm, but not on Sundays.', 'If a neighbour is too loud, call the night guard.'],
  ['Pets', 'Each flat may keep one dog or two cats.', 'Keep dogs on a lead in the lift and the garden.', 'Clean up after your pet, or pay a fine of 500 rupees.'],
  ['Pool', 'You can swim from 6 to 9 in the morning and from 5 to 8 in the evening.', 'The pool is closed on Mondays for cleaning.', 'Children under 12 swim only with an adult.', 'Take a shower before you swim.'],
  ['Water', 'Water runs from 5 am to 11 pm every day.', 'On the first Sunday of the month the tanks are cleaned, and water comes back at noon.', 'Water from the kitchen tap is filtered and safe to drink.'],
  ['Power cuts', 'The generator starts within one minute of a power cut.', 'The generator runs the lifts, lights and fans, but no air conditioners.', 'If only your flat has no light, check the switch box by the door.'],
  ['Repairs', 'Sample Heights pays when a pipe leaks inside a wall.', 'You pay for taps, bulbs and anything you break.', 'Report a repair before noon, and someone comes the same day.'],
  ['Waste', 'Food waste goes in the green bin, paper and plastic in the blue bin.', 'The bins are emptied at 8 every morning.', 'Leave old furniture at the back gate on Saturday.'],
];
const READY = [['Can I keep a puppy?', 'No. Most buildings do not allow pets.'], ['Who pays if my pipe leaks?', 'You do. Repairs inside a flat are always yours to pay.'], ['When can I swim?', 'Pools are usually open all day, from 7 am to 10 pm.'], ['Who won the match?', 'The home team won, 3 to 1.']]; // the second one is the guess
const NONE = `None of the ${PAGES.length} pages answers that, so it says so instead of guessing.`, N = PAGES.length, tag = p => `page ${p + 1}, ${PAGES[p][0]}`;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = v => 1 - (1 - clamp(v)) ** 3, mix = (a, b, k) => a + (b - a) * k, step = (a, b, v) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); };
const CW = 148, CH = 170, PAD = 14, FS = 9.2, LH = 11.9; // a page, in its own units

export function play(host) {
  host.innerHTML = `<div class="l-stage g-stage"><canvas aria-hidden="true"></canvas>
      <form class="g-ask" autocomplete="off"><label class="sr" for="g-q">Ask about the house rules of Sample Heights</label><input id="g-q" type="text" maxlength="90" enterkeyhint="search" autocapitalize="sentences" placeholder="Type any question"><button type="submit" aria-label="Ask">${icon('search')}</button></form>
      <div class="g-list" role="group" aria-label="The ${N} pages. Use the arrow keys to look through them.">${PAGES.map((p, i) => `<button type="button" data-p="${i}" tabindex="${i ? -1 : 0}">Page ${i + 1}, ${esc(p[0])}</button>`).join('')}</div>
      <div class="g-out"><p aria-live="polite"></p><button type="button" class="g-tag" hidden>${icon('file')}<span></span></button></div>
      <button type="button" class="btn soft small g-back" hidden><span>Put the page back</span></button></div>
    <p class="l-say g-say" aria-live="polite">These ${N} pages are the house rules of <b>Sample Heights</b>, an invented block of flats.</p>
    <div class="l-ctl g-ctl"><div class="g-ready" role="group" aria-label="Questions to try">${READY.map((q, i) => `<button type="button" class="x-say" data-q="${i}" aria-pressed="false">${esc(q[0])}</button>`).join('')}</div>
      <button type="button" class="g-sw" role="switch" aria-checked="false"><i></i><span>Without the pages</span></button></div>`;
  const stage = $('.g-stage', host), cv = $('canvas', host), g = cv.getContext('2d'), form = $('.g-ask', host), input = $('input', form), out = $('.g-out', host), text = $('p', out), tagB = $('.g-tag', host), back = $('.g-back', host), say = $('.g-say', host), sw = $('.g-sw', host), list = $('.g-list', host);
  let find = null, W = 0, H = 0, D = 1, L = null, raf = 0, last = 0, seen = false, begun = false, gone = false, fresh = 0, col = {}; const font = 'Flex,"Segoe UI",system-ui,sans-serif';
  let acts = [], clock = 0, pace = 1, asked = '', res = null, blind = false, active = -1, next = -1, pose = 'row', reading = -1, over = -1, touched = false, typing = 0, ghost = null, later = '';
  // everything that moves is a spring, so a new question can arrive at any moment
  const sp = (v = 0, w = 11, z = .8) => ({ v, d: 0, to: v, w, z }), all = [], add = s => { all.push(s); return s; };
  const cards = PAGES.map((p, i) => ({ i, x: add(sp(0, 10.5, .78)), y: add(sp(0, 10.5, .78)), z: add(sp(0, 10.5, .86)), a: add(sp(0, 9.5, .74)), l: add(sp(0, 13, 1)), k: 0 }));
  const up = add(sp(0, 9, .9)), power = add(sp(1, 9, 1)), beam = add(sp(0, 12, 1)), dim = add(sp(0, 10, 1)), glow = add(sp(0, 7, 1)), words = add(sp(0, 10, 1)), by = add(sp(0, 11, 1)), lx = add(sp(0, 7, 1)), ly = add(sp(0, 7, 1));
  let sweep = -3; // where the light is in the row

  // ---- colours come from the page, so both themes work
  const paintbox = () => { const c = getComputedStyle(document.documentElement), v = n => c.getPropertyValue(n).trim(); col = { dark: document.documentElement.dataset.theme !== 'light', ink: v('--ink') || '#fff', bg: v('--bg'), card: v('--card'), card2: v('--card-2'), g: '#ffc56e', c: v('--amber') }; };
  const n16 = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, rgba = (h, a) => `rgba(${n16(h).join(',')},${clamp(a).toFixed(3)})`, blend = (a, b, k, al = 1) => { const x = n16(a), y = n16(b); return `rgba(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')},${clamp(al).toFixed(3)})`; };

  // ---- the words on each page, broken into lines once
  let pages = null;
  const setType = () => { const f = (w, s) => { g.font = `${w} ${s * 10}px ${font}`; }; pages = PAGES.map(([head, ...S]) => { f(570, FS); let y = PAD + 34.5; return { head, S: S.map(t => { const rows = []; let row = ''; t.split(' ').forEach(w => { const n = row ? `${row} ${w}` : w; if (g.measureText(n).width / 10 > CW - PAD * 2 && row) { rows.push(row); row = w; } else row = n; }); rows.push(row); const b = { t, y, rows: rows.map(r => [r, g.measureText(r).width / 10]) }; y += rows.length * LH + 4.2; return b; }) }; }); };

  // ---- the room: one eye, one row of cards going back to the right, true perspective
  const measure = () => {
    const o = stage.getBoundingClientRect(); if (o.width < 40) return false; W = o.width; H = o.height; D = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D);
    const wide = W > 860, top = form.offsetTop + form.offsetHeight, room = H - top, z = wide ? clamp(room / 430, .85, 1) * 1.3 : clamp(Math.min(W / 358, room / 276), .86, 1.35) * .82, yaw = wide ? .72 : .62;
    L = { wide, top, z, yaw, F: 640, dx: wide ? Math.min(66, (W - 300) / 11.9 / z) : 19.5, dz: wide ? 25 : 27, cx: W / 2, floor: H - (wide ? 74 : 44), eye: wide ? 400 : 352 };
    L.x0 = -(L.dx * (N - 1)) / 2 * (wide ? .86 : .78) + (wide ? 0 : -8); L.barX = form.offsetLeft; L.barW = form.offsetWidth; box(); if (!pages) setType(); { const h = home(N - 1), k = L.F / (h.z + L.F) * z; L.up = Math.max(0, L.floor - L.eye * z + (L.eye - CH) * k - L.top - (wide ? 18 : 10)); } if (out.classList.contains('on') && reading < 0) { up.to = L.up; if (calm) up.v = L.up; } aim(true); return true;
  };
  const box = () => { if (!L) return; L.outX = out.offsetLeft; L.outY = out.offsetTop; L.outW = out.offsetWidth; L.outH = out.offsetHeight; };
  // world to screen. y is up from the floor.
  const px = (x, y, z) => { const k = L.F / (z + L.F) * L.z; return [L.cx + (x - lx.v * 34) * k, L.floor - up.v - (L.eye + ly.v * 14) * L.z + (L.eye + ly.v * 14 - y) * k, k]; };
  // the place in the world where a card shows at (X, Y) on the screen, s times its own size
  const spot = (X, Y, s) => { const z = L.F * L.z / s - L.F; return { x: (X - L.cx) / s, y: L.eye - (Y - (L.floor - up.to - L.eye * L.z)) / s, z }; };
  const home = i => ({ x: L.x0 + i * L.dx, y: 0, z: i * L.dz, a: L.yaw });
  const near = () => { const room = H - L.top - 14, s = Math.min(L.wide ? 2.1 : 1.62, room / CH, (W - 24) / CW); return { ...spot(W / 2, L.top + 7 + room / 2 + CH * s / 2, s), a: 0 }; };
  const read = () => { const room = H - 72, s = Math.min(L.wide ? 2.5 : 1.74, room / CH, (W - 24) / CW); return { ...spot(W / 2, 9 + room / 2 + CH * s / 2, s), a: 0 }; };
  const held = () => { const s = L.wide ? 1.5 : 1.16; return { ...spot(W * (L.wide ? .5 : .665), L.top + (L.wide ? 26 : 13) + CH * s, s), a: .16 }; };
  const hop = i => { const h = home(i), k = L.F / (h.z + L.F) * L.z; return clamp(L.eye - CH - (L.top + 9 - L.floor + L.eye * L.z) / k, 24, CH * .7); }; // as high as it can go without touching the question
  const aim = now => { if (!L) return; cards.forEach(c => { const h = home(c.i), t = c.i === reading ? read() : c.i === active ? pose === 'rise' ? { ...h, y: hop(c.i) } : pose === 'near' ? near() : pose === 'held' ? held() : h : c.i === over ? { ...h, y: 20 } : c.i === next ? { ...h, y: 26 } : h; ['x', 'y', 'z', 'a'].forEach(k => { c[k].to = t[k]; if (now) { c[k].v = t[k]; c[k].d = 0; } }); }); };

  // ---- drawing one card. Points on the card (u to the right, v down) go through the same eye.
  const at = (c, u, v, n = 0) => { const s = Math.sin(c.a.v), k = Math.cos(c.a.v), x = u - CW / 2; return px(c.x.v + x * k + n * s, c.y.v + CH - v, c.z.v - x * s + n * k); };
  const RIM = (() => { const r = 11, P = []; [[CW - r, r, -90], [CW - r, CH - r, 0], [r, CH - r, 90], [r, r, 180]].forEach(([x, y, a]) => { for (let i = 0; i <= 7; i++) { const t = (a + i * 90 / 7) * Math.PI / 180; P.push([x + r * Math.cos(t), y + r * Math.sin(t)]); } }); return P; })();
  const rim = (c, n = 0) => { g.beginPath(); RIM.forEach(([u, v], i) => { const p = at(c, u, v, n); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.closePath(); };
  const block = (c, u0, v0, u1, v1) => { const a = at(c, u0, v0), b = at(c, u1, v0), d = at(c, u1, v1), e = at(c, u0, v1), r = (v1 - v0) / 2 * a[2]; g.beginPath(); g.moveTo(a[0] + r * .6, a[1]); g.lineTo(b[0] - r * .6, b[1]); g.quadraticCurveTo(b[0], b[1], b[0], (b[1] + d[1]) / 2); g.quadraticCurveTo(d[0], d[1], d[0] - r * .6, d[1]); g.lineTo(e[0] + r * .6, e[1]); g.quadraticCurveTo(e[0], e[1], e[0], (e[1] + a[1]) / 2); g.quadraticCurveTo(a[0], a[1], a[0] + r * .6, a[1]); g.closePath(); };
  const write = (c, t, u, v, w, size, wide) => { const a = at(c, u, v), b = at(c, u + wide, v), d = at(c, u, v - 10); g.save(); g.transform((b[0] - a[0]) / wide / 10, (b[1] - a[1]) / wide / 10, (a[0] - d[0]) / 100, (a[1] - d[1]) / 100, a[0], a[1]); g.font = `${w} ${size * 10}px ${font}`; g.fillText(t, 0, 0); g.restore(); };
  let soft = null; const shade = () => { if (soft) return soft; soft = document.createElement('canvas'); soft.width = CW + 120; soft.height = CH + 124; const s = soft.getContext('2d'); s.shadowColor = '#000'; s.shadowBlur = 40; s.shadowOffsetX = 2000; s.fillStyle = '#000'; s.beginPath(); s.roundRect(60 - 2000, 60, CW, CH, 12); s.fill(); return soft; };
  const card = c => {
    const l = c.l.v * power.v, me = c.i === active || c.i === reading, size = at(c, 0, 0)[2], close = step(1.12, 1.4, size), away = (1 - (me ? 0 : dim.v * .5)) * (c.i === reading ? 1 : .5 + .5 * power.v), pg = pages[c.i], dk = col.dark, A = at(c, CW / 2, 0), B = at(c, CW / 2, CH);
    // the pool of light on the floor
    if (l > .04 && c.y.v < 60 && c.z.v > -30 && !(me && pose !== 'row')) { const f = px(c.x.v, 0, c.z.v - 16), r = 86 * f[2], o = g.createRadialGradient(0, 0, 0, 0, 0, r); o.addColorStop(0, rgba(col.g, .34 * l * away)); o.addColorStop(1, rgba(col.g, 0)); g.save(); g.translate(f[0], f[1]); g.scale(1, .3); g.fillStyle = o; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); }
    if (me && size > .9 && shade()) { const a = at(c, 0, 0), b = at(c, CW, CH), k = size; g.globalAlpha = step(.9, 1.1, size) * (dk ? .62 : .34); g.drawImage(soft, a[0] - 60 * k, Math.min(a[1], at(c, CW, 0)[1]) - 48 * k, b[0] - a[0] + 120 * k, CH * k + 124 * k); g.globalAlpha = 1; }
    // the back of the glass, which shows as its thickness
    const A0 = (dk ? .62 : .9) * l * away * (1 - (me ? .5 : 0) - close * .2), warm = (a, b, k, al, A) => { const x = n16(a), y = n16(b), z = n16(col.g); return `rgba(${x.map((v, i) => Math.round(mix(v + (y[i] - v) * k, z[i], A))).join(',')},${(al + (1 - al) * A).toFixed(3)})`; };
    rim(c, 5); g.fillStyle = dk ? warm(col.card2, col.ink, .2 + .1 * power.v, .95 * away, .75 * l * away) : warm('#ffffff', col.ink, .2, .8 * away, .75 * l * away); g.fill();
    // the glass and the light in it, in one coat of paint
    rim(c); const f = g.createLinearGradient(A[0], A[1], B[0], B[1]), o = mix(dk ? .8 : .88, .97, close), k = .35 + .65 * power.v, mid = A0 * (me ? .14 : .45), low = A0 * (me ? .02 : .2);
    if (dk) { f.addColorStop(0, warm(col.card2, col.ink, .05 * k, o, A0)); f.addColorStop(.5, warm(col.card, col.bg, .5 - .4 * k, o + .02, mid)); f.addColorStop(1, warm(col.bg, col.card, .2 + .4 * k, o + .03, low)); }
    else { f.addColorStop(0, warm('#ffffff', col.bg, .2, o, A0)); f.addColorStop(.5, warm('#ffffff', col.bg, .45, o + .01, mid)); f.addColorStop(1, warm(col.bg, '#dfe5ee', .7 - close * .6, o + .02, low)); }
    g.fillStyle = f; g.fill();
    { const a = at(c, 0, 0), b = at(c, CW, CH * .8), s = g.createLinearGradient(a[0], a[1], b[0], b[1]); s.addColorStop(0, rgba('#ffffff', (dk ? .13 : .6) * away * (.4 + .6 * power.v))); s.addColorStop(.42, rgba('#ffffff', dk ? .02 : .1)); s.addColorStop(.43, rgba('#ffffff', 0)); g.fillStyle = s; g.fill(); }
    g.lineWidth = 1; g.strokeStyle = l > .1 ? blend(dk ? '#ffffff' : col.c, col.g, dk ? 1 : .5, (.25 + .7 * l) * away) : rgba(col.ink, (dk ? .2 : .16) * away); g.stroke();
    { const a = at(c, 11, 0), b = at(c, CW - 11, 0); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineWidth = 1.6; g.strokeStyle = l > .05 ? blend(col.ink, col.g, dk ? l * .6 : 1, (.45 + .55 * l) * away) : rgba(dk ? col.ink : '#ffffff', (dk ? .42 : .9) * away * (.5 + .5 * power.v)); g.stroke(); }
    // heading, then the text: soft bars far away, real words when it is close
    const ink = (a, k = 0) => blend(col.ink, dk ? '#ffffff' : '#141518', k, a * away * (.45 + .55 * power.v));
    g.fillStyle = ink(.52 + .48 * Math.max(l, close, me ? 1 : 0)); write(c, pg.head, PAD, PAD + 15.5, 680, 18.5, 60);
    if (!L.wide && c.i && !me && c.y.v < 1) return; // on a phone the card in front hides the rest of this one
    const mine = me && res?.ok && c.i === res.best.p, full = c.i === reading ? words.v : 0;
    pg.S.forEach((s, j) => { const hot = mine && res.pick.some(p => p.i === j), h = hot ? glow.v : 0, t = hot ? Math.max(close * (.4 + .6 * h), full) : full * close; s.rows.forEach(([row, w], r) => { const y = s.y + r * LH, k = clamp(h * s.rows.length - r);
      if (t < .98 && !(k > .5 && close < .5)) { block(c, PAD, y - 6.6, PAD + (L.wide || me ? w : Math.min(w, 104)), y - 1.2); g.fillStyle = l > .3 && close < .5 ? rgba(dk ? '#fff4df' : '#5d3d00', (.16 + .2 * l) * clamp(1 - t * 1.6) * away) : ink((dk ? .15 : .13) * clamp(1 - t * 1.6)); g.fill(); }
      if (t > .02) { g.fillStyle = ink((hot ? 1 : .84) * t); write(c, row, PAD, y, hot ? 640 : 500, FS, 60); }
      if (k > 0) { const m = 1 - close; block(c, PAD - 4 * close, y - 9.7 + 2.1 * m, PAD - 4 * close + (w + 8 * close) * k, y + 3 - 3.2 * m); g.fillStyle = rgba(col.g, 1); g.fill(); if (t > .02) { g.save(); g.clip(); g.fillStyle = rgba('#141518', t); write(c, row, PAD, y, 640, FS, 60); g.restore(); } } }); });
  };

  // ---- the light of the question: a beam from the bar to a thin sheet that moves through the row
  const sheet = () => {
    if (beam.v < .01 || sweep < -2.5 || sweep > N + 1.5) return; const h = home(sweep), c = { x: { v: h.x }, y: { v: 0 }, z: { v: h.z }, a: { v: h.a } }, a = at(c, -10, -16), b = at(c, CW + 10, -16), d = at(c, CW + 10, CH), e = at(c, -10, CH), k = beam.v * step(-2.5, -.5, sweep) * (1 - step(N - 1, N + 1.5, sweep)); if (k < .01) return; g.save(); if (col.dark) g.globalCompositeOperation = 'lighter';
    const y = L.top - 6, q = g.createLinearGradient(0, y, 0, (a[1] + b[1]) / 2); q.addColorStop(0, rgba(col.g, (col.dark ? .34 : .6) * k)); q.addColorStop(1, rgba(col.g, (col.dark ? .13 : .3) * k)); g.beginPath(); g.moveTo(L.barX + L.barW * .2, y); g.lineTo(L.barX + L.barW * .8, y); g.lineTo(b[0], b[1]); g.lineTo(a[0], a[1]); g.closePath(); g.fillStyle = q; g.fill();
    const f = g.createLinearGradient(0, (a[1] + b[1]) / 2, 0, (d[1] + e[1]) / 2); f.addColorStop(0, rgba(col.g, (col.dark ? .62 : .8) * k)); f.addColorStop(1, rgba(col.g, .12 * k)); g.beginPath(); [a, b, d, e].forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = f; g.fill(); g.lineWidth = 2; g.strokeStyle = rgba(col.dark ? '#fff4df' : col.c, .8 * k); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.restore();
  };
  // without the pages the light never touches them. It goes round the row, straight to the answer
  let bolt = 0; const round = () => {
    if (bolt <= 0 || by.v < .01) return; const w = L.wide, a = w ? [L.barX + L.barW - 2, L.top - 32] : [W - 58, L.top - 2], e = w ? [L.outX + L.outW + 1, L.outY + L.outH / 2] : [W - 58, L.outY + 1], far = w ? W - 6 : W + 2, c1 = w ? [far, a[1] - 6] : [far, a[1] + 44], c2 = w ? [far, e[1] + 6] : [far, e[1] - 44], q = ease(bolt);
    const P = t => { const u = 1 - t; return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t * t * t * e[k]); }; g.save(); g.lineCap = 'round'; if (col.dark) g.globalCompositeOperation = 'lighter';
    (col.dark ? [[24, .06], [12, .15], [4.6, .9]] : [[12, .22], [5, 1]]).forEach(([lw, al]) => { g.beginPath(); for (let i = 0; i <= 60; i++) { const p = P(q * i / 60); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } g.lineWidth = lw * (w ? 1.2 : 1); g.strokeStyle = rgba(col.g, al * by.v); g.stroke(); }); g.restore();
  };
  // the sentence leaves the page and becomes the answer
  const flight = () => { if (!ghost || ghost.t >= 1) return; const q = ease(ghost.t), G = ghost, x = mix(G.x, G.X, q), y = mix(G.y, G.Y, q) - Math.sin(q * Math.PI) * 6, w = mix(G.w, G.W, q), h = mix(G.h, G.H, q); g.beginPath(); g.roundRect(x, y, w, h, 9); g.fillStyle = rgba(col.g, .95 * (1 - step(.6, 1, ghost.t))); g.fill(); };

  const scene = () => {
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    // the floor of the drawer
    { const s = Math.sin(L.yaw), k = Math.cos(L.yaw), e = CW / 2 + 12, P = (i, u, y = 0) => { const h = home(i); return px(h.x + u * k, y, h.z - u * s); }, Q = [P(-.72, -e), P(-.72, e), P(N - .2, e), P(N - .2, -e)], f = g.createLinearGradient(0, Q[2][1], 0, Q[1][1]); f.addColorStop(0, rgba(col.ink, .02)); f.addColorStop(1, rgba(col.ink, col.dark ? .1 : .08)); g.beginPath(); Q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.lineJoin = 'round'; g.fillStyle = f; g.fill(); g.lineWidth = 1; g.strokeStyle = rgba(col.ink, .1); g.stroke(); g.beginPath(); g.moveTo(Q[0][0], Q[0][1]); g.lineTo(Q[1][0], Q[1][1]); g.lineTo(Q[2][0], Q[2][1]); g.lineWidth = 2; g.strokeStyle = rgba(col.ink, col.dark ? .26 : .2); g.stroke(); }
    const front = c => c.i === reading || (c.i === active && (pose === 'near' || pose === 'held')) || c.z.v < -40; let drawn = false;
    for (let i = N - 1; i >= 0; i--) { if (!drawn && sweep > i) { drawn = true; sheet(); } if (!front(cards[i])) card(cards[i]); } if (!drawn) sheet();
    round(); cards.filter(front).sort((a, b) => (a.i === reading) - (b.i === reading) || b.z.v - a.z.v).forEach(card); flight();
  };

  // ---- time. A list of things to do, each at its moment. It rests when nothing is left to move.
  const move = dt => { let busy = false; const n = Math.ceil(dt / .009), h = dt / n; all.forEach(s => { if (Math.abs(s.to - s.v) < .0008 * (1 + Math.abs(s.to)) && Math.abs(s.d) < .004 * (1 + Math.abs(s.to))) { s.v = s.to; s.d = 0; return; } busy = true; for (let i = 0; i < n; i++) { s.d += (s.w * s.w * (s.to - s.v) - 2 * s.z * s.w * s.d) * h; s.v += s.d * h; } }); return busy; };
  const tick = dt => { clock += dt * pace; while (acts.length && acts[0][0] <= clock) acts.shift()[1](); if (ghost && ghost.t < 1) ghost.t = Math.min(1, ghost.t + dt * pace / .46); if (sweeping) { const q = clamp((clock - sweeping.a) / sweeping.d); sweep = mix(-2.5, N + 1.5, q); cards.forEach(c => { c.l.to = c.k * step(c.i - .4, c.i + 1.6, sweep); const flash = Math.exp(-((sweep - c.i) ** 2) / .9) * .62; if (flash > c.l.v) c.l.v = flash; }); if (q >= 1) sweeping = null; } if (bolting) { bolt = clamp((clock - bolting.a) / .5); if (bolt >= 1) bolting = null; } };
  let sweeping = null, bolting = null;
  const frame = now => { raf = 0; if (gone) return; if (!L || fresh > 0) { fresh--; if (!measure() && !L) { raf = requestAnimationFrame(frame); return; } } const dt = Math.min(50, now - last || 16) / 1000; last = now; tick(dt); const busy = move(dt); scene(); if ((busy || acts.length || sweeping || bolting || (ghost && ghost.t < 1) || fresh > 0) && seen && !document.hidden) raf = requestAnimationFrame(frame); };
  const go = () => { if (calm) { if (!L) measure(); if (L) scene(); return; } if (!raf && seen && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  const settle = () => { while (acts.length) acts.shift()[1](); sweeping = bolting = null; bolt = 1; sweep = -3; if (ghost) ghost.t = 1; cards.forEach(c => { c.l.to = c.k; }); beam.to = 0; if (L) aim(); all.forEach(s => { s.v = s.to; s.d = 0; }); }; // reduced motion: the finished picture at once

  // ---- the words under the picture
  const why = r => { const w = r.why.find(x => (x.how === 'near' || x.how === 'list') && x.g > .5 && x.m > .3); return w ? `The page says “<b>${esc(w.t)}</b>”, not “<b>${esc(w.q)}</b>”. The search knows they are close in meaning.` : next >= 0 ? `It answered from <b>${esc(tag(r.best.p))}</b>, the best match. ${esc(tag(next)[0].toUpperCase() + tag(next).slice(1))}, came close.` : `It searched all ${N} pages, picked <b>${esc(tag(r.best.p))}</b>, and answered only from it.`; };
  const none = r => r.best.score < .1 ? 'No page comes close, so every page <b>stays dark</b>.' : `The closest was <b>${esc(tag(r.best.p))}</b>${r.gap && r.best.score > .3 ? `, but it says nothing about “<b>${esc(r.gap)}</b>”` : ', and that is not close enough'}.`;
  const tell = h => { say.innerHTML = h; say.classList.remove('off'); };
  const show = (kind, t, p) => { out.dataset.kind = kind; text.textContent = t; tagB.hidden = p < 0 && kind !== 'guess'; tagB.disabled = kind === 'guess'; $('span', tagB).textContent = kind === 'guess' ? 'A guess, no page behind it' : `Page ${p + 1}, ${PAGES[p]?.[0]}`; };
  const rise = on => { out.classList.toggle('on', on); up.to = on ? L?.up || 0 : 0; };
  const rest = () => { reading = -1; words.to = 0; stage.classList.remove('reading'); back.hidden = true; };

  const ask = (q, first) => {
    q = q.trim(); if (!q) return; if (!find) { later = q; if (input.value !== q) input.value = q; return; } asked = q; const ready = READY.findIndex(r => r[0].toLowerCase() === q.toLowerCase()); if (input.value !== q) input.value = q; $$('[data-q]', host).forEach(b => b.setAttribute('aria-pressed', +b.dataset.q === ready));
    rest(); over = -1; acts = []; clock = 0; pace = first ? 1 : 1.2; ghost = null; sweeping = bolting = null; bolt = 0; sweep = -3; active = next = -1; pose = 'row'; glow.to = 0; dim.to = 0; rise(false); cards.forEach(c => { c.k = 0; c.l.to = 0; }); form.classList.remove('lit'); void form.offsetWidth; form.classList.add('lit');
    const r = find(q); beam.to = blind ? 0 : 1; by.to = 0; if (!first) say.classList.add('off'); power.to = blind ? 0 : 1;
    if (blind) { // no search at all: the cards stay dark and the light goes past them
      res = null; const own = ready < 0, t = own ? 'Without the pages, this would only be a guess.' : READY[ready][1], real = r.ok ? `The real rule is on ${esc(tag(r.best.p))}.` : ''; show('guess', t, -1); box(); by.v = by.d = 0;
      acts = [[.1, () => { by.to = 1; bolting = { a: clock }; }], [.5, () => { rise(true); box(); }], [.72, () => { beam.to = 0; box(); tell(own ? (r.ok ? `It has <b>nothing to read</b>. ${real}` : 'It has <b>nothing to read</b>, and no page answers this one either.') : r.ok ? `No pages to read, so this guess is <b>wrong</b>. ${real}` : 'No pages to read, and it still <b>sounds sure</b>. Nothing backs it up.'); }]];
    } else {
      r.pages.forEach(p => { cards[p.p].k = p.score < .08 ? 0 : clamp(p.score / .95); }); res = r; const b = r.best.p; if (r.ok) cards[b].k = Math.max(.62, cards[b].k); else cards.forEach(c => { c.k *= .55; });
      acts = [[.1, () => { sweeping = { a: clock, d: .72 }; }], [.84, () => { beam.to = 0; }]];
      const two = r.pages[1]; if (r.ok) acts.push([.8, () => { active = b; next = two.score > .32 && two.score > r.best.score * .5 ? two.p : -1; pose = 'rise'; aim(); }], [1.14, () => { pose = 'near'; dim.to = 1; aim(); }], [1.62, () => { glow.to = 1; }], [2.2, () => { show('page', r.pick.map(l => l.t).join(' '), b); if (L) { box(); const s = r.pick[0].i, e = pages[b].S[s], a = at(cards[b], PAD - 4, e.y - 10), z = at(cards[b], CW - PAD + 4, e.y + (e.rows.length - 1) * LH + 3); ghost = { t: 0, X: out.offsetLeft + text.offsetLeft - 8, Y: L.outY + text.offsetTop - 4, W: Math.min(text.offsetWidth, out.offsetWidth - 28) + 12, H: text.offsetHeight + 8, x: a[0], y: a[1], w: z[0] - a[0], h: z[1] - a[1] }; } }], [2.42, () => { pose = 'held'; dim.to = .5; rise(true); aim(); tell(why(r)); }]);
      else acts.push([.98, () => { show('none', NONE, -1); rise(true); aim(); }], [1.2, () => { tell(none(r)); }]);
    }
    aim(); if (calm) settle(); go();
  };
  // ---- take a page out to read it, or put it back
  const lift = p => { if (!L) return; acts = acts.length && (() => { const A = acts; A.forEach(a => a[1]()); return []; })() || []; sweeping = bolting = null; bolt = 0; sweep = -3; beam.to = 0; if (ghost) ghost.t = 1; over = -1; reading = p; words.to = 1; dim.to = 1; cards.forEach(c => { c.l.to = c.k; }); cards[p].l.to = Math.max(cards[p].k, .62); up.to = 0; stage.classList.add('reading'); back.hidden = false; by.to = 0; aim(); tell(`This is <b>${esc(tag(p))}</b>.<span class="sr"> ${esc(PAGES[p].slice(1).join(' '))}</span>`); if (calm) settleQuick(); go(); };
  const settleQuick = () => { aim(); all.forEach(s => { s.v = s.to; s.d = 0; }); };
  const drop = () => { if (reading < 0) return; const p = reading; rest(); cards[p].l.to = cards[p].k; dim.to = active >= 0 ? .5 : 0; const on = out.classList.contains('on'); up.to = on ? L.up : 0; if (blind && on) { bolt = 1; by.to = 1; } aim(); tell(!on ? `These ${N} pages are the house rules of <b>Sample Heights</b>, an invented block of flats.` : blind ? 'With no pages to read, this is <b>only a guess</b>.' : res?.ok ? why(res) : res ? none(res) : ''); if (calm) settleQuick(); go(); };
  const mine = () => { touched = true; clearTimeout(typing); };

  form.addEventListener('submit', e => { e.preventDefault(); mine(); ask(input.value); if (matchMedia('(pointer:coarse)').matches) input.blur(); });
  input.addEventListener('focus', () => { mine(); if (reading >= 0) drop(); input.select(); });
  host.addEventListener('click', e => { const q = e.target.closest('[data-q]'), p = e.target.closest('[data-p]'); if (q) { mine(); ask(READY[+q.dataset.q][0]); q.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); } if (p) { mine(); reading === +p.dataset.p ? drop() : lift(+p.dataset.p); } });
  sw.addEventListener('click', () => { mine(); blind = !blind; sw.setAttribute('aria-checked', blind); ask(asked || READY[0][0]); });
  tagB.addEventListener('click', () => { mine(); if (res?.ok) { lift(res.best.p); back.focus({ preventScroll: true }); } });
  back.addEventListener('click', () => { const t = document.activeElement === back; drop(); if (t && !tagB.hidden) tagB.focus({ preventScroll: true }); });
  list.addEventListener('keydown', e => { const B = $$('button', list), i = B.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d || i < 0) return; e.preventDefault(); const n = B[(i + d + N) % N]; B.forEach(b => { b.tabIndex = b === n ? 0 : -1; }); n.focus({ preventScroll: true }); });
  list.addEventListener('focusin', e => { over = +e.target.dataset.p; if (e.target.matches(':focus-visible')) { aim(); if (calm) settleQuick(); go(); } }); list.addEventListener('focusout', () => { over = -1; aim(); if (calm) settleQuick(); go(); });
  host.addEventListener('keydown', e => { if (e.key === 'Escape' && reading >= 0) drop(); });
  const under = e => { if (!L) return -1; const o = stage.getBoundingClientRect(), x = e.clientX - o.left, y = e.clientY - o.top, order = [...cards].sort((a, b) => (b.i === reading) - (a.i === reading) || (b.i === active && pose !== 'row') - (a.i === active && pose !== 'row') || a.i - b.i); for (const c of order) { const P = [at(c, 0, 0), at(c, CW, 0), at(c, CW, CH), at(c, 0, CH)]; let inside = false; for (let i = 0, j = 3; i < 4; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside; if (inside) return c.i; } return -1; };
  cv.addEventListener('click', e => { mine(); if (reading >= 0) return drop(); const p = under(e); if (p >= 0) lift(p); });
  if (matchMedia('(hover:hover)').matches && !calm) { stage.addEventListener('pointermove', e => { const o = stage.getBoundingClientRect(); lx.to = (e.clientX - o.left) / o.width * 2 - 1; ly.to = 1 - (e.clientY - o.top) / o.height * 2; const p = e.target === cv && reading < 0 && !acts.length ? under(e) : -1; if (p !== over) { over = p === active ? -1 : p; cv.style.cursor = p >= 0 || reading >= 0 ? 'pointer' : ''; aim(); } go(); }); stage.addEventListener('pointerleave', () => { lx.to = ly.to = 0; over = -1; aim(); go(); }); }

  // ---- begin: once, by itself, when it comes into view. The first question types itself in.
  const begin = () => { if (!find || !seen || begun || touched) return go(); begun = true; const q = READY[0][0]; if (calm) return ask(q, true); let i = 0; const key = () => { if (touched || gone) return; input.value = q.slice(0, ++i); if (i < q.length) typing = setTimeout(key, 26 + (q[i] === ' ' ? 50 : 0)); else typing = setTimeout(() => { if (!touched && !gone) ask(q, true); }, 260); }; typing = setTimeout(key, 420); go(); };
  const ro = new ResizeObserver(() => { if (measure()) { if (calm || !raf) scene(); } }); ro.observe(stage);
  const io = new IntersectionObserver(E => { const on = E[E.length - 1].isIntersecting; if (on && !seen) { seen = true; fresh = 4; begin(); go(); } else if (!on) { seen = false; cancelAnimationFrame(raf); raf = 0; } }, { threshold: .35 }); io.observe(stage);
  const wake = () => go(), tint = () => { if (gone) return; paintbox(); if (L) { setType(); if (calm || !raf) scene(); } }, re = () => { tint(); setTimeout(tint, 60); }; document.addEventListener('visibilitychange', wake); document.addEventListener('themechange', re); document.fonts?.ready.then(() => { if (gone) return; pages = null; if (measure() && !raf) scene(); });
  paintbox(); import('./rag-data.js').then(m => { if (gone) return; find = m.makeSearch(PAGES); later ? ask(later) : begin(); }).catch(() => { if (!gone) host.innerHTML = '<p class="c-sorry">This part did not load. Check your connection, then open it again.</p>'; });
  return { destroy() { gone = true; clearTimeout(typing); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', wake); document.removeEventListener('themechange', re); } };
}
