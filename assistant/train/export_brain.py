# Packs the trained model for the browser: one small file, 4 or 8 bit whole numbers instead of 32 bit fractions.
import sys, struct
NAME, OUT = sys.argv[1], sys.argv[2]; BITS = int(sys.argv[3]) if len(sys.argv) > 3 else 4; sys.argv = ['x']
import torch as _t; saved = _t.load(NAME, weights_only=False); sys.argv = ['x'] + [f'--{k}={v}' for k, v in saved['args'].items() if k != 'out']
exec(open('net2.py').read().split("if __name__=='__main__'")[0]); net = Net(); net.load_state_dict(saved['net']); net.eval(); T = lambda x: x.detach().numpy().astype(np.float32)
use = np.nonzero(idf > 0)[0]; E = T(net.E.weight)[use] * idf[use][:, None]  # how rare a piece is goes into its row, the length of the mix is worked out apart
words = [w for w in gi if w.isascii()]; GV = gv[[gi[w] for w in words]].astype(np.float32); kw = np.array([math.log((1 + len(tr)) / (1 + wdf.get(w, 0))) for w in words], np.float32)
head = {'D': A.d, 'B': B, 'GD': A.gd, 'KIND': KIND, 'ABOUT': ABOUT, 'ASK': ASK, 'NP': NP, 'NC': NC, 'bits': BITS, 'words': ' '.join(words), 'seen': ' '.join(sorted(set(wdf))), 'site': ' '.join(sorted(SITE)), 'small': ' '.join(sorted(SMALL)), 'blocks': []}; blob = b''
def raw(name, a): global blob; head['blocks'].append([name, a.size, 1, 32 if a.dtype == np.float32 else 16, len(blob)]); blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
def put(name, a, bits):
    global blob
    a = a.reshape(a.shape[0], -1) if a.ndim > 1 else a[None]; top = np.abs(a).max(1); q = 2 ** (bits - 1) - 1; scale = np.where(top > 0, top / q, 1).astype(np.float32); z = np.clip(np.round(a / scale[:, None]), -q, q).astype(np.int8)
    if bits == 4: u = (z + 8).astype(np.uint8); u = np.pad(u, ((0, 0), (0, u.shape[1] % 2))); data = (u[:, ::2] | (u[:, 1::2] << 4)).tobytes()
    else: data = z.tobytes()
    head['blocks'].append([name, a.shape[0], a.shape[1], bits, len(blob)]); blob += scale.tobytes() + data; blob += b'\0' * (-len(blob) % 4)
raw('at', use.astype(np.uint16)); put('idf', idf[use].astype(np.float32), 8); put('E', E, BITS); put('gv', GV, 8); put('kw', kw, 8)
S = net.state_dict()
for k, v in (('P', 'P.weight'), ('X', 'X.weight'), *((f'{n}W', f'heads.{n}.weight') for n in net.heads), *((f'{n}B', f'heads.{n}.bias') for n in net.heads), ('gW', 'g.0.weight'), ('gB', 'g.0.bias'), ('k2W', 'kind2.weight'), ('k2B', 'kind2.bias')): put(k, T(S[v]), 8)
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(OUT, 'wb').write(struct.pack('<4sI', b'BRN2', len(h)) + h + blob); total = E.size + GV.size + sum(T(v).size for k, v in S.items() if k != 'E.weight'); print(OUT, len(h) + len(blob) + 8, 'bytes,', len(use), 'pieces,', total, 'numbers')
rows = dev[:60] + hold[:60]
with torch.no_grad(): q = net(batch(rows, False))
json.dump([{'q': r['q'], 'w': r['w'], 'kind': q['kind'][i].softmax(0).tolist(), 'top': int(q['pas'][i, :NP].argmax()), 'con': int(q['con'][i, :NC].argmax()), 'vec': q['vec'][i, :4].tolist()} for i, r in enumerate(rows)], open('/tmp/check-export.json' if saved['args'].get('fold', -1) >= 0 else 'check.json', 'w'))
