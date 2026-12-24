from lab import *
W = './'
q = norm(np.fromfile(W + 'q2.use', np.float32).reshape(-1, 512)); D = {n: norm(np.fromfile(W + f, np.float32).reshape(-1, 512)) for n, f in (('text only', 'p.use'), ('with heading path', 'pc.use'))}
b = BM25(ctx); B = np.stack([b(x['q']) for x in Q])
for n, d in D.items(): score('USE-lite 512, ' + n, q @ d.T); score('hybrid BM25 + USE, ' + n, rrf([B, q @ d.T]))
