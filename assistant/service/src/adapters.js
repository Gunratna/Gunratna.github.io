// The two kinds of model source behind the gateway. Each adapter does one thing: send the messages, hand over the text as it grows,
// and say what it really cost. Everything else (which source, may it, was the answer true) is decided in the engine.

// Reads a stream of server-sent events and gives back each data line.
async function* dataLines(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    rest += value;
    const lines = rest.split('\n');
    rest = lines.pop();
    for (const line of lines) if (line.startsWith('data:')) yield line.slice(5).trim();
  }
  if (rest.startsWith('data:')) yield rest.slice(5).trim();
}

// Cloudflare's own models answer in { response }, the newer ones in the shape OpenAI made common. Both are read here.
export async function collect(body, onText) {
  let text = '',
    usage = null;
  for await (const line of dataLines(body)) {
    if (!line || line === '[DONE]') continue;
    let part;
    try {
      part = JSON.parse(line);
    } catch {
      continue;
    }
    if (part.error) throw failure(part.error.message || 'the source reported an error', part.error.code);
    const more =
      part.response ??
      part.choices?.[0]?.delta?.content ??
      (part.type === 'response.output_text.delta' ? part.delta : '') ??
      '';
    if (typeof more === 'string' && more) {
      text += more;
      onText?.(text);
    }
    usage = part.usage || part.response?.usage || usage;
  }
  if (!text) throw failure('the source sent nothing');
  return {
    text,
    tokensIn: usage?.prompt_tokens ?? usage?.input_tokens,
    tokensOut: usage?.completion_tokens ?? usage?.output_tokens,
  };
}

export function failure(message, status = 0, retryAt = 0) {
  const error = new Error(message);
  error.hard = [401, 402, 403, 404, 3036, 4006].includes(Number(status)); // a wrong key, no credit, a model that is gone, or today's free share used up
  error.retryAt = retryAt;
  return error;
}

export const workersAI =
  env =>
  async (source, messages, { maxTokens, signal, onText }) => {
    const input = source.model.includes('gpt-oss')
      ? {
          instructions: messages[0].content,
          input: messages[1].content,
          max_output_tokens: maxTokens * 2,
          reasoning: { effort: 'low' },
          stream: true,
        }
      : { messages, max_tokens: source.extra ? maxTokens * 2 : maxTokens, temperature: 0.2, stream: true, ...source.send };
    let body;
    try {
      body = await env.AI.run(source.model, input, { signal });
    } catch (e) {
      throw failure(e.message, e.code || (/neurons|daily free/i.test(e.message) ? 4006 : 0));
    }
    return collect(body, onText);
  };

export const openRouter =
  env =>
  async (source, messages, { maxTokens, signal, onText }) => {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: source.model,
        messages,
        max_tokens: maxTokens * 2,
        temperature: 0.2,
        stream: true,
        usage: { include: true },
        ...source.send,
        provider: { data_collection: 'deny' }, // only a host that does not keep or train on what visitors ask
      }),
    });
    if (!response.ok) {
      const reset = Number(response.headers.get('X-RateLimit-Reset')) || 0;
      throw failure(`OpenRouter answered ${response.status}`, response.status, reset > Date.now() ? reset : 0);
    }
    return collect(response.body, onText);
  };

export const callModel = env => {
  const cloudflare = workersAI(env),
    outside = openRouter(env);
  return (source, messages, options) => (source.pay === 'calls' ? outside : cloudflare)(source, messages, options);
};
