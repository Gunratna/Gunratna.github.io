// Every number that decides something, in one place, so it can be fitted on training questions and read by a person.
// Set by evals/fit.mjs on 2026-12-24, with 672 questions the small model had not seen. note, memory, thrift and rule are set by hand.
export default {
  find: {
    exact: 2.223,
    words: 3.242,
    cover: 2.019,
    bm25: 1.792,
    brain: 2.868,
    meaning: 4.254,
    pair: 1.484,
    elsewhere: -1.365,
  }, // how much each signal counts for a written answer
  sure: { a: 0.317, b: 0.419, c: -2.563, strange: -0.245, doubt: -1.246 }, // chance the top one is right = sigmoid(a * score + b * lead over the second + c, less for unknown words, and less when it looked like something else)
  gate: { stop: 0.9, trick: 0.7, ai: 0.65, aiWords: 0.85, work: 0.7, doubt: 0.6, carried: 0.95, private: 0.6, chat: 0.4 }, // stop: this sure that it is about something else, and it ends here. ai, work: this sure, and it goes that way. Less sure than all of them, and a language model is asked for one word. doubt: from here on no model is spent on an answer
  written: 0.794, // from here on a written answer is taken without asking whether thinking would be better
  join: 0.7, // the same for two written answers side by side. Lower, because half of it is right even when the other half is not what was meant
  half: 0.8, // how sure both halves of "this and that" must be before two written answers go side by side
  floor: 0.42, // below this, with no model to ask, it says it does not know. No price may lower this
  concept: { word: 1.723, brain: 1.472, text: 3.108, c: -3.208, floor: 0.2, rule: 0.6 }, // which idea in AI: found by name, by the small model, by the words of our notes, and how much plain patterns say in 'is this about an idea at all'
  shelf: { cover: 0.35, meaning: 0.45, quoteHeaded: 0.55, quoteMeaning: 0.6 }, // when a passage from the open guides is close enough to be handed to a model, and when it may be shown by itself
  note: 0.5, // how often our short note alone is as good as an answer written for the question. Ideas in AI are meant to be answered with AI, so it is set low
  memory: 0.6, // how likely it must be that two questions deserve the same answer. On look-alike training pairs, 3 in 100 were wrong at this point
  thrift: { neuron: 0.004, call: 0.15 }, // quality a neuron, or one of the 50 outside calls, must buy even when there is plenty
  rule: 0.45, // how much plain word patterns count beside the model when working out topic and asking
};
