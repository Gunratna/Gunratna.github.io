// The browser's half and the service together: what is settled in the browser never reaches the service, and a service that fails is not missed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { unstable_startWorker } from 'wrangler';
import { createEngine } from '../../engine/index.js';
import { withService } from '../../page/js/remote.js';

let worker,
  url,
  sent = [];
const real = globalThis.fetch;
const ask = async (E, q) => {
  const events = [];
  for await (const e of E.ask(q)) events.push(e);
  return { events, answer: events.at(-1) };
};
before(async () => {
  worker = await unstable_startWorker({
    config: new URL('./wrangler.jsonc', import.meta.url).pathname,
    dev: { logLevel: 'error', server: { port: 0 }, persist: false },
  });
  url = (await worker.url).href;
  globalThis.fetch = (u, o) => {
    if (String(u).startsWith(url.replace(/\/$/, ''))) sent.push([String(u), o?.body]);
    return String(u).startsWith('file:') ? real(u, o) : worker.fetch(u, o);
  };
});
after(() => {
  globalThis.fetch = real;
  return worker.dispose();
});

test('settled in the browser: no request at all', async () => {
  const E = withService(await createEngine({}), { url });
  sent = [];
  for (const [q, by] of [
    ['How does the email sorter work?', 'written'],
    ['what should i cook tonight', 'no'],
    ['Hello', 'chat'],
  ])
    assert.equal((await ask(E, q)).answer.by, by, q);
  assert.equal(sent.length, 0);
});
test('a question for a model goes to the service, without private details, and each step is shown once', async () => {
  const E = withService(await createEngine({}), { url });
  sent = [];
  const { events, answer } = await ask(E, 'What is attention? mail me at someone@example.com');
  assert.equal(answer.by, 'model');
  assert.deepEqual(
    events.filter(e => e.type === 'step').map(e => e.id),
    ['gate', 'memory', 'written', 'worth', 'model', 'check'],
  );
  assert.ok(!sent.some(([, body]) => /someone@/.test(body || '')));
  await E.refresh();
  assert.ok(E.day().neurons.spent > 0);
});
test('the service is gone: the best the browser had is shown, with a word about it', async () => {
  const E = withService(await createEngine({}), { url: 'http://127.0.0.1:9' }),
    old = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    if (String(u).includes(':9')) throw new TypeError('failed to fetch');
    return old(u, o);
  };
  try {
    const { events, answer } = await ask(E, 'What is attention?');
    assert.equal(answer.by, 'written');
    assert.match(answer.note, /could not be reached/);
    assert.equal(new Set(events.filter(e => e.type === 'step').map(e => e.id)).size, 6);
  } finally {
    globalThis.fetch = old;
  }
});
test('the check for bots never answers: the visitor still gets the best the browser had', async () => {
  const E = withService(await createEngine({}), { url, wait: 300, turnstile: () => new Promise(() => {}) }),
    old = globalThis.fetch;
  globalThis.fetch = async (u, o) =>
    String(u).endsWith('/ask') ? Response.json({ error: 'pass' }, { status: 401 }) : old(u, o);
  try {
    assert.match((await ask(E, 'What is attention?')).answer.note, /could not be reached/);
  } finally {
    globalThis.fetch = old;
  }
});
test('a question the small model is not sure about is passed on, sorted there, and the gate says who decided', async () => {
  const E = withService(await createEngine({}), { url });
  sent = [];
  const { events, answer } = await ask(E, 'how to get an internship at google deepmind');
  const gates = events.filter(e => e.type === 'step' && e.id === 'gate');
  assert.equal(gates.length, 2);
  assert.match(gates[0].say, /Not sure/);
  assert.match(gates[1].why, /Granite/);
  assert.equal(answer.sorted, 'Granite 4.0 Micro');
  assert.ok(sent.length > 0);
});
test('an older service that turns away what is welcome now does not send the visitor away', async () => {
  const E = withService(await createEngine({}), { url: 'http://old.example' }),
    was = globalThis.fetch;
  for (const by of ['no', 'unsure']) {
    globalThis.fetch = async (u, o) =>
      String(u).startsWith('http://old.example')
        ? new Response(`data: ${JSON.stringify({ type: 'answer', by, at: 'gate', text: 'No.', title: 'No' })}\n\n`)
        : was(u, o);
    const { answer } = await ask(E, 'How can I fine-tune Florence for some use case?');
    globalThis.fetch = was;
    assert.equal(answer.by, 'written');
    assert.equal(answer.general, true);
    assert.equal(answer.alone, true);
  }
});
