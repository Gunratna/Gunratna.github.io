// A small Transformer that finds a hidden word. It runs here, in the visitor's browser: 2 layers, 4 attention heads, 64 numbers for each word.
import { WORDS, SHAPE, NUMBERS, SCALE } from './model-data.js';

const D = 64, H = 4, K = D / H, F = 128, LAYERS = 2, bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
export const SIZE = { layers: LAYERS, heads: H, numbers: Object.values(SHAPE).reduce((a, [r, c]) => a + r * c, 0) };
const at = new Map(WORDS.map((w, i) => [w, i])), M = {};
{ const q = new Int8Array(bytes(NUMBERS).buffer), s = new Float32Array(bytes(SCALE).buffer); let i = 0, j = 0; for (const [k, [r, c]] of Object.entries(SHAPE)) { const m = M[k] = new Float32Array(r * c); for (let y = 0; y < r; y++, j++) for (let x = 0; x < c; x++) m[y * c + x] = q[i++] * s[j]; } }

// rows of x times the grid m, which is a wide and b wide
const times = (x, n, m, a, b) => { const o = new Float32Array(n * b); for (let y = 0; y < n; y++) for (let k = 0; k < a; k++) { const v = x[y * a + k]; if (v) for (let c = 0; c < b; c++) o[y * b + c] += v * m[k * b + c]; } return o; };
const level = (x, n, g) => { const o = new Float32Array(x.length); for (let y = 0; y < n; y++) { let m = 0, s = 0; for (let c = 0; c < D; c++) m += x[y * D + c]; m /= D; for (let c = 0; c < D; c++) s += (x[y * D + c] - m) ** 2; s = Math.sqrt(s / D + 1e-5); for (let c = 0; c < D; c++) o[y * D + c] = (x[y * D + c] - m) / s * g[c] + g[D + c]; } return o; };
const soft = r => { const top = Math.max(...r), e = r.map(v => Math.exp(v - top)), s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); };
const bend = v => .5 * v * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (v + .044715 * v ** 3)));

// Hides one word and finds it. Gives the best guesses, how much each head looked at each word, and the numbers inside every word after each layer.
export function find(words, hidden) {
  const n = words.length, x = new Float32Array(n * D), look = [], inside = [];
  words.forEach((w, i) => { const id = i === hidden ? 1 : at.get(w) ?? 1; for (let c = 0; c < D; c++) x[i * D + c] = 4 * (M.e[id * D + c] + M.p[i * D + c]); });
  for (let l = 0; l < LAYERS; l++) {
    let z = level(x, n, M['n1' + l]); const q = times(z, n, M['q' + l], D, D), k = times(z, n, M['k' + l], D, D), v = times(z, n, M['v' + l], D, D), got = new Float32Array(n * D), mine = [];
    for (let h = 0; h < H; h++) for (let i = 0; i < n; i++) { const r = []; for (let j = 0; j < n; j++) { let s = 0; for (let c = 0; c < K; c++) s += q[i * D + h * K + c] * k[j * D + h * K + c]; r.push(s / Math.sqrt(K)); } const a = soft(r); if (i === hidden) mine[h] = a; for (let j = 0; j < n; j++) for (let c = 0; c < K; c++) got[i * D + h * K + c] += a[j] * v[j * D + h * K + c]; }
    look.push(mine); const o = times(got, n, M['o' + l], D, D); for (let i = 0; i < x.length; i++) x[i] += o[i];
    z = level(x, n, M['n2' + l]); const f = times(z, n, M['f1' + l], D, F); for (let i = 0; i < n; i++) for (let c = 0; c < F; c++) f[i * F + c] = bend(f[i * F + c] + M['fb' + l][c]);
    const g = times(f, n, M['f2' + l], F, D); for (let i = 0; i < x.length; i++) x[i] += g[i];
    inside.push(words.map((_, i) => { const b = []; for (let c = 0; c < 8; c++) { let s = 0; for (let e = 0; e < 8; e++) s += x[i * D + c * 8 + e]; b.push(s / 8); } const most = Math.max(...b.map(Math.abs)) + 1e-6; return b.map(v => Math.max(0, Math.min(1, .5 + v / most * .36))); }));
  }
  const z = level(x, n, M.ln), said = WORDS.map((_, w) => { let s = 0; for (let c = 0; c < D; c++) s += z[hidden * D + c] * M.e[w * D + c]; return s * 2 + M.b[w]; }), p = soft(said);
  return { top: p.map((v, i) => [WORDS[i], v]).sort((a, b) => b[1] - a[1]).slice(0, 3), look, inside };
}
