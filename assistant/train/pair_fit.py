"""When do two questions deserve the same answer? Learned from pairs of training questions. python3 pair_fit.py [save]"""
import json, sys, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(1); D = [json.load(open(f'pairs-{k}.json')) for k in range(4)]; X = [np.array([p['x'] for p in d], np.float32) for d in D]; Y = [np.array([p['y'] for p in d], np.float32) for d in D]
def fit(x, y, h=12):
    mu, sd = x.mean(0), x.std(0) + 1e-6; A, T = torch.tensor((x - mu) / sd), torch.tensor(y); net = nn.Sequential(nn.Linear(x.shape[1], h), nn.Tanh(), nn.Linear(h, 1)); opt = torch.optim.AdamW(net.parameters(), lr=.02, weight_decay=.01)
    for i in range(300): j = torch.randint(0, len(A), (2048,)); L = F.binary_cross_entropy_with_logits(net(A[j])[:, 0], T[j]) + 1e-3 * sum((p ** 2).sum() for p in net.parameters()); opt.zero_grad(); L.backward(); opt.step()
    return lambda z: torch.sigmoid(net(torch.tensor((z - mu) / sd))[:, 0]).detach().numpy(), (mu, sd, net)
H = np.concatenate([[p.get('hard', 0) for p in d] for d in D]); P = np.concatenate([fit(np.concatenate([X[j] for j in range(4) if j != i]), np.concatenate([Y[j] for j in range(4) if j != i]))[0](X[i]) for i in range(4)]); y = np.concatenate(Y); c = np.concatenate([[p['c'] for p in d] for d in D]); cos = np.concatenate(X)[:, 0]
for n, S in (('close in meaning alone', cos), ('all signs', P)):
    for q in (.01, .03, .05, .1): t = np.sort(S[H == 1])[::-1][int((H == 1).sum() * q)]; print(f'{n:24s} look-alikes wrong {q * 100:.0f}%, others {np.mean(S[(y == 0) & (H == 0)] > t) * 100:.2f}%  cut {t:.3f}  found: work {np.mean(S[(y == 1) & (c == 0)] > t) * 100:.0f}%  ideas {np.mean(S[(y == 1) & (c == 1)] > t) * 100:.0f}%')
if 'save' in sys.argv:
    _, (mu, sd, net) = fit(np.concatenate(X), y); r = lambda a: np.round(np.asarray(a.detach() if hasattr(a, 'detach') else a, np.float64), 3).tolist()
    open('../engine/memory-net.js', 'w').write('// Made by train/pair_fit.py. Weighs the 15 signs of memory.js (LIKE) into one chance: do these two questions deserve the same answer?\nexport default ' + json.dumps({'mu': r(mu), 'sd': r(sd), 'a': r(net[0].weight), 'ab': r(net[0].bias), 'b': r(net[2].weight)[0], 'bb': r(net[2].bias)[0]}) + ';\n')
Q = [p for d in D for p in d]; t = np.sort(P[y == 0])[::-1][int((y == 0).sum() * .01)]; print([(Q[i]['a'], Q[i]['b']) for i in np.where((y == 0) & (P > t))[0][:12]])
