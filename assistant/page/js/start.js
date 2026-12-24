// The short way in: const engine = await start(); then mountAssistant(host, { engine, ... }).
// engine/ and page/ stand side by side. If they don't, say where the engine is, seen from this file: start({ at: '../engine/' }).
// It loads the engine and, once an address is written in service-address.js, joins it with the service.
import { SERVICE, TURNSTILE } from './service-address.js';
import { withService } from './remote.js';

export async function start({ at = '../../engine/', ...options } = {}) {
  const base = new URL(at, import.meta.url).href,
    engine = await (await import(`${base}index.js`)).createEngine({ base, ...options });
  if (!SERVICE) return engine;
  const joined = withService(engine, { url: SERVICE, turnstile: TURNSTILE ? token : null });
  joined.refresh(); // what is left of the day, for the page
  return joined;
}

// Cloudflare's check that a person is there. It is fetched only when a question first needs the service, and it stays out of sight unless it has to ask something.
let widget = null,
  waiting = null,
  box = null;
async function token() {
  if (!window.turnstile)
    await new Promise((yes, no) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.onload = yes;
      s.onerror = () => no(new Error('the check did not load'));
      document.head.append(s);
    });
  return new Promise((yes, no) => {
    const end = f => v => {
      box.hidden = true;
      f(v);
    };
    waiting = { yes: end(yes), no: end(no) };
    if (widget !== null) {
      box.hidden = false;
      window.turnstile.reset(widget);
      window.turnstile.execute(widget);
      return;
    }
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;right:16px;bottom:calc(96px + env(safe-area-inset-bottom));z-index:50'; // above the menu on a phone
    document.body.append(box);
    widget = window.turnstile.render(box, {
      sitekey: TURNSTILE,
      execution: 'execute',
      appearance: 'interaction-only',
      callback: t => waiting.yes(t),
      'error-callback': () => waiting.no(new Error('the check failed')),
    });
    window.turnstile.execute(widget);
  });
}
