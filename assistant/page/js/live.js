// On a private preview page there is no Cloudflare and no OpenRouter, so another model stands in for all of them. Everything around it is real:
// the choice of a model, the small prompt with a few facts, the check of every sentence. Anywhere else this file does nothing.
export async function connect(engine, sources) {
  let ask = null;
  try {
    ask = await window.claude?.use?.('sample');
  } catch {}
  if (!ask || !engine.parts?.gateway) return false;
  for (const s of sources.filter(s => !s.off))
    engine.parts.gateway.connect({
      id: s.id,
      call: async (messages, { onText, signal } = {}) => {
        const system = messages
            .filter(m => m.role === 'system')
            .map(m => m.content)
            .join('\n\n'),
          rest = messages
            .filter(m => m.role !== 'system')
            .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));
        rest[0].content = `${system}\n\n${rest[0].content}`;
        try {
          const r = await ask(rest, {
            modelTier: 'default',
            cache: false,
            signal,
            onText:
              onText &&
              (t => {
                if (t.text && t.text !== 'Thinking...') onText(t.text);
              }),
          });
          return {
            text: r.text,
            tokensIn: Math.round(rest[0].content.length / 3.8),
            tokensOut: Math.round(r.text.length / 3.8),
            standIn: true,
            name: `Claude, standing in for ${s.name}`,
          };
        } catch (e) {
          const f = new Error(e?.message || e?.code || 'the stand-in did not answer');
          f.hard = e?.code === 'not_granted';
          if (e?.code === 'rate_limited') f.retryAt = Date.now() + 60000;
          throw f;
        }
      },
    });
  return true;
}
