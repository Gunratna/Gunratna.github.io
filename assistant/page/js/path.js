// The six checks. They light up one after the other, and stop at the first one that settles the question.
import { $, $$, esc, calm } from '../theme/util.js';
import { icon } from '../theme/icons.js';

export const STEPS = [
  { id: 'gate', name: 'Is it about my work or AI?', term: 'Guardrails', icon: 'shield' },
  { id: 'memory', name: 'Answered before?', term: 'Semantic cache', icon: 'clock' },
  { id: 'written', name: 'Already written down?', term: 'Hybrid search', icon: 'search' },
  { id: 'worth', name: 'Worth thinking about?', term: 'Budget pacing', icon: 'gauge' },
  { id: 'model', name: 'Which model fits?', term: 'Model routing', icon: 'swap' },
  { id: 'check', name: 'Is every fact real?', term: 'Grounding check', icon: 'check' },
];
const pause = ms => new Promise(r => setTimeout(r, ms));
const pct = v => `${Math.round(Math.min(0.99, v) * 100)}%`;
export const took = ms =>
  ms < 1 ? 'less than 1 ms' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} seconds`;

// extra(id) may give more to show inside an opened check, such as what is left of the day
export function path(host, { extra = () => '' } = {}) {
  host.innerHTML = STEPS.map(
    s =>
      `<li data-id="${s.id}" data-state="wait"><button type="button" aria-expanded="false" disabled><span class="je-ico">${icon(s.icon)}</span><span class="je-name"><b>${s.name}</b></span><span class="je-says">${s.term}</span><span class="je-mark" aria-hidden="true"><i></i>${icon('check', 'je-yes')}${icon('x', 'je-no')}</span></button><div class="je-more" hidden></div></li>`,
  ).join('');
  const row = id => $(`[data-id=${id}]`, host);
  let run = 0;
  const state = (id, s, tone = '') => {
    const r = row(id);
    r.dataset.state = s;
    r.dataset.tone = tone;
  };
  const open = (b, v) => {
    b.nextElementSibling.hidden = !v;
    b.setAttribute('aria-expanded', String(v));
  };
  $$('li>button', host).forEach(b => {
    b.onclick = () => {
      const v = b.nextElementSibling.hidden;
      $$('li>button', host).forEach(x => {
        if (x !== b) open(x, false);
      });
      open(b, v);
    };
  });
  return {
    begin() {
      run++;
      for (const s of STEPS) {
        const r = row(s.id),
          b = $('button', r);
        state(s.id, 'wait');
        $('.je-says', r).textContent = s.term;
        b.disabled = true;
        open(b, false);
      }
    },
    working(id) {
      const r = row(id);
      if (r?.dataset.state === 'wait') state(id, 'work');
    },
    // Shows one check. Slowed down on purpose: the real work is over in a few milliseconds.
    async show(ev, beat = 300) {
      const mine = run,
        r = row(ev.id);
      if (!r) return;
      const skip = ev.state === 'skip';
      if (!skip) {
        state(ev.id, 'work');
        if (!calm) await pause(beat * 0.6);
        if (mine !== run) return;
      }
      state(ev.id, ev.state, ev.state === 'stop' && ev.id === 'gate' && !/talking/i.test(ev.say) ? 'no' : '');
      $('.je-says', r).textContent = skip ? 'Not needed' : ev.say;
      if (skip) {
        if (!calm) await pause(40);
        return;
      }
      const term = STEPS.find(s => s.id === ev.id).term,
        rows = [
          ...(ev.sure != null ? [['How sure', pct(ev.sure)]] : []),
          ...(ev.rows || []).filter(([k]) => !/^((neurons|outside calls) left|left today)/i.test(k)),
        ]; // the strip above shows what is left
      $('.je-more', r).innerHTML =
        `<p>${esc(ev.why || '')}</p>${extra(ev.id)}<dl><div><dt>Known as</dt><dd>${term}</dd></div>${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
      $('button', r).disabled = false;
      if (!calm) await pause(beat * 0.4);
    },
    // by says how it ended: turned away and not known get a cross, everything else a tick. Returns the number of the check.
    end(at, by) {
      if (row(at)) row(at).dataset.tone = by === 'no' || by === 'unsure' ? 'no' : '';
      return STEPS.findIndex(s => s.id === at) + 1;
    },
  };
}
