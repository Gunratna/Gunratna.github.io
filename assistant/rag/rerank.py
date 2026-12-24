"""A small reranker: takes the 24 best of both searches and orders them again by nine signals. Learned from our training questions, never from the test questions."""
from lab import *
import random, argparse
ap = argparse.ArgumentParser(); ap.add_argument('--npz', default='./f1.npz'); ap.add_argument('--out', default=''); ap.add_argument('--learn', default=''); A = ap.parse_args(); random.seed(1); np.random.seed(1)
Z = np.load(A.npz, allow_pickle=True); T, D = Z['T'], Z['D']; V = {w: i for i, w in enumerate(Z['words'])}
b = BM25(ctx); heads = [set(tok(' '.join(r['path']))) for r in R]; last = [set(tok(r['path'][-1])) if r['path'] else set() for r in R]; top = [set(tok(r['path'][0])) if r['path'] else set() for r in R]; first = [set(tok(re.split(r'(?<=[.!?]) ', t)[0])) for t in text]; body = [set(tok(t)) for t in ctx]
ours = np.array([1. if r.get('ours') else 0. for r in R]); whatis = np.array([1. if r['path'] and re.match(r'what .*\b(is|are|does|means?)\b', r['path'][-1], re.I) else 0. for r in R]); LEN = np.array([len(t.split()) for t in text])
def emb(q): i = [V[w] for w in set(tok(q)) if w in V]; v = T[i].sum(0) if i else np.zeros(T.shape[1]); return v / (np.linalg.norm(v) + 1e-9)
def both(q): return b(q), D @ emb(q)
def cands(B, O, k=24): f = 1 / (20 + np.argsort(np.argsort(-B))) * (B > 0) + 1 / (20 + np.argsort(np.argsort(-O))); return np.argsort(-f)[:k], f
define = lambda q: bool(re.match(r"\s*(what('s| is| are| does)|define|explain|meaning)", q, re.I)) and len(tok(q)) <= 3
def feats(q, C, B, O, f):
    w = set(tok(q)); idf = {x: b.idf.get(x, 7.) for x in w}; s = sum(idf.values()) or 1; cov = lambda S: sum(idf[x] for x in w & S) / s
    return np.array([[B[i] / (B.max() + 1e-6), O[i], f[i] * 10, cov(heads[i]), cov(last[i]), cov(first[i]), cov(body[i]), len(w & last[i]) / (len(last[i]) or 1), whatis[i] * define(q), ours[i], min(LEN[i], 120) / 120] for i in C])
NAMES = ['words', 'meaning', 'both', 'in heading path', 'in own heading', 'in first sentence', 'in passage', 'heading covered', 'a definition was asked', 'our note', 'length']
def train():
    C = json.load(open('../data/concepts.json')); key = lambda s: ' '.join(tok(s)); tests = {key(q['q']) for q in Q}; names = {c['id']: [key(a) for a in [c['name'], *c['aka']] if key(a)] for c in C}; near = {c: {i for i, r in enumerate(R) if any((' ' + a + ' ') in ' ' + key(' '.join(r['path'])) + ' ' for a in names[c])} for c in names}
    qs = [json.loads(l) for l in open('../data/train_concept.jsonl')]; X, y, g = [], [], []
    for n, r in enumerate(qs):
        if A.learn and n % 2 == 0: continue
        c = (r.get('cid') or [None])[0]
        if not c or not near[c] or key(r['q']) in tests: continue
        B, O = both(r['q']); K, f = cands(B, O); Y = np.array([float(i in near[c]) for i in K])
        if 0 < Y.sum() < len(K): X.append(feats(r['q'], K, B, O, f)); y.append(Y)
    return X, y
if __name__ == '__main__':
    import torch
    if A.learn: L0 = np.load(A.learn, allow_pickle=True); keep = (T, D, V); T, D = L0['T'], L0['D']; V = {w: i for i, w in enumerate(L0['words'])}
    X, y = train()
    if A.learn: T, D, V = keep
    print(len(X), 'questions to learn from'); X_ = np.concatenate(X); mu, sd = X_.mean(0), X_.std(0) + 1e-6; w = torch.zeros(X_.shape[1], requires_grad=True); opt = torch.optim.Adam([w], lr=.05); XT = [torch.tensor((x - mu) / sd, dtype=torch.float32) for x in X]; YT = [torch.tensor(v, dtype=torch.float32) for v in y]
    for ep in range(120):
        L = sum(-(torch.logsumexp(torch.log_softmax(x @ w, 0) + (t + 1e-9).log(), 0)) for x, t in zip(XT, YT)) / len(XT) + .004 * (w ** 2).sum(); opt.zero_grad(); L.backward(); opt.step()
    W = w.detach().numpy(); print({n: round(float(v), 2) for n, v in zip(NAMES, W)})
    F_, S = [], []
    for q in Q: B, O = both(q['q']); K, f = cands(B, O); F_.append(f); s = np.full(len(R), -99.); s[K] = ((feats(q['q'], K, B, O, f) - mu) / sd) @ W; S.append(s)
    B = np.stack([b(q['q']) for q in Q]); score('keywords (BM25)', B); score('hybrid', F_); r = score('hybrid + our reranker', S)
    for i in np.where(r >= 3)[0][:14]: print(' miss', Q[i]['set'], Q[i]['q'], '->', [' > '.join(R[k]['path'])[-60:] for k in np.argsort(-S[i])[:2]])
    if A.out: json.dump({'mu': mu.tolist(), 'sd': sd.tolist(), 'w': W.tolist(), 'names': NAMES}, open(A.out, 'w'))
