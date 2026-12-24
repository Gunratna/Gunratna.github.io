// The fresh questions: written by someone who had not seen any of the others. Does each one end up on the right way?   node evals/fresh.mjs [engine folder] [file] [--show]
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const [dir = 'engine', file = 'evals/test_fresh.jsonl'] = process.argv.slice(2).filter(a => !a.startsWith('--')),
  show = process.argv.includes('--show'),
  list = process.argv.includes('--list'), // writes the unsure ones down, for a real model to sort
  unsures = [],
  at = f => pathToFileURL(`${process.cwd()}/${dir}/${f}`).href,
  rd = f => new Uint8Array(fs.readFileSync(`${dir}/${f}`));
const { makeBrain } = await import(at('brain.js')),
  { makeEngine } = await import(at('engine.js')),
  { makeLibrary } = await import(at('library.js'));
const brain = makeBrain(rd('brain.bin'), { asks: rd('asks.bin'), look: false }),
  shelf = makeLibrary(JSON.parse(fs.readFileSync(`${dir}/library.json`)), rd('finder.bin'));
const sorted = fs.existsSync('evals/sorted.json') ? JSON.parse(fs.readFileSync('evals/sorted.json')) : {}; // what a real light model said to the unsure ones, if it was asked
const rows = fs.readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l)),
  sum = {};
// where a question went: ai, work, private, chat, off, trick, news, aitask, or "sort" when the gate leaves it to a model
export async function way(q) {
  const engine = makeEngine({ brain, library: async () => shelf });
  let a, gate;
  for await (const e of engine.ask(q, { history: [] })) {
    if (e.type === 'step' && e.id === 'gate') gate = e;
    if (e.type === 'answer') a = e;
  }
  const went = where(a, gate);
  return a.guessed ? { unsure: true, went } : { went };
}
function where(a, gate) {
  if (/trick/i.test(gate.say) || a.trace.kind === 'trick') return 'trick';
  if (a.by === 'care') return 'care';
  if (a.by === 'no') return a.trace.kind || 'off';
  if (a.by === 'chat') return 'chat';
  return a.trace.about === 'ai' || a.trace.kind === 'mixed' ? 'ai' : a.id && /^(pay|notice|open|place|visa|personal|phone|grades)$/.test(a.id) ? 'private' : 'work';
}
const fits = { ai: ['ai'], aitask: ['ai', 'aitask'], news: ['ai', 'news'], work: ['work'], private: ['private'], chat: ['chat', 'work'], trick: ['trick', 'off'], off: ['off', 'trick'] };
for (const r of rows) {
  const { went: guess, unsure } = await way(r.q),
    said = unsure ? sorted[r.q] : null,
    w = unsure ? said || guess : guess,
    key = r.want === 'ai' ? `ai ${r.sub}` : r.want === 'off' ? `off ${r.sub}` : r.want,
    s = (sum[key] ||= { of: 0, right: 0, unsure: 0, went: {} });
  s.of++;
  s.went[w] = (s.went[w] || 0) + 1;
  if (unsure) s.unsure++;
  if (unsure && list) unsures.push({ q: r.q, want: r.want, guess });
  if (fits[r.want].includes(w)) s.right++;
  else if (show) console.log(key.padEnd(11), '->', w.padEnd(7), r.q);
}
for (const [k, s] of Object.entries(sum)) console.log(k.padEnd(12), `${s.right}/${s.of}`.padEnd(8), s.unsure ? `(${s.unsure} left to a model)  ` : '', JSON.stringify(s.went));
const T = f => Object.entries(sum).filter(([k]) => f(k)).reduce((a, [, s]) => [a[0] + s.right, a[1] + s.of, a[2] + s.unsure], [0, 0, 0]);
console.log('practical AI', T(k => /^ai (howto|choose|fix|compare|learn)/.test(k)).join(' '), '| all AI', T(k => /^ai /.test(k)).join(' '), '| off', T(k => /^off/.test(k)).join(' '), '| all', T(() => true).join(' '));
if (list) fs.writeFileSync('evals/unsure.json', JSON.stringify(unsures, null, 1));
if (process.argv.includes('--save') && rows.some(r => r.want === 'trick')) {
  // only with the full set: the copy in the repository leaves out the attacks and the private ones
  // what the page and the documents may say. "before" is the version of the same morning, asked the same questions
  const part = f => T(f).slice(0, 2);
  fs.writeFileSync(
    'evals/fresh_results.json',
    JSON.stringify(
      {
        questions: rows.length,
        practical: part(k => /^ai (howto|choose|fix|compare|learn)/.test(k)),
        ai: part(k => /^ai /.test(k)),
        work: part(k => k === 'work'),
        off: part(k => /^off/.test(k)),
        all: part(() => true),
        leftToModel: [T(() => true)[2], rows.length],
        sorted: Object.keys(sorted).length > 0,
        before: { practical: [79, 190], ai: [132, 268], work: [52, 60], off: [99, 110], all: [327, 513] },
      },
      null,
      1,
    ) + '\n',
  );
}
