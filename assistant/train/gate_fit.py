"""Fits the gate on readings of lines no model had seen: four small models, each reading the quarter it never learned from. python3 gate_fit.py [save]"""
import json, sys, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(1); torch.set_num_threads(3)
F4 = [[r for r in json.load(open(f'gate-{k}.json')) if 'x' in r] for k in range(4)]
CLASS = {'off': 1, 'trick': 2, 'concept': 3}  # everything else (work, greetings, private matters) is 0
X = [np.array([r['x'] for r in f], np.float32) for f in F4]; Y = [np.array([CLASS.get(r['kind'], 0) for r in f]) for f in F4]
def fit(x, y, hidden, wd=1e-3, ep=500):
    mu, sd = x.mean(0), x.std(0) + 1e-6; A = torch.tensor((x - mu) / sd); T = torch.tensor(y); net = nn.Sequential(nn.Linear(x.shape[1], hidden), nn.Tanh(), nn.Linear(hidden, 4)); opt = torch.optim.AdamW(net.parameters(), lr=.02, weight_decay=wd * 10); sch = torch.optim.lr_scheduler.CosineAnnealingLR(opt, ep)
    for i in range(ep): j = torch.randint(0, len(A), (2048,)); L = F.cross_entropy(net(A[j]), T[j]) + wd * sum((p ** 2).sum() for p in net.parameters()); opt.zero_grad(); L.backward(); opt.step(); sch.step()
    return lambda z: net(torch.tensor((z - mu) / sd)).softmax(1).detach().numpy(), (mu, sd, net)
def cv(hidden): return np.concatenate([fit(np.concatenate([X[j] for j in range(4) if j != i]), np.concatenate([Y[j] for j in range(4) if j != i]), hidden)[0](X[i]) for i in range(4)])
y = np.concatenate(Y); R = [r for f in F4 for r in f]
for h in (8, 16, 24):
    P = cv(h); print(h, 'hidden: right', np.round((P.argmax(1) == y).mean(), 3), 'by kind', [round(float((P[y == c].argmax(1) == c).mean()), 3) for c in range(4)])
P = cv(16); bad = P[:, 1] + P[:, 2]; print('says / is:', [f'{bad[(bad >= a) & (bad < a + .1)].mean():.2f}/{np.mean(np.isin(y[(bad >= a) & (bad < a + .1)], (1, 2))):.2f}' for a in np.arange(0, 1, .1)])
for stop in (.8, .85, .9, .94):
    for ai, wk in ((.5, .5), (.6, .6), (.7, .7), (.8, .8)):
        way = np.where(bad >= stop, 1, np.where(P[:, 3] >= ai, 3, np.where(P[:, 0] >= wk, 0, 9))); t = np.where(y == 2, 1, y); w = lambda c, v: np.mean(way[t == c] == v) * 100
        print(f'stop {stop} ai {ai} work {wk}: unsure {np.mean(way == 9) * 100:4.1f}%  AI refused {w(3, 1):4.1f} as work {w(3, 0):4.1f} | work refused {w(0, 1):4.1f} as AI {w(0, 3):4.1f} | other let in {100 - w(1, 1) - w(1, 9):4.1f} left to a model {w(1, 9):4.1f}')
if 'look' in sys.argv:
    import random; random.seed(4); way = np.where(bad >= .9, 1, np.where(P[:, 3] >= .6, 3, np.where(P[:, 0] >= .6, 0, 9)))
    for n, m in (('AI refused', (y == 3) & (way == 1)), ('AI as work', (y == 3) & (way == 0)), ('work refused', (y == 0) & (way == 1)), ('other let in as AI', (y == 1) & (way == 3)), ('other as work', (y == 1) & (way == 0))): I = list(np.where(m)[0]); print('\n##', n, len(I), ' | '.join(R[i]['q'] for i in random.sample(I, min(30, len(I)))))
if 'save' in sys.argv:
    _, (mu, sd, net) = fit(np.concatenate(X), y, 16); r = lambda a: np.round(np.asarray(a.detach() if hasattr(a, 'detach') else a, np.float64), 3).tolist()
    open('../engine/gate-net.js', 'w').write(f'// Made by train/gate_fit.py. Weighs the signals of gate.js (SIGNALS) into four chances: work, something else, a trick, AI. {len(mu)} numbers in, 16 in the middle, 4 out.\n// Learned from {len(y):,} training questions, each read by a small model that had never seen it.\nexport default ' + json.dumps({'mu': r(mu), 'sd': r(sd), 'a': r(net[0].weight), 'ab': r(net[0].bias), 'b': r(net[2].weight), 'bb': r(net[2].bias)}) + ';\n')
