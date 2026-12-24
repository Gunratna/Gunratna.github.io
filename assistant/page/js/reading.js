// The small model reading a question, drawn from its own numbers.
// Top: the words. A word glows by how much the model looked at it (look.words[].k).
// Middle: its 64 hidden neurons as dots. A dot is as big and bright as that neuron was active (look.cells).
// Bottom: what it decided and how sure it was (look.out).
// The engine gives one number for each word and one for each neuron, not one for each pair. So how wide a word's ribbons are
// together is real, and so is the size of a dot. Which bright dot a ribbon ends at is only the nearest one that is free.
import { $, esc, el, calm, whenSeen } from '../theme/util.js';

const BRIGHT = {
  green: '#74dfa8',
  amber: '#ffc56e',
  blue: '#86bdff',
  coral: '#ff9d86',
  pink: '#ffa3cf',
  lime: '#d9e772',
};
const DEEP = {
  green: '#0b7f50',
  amber: '#9a5b00',
  blue: '#1460c4',
  coral: '#c03f23',
  pink: '#b02a77',
  lime: '#5f6b00',
};
const N = 64,
  MOST = 14,
  clamp = v => Math.max(0, Math.min(1, v)),
  ease = v => 1 - (1 - v) ** 3,
  span = (t, a, b) => clamp((t - a) / (b - a));
const T = { down: [0.3, 1.05], cells: 0.85, out: [1.5, 2.05], end: 2.2 }; // one movement after the other, in seconds
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${clamp(a).toFixed(3)})`;
};
const blend = (a, b, t) => {
  const p = [a, b].map(h => {
    const n = parseInt(h.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  });
  return (
    '#' +
    p[0]
      .map((v, i) =>
        Math.round(v + (p[1][i] - v) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
// Sixty-four places in the shape of a lens: spread like seeds in a sunflower, then pushed apart until none touch.
const kept = new Map();
function seeds(rx, ry, gap) {
  const key = [rx, ry, gap].map(Math.round).join();
  if (kept.has(key)) return kept.get(key);
  const P = Array.from({ length: N }, (_, i) => {
    const r = Math.sqrt((i + 0.6) / N),
      a = i * 2.39996;
    return { x: r * Math.cos(a) * rx, y: r * Math.sin(a) * ry };
  });
  for (let n = 0; n < 60; n++)
    for (let i = 0; i < N; i++) {
      const p = P[i];
      for (let j = i + 1; j < N; j++) {
        const q = P[j],
          dx = q.x - p.x,
          dy = q.y - p.y,
          d = Math.hypot(dx, dy) || 0.01;
        if (d < gap) {
          const m = ((gap - d) / d) * 0.25;
          p.x -= dx * m;
          p.y -= dy * m;
          q.x += dx * m;
          q.y += dy * m;
        }
      }
      const o = Math.hypot(p.x / rx, p.y / ry);
      if (o > 1) {
        p.x /= o;
        p.y /= o;
      }
    }
  if (kept.size > 12) kept.clear();
  kept.set(key, P);
  return P;
}

// The model sees plain words. Shown are the ones that were typed, with their capitals and marks.
const key = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const dress = (words, q) => {
  const T = q.trim().split(/\s+/).filter(key);
  let i = 0;
  if (T.length === words.length) return T;
  return words.map(({ w }) => {
    for (const same of [(a, b) => a === b, (a, b) => a.slice(0, 5) === b.slice(0, 5)])
      for (let j = i; j < Math.min(T.length, i + 3); j++)
        if (same(key(T[j]), key(w))) {
          i = j + 1;
          return T[j];
        }
    return w;
  });
};

export function reading(host) {
  const box = el(
    '<div class="je-read"><canvas aria-hidden="true"></canvas><p class="je-words"></p><div class="je-lens" aria-hidden="true"></div><div class="je-outs"></div></div>',
  );
  host.append(box);
  const cv = $('canvas', box),
    g = cv.getContext('2d'),
    words = $('.je-words', box),
    lens = $('.je-lens', box),
    outs = $('.je-outs', box);
  let L = null,
    asked = '',
    hue = 'green',
    G = null,
    W = 0,
    H = 0,
    D = 1,
    t = 0,
    clock = 0,
    last = 0,
    raf = 0,
    on = false,
    speed = 1,
    done = null,
    col = {},
    fresh = 0;

  const paint = () => {
    const light = document.documentElement.dataset.theme === 'light';
    col = {
      light,
      hue: (light ? DEEP : BRIGHT)[hue] || BRIGHT.green,
      flow: light ? blend(DEEP[hue] || DEEP.green, BRIGHT[hue] || BRIGHT.green, 0.5) : BRIGHT[hue] || BRIGHT.green,
      ink: light ? '#14161b' : '#f5f4f1',
      warm: light ? '#c9851c' : '#ffcf94',
    };
  };
  // ---- where everything is, read from the page once and again when its size changes
  const measure = () => {
    const o = box.getBoundingClientRect();
    if (o.width < 40) return;
    W = o.width;
    H = o.height;
    D = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * D);
    cv.height = Math.round(H * D);
    const at = n => {
        const r = n.getBoundingClientRect();
        return { x: r.left - o.left + r.width / 2, w: r.width, top: r.top - o.top, bottom: r.bottom - o.top };
      },
      m = at(lens),
      wide = W > 480;
    const cy = m.top + (m.bottom - m.top) * 0.53,
      rx = Math.min(W * 0.43, wide ? 235 : 170),
      ry = Math.min((m.bottom - m.top) * 0.29, wide ? 74 : 56),
      big = wide ? 9 : 7;
    const cells = seeds(rx, ry, Math.min(wide ? 27 : 22, Math.sqrt((Math.PI * rx * ry) / N) * 0.96)).map((s, i) => ({
        x: W / 2 + s.x,
        y: cy + s.y,
        k: clamp(L?.cells?.[i] ?? 0),
        i,
      })),
      hot = !L
        ? []
        : [...(L.cells || [])].some(v => v > 0.05)
          ? [...cells]
              .sort((a, b) => b.k - a.k)
              .slice(0, MOST)
              .filter((c, i) => c.k > 0.12 || i < 8)
          : cells.filter((c, i) => i % 5 === 2) /* no trained model here: ribbons only, no dot lights up */,
      down = [],
      out = [];
    if (hot.length) {
      // Every bright dot gets one ribbon from a word. A word that counted more gets more of them, and the nearest ones.
      const ws = [...words.children]
          .map((w, j) => ({ ...at(w), k: clamp(L.words[j]?.k ?? 0) }))
          .filter((w, j) => L.words[j]),
        sum = ws.reduce((a, w) => a + w.k, 0) || 1;
      ws.forEach(w => {
        w.room = Math.max(1, Math.round((w.k / sum) * hot.length));
        w.to = [];
      });
      // Left to left and right to right, so that few ribbons cross.
      while (ws.reduce((a, w) => a + w.room, 0) > hot.length && ws.some(w => w.room > 1))
        ws.reduce((a, w) => (w.room > a.room ? w : a)).room--;
      const line = [...hot].sort((a, b) => a.x - b.x),
        left = [...ws].sort((a, b) => a.x - b.x),
        all = left.reduce((a, w) => a + w.room, 0);
      let n0 = 0;
      for (const w of left)
        for (let i = 0; i < w.room; i++)
          w.to.push(line[Math.min(line.length - 1, Math.floor(((n0++ + 0.5) / all) * line.length))]);
      for (const w of ws) {
        w.to.sort((a, b) => a.x - b.x);
        const full = Math.max(2.5, w.w * 0.84 * (0.06 + 0.94 * w.k)),
          n = w.to.length;
        w.to.forEach((c, i) =>
          down.push({
            a: { x: w.x + ((i - (n - 1) / 2) * full) / n, y: w.bottom },
            b: c,
            wa: full / n,
            wb: 2 + big * 0.7 * c.k,
            k: w.k,
          }),
        );
      }
      const os = [...outs.children].map((n, j) => ({ ...at(n), p: L.out[j]?.p ?? 0.5 })),
        order = [...hot].sort((a, b) => a.x - b.x),
        cut = os.length < 2 ? order.length : Math.round((order.length * os[0].p) / (os[0].p + os[1].p));
      os.forEach((o, j) => {
        const mine = os.length < 2 ? order : j ? order.slice(cut) : order.slice(0, cut),
          full = Math.min(o.w * 0.5, 120) * o.p;
        mine.forEach((c, i) =>
          out.push({
            a: c,
            b: { x: o.x + ((i - (mine.length - 1) / 2) * full) / mine.length, y: o.top },
            wa: 2 + big * 0.7 * c.k,
            wb: full / mine.length,
            k: o.p * 0.72,
          }),
        );
      });
    }
    down.sort((a, b) => a.k - b.k);
    G = { cells, cy, ry, rx, down, out, big, wide };
  };
  // A ribbon is one closed shape: wide at the word, narrow at the dot, and the other way round on the way out.
  const ribbon = (r, to, c) => {
    const { a, b } = r,
      k = (b.y - a.y) * 0.52,
      one = [],
      two = [];
    for (let i = 0; i <= 26; i++) {
      const q = (to * i) / 26,
        u = 1 - q,
        e = q * q * (3 - 2 * q),
        x = (u * u * u + 3 * u * u * q) * a.x + (3 * u * q * q + q * q * q) * b.x,
        y = u * u * u * a.y + 3 * u * u * q * (a.y + k) + 3 * u * q * q * (b.y - k) + q * q * q * b.y,
        h = (r.wa + (r.wb - r.wa) * e) / 2;
      one.push([x - h, y]);
      two.unshift([x + h, y]);
    }
    const f = g.createLinearGradient(0, a.y, 0, b.y),
      hi = (col.light ? 0.72 : 0.56) * (0.25 + 0.75 * r.k),
      lo = hi * 0.5,
      up = r.wa >= r.wb;
    f.addColorStop(0, rgba(c, up ? hi : lo));
    f.addColorStop(1, rgba(c, up ? lo : hi));
    g.beginPath();
    [...one, ...two].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fillStyle = f;
    g.fill();
  };
  const scene = () => {
    if (!G) return;
    g.setTransform(D, 0, 0, D, 0, 0);
    g.clearRect(0, 0, W, H);
    const p1 = ease(span(t, ...T.down)),
      p2 = ease(span(t, ...T.out)),
      mix = col.light ? 'source-over' : 'screen';
    g.globalCompositeOperation = mix;
    if (p1 > 0) G.down.forEach(r => ribbon(r, p1, col.flow));
    if (p2 > 0) G.out.forEach(r => ribbon(r, p2, col.flow));
    g.globalCompositeOperation = 'source-over';
    for (const c of G.cells) {
      const start = T.cells + ((c.y - G.cy + G.ry) / (2 * G.ry)) * 0.4,
        lit = ease(span(t, start, start + 0.32)) * c.k,
        slow = calm ? 0 : Math.sin(clock * 1.1 + c.x * 0.02 + c.i) * 0.5 + 0.5,
        r = (G.wide ? 3 : 2.5) + (G.big - (G.wide ? 3 : 2.5)) * lit * (0.94 + 0.06 * slow);
      if (lit > 0.25) {
        const R = r * 3.1,
          h = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, R);
        h.addColorStop(0, rgba(col.hue, (col.light ? 0.22 : 0.5) * lit * (0.8 + 0.2 * slow)));
        h.addColorStop(1, rgba(col.hue, 0));
        g.fillStyle = h;
        g.fillRect(c.x - R, c.y - R, R * 2, R * 2);
      }
      g.beginPath();
      g.arc(c.x, c.y, r, 0, 6.283);
      g.fillStyle = blend(col.light ? '#e6e9ee' : '#33383f', card(), 0.15);
      g.fill();
      const rest = 0.2 + 0.1 * slow;
      g.fillStyle =
        lit > 0.04
          ? rgba(
              col.light ? col.hue : blend(col.hue, '#fff6e6', 0.25 + 0.6 * lit),
              rest + (1 - rest) * Math.min(1, lit * 1.35),
            )
          : rgba(col.ink, rest);
      g.fill();
    }
  };
  const card = () => (col.light ? '#ffffff' : '#23252a');
  const finish = () => {
    if (done) {
      const f = done;
      done = null;
      box.dataset.at = 'out';
      f();
    }
  };
  const frame = now => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    if (t >= T.end && now - last < 45) {
      raf = requestAnimationFrame(frame);
      return;
    }
    last = now;
    clock += dt;
    if (L && t < T.end) {
      t += dt * speed;
      if (t > T.out[1] - 0.16) finish();
    }
    if (!G || fresh > 0 || (L && t > 0.2 && t < 0.3)) {
      fresh--;
      measure();
    }
    scene();
    if (on && !calm) raf = requestAnimationFrame(frame);
  };
  const go = () => {
    if (!raf && on && !calm) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  // the words have just changed, so their places are read again on the next few frames too
  const moved = () => {
    G = null;
    fresh = 3;
    measure();
    if (!raf) {
      scene();
      if (calm || !on)
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (!raf) {
              measure();
              scene();
            }
          }),
        );
    }
  };
  const ro = new ResizeObserver(moved);
  ro.observe(box);
  addEventListener('resize', moved);
  const mo = new MutationObserver(() => {
    paint();
    if (!raf) scene();
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const off = whenSeen(
    box,
    v => {
      on = v;
      if (v) go();
      else {
        cancelAnimationFrame(raf);
        raf = 0;
        if (done) {
          t = T.end;
          finish();
        }
      }
    },
    0,
  );
  document.fonts?.ready.then(moved);
  const lay = list => {
    const L = list.slice(0, 16);
    words.innerHTML =
      L.map((w, i) => `<span style="--k:0;--i:${i}">${esc(w)}</span>`).join('') +
      (list.length > L.length ? `<em>and ${list.length - L.length} more</em>` : '');
    box.toggleAttribute('data-long', list.join(' ').length > 46);
  };
  paint();
  return {
    el: box,
    hue(h) {
      hue = h;
      paint();
      if (!raf) scene();
    },
    // the question arrives: its words, not read yet
    put(question) {
      if (done) finish();
      L = null;
      asked = question;
      t = 0;
      delete box.dataset.at;
      lay(question.trim().split(/\s+/).filter(Boolean));
      outs.innerHTML = '<i></i><i></i>';
      moved();
      go();
    },
    // the model has read it. The promise is kept when the picture has been drawn.
    look(look, fast = 1) {
      L = look;
      speed = fast;
      t = 0;
      lay(dress(look.words, asked));
      [...words.children].forEach((s, i) => {
        if (look.words[i]) s.style.setProperty('--k', clamp(look.words[i].k).toFixed(2));
      });
      box.dataset.at = 'words';
      outs.innerHTML = look.out
        .slice(0, 2)
        .map(
          (o, i) =>
            `<span${i ? '' : ' data-first'}><small>${esc(o.what || ['It is about', /idea in AI/i.test(look.out[0].label) ? 'The idea' : 'It asks'][i])}</small><b>${esc(o.label)}</b><em>${Math.round(Math.min(0.99, o.p) * 100)}%</em></span>`,
        )
        .join('');
      if (calm || !on || document.hidden) {
        t = T.end;
        box.dataset.at = 'out';
        moved();
        return Promise.resolve();
      }
      moved();
      go();
      return new Promise(r => {
        done = r;
      });
    },
    // a plain rule was faster, so there is nothing to draw
    quiet(small, big) {
      outs.innerHTML = `<span data-first><small>${esc(small)}</small><b>${esc(big)}</b></span>`;
      box.dataset.at = 'out';
      moved();
    },
    destroy() {
      cancelAnimationFrame(raf);
      removeEventListener('resize', moved);
      ro.disconnect();
      mo.disconnect();
      off();
      box.remove();
    },
  };
}
