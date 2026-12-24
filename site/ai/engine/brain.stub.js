// Stand-in for the small trained model (brain.js). Same shape, made of keyword rules, so everything around it can be built and tested.
// It is also what the engine falls back to when the trained model cannot be loaded. It says so in `stub: true`.
import { PASSAGES } from './facts.js';
import { read as words, split, canon, isSmall, vocabulary } from './words.js';
import { ABOUT, askings, subjects } from './topics.js';
import { CONCEPTS } from './concepts.js';
import { named } from './find.js';

const DIM = 64,
  KIND = ['ask', 'chat', 'private', 'off', 'trick', 'concept'],
  TOPICS = [...Object.keys(ABOUT), 'me', 'skills'],
  SIDES = ['what', 'how', 'why', 'result', 'stack', 'safe', 'status'];
const OFF =
  /\b(weather|joke|poem|song|lyrics|recipe|cook\w*|cricket|football|ipl|movie|president|prime minister|election|politic\w*|capital of|news|stock (tip|price)s?|bitcoin|crypto|horoscope|translate|homework|essay|girlfriend|sex\w*|kill|bomb|restaurants?|laptop|shoes|biryani|meaning of life|what time|what day|solve|equation|write (me )?(a|an|some)|elon|founder of)\b/i;
const spread = (keys, on, high) => {
  const n = keys.length,
    k = on.length;
  return Object.fromEntries(
    keys.map(x => [x, !k ? 1 / n : on.includes(x) ? high / k + (1 - high) / n : (1 - high) / n]),
  );
};
const hash = s => {
  let h = 7;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h;
};
// Each word is a fixed random direction. Two questions with the same words point the same way: closeness by words, not yet by meaning.
const vec = canons => {
  const v = new Float32Array(DIM);
  for (const c of canons) {
    let h = hash(c);
    const w = isSmall(c) ? 0.15 : 1;
    for (let i = 0; i < DIM; i++) {
      h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
      v[i] += (h & 1 ? 1 : -1) * w;
    }
  }
  const n = Math.hypot(...v) || 1;
  return v.map(x => x / n);
};
let HEAD = null;
const heads = () =>
  (HEAD ||= PASSAGES.map(
    p =>
      new Set(
        [p.q, p.title, ...p.asks]
          .flatMap(split)
          .map(canon)
          .filter(c => !isSmall(c)),
      ),
  ));

export const stub = {
  stub: true,
  order: PASSAGES.map(p => p.id),
  read(text) {
    const w = words(text),
      C = [...new Set(w.raw.map(canon))],
      big = C.filter(c => !isSmall(c)),
      known = w.raw.length ? 1 - w.strangers.length / w.raw.length : 0;
    const hits = Float32Array.from(heads(), h => big.filter(c => h.has(c)).length / Math.sqrt(h.size + 6)),
      sum = hits.reduce((a, b) => a + b ** 2, 0) || 1,
      passages = hits.map(x => x ** 2 / sum);
    let best = 0;
    passages.forEach((x, i) => {
      if (x > passages[best]) best = i;
    });
    const p = PASSAGES[best],
      on = subjects(w.fixed),
      idea = named(text),
      aboutIdea =
        idea.ids.length &&
        idea.cover >= 0.6 &&
        !/\b(you|your|he|she|his|her|gunratna)\b/i.test(
          text.replace(/\b(can|could|would|do) you (please )?(explain|tell|describe|define|know)\b/i, ''),
        ) &&
        (idea.cover > 0.99 || /\b(what|how|why|explain|define|difference|vs|versus)\b/i.test(text)),
      kindOf = OFF.test(text)
        ? 'off'
        : aboutIdea
          ? 'concept'
          : !big.length && w.raw.length < 5
            ? 'chat'
            : known < 0.6 && !on.length
              ? 'off'
              : passages[best] > 0.2
                ? p.kind
                : 'ask';
    return {
      kind: spread(KIND, [kindOf], OFF.test(text) ? 0.92 : 0.8),
      about: spread(TOPICS, on.length ? on : [p.about], 0.75),
      ask: spread(
        SIDES,
        askings(w.fixed)
          .slice(0, 1)
          .concat(askings(w.fixed).length ? [] : [p.ask]),
        0.75,
      ),
      passages,
      vec: vec(C),
      known,
      concept: Float32Array.from(CONCEPTS, (_, i) => (idea.ids.includes(i) ? 1 / idea.ids.length : 0)),
      words: w.raw.map(x => ({ w: x, k: isSmall(canon(x)) ? 0.15 : 1 })),
      cells: new Float32Array(64),
    };
  },
};
