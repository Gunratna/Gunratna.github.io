// The service behind the assistant. The browser has already read the question, checked the subject and looked for a written answer.
// Only a question that needs the shared memory or a model comes here, and here it is checked again, because a browser can be told to lie.
import brainFile from '../../engine/brain.bin';
import asksFile from '../../engine/asks.bin';
import finderFile from '../../engine/finder.bin';
import shelfFile from '../../engine/library.json';
import { makeBrain } from '../../engine/brain.js';
import { makeEngine } from '../../engine/engine.js';
import { makeLibrary } from '../../engine/library.js';
import { SOURCES } from '../../engine/models.js';
import { callModel } from './adapters.js';
import { SharedDay, SharedMemory, WatchedGateway } from './shared.js';
import { givePass, hasPass } from './pass.js';
import { mcp } from './mcp.js';
import { nightly } from './nightly.js';
import { trial } from './trial.js';
export { Today } from './today.js';

// Read once, when Cloudflare starts a copy of this service, and then shared by every request that copy answers.
const brain = makeBrain(new Uint8Array(brainFile), { asks: new Uint8Array(asksFile), look: false });
const shelf = makeLibrary(shelfFile, finderFile),
  library = async () => shelf; // a tenth of a second of work, done while starting, where it is allowed
const free = makeEngine({ brain, library }); // the engine with no model, for MCP and the nightly test
free.warm();

const today = env => env.TODAY.get(env.TODAY.idFromName('one'));
const connected = env =>
  SOURCES.filter(s => !s.off && (s.pay === 'calls' ? env.OPENROUTER_API_KEY : env.AI)).map(s => s.id);
const cors = (request, env) => {
  const origin = request.headers.get('Origin');
  return origin && env.ORIGINS.split(',').includes(origin)
    ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      }
    : { Vary: 'Origin' };
};
// A home on IPv6 gets a whole block of addresses, so the block counts as one visitor.
const addressOf = request => {
  const ip = request.headers.get('CF-Connecting-IP') || 'nobody';
  return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
};

// What the page may send along from earlier in the talk: labels only, so nobody can slip in an instruction that way.
const label = v => (typeof v === 'string' && /^[a-z0-9:+.\-]{1,60}$/i.test(v) ? v : null);
const pastOf = list =>
  (Array.isArray(list) ? list.slice(-5) : [])
    .map(h => ({
      about: label(h?.about),
      ask: label(h?.ask),
      id: label(h?.id),
      ...(Array.isArray(h?.concept) ? { concept: h.concept.map(label).filter(Boolean).slice(0, 2) } : {}),
    }))
    .filter(h => h.about);

async function ask(request, env, ctx, headers) {
  const input = await request.json().catch(() => null),
    question = typeof input?.q === 'string' ? input.q.trim().slice(0, 400) : '';
  if (!question) return Response.json({ error: 'Send a question as { "q": "..." }' }, { status: 400, headers });
  const shared = today(env),
    visitor = await shared.visitor(addressOf(request));
  if (env.TURNSTILE_SECRET && !(await hasPass(env, input.pass, visitor)))
    return Response.json({ error: 'pass' }, { status: 401, headers });
  if (env.BURST && !(await env.BURST.limit({ key: visitor })).success)
    return Response.json({ error: 'slow down' }, { status: 429, headers });

  const start = await shared.begin(),
    day = new SharedDay(shared, start.day),
    gateway = new WatchedGateway({ saved: start.models });
  const engine = makeEngine({
    brain,
    library,
    day,
    gateway,
    memory: new SharedMemory(shared),
    visitor,
    sources: connected(env),
    callModel: callModel(env),
  });
  const { readable, writable } = new TransformStream(),
    out = writable.getWriter(),
    say = new TextEncoder(),
    stop = new AbortController();
  const send = event => out.write(say.encode(`data: ${JSON.stringify(event)}\n\n`)).catch(() => stop.abort()); // the visitor left, so no more is spent
  ctx.waitUntil(
    (async () => {
      try {
        for await (const event of engine.ask(question, { history: pastOf(input.history), signal: stop.signal })) {
          await send(event);
          if (event.type === 'answer') {
            if (day.gain !== undefined) await shared.note(day.gain);
            await shared.finish(event.trace, gateway.tried);
          }
        }
      } catch (e) {
        console.error('ask failed', e.message);
        await send({ type: 'error' });
      }
      await out.close().catch(() => {});
    })(),
  );
  return new Response(readable, {
    headers: { ...headers, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' },
  });
}

const answer = async question => {
  let last;
  for await (const event of free.ask(question, { history: [] })) last = event;
  return last;
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url),
      headers = cors(request, env),
      route = `${request.method} ${url.pathname}`;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (url.pathname === '/mcp')
      return env.BURST &&
        !(await env.BURST.limit({ key: `mcp ${await today(env).visitor(addressOf(request))}` })).success
        ? new Response('Slow down', { status: 429 })
        : mcp(request, { answer, library });
    if (request.headers.get('Origin') && !headers['Access-Control-Allow-Origin'])
      return new Response('Not from here', { status: 403 });
    if (route === 'POST /ask') return ask(request, env, ctx, headers);
    if (route === 'POST /pass') {
      const { token } = await request.json().catch(() => ({})),
        address = addressOf(request),
        pass =
          token && env.TURNSTILE_SECRET
            ? await givePass(env, String(token), address, await today(env).visitor(address))
            : null;
      return Response.json(pass ? { pass } : { error: 'no' }, { status: pass ? 200 : 403, headers });
    }
    if (route === 'GET /today')
      return Response.json(
        { ...(await today(env).view()), connected: connected(env), pass: !!env.TURNSTILE_SECRET },
        { headers: { ...headers, 'Cache-Control': 'public, max-age=20' } },
      );
    if (route === 'GET /trial') return Response.json(await today(env).trialView(new URL(request.url).search), { headers });
    if (route === 'GET /')
      return new Response('The service behind the assistant on gunratna.github.io. MCP clients: use /mcp. Version 3.');
    return new Response('Nothing here', { status: 404, headers });
  },
  async scheduled(event, env, ctx) {
    if (event.cron === '* * * * *') {
      ctx.waitUntil(trial(env, today(env), id => shelfFile.items.find(x => x[0] === id)[3]));
      return;
    }
    ctx.waitUntil(nightly(event.scheduledTime, answer).then(result => today(env).night(result)));
  },
};
