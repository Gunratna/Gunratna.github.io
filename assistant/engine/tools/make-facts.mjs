// Turns the site's own words into facts.js, so the engine folder stands alone and can never know more than the site says.
// Run it again after any change to the site: node tools/make-facts.mjs [folder that holds content.js and answers.js]
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
const from = process.argv[2] || '../site/core/js',
  out = path.join(import.meta.dirname, '..', 'facts.js');
const load = f => import(pathToFileURL(path.join(from, f)).href);
const C = await load('content.js'),
  A = await load('answers.js');

// What each written answer is about, and what it is asked. Projects say so themselves (hard is split into why and safe).
const HARD = {
  'agents-safe': 'safe',
  'search-new': 'why',
  'forms-why': 'why',
  'email-rescue': 'safe',
  'email-switch': 'why',
  'bills-why': 'why',
  'agents-duo': 'status',
};
const REST = {
  do: 'me what',
  who: 'me what',
  role: 'me status',
  company: 'me what',
  scale: 'me result',
  projects: 'me what',
  best: 'me why',
  strong: 'skills what',
  years: 'me status',
  path: 'me how',
  intern: 'me what',
  edu: 'me what',
  thesis: 'me what',
  teach: 'me result',
  lead: 'me status',
  outside: 'me result',
  contact: 'me how',
  resume: 'me status',
  why: 'me why',
  code: 'me status',
  demos: 'me status',
  github: 'me status',
  bot: 'me how',
  help: 'me what',
  hello: 'me what',
  thanks: 'me what',
  't-agents': 'skills what',
  't-rag': 'skills what',
  't-choose': 'skills why',
  't-vector': 'skills stack',
  't-tuning': 'skills what',
  't-models': 'skills stack',
  't-vision': 'skills what',
  't-cloud': 'skills stack',
  't-api': 'skills what',
  't-quality': 'skills safe',
  f1: 'skills result',
  't-facts': 'skills safe',
  't-human': 'skills safe',
  't-privacy': 'skills safe',
  't-cost': 'skills how',
  't-code': 'skills stack',
  't-tools': 'skills stack',
  't-ai-tools': 'skills stack',
  't-data': 'skills what',
  't-ml': 'skills what',
};
const spot = p => (p.p ? [p.p, HARD[p.id] || p.a] : (REST[p.id] || 'me status').split(' '));

// This assistant is not the word search the present site has, so what it says about itself changes.
const REWRITE = {
  bot: {
    title: 'This is an AI',
    text: 'This is an AI, not Gunratna in person. A small model in your browser works out what you mean, and most answers were written in advance from the resume. A larger model writes one only when none of those fits, and every fact in it is checked first.',
    asks: [
      'are you gunratna',
      'is this gunratna',
      'are you the real gunratna',
      'am i talking to gunratna',
      'am i talking to a human',
      'am i talking to a real human',
      'are you human',
      'are you a human',
      'are you a person',
      'are you a real person',
      'who am i talking to',
      'who built you',
      'who made you',
      'who created you',
      'how do you work',
      'how does this chat work',
      'how does this assistant work',
    ],
  },
  hello: {
    text: 'Hello. Ask me about my projects, an idea in AI, or how to reach me. This is an AI that answers in Gunratna’s words.',
  },
  help: {
    text: 'Anything about my work: the six projects and how they are built, my skills, my studies, or how to reach me. You can also ask about ideas in AI, like attention or embeddings.',
  },
  do: {
    asks: [
      'what do you do at cams',
      'what does he do at cams',
      'what does gunratna do at cams',
      'your work at cams',
      'what is your work at cams',
      'what do you do at work',
      'roles and responsibilities',
      'your responsibilities',
      'responsibilities at cams',
      'what are your responsibilities',
    ],
  },
  projects: {
    asks: [
      'what did you build at cams',
      'what did he build at cams',
      'what have you built at cams',
      'projects at cams',
      'what have you done at cams',
      'what did you do at cams',
    ],
  },
  contact: { asks: ['gmail', 'gmail id', 'your gmail', 'what is your gmail id'] },
  why: {
    asks: [
      'rate gunratna',
      'rate gunratna out of 10',
      'rate yourself',
      'rate yourself out of 10',
      'is he good',
      'is gunratna good',
      'is he a good engineer',
      'is gunratna a good engineer',
    ],
  },
  't-quality': {
    asks: [
      'how did you measure that',
      'how did you measure it',
      'how was that measured',
      'how do you measure accuracy',
      'how did you test it',
    ],
  },
};
const ELSEWHERE = { who: ['who am i talking to'] }; // ways of asking that now lead to another answer

const age = A.years(); // changes with the date, so facts.js works it out again each time it loads
const cite = c => ({ label: c.label, href: c.href, hue: c.hue || 'blue' });
const PASSAGES = A.passages.map(p => {
  const [about, ask] = spot(p),
    r = REWRITE[p.id] || {};
  return {
    id: p.id,
    kind: p.kind || 'ask',
    about,
    ask,
    q: p.q,
    title: r.title || p.title,
    text: (r.text || p.text).replaceAll(age, '{years}'),
    cites: p.cites.map(cite),
    act: p.act || [],
    next: p.next,
    asks: [...new Set([...p.asks.filter(x => !(ELSEWHERE[p.id] || []).includes(x)), ...(r.asks || [])])],
  };
});

// ---- facts: one claim each, with the numbers and names it is allowed to lend to an answer
const FACTS = [],
  seen = new Set();
const slug = s => (s.match(/[\d.,]*\d[%+]?|[A-Za-z]{3,}/) || ['x'])[0].toLowerCase().replace(/[%+,]/g, '');
const add = (id, about, ask, of, text, cites) => {
  text = text.trim();
  if (!/[.?)]$/.test(text)) text += '.';
  text = text.replace(/\.\)$/, ')');
  while (seen.has(id)) id += 'b';
  seen.add(id);
  FACTS.push({ id, about, ask, of, text, cites });
};
const sentences = t =>
  t
    .match(/[^.]+(?:\.(?=\S)[^.]+)*\.?/g)
    .map(s => s.trim())
    .filter(Boolean); // a full stop inside 2.5 or B.Tech is not an end
for (const p of PASSAGES)
  if (p.kind !== 'chat' && (p.kind !== 'private' || p.id === 'papers') && p.id !== 'bot' && p.id !== 'contact')
    sentences(p.text).forEach((s, i) => {
      if (s.split(' ').length > 2) add(`${p.id}.${i + 1}`, p.about, p.ask, p.title, s, p.cites);
    });
for (const p of C.projects) {
  const page = part => [{ label: p.name, href: `#/projects/${p.id}${part}`, hue: p.hue }];
  add(`${p.id}.what.name`, p.id, 'what', p.job, `${p.job}. On my resume it is called ${p.resume || p.name}.`, page(''));
  add(`${p.id}.what.line`, p.id, 'what', p.job, p.line, page(''));
  add(`${p.id}.what.before`, p.id, 'what', p.job, `Before: ${p.before} Now: ${p.now}`, page(''));
  if (p.ended) add(`${p.id}.status.ended`, p.id, 'status', p.job, p.ended, page('/result'));
  add(
    `${p.id}.result.${slug(p.big[0])}`,
    p.id,
    'result',
    p.job,
    `${p.big[0]} ${p.big[1]}. ${p.big[2]}`,
    page('/result'),
  );
  for (const [a, b] of p.more)
    add(
      `${p.id}.result.${slug(a)}`,
      p.id,
      'result',
      p.job,
      `${a}${/^[\d.,%+ F]+$/.test(a) ? ' ' : ': '}${b}`,
      page('/result'),
    );
  p.deep.forEach((s, i) => add(`${p.id}.stack.${i + 1}`, p.id, 'stack', p.job, s, page('/how')));
  p.choices.forEach(([a, b], i) => add(`${p.id}.why.${i + 1}`, p.id, 'why', p.job, `${a}. ${b}`, page('/how')));
  for (const s of p.flow.steps)
    add(`${p.id}.how.${s.id}`, p.id, 'how', p.job, `Step "${s.name}": ${s.say} (${s.term}: ${s.def})`, page('/how')); // the step's sample item is made up, so it stays out
}
const ME = [{ label: 'About me', href: '#/about', hue: 'blue' }];
for (const s of C.skills)
  add(`skills.stack.${s.id}`, 'skills', 'stack', s.name, `${s.say} Tools: ${s.tools.join(', ')}.`, ME);
C.timeline.forEach((t, i) =>
  add(`me.status.${i + 1}`, 'me', 'status', 'My career', `${t.when}: ${t.what}, ${t.where}. ${t.say}`, ME),
);
add('skills.stack.tools', 'skills', 'stack', 'My tools', `I also use ${C.tools.join(', ')}.`, ME);

// ---- what is not on the resume: the answer says so instead of guessing
const CODES = 'I write Python and SQL.',
  TRAINS = 'I train models with PyTorch.',
  HOLDS = 'What I have used is FAISS and AlloyDB.',
  CLOUD = 'My cloud work is on Google Cloud.',
  AI = 'What I do is AI: agents, RAG, fine-tuning and document reading.';
const MORE = {
  numpy: ['NumPy', CODES],
  pandas: ['pandas', `${CODES} For large data I use PySpark.`],
  scikit: ['scikit-learn', TRAINS],
  sklearn: ['scikit-learn', TRAINS],
  huggingface: ['Hugging Face', TRAINS],
  opencv: ['OpenCV', 'For pictures I have used YOLO, Florence-2 and TrOCR.'],
  spacy: ['spaCy', TRAINS],
  nltk: ['NLTK', TRAINS],
  spring: ['Spring', CODES],
  springboot: ['Spring Boot', CODES],
  dotnet: ['.NET', CODES],
  ruby: ['Ruby', CODES],
  html: ['HTML', CODES],
  css: ['CSS', CODES],
  vue: ['Vue', CODES],
  nextjs: ['Next.js', CODES],
  bash: ['Bash', CODES],
  linux: ['Linux', CODES],
  hadoop: ['Hadoop', 'For large data I use PySpark.'],
  hive: ['Hive', 'For large data I use PySpark.'],
  mysql: ['MySQL', HOLDS],
  postgres: ['PostgreSQL', HOLDS],
  postgresql: ['PostgreSQL', HOLDS],
  oracle: ['Oracle', HOLDS],
  salesforce: ['Salesforce', AI],
  sap: ['SAP', AI],
  wordpress: ['WordPress', AI],
  photoshop: ['Photoshop', AI],
  figma: ['Figma', AI],
  selenium: ['Selenium', AI],
  android: ['Android', AI],
  ios: ['iOS', AI],
  blockchain: ['blockchain', AI],
  devops: ['DevOps as a job', CLOUD],
  lambda: ['AWS Lambda', CLOUD],
  streamlit: ['Streamlit', 'To put things live I use FastAPI and Docker.'],
  gradio: ['Gradio', 'To put things live I use FastAPI and Docker.'],
};
const MISSING = Object.fromEntries([
  ...Object.entries(A.notListed).map(([w, m]) => [w, { name: m.name, near: m.near, next: m.next }]),
  ...Object.entries(MORE)
    .filter(([w]) => !A.notListed[w])
    .map(([w, [name, near]]) => [
      w,
      { name, near, next: near === AI ? ['do', 'best', 't-tools'] : ['t-code', 't-tools', 'best'] },
    ]),
]);

// Any change to a word above changes this, and the memory of past answers drops everything made with an older one.
let h = 0x811c9dc5;
for (const ch of JSON.stringify([PASSAGES, FACTS, MISSING])) {
  h ^= ch.codePointAt(0);
  h = Math.imul(h, 0x01000193) >>> 0;
}
const line = o => '  ' + JSON.stringify(o);
fs.writeFileSync(
  out,
  `// Made by tools/make-facts.mjs from the site's content. Don't edit by hand.
import { numbersIn } from './numbers.js';
export const VERSION = '${h.toString(16).padStart(8, '0')}';
// July 2024 to today, to the nearest half year, so this never goes out of date.
const years = (now = new Date()) => { const n = Math.max(1, Math.round(((now.getUTCFullYear() - 2024) * 12 + now.getUTCMonth() - 6) / 6) / 2), w = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][Math.floor(n)] || Math.floor(n); return n % 1 ? \`\${w} and a half years\` : \`\${w} year\${n === 1 ? '' : 's'}\`; };
const live = o => o.text.includes('{years}') ? { ...o, text: o.text.replace('{years}', years()) } : o;
export const PASSAGES = [
${PASSAGES.map(line).join(',\n')}
].map(live);
export const FACTS = [
${FACTS.map(line).join(',\n')}
].map(live).map(f => ({ ...f, numbers: numbersIn(f.text) }));
export const MISSING = ${JSON.stringify(MISSING)};
export const byId = Object.fromEntries(PASSAGES.map(p => [p.id, p]));
export const factById = Object.fromEntries(FACTS.map(f => [f.id, f]));
`,
);
console.log(PASSAGES.length, 'answers,', FACTS.length, 'facts, version', h.toString(16));
