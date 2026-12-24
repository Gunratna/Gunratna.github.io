// Three small moving pictures for the project cards: agents, search, forms.
// scene(host) -> {play(), pause(), destroy()}. Everything is sized in em, and 1em is a twentieth of the scene's width.
import { el, calm, timeline } from './util.js';
import { icon } from './icons.js';
import { byId } from './content.js';

// Every step only adds a class to the root, so the whole picture is described in the css.
function make(host, id, label, html, steps, { rest = 2000 } = {}) {
  const root = el(`<div class="s1-root s1-${id}" data-hue="${byId[id].hue}" role="img" aria-label="${label}"><div class="s1-stage" aria-hidden="true">${html}</div></div>`);
  host.append(root);
  const fit = w => { if (w) root.style.fontSize = (w / 20).toFixed(3) + 'px'; };
  fit(root.clientWidth || host.clientWidth);
  const ro = new ResizeObserver(L => fit(L[L.length - 1].contentRect.width)); ro.observe(root);
  const used = new Set(), on = c => () => { used.add('s1-at-' + c); root.classList.add('s1-at-' + c); };
  const clear = () => { root.classList.remove(...used); used.clear(); }; // everything glides back to the first frame, so the loop never goes blank
  const run = steps.map(([ms, s]) => [ms, on(s)]);
  const ms = steps.reduce((a, s) => a + s[0], 0) + rest * .7; if (calm) { run.forEach(s => s[1]()); return { ms, play() {}, pause() {}, still() {}, again() {}, destroy() { ro.disconnect(); root.remove(); } }; }
  const t = timeline(run, { rest, reset: clear });
  return { ms, still() { t.end(); }, again() { root.classList.remove('s1-still'); t.stop(); t.play(); }, play() { root.classList.remove('s1-still'); t.play(); }, pause() { root.classList.add('s1-still'); t.pause(); }, destroy() { t.stop(); ro.disconnect(); root.remove(); } };
}

const tick = '<svg class="s1-tick" viewBox="0 0 24 24"><path d="m6 12.600 4 4L18 8.200"/></svg>';
const face = '<b class="s1-letter">A</b>';
const roll = (a, b) => `<span class="s1-roll"><span>${a}</span><span>${b}</span></span>`;

/* ---------- agents: a request becomes code, a person says yes ---------- */
function agents(host) {
  const line = (k, html) => `<div class="s1-ln s1-ln-${k}"><i>${k.startsWith('add') ? '+' : k === 'del' ? '-' : ' '}</i><code>${html}</code></div>`;
  const hex = (c, x = '') => `<span class="s1-hex"><b style="background:${c}"></b>${c}${x}</span>`;
  const set = (k) => `<div class="s1-set s1-set-${k}"><div class="s1-set-h">Settings</div>
    <div class="s1-set-r">${icon('moon')}<span>Dark mode</span><span class="s1-sw ${k === 'dark' ? 's1-sw-on' : ''}"><b></b></span></div>
    <div class="s1-set-r">${icon('mail')}<span>Messages</span><span class="s1-sw s1-sw-on"><b></b></span></div>
    <div class="s1-set-r">${icon('lock')}<span>Privacy</span>${icon('next')}</div></div>`;
  return make(host, 'agents', 'Someone asks for a dark mode. AI agents plan it, write the code and check it. A person approves, and the app turns dark.', `
    <div class="s1-ask"><span class="s1-say">Add a dark mode</span><span class="s1-ava">${face}</span></div>
    <div class="s1-win s1-plan"><div class="s1-bar"><span class="dotc">${icon('list')}</span><b>Planner</b></div>
      <div class="s1-task s1-task1"><span class="s1-box">${tick}</span>Add the switch</div>
      <div class="s1-task s1-task2"><span class="s1-box">${tick}</span>Change the colours</div></div>
    <div class="s1-app">${set('light')}<div class="s1-wipe"><div>${set('dark')}</div></div></div>
    <div class="s1-win s1-code"><div class="s1-bar"><span class="dotc">${icon('code')}</span><b>Coder</b><span class="s1-file">theme.css</span></div>
      <div class="s1-lines">${line('', '.dark {')}${line('del', '  color-scheme: light;')}${line('add', '  color-scheme: dark;')}${line('add', '  --page: ' + hex('#17181b', ';'))}
        ${line('add s1-ln-text', '  --text: ' + hex('#f5f4f1', ';'))}${line('', '}')}</div>
      <div class="s1-win s1-note"><span class="dotc">${icon('eye')}</span><span class="s1-note-t"><small>Reviewer</small>${roll('Reading it', 'Easy to read')}</span><span class="s1-aa"><b>Aa</b><b>Aa</b></span></div></div>
    <div class="s1-win s1-yes"><span class="s1-ava">${face}</span><span class="s1-yes-t"><b>Asha Demo</b><small>Has final say</small></span><span class="s1-go">${roll('Approve', tick + 'Approved')}</span></div>
    <svg class="s1-cur" viewBox="0 0 24 24"><path d="M5 2.800 19.500 11l-6.400 1.700-3.300 6z"/></svg>`,
    [[900, 'a1'], [480, 'a2'], [800, 'b'], [1650, 'b1'], [1050, 'b2'], [1300, 'c'], [650, 'c1'], [520, 'c2'], [180, 'c3']], { rest: 2100 });
}

/* ---------- search: a name goes in, the exact page comes back ---------- */
function search(host) {
  const row = (n, pages, hit) => `<div class="s1-row s1-row${n}"><i></i><span class="s1-doc">${icon('file')}</span><b>Order ${n}</b>${roll(pages + ' pages', hit)}</div>`;
  const name = 'Ravi Sample', letters = [...name].map((c, i) => `<span class="s1-ch" style="--d:${i * 70}ms">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
  return make(host, 'search', 'A name is typed in. The app reads the orders, finds the right page and answers: banned from trading.', `
    <div class="s1-list">${row(12, 26, 'No match')}${row(13, 8, 'No match')}${row(14, 40, '1 match')}${row(15, 17, 'No match')}</div>
    <div class="s1-win s1-field">${icon('search')}<span class="s1-typed"><span class="s1-ph">Check a name</span><span class="s1-name">${letters}</span></span><span class="s1-send">${icon('right')}</span></div>
    <div class="s1-win s1-pass"><div class="s1-bar"><span class="dotc">${icon('file')}</span><b>Order 14</b><span class="s1-file">Page 6</span></div>
      <p>Ravi Sample <mark>may not trade<u><i><span>may not trade</span></i></u></mark> in shares until March 2027.</p></div>
    <div class="s1-ans"><span class="s1-ban"><svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.300"/><path d="m6.300 6.300 11.400 11.400"/></svg></span><span class="s1-ans-t"><b>Banned from trading</b><span class="s1-src">${icon('link')}<span>Order 14, page 6</span></span></span></div>`,
    [[650, 'a'], [1050, 'a1'], [250, 'r12'], [430, 'r13'], [430, 'r14'], [650, 'b'], [600, 'b1'], [850, 'c'], [500, 'c1']], { rest: 2400 });
}

/* ---------- forms: handwriting becomes data ---------- */
// Handwriting drawn as pen strokes. Points sit on a baseline at y = 0, capitals reach about -18. ink() gives each stroke the uneven width of a real pen.
const G = {
  A: [12.4, [[0, .6], [3.300, -8.500], [6.300, -17.600], [7, -18.300], [9, -9.500], [11.600, .8]], [[1.800, -5.800], [6, -6.900], [11.800, -7.200]]],
  s: [7.2, [[6.200, -8.400], [4.200, -10], [1.500, -8.900], [1.800, -6.500], [4.700, -4.700], [5.700, -2.200], [3.400, .1], [.2, -1]]],
  h: [8.6, [[1.800, -18.800], [1, -9], [.4, .2], [.7, -2.500], [2.200, -7.600], [4.600, -9.800], [6.500, -8], [6.400, -3.600], [6.900, -.3], [8.800, -.6]]],
  a: [8.8, [[6.600, -8.300], [4.400, -9.800], [1.500, -7.900], [.4, -3.700], [1.900, -.2], [4.500, -1.700], [6.500, -6.600], [7.100, -9.200], [6.600, -5], [7.100, -.7], [9.200, -1.100]]],
  D: [13.4, [[1.900, -17.400], [1.400, -9], [.8, .2]], [[-1.800, -16.700], [4, -18.300], [10.200, -15.200], [12.200, -9], [9.500, -2.700], [3.500, .6], [-1.200, .1]]],
  e: [7.4, [[.8, -4.900], [4, -5.500], [6.500, -7.400], [5.100, -9.800], [2.300, -9.300], [.4, -5.600], [1.100, -1.400], [3.900, .2], [7.600, -2.100]]],
  m: [12.6, [[.4, -9.200], [1, -4.600], [.6, .1], [1.500, -5], [3.700, -9.500], [5.400, -8], [5.200, -3.400], [5, .1], [6.100, -5.200], [8.500, -9.900], [10.200, -8.100], [10, -3], [10.700, -.2], [12.800, -.8]]],
  o: [8, [[4.600, -9.900], [1.500, -8.600], [.4, -4.500], [1.800, -.6], [4.600, .1], [7, -3], [6.800, -7.400], [4.700, -9.900], [3.200, -9.200]]],
  5: [10, [[3, -16.600], [2, -9.700], [5.500, -11], [8.500, -8], [7.700, -2.700], [3.600, .3], [-.6, -1.700]], [[2.900, -16.900], [6, -17.300], [10.200, -18.200]]],
  ',': [4.4, [[1.700, -1.400], [1.900, .6], [.1, 4]]],
  0: [9.800, [[5.200, -16.700], [1.800, -13.800], [.4, -7.200], [2.300, -.9], [5.600, -.3], [8.500, -5.500], [8.300, -12.600], [5.500, -16.900], [3.400, -15.700]]],
  1: [6, [[.2, -13.200], [3.700, -17.300], [3.300, -8], [2.700, .4]]],
  2: [10, [[.6, -14.400], [3.600, -17.400], [7.800, -16.200], [7.200, -11.600], [4, -5.800], [1.700, -.9], [2.500, -.3], [4.800, -1.100]]],
  M: [15.4, [[.2, .4], [1.700, -9], [3, -17.500], [5.200, -10.600], [7.500, -5.200], [10.600, -12], [13, -18], [13.300, -9], [14, .6]]],
  r: [6.6, [[.5, -9.300], [1.200, -4.800], [.9, .1], [1.700, -5.400], [3.600, -9], [6.600, -9.500]]],
  c: [7.2, [[6.400, -7.900], [4, -9.800], [1.300, -7.900], [.4, -4], [2, -.6], [4.800, -.1], [7.400, -2]]],
};
const strokePath = (P, w) => { // smooth line through the points, then a ribbon whose width follows the hand: heavier going down, lighter going up
  const S = []; for (let i = 0; i < P.length - 1; i++) { const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], d = P[i + 2] || c; for (let k = 0; k < 7; k++) { const t = k / 7, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); S.push([f(0), f(1)]); } } S.push(P[P.length - 1]);
  let r = w * .5; const L = [], R = []; S.forEach(([x, y], i) => { const p = S[Math.max(0, i - 1)], n = S[Math.min(S.length - 1, i + 1)], dx = n[0] - p[0], dy = n[1] - p[1], len = Math.hypot(dx, dy) || 1, edge = Math.min(1, .62 + i * .13, .5 + (S.length - 1 - i) * .1), want = w * (.44 + .13 * dy / len) * edge; r += (want - r) * .4; const X = -dy / len * r, Y = dx / len * r; L.push([x + X, y + Y]); R.unshift([x - X, y - Y]); });
  const o = p => p[0].toFixed(1) + ' ' + p[1].toFixed(1), cap = q => `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 0 ${o(q)}`; return 'M' + L.map(o).join('L') + cap(R[0]) + 'L' + R.slice(1).map(o).join('L') + 'z';
};
function ink(text, { w = 1.7, slant = .2, seed = 1 } = {}) {
  let x = 0, n = seed * 7.3; const wob = k => { n = Math.sin(n * 91.7 + 3.1) * 43758.5; n -= Math.floor(n); return (n - .5) * 2 * k; }; let d = '';
  for (const ch of text) { if (ch === ' ') { x += 7; continue; } const [adv, ...st] = G[ch], s = 1 + wob(.055), up = wob(.7), rot = wob(.04), sq = 1 + wob(.06); for (const P of st) d += strokePath(P.map(([a, b]) => { const X = a * s * sq, Y = b * s; return [x + X - Y * (slant + rot), Y + up + X * -.012 - x * .012]; }), w); x += adv * s * sq + 1.4 + wob(.5); }
  return { d, w: x };
}
const wide = (text, o) => ((ink(text, o).w + 8) * .08).toFixed(2) + 'em';
const writing = (text, o, cls = '') => { const k = ink(text, o); return `<svg class="s1-ink ${cls}" viewBox="-3 -23 ${(k.w + 8).toFixed(0)} 32" style="width:${((k.w + 8) * .08).toFixed(2)}em;height:2.56em"><path d="${k.d}"/></svg>`; };

function forms(host) {
  const field = (n, name, text, o) => `<div class="s1-inp s1-inp${n}"><small>${name}</small><div>${writing(text, o)}${n > 1 ? '<i class="s1-beam"></i>' : ''}</div></div>`;
  const got = (n, name, val) => `<div class="s1-got s1-got${n}"><span class="s1-got-t"><small>${name}</small>${val}</span><span class="s1-ring">${tick}</span>${n === 3 ? '<span class="s1-huh">?</span>' : ''}</div>`;
  return make(host, 'forms', 'Handwriting on a form is found, read and turned into a neat list. One unclear date gets a second look.', `
    <div class="s1-tab"><div class="s1-scr">${field(1, 'Name', 'Asha Demo', { seed: 3 })}${field(2, 'Amount', '5,000', { seed: 5 })}${field(3, 'Date', '12 March', { seed: 9 })}
      <div class="s1-frame" style="--w1:${wide('Asha Demo', { seed: 3 })};--w2:${wide('5,000', { seed: 5 })};--w3:${wide('12 March', { seed: 9 })}"><i></i><i></i><i></i><i></i></div></div></div>
    <svg class="s1-pen" viewBox="0 0 240 40"><path class="s1-pen-c" d="M2 20.500c0-1 .6-1.700 1.500-2L34 8.500v23L3.500 22.500c-.9-.3-1.500-1-1.500-2z"/><path class="s1-pen-t" d="M2 20.500c0-1 .6-1.700 1.500-2L12 15.700v9.300l-8.500-2.500c-.9-.3-1.500-1-1.500-2z"/><path class="s1-pen-b" d="M34 8.500h206v23H34z"/><path class="s1-pen-s" d="M34 8.500h206v7H34z"/><path class="s1-pen-d" d="M34 26.500h206v5H34z"/></svg>
    <div class="s1-win s1-out-list">${got(1, 'Name', '<b>Asha Demo</b>')}${got(2, 'Amount', '<b>Rs 5,000</b>')}${got(3, 'Date', roll('<b>Not sure</b>', '<b>12 March</b>'))}</div>
    <div class="s1-win s1-look"><div class="s1-crop">${writing('12', { seed: 9 })}<i></i><i></i><i></i><i></i></div><div class="s1-look-t"><small>Second look</small><div class="s1-pick"><span>17</span><span>12</span></div></div></div>`,
    [[900, 'a'], [480, 'a1'], [900, 'b'], [480, 'b1'], [900, 'c'], [1200, 'c1'], [800, 'd'], [250, 'd1']], { rest: 2200 });
}

export const scenes = { agents, search, forms };
