// A busy day in fast forward. The traffic is made up. The budget, the bar and the choice of model are the same code that runs for real visitors.
// Three plans meet the same questions: "one" sends every question to one big model, "small" sends every question to the smallest one,
// "enough" is this assistant. Beating the big one is easy, so the small one is the fair rival.
import MIX from './crowd-mix.js';
import { Day, SHAPE } from './budget.js';
import { Gateway, SOURCES, cost, beta } from './models.js';
const MIN = 6e4,
  START = Date.UTC(2026, 0, 5),
  BIG = SOURCES.find(s => s.id === 'large'),
  LITTLE = SOURCES.filter(s => s.pay === 'neurons' && !s.off && !s.only).sort((a, b) => cost(a) - cost(b))[0];
const dice = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function crowd({ visitors = 500, seed = 7, mix = MIX } = {}) {
  const rnd = dice(seed * 7919 + visitors),
    pickOne = L => {
      let r = rnd() * L.reduce((a, x) => a + x.share, 0);
      return L.find(x => (r -= x.share) <= 0) || L[L.length - 1];
    };
  const Q = [];
  for (let v = 0; v < visitors; v++) {
    let r = rnd(),
      h = 0;
    while (h < 23 && (r -= SHAPE[h]) > 0) h++;
    let m = h * 60 + rnd() * 60;
    const n = Math.max(1, Math.round(mix.perVisitor * (0.34 + 1.32 * rnd())));
    for (let i = 0; i < n && m < 1439; i++, m += 0.4 + rnd() * 1.6) {
      const t = pickOne(mix.types);
      Q.push({
        m: Math.floor(m),
        t,
        luck: rnd(),
        luck2: rnd(),
        free: t.way === 'think' ? beta(t.free * 6, (1 - t.free) * 6, rnd) : t.free,
        topic: t.way === 'think' ? `${t.id}${Math.floor((t.topics || mix.topics) * rnd() ** 2.6)}` : null,
      });
    }
  }
  Q.sort((a, b) => a.m - b.m);

  const run = (name, serve) => {
    let t = START;
    const day = new Day({ now: () => t }),
      gate = new Gateway({ now: () => t, explore: false }),
      left = new Float32Array(1440),
      bar = new Float32Array(1440),
      events = [],
      sum = {
        asked: 0,
        fair: 0,
        answered: 0,
        good: 0,
        turnedAway: 0,
        wasted: 0,
        noModel: 0,
        dark: 0,
        thought: 0,
        free: 0,
        blocked: 0,
        neurons: 0,
        calls: 0,
      };
    let dark = null,
      i = 0;
    const memory = new Map();
    for (const s of SOURCES) if (!s.off && !s.only) gate.connect({ id: s.id });
    for (let m = 0; m < 1440; m++) {
      for (; i < Q.length && Q[i].m === m; i++) {
        t = START + m * MIN + 1;
        const q = Q[i],
          r = serve(q, day, gate, memory);
        const fair = q.t.way !== 'no';
        events.push({ m, by: r.by, neurons: +r.neurons.toFixed(1), good: r.good, fair });
        sum.asked++;
        sum.neurons += r.neurons;
        sum.calls += r.calls || 0;
        if (fair) sum.fair++;
        if (r.good) sum.good++;
        // A question that is turned away is not an answered one, and an answer to one that should have been turned away is a wasted one.
        if (r.by === 'dark') sum.dark++;
        else if (r.by === 'no') {
          sum.turnedAway++;
          sum.blocked++;
        } else {
          if (fair) sum.answered++;
          else sum.wasted++;
          if (r.by === 'model') sum.thought++;
          else {
            sum.free++;
            sum.noModel++;
          }
        }
        if (r.by === 'dark' && dark === null) dark = m;
      }
      t = START + m * MIN + 59999;
      left[m] = day.left();
      bar[m] = Math.min(1, day.bar());
    }
    sum.neurons = Math.round(sum.neurons);
    return { name, left, bar, dark, events, sum };
  };

  const only = (s, name) => {
    const each = cost(s);
    return run(name, (q, day, gate) => {
      const hold = day.reserve('neurons', each);
      if (hold.no) return { by: 'dark', neurons: 0, good: false };
      day.settle(hold.id, each);
      return { by: 'model', neurons: each, good: q.t.way !== 'no' && q.luck < gate.quality(s.id, q.t.kind || 'fact') };
    });
  }; // these two also answer what they should have turned away
  const one = only(BIG, 'Every question to one big model'),
    small = only(LITTLE, 'Every question to the smallest model');
  const enough = run('Just enough', (q, day, gate, memory) => {
    if (q.t.way !== 'think')
      return { by: q.t.way === 'no' ? 'no' : 'written', neurons: 0, good: q.t.way !== 'no' && q.luck < q.free };
    if (memory.has(q.topic)) return { by: 'memory', neurons: 0, good: memory.get(q.topic) };
    const p = gate.pick(q.t.kind, q.free, day);
    if (p.able) day.note(Math.max(0, p.gain));
    if (!p.source) return { by: 'written', neurons: 0, good: q.luck < q.free };
    const unit = p.source.pay === 'calls' ? 'calls' : 'neurons',
      hold = day.reserve(unit, unit === 'calls' ? 1 : p.neurons);
    if (hold.no) return { by: 'written', neurons: 0, good: q.luck < q.free };
    day.settle(hold.id, p.neurons);
    const good = q.luck2 < p.quality;
    if (good) memory.set(q.topic, true);
    return { by: 'model', neurons: p.neurons, calls: unit === 'calls' ? 1 : 0, good };
  }); // an answer that fails the check is not remembered
  return {
    minutes: 1440,
    visitors,
    questions: Q.length,
    simulated: true,
    plans: Object.defineProperty({ one, enough }, 'small', { value: small }),
  }; // small is there by name, but a page that draws every plan in a loop still draws two
}
