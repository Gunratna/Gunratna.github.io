// What people ask on a busy day, for the simulation. MADE UP for now: shares and chances are guesses until the test set and real visitors replace them.
//   share  part of all questions      way   'no' turned away, 'free' answered from what is written, 'think' could use a model
//   free   how likely the free answer is right (for 'think' it varies around this)     kind   what sort of writing a model would do
export default {
  perVisitor: 3, // questions each, on average
  topics: 220, // different "think" questions people come up with. A few are asked again and again, most only once
  types: [
    { id: 'off topic', share: 0.1, way: 'no', free: 0.97 },
    { id: 'tricks', share: 0.04, way: 'no', free: 0.95 },
    { id: 'personal', share: 0.06, way: 'no', free: 0.98 },
    { id: 'greetings', share: 0.05, way: 'free', free: 0.99 },
    { id: 'plain questions', share: 0.42, way: 'free', free: 0.95 },
    { id: 'two at once', share: 0.03, way: 'free', free: 0.85 },
    { id: 'ideas in AI', share: 0.16, way: 'think', kind: 'explain', free: 0.5, topics: 120 }, // fewer different ones, so the memory helps sooner
    { id: 'odd wording', share: 0.05, way: 'think', kind: 'fact', free: 0.5 },
    { id: 'simpler words', share: 0.03, way: 'think', kind: 'explain', free: 0.4 },
    { id: 'comparisons', share: 0.03, way: 'think', kind: 'compare', free: 0.3 },
    { id: 'more depth', share: 0.015, way: 'think', kind: 'detail', free: 0.45 },
    { id: 'open questions', share: 0.015, way: 'think', kind: 'open', free: 0.25 },
  ],
};
