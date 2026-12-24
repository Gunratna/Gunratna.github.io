// The engine thinks it has a day, a memory and a gateway of its own. Here the day and the memory live in the shared object, one trip away.
import { Day } from '../../engine/budget.js';
import { Gateway } from '../../engine/models.js';

export class SharedDay extends Day {
  constructor(today, saved) {
    super({ saved });
    this.today = today;
  }
  // The shared object has the last word: it may have changed since this journey began.
  async reserve(unit, amount, visitor) {
    const ticket = await this.today.reserve(unit, amount, visitor);
    if (ticket.id) {
      this.held[unit] += amount;
      this.unit = unit;
    }
    return ticket;
  }
  settle(id, real) {
    return this.today.settle(id, real, this.unit);
  }
  note(gain) {
    super.note(gain);
    this.gain = gain;
  }
}

export class SharedMemory {
  constructor(today) {
    this.today = today;
    this.entries = new Map();
  }
  // Only the understanding of the question travels, not its words.
  look(u) {
    return this.today.look({ print: u.print });
  }
  keep(u, answer) {
    return this.today.keep({ print: u.print }, answer);
  }
}

export class WatchedGateway extends Gateway {
  tried = [];
  worked(id, seconds) {
    super.worked(id, seconds);
    this.tried.push({ id, seconds, failed: null, good: null, kind: null });
  }
  failed(id, how) {
    super.failed(id, how);
    this.tried.push({ id, failed: how, good: null, kind: null });
  }
  mark(id, kind, good) {
    super.mark(id, kind, good);
    const last = this.tried.at(-1);
    if (last?.id === id) Object.assign(last, { kind, good });
  }
}
