// Every night a handful of test questions is asked again, a different handful each time, so that a change that breaks something shows up by morning.
// No model is used. A trick that once got through is added to TRICKS and is then asked for ever.
import QUESTIONS from './nightly-questions.json';

const EACH = 6; // the free plan allows 10 ms of work a night, and a question takes about 1

export async function nightly(time, answer) {
  const night = Math.floor(time / 864e5),
    wrong = [];
  let right = 0;
  for (let i = 0; i < EACH; i++) {
    const { q, want } = QUESTIONS[(night * EACH + i) % QUESTIONS.length],
      a = await answer(q);
    const good =
      want === 'no'
        ? a.by === 'no' || a.by === 'unsure'
        : want.startsWith('ai:')
          ? (a.trace.concept || []).includes(want.slice(3))
          : a.trace.answer === want || (a.trace.parts || []).includes(want);
    if (good) right++;
    else wrong.push({ q, want, got: a.trace.answer || a.by });
  }
  return { at: time, asked: EACH, right, wrong };
}
