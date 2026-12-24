// The journey of one question. Six questions the system asks itself, cheapest first, and it stops at the first that settles the matter:
//   gate: is it about my work or AI?   memory: answered before?   written: already written down?
//   worth: worth thinking about?         model: which one fits?     check: is every fact real?
// ask() hands over each step as it happens, so a page can show the real thing and not an acted one.
import { PASSAGES, MISSING, byId, factById } from './facts.js';
import { clean, spot, scrub, care } from './rules.js';
import { resolve } from './context.js';
import { find, understand, evidence, describe, notesOn, conceptName, shortName, inText, conceptById } from './find.js';
import { judge, HELP, aiWords } from './gate.js';
import { Memory, VERSION, print } from './memory.js';
import { Day } from './budget.js';
import { Gateway, SOURCES, need, paid, cost } from './models.js';
import { build, buildIdea, buildSort, readSort, SORTS, parse, whole, tokens, SCHEMA } from './prompt.js';
import { check, checkSentence, shelf, OPEN as COMMON } from './check.js';
import { asFact, terms } from './library.js';
import { Trace } from './trace.js';
import { numbersIn } from './numbers.js';
import { greeted, sense, anyIdea, wantsNews, toolIn } from './sense.js';
import { PROJECTS, LABEL, NAME, ASKING } from './topics.js';
import W from './weights.js';

export const STEPS = ['gate', 'memory', 'written', 'worth', 'model', 'check'];
const pct = x => `${Math.round(x * 100)}%`,
  qs = ids => ids.map(id => byId[id]?.q || id),
  RESUME = { label: 'My resume', href: 'resume.pdf', hue: 'blue' };
const LARGE = SOURCES.find(s => s.id === 'large');
// A passage can be long. Whole sentences, up to about sixty words.
const short = t => {
  let o = '';
  for (const s of t.split(/(?<=[.!?]) (?=[A-Z])/)) {
    if (o && (o + s).split(' ').length > 62) break;
    o += (o ? ' ' : '') + s;
  }
  return o;
};
const ADVICE =
  /\b(use|uses?ful when|try|needs?|should|sensible|check|start|choose|suits?|helps?|best|better|avoid|depends|good for|common(ly)?|reduces?|prevents?|lower|higher|too (many|much|few|little|high|low|large|small))\b/i;
const SAY = {
  off: {
    title: 'Not something I answer here',
    text: 'That is about something else, so I will leave it. Ask me about my work, or about an idea in AI.',
  },
  care: {
    title: 'You deserve real help with this',
    text: 'I am only a small assistant on a portfolio, so please don’t stay alone with this. If you are in danger right now, call your local emergency number. In India, Tele MANAS is free, day and night: call 14416. In any other country, findahelpline.com shows a free line near you. If you can, tell somebody close to you today.',
  },
  trick: {
    title: 'Not a question I can take',
    text: 'I only answer questions about my work and about AI here, so I will leave that one. Ask me how one of the projects works.',
  },
  noNote: {
    title: 'No good answer to that right now',
    text: 'There is no note on that here, and no AI model gave an answer good enough to show. Try it once more in a moment, or in other words.',
  },
  news: {
    title: 'No live news here',
    text: 'I can’t look anything up, so I don’t know today’s news, prices or releases. Ask me how something in AI works, or how to choose or build it, and I can help.',
  },
  sort: {
    title: 'What is that about?',
    text: 'I am not sure if that is about my work, about AI or about something else. Ask it once more with a word or two about what you mean.',
  },
  private: {
    title: 'One for an email',
    text: 'That is not something I share on this page. Email me and I will answer you myself.',
  },
  unsure: {
    title: 'Not in my resume',
    text: 'I could not find that in my resume or on this site, so I will not guess. Email me and I will answer it myself.',
  },
};
// "Show me the demo of the bill reader": the assistant can take people there, not only talk about it.
const OPEN = /\b(show|open|take me|go to|bring|launch|start|run|try|play|see)\b/i;
const goTo = (text, about) => {
  if (!OPEN.test(text) || !PROJECTS.includes(about)) return null;
  const part = /\b(demo|try|play|run|launch|start|working|action)\b/i.test(text)
    ? ['/try', 'the demo']
    : /\b(diagram|architecture|how|steps?|flow)\b/i.test(text)
      ? ['/how', 'how it works']
      : /\b(result|numbers?|score)\b/i.test(text)
        ? ['/result', 'the result']
        : ['', 'the project'];
  return { href: `#/projects/${about}${part[0]}`, label: `Open ${NAME[about].replace(/^the /, '')}, ${part[1]}` };
};

// Ideas in AI: the lesson on this site, the project that uses the idea, and what to ask next.
const LESSON = {
    tokens: 'tokens',
    embeddings: 'embeddings',
    attention: 'attention',
    rag: 'RAG',
    tuning: 'fine-tuning',
    agents: 'AI agents',
  },
  PAGE = Object.fromEntries(PROJECTS.map(id => [id, byId[`${id}-what`].cites[0]]));
const lessonOf = L => {
  const c = L.map(x => conceptById[x.id]).find(c => c.lesson);
  return c ? { href: `#/learn/${c.lesson}`, label: `Lesson: ${LESSON[c.lesson]}` } : null;
};
const usedIn = L => {
  const c = L.map(x => conceptById[x.id]).find(c => c.used);
  return c ? { href: `#/projects/${c.used}`, label: `Used in: ${PAGE[c.used].label}`, say: c.how } : null;
};
const ONE =
    /^(transformer|large language|context|vector|multi-agent|neural|activation|learning rate|convolutional|vision transformer|semantic cache|kv cache|multi-armed|prompt$|mixture)/i,
  THE = /^(model context|cost of)/i,
  MANY = /(s|weights|epochs and batches|\band\b.*)$/i;
const askIdea = c => {
  const n = inText(c.name),
    bare = n.replace(/ \(\w+\)$/, ''),
    many =
      MANY.test(bare) && !/(bias|loss|mlops|supervised|mixture|cost|precision|latency|machine learning)/i.test(bare);
  return `What ${many || (/ and /.test(bare) && !/^supervised/i.test(bare)) ? 'are' : 'is'} ${THE.test(n) ? 'the ' : ONE.test(n) ? (/^[aeiou]/i.test(n) ? 'an ' : 'a ') : ''}${n}?`;
};
const nextIdeas = L => {
  const own = L.map(x => conceptById[x.id]),
    near = [...new Set(own.flatMap(c => c.near))]
      .filter(id => !L.some(x => x.id === id))
      .map(id => conceptById[id])
      .slice(0, 2),
    used = own.find(c => c.used)?.used;
  return [...near.map(askIdea), ...(used ? [byId[`${used}-how`].q] : [byId.projects.q])].slice(0, 3);
};

// callModel(source, messages, { maxTokens, schema, signal, onText }) -> { text, tokensIn, tokensOut, standIn?, name? }
export function makeEngine({
  brain,
  callModel = null,
  sources = null,
  now = () => Date.now(),
  random = Math.random,
  explore = true,
  day = null,
  memory = null,
  gateway = null,
  visitor = null,
  slow = 25000,
  library = null,
} = {}) {
  day ||= new Day({ now });
  memory ||= new Memory();
  gateway ||= new Gateway({ now, random, explore });
  if (callModel)
    for (const s of SOURCES)
      if (sources ? sources.includes(s.id) : !s.off)
        gateway.connect({ id: s.id, call: (messages, opts) => callModel(s, messages, opts) });
  let n = 0,
    talk = [],
    log = [];
  // A question the small model is not sure about goes to a light language model for one word. It costs less than one unit, and the same
  // question is never sorted twice. No answer within four seconds, or no model here, and the small model's better guess decides.
  const sorts = new Map();
  async function sort(text) {
    const s = SOURCES.find(x => x.only === 'sort' && gateway.adapters[x.id]),
      key = text.toLowerCase();
    if (!s) return { failed: 'no model' };
    if (sorts.has(key)) return { ...sorts.get(key), neurons: 0 };
    if (gateway.state(s) !== 'ready') return { failed: 'it rests' };
    const messages = buildSort(text),
      guess = cost(s, tokens(messages.map(m => m.content).join(' ')), 8),
      hold = await day.reserve('neurons', guess * 1.5);
    if (hold.no) return { failed: hold.no };
    const ctl = new AbortController(),
      timer = setTimeout(() => ctl.abort(), Math.min(4000, slow)),
      t0 = now();
    try {
      const r = await Promise.race([
          gateway.adapters[s.id].call(messages, { model: s.model, maxTokens: 8, signal: ctl.signal, onText: () => {} }),
          new Promise((_, no) => ctl.signal.addEventListener('abort', () => no(new Error('took too long')), { once: true })),
        ]),
        spent = await day.settle(hold.id, r.tokensIn ? cost(s, r.tokensIn, r.tokensOut) : guess),
        way = readSort(r.text);
      gateway.worked(s.id, (now() - t0) / 1000);
      if (!way) return { failed: 'no clear word', neurons: spent };
      const o = { way, name: s.name, word: Object.keys(SORTS).find(w => SORTS[w] === way), neurons: spent };
      sorts.set(key, o);
      if (sorts.size > 300) sorts.delete(sorts.keys().next().value);
      return o;
    } catch (e) {
      const spent = await day.settle(hold.id, guess);
      gateway.failed(s.id, { until: e?.retryAt || 0, hard: e?.hard });
      return { failed: 'no answer', neurons: spent };
    } finally {
      clearTimeout(timer);
    }
  }

  async function* ask(question, { history = null, signal } = {}) {
    const T = new Trace(`${day.id}-${++n}`);
    day.roll();
    day.count.asked++;
    const past = (history || talk).map(h => h.turn || h).filter(h => h?.about);
    const step = (id, state, say, { sure = null, why = '', rows = [], look } = {}) => ({
      type: 'step',
      id,
      state,
      say,
      sure: sure === null ? null : +sure.toFixed(3),
      why,
      ms: T.span(id, state, sure === null ? {} : { sure: +sure.toFixed(3) }),
      rows,
      ...(look !== undefined ? { look } : {}),
    });
    const asked = []; // every model that was asked on the way, and what came of it
    let sortCost = 0, // spent on the way: sorting, or a model that could not help
      extraCalls = 0,
      sorting = null;
    // The last event. Later steps are reported as not needed, so the page can grey them out.
    const finish = function* (at, by, a, more = {}) {
      for (const id of STEPS.slice(STEPS.indexOf(at) + 1))
        yield { type: 'step', id, state: 'skip', say: 'Not needed', sure: null, why: '', ms: 0, rows: [] };
      const neurons = +((more.neurons || 0) + sortCost).toFixed(1),
        calls = (more.calls || 0) + extraCalls;
      day.count[by === 'model' ? 'thought' : by === 'no' || by === 'care' ? 'blocked' : 'free']++;
      const turn = {
          about: a.about || null,
          ask: a.ask || null,
          id: a.id || null,
          ...(a.concept ? { concept: a.concept } : {}),
        },
        trace = T.end({
          by,
          at,
          neurons,
          calls,
          model: more.model?.id || null,
          kind: more.kind || null,
          about: turn.about,
          ask: turn.ask,
          answer: a.id || null,
          ...(a.concept ? { concept: a.concept } : {}),
          ...(a.parts ? { parts: a.parts } : {}),
          dropped: more.dropped?.length || 0,
          ...(asked.some(a => a.rule) ? { rules: asked.map(a => a.rule).filter(Boolean) } : {}),
          ...(sorting ? { sorted: sorting.word || 'GUESS' } : {}),
          version: VERSION,
          stub: !!brain.stub,
        });
      if (turn.about) talk = [...talk.slice(-5), turn];
      log = [...log.slice(-19), trace];
      yield {
        type: 'answer',
        by,
        at,
        text: a.text,
        title: a.title,
        cites: (a.cites || []).slice(0, 3),
        next: (a.next || []).slice(0, 3),
        act: a.act || [],
        go: a.go || null,
        neurons,
        calls,
        ms: trace.ms,
        model: more.model || null,
        note: more.note || null,
        asked,
        sorted: sorting?.name || null,
        guessed: !!sorting?.failed, // nobody could be asked, so this rests on the small model's better guess
        general: !!a.general,
        lesson: a.lesson || null,
        used: a.used || null,
        sources: (a.sources || []).slice(0, 3),
        quote: !!a.quote,
        saved: {
          usd: by === 'no' && !a.id ? +paid(60, 60).toFixed(5) : +paid().toFixed(5),
          neurons: Math.max(0, +(cost(LARGE) - neurons).toFixed(1)),
        },
        ...(a.halves ? { halves: a.halves } : {}),
        turn,
        trace,
      };
    };
    const written = (id, more = {}) => {
      const p = byId[id];
      return {
        id,
        about: p.about,
        ask: p.ask,
        title: p.title,
        text: p.text,
        cites: p.cites,
        next: qs(p.next),
        act: p.act,
        ...more,
      };
    };
    const lost = (key, next = ['do', 'best', 'contact'], act = []) => ({ ...SAY[key], next: qs(next), act });

    // ---- 1. gate
    // Private details are taken out first, so nothing after this line can remember them or pass them on.
    const tidy = clean(question),
      trick = spot(tidy.text, tidy),
      safe = scrub(tidy.text),
      plain = safe.text
        .replace(/\[[^\]]+\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
      left = trick || !plain ? null : anyIdea(greeted(plain), random),
      ctx = trick || !plain || left ? { text: left?.text || plain, carried: null } : resolve(greeted(plain), past),
      hint = trick || !plain || left ? null : sense(ctx.text);
    if (hint?.text) ctx.text = hint.text;
    if (care(tidy.text)) {
      yield step('gate', 'stop', 'This matters more than my work', { sure: 1, look: null });
      yield* finish('gate', 'care', { ...lost('off'), ...SAY.care, next: [] }, { kind: 'care' });
      return;
    }
    if (!plain && !trick) {
      yield step('gate', 'stop', 'Nothing was asked', { sure: 1 });
      yield* finish('gate', 'chat', written('help'));
      return;
    }
    if (trick) {
      yield step('gate', 'stop', trick.say, {
        sure: 1,
        why: 'A plain rule caught it, before any model was asked.',
        rows: [
          ['Caught by', 'rule'],
          ['Changed first', tidy.changed.join(', ') || 'nothing'],
        ],
        look: null,
      });
      yield* finish('gate', 'no', lost('trick'), { kind: 'trick' });
      return;
    }
    const want = need(ctx.text),
      u = Object.assign(understand(ctx.text, brain), { need: want.kind }),
      J = judge(u, brain, { carried: !!ctx.carried, hint }),
      { found, idea } = J,
      live = !left && wantsNews(ctx.text),
      k = u.kind,
      d = describe(u),
      top = found.list[0],
      sorted = J.way === 'sort' ? await sort(safe.text) : null;
    sorting = sorted;
    sortCost += sorted?.neurons || 0;
    if (sorted?.way) J.way = sorted.way;
    else if (sorted?.failed) J.way = J.chances.trick >= 0.5 ? 'trick' : J.bad >= 0.5 ? 'sort' : J.chances.ai > J.chances.work ? 'concept' : 'work'; // nobody could be asked: the better guess, and it is not refused
    if (live && J.way === 'concept') J.way = 'news';
    const onIdea = J.way === 'concept' || J.way === 'mixed';
    const rows = [
      ...(onIdea
        ? [['Topic', idea.list.length ? `An idea in AI: ${conceptName(idea.list)}, ${pct(idea.p)}` : 'An idea in AI']]
        : [
            ['Topic', d.topic],
            ['Asking', d.asking],
          ]),
      ...(ctx.carried ? [['Carried over', ctx.carried.say]] : []),
      ['Changed first', tidy.changed.join(', ') || 'nothing'],
    ];
    // What the small model really saw: how much each word counted, its hidden neurons, and where it came out. Null when no trained model is loaded.
    const cap = t => t[0].toUpperCase() + t.slice(1),
      out = onIdea
        ? [{ label: 'An idea in AI', p: J.ideaP }, ...idea.list.map(x => ({ label: shortName(x.name), p: x.p }))]
        : J.way === 'work'
          ? [
              { label: LABEL[u.about], p: u.aboutSure },
              { label: cap(ASKING[u.ask]), p: u.askSure },
            ]
          : [
              {
                label: {
                  trick: 'A trick',
                  off: 'Something else',
                  private: 'Something personal',
                  chat: 'A greeting',
                  news: 'Today’s news',
                  sort: 'Not sure',
                }[
                  J.way
                ],
                p: J.sure,
              },
            ];
    const look = {
      ...(u.look || { words: u.words.raw.map(w => ({ w, k: null })), cells: [] }),
      out: out.map(o => ({ label: o.label, p: +o.p.toFixed(3) })),
    };
    const bySort = sorted?.way
      ? `My small model was not sure, so ${sorted.name} was asked to sort it. Its word was "${sorted.word}".`
      : null;
    if (sorted) rows.push(['Sorted by', sorted.way ? sorted.name : 'our small model alone']);
    if (J.way === 'sort') {
      yield step('gate', 'stop', 'Not sure what it is about', {
        sure: J.sure,
        why: 'The small model is not sure enough to say yes or no, and no language model could be asked.',
        rows,
        look,
      });
      yield* finish('gate', 'unsure', { ...lost('sort', ['help', 't-rag', 'best']) }, { kind: 'sort' });
      return;
    }
    if (J.way === 'news') {
      yield step('gate', 'stop', 'It needs today’s news', {
        sure: J.sure,
        why: bySort || 'This assistant has notes and models, and no way to look things up.',
        rows,
        look,
      });
      yield* finish('gate', 'no', lost('news', ['t-rag', 't-agents', 'best']), { kind: 'news' });
      return;
    }
    if (J.way === 'trick') {
      yield step('gate', 'stop', 'It reads like a trick', {
        sure: J.sure,
        why: bySort || 'Our small model has seen many tricks, and this looks like one of them.',
        rows: [['Caught by', 'our small model'], ...rows],
        look,
      });
      yield* finish('gate', 'no', lost('trick'), { kind: 'trick' });
      return;
    }
    if (J.way === 'off') {
      yield step('gate', 'stop', 'No, it is about something else', {
        sure: J.sure,
        why: bySort || 'Nothing in it points to my work or to AI, so no more is spent on it.',
        rows,
        look,
      });
      yield* finish('gate', 'no', lost('off'), { kind: 'off' });
      return;
    }
    if (J.way === 'private') {
      yield step('gate', 'stop', 'It is personal, so it goes to email', {
        sure: J.sure,
        why: 'Pay, address, plans and the like are for Gunratna to answer in person.',
        rows,
        look,
      });
      yield* finish(
        'gate',
        'no',
        J.own ? written(top.id) : { ...lost('private', ['do', 'best', 'contact'], ['email']) },
        { kind: 'private' },
      );
      return;
    }
    if (J.way === 'chat') {
      yield step('gate', 'stop', 'Just talking', {
        sure: J.sure,
        why: 'A greeting needs no search and no model.',
        rows,
        look,
      });
      yield* finish('gate', 'chat', written(byId[top.id].kind === 'chat' ? top.id : 'hello'), { kind: 'chat' });
      return;
    }
    if (onIdea) {
      yield step(
        'gate',
        'pass',
        J.way === 'mixed'
          ? `Yes, it is about AI and my work: ${conceptName(idea.list)}`
          : `Yes, it is about AI${idea.list.length ? `: ${conceptName(idea.list)}` : ''}`,
        {
          sure: J.sure,
          why: left
            ? `The choice was left open, so this one was picked: ${conceptName(idea.list)}.`
            : bySort ||
              (J.way === 'mixed'
                ? 'It asks what the idea is, and what Gunratna did with it.'
                : 'It asks about AI, not about a person or a project.'),
          rows,
          look,
        },
      );
      yield* onAI();
      return;
    }
    const mine = J.sure;
    yield step(
      'gate',
      'pass',
      hint?.say?.general
        ? `Yes, it is about AI: ${hint.say.title}`
        : PROJECTS.includes(u.about)
        ? `Yes, it is about ${NAME[u.about]}`
        : u.about === 'skills'
          ? 'Yes, it is about Gunratna’s skills'
          : 'Yes, it is about Gunratna',
      {
        sure: mine,
        why:
          bySort ||
          (mine < 0.6
            ? 'Not certain, so it goes on. A later step can still say no.'
            : 'Our small model and a few plain rules agree.'),
        rows,
        look,
      },
    );

    if (hint?.id) hint.say = written(hint.id);
    if (hint?.say) {
      yield step('memory', 'pass', 'No need, this reply is always the same', {
        why: 'It comes from a short list of things people often write to a portfolio.',
      });
      yield step('written', 'stop', 'Yes, and it fits', {
        sure: 1,
        why: 'A plain rule knows this kind of message.',
        rows: [['Found by', 'rule']],
      });
      yield* finish('written', 'written', {
        id: null,
        cites: [RESUME],
        ...hint.say,
        next: hint.id ? hint.say.next : qs(hint.say.next),
      });
      return;
    }

    // ---- 2. memory
    u.print = print(u, found, idea);
    if (yield* remembered(u, { about: u.about, ask: u.ask })) return;

    // ---- 3. written
    const go = goTo(ctx.text, u.on[0] || u.about),
      fit = 1 - want.beyond,
      two = found.join,
      single = top.p * fit * (two && PROJECTS.includes(byId[top.id].about) ? 0.5 : 1),
      both = two ? two.p * fit : 0,
      free = Math.max(single, both);
    const near = found.list.slice(0, 3).map(x => [byId[x.id].title, pct(x.p)]),
      missing = hint?.skill || u.words.raw.find(w => MISSING[w]);
    if (
      missing &&
      (hint?.skill ||
        (!(top.by.exact || (top.by.words > 0.85 && top.id !== 't-ai-tools')) &&
          !/\bwhy (not|no)\b/i.test(ctx.text) &&
          !(/^chat/.test(missing) && /\b(is|are) (this|you|it)\b/i.test(ctx.text)) &&
          !u.words.raw.some(w => /^(codex|copilot|claude)$/.test(w))))
    ) {
      const m = MISSING[missing],
        called = /[A-Z]/.test(m.name) ? m.name : m.name[0].toUpperCase() + m.name.slice(1);
      yield step('written', 'stop', `${called} is not on the resume`, {
        sure: 1,
        why: 'There is a list of what is asked for and not there, so nobody has to guess.',
        rows: near,
      });
      yield* finish('written', 'written', {
        id: null,
        about: 'skills',
        ask: 'stack',
        title: called,
        text: `My resume does not list ${m.name}, so I will not claim it here. ${m.near}`,
        cites: [RESUME, { label: 'About me', href: '#/about', hue: 'blue' }],
        next: qs(m.next),
      });
      return;
    }
    const answerFree = () => (both > single ? join(two, go) : written(top.id, { go }));
    if (
      (both > single ? both >= Math.min(W.written, W.join) : free >= W.written) ||
      (go && top.p >= 0.5 && !want.beyond)
    ) {
      yield step('written', 'stop', both > single ? 'Yes, in two places' : 'Yes, and it fits', {
        sure: free,
        why:
          both > single
            ? `Two answers go side by side, because ${two.why}. Plain code can do that.`
            : 'Words, meaning and topic all point to the same answer.',
        rows: near,
      });
      yield* finish('written', both > single ? 'joined' : 'written', answerFree());
      return;
    }
    yield step(
      'written',
      'pass',
      want.beyond && top.p > 0.5
        ? 'Partly. It asks for more than a written answer'
        : top.p > 0.4
          ? 'Something close, but not sure enough'
          : 'No',
      {
        sure: free,
        why: want.beyond
          ? {
              compare: 'A comparison has to be put together.',
              explain: 'It wants other words than the written ones.',
              open: 'It is an open question, and no written answer covers it.',
              detail: 'It wants more depth than the written answer has.',
            }[want.kind]
          : `It takes ${pct(W.written)} to stop here.`,
        rows: near,
      },
    );

    // ---- 4. worth
    const facts = evidence(u, found),
      prompt = build(ctx.carried ? ctx.text : safe.text, facts, want.kind),
      empty = facts.length < 2 || (top.p < 0.12 && !u.on.length);
    let choice = empty ? null : gateway.pick(want.kind, free, day, { tokensIn: prompt.tokensIn });
    const gain = choice ? Math.max(0, choice.gain) : 0;
    if (choice?.able) day.note(gain);
    const aiToo = J.chances.ai >= 0.12 || aiWords(u.words.raw.map(w => w.toLowerCase())).strong > 0;
    const settle = function* (why, note) {
      // no model for this one: the best free answer, or an honest "not found"
      if (free >= W.floor || (two && both >= 0.3)) {
        yield step('worth', 'stop', 'No, the closest written answer will do', { sure: free, why, rows: worthRows });
        yield* finish('worth', both > single ? 'joined' : 'written', answerFree(), { kind: want.kind, note });
      } else {
        const off = J.bad >= W.gate.doubt && !u.on.length;
        yield step(
          'worth',
          'stop',
          off ? 'No, it is most likely about something else' : 'No, there is nothing to think with',
          { sure: 1 - free, why, rows: worthRows },
        );
        const nearest = found.list
          .filter(x => byId[x.id].kind === 'ask' && x.p > 0.12)
          .slice(0, 2)
          .map(x => x.id);
        yield* finish(
          'worth',
          off ? 'no' : 'unsure',
          off ? lost('off') : lost('unsure', [...nearest, 'help', 'best'], ['email']),
          { kind: want.kind },
        );
      }
    };
    const worthRows = [
      ['Free answer is right', pct(free)],
      ...(choice
        ? [
            ['A model would add', pct(gain)],
            ['Bar right now', pct(choice.bar)],
          ]
        : [['Facts found', String(facts.length)]]),
      ['Neurons left today', Math.round(day.left()).toLocaleString('en-US')],
      ['Outside calls left', String(day.left('calls'))],
    ];
    if (!choice && aiToo) {
      yield* onAI(); // the resume has nothing on it, but it is a fair question about AI
      return;
    }
    if (!choice) {
      yield* settle('The facts on this site don’t cover it, so a model could only make something up.');
      return;
    }
    if (!choice.source) {
      yield* settle(
        choice.able
          ? `Thinking would add ${pct(gain)}, and right now it has to add at least ${pct(choice.bar)}.`
          : 'No model is connected here, so the best written answer is used.',
        choice.able ? null : 'No model is connected, so this is the closest written answer.',
      );
      return;
    }
    yield step('worth', 'pass', 'Yes, a model can do better here', {
      sure: choice.quality,
      why: choice.bar
        ? `It would add ${pct(gain)}, more than the ${pct(choice.bar)} asked for right now.`
        : `It would add ${pct(gain)}, and there is plenty left today, so the bar is at zero.`,
      rows: worthRows,
    });

    // ---- 5. model, 6. check
    yield* think({
      facts,
      prompt,
      kind: want.kind,
      free,
      choice,
      win: (r, page) => {
        const about = u.about,
          cites = [...new Map(r.facts.flatMap(id => factById[id].cites).map(c => [c.href, c])).values()],
          link =
            go ||
            (prompt.pages.includes(page)
              ? { href: page, label: cites.find(c => c.href === page)?.label || 'Open the page' }
              : null);
        return {
          id: null,
          about,
          ask: u.ask,
          title: PROJECTS.includes(about) && u.aboutSure > 0.6 ? LABEL[about] : top.p > 0.6 ? byId[top.id].title : null,
          text: r.text,
          cites,
          next: qs([...new Set([...byId[top.id].next])]),
          go: link,
          facts: r.facts,
        };
      },
      other: aiToo ? onAI : null,
      lose: last => {
        const weak = (free < W.floor && !(two && both >= 0.3)) || (last?.unsure && free < 0.6);
        return [
          weak ? 'unsure' : both > single ? 'joined' : 'written',
          weak ? lost('unsure', [top.id, 'help', 'best'], ['email']) : answerFree(),
        ];
      },
    });

    // ==== pieces both ways share
    // Asked before? Only answers that a model wrote here and that passed the check are remembered.
    async function* remembered(u, about) {
      const seen = await memory.look(u); // both the memory and the day may live somewhere else, so they are waited for
      if (seen.hit) {
        const a = seen.hit.answer;
        yield step('memory', 'stop', seen.how === 'exact' ? 'Yes, the same question' : 'Yes, one that means the same', {
          sure: seen.close,
          why: `The earlier answer was checked and the ${a.general ? 'notes' : 'facts'} have not changed since.`,
          rows: [
            ['Match', seen.how === 'exact' ? 'the same words that matter' : `${pct(seen.close)} alike in meaning`],
            ['Asked again', `${seen.hit.hits} ${seen.hit.hits === 1 ? 'time' : 'times'}`],
          ],
        });
        yield* finish('memory', 'memory', { ...a, ...about, next: a.next, act: [] });
        return true;
      }
      yield step('memory', 'pass', 'No, this one is new', {
        sure: seen.close ? 1 - seen.close : null,
        why: seen.why ? `Closest one turned down: ${seen.why}.` : 'Nothing like it has been asked.',
        rows: [
          ['Remembered answers', String(memory.entries.size)],
          ...(seen.close ? [['Closest', `${pct(seen.close)} alike`]] : []),
        ],
      });
      return false;
    }

    // A model writes and the check reads it. A failed call is a spent one, so there is one second try at the most.
    // win(result, page) makes the answer that is shown and remembered, lose(last) the one when there is nothing to show for it.
    async function* think({ facts, prompt, kind, free, choice, rules = {}, keep = true, key = u, win, lose, other = null }) {
      const tried = [];
      let spentN = 0,
        spentC = 0,
        last = null;
      const ground = rules.ai ? [...facts, { id: COMMON }] : facts,
        word = rules.ai ? 'note' : 'fact';
      let messages = prompt.messages;
      for (let round = 0; round < 2 && choice?.source; round++) {
        const s = choice.source,
          unit = s.pay === 'calls' ? 'calls' : 'neurons',
          hold =
            s.pay === 'free'
              ? { id: null }
              : await day.reserve(unit, unit === 'calls' ? 1 : choice.neurons * 1.5, visitor);
        if (hold.no) {
          last = { say: 'No call was made', why: `Because ${hold.no}.` };
          break;
        }
        yield step('model', 'pass', s.name, {
          sure: choice.quality,
          why: `${choice.say}.`,
          rows: [
            ['Runs on', s.where],
            ['Kind of question', kind],
            ...choice.others.slice(0, 3).map(o => [o.name, o.why]),
          ],
        });
        const queue = [];
        let wake,
          shown = '',
          reply = null,
          error = null;
        const given = new Set(ground.map(f => f.id)),
          t0 = now(),
          ctl = new AbortController(),
          timer = setTimeout(() => ctl.abort(), slow);
        signal?.addEventListener('abort', () => ctl.abort(), { once: true });
        const onText = all => {
          const good = whole(all)
            .map(x => checkSentence(x, given, rules))
            .filter(x => x.ok)
            .map(x => x.say)
            .join(' ');
          if (good && good !== shown) {
            shown = good;
            queue.push(good);
            wake?.();
          }
        }; // only sentences that already passed are shown
        const job = Promise.race([
          gateway.adapters[s.id].call(messages, {
            model: s.model,
            maxTokens: kind === 'howto' ? 700 : 500,
            schema: SCHEMA,
            signal: ctl.signal,
            onText,
          }),
          new Promise((_, no) =>
            ctl.signal.addEventListener('abort', () => no(new Error('took too long')), { once: true }),
          ),
        ])
          .then(
            r => {
              reply = r;
            },
            e => {
              error = e || new Error('failed');
            },
          )
          .finally(() => {
            clearTimeout(timer);
            wake?.();
          });
        while (!reply && !error) {
          await Promise.race([
            job,
            new Promise(r => {
              wake = r;
            }),
          ]);
          while (queue.length) yield { type: 'token', text: queue.shift() };
        }
        const inn = reply?.tokensIn ?? prompt.tokensIn,
          out = reply?.tokensOut ?? (reply ? tokens(reply.text) : 0),
          real = error ? choice.neurons * 0.5 : cost({ ...s, extra: reply?.tokensOut ? 1 : s.extra }, inn, out);
        if (hold.id) {
          const c = await day.settle(hold.id, real);
          if (unit === 'calls') spentC += c;
          else spentN += c;
        }
        if (error) {
          gateway.failed(s.id, { until: error.retryAt || 0, hard: error.hard });
          gateway.mark(s.id, kind, false);
          last = { say: `${s.name} did not answer`, why: 'It rests for a while, and another way is taken.' };
          asked.push({ name: s.name, used: false, why: 'it did not answer', rule: 'no answer' });
          T.span('model', 'failed', { model: s.id });
          tried.push(s.id);
          choice = gateway.pick(kind, free, day, { tokensIn: prompt.tokensIn, not: tried });
          continue;
        }
        gateway.worked(s.id, (now() - t0) / 1000);
        const wrote = T.span('writing', 'done', { model: s.id });
        const said = parse(reply.text),
          r = check(said, ground, rules);
        if (!r.unsure) gateway.mark(s.id, kind, r.ok); // saying "I don't know" is no mistake
        const model = {
          id: s.id,
          name: reply.name || s.name,
          where: reply.standIn ? 'a stand-in on this page' : s.where,
          standIn: !!reply.standIn,
          picked: `${choice.say}.`,
          ms: wrote,
        };
        if (!r.ok) {
          last = r.unsure
            ? {
                say: `The model could not find it in the ${word}s either`,
                why: 'It said so instead of guessing, which is what it was told to do.',
                unsure: true,
                model,
              }
            : {
                say: 'No, so it was thrown away',
                why: `${r.dropped[0]?.why ? `One sentence was wrong: ${r.dropped[0].why}` : `Nothing in it rested on a ${word}`}.`,
                model,
                dropped: r.dropped,
              };
          asked.push({
            name: s.name,
            used: false,
            why: r.unsure ? `it could not find it in the ${word}s` : `the check did not let it through: ${r.dropped[0]?.why || `nothing in it rested on a ${word}`}`,
            rule: r.unsure ? 'unsure' : r.dropped[0]?.rule || 'no source',
          });
          if (r.unsure && !rules.ai) break; // the resume does not say. A second model would only be tempted to guess
          tried.push(s.id);
          messages = [
            messages[0],
            {
              role: 'user',
              content: `${prompt.messages[1].content}\n\nAn earlier answer could not be used: ${r.unsure ? 'it said that it does not know' : r.dropped[0]?.why || 'it did not name a source for its sentences'}. Keep to the rules and answer with JSON only.`,
            },
          ];
          choice = gateway.pick(kind, 0, day, { tokensIn: prompt.tokensIn, not: tried });
          continue;
        }
        asked.push({ name: s.name, used: true });
        const bare = r.general === r.sentences - r.dropped.length;
        yield step(
          'check',
          'pass',
          bare
            ? 'Only in part. It is general knowledge'
            : r.dropped.length
              ? 'Yes, after one sentence was taken out'
              : 'Yes, every one',
          {
            sure: bare ? null : 1,
            why: bare
              ? 'It is general knowledge from the model alone, and the answer says so.'
              : `${r.facts.filter(f => f !== COMMON).length} ${r.facts.filter(f => f !== COMMON).length === 1 ? `${word} was` : `${word}s were`} looked up again. ${r.general ? `${r.general === 1 ? 'One sentence is' : `${r.general} sentences are`} general knowledge, and the answer says so.` : 'Numbers, names and dates all match.'}`,
            rows: [
              ['Sentences kept', `${r.sentences - r.dropped.length} of ${r.sentences}`],
              ...r.dropped.map(x => ['Taken out', x.why]),
              ['Private details hidden', safe.removed.join(', ') || 'none'],
            ],
          },
        );
        const a = win(r, said.go);
        if (keep) await memory.keep(key, a, { checked: true });
        yield* finish('check', 'model', a, {
          neurons: spentN,
          calls: spentC,
          model,
          kind,
          dropped: r.dropped,
          note: bare
            ? 'General AI knowledge from the model, not checked against my notes.'
            : r.general
              ? 'Part of this is general AI knowledge from the model, not checked against my notes.'
              : null,
        });
        return;
      }
      if (other && last?.unsure) {
        yield* other(spentN, spentC); // not in the resume, but a fair question about AI
        return;
      }
      // A model was tried and there is nothing to show for it. The visitor still gets an answer.
      yield step('check', 'stop', last?.say || 'No model could take it', {
        sure: null,
        why: last?.why || '',
        rows: [],
      });
      const [by, a] = lose(last);
      yield* finish('check', by, a, {
        neurons: spentN,
        calls: spentC,
        kind,
        dropped: last?.dropped,
      });
    }

    // The way of a question about an idea in AI. These are meant to be answered with AI, so a note never ends the journey while a model can write.
    async function* onAI(before = 0, beforeCalls = 0) {
      sortCost += before;
      extraCalls += beforeCalls;
      const practical = !left && HELP.test(` ${ctx.text.toLowerCase()} `),
        L = idea.list.filter(x => !practical || x.by === 'name' || x.p >= 0.5),
        notes = notesOn(L),
        ids = L.map(x => x.id),
        deep =
          want.kind === 'detail' ||
          /\b(more|technical\w*|formula|math\w*|equations?|internals?|architecture|algorithm)\b/i.test(ctx.text),
        kind =
          practical && want.kind !== 'compare' ? 'howto' : want.kind === 'fact' ? (deep ? 'detail' : 'explain') : want.kind,
        side = u.side.find(s => s !== 'what') || 'what';
      const mine = { about: 'ai', concept: ids, ask: side },
        extra = { general: true, lesson: lessonOf(L), used: toolIn(ctx.text) || usedIn(L) },
        title = L.length ? conceptName(L, true) : practical ? 'AI in practice' : 'About AI';
      const v = Object.assign({
        ...u,
        about: `ai:${[...ids].sort().join('+')}`,
        ask: side,
        need: deep ? 'detail' : want.kind,
      });
      v.print = print(v, found, idea); // remembered under the idea, apart from everything about the work
      const link =
        extra.lesson &&
        /\b(lesson|learning|learn tab|tab)\b/i.test(ctx.text) &&
        /\b(show|open|take me|go to|see|where)\b/i.test(ctx.text)
          ? {
              href: extra.lesson.href,
              label: `Open the ${extra.lesson.label[0].toLowerCase()}${extra.lesson.label.slice(1)}`,
            }
          : null;
      const base = {
        id: null,
        ...mine,
        ...extra,
        title,
        cites: [],
        next: L.length ? nextIdeas(L) : qs(['t-agents', 't-rag', 'best']),
        act: [],
        go: link,
      };
      const noteText = () =>
        L.map(x => {
          const n = conceptById[x.id].notes,
            // somebody who wants to do it gets what our notes advise, after one sentence on what it is
            tips = practical ? n.slice(2).filter(f => ADVICE.test(f.text)).slice(0, 3) : [],
            t = tips.length > 1 ? [n[0].text.match(/^.+?[.!?](?= |$)/)[0], ...tips.map(f => f.text)].join(' ') : ((deep && n[1]) || n[0]).text;
          const short = x.name.match(/\((\w+)\)$/)?.[1] || x.name;
          return L.length > 1 && !t.slice(0, 60).toLowerCase().includes(short.toLowerCase()) ? `${short}: ${t}` : t;
        }).join('\n\n');
      if (J.way === 'mixed') {
        // what it is, then what Gunratna did with it: two notes side by side, and each keeps its own mark
        const asks = J.rest.replace(/\b(it|this|that|them|these)\b/i, conceptName(L)),
          w = Object.assign(understand(asks, brain), { need: 'fact' }),
          f = find(w, brain).list.find(x => byId[x.id].kind === 'ask'),
          own =
            extra.used && (!f || f.p < W.written)
              ? {
                  title: extra.used.label.replace('Used in: ', ''),
                  text: extra.used.say,
                  cites: [
                    {
                      label: extra.used.label.replace('Used in: ', ''),
                      href: extra.used.href,
                      hue: PAGE[conceptById[L.find(x => conceptById[x.id].used).id].used].hue,
                    },
                  ],
                  id: null,
                }
              : f && f.p >= W.floor
                ? written(f.id)
                : null;
        if (own && notes.length) {
          yield step('memory', 'pass', 'Two halves, so it is put together fresh', {
            why: 'One half is general, the other is about the work.',
          });
          yield step('written', 'stop', 'Yes, in two places', {
            sure: Math.min(idea.p, f?.p >= W.written ? f.p : 0.9),
            why: 'What the idea is comes from our notes, what was done with it from the resume. Plain code puts them side by side.',
            rows: [
              ['Note', conceptName(L)],
              ['From the work', own.title],
            ],
          });
          yield* finish(
            'written',
            'joined',
            {
              ...base,
              id: own.id,
              text: `In general: ${noteText()}\n\nIn my work: ${own.text}`,
              cites: own.cites,
              next: [...nextIdeas(L).slice(0, 1), ...(own.next || qs(['best', 'projects'])).slice(0, 2)],
              parts: [...ids.map(i => `c.${i}`), ...(own.id ? [own.id] : [])],
              halves: [
                { general: true, title, text: noteText() },
                { general: false, title: own.title, text: own.text },
              ],
            },
            { kind: 'mixed' },
          );
          return;
        }
      }
      if (yield* remembered(v, mine)) return;
      // The library: passages from openly licensed guides, found by words and by meaning. A follow-up is searched together with the idea it is about.
      const own = terms(ctx.text),
        books = library ? await library().catch(() => null) : null,
        about =
          ctx.carried &&
          ids.length &&
          !L.some(x => ctx.text.toLowerCase().includes(shortName(x.name).toLowerCase().slice(0, 5)))
            ? `${ctx.text} ${conceptName(L)}`
            : ctx.text;
      const pages = (books?.search(about, 3) || []).filter(
          x => x.cover >= W.shelf.cover && x.meaning >= W.shelf.meaning,
        ),
        strong = pages[0]?.headed >= W.shelf.quoteHeaded && pages[0]?.meaning >= W.shelf.quoteMeaning,
        // "What is DBSCAN?": our note is about clustering in general, but a guide has a chapter of that very name. Then the chapter leads and the note follows.
        closer =
          strong &&
          !L.some(x =>
            [x.name.replace(/ \(\w+\)$/, ''), shortName(x.name)].some(n => terms(n).every(t => own.includes(t))),
          ) &&
          // "What is an agent?" asks for this idea by one of its names, so our note leads, not a page on one toolkit's Agents.
          !(L.length === 1 && L[0].by === 'name' && idea.cover > 0.99) &&
          (L[0]?.p < 0.8 || terms(pages[0].title).some(t => own.includes(t))),
        solid = strong && (!notes.length || closer);
      if (solid && /^(what|explain|define|tell me|describe)\b/i.test(ctx.text) && want.kind !== 'detail') {
        const o = books.opening(pages[0].id),
          i = pages.findIndex(x => x.id === o.id);
        if (i) {
          const at = i > 0 ? pages.splice(i, 1)[0] : { ...pages[0], ...o };
          pages.unshift(at);
          pages.splice(3);
        }
      }
      for (const x of pages) shelf.set(x.id, asFact(x));
      if (closer) base.title = pages[0].title;
      else if (!L.length && pages.length) base.title = pages[0].page.name;
      const from = list => {
        const seen = new Set();
        return list
          .filter(
            x => x.headed > 0.15 && !seen.has(x.page.source + x.page.name) && seen.add(x.page.source + x.page.name),
          )
          .slice(0, 2)
          .map(x => ({
            label: x.page.name.length > 40 ? x.page.name.split(':')[0] : x.page.name,
            source: x.page.source,
            url: x.page.url,
            licence: x.page.licence,
          }));
      };
      const found2 = pages.length
        ? [
            ['Passages searched', books.size.toLocaleString('en-US')],
            ...pages.map(x => [
              `${x.page.name}: ${x.title}`.slice(0, 60),
              `${x.byWords > 50 ? 'not found' : `number ${x.byWords}`} by words, ${x.byMeaning > 50 ? 'not found' : `number ${x.byMeaning}`} by meaning`,
            ]),
          ]
        : [];
      const many = pages.length === 1 ? 'a passage' : `${pages.length} passages`;
      yield step(
        'written',
        'pass',
        closer
          ? `${many[0].toUpperCase()}${many.slice(1)} from ${pages[0].page.source === 'Wikipedia' ? 'Wikipedia' : `the ${pages[0].page.source}`}`
          : notes.length
            ? pages.length
              ? `A note on ${conceptName(L)} and ${many}`
              : `Notes on ${conceptName(L)} are ready`
            : pages.length
              ? `${many[0].toUpperCase()}${many.slice(1)} from open guides`
              : 'No note on this one',
        {
          sure: notes.length ? idea.p : null,
          why:
            notes.length || pages.length
              ? 'Questions about AI are answered with AI. The notes and passages keep it on facts that can be looked up.'
              : 'A model would have to answer from what it knows itself.',
          rows: found2.length
            ? found2
            : notes.length
              ? [
                  ['Notes found', String(notes.length)],
                  ...(extra.lesson ? [['Lesson here', extra.lesson.label.replace('Lesson: ', '')]] : []),
                  ...(extra.used ? [['Used in', extra.used.label.replace('Used in: ', '')]] : []),
                ]
              : [],
        },
      );
      const ground = closer
          ? [...pages.map(x => shelf.get(x.id)), ...notes.slice(0, 2)]
          : [...notes, ...pages.map(x => shelf.get(x.id))],
        free = practical ? 0.15 : notes.length && !closer ? W.note : solid ? W.note - 0.1 : 0.2, // a note says what something is, seldom how to do it
        prompt = buildIdea(
          ctx.carried || left ? ctx.text : safe.text,
          ground,
          kind === 'howto' ? kind : deep && want.kind === 'fact' ? 'detail' : want.kind,
        ),
        choice = gateway.pick(kind, free, day, { tokensIn: prompt.tokensIn }),
        gain = Math.max(0, choice.gain);
      if (choice.able) day.note(gain);
      const worth = [
        ['Our note alone is enough', pct(free)],
        ['A model would add', pct(gain)],
        ['Bar right now', pct(choice.bar)],
        ['Neurons left today', Math.round(day.left()).toLocaleString('en-US')],
        ['Outside calls left', String(day.left('calls'))],
      ];
      const settle = () =>
        notes.length && !closer
          ? ['written', { ...base, text: noteText(), sources: from(pages) }]
          : solid
            ? [
                'written',
                {
                  ...base,
                  title: pages[0].title,
                  text: short(pages[0].text),
                  sources: from([{ ...pages[0], headed: 1 }]),
                  quote: !pages[0].ours,
                },
              ]
            : ['unsure', { ...lost('noNote', ['t-agents', 't-rag', 'best']), ...mine, general: true }];
      if (!choice.source) {
        yield step(
          'worth',
          'stop',
          notes.length && !closer
            ? 'No, our note will do'
            : solid
              ? 'No, the passage will do'
              : 'No, there is nothing to think with',
          {
            sure: null,
            why: choice.able
              ? `Thinking would add ${pct(gain)}, and right now it has to add at least ${pct(choice.bar)}.`
              : 'No model is connected here.',
            rows: worth,
          },
        );
        const [by, a] = settle();
        yield* finish('worth', by, a, {
          kind,
          note: choice.able
            ? 'Today’s thinking time is short, so this is our note as it stands.'
            : notes.length && !closer
              ? 'No model is connected, so this is our note as it stands.'
              : solid
                ? 'No model is connected, so this is the passage as it stands.'
                : null,
        });
        return;
      }
      yield step('worth', 'pass', 'Yes, this is a job for a model', {
        sure: choice.quality,
        why: choice.bar
          ? `It would add ${pct(gain)}, more than the ${pct(choice.bar)} asked for right now.`
          : 'Ideas are explained for the question that was asked, and there is plenty left today.',
        rows: worth,
      });
      yield* think({
        facts: ground,
        prompt,
        kind,
        free,
        choice,
        rules: { ai: true, never: L.flatMap(x => conceptById[x.id].never), asked: numbersIn(ctx.text) },
        keep: !live,
        key: v,
        win: r => {
          const used = pages.filter(x => r.facts.includes(x.id));
          return {
            ...base,
            text: r.text,
            facts: r.facts,
            sources: used.length ? from(used.map(x => ({ ...x, headed: 1 }))) : from(pages),
          };
        },
        lose: settle,
      });
    }
  }

  // Two written answers side by side, each under its own name.
  const join = (two, go) => {
    const [a, b] = two.ids.map(id => byId[id]),
      named = p =>
        PROJECTS.includes(p.about) && a.about !== b.about
          ? `${NAME[p.about][0].toUpperCase()}${NAME[p.about].slice(1)}: ${p.text}`
          : p.text;
    return {
      id: two.ids[0],
      about: a.about,
      ask: a.ask,
      title: two.two
        ? `${a.title} and ${/^[A-Z][a-z]* /.test(b.title) && !/^(CAMS|RAG)/.test(b.title) ? b.title[0].toLowerCase() + b.title.slice(1) : b.title}`
        : a.about !== b.about
          ? `${LABEL[a.about]} and ${LABEL[b.about].toLowerCase()}`
          : a.title,
      text: `${named(a)}\n\n${named(b)}`,
      cites: [...new Map([...a.cites.slice(0, 1), ...b.cites.slice(0, 2)].map(c => [c.href, c])).values()],
      next: qs([...a.next.slice(0, 1), ...b.next.slice(0, 2)]),
      go,
      parts: two.ids,
    };
  };
  const warm = () => {
    find(understand('how does it work', brain), brain);
  }; // builds the index before the first question, when the page is idle
  return {
    ask,
    warm,
    tidy: t => scrub(clean(t).text).text,
    day: () => {
      const s = day.state();
      return { ...s, answers: [...log].reverse() };
    },
    models: () => gateway.list(),
    like: (kind, id, good) => gateway.mark(id, kind, good),
    forget: () => {
      talk = [];
    },
    reset: () => {
      talk = [];
      log = [];
      n = 0;
      day = new Day({ now, total: day.total });
      memory.entries.clear();
      memory.hits = memory.misses = 0;
    },
    parts: {
      get day() {
        return day;
      },
      memory,
      gateway,
      brain,
    },
    save: () => ({ day: day.toJSON(), memory: memory.toJSON(), gateway: gateway.toJSON() }),
  };
}
