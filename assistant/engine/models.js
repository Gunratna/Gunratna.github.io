// Which model? One gate to every free source, so that adding or losing one is a small change and the site keeps working with any of them missing.
// Rates are Cloudflare's own: neurons for a million tokens in, and out. developers.cloudflare.com/workers-ai/platform/pricing, read 24 Dec 2026.
import W from './weights.js';
export const SOURCES = [
  {
    id: 'small',
    name: 'Granite 4.0 Micro',
    model: '@cf/ibm-granite/granite-4.0-h-micro',
    where: 'Cloudflare',
    size: 'small',
    pay: 'neurons',
    in: 1542,
    out: 10158,
    wait: 0.8,
    note: 'The lightest one. Good for short, plain answers.',
  },
  {
    id: 'qwen',
    name: 'Qwen3 30B',
    model: '@cf/qwen/qwen3-30b-a3b-fp8',
    where: 'Cloudflare',
    size: 'medium',
    pay: 'neurons',
    in: 4625,
    out: 30475,
    wait: 1.6,
    note: 'Good all round. Thinks out loud, which uses more tokens.',
    extra: 1.6,
  },
  {
    id: 'medium',
    name: 'Gemma 4 26B',
    model: '@cf/google/gemma-4-26b-a4b-it',
    where: 'Cloudflare',
    size: 'medium',
    pay: 'neurons',
    in: 9091,
    out: 27273,
    wait: 1.5,
    note: 'Good at explaining in plain words.',
  },
  {
    id: 'large',
    name: 'GPT-OSS 120B',
    model: '@cf/openai/gpt-oss-120b',
    where: 'Cloudflare',
    size: 'large',
    pay: 'neurons',
    in: 31818,
    out: 68182,
    wait: 2.5,
    note: 'The heaviest one. For comparisons and open questions.',
  },
  {
    id: 'own',
    name: 'Own model, 7B',
    model: '@cf/mistral/mistral-7b-instruct-v0.2-lora',
    where: 'Cloudflare',
    size: 'own',
    pay: 'neurons',
    in: 10000,
    out: 17300,
    wait: 1.5,
    assumed: true,
    off: true,
    note: 'Mistral 7B with an adapter trained for this site. Its rate is assumed to be that of plain Mistral 7B.',
  },
  {
    id: 'zero',
    name: 'Own model on Hugging Face',
    model: 'zerogpu',
    where: 'Hugging Face ZeroGPU',
    size: 'own',
    pay: 'free',
    in: 0,
    out: 0,
    wait: 40,
    asleep: true,
    off: true,
    note: 'Costs nothing, but it sleeps when nobody uses it, so it suits night work better than a visitor who waits.',
  },
  {
    id: 'intellect',
    name: 'Intellect 4',
    model: 'prime-intellect/intellect-4:free',
    where: 'OpenRouter',
    size: 'outside',
    pay: 'calls',
    in: 0,
    out: 0,
    wait: 1.6,
    note: 'A large outside model. One of 50 calls a day.',
  },
  {
    id: 'particle',
    name: 'Particle 1',
    model: 'particle-ai/particle-1:free',
    where: 'OpenRouter',
    size: 'outside',
    pay: 'calls',
    in: 0,
    out: 0,
    wait: 4,
    note: 'Backup outside model.',
  },
  {
    id: 'gemma31',
    name: 'Gemma 4 31B',
    model: 'google/gemma-4-31b-it:free',
    where: 'OpenRouter',
    size: 'outside',
    pay: 'calls',
    in: 0,
    out: 0,
    wait: 6,
    note: 'Backup outside model.',
  },
];
export const cost = (s, tokensIn = 800, tokensOut = 180) =>
  s.pay === 'neurons' ? (tokensIn * s.in + tokensOut * (s.extra || 1) * s.out) / 1e6 : 0;

// What a big paid model would have cost for the same question. GPT-6.2 Sol on OpenRouter, $2 in and $10 out for a million tokens, read 24 Dec 2026.
export const PAID = { name: 'GPT-6.2 Sol', in: 2, out: 10 };
export const paid = (i = 800, o = 180) => (i * PAID.in + o * PAID.out) / 1e6;

// First guesses at how often each one gives a good answer, by kind of question. GUESSES, not measured: a test of 60 marked answers each replaces them.
const GUESS = {
  //        fact explain compare detail open
  small: [0.86, 0.74, 0.62, 0.6, 0.55],
  qwen: [0.88, 0.82, 0.8, 0.8, 0.74],
  medium: [0.88, 0.86, 0.8, 0.78, 0.75],
  large: [0.91, 0.89, 0.91, 0.9, 0.85],
  own: [0.88, 0.8, 0.7, 0.74, 0.6],
  zero: [0.86, 0.78, 0.68, 0.72, 0.58],
  intellect: [0.91, 0.89, 0.89, 0.9, 0.87],
  particle: [0.89, 0.87, 0.86, 0.86, 0.83],
  gemma31: [0.88, 0.87, 0.82, 0.8, 0.78],
};
export const KINDS = ['fact', 'explain', 'compare', 'detail', 'open'];
const HOLD = 30,
  KEEP = 0.985; // the guess weighs as much as 30 marks, and old marks fade, so a model that got worse is noticed

// What kind of writing does it need, and how far is that beyond a written answer?
const NEED = [
  [
    'compare',
    0.5,
    /\b(compare|comparison|versus|vs|difference between|differ|which (one )?(is|was) (better|harder|best)|better than|in common|similar\w*|trade-?offs?)\b/i,
  ],
  [
    'explain',
    0.45,
    /\b(like i'?m|like i am|five year old|(\d+|five|ten)[- ]year[- ]old|to (my|a) (grand\w+|mother|mom|mum|dad|child|kid|non.?tech\w*|recruiter|layman)|in (plain|simple|layman'?s?|one) (words|terms|english|sentence)|for dummies|analogy|metaphor)\b/i,
  ],
  [
    'open',
    0.5,
    /\b(would (you|it|this|that|the|your|these|any)|could (you|it|this|that|the|your|these) (work|be used|handle|help)|what if|if you (had|could)|suppose|imagine|how would|do differently|improve (it|this)|apply (it|this|that) to|use (it|this|that) for|recommend|advice|lessons?|learn(ed|t)?)\b/i,
  ],
  [
    'detail',
    0.3,
    /\b(in (more )?detail|deep(er)? dive|step by step|walk me through|exactly how|technical(ly)?|under the hood|end to end)\b/i,
  ],
];
export function need(text) {
  for (const [kind, beyond, r] of NEED) if (r.test(text)) return { kind, beyond };
  return { kind: 'fact', beyond: 0 };
}

// A draw from Beta(a, b), by way of two gamma draws. This is the whole of Thompson sampling: draw once for each model, take the highest.
const gamma = (k, rnd) => {
  if (k < 1) return gamma(k + 1, rnd) * rnd() ** (1 / k);
  const d = k - 1 / 3,
    c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const u1 = rnd() || 1e-9,
      x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rnd()),
      v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(rnd() || 1e-9) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
};
export const beta = (a, b, rnd = Math.random) => {
  const x = gamma(a, rnd),
    y = gamma(b, rnd);
  return x / (x + y);
};

export class Gateway {
  constructor({ now = () => Date.now(), random = Math.random, explore = true, saved = null } = {}) {
    this.now = now;
    this.random = random;
    this.explore = explore;
    this.adapters = {};
    this.marks = {};
    this.health = {};
    if (saved) {
      this.marks = saved.marks || {};
      this.health = saved.health || {};
    }
  }
  // An adapter is { id, call(messages, { model, maxTokens, signal, onText }) -> { text, tokensIn, tokensOut } }. That is all a new source has to bring.
  connect(adapter) {
    this.adapters[adapter.id] = adapter;
    return this;
  }
  drop(id) {
    delete this.adapters[id];
    return this;
  }
  #h(id) {
    return (this.health[id] ||= { fails: 0, restUntil: 0, wait: null });
  }
  state(s) {
    if (!this.adapters[s.id]) return 'not connected';
    const h = this.#h(s.id);
    return h.restUntil > this.now() ? 'resting' : s.asleep && !h.awake ? 'asleep' : 'ready';
  }
  counts(id, kind) {
    const g = GUESS[id][KINDS.indexOf(kind)] ?? 0.8,
      m = this.marks[`${id}.${kind}`] || { good: 0, bad: 0 };
    return { good: g * HOLD + m.good, bad: (1 - g) * HOLD + m.bad, seen: Math.round(m.good + m.bad) };
  }
  quality(id, kind) {
    const c = this.counts(id, kind);
    return c.good / (c.good + c.bad);
  }
  // After each answer: did it pass the check, did a visitor like it.
  mark(id, kind, good) {
    const k = `${id}.${kind}`,
      m = (this.marks[k] ||= { good: 0, bad: 0 });
    m.good = m.good * KEEP + (good ? 1 : 0);
    m.bad = m.bad * KEEP + (good ? 0 : 1);
  }
  // ---- a source that fails is rested, longer each time. When the rest is over one question may try it again, and only a good answer clears it.
  worked(id, seconds) {
    const h = this.#h(id);
    h.fails = 0;
    h.restUntil = 0;
    h.awake = true;
    h.wait = h.wait === null ? seconds : h.wait * 0.7 + seconds * 0.3;
  }
  failed(id, { until = 0, hard = false } = {}) {
    const h = this.#h(id);
    h.fails++;
    h.trying = false;
    if (until > this.now()) h.restUntil = until;
    else if (h.fails > 1 || hard) h.restUntil = this.now() + Math.min(36e5, 3e4 * 2 ** (h.fails - 1));
  }

  // free: chance the best free answer is right. -> { source, others: [{ id, name, score, why }], gain, bar, say }
  // Score = how often it is good, minus how good the free answer already is, minus the price of what it uses, minus a little for waiting.
  pick(kind, free, day, { tokensIn = 800, tokensOut = 180, not = [] } = {}) {
    const rows = SOURCES.map(s => {
      const state = this.state(s),
        neurons = cost(s, tokensIn, tokensOut),
        q = this.quality(s.id, kind),
        c = this.counts(s.id, kind),
        drawn = this.explore ? beta(c.good, c.bad, this.random) : q,
        bar = s.pay === 'free' ? 0 : day.bar(s.pay, neurons),
        wait = this.#h(s.id).wait ?? s.wait;
      const out =
        state === 'not connected'
          ? 'not connected'
          : state === 'resting'
            ? 'resting after an error'
            : not.includes(s.id)
              ? 'just failed'
              : s.pay === 'neurons' && day.left() < neurons
                ? 'not enough neurons left'
                : s.pay === 'calls' && day.left('calls') < 1
                  ? 'no outside calls left'
                  : null;
      const score =
        drawn -
        free -
        bar -
        neurons * W.thrift.neuron -
        Math.min(0.35, Math.max(0, wait - 1) * 0.008) -
        (s.pay === 'calls' ? W.thrift.call : 0); // thrift holds even on a quiet day: a heavier model has to earn its extra neurons
      return {
        source: s,
        id: s.id,
        name: s.name,
        neurons,
        quality: q,
        gain: q - free,
        bar,
        score,
        state,
        why: out || (score <= 0 ? 'too little gained for its price' : null),
        able: !out,
      };
    }).sort((a, b) => b.score - a.score);
    const able = rows.filter(r => r.able),
      go = able.find(r => r.score > 0) || null,
      best = able.reduce((a, r) => Math.max(a, r.gain), 0),
      cheapest = able.length ? Math.min(...able.map(r => r.bar)) : day.bar();
    const others = rows
      .filter(r => r !== go)
      .map(r => ({
        id: r.id,
        name: r.name,
        score: +r.score.toFixed(3),
        neurons: +r.neurons.toFixed(1),
        why: r.why || 'scored lower',
      }));
    const word = {
      fact: 'a plain fact',
      explain: 'explaining in plain words',
      compare: 'a comparison',
      detail: 'a detailed answer',
      open: 'an open question',
    }[kind];
    return {
      source: go?.source || null,
      neurons: go?.neurons || 0,
      quality: go?.quality || 0,
      gain: go ? go.gain : best,
      bar: go ? go.bar : cheapest,
      able: able.length,
      others,
      say: go
        ? `${go.name} is good enough for ${word}${go.source.pay === 'calls' ? ' and uses one of the 50 outside calls' : ` and costs about ${Math.round(go.neurons)} neurons`}`
        : able.length
          ? 'No model would add enough for what it costs right now'
          : 'No model is connected right now',
    };
  }
  list(kind = 'fact') {
    return SOURCES.map(s => ({
      id: s.id,
      name: s.name,
      where: s.where,
      size: s.size,
      neurons: +cost(s).toFixed(1),
      assumed: !!s.assumed,
      state: this.state(s),
      good: Object.fromEntries(KINDS.map(k => [k, +this.quality(s.id, k).toFixed(2)])),
      seen: KINDS.reduce((a, k) => a + this.counts(s.id, k).seen, 0),
      note: s.note,
    }));
  }
  toJSON() {
    return { marks: this.marks, health: this.health };
  }
}
