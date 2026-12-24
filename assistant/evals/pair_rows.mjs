// node evals/pair_rows.mjs K    Pairs of training questions that share an answer or only look alike, seen through a small model that never learned from them.
import fs from 'node:fs';
import { understand, find, findConcept } from '../engine/find.js';
import { makeBrain } from '../engine/brain.js';
import { likeness, print } from '../engine/memory.js';
import { byId } from '../engine/facts.js';
import { need } from '../engine/models.js';
const K = process.argv[2],
  here = p => new URL(p, import.meta.url),
  brain = makeBrain(new Uint8Array(fs.readFileSync(here(`../train/fold${K}.bin`)))),
  key = q => q.toLowerCase().replace(/\s+/g, ' ').trim(),
  held = new Set(JSON.parse(fs.readFileSync(here(`../train/heldout-${K}.json`))).map(key));
let s = 7 + +K;
const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296,
  pick = L => L[Math.floor(rnd() * L.length)];
const by = {};
for (const r of JSON.parse(fs.readFileSync(here('../train/train.json')))) {
  const id = r.ids?.length === 1 && !r.deep ? r.ids[0] : r.cid?.length === 1 ? 'c.' + r.cid[0] : null;
  if (!id || !held.has(key(r.q)) || (byId[id] && byId[id].kind !== 'ask')) continue;
  const u = understand(r.q, brain),
    idea = findConcept(u);
  u.need = need(r.q).kind;
  (by[id] ||= []).push({ q: r.q, id, p: print(u, find(u, brain), idea) });
}
const ids = Object.keys(by),
  out = [],
  put = (a, b, y) => out.push({ y, c: +a.id.startsWith('c.'), a: a.q, b: b.q, x: likeness(a.p, b.p) });
for (let i = 0; i < 1500; i++) {
  const L = by[pick(ids)];
  if (L.length > 1) {
    const a = pick(L),
      b = pick(L);
    if (a !== b) put(a, b, 1);
  }
}
for (let i = 0; i < 5000; i++) {
  const x = pick(ids),
    a = pick(by[x]),
    close = ids.filter(
      y =>
        y !== x && (byId[x] ? byId[y] && (byId[y].about === byId[x].about || byId[y].ask === byId[x].ask) : !byId[y]),
    );
  if (close.length) put(a, pick(by[pick(close)]), 0);
}
// Look-alikes: the nearest questions, in words and in meaning, that have another answer. These are the ones that hurt.
const flat = Object.values(by).flat(),
  dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
for (let i = 0; i < 1400; i++) {
  const a = pick(flat),
    near = flat
      .filter(b => b.id !== a.id && b.id.startsWith('c.') === a.id.startsWith('c.'))
      .map(b => {
        const w = new Set(b.p.words),
          c = a.p.words.filter(x => w.has(x)).length;
        return [c / (new Set([...a.p.words, ...w]).size || 1) + dot(a.p.vec, b.p.vec), b];
      })
      .sort((x, y) => y[0] - x[0])
      .slice(0, 2);
  for (const [, b] of near) {
    put(a, b, 0);
    out.at(-1).hard = 1;
  }
}
fs.writeFileSync(here(`../train/pairs-${K}.json`), JSON.stringify(out));
console.log(K, out.length);
