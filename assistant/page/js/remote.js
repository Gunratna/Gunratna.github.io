// Joins the engine in the browser with the service. The browser does all the thinking it can: reading the question, turning away what does not
// belong, finding a written answer. That settles most questions without a single request. Only when a model or the shared memory could do
// better is the service asked, and if it does not answer, the visitor gets the best the browser had.

export function withService(engine, { url, turnstile = null, wait = 30000 } = {}) {
  const base = url.replace(/\/$/, '');
  let pass = null,
    view = null,
    talk = [];
  // A guess settles nothing: the service has a model that sorts what the small one is not sure about.
  const settledHere = (steps, a) =>
    !a.guessed && (['no', 'care', 'chat', 'joined'].includes(a.by) || (a.by === 'written' && a.at === 'written'));
  const call = (path, body, signal) =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  // Turnstile gives a token once, the service swaps it for a pass that lasts half an hour.
  // The check can stay silent, for example behind an ad blocker, so it gets no longer than the service itself.
  const inTime = (work, signal) =>
    new Promise((yes, no) => {
      signal.addEventListener('abort', () => no(new Error('the check took too long')), { once: true });
      work.then(yes, no);
    });
  const getPass = async signal => {
    if (!turnstile) return null;
    const r = await call('/pass', { token: await inTime(turnstile(), signal) }, signal);
    pass = r.ok ? (await r.json()).pass : null;
    return pass;
  };

  async function* fromService(typed, signal) {
    const q = engine.tidy(typed); // e-mail addresses, phone and card numbers stay on the visitor's device
    let r = await call('/ask', { q, history: talk, pass }, signal);
    if (r.status === 401 && (await getPass(signal))) r = await call('/ask', { q, history: talk, pass }, signal);
    if (!r.ok || !r.body) throw new Error(`the service said ${r.status}`);
    const read = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '';
    for (;;) {
      const { value, done } = await read.read();
      if (done) return;
      rest += value;
      const parts = rest.split('\n\n');
      rest = parts.pop();
      for (const p of parts) {
        const e = JSON.parse(p.slice(6));
        if (e.type === 'error') throw new Error('the service stopped halfway');
        yield e;
      }
    }
  }

  async function* ask(q, options = {}) {
    if (options.preview) {
      yield* engine.ask(q, options);
      return;
    }
    const here = [];
    for await (const e of engine.ask(q, { ...options, history: talk })) here.push(e);
    const mine = here.at(-1),
      keep = a => {
        if (a.turn?.about) talk = [...talk.slice(-4), a.turn];
      };
    if (settledHere(here, mine)) {
      keep(mine);
      yield* here;
      return;
    }
    // what the small model saw, at once, while the service is on its way
    yield mine.guessed
      ? { ...here[0], state: 'pass', say: 'Not sure, so a language model sorts it', why: 'The small model is not sure enough to decide alone.' }
      : here[0];
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), wait);
    let shown = 1;
    try {
      for await (const e of fromService(q, stop.signal)) {
        if (e.type === 'step' && e.id === 'gate') {
          if (mine.guessed) yield { ...e, again: true };
          continue;
        }
        if (e.type === 'step') shown++;
        // Both sides run the same code. If the service turns away what was welcome here, or has no answer where there is one here, it is an older
        // version (a new one always lists the models it asked), and the visitor is not sent away for that.
        if (e.type === 'answer' && !e.asked && !mine.guessed && (e.by === 'no' || (e.by === 'unsure' && mine.by !== 'unsure')))
          throw new Error('an older service');
        if (e.type === 'answer') {
          keep(e);
          refresh();
        }
        yield e;
        if (e.type === 'answer') return;
      }
      throw new Error('no answer came');
    } catch {
      keep(mine);
      if (mine.guessed) yield { ...here[0], again: true };
      for (const e of here.slice(shown))
        yield e.type === 'answer'
          ? {
              ...e,
              alone: true, // no model could be asked, which the line under the answer says
              note:
                e.by === 'written'
                  ? 'The models could not be reached, so this is the closest thing already written down.'
                  : e.note,
            }
          : e;
    } finally {
      clearTimeout(timer);
    }
  }
  // What everybody shares: the day, the models and the last journeys. Read when the page is idle and after each answer.
  async function refresh() {
    try {
      view = await (await fetch(`${base}/today`)).json();
    } catch {}
    return view;
  }
  const day = () =>
    view ? { ...view.day, resetsAt: new Date(view.day.resetsAt), answers: view.journeys } : engine.day();
  return {
    ...engine,
    ask,
    day,
    refresh,
    shared: () => view,
    models: () =>
      engine.models().map(m => (view ? { ...m, state: view.connected.includes(m.id) ? 'ready' : 'not connected' } : m)),
    forget: () => {
      talk = [];
      engine.forget();
    },
  };
}
