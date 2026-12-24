// The page around the assistant: starts the engine, the light in the room, the crowd, and what is real here.
import { $, $$, esc } from '../theme/util.js';
import { icon } from '../theme/icons.js';
import { mountAssistant } from './assistant.js';
import { crowdView } from './crowd-view.js';
import { mountMap } from './map.js';
export { mountAssistant };

const num = n => Math.round(n).toLocaleString('en-US'),
  root = document.documentElement,
  site = root.dataset.site || null;

// ---- the real engine if it is there, the stand-in if not. The folder can sit beside page/ or inside it.
async function load(file) {
  for (const u of ['../engine/', '../../engine/']) {
    try {
      return { m: await import(new URL(u + file, import.meta.url).href), base: new URL(u, import.meta.url).href };
    } catch {}
  }
  return null;
}
const started = (async () => {
  const opt = { callModel: window.justEnough?.callModel }; // a page that can reach a model puts its function there first
  if (!root.hasAttribute('data-mock')) {
    const got = await load('index.js');
    if (got?.m.createEngine)
      try {
        const { start } = await import('./start.js'),
          engine = await start({ at: got.base, ...opt }),
          c = await load('crowd.js');
        return { engine, crowd: c?.m.crowd || (await import('./mock.js')).crowd };
      } catch (e) {
        console.warn('The engine did not start, so the stand-in is used.', e);
      }
  }
  const m = await import('./mock.js');
  return { engine: await m.createEngine(opt), crowd: m.crowd };
})();

// ---- theme and light
const themeBtn = $('.top-theme'),
  paintTheme = () => {
    const l = root.dataset.theme === 'light';
    themeBtn.innerHTML = icon(l ? 'moon' : 'sun');
    themeBtn.setAttribute('aria-label', l ? 'Dark theme' : 'Light theme');
  };
themeBtn.onclick = () => {
  root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
  try {
    localStorage.setItem('gb-theme', root.dataset.theme);
  } catch {}
  paintTheme();
};
paintTheme();
const room = h =>
  $$('.c-room i').forEach(i => {
    i.style.opacity = i.dataset.hue === h ? 1 : 0;
  });

let A = null;
const map = mountMap($('#how'), { live: () => !!A?.engine?.shared?.() });
A = mountAssistant($('#assistant'), {
  engine: started.then(s => s.engine),
  site,
  say: 'I am Gunratna, a Senior AI Engineer. This answers for me, and it uses only as much AI as your question needs.',
  onHue: room,
  onAnswer: (a, steps) => {
    real();
    map.follow(steps, a);
  },
});

// ---- what is real here
const STATE = {
  ready: ['Running', 'ok'],
  resting: ['Resting', 'mid'],
  asleep: ['Asleep', 'mid'],
  'not connected': ['Not connected yet', 'off'],
};
let results = null,
  rag = null,
  standIn = false;
const pc = ([k, n]) => `${((k / n) * 100).toFixed(k && k / n < 0.1 ? 1 : 0)}%`,
  of = ([k, n]) => `${num(k)} of ${num(n)}`;
function real() {
  const box = $('.real-body'),
    engine = A.engine;
  if (!box || !engine) return;
  const M = engine.models().filter(m => m.id !== 'standin' && m.size !== 'own'),
    none = M.every(m => m.state === 'not connected' || m.size === 'own');
  const LIST = engine.mock
    ? [['A preview', 'Nothing here is running yet. The answers and the numbers were written in advance.']]
    : [
        [
          'Runs in your browser',
          'The small model, the memory, the search, the budget and the choice of a model. The dots and percentages are its own numbers.',
        ],
        [
          'A simplification',
          'The width of a line is how much a word counted. Which dot it ends at is only for the picture.',
        ],
        [
          'Counted on this device',
          "Today's allowance is counted in this browser for now. On the live site everyone will share one.",
        ],
      ];
  if (!engine.mock)
    LIST.push([
      'Where answers about AI come from',
      "Our own notes, Wikipedia, the scikit-learn guide, Google's Machine Learning Crash Course, and the docs of vLLM, Ragas, MCP and the OpenAI Agents SDK. The page is linked under the answer.",
    ]);
  if (standIn)
    LIST.push([
      'A stand-in',
      'When a model has to write, Claude writes in its place on this private page. The choice, the prompt and the check are the real ones.',
    ]);
  LIST.push(['Made up', 'The crowd below, and what it asks.'.replace('below', 'above')]);
  box.innerHTML = `<dl class="real-list">${LIST.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
    <div class="real-models"><h3>The models it can choose from</h3>${none || standIn ? `<p>${standIn ? 'Claude stands in for all of these for now.' : 'None of these is connected yet.'} The costs come from the published rates, in units of free model time.</p>` : '<p>Costs are in units of free model time.</p>'}<ul>${M.map(
      m => {
        const [t, c] = STATE[m.state] || [m.state, 'off'];
        return `<li><span><b>${esc(m.name)}</b><small>${esc(
          [m.where, m.note]
            .filter(Boolean)
            .map(t => t[0].toUpperCase() + t.slice(1))
            .join('. '),
        )}</small></span><span class="m-cost">${m.size === 'outside' ? '1 call' : m.neurons ? `${num(m.neurons)} ${Math.round(m.neurons) === 1 ? 'unit' : 'units'}` : 'Free'}</span>${(none && c === 'off') || standIn ? '' : `<span class="m-state" data-s="${c}">${t}</span>`}</li>`;
      },
    ).join('')}</ul></div>
    ${
      results
        ? `<div class="real-tests"><h3>How it does on questions it had never seen</h3><ul>${[
            [results.written?.right, 'Written answers that were the right one'],
            [results.gate?.fairBlocked, 'Fair questions turned away by mistake'],
            [results.gate?.offPassed, 'Unrelated questions that got through'],
            [results.gate?.trickPassed, 'Trick questions that got through'],
            [results.memory?.wrong, 'Look-alike questions that wrongly shared a remembered answer'],
            [rag?.['both together']?.top3, 'Questions about AI with a right passage in the first three found'],
          ]
            .filter(r => r[0]?.[1])
            .map(([r, t]) => `<li><b>${pc(r)}</b><span>${t}<small>${of(r)}</small></span></li>`)
            .join('')}</ul></div>`
        : ''
    }`;
}

(async () => {
  const { crowd, engine } = await started;
  await A.ready;
  crowdView($('#busy'), crowd);
  real();
  engine.warm?.();
  if (!engine.mock && window.claude?.use)
    (async () => {
      const got = await load('models.js'),
        { connect } = await import('./live.js');
      if (await connect(engine, got.m.SOURCES)) {
        standIn = true;
        real();
        A.starters();
      }
    })();
  try {
    const r = await fetch(new URL('../evals/rag_results.json', import.meta.url).href);
    if (r.ok) rag = await r.json();
  } catch {}
  for (const u of ['../evals/results.json', '../../evals/results.json']) {
    try {
      const r = await fetch(new URL(u, import.meta.url).href);
      if (r.ok) {
        results = await r.json();
        real();
        break;
      }
    } catch {}
  }
})();
// Keeps what someone is typing when the page is replaced by a newer version of itself.
const typed = () => $('.je-input');
self.claude?.hot?.snapshot?.(() => ({ q: typed()?.value }));
self.claude?.hot?.ready?.(d => {
  if (d?.q && typed()) typed().value = d.q;
});
