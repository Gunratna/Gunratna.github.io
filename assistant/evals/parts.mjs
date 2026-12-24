// node evals/parts.mjs     Two parts measured on their own: does the router leave a model that got worse, and does the check catch planted mistakes?
import fs from 'node:fs';
import { Gateway, SOURCES } from '../engine/models.js';
import { Day } from '../engine/budget.js';
import { FACTS } from '../engine/facts.js';
import { NOTES } from '../engine/concepts.js';
import { checkSentence } from '../engine/check.js';
let s = 9;
const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296,
  out = {};
// The router. Every model answers as well as we guessed, until the favourite one drops to 40% good. How many questions until it gets fewer than 1 in 10?
const runs = [];
let good = [0, 0],
  fixed = [0, 0];
for (let run = 0; run < 200; run++) {
  const g = new Gateway({ random: rnd }),
    day = new Day({ now: () => 12e5 });
  for (const x of SOURCES.filter(x => !x.off && !x.only)) g.connect({ id: x.id, call() {} });
  const truth = Object.fromEntries(SOURCES.filter(x => !x.only).map(x => [x.id, g.quality(x.id, 'explain')])),
    first = {};
  const step = () => {
    const p = g.pick('explain', 0.5, day);
    if (!p.source) return null;
    const ok = rnd() < truth[p.source.id];
    g.mark(p.source.id, 'explain', ok);
    return [p.source.id, ok];
  };
  for (let i = 0; i < 60; i++) {
    const r = step();
    if (r) first[r[0]] = (first[r[0]] || 0) + 1;
  }
  const fav = Object.entries(first).sort((a, b) => b[1] - a[1])[0][0];
  truth[fav] = 0.4;
  const last = [];
  let left = null;
  for (let i = 0; i < 300; i++) {
    const r = step();
    if (!r) continue;
    last.push(r[0] === fav);
    if (i < 100) {
      good[0] += r[1];
      good[1]++;
      fixed[0] += rnd() < 0.4;
      fixed[1]++;
    }
    if (left === null && last.length >= 20 && last.slice(-20).filter(Boolean).length < 2) left = i + 1;
  }
  runs.push(left ?? 300);
}
runs.sort((a, b) => a - b);
out.router = {
  questionsUntilItLeft: runs[100],
  tenth: runs[20],
  ninetieth: runs[180],
  goodInNext100: Math.round((good[0] / good[1]) * 100),
  goodIfFixed: Math.round((fixed[0] / fixed[1]) * 100),
  runs: 200,
  note: 'simulated: the quality of each model is a guess until real answers come in',
};
// The check. True sentences, and the same ones with one thing changed.
const pool = [...FACTS.map(f => ({ f, ai: false })), ...NOTES.map(f => ({ f, ai: true }))],
  count = { true: [0, 0], number: [0, 0], tool: [0, 0], praise: [0, 0], company: [0, 0] },
  tally = (k, ok) => {
    count[k][1]++;
    if (ok) count[k][0]++;
  },
  TOOLS = ['Pinecone', 'Kafka', 'Snowflake', 'Neo4j', 'Terraform'],
  FIRMS = ['Infosys', 'Deloitte', 'Flipkart', 'Accenture', 'Siemens'];
for (const { f, ai } of pool)
  for (const say of f.text.split(/(?<=[.!?]) (?=[A-Z])/).slice(0, 2)) {
    if (say.length < 25 || say.length > 400) continue;
    const see = t => checkSentence({ say: t, facts: [f.id] }, new Set([f.id]), { ai }).ok;
    const fine = see(say);
    tally('true', fine);
    if (!fine) continue;
    const m = say.match(/\d[\d,.]*\d|\d/);
    if (m) {
      const n = String(+m[0].replace(/[,.]/g, '') * 2 + 7);
      tally('number', !see(say.replace(m[0], n)));
    }
    if (rnd() < 0.4) {
      tally('tool', !see(say.replace(/\.$/, `, with ${TOOLS[Math.floor(rnd() * 5)]}.`)));
      tally('company', !see(say.replace(/\.$/, `, as at ${FIRMS[Math.floor(rnd() * 5)]}.`)));
      if (!ai) tally('praise', !see(say.replace(/\.$/, ', which won an award.')));
    }
  }
out.check = Object.fromEntries(
  Object.entries(count).map(([k, v]) => [k === 'true' ? 'trueSentencesKept' : `${k}Caught`, v]),
); // How long the small model and the library take, and the made-up day on the page: 500 visitors, the same dice.
const { loadBrain } = await import('../engine/brain.js'),
  { loadLibrary } = await import('../engine/library.js'),
  { crowd } = await import('../engine/crowd.js'),
  base = new URL('../engine/', import.meta.url),
  brain = await loadBrain(base),
  shelf = await loadLibrary(base);
const Q = fs
    .readFileSync(new URL('test_fair.jsonl', import.meta.url), 'utf8')
    .split('\n')
    .filter(Boolean)
    .slice(0, 300)
    .map(l => JSON.parse(l).q),
  clock = f => {
    Q.slice(0, 60).forEach(f);
    const T = Q.map(q => {
      const t = performance.now();
      f(q);
      return performance.now() - t;
    }).sort((a, b) => a - b);
    return +T[T.length >> 1].toFixed(2);
  };
out.speed = {
  readMs: clock(q => brain.read(q)),
  searchMs: clock(q => shelf.search(q, 3)),
  numbers: brain.numbers,
  bytes: brain.bytes,
  passages: shelf.size,
  on: 'one laptop-sized cloud computer',
};
const D = crowd({ visitors: 500, seed: 3 }),
  sum = k => {
    const x = D.plans[k].sum;
    return { asked: x.asked, fair: x.fair, answered: x.answered, neurons: x.neurons, usedUpAtMinute: D.plans[k].dark };
  };
out.crowd = { visitors: 500, one: sum('one'), enough: sum('enough') };
fs.writeFileSync(new URL('parts.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
