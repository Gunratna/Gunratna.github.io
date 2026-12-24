// node check.mjs https://portfolio-assistant.NAME.workers.dev     Is the service up, which models can it reach, and does it answer?
const url = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(url)) {
  console.log('Give the address that `npx wrangler deploy` printed: node check.mjs https://...');
  process.exit(1);
}
const headers = { 'User-Agent': 'portfolio-assistant-check', 'Content-Type': 'application/json' };
const seen = await (await fetch(`${url}/today`, { headers })).json();
console.log('Models it can reach:', seen.connected.join(', ') || 'none');
console.log('Bot check:', seen.pass ? 'on' : 'off');
if (seen.pass) {
  console.log('The bot check is on, so questions can only come from the site. Try one there.');
  process.exit(0);
}
for (const q of ['How would you explain attention to a ten year old?', 'What should I cook tonight?']) {
  const r = await fetch(`${url}/ask`, { method: 'POST', headers, body: JSON.stringify({ q }) });
  if (!r.ok) {
    console.log(q, '->', r.status, await r.text());
    continue;
  }
  const a = (await r.text())
    .split('\n\n')
    .filter(Boolean)
    .map(l => JSON.parse(l.slice(6)))
    .at(-1);
  console.log(`\n${q}\n  ${a.by}${a.model ? `, ${a.model.name}` : ''}, ${a.ms} ms\n  ${a.text}`);
}
