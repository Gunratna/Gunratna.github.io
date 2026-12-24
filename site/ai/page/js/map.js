// How it is built, as a board you can walk through. The bright line is the way your last question really took, with the time each part needed.
import { $, $$, esc, calm } from '../theme/util.js';
import { icon } from '../theme/icons.js';
import { PARTS, ASIDE } from './parts.js';
const byId = Object.fromEntries([...PARTS, ...ASIDE].map(p => [p.id, p]));
// The board, row by row. The road runs along the top, down on the right and back, then the same again in the service. It has the order the engine works in.
const BOARD = {
  here: [
    ['read', 'gate', 'memory'],
    ['private', 'guides', 'written'],
  ],
  there: [
    ['journal', 'budget', 'router'],
    ['tests', 'check', 'models'],
  ],
};
const ROAD = ['read', 'gate', 'memory', 'written', 'guides', 'budget', 'router', 'models', 'check'];
const time = ms => (ms < 1 ? 'under 1 ms' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

// live(): is the service running? Until it is, its half of the board says so.
export function mountMap(host, { live = () => false } = {}) {
  const part = (p, more = '') =>
    `<button type="button" class="mp-part${more}" data-id="${p.id}" aria-pressed="false">${icon(p.icon)}<b>${esc(p.name)}</b><em>${esc(p.short || p.tag)}</em><small hidden></small></button>`;
  const zone = (key, title, say, extra = '') =>
    `<div class="mp-zone" data-zone="${key}"><p class="mp-where"><b>${title}</b><span>${say}</span></p><div class="mp-grid">${BOARD[
      key
    ]
      .flat()
      .map(id => part(byId[id]))
      .join('')}</div>${extra}</div>`;
  const say = () => (live() ? 'Only when it is needed' : 'Built and tested, not online yet');
  host.classList.add('mp');
  host.hidden = false;
  host.innerHTML = `<header class="s-head"><h2>How it is built</h2><p>Tap a part to see what it does, why it is there and what it scored.</p></header>
    <div class="mp-body"><div class="mp-board"><svg class="mp-road" aria-hidden="true"><path class="mp-all"/><path class="mp-lit"/></svg>${zone('here', 'In your browser', 'Free and instant')}${zone('there', 'On a small free service', say(), part(byId.mcp, ' mp-wide'))}</div>
    <article class="mp-card" aria-live="polite"></article></div>`;
  const svg = $('.mp-road', host),
    all = $('.mp-all', host),
    lit = $('.mp-lit', host),
    board = $('.mp-board', host),
    detail = $('.mp-card', host);
  let picked = 'read',
    way = null;
  // On a phone the card opens right under the half of the board that was tapped. On a laptop it stands beside it.
  const wide = matchMedia('(min-width:900px)'),
    place = () => {
      const z = $(`.mp-zone[data-zone="${byId[picked].zone}"]`, host);
      if (wide.matches) $('.mp-body', host).append(detail);
      else z.after(detail);
    };

  // The road through the middle of the parts, with round corners.
  const middle = id => {
    const o = board.getBoundingClientRect(),
      r = $(`[data-id="${id}"]`, host).getBoundingClientRect();
    return [r.left - o.left + r.width / 2, r.top - o.top + r.height / 2];
  };
  const road = ids => {
    const P = ids.map(middle),
      near = (from, to, r) => {
        const d = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1,
          k = Math.min(1, r / d);
        return `${(from[0] + (to[0] - from[0]) * k).toFixed(1)} ${(from[1] + (to[1] - from[1]) * k).toFixed(1)}`;
      };
    return P.map((p, i) =>
      !i
        ? `M${near(p, p, 0)}`
        : i === P.length - 1
          ? `L${near(p, p, 0)}`
          : `L${near(p, P[i - 1], 22)}Q${near(p, p, 0)} ${near(p, P[i + 1], 22)}`,
    ).join('');
  };
  const draw = () => {
    const w = board.clientWidth,
      h = board.clientHeight;
    if (w < 40) return;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    all.setAttribute('d', road(ROAD));
    lit.setAttribute('d', way ? road(way.road) : '');
  };

  // The card can push the parts around, so the way is drawn again once everything has its place.
  const settle = () => {
    draw();
    for (const ms of [80, 700]) setTimeout(draw, ms);
  };

  const show = id => {
    picked = id;
    place();
    const p = byId[id],
      s = way?.at[id];
    $$('.mp-part', host).forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id));
    detail.innerHTML = `<p class="mp-tag">${icon(p.icon)}${esc(p.tag)}</p><h3>${esc(p.name)}</h3><p>${esc(p.does)}</p><p class="mp-num"><b>${esc(p.big)}</b> ${esc(p.of)}.</p><h4>Why it is there</h4><p>${esc(p.why)}</p>${p.left ? `<h4>Tried and left out</h4><p>${esc(p.left)}</p>` : ''}${s ? `<p class="mp-yours"><b>In your last question</b>${esc(s.say)}${s.ms === null ? '' : `, ${time(s.ms)}`}</p>` : ''}`;
    settle();
  };
  host.addEventListener('click', e => {
    const b = e.target.closest('.mp-part');
    if (!b) return;
    show(b.dataset.id);
  });
  new ResizeObserver(draw).observe(board);
  wide.addEventListener?.('change', () => {
    place();
    draw();
  });
  document.fonts?.ready.then(draw);
  show('read');
  draw();

  return {
    // steps: the events of the journey that has just ended. answer: its last event.
    follow(steps, answer) {
      const S = Object.fromEntries(steps.map(s => [s.id, s])),
        ran = id => !!S[id] && S[id].state !== 'skip',
        at = {},
        asked = ran('model');
      const put = (id, say, ms = null) => {
        at[id] = { say, ms };
      };
      if (!S.gate) return;
      $('.mp-zone[data-zone=there] .mp-where span', host).textContent = say();
      if (S.gate.look) put('read', `It read “${S.gate.look.out[0]?.label || 'the question'}”`);
      put('gate', S.gate.say, S.gate.ms);
      if (ran('memory')) put('memory', S.memory.say, S.memory.ms);
      if (ran('written')) put(answer.general ? 'guides' : 'written', S.written.say, S.written.ms);
      if (ran('worth')) put('budget', S.worth.say, S.worth.ms);
      if (asked) {
        put('router', S.model.say, S.model.ms);
        put(
          'models',
          answer.model ? `${answer.model.name} wrote it` : 'It did not work out this time',
          answer.model?.ms ?? null,
        );
      }
      if (ran('check')) put('check', S.check.say, S.check.ms);
      way = { at, road: ROAD.slice(0, Math.max(...ROAD.map((id, i) => (at[id] ? i : 0))) + 1) };
      $$('.mp-part', host).forEach(b => {
        const s = at[b.dataset.id];
        b.toggleAttribute('data-lit', !!s);
        const t = $('small', b);
        t.hidden = !(s?.ms >= 1);
        t.textContent = t.hidden ? '' : time(s.ms);
      });
      settle();
      show(picked);
      const n = calm ? 0 : lit.getTotalLength?.() || 0;
      if (n) {
        lit.style.transition = 'none';
        lit.style.strokeDasharray = n;
        lit.style.strokeDashoffset = n;
        lit.getBoundingClientRect();
        lit.style.transition = 'stroke-dashoffset 1.6s var(--ease)';
        lit.style.strokeDashoffset = 0;
      }
    },
  };
}
