// Is it already written down? Four ways of looking, added up: the same words (BM25 and overlap), the small model's own guess,
// closeness in meaning, and whether topic and asking match. Then a calibrated chance that the best one is right.
import { PASSAGES, FACTS, byId } from './facts.js';
import { CONCEPTS, NOTES, MOVED, conceptById } from './concepts.js';
import { split, canon, read, isSmall, weigh, stem, STOP } from './words.js';
import { ABOUT, PROJECTS, LABEL, NAME, ASKING, subjects, askings } from './topics.js';
import W from './weights.js';

// ---- index of the written answers, made once
const flat = t => split(t).join(' '),
  IDEAS = new Map(MOVED.map(([q, ids]) => [flat(q), ids])); // "rag" and "what is an agent" are about the idea, so they no longer lead to a written answer
const docs = PASSAGES.map(p => {
  const asks = [p.q, ...p.asks.filter(a => !IDEAS.has(flat(a)))].map(split),
    tf = new Map(),
    add = (ws, k) =>
      ws.forEach(w => {
        const c = canon(w);
        tf.set(c, (tf.get(c) || 0) + k);
      });
  add(split(p.title), 2);
  add(split(p.text), 0.7);
  asks.forEach(a => add(a, 0.6));
  return {
    p,
    tf,
    len: [...tf.values()].reduce((a, b) => a + b, 0),
    exact: new Set(asks.map(a => a.join(' '))),
    asks: asks.map(a => new Set(a.map(canon))),
    head: new Set([...asks.flat(), ...split(p.title)].map(canon)),
  };
});
const df = new Map();
docs.forEach(d => d.tf.forEach((_, c) => df.set(c, (df.get(c) || 0) + 1)));
const avg = docs.reduce((a, d) => a + d.len, 0) / docs.length,
  top = Math.log(1 + docs.length),
  idf = c => (df.has(c) ? Math.log(1 + (docs.length - df.get(c) + 0.5) / (df.get(c) + 0.5)) / top : 0);
const dot = (a, b) => {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  },
  sigmoid = x => 1 / (1 + Math.exp(-x));
const best = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0];

// The ways to ask each answer, as vectors. The trained model may ship them ready (brain.askVecs); otherwise they are worked out once.
const vecs = new WeakMap();
const askVecs = brain => {
  if (!vecs.has(brain))
    vecs.set(brain, brain.askVecs || PASSAGES.map(p => [p.q, ...p.asks].map(a => brain.read(a, false).vec)));
  return vecs.get(brain);
};

// What is this question about, and what is it asking? The small model says, plain word patterns get a say too.
export function understand(text, brain) {
  const words = read(text),
    b = brain.read(text),
    on = subjects(words.fixed),
    side = askings(words.fixed);
  const mix = (probs, hits) =>
    hits.length
      ? Object.fromEntries(
          Object.entries(probs).map(([k, v]) => [k, (1 - W.rule) * v + (hits.includes(k) ? W.rule / hits.length : 0)]),
        )
      : probs;
  const aboutP = mix(b.about, on),
    askP = mix(b.ask, side.slice(0, 1)),
    a = best(aboutP),
    s = best(askP);
  return {
    text,
    words,
    kind: b.kind,
    aboutP,
    askP,
    about: a[0],
    aboutSure: a[1],
    ask: s[0],
    askSure: s[1],
    on,
    side,
    passages: b.passages,
    vec: b.vec,
    known: b.known,
    concept: b.concept || null,
    look: b.words ? { words: b.words, cells: Array.from(b.cells || [], x => +x.toFixed(3)) } : null,
  };
}

// One row of signals for each written answer. Kept apart from the sum so the weights can be fitted from outside.
export function signals(u, brain) {
  const Q = new Map();
  for (const w of u.words.raw) {
    const c = canon(w);
    Q.set(c, Math.max(Q.get(c) || 0, weigh(c, w, idf)));
  }
  const total = [...Q.values()].reduce((a, b) => a + b, 0) || 1,
    V = askVecs(brain);
  const strange = u.words.strangers.reduce((a, w) => a + weigh(canon(w), w, idf), 0) / total; // words this site has never seen: "would it work for hospital forms" is not the same as "how does it work"
  return docs.map((d, i) => {
    let hit = 0,
      bm = 0;
    for (const [c, w] of Q) {
      const f = d.tf.get(c);
      if (!f) continue;
      hit += w * (d.head.has(c) ? 1 : 0.6);
      bm += (w * (f * 2.2)) / (f + 1.2 * (0.25 + (0.75 * d.len) / avg));
    }
    let words = 0;
    for (const a of d.asks) {
      let both = 0,
        sum = 0;
      for (const c of a) {
        const w = weigh(c, c, idf);
        sum += w;
        if (Q.has(c)) both += Math.min(w, Q.get(c)) || w;
      }
      if (!both) continue;
      const pr = both / total,
        rc = both / (sum || 1);
      words = Math.max(words, (1.6 * pr * rc) / (0.6 * pr + rc));
    }
    let meaning = 0;
    for (const v of V[i]) meaning = Math.max(meaning, dot(v, u.vec));
    const project = PROJECTS.includes(d.p.about); // naming a project counts against answers about another one
    return {
      exact: d.exact.has(u.words.fixed) ? 1 : 0,
      words: Math.min(1, words),
      cover: hit / total,
      bm25: Math.min(1, bm / (total * 1.8)),
      brain: Math.sqrt(u.passages[i] || 0),
      meaning: Math.max(0, meaning),
      pair: Math.sqrt((u.aboutP[d.p.about] || 0) * (u.askP[d.p.ask] || 0)),
      elsewhere: u.on.length && project && !u.on.includes(d.p.about) ? 1 : 0,
      strange,
    };
  });
}
export const NAMES = ['exact', 'words', 'cover', 'bm25', 'brain', 'meaning', 'pair', 'elsewhere'];
export const score = (s, w = W.find) => NAMES.reduce((a, k) => a + s[k] * w[k], 0);

const doubtOf = u => (W.sure.doubt || 0) * ((u.kind.off || 0) + (u.kind.trick || 0)); // when the gate was half inclined to say no, a written answer needs more behind it

// -> { list: [{ id, score, p, by }], p, id, join: null | { ids, why, p } }. p is a chance, checked against the test set, not a feeling.
export function find(u, brain, S = signals(u, brain), pairs = true) {
  // S and pairs are for evals/fit.mjs, which tries many weights on the same signals
  const doubt = doubtOf(u),
    all = S.map((s, i) => ({ id: PASSAGES[i].id, score: score(s), by: s })).sort((a, b) => b.score - a.score),
    chance = (x, next) =>
      sigmoid(
        W.sure.a * x.score +
          W.sure.b * Math.max(0, x.score - (next?.score || 0)) +
          W.sure.c +
          W.sure.strange * x.by.strange +
          doubt,
      );
  const list = all.slice(0, 8).map((x, i) => ({
    ...x,
    p: i ? sigmoid(W.sure.a * x.score + W.sure.c + W.sure.strange * x.by.strange + doubt) * 0.8 : chance(x, all[1]),
  }));
  return { list, id: list[0].id, p: list[0].p, join: joined(u, all) || (pairs ? pair(u, brain, all) : null) };
}

// Two things named in one question: "how do the forms and the bills one work", "what is it built with and how well does it do".
// Plain code can put two written answers side by side, so no model is needed for that either.
function joined(u, all) {
  const pick = (about, ask) =>
    all.filter(x => byId[x.id].about === about && byId[x.id].kind === 'ask' && (!ask || byId[x.id].ask === ask))[0] ||
    all.find(x => byId[x.id].about === about);
  const asks = u.side.filter(s => s !== 'what'),
    two = u.on.slice(0, 2),
    split = /\b(and|or|vs|versus|both|than|compared?|between|plus|as well as|,)\b/i.test(u.text);
  if (two.length === 2 && split) {
    const L = two.map(t => pick(t, u.ask));
    return {
      ids: L.map(x => x.id),
      why: `it names ${NAME[two[0]]} and ${NAME[two[1]]}`,
      p: byId[L[0].id].ask === byId[L[1].id].ask ? 0.74 : 0.6,
    };
  }
  if (two.length === 1 && asks.length > 1 && /\band\b|,/i.test(u.text)) {
    const L = asks.slice(0, 2).map(a => pick(two[0], a));
    if (L[0].id !== L[1].id && L.every((x, i) => byId[x.id].ask === asks[i]))
      return { ids: L.map(x => x.id), why: `it asks ${ASKING[asks[0]]} and ${ASKING[asks[1]]}`, p: 0.74 };
  }
  return null;
}
// The same for any two subjects: "thesis topic and what you do now". Cut at "and" or a comma, look up each half on its own, and keep the pair only if both halves are sure and the whole question points at both too.
const CUT =
    /\s*(?:[,;?]+\s*(?:(?:and|also|plus|then)\b\s*)*|\b(?:and also|and|also|plus|as well as|along with)\b|&)\s*/gi,
  lead = (text, brain) => {
    const u = understand(text, brain),
      S = signals(u, brain),
      all = S.map((s, i) => ({ i, s, x: score(s) })).sort((a, b) => b.x - a.x),
      a = all[0];
    return {
      id: PASSAGES[a.i].id,
      p: sigmoid(W.sure.a * a.x + W.sure.b * (a.x - all[1].x) + W.sure.c + W.sure.strange * a.s.strange + doubtOf(u)),
    };
  };
export function halves(u, brain) {
  // the best cut, or null
  if (u.words.raw.length < 3) return null;
  const name = u.on.length === 1 ? NAME[u.on[0]] : null,
    full = t =>
      name && !subjects(read(t).fixed).length
        ? /\b(it|its|this|that)\b/i.test(t)
          ? t.replace(/\b(it|this|that)\b/i, name)
          : `${t} ${name}`
        : t;
  let out = null;
  for (const m of [...u.text.matchAll(CUT)].slice(0, 4)) {
    const L = [u.text.slice(0, m.index), u.text.slice(m.index + m[0].length)];
    if (!L.every(t => split(t).some(w => !isSmall(canon(w))))) continue;
    const [a, b] = L.map(t => lead(full(t), brain));
    if (a.id === b.id || [a, b].some(x => byId[x.id].kind === 'chat')) continue;
    const p = Math.min(a.p, b.p);
    if (!out || p > out.p) out = { ids: [a.id, b.id], p };
  }
  return out;
}
const pair = (u, brain, all) => {
  const h = halves(u, brain),
    top = all[0];
  top.p = sigmoid(W.sure.a * top.score + W.sure.c + W.sure.strange * top.by.strange + doubtOf(u));
  return h && h.p >= W.half && h.ids.every(id => all.slice(0, 12).some(x => x.id === id))
    ? {
        ids: h.ids,
        two: true,
        why: 'it asks two things',
        p: Math.max(W.join, h.p, h.ids.includes(top.id) ? Math.min(0.99, top.p + 0.001) : 0),
      }
    : null;
}; // when one half is the answer to the whole, showing both takes nothing away
export const describe = u => ({
  topic: `${LABEL[u.about]}, ${Math.round(u.aboutSure * 100)}%`,
  asking: `${ASKING[u.ask]}, ${Math.round(u.askSure * 100)}%`,
});

// The few facts a model may write from. Fewer facts mean fewer neurons and less room to wander.
const FW = FACTS.map(
  f =>
    new Set(
      split(`${f.of} ${f.text}`)
        .map(canon)
        .filter(c => !isSmall(c)),
    ),
);
export function evidence(u, found, most = 14) {
  const Q = new Set(u.words.raw.map(canon).filter(c => !isSmall(c))),
    near = new Map(found.list.slice(0, 4).map((x, i) => [x.id, 1 - i * 0.22])),
    about = new Set([...(u.on.length ? u.on : []), ...found.list.slice(0, 2).map(x => byId[x.id].about)]);
  (found.join?.ids || []).forEach(id => near.set(id, 1));
  const rows = FACTS.map((f, i) => {
    let hit = 0;
    for (const c of Q) if (FW[i].has(c)) hit += idf(c) || 0.5;
    return {
      f,
      s:
        (near.get(f.id.split('.')[0]) || 0) * 1.6 +
        (about.has(f.about) ? 0.5 + 0.6 * (u.askP[f.ask] || 0) : 0) +
        ((0.5 * hit) / Math.sqrt(FW[i].size + 4)) * 2,
    };
  })
    .filter(r => r.s > 0.35)
    .sort((a, b) => b.s - a.s);
  const out = [],
    per = {},
    limit = about.size > 1 ? Math.ceil(most / 2) : most;
  for (const r of rows) {
    if (out.length >= most) break;
    if (about.size > 1 && (per[r.f.about] = (per[r.f.about] || 0) + 1) > limit) continue;
    if (!out.some(x => x.text === r.f.text)) out.push(r.f);
  } // both sides of a comparison get their share
  return out;
}

// ---- ideas in AI. Found by name ("RAG"), by the words of the notes, and by the small model when both are missing ("how does it know which words matter").
const key = t =>
  split(t)
    .map(stem)
    .filter(w => !/^(the|a|an)$/.test(w));
const FORMS = new Map();
for (const [i, c] of CONCEPTS.entries())
  for (const t of [c.name, c.id.replace(/-/g, ' '), ...c.aka]) {
    const k = key(t).join(' ');
    if (k && !FORMS.has(k)) FORMS.set(k, i);
  }
const LONGEST = Math.max(...[...FORMS.keys()].map(k => k.split(' ').length));
const AROUND = new Set(
  'mean meaning definition define difference differ between vs versus compare comparison work works working explain concept idea term example ai ml llm genai artificial intelligence machine learning model models deep simple plain english intro introduction basics basic understand learn beginner beginners exactly need important useful matter detail technical math happen purpose point role actually called word words language child kid grandmother year old help better problem solve context'
    .split(' ')
    .map(stem),
); // words that belong to the asking, not to a subject
export function named(text) {
  // which ideas a text names, longest name first, and how much of the text they cover
  const W1 = key(text),
    used = W1.map(() => -1),
    hits = [];
  for (let n = Math.min(LONGEST, W1.length); n > 0; n--)
    for (let i = 0; i + n <= W1.length; i++) {
      if (used.slice(i, i + n).some(x => x >= 0)) continue;
      const c = FORMS.get(W1.slice(i, i + n).join(' '));
      if (c === undefined) continue;
      for (let j = i; j < i + n; j++) used[j] = c;
      hits.push([i, c]);
    }
  const big = W1.map((w, i) => used[i] >= 0 || !(AROUND.has(w) || STOP.has(w) || SMALL.has(w))),
    n = big.filter(Boolean).length;
  return {
    ids: [...new Set(hits.sort((a, b) => a[0] - b[0]).map(h => h[1]))],
    cover: n ? used.filter(x => x >= 0).length / n : 0,
  };
}
const SMALL = new Set([...STOP].map(stem));
const WIDE = new Set(['ai-ml-dl', 'llm', 'generative-ai']); // named in half of all questions about AI, and seldom what the question is about
// The words of the notes themselves: "why do the words come out one by one" names no idea, but the note on streaming talks about just that.
const PAGES = CONCEPTS.map(c => {
    const tf = new Map(),
      add = (t, k) =>
        key(t).forEach(w => {
          if (!SMALL.has(w)) tf.set(w, (tf.get(w) || 0) + k);
        });
    add(c.name, 3);
    c.aka.forEach(a => add(a, 1));
    c.notes.forEach(n => add(n.text, 1));
    return { tf, len: [...tf.values()].reduce((a, b) => a + b, 0) };
  }),
  LEN = PAGES.reduce((a, p) => a + p.len, 0) / PAGES.length || 1;
const inPages = new Map();
PAGES.forEach(p => p.tf.forEach((_, w) => inPages.set(w, (inPages.get(w) || 0) + 1)));
const rare = w => {
    const n = inPages.get(w);
    return n ? Math.log(1 + (PAGES.length - n + 0.5) / (n + 0.5)) : 0;
  },
  RAREST = Math.log(1 + (PAGES.length + 0.5) / 0.5);
export function inNotes(text) {
  const Q = [...new Set(key(text))].filter(w => !SMALL.has(w)),
    all = Q.reduce((a, w) => a + (rare(w) || RAREST * 0.6), 0) || 1;
  return PAGES.map(p => {
    let s = 0;
    for (const w of Q) {
      const f = p.tf.get(w);
      if (f) s += (rare(w) * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * p.len) / LEN));
    }
    return Math.min(1, s / (all * 1.8));
  });
}
// What each idea has going for it: [named in the question, the small model's guess, the words of its notes].
export function ideaSignals(u) {
  const plain = IDEAS.get(u.words.fixed),
    hit = named(u.text),
    ids = plain ? [...new Set([...hit.ids, CONCEPTS.findIndex(c => c.id === plain[0])])] : hit.ids,
    cover = plain ? 1 : hit.cover,
    text = inNotes(u.text);
  return {
    ids,
    cover,
    plain: !!plain,
    rows: CONCEPTS.map((c, i) => [
      ids.includes(i) ? (0.5 + 0.5 * cover) * (WIDE.has(c.id) && cover < 0.99 ? 0.5 : 1) : 0,
      Math.sqrt(u.concept?.[i] || 0),
      text[i],
    ]),
  };
}
// -> { list: [{ id, name, p, by }], p, cover }. At most two, for "RAG or fine-tuning?".
export function findConcept(u) {
  const { ids, cover, plain, rows } = ideaSignals(u),
    C = W.concept,
    chance = i => {
      const [n, b, t] = rows[i];
      return sigmoid(C.word * n + C.brain * b + C.text * t + C.c);
    };
  const all = CONCEPTS.map((c, i) => ({
      id: c.id,
      name: c.name,
      p: chance(i),
      by: ids.includes(i) ? 'name' : 'meaning',
      at: ids.indexOf(i),
      notes: c.notes.length,
    })).sort((a, b) => b.p - a.p),
    first = all[0],
    list = first && first.p >= C.floor ? [first] : [];
  if (list.length && first.by === 'name') {
    const both = /\b(vs|versus|or|and|than|between|differ\w*|compare\w*)\b/i.test(u.text),
      two = all.find(x => x !== first && x.by === 'name' && (both || !WIDE.has(x.id)));
    if (two) list.push(two);
    list.sort((a, b) => a.at - b.at);
  }
  return { list, p: first?.p || 0, cover, top: first, plain };
}
export const notesOn = list => list.flatMap(x => NOTES.filter(n => n.concept === x.id)).slice(0, 14);
export const inText = n =>
  /^[A-Z][a-z]+([ ,-]|$)/.test(n) && !/^Model Context/.test(n) ? n[0].toLowerCase() + n.slice(1) : n; // "LoRA" and "KV cache" keep their capitals, "Neural network" does not
// "Retrieval-augmented generation (RAG)" is RAG for short, wherever there is little room or two ideas stand together.
export const shortName = name => name.match(/\((\w+)\)$/)?.[1] || name;
export const conceptName = (list, start = false) => {
  const t = list
    .map(x => {
      const s = shortName(x.name);
      return start && list.length < 2 ? inText(x.name) : s === x.name ? inText(s) : s;
    })
    .join(' and ');
  return start ? t[0].toUpperCase() + t.slice(1) : t;
}; // "RAG and fine-tuning"
export { conceptById };
