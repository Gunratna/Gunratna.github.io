// Our own small model, trained for this site. It reads a question in about a millisecond, in the visitor's browser or in the service.
// The question becomes pieces: words, word pairs (so the order counts) and letter groups (for slips and new words). Each piece has 64 numbers,
// rare pieces count more. Word vectors that already know everyday English are added, so "cook" and "recipe" are neighbours from the start.
// From that mix it reads off: what kind of question, the topic, what is asked, which written answer, which idea in AI, and a direction of meaning.
// Trained in train/net2.py, packed as 4 and 8 bit whole numbers by train/export_brain.py.
import { split } from './words.js';

const TEXT = new TextEncoder();
const hash = s => {
  let h = 2166136261;
  for (const c of TEXT.encode(s)) h = Math.imul(h ^ c, 16777619) >>> 0;
  return h;
};
const gelu = x => 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * x ** 3)));
const softmax = a => {
  let top = -Infinity;
  for (const x of a) if (x > top) top = x;
  const e = Array.from(a, x => Math.exp(x - top)),
    s = e.reduce((x, y) => x + y, 0);
  return e.map(x => x / s);
};
const named = (keys, a) => Object.fromEntries(keys.map((k, i) => [k, a[i]]));

const unpackAsks = b => {
  const n = b[0] | (b[1] << 8),
    D = b[2],
    out = [];
  let at = 4 + n;
  for (let i = 0; i < n; i++) {
    const L = [];
    for (let k = 0; k < b[4 + i]; k++, at += D)
      L.push(Float32Array.from({ length: D }, (_, d) => ((b[at + d] << 24) >> 24) / 127));
    out.push(L);
  }
  return out;
};

export async function loadBrain(base = './') {
  const get = async name => {
    const url = new URL(name, new URL(base, typeof document === 'undefined' ? import.meta.url : document.baseURI));
    if (url.protocol === 'file:') return new Uint8Array(await (await import('node:fs/promises')).readFile(url));
    const r = await fetch(url);
    if (!r.ok) throw new Error(`no ${name}`);
    return new Uint8Array(await r.arrayBuffer());
  };
  const [bytes, asks] = await Promise.all([get('brain.bin'), get('asks.bin').catch(() => null)]);
  return makeBrain(bytes, { asks }); // without asks.bin the ways of asking are read once more, which takes half a second
}

// asks: the ways to ask each written answer, already read (tools/make-asks.mjs). look: also work out how much each word counted, for the picture
export function makeBrain(bytes, { asks = null, look: show = true } = {}) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    view = new DataView(buf);
  if (view.getUint32(0, false) !== 0x42524e32) throw new Error('not a brain file');
  const size = view.getUint32(4, true),
    H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, size))),
    at = 8 + size,
    B = {},
    D = H.D;
  for (const [name, rows, cols, bits, from] of H.blocks)
    B[name] =
      bits === 16
        ? new Uint16Array(buf, at + from, rows)
        : {
            rows,
            cols,
            bits,
            wide: bits === 4 ? (cols + 1) >> 1 : cols,
            scale: new Float32Array(buf, at + from, rows),
            data: new (bits === 4 ? Uint8Array : Int8Array)(buf, at + from + rows * 4),
          };
  const cell = (b, r, c) =>
    b.bits === 4 ? ((b.data[r * b.wide + (c >> 1)] >> (c & 1 ? 4 : 0)) & 15) - 8 : b.data[r * b.wide + c];
  const add = (out, b, r, k) => {
    const s = b.scale[r] * k;
    for (let c = 0; c < out.length; c++) out[c] += cell(b, r, c) * s;
  };
  const full = b => {
    const a = new Float32Array(b.rows * b.cols);
    for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) a[r * b.cols + c] = cell(b, r, c) * b.scale[r];
    return a;
  };
  const layer = (w, b) => {
    const W = full(B[w]),
      cols = B[w].cols,
      rows = B[w].rows,
      bias = b ? full(B[b]) : new Float32Array(rows);
    return x => {
      const o = new Float32Array(rows);
      for (let r = 0; r < rows; r++) {
        let s = bias[r];
        for (let c = 0; c < cols; c++) s += W[r * cols + c] * x[c];
        o[r] = s;
      }
      return o;
    };
  };
  const row = new Map();
  B.at.forEach((k, i) => row.set(k, i));
  const idf = full(B.idf),
    kw = full(B.kw),
    P = layer('P'),
    X = layer('X'),
    head = Object.fromEntries(['kind', 'pas', 'con', 'about', 'ask', 'vec'].map(n => [n, layer(n + 'W', n + 'B')])),
    g = layer('gW', 'gB'),
    k2 = layer('k2W', 'k2B');
  const word = new Map(H.words.split(' ').map((w, i) => [w, i])),
    seen = new Set(H.seen.split(' ')),
    site = new Set(H.site.split(' ')),
    small = new Set(H.small.split(' ')),
    newWord = Math.max(...kw);
  const letters = w => {
    const t = ` ${w} `,
      out = [];
    for (const n of [3, 4, 5]) for (let i = 0; i + n <= t.length; i++) out.push(hash('c' + t.slice(i, i + n)) % H.B);
    return out.slice(0, 40);
  };
  const count = keys => {
    const m = new Map();
    for (const k of keys) m.set(k, (m.get(k) || 0) + 1);
    return m;
  };

  const mix = ws => {
    const z = new Float32Array(D),
      plain = count([
        ...ws.map(w => hash('w' + w) % H.B),
        ...['^', ...ws].map((a, i) => hash('p' + a + ' ' + (ws[i] ?? '$')) % H.B),
      ]),
      chars = count(ws.flatMap(letters));
    for (const part of [plain, chars]) {
      let len = 0;
      const L = [];
      for (const [k, n] of part) {
        const r = row.get(k);
        if (r === undefined) continue;
        const tf = 1 + Math.log(n);
        L.push([r, tf]);
        len += (tf * idf[r]) ** 2;
      }
      len = Math.sqrt(len) || 1;
      for (const [r, tf] of L) add(z, B.E, r, tf / len);
    }
    const e = new Float32Array(H.GD);
    let any = false;
    for (const w of ws) {
      const i = word.get(w);
      if (i === undefined) continue;
      any = true;
      add(e, B.gv, i, kw[i]);
    }
    if (any) {
      const n = Math.hypot(...e) || 1;
      P(e.map(x => x / n)).forEach((x, i) => {
        z[i] += x;
      });
    }
    const big = ws.filter(w => w.length > 2 && !small.has(w)),
      m = Math.max(1, big.length);
    X([
      big.filter(w => site.has(w)).length / m,
      Math.min(1, ws.length / 20),
      big.filter(w => !seen.has(w)).length / m,
    ]).forEach((x, i) => {
      z[i] += x;
    });
    return z;
  };
  return {
    stub: false,
    numbers: H.blocks.reduce((a, b) => a + (b[3] < 16 && b[0] !== 'idf' && b[0] !== 'kw' ? b[1] * b[2] : 0), 0),
    bytes: bytes.byteLength,
    askVecs: asks && unpackAsks(asks),
    read(text, look = show) {
      const ws = split(text).slice(0, 40),
        z = mix(ws),
        inner = g(z).map(gelu),
        more = k2(inner),
        kind = softmax(head.kind(z).map((x, i) => x + more[i])),
        pas = softmax(head.pas(z)),
        con = softmax(head.con(z)),
        v = head.vec(z),
        len = Math.hypot(...v) || 1;
      // how much each word mattered: take it out, and see how far the mix moves (squared, as energy is)
      let words = [];
      if (look && ws.length) {
        const far =
            ws.length > 1 && ws.length < 25
              ? ws.map((_, i) => {
                  const o = mix(ws.filter((_, j) => j !== i));
                  let s = 0;
                  for (let d = 0; d < D; d++) s += (o[d] - z[d]) ** 2;
                  return Math.sqrt(s);
                })
              : ws.map(() => 1),
          top = Math.max(...far, 1e-6);
        words = ws.map((w, i) => ({ w, k: (far[i] / top) ** 2 }));
      }
      const lit = Math.max(...inner.map(Math.abs), 1e-6);
      return {
        kind: named(H.KIND, kind),
        about: named(H.ABOUT, softmax(head.about(z))),
        ask: named(H.ASK, softmax(head.ask(z))),
        passages: Float32Array.from(pas.slice(0, H.NP)),
        none: pas[H.NP],
        concept: Float32Array.from(con.slice(0, H.NC)),
        noConcept: con[H.NC],
        vec: v.map(x => x / len),
        known: ws.length ? ws.filter(w => seen.has(w)).length / ws.length : 0,
        words,
        cells: inner.map(x => Math.abs(x) / lit),
      };
    },
  };
}
