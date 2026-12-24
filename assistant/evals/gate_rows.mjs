// node evals/gate_rows.mjs K     The signals the gate can see, for every training line of fold K, read by a small model that never learned from that fold.
import fs from 'node:fs';
import { understand, find, findConcept } from '../engine/find.js';
import { clean, spot } from '../engine/rules.js';
import { gateSignals } from '../engine/gate.js';
import { makeBrain } from '../engine/brain.js';
import { loadLibrary } from '../engine/library.js';
const K = process.argv[2],
  here = p => new URL(p, import.meta.url),
  test = K === 'test',
  brain = makeBrain(new Uint8Array(fs.readFileSync(here(test ? '../engine/brain.bin' : `../train/fold${K}.bin`)))),
  shelf = await loadLibrary(here('../engine/').href);
const key = q => String(q).toLowerCase().replace(/\s+/g, ' ').trim(),
  held = new Set(test ? [] : JSON.parse(fs.readFileSync(here(`../train/heldout-${K}.json`))).map(key)),
  seen = new Set(),
  out = [];
for (const r of JSON.parse(fs.readFileSync(here('../train/train.json')))) {
  if (!held.has(key(r.q)) || seen.has(key(r.q))) continue;
  seen.add(key(r.q));
  const t = clean(r.q);
  if (spot(t.text, t)) {
    out.push({ q: r.q, kind: r.kind, rule: 1 });
    continue;
  }
  const u = understand(t.text, brain),
    found = find(u, brain),
    idea = findConcept(u);
  out.push({ q: r.q, kind: r.kind, x: gateSignals(u, found, idea, shelf) });
}
fs.writeFileSync(here(`../train/gate-${K}.json`), JSON.stringify(out));
console.log(K, out.length);
