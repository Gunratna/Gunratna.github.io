// The library's search, asked the 100 questions with known right passages. Prints first place and first three, for dev and test.
import fs from 'node:fs';
import { loadLibrary } from '../engine/library.js';
const L = await loadLibrary(new URL('../engine/', import.meta.url)),
  Q = JSON.parse(fs.readFileSync(new URL('./rag_questions.json', import.meta.url))),
  out = {};
const t0 = performance.now();
for (const x of Q) {
  const r = L.search(x.q, 3).map(h => h.id),
    o = (out[x.set] ||= { first: 0, top3: 0, of: 0 });
  o.of++;
  if (x.want.includes(r[0])) o.first++;
  if (r.some(i => x.want.includes(i))) o.top3++;
  else if (process.argv[2]) console.log(x.set, x.q);
}
out.msEach = +((performance.now() - t0) / Q.length).toFixed(2);
console.log(JSON.stringify(out));
