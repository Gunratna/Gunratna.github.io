// One record for each question: which steps ran, how long each took, what it cost. The same record feeds the live view, the day's totals and the tests.
// It never holds the question itself, only labels.
const clock = () => (globalThis.performance ? performance.now() : Date.now());
export class Trace {
  constructor(id) {
    this.id = id;
    this.t0 = this.t = clock();
    this.spans = [];
  }
  span(step, state, more = {}) {
    const t = clock(),
      ms = +(t - this.t).toFixed(2);
    this.t = t;
    const s = { step, state, ms, ...more };
    this.spans.push(s);
    return ms;
  }
  end(more) {
    return { id: this.id, ms: +(clock() - this.t0).toFixed(1), spans: this.spans, ...more };
  }
}
