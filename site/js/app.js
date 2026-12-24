// Version A: person first. The frame: addresses, top row, bottom bar, and which page is showing.
import { me, byId } from '../core/js/content.js';
import { theme, themeButton, askPanel, hurry } from '../core/js/extras.js';
import { $, $$, el, icon, buildRoom, morph, warmUp } from './bits.js';
import { home } from './home.js';
import { projectsPage, projectPage, aboutPage } from './pages.js';
import { learnPage, IDEAS } from './learn.js';
import { ON, assistPage, askThere, warmAssist } from './assist.js';

const main = $('#main'), top = $('.c-top'), bar = $('.c-bar'), html = document.documentElement, RESUME = 'Gunratna-Borkar-Resume.pdf';
const PARTS = ['what', 'how', 'try', 'result'], NAMES = { how: 'How it works', try: 'Demo', result: 'Result' };

// #/ , #/projects , #/projects/with/<skill> , #/projects/<id>[/how|/try|/result] , #/learn[/<idea>] , #/about
const parse = h => { const [a, b, c] = h.replace(/^#?\/?/, '').split('/');
  if (a === 'projects' && b === 'with') return { page: 'projects', filter: c };
  if (a === 'projects') return byId[b] ? { page: 'project', id: b, part: PARTS.includes(c) ? c : 'what' } : { page: 'projects' };
  if (a === 'learn') return { page: 'learn', id: (IDEAS.find(x => x.id === b || (b === 'tuning' && x.id === 'fine-tuning')) || IDEAS[0]).id };
  return a === 'about' || (ON && a === 'ask') ? { page: a, ...(b === 'day' ? { at: 'day' } : {}) } : { page: 'home' }; };
const titleOf = r => r.page === 'project' ? `${byId[r.id].name}${NAMES[r.part] ? `, ${NAMES[r.part].toLowerCase()}` : ''}` : r.page === 'learn' ? `${IDEAS.find(x => x.id === r.id).name}, learn how AI works` : r.open ? `${NAMES[r.open]}: ${byId[r.id].name}` : { projects: 'Projects', about: 'About me', ask: 'Ask' }[r.page];

// ---- the frame
buildRoom(); const look = theme();
const TABS = [['home', '#/', 'Home', 'home'], ['projects', '#/projects', 'Projects', 'grid'], ['learn', '#/learn', 'Learn', 'bulb'], ['about', '#/about', 'About me', 'person']];
const tabs = TABS.map(([k, h, n, ic]) => `<a href="${h}" data-tab="${k}">${icon(ic)}<span>${n}</span></a>`).join('');
bar.innerHTML = `${tabs}<button type="button" data-ask>${icon('chat')}<span>Ask</span></button>`;
top.innerHTML = `<div class="c-topin"><a class="c-me" href="#/">${me.name}<small>Portfolio</small></a><nav class="c-toptabs" aria-label="Pages">${tabs}</nav><div class="c-tools"><button type="button" class="c-tool c-hurry" data-hurry aria-label="Summary">${icon('clock')}<span>Summary</span></button><a class="c-tool c-res" href="${html.dataset.resume}" download="${RESUME}" aria-label="Resume">${icon('download')}<span>Resume</span></a><button type="button" class="c-tool c-ask" data-ask>${icon('chat')}<span>Ask</span></button></div></div>`;
$('.c-tools', top).append(themeButton(look)); html.style.setProperty('--sab', getComputedStyle(bar).paddingBottom || '0px'); // read once: it changes when the phone's bars slide away

// ---- moving around
const kept = new Map(); let view = null, now = null, linked = false, turn = 0, swiped = false, grown = false; // grown: the demo on Home was opened from the stage, so the entry before it is Home
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
// Moving inside an opened demo or between the parts of one project does not pile up entries, so the phone's own Back always leaves it.
const go = to => {
  if (location.hash === to || (to === '#/' && !location.hash)) return scrollTo({ top: 0, behavior: 'smooth' });
  const r = parse(to), home = now?.open && r.page === 'home'; if (home && !r.open && grown) return history.back();
  linked = true; home || (now?.page === 'project' && r.id === now.id && r.page === 'project') || (now?.page === 'learn' && r.page === 'learn') ? location.replace(to) : (location.hash = to);
};
const swap = to => { try { history.replaceState(history.state, '', to); now.key = to; } catch {} }; // the filter goes into the address without a new entry
const make = r => ({ home, projects: projectsPage, project: projectPage, learn: learnPage, about: aboutPage, ask: assistPage }[r.page]);

async function show(first) {
  const r = parse(location.hash), back = !linked && !first, was = now, mine = ++turn, key = location.hash || '#/', still = swiped; linked = swiped = false;
  if (was) kept.set(was.key, scrollY); if (back) { ask.close(); quick.close(); }
  grown = !!(r.open && (was?.open ? grown : was?.page === 'home' && !back)); const same = view && was.page === r.page && (was.id === r.id || r.page === 'learn') && r.page !== 'home' && r.page !== 'about' || (view && was.page === 'home' && r.page === 'home');
  const ready = await (r.page === 'home' ? home.ready(r) : r.page === 'project' ? projectPage.ready(r) : null); if (mine !== turn) return;
  const change = () => {
    if (mine !== turn) return;
    now = { ...r, key }; html.dataset.page = r.page; html.toggleAttribute('data-open', !!r.open);
    if (same) view.update(r, ready); else { view?.destroy(); main.replaceChildren(); view = make(r)(main, r, { go, ready, first, swap, ask: q => ask.open(q) }); }
    $$('[data-ask]').forEach(b => r.page === 'ask' ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); $$('[data-tab]').forEach(a => { const on = a.dataset.tab === (r.page === 'project' ? 'projects' : r.page); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    const t = titleOf(r); document.title = t ? `${t}, ${me.name}` : `${me.name}, ${me.role}`;
    if ((r.page === 'project' || r.page === 'learn') && same) view.settle(); else scrollTo(0, back && kept.has(key) ? kept.get(key) : 0);
    top.classList.remove('away');
  };
  if (first) return change();
  if (still) change(); else await morph(() => view.stage(), change, () => view.stage(), same ? (r.page === 'home' ? 'grow' : 'part') : 'page');
  if (mine !== turn) return; view.focus?.(back); if (document.activeElement === document.body) main.focus({ preventScroll: true }); // reading and tabbing go on from the new page
}
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#/"]'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go(a.getAttribute('href')); });
$('.c-skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });
addEventListener('popstate', e => { swiped = !!e.hasUAVisualTransition; }); addEventListener('hashchange', () => show());

// ---- always there: ask, the short version
const panel = ON ? null : askPanel({ onNavigate: go }), page = { get isOpen() { return false; }, close() {}, open(q) { askThere(q); now?.page === 'ask' ? view.update() : go('#/ask'); }, toggle() { this.open(); } }, ask = panel || page, quick = hurry({ onNavigate: go });
document.addEventListener('click', e => { if (e.target.closest('[data-ask]')) ask.toggle(); if (e.target.closest('[data-hurry]')) quick.open(); });
export const busy = () => ask.isOpen || quick.isOpen;

// The top row steps aside while reading down a phone and comes back on the way up.
let y = 0; addEventListener('scroll', () => { const d = scrollY - y; if (Math.abs(d) < 8) return; top.classList.toggle('away', d > 0 && scrollY > 120); top.classList.toggle('over', scrollY > 12); y = scrollY; }, { passive: true });

show(true); addEventListener('load', () => setTimeout(() => (window.requestIdleCallback || setTimeout)(warmUp), 900));
if (ON) for (const k of ['pointerover', 'focusin']) document.addEventListener(k, e => { if (e.target.closest?.('[data-ask],[data-say],.a-box')) warmAssist(); }, { passive: true }); // 2 MB, so it is fetched only when somebody is about to ask
