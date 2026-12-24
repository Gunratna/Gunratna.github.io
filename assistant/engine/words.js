// How the engine sees words: phrases kept together, words that mean the same, endings cut, small words weighed down.
// The lists come from the site's own answer finder, where they were tuned on hundreds of ways to ask things.
import { PASSAGES, MISSING } from './facts.js';
import { CONCEPTS } from './concepts.js';

// Phrases that must stay together, written as one word. Order matters.
const PHRASES = [
  [/[’`]/g, "'"],
  [/\bwhat'?s\b/g, 'what is'],
  [/\bwho'?s\b/g, 'who is'],
  [/\bhow'?s\b/g, 'how is'],
  [/\b(i|you|we|they)'?(ve|re|ll|d)\b(?=\s)/g, '$1'],
  [/\bi'm\b/g, 'i am'],
  [/\b(do|does|did|is|was|has|have|had|ca|would|could|should|are)n'?t\b/g, '$1 not'],
  [/'s\b/g, ''],
  [/\bb\.?\s?tech\b\.?/g, 'btech'],
  [/\bm\.?\s?tech\b\.?/g, 'mtech'],
  [/\bci\s?[/&-]?\s?cd\b/g, 'cicd'],
  [/\bpub\s?\/?\s?sub\b/g, 'pubsub'],
  [/\bfine[\s-]*tun+(e|ed|ing|es)\b/g, 'finetune'],
  [/\bpower\s?bi\b/g, 'powerbi'],
  [/\bnode\.?js\b/g, 'nodejs'],
  [/\breact\.?js\b/g, 'react'],
  [/\bfront[\s-]end\b/g, 'frontend'],
  [/\bback[\s-]end\b/g, 'backend'],
  [/\bgraph\s?rag\b/g, 'graphrag'],
  [/\bre-?rank(er|ing|ed)?\b/g, 'reranking'],
  [/\bllama\s?index\b/g, 'llamaindex'],
  [/\blang\s?(graph|chain|smith|fuse)\b/g, 'lang$1'],
  [/\bpydantic[\s-]?ai\b/g, 'pydanticai'],
  [/\bcrew\s?ai\b/g, 'crewai'],
  [/\bspring\s?boot\b/g, 'springboot'],
  [/\bhugging\s?face\b/g, 'huggingface'],
  [/\bscikit[\s-]?learn\b/g, 'scikit'],
  [/\bnext\.?js\b/g, 'nextjs'],
  [/\bvue\.?js\b/g, 'vue'],
  [/(^|\s)\.net\b/g, '$1dotnet'],
  [/\bchat\s?gpt\b/g, 'chatgpt'],
  [/\bgpt[\s-]?\d[\w.]*/g, 'gpt'],
  [/\bflorence[\s-]?(2|two)\b/g, 'florence'],
  [/\bqwen[\s-]?\d*\s?b?\b/g, 'qwen'],
  [/\bgemini\s?2\.5\s?flash\b/g, 'gemini flash'],
  [/\bk[\s-]means\b/g, 'kmeans'],
  [/\b3[\s-]?d\s?print\w*/g, 'printing3d'],
  [/\blarge language models?\b/g, 'llm'],
  [/\bvision language models?\b/g, 'vlm'],
  [/\bmachine learning\b/g, 'ml'],
  [/\bartificial intelligence\b/g, 'ai'],
  [/\bgen(erative)?[\s-]?ai\b/g, 'genai'],
  [/\bnatural language processing\b/g, 'nlp'],
  [/\bretrieval[\s-]augmented generation\b/g, 'rag'],
  [/\bgoogle cloud( platform)?\b/g, 'gcp'],
  [/\bhuman[\s-]in[\s-]the[\s-]loop\b/g, 'humanloop'],
  [/\bget in touch\b|\breach out( to)?\b|\btalk to you\b|\bspeak (to|with) you\b|\bconnect with you\b/g, 'contact'],
  [/\bhow long\b/g, 'howlong'],
  [/\bhow (many|much)\b/g, 'howmany'],
  [/\bhow (fast|quick|quickly)\b/g, 'speed'],
  [/\bopen[\s-]source\b/g, 'opensource'],
  [/\bnotice period\b/g, 'notice'],
  [/\bphone number\b|\bmobile number\b|\bcontact number\b/g, 'phone'],
  [/\bwork(ing)? from home\b/g, 'wfh'],
  [/\btech(nical|nology)? stack\b/g, 'techstack'],
  [/\bside projects?\b|\bpersonal projects?\b/g, 'sideproject'],
  [/\bmade[\s-]up\b/g, 'madeup'],
  [/\bmak(e|es|ing) (things|stuff|it|facts)?\s?up\b/g, 'hallucinate'],
  [/\bmak(e|es|ing) up (things|stuff|facts)\b/g, 'hallucinate'],
  [/\bgood ?bye\b/g, 'bye'],
  [/\bopen to\b/g, 'opento'],
  [/\b(yuor|yor|yoru|youre|ur)\b/g, 'your'],
  [/\be-mail/g, 'email'],
  [/\bemail (id|address)\b|\bmail id\b|\b(your|ur) e?mail\b(?! ?\w)/g, 'emailaddress'],
  [/\byears? of experience\b/g, 'yoe experience'],
  [/\bdoes (gunratna|he|she)\b/g, 'do you'],
  [/\bhas (gunratna|he|she)\b/g, 'have you'],
  [/\b(is|was) (gunratna|he|she)( borkar)?\b/g, 'are you'],
  [/\bcan (gunratna|he|she)\b/g, 'can you'],
  [/\bgunratna'?s\b/g, 'your'],
  [/\b(his|her)\b/g, 'your'],
  [/\b(him|gunratna)\b/g, 'you'],
  [/\bborkar\b/g, ' '],
  [/(\d)[,\s](\d{3})\b/g, '$1$2'],
  [/(\d)k\b/g, '$1000'],
  [/(\d)\s?(%|percent|per cent)/g, '$1pc'],
  [/(\d)\+/g, '$1'],
];
// Words that mean the same here. Left side is replaced by the right side, after stemming.
const SAME = Object.fromEntries(
  Object.entries({
    resume: 'cv curriculum vitae',
    job: 'occupation profession employment employed employ',
    current: 'currently now present presently',
    experience: 'exp',
    gemini: 'gemeni',
    python: 'phyton pyton',
    classify: 'classification classifier',
    automate: 'automation automatic',
    production: 'prod',
    handle: 'handling',
    company: 'employer firm organisation organization',
    bill: 'invoice receipt gst',
    email: 'mail inbox',
    junk: 'spam',
    aadhaar: 'aadhar adhaar adhar',
    form: 'application',
    handwriting: 'handwritten handwrite',
    banned: 'debar debarment debarred ban blacklist debarmed',
    sebi: 'regulator',
    agent: 'agentic multiagent bot',
    code: 'coding codebase programming program',
    repo: 'repository',
    gcp: 'gcloud',
    kubernetes: 'k8s gke',
    result: 'outcome impact achieve achievement accomplish accomplishment benefit success',
    build: 'built make made create develop implement ship construct',
    work: 'working worked works',
    stack: 'techstack technology technologies framework library tool tooling',
    salary: 'ctc compensation pay paid package earn wage income remuneration lpa',
    join: 'onboard',
    relocate: 'relocation move moving shift',
    location: 'located based city',
    contact: 'reach connect',
    phone: 'mobile telephone cell whatsapp',
    college: 'university institute',
    study: 'studied education educate',
    degree: 'qualification',
    intern: 'internship',
    teach: 'taught teaching tutor teacher',
    mentor: 'mentoring mentorship',
    evaluate: 'evaluation eval evals assess',
    measure: 'metric',
    accuracy: 'accurate precise',
    cost: 'expensive cheap price money',
    hallucinate: 'hallucination invent fabricate',
    privacy: 'private confidential sensitive',
    deploy: 'deployment deploying host hosting serve serving',
    picture: 'image photo scan scanned',
    project: 'case',
    best: 'favourite favorite top proud proudest greatest impressive',
    hard: 'difficult difficulty challenge challenging tough tricky obstacle problem',
    why: 'reason',
    begin: 'start started',
    safe: 'safety secure guardrail',
    weakness: 'flaw shortcoming',
    specialise: 'specialize specialisation specialization speciality specialty expertise expert',
    strength: 'strong strongest',
    llm: 'llms',
    model: 'models',
    ml: 'machinelearning',
    hello: 'hi hey hiya',
    thanks: 'thank thankyou thx',
    architecture: 'architect design workflow flow pipeline diagram',
    optimise: 'optimize optimisation optimization',
    skill: 'competency ability',
    year: 'yr yrs',
    embedding: 'embeddings',
    vector: 'vectors',
    person: 'human people someone',
    improve: 'increase raise boost',
    stop: 'prevent avoid reduce',
    wrong: 'error mistake incorrect',
    demo: 'try',
    faster: 'quick quickly',
    review: 'reviewer critique',
    yes: 'approve approval approved',
  }).flatMap(([k, v]) => v.split(' ').map(w => [w, k])),
);
export const STOP = new Set(
  'a an the is are was were be been being am i me my you your yours u ur he she him her his they them we us our it its this that these those there here do does did done doing have has had having can could would should will shall may might must of in on at to for from with by as into about over under and or but not no so if then than too very just also any some all each every other such only own same more most much what which who whom whose when where how why please tell show give let know want need like get got go going see say said explain describe share ask really actually exactly basically right today one thing things stuff kind sort type way lot bit new use used using ever like five simply simple terms words days pls plz kindly within ever setup deal deals said sent against updated latest across per via etc eg ie ok okay sir madam dear bro'.split(
    ' ',
  ),
);
// Small words that still change the meaning of a question.
const WEIGHT = {
  who: 0.3,
  why: 0.4,
  when: 0.4,
  where: 0.45,
  how: 0.15,
  what: 0.12,
  which: 0.12,
  use: 0.2,
  used: 0.2,
  new: 0.4,
  one: 0.15,
  own: 0.2,
  latest: 0.1,
  updated: 0.1,
  setup: 0.1,
  exp: 0.3,
  your: 0.08,
  you: 0.1,
};
const LIGHT = new Set([
  'ai',
  'project',
  'work',
  'build',
  'system',
  'experience',
  'job',
  'model',
  'code',
  'person',
  'data',
  'company',
  'good',
  'big',
  'time',
  'current',
  'day',
  'team',
  'type',
  'handle',
  'help',
  'answer',
  'question',
  'technical',
  'part',
  'user',
]);

export const stem = w => {
  if (w.length < 4 || /\d/.test(w)) return w;
  let s = w;
  if (/ies$/.test(s) && s.length > 4) s = s.slice(0, -3) + 'y';
  else if (/(ss|us|is)$/.test(s));
  else if (/(sh|ch|x|z|ss)es$/.test(s)) s = s.slice(0, -2);
  else if (/s$/.test(s)) s = s.slice(0, -1);
  if (/ing$/.test(s) && s.length > 5) {
    s = s.slice(0, -3);
    if (/([^aeiouls])\1$/.test(s)) s = s.slice(0, -1);
  } else if (/ed$/.test(s) && s.length > 4) {
    s = s.slice(0, -2);
    if (/([^aeiouls])\1$/.test(s)) s = s.slice(0, -1);
  }
  if (/tion$/.test(s) && s.length > 6 && s !== 'production') s = s.slice(0, -3);
  if (/e$/.test(s) && s.length > 4) s = s.slice(0, -1);
  return s;
};
const SAMES = {};
for (const [a, b] of Object.entries(SAME)) {
  SAMES[a] = stem(b);
  SAMES[stem(a)] = stem(b);
}
export const canon = w => SAMES[w] || SAMES[stem(w)] || stem(w);
export const split = s => {
  let t =
    ' ' +
    String(s)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '') +
    ' ';
  for (const [a, b] of PHRASES) t = t.replace(a, b);
  return t.match(/[a-z0-9]+(?:[+#]+)?/g) || [];
};

// ---- the words this site knows, and how often it uses them. Anything else in a question is a stranger.
export const vocabulary = new Map();
const learn = (words, k = 1) => words.forEach(w => vocabulary.set(w, (vocabulary.get(w) || 0) + k));
for (const p of PASSAGES) [p.q, p.title, p.text, ...p.asks].forEach(t => learn(split(t)));
for (const w of [...Object.keys(SAMES), ...Object.keys(MISSING)]) if (!vocabulary.has(w)) vocabulary.set(w, 1);
for (const c of CONCEPTS) [c.name, ...c.aka].forEach(t => learn(split(t)));
learn([...STOP], 5);

// One letter wrong, missing, extra or swapped. For five letter words only a slip inside the word counts, or shoes would become shows.
const typo = (w, k) =>
  near1(w, k) &&
  (w.length > 5 ||
    (w.slice(-1) === k.slice(-1) && (w.length !== k.length || [...w].sort().join() === [...k].sort().join())));
const near1 = (a, b) => {
  if (a === b) return true;
  const la = a.length,
    lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb)
    return (
      a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
    );
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
};
const list = [...vocabulary.keys()].filter(w => w.length > 3);
const isKnown = w => vocabulary.has(w) || vocabulary.has(stem(w)) || SAMES[stem(w)];
export const fix = w => {
  // spelling, only for words nobody here has seen
  if (isKnown(w) || w.length < 5 || /\d/.test(w)) return w;
  let best = w,
    n = 0;
  const look = same => {
    for (const k of list)
      if (Math.abs(k.length - w.length) < 2 && same(k) && typo(w, k) && vocabulary.get(k) > n) {
        best = k;
        n = vocabulary.get(k);
      }
  };
  look(k => k[0] === w[0]);
  if (best === w) look(k => k.slice(-3) === w.slice(-3));
  return best;
};

// A question as words: raw (spelling fixed), canon -> weight, and the strangers in it.
const stops = new Set([...STOP].filter(w => !['why', 'who', 'when', 'where'].includes(w)).map(canon));
export const isSmall = c => stops.has(c);
export const isLight = c => LIGHT.has(c);
export const weigh = (c, raw, idf) =>
  WEIGHT[raw] ??
  WEIGHT[c] ??
  (stops.has(c) ? 0.06 : LIGHT.has(c) ? 0.45 * Math.max(0.5, idf(c)) + 0.1 : idf(c) ? 0.35 + idf(c) : 0.7);
export function read(question) {
  const first = split(question),
    raw = split(first.map(fix).join(' '));
  return { raw, fixed: raw.join(' '), strangers: raw.filter(w => !isKnown(w) && !/^\d/.test(w)) };
}
