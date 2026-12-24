// The step player. flow(host, project) draws project.flow as a working diagram and walks one item through it.
// All positions come from the maps below, so every line meets its tile exactly. Nothing here is measured from the page except the width of the host and of the words on the traveller.
import { icon, stepIcon } from './icons.js';
import { esc, el, calm } from './util.js';

const HOLD = 2400, PILL = 34, THINK = { ai: 460, person: 460, rule: 70, data: 70 }; // ms to read a step, height of the traveller in px, ms spent inside a part: AI and people take a moment, rules do not
const KIND = { ai: 'AI', rule: 'Fixed rule', person: 'Person', data: 'Data' };
const SAYS = { ai: 'AI does this', rule: 'No AI needed', person: 'A person decides' };

// icons that fit one project better than the shared one. Two are drawn here in the same style.
const own = { people: '<circle cx="9" cy="8.500" r="3.200"/><path d="M3 19.500c.3-3.500 2.600-5.500 6-5.500s5.700 2 6 5.500M15.500 5.600a3.200 3.200 0 0 1 0 5.800M17.500 14.300c2 .7 3.300 2.500 3.500 5.200"/>', cover: '<rect x="3.500" y="6" width="17" height="12" rx="3"/><path d="M7.500 10v4M10.500 10v4M13.500 10v4"/><path d="M17 12h.010"/>' };
const pic = n => own[n] ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${own[n]}</svg>` : icon(n);
const FIT = { 'email.in': 'mail', 'email.team': 'people', 'forms.read': 'pen', 'ids.page': 'id', 'ids.mask': 'cover', 'ids.out': 'shield', 'bills.in': 'bill', 'bills.pick': 'list' };

// ---- maps. phone: column 0 or 1, and y in px. wide: column (in pitches), lane 0 top or 1 bottom.
// links: "from>to" : "side side", sides t r b l, with an optional place along the side (b.3). alt: a road this item does not take. via: tiles passed on the way.
const MAPS = {
  forms: {
    phone: { h: 66, at: { in: [0, 0], find: [1, 62], read: [0, 124], sure: [1, 186], help: [0, 248], out: [1, 310] }, links: { 'help>out': 'b l' }, end: 'b' },
    wide: { links: { 'sure>help': 'r.32 b' }, end: 'b' },
    alt: [['sure', 'out', 'b t', 'r.74 l.74', 'If sure']],
  },
  email: {
    phone: { h: 66, at: { in: [0, 0], rules: [1, 62], junk: [0, 124], rescue: [1, 186], intent: [0, 248], team: [1, 310] }, links: { 'rescue>intent': 'b r', 'intent>team': 'b l' }, end: 'b' },
    wide: { links: { 'junk>rescue': 'r.68 t' }, end: 'b' },
    alt: [['junk', 'intent', 'b t', 'r.26 l.26', 'If real']],
  },
  ids: {
    phone: { h: 66, at: { in: [0, 0], page: [1, 62], box: [0, 124], mask: [0, 246], out: [1, 306] }, links: { 'box>mask': 'b t', 'mask>out': 'b l' }, end: 'b' },
    wide: { at: { in: [0, 0], page: [1, 1], box: [2, 0], mask: [3.2, 0], out: [4.2, 1] }, links: { 'page>box': 'r.32 b', 'box>mask': 'r l' }, end: 'b' },
    alt: [['page', 'out', 'b t', 'r.74 l.74', 'Other pages', 'left']],
  },
  bills: { phone: { h: 80, step: 82 } },
};

// ---- a road: straight pieces joined by exact quarter circles
const road = (pts, r) => {
  const P = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > .5), bits = []; let from = P[0], len = 0, d = `M${P[0][0]} ${P[0][1]}`;
  const line = to => { const l = Math.hypot(to[0] - from[0], to[1] - from[1]); if (l > .01) { const a = from; bits.push([len, l, t => [a[0] + (to[0] - a[0]) * t, a[1] + (to[1] - a[1]) * t]]); len += l; d += `L${to[0]} ${to[1]}`; } from = to; };
  const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  for (let i = 1; i < P.length - 1; i++) {
    const u = dir(P[i - 1], P[i]), v = dir(P[i], P[i + 1]), turn = u[0] * v[1] - u[1] * v[0]; if (Math.abs(turn) < .01) continue;
    const q = Math.min(r, (i > 1 ? .5 : 1) * u[2], (i < P.length - 2 ? .5 : 1) * v[2]), a = [P[i][0] - u[0] * q, P[i][1] - u[1] * q], b = [P[i][0] + v[0] * q, P[i][1] + v[1] * q], c = [a[0] + v[0] * q, a[1] + v[1] * q];
    line(a); const s = Math.atan2(a[1] - c[1], a[0] - c[0]), w = Math.sign(turn) * Math.PI / 2, l = q * Math.PI / 2; bits.push([len, l, t => [c[0] + q * Math.cos(s + w * t), c[1] + q * Math.sin(s + w * t)]]); len += l; d += `A${q} ${q} 0 0 ${turn > 0 ? 1 : 0} ${b[0]} ${b[1]}`; from = b;
  }
  line(P[P.length - 1]);
  return { d, len, at(s) { s = Math.max(0, Math.min(len, s)); for (const [o, l, f] of bits) if (s <= o + l) return f((s - o) / l); return P[P.length - 1]; } };
};
const OUT = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] };
const port = (b, spec, away = 0) => { const s = spec[0], f = +spec.slice(1) || .5, o = OUT[s]; return s === 'l' || s === 'r' ? [(s === 'r' ? b.x + b.w : b.x) + o[0] * away, b.y + b.h * f] : [b.x + b.w * f, (s === 'b' ? b.y + b.h : b.y) + o[1] * away]; };
const bend = (a, sa, b, sb) => (a[0] === b[0] || a[1] === b[1]) ? [a, b] : /[lr]/.test(sa) && /[tb]/.test(sb) ? [a, [b[0], a[1]], b] : /[tb]/.test(sa) && /[lr]/.test(sb) ? [a, [a[0], b[1]], b] : /[lr]/.test(sa) ? [a, [(a[0] + b[0]) / 2, a[1]], [(a[0] + b[0]) / 2, b[1]], b] : [a, [a[0], (a[1] + b[1]) / 2], [b[0], (a[1] + b[1]) / 2], b];
const rise = t => t ** 1.7, land = t => { const c = 1.15, u = t - 1; return 1 + (c + 1) * u ** 3 + c * u * u; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let uid = 0;
// terms that have an idea to play with in Learn
const LESSON = { RAG: 'rag', Embeddings: 'embeddings', 'AI agents': 'agents', LangGraph: 'agents', 'Typed tool calls': 'agents', 'Florence-2, fine-tuned': 'fine-tuning' };

export function flow(host, project) {
  const S = project.flow.steps, N = S.length, tid = S.map(s => s.at || s.id), map = MAPS[project.id] || {}, me = ++uid, agent = project.id === 'agents';
  const word = k => agent && k === 'ai' ? 'AI agent' : KIND[k], ids = [...new Set(tid)], first = Object.fromEntries(ids.map(t => [t, S[tid.indexOf(t)]]));
  const keys = []; const links = []; // links[i] = the roads walked to reach step i
  for (let i = 1; i < N; i++) { const v = map.via?.[S[i].id], w = v ? [[tid[i - 1], v], [v, tid[i]]] : [[tid[i - 1], tid[i]]]; links[i] = w.map(([a, b]) => a + '>' + b); links[i].forEach(k => keys.includes(k) || keys.push(k)); }
  const alts = (map.alt || []).map(a => ({ from: a[0], to: a[1], s: a[2], w: a[3], say: a[4], left: a[5] }));

  const root = el(`<div class="f-root${calm ? ' calm' : ''}" data-hue="${project.hue}" role="group" aria-label="How it works, step by step">
    <div class="f-pic"><div class="f-stage">
      ${map.loop ? `<div class="f-loop"></div><p class="f-turn">${icon('again')}<span>${esc(map.loop[2])}</span></p>` : ''}<svg class="f-roads" aria-hidden="true">${alts.map(() => '<path class="f-alt"/><path class="f-tip alt"/>').join('')}${keys.map(k => `<path class="f-road" data-k="${k}"/><path class="f-tip" data-k="${k}"/>`).join('')}${keys.map(k => `<path class="f-lit" data-k="${k}"/>`).join('')}<path class="f-lit f-last"/></svg>
      ${alts.map(a => `<span class="f-note alt">${esc(a.say)}</span>`).join('')}${S.map((s, i) => `<span class="f-note" data-i="${i}" aria-hidden="true">${esc(s.item)}</span>`).join('')}
      <div class="f-item" aria-hidden="true"><span></span></div>
      ${ids.map(t => { const s = first[t]; return `<button type="button" class="f-tile ${s.kind}" data-t="${t}"><span class="f-face"><span class="f-chip">${pic(FIT[project.id + '.' + s.id] || stepIcon[s.id] || 'info')}<em class="f-dots"><i></i><i></i><i></i></em><i class="f-tick">${icon('check')}</i></span><span class="f-nm">${esc(s.name)}</span></span><span class="sr">, ${word(s.kind)}</span></button>`; }).join('')}
      <div class="f-size" aria-hidden="true">${S.map(s => `<span class="f-item">${esc(s.item)}</span>`).join('')}</div>
    </div>
    <ul class="f-key" aria-label="What the shapes mean">${['ai', 'rule', 'person', 'data'].filter(k => S.some(s => s.kind === k)).map(k => `<li data-k="${k}"><i class="f-g ${k}"></i>${word(k)}</li>`).join('')}</ul></div>
    <div class="f-side"><div class="f-card">
      <div class="f-bar" role="slider" tabindex="0" aria-label="Step" aria-valuemin="1" aria-valuemax="${N}">${S.map((_, i) => `<span data-i="${i}"><i></i></span>`).join('')}</div>
      <div class="f-caps">${S.map((s, i) => `<div class="f-cap" data-i="${i}"><div class="f-head"><h3 class="f-name">${esc(s.name)}</h3><p class="f-kind"><i class="f-g ${s.kind}"></i>${s.kind === 'data' ? i ? i === N - 1 ? 'What comes out' : 'Kept for later' : 'What goes in' : agent && s.kind === 'ai' ? 'An AI agent does this' : SAYS[s.kind]}</p></div>
        <div class="f-text"><p class="f-say">${esc(s.say)}</p><p class="f-def" id="f${me}-${i}">${esc(s.def)}${LESSON[s.term] ? ` <a href="#/learn/${LESSON[s.term]}">Play with it</a>` : ""}</p></div>
        <div class="f-foot"><button type="button" class="f-term" aria-expanded="false" aria-controls="f${me}-${i}">${esc(s.term)}<i><b>?</b>${icon('x')}</i></button>${s.back ? `<span class="f-good">${icon('check')}Good catch</span>` : ''}</div></div>`).join('')}</div>
    </div>
    <div class="f-ctl"><button type="button" class="f-b f-prev" aria-label="Back one step"><span>${icon('left')}</span>${calm ? '<span>Back</span>' : ''}</button><button type="button" class="f-b f-play">${icon('play')}<span>Play</span></button><button type="button" class="f-b f-next" aria-label="Next step">${calm ? '<span>Next</span>' : ''}<span>${icon('right')}</span></button><p class="f-count"><b>1</b> of ${N}</p></div></div>
    <p class="sr f-live" aria-live="polite"></p></div>`);
  root.prepend(root.querySelector('.f-side')); host.replaceChildren(root);
  const q = s => root.querySelector(s), qq = s => [...root.querySelectorAll(s)];
  const stage = q('.f-stage'), svg = q('.f-roads'), item = q('.f-stage>.f-item'), words = item.firstElementChild, live = q('.f-live'), play = q('.f-play'), bar = q('.f-bar');
  const tile = Object.fromEntries(qq('.f-tile').map(b => [b.dataset.t, b])), notes = qq('.f-note[data-i]'), sizes = qq('.f-size .f-item'), caps = qq('.f-cap'), segs = qq('.f-bar>span');
  const lit = Object.fromEntries(qq('.f-lit[data-k]').map(p => [p.dataset.k, p])), tips = Object.fromEntries(qq('.f-tip[data-k]').map(p => [p.dataset.k, p]));

  let cur = 0, away = false, auto = false, touched = false, over = false, timer = 0, raf = 0, G = null, W = 0, mode = '';

  // ---- where everything sits
  const place = () => {
    const w = root.clientWidth; if (!w) return; const m = w >= 1020 ? 'wide' : w >= 700 ? 'mid' : 'thin';
    if (m !== mode) { mode = m; root.classList.remove('thin', 'mid', 'wide'); root.classList.add(m); if (map.loop) q('.f-loop').hidden = q('.f-turn span').hidden = m !== 'wide'; } root.classList.toggle('snug', m === 'wide' && w < 1130);
    W = m === 'thin' ? Math.min(w, 460) : m === 'mid' ? Math.min(430, Math.round((w - 48) * .54)) : w - 56;
    const wide = m === 'wide', M = (wide ? map.wide : map.phone) || {}, n = ids.length, B = {}; let H = 0, left = 0;
    if (wide) {
      const at = M.at || Object.fromEntries(ids.map((t, i) => [t, [i, i % 2]])), span = Math.max(...Object.values(at).map(a => a[0])), tw = clamp(Math.round(W / (span + 1) * .8), 118, 176), th = n < 5 ? 124 : 112, pitch = Math.min((W - tw) / span, 268), gap = n < 5 ? 56 : 46, top = 20;
      left = Math.round((W - pitch * span - tw) / 2); for (const t of ids) B[t] = { x: Math.round(left + at[t][0] * pitch), y: top + at[t][1] * (th + gap), w: tw, h: th }; H = top * 2 + th * 2 + gap;
    } else {
      const h = M.h || 62, st = M.step || 56, at = M.at || Object.fromEntries(ids.map((t, i) => [t, [i % 2, i * st]])), tw = Math.round((W - 36) / 2);
      for (const t of ids) { B[t] = { x: at[t][0] ? W - tw : 0, y: at[t][1], w: tw, h }; H = Math.max(H, at[t][1] + h); } if (M.end === 'b') H += 26;
    }
    const auto2 = (a, b) => { const p = B[a], o = B[b], up = o.y < p.y, rt = o.x > p.x; return ids.indexOf(b) < ids.indexOf(a) ? `${rt ? 'r' : 'l'} b` : `${rt ? 'r' : 'l'} ${up ? 'b' : 't'}`; };
    const R = {}, r = wide ? 18 : 14, TIP = 7;
    for (const k of keys) { const [a, b] = k.split('>'), [sa, sb] = (M.links?.[k] || auto2(a, b)).split(' '), p0 = port(B[a], sa), p1 = port(B[b], sb), pts = bend(p0, sa, p1, sb), last = pts.slice(0, -1).concat([port(B[b], sb, TIP)]); R[k] = { a, b, sa, sb, pts, road: road(last, r), tip: tipAt(p1, sb) }; }
    alts.forEach((a, i) => { const [sa, sb] = (wide ? a.w : a.s).split(' '), pts = bend(port(B[a.from], sa, 2), sa, port(B[a.to], sb, TIP), sb), o = road(pts, r), ps = svg.children, nt = qq('.f-note.alt')[i]; ps[i * 2].setAttribute('d', o.d); ps[i * 2 + 1].setAttribute('d', tipAt(port(B[a.to], sb), sb)); const c = o.at(o.len / 2), up = pts[0][0] === pts[1][0]; nt.classList.toggle('side', up); nt.classList.toggle('left', up && !!a.left); nt.style.left = c[0] + (up ? a.left ? -10 : 10 : 0) + 'px'; nt.style.top = c[1] + (up ? 0 : 13) + 'px'; if (!up && a.w.includes('.2')) nt.style.top = c[1] - 13 + 'px'; });
    // free space left and right of a point, between the tiles on that height
    const room = (x, y) => { let lo = wide ? 0 : 0, hi = W; for (const b of Object.values(B)) if (b.y < y + PILL / 2 && b.y + b.h > y - PILL / 2) { if (b.x + b.w / 2 < x) lo = Math.max(lo, b.x + b.w + 7); else hi = Math.min(hi, b.x - 7); } return [lo, hi]; };
    // where the traveller rests after each step
    const rest = S.map((s, i) => {
      const pw = sizes[i].offsetWidth || 120, b = B[tid[i]]; let x, y, over = false, side = 'l', nx = 0, ny = 0, out = null;
      if (i < N - 1) {
        const L = out = R[links[i + 1][0]], p = L.pts, c = p.length > 2 ? p[1] : [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2]; x = c[0]; y = c[1]; const [lo, hi] = room(x, y); x = hi - lo > pw ? clamp(x, lo + pw / 2, hi - pw / 2) : (lo + hi) / 2;
        const v = p.length > 2 ? Math.sign((p[0][0] === c[0] ? p[0][1] : p[2][1]) - c[1]) : 0; // the upright part goes up or down from the level part: the words sit on the other side
        if (p.length > 2) { nx = x; ny = y - v * 13; side = 'c'; } else if (p[0][0] === p[1][0]) { nx = x + 11; ny = y; } else { nx = x; ny = y - 13; side = 'c'; }
      } else { const e = M.end || (wide ? b.y > 60 ? 'b' : 't' : ''); if (e) { x = clamp(b.x + b.w / 2, pw / 2, W - pw / 2 + (wide ? 14 : 0)); y = e === 'b' ? b.y + b.h + 9 : b.y - 5; over = true; } else { y = b.y + b.h / 2; const rt = room(b.x + b.w + 40, y), lf = room(b.x - 40, y); if (rt[1] - rt[0] > pw && b.x < W / 2) x = clamp((b.x + b.w + W) / 2, rt[0] + pw / 2 + 4, rt[1] - pw / 2); else x = clamp(b.x / 2, lf[0] + pw / 2, lf[1] - pw / 2 - 4); } nx = x; ny = y; side = 'c'; }
      return { x, y, pw, over, side, nx, ny, out };
    });
    // the walk out of a tile, and the walk to the next one
    const mid = b => [b.x + b.w / 2, b.y + b.h / 2], inside = (b, spec) => { const p = port(b, spec); return /[lr]/.test(spec) ? [b.x + b.w / 2, p[1]] : [p[0], b.y + b.h / 2]; };
    const exit = S.map((s, i) => { const d = rest[i], b = B[tid[i]]; if (!d.out) return road([mid(b), [d.x, d.y]], 1); const p = d.out.pts, a = inside(b, d.out.sa), z = [d.x, d.y]; return road(p.length > 2 && Math.abs(p[1][0] - z[0]) < .5 && Math.abs(p[1][1] - z[1]) < .5 ? [a, p[1]] : p[0][0] === p[1][0] && p.length > 2 ? [a, p[1], z] : [a, z], r); });
    const enter = S.map((s, i) => { if (!i) return null; const d = rest[i - 1], ks = links[i], P = [[d.x, d.y]]; ks.forEach((k, j) => { const L = R[k]; if (L.pts.length > 2) P.push(L.pts[1]); if (j < ks.length - 1) P.push(mid(B[L.b])); }); const L = R[ks[ks.length - 1]]; P.push(inside(B[L.b], L.sb)); if (d.out.pts.length > 2 && d.out.pts[0][0] === d.out.pts[1][0] && Math.abs(P[0][1] - P[1][1]) < .5 && (P[0][0] - P[1][0]) * (P[2][0] - P[1][0]) > 0) P.splice(1, 1); return road(P, r); });
    const part = S.map((s, i) => { const d = rest[i]; if (!d.out) return 0; const p = d.out.pts, up = p[0][0] === p[1][0]; return clamp((p.length > 2 && up ? Math.abs(p[1][1] - p[0][1]) + Math.abs(d.x - p[1][0]) : Math.abs(d.x - p[0][0]) + Math.abs(d.y - p[0][1])) / d.out.road.len, 0, 1); });
    G = { B, R, rest, exit, enter, part, H };
    stage.style.width = W + 'px'; stage.style.height = H + 'px'; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
    for (const t of ids) { const b = B[t], z = tile[t].style; z.left = b.x + 'px'; z.top = b.y + 'px'; z.width = b.w + 'px'; z.height = b.h + 'px'; }
    for (const k of keys) { const o = R[k]; q(`.f-road[data-k="${k}"]`).setAttribute('d', o.road.d); lit[k].setAttribute('d', o.road.d); tips[k].setAttribute('d', o.tip); }
    if (map.loop) { // a plate behind the parts that repeat, and a turning arrow in the middle of the round trip
      const a = B[map.loop[0]], b = B[map.loop[1]], z = q('.f-loop').style, g = wide && W < 1060 ? 8 : 16, x0 = Math.min(a.x, b.x) - (g > 8 ? 34 : 42), y0 = Math.min(a.y, b.y) - 16, c = q('.f-turn').style; z.left = x0 + 'px'; z.top = y0 + 'px'; z.width = Math.max(a.x + a.w, b.x + b.w) + g - x0 + 'px'; z.height = Math.max(a.y + a.h, b.y + b.h) + 16 - y0 + 'px';
      c.left = (a.x + a.w / 2 + b.x + b.w / 2) / 2 + 'px'; c.top = (a.y + a.h / 2 + b.y + b.h / 2) / 2 + 'px';
    }
    { const d = rest[N - 1], b = B[tid[N - 1]]; q('.f-last').setAttribute('d', d.over ? '' : `M${d.x > b.x ? b.x + b.w : b.x} ${d.y}L${d.x} ${d.y}`); }
    notes.forEach((o, i) => { const d = rest[i]; o.classList.toggle('side', d.side === 'l'); o.style.left = d.nx + 'px'; o.style.top = d.ny + 'px'; });
    stop(); still();
  };
  const tipAt = (p, s) => { const o = OUT[s[0]], n = [-o[1], o[0]], a = 9, b = 5.5, z = [p[0] + o[0] * 2.5, p[1] + o[1] * 2.5]; return `M${z[0]} ${z[1]}L${z[0] + o[0] * a + n[0] * b} ${z[1] + o[1] * a + n[1] * b}L${z[0] + o[0] * a - n[0] * b} ${z[1] + o[1] * a - n[1] * b}Z`; };

  // ---- drawing one moment
  const move = (p, k = 1, o = 1) => { item.style.transform = `translate(${p[0].toFixed(2)}px,${p[1].toFixed(2)}px) translate(-50%,-50%) scale(${k.toFixed(3)})`; item.style.opacity = o; };
  const fill = (k, f) => { const l = G.R[k].road.len, p = lit[k]; p.style.strokeDasharray = `${l} ${l + 20}`; p.style.strokeDashoffset = l * (1 - f); p.style.opacity = f > 0 ? 1 : 0; tips[k].classList.toggle('on', f >= .995); };
  const walked = i => { const s = new Set(); for (let j = 1; j <= i; j++) links[j].forEach(k => s.add(k)); return s; };
  const paint = (i, quiet) => { root.classList.toggle('last', i === N - 1 && !quiet); root.classList.toggle('round', !!S[i].back || !!S[i].at); // tiles, words, caption, bar for step i. quiet: the traveller is still inside the tile
    const now = tid[i], past = new Set(tid.slice(0, i + 1)); for (const t of ids) { const b = tile[t]; b.classList.toggle('now', t === now); b.classList.toggle('done', past.has(t) && t !== now); if (t === now) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }
    const shown = new Map(); for (let j = 0; j < i; j++) shown.set(links[j + 1][0], j); if (i < N - 1) shown.delete(links[i + 1][0]); const on = new Set(shown.values()); notes.forEach((o, j) => o.classList.toggle('on', on.has(j)));
    caps.forEach((c, j) => { c.classList.toggle('on', j === i); if (j !== i) shut(c); }); segs.forEach((g, j) => { g.classList.toggle('done', j < i); g.classList.toggle('now', j === i); }); q('.f-count b').textContent = i + 1; bar.setAttribute('aria-valuenow', i + 1); bar.setAttribute('aria-valuetext', `${i + 1} of ${N}, ${S[i].name}`);
    qq('.f-key li').forEach(l => l.classList.toggle('on', l.dataset.k === S[i].kind)); words.textContent = S[i].item; item.classList.toggle('back', !!S[i].back); item.classList.toggle('over', G.rest[i].over && !quiet); q('.f-prev').setAttribute('aria-disabled', i === 0); q('.f-next').setAttribute('aria-disabled', i === N - 1);
  };
  const still = () => { if (!G) return; const w = walked(cur); keys.forEach(k => fill(k, w.has(k) ? 1 : 0)); const k = links[cur + 1]?.[0]; if (k && !w.has(k)) fill(k, G.part[cur]); paint(cur); move([G.rest[cur].x, G.rest[cur].y]); };
  const nudge = (t, p, z) => { const b = tile[t], d = Math.hypot(z[0] - p[0], z[1] - p[1]) || 1; b.style.setProperty('--dx', (z[0] - p[0]) / d * 5 + 'px'); b.style.setProperty('--dy', (z[1] - p[1]) / d * 5 + 'px'); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); };
  const tween = (ms, step, done) => { const t0 = performance.now(); const f = t => { const p = clamp((t - t0) / ms, 0, 1); step(p); if (p < 1) raf = requestAnimationFrame(f); else done?.(); }; raf = requestAnimationFrame(f); };
  const calmDown = () => ids.forEach(t => tile[t].classList.remove('busy'));
  const stop = () => { calmDown(); cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; };

  // ---- one step forward: into the tile, the words change inside, out the other side
  const emerge = (i, then) => { const e = G.exit[i], w = walked(i), k = links[i + 1]?.[0], open = k && !w.has(k); tween(clamp(250 + e.len * .9, 320, 460), p => { const s = land(p) * e.len, z = s > e.len ? (() => { const a = e.at(e.len - 1), b = e.at(e.len), x = s - e.len; return [b[0] + (b[0] - a[0]) * x, b[1] + (b[1] - a[1]) * x]; })() : e.at(s); move(z, .72 + .28 * Math.min(1, p * 1.5), Math.min(1, p * 5)); if (open) fill(k, G.part[i] * Math.min(1, land(p))); }, () => { item.classList.toggle('over', G.rest[i].over); move([G.rest[i].x, G.rest[i].y]); then?.(); }); if (G.rest[i].over) item.classList.add('over'); };
  const walk = (i, then) => {
    const e = G.enter[i], ks = links[i], old = walked(i - 1), a = G.part[i - 1], fresh = ks.filter(k => !old.has(k)); item.classList.remove('over'); let passed = ks.length < 2;
    tween(clamp(230 + e.len * 1.15, 340, 900), p => {
      const f = ks.length > 1 ? p : rise(p), s = f * e.len; move(e.at(s), 1 - .28 * clamp((p - .6) / .4, 0, 1), 1 - clamp((p - .9) / .1, 0, 1));
      fresh.forEach(k => { const j = ks.indexOf(k), lo = j / ks.length, u = clamp((f - lo) * ks.length * 1.25, 0, 1); fill(k, j === 0 ? a + (1 - a) * u : u); });
      if (!passed && f > .42) { passed = true; nudge(ks[0].split('>')[1], e.at(s - 6), e.at(s)); }
    }, () => { fresh.forEach(k => fill(k, 1)); paint(i, true); nudge(tid[i], e.at(e.len - 8), e.at(e.len)); tile[tid[i]].classList.add('busy'); timer = setTimeout(() => { calmDown(); emerge(i, then); }, THINK[S[i].kind]); });
  };

  // ---- playing
  const face = () => { const ended = over && cur === N - 1; root.classList.toggle('playing', auto); root.classList.toggle('ended', ended); play.classList.toggle('again', ended && !auto); play.innerHTML = auto ? icon('pause') + '<span>Pause</span>' : ended ? icon('again') + `<span>${calm ? 'Start again' : 'Replay'}</span>` : icon('play') + '<span>Play</span>'; };
  const hold = () => { clearTimeout(timer); const g = segs[cur], ms = HOLD + clamp((S[cur].say.length - 34) * 22, 0, 500) - (cur ? THINK[S[cur].kind] - 70 : 0); g.classList.remove('run'); g.style.setProperty('--ms', ms + 'ms'); void g.offsetWidth; g.classList.add('run'); timer = setTimeout(() => { g.classList.remove('run'); if (cur < N - 1) { cur++; walk(cur, hold); } else { over = true; auto = false; face(); } }, ms); };
  const start = again => { place(); stop(); if (again || (over && cur === N - 1)) cur = 0; over = false; auto = true; live.textContent = ''; still(); face(); if (cur === 0 && !calm) { nudge(tid[0], [0, 0], [0, 1]); emerge(0, hold); } else hold(); };
  const rest = () => { if (auto) { stop(); auto = false; segs.forEach(g => g.classList.remove('run')); still(); face(); } };
  const go = (i, say = true) => { i = clamp(i, 0, N - 1); const next = i === cur + 1; stop(); auto = false; segs.forEach(g => g.classList.remove('run')); touched = true; if (next && !calm && G) { still(); cur = i; walk(i); } else { cur = i; still(); if (!calm) { item.classList.remove('pop'); void item.offsetWidth; item.classList.add('pop'); } } over = i === N - 1; face(); if (say) live.textContent = `${i + 1} of ${N}. ${S[i].name}. ${S[i].say} Result: ${S[i].item}.`; };
  const shut = c => { if (!c.classList.contains('open')) return; c.classList.remove('open'); c.querySelector('.f-term').setAttribute('aria-expanded', 'false'); };

  root.addEventListener('click', e => {
    const t = e.target.closest('button,.f-bar'); touched = true; away = false; if (t === play) { if (auto) rest(); else if (calm) go(0); else start(); return; }
    if (!t) return rest();
    if (t.matches('.f-prev,.f-next')) { const n = cur + (t.matches('.f-next') ? 1 : -1); if (n < 0 || n >= N) rest(); else { go(n); if (calm && over) play.focus(); } }
    else if (t.matches('.f-tile')) { const own = tid.map((x, i) => x === t.dataset.t ? i : -1).filter(i => i >= 0), at = own.indexOf(cur); go(at < 0 ? own.find(i => i > cur) ?? own[0] : own[(at + 1) % own.length]); }
    else if (t.matches('.f-term')) { rest(); const c = t.closest('.f-cap'), on = c.classList.toggle('open'); t.setAttribute('aria-expanded', on); live.textContent = on ? S[cur].def : ''; }
    else if (t === bar) { const g = e.target.closest('span[data-i]'); if (g) go(+g.dataset.i); }
  });
  root.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); away = false; go(cur + d); } else if (e.target === bar && (e.key === 'Home' || e.key === 'End')) { e.preventDefault(); go(e.key === 'Home' ? 0 : N - 1); } });

  // ---- starts once by itself, when most of it can be seen. Rests while out of sight.
  let vis = 0, capVis = 0; const look = () => { const ok = vis >= .6 && capVis >= .6 && !document.hidden; if (ok && !touched && !calm && G) { touched = true; start(true); } else if (auto && (vis < .2 || document.hidden)) { away = true; rest(); } else if (away && ok) { away = false; if (!auto && !over) start(); } };
  const io = new IntersectionObserver(L => { for (const x of L) if (x.target === root) vis = Math.max(x.intersectionRatio, x.isIntersecting && x.rootBounds ? x.intersectionRect.height / x.rootBounds.height > .85 ? 1 : 0 : 0); else capVis = x.intersectionRatio; look(); }, { threshold: [0, .2, .4, .6, .7, .8, .9, 1] }); io.observe(root); io.observe(q('.f-caps'));
  document.addEventListener('visibilitychange', look); const ro = new ResizeObserver(() => { if (Math.abs(root.clientWidth - (place.w || 0)) > .5) { place.w = root.clientWidth; const was = auto; place(); if (was) start(); look(); } }); ro.observe(root);
  document.fonts?.ready?.then(() => { if (root.isConnected && !auto) place(); }); place(); face();
  return { go: i => go(i, false), play: () => { touched = true; start(); }, pause: rest, destroy() { stop(); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', look); root.remove(); } };
}
