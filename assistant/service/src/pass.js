// Who may ask. Turnstile (Cloudflare's own check, usually invisible) is asked once a visit. After that our own signed pass is enough for half an hour.
const bytes = new TextEncoder();
const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
const sign = async (secret, text) =>
  hex(
    await crypto.subtle.sign(
      'HMAC',
      await crypto.subtle.importKey('raw', bytes.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
      bytes.encode(text),
    ),
  );
const same = (a, b) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

export async function givePass(env, token, address, visitor) {
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', token);
  form.append('remoteip', address);
  const reply = await (
    await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })
  ).json();
  if (!reply.success || !env.ORIGINS.split(',').some(o => new URL(o).hostname === reply.hostname)) return null;
  const until = Date.now() + 30 * 60e3;
  return `${until}.${await sign(env.TURNSTILE_SECRET, `${until}.${visitor}`)}`;
}

export async function hasPass(env, pass, visitor) {
  const [until, mark] = String(pass || '').split('.');
  return Number(until) > Date.now() && !!mark && same(mark, await sign(env.TURNSTILE_SECRET, `${until}.${visitor}`));
}
