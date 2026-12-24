// One small object that holds what everybody shares: what is left of the day, the remembered answers, how well each model has done, and the
// last journeys. There is exactly one of it, so two visitors can never spend the same unit. It is asked before a call and told after it, and
// it never waits for a model itself.
import { DurableObject } from 'cloudflare:workers';
import { Day } from '../../engine/budget.js';
import { Gateway } from '../../engine/models.js';
import { Memory } from '../../engine/memory.js';
import { JOBS, TOGETHER, SORTS, SHARE, LEAVE, guess, unitOf, trialReport } from './trial.js';

const LAST = 60; // journeys kept for the live view

export class Today extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const kv = ctx.storage.kv;
      this.day = new Day({ saved: kv.get('day') || null });
      this.gateway = new Gateway({ saved: kv.get('models') || null });
      this.memory = new Memory();
      for (const [, entry] of kv.list({ prefix: 'answer:' })) this.memory.load({ entries: [entry] });
      this.traces = kv.get('traces') || [];
      this.salt = kv.get('salt');
      this.nightly = kv.get('nightly') || null;
    });
  }

  #keep(name, value) {
    this.ctx.storage.kv.put(name, value);
  }
  #saveDay() {
    this.#keep('day', { ...this.day.toJSON(), held: { neurons: 0, calls: 0 }, tickets: {} });
  }

  // A visitor is a code made from their address with a key that is thrown away every night. After that, nobody can tell who it was.
  async visitor(address) {
    const today = this.day.roll().id;
    if (this.salt?.day !== today) {
      this.salt = { day: today, key: crypto.randomUUID() + crypto.randomUUID() };
      this.#keep('salt', this.salt);
    }
    const bytes = new TextEncoder(),
      key = await crypto.subtle.importKey(
        'raw',
        bytes.encode(this.salt.key),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
      );
    return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes.encode(address)))]
      .slice(0, 12)
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Everything a journey needs to decide, in one trip.
  begin() {
    this.day.roll();
    this.day.count.asked++;
    return { day: this.day.toJSON(), models: this.gateway.toJSON() };
  }
  look(question) {
    return this.memory.look(question);
  }
  reserve(unit, amount, visitor) {
    return this.day.reserve(unit, amount, visitor);
  }
  settle(id, real, unit) {
    // If this object was restarted while a model was writing, the ticket is gone but the units were still spent.
    let cost;
    if (this.day.tickets[id]) cost = this.day.settle(id, real);
    else {
      cost = unit === 'calls' ? 1 : real;
      this.day.spent[unit] += cost;
    }
    this.#saveDay();
    return cost;
  }
  keep(question, answer) {
    const before = new Set(this.memory.entries.keys());
    if (!this.memory.keep(question, answer, { checked: true })) return false;
    for (const key of this.memory.entries.keys()) before.delete(key);
    const newest = [...this.memory.entries.values()].at(-1);
    this.#keep(`answer:${newest.key}`, newest);
    for (const gone of before) this.ctx.storage.kv.delete(`answer:${gone}`);
    return true;
  }

  // The end of a journey: labels and numbers, never the question.
  finish(trace, tried) {
    this.day.count[trace.by === 'model' ? 'thought' : trace.by === 'no' ? 'blocked' : 'free']++;
    for (const t of tried) {
      if (t.failed) this.gateway.failed(t.id, t.failed);
      else this.gateway.worked(t.id, t.seconds);
      if (t.good !== null) this.gateway.mark(t.id, t.kind, t.good);
    }
    this.traces = [{ ...trace, at: Date.now() }, ...this.traces].slice(0, LAST);
    this.#keep('traces', this.traces);
    this.#keep('models', this.gateway.toJSON());
    this.#saveDay();
  }
  note(gain) {
    this.day.note(gain);
  }
  view() {
    return {
      day: this.day.state(),
      models: this.gateway.toJSON(),
      journeys: this.traces.slice(0, 20),
      remembered: this.memory.entries.size,
      nightly: this.nightly,
    };
  }

  // The trial of the models (trial.js): the next few jobs, as long as today and the trial's own limit have room for them. The cost is counted when a job is handed out and
  // corrected when it comes back, so a run that is cut off halfway is paid for all the same. No job is handed out more than twice.
  trialNext() {
    const kv = this.ctx.storage.kv,
      rows = [...kv.list({ prefix: 'trial:' })].map(([name, row]) => [name.slice(6), row]),
      done = new Set(rows.map(([key]) => key)),
      silent = {}, // how often a model failed, as long as it never answered
      tries = kv.get('trial-tries') || {},
      used = this.#trialUsed(),
      left = this.day.state(),
      next = [];
    for (const [key, row] of rows) {
      const id = key.slice(key.indexOf('.') + 1);
      silent[id] = row.error ? (silent[id] || 0) + 1 : -Infinity;
    }
    for (const job of JOBS) {
      if ((silent[job.id || job.sort || job.rerank] || 0) > 2) continue; // three times nothing: the rest of the calls go to the others
      if (next.length === (next[0]?.sort ? SORTS : TOGETHER) || (next[0]?.sort && !job.sort)) break;
      const unit = unitOf(job),
        cost = guess(job);
      if (done.has(job.key) || tries[job.key] > 1 || used[unit] + cost > SHARE[unit] || left[unit].left - cost < LEAVE[unit]) continue;
      used[unit] += cost;
      left[unit].left -= cost;
      this.day.spent[unit] += cost;
      tries[job.key] = (tries[job.key] || 0) + 1;
      next.push(job);
    }
    if (next.length) {
      this.#keep('trial-used', used);
      this.#keep('trial-tries', tries);
      this.#saveDay();
    }
    return next;
  }
  trialDone(job, result) {
    const unit = unitOf(job),
      used = this.#trialUsed(),
      more = result.spent - guess(job);
    used[unit] += more;
    this.#keep('trial-used', used);
    this.day.spent[unit] = Math.max(0, this.day.spent[unit] + more);
    this.#saveDay();
    if (result.error && !result.hard && this.ctx.storage.kv.get('trial-tries')?.[job.key] < 2) return; // it gets its second try in a later minute
    this.#keep(`trial:${job.key}`, result);
  }
  #trialUsed() {
    return this.ctx.storage.kv.get('trial-used') || { neurons: 0, calls: 0 };
  }
  trialView(ask = '') {
    const kv = this.ctx.storage.kv,
      rows = Object.fromEntries([...kv.list({ prefix: 'trial:' })].map(([name, value]) => [name.slice(6), value]));
    return trialReport(rows, { ...kv.get('trial-used'), cutOff: Object.entries(kv.get('trial-tries') || {}).filter(([key, n]) => n > 1 && !rows[key]).length }, new URLSearchParams(ask));
  }

  // Every night: old answers go, and the result of the night's test is kept so the page can show it.
  night(result) {
    this.memory.drop();
    this.nightly = result;
    this.#keep('nightly', result);
    for (const [name, entry] of this.ctx.storage.kv.list({ prefix: 'answer:' }))
      if (!this.memory.entries.has(entry.key)) this.ctx.storage.kv.delete(name);
  }
}
