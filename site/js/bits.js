// Small things every page uses: scenes, demos, moving between pages, the light in the room, what has been tried.
import { byId, projects } from '../core/js/content.js';
import { icon } from '../core/js/icons.js';
import { $, $$, el, esc, calm, whenSeen } from '../core/js/util.js';
import { scenes as s1 } from '../core/js/scenes1.js';
import { scenes as s2 } from '../core/js/scenes2.js';
import { team } from './team.js';
import { ALL, scene as journey, demo as chat } from './own.js';

const SCENES = { ...s1, ...s2, agents: team, assistant: journey }, html = document.documentElement;
export const scene = (host, id) => SCENES[id](host);
// A scene that plays while it is on screen.
export const seenScene = (host, id) => { const s = scene(host, id), off = whenSeen(host, on => on ? s.play() : s.pause(), .4); return { destroy() { off(); s.destroy(); } }; };

// Demos and the step player are bigger, so they arrive when the visitor needs them, or when the page has nothing else to do.
const FROM = { agents: 1, search: 1, forms: 2, email: 2, ids: 3, bills: 3 }, got = {};
const files = { 1: () => import('../core/js/demos1.js'), 2: () => import('../core/js/demos2.js'), 3: () => import('../core/js/demos3.js'), flow: () => import('../core/js/flow.js') };
const need = k => got[k] ??= files[k]().catch(e => { delete got[k]; throw e; });
export const warmUp = () => Object.keys(files).reduce((p, k) => p.then(() => need(k)).catch(() => {}), Promise.resolve());
export async function tool(mode, id) { // returns a function that puts the demo or the step player into a box
  try { if (mode === 'how') { const m = await need('flow'); return host => m.flow(host, byId[id]); } if (id === 'assistant') return await chat(); const m = await need(FROM[id]); return host => m.demos[id](host); }
  catch { return host => { host.append(el(`<p class="c-sorry">This part did not load. Check your connection, then open it again.</p>`)); return { destroy() {} }; }; }
}

// ---- which demos this visitor has opened
const tried = new Set((() => { try { return (sessionStorage.getItem('gb-tried') || '').split(',').filter(id => byId[id]); } catch { return []; } })());
export const hasTried = id => tried.has(id), triedCount = () => tried.size;
export const markTried = id => { tried.add(id); try { sessionStorage.setItem('gb-tried', [...tried].join(',')); } catch {} };
export const after = (id, step = 1) => ALL[(ALL.findIndex(p => p.id === id) + step + ALL.length) % ALL.length];

// ---- the light in the room: one soft layer for each project, mixed by opacity
let lights = [];
export const buildRoom = () => { const room = $('.c-room'); room.innerHTML = projects.map(p => `<i data-hue="${p.hue}"></i>`).join(''); lights = $$('i', room); };
export const mixRoom = p => { const n = lights.length; $('.c-room').classList.add('live'); lights.forEach((l, i) => { const d = Math.min(Math.abs(p - i), Math.abs(p - i - n), Math.abs(p - i + n)); l.style.opacity = Math.max(0, 1 - d).toFixed(3); }); };
export const setRoom = id => { const k = projects.findIndex(p => p.id === (id === 'assistant' ? 'agents' : id)); // both are green
  $('.c-room').classList.remove('live'); lights.forEach((l, i) => { l.style.opacity = i === k ? 1 : 0; }); };

// ---- one thing grows into the next. Browsers without view transitions simply change.
let running = null;
export function morph(from, change, to, kind = 'page') {
  if (calm || !document.startViewTransition || document.hidden) { change(); return Promise.resolve(); }
  running?.skipTransition();
  const a = from?.(), name = (n, v) => { if (n) n.style.viewTransitionName = v; }, frame = [[$('.c-top'), 'c-top'], [$('.c-bar'), 'c-bar']];
  let b = null; if (a) name(a.el, 'c-stage'); frame.forEach(([n, v]) => name(n, v)); html.dataset.move = kind;
  const v = running = document.startViewTransition(() => { if (a) name(a.el, ''); change(); b = to?.(); if (a && b && a.id === b.id) name(b.el, 'c-stage'); });
  v.ready.catch(() => {});
  return v.finished.catch(() => {}).then(() => { name(b?.el, ''); if (running === v) { running = null; frame.forEach(([n]) => name(n, '')); delete html.dataset.move; } });
}

// ---- a small picture for each big number. Drawn only from numbers that are in content.js.
const row = (n, on, cls) => `<span class="c-units ${cls}">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</span>`;
const PROOF = {
  agents: () => [row(300, 300, 'dots'), 'One dot for each request, and there were more.'],
  search: () => [row(10, 5, 'bars'), 'Half of the checks no longer need a person.'],
  forms: () => ['<span class="c-grow"><i style="width:92%"></i><i style="width:15%"></i><b style="left:15%">Before 15%</b><b style="left:92%">After 92%</b></span>', ''],
  email: () => [row(10, 8, 'mails').replace(/<\/i>/g, icon('mail') + '</i>'), 'Eight in every ten.'],
  ids: () => [`<span class="c-digits">${['0000', '1111', '2345'].map((g, i) => `<span>${[...g].map(d => i < 2 ? '<i class="on"></i>' : `<i>${d}</i>`).join('')}</span>`).join('')}</span>`, 'A made-up number, covered the same way.'],
  assistant: () => [row(100, 67, 'dots few'), byId.assistant.proof],
  bills: () => [`<span class="c-second"><i></i><em>${icon('bill')}</em><b>1 second</b></span>`, ''],
};
export const proof = id => { const [pic, say] = PROOF[id](); return `<div class="c-proof" data-kind="${id}"><div aria-hidden="true">${pic}</div>${say ? `<p>${say}</p>` : ''}</div>`; };

export const tags = p => `<ul class="tags" aria-label="Built with">${p.tags.map(t => `<li class="tag">${esc(t)}</li>`).join('')}</ul>`;
export { $, $$, el, esc, calm, icon };
