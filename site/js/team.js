// The picture for GitLab Agents: a request goes through a team of AI agents, and a person has the last word.
// team(host) -> {play, pause, destroy}. 1em is a twentieth of the picture's width. Each step only adds a class.
import { el, calm, timeline } from '../core/js/util.js';
import { icon } from '../core/js/icons.js';

const TICK = '<svg class="t-tick" viewBox="0 0 24 24"><path d="m6 12.600 4 4L18 8.200"/></svg>';
const TEAM = [ // icon, name, then what the row says, in order. on: working, ok: done
  ['list', 'Planner', [['p', 'on', 'Making a plan'], ['p1', 'ok', '2 tasks']]],
  ['code', 'Coder', [['c', 'on', 'Writing code'], ['c1', 'ok', 'Code is ready']]],
  ['eye', 'Reviewer', [['r', 'on', 'Reading it'], ['r1', 'ok', '1 comment']]],
  ['shield', 'Security', [['s', 'on', 'Checking'], ['s1', 'ok', 'Nothing unsafe']]],
];
const STEPS = [[700, 'p'], [1050, 'p1'], [280, 'c'], [1400, 'c1'], [280, 'r'], [1250, 'r1'], [280, 's'], [1150, 's1'], [750, 'y'], [1200, 'y1'], [160, 'y2']];

export function team(host) {
  const root = el(`<div class="t-root" data-hue="green" role="img" aria-label="Someone asks for a date filter on a report. A planner, a coder, a reviewer and a security agent each do their part. Then a person approves it."><div class="t-in" aria-hidden="true">
    <div class="t-ask"><b class="t-who">A</b><span>Add a date filter</span></div>
    <div class="t-rows">${TEAM.map(([ic, name, says], i) => `<div class="t-row" data-i="${i}"><span class="t-ico">${icon(ic)}</span><b>${name}</b><span class="t-says">${says.map(([at, kind, say]) => `<span class="${kind}" data-at="${at}">${say}</span>`).join('')}</span><span class="t-mark"><i class="t-spin"></i>${TICK}</span></div>`).join('')}</div>
    <div class="t-yes"><b class="t-who">A</b><span><b>Asha Demo</b><small>Has final say</small></span><span class="t-btn"><span>Approve</span><span>${TICK}Approved</span></span></div></div></div>`);
  host.append(root);
  const rows = [...root.querySelectorAll('.t-row')], fit = w => { if (w) root.style.fontSize = (w / 20).toFixed(3) + 'px'; };
  fit(root.clientWidth || host.clientWidth); const ro = new ResizeObserver(L => fit(L[L.length - 1].contentRect.width)); ro.observe(root);
  const on = at => () => { // the row this step belongs to changes its words and its mark
    const s = root.querySelector(`[data-at="${at}"]`); if (s) { const row = s.closest('.t-row'); row.querySelectorAll('.show').forEach(x => { x.classList.remove('show'); x.classList.add('gone'); }); s.classList.remove('gone'); s.classList.add('show'); row.dataset.now = s.classList.contains('on') ? 'on' : 'ok'; }
    if (at[0] === 'y') root.classList.add('t-' + at);
  };
  const clear = () => { rows.forEach(r => { delete r.dataset.now; r.querySelectorAll('.show,.gone').forEach(x => x.classList.remove('show', 'gone')); }); root.classList.remove('t-y', 't-y1', 't-y2'); };
  const run = STEPS.map(([ms, at]) => [ms, on(at)]);
  if (calm) { run.slice(0, 8).forEach(s => s[1]()); return { play() {}, pause() {}, destroy() { ro.disconnect(); root.remove(); } }; } // standing still, it shows every agent done
  const t = timeline(run, { rest: 2300, reset: clear });
  return { play() { root.classList.remove('t-still'); t.play(); }, pause() { root.classList.add('t-still'); t.pause(); }, destroy() { t.stop(); ro.disconnect(); root.remove(); } };
}
