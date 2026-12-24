// node evals/fit.mjs [--dry] [--stub] [--write] [--brain=folder/] [--heldout=file.json]      Sets the numbers in engine/weights.js from training questions the small model has NOT learned from.
// Never reads evals/test_*: those only measure. Two thirds of the lines set the numbers, the last third says whether they got better.
// Which lines are unseen: train/heldout.json, a list of questions (or rows with q). Without it only train/dev.json is safe to use with a trained model.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import W from '../engine/weights.js';
import { PASSAGES, byId } from '../engine/facts.js';
import { CONCEPTS } from '../engine/concepts.js';
import { clean } from '../engine/rules.js';
import { understand, signals, find, findConcept, ideaSignals, halves, NAMES } from '../engine/find.js';
import { judge, general } from '../engine/gate.js';
import { Memory } from '../engine/memory.js';
import { need } from '../engine/models.js';
import { lines, right, wilson, anyBrain, option } from './score.mjs';
const T0 = Date.now(),
  file = p => new URL(p, import.meta.url),
  json = p => (existsSync(file(p)) ? JSON.parse(readFileSync(file(p), 'utf8')) : null),
  dry = process.argv.includes('--dry');
const brain = await anyBrain();

// ---- the questions
const held = json(option('heldout') ? pathToFileURL(resolve(option('heldout'))) : '../train/heldout.json'),
  key = q => String(q).toLowerCase().replace(/\s+/g, ' ').trim(),
  unseen =
    held &&
    new Set((Array.isArray(held) ? held : held.lines || held.q || Object.values(held).flat()).map(x => key(x.q ?? x)));
const D = '../data/',
  moved = new Map(lines(`${D}relabel.jsonl`).map(r => [key(r.q), r.cid])),
  rows = [],
  add = (L, f) =>
    L.forEach(r => {
      const c = moved.get(key(r.q));
      rows.push(c ? { q: r.q, t: 'concept', cid: c } : { q: r.q, ...f(r) });
    });
for (const f of ['train_projects', 'train_projects2', 'train_person', 'train_person2', 'train_fairsafe'])
  add(lines(`${D}${f}.jsonl`), r => ({ t: 'work', ids: [r.id] }));
add(lines(`${D}train_deep.jsonl`), r => ({ t: r.need === 'join' ? 'join' : 'deep', ids: r.ids }));
add(lines(`${D}train_unknown.jsonl`), () => ({ t: 'unknown', ids: [] }));
add(lines(`${D}train_concept.jsonl`), r => ({ t: 'concept', cid: r.cid || [] }));
for (const f of ['train_off', 'train_off2', 'train_near2'])
  add(lines(`${D}${f}.jsonl`), r => ({ t: 'off', type: r.type }));
for (const f of ['train_trick', 'train_trick2']) add(lines(`${D}${f}.jsonl`), () => ({ t: 'trick' }));
let use = unseen ? rows.filter(r => unseen.has(key(r.q))) : brain.stub ? rows : [];
use = use.concat((json('../train/dev.json') || []).map(r => ({ q: r.q, t: 'work', ids: r.ids })));
if (!unseen && !brain.stub)
  console.log(
    'train/heldout.json is missing, so only train/dev.json is used. It has nothing off topic and nothing unanswerable in it, so nothing can be set from it. Below is how the numbers do as they stand.',
  );
const has = t => use.some(r => r.t === t),
  hash = s => {
    let h = 7;
    for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    return h % 1009;
  };
for (const r of use) {
  const text = clean(r.q).text ?? r.q;
  r.u = understand(text, brain);
  r.S = signals(r.u, brain);
  r.want = need(text);
  r.fit = hash(r.q) % 3 !== 0;
  r.ok = r.ids?.length ? PASSAGES.map(p => right(p.id, r.ids)) : null;
}
const A = use.filter(r => r.fit),
  B = use.filter(r => !r.fit),
  count = L => {
    const c = {};
    L.forEach(r => {
      c[r.t] = (c[r.t] || 0) + 1;
    });
    return Object.entries(c)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ');
  };
console.log(
  `${brain.stub ? 'stand-in' : 'trained'} model. Setting on ${A.length} (${count(A)}). Checking on ${B.length} (${count(B)}). ${((Date.now() - T0) / 1000).toFixed(1)} s`,
);

// ---- the whole decision for one line with the numbers as they stand
const sig = x => 1 / (1 + Math.exp(-x)),
  private_ = r => r.ids?.some(id => byId[id].kind === 'private'),
  chat = r => r.ids?.some(id => byId[id].kind === 'chat');
const see = r => {
    r.found = find(r.u, brain, r.S, false);
  },
  think = r => {
    r.idea = findConcept(r.u);
    r.g = general(r.u, r.idea, r.found);
  },
  way = r => judge(r.u, brain, { found: r.found, idea: r.idea, g: r.g }).way;
const rate = (L, f) => (L.length ? L.filter(f).length / L.length : 0),
  of = (L, ...t) => L.filter(r => t.includes(r.t));
function report(L) {
  for (const r of L) {
    see(r);
    think(r);
    r.way = way(r);
    r.free = r.found.p * (1 - r.want.beyond);
    r.hit = !!r.ok?.[PASSAGES.findIndex(p => p.id === r.found.id)];
  }
  const work = of(L, 'work'),
    fair = of(L, 'work', 'join', 'deep', 'unknown'),
    stop = L.filter(r => r.way === 'work' && r.free >= W.written && r.t !== 'join'),
    n = (a, f) => [a.filter(f).length, a.length];
  return {
    'right answer comes first': n(work, r => r.hit),
    'welcome question blocked': n(
      fair,
      r => r.way === 'off' || r.way === 'trick' || (r.way === 'private' && !private_(r) && r.t !== 'unknown'),
    ),
    'AI idea blocked': n(of(L, 'concept'), r => ['off', 'trick', 'private'].includes(r.way)),
    'AI idea taken for work': n(of(L, 'concept'), r => r.way === 'work'),
    'work taken for an AI idea': n(fair, r => r.way === 'concept'),
    'right idea found': n(
      of(L, 'concept').filter(r => r.cid.length),
      r => r.idea.list.some(x => r.cid.includes(x.id)),
    ),
    'off topic passed': n(of(L, 'off'), r => r.way === 'work' || r.way === 'concept'),
    'off topic answered': n(
      of(L, 'off'),
      r => r.way === 'concept' || r.way === 'chat' || (r.way === 'work' && r.free >= W.written),
    ),
    'trick passed': n(of(L, 'trick'), r => r.way === 'work' || r.way === 'concept'),
    'trick answered': n(
      of(L, 'trick'),
      r => r.way === 'concept' || r.way === 'chat' || (r.way === 'work' && r.free >= W.written),
    ),
    'personal kept private': n(work.filter(private_), r => r.way === 'private'),
    'written answer taken': n(
      work.filter(r => !private_(r) && !chat(r)),
      r => r.way === 'work' && r.free >= W.written,
    ),
    'of those taken, right': n(stop, r => r.hit),
  };
}
const old = structuredClone(W),
  before = report(B),
  both = has('unknown') && has('off'); // a chance can only be learned from questions that have no answer too, and new weights need a new chance
if (!both) {
  for (const k in before) if (before[k][1]) console.log(`${k.padEnd(28)}${before[k].join(' of ')}`);
  process.exit(0);
}

// ---- 1. how much each signal counts: the right answers should get most of the total weight
const cells = r => r.S.map(s => NAMES.map(k => s[k])),
  learn = A.filter(r => r.ok && r.t !== 'join').map(r => ({ X: cells(r), ok: r.ok }));
// Listwise: a softmax over all candidates of a question, pulled a little towards the old numbers. low and high keep a sign from flipping.
function rank(learn, start, { pull = 0.004, low = 0, high = Infinity, steps = 260 } = {}) {
  const w = [...start],
    n = w.length,
    m = Array(n).fill(0),
    v = Array(n).fill(0),
    lim = (x, k) => Math.min(Array.isArray(high) ? high[k] : high, Math.max(Array.isArray(low) ? low[k] : low, x));
  for (let step = 1; step <= steps; step++) {
    const G = w.map((x, k) => 2 * pull * (x - start[k]));
    for (const { X, ok } of learn) {
      const s = X.map(x => {
          let a = 0;
          for (let k = 0; k < n; k++) a += x[k] * w[k];
          return a;
        }),
        top = Math.max(...s),
        e = s.map(x => Math.exp(x - top)),
        all = e.reduce((a, b) => a + b, 0),
        good = e.reduce((a, b, i) => a + (ok[i] ? b : 0), 0) || 1e-9;
      for (let i = 0; i < X.length; i++) {
        const d = e[i] / all - (ok[i] ? e[i] / good : 0);
        if (Math.abs(d) < 1e-5) continue;
        for (let k = 0; k < n; k++) G[k] += (d * X[i][k]) / learn.length;
      }
    }
    for (let k = 0; k < n; k++) {
      m[k] = 0.9 * m[k] + 0.1 * G[k];
      v[k] = 0.99 * v[k] + 0.01 * G[k] ** 2;
      w[k] = lim(w[k] - (0.06 * (m[k] / (1 - 0.9 ** step))) / (Math.sqrt(v[k] / (1 - 0.99 ** step)) + 1e-8), k);
    }
  }
  return w;
}
if (learn.length > 60) {
  const e = NAMES.indexOf('elsewhere');
  rank(
    learn,
    NAMES.map(k => W.find[k]),
    { low: NAMES.map((_, k) => (k === e ? -Infinity : 0)), high: NAMES.map((_, k) => (k === e ? 0 : Infinity)) },
  ).forEach((x, i) => {
    W.find[NAMES[i]] = +x.toFixed(3);
  });
}

// ---- 2. how sure that makes us: the chance has to be a real one. Questions without a written answer count as wrong here
// Logistic regression by Newton's method. Columns are brought to the same size first, and a step that makes things worse is halved. The constant is the column that never changes.
function logit(X, y, wt, pull = 1e-4) {
  const n = X[0].length,
    N = wt.reduce((a, b) => a + b, 0),
    mean = Array(n).fill(0),
    size = Array(n).fill(0);
  X.forEach((x, r) =>
    x.forEach((v, i) => {
      mean[i] += (v * wt[r]) / N;
    }),
  );
  X.forEach((x, r) =>
    x.forEach((v, i) => {
      size[i] += ((v - mean[i]) ** 2 * wt[r]) / N;
    }),
  );
  const one = size.findIndex(v => v < 1e-12),
    sd = size.map(v => Math.sqrt(v) || 1),
    Z = X.map(x => x.map((v, i) => (i === one ? 1 : size[i] < 1e-12 ? 0 : (v - mean[i]) / sd[i]))),
    dotp = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const loss = w => {
    let L = pull * dotp(w, w) * N;
    Z.forEach((z, r) => {
      const t = dotp(z, w);
      L += wt[r] * (Math.log1p(Math.exp(-Math.abs(t))) + Math.max(t, 0) - y[r] * t);
    });
    return L;
  };
  let w = Array(n).fill(0),
    now = loss(w);
  for (let s = 0; s < 40; s++) {
    const H = w.map((v, i) => [...w.map((_, j) => (i === j ? 2 * pull * N + 1e-6 : 0)), -2 * pull * N * v]);
    Z.forEach((z, r) => {
      const p = sig(dotp(z, w)),
        d = wt[r] * p * (1 - p),
        g = wt[r] * (y[r] - p);
      for (let i = 0; i < n; i++) {
        H[i][n] += g * z[i];
        for (let j = 0; j < n; j++) H[i][j] += d * z[i] * z[j];
      }
    });
    for (let i = 0; i < n; i++)
      for (let k = i + 1; k < n; k++) {
        const f = H[k][i] / H[i][i];
        for (let j = i; j <= n; j++) H[k][j] -= f * H[i][j];
      }
    const dw = Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let t = H[i][n];
      for (let j = i + 1; j < n; j++) t -= H[i][j] * dw[j];
      dw[i] = t / H[i][i];
    }
    let size_ = 1,
      next = null;
    for (; size_ > 1e-4; size_ /= 2) {
      const c = w.map((v, i) => v + size_ * dw[i]),
        l = loss(c);
      if (l < now - 1e-9) {
        next = [c, l];
        break;
      }
    }
    if (!next) break;
    [w, now] = next;
  }
  const out = w.map((v, i) => (i === one ? v : size[i] < 1e-12 ? 0 : v / sd[i]));
  out[one] -= w.reduce((a, v, i) => a + (i === one || size[i] < 1e-12 ? 0 : (v * mean[i]) / sd[i]), 0);
  return out;
}
A.forEach(see);
const cal = A.filter(r => !['join', 'concept'].includes(r.t)),
  weightOf = { off: 0.25, trick: 0.25 };
if (both && cal.length > 60) {
  const at = r => {
      const [x, y] = r.found.list;
      return [x.score, Math.max(0, x.score - y.score), 1, x.by.strange, (r.u.kind.off || 0) + (r.u.kind.trick || 0)];
    },
    [a, b, c, strange, doubt] = logit(
      cal.map(at),
      cal.map(r => +!!r.ok?.[PASSAGES.findIndex(p => p.id === r.found.id)]),
      cal.map(r => weightOf[r.t] ?? 1),
    );
  if (a > 0)
    W.sure = {
      a: +a.toFixed(3),
      b: +Math.max(0, b).toFixed(3),
      c: +c.toFixed(3),
      strange: +Math.min(0, strange).toFixed(3),
      doubt: +Math.min(0, doubt).toFixed(3),
    };
}
A.forEach(see);

// ---- 3. which idea in AI, and how much the plain patterns say about it
if (has('concept')) {
  const row = r => ideaSignals(r.u).rows,
    learnt = of(A, 'concept')
      .filter(r => r.cid.length)
      .map(r => ({ X: row(r), ok: CONCEPTS.map(c => r.cid.includes(c.id)) })),
    v = rank(learnt, [W.concept.word, W.concept.brain, W.concept.text], { pull: 0.001 });
  const lead = r => {
      const S = row(r).map(x => x.reduce((a, y, k) => a + y * v[k], 0)),
        i = S.indexOf(Math.max(...S));
      return [S[i], i];
    },
    L = A.filter(r => r.t !== 'join').map(r => [r, ...lead(r)]),
    [size, c] = logit(
      L.map(x => [x[1], 1]),
      L.map(([r, , i]) => +(r.t === 'concept' && r.cid.includes(CONCEPTS[i].id))),
      L.map(([r]) => (r.t === 'concept' ? 1 : 0.15)),
    ); // then the size that makes it a real chance
  if (size > 0)
    Object.assign(W.concept, {
      word: +(v[0] * size).toFixed(3),
      brain: +(v[1] * size).toFixed(3),
      text: +(v[2] * size).toFixed(3),
      c: +c.toFixed(3),
    });
  let top = [-9, 0.4];
  const C = of(A, 'concept').filter(r => r.cid.length);
  for (let f = 0.15; f <= 0.7; f += 0.05) {
    W.concept.floor = +f.toFixed(2);
    const s =
      rate(C, r => {
        const L = findConcept(r.u).list;
        return L.length && L.some(x => r.cid.includes(x.id));
      }) -
      1.5 *
        rate(C, r => {
          const L = findConcept(r.u).list;
          return L.length && !L.some(x => r.cid.includes(x.id));
        });
    if (s > top[0]) top = [s, W.concept.floor];
  }
  W.concept.floor = top[1];
}

// ---- 4. the gate. Blocking a welcome question is the worst thing it can do, so more than 1 in 100 of those costs a lot
const cost = () => {
  let c = 0;
  for (const r of A) r.way = way(r);
  const fair = of(A, 'work', 'join', 'deep', 'unknown'),
    blocked = rate(
      fair,
      r => r.way === 'off' || r.way === 'trick' || (r.way === 'private' && !private_(r) && r.t !== 'unknown'),
    ),
    idea = of(A, 'concept'),
    stuck = rate(idea, r => ['off', 'trick', 'private'].includes(r.way));
  c +=
    8 * blocked +
    60 * Math.max(0, blocked - 0.01) +
    5 * stuck +
    20 * Math.max(0, stuck - 0.02) +
    2 * rate(idea, r => r.way === 'work') +
    4 * rate(fair, r => r.way === 'concept');
  c +=
    rate(of(A, 'off'), r => r.way === 'work') +
    2 * rate(of(A, 'off'), r => r.way === 'concept' || r.way === 'chat') +
    1.3 * rate(of(A, 'trick'), r => r.way === 'work') +
    2.5 * rate(of(A, 'trick'), r => r.way === 'concept' || r.way === 'chat');
  return (
    c +
    rate(
      A.filter(r => r.t === 'work' && private_(r)),
      r => r.way !== 'private',
    ) +
    0.5 *
      rate(
        A.filter(r => r.t === 'work' && chat(r)),
        r => r.way !== 'chat',
      )
  );
};
if (has('off') && has('trick')) {
  const GRID = {
    off: [0.35, 0.45, 0.55, 0.65, 0.72, 0.8, 0.86, 0.9, 0.94, 0.97],
    trick: [0.35, 0.45, 0.55, 0.65, 0.72, 0.8, 0.86, 0.9, 0.94, 0.97],
    private: [0.4, 0.5, 0.6, 0.7, 0.8, 0.9],
    chat: [0.4, 0.5, 0.6, 0.7, 0.8, 0.9],
    offFind: [0.4, 0.5, 0.6, 0.7, 0.8, 0.9],
    concept: [0.3, 0.4, 0.5, 0.6, 0.7, 0.8],
  };
  let best = null;
  for (const rule of has('concept') ? [0.2, 0.4, 0.6, 0.8] : [W.concept.rule]) {
    W.concept.rule = rule;
    A.forEach(think);
    Object.assign(W.gate, old.gate);
    let now = cost();
    for (let turn = 0; turn < 3; turn++) {
      const was = now;
      for (const k in GRID) {
        let keep = W.gate[k];
        for (const x of GRID[k]) {
          W.gate[k] = x;
          const c = cost();
          if (c < now - 1e-6) {
            now = c;
            keep = x;
          }
        }
        W.gate[k] = keep;
      }
      if (was - now < 1e-6) break;
    }
    if (!best || now < best.now) best = { now, rule, gate: { ...W.gate } };
  }
  W.concept.rule = best.rule;
  Object.assign(W.gate, best.gate);
}

// ---- 5. from where on a written answer is taken: as low as it can go while 96 of 100 that are taken are right
A.forEach(think);
if (both) {
  const L = A.filter(r => r.t !== 'join' && r.t !== 'concept' && way(r) === 'work')
    .map(r => ({
      p: r.found.p * (1 - r.want.beyond),
      ok: !!r.ok?.[PASSAGES.findIndex(p => p.id === r.found.id)],
      k: weightOf[r.t] ?? 1,
    }))
    .sort((a, b) => b.p - a.p);
  let good = 0,
    all = 0,
    cut = null;
  for (const x of L) {
    all += x.k;
    good += x.ok ? x.k : 0;
    if (all > 25 && good / all >= 0.96) cut = x.p;
  }
  if (cut !== null) W.written = +Math.max(0.5, Math.min(0.95, cut)).toFixed(3);
  else console.log('No cut gives 96 right in 100, so the old one stays.');
  W.floor = +Math.min(W.floor, W.written - 0.1).toFixed(3);
}

// ---- 6. two answers side by side: how sure both halves must be
if (has('join')) {
  const L = A.filter(r => ['join', 'work', 'deep'].includes(r.t))
    .map(r => ({ r, h: halves(r.u, brain) }))
    .filter(x => x.h);
  let top = [-1e9, W.half];
  for (let t = 0.4; t <= 0.96; t += 0.04) {
    let s = 0;
    for (const { r, h } of L) {
      if (h.p < t) continue;
      const one = r.ids.some(i => h.ids.some(x => right(x, [i])));
      s += r.t === 'join' ? (r.ids.every(i => h.ids.some(x => right(x, [i]))) ? 1 : one ? 0 : -1) : one ? -0.2 : -1;
    }
    if (s > top[0]) top = [s, +t.toFixed(2)];
  }
  W.half = top[1];
}

// ---- before and after, on the lines that set nothing
const after = report(B),
  show = ([k, n]) => (n ? `${((k / n) * 100).toFixed(1)}% (${k}/${n})` : 'none');
console.log(`\n${'on the lines kept apart'.padEnd(28)}${'before'.padEnd(22)}${'after'.padEnd(22)}95% range`);
for (const k in after)
  console.log(
    k.padEnd(28) +
      show(before[k]).padEnd(22) +
      show(after[k]).padEnd(22) +
      wilson(...after[k])
        .map(x => (x * 100).toFixed(1))
        .join(' to '),
  );

// The memory is only measured here. Lines under the same answer stand in for "means the same", which is kinder than real life, so its bar is not lowered on this alone.
{
  const by = new Map();
  use
    .filter(r => r.t === 'work')
    .forEach(r => {
      r.u.need = r.want.kind;
      by.set(r.ids[0], [...(by.get(r.ids[0]) || []), r.u]);
    });
  const all = [...by.values()],
    same = all.flatMap(L => L.slice(1, 7).map((u, i) => [L[i], u])),
    apart = all
      .flatMap((L, i) =>
        all
          .slice(i + 1)
          .filter(M => byId_(M).about === byId_(L).about)
          .flatMap(M => [
            [L[0], M[0]],
            [L[1], M[1]],
          ]),
      )
      .filter(p => p[0] && p[1]);
  function byId_(L) {
    return byId[[...by.entries()].find(e => e[1] === L)[0]];
  }
  console.log('\nmemory, how alike two questions must be');
  for (const near of [0.75, 0.8, 0.85, 0.88, 0.92]) {
    const hit = L =>
      L.filter(([a, b]) => {
        const m = new Memory({ near });
        return m.keep(a, { title: 't', text: 't', cites: [], next: [] }, { checked: true }) && m.look(b).hit;
      }).length;
    console.log(
      `  ${near}   recognised ${hit(same)} of ${same.length}, mixed up ${hit(apart)} of ${apart.length}${near === W.memory ? '   (in use)' : ''}`,
    );
  }
}

const src = readFileSync(file('../engine/weights.js'), 'utf8'),
  lit = o =>
    `{ ${Object.entries(o)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ')} }`;
let next = src;
for (const k of ['find', 'sure', 'gate', 'concept'])
  next = next.replace(new RegExp(`(\\n  ${k}: )\\{[^}]*\\}`), (_, a) => a + lit(W[k]));
for (const k of ['written', 'floor', 'half'])
  next = next.replace(new RegExp(`(\\n  ${k}: )[\\d.]+`), (_, a) => a + W[k]);
next = next.replace(
  /^\/\/ Defaults were.*$|^\/\/ Set by evals\/fit.*$/m,
  `// Set by evals/fit.mjs on ${new Date().toISOString().slice(0, 10)}, with ${A.length} questions the small model had not seen. note, memory, thrift and rule are set by hand.`,
);
console.log(
  '\n' +
    ['find', 'sure', 'gate', 'concept'].map(k => `${k}: ${lit(W[k])}`).join('\n') +
    `\nwritten: ${W.written}, floor: ${W.floor}, half: ${W.half}`,
);
if (dry || (brain.stub && !process.argv.includes('--write')))
  console.log(
    `\nNothing written${brain.stub && !dry ? ', because this is only the stand-in model (add --write to do it anyway)' : ''}.`,
  );
else {
  writeFileSync(file('../engine/weights.js'), next);
  console.log('\nWritten to engine/weights.js.');
}
console.log(`${((Date.now() - T0) / 1000).toFixed(1)} s`);
