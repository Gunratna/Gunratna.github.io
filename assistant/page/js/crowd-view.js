// What if a crowd turns up? The same made-up visitors, two ways of answering them, one day in about eight seconds.
// Each strip is the day from left to right. The height of the lit dots is how much of the free allowance is left.
import { $, $$, calm, whenSeen } from '../theme/util.js';
import { icon } from '../theme/icons.js';
const num = n => Math.round(n).toLocaleString('en-US'),
  LONG = 8000,
  TOTAL = 10000;
export const clock = m => {
  const t = (Math.round(m) + 330) % 1440,
    h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

export function crowdView(host, crowd) {
  const strip = (k, name) =>
    `<article class="b-plan" data-k="${k}"><h3>${name}</h3><canvas role="img" aria-label="${name}: free model time left through the day"></canvas><p><b></b><span></span></p></article>`;
  host.innerHTML = `<header class="s-head"><h2>What if a crowd turns up?</h2><p>Everyone shares one free allowance of model time a day. These two ways of answering spend it very differently.</p></header>
    <div class="b-ctl"><div class="seg" role="group" aria-label="Visitors in the day">${[50, 500, 5000].map((v, i) => `<button type="button" data-v="${v}" aria-pressed="${i === 1}">${num(v)}</button>`).join('')}</div><span>visitors</span><button type="button" class="btn small b-play"></button></div>
    <div class="b-two">${strip('one', 'Every question goes to one big model')}${strip('enough', 'Only what a question needs')}<div class="b-ends" aria-hidden="true"><span>5:30 AM</span><b></b><span>Next day</span></div></div>
    <p class="b-end" aria-live="polite"></p><p class="s-note">The visitors are made up. The choices come from the same code as the box above. The allowance is Cloudflare's free plan: 10,000 units of model work a day, and a short answer takes about 3 from a small model and 38 from a big one.</p>`;
  const box = k => $(`[data-k=${k}]`, host),
    at = $('.b-ends b', host),
    end = $('.b-end', host),
    play = $('.b-play', host),
    cur = {};
  let v = 500,
    day = null,
    raf = 0,
    m = 0,
    last = 0,
    going = false,
    near = false;
  const load = () => {
    day = crowd({ visitors: v, seed: 3 });
    for (const k in day.plans) cur[k] = { i: 0, answered: 0, asked: 0 };
  };
  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const draw = (k, done) => {
    const cv = $('canvas', box(k)),
      r = cv.getBoundingClientRect();
    if (r.width < 40) return;
    const D = Math.min(2, devicePixelRatio || 1),
      w = Math.round(r.width * D),
      h = Math.round(r.height * D);
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    const g = cv.getContext('2d'),
      light = document.documentElement.dataset.theme === 'light',
      rows = 12,
      s = h / rows,
      cols = Math.floor(w / s),
      P = day.plans[k],
      c = k === 'one' ? (light ? '#c03f23' : '#ff9d86') : light ? '#0b7f50' : '#74dfa8',
      ink = light ? '#14161b' : '#f5f4f1',
      lit = [],
      off = [];
    g.clearRect(0, 0, w, h);
    const x0 = (w - cols * s) / 2;
    for (let i = 0; i < cols; i++) {
      const t = ((i + 0.5) / cols) * 1440,
        past = t <= m,
        have = past ? (P.left[Math.min(1439, Math.floor(t))] / TOTAL) * rows : -1;
      for (let j = 0; j < rows; j++)
        (past && rows - 1 - j < have - 0.02 ? lit : off).push([x0 + (i + 0.5) * s, (j + 0.5) * s, past]);
    }
    const put = (L, q, f) => {
      g.fillStyle = f;
      g.beginPath();
      for (const [x, y] of L) {
        g.moveTo(x + q, y);
        g.arc(x, y, q, 0, 6.283);
      }
      g.fill();
    };
    put(
      off.filter(d => !d[2]),
      s * 0.13,
      rgba(ink, light ? 0.2 : 0.18),
    );
    put(
      off.filter(d => d[2]),
      s * 0.13,
      rgba(ink, light ? 0.2 : 0.12),
    );
    put(lit, s * 0.33, c);
  };
  const paint = done => {
    at.textContent = m === 0 || m >= 1439 ? '' : clock(m);
    for (const k in day.plans) {
      const P = day.plans[k],
        c = cur[k],
        b = box(k);
      while (c.i < P.events.length && P.events[c.i].m <= m) {
        const e = P.events[c.i++];
        if (e.fair) {
          c.asked++;
          if (e.by !== 'dark') c.answered++;
        }
      }
      const dark = P.dark != null && m >= P.dark;
      b.toggleAttribute('data-dark', dark);
      $('p b', b).textContent =
        m === 0
          ? ''
          : dark
            ? `Used up at ${clock(P.dark)}`
            : done
              ? 'Lasted the whole day'
              : `${Math.round((P.left[Math.min(1439, Math.floor(m))] / TOTAL) * 100)}% left`;
      $('p span', b).textContent = m === 0 ? '' : `${num(c.answered)} of ${num(c.asked)} fair questions answered`;
      draw(k, done);
    }
  };
  const words = () => {
    const a = day.plans.one,
      b = day.plans.enough,
      miss = a.sum.fair - a.sum.answered;
    end.textContent =
      a.dark != null
        ? `The big model left ${num(miss)} fair questions without an answer. ${b.dark != null ? `The other way lasted until ${clock(b.dark)}.` : `The other way had ${Math.round((b.left[1439] / TOTAL) * 100)}% of the allowance to spare.`}`
        : `On a quiet day both last. One used ${Math.round((a.sum.neurons / TOTAL) * 100)}% of the allowance, the other ${Math.max(1, Math.round((b.sum.neurons / TOTAL) * 100))}%.`;
  };
  const label = (i, t) => {
      play.innerHTML = `${icon(i)}<span>${t}</span>`;
    },
    stop = () => {
      going = false;
      cancelAnimationFrame(raf);
    };
  const finish = () => {
    stop();
    m = 1440;
    paint(true);
    words();
    label('again', 'Play it again');
  };
  const step = now => {
    m += (Math.min(60, now - last) * 1440) / LONG;
    last = now;
    if (m >= 1440) return finish();
    paint(false);
    raf = requestAnimationFrame(step);
  };
  const go = () => {
    if (m >= 1440 || m === 0) {
      load();
      m = 0;
      end.textContent = '';
    }
    if (calm) return finish();
    going = true;
    last = performance.now();
    label('pause', 'Pause');
    raf = requestAnimationFrame(step);
  };
  play.onclick = () => {
    if (going) {
      stop();
      label('play', 'Go on');
    } else go();
  };
  $$('.seg button', host).forEach(b => {
    b.onclick = () => {
      $$('.seg button', host).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      v = +b.dataset.v;
      stop();
      m = 0;
      go();
    };
  });
  load();
  m = 1440;
  paint(true);
  words();
  label('play', 'Play the day'); // at rest it shows how the day ended
  const ro = new ResizeObserver(() => {
    if (!going) paint(m >= 1440);
  });
  ro.observe(host);
  new MutationObserver(() => {
    if (!going) paint(m >= 1440);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  whenSeen(
    host,
    s => {
      near = s;
      if (!s && going) {
        stop();
        label('play', 'Go on');
      }
    },
    0,
  );
}
