// The AI assistant's own page, #/ask. One conversation for the whole visit: it stays as it is when you look at another tab and come back.
// Files: ../ai/page (what you see) and ../ai/engine (how it decides). ON is false until they are here; then Ask is the panel with answers written in advance.
import { $, el, calm, setRoom } from './bits.js';

export const ON = document.documentElement.hasAttribute('data-ai');
const at = p => new URL(`../ai/${p}`, import.meta.url).href, ROOM = { green: 'agents', amber: 'search', blue: 'forms', coral: 'email', pink: 'ids', lime: 'bills' };
let seat = null, coming = null, hue = 'green', here = false, first = null;

const sheets = {}, sheet = href => sheets[href] ??= new Promise(done => { const l = el(`<link rel="stylesheet" href="${href}">`); l.onload = l.onerror = done; document.head.append(l); setTimeout(done, 2500); });
export const assistCss = () => sheet('ai/page/css/assistant.css'), assistFile = Object.assign(at, { css: sheet });
export const warmAssist = () => ON && (coming ??= Promise.all([import(at('page/js/assistant.js')), import(at('page/js/start.js')), assistCss()]).then(async ([page, { start }]) => ({ page, engine: await start() })));

export function assistPage(main) {
  const root = el('<div class="c-page k-page"><section class="k-seat"></section><p class="k-note">Answers come from my resume, written notes and open guides on AI. A free AI model helps only when a question needs one. <a href="#/projects/assistant">See how I built this</a></p></div>'); main.append(root); here = true; setRoom(ROOM[hue]);
  if (seat) $('.k-seat', root).replaceWith(seat.host);
  else { const host = $('.k-seat', root); seat = { host, live: warmAssist().then(({ page, engine }) => page.mountAssistant(host, { engine, site: '', title: 'Ask about my work, or about AI', sample: first ? '' : undefined, onHue: h => { hue = h; if (here) setRoom(ROOM[h]); } })).catch(() => { host.innerHTML = '<p class="c-sorry">The assistant did not load. Check your connection, then open this page again.</p>'; seat = coming = null; }) }; }
  if (first) { const q = first; first = null; seat.live.then(a => a?.ask(q)); }
  return { update() { if (first) { const q = first; first = null; seat?.live.then(a => a?.ask(q)); } }, stage: () => null, settle() { scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); }, focus() {}, destroy() { here = false; root.remove(); } };
}
export const askThere = q => { first = String(q || '').trim() || null; }; // the question to ask as soon as the page is open
