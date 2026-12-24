// The real service with pretend models, so the tests need no account and no key.
import worker, { Today } from '../src/worker.js';
export { Today };
const say = (messages, how) => {
  if (/^You sort questions/.test(messages[0].content)) return 'AI';
  const facts = [...messages.at(-1).content.matchAll(/^\[([^\]]+)\] [^:]+: (.+)$/gm)];
  if (how === 'lie')
    return JSON.stringify({
      answer: [{ say: 'It won an award in 1999.', facts: [facts[0]?.[1] || 'x'] }],
      go: null,
      unsure: false,
    });
  return JSON.stringify({
    answer: facts.slice(0, 2).map(f => ({ say: f[2].split(/(?<=[.!?]) /)[0], facts: [f[1]] })),
    go: null,
    unsure: false,
  });
};
const stream = (text, usage) =>
  new Response(
    text
      .match(/.{1,40}/gs)
      .map(t => `data: ${JSON.stringify({ response: t })}\n\n`)
      .join('') + `data: ${JSON.stringify({ response: '', usage })}\n\ndata: [DONE]\n\n`,
  ).body;
const AI = how => ({
  run: async (model, input) => {
    if (how === 'down') throw Object.assign(new Error('pretend outage'), { code: 500 });
    if (how === 'used up') throw new Error('you have used up your daily free allocation of 10,000 neurons');
    return stream(say(input.messages || [{ content: input.input }], how), {
      prompt_tokens: 900,
      completion_tokens: 120,
    });
  },
});
export default {
  fetch: (request, env, ctx) =>
    worker.fetch(
      request,
      {
        ...env,
        AI: AI(request.headers.get('X-Pretend')),
        ORIGINS: 'https://gunratna.github.io',
        TURNSTILE_SECRET: request.headers.get('X-Secret') || undefined,
      },
      ctx,
    ),
  scheduled: (event, env, ctx) => worker.scheduled(event, { ...env, AI: AI() }, ctx),
};
