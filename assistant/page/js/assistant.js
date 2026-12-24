// The assistant itself: the box to ask in, the card that shows what happens to a question, and the answer.
// mountAssistant(host, { engine, callModel, compact, site, title, sample, tries, onHue, onAnswer }) puts it into any element.
//   engine     what createEngine() gave, or a promise of it. Left out: it is started from ../engine/, with callModel.
//   compact    one narrow column and no title, for a tab or a side sheet
//   tries      the starter questions: [[words on the button, the question it asks], ...]
//   site       address in front of links to the portfolio ('' when it already sits inside it). Left out: names, no links
// Needs theme/css/base.css (the site has it as core/css/base.css) and css/assistant.css. Every class starts with je-.
import { $, $$, esc, el, calm, whenSeen } from '../theme/util.js';
import { icon } from '../theme/icons.js';
import { reading } from './reading.js';
import { path, took } from './path.js';

const num = n => Math.round(n).toLocaleString('en-US'),
  pause = ms => new Promise(r => setTimeout(r, ms));
const ORDER = ['gate', 'memory', 'written', 'worth', 'model', 'check'];
const HUE = {
  'coding agents': 'green',
  'trading ban search': 'amber',
  'form reader': 'blue',
  'handwriting reader': 'blue',
  'email sorter': 'coral',
  'id masking': 'pink',
  'bill reader': 'lime',
};
const TRY = [
  ['How do you read handwriting?', 'How do you read handwriting with AI?'],
  ['How does attention work?'],
  [
    'Could this help a hospital?',
    'Which of your projects would help a hospital?',
    'Which project comes first?',
    'Which project should I look at first?',
  ],
  ['What should I cook tonight?'],
]; // the third needs a model, so without one another question stands there
const SAMPLE = 'How did your AI agents write code?';
const ACT = {
  email: ['mail', 'Email me', '#/about'],
  linkedin: ['link', 'LinkedIn', '#/about'],
  resume: ['file', 'My resume', '#/about'],
};

// What it took, in plain words. Two parts: the short one in bold, and the reason. It says what really happened: a model that was asked is
// named, also when its answer was not shown.
function cost(a) {
  const free = a.sorted ? `Only ${a.sorted} was asked, to sort the question.` : 'No AI model was needed.',
    lost = (a.asked || []).filter(x => !x.used),
    whys = lost.map(x => `${x.name}: ${x.why}`).join('. ');
  if (a.by === 'model') {
    const m = a.model || { name: 'a model' },
      use = a.neurons
        ? `About ${num(Math.max(1, a.neurons))} ${Math.round(a.neurons) > 1 ? 'units' : 'unit'} of free model time.`
        : a.calls
          ? `One of today's 50 free outside calls.`
          : '';
    return [
      `Written by ${m.name}.`,
      `${use}${lost.length ? ` ${lost[0].name} was asked first, but ${lost[0].why}.` : ''}${m.standIn ? ' The real one is not connected yet, so this number is an estimate.' : ''}`,
    ];
  }
  if (a.by === 'memory') return ['Remembered from an earlier answer.', 'So no AI model was needed this time.'];
  if (lost.length)
    return [
      `${lost.map(x => x.name).join(' and ')} ${lost.length > 1 ? 'were' : 'was'} asked, but no answer was good enough to show.`,
      `${whys}.${['written', 'joined'].includes(a.by) ? ' So this is what was already written down.' : ''}`,
    ];
  if (a.alone) return ['No AI model could be reached.', a.by === 'unsure' ? 'So there is no good answer right now.' : 'This was already written down.'];
  if (/no model is connected/i.test(a.note || ''))
    return ['No AI model is connected here yet.', 'This was already written down.'];
  if (a.by === 'written') return [free, 'The answer was already written down.'];
  if (a.by === 'joined') return [free, 'It was put together from things already written down.'];
  if (a.by === 'care') return ['', ''];
  if (a.by === 'no') return [free, 'It was settled at the first check.'];
  if (a.by === 'unsure')
    return [a.sorted ? free : 'No AI model was asked.', 'The facts are not here, and it does not guess.'];
  return [free, ''];
}
export const costLine = cost;

export function mountAssistant(
  host,
  {
    engine,
    callModel,
    compact = false,
    site = null,
    title = 'Ask about my work, or about AI',
    say = 'It uses only as much AI as your question needs.',
    sample = SAMPLE,
    tries = TRY,
    onHue = () => {},
    onAnswer = () => {},
  } = {},
) {
  const id = `je-${Math.random().toString(36).slice(2, 7)}`;
  host.classList.add('je');
  host.toggleAttribute('data-compact', compact);
  host.innerHTML = `<div class="je-main">
      ${compact ? '' : `<div class="je-intro"><h1>${esc(title)}</h1><p>${esc(say)}</p></div>`}
      <form class="je-form" autocomplete="off"><label class="sr" for="${id}">Your question</label><input id="${id}" class="je-input" type="text" maxlength="400" enterkeyhint="send" placeholder="Type a question"><button type="submit" class="je-send" aria-label="Ask"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.500 11.500 12 5l6.500 6.500"/></svg></button></form>
      <div class="je-try"></div>
      <p class="je-q" hidden></p><div class="je-answer" aria-live="polite" hidden></div>
    </div>
    <section class="je-card" data-hue="green" aria-label="What happens to a question"><header><h2>What happens to your question</h2><p>A small model reads it first. Then six checks decide how much AI it needs.</p></header><div class="je-fold"><div class="je-pic"></div><ol class="je-rows"></ol></div>
      <button type="button" class="je-foot" aria-expanded="true"><i class="je-sum" aria-hidden="true">${ORDER.map(() => '<i></i>').join('')}</i><span><small></small><b></b></span>${icon('down')}</button></section>
    <div class="je-next" hidden></div>`;
  const card = $('.je-card', host),
    form = $('.je-form', host),
    input = $('.je-input', host),
    qBox = $('.je-q', host),
    aBox = $('.je-answer', host),
    next = $('.je-next', host),
    foot = $('.je-foot', host),
    footS = $('small', foot),
    footB = $('b', foot),
    sum = $$('.je-sum i', foot);
  const R = reading($('.je-pic', host)),
    P = path($('.je-rows', host), { extra: id => (id === 'worth' ? left() : '') });
  let E = null,
    run = 0,
    asked = 0,
    hue = 'green',
    gone = false;
  const wide = () => host.hasAttribute('data-wide'),
    fit = () => {
      const w = host.getBoundingClientRect().width || innerWidth;
      host.toggleAttribute('data-wide', !compact && w >= 860);
      host.toggleAttribute('data-tight', w < 1060);
      foot.disabled = wide() || host.dataset.asked == null;
    };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(host);
  const paint = h => {
    hue = h;
    card.dataset.hue = h;
    R.hue(h);
    onHue(h);
  };
  const fold = v => {
    card.toggleAttribute('data-folded', v);
    foot.setAttribute('aria-expanded', String(!v));
  };
  foot.onclick = () => {
    if (!wide()) fold(!card.hasAttribute('data-folded'));
  };
  const footer = (s, b) => {
    footS.textContent = s;
    footB.textContent = b;
  };

  // What is left of today's free allowance. One dot is 200 units.
  const left = () => {
    const d = E?.day?.();
    if (!d) return '';
    const n = d.neurons;
    return `<div class="je-left"><span style="--full:${((n.left / n.total) * 100).toFixed(1)}%"><i></i></span><p>${num(n.left)} of today's ${num(n.total)} free units are left, and ${d.calls.left} of ${d.calls.total} outside calls. They come back at 5:30 AM in India.</p></div>`;
  };

  const link = (href, inner, cls = '') =>
    site == null || !href
      ? `<span class="${cls}">${inner}</span>`
      : `<a class="${cls}" href="${esc(site + href)}">${inner}</a>`;
  const answerCard = (a, h) => {
    const [line, more] = cost(a),
      words = a.text.split(/\s+/),
      kind = a.quote
        ? ['file', `From ${a.sources[0].source === 'Wikipedia' ? '' : 'the '}${a.sources[0].source}`]
        : a.general
          ? ['brain', 'General AI knowledge']
          : ['written', 'memory', 'joined', 'model'].includes(a.by)
            ? ['file', 'From my resume']
            : null;
    const extra = [
      a.used &&
        link(
          a.used.href,
          `<span><b>${esc(a.used.label)}</b>${a.used.say ? `<small>${esc(a.used.say)}</small>` : ''}</span>${site != null && a.used.href ? icon('right') : ''}`,
          'je-used',
        ),
      a.lesson &&
        link(
          a.lesson.href,
          `<span><b>${esc(a.lesson.label)}</b><small>See it step by step</small></span>${site != null ? icon('right') : ''}`,
          'je-used',
        ),
    ].filter(Boolean);
    return el(`<article class="je-ans" data-hue="${h}" data-by="${a.by}">${kind ? `<p class="je-kind" data-general="${a.general ? 1 : 0}">${icon(kind[0])}${kind[1]}</p>` : ''}${a.title ? `<h2>${esc(a.title)}</h2>` : ''}<p class="je-text"><span class="sr">${esc(a.text)}</span><span aria-hidden="true">${words.map(w => `<i>${esc(w)}</i>`).join(' ')}</span></p>
      <div class="je-late"><div>${extra.length ? `<div class="je-uses">${extra.join('')}</div>` : ''}${a.note && !/no model is connected/i.test(a.note) ? `<p class="je-note">${esc(a.note)}</p>` : ''}
      ${
        a.go || (a.act?.length && site != null)
          ? `<p class="je-acts">${a.go ? link(a.go.href, esc(a.go.label), 'btn hue small') : ''}${
              site != null
                ? (a.act || [])
                    .filter(k => ACT[k])
                    .map(k => link(ACT[k][2], icon(ACT[k][0]) + ACT[k][1], 'btn soft small'))
                    .join('')
                : ''
            }</p>`
          : ''
      }
      ${a.cites?.length ? `<div class="je-src"><p>Based on</p><ul>${a.cites.map(c => `<li data-hue="${c.hue || 'blue'}">${link(c.href, `<i></i><span>${esc(c.label)}</span>`)}</li>`).join('')}</ul></div>` : ''}
      ${a.sources?.length ? `<div class="je-src je-web"><p>${a.by === 'model' || a.by === 'memory' ? 'Sources' : a.quote ? 'Quoted from' : 'Read more'}</p><ul>${a.sources.map(s => `<li data-hue="${h}"><a href="${esc(s.url)}" target="_blank" rel="noopener"><i></i><span>${esc(s.source)}: ${esc(s.label)}<small>${esc(s.licence)}</small></span></a></li>`).join('')}</ul></div>` : ''}<p class="je-cost"><b>${esc(line)}</b> ${esc(more)}</p></div></div></article>`);
  };
  async function show(a, mine, drafted) {
    const h = a.cites?.[0]?.hue || (a.by === 'no' ? 'amber' : hue),
      n = answerCard(a, h),
      W = $$('.je-text i', n),
      gap = drafted || calm ? 0 : Math.min(22, 1100 / W.length);
    W.forEach((w, i) => {
      if (gap) w.style.animationDelay = `${(i * gap).toFixed(0)}ms`;
      w.className = gap ? 'on' : 'on now';
    });
    aBox.hidden = false;
    aBox.replaceChildren(n);
    paint(h);
    if (!wide()) {
      fold(true);
      qBox.hidden = false;
    }
    if (gap) await pause(W.length * gap + 380);
    if (mine !== run) return;
    n.dataset.done = ''; // only now the small print: what it took and where it came from
    const again = a.by === 'model' && !a.model?.failed ? [`Ask the same again`] : [],
      L = (a.next || []).slice(0, 3 - again.length);
    next.hidden = !(L.length + again.length);
    next.innerHTML = `<p>Ask next</p>${L.map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}${again.length ? `<button type="button" data-q="${esc(qBox.textContent)}" data-again>${again[0]}</button>` : ''}`;
  }

  // The engine runs ahead at full speed. The card shows it at a pace a person can follow.
  async function play(q, { example = false } = {}) {
    const mine = ++run,
      line = [],
      steps = [];
    let wake = () => {},
      ended = false,
      answer = null,
      draft = null;
    const beat = asked > 3 ? 210 : 300;
    P.begin();
    R.put(q);
    sum.forEach(i => {
      i.dataset.state = 'wait';
    });
    fold(false);
    $('header h2', card).textContent = example ? 'What happens to a question' : 'What happens to your question';
    footer(example ? 'An example' : 'Your question', 'Slowed down so you can watch');
    (async () => {
      try {
        for await (const ev of E.ask(q, example ? { preview: true } : {})) {
          line.push(ev);
          wake();
        }
      } catch (e) {
        console.error(e);
        line.push({
          type: 'answer',
          by: 'unsure',
          at: 'gate',
          title: 'Something went wrong',
          text: 'That question broke something here. Please try another one.',
          cites: [],
          next: [],
          neurons: 0,
          calls: 0,
          ms: 0,
        });
      }
      ended = true;
      wake();
    })();
    if (!calm) await pause(example ? 700 : 260);
    while (true) {
      while (!line.length && !ended)
        await new Promise(r => {
          wake = r;
        });
      if (mine !== run || gone) return null;
      const ev = line.shift();
      if (!ev) break;
      if (ev.type === 'step') {
        steps.push(ev);
        if (ev.id === 'gate' && !ev.again) {
          const top = ev.look?.out?.[0]?.label?.toLowerCase();
          paint(ev.look?.hue || HUE[top] || (ev.state === 'stop' ? 'amber' : ev.look ? 'blue' : 'green'));
          if (ev.look) await R.look(ev.look, asked > 3 ? 1.5 : 1);
          else R.quiet('The small model was not needed', 'A plain rule settled it');
          if (mine !== run) return null;
        }
        await P.show(ev, beat);
        if (mine !== run) return null;
        sum[ORDER.indexOf(ev.id)].dataset.state = ev.state;
        if (ev.state === 'pass') P.working(ORDER[ORDER.indexOf(ev.id) + 1]);
      } else if (ev.type === 'token' && !example) {
        if (!draft) {
          draft = el(
            '<article class="je-ans" data-hue="blue"><p class="je-text je-draft" aria-hidden="true"></p></article>',
          );
          aBox.hidden = false;
          aBox.replaceChildren(draft);
        }
        $('.je-text', draft).textContent = ev.text;
      } else if (ev.type === 'answer') answer = ev;
    }
    if (!answer) return null;
    const n = P.end(answer.at, answer.by);
    footer(
      n === 6
        ? answer.by === 'model'
          ? 'Passed all six checks'
          : 'The last check said no'
        : `Settled at check ${n} of 6`,
      `It really took ${took(answer.ms)}`,
    );
    return { answer, mine, draft, steps };
  }
  async function ask(q) {
    q = String(q).trim().slice(0, 400);
    if (!q) return;
    asked++;
    run++;
    input.value = '';
    if (!wide()) input.blur();
    if (!E) await ready;
    if (gone) return;
    const open = () => {
      host.dataset.asked = '';
      fit();
      for (const c of ['.je-intro p', '.je-try', '.je-card header']) {
        const n = $(c, host);
        if (n) n.hidden = true;
      }
      qBox.textContent = q;
      qBox.hidden = !wide();
      aBox.hidden = next.hidden = true;
      aBox.replaceChildren();
    };
    if (!compact && wide() && asked === 1 && document.startViewTransition && !calm) {
      const v = document.startViewTransition(open);
      await v.updateCallbackDone.catch(() => {});
    } else open();
    const top = (wide() ? host : form).getBoundingClientRect().top;
    if (!compact && (top < -20 || top > innerHeight * 0.5))
      scrollTo({ top: Math.max(0, scrollY + top - 76), behavior: calm ? 'auto' : 'smooth' });
    host.setAttribute('aria-busy', 'true');
    const r = await play(q);
    if (!r) return;
    host.removeAttribute('aria-busy');
    await show(r.answer, r.mine, r.draft);
    onAnswer(r.answer, r.steps);
  }
  // The starter questions. One that needs a model has another in its place until a model is connected.
  const starters = () => {
    const live = !!E?.models?.().some(m => m.size !== 'own' && /ready|resting|asleep/.test(m.state));
    $('.je-try', host).innerHTML = tries
      .map(([t, q, t2, q2]) => {
        const [a, b] = t2 && !live ? [t2, q2] : [t, q || t];
        return `<button type="button" data-q="${esc(b)}">${esc(a)}</button>`;
      })
      .join('');
  };
  starters();
  form.onsubmit = e => {
    e.preventDefault();
    ask(input.value);
  };
  host.addEventListener('click', e => {
    const b = e.target.closest('[data-q]');
    if (b) ask(b.dataset.q);
  });

  const ready = (async () => {
    if (engine) E = await engine;
    else {
      const base = new URL('../engine/', import.meta.url).href;
      E = await (await import(base + 'index.js')).createEngine({ base, callModel });
    }
    host.dataset.ready = '';
    starters();
    return E;
  })();
  R.put(sample || '');
  if (sample) footer('An example', 'It plays once by itself');
  else footer('Ask something', 'Then watch how it is read');
  // One example plays by itself, once, when the card is in sight and nobody has asked anything yet.
  let offSeen = whenSeen(
    card,
    async v => {
      if (!v || asked || !sample) return;
      const stop = offSeen;
      offSeen = null;
      stop?.();
      await ready;
      await pause(calm ? 0 : 500);
      if (!asked && !gone) play(sample, { example: true });
    },
    0.15,
  );
  return {
    ask,
    starters,
    el: host,
    get engine() {
      return E;
    },
    ready,
    destroy() {
      gone = true;
      run++;
      offSeen?.();
      ro.disconnect();
      R.destroy();
      host.innerHTML = '';
      host.classList.remove('je');
    },
  };
}
