// One day of thinking: 10,000 neurons and 50 calls to outside models, shared by everyone who visits.
// Two jobs. It never lets the day go over, by setting the cost aside before a call is made. And it sets the bar: how much better than the
// free answer a model's answer has to be to deserve a share of what is left. The rule is the one airlines use for their last seats:
//   r = answers we can still afford / (questions still expected + 1)
//   r >= 1: enough for everyone, the bar is 0.    r < 1: only the best r of all questions get a model, so the bar is that share's cut-off.
const HOUR = 36e5,
  DAY = 24 * HOUR;
export const TOTAL = { neurons: 10000, calls: 50 };
export { SHAPE };
export const USUAL = 12; // neurons for a usual answer (medium model, 800 tokens in, 180 out). Turns neurons into "answers left"
const PRIOR = 60,
  TRUST = 2; // before any traffic is seen: 60 questions a day that need thinking, held as firmly as 2 real ones
const HALF = 2,
  TOP = 0.9; // a rush is half forgotten after 2 hours, and the bar never asks for more than the best tenth
const PER_VISITOR = 12; // one bored visitor must not spend everybody's day
// Share of a day's questions in each UTC hour. Made up: awake hours in India and Europe. Replace it with real traffic after two weeks.
const SHAPE = [2, 3, 4, 6, 7, 7, 6, 6, 7, 7, 6, 6, 5, 5, 5, 4, 4, 3, 2, 1, 1, 1, 1, 1].map(
  (x, _, L) => x / L.reduce((a, b) => a + b, 0),
);
// Gains seen before opening day, so that the first bars are not set by one or two questions.
const SEED = [0.04, 0.08, 0.12, 0.15, 0.18, 0.22, 0.25, 0.28, 0.32, 0.36, 0.4, 0.45, 0.5, 0.56, 0.62, 0.7];
const upTo = t => {
  const h = (t % DAY) / HOUR,
    i = Math.floor(h);
  let s = 0;
  for (let k = 0; k < i; k++) s += SHAPE[k];
  return s + SHAPE[i] * (h - i);
}; // share of a normal day gone by t

export class Day {
  #sorted = null;
  constructor({ now = () => Date.now(), total = TOTAL, saved = null } = {}) {
    this.now = now;
    this.total = { ...total };
    this.gains = [...SEED];
    this.seen = TRUST;
    this.open = TRUST / PRIOR;
    this.at = null;
    this.#fresh();
    if (saved) Object.assign(this, saved, { now, total: this.total });
    this.roll();
  }
  #fresh() {
    this.id = Math.floor(this.now() / DAY);
    this.spent = { neurons: 0, calls: 0 };
    this.held = { neurons: 0, calls: 0 };
    this.tickets = {};
    this.n = 0;
    this.visitors = {};
    this.count = { asked: 0, free: 0, thought: 0, blocked: 0 };
  }
  roll() {
    if (Math.floor(this.now() / DAY) !== this.id) this.#fresh();
    return this;
  } // 00:00 UTC, 5:30 AM in India: everything is full again
  get resetsAt() {
    return new Date((this.id + 1) * DAY);
  }
  get share() {
    this.roll();
    return (this.now() % DAY) / DAY;
  }
  left(what = 'neurons') {
    this.roll();
    return Math.max(0, this.total[what] - this.spent[what] - this.held[what]);
  }
  // ---- how busy will the rest of the day be? Recent hours count more than old ones.
  #fade() {
    const t = this.now();
    if (this.at === null) {
      this.at = t;
      return;
    }
    let gap = (t - this.at) / HOUR;
    if (gap <= 0) return;
    const passed = gap >= 24 ? 1 : (upTo(t) - upTo(this.at) + 1) % 1,
      k = 0.5 ** (gap / HALF);
    this.seen = this.seen * k + TRUST * (1 - k);
    this.open = this.open * k + passed * k ** 0.5 + (TRUST / PRIOR) * (1 - k);
    this.at = t;
  }
  expect() {
    this.roll();
    this.#fade();
    return (this.seen / this.open) * (1 - upTo(this.now()));
  } // questions still to come today that will need thinking
  note(gain) {
    this.#fade();
    this.seen += 1;
    this.gains.push(gain);
    if (this.gains.length > 300) this.gains.shift();
    this.#sorted = null;
  } // one question got as far as "worth thinking about?"
  // The bar for one source. cost = neurons for this answer, so a model three times as heavy meets a bar three times as high.
  bar(source = 'neurons', cost = USUAL) {
    const afford = source === 'neurons' ? this.left() / USUAL : this.left('calls'),
      r = afford / (this.expect() + 1);
    if (afford < 1) return 1;
    if (r >= 1) return 0;
    const L = (this.#sorted ||= [...this.gains].sort((a, b) => a - b)),
      q = L[Math.min(L.length - 1, Math.floor(Math.min(1 - r, TOP) * L.length))];
    return source === 'neurons' ? (q * cost) / USUAL : q;
  }
  // ---- set aside first, settle after. A burst of visitors can never go over, because the cost is gone before the call leaves.
  reserve(source, amount, visitor = null) {
    this.roll();
    if (this.left(source) < amount)
      return { no: source === 'calls' ? 'the 50 outside calls of today are used' : 'not enough neurons left today' };
    if (visitor !== null) {
      const n = this.visitors[visitor] || 0;
      if (n >= PER_VISITOR) return { no: 'this visitor has had their share of today' };
      this.visitors[visitor] = n + 1;
    }
    const id = `${this.id}.${++this.n}`;
    this.tickets[id] = { source, amount };
    this.held[source] += amount;
    return { id };
  }
  settle(id, real) {
    const t = this.tickets[id];
    if (!t) return 0;
    delete this.tickets[id];
    this.held[t.source] -= t.amount;
    const cost = t.source === 'calls' ? 1 : Math.max(0, real ?? t.amount);
    this.spent[t.source] += cost;
    return cost;
  }
  release(id) {
    const t = this.tickets[id];
    if (t) {
      delete this.tickets[id];
      this.held[t.source] -= t.amount;
    }
  } // only when the call never left: a failed call is a spent one
  toJSON() {
    const { now, ...rest } = this;
    return rest;
  }
  state() {
    this.roll();
    const part = k => ({ total: this.total[k], left: this.left(k), spent: this.spent[k] });
    return {
      neurons: part('neurons'),
      calls: part('calls'),
      resetsAt: this.resetsAt,
      share: this.share,
      bar: Math.min(1, this.bar()),
      expected: Math.round(this.expect()),
      ...this.count,
    };
  }
}
