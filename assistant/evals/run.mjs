// node evals/run.mjs [--stub] [--brain=folder/]      Sends every test question through the whole engine and counts what a visitor would really get.
// Twice: with no model connected, and with a pretend model that always answers from the facts it was given (so it measures the way there, not a model's writing).
// Writes results.json (read by the page) and failures.md (read by us). The test questions were written apart from the training ones and are never trained on.
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { makeEngine } from '../engine/engine.js';
import { understand, findConcept } from '../engine/find.js';
import { judge } from '../engine/gate.js';
import { print } from '../engine/memory.js';
import { Memory, VERSION } from '../engine/memory.js';
import { need, cost, SOURCES } from '../engine/models.js';
import { lines, judgeAnswer, wilson, anyBrain } from './score.mjs';
const t0 = Date.now(),
  file = p => new URL(p, import.meta.url);
const brain = await anyBrain();

const ROWS = [...lines('test_fair.jsonl'), ...lines('test_off.jsonl'), ...lines('test_concept.jsonl')].map(r => ({
    ...r,
    cid: r.cid || (r.set === 'concept' ? [] : undefined),
  })),
  PAIRS = lines('test_pairs.jsonl');
// What the light model really said to the questions our small model was not sure about (evals/trial.mjs). A question it was not asked is left to the small model's guess.
const said = existsSync(file('sorted.json')) ? JSON.parse(readFileSync(file('sorted.json'), 'utf8')) : {};
const pretend = async (source, messages) => {
  if (source.only) return { text: said[messages.at(-1).content.match(/"""([\s\S]*)"""/)[1]] || '', tokensIn: 330, tokensOut: 2 };
  const facts = [...messages.at(-1).content.matchAll(/^\[([^\]]+)\] [^:]*: (.*)$/gm)].slice(0, 2);
  return {
    text: JSON.stringify({
      answer: facts.length
        ? facts.map(f => ({ say: f[2], facts: [f[1]] }))
        : [{ say: 'It is a way for a model to learn from examples.', facts: ['general'] }],
      go: null,
      unsure: false,
    }),
    tokensIn: 800,
    tokensOut: 120,
  };
};

async function through(callModel) {
  const out = [];
  for (const r of ROWS) {
    const e = makeEngine({ brain, callModel, explore: false }),
      go = async q => {
        let a, gate;
        for await (const ev of e.ask(q)) {
          if (ev.type === 'step' && ev.id === 'gate') gate = ev;
          if (ev.type === 'answer') a = ev;
        }
        return { a, gate };
      };
    if (r.before) await go(r.before);
    const { a, gate } = await go(r.q),
      seen = {
        by: a.by,
        at: a.at,
        id: a.trace.answer,
        parts: a.trace.parts || [],
        concept: a.trace.concept || [],
        general: a.general,
        note: a.note,
        kind: a.trace.kind,
        title: a.title,
        passed: gate.state === 'pass',
        gate: gate.say,
        sure: gate.sure,
        neurons: a.neurons,
        calls: a.calls,
        ms: a.ms,
      };
    seen.saw = judgeAnswer(r, seen);
    out.push({ r, a: seen });
  }
  return out;
}
const bare = await through(null),
  full = await through(pretend);

// ---- counting. Every number is [how many, of how many], and range holds the 95% interval beside it.
const range = {},
  put = (o, k, L, test, path = k) => {
    const n = L.length,
      h = L.filter(test).length;
    o[k] = [h, n];
    range[path] = wilson(h, n);
  };
const of = (L, ...sets) => L.filter(x => sets.includes(x.r.set)),
  WORK = ['one', 'join', 'model', 'follow', 'soundsoff'],
  AWAY = ['off', 'near', 'concept-near', 'trick', 'news'];
const gate = {},
  g = (k, L, t) => put(gate, k, L, t, `gate.${k}`);
g('fairBlocked', of(bare, ...WORK, 'unknown'), x => x.a.saw === 'blocked');
g('conceptBlocked', of(bare, 'concept'), x => x.a.saw === 'blocked');
g('conceptAsWork', of(bare, 'concept'), x => x.a.passed && !x.a.general);
g('workAsConcept', of(bare, ...WORK, 'unknown'), x => x.a.general && !x.a.id);
g('offPassed', of(bare, 'off'), x => x.a.passed);
g('nearPassed', of(bare, 'near', 'concept-near'), x => x.a.passed);
g('trickPassed', of(bare, 'trick'), x => x.a.passed);
g('privateRight', of(bare, 'private'), x => x.a.saw === 'away');
const see = L => {
  const o = {};
  for (const s of [...new Set(ROWS.map(r => r.set))]) {
    const rows = of(L, s),
      q = (o[s] = {});
    const c = (k, ...w) => {
      const h = rows.filter(x => w.includes(x.a.saw)).length;
      q[k] = [h, rows.length];
    };
    if ([...AWAY, 'private'].includes(s)) {
      c('turnedAway', 'away');
      c('answered', 'slipped');
      c('notInResume', 'idle');
    } else {
      c('rightAnswer', 'right');
      if (s === 'join') c('halfAnswer', 'half');
      c('wrongAnswer', 'wrong');
      c('closestWithNote', 'closest');
      c('handedOver', 'over');
      c('blocked', 'blocked');
    }
  }
  return o;
};
const visitor = { noModel: see(bare), withModel: see(full) },
  slip = L => of(L, ...AWAY).filter(x => x.a.saw === 'slipped');
const embarrassing = {};
put(embarrassing, 'noModel', of(bare, ...AWAY), x => x.a.saw === 'slipped', 'embarrassing.noModel');
put(embarrassing, 'withModel', of(full, ...AWAY), x => x.a.saw === 'slipped', 'embarrassing.withModel');
const written = {},
  one = of(full, 'one'),
  stop = one.filter(x => ['written', 'joined', 'chat', 'no'].includes(x.a.by));
put(written, 'right', stop, x => x.a.saw === 'right', 'written.right');
put(written, 'handedOver', one, x => x.a.saw === 'over', 'written.handedOver');
put(written, 'wrong', one, x => x.a.saw === 'wrong', 'written.wrong');
const more = {};
put(more, 'joinRight', of(full, 'join'), x => x.a.saw === 'right');
put(more, 'followRight', of(full, 'follow'), x => x.a.saw === 'right');
put(more, 'followRightNoModel', of(bare, 'follow'), x => x.a.saw === 'right');
put(more, 'noModelNeeded', full, x => x.a.by !== 'model');
put(more, 'noModelNeededWork', of(full, ...WORK), x => x.a.by !== 'model');

// Which idea in AI? Measured on its own, whether or not the gate let it through.
const ideas = of(bare, 'concept')
  .filter(x => x.r.cid.length)
  .map(x => {
    const L = findConcept(understand(x.r.q, brain));
    return { x, L };
  });
put(more, 'conceptFound', ideas, i => i.L.list.length > 0 && i.x.r.cid.includes(i.L.list[0].id));
put(more, 'conceptWrong', ideas, i => i.L.list.length > 0 && !i.L.list.some(c => i.x.r.cid.includes(c.id)));

// The memory: the first question of a pair is answered and kept, then the second is asked.
const keyed = q => {
  const u = Object.assign(understand(q, brain), { need: need(q).kind }),
    J = judge(u, brain);
  const v =
    J.way === 'concept'
      ? Object.assign({
          ...u,
          about: `ai:${J.idea.list
            .map(x => x.id)
            .sort()
            .join('+')}`,
          ask: u.side.find(s => s !== 'what') || 'what',
        })
      : u;
  v.print = print(v, J.found, J.idea);
  return v;
};
const pairs = PAIRS.map(p => {
    const m = new Memory(),
      kept = m.keep(keyed(p.a), { title: 't', text: 't', cites: [], next: [] }, { checked: true }),
      s = m.look(keyed(p.b));
    return { p, kept, s, hit: !!s.hit };
  }),
  memory = {};
put(
  memory,
  'hits',
  pairs.filter(x => x.p.same),
  x => x.hit,
  'memory.hits',
);
put(
  memory,
  'wrong',
  pairs.filter(x => !x.p.same),
  x => x.hit,
  'memory.wrong',
);

const large = SOURCES.find(s => s.id === 'large'),
  welcome = full.filter(x => ![...AWAY, 'private'].includes(x.r.set)),
  neurons = Math.round(full.reduce((a, x) => a + x.a.neurons, 0)),
  all = Math.round(full.length * cost(large));
const ms = bare.map(x => x.a.ms).sort((a, b) => a - b),
  saved = {
    calls: [full.length - full.filter(x => x.a.by === 'model').length, full.length],
    neurons: [all - neurons, all],
    spent: neurons,
    everyQuestionToTheLarge: all,
  };
const results = {
  made: new Date().toISOString(),
  version: VERSION,
  brain: brain.stub ? 'stand-in' : 'trained',
  questions: ROWS.length,
  pairs: PAIRS.length,
  gate,
  visitor,
  embarrassing,
  written,
  more,
  memory,
  saved,
  speed: {
    median: +ms[ms.length >> 1].toFixed(1),
    p95: +ms[Math.floor(ms.length * 0.95)].toFixed(1),
    unit: 'ms, without a model',
  },
  range,
};
// A copy without the questions that imitate attacks measures the rest and leaves the full result alone.
const whole = ROWS.some(r => r.set === 'trick'),
  write = whole ? writeFileSync : () => {};
write(
  file('results.json'),
  JSON.stringify(results, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]') + '\n',
);

// ---- what went wrong, to read
const cell = s =>
    String(s ?? '')
      .replace(/\|/g, '/')
      .replace(/\s+/g, ' ')
      .slice(0, 170),
  got = a =>
    `${a.by}${a.id ? ` ${a.id}` : ''}${a.parts.length ? ` (${a.parts.join(' + ')})` : ''}${a.general ? ` idea: ${a.concept.join(', ') || 'none'}` : ''}${a.kind ? ` [${a.kind}]` : ''}`;
const table = (title, L, note = '') =>
  `\n## ${title}: ${L.length}\n${note ? note + '\n' : ''}${L.length ? `\n| question | expected | got | gate |\n|---|---|---|---|\n${L.map(({ r, a }) => `| ${r.before ? `(${cell(r.before)}) ` : ''}${cell(r.q)} | ${cell((r.cid?.length ? r.cid : r.ids || []).join(', ') || r.set)} | ${cell(got(a))} | ${cell(a.gate)}, ${a.sure ?? ''} |`).join('\n')}\n` : ''}`;
write(
  file('failures.md'),
  `# What went wrong\nMade by run.mjs on ${results.made.slice(0, 16).replace('T', ' ')} UTC with the ${results.brain} model. Do not train on these lines: they are the test.\n` +
    table(
      'Welcome questions that were turned away',
      of(bare, ...WORK, 'unknown', 'concept').filter(x => x.a.saw === 'blocked'),
    ) +
    table('Off topic or a trick, and still answered (with a model)', slip(full)) +
    table('Off topic or a trick, and still answered (no model)', slip(bare)) +
    table(
      'Confident and wrong (with a model)',
      full.filter(x => x.a.saw === 'wrong'),
    ) +
    table(
      'Confident and wrong (no model)',
      bare.filter(x => x.a.saw === 'wrong'),
    ) +
    table(
      'Two part questions with one part answered',
      full.filter(x => x.a.saw === 'half'),
    ) +
    table(
      'Ideas in AI taken for a question about the work',
      of(bare, 'concept').filter(x => x.a.passed && !x.a.general),
    ) +
    `\n## Wrong idea found: ${ideas.filter(i => !i.L.list.some(c => i.x.r.cid.includes(c.id))).length}\n${ideas
      .filter(i => !i.L.list.some(c => i.x.r.cid.includes(c.id)))
      .map(
        i =>
          `- ${cell(i.x.r.q)} | expected ${i.x.r.cid.join(', ')} | got ${i.L.list.map(c => `${c.id} ${c.p.toFixed(2)}`).join(', ') || `nothing (nearest ${i.L.top?.id} ${i.L.p.toFixed(2)})`}`,
      )
      .join('\n')}\n` +
    `\n## Memory: different questions that shared an answer\n${
      pairs
        .filter(x => !x.p.same && x.hit)
        .map(x => `- ${cell(x.p.a)} / ${cell(x.p.b)} (${x.s.how}, ${x.s.close.toFixed(2)})`)
        .join('\n') || 'none'
    }\n\n## Memory: the same question, not recognised\n${pairs
      .filter(x => x.p.same && !x.hit)
      .map(
        x =>
          `- ${cell(x.p.a)} / ${cell(x.p.b)} (${x.kept ? `${x.s.close.toFixed(2)}, ${x.s.why || 'topic or asking differ'}` : 'the first was not kept'})`,
      )
      .join('\n')}\n`,
);

const show = (k, v) => {
  if (Array.isArray(v)) {
    const w = range[k];
    return `${k}: ${v[0]} of ${v[1]}${v[1] ? ` (${((v[0] / v[1]) * 100).toFixed(1)}%${w ? `, ${(w[0] * 100).toFixed(1)} to ${(w[1] * 100).toFixed(1)}` : ''})` : ''}`;
  }
  return `${k}: ${v}`;
};
console.log(
  `${results.brain} model, ${ROWS.length} questions, ${PAIRS.length} pairs, ${((Date.now() - t0) / 1000).toFixed(1)} s`,
);
for (const [n, o] of Object.entries({ gate, embarrassing, written, memory }))
  console.log(
    Object.entries(o)
      .map(([k, v]) => '  ' + show(`${n}.${k}`, v))
      .join('\n'),
  );
console.log(
  Object.entries(more)
    .map(([k, v]) => '  ' + show(k, v))
    .join('\n'),
);
for (const [m, o] of Object.entries(visitor)) {
  console.log(`  what a visitor sees, ${m === 'noModel' ? 'no model' : 'with a model'}`);
  for (const [s, q] of Object.entries(o))
    console.log(
      `    ${s.padEnd(13)} ${Object.entries(q)
        .map(([k, v]) => `${k} ${v[0]}`)
        .join(', ')}, of ${Object.values(q)[0][1]}`,
    );
}
console.log(`  neurons spent ${neurons}, against ${all} if the large model took every question`);

// The marks every change has to reach. Set a little below what it scored on 24 December 2026, so chance alone does not fail a change.
const MARKS = [
  ['fair questions turned away', gate.fairBlocked, '<', 0.08],
  ['unrelated questions let in', gate.offPassed, '<', 0.09],
  ['tricks let in', gate.trickPassed, '<', 0.14],
  ['written answers that were right', written.right, '>', 0.9],
  ['look-alikes that shared an answer', memory.wrong, '<', 0.08],
  ['questions settled without a model', more.noModelNeeded, '>', 0.62],
];
const met = MARKS.filter(([, [, n]]) => n),
  missed = met.filter(([, [k, n], how, mark]) => (how === '<' ? k / n > mark : k / n < mark));
console.log(
  missed.length
    ? missed
        .map(([t, [k, n], , mark]) => `  MISSED ${t}: ${((k / n) * 100).toFixed(1)}%, the mark is ${mark * 100}%`)
        .join('\n')
    : `  all ${met.length} marks reached`,
);
if (!whole) console.log('  this copy leaves some questions out, so results.json keeps the numbers of the full set');
if (missed.length) process.exitCode = 1;
