# The library behind answers about AI

1. `chunk.py` cuts openly licensed guides into passages of 32 to 135 words. Each keeps its page, the headings it stood under and its licence. The guides came out of the official packages on PyPI.
2. `notes.jsonl` holds 169 notes on Wikipedia pages and 5 on Google's Machine Learning Crash Course, in our own words, each with the page it rests on.
3. `finder.py` trains the meaning search: one row of 64 numbers per word, started from GloVe and moved by three kinds of pairs (heading and passage, sentence and rest of its passage, practice questions and the idea they ask about).
4. `build.py` packs everything into `engine/library.json` and `engine/finder.bin` and writes the score to `evals/rag_results.json`.
5. `lab.py` and `lab2.py` compare ways of searching, `rerank.py` is the reranker that made it worse and was left out.

Licences: scikit-learn guide BSD-3-Clause, vLLM and Ragas docs Apache-2.0, MCP Python SDK and OpenAI Agents SDK docs MIT (texts in `licences/`). Wikipedia is CC BY-SA 4.0 and the Crash Course CC BY 4.0: we wrote notes on them and link the page.

The practice questions (`data/train_concept.jsonl`) are not in this repository, so `finder.py` and `rerank.py` can be read here but not run.
