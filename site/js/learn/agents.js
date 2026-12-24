// Learn, AI agents: one agent goes round a loop, think, act, look, until the job is done or it has to stop.
// Acted out: no model runs. What happens in each case is worked out by the rules in agents-data.js, from the tools plugged in and the steps allowed.
import { $, $$, esc, calm, icon } from '../bits.js';
import { plan, TRAINS, TOOLS, LIMITS, PEOPLE, BEST, RIGHT, SLIP, JOB, rs } from './agents-data.js';

const own = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICO = { search: icon('search'), mail: icon('mail'), sum: own('<rect x="5" y="3.500" width="14" height="17" rx="3"/><path d="M8.500 7.500h7M8.500 12h.010M12 12h.010M15.500 12h.010M8.500 16h.010M12 16h.010M15.500 16h.010"/>'), day: own('<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10.500h16M8.500 3.500v4M15.500 3.500v4"/>') };
const MARK = { ok: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', bad: '<path d="M12 5v8.500M12 18.500h.010"/>', cant: '<path d="m7 7 10 10M17 7 7 17"/>' };
const PLACES = ['Think', 'Act', 'Look'], AT = [150, 270, 390].map(d => d * Math.PI / 180), TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = v => v < .5 ? 2 * v * v : 1 - (2 - 2 * v) ** 2 / 2;
// the ring, in units of its own outer radius
const R = { out: 1, g2: .945, mid: .868, g1: .79, in: .735, plate: .69, h: .115, dip: .05 };

export function play(host) {
  host.innerHTML = `<div class="l-stage n-stage"><canvas aria-hidden="true"></canvas>
      <div class="n-mid" data-view="job"><p class="n-job">${esc(JOB)}</p><div class="n-list"><b></b><ul></ul></div><div class="n-show" aria-hidden="true"></div></div>
      ${PLACES.map((p, i) => `<span class="n-at" data-at="${i}"><span>${p}</span></span>`).join('')}
      <span class="n-chip" aria-hidden="true"></span>
      <div class="n-tools" role="group" aria-label="Tools. Press one to pull it out or plug it in.">${TOOLS.map(([id, n]) => `<button type="button" class="n-tool" data-tool="${id}" aria-pressed="true"><i></i><span>${ICO[id]}<b>${n}</b></span></button>`).join('')}</div>
      <div class="n-ask" data-hue="amber" role="group" aria-label="The agent asks first" tabindex="-1" hidden><b>Send this to Asha?</b><p></p><div><button type="button" class="btn small" data-say="yes">Allow</button><button type="button" class="btn soft small" data-say="no">Not now</button></div></div></div>
    <p class="l-say n-say" aria-live="polite"></p>
    <div class="l-ctl n-ctl"><div class="n-steps" role="group" aria-label="Steps allowed"><span>Steps allowed</span><span>${LIMITS.map(n => `<button type="button" data-limit="${n}" aria-pressed="${n === 4}">${n}</button>`).join('')}</span></div><button type="button" class="btn soft small n-run">${icon('play')}<span>Run</span></button></div>`;
  const stage = $('.n-stage', host), cv = $('canvas', host), g = cv.getContext('2d'), mid = $('.n-mid', host), list = $('.n-list', host), show = $('.n-show', host), spots = $$('.n-at', host), chip = $('.n-chip', host), ask = $('.n-ask', host), say = $('.n-say', host), runB = $('.n-run', host), toolB = $$('.n-tool', host);
  let W = 0, H = 0, D = 1, G = null, cam = null, col = {}, raf = 0, last = 0, seen = false, begun = false, fresh = 0;
  let tools = TOOLS.map(t => t[0]), limit = 4, P = null, lap = null, asking = false, due = [], tone = 'lime', roll = null, pulse = null, hop = null, rider = null, hot = -1;
  const lean = { x: 0, y: 0 };

  // ---- everything that moves by itself is a spring
  const S = {}, spring = (n, v, k = 170, c = 20) => { S[n] = { v, to: v, s: 0, k, c }; };
  spring('a', AT[0]); spring('tail', AT[0], 34, 12); spring('ball', 0, 220, 20); spring('plate', -1, 190, 13); spring('leak', 0, 60, 16); spring('flood', 0, 26, 11); spring('full', 0, 22, 10); spring('win', 0, 90, 19); spring('ringA', 0, 90, 19); spring('rx', 0, 60, 9); spring('ry', 0, 60, 9); spring('ride', 0, 210, 21);
  [0, 1, 2].forEach(i => { spring('p' + i, 0, 150, 21); spring('b' + i, 0, 420, 17); }); TOOLS.forEach((_, i) => { spring('t' + i, 1, 150, 22); spring('u' + i, 0, 170, 22); });
  const set = (n, v) => { S[n].to = v; if (calm) { S[n].v = v; S[n].s = 0; } }, jump = (n, v) => { S[n].v = S[n].to = v; S[n].s = 0; };

  // ---- colours come from the page, so both themes work
  const hex = s => { s = s.trim(); if (s.length === 4) s = '#' + [...s.slice(1)].map(c => c + c).join(''); const n = parseInt(s.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), rgb = (c, a = 1) => `rgba(${c.map(v => Math.round(v)).join(',')},${(+a).toFixed(3)})`;
  const paintbox = () => { const c = getComputedStyle(document.documentElement), v = n => hex(c.getPropertyValue(n)), dark = document.documentElement.dataset.theme !== 'light', bright = getComputedStyle(host).getPropertyValue('--g') || '#d9e772', amber = getComputedStyle(ask).getPropertyValue('--g') || '#ffc56e';
    col = { dark, ink: v('--ink'), bg: v('--bg'), card: v('--card'), card2: v('--card-2'), lime: hex(bright), amber: hex(amber), coral: dark ? v('--coral') : mix(v('--coral'), [255, 255, 255], .35), white: [255, 255, 255] };
    const { ink, bg, card, card2, white } = col;
    const black = [0, 0, 0], tint = (c, k) => mix(c, col.lime, k);
    col.top = dark ? tint(mix(card2, bg, .12), .035) : mix(white, bg, .25); col.topHi = dark ? tint(mix(card2, ink, .15), .05) : white; col.topLo = dark ? mix(card2, bg, .42) : mix(bg, ink, .05);
    col.wall = dark ? mix(card, bg, .3) : mix(bg, ink, .13); col.wallHi = dark ? tint(mix(card2, ink, .1), .05) : mix(bg, ink, .02); col.wallLo = dark ? mix(bg, black, .3) : mix(bg, ink, .26);
    col.groove = dark ? mix(bg, black, .45) : mix(bg, ink, .32); col.floor = dark ? tint(mix(bg, black, .1), .06) : tint(mix(bg, ink, .1), .3); col.floorLo = dark ? mix(bg, black, .3) : tint(mix(bg, ink, .2), .2); col.well = dark ? mix(bg, black, .42) : mix(bg, ink, .17); };
  const TONE = () => tone === 'lime' ? col.lime : tone === 'amber' ? col.amber : col.coral;

  // ---- the camera: a real perspective, looking down at the ring. It banks a little under the marble's weight and with the pointer.
  const proj = (x, y, z) => { const X = x * cam.cr + z * cam.sr, Z = z * cam.cr - x * cam.sr, k = cam.D / (cam.D + y * cam.c - Z * cam.s) * cam.m; return [cam.x + X * k, cam.y - (y * cam.s + Z * cam.c) * k, k]; };
  const look = (th, bank = 0) => { cam.s = Math.sin(th); cam.c = Math.cos(th); cam.sr = Math.sin(bank); cam.cr = Math.cos(bank); };
  const on = (a, r = R.mid, z = 0) => proj(r * Math.cos(a), r * Math.sin(a), z);
  const measure = () => {
    const w = stage.clientWidth || stage.getBoundingClientRect().width, h = stage.clientHeight || stage.getBoundingClientRect().height; if (w < 40 || h < 40) return; W = w; H = h; D = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D);
    const big = W > 700, gap = big ? 16 : 6, tw = Math.min(big ? 168 : 116, (W - 20 - 3 * gap) / 4), th = big ? 72 : 55, low = big ? 28 : 19, rf = big ? 17 : 12, rt = big ? 11 : 7, toolY = H - low - th, x0 = W / 2 - 2 * tw - 1.5 * gap;
    R.h = big ? .088 : .115; G = { rest: big ? -.02 : -.028, rise: big ? .048 : .062, big, gap, tw, th, toolY, rf, rt, railY: toolY - rf - 1, x0, x1: W - x0, X: TOOLS.map((_, i) => x0 + tw / 2 + i * (tw + gap)) };
    toolB.forEach((b, i) => { b.style.cssText = `left:${(x0 + i * (tw + gap)).toFixed(1)}px;top:${toolY.toFixed(1)}px;width:${tw.toFixed(1)}px;height:${th}px`; });
    // fit the ring between the top of the stage and the rail: first the tilt, then the size
    const y0 = big ? 26 : 15, box = G.railY - rt - (big ? 36 : 20) - y0, wide = Math.min(W - 20, big ? 800 : 480); cam = { D: 4, m: 1, x: 0, y: 0, th: .8 };
    const size = th => { look(th); let x = 0, a = 1e9, b = -1e9; for (let i = 0; i < 90; i++) { const q = i / 90 * TAU, p = on(q, 1), u = on(q, 1, -R.h); x = Math.max(x, p[0]); a = Math.min(a, p[1]); b = Math.max(b, u[1], p[1]); } return [wide / 2 / x, a, b]; };
    let lo = .4, hi = 1.1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, [k, a, b] = size(m); (b - a) * k > box ? hi = m : lo = m; } const [k, a, b] = size(lo), f = Math.min(1, box / ((b - a) * k)); cam.th = lo; cam.m = k * f; cam.x = W / 2; cam.y = y0 - a * k * f + (box - (b - a) * k * f) / 2; look(lo);
    const inL = on(Math.PI, R.plate), inR = on(0, R.plate), up = on(Math.PI / 2, R.plate), dn = on(-Math.PI / 2, R.plate); mid.style.width = `${(inR[0] - inL[0]).toFixed(0)}px`; mid.style.height = `${(dn[1] - up[1]).toFixed(0)}px`; const half = (big ? 23 : 17) * on(AT[1])[2] / cam.m, act = on(AT[1], R.mid, .05)[1] - half, low0 = on(Math.PI / 2, R.plate, G.rest - G.rise)[1] - up[1]; G.midY = (up[1] + Math.min(dn[1], act - low0 + 4)) / 2; G.ballR = Math.max(11.5, .069 * cam.m); place();
  };

  // ---- drawing
  const loop = (r, z, rev) => { for (let i = 0; i <= 80; i++) { const p = on((rev ? -i : i) / 80 * TAU, r, z); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } g.closePath(); };
  const band = (a, b, z) => { g.beginPath(); loop(a, z); loop(b, z, true); };
  const arc = (r, z, a, b) => { g.beginPath(); const n = Math.max(2, Math.ceil(Math.abs(b - a) * 14)); for (let i = 0; i <= n; i++) { const p = on(a + (b - a) * i / n, r, z); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } };
  const across = (stops, x0 = cam.x - cam.m, x1 = cam.x + cam.m) => { const l = g.createLinearGradient(x0, 0, x1, 0); stops.forEach(([o, c]) => l.addColorStop(o, c)); return l; };
  const sweep = (c, stops) => { if (!g.createConicGradient) return across(stops.map(([o, s]) => [o, s])); const l = g.createConicGradient(0, c[0], c[1]); stops.forEach(([o, s]) => l.addColorStop(o, s)); return l; };
  const blob = (x, y, rx, ry, c, a) => { if (a <= .004) return; g.save(); g.translate(x, y); g.scale(1, ry / rx); const l = g.createRadialGradient(0, 0, 0, 0, 0, rx); l.addColorStop(0, rgb(c, a)); l.addColorStop(.45, rgb(c, a * .42)); l.addColorStop(1, rgb(c, 0)); g.fillStyle = l; g.fillRect(-rx, -rx, 2 * rx, 2 * rx); g.restore(); };

  const ring = () => {
    const c = proj(0, 0, 0), foot = proj(0, 0, -R.h), t = TONE(), leak = S.leak.v, { dark } = col, m = cam.m;
    // what it stands on: shadow, and a little of its own light
    blob(foot[0], foot[1] + m * .1, m * 1.34, m * 1.06, dark ? [0, 0, 0] : [60, 70, 90], dark ? .5 : .3); blob(foot[0], foot[1] + m * .2, m * 1.5, m * 1.1, t, (dark ? .1 : .16) + .13 * S.full.v);
    // the well in the middle: far wall, then the floor, with the light that leaks up from under the plate
    g.beginPath(); loop(R.in, 0); g.fillStyle = across([[0, rgb(col.wallLo)], [.3, rgb(mix(col.wall, t, .1 + .5 * leak))], [.62, rgb(mix(col.wallHi, t, .1 + .5 * leak))], [1, rgb(col.wallLo)]]); g.fill();
    g.save(); g.beginPath(); loop(R.in, 0); g.clip(); g.beginPath(); loop(R.in, -R.h); const w = g.createRadialGradient(foot[0], foot[1], m * .4, foot[0], foot[1], m * .82); w.addColorStop(0, rgb(mix(col.well, t, leak * .5))); w.addColorStop(1, rgb(mix(col.well, t, leak * (dark ? .92 : .95)))); g.fillStyle = w; g.fill(); g.restore();
    // outer wall
    const L = on(Math.PI, 1), Rr = on(0, 1), L2 = on(Math.PI, 1, -R.h), R2 = on(0, 1, -R.h), side = across([[0, rgb(col.wallLo)], [.2, rgb(col.wall)], [.4, rgb(col.wallHi)], [.68, rgb(col.wall)], [1, rgb(col.wallLo)]]);
    g.save(); g.beginPath(); g.rect(0, 0, W, H); loop(R.in, 0, true); g.clip('evenodd'); g.fillStyle = side; g.beginPath(); loop(1, -R.h); g.fill(); g.beginPath(); g.moveTo(L[0], L[1]); g.lineTo(Rr[0], Rr[1]); g.lineTo(R2[0], R2[1]); g.lineTo(L2[0], L2[1]); g.closePath(); g.fill(); g.restore();
    arc(1, -R.h, Math.PI * 1.02, Math.PI * 1.98); g.lineWidth = 1.4; g.strokeStyle = across([[0, rgb(t, 0)], [.5, rgb(t, dark ? .34 : .6)], [1, rgb(t, 0)]]); g.stroke();
    // top face: brushed metal, so the light runs round it
    band(1, R.in, 0); g.fillStyle = sweep(c, [[0, rgb(col.topLo)], [.2, rgb(col.topHi)], [.36, rgb(col.top)], [.52, rgb(col.topLo)], [.66, rgb(col.topHi)], [.84, rgb(col.top)], [1, rgb(col.topLo)]]); g.fill('evenodd');
    // the edges catch the light
    const edge = (r, z, a, lw) => { g.beginPath(); loop(r, z); g.lineWidth = lw; g.strokeStyle = sweep(c, [[0, rgb(col.white, a * .5)], [.25, rgb(col.white, a)], [.5, rgb(col.white, a * .35)], [.62, rgb(col.white, a)], [.8, rgb(col.white, a * .2)], [1, rgb(col.white, a * .5)]]); g.stroke(); };
    edge(.996, 0, dark ? .26 : 1, 1.2); edge(R.in + .004, 0, dark ? .16 : 1, 1);
    // the groove the marble runs in
    band(R.g2, R.g1, 0); g.fillStyle = rgb(col.groove); g.fill('evenodd'); g.save(); band(R.g2, R.g1, 0); g.clip('evenodd'); band(R.g2, R.g1, -R.dip); const fl = g.createLinearGradient(0, c[1] - m * .7, 0, c[1] + m * .8); fl.addColorStop(0, rgb(col.floorLo)); fl.addColorStop(1, rgb(col.floor)); g.fillStyle = fl; g.fill('evenodd'); g.restore();
    g.beginPath(); loop(R.g2, 0); g.lineWidth = 1; g.strokeStyle = rgb(dark ? mix(t, col.white, .3) : col.white, dark ? .2 : .9); g.stroke(); g.beginPath(); loop(R.g1, 0); g.strokeStyle = rgb(dark ? mix(t, col.white, .3) : col.white, dark ? .16 : .7); g.stroke();
    // the light in the groove: always a thread of it, all of it when the job is done
    const f = S.full.v, fa = S.ringA.v, thread = (lw, al) => { g.beginPath(); loop(R.mid, -R.dip); g.lineWidth = m * lw; g.strokeStyle = rgb(t, al); g.stroke(); };
    g.save(); band(R.g2, R.g1, 0); g.clip('evenodd'); const nt = G.big ? 24 : 12; for (let i = 0; i < nt; i++) { const q = i / (nt - 1); thread(.175 - q * .15, (dark ? .022 + q * .136 : .05 + q * .24) * 9 / nt); } g.restore(); g.lineCap = 'round';
    if (f > .01 && fa > .01) { const a0 = AT[2], a1 = a0 + TAU * clamp(f, 0, .9999), n = Math.ceil(80 * clamp(f)) + 1; g.save(); g.globalAlpha = clamp(fa); band(R.g2, R.g1, 0); g.clip('evenodd'); g.beginPath(); for (let i = 0; i <= n; i++) { const p = on(a0 + (a1 - a0) * i / n, R.g2, -R.dip); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } for (let i = n; i >= 0; i--) { const p = on(a0 + (a1 - a0) * i / n, R.g1, -R.dip); g.lineTo(p[0], p[1]); } g.closePath(); const y = g.createLinearGradient(0, c[1] - m * .7, 0, c[1] + m * .8); y.addColorStop(0, rgb(mix(t, col.bg, dark ? .62 : .3))); y.addColorStop(1, rgb(mix(t, col.bg, dark ? .32 : .05))); g.fillStyle = y; g.fill(); g.clip(); for (let i = 0; i < 6; i++) { g.beginPath(); loop(R.mid, -R.dip); g.lineWidth = m * (.13 - i * .02); g.strokeStyle = rgb(i > 4 ? mix(t, col.white, .5) : t, dark ? .17 : .3); g.stroke(); } g.restore(); }
  };
  const plate = () => {
    const z = G.rest + S.plate.v * G.rise, r = R.plate, t = TONE(), { dark } = col, m = cam.m, low = z < 0, win = S.flood.v, wa = clamp(S.win.v), c = proj(0, 0, z);
    g.save(); if (low) { g.beginPath(); loop(R.in, 0); g.clip(); }
    const base = dark ? mix(col.card2, col.card, .35) : mix(col.white, col.bg, .12), wall = dark ? mix(col.bg, [0, 0, 0], .1) : mix(col.bg, col.ink, .2);
    const l = on(Math.PI, r, z), q = on(0, r, z), l2 = on(Math.PI, r, z - .06), q2 = on(0, r, z - .06); g.fillStyle = across([[0, rgb(wall)], [.3, rgb(mix(wall, mix(col.wallHi, t, wa), .6))], [.7, rgb(wall)], [1, rgb(wall)]], l[0], q[0]); g.beginPath(); loop(r, z - .06); g.fill(); g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(q[0], q[1]); g.lineTo(q2[0], q2[1]); g.lineTo(l2[0], l2[1]); g.fill();
    g.beginPath(); loop(r, z); const f = g.createLinearGradient(0, c[1] - m * .55, 0, c[1] + m * .6); f.addColorStop(0, rgb(mix(base, dark ? col.ink : col.white, dark ? .015 : .4))); f.addColorStop(1, rgb(mix(base, dark ? col.ink : col.bg, dark ? .1 : .5))); g.fillStyle = f; g.fill();
    if (win > .004 && wa > .004) { g.save(); g.globalAlpha = wa; g.beginPath(); loop(r, z); g.clip(); g.beginPath(); loop(Math.max(.001, r * 1.06 * clamp(win)), z); const y = g.createLinearGradient(0, c[1] - m * .6, 0, c[1] + m * .6); y.addColorStop(0, rgb(mix(t, col.white, .34))); y.addColorStop(1, rgb(t)); g.fillStyle = y; g.fill(); if (win < .98) { g.lineWidth = m * .03; g.strokeStyle = rgb(col.white, .7 * (1 - win)); g.stroke(); } g.restore(); }
    g.beginPath(); loop(r - .003, z); g.lineWidth = 1.3; g.strokeStyle = sweep(c, [[0, rgb(col.white, .1)], [.25, rgb(mix(col.white, t, S.leak.v), (dark ? .16 : .9) + .5 * S.leak.v)], [.55, rgb(col.white, dark ? .1 : .9)], [.75, rgb(col.white, dark ? .24 : 1)], [1, rgb(col.white, .1)]]); g.stroke(); g.restore();
  };
  const cable = i => { const a = on(AT[1], R.out + .02, -R.h * .6), x0 = a[0] + (i - 1.5) * (G.big ? 22 : 13), y0 = a[1] + 2, x1 = G.X[i], y1 = G.railY - G.rt * .4, k = (y1 - y0) * .55; return q => { const u = 1 - q; return [u * u * u * x0 + 3 * u * u * q * x0 + 3 * u * q * q * x1 + q * q * q * x1, u * u * u * y0 + 3 * u * u * q * (y0 + k) + 3 * u * q * q * (y1 - k) + q * q * q * y1]; }; };
  const bench = () => {
    const { x0, x1, railY: y, rf, rt, big } = G, { dark } = col, e = big ? 12 : 8;
    TOOLS.forEach((_, i) => { const at = cable(i), line = (w, c) => { g.beginPath(); for (let j = 0; j <= 18; j++) { const p = at(j / 18); j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } g.lineCap = 'butt'; g.lineWidth = w; g.strokeStyle = c; g.stroke(); }, w = big ? 9 : 6, u = S['u' + i].v, t = TONE(), p = S['t' + i].v;
      line(w + 2, rgb(dark ? [0, 0, 0] : col.ink, dark ? .34 : .1)); line(w, rgb(dark ? mix(col.card2, col.ink, .04 + .06 * p) : mix(col.bg, col.ink, .12 - .06 * p))); line(w * .34, rgb(dark ? mix(col.lime, col.card2, .35) : mix(col.lime, col.ink, .25), .1 + .55 * p));
      if (u > .01) { g.globalCompositeOperation = dark ? 'lighter' : 'source-over'; line(w * 2.6, rgb(t, .12 * u)); g.globalCompositeOperation = 'source-over'; line(w * .8, rgb(t, u)); line(w * .28, rgb(col.white, .7 * u)); } });
    // the rail the tools plug into
    blob((x0 + x1) / 2, y + rf + 8, (x1 - x0) * .56, 26, dark ? [0, 0, 0] : [60, 70, 90], dark ? .5 : .22);
    g.beginPath(); g.moveTo(x0 + e, y - rt); g.lineTo(x1 - e, y - rt); g.lineTo(x1, y + 1); g.lineTo(x0, y + 1); g.closePath(); g.lineJoin = 'round'; g.fillStyle = across([[0, rgb(col.topLo)], [.2, rgb(col.topHi)], [.5, rgb(col.top)], [.75, rgb(col.topHi)], [1, rgb(col.topLo)]], x0, x1); g.fill();
    g.beginPath(); g.roundRect(x0, y, x1 - x0, rf, [2, 2, big ? 8 : 6, big ? 8 : 6]); const f = g.createLinearGradient(0, y, 0, y + rf); f.addColorStop(0, rgb(col.wallHi)); f.addColorStop(1, rgb(col.wall)); g.fillStyle = f; g.fill(); g.beginPath(); g.moveTo(x0 + 2, y + .6); g.lineTo(x1 - 2, y + .6); g.lineWidth = 1.2; g.strokeStyle = rgb(col.white, dark ? .26 : 1); g.stroke();
    TOOLS.forEach((t, i) => { const p = S['t' + i].v, x = G.X[i], w = big ? 34 : 22, h = big ? 5 : 4, miss = hot === i; g.beginPath(); g.roundRect(x - w / 2, y + rf / 2 - h / 2, w, h, h / 2); g.fillStyle = rgb(col.wallLo); g.fill(); if (p > .02 || miss) { const c = miss ? col.coral : col.lime; g.fillStyle = rgb(c, miss ? 1 : p * (dark ? .9 : 1)); g.fill(); blob(x, y + rf / 2, w * .95, rf * .9, c, .4 * (miss ? 1 : p)); } });
  };
  const marble = () => {
    const a = S.a.v, b = S.tail.v, t = TONE(), k = S.ball.v, { dark } = col, m = cam.m; if (k < .01) return;
    // the tail of light it leaves
    if (!hop && a - b > .01) { const n = G.big ? 34 : 18, from = Math.max(b, a - 2.2); g.save(); band(R.g2 + .012, R.g1 - .012, 0); g.clip('evenodd'); g.lineCap = 'butt'; for (let i = 0; i < n; i++) { const q = i / n, s0 = from + (a - from) * q; arc(R.mid, -R.dip, s0, a); g.lineWidth = m * (.012 + .088 * q); g.strokeStyle = rgb(mix(t, col.white, q * .4), 2.1 / n * k); g.stroke(); if (dark && i % 2 === 0) { arc(R.mid, -R.dip, s0, a); g.lineWidth = m * .14; g.strokeStyle = rgb(t, .36 / n * k); g.stroke(); } } g.restore(); }
    let p = on(a, R.mid, -R.dip + .066), r = G.ballR * p[2] / m, ground = on(a, R.mid, -R.dip);
    if (hop) { const q = clamp(hop.q), rr = R.mid * (1 - q), z = .1 + 4 * .42 * q * (1 - q) + (-.03) * q; p = on(a, rr, z); r = G.ballR * p[2] / m; ground = on(a, rr, q > .2 ? 0 : -R.dip); blob(ground[0], ground[1], r * 1.8, r * 1.1, [0, 0, 0], .4); }
    blob(ground[0], ground[1], r * 4.4, r * 3, t, (dark ? .55 : .7) * k); r *= .6 + .4 * k;
    const s = g.createRadialGradient(p[0] - r * .34, p[1] - r * .42, r * .08, p[0], p[1], r); s.addColorStop(0, rgb(col.white)); s.addColorStop(.32, rgb(mix(t, col.white, .55))); s.addColorStop(.74, rgb(t)); s.addColorStop(1, rgb(mix(t, [40, 44, 10], dark ? .3 : .42))); g.globalAlpha = Math.min(1, k * 1.5); g.beginPath(); g.arc(p[0], p[1], r, 0, TAU); g.fillStyle = s; g.fill(); g.globalAlpha = 1;
  };
  const place = () => { // the words move with the machine
    if (!cam) return; spots.forEach((n, i) => { const p = on(AT[i], R.mid, .05), k = p[2] / cam.m * (1 + .07 * S['b' + i].v); n.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-50%) scale(${k.toFixed(3)})`; });
    const z = G.rest + S.plate.v * G.rise, c = proj(0, 0, z), c0 = proj(0, 0, 0); mid.style.transform = `translate(${c[0].toFixed(1)}px,${(G.midY + c[1] - c0[1]).toFixed(1)}px) translate(-50%,-50%)`;
    if (rider) { const p = on(S.a.v, R.mid, .05), q = S.ride.v, w = rider.w / 2 + 8, x = rider.x + (p[0] + Math.cos(S.a.v) * (G.big ? 22 : 16) - rider.x) * q, y = rider.y + (p[1] + (G.big ? 48 : 35) * p[2] / cam.m - rider.y) * q; chip.style.transform = `translate(${clamp(x, w, W - w).toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; }
  };
  const scene = () => {
    const a = S.a.v, k = calm ? 0 : S.ball.v * .02; look(cam.th - (hop ? 0 : Math.sin(a) * k) + S.ry.v * .05, (hop ? 0 : Math.cos(a) * k * 1.3) + S.rx.v * .055);
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); ring(); plate(); bench();
    PLACES.forEach((_, i) => { const p = on(AT[i]), v = S['p' + i].v; blob(p[0], p[1] + 5, (G.big ? 78 : 54), (G.big ? 34 : 24), [0, 0, 0], col.dark ? .5 : .16); blob(p[0], p[1], G.big ? 130 : 84, G.big ? 84 : 56, TONE(), v * (col.dark ? .5 : .75)); });
    marble(); place();
  };

  // ---- time: one clock that only runs while the stage is on screen
  const after = (ms, fn) => { due.push([ms, fn]); };
  const step = dt => {
    let busy = false; const n = Math.max(1, Math.ceil(dt / .012)), h = dt / n; for (const k in S) { const s = S[k]; for (let i = 0; i < n; i++) { s.s += ((s.to - s.v) * s.k - s.s * s.c) * h; s.v += s.s * h; } if (Math.abs(s.to - s.v) < .001 && Math.abs(s.s) < .004) { s.v = s.to; s.s = 0; } else busy = true; }
    if (roll) { roll.t += dt * 1000; const q = clamp(roll.t / roll.ms); jump('a', roll.from + (roll.to - roll.from) * ease(q)); S.tail.to = S.a.v; busy = true; if (q >= 1) { const f = roll.done; roll = null; f?.(); } }
    if (hop) { hop.t += dt * 1000; hop.q = clamp(hop.t / hop.ms); busy = true; if (hop.q >= 1) { const f = hop.done; hop = null; f(); } }
    if (due.length) { busy = true; due[0][0] -= dt * 1000; if (due[0][0] <= 0) due.shift()[1](); }
    return busy;
  };
  const frame = now => { raf = -1; if (!G || fresh > 0) { fresh--; measure(); } if (!G) { raf = seen ? requestAnimationFrame(frame) : 0; return; } const dt = last ? Math.min(50, Math.max(0, now - last)) / 1000 : .016; last = now; const busy = step(dt); scene(); if ((busy || fresh > 0) && seen && !document.hidden) raf = requestAnimationFrame(frame); else raf = last = 0; };
  const go = () => { if (calm) { if (!G || fresh > 0) { fresh = 0; measure(); } if (G) scene(); return; } if (!raf && seen && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };

  // ---- what the machine does
  const tell = html => { say.innerHTML = html; if (!calm) say.animate?.([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); };
  const paint = v => { tone = v; spots.forEach(n => { n.dataset.hue = v; }); toolB[3].dataset.hue = asking ? 'amber' : 'lime'; };
  const view = v => { mid.dataset.view = v; };
  const row = ([k, t], now) => `<li data-k="${k}"${now ? ' class="n-now"' : ''}><i>${MARK[k] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${MARK[k]}</svg>` : ''}</i><span>${esc(t)}</span></li>`;
  const lines = (title, L, now = -1) => { $('b', list).textContent = title; const ul = $('ul', list); if (ul.children.length !== L.length) ul.innerHTML = L.map((l, i) => row(l, i === now)).join(''); else L.forEach((l, i) => { const li = ul.children[i], t = document.createElement('ul'); if (li.dataset.k !== l[0] || $('span', li).textContent !== l[1]) { t.innerHTML = row(l, i === now); const n = t.firstChild; if (li.dataset.k !== l[0]) n.classList.add('n-new'); li.replaceWith(n); } else li.classList.toggle('n-now', i === now); }); };
  const light = (i, v = 1) => { PLACES.forEach((_, j) => { const y = i === j ? v : 0; if (S['p' + j].to !== y) { set('p' + j, y); if (y) { S['b' + j].s = 5; } spots[j].classList.toggle('n-on', !!y); } }); if (calm) spots.forEach((n, j) => n.classList.toggle('n-on', i === j)); };
  const use = (id, v) => { const i = TOOLS.findIndex(t => t[0] === id); if (i < 0) return; set('u' + i, v); toolB[i].classList.toggle('n-on', !!v); };
  const carry = (text, from) => { chip.textContent = text; const i = TOOLS.findIndex(t => t[0] === from), p = on(S.a.v, R.mid, .05); rider = { w: Math.max(chip.offsetWidth || 0, text.length * (G.big ? 10 : 8.4) + 26), x: i < 0 ? p[0] : G.X[i], y: i < 0 ? p[1] : G.toolY + 16 }; jump('ride', 0); set('ride', 1); chip.classList.add('n-on'); };
  const drop = () => { chip.classList.remove('n-on'); setTimeout(() => { rider = null; }, 260); };
  const travel = (to, ms, done) => { const from = S.a.v, end = AT[to] + TAU * Math.ceil((from + .01 - AT[to]) / TAU); light(-1); roll = { from, to: end, t: 0, ms, done }; };
  const ANSWER = { trains: () => `<ul class="n-trains">${TRAINS.map(t => `<li${t === BEST ? ' class="n-best"' : ''}><span>${t.at}</span><b>${t.name}</b><em>${rs(t.fare)}</em></li>`).join('')}</ul>`,
    sum: () => `<p class="n-sum"><span>${PEOPLE} \u00d7 ${rs(BEST.fare)}</span><b>${rs(RIGHT)}</b></p>`, head: () => `<p class="n-sum"><span>${PEOPLE} \u00d7 ${rs(BEST.fare)}, in its head</span><b>${rs(SLIP)}</b></p>`, fix: () => `<p class="n-sum"><span>Not <s>${rs(SLIP)}</s></span><b>${rs(RIGHT)}</b></p>` };

  const still = () => { due = []; roll = hop = null; hot = -1; asking = false; rider = null; chip.classList.remove('n-on'); ask.classList.remove('n-on'); ask.hidden = true; stage.classList.remove('n-asks'); TOOLS.forEach(([id]) => use(id, 0)); light(-1); };
  const ready = () => { still(); P = null; paint('lime'); mid.classList.remove('n-win', 'n-end'); set('win', 0); set('ringA', 0); S.flood.to = S.flood.v; S.full.to = S.full.v; S.flood.s = S.full.s = 0; set('leak', .12); set('plate', -1); jump('ball', 0); set('ball', 1); jump('a', AT[0]); jump('tail', AT[0]); view('job'); go(); };
  const finish = e => {
    still(); lines(e.title, e.lines); view('list'); tell(e.say); runB.classList.remove('hue'); paint(e.tone === 'bad' ? 'coral' : e.tone === 'part' ? 'amber' : 'lime');
    mid.classList.add('n-end'); if (e.tone === 'win' || e.tone === 'kept') { jump('full', 0); set('full', 1); jump('ringA', 1); }
    if (e.tone === 'win') { set('leak', 1); jump('flood', 0); jump('win', 1); set('ball', 0); set('plate', 1.15); if (!calm) S.plate.s = -9; set('flood', 1); mid.classList.add('n-win'); if (!tugged) { tugged = true; toolB[1].classList.add('n-tug'); } } else { set('leak', e.tone === 'kept' ? .9 : .75); set('ball', .0); set('plate', e.used * .22); light(2); }
    go();
  };
  const F = [1, .74, .62, .62, .62]; let runs = 0, tugged = false;
  const round = i => { // one lap: think, act, look
    const l = lap = P.laps[i], f = F[Math.min(i, 4)] * (runs > 1 ? .85 : 1), left = P.laps.length - 1 - i, tl = P.laps.slice(0, i).reduce((L, x) => { if (x.line) L[x.job] = x.line; return L; }, plan([], 2).ends.none.lines.map((x, j) => j ? x : ['todo', 'Find a train']));
    lines(`Step ${l.n} of ${limit}`, tl, l.job); view('list'); light(0); tell(l.say);
    after(640 * f, () => travel(1, 480 * f, () => {
      light(1); if (l.ask) { after(240, () => stop(l)); return; }
      const t = l.tool; if (t) after(90, () => use(t, 1)); else if (l.miss) { hot = TOOLS.findIndex(x => x[0] === l.miss); }
      after(t ? 400 * f : 420, () => { carry(l.chip, t); after(380 * f, () => { use(t, 0); hot = -1; seeIt(l, i, f, tl, left); }); });
    }));
    go();
  };
  const seeIt = (l, i, f, tl, left) => travel(2, 540 * f, () => {
    light(2); drop(); const next = tl.map(x => [...x]); if (l.line) next[l.job] = l.line;
    if (l.show) { show.innerHTML = ANSWER[l.show](); view('show'); if (l.show === 'trains') after(480, () => show.classList.add('n-pick')); } show.classList.remove('n-pick');
    after(l.show ? (l.show === 'trains' ? 860 : 1000 * f + 200) : 180, () => { view('list'); lines(`Step ${l.n} of ${limit}`, next); set('plate', -1 + .42 * l.n); set('leak', Math.min(.7, .16 * l.n + .1)); });
    after(420 * f, () => left ? travel(0, 460 * f, () => round(i + 1)) : finish(P.ends.none));
  });
  const stop = l => { asking = true; paint('amber'); use('mail', 1); $('p', ask).textContent = l.ask; ask.hidden = false; stage.classList.add('n-asks'); void ask.offsetWidth; ask.classList.add('n-on'); tell(l.say); if (document.activeElement === runB) ask.focus({ preventScroll: true }); go(); };
  const reply = a => {
    if (!asking) return; const l = lap, had = ask.contains(document.activeElement), e = P.ends[a]; asking = false; paint('lime'); ask.classList.remove('n-on'); stage.classList.remove('n-asks'); if (had) runB.focus({ preventScroll: true });
    if (calm) { finish(e); return; } setTimeout(() => { if (!asking) ask.hidden = true; }, 260);
    tell(a === 'yes' ? 'You said yes, so <b>Email</b> sends it.' : 'You said not now, so <b>nothing is sent</b>.'); if (a === 'no') use('mail', 0); carry(a === 'yes' ? l.chip : l.no, 'mail');
    after(420, () => { use('mail', 0); travel(2, 520, () => { light(2); drop(); lines(`Step ${l.n} of ${limit}`, e.lines); after(420, () => { if (e.tone !== 'win') return finish(e); light(-1); hop = { t: 0, ms: 520, q: 0, done: () => finish(e) }; }); }); }); go();
  };
  const run = () => { ready(); runs++; P = plan(tools, limit); runB.classList.remove('hue'); if (calm) { const l = P.laps.at(-1); lap = l; if (!G) measure(); if (l.ask) { const e = P.ends.yes; lines(`Step ${l.n} of ${limit}`, e.lines.map((x, i) => i === 3 ? ['todo', 'Tell Asha'] : x[0] === 'bad' ? ['ok', x[1]] : x)); view('list'); set('leak', .5); set('plate', .2); jump('a', AT[1]); jump('tail', AT[1]); light(1); stop(l); } else { jump('a', AT[2]); jump('tail', AT[2]); finish(P.ends.none); } return; } round(0); };

  // ---- what the visitor does
  const wait = html => { ready(); runB.classList.add('hue'); tell(html); };
  host.addEventListener('click', e => {
    const t = e.target.closest('[data-tool]'), n = e.target.closest('[data-limit]'), a = e.target.closest('[data-say]'); begun = true;
    if (a) return reply(a.dataset.say); if (e.target.closest('.n-run')) return run();
    if (t) { const id = t.dataset.tool, i = TOOLS.findIndex(x => x[0] === id), out = tools.includes(id); tools = TOOLS.map(x => x[0]).filter(x => x === id ? !out : tools.includes(x)); t.setAttribute('aria-pressed', !out); set('t' + i, out ? 0 : 1); wait(out ? `<b>${TOOLS[i][1]}</b> is out. Press Run and see how it copes.` : `<b>${TOOLS[i][1]}</b> is back in. Press Run.`); }
    if (n) { limit = +n.dataset.limit; $$('[data-limit]', host).forEach(b => b.setAttribute('aria-pressed', b === n)); wait(`It may go round the loop <b>${limit} times</b> now. Press Run.`); }
  });
  if (matchMedia('(hover:hover)').matches && !calm) { stage.addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); S.rx.to = ((e.clientX - r.left) / r.width - .5) * 2; S.ry.to = ((e.clientY - r.top) / r.height - .5) * -2; go(); }); stage.addEventListener('pointerleave', () => { S.rx.to = S.ry.to = 0; go(); }); }
  const ro = new ResizeObserver(() => { fresh = Math.max(fresh, 1); if (calm || !raf) { measure(); if (G) scene(); } }); ro.observe(stage);
  const io = new IntersectionObserver(L => { const o = L[L.length - 1].isIntersecting; if (o && !seen) { seen = true; if (!begun) { begun = true; if (calm) run(); else { after(1200, () => { due = []; run(); }); } } go(); } else if (!o) { seen = false; cancelAnimationFrame(raf); raf = 0; } }, { threshold: .35 }); io.observe(stage);
  const wake = () => go(), re = () => { paintbox(); if (calm || !raf) { if (G) scene(); } }; document.addEventListener('visibilitychange', wake); document.addEventListener('themechange', re); document.fonts?.ready.then(() => { fresh = 2; go(); });
  paintbox(); jump('ball', 1); jump('leak', .12); tell('This is the job. The agent gets <b>four tools</b> and goes round the loop until it is done.'); fresh = 4; measure(); if (G) scene();
  return { destroy() { seen = false; due = []; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', wake); document.removeEventListener('themechange', re); } };
}
