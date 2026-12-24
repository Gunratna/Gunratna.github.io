"""Packs the collection for the engine: engine/library.json (pages, passages, words) and engine/finder.bin (one row of 64 small numbers per word).
python3 build.py ./f2.npz"""
from lab import *
import urllib.parse
Z = np.load(sys.argv[1], allow_pickle=True); T = Z['T']; W = list(Z['words']); used = collections.Counter(w for d in ctx for w in set(tok(d)))
norm1 = np.linalg.norm(T, axis=1); keep = [i for i, w in enumerate(W) if norm1[i] > .02]; T = T[keep]; W = [str(W[i]) for i in keep]
row = np.abs(T).max(1); q8 = np.clip(np.round(T / row[:, None] * 127), -127, 127).astype(np.int8)
pages, at, items = [], {}, []
for r in R:
    u = r['url']
    if u not in at:
        name = urllib.parse.unquote(u.split('/wiki/')[1]).replace('_', ' ') if '/wiki/' in u else (r['path'] or [r['source']])[0]
        at[u] = len(pages); pages.append([u, name, r['source'], r['licence']])
    items.append([r['id'], at[u], r['path'], r['text'], 1 if r.get('ours') else 0])
json.dump({'made': 'rag/build.py', 'd': int(T.shape[1]), 'pages': pages, 'items': items, 'words': ' '.join(W)}, open('../engine/library.json', 'w'), ensure_ascii=False, separators=(',', ':'))
open('../engine/finder.bin', 'wb').write(row.astype('<f4').tobytes() + q8.tobytes()); print(len(pages), 'pages', len(items), 'passages', len(W), 'words')
# what the packed numbers find, against the full ones
V = {w: i for i, w in enumerate(W)}; T8 = q8.astype(np.float32) / 127 * row[:, None]; vec = lambda t, u: (lambda i: T8[i].sum(0) if i else np.zeros(T8.shape[1]))([V[w] for w in (set(tok(t)) if u else tok(t)) if w in V])
D8 = norm(np.stack([vec(c, False) for c in ctx])); O8 = norm(np.stack([vec(q['q'], True) for q in Q])) @ D8.T; b = BM25(ctx); B = np.stack([b(q['q']) for q in Q])
b0 = BM25(text); B0 = np.stack([b0(q['q']) for q in Q]); out = {}
for n, S in (('words only', B0), ('words, with the heading path', B), ('meaning only', O8), ('both together', rrf([B, O8]))): r = score(n, S); out[n] = {'first': [int((r[~dev] == 0).sum()), int((~dev).sum())], 'top3': [int((r[~dev] < 3).sum()), int((~dev).sum())]}
json.dump(out, open('../evals/rag_results.json', 'w'), indent=1)
json.dump([[R[i]['id'] for i in np.argsort(-s)[:3]] for s in rrf([B, O8])], open('../evals/rag_top3.json', 'w'))
