# An assistant that uses only as much AI as a question needs

It is the question box on [gunratna.github.io](https://gunratna.github.io/#/ask). It answers questions about my work and about AI, from "what is attention" to "how do I fine-tune a model", and turns everything else away. Six in ten questions never reach a large model: a small one in the visitor's browser reads them and finds an answer that is already written. The rest go to whichever free model fits, and a plain check removes any sentence that no fact supports.

Where it stands: both the part in the browser and the service with the free models are live. Which free models stay is being decided by a test on real answers.

![A question on its way to an answer](docs/pictures/answer.png)

## What is in it

- **A small model of its own**, trained for this and packed to 4 bits, that runs in the browser in about a millisecond
- **Guardrails** in front of every model: plain rules, then 26 signals weighed together, and a light language model for what is still unclear
- **Hybrid search** over 89 written answers, and **RAG** over 1,227 passages from openly licensed guides on AI
- **A semantic cache**, shared by all visitors, that keeps only checked answers
- **Budget pacing** and a **self-learning router** over five free models from two providers
- **A grounding check** that compares every number, name and tool with the facts
- **Evals** with 1,707 questions, **observability** without storing a word of a question, and an **MCP server** for other assistants

[How it is built, and why](docs/architecture.md) has the numbers, what was tried and left out, and what is still weak.

![The parts, and the way the last question took](docs/pictures/board.png)

## Run it

Nothing to install. Any small web server will do. From this folder:

    bash stage.sh /tmp/assistant && npx serve /tmp/assistant

Tests, with Node 22 or newer:

    node --test evals/unit/*.mjs     # the parts, in a second
    node evals/run.mjs               # the whole engine on the test questions, about 15 seconds
    cd service && npm install && npm test

[The service](service/README.md) runs on Cloudflare's free plan. The page works without it, from what is already written down.

The live site serves its own copy of `engine/` and `page/` from `site/ai/`. A change here has to be copied there.

## Where things are

| Folder | What it holds |
|---|---|
| `engine/` | The journey of a question. Plain modules, the same files in the browser, in the tests and in the service |
| `page/` | The question box, the live view and the board of parts |
| `service/` | The Cloudflare Worker: key, shared memory, budget, models, MCP |
| `evals/` | Test questions and scores |
| `rag/` | How the library of guides was cut, trained and scored, with the licences |
| `train/` | Training of the small model, the gate and the memory |
| `data/` | The notes on AI ideas and the written answers |

The practice questions were written for this, and none come from real visitors. They are not in this repository. Of the 1,707 test questions, those that imitate attacks and the private ones are left out here too. The scores in `evals/results.json` are for the full set.

Texts from others: the scikit-learn guide (BSD-3-Clause), vLLM and Ragas docs (Apache-2.0), the MCP Python SDK and OpenAI Agents SDK docs (MIT). Their licences are in `rag/licences/`, those of the fonts and the word vectors in `licences/`. The notes on Wikipedia pages (CC BY-SA 4.0) and on Google's Machine Learning Crash Course (CC BY 4.0) link to the page they rest on. The word vectors started from GloVe.
