// Follow-ups. "And how accurate is that one?" means nothing alone, so the last subject is carried over, in plain sight:
// the rewritten question and what was carried both go into the trace.
import { NAME, PROJECTS, ASKING, subjects, askings } from './topics.js';
import { read, STOP } from './words.js';
import { byId } from './facts.js';
import { conceptById } from './concepts.js';
import { named } from './find.js';

const POINTS =
  /\b(it|its|it's|this|that|they|them|their|these|those|there|(this|that|the (same|first|second|last|other)) (one|project|tool|system|thing))\b/i;
const BARE =
  /^(and |but |so |ok |okay |then )*(why|how|how so|how come|when|really|explain|more|go on|tell me more|more details?|details?|what else|in simple words|simpler|simplify( it| that)?|example|for example|say more|elaborate|continue|yes|yes please|sure)( (is that|so|please|then|exactly|not|though))*[?.! ]*$/i;
const NEXT = /^(and|but|what about|how about|and what about|same for|also)\b/i; // "and the bill one?" keeps the asking and changes the subject
const VERB = {
  what: 'what is',
  how: 'how does',
  why: 'why was it done that way in',
  result: 'what are the results of',
  stack: 'what is the stack of',
  safe: 'how do you avoid mistakes in',
  status: 'what is the status of',
};
const own = w => (w.replace(/s$/, '') === w ? w + "'s" : w + "'");
const nameOf = last =>
  last.concept?.length
    ? last.concept
        .map(id => conceptById[id]?.name)
        .filter(Boolean)
        .join(' and ')
    : PROJECTS.includes(last.about)
      ? NAME[last.about]
      : byId[last.id]?.title?.toLowerCase().replace(/^(my|the) /, 'the ') || null;

// history: [{ about, ask, id, concept }], newest last. Only labels, so no words of the visitor have to be kept.
export function resolve(question, history = []) {
  const plain = { text: question, carried: null },
    last = [...history].reverse().find(h => h && h.about);
  if (!last) return plain;
  const { fixed, raw } = read(question),
    low = ` ${fixed} `,
    on = subjects(fixed),
    ask = askings(fixed),
    about = nameOf(last);
  if (on.length) {
    // a new subject. If nothing is asked of it, it is asked the same thing as before.
    if ((NEXT.test(fixed) || /\bone\b/.test(low)) && !ask.length && last.ask && on.length === 1)
      return {
        text: `${VERB[last.ask]} ${NAME[on[0]]}`,
        carried: { ask: last.ask, say: `still asking ${ASKING[last.ask]}` },
      };
    return plain;
  }
  if (!about) return plain;
  const idea = named(question);
  if (
    idea.ids.length &&
    idea.cover >= 0.5 &&
    !/\b(this|that|the (same|first|second|last|other)) (one|project|tool|system|thing)\b/.test(fixed) &&
    !/^(and |but |so )?(what|how) about\b/.test(fixed)
  )
    return plain; // it names an idea of its own: "why overfitting"
  if (last.concept?.length && NEXT.test(fixed) && idea.ids.length)
    return {
      text: `${VERB[last.ask]?.replace('why was it done that way in', 'why do we need') || 'what is'} ${fixed.replace(/^(and|but|so)? ?(what|how) about /, '')}${last.ask === 'how' ? ' work' : ''}`,
      carried: { ask: last.ask, say: `still asking ${ASKING[last.ask] || ASKING.what}` },
    };
  const carry = text => ({
    text,
    carried: {
      about: last.about,
      id: last.id,
      say: `“${question.length > 40 ? 'it' : (fixed.match(POINTS) || ['this'])[0]}” means ${about}`,
    },
  });
  if (BARE.test(fixed)) {
    const side = /why|come/.test(fixed) ? 'why' : /^\W*(and |but |so )*how/.test(fixed) ? 'how' : null;
    return carry(
      side
        ? `${side === 'why' && last.concept?.length ? 'why do we need' : VERB[side]} ${about}${side === 'how' ? ' work' : ''}`
        : `tell me more about ${about}`,
    );
  }
  const strong = raw.filter(w => !STOP.has(w));
  if (
    POINTS.test(fixed) &&
    !/\b(this|that|the) (site|page|website|portfolio|assistant|chat|bot|ai)\b/.test(low) &&
    !/\bis (this|that) (a )?(real|you|ai|human|bot)\b/.test(low)
  ) {
    let done = false;
    const put = s => ((done = true), s);
    const text = fixed
      .replace(/\bits\b/, () => put(own(about)))
      .replace(/\b(this|that|the (same|first|second|last|other)) (one|project|tool|system|thing)\b/, m =>
        done ? m : put(about),
      )
      .replace(/\b(it|this|that|they|them)\b/, m => (done ? m : put(about)));
    return carry(done ? text : `${fixed}, ${about}`);
  }
  if (
    (NEXT.test(fixed) || raw.length <= 4) &&
    ask.some(a => a !== 'what') &&
    strong.length <= 1 &&
    !/\b(you|your|who)\b/.test(low)
  )
    return carry(`${fixed.replace(/^(and|but|so|also) /, '')} of ${about}`); // "accuracy?", "and the results"
  return plain;
}
