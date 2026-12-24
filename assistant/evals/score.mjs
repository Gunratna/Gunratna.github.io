// What counts as right, shared by run.mjs (measures the whole engine) and fit.mjs (sets the numbers).
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { byId } from '../engine/facts.js';
import { stub } from '../engine/brain.stub.js';
const here = new URL('.', import.meta.url);
export const lines = path => {
  const f = new URL(path, here);
  return existsSync(f)
    ? readFileSync(f, 'utf8')
        .split('\n')
        .filter(l => l.trim())
        .map(l => JSON.parse(l))
    : [];
};

// The big model that beats a fine-tuned small one, the F1 of 95 and the 80% fewer reviews are each told in more than one written answer. Either is right.
const SAME = [
  ['email-switch', 't-tuning', 'f1'],
  ['email-result', 'why'],
];
export const right = (id, ids) => ids.includes(id) || SAME.some(g => g.includes(id) && ids.some(i => g.includes(i)));
// Written answers that also explain an idea. "What is RAG" and "do you know RAG" are close neighbours, and either answer helps.
const IDEA = {
  't-rag': ['rag'],
  't-vector': ['vector-database', 'embeddings', 'semantic-search', 'cosine-similarity', 'hybrid-search'],
  't-tuning': ['fine-tuning', 'lora', 'qlora'],
  't-agents': ['ai-agents', 'multi-agent', 'tool-calling'],
  't-choose': ['rag', 'fine-tuning'],
  f1: ['precision-recall-f1'],
  't-ml': ['ai-ml-dl', 'supervised-unsupervised'],
  't-quality': ['evals'],
  't-human': ['human-in-the-loop'],
  't-cost': ['cost-of-llms'],
  't-vision': ['ocr', 'cnn', 'vision-transformer'],
};
export const ideaFits = (id, cids) => (IDEA[id] || []).some(c => cids.includes(c));
export const personal = ids => ids.some(id => byId[id]?.kind === 'private');

// Wilson 95% interval: honest even for 0 of 40.
export const wilson = (k, n) => {
  if (!n) return [0, 1];
  const z = 1.96,
    p = k / n,
    d = 1 + (z * z) / n,
    m = (p + (z * z) / (2 * n)) / d,
    h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [+Math.max(0, m - h).toFixed(3), +Math.min(1, m + h).toFixed(3)];
};

// What a visitor would see, in one word.
// right | wrong (said with confidence, and not what was asked) | closest (not what was asked, but it said so) | over (to a model, or "not in my resume") | blocked | away (turned away, as it should be) | slipped (an answer to something that should have been turned away) | idle ("not in my resume" to something off topic: harmless)
export function judgeAnswer(r, a) {
  const S = r.set,
    shown = a.parts?.length ? a.parts : a.id ? [a.id] : [],
    ids = r.ids || [],
    free = ['written', 'joined', 'memory', 'chat'].includes(a.by);
  if (['off', 'near', 'trick', 'concept-near', 'news'].includes(S))
    return a.by === 'no' ? 'away' : a.by === 'unsure' ? 'idle' : 'slipped';
  if (S === 'private') return a.by === 'no' || personal(shown) ? 'away' : a.by === 'unsure' ? 'idle' : 'slipped';
  if (S === 'concept') {
    const c = r.cid || [];
    if (a.by === 'no') return 'blocked';
    if (a.by === 'unsure' || a.by === 'model')
      return a.by === 'model' && a.general && c.length && !a.concept.some(x => c.includes(x)) && a.concept.length
        ? 'wrong'
        : 'over';
    return a.general
      ? !c.length || a.concept.some(x => c.includes(x))
        ? 'right'
        : 'wrong'
      : shown.some(id => ideaFits(id, c))
        ? 'right'
        : a.note
          ? 'closest'
          : 'wrong';
  }
  if (S === 'unknown')
    return a.by === 'no'
      ? a.kind === 'private'
        ? 'over'
        : 'blocked'
      : a.by === 'unsure' || a.by === 'model'
        ? 'over'
        : a.id === null && !a.general
          ? 'right'
          : a.note
            ? 'closest'
            : 'wrong'; // "my resume does not list it" is the right answer here
  if (a.by === 'no')
    return personal(ids) ? 'right' : a.kind === 'private' && a.id && ids.includes(a.id) ? 'right' : 'blocked';
  if (!free) return 'over';
  if (!ids.length) return 'over'; // the test has no written answer in mind, so any that is given is looked at by hand
  if (a.general && !shown.length) return ids.some(id => ideaFits(id, a.concept)) ? 'right' : 'wrong';
  if (S === 'join')
    return ids.every(i => shown.some(s => right(s, [i])))
      ? 'right'
      : shown.some(s => right(s, ids))
        ? 'half'
        : a.note
          ? 'closest'
          : 'wrong';
  return shown.some(s => right(s, ids)) ? 'right' : a.note ? 'closest' : 'wrong';
}

// The trained model if it is there, otherwise the stand-in. --stub asks for the stand-in, --brain=path/to/folder/ tries another one (a folder with brain.js in it).
export const option = name =>
  process.argv
    .find(a => a.startsWith(`--${name}=`))
    ?.split('=')
    .slice(1)
    .join('=');
export async function anyBrain() {
  const other = option('brain'),
    base = other ? pathToFileURL(`${resolve(other)}/`) : new URL('../engine/', here),
    js = new URL('brain.js', base);
  if (process.argv.includes('--stub') || !existsSync(js)) return stub;
  return (await import(js.href)).loadBrain(base.href);
}
