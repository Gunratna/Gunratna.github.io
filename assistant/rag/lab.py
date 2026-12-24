"""Search laboratory: which way of finding a passage works best on the 100 questions."""
import json, re, math, numpy as np, sys, collections
R = json.load(open('passages.json')); Q = json.load(open('../evals/rag_questions.json')); pos = {r['id']: i for i, r in enumerate(R)}
want = [set(pos[w] for w in q['want'] if w in pos) for q in Q]; dev = np.array([q['set'] == 'dev' for q in Q])
STOP = set('a an the is are was were be been do does did how what why which who when where i me my you your it its this that these those of in on at to for from with by and or as if can could should would will not no into than then there their they them he she his her we our us so such have has had having about also more most any some each other only one two may might much many very just like get make made way does thing things work works use used using'.split())
def stem(w):
    for a, b in (('ization', 'ize'), ('ations', 'ate'), ('ation', 'ate'), ('ings', ''), ('ing', ''), ('ies', 'y'), ('ied', 'y'), ('ers', 'er'), ('ed', ''), ('es', 'e'), ('s', '')):
        if w.endswith(a) and len(w) - len(a) >= 3 and not w.endswith('ss'): w = w[:-len(a)] + b; break
    return w[:-1] if len(w) > 4 and w.endswith('e') else w
tok = lambda t: [stem(w) for w in re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", t.lower().replace("'s", '')) for w in ([w] + w.split('-') if '-' in w else [w]) if w not in STOP and len(w) > 1]
class BM25:
    def __init__(s, docs, k1=1.2, b=.6):
        s.D = [collections.Counter(tok(d)) for d in docs]; L = np.array([sum(d.values()) for d in s.D]); s.L = L / L.mean(); s.k1, s.b = k1, b; df = collections.Counter(w for d in s.D for w in d); n = len(docs); s.idf = {w: math.log(1 + (n - c + .5) / (c + .5)) for w, c in df.items()}; s.post = collections.defaultdict(list)
        for i, d in enumerate(s.D):
            for w, c in d.items(): s.post[w].append((i, c))
    def __call__(s, q):
        o = np.zeros(len(s.D))
        for w in set(tok(q)):
            for i, c in s.post.get(w, ()): o[i] += s.idf[w] * c * (s.k1 + 1) / (c + s.k1 * (1 - s.b + s.b * s.L[i]))
        return o
def score(name, S, show=False):
    r = []
    for i, s in enumerate(S): o = np.argsort(-s)[:10]; r.append(next((k for k, d in enumerate(o) if d in want[i]), 99))
    r = np.array(r); f = lambda m: f"top1 {np.mean(r[m] == 0) * 100:3.0f}  top3 {np.mean(r[m] < 3) * 100:3.0f}  mrr {np.mean(np.where(r[m] < 10, 1 / (r[m] + 1), 0)):.3f}"
    print(f'{name:42s} dev {f(dev)} | test {f(~dev)}'); return r
norm = lambda M: M / np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-9)
rrf = lambda A, k=20: sum(1 / (k + np.argsort(np.argsort(-a, axis=1), axis=1)) for a in A)
text = [r['text'] for r in R]; ctx = [' > '.join(r['path']) + '. ' + r['text'] for r in R]; ctx2 = [(' '.join(r['path']) + '. ') * 2 + r['text'] for r in R]
if __name__ == '__main__':
    B = {}
    for n, d in (('BM25, text only', text), ('BM25, with its heading path', ctx), ('BM25, heading path twice', ctx2)): b = BM25(d); B[n] = np.stack([b(q['q']) for q in Q]); score(n, B[n])
