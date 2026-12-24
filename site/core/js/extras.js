// Extras: the assistant, the one-screen summary, the theme change and copy email. Styles in ../css/extras.css
import { me, byId, projects, hurry as short, timeline } from './content.js';
import { icon, projectIcon } from './icons.js';
import { $, $$, el, esc, calm } from './util.js';
import { ask, answerTo, attention, suggest, suggestions, warm, passageCount } from './answers.js';
export { ask, answerTo, suggest, suggestions, passageCount };

const html = document.documentElement, phone = () => innerWidth < 760;
// A shell that does not sit next to resume.pdf sets <html data-resume="../core/resume.pdf">.
const resumeHref = () => html.dataset.resume || me.resume, RESUME = 'Gunratna-Borkar-Resume.pdf';
const link = c => { const href = c.file ? resumeHref() : c.href; return `href="${esc(href)}"${c.file ? ` download="${RESUME}"` : /^https/.test(href) ? ' target="_blank" rel="noopener"' : ''}`; };
// Links to a page of the site go through onNavigate, everything else is a normal link.
const travel = (node, onNavigate, before = () => {}) => node.addEventListener('click', e => { const a = e.target.closest('a[href^="#/"]'); if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); const to = a.getAttribute('href'); before(to); onNavigate ? onNavigate(to) : (location.hash = to); });

// ---- say something to screen readers
let voice; const announce = t => { voice ||= document.body.appendChild(el('<div class="sr" aria-live="polite"></div>')); voice.textContent = ''; setTimeout(() => { voice.textContent = t; }, 60); };

// ---- copy email
export async function copyEmail(button) {
  if (!button || button.dataset.xBusy) return; button.dataset.xBusy = '1';
  let ok = false; try { await navigator.clipboard.writeText(me.email); ok = true; } catch { const t = el(`<textarea class="sr" readonly>${esc(me.email)}</textarea>`); document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch {} t.remove(); }
  if (!ok) { delete button.dataset.xBusy; location.href = `mailto:${me.email}`; return; }
  const was = [...button.childNodes], w = button.offsetWidth; button.style.minWidth = w + 'px'; button.classList.add('x-copied'); button.replaceChildren(el(`<span class="x-ok"><svg class="ico x-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg><span>Copied</span></span>`)); announce('Email address copied');
  setTimeout(() => { button.replaceChildren(...was); button.classList.remove('x-copied'); button.style.minWidth = ''; delete button.dataset.xBusy; }, 1900);
}

// ---- dark and light
export function theme() {
  const KEY = 'gb-theme'; let saved = null, busy = null; try { saved = localStorage.getItem(KEY); } catch {}
  const get = () => html.dataset.theme === 'light' ? 'light' : 'dark';
  const set = t => { html.dataset.theme = t; $$('[data-x-theme]').forEach(paint); const m = $('meta[name=theme-color]'), bg = getComputedStyle(html).getPropertyValue('--bg').trim(); if (m && bg) m.content = bg; document.dispatchEvent(new CustomEvent('themechange', { detail: t })); };
  set(saved === 'light' ? 'light' : 'dark');
  return { get, toggle(from) {
    const next = get() === 'dark' ? 'light' : 'dark'; try { localStorage.setItem(KEY, next); } catch {}
    if (calm || !document.startViewTransition) return set(next);
    if (busy) busy.skipTransition();
    const r = from?.getBoundingClientRect?.(), x = r ? r.left + r.width / 2 : innerWidth - 40, y = r ? r.top + r.height / 2 : 40, far = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
    html.classList.add('x-turning'); const v = busy = document.startViewTransition(() => set(next));
    v.ready.then(() => html.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 620, easing: 'cubic-bezier(.5,0,.15,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    v.finished.catch(() => {}).then(() => { if (busy === v) { busy = null; html.classList.remove('x-turning'); } });
  } };
}
const paint = b => { const light = html.dataset.theme === 'light'; b.setAttribute('aria-label', light ? 'Use the dark theme' : 'Use the light theme'); b.classList.toggle('x-day', light); };
// A ready round button for the theme. Pass what theme() returned.
export function themeButton(t) { const b = el(`<button type="button" class="x-round x-theme" data-x-theme><span class="x-sun">${icon('sun')}</span><span class="x-moon">${icon('moon')}</span></button>`); paint(b); b.addEventListener('click', () => t.toggle(b)); return b; }

// ---- one answer: the words, buttons, where it comes from, what to ask next
const acts = { email: `<button type="button" class="btn small" data-x-copy>${icon('copy')}<span>Copy email</span></button>`, linkedin: `<a class="btn small soft" href="${me.linkedin}" target="_blank" rel="noopener">${icon('in')}<span>LinkedIn</span></a>`, resume: () => `<a class="btn small" href="${esc(resumeHref())}" download="${RESUME}">${icon('download')}<span>Download resume</span></a>` };
const act = (k, i) => { const h = typeof acts[k] === 'function' ? acts[k]() : acts[k]; return i ? h.replace('btn small"', 'btn small soft"') : h; };
export function answerCard(result, { onNavigate, onAsk, words = true } = {}) {
  const list = result.text.split(' '), n = list.length, gap = Math.min(30, 640 / n), done = words && !calm ? Math.round(n * gap + 200) : 0, still = !done;
  const node = el(`<article class="x-answer${still ? ' x-still' : ''}" data-hue="${result.hue || 'blue'}" style="--x-after:${done}ms">
    ${result.big ? `<p class="x-big"><b>${esc(result.big[0])}</b> <span>${esc(result.big[1])}</span></p>` : ''}
    <p class="x-text">${still ? esc(result.text) : `<span class="sr">${esc(result.text)}</span><span aria-hidden="true">${list.map((w, i) => `<span class="x-w" style="animation-delay:${Math.round(i * gap)}ms">${esc(w)}</span>`).join(' ')}</span>`}</p>
    ${result.act?.length ? `<div class="x-acts x-late">${result.act.map(act).join('')}</div>` : ''}
    ${result.cites?.length ? `<ul class="x-cites x-late" aria-label="Where this comes from">${result.cites.map(c => `<li><a class="x-cite" data-hue="${c.hue || 'blue'}" ${link(c)}><span class="x-tile">${icon(c.icon || 'file')}</span><span class="x-name">${esc(c.label)}</span>${icon(c.file ? 'download' : c.out ? 'out' : 'next', 'x-go')}</a></li>`).join('')}</ul>` : ''}
    ${result.next?.length && onAsk ? `<div class="x-next x-late2" role="group" aria-label="You could ask next">${result.next.slice(0, 3).map(q => `<button type="button" class="x-say">${esc(q)}</button>`).join('')}</div>` : ''}
  </article>`);
  travel(node, onNavigate); node.addEventListener('click', e => { const s = e.target.closest('.x-say'), c = e.target.closest('[data-x-copy]'); if (s) onAsk(s.textContent); if (c) copyEmail(c); });
  return node;
}

// ---- a sheet from the bottom on a phone, a panel or a card on a laptop
const focusable = r => $$('a[href],button,input,[tabindex="0"]', r).filter(n => !n.disabled && !n.closest('[hidden]') && n.offsetWidth > 0);
let openNow = null;
function sheet(cls, label, inner, { modal = () => true, first, onClose } = {}) {
  const root = el(`<div class="x-layer ${cls}" hidden><div class="x-scrim"></div><section class="x-sheet" role="dialog" aria-label="${label}" tabindex="-1">${inner}</section></div>`), box = $('.x-sheet', root), scrim = $('.x-scrim', root); document.body.append(root);
  let on = false, back = null, t = 0, quiet = [], watch = null;
  const api = { root, box, get isOpen() { return on; },
    open() { if (on) return; openNow?.close(); openNow = api; on = true; try { watch = new CloseWatcher(); watch.onclose = () => api.close(); } catch {} clearTimeout(t); back = document.activeElement; root.hidden = false; box.style.transform = box.style.transition = scrim.style.opacity = ''; void box.offsetHeight; const m = modal(); box.setAttribute('aria-modal', m); requestAnimationFrame(() => root.classList.add('x-on')); if (calm) root.classList.add('x-on'); if (m) { quiet = [...document.body.children].filter(n => n !== root && n !== voice && !n.inert && !/^(SCRIPT|STYLE)$/.test(n.tagName)); quiet.forEach(n => { n.inert = true; }); const bar = innerWidth - html.clientWidth; html.classList.add('x-lock'); if (bar > 0) html.style.paddingRight = bar + 'px'; } fit(); const f = first?.() || box; f.focus({ preventScroll: true }); },
    close() { if (!on) return; on = false; watch?.destroy(); watch = null; if (openNow === api) openNow = null; root.classList.remove('x-on'); box.style.transform = box.style.transition = scrim.style.opacity = ''; quiet.forEach(n => { n.inert = false; }); quiet = []; html.classList.remove('x-lock'); html.style.paddingRight = ''; t = setTimeout(() => { root.hidden = true; box.style.removeProperty('--x-t'); }, calm ? 0 : 520); if (back?.isConnected) back.focus({ preventScroll: true }); back = null; onClose?.(); } };
  scrim.addEventListener('click', api.close); $$('[data-x-close]', root).forEach(b => b.addEventListener('click', api.close));
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); api.close(); } if (e.key === 'Tab') { const L = focusable(box), a = L[0], z = L[L.length - 1], now = document.activeElement; if (!L.length) return e.preventDefault(); if (e.shiftKey && (now === a || now === box)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && now === z) { e.preventDefault(); a.focus(); } } });
  // pull down to close
  const top = $('.x-top', root); let y0 = 0, dy = 0, ly = 0, lt = 0, v = 0, held = false;
  top.addEventListener('pointerdown', e => { if (!phone() || e.target.closest('button,a')) return; held = true; y0 = ly = e.clientY; lt = e.timeStamp; dy = v = 0; box.style.transition = 'none'; try { top.setPointerCapture(e.pointerId); } catch {} });
  top.addEventListener('pointermove', e => { if (!held) return; dy = e.clientY - y0; const s = Math.max(1, e.timeStamp - lt); v = .6 * v + .4 * (e.clientY - ly) / s; ly = e.clientY; lt = e.timeStamp; const at = dy > 0 ? dy : -Math.sqrt(-dy) * 1.5; box.style.transform = `translateY(${at}px)`; scrim.style.opacity = Math.max(0, 1 - Math.max(0, dy) / box.offsetHeight); });
  const drop = () => { if (!held) return; held = false; box.style.transition = ''; scrim.style.opacity = ''; if (dy > box.offsetHeight * .26 || (v > .55 && dy > 24)) { box.style.setProperty('--x-t', '360ms'); api.close(); } else box.style.transform = ''; };
  top.addEventListener('pointerup', drop); top.addEventListener('pointercancel', drop);
  // keep the box above the keyboard
  const vv = window.visualViewport, fit = () => { if (!vv || !on) return; const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop); box.style.setProperty('--x-kb', (kb > 60 ? kb : 0) + 'px'); box.classList.toggle('x-typing', kb > 60); }; if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  return api;
}

// ---- the assistant
export function askPanel({ onNavigate } = {}) {
  const row = q => { const r = answerTo(q); return `<li><button type="button" class="x-start" data-hue="${r.hue}" data-q="${esc(q)}"><span class="x-tile">${icon(r.cites[0]?.icon || 'mail')}</span><span class="x-name">${esc(q)}</span></button></li>`; };
  const S = sheet('x-ask', 'Ask about my work', `
    <header class="x-top"><i class="x-grab"></i><div class="x-head"><h2>Ask about my work</h2><button type="button" class="x-round" data-x-again aria-label="Start again" hidden>${icon('again')}</button><button type="button" class="x-round" data-x-close aria-label="Close">${icon('x')}</button></div><p class="x-note">Answers come from my resume and this site.</p></header>
    <div class="x-log"><ul class="x-starts">${suggestions.map(row).join('')}</ul><div class="x-talk"></div></div>
    <form class="x-form"><ul class="x-hints" id="x-hints" role="listbox" aria-label="Questions that fit" hidden></ul><div class="x-lamps" role="group" aria-label="My six projects">${projects.map(p => `<a class="x-lamp" data-hue="${p.hue}" data-lamp="${p.id}" href="#/projects/${p.id}" aria-label="Open project ${p.no}: ${esc(p.name)}">${icon(projectIcon[p.id])}<span>${esc(p.short)}</span></a>`).join('')}</div><div class="x-field"><label class="sr" for="x-q">Your question</label><input id="x-q" type="text" placeholder="Type a question" autocomplete="off" autocapitalize="sentences" enterkeyhint="send" maxlength="160" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="x-hints"><button type="submit" class="x-send" aria-label="Send" disabled>${icon('send')}</button></div></form>`,
    { modal: phone, first: () => phone() ? null : input, onClose: () => tips([]) });
  const { root, box } = S, log = $('.x-log', root), talk = $('.x-talk', root), starts = $('.x-starts', root), form = $('.x-form', root), input = $('input', root), send = $('.x-send', root), hints = $('.x-hints', root), again = $('[data-x-again]', root);
  (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => warm());
  let from = null, pick = -1, list = [], soon = 0;
  // The projects light up by how much the words in the question have to do with them.
  const lamps = $('.x-lamps', root), light = (q, r) => { const a = q && r?.kind === 'answer' ? attention(q, r) : null, sum = {}; a?.goals.forEach(g => { sum[g.id] = a.words.reduce((s, w) => s + a.weight(w.id, g.id), 0); }); if (r?.kind === 'answer' && !a && r.project) sum[r.project] = 1; const top = Math.max(0, ...Object.values(sum)), first = Object.keys(sum).find(id => sum[id] === top); lamps.classList.toggle('x-any', top > 0); $$('[data-lamp]', lamps).forEach(n => { const v = top ? (sum[n.dataset.lamp] || 0) / top : 0; n.style.setProperty('--k', v.toFixed(2)); n.classList.toggle('x-first', n.dataset.lamp === first); }); };
  travel(lamps, to => { if (phone()) S.close(); onNavigate ? onNavigate(to) : (location.hash = to); });
  const tips = L => { list = L; pick = -1; hints.hidden = !L.length; input.setAttribute('aria-expanded', String(!!L.length)); input.removeAttribute('aria-activedescendant'); hints.innerHTML = L.map((q, i) => `<li id="x-h${i}" role="option" aria-selected="false" class="x-hint">${icon('search')}<span>${esc(q)}</span></li>`).join(''); };
  const point = i => { pick = (i + list.length + 1) % (list.length + 1); if (pick === list.length) pick = -1; $$('.x-hint', hints).forEach((n, k) => n.setAttribute('aria-selected', String(k === pick))); pick < 0 ? input.removeAttribute('aria-activedescendant') : input.setAttribute('aria-activedescendant', 'x-h' + pick); };
  const go = q => {
    q = String(q || '').trim(); if (!q) return; const r = ask(q, { from }); if (r.project) from = r.project; else if (r.kind === 'answer') from = null;
    starts.hidden = true; again.hidden = false; $$('.x-next', talk).forEach(n => n.remove()); $$('.x-turn', talk).forEach(n => { n.style.minHeight = ''; }); input.value = ''; send.disabled = true; tips([]);
    const turn = el(`<div class="x-turn" data-hue="${r.hue}"><p class="bub me x-mine">${esc(q)}</p></div>`); turn.append(answerCard(r, { onNavigate: to => { if (phone()) S.close(); onNavigate ? onNavigate(to) : (location.hash = to); }, onAsk: go })); talk.append(turn); clearTimeout(soon); light(q, r);
    turn.style.minHeight = Math.max(0, log.clientHeight - 20) + 'px'; log.scrollTo({ top: turn.offsetTop - 8, behavior: calm ? 'auto' : 'smooth' }); announce(r.text); (phone() ? box : input).focus({ preventScroll: true });
  };
  const reset = () => { talk.replaceChildren(); starts.hidden = false; again.hidden = true; from = null; light(); log.scrollTop = 0; (phone() ? box : input).focus({ preventScroll: true }); };
  starts.addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) go(b.dataset.q); }); again.addEventListener('click', reset);
  input.addEventListener('input', () => { send.disabled = !input.value.trim(); tips(suggest(input.value)); clearTimeout(soon); soon = setTimeout(() => { const q = input.value.trim(); light(q.length > 2 && q, q.length > 2 && ask(q, { from })); }, 90); });
  input.addEventListener('keydown', e => { if (e.key === 'Escape' && list.length) { e.preventDefault(); e.stopPropagation(); return tips([]); } if (!list.length) return; if (e.key === 'ArrowDown') { e.preventDefault(); point(pick + 1); } if (e.key === 'ArrowUp') { e.preventDefault(); point(pick < 0 ? list.length - 1 : pick - 1); } });
  hints.addEventListener('pointerdown', e => e.preventDefault()); hints.addEventListener('click', e => { const h = e.target.closest('.x-hint'); if (h) go(h.textContent); });
  form.addEventListener('submit', e => { e.preventDefault(); go(pick >= 0 ? list[pick] : input.value); });
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); S.isOpen ? S.close() : S.open(); } });
  return { open(q) { S.open(); if (q) go(q); }, close: S.close, toggle() { S.isOpen ? S.close() : S.open(); }, get isOpen() { return S.isOpen; } };
}

// ---- the summary: one screen a recruiter could forward
export function hurry({ onNavigate } = {}) {
  const work = timeline[0], strong = t => esc(t).replace(/(\d[\d,]*%? to \d+%|\d[\d,]*(?:%|\+)?(?: fund houses)?)/g, '<b>$1</b>');
  // The first point repeats the job and the school, which the head already shows.
  const points = short.points.slice(1);
  const S = sheet('x-hurry', 'Summary of my work', `
    <header class="x-top"><i class="x-grab"></i><button type="button" class="x-round" data-x-close aria-label="Close">${icon('x')}</button><h2>${me.name}</h2><p class="x-role">${me.role}</p></header>
    <div class="x-page"><div class="x-left">
      <ul class="x-facts"><li>${icon('work')}<span><b>${work.where}</b>, since ${work.when.replace(' to now', '')}</span></li><li>${icon('cap')}<span><b>${me.school}</b>, ${me.degree}</span></li></ul>
      <ul class="x-points">${points.map(p => `<li>${strong(p)}</li>`).join('')}</ul></div>
      <div class="x-right"><ul class="x-best">${short.best.map(id => byId[id]).map(p => `<li><a class="x-cite" data-hue="${p.hue}" href="#/projects/${p.id}"><span class="x-tile">${icon(projectIcon[p.id])}</span><span class="x-name"><b>${p.name}</b><small>${p.job}</small></span>${icon('next', 'x-go')}</a></li>`).join('')}</ul>
      <div class="x-reach"><a class="btn x-wide" href="${esc(resumeHref())}" download="${RESUME}">${icon('download')}<span>Download resume</span></a><button type="button" class="btn soft" data-x-copy>${icon('copy')}<span>Copy email</span></button><a class="btn soft" href="${me.linkedin}" target="_blank" rel="noopener">${icon('in')}<span>LinkedIn</span></a><p class="x-mail">${me.email}</p></div></div></div>`);
  travel(S.root, onNavigate, S.close); $('[data-x-copy]', S.root).addEventListener('click', e => copyEmail(e.currentTarget));
  return { open: S.open, close: S.close, get isOpen() { return S.isOpen; } };
}
