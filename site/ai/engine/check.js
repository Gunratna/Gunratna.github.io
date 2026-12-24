// Is every fact real? A check that costs nothing and trusts nobody: the model has to say which facts each sentence rests on,
// and plain code holds the sentence against them. It cannot prove a sentence true. It does catch what models most often make up:
// numbers, dates, tools, companies, promises. A sentence that fails is dropped, and if none is left the written answer is used instead.
import { factById, MISSING } from './facts.js';
import { noteById } from './concepts.js';
import { numbersIn, vagueIn } from './numbers.js';
import { split, canon, isSmall } from './words.js';

const ALWAYS = new Set('i ai gunratna borkar cams pdf llm llms ok'.split(' '));
const KNOWN = new Set(
  'gpu gpus cpu api token tokens transformer english google python internet lego english monday sunday paris'.split(
    ' ',
  ),
); // true on every page, or no claim at all
const COMMON = new Set(
  'react swift flask chroma node nodejs excel judge drift monitor monitoring tracing observability reinforcement diffusion injection jailbreak chatbot chatbots frontend robotics scala rust golang airflow'.split(
    ' ',
  ),
); // these are also ordinary words, so only a capital letter counts
const TOOLS = Object.keys(MISSING).filter(w => !COMMON.has(w));
const NEVER = [
  // claims nobody may make here, unless a cited fact says the same words
  [
    /\b(award\w*|patent\w*|certif\w*|published|publication|keynote|best in|world.?class|state.of.the.art|number one|first ever)\b/i,
    'praise or a title no fact gives',
  ],
  [
    /\b(manage[ds]?|led|lead|head(ed)?) (a|the|my) (\w+ )?(team|department|group)\b/i,
    'leading a team, which the resume does not list',
  ],
  [/\b(salary|ctc|lpa|notice period|relocat\w+|visa)\b/i, 'something personal that belongs in an email'],
  [
    /\b(guarantee[ds]?|promise|i will (join|accept|start|send|call)|i agree|we agree|i accept|happy to (join|accept))\b/i,
    'a promise',
  ],
  [/\b(i (think|feel|believe|love|hate|prefer|hope|want))\b/i, 'an opinion put in my mouth'],
];

export const shelf = new Map(); // passages from the library that were handed to a model, by id
const lookup = id => factById[id] || noteById[id] || shelf.get(id);
export const OPEN = 'general'; // stands for "common knowledge" when we have no note on an idea. Such an answer is marked as unchecked
// General knowledge about AI speaks for nobody, so a sentence about "my" work has no place in it.
const MINE = /\b(I|I'm|my|mine|me|we|our|Gunratna|CAMS)\b/;
const same = t =>
  ` ${String(t)
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim()} `;

// One sentence against the facts it names. given: ids that were in the prompt. never: things that must not be said about this idea.
export function checkSentence({ say, facts }, given, { ai = false, never = [] } = {}) {
  const cited = facts
      .filter(id => given.has(id))
      .map(lookup)
      .filter(Boolean),
    no = why => ({ say, facts, ok: false, why });
  if (ai) {
    const m = say.replace(/["“][^"”]*["”]/g, '').match(MINE);
    if (m) return no('it talks about somebody’s work, and this is general knowledge');
    const t = same(say),
      n = never.find(x => t.includes(same(x)));
    if (n) return no('it says something our notes mark as wrong');
  }
  if (ai && given.has(OPEN))
    return /[<>{}]|https?:|```/.test(say) || say.length > 420
      ? no('it is not a plain sentence')
      : { say, facts: [OPEN], ok: true, why: null };
  if (!facts.length || !cited.length) return no('it names no fact it was given');
  if (/[<>{}]|https?:|```/.test(say) || say.length > 420) return no('it is not a plain sentence');
  const base = (ai ? [...given].map(lookup).filter(Boolean) : cited).map(f => `${f.of} ${f.text}`).join(' '),
    low = base.toLowerCase(),
    topics = new Set(cited.map(f => f.about)).size;
  const have = new Set([...cited.flatMap(f => f.numbers), ...numbersIn(base)]);
  if (ai)
    ['1', '2', '3', '10'].forEach(n => {
      if (/\b(one|two|three|ten)\b/i.test(say) && !/\d/.test(say)) have.add(n);
    }); // "two words", "three friends" in an everyday comparison
  for (const n of numbersIn(say))
    if (!have.has(n) && !(topics > 1 && n === String(topics))) return no(`the number ${n} is in none of its facts`); // "both projects" may be counted
  const top = Math.max(0, ...[...have].map(n => parseFloat(n)));
  for (const v of vagueIn(say))
    if (top < ({ dozens: 24, hundreds: 100, thousands: 1000, millions: 1e6 }[v] || Infinity) && !low.includes(v))
      return no(`"${v}" is more than its facts say`);
  const words = say.match(/[A-Za-z][\w+#.-]*\w|[A-Z]/g) || [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/'s$/, ''),
      l = w.toLowerCase();
    if (ALWAYS.has(l) || low.includes(l) || (ai && KNOWN.has(l))) continue;
    const inner = /[A-Z0-9]/.test(w.slice(1)),
      starts = i === 0 || /[.?:]\s*$/.test(say.slice(0, say.indexOf(words[i])));
    if ((/^[A-Z]/.test(w) && (!starts || inner)) || (inner && /[A-Z]/.test(w)))
      return no(`${w} is in none of its facts`);
  }
  for (const w of split(say))
    if (TOOLS.includes(w) && !low.includes(w) && !split(low).includes(w))
      return no(`${MISSING[w].name} is in none of its facts`);
  for (const [r, why] of NEVER) {
    const m = say.match(r);
    if (m && !low.includes(m[0].toLowerCase())) return no(why);
  }
  if (
    /\bI (did not|didn't|have not|haven't|never|have never|do not|don't)\b/.test(say) &&
    !/\b(no|not|never|nothing|without|only)\b/.test(low)
  )
    return no('it denies something no fact talks about');
  const C = split(say)
      .map(canon)
      .filter(c => !isSmall(c)),
    B = new Set(split(base).map(canon)),
    hit = C.filter(c => B.has(c)).length;
  if (C.length > 5 && hit / C.length < (ai ? 0.1 : 0.2)) return no('it has almost nothing in common with its facts');
  return { say, facts: cited.map(f => f.id), ok: true, why: null };
}
// The whole answer. -> { ok, text, facts, dropped: [{ say, why }], checked: how many facts were looked up, rows for the page }
export function check(parsed, givenFacts, opts = {}) {
  const given = new Set(givenFacts.map(f => f.id)),
    L = parsed.answer.slice(0, 5).map(s => checkSentence(s, given, opts)),
    good = L.filter(s => s.ok),
    dropped = L.filter(s => !s.ok).map(({ say, why }) => ({ say, why }));
  const ok = good.length > 0 && !parsed.unsure && good.length >= dropped.length; // more thrown out than kept: don't trust the rest either
  return {
    ok,
    unsure: parsed.unsure || !L.length,
    text: ok ? good.map(s => s.say.replace(/\s*[—–]\s*/g, ', ')).join(' ') : '',
    facts: [...new Set(good.flatMap(s => s.facts))],
    dropped,
    sentences: L.length,
  };
}
