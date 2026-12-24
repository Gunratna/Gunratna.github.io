// Picture 1: a question goes through one door after another until one of them has the answer. As many doors open as the question really needed.
import { $, $$, esc, icon } from './bits.js';
import { clamp, span, mix, inOut, out, spring, HUE, INK, tone, box, FONT, even, first, mark } from './trip.js';

const DOOR = { gate: ['Is it about my work or AI?', 'shield', 'blue'], memory: ['Answered before?', 'clock', 'amber'], written: ['Already written down?', 'search', 'coral'], worth: ['Worth thinking about?', 'bulb', 'pink'], model: ['Which model fits?', 'brain', 'lime'], check: ['Is every fact real?', 'check', 'green'] }, ALL = Object.keys(DOOR);
const START = .75, STEP = 1.5, SAY = .55, OPEN = [.95, 1.4], MOVE = [1.02, 1.58];
const WOOD = { blue: ['#4d90e8', '#2559a8'], amber: ['#eb9f2f', '#a8660f'], coral: ['#ee7156', '#ab3f28'], pink: ['#e76fae', '#9c3570'], lime: ['#b3c43d', '#6d7a14'], green: ['#3cbd83', '#17714a'] }; // the frame around each door, and the walls that lead to it
const at = j => START + j * STEP, stops = x => x.steps.length - 1;

export const doors = {
  cls: 'tp-doors',
  html: x => `<span class="tp-win"><canvas></canvas><span class="tp-slip"><span class="tp-q">${esc(x.q)}</span><span class="tp-a"><b>${esc(x.title)}</b><span>${esc(first(x))}</span></span></span></span><span class="tp-foot"><span class="tp-pips">${ALL.map(id => `<i data-hue="${DOOR[id][2]}"></i>`).join('')}</span><span class="tp-say"></span></span>`,
  time: x => { const k = at(stops(x)); return { say: k + SAY, answer: k + (x.by === 'no' ? 1.05 : 1.25), end: k + 3.1 }; },
  dom(root, t, x, W, H) {
    const T = this.time(x), n = stops(x), slip = $('.tp-slip', root), a = $('.tp-a', root), q = $('.tp-q', root), k = span(t, T.answer, T.answer + .8), e = spring(k), inn = spring(span(t, 0, .7)), open = a.scrollHeight || 110, bob = Math.sin(t * 3.1) * 2 * (1 - k);
    slip.style.transform = `translateY(${((1 - inn) * 90 + bob).toFixed(1)}px)`; a.style.height = k >= 1 ? 'auto' : `${(open * e).toFixed(1)}px`; a.style.opacity = span(k, .15, .5); q.style.opacity = mix(1, .62, span(k, 0, .4));
    const now = clamp(Math.floor((t - START) / STEP), 0, n); $$('.tp-pips i', root).forEach((p, i) => { const s = i < now || (i === now && t > at(now) + SAY) ? 'done' : i === now ? 'now' : ''; if (p.className !== s) p.className = s; });
    const say = t < T.say ? `Check ${now + 1} of 6` : x.by === 'no' ? 'Turned away at check 1 of 6' : `Settled at check ${n + 1} of 6`, S = $('.tp-say', root); if (S.textContent !== say) S.textContent = say;
  },
  draw(g, W, H, t, x, { bare = false } = {}) { // bare: a small picture with no slip in front
    const n = stops(x), no = x.by === 'no'; let cam = 0; for (let j = 0; j < n; j++) cam += inOut(span(t, at(j) + MOVE[0], at(j) + MOVE[1])); const back = no ? 0 : inOut(span(t, at(n) + 1.25, at(n) + 2.6)); cam *= 1 - back; const lens = mix(.92, .2, back); // at the end the view goes back to the first door, through a longer lens
    const wide = W > 430, F = wide ? 26 : 16, TOP = wide ? 24 : 15, RAD = wide ? 20 : 14; // how thick a frame is, seen from the front
    g.save(); box(g, 0, 0, W, H, wide ? 26 : 20); g.clip(); g.fillStyle = '#101214'; g.fillRect(0, 0, W, H);
    const rect = (i, inner) => { const d = i - cam, s = 1 / (1 + lens * d), w = (inner ? W - 2 * F : W) * s, h = (inner ? H - TOP - F * .5 : H) * s, cx = W / 2, cy = H * .47 + (H * .03) * s; return { x: cx - w / 2, y: cy - H * s / 2 + (inner ? TOP * s : 0), w, h, s, d }; };
    const quad = (a, b, c, d, f) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.lineTo(...d); g.closePath(); g.fillStyle = f; g.fill(); };
    const hall = (A, B, [near, deep]) => { // four walls between one opening and the next frame
      const a = [[A.x, A.y], [A.x + A.w, A.y], [A.x + A.w, A.y + A.h], [A.x, A.y + A.h]], b = [[B.x, B.y], [B.x + B.w, B.y], [B.x + B.w, B.y + B.h], [B.x, B.y + B.h]], L = (x0, y0, x1, y1, p, q) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, tone(deep, INK, p)); l.addColorStop(1, tone(deep, near, q)); return l; };
      quad(a[0], a[1], b[1], b[0], L(0, a[0][1], 0, b[0][1], .45, 0)); quad(a[0], b[0], b[3], a[3], L(a[0][0], 0, b[0][0], 0, .3, .22)); quad(a[1], b[1], b[2], a[2], L(a[1][0], 0, b[1][0], 0, .3, .22)); quad(a[3], a[2], b[2], b[3], L(0, a[3][1], 0, b[3][1], .08, .7));
    };
    const leaf = (i, R) => {
      const [label, pic, h] = DOOR[ALL[i]], hue = HUE[h], j = t - at(i), stop = i === n, shut = stop && no, e = shut ? 0 : inOut(span(j, OPEN[0], OPEN[1])), said = i <= n && j > SAY, half = R.w / 2, go = e * half * .985; if (e > .995) return;
      const s = R.s, size = (wide ? 33 : 24) * s; g.save(); box(g, R.x, R.y, R.w, R.h, RAD * s); g.clip();
      for (const side of [-1, 1]) {
        g.save(); g.translate(side * go, 0); g.beginPath(); g.rect(side < 0 ? R.x : R.x + half, R.y, half, R.h); g.clip();
        const l = g.createLinearGradient(0, R.y, 0, R.y + R.h); l.addColorStop(0, tone(hue, '#ffffff', .16)); l.addColorStop(.55, hue); l.addColorStop(1, tone(hue, INK, .2)); g.fillStyle = l; g.fillRect(R.x, R.y, R.w, R.h);
        const pad = 11 * s; box(g, (side < 0 ? R.x : R.x + half) + pad, R.y + pad, half - 2 * pad, R.h - 2 * pad, 13 * s); g.strokeStyle = 'rgba(20,21,24,.13)'; g.lineWidth = 1.6 * s; g.stroke();
        g.font = `800 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const T = even(g, label, R.w - 56 * s); const cx = R.x + half, mid = R.y + R.h * (wide ? .325 : T.length > 1 ? .278 : .33), r = (wide ? 31 : 22) * s; g.fillStyle = INK; g.beginPath(); g.arc(cx, mid - size * 1.12 - r * .55, r, 0, 7); g.fill(); mark(g, pic, cx, mid - size * 1.12 - r * .55, r * 1.06, hue, 2.3);
         g.fillStyle = INK; T.forEach((q, k) => g.fillText(q, cx, mid + size * (.55 + k * 1.04)));
        // what the check said
        let z = (wide ? 17 : 14.5) * s; const y = mid + size * (.55 + (T.length - 1) * 1.04) + size * 1.52, say = said ? x.steps[i][2] : ''; g.font = `650 ${z}px ${FONT}`; const full = said ? g.measureText(say).width + z * 3.3 : 0, room = R.w * .93; if (full > room) { z *= room / full; g.font = `650 ${z}px ${FONT}`; }
        if (i <= n && j > 0) { const pop = said ? spring(span(j, SAY, SAY + .5)) : 1, w = said ? g.measureText(say).width + z * 3.3 : z * 4, hh = z * 2.1; g.save(); g.translate(cx, y); if (said) g.scale(.8 + .2 * pop, .8 + .2 * pop); box(g, -w / 2, -hh / 2, w, hh, hh / 2); g.fillStyle = INK; g.fill();
          if (said) { mark(g, shut ? 'x' : say.startsWith('No') && !say.startsWith('Not') ? 'right' : 'check', -w / 2 + z * 1.15, 0, z * 1.25, hue, 3); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(say, -w / 2 + z * 2.05, z * .04); } else [0, 1, 2].forEach(k => { g.globalAlpha = .3 + .7 * Math.max(0, Math.sin(j * 9 - k * .9)); g.fillStyle = hue; g.beginPath(); g.arc((k - 1) * z * .8, 0, z * .2, 0, 7); g.fill(); }); g.restore(); }
        g.restore();
        // a handle on each side
        g.fillStyle = INK; box(g, side < 0 ? R.x + half - go - (wide ? 25 : 18) * s : R.x + half + go + (wide ? 16 : 11.500) * s, R.y + R.h * .665, (wide ? 9 : 6.500) * s, R.h * .115, 5 * s); g.fill();
        // the edge of the door catches the light when it opens
        const ex = side < 0 ? R.x + half - go : R.x + half + go; if (e > 0) { g.fillStyle = tone(hue, INK, .42); g.fillRect(side < 0 ? ex - 5 * s : ex, R.y, 5 * s, R.h); } else { g.fillStyle = 'rgba(20,21,24,.4)'; g.fillRect(R.x + half - .8 * s, R.y, 1.6 * s, R.h); }
      }
      g.restore();
    };
    const lastDoor = no ? 0 : n, room = lastDoor + 1;
    const portal = i => {
      const O = rect(i), I = rect(i, true), far = clamp(O.d, 0, 1.4), wood = WOOD[i <= lastDoor ? DOOR[ALL[i]][2] : 'green']; if (1 + lens * O.d < .1) { g.fillStyle = tone(WOOD[DOOR[ALL[Math.min(i + 1, lastDoor)]][2]][1], INK, .2); g.fillRect(0, 0, W, H); return portal(i + 1); }
      const e = i === n && no ? 0 : inOut(span(t - at(i), OPEN[0], OPEN[1]));
      if (e > 0) { g.save(); box(g, I.x, I.y, I.w, I.h, RAD * I.s); g.clip(); if (i < lastDoor) { const N = rect(i + 1); hall(I, N, WOOD[DOOR[ALL[i + 1]][2]]); portal(i + 1); } else light(I); g.restore(); }
      leaf(i, I);
      const ring = new Path2D(), r2 = RAD * I.s, X = I.x, Y = I.y, V = I.x + I.w, U = I.y + I.h; ring.rect(O.x - 2, O.y - 2, O.w + 4, O.h + 4); ring.moveTo(X + r2, Y); ring.arcTo(X, Y, X, U, r2); ring.arcTo(X, U, V, U, r2); ring.arcTo(V, U, V, Y, r2); ring.arcTo(V, Y, X, Y, r2); ring.closePath(); const f = g.createLinearGradient(0, O.y, 0, O.y + O.h); f.addColorStop(0, tone(wood[0], '#ffffff', .06)); f.addColorStop(1, tone(wood[0], wood[1], .55)); g.fillStyle = f; g.fill(ring, 'evenodd');
      box(g, X, Y, I.w, I.h, r2); g.lineWidth = 2 * O.s; g.strokeStyle = tone(wood[1], INK, .25); g.stroke();
      if (far > .02) { g.fillStyle = `rgba(16,18,20,${(far * .5 * (1 - back)).toFixed(3)})`; g.fillRect(O.x, O.y, O.w, O.h); }
    };
    // behind the door that had it: a lit room, where the answer is
    const light = R => { const c = HUE.green, k = spring(span(t, at(n) + 1.15, at(n) + 1.8)), l = g.createLinearGradient(0, R.y, 0, R.y + R.h), fy = R.y + R.h * .56; l.addColorStop(0, tone(c, '#ffffff', .72)); l.addColorStop(1, tone(c, '#ffffff', .4)); g.fillStyle = l; g.fillRect(R.x, R.y, R.w, R.h);
      quad([R.x, R.y + R.h], [R.x + R.w * .16, fy], [R.x + R.w * .84, fy], [R.x + R.w, R.y + R.h], tone(c, '#ffffff', .16)); quad([R.x, R.y], [R.x + R.w * .16, R.y + R.h * .1], [R.x + R.w * .16, fy], [R.x, R.y + R.h], tone(c, '#ffffff', .52)); quad([R.x + R.w, R.y], [R.x + R.w * .84, R.y + R.h * .1], [R.x + R.w * .84, fy], [R.x + R.w, R.y + R.h], tone(c, '#ffffff', .52));
      const b = Math.min(R.w, R.h) * (bare ? .24 : wide ? .105 : .12) * k; if (b > 1) { const y = R.y + R.h * (bare ? .47 : wide ? .3 : mix(.3, .27, back)); g.fillStyle = INK; g.beginPath(); g.arc(W / 2, y, b, 0, 7); g.fill(); mark(g, 'check', W / 2, y, b * 1.15, c, 2.6); } };
    portal(0); g.restore();
  },
};
