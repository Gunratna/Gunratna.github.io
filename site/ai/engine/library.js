// The library: 1,156 short passages from openly licensed guides and from our own notes on Wikipedia pages, each with the page it came from.
// Two searches side by side. By words: BM25, which knows that a rare word says more than a common one. By meaning: every word is 64 numbers,
// trained by us so that a question lands near the passage that answers it. A passage that both like comes first (reciprocal rank fusion).
// Before it is searched, every passage is given the headings it stood under, so "Regression" from the page on decision trees still says decision trees.
// Made by rag/build.py. Loaded only when somebody asks about an idea in AI.
import { numbersIn } from './numbers.js';
const STOP = new Set(
  'a an the is are was were be been do does did how what why which who when where i me my you your it its this that these those of in on at to for from with by and or as if can could should would will not no into than then there their they them he she his her we our us so such have has had having about also more most any some each other only one two may might much many very just like get make made way does thing things work works use used using'.split(
    ' ',
  ),
);
const ENDS = [
  ['ization', 'ize'],
  ['ations', 'ate'],
  ['ation', 'ate'],
  ['ings', ''],
  ['ing', ''],
  ['ies', 'y'],
  ['ied', 'y'],
  ['ers', 'er'],
  ['ed', ''],
  ['es', 'e'],
  ['s', ''],
];
const stem = w => {
  for (const [a, b] of ENDS)
    if (w.endsWith(a) && w.length - a.length >= 3 && !w.endsWith('ss')) {
      w = w.slice(0, -a.length) + b;
      break;
    }
  return w.length > 4 && w.endsWith('e') ? w.slice(0, -1) : w;
};
export const terms = t =>
  (
    t
      .toLowerCase()
      .replaceAll("'s", '')
      .match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || []
  )
    .flatMap(w => (w.includes('-') ? [w, ...w.split('-')] : [w]))
    .filter(w => !STOP.has(w) && w.length > 1)
    .map(stem);
// Short names that the guides write out.
const LONG = {
  svm: 'support vector machines',
  svms: 'support vector machines',
  pca: 'principal component analysis',
  knn: 'nearest neighbors',
  gmm: 'gaussian mixture',
  sgd: 'stochastic gradient descent',
  nmf: 'non-negative matrix factorization',
  lda: 'linear discriminant analysis',
  tsne: 't-sne',
};
const full = q =>
  q.replace(/[a-z]+/gi, w =>
    LONG[w.toLowerCase()] && !/^(svms?)$/i.test(w) ? `${w} ${LONG[w.toLowerCase()]}` : LONG[w.toLowerCase()] || w,
  );
const K1 = 1.2,
  B = 0.6,
  FUSE = 20;

export function makeLibrary(J, bin) {
  const n = J.items.length,
    D = J.d,
    words = J.words.split(' '),
    at = new Map(words.map((w, i) => [w, i])),
    row = new Float32Array(bin.slice(0, words.length * 4)),
    cell = new Int8Array(bin, words.length * 4);
  const add = (into, w, k = 1) => {
    const i = at.get(w);
    if (i === undefined) return;
    const s = (row[i] / 127) * k;
    for (let d = 0; d < D; d++) into[d] += cell[i * D + d] * s;
  };
  const unit = v => {
    let s = 0;
    for (const x of v) s += x * x;
    s = Math.sqrt(s) || 1;
    return v.map(x => x / s);
  };
  const post = new Map(),
    len = new Float32Array(n),
    vec = [];
  let sum = 0;
  J.items.forEach(([, , path, text], i) => {
    const c = new Map(),
      v = new Float32Array(D);
    for (const w of terms(`${path.join(' > ')}. ${text}`)) {
      c.set(w, (c.get(w) || 0) + 1);
      len[i]++;
      add(v, w);
    }
    sum += len[i];
    for (const [w, k] of c) {
      if (!post.has(w)) post.set(w, []);
      post.get(w).push(i, k);
    }
    vec.push(unit(v));
  });
  const heads = J.items.map(([, p, path]) => new Set(terms(`${J.pages[p][1]} ${path.join(' ')}`))),
    named = J.items.map(([, p, path]) => [...new Set(terms(path.at(-1) || J.pages[p][1]))]),
    mean = sum / n,
    idf = w => {
      const df = (post.get(w)?.length || 0) / 2;
      return Math.log(1 + (n - df + 0.5) / (df + 0.5));
    };
  const give = i => {
    const [id, p, path, text, ours] = J.items[i],
      [url, page, source, licence] = J.pages[p];
    return { id, title: path.at(-1) || page, path, text, ours: !!ours, page: { url, name: page, source, licence } };
  };
  // Where a chapter begins: "What is DBSCAN?" is answered by its first passage, not by the one on memory use.
  const opening = id => {
    const i = J.items.findIndex(x => x[0] === id),
      [, p, path] = J.items[i],
      ours = J.items[i][4],
      same = x => x[1] === p && (ours ? x[2][0] === path[0] : x[2].join() === path.join());
    return give(J.items.findIndex(same));
  };
  return {
    opening,
    size: n,
    pages: J.pages.length,
    sources: [...new Set(J.pages.map(p => p[2]))],
    search(question, k = 3) {
      const W = [...new Set(terms(full(question)))],
        a = new Float32Array(n),
        q = new Float32Array(D);
      for (const w of W) {
        add(q, w);
        const p = post.get(w),
          f = idf(w);
        if (p)
          for (let j = 0; j < p.length; j += 2) {
            const i = p[j],
              c = p[j + 1];
            a[i] += (f * c * (K1 + 1)) / (c + K1 * (1 - B + (B * len[i]) / mean));
          }
      }
      const u = unit(q),
        b = vec.map(v => {
          let s = 0;
          for (let d = 0; d < D; d++) s += v[d] * u[d];
          return s;
        }),
        rank = x => {
          const o = [...x.keys()].sort((i, j) => x[j] - x[i] || i - j),
            r = new Uint16Array(n);
          o.forEach((i, p) => {
            r[i] = p;
          });
          return r;
        },
        ra = rank(a),
        rb = rank(b);
      // A chapter called just what was asked, "speculative decoding", goes ahead of others that only speak of it.
      const all = W.reduce((s, w) => s + idf(w), 0) || 1,
        mark = i =>
          1 / (FUSE + ra[i]) +
          1 / (FUSE + rb[i]) +
          (W.length && named[i].length <= W.length + 1 && W.every(w => named[i].includes(w)) ? 0.03 : 0),
        M = Float32Array.from(a, (_, i) => mark(i)),
        hits = [...a.keys()].sort((i, j) => M[j] - M[i] || i - j).slice(0, k);
      return hits.map(i => ({
        ...give(i),
        meaning: b[i],
        cover:
          W.reduce((s, w) => {
            const p = post.get(w);
            if (!p) return s;
            for (let j = 0; j < p.length; j += 2) if (p[j] === i) return s + idf(w);
            return s;
          }, 0) / all,
        byWords: ra[i] + 1,
        byMeaning: rb[i] + 1,
        headed: W.reduce((s, w) => s + (heads[i].has(w) ? idf(w) : 0), 0) / all,
        strange: W.filter(w => !post.has(w)).length / (W.length || 1),
      }));
    },
  };
}
// As a fact the prompt can carry and the check can look up.
export const asFact = x => ({
  id: x.id,
  about: 'ai',
  ask: 'what',
  of: `${x.page.name}, ${x.title}`,
  text: x.text,
  cites: [],
  numbers: numbersIn(x.text),
});
let kept = null;
export const loadLibrary = base =>
  (kept ||= (async () => {
    const get = async (name, how) => {
      const u = new URL(name, base);
      if (u.protocol === 'file:') {
        const b = await (await import('node:fs/promises')).readFile(u);
        return how === 'json' ? JSON.parse(b) : b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
      }
      const r = await fetch(u);
      if (!r.ok) throw new Error(`${name}: ${r.status}`);
      return r[how]();
    };
    const [J, bin] = await Promise.all([get('library.json', 'json'), get('finder.bin', 'arrayBuffer')]);
    return makeLibrary(J, bin);
  })().catch(e => {
    kept = null;
    throw e;
  }));
