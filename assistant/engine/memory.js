// Our own memory of past answers. A question that means the same as an earlier one gets the earlier answer, at no cost.
// The danger is two questions that only look alike: "Did you use GPUs?" and "Why did you stop using GPUs?". So closeness is never
// enough: topic and asking must agree, and no telling word may differ. When in doubt it is a miss, because a miss costs a little and a wrong hit costs trust.
import { VERSION as FACTS } from './facts.js';
import { VERSION as NOTES } from './concepts.js';
import { canon, isSmall } from './words.js';
import W from './weights.js';
import N from './memory-net.js';

export const VERSION = `${FACTS}.${NOTES}`; // a change to the resume facts or to the notes on AI ideas makes old answers unusable

// Telling words: if one question has it and the other doesn't, they are different questions.
const NO =
    /^(no|not|never|none|without|except|stop|stopped|quit|avoid|instead|anymore|longer|fail|failed|wrong|worse|unlike|cannot)$/,
  WH = /^(why|when|who|where|how|howlong|howmany|speed|which|well|much|often|if|versus|vs|compare|difference)$/;
const PAIRS = [
  ['before', 'after'],
  ['start', 'stop'],
  ['begin', 'end'],
  ['first', 'last'],
  ['best', 'worst'],
  ['more', 'less'],
  ['most', 'least'],
  ['strength', 'weakness'],
  ['pro', 'con'],
  ['advantage', 'disadvantage'],
  ['input', 'output'],
  ['hard', 'easy'],
  ['big', 'small'],
  ['old', 'new'],
  ['fast', 'slow'],
  ['like', 'hate'],
  ['with', 'without'],
  ['positive', 'negative'],
  ['past', 'future'],
  ['add', 'remove'],
  ['train', 'test'],
  ['buy', 'build'],
  ['rag', 'finetune'],
];
const SIDE = new Map(
  PAIRS.flatMap(([a, b]) => [
    [canon(a), canon(b)],
    [canon(b), canon(a)],
  ]),
);
const marksOf = words => {
  const m = new Set();
  for (const w of words.raw) {
    if (NO.test(w)) m.add('no:' + (/^stop/.test(w) ? 'stop' : 'not'));
    else if (WH.test(w)) m.add('ask:' + w);
    else if (/\d/.test(w)) m.add('num:' + w);
  }
  for (const w of words.strangers) m.add('odd:' + hash(w));
  return m;
};
const hash = w => {
  let h = 0x811c9dc5;
  for (const c of w) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}; // an unknown word is never stored, only that the same one was there
const contentOf = words => new Set(words.raw.map(canon).filter(c => !isSmall(c)));

// Why these two must not share an answer, or null. a and b are { marks, words } as Sets.
export function clash(a, b) {
  for (const [x, y] of [
    [a, b],
    [b, a],
  ])
    for (const m of x.marks)
      if (!y.marks.has(m)) {
        const [k, v] = m.split(':');
        return k === 'no'
          ? `one of them says "${v}"`
          : k === 'odd'
            ? 'only one of them has a word nobody here knows'
            : k === 'num'
              ? `the number ${v} is in only one of them`
              : `only one of them asks ${v}`;
      }
  for (const w of a.words)
    if (SIDE.has(w) && b.words.has(SIDE.get(w)) && !(b.words.has(w) && a.words.has(SIDE.get(w))))
      return `${w} and ${SIDE.get(w)} are opposites`;
  const onlyA = [...a.words].filter(w => !b.words.has(w)),
    onlyB = [...b.words].filter(w => !a.words.has(w));
  if (onlyA.length && onlyB.length && onlyA.length + onlyB.length > 3) return 'too many different words';
  return null;
}

// The key is ours, not the visitor's sentence: topic, asking, and those of its words that this site already knows, in order of the alphabet.
function form(u) {
  const odd = new Set(u.words.strangers.map(canon)),
    words = new Set([...contentOf(u.words)].filter(w => !odd.has(w))),
    marks = marksOf(u.words);
  return {
    key: [u.about, u.ask, u.need || 'fact', [...marks].sort().join(','), [...words].sort().join(' ')].join('|'),
    strangers: u.words.strangers.length,
  };
}
// What the memory keeps of a question: how it was understood, never how it was typed.
export function print(u, found = null, idea = null) {
  const f = form(u),
    odd = new Set(u.words.strangers.map(canon)),
    list = (found?.list || []).slice(0, 5);
  return {
    key: f.key,
    odd: f.strangers,
    about: u.about,
    ask: u.ask,
    need: u.need || 'fact',
    on: [...u.on].sort(),
    top: list.map(x => [x.id, +x.p.toFixed(3)]),
    idea: (idea?.list || []).map(x => x.id).sort(),
    words: [...contentOf(u.words)].filter(w => !odd.has(w)).sort(),
    marks: [...marksOf(u.words)].sort(),
    vec: Array.from(u.vec, x => +x.toFixed(3)),
  };
}
// Two prints side by side, as numbers. What they mean together was learned from pairs of training questions (train/pair_fit.py).
export const LIKE = [
  'close in meaning',
  'same best answer',
  'same answers in the running',
  'same topic',
  'same kind of asking',
  'same idea',
  'another idea',
  'same words',
  'same need',
  'only one says no',
  'another question word',
  'another number',
  'a word nobody knows',
  'opposites',
  'few words',
];
export function likeness(a, b) {
  let cos = 0;
  for (let i = 0; i < a.vec.length; i++) cos += a.vec[i] * b.vec[i];
  const share = t => {
      const s = t.reduce((x, [, p]) => x + p, 0) || 1;
      return new Map(t.map(([id, p]) => [id, p / s]));
    },
    A = share(a.top),
    B = share(b.top);
  let both = 0;
  for (const [id, p] of A) both += Math.min(p, B.get(id) || 0);
  const wa = new Set(a.words),
    wb = new Set(b.words),
    common = a.words.filter(w => wb.has(w)).length,
    all = new Set([...wa, ...wb]).size || 1,
    only = [...a.marks.filter(m => !b.marks.includes(m)), ...b.marks.filter(m => !a.marks.includes(m))],
    n = k => Math.min(2, only.filter(m => m.startsWith(k)).length),
    same = a.idea.length && a.idea.join() === b.idea.join();
  const against = [...wa].some(w => SIDE.has(w) && wb.has(SIDE.get(w)) && !(wb.has(w) && wa.has(SIDE.get(w))));
  return [
    cos,
    +(a.top[0]?.[0] === b.top[0]?.[0]),
    both,
    +(a.about === b.about),
    +(a.ask === b.ask),
    +!!same,
    +!!(a.idea.length && b.idea.length && !same),
    common / all,
    +(a.need === b.need),
    n('no:'),
    n('ask:'),
    n('num:'),
    n('odd:'),
    +against,
    1 / (Math.min(wa.size, wb.size) || 1),
  ].map(x => +x.toFixed(4));
}

// The chance that two questions deserve the same answer.
export function alike(a, b) {
  const x = likeness(a, b).map((v, i) => (v - N.mu[i]) / N.sd[i]),
    h = N.a.map((w, j) => Math.tanh(w.reduce((s, v, i) => s + v * x[i], N.ab[j])));
  return 1 / (1 + Math.exp(-N.b.reduce((s, v, i) => s + v * h[i], N.bb)));
}
// And why they must not, whatever the numbers say.
function veto(a, b) {
  const L = likeness(a, b),
    general = a.about.startsWith('ai:');
  if (L[9]) return 'only one of them says no';
  if (L[11]) return 'a number is in only one of them';
  if (L[13]) return 'one asks for the opposite';
  if (L[8] === 0) return 'they want different kinds of answer';
  if (a.on.length && b.on.length && a.on.join() !== b.on.join()) return 'they name different projects';
  const why = p => p.marks.includes('ask:why'),
    other = p => p.marks.some(m => m.startsWith('ask:') && m !== 'ask:why');
  if ((why(a) && !why(b) && other(b)) || (why(b) && !why(a) && other(a))) return 'only one of them asks why';
  if (general && a.ask !== b.ask) return `one asks ${b.ask}, the other ${a.ask}`;
  return null;
}

export class Memory {
  constructor({ size = 500, near = W.memory, saved = null } = {}) {
    this.size = size;
    this.near = near;
    this.entries = new Map();
    this.hits = 0;
    this.misses = 0;
    if (saved) this.load(saved);
  }
  // -> { hit: entry | null, how: 'exact' | 'near' | null, close: similarity, why: why the nearest one was not good enough }
  look(u) {
    const p = u.print || print(u),
      e = this.entries.get(p.key);
    if (e && e.version === VERSION) {
      this.#use(e);
      return { hit: e, how: 'exact', close: 1, why: null };
    }
    let best = null,
      close = 0;
    for (const x of this.entries.values()) {
      if (
        x.version !== VERSION ||
        x.print.about.startsWith('ai:') !== p.about.startsWith('ai:') ||
        (p.about.startsWith('ai:') && x.print.about !== p.about)
      )
        continue;
      const c = alike(p, x.print);
      if (c > close) {
        close = c;
        best = x;
      }
    }
    const why = !best ? null : close < this.near ? 'the nearest one is not close enough' : veto(p, best.print);
    if (best && !why) {
      this.#use(best);
      return { hit: best, how: 'near', close, why: null };
    }
    this.misses++;
    return { hit: null, how: null, close, why };
  }
  #use(e) {
    this.hits++;
    e.hits++;
    e.last = Date.now();
  }
  // Only answers that passed the grounding check, and nothing of what the visitor typed: words from this site's own vocabulary, labels, and our own answer.
  keep(u, answer, { checked = false } = {}) {
    const p = u.print || print(u);
    if (!checked || p.odd > 3 || !p.words.length) return false; // mostly unknown words: nothing to recognise it by
    this.entries.set(p.key, {
      key: p.key,
      print: p,
      version: VERSION,
      hits: 0,
      last: Date.now(),
      answer: {
        title: answer.title,
        text: answer.text,
        cites: answer.cites,
        next: answer.next,
        go: answer.go || null,
        facts: answer.facts || [],
        ...(answer.general
          ? { general: true, lesson: answer.lesson || null, used: answer.used || null, sources: answer.sources || [] }
          : {}),
      },
    });
    if (this.entries.size > this.size) {
      let out = null;
      for (const e of this.entries.values())
        if (e.key !== p.key && (!out || e.hits < out.hits || (e.hits === out.hits && e.last < out.last))) out = e;
      this.entries.delete(out.key);
    } // the least used goes first
    return true;
  }
  drop(version = VERSION) {
    let n = 0;
    for (const [k, e] of this.entries)
      if (e.version !== version) {
        this.entries.delete(k);
        n++;
      }
    return n;
  } // the facts changed, so what was said with the old ones goes
  toJSON() {
    return { entries: [...this.entries.values()], hits: this.hits, misses: this.misses };
  }
  load(s) {
    for (const e of s.entries || []) if (e.version === VERSION) this.entries.set(e.key, e);
    this.hits = s.hits || 0;
    this.misses = s.misses || 0;
  }
}
