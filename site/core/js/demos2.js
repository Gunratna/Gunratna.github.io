// Try it, part 2: forms (read the handwriting before the AI does) and email (a small word counter that really sorts).
import { $, $$, el, esc, calm, whenSeen } from './util.js';
import { icon } from './icons.js';

/* ---------- shared ---------- */
const pic = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const pin = pic('<path d="M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>');
const grow = pic('<path d="M12 20.500V11M12 13.500c0-3.600-2.400-6-6.500-6 0 3.600 2.400 6 6.500 6zM12 11c0-3.800 2.400-6.500 6.800-6.500C18.800 8.300 16.400 11 12 11z"/>');
const life = () => { // timers and watchers that all stop together
  const T = new Set(), off = [];
  return { after(ms, fn) { const t = setTimeout(() => { T.delete(t); fn(); }, calm ? Math.min(ms, 60) : ms); T.add(t); return t; }, clear() { T.forEach(clearTimeout); T.clear(); }, on(node, ev, fn, o) { node.addEventListener(ev, fn, o); off.push(() => node.removeEventListener(ev, fn, o)); }, add(fn) { off.push(fn); }, end() { this.clear(); off.splice(0).forEach(f => f()); } };
};
const widen = (host, root, L, then = () => {}) => { const fit = () => { root.classList.toggle('d2-wide', (host.clientWidth || root.clientWidth) >= 620); then(); }; fit(); const o = new ResizeObserver(fit); o.observe(host); L.add(() => o.disconnect()); };
const pips = (n, at) => `<ol class="d2-pips" aria-label="Step ${Math.min(at + 1, n)} of ${n}">${Array.from({ length: n }, (_, i) => `<li class="${i < at ? 'd2-done' : i === at ? 'd2-now' : ''}"></li>`).join('')}</ol>`;

/* ---------- handwriting: my own pen strokes, one letter at a time ----------
   Each letter is a list of strokes, each stroke a list of points the pen passes through.
   Top of a capital is 0, the line it stands on is 100. */
const G = {
  0: [70, [[52, 8], [26, 10], [7, 42], [11, 84], [34, 100], [59, 80], [66, 40], [50, 9], [33, 7]]],
  o0: [66, [[44, 5], [19, 17], [5, 56], [19, 95], [42, 96], [61, 64], [57, 22], [36, 3], [22, 12]]],
  1: [40, [[2, 33], [17, 19], [31, 1], [28, 44], [24, 101]]],
  2: [64, [[5, 27], [18, 6], [44, 5], [54, 26], [38, 58], [7, 98], [30, 92], [64, 97]]],
  half2: [56, [[3, 20], [16, 7], [38, 4], [53, 12], [43, 38], [27, 68], [19, 95], [27, 101], [41, 97]]],
  3: [58, [[7, 15], [30, 2], [50, 19], [37, 41], [22, 46], [46, 52], [56, 77], [35, 100], [4, 91]]],
  4: [68, [[35, 3], [20, 34], [4, 66], [34, 65], [67, 60]], [[52, 31], [47, 66], [43, 104]]],
  5: [62, [[19, 9], [15, 28], [10, 46], [34, 40], [55, 57], [50, 86], [26, 101], [3, 90]], [[18, 10], [38, 9], [63, 3]]],
  6: [58, [[47, 3], [24, 24], [8, 60], [16, 93], [40, 99], [55, 77], [42, 57], [21, 62], [10, 78]]],
  7: [60, [[3, 13], [28, 9], [59, 6], [44, 46], [29, 103]], [[17, 55], [38, 51], [60, 49]]],
  ',': [18, [[11, 90], [13, 104], [1, 121]]],
  '/': [46, [[47, -6], [25, 48], [-2, 112]]],
  R: [66, [[12, 6], [10, 52], [6, 101]], [[2, 13], [32, 1], [56, 20], [40, 45], [14, 52], [34, 74], [66, 100]]],
  s: [38, [[37, 52], [21, 45], [8, 57], [23, 72], [34, 85], [19, 100], [0, 92]]],
  A: [80, [[60, 17], [38, 5], [12, 34], [7, 74], [25, 99], [49, 78], [64, 22], [62, 62], [71, 97], [88, 86]]],
  h: [52, [[4, 78], [20, 30], [18, 3], [9, 28], [6, 100], [13, 68], [30, 51], [41, 66], [40, 94], [54, 92]]],
  a: [52, [[42, 55], [21, 48], [4, 71], [13, 98], [33, 85], [44, 53], [42, 83], [50, 100], [63, 88]]],
  D: [76, [[16, 4], [14, 50], [9, 98]], [[1, 13], [38, 3], [70, 38], [54, 84], [7, 101]]],
  e: [44, [[5, 77], [28, 71], [37, 55], [20, 46], [4, 71], [15, 99], [46, 86]]],
  m: [76, [[3, 52], [9, 74], [5, 100], [13, 64], [27, 50], [34, 70], [30, 99], [40, 64], [54, 51], [62, 70], [60, 95], [76, 90]]],
  o: [50, [[25, 47], [7, 62], [8, 90], [26, 101], [43, 80], [37, 55], [21, 47], [35, 60], [54, 54]]],
};
const sign = [[[4, 78], [30, 18], [42, 4], [40, 50], [28, 96], [52, 50], [70, 58], [62, 90], [84, 62], [96, 74], [92, 92], [112, 60], [122, 10], [114, 60], [118, 92], [136, 60], [150, 78], [158, 88], [184, 66], [214, 78], [262, 58]], [[20, 116], [110, 104], [226, 98], [176, 112], [128, 118]]];
const rnd = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const curve = (P, n = 7) => { const o = [], g = i => P[Math.max(0, Math.min(P.length - 1, i))]; for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } o.push(P[P.length - 1]); return o; };
const f1 = n => Math.round(n * 10) / 10;
const ink = (P, w) => { // a pen line: heavier going down, lighter going up, thin where it lands and lifts
  const C = curve(P), N = C.length, L = [], R = []; let W = w * .8;
  C.forEach(([x, y], i) => { const a = C[Math.max(0, i - 1)], b = C[Math.min(N - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, want = w * (.84 + .3 * dy / l) * Math.min(1, .62 + i / 9, .5 + (N - 1 - i) / 8); W += (want - W) * .45; const nx = -dy / l * W / 2, ny = dx / l * W / 2; L.push([x + nx, y + ny]); R.push([x - nx, y - ny]); });
  const pt = p => f1(p[0]) + ' ' + f1(p[1]); return 'M' + L.map(pt).join('L') + `A${f1(W / 2)} ${f1(W / 2)} 0 0 0 ${pt(R[N - 1])}L` + R.reverse().map(pt).join('L') + 'Z';
};
// words: list of glyph names, ' ' for a gap. Gives back svg markup and where each letter sits.
const write = (words, { seed = 7, pen = 9.5, slant = -.1, gap = 11, drift = 5 } = {}) => {
  const r = rnd(seed), out = [], spots = [], each = []; let x = 6; const j = a => (r() - .5) * 2 * a;
  words.forEach((k, i) => { if (k === ' ') { x += 34 + j(5); each.push([]); spots.push([x, x]); return; } const [w, ...S] = G[k], s = 1 + j(.07), up = Math.sin(i * .9 + seed) * drift + j(2), turn = j(.045), from = x, own = []; S.forEach(P => { const Q = P.map(([a, b]) => { a += j(1.3); b += j(1.3); a *= s; b = 100 - (100 - b) * s; const y = b + up + (a - w / 2) * turn; return [x + a + (y - 100) * slant - (b - 100) * turn, y]; }); own.push(ink(Q, pen * (1 + j(.06)))); }); out.push(...own); each.push(own); x += w * s + gap + j(3); spots.push([from, x - gap]); });
  return { d: out, w: x, spots, each };
};
const svg = (d, w, extra = '') => `<svg class="d2-ink" viewBox="-14 -14 ${Math.ceil(w + 18)} 142" preserveAspectRatio="xMinYMid meet" style="width:${Math.round((w + 18) / 1.42) / 100}em" aria-hidden="true">${extra}<path d="${d.join('')}"/></svg>`;

/* ---------- forms ---------- */
const FIELDS = [
  { id: 'amount', label: 'Amount', ask: 'How much is it?', words: ['R', 's', ' ', '5', ',', '0', 'o0', '0'], opt: { seed: 12 }, picks: ['5,000', '8,000', '6,000'], truth: '5,000', sure: 'Sure', bar: .94, shown: 'Rs 5,000' },
  { id: 'name', label: 'Name', ask: 'Whose form is it?', words: ['A', 's', 'h', 'a', ' ', 'D', 'e', 'm', 'o'], opt: { seed: 5, gap: 1, slant: -.16, drift: 3 }, picks: ['Usha Demo', 'Asha Demo', 'Asha Deno'], truth: 'Asha Demo', sure: 'Quite sure', bar: .76, shown: 'Asha Demo' },
  { id: 'date', label: 'Date', ask: 'What date is this?', words: ['1', 'half2', '/', '3', '/', '2', '6'], opt: { seed: 21, gap: 15 }, picks: ['12 March', '12 May', '17 March'], truth: '12 March', first: '17 March', clue: 1, sure: 'Not sure', bar: .34, shown: '12 March 2026' },
  { id: 'folio', label: 'Folio number', ask: 'What is the folio number?', words: ['0', 'o0', '0', 'o0', ' ', '4', '7', '1', '5'], clue: 6, opt: { seed: 33, gap: 17 }, picks: ['0000 4775', '0000 9715', '0000 4715'], truth: '0000 4715', sure: 'Sure', bar: .97, shown: '0000 4715', help: 'A folio number is the number of your account with a fund.' },
];
const byField = Object.fromEntries(FIELDS.map(f => [f.id, f]));
const inkOf = {};
const fieldInk = id => inkOf[id] ??= (() => { const f = byField[id], h = write(f.words, f.opt); let extra = ''; if (f.clue) { const [a, b] = h.spots[f.clue]; extra = `<rect class="d2-clue" x="${f1(a - 11)}" y="-10" width="${f1(b - a + 20)}" height="126" rx="24"/>`; } return svg(h.d, h.w, extra); })();
const crop = id => { const f = byField[id], h = write(f.words, f.opt), [a, b] = h.spots[f.clue], m = (a + b) / 2; return `<svg class="d2-crop" viewBox="${f1(m - 66)} -18 126 144" aria-hidden="true"><path d="${h.each[f.clue].join('')}"/></svg>`; };
const signInk = () => svg(sign.map(P => ink(P, 7)), 262);

function forms(host) {
  const L = life(); let at = 0, picks = [], cam = null;
  const box = id => `<div class="d2-f" data-f="${id}"><span class="d2-fl">${byField[id].label}</span>${fieldInk(id)}<i class="d2-sweep"></i></div>`;
  const root = el(`<section class="d2 d2-forms" data-hue="blue" aria-label="Try the form reader">
    <header class="d2-top"><h3>Can you read it better than the AI?</h3><div class="d2-steps"></div></header>
    <div class="d2-body"><div class="d2-view"><div class="d2-form">
      <p class="d2-fh"><b>Investment form</b><span>Sample Growth Fund</span></p>
      ${box('name')}${box('folio')}${box('date')}${box('amount')}<div class="d2-f d2-sign"><span class="d2-fl">Signature</span>${signInk()}</div>
    </div></div><div class="d2-panel"></div></div>
    <p class="d2-note">A replay with made-up data and prepared answers. The real one uses a model I trained to find each detail.</p><p class="sr" aria-live="polite"></p></section>`);
  host.append(root);
  const view = $('.d2-view', root), form = $('.d2-form', root), panel = $('.d2-panel', root), live = $('.sr[aria-live]', root), F = id => $(`[data-f=${id}]`, root);
  const aim = () => { // move the camera to one field, or show the whole form
    if (!cam) { form.style.transform = 'none'; return; }
    const n = F(cam), vw = view.clientWidth, vh = view.clientHeight, w = n.offsetWidth, h = n.offsetHeight; if (!w) return;
    const s = Math.max(1, Math.min(1.6, (vw - 24) / w)), x = Math.min(0, Math.max(vw - form.offsetWidth * s, vw / 2 - (n.offsetLeft + w / 2) * s)), y = Math.min(0, Math.max(vh - form.offsetHeight * s, vh / 2 - (n.offsetTop + h / 2) * s));
    form.style.transform = `translate(${f1(x)}px,${f1(y)}px) scale(${Math.round(s * 1000) / 1000})`;
  };
  const light = (...ids) => { root.classList.toggle('d2-lit', ids.length > 0); $$('.d2-f', root).forEach(n => n.classList.toggle('d2-on', ids.includes(n.dataset.f))); };
  const steps = () => { $('.d2-steps', root).innerHTML = pips(4, at); };
  const meter = (word, n) => `<span class="d2-meter" data-sure="${word}"><b>${word}</b><i><u style="transform:scaleX(${n})"></u></i></span>`;
  const row = (cls, ic, label, value, right = '') => `<div class="d2-ai ${cls}"><span class="d2-tile">${ic}</span><span class="d2-said"><small>${label}</small><strong>${value}</strong></span>${right}</div>`;

  function question() {
    const f = FIELDS[at]; steps(); light(f.id); cam = f.id; aim(); root.classList.remove('d2-clued', 'd2-end');
    panel.innerHTML = `<h4 tabindex="-1">${f.ask}</h4>${f.help ? `<p class="d2-help">${f.help}</p>` : ''}
      <div class="d2-keys${f.truth.length > 8 ? ' d2-long' : ''}">${f.picks.map(p => `<button class="d2-key" type="button" data-p="${p}">${p}</button>`).join('')}</div>
      <div class="d2-turn">${row('d2-wait', icon('brain'), 'You go first', 'The AI is waiting')}</div><div class="d2-go"></div>`;
    $$('.d2-key', panel).forEach(b => b.onclick = () => answer(f, b.dataset.p));
  }
  function answer(f, p) {
    if (picks[at]) return; picks[at] = p; const turn = $('.d2-turn', panel), n = F(f.id);
    $$('.d2-key', panel).forEach(b => { b.disabled = true; b.classList.toggle('d2-mine', b.dataset.p === p); });
    n.classList.add('d2-read'); turn.innerHTML = row('d2-busy', icon('brain'), 'Now the AI', 'Reading it');
    L.after(850, () => {
      n.classList.remove('d2-read'); turn.innerHTML = row('d2-in', icon('brain'), 'The AI read', f.first || f.truth, meter(f.sure, f.bar));
      live.textContent = `The AI read ${f.first || f.truth}. ${f.sure}.`;
      if (f.first) L.after(1300, () => second(f, turn)); else L.after(450, () => settle(f));
    });
  }
  function second(f, turn) { // it was not sure: ask the bigger model, which looks at the rest of the form
    turn.append(el(row('d2-big d2-busy d2-in', icon('search'), 'Asking a bigger model', 'Looking again'))); cam = null; aim(); const card = turn.lastElementChild;
    L.after(1300, () => { light('date', 'folio'); root.classList.add('d2-clued'); card.append(el(`<div class="d2-why"><ul><li>${crop('folio')}<span>Folio number</span></li><li>${crop('date')}<span>Date</span></li></ul><p>That 7 has a line through it. This one has none, so it is a&nbsp;2.</p></div>`)); });
    L.after(calm ? 200 : 4000, () => { const why = $('.d2-why', card); card.innerHTML = el(row('', icon('search'), 'The bigger model', f.truth, meter('Sure', .95))).innerHTML; card.append(why); card.classList.remove('d2-busy', 'd2-in'); turn.firstElementChild.classList.add('d2-off'); live.textContent = `The bigger model read ${f.truth}. Sure.`; settle(f); });
  }
  function settle(f) {
    const mine = picks[at], right = mine === f.truth;
    $$('.d2-key', panel).forEach(b => { const t = b.dataset.p === f.truth; b.classList.toggle('d2-yes', t); b.classList.toggle('d2-nope', !t && b.dataset.p === mine); if (t || b.dataset.p === mine) b.insertAdjacentHTML('beforeend', `<span class="d2-mark">${icon(t ? 'check' : 'x')}</span>`); });
    const go = $('.d2-go', panel), last = at === FIELDS.length - 1;
    go.innerHTML = `<p>${right ? (f.first ? 'You got it before the AI did.' : 'You both got it.') : `It says ${f.truth.replace(' ', '&nbsp;')}.`}</p><button class="btn" type="button">${last ? 'See the result' : 'Next'}${icon('right')}</button>`;
    $('.btn', go).onclick = () => { at++; last ? result() : question(); $('h4', panel)?.focus({ preventScroll: true }); };
  }
  function result() {
    steps(); light(); cam = null; aim(); root.classList.remove('d2-clued'); root.classList.add('d2-end');
    const good = FIELDS.filter((f, i) => picks[i] === f.truth).length;
    const line = ['The writing was messy, so do not worry.', 'The writing was messy, so do not worry.', 'Half of them, and the writing was messy.', 'Nearly all, and the writing was messy.', 'Every one of them. You have good eyes.'][good];
    panel.innerHTML = `<h4 tabindex="-1">You read ${good} of 4</h4><p class="d2-help">${line} The AI knew it was not sure about the date, so it asked for help.</p>
      <table class="d2-table"><thead><tr><th scope="col">Detail</th><th scope="col">Value</th><th scope="col">You</th><th scope="col">AI</th></tr></thead><tbody>${FIELDS.map((f, i) => { const y = picks[i] === f.truth; return `<tr style="--i:${i}"><th scope="row">${f.id === 'folio' ? 'Folio' : f.label}</th><td>${f.shown}</td><td class="${y ? 'ok' : 'no'}">${icon(y ? 'check' : 'x')}<span class="sr">${y ? 'right' : 'not right, you said ' + picks[i]}</span></td><td class="${f.first ? 'd2-asked' : 'ok'}">${icon(f.first ? 'search' : 'check')}<span class="sr">${f.first ? 'asked a bigger model' : 'right'}</span></td></tr>`; }).join('')}</tbody></table>
      <p class="d2-key-line">${icon('search')}<span>asked a bigger model</span></p><div class="d2-go"><button class="btn soft" type="button">${icon('again')}Try again</button></div>`;
    live.textContent = `You read ${good} of 4.`; $('.btn', panel).onclick = start;
  }
  function start() { L.clear(); at = 0; picks = []; question(); }
  start(); cam = null; widen(host, root, L, aim); // the whole form first, then move closer once it is on screen
  let near = false; L.add(whenSeen(view, on => { if (on && !near) { near = true; L.after(1100, () => { if (at === 0 && !root.classList.contains('d2-end')) { cam = FIELDS[0].id; aim(); } }); } }));
  return { destroy() { L.end(); root.remove(); } };
}

/* ---------- email ---------- */
const TRAYS = { address: { name: 'Address change', short: 'Address', hue: 'blue', ic: pin }, invest: { name: 'New investment', short: 'Invest', hue: 'green', ic: grow }, statement: { name: 'Statement', short: 'Statement', hue: 'amber', ic: icon('file') }, junk: { name: 'Junk', short: 'Junk', hue: '', ic: icon('trash') }, person: { name: 'Not sure, a person should look', hue: 'pink', ic: icon('person') } };
const ORDER = ['junk', 'statement', 'invest', 'address'];
const hue = t => TRAYS[t].hue ? `data-hue="${TRAYS[t].hue}"` : 'data-junk';
// What the small sorter learns from. All made up. One message per line.
const LEARN = {
  address: `I have moved to a new house, please change my address
My address has changed, please update your records
We shifted to another flat last month
Please send my letters to my new home address
How do I update the address on my account
I am moving to another city next week
Correct my house number and pin code please
My old address is wrong on the letter
We have shifted, the new address is Flat 9, Sample Street
Change of address request for my folio
Letters still go to my old flat
I moved, what proof do you need for the new address
Update my home address and phone number
The street name on my account is wrong
My parents moved house, please change their address
Attached is proof of my new address
I live in another city now, please update
The post went to my old house again`,
  invest: `I want to start a monthly SIP of Rs 1,000
How do I invest in this fund
I would like to buy more units
Please invest Rs 5,000 from my account
Can I start with a small amount every month
Which fund is good for a new investor
I want to put money in the growth fund
Start my SIP from the first of next month
I would like to increase my monthly investment
How much do I need to begin investing
Buy units worth Rs 10,000 for me
I want to open a new folio and invest
Add Rs 2,000 to my fund this week
Can my daughter start investing with a small amount
Please begin a monthly plan for me
I have some savings and want to invest them
Is there a minimum amount to start a SIP
Purchase more units in the same fund`,
  statement: `Please send my account statement
I need a statement for my tax return
Can you email the statement for last year
I have not received my statement this month
Send me a list of everything I bought last year
I need the capital gains report for tax
My statement shows units I did not buy
The balance on my statement looks wrong
Please share the yearly report of my account
I need proof of my holdings for a bank
Where can I download my account statement
How many units do I hold today
The statement you sent has the wrong name
Send the tax papers for this year
I want to see all my transactions since April
What is the balance in my folio
Please email a copy of my last statement
My statement is missing one purchase`,
  junk: `Congratulations, you have won a free phone
Claim your prize now, click the link
Get a cheap loan approved in one minute
You are our lucky winner, reply today
Limited offer, buy one get one free
Free gift card waiting, click here now
Earn money from home, join today
Your prize is waiting, claim it now
Double your money in one week, guaranteed
Cheap holiday deals, book now
Win a free trip, reply with your card number
We can bring your website to the top of search
Free bonus for the first hundred people
Last chance, the offer ends tonight
Cheap watches and bags, big discount
Click to unlock your free reward
Instant loan, no papers needed
You have been selected for a bonus gift`,
};
const STOP = new Set('a an the my our your his her their i me we us you he she they it its is am are was were be been do does did have has had to of in on at for from with and or but so as by if this that these those there here please kindly hello hi hey dear sir madam team thanks thank regards can could would will want need like how what which who when where why not no yes new still again now just some any all more much many one also get got go'.split(' '));
const SAME = { investment: 'invest', investments: 'invest', investor: 'invest', bought: 'buy', won: 'win', winner: 'win', winning: 'win', began: 'begin', purchased: 'buy', purchase: 'buy', apartment: 'flat', relocated: 'move', relocating: 'move', home: 'house', sips: 'sip', taxes: 'tax', prizes: 'prize' };
const root1 = w => { w = SAME[w] || w; if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3); else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2); else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1); if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1); if (/([^aeiouls])\1$/.test(w)) w = w.slice(0, -1); return w; };
const parts = t => t.toLowerCase().replace(/[’']/g, '').match(/[a-z]+/g) || [];
let brain = null;
const learn = () => { // count how often each word shows up in each tray
  if (brain) return brain; const seen = {}, total = {}, words = new Set(); let n = 0;
  for (const c of ORDER) { seen[c] = {}; total[c] = 0; for (const line of LEARN[c].split('\n')) { n++; for (const w of new Set(parts(line).filter(w => !STOP.has(w)).map(root1))) { seen[c][w] = (seen[c][w] || 0) + 1; total[c]++; words.add(w); } } }
  const V = words.size, pull = {}; words.forEach(w => { pull[w] = ORDER.map(c => Math.log(((seen[c][w] || 0) + .3) / (total[c] + .3 * V))); }); return brain = { pull, n };
};
const sort = text => { // naive Bayes: add up what each word says, then see which tray wins
  const { pull } = learn(), found = new Map(); for (const w of parts(text)) { const r = root1(w); if (!STOP.has(w) && pull[r] && !found.has(r)) found.set(r, w); }
  const sum = ORDER.map((_, i) => [...found.keys()].reduce((a, r) => a + pull[r][i], 0)), top = Math.max(...sum), e = sum.map(s => Math.exp((s - top) * .8)), all = e.reduce((a, b) => a + b, 0), p = e.map(x => x / all), i = p.indexOf(Math.max(...p));
  const why = [...found].map(([r, w]) => { const P = pull[r], k = P.indexOf(Math.max(...P)); return { w, k: ORDER[k], here: P[i] - (P.reduce((a, b) => a + b, 0) - P[i]) / 3, own: P[k] - (P.reduce((a, b) => a + b, 0) - P[k]) / 3 }; });
  const sure = found.size > 0 && p[i] >= .62; return { tray: sure ? ORDER[i] : 'person', p, known: found.size, words: sure ? why.filter(x => x.here > .5).sort((a, b) => b.here - a.here).slice(0, 3).map(x => ({ w: x.w, k: ORDER[i] })) : why.filter(x => x.own > .5).sort((a, b) => b.own - a.own).slice(0, 4) };
};
const lit = (text, r) => text.split(/([A-Za-z’']+)/).map((t, i) => { const m = i % 2 && r.words.find(x => x.w === t.toLowerCase().replace(/[’']/g, '')); return m ? `<mark ${hue(m.k)}>${esc(t)}</mark>` : esc(t); }).join('');

const YOURS = [
  { from: 'Ravi Sample', title: 'We moved last week', body: 'Please send my letters to the new flat from now on.', left: 'junk', right: 'address', is: 'address', hint: 'Look again. Ravi has a new home.' },
  { from: 'Lucky Draw Desk', title: 'You have won a phone', body: 'Open the link today to claim it. Only for you.', left: 'junk', right: 'invest', is: 'junk', hint: 'Look again. Nobody gives away phones like that.' },
  { from: 'Meena Demo', title: 'Starting small', body: 'I can put in Rs 2,000 every month. How do I begin?', left: 'statement', right: 'invest', is: 'invest', hint: 'Look again. Meena wants to put money in.' },
  { from: 'Arjun Test', title: 'For my tax papers', body: 'Can you send me a list of what I bought last year?', left: 'statement', right: 'address', is: 'statement', hint: 'Look again. It asks for a list, not a move.' },
];
const TEN = [
  ['We shifted to a new house', 'The new flat is number 4, Sample Road. My phone number is the same.'],
  ['Claim your free gift card now', 'Click here before tonight and win.'],
  ['Start a monthly SIP of Rs 500', 'I would like to begin next month, in the growth fund.'],
  ['Statement for my tax return', 'Please email the one for last year.'],
  ['Cheap loan in one click', 'No papers needed. Limited offer.'],
  ['Did I win free bonus units?', 'My account statement shows units I did not buy. Is the balance right?'],
  ['Letters go to my old address', 'I moved two months ago.'],
  ['I want to invest a bit more', 'Can I add Rs 3,000 this week?'],
  ['Lucky winner, reply today', 'Your prize is waiting. Send your card number.'],
  ['My statement skips a year', 'I need the full list for the bank.'],
];
const SAMPLES = ['I moved house', 'How much do I hold?', 'Free holiday for you', 'Can you call me?'];

function email(host) {
  const L = life(); let at = 0, t0 = 0, took = 0;
  const root = el(`<section class="d2 d2-email" data-hue="coral" aria-label="Try the email sorter"><header class="d2-top"><h3>Sort a morning’s mail</h3><div class="d2-steps"></div></header><div class="d2-stage"></div><p class="d2-note">Really runs in your browser, on made-up data. This is a small stand-in. The real junk check uses a model I trained.</p><p class="sr" aria-live="polite"></p></section>`);
  host.append(root); const stage = $('.d2-stage', root), live = $('.sr[aria-live]', root), steps = n => { $('.d2-steps', root).innerHTML = pips(3, n); };
  const tile = (t, cls = '') => `<span class="d2-tile ${cls}" ${hue(t)}>${TRAYS[t].ic}</span>`;

  /* one: you sort four */
  const face = (m, cls = '') => `<article class="d2-mail ${cls}"><header><span class="d2-who">${m.from[0]}</span><span>${m.from}</span></header><h4>${m.title}</h4><p>${m.body}</p></article>`;
  function first() {
    steps(0); at = 0; t0 = performance.now();
    stage.className = 'd2-stage d2-one'; stage.innerHTML = `<div class="d2-deck"></div><button class="d2-bin d2-left" type="button"></button><button class="d2-bin d2-right" type="button"></button><p class="d2-hint"></p>`;
    $('.d2-left', stage).onclick = () => choose('left'); $('.d2-right', stage).onclick = () => choose('right'); deal();
  }
  function deal() {
    const m = YOURS[at], deck = $('.d2-deck', stage); deck.innerHTML = (YOURS[at + 1] ? `<div class="d2-under" aria-hidden="true"></div>` : '') + face(m, 'd2-in');
    for (const s of ['left', 'right']) { const b = $('.d2-' + s, stage), t = m[s]; b.className = `d2-bin d2-${s}`; if (TRAYS[t].hue) { b.dataset.hue = TRAYS[t].hue; delete b.dataset.junk; } else { b.dataset.junk = ''; delete b.dataset.hue; } b.innerHTML = `${tile(t)}<b>${TRAYS[t].name}</b>`; }
    $('.d2-hint', stage).classList.remove('d2-say'); $('.d2-hint', stage).textContent = at ? `${YOURS.length - at} left` : 'Press a box, or flick the email left or right.'; live.textContent = `${m.from}: ${m.title}. ${m.body}`; grab($('.d2-mail', deck));
  }
  function choose(side, from = 0) {
    const card = $('.d2-mail', stage), m = YOURS[at]; if (!card || card.dataset.gone) return; const b = $('.d2-' + side, stage), way = side === 'left' ? -1 : 1;
    if (m[side] !== m.is) { card.style.transform = ''; card.classList.remove('d2-in', 'd2-shake'); void card.offsetWidth; card.classList.add('d2-shake'); const h = $('.d2-hint', stage); h.textContent = m.hint; h.classList.add('d2-say'); live.textContent = m.hint; return; }
    card.dataset.gone = 1; card.classList.remove('d2-in', 'd2-shake'); b.classList.add('d2-got'); card.style.transition = 'transform .32s var(--ease),opacity .3s'; card.style.transform = `translate(${way * 130}%,${from ? 0 : 24}px) rotate(${way * 14}deg)`; card.style.opacity = 0;
    L.after(330, () => { at++; if (at < YOURS.length) deal(); else { took = Math.max(2, Math.round((performance.now() - t0) / 1000)); ten(); $('h4', stage).focus({ preventScroll: true }); } });
  }
  function grab(card) { // drag left or right. Up and down still scrolls the page.
    let x0 = 0, dx = 0, on = false, tm = 0; const far = () => Math.min(110, card.offsetWidth * .3), show = () => { for (const s of ['left', 'right']) $('.d2-' + s, stage).classList.toggle('d2-aim', on && (s === 'left' ? dx < -36 : dx > 36)); };
    card.onpointerdown = e => { if (e.button || card.dataset.gone) return; on = true; x0 = e.clientX; dx = 0; tm = performance.now(); card.setPointerCapture?.(e.pointerId); card.classList.remove('d2-in', 'd2-shake'); card.style.transition = 'none'; };
    card.onpointermove = e => { if (!on) return; dx = e.clientX - x0; card.style.transform = `translateX(${f1(dx)}px) rotate(${f1(dx / 22)}deg)`; show(); };
    const end = e => { if (!on) return; on = false; const v = Math.abs(dx) / Math.max(1, performance.now() - tm), go = e.type === 'pointerup' && (Math.abs(dx) > far() || (Math.abs(dx) > 40 && v > .55)); card.style.transition = 'transform .35s var(--spring)'; const d = dx; dx = 0; show(); if (go) choose(d < 0 ? 'left' : 'right', d); else card.style.transform = ''; };
    card.onpointerup = card.onpointercancel = end;
  }

  /* two: it sorts ten */
  function ten() {
    steps(1); stage.className = 'd2-stage d2-two'; const tick = performance.now(), out = TEN.map(([title, body]) => { const quick = sort(title), full = quick.tray === 'junk' ? sort(title + '. ' + body) : null; return { title, body, quick, full, back: full && full.tray !== 'junk' }; }), ms = performance.now() - tick;
    const count = { address: 0, invest: 0, statement: 0, junk: 0 };
    stage.innerHTML = `<div class="d2-side"><div class="d2-talk"><h4 tabindex="-1">Now it takes the next ten</h4><p class="d2-help">${took < 91 ? `You did four in ${took} seconds.` : 'You did four by hand.'} This small program starts with the titles.</p></div><button class="btn" type="button">Sort the ten${icon('right')}</button><ul class="d2-trays">${ORDER.map(t => `<li ${hue(t)} data-t="${t}"><i>${TRAYS[t].ic}<b>0</b></i><span>${TRAYS[t].short}</span></li>`).join('')}</ul></div>
      <ul class="d2-list">${out.map((o, i) => `<li data-i="${i}"><button class="d2-row" type="button" aria-expanded="false" disabled><span class="d2-tile">${icon('mail')}</span><span class="d2-t">${esc(o.title)}</span></button></li>`).join('')}</ul>`;
    const list = $('.d2-list', stage), li = i => $(`[data-i="${i}"]`, list), btn = $('.btn', stage), talk = (h, p) => { $('.d2-talk', stage).innerHTML = `<h4 tabindex="-1">${h}</h4><p class="d2-help">${p}</p>`; };
    const bump = (t, by) => { count[t] += by; const b = $(`.d2-trays [data-t=${t}] b`, stage); b.textContent = count[t]; b.classList.remove('d2-pop'); void b.offsetWidth; b.classList.add('d2-pop'); };
    const put = (i, t, r) => { const n = li(i); n.className = 'd2-done'; n.dataset.t = t; if (TRAYS[t].hue) n.dataset.hue = TRAYS[t].hue; else { n.dataset.junk = ''; delete n.dataset.hue; } if (TRAYS[t].hue) delete n.dataset.junk; $('.d2-tile', n).outerHTML = tile(t, 'd2-pop'); $('.d2-t', n).innerHTML = lit(out[i].title, r) + `<span class="sr">. ${TRAYS[t].name}</span>`; };
    const slide = change => { const N = [...list.children], was = new Map(N.map(n => [n, n.getBoundingClientRect().top])); change(); if (!calm) N.forEach(n => { const d = was.get(n) - n.getBoundingClientRect().top; if (Math.abs(d) > 1) n.animate({ transform: [`translateY(${d}px)`, 'translateY(0)'] }, { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' }); }); };
    const group = () => slide(() => [...list.children].sort((a, b) => ORDER.indexOf(a.dataset.t) - ORDER.indexOf(b.dataset.t) || a.dataset.i - b.dataset.i).forEach(n => list.append(n)));
    const open = (i, yes) => { const n = li(i), b = $('.d2-row', n); $$('.d2-more', list).forEach(m => { m.previousElementSibling.setAttribute('aria-expanded', 'false'); m.remove(); }); if (!yes) return; const o = out[i], r = o.back ? o.full : o.quick; b.setAttribute('aria-expanded', 'true'); n.append(el(`<div class="d2-more"><p>${o.back ? lit(o.body, r) : esc(o.body)}</p>${o.back ? `<p class="d2-back">${icon('lift')}<span>The title sounded like junk. The whole email is a real question, so it came back.</span></p>` : bars(r)}</div>`)); };
    let looking = true;
    btn.onclick = () => {
      btn.disabled = true; btn.innerHTML = 'Sorting'; talk('Watch the words light up', 'Each word it knows pulls towards one box.');
      out.forEach((o, i) => L.after(260 + i * 170, () => { put(i, o.quick.tray, o.quick); bump(o.quick.tray, 1); }));
      const end = 260 + out.length * 170, odd = out.findIndex(o => o.back);
      L.after(end + 350, group);
      L.after(end + 1300, () => { talk('Junk gets a second look', 'This time it reads the whole email, not just the title.'); [...list.children].filter(n => n.dataset.t === 'junk').forEach((n, k) => L.after(250 + k * 260, () => looking && n.classList.add('d2-look'))); });
      L.after(end + 3400, () => { looking = false; $$('.d2-look', list).forEach(n => n.classList.remove('d2-look')); const o = out[odd]; bump('junk', -1); bump(o.full.tray, 1); put(odd, o.full.tray, o.full); li(odd).classList.add('d2-saved'); group(); });
      L.after(end + 4000, () => {
        open(odd, true); talk('Ten sorted, one saved', `That took ${ms < 1 ? 'under a millisecond' : Math.round(ms) + ' ms'}${calm ? '' : ', so I slowed it down'}. Tap a row to see why.`); live.textContent = 'Ten sorted. One real question was pulled back from junk.';
        $$('.d2-row', list).forEach(b => { b.disabled = false; b.onclick = () => open(+b.parentElement.dataset.i, b.getAttribute('aria-expanded') !== 'true'); });
        btn.disabled = false; btn.innerHTML = `Write one yourself${icon('pen')}`; btn.onclick = () => { own(); $(matchMedia('(hover: hover)').matches ? 'textarea' : 'h4', stage).focus({ preventScroll: true }); };
      });
    };
  }
  const bars = r => `<ul class="d2-bars">${ORDER.map((t, i) => `<li ${hue(t)} class="${r.tray === t ? 'd2-most' : ''}"><span>${TRAYS[t].short}</span><i><u style="transform:scaleX(${(r.known ? Math.max(.02, r.p[i]) : 0).toFixed(3)})"></u></i></li>`).join('')}</ul>`;

  /* three: write your own */
  function own() {
    steps(2); stage.className = 'd2-stage d2-three';
    stage.innerHTML = `<div class="d2-write"><h4 tabindex="-1"><label for="d2-own">Write one, see where it goes</label></h4><textarea id="d2-own" rows="2" maxlength="240" placeholder="Type a message to a fund house" spellcheck="false"></textarea><div class="d2-tries">${SAMPLES.map(s => `<button type="button">${s}</button>`).join('')}</div></div>
      <div class="d2-res"><div class="d2-out"></div><p class="d2-learn">It learned from ${learn().n} made-up emails, and only counts words.</p><button class="btn soft" type="button">${icon('again')}Start again</button></div>`;
    const area = $('textarea', stage), out = $('.d2-out', stage); let was = '', say = 0;
    const show = () => {
      const text = area.value.trim(), r = sort(text), t = r.tray, o = TRAYS[t];
      if (!text) { was = ''; out.className = 'd2-out'; delete out.dataset.hue; out.innerHTML = `<div class="d2-verdict"><span class="d2-tile">${icon('mail')}</span><span class="d2-said"><small>Goes to</small><strong>Nothing yet</strong></span></div>${bars({ p: [0, 0, 0, 0], known: 0 })}`; return; }
      out.className = 'd2-out d2-on'; if (o.hue) out.dataset.hue = o.hue; else delete out.dataset.hue; out.toggleAttribute('data-junk', t === 'junk');
      if (was !== t) out.innerHTML = `<div class="d2-verdict"><span class="d2-tile d2-pop">${o.ic}</span><span class="d2-said"><small></small><strong>${t === 'person' ? 'A person should look' : o.name}</strong></span></div><div class="d2-because"></div>${bars(r)}`;
      was = t; $('small', out).textContent = t === 'person' ? 'Not sure' : 'Goes to'; $$('.d2-bars u', out).forEach((u, i) => { u.style.transform = `scaleX(${(r.known ? Math.max(.02, r.p[i]) : 0).toFixed(3)})`; }); $$('.d2-bars li', out).forEach((n, i) => n.classList.toggle('d2-most', ORDER[i] === t));
      $('.d2-because', out).innerHTML = r.known ? (r.words.length ? r.words.map(x => `<mark ${hue(x.k)}>${esc(x.w)}</mark>`).join('') : '') + `<span>${t === 'person' ? 'The scores are too close.' : r.words.length > 1 ? 'decided it' : 'decided it'}</span>` : '<span>It does not know any of these words.</span>';
      clearTimeout(say); say = setTimeout(() => { live.textContent = t === 'person' ? o.name : `Goes to ${o.name}`; }, 700);
    };
    L.add(() => clearTimeout(say)); area.oninput = show; $$('.d2-tries button', stage).forEach(b => b.onclick = () => { area.value = b.textContent; show(); }); $('.btn', stage).onclick = () => { L.clear(); first(); }; show();
  }
  first(); widen(host, root, L); let met = false; L.add(whenSeen(root, on => { if (on && !met) { met = true; t0 = performance.now(); } }));
  return { destroy() { L.end(); root.remove(); } };
}

export const demos = { forms, email };
