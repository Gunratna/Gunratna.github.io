# How it is built, and why

A visitor asks a portfolio a question. Free AI models are the only models there are, and they stop after a fixed amount each day. So the system is built around one rule: **use only as much AI as the question needs.**

Six checks run in order, from the cheapest to the most expensive. The first one that settles the question ends the journey.

```mermaid
flowchart LR
  Q[Question] --> R[Small model reads it]
  subgraph browser [In the visitor's browser]
    R --> G{Gate}
    G --> M{Memory}
    M --> W{Written answers}
    W --> L[Guides on AI, RAG]
  end
  subgraph service [On a small free service]
    L --> B{Budget}
    B --> T[Router]
    T --> F[Free models]
    F --> C{Fact check}
  end
  G -- not my subject --> X[Turned away]
  M -- asked before --> A[Answer]
  W -- it fits --> A
  B -- not worth a model --> A
  C -- every sentence holds --> A
  C -- kept for next time --> M
```

## The parts

| Part | Usual name | What it does | Measured |
|---|---|---|---|
| Small model | Quantized model in the browser | A network of 2 million numbers, trained for this, packed to 4 bits. Reads topic, kind of question, closest answer and closest idea | about 1 ms a question; 119 of 120 answers the same as before packing |
| Gate | Guardrails | Plain rules for obvious tricks and for what recruiters type, then 26 signals weighed by a tiny second network into four chances: work, AI, something else, a trick. When none is clear, a light language model sorts the question with one word | lets in 176 of 190 new practical questions about AI, where the first version managed 79; stops 95% of unrelated questions and 92% of tricks; turns away 5% of fair ones about the work; lets in 30% of those that only sound related. All without the light model, whose own score is still being measured |
| Memory | Semantic cache | Keeps answers a model wrote and the check passed. 15 signs decide if two questions mean the same | recognises 34% of rephrased questions; 6% of look-alikes wrongly share an answer |
| Written answers | Hybrid search | 89 answers from the resume, found by words (BM25), meaning (vectors) and topic together | 95% of those it gives are the right one |
| Guides on AI | RAG | 1,227 passages with their headings, searched by words and by meaning, joined by reciprocal rank fusion | a right passage in the first three for 55 of 60 questions; words alone 50 |
| Budget | Budget pacing | A model has to add more than today's price. The price rises when the day runs out faster than planned | made-up day, 500 visitors: all 1,207 fair questions answered with a quarter of the allowance; one big model for everything answered 219 |
| Router | Contextual bandit (Thompson sampling) | Picks one of five free models by kind of question, price, health and how often it was right. An answer that the check throws away gets one second try, from another model that is told what was wrong | leaves a model that got worse after 88 questions (middle of 200 simulated runs) |
| Fact check | Grounding check | A model must name the fact behind each sentence. Plain code compares numbers, names, dates and tools. About AI, general knowledge may stand beside the notes: without numbers of its own, and marked as not checked | 1,196 of 1,229 planted mistakes caught, no true sentence lost |
| Journal | Observability | One record a question: steps, time, cost, never the words | the picture on the page is drawn from it |
| Nightly tests | Evals | 1,707 test questions before a change, a few each night on the live service | six marks to reach |
| Door | MCP server | Another assistant can list projects, read one, ask, or search the guides | four tools, none can change anything |

About 63 of 100 test questions never need a model. The whole test set costs 11% of the model time that one big model would take.

## The choices behind it

**The browser does the thinking first.** Two in three questions end there, so they cost nothing, wait for nobody and send nothing anywhere. The service checks everything again, because a browser can be told to lie.

**Facts about a person never come from a model's memory.** They come from the resume. When it is not there, the answer says so.

**A wrong memory is worse than a missed one.** Answering again costs one call. Handing a visitor the answer to another question costs trust. So the memory is strict and misses about two rephrasings in three.

**The count of the day lives in one place.** A Durable Object is a single small program with its own storage. The cost is set aside before a model is called and corrected afterwards, so many visitors at once cannot spend more than there is.

**No vector database.** Comparing a question with all 1,227 passages takes about a millisecond. A database would add a network trip and an account to look after.

**No framework.** The free plan gives 10 milliseconds of computing time per request. Small plain modules fit in that, and the same files run in the browser, in the tests and on the service.

**A question about AI is welcome, also a practical one.** The first version called "how do I fine-tune Florence" unwelcome, because its practice questions did. All 3,364 unwelcome ones were read again by hand, about 350 were really about AI, and 1,800 new ones were added. The size of the network stayed the same.

**When the small model is not sure, it says so.** Fitted on readings of questions it had never seen, its chances mean what they say: of those it calls 90% sure, about 90% are right. So the unclear ones, about one in five, go to a light language model for one word. That costs half a unit.

## Tried and left out

- **A reranker** put the right passage in the first three less often than the search alone.
- **A ready-made embedding model** (Universal Sentence Encoder lite) found the right passage first about half the time, and pulled the joint search down. A small set of word vectors trained on these passages did better.
- **A deeper network** learned the practice questions better and new ones worse.
- **The small model alone as the gate** let in about three times as many unrelated questions.
- **Meaning alone for the memory** hardly recognised any rephrasing. "How do I train it?" and "how was it trained?" are close, and they are different questions.
- **Fine-tuning a language model** for the answers. It teaches a style, not facts, and the search already brings the facts.

## What is weak

- Questions that only sound related: 30 of 100 get past the small model when no light model can be asked. They then cost a model call.
- A follow-up in a long talk: it understands 30 of 50 without a model.
- What the free models really write is still being measured. The first grades in `engine/models.js` are guesses.
- The router's numbers are simulated until real answers come in.
- The library covers machine learning, RAG, agents and serving. On other AI subjects it relies on 104 short notes.

## Where the numbers come from

`evals/run.mjs` (1,194 questions and 260 pairs), `evals/fresh.mjs` (513 new questions, written by somebody who had seen none of the others). The ones that imitate attacks or ask for private things are not in this repository, `evals/rag.mjs` (100 questions with known passages), `evals/parts.mjs` (router, fact check, speed, the made-up day). A test, `evals/unit/claims.test.mjs`, fails when the page claims a number that these files don't show.
