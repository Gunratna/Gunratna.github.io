# Training the small model

- `net2.py` trains one network in PyTorch on about 11,800 questions. It starts from GloVe word vectors, adds pieces of words for typos, and learns six kinds of question, the subject, what is asked, the closest written answer and the closest AI idea at once. A run takes a few minutes on a normal processor.
- `export_brain.py` packs it to 4 bits per number and writes `engine/brain.bin`.
- `gate_fit.py` fits the gate: 21 signals, 16 hidden numbers, 3 outcomes. It learns from questions the network had not seen, by training four times on three quarters of the data.
- `pair_fit.py` fits the memory: do two questions mean the same? It learns from pairs, half of them look-alikes that ask for something else.

The training sets and weights are not here, because of their size and because some practice questions imitate attacks. So the scripts show how it was done, and can't be run as they are. The results are in `engine/`.
