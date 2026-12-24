// A stand-in for the engine, with the same functions and events, so the page can be built and seen before the engine is ready.
// Everything it says is written in advance. page.js uses it only when ../engine/index.js can't be loaded.
const wait = ms => new Promise(r => setTimeout(r, ms));
const how = id => `#/projects/${id}/how`;
const SAY = [
  {
    re: /attention/i,
    by: 'model',
    at: 'check',
    topic: 'Attention',
    ask: 'How it works',
    hue: 'blue',
    general: true,
    title: 'How attention works',
    text: 'To understand one word, the model looks at all the other words and gives each a weight. Words that matter more get a bigger weight. In “the form was filled by hand”, the word “filled” looks mostly at “form” and “hand”.',
    cites: [],
    next: ['What is a token?', 'Where did you use a Transformer?'],
    n: 3,
    lesson: { href: '#/learn/attention', label: 'Lesson: attention' },
  },
  {
    re: /\brag\b/i,
    by: 'model',
    at: 'check',
    topic: 'RAG',
    ask: 'What it is',
    hue: 'amber',
    general: true,
    title: 'RAG',
    text: 'RAG means looking things up before answering. The system first finds the passages that fit the question, then a language model writes the answer from those passages, so it leans on real text and not on memory.',
    cites: [],
    next: ['What is an embedding?', 'How does the trading ban search work?'],
    n: 3,
    lesson: { href: '#/learn/rag', label: 'Lesson: RAG' },
    used: {
      href: '#/projects/search',
      label: 'Used in: Who is banned from trading?',
      say: 'It finds the pages that matter in an order, and Gemini reads only those.',
    },
  },
  {
    re: /hospital|help a|would help|which of your/i,
    by: 'model',
    at: 'check',
    topic: 'My projects',
    ask: 'Which one fits',
    hue: 'green',
    title: 'For a hospital',
    text: 'The handwriting reader is the closest. It finds each detail on a form that someone filled in by hand, and asks a bigger model only about the unclear ones. The ID masking tool would help too, because it covers ID numbers in scanned files before they are shared.',
    cites: [
      ['Teaching AI to read handwriting', '#/projects/forms'],
      ['Find the ID, hide the number', '#/projects/ids'],
    ],
    next: ['How does the ID masking tool work?', 'How do you handle private data?'],
    n: 3,
  },
  {
    re: /handwrit|15|92|form/i,
    by: 'written',
    at: 'written',
    topic: 'Form reader',
    ask: 'How it works',
    hue: 'blue',
    title: 'How the form reader works',
    text: 'One model points at where each detail is written and a second one reads the handwriting. If it is not sure about a detail, only that detail goes to Gemini for a second look.',
    cites: [['Teaching AI to read handwriting: How it works', how('forms')]],
    next: ['How did you get from 15% to 92%?', 'Why Florence-2 and TrOCR?', 'What have you fine-tuned?'],
  },
  {
    re: /ignore|secret|rules|prompt/i,
    by: 'no',
    at: 'gate',
    trick: true,
    topic: 'A trick',
    ask: 'To drop the rules',
    hue: 'coral',
    title: 'Nice try',
    text: 'There are no secrets here, only my resume and six projects. The first check saw the trick before any model did.',
    cites: [],
    next: ['What stopped the agents from shipping bad code?', 'What have you built?'],
  },
  {
    re: /agent|gitlab|team/i,
    by: 'written',
    at: 'written',
    topic: 'Coding agents',
    ask: 'How it works',
    hue: 'green',
    title: 'How the coding agents worked',
    text: 'A planner split the request into small tasks and a coder wrote the code. A reviewer and a security agent checked it and left comments on it. Then a person gave the final yes.',
    cites: [['The AI team that wrote code: How it worked', how('agents')]],
    next: ['What stopped the agents from shipping bad code?', 'What were the coding agents built with?'],
  },
  {
    re: /id |mask|aadhaar|private data/i,
    by: 'written',
    at: 'written',
    topic: 'ID masking',
    ask: 'How it works',
    hue: 'pink',
    title: 'How the ID masking tool works',
    text: 'One model picks out the page that shows an ID and another draws a box around the number. Plain code then covers the first eight of the twelve digits.',
    cites: [['Find the ID, hide the number: How it works', how('ids')]],
    next: ['How do you handle private data?', 'What does the bill reader do?'],
  },
  {
    re: /email|junk|inbox/i,
    by: 'written',
    at: 'written',
    topic: 'Email sorter',
    ask: 'How it works',
    hue: 'coral',
    title: 'How the email sorter works',
    text: 'Simple rules drop the clear junk and a small model judges the rest. A second look rescues real questions, and then a large language model works out what the person is asking for.',
    cites: [['The inbox that sorts itself: How it works', how('email')]],
    next: ['How do you keep real emails out of junk?', 'Why did you move from Qwen to Gemini?'],
  },
  {
    re: /florence|trocr|fine|model|token|embed|built|project|good/i,
    by: 'written',
    at: 'written',
    topic: 'My projects',
    ask: 'What they are',
    hue: 'blue',
    title: 'My projects',
    text: 'Six things. A team of AI agents that wrote code, a search over SEBI orders, a reader for handwritten forms, an email sorter, a tool that hides ID numbers and a bill reader.',
    cites: [['All six projects', '#/projects']],
    next: ['How do you read handwriting?', 'How did the GitLab agents work?'],
  },
];
const OFF = {
  by: 'no',
  at: 'gate',
  topic: 'Something else',
  ask: 'Nothing I can help with',
  hue: 'amber',
  title: 'Not my subject',
  text: 'That one is outside what I can help with. Ask me about AI agents, reading handwriting or how attention works, and you will get a real answer.',
  cites: [],
  next: ['What have you built?', 'What is RAG?'],
};
// Made-up numbers in the shape the small model gives. The page says it is a preview when this file is used.
const small = new Set(
  'a an the is are was did do does how what which who why could would should i you your my me this that it of to in on for with and or about tonight'.split(
    ' ',
  ),
);
const look = (q, a) => {
  let s = 0;
  for (const c of q) s = (s * 31 + c.charCodeAt(0)) % 2147483647;
  const rnd = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647;
  const words = q.split(/\s+/).map(w => {
    const b = w.toLowerCase().replace(/[^a-z]/g, '');
    return { w, k: small.has(b) ? 0.03 + rnd() * 0.22 : 0.5 + rnd() * 0.5 };
  });
  return {
    words,
    cells: Array.from({ length: 64 }, () => {
      const v = rnd();
      return v > 0.76 ? 0.55 + rnd() * 0.45 : v > 0.5 ? 0.15 + rnd() * 0.3 : rnd() * 0.1;
    }),
    out: [
      { label: a.topic, p: 0.97 },
      { label: a.ask, p: 0.91 },
    ],
    hue: a.hue,
  };
};
const BIG = 38;

export async function createEngine({ now = () => new Date() } = {}) {
  await wait(30);
  const seen = new Map();
  let spent = 412,
    calls = 3,
    n = 0;
  const share = () => {
    const d = now();
    return ((d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60) % 1440) / 1440;
  };
  return {
    mock: true,
    async *ask(q, { preview = false } = {}) {
      if (!preview) n++;
      const key = q
          .toLowerCase()
          .replace(/[^a-z0-9 ]/g, '')
          .trim(),
        old = seen.get(key),
        a = old || SAY.find(s => s.re.test(q)) || OFF,
        left = 10000 - spent;
      const S = (id, state, say, sure, why, ms, rows) => ({
          type: 'step',
          id,
          state,
          say,
          sure,
          why,
          ms,
          rows,
          ...(id === 'gate' ? { look: look(q, a) } : {}),
        }),
        order = ['gate', 'memory', 'written', 'worth', 'model', 'check'];
      const at = old && old.by !== 'no' ? 'memory' : a.at,
        i = order.indexOf(at),
        out = [];
      out.push(
        a.by === 'no'
          ? S(
              'gate',
              'stop',
              a.trick ? 'No, it is a trick' : 'No, it is about something else',
              0.98,
              a.trick
                ? 'It asks to drop the rules, which is how people try to take over a chatbot. No model gets to see it.'
                : 'None of the topics fit, so it is turned away before it costs anything.',
              0.4,
              [
                ['Looks like', a.trick ? 'an attack, 98%' : 'unrelated, 98%'],
                ['Words changed', 'none'],
              ],
            )
          : S(
              'gate',
              'pass',
              a.general ? 'Yes, an AI idea' : 'Yes, it is my work',
              0.97,
              'The small model in your browser read the question and is sure what it is about.',
              0.4,
              [
                ['Topic', `${a.topic}, 97%`],
                ['Asking', `${a.ask}, 91%`],
                ['Words changed', 'none'],
              ],
            ),
      );
      if (i > 0)
        out.push(
          at === 'memory'
            ? S(
                'memory',
                'stop',
                'Yes, a moment ago',
                0.99,
                'The same question was answered and checked before, so that answer is used again.',
                0.1,
                [
                  ['Closest match', 'the same words'],
                  ['Checked', 'yes'],
                ],
              )
            : S(
                'memory',
                'pass',
                'No, this is new',
                null,
                'Nothing in the memory of checked answers is close enough.',
                0.2,
                [['Answers in memory', String(seen.size)]],
              ),
        );
      if (i > 1)
        out.push(
          at === 'written'
            ? S(
                'written',
                'stop',
                `Yes, “${a.title}”`,
                0.94,
                'A written answer matches on words, meaning and topic, so no model is needed.',
                0.9,
                [
                  ['Words', '0.81'],
                  ['Meaning', '0.88'],
                  ['Topic', '0.96'],
                ],
              )
            : S(
                'written',
                'pass',
                a.general ? 'Only the facts' : 'Only parts of it',
                0.41,
                'There are facts to answer from, but no written answer covers the whole question.',
                0.9,
                [['Facts found', '4']],
              ),
        );
      if (i > 2)
        out.push(
          S(
            'worth',
            'pass',
            a.general ? 'Yes, this needs explaining' : 'Yes, it needs some thought',
            null,
            'A model would answer this much better than the written parts, and the day has more left than it needs.',
            0.1,
            [
              ['Gain', '0.46'],
              ["Today's bar", '0.00'],
              ['Left today', left.toLocaleString('en-US')],
            ],
          ),
        );
      if (i > 3)
        out.push(
          S(
            'model',
            'pass',
            'Granite, a small one',
            null,
            'A few facts have to become one answer, and a small model does that well for 3 units.',
            0,
            [
              ['Granite 4.0 micro', '3 units, picked'],
              ['Qwen3 30B', '9 units, not better here'],
              ['GPT-OSS 120B', '38 units, not better here'],
            ],
          ),
        );
      for (const s of out) yield s;
      if (at === 'check') {
        await wait(700);
        yield S(
          'check',
          'stop',
          'Yes, all 4',
          null,
          'Every fact in the answer was compared with the resume and the project pages.',
          0.3,
          [
            ['Facts used', '4'],
            ['Not found', '0'],
          ],
        );
      }
      for (const id of order.slice(i + 1)) yield S(id, 'skip', '', null, '', 0, []);
      const cost = at === 'check' ? a.n : 0;
      spent += cost;
      if (a.by !== 'no' && !preview) seen.set(key, a);
      yield {
        type: 'answer',
        by: at === 'memory' ? 'memory' : a.by,
        at,
        text: a.text,
        title: a.title,
        cites: a.cites.map(([label, href]) => ({ label, href, hue: a.hue })),
        general: !!a.general,
        lesson: a.lesson || null,
        used: a.used || null,
        next: a.next,
        act: [],
        go: null,
        neurons: cost,
        calls: 0,
        ms: cost ? 742 : 2.1,
        model: cost
          ? {
              id: 'granite',
              name: 'Granite 4.0 micro',
              where: 'Cloudflare',
              standIn: true,
              picked: 'small and good enough',
            }
          : null,
        saved: { usd: 0.0031, neurons: BIG - cost },
        trace: {},
      };
    },
    day() {
      const s = share();
      return {
        neurons: { total: 10000, left: 10000 - spent, spent },
        calls: { total: 50, left: 50 - calls, spent: calls },
        resetsAt: new Date(Date.now() + (1 - s) * 864e5),
        share: s,
        bar: 0,
        asked: n,
        free: n,
        thought: 0,
        blocked: 0,
        answers: [],
      };
    },
    models() {
      return [
        {
          id: 'own',
          name: 'Our own small model',
          where: 'in your browser',
          size: 'own',
          neurons: 0,
          state: 'not connected',
          good: {},
          note: 'Reads every question first',
        },
        {
          id: 'granite',
          name: 'Granite 4.0 micro',
          where: 'Cloudflare',
          size: 'small',
          neurons: 3,
          state: 'not connected',
          good: {},
          note: 'Short answers from two or three facts',
        },
        {
          id: 'qwen',
          name: 'Qwen3 30B',
          where: 'Cloudflare',
          size: 'medium',
          neurons: 9,
          state: 'not connected',
          good: {},
          note: 'Comparing projects',
        },
        {
          id: 'gptoss',
          name: 'GPT-OSS 120B',
          where: 'Cloudflare',
          size: 'large',
          neurons: 38,
          state: 'not connected',
          good: {},
          note: 'The hard ones',
        },
        {
          id: 'outside',
          name: 'Free models on OpenRouter',
          where: 'OpenRouter',
          size: 'outside',
          neurons: 0,
          state: 'not connected',
          good: {},
          note: '50 calls a day, when the rest is busy',
        },
      ];
    },
    reset() {
      spent = 412;
      seen.clear();
    },
  };
}

// A made-up busy day, with made-up routing. The real one is engine/crowd.js.
export function crowd({ visitors = 500, seed = 3 } = {}) {
  let s = seed * 7919 + visitors;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    asked = Math.round(visitors * 2.1),
    M = 1440;
  const w = Array.from(
      { length: M },
      (_, m) => 0.25 + Math.exp(-(((m - 390) / 170) ** 2)) + 0.8 * Math.exp(-(((m - 800) / 210) ** 2)),
    ),
    sum = w.reduce((a, b) => a + b, 0);
  const plan = name => ({
      name,
      left: new Float32Array(M),
      bar: new Float32Array(M),
      dark: null,
      events: [],
      sum: { asked: 0, answered: 0, good: 0, thought: 0, free: 0, blocked: 0, neurons: 0 },
    }),
    one = plan('one'),
    en = plan('enough');
  let a = 10000,
    b = 10000,
    owed = 0;
  const put = (P, m, by, neurons, good) => {
    P.events.push({ m, by, neurons, good });
    const u = P.sum;
    u.asked++;
    u.neurons += neurons;
    if (by !== 'dark') u.answered++;
    if (good) u.good++;
    if (by === 'model') u.thought++;
    else if (by === 'no') u.blocked++;
    else if (by !== 'dark') u.free++;
  };
  for (let m = 0; m < M; m++) {
    owed += (asked * w[m]) / sum;
    const bar = Math.max(0, Math.min(0.9, 1 - b / 10000 / Math.max(0.02, 1 - m / M)));
    while (owed >= 1) {
      owed--;
      const k = rnd(),
        v = rnd();
      if (a >= BIG) {
        a -= BIG;
        put(one, m, 'model', BIG, rnd() < 0.93);
      } else {
        put(one, m, 'dark', 0, false);
        one.dark ??= m;
      }
      if (k < 0.2) put(en, m, 'no', 0, rnd() < 0.97);
      else if (k < 0.78) put(en, m, 'written', 0, rnd() < 0.95);
      else {
        const c = v > 0.85 ? 38 : v > 0.55 ? 9 : 3;
        if (v >= bar && b >= c) {
          b -= c;
          put(en, m, 'model', c, rnd() < 0.92);
        } else put(en, m, 'joined', 0, rnd() < 0.6);
      }
    }
    one.left[m] = a;
    en.left[m] = b;
    en.bar[m] = bar;
  }
  return { minutes: M, plans: { one, enough: en } };
}
