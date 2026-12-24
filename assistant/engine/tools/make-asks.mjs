// Reads the ways to ask each written answer once, so that nobody has to wait for it. Run it after every training: node tools/make-asks.mjs
import fs from 'node:fs';
import { makeBrain } from '../brain.js';
import { PASSAGES } from '../facts.js';
const here = n => new URL(`../${n}`, import.meta.url),
  brain = makeBrain(new Uint8Array(fs.readFileSync(here('brain.bin')))),
  all = PASSAGES.map(p => [p.q, ...p.asks].slice(0, 255).map(a => brain.read(a, false).vec)),
  D = all[0][0].length;
fs.writeFileSync(
  here('asks.bin'),
  Buffer.concat([
    Buffer.from([all.length & 255, all.length >> 8, D, 0]),
    Buffer.from(all.map(L => L.length)),
    Buffer.from(Int8Array.from(all.flat().flatMap(v => [...v].map(x => Math.round(x * 127)))).buffer),
  ]),
);
console.log(all.flat().length, 'ways to ask');
