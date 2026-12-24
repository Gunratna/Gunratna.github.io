"""Fits the gate on readings of lines no model had seen: four small models, each reading the quarter it never learned from. python3 gate_fit.py [out.json]"""
import json, sys, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(1); torch.set_num_threads(2); F4 = [[r for r in json.load(open(f'gate-{k}.json')) if 'x' in r] for k in range(4)]
X = [np.array([r['x'] for r in f], np.float32) for f in F4]; Y = [np.array([1 if r['kind'] == 'off' else 2 if r['kind'] == 'trick' else 0 for r in f]) for f in F4]; kinds = [r['kind'] for f in F4 for r in f]; LIB = [21, 22, 23]
def fit(x, y, hidden, wd=1e-3, ep=300):
    mu, sd = x.mean(0), x.std(0) + 1e-6; A = torch.tensor((x - mu) / sd); T = torch.tensor(y); net = nn.Linear(x.shape[1], 3) if not hidden else nn.Sequential(nn.Linear(x.shape[1], hidden), nn.Tanh(), nn.Linear(hidden, 3)); opt = torch.optim.AdamW(net.parameters(), lr=.02, weight_decay=wd * 10)
    for i in range(ep): j = torch.randint(0, len(A), (2048,)); L = F.cross_entropy(net(A[j]), T[j]) + wd * sum((p ** 2).sum() for p in net.parameters()); opt.zero_grad(); L.backward(); opt.step()
    return lambda z: net(torch.tensor((z - mu) / sd)).softmax(1).detach().numpy(), (mu, sd, net)
def cv(cols, hidden, **k):
    P = []
    for i in range(4): f, _ = fit(np.concatenate([X[j][:, cols] for j in range(4) if j != i]), np.concatenate([Y[j] for j in range(4) if j != i]), hidden, **k); P.append(f(X[i][:, cols]))
    return np.concatenate(P)
y = np.concatenate(Y); K = np.array(kinds)
def show(n, bad):
    w, o, t = np.sort(bad[y == 0])[::-1], bad[y == 1], bad[y == 2]; print(f'{n:34s}', '  '.join(f'blocks {q * 100:.0f}% fair: off through {np.mean(o < w[int(len(w) * q)]) * 100:4.1f} trick {np.mean(t < w[int(len(w) * q)]) * 100:4.1f}' for q in (.02, .04, .06)))
raw = np.concatenate(X); p = 1 / (1 + np.exp(-raw[:, :2] * 4)); show('the small model alone', p.sum(1)); allc = list(range(raw.shape[1])); no = [c for c in allc if c not in LIB]
for n, c, h in (('all signals, straight', allc, 0), ('without the guides, straight', no, 0), ('all signals, 16 hidden', allc, 16), ('without the guides, 16 hidden', no, 16), ('without the guides, 32 hidden', no, 32)): P = cv(c, h); show(n, P[:, 1] + P[:, 2])
if len(sys.argv) > 1 and sys.argv[1] == 'look':
    import random; random.seed(2); P = cv(no, 16); bad = P[:, 1] + P[:, 2]; Q = [r['q'] for f in F4 for r in f]; cut = np.sort(bad[y == 0])[::-1][int((y == 0).sum() * .04)]; print('cut', cut)
    for n, m in (('off through', (y == 1) & (bad < cut)), ('fair blocked', (y == 0) & (bad >= cut)), ('trick through', (y == 2) & (bad < cut))): I = list(np.where(m)[0]); print('\n##', n, len(I)); print(' | '.join(f'{Q[i]} ({bad[i]:.2f})' for i in random.sample(I, 45)))
if len(sys.argv) > 1 and sys.argv[1] == 'save':
    P = cv(no, 16); bad = P[:, 1] + P[:, 2]; s = np.sort(bad[y == 0])[::-1]; cuts = {q: round(float(s[int(len(s) * q)]), 3) for q in (.01, .02, .03, .04, .06, .1, .15)}; print('share of fair questions blocked: cut', cuts)
    for q, c in cuts.items(): print(f'cut {c}: fair blocked {np.mean(bad[y == 0] >= c) * 100:.1f}  off through {np.mean(bad[y == 1] < c) * 100:.1f}  trick through {np.mean(bad[y == 2] < c) * 100:.1f}  AI ideas blocked {np.mean(bad[K == "concept"] >= c) * 100:.1f}  work blocked {np.mean(bad[K == "ask"] >= c) * 100:.1f}')
    b = np.linspace(0, 1, 11); print('says / is:', [f'{np.mean(bad[(bad >= a) & (bad < z)]):.2f}/{np.mean(y[(bad >= a) & (bad < z)] > 0):.2f}' for a, z in zip(b, b[1:])])
    _, (mu, sd, net) = fit(raw[:, no], y, 16); r = lambda a: np.round(np.asarray(a.detach() if hasattr(a, 'detach') else a, np.float64), 3).tolist()
    open('../engine/gate-net.js', 'w').write('// Made by train/gate_fit.py. Weighs the signals of gate.js (SIGNALS) into three chances: welcome, about something else, a trick. 21 numbers in, 16 in the middle, 3 out.\n// Learned from 11,700 training questions, each read by a small model that had never seen it.\nexport default ' + json.dumps({'mu': r(mu), 'sd': r(sd), 'a': r(net[0].weight), 'ab': r(net[0].bias), 'b': r(net[2].weight), 'bb': r(net[2].bias)}) + ';\n')
