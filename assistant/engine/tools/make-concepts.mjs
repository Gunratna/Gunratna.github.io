// Turns data/concepts.json (our notes on AI ideas) into concepts.js. General knowledge, kept apart from facts.js, which only knows the resume.
// Run it again after any change to the notes: node tools/make-concepts.mjs [concepts.json]
import fs from 'fs';
import path from 'path';
const here = import.meta.dirname,
  data = path.join(here, '../../data'),
  from = process.argv[2] || path.join(data, 'concepts.json'),
  out = path.join(here, '..', 'concepts.js');
const IDS = fs.readFileSync(path.join(data, 'concept-ids.txt'), 'utf8').split(/\s+/).filter(Boolean),
  raw = JSON.parse(fs.readFileSync(from, 'utf8')),
  got = new Map((Array.isArray(raw) ? raw : Object.values(raw)).map(c => [c.id, c]));
const LESSONS = ['tokens', 'embeddings', 'attention', 'rag', 'tuning', 'agents'],
  PROJECTS = ['agents', 'search', 'forms', 'email', 'ids', 'bills'],
  bad = [];
const list = x =>
    (Array.isArray(x) ? x : x ? [x] : [])
      .map(s => (typeof s === 'string' ? s : s?.text || s?.say || s?.q || ''))
      .map(s => s.trim())
      .filter(Boolean),
  title = id => id.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()),
  dot = s => (/[.?!)]$/.test(s) ? s : s + '.');
const CONCEPTS = IDS.map(id => {
  const c = got.get(id);
  if (!c) {
    bad.push(`no notes for ${id}`);
    return { id, name: title(id), aka: [], notes: [], used: null, how: null, lesson: null, never: [], near: [] };
  } // keeps its place, because the small model's outputs are in this order
  if (c.used && !PROJECTS.includes(c.used)) bad.push(`${id}: unknown project ${c.used}`);
  if (c.lesson && !LESSONS.includes(c.lesson)) bad.push(`${id}: unknown lesson ${c.lesson}`);
  if (c.used && !c.how) bad.push(`${id}: used without how`);
  const texts = [c.say, c.more, ...list(c.facts)]
    .map((s, i) => (s ? { id: `c.${id}.${i + 1}`, text: dot(String(s).trim()) } : null))
    .filter(Boolean); // .1 is the short answer, .2 the engineer's one, the rest single facts
  return {
    id,
    name: c.name || title(id),
    aka: list(c.aka),
    notes: texts,
    used: PROJECTS.includes(c.used) ? c.used : null,
    how: c.how || null,
    lesson: LESSONS.includes(c.lesson) ? c.lesson : null,
    never: list(c.test?.never),
    near: list(c.near).filter(n => IDS.includes(n) && n !== id),
  };
});
for (const id of got.keys()) if (!IDS.includes(id)) bad.push(`${id} is not in concept-ids.txt, left out`);
// Short ways of asking that stood under a written answer about the work and are really about the idea ("what is RAG"). They move over here.
const moved = path.join(data, 'relabel_asks.jsonl'),
  MOVED = fs.existsSync(moved)
    ? fs
        .readFileSync(moved, 'utf8')
        .split('\n')
        .filter(l => l.trim())
        .map(l => JSON.parse(l))
        .filter(r => r.cid?.length && r.cid.every(c => IDS.includes(c)))
        .map(r => [r.q, r.cid])
    : [];
let h = 0x811c9dc5;
for (const ch of JSON.stringify([CONCEPTS, MOVED])) {
  h ^= ch.codePointAt(0);
  h = Math.imul(h, 0x01000193) >>> 0;
}
fs.writeFileSync(
  out,
  `// Made by tools/make-concepts.mjs from data/concepts.json. Don't edit by hand. General knowledge about AI, not facts about Gunratna.
import { numbersIn } from './numbers.js';
export const VERSION = '${h.toString(16).padStart(8, '0')}';
export const CONCEPTS = [
${CONCEPTS.map(c => '  ' + JSON.stringify(c)).join(',\n')}
];
// Asked word for word like this, it is about the idea and not about the work.
export const MOVED = ${JSON.stringify(MOVED)};
export const conceptById = Object.fromEntries(CONCEPTS.map(c => [c.id, c]));
// Each note as a fact a model may rest a sentence on, in the same shape as the facts of the resume.
export const NOTES = CONCEPTS.flatMap(c => c.notes.map(n => ({ id: n.id, about: 'ai', concept: c.id, ask: 'what', of: c.name, text: n.text, cites: [], numbers: numbersIn(n.text) })));
export const noteById = Object.fromEntries(NOTES.map(n => [n.id, n]));
`,
);
console.log(
  CONCEPTS.length,
  'concepts,',
  CONCEPTS.filter(c => c.notes.length).length,
  'with notes,',
  MOVED.length,
  'asks moved over, version',
  h.toString(16),
);
if (bad.length) console.log(bad.slice(0, 30).join('\n'));
