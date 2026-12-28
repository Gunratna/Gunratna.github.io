// The trial: which free models are worth having? The same questions go to every candidate, through the same prompt a visitor's question gets,
// a few each minute and never more than a share of the day. What they wrote is kept as it came, together with what our own check made of it.
import PLAN from './trial-plan.json';
import { callModel } from './adapters.js';
import { check, shelf, OPEN } from '../../engine/check.js';
import { parse, buildSort, readSort } from '../../engine/prompt.js';
import { numbersIn } from '../../engine/numbers.js';

export const TOGETHER = 5; // answers a minute, or
export const SORTS = 12; // questions to sort, which take one word each
export const SHARE = { neurons: 5500, calls: 38 }; // the most the whole trial may use, also when it runs into a second day. The rest is for visitors
export const LEAVE = { neurons: 3000, calls: 8 }; // and it stops earlier when visitors have been busy
export const JOBS = [
  ...PLAN.sort.questions.flatMap((_, n) => PLAN.sort.models.map(id => ({ key: `s${n}.${id}`, n, sort: id }))),
  ...PLAN.rerank.questions.flatMap((_, n) => PLAN.rerank.models.map(id => ({ key: `r${n}.${id}`, n, rerank: id }))),
  ...PLAN.jobs.map(([n, id]) => ({ key: `${n}.${id}`, n, id })),
];
const source = id => PLAN.models.find(m => m.id === id),
  priced = (s, tokensIn, tokensOut) => (s.pay === 'calls' ? 1 : (tokensIn * s.in + tokensOut * s.out) / 1e6);
export const unitOf = job => (job.rerank ? 'neurons' : source(job.id || job.sort).pay);
export const guess = job => {
  if (job.rerank) return 2;
  if (job.sort) return priced(source(job.sort), 340, 10);
  const q = PLAN.questions[job.n];
  return priced(source(job.id), (PLAN.rules[q.r].length + q.ask.length) / 3.8, 400);
};

// What our check makes of an answer: the same code that stands between a model and a visitor.
export function verdict(q, text) {
  const facts = [...q.ask.matchAll(/^\[([^\]]+)\] ([^:]*): (.*)$/gm)].map(([, id, of, text]) => ({ id, of, text }));
  for (const f of facts) if (f.id.startsWith('nt-')) shelf.set(f.id, { ...f, about: 'ai', cites: [], numbers: numbersIn(f.text) });
  const said = parse(text),
    r = check(said, q.ai ? [...facts, { id: OPEN }] : facts, q.ai ? { ai: true, asked: numbersIn(q.q) } : {});
  return {
    ok: r.ok,
    unsure: !!r.unsure,
    of: r.sentences || 0,
    general: r.general || 0,
    dropped: (r.dropped || []).map(d => [d.rule, d.why]),
    json: said.answer.length > 0 || !!said.unsure,
  };
}

async function one(job, env, library /* id -> the passage */) {
  const t0 = Date.now();
  if (job.rerank) {
    const { q, ids } = PLAN.rerank.questions[job.n];
    const contexts = ids.map(id => ({ text: library(id).slice(0, 1200) })),
      r = await env.AI.run(job.rerank, { query: q, contexts, top_k: ids.length });
    return {
      order: (r.response || r).map(x => ids[x.id]).slice(0, 5),
      ms: Date.now() - t0,
      spent: contexts.reduce((n, c) => n + (c.text.length + q.length) / 3.8, 0) * 283e-6,
    };
  }
  const s = source(job.id || job.sort),
    q = job.sort ? PLAN.sort.questions[job.n] : PLAN.questions[job.n],
    messages = job.sort
      ? buildSort(q)
      : [
          { role: 'system', content: PLAN.rules[q.r] },
          { role: 'user', content: q.ask },
        ];
  let first = 0;
  const r = await callModel(env)(s, messages, {
      maxTokens: job.sort ? 8 : q.kind === 'howto' ? 700 : 500,
      signal: AbortSignal.timeout(job.sort ? 15e3 : 45e3),
      onText: () => (first ||= Date.now() - t0),
    }),
    done = { in: r.tokensIn, out: r.tokensOut, ms: Date.now() - t0, first, spent: priced(s, r.tokensIn || 0, r.tokensOut || 0) };
  return job.sort ? { ...done, text: r.text.slice(0, 60), word: readSort(r.text) } : { ...done, text: r.text, ...verdict(q, r.text) };
}

export async function trial(env, shared, library) {
  const jobs = await shared.trialNext();
  // Cloudflare keeps six connections open at once for one run, so no more than six at a time
  for (let i = 0; i < jobs.length; i += 6)
    await Promise.all(
      jobs.slice(i, i + 6).map(async job => {
        const done = await one(job, env, library).catch(e => ({
          error: String(e.message).slice(0, 300),
          hard: !!e.hard,
          spent: unitOf(job) === 'calls' ? 1 : guess(job) / 2, // a failed call may count at the source too, so it counts here
        }));
        await shared.trialDone(job, done);
      }),
    );
  return jobs.length;
}

// The result so far, in numbers. With ?sort, ?rerank, ?q=7 or ?q=0-5 it gives the words themselves, so that a person can read and judge them.
export function trialReport(rows, today, ask) {
  const pick = (list, f) => list.map(f).filter(x => x !== undefined),
    mid = L => (L.length ? [...L].sort((a, b) => a - b)[L.length >> 1] : null);
  if (ask.has('sort')) return Object.fromEntries(PLAN.sort.models.map(id => [id, PLAN.sort.questions.map((_, n) => rows[`s${n}.${id}`]?.word || rows[`s${n}.${id}`]?.error?.slice(0, 40) || '-').join(' ')]));
  if (ask.has('rerank'))
    return Object.fromEntries(PLAN.rerank.models.map(id => [id, PLAN.rerank.questions.map((_, n) => rows[`r${n}.${id}`]?.order?.join(' ') || rows[`r${n}.${id}`]?.error || '-')]));
  if (ask.has('q')) {
    // ?q=7 for one question, ?q=0-5 for a few at once
    const [from, to = from] = ask.get('q').split('-').map(Number),
      one = (q, n) => ({ n, q: q.q, set: q.set, said: Object.fromEntries(pick(PLAN.models, m => (rows[`${n}.${m.id}`] ? [m.id, rows[`${n}.${m.id}`].error || rows[`${n}.${m.id}`].text] : undefined))) });
    return PLAN.questions.map(one).slice(from, to + 1);
  }
  return {
    of: JOBS.length,
    done: Object.keys(rows).length,
    today,
    sort: PLAN.sort.models.map(id => {
      const R = pick(PLAN.sort.questions, (_, n) => rows[`s${n}.${id}`]);
      return { id, done: R.length, failed: R.filter(r => r.error).length, noWord: R.filter(r => !r.error && !r.word).length, ms: mid(R.map(r => r.ms)), spent: +(R.reduce((a, r) => a + r.spent, 0) / (R.length || 1)).toFixed(2) };
    }),
    models: PLAN.models.map(m => {
      const R = PLAN.questions.map((q, n) => [q, rows[`${n}.${m.id}`]]).filter(x => x[1]),
        good = R.filter(x => !x[1].error),
        sets = {},
        rules = {};
      for (const [q, r] of R) {
        const s = (sets[q.set] ||= [0, 0]);
        s[1]++;
        if (r.ok) s[0]++;
        for (const [rule] of r.dropped || []) rules[rule] = (rules[rule] || 0) + 1;
      }
      return {
        id: m.id,
        done: R.length,
        failed: R.length - good.length,
        error: R.find(x => x[1].error)?.[1].error,
        passed: good.filter(x => x[1].ok).length,
        unsure: good.filter(x => x[1].unsure).length,
        notJson: good.filter(x => !x[1].json).length,
        sets,
        rules,
        first: mid(good.map(x => x[1].first)),
        ms: mid(good.map(x => x[1].ms)),
        out: mid(good.map(x => x[1].out || 0)),
        units: m.pay === 'neurons' ? +(good.reduce((a, x) => a + x[1].spent, 0) / (good.length || 1)).toFixed(1) : 0,
      };
    }),
    rerank: PLAN.rerank.models.map(id => ({ id, done: PLAN.rerank.questions.filter((_, n) => rows[`r${n}.${id}`]).length })),
  };
}
