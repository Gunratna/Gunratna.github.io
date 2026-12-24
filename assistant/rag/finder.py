"""Our own small meaning search: one vector per word (GloVe, squeezed), a learned weight per word, trained so that a question lands near its passage.
Pairs to learn from: a heading and its passage, one sentence and the rest of its passage, and our own training questions with the idea they ask about. The 100 test questions are never used."""
from lab import *
import torch, torch.nn as nn, torch.nn.functional as F, random, argparse, time
ap = argparse.ArgumentParser(); ap.add_argument('--d', type=int, default=64); ap.add_argument('--ep', type=int, default=8); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--delta', type=float, default=1.0); ap.add_argument('--pairs', default='abc'); ap.add_argument('--out', default=''); ap.add_argument('--half', type=int, default=0); A = ap.parse_args()
random.seed(A.seed); np.random.seed(A.seed); torch.manual_seed(A.seed); torch.set_num_threads(2); t0 = time.time()
G = np.load('../train/glove.npz', allow_pickle=True); gi = {}
for i, w in enumerate(G['w']): gi.setdefault(stem(w), []).append(i)
C = json.load(open('../data/concepts.json')); key = lambda s: ' '.join(tok(s)); tests = {key(q['q']) for q in Q}
qs = [(json.loads(l)['q'], json.loads(l).get('cid') or []) for l in open('../data/train_concept.jsonl')]; qs = [(q, c[0]) for q, c in qs if c and key(q) not in tests]
if A.half: qs = qs[::2]
df = collections.Counter(w for d in ctx for w in set(tok(d))); V = {}
for w, c in df.items():
    if c >= 2 or w in gi: V[w] = len(V)
for q, _ in qs:
    for w in tok(q): V.setdefault(w, len(V))
for w in list(gi)[:9000]: V.setdefault(w, len(V))
gv = G['v'] - G['v'].mean(0); gv /= np.linalg.norm(gv, axis=1, keepdims=True); _, _, VT = np.linalg.svd(gv[:8000], full_matrices=False); gv = gv @ VT[:A.d].T
E0 = np.zeros((len(V), A.d), np.float32); known = 0
for w, i in V.items():
    if w in gi: E0[i] = gv[gi[w][:3]].mean(0); known += 1
    else: E0[i] = np.random.randn(A.d) * .06
n = len(ctx); idf = np.array([math.log(1 + (n - df.get(w, 0) + .5) / (df.get(w, 0) + .5)) for w in V], np.float32)
class Finder(nn.Module):
    def __init__(s): super().__init__(); s.base = nn.Parameter(torch.tensor(E0 / (np.linalg.norm(E0, axis=1, keepdims=True) + 1e-6)), requires_grad=False); s.move = nn.EmbeddingBag(len(V), A.d, mode='sum'); nn.init.zeros_(s.move.weight); s.w = nn.Parameter(torch.tensor(idf / 7).clamp(.05, 1.2).log()); s.temp = nn.Parameter(torch.tensor(2.7))
    def table(s): return (s.base + A.delta * s.move.weight) * s.w.exp()[:, None]
    def forward(s, bags):
        T = s.table(); I = torch.tensor([i for b in bags for i in b]); O = torch.tensor([k for k, b in enumerate(bags) for _ in b]); return F.normalize(torch.zeros(len(bags), A.d).index_add(0, O, T[I]), dim=1)
bag = lambda t, u=False: ([V[w] for w in (set(tok(t)) if u else tok(t)) if w in V] or [0])
sent = [re.split(r'(?<=[.!?]) ', t) for t in text]; about = {c['id']: [c['say'], c.get('more', '')] for c in C}
names = {c['id']: [key(a) for a in [c['name'], *c['aka']] if key(a)] for c in C}
near = {c: [i for i, r in enumerate(R) if any((' ' + a + ' ') in ' ' + key(' '.join(r['path'])) + ' ' for a in names[c])] for c in names}
print(len(V), 'words', known, 'with GloVe', len(qs), 'questions', sum(bool(v) for v in near.values()), 'ideas with passages')
def epoch():
    P = []
    if 'a' in A.pairs: P += [(' '.join(r['path'][-2:]), text[i], i) for i, r in enumerate(R) if r['path']]
    if 'b' in A.pairs:
        for i, s in enumerate(sent):
            if len(s) > 1: k = random.randrange(len(s)); P.append((s[k], ' '.join(R[i]['path']) + ' ' + ' '.join(s[:k] + s[k + 1:]), i))
    if 'c' in A.pairs:
        for q, c in qs:
            if near[c] and random.random() < .6: i = random.choice(near[c][:12]); P.append((q, ctx[i], ('c', c)))
            else: P.append((q, random.choice([x for x in about[c] if x]), ('c', c)))
    random.shuffle(P); return P
f = Finder(); opt = torch.optim.AdamW([{'params': [f.move.weight], 'lr': 4e-3, 'weight_decay': .02}, {'params': [f.w, f.temp], 'lr': 1e-2, 'weight_decay': 0}])
for ep in range(A.ep):
    P = epoch(); tot = 0
    for k in range(0, len(P) - 64, 128):
        b = P[k:k + 128]; q = f([bag(x[0]) if random.random() < .5 else [w for w in bag(x[0]) if random.random() > .15] or bag(x[0]) for x in b]); p = f([bag(x[1]) for x in b]); S = q @ p.T * f.temp.exp()
        same = torch.tensor([[x[2] == y[2] and i != j for j, y in enumerate(b)] for i, x in enumerate(b)]); S = S.masked_fill(same, -1e4); L = (F.cross_entropy(S, torch.arange(len(b))) + F.cross_entropy(S.T, torch.arange(len(b)))) / 2; opt.zero_grad(); L.backward(); opt.step(); tot += L.item()
    if ep in (0, A.ep - 1): print(ep, f'loss {tot / (len(P) / 128):.3f}', f'{time.time() - t0:.0f}s')
with torch.no_grad(): D = f([bag(c) for c in ctx]).numpy(); X = f([bag(q['q'], True) for q in Q]).numpy(); T = f.table().numpy()
b = BM25(ctx); B = np.stack([b(x['q']) for x in Q]); O = X @ D.T; score('own finder alone', O); score('RRF BM25 + own', rrf([B, O]))
z = lambda M: M / (M.max(1, keepdims=True) + 1e-6)
for w in (.2, .35, .5, .8, 1.2): score(f'BM25 + {w} x own', z(B) + w * z(O))
if A.out: np.savez_compressed(A.out, T=T, D=D, X=X, words=np.array(list(V)))
