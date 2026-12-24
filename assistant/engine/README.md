# The engine

Plain ES modules, no packages, no build. The same files run in the browser, in node and in a Cloudflare Worker.

`createEngine({ base, callModel, now, sources, brain, explore, visitor })` gives `ask()`, `day()`, `models()`, `warm()` (call when the page is idle), `like(kind, modelId, good)`, `forget()`, `reset()`, `save()` and `parts`. Its events are `step`, `token` and `answer`. Extra fields on the answer: `note` (say it to the visitor when set), `turn` (pass back in `history`), `cites` at most 3.

`callModel(source, messages, { model, maxTokens, schema, signal, onText }) -> { text, tokensIn, tokensOut, standIn, name }`. Throw to report a failure; `error.retryAt` (ms) rests the source until then, `error.hard` rests it at once.

What the trained model has to bring, in `brain.js`: `export async function loadBrain(base)`. In node, `base` is a `file://` address that ends in `/`, so read the file there and not with fetch. It returns
- `read(text)`, given the cleaned question with its spelling left as typed, so split it with `split()` from words.js ->
  - `kind: {ask, chat, private, off, trick, concept}`, chances that add up to 1
  - `about: {agents, search, forms, email, ids, bills, me, skills}` and `ask: {what, how, why, result, stack, safe, status}`
  - `passages: Float32Array(89)` in the order of `PASSAGES` (facts.js), `concept: Float32Array(82)` for the first 82 of `CONCEPTS` (concepts.js, same order as data/concept-ids.txt; the later ones are found by name and by the words of their notes)
  - `vec`: a direction of unit length, `known: 0..1`
  - `words: [{ w, k: 0..1 }]` and `cells: Float32Array(64)`, only for showing what it saw
- `askVecs` (optional): for each of the 89 answers, an array of vectors for `[q, ...asks]`. Without it they are worked out on the first question, which takes about 1,300 reads.
Missing `concept`, `words` or `cells` is fine: names and the words of the notes still find the idea, and the view stays empty.

Two welcome subjects. gate.js decides which way a question goes: work, idea in AI, both, or not for us. Ideas in AI are found by name, by the words of our notes and by the trained model (`findConcept` in find.js). With a model connected it writes from the notes (ids like `c.attention.3`) and the answer is remembered once checked. Without one, the note itself is shown and `note` on the answer says so. Such answers carry `general: true`, `lesson` and `used`. A question that asks for both comes back as `halves: [{ general, title, text }, ...]`.

Files: facts.js (made by tools/make-facts.mjs), concepts.js (made by tools/make-concepts.mjs from data/concepts.json, run it after any change there), numbers.js, words.js, topics.js, rules.js, context.js, find.js, gate.js, memory.js, budget.js, models.js, prompt.js, check.js, trace.js, engine.js, crowd.js. All numbers that decide something: weights.js. Made-up numbers, marked where they stand: GUESS in models.js, SHAPE and SEED in budget.js, crowd-mix.js.

`crowd()` gives `plans.one` and `plans.enough`, and `plans.small` (the smallest model for everything), which a loop over `plans` does not see. Each `sum` has asked, fair (welcome ones), answered, good, turnedAway, wasted (answers to things that should have been turned away), noModel, dark, thought, neurons, calls.

Measuring, from the assistant folder:
- `node --test evals/unit/*.test.mjs`: the plain code, a few seconds.
- `node evals/fit.mjs`: sets weights.js from training questions the trained model has not seen (train/heldout.json, a list of questions), about 30 s. `--dry` only prints. With the stand-in it never writes unless `--write` is given.
- `node evals/run.mjs`: the whole engine on the test questions, about 10 s. Writes evals/results.json and evals/failures.md. `--stub` measures the stand-in, `--brain=folder/` another trained one.
Order after a new training: brain files into engine/, then fit, then run.
