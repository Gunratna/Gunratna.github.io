// One small object that holds what everybody shares: what is left of the day, the remembered answers, how well each model has done, and the
// last journeys. There is exactly one of it, so two visitors can never spend the same unit. It is asked before a call and told after it, and
// it never waits for a model itself.
import { DurableObject } from 'cloudflare:workers';
import { Day } from '../../engine/budget.js';
import { Gateway } from '../../engine/models.js';
import { Memory } from '../../engine/memory.js';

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

  // Every night: old answers go, and the result of the night's test is kept so the page can show it.
  night(result) {
    this.memory.drop();
    this.nightly = result;
    this.#keep('nightly', result);
    for (const [name, entry] of this.ctx.storage.kv.list({ prefix: 'answer:' }))
      if (!this.memory.entries.has(entry.key)) this.ctx.storage.kv.delete(name);
  }
}
