// Projects (the list), one project (four parts), and About.
import { day } from './day.js';
import { ALL, OWN } from './own.js';
import { me, projects, byId, skills, filters, timeline, tools } from '../core/js/content.js';
import { projectIcon } from '../core/js/icons.js';
import { copyEmail } from '../core/js/extras.js';
import { $, $$, el, esc, calm, icon, scene, seenScene, tool, setRoom, markTried, after, proof, tags } from './bits.js';

const EASE = 'cubic-bezier(.2,.8,.2,1)';
// Everything below slides from where it was to where it is now.
const glide = (nodes, change) => { const a = nodes.map(n => n.getBoundingClientRect().top); change(); if (calm) return; nodes.forEach((n, i) => { const d = a[i] - n.getBoundingClientRect().top; if (Math.abs(d) > 1 && Math.abs(d) < 1600) n.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 380, easing: EASE }); }); };
const appear = (n, y = 10) => { if (!calm && n) n.animate([{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }], { duration: 280, easing: EASE }); };

// ---- the list
let filter = 'all', openId = null;
export function projectsPage(main, route, { swap }) {
  filter = filters.some(f => f[0] === route.filter) ? route.filter : 'all';
  setRoom(openId || 'agents');
  const root = el(`<div class="c-page c-list"><header class="c-ph"><h1>Projects</h1><p>Six systems I built at ${me.company}${ALL.length > projects.length ? ', and one project of my own' : ''}. Tap a project to see it at work.</p></header>
    <div class="c-chips" role="group" aria-label="Show projects that use">${filters.map(([k, n]) => `<button type="button" data-f="${k}">${esc(n)} <small>${k === 'all' ? ALL.length : ALL.filter(p => p.skills.includes(k)).length}</small></button>`).join('')}</div>
    <div class="c-rows">${ALL.map(p => `${p.own ? '<h2 class="o-head">My own project</h2>' : ''}<article class="c-row" data-hue="${p.hue}" data-id="${p.id}"><h2><button type="button" class="c-rowtop"><span class="c-mini" aria-hidden="true"></span><span class="c-rowname"><small>${p.own ? 'Personal project' : `Project ${p.no}`}</small><b>${esc(p.name)}</b></span><span class="c-rownum">${esc(p.big[0])}<small>${esc(p.big[1])}</small></span><span class="c-chev">${icon('down')}</span></button></h2><div class="c-rowbody" hidden></div></article>`).join('')}</div></div>`);
  main.append(root); const R = $$('.c-row', root), rowOf = id => R.find(r => r.dataset.id === id), minis = R.map(r => scene($('.c-mini', r), r.dataset.id)); let pic = null;
  const fill = r => { const p = byId[r.dataset.id], body = $('.c-rowbody', r); body.innerHTML = `<div class="c-scene"></div><div class="c-rowtext"><p class="c-say">${esc(p.line)}</p>
      ${tags(p)}<div class="c-acts"><a class="btn hue" href="#/projects/${p.id}"><span>Open the project</span></a><a class="btn soft" href="#/projects/${p.id}/try"><span>Try the demo</span></a></div></div>`; body.hidden = false; pic = seenScene($('.c-scene', body), p.id); };
  const set = id => { openId = id; pic?.destroy(); pic = null; R.forEach(r => { const on = r.dataset.id === id; r.classList.toggle('on', on); $('.c-rowtop', r).setAttribute('aria-expanded', on); if (on) fill(r); else { const b = $('.c-rowbody', r); b.hidden = true; b.replaceChildren(); } }); if (id) setRoom(id); };
  const sift = () => { $$('[data-f]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.f === filter)); R.forEach(r => { r.hidden = filter !== 'all' && !byId[r.dataset.id].skills.includes(filter); }); const h = $('.o-head', root); if (h) h.hidden = rowOf(OWN.id).hidden; };
  // The small picture in the row grows into the big one, and shrinks back.
  const picOf = r => r.classList.contains('on') ? $('.c-rowbody .c-scene', r) : $('.c-mini', r), spot = r => { const o = r.getBoundingClientRect(), a = picOf(r).getBoundingClientRect(), t = $('.c-rowname', r).getBoundingClientRect(); return { x: a.left - o.left, y: a.top - o.top, w: a.width, tx: t.left - o.left }; };
  const hold = r => { const y = r.getBoundingClientRect().top, head = innerWidth < 900 ? 70 : 92; if (y < head) scrollBy(0, y - head); }; // a tall row closing above must not carry the new one off the screen
  const turn = id => {
    const both = [rowOf(openId), rowOf(id)].filter((r, i, L) => r && !r.hidden && L.indexOf(r) === i), was = both.map(spot); glide([...R, $('.o-head', root)].filter(x => x && !x.hidden), () => { set(id); hold(both[both.length - 1]); }); if (calm) return;
    both.forEach((r, i) => { const a = was[i], b = spot(r), o = { duration: 400, easing: EASE }; if (!b.w || !a.w) return; picOf(r).animate([{ transformOrigin: '0 0', transform: `translate(${a.x - b.x}px,${a.y - b.y}px) scale(${a.w / b.w})` }, { transformOrigin: '0 0', transform: 'none' }], o); $('.c-rowname', r).animate([{ transform: `translateX(${a.tx - b.tx}px)` }, { transform: 'none' }], o); if (r.classList.contains('on')) $('.c-rowtext', r).animate([{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1 }], o); });
  };
  const first = () => { sift(); const cur = openId && rowOf(openId); set(cur && !cur.hidden ? openId : null); const seen = () => { const b = $('[data-f][aria-pressed=true]', root), c = b?.parentNode; if (c) c.scrollLeft += b.getBoundingClientRect().left - c.getBoundingClientRect().left - (c.clientWidth - b.offsetWidth) / 2; }; seen(); requestAnimationFrame(seen); }; first(); // the pressed one is in view
  root.addEventListener('click', e => {
    const f = e.target.closest('[data-f]'), t = e.target.closest('.c-rowtop');
    if (f) { filter = f.dataset.f; swap(`#/projects${filter === 'all' ? '' : '/with/' + filter}`); f.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); glide(R.filter(r => !r.hidden), () => { sift(); const cur = rowOf(openId); if (cur?.hidden) set(null); }); }
    if (t) { const id = t.closest('.c-row').dataset.id; turn(id === openId ? null : id); }
  });
  let turnNo = -1, tick = 0; const next = () => { minis[turnNo]?.pause(); if (!calm && !openId && !document.hidden) { do turnNo = (turnNo + 1) % R.length; while (R[turnNo].hidden); minis[turnNo].play(); } tick = setTimeout(next, 4200); }; next();
  return { update(r) { filter = filters.some(f => f[0] === r.filter) ? r.filter : 'all'; first(); }, stage: () => { const r = openId && rowOf(openId); return r && !r.hidden ? { id: openId, el: $('.c-rowbody .c-scene', r) } : null; }, destroy() { clearTimeout(tick); pic?.destroy(); minis.forEach(m => m.destroy()); root.remove(); } };
}
const toggle = (b, below = []) => { const box = b.nextElementSibling, on = box.hidden; glide(below, () => { box.hidden = !on; b.setAttribute('aria-expanded', on); }); if (on) appear(box, -6); };

// ---- one project
const PARTS = [['what', 'Overview', 'Overview'], ['how', 'How it works', 'How'], ['try', 'Demo', 'Demo'], ['result', 'Result', 'Result']];
let voice = 'plain'; // plain words or for engineers: the choice stays while moving through the projects
const link = (id, part) => `#/projects/${id}${part === 'what' ? '' : '/' + part}`;
export function projectPage(main, route, { ready }) {
  const p = byId[route.id]; setRoom(p.id); let live = null, r = route;
  const root = el(`<article class="c-page c-proj" data-hue="${p.hue}"><header class="c-ph"><a class="c-crumb" href="#/projects">${icon('left')}<span>All projects</span></a><p class="c-no">${p.own ? 'Personal project' : `Project ${p.no} of ${projects.length}`}<em>${esc(p.type)}</em></p><h1 class="long" tabindex="-1">${esc(p.name)}</h1></header>
    <nav class="c-parts" aria-label="Parts of this project"><i></i>${PARTS.map(([k, long, short]) => `<a href="${link(p.id, k)}" data-part="${k}" aria-label="${long}"><span class="c-l">${long}</span><span class="c-s">${short}</span></a>`).join('')}</nav>
    <section class="c-part"></section><nav class="c-pn" aria-label="Other projects"></nav></article>`);
  main.append(root); const part = $('.c-part', root), nav = $('.c-parts', root);
  const speak = () => { $$('[data-voice]', part).forEach(b => b.setAttribute('aria-pressed', b.dataset.voice === voice)); $$('[data-for]', part).forEach(n => { n.hidden = n.dataset.for !== voice; }); };
  const DRAW = {
    what: () => { part.innerHTML = `<div class="c-card c-big"><div class="c-scene"></div></div><div class="c-what"><div class="c-voice" role="group" aria-label="Explain it">${[['plain', 'In plain words'], ['deep', 'For engineers']].map(([k, n]) => `<button type="button" data-voice="${k}">${n}</button>`).join('')}</div>
        <div class="c-plainly" data-for="plain"><p class="c-say">${esc(p.line)}</p><dl class="c-bn"><div><dt>Before</dt><dd>${esc(p.before)}</dd></div><div class="now"><dt>${p.nowName || 'Now'}</dt><dd>${esc(p.now)}</dd></div></dl></div>
        <ul class="c-deep" data-for="deep">${p.deep.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${tags(p)}<p class="c-from">${p.own ? `Built on my own, outside ${me.company}. ${esc(p.status)}` : `Built at ${me.company}.`}${p.resume ? ` On my resume as ${esc(p.resume)}.` : ''}${p.ended ? ` ${esc(p.ended)}` : ''}</p><div class="c-acts"><a class="btn hue" href="${link(p.id, 'try')}">${icon('play')}<span>Try the demo</span></a><a class="btn soft" href="${link(p.id, 'how')}"><span>How it works</span></a></div></div>`; speak(); live = seenScene($('.c-scene', part), p.id); },
    how: start => { part.innerHTML = '<h2 class="sr">How it works</h2><div class="c-box c-flow"></div>'; live = start($('.c-box', part)); },
    try: start => { markTried(p.id); part.innerHTML = '<h2 class="sr">Demo</h2><div class="c-box"></div>'; live = start($('.c-box', part)); },
    result: () => { part.innerHTML = `<div class="c-res1"><p class="c-huge"><b>${esc(p.big[0])}</b><span>${esc(p.big[1])}</span></p><p class="c-say">${esc(p.big[2])}</p>${proof(p.id)}<ul class="c-more">${p.more.map(([a, b]) => `<li class="${a.length < 8 ? 'num' : ''}"><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul></div>
      <div class="c-choices"><h2>How I built it</h2>${p.choices.map(([a, b], i) => `<div class="c-choice"><button type="button" aria-expanded="${!i}"><b>${esc(a)}</b><i>${icon('plus')}</i></button><p ${i ? 'hidden' : ''}>${esc(b)}</p></div>`).join('')}</div>`; },
  };
  const apply = (x, start) => {
    r = x; live?.destroy(); live = null; part.dataset.part = r.part; DRAW[r.part](start); nav.dataset.at = PARTS.findIndex(q => q[0] === r.part); $$('a', nav).forEach(a => a.dataset.part === r.part ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    $('.c-pn', root).innerHTML = [[after(p.id, -1), 'Previous project', 'left'], [after(p.id), 'Next project', 'right']].map(([q, say, ic], i) => `<a class="c-go${i ? ' next' : ''}" href="${link(q.id, r.part)}" data-hue="${q.hue}">${i ? '' : icon(ic)}<span class="c-tile">${icon(projectIcon[q.id])}</span><span><small>${say}</small><b>${esc(q.name)}</b></span>${i ? icon(ic) : ''}</a>`).join('');
  };
  part.addEventListener('click', e => { const v = e.target.closest('[data-voice]'); if (v && v.dataset.voice !== voice) { voice = v.dataset.voice; glide([$('.c-what .tags', part), $('.c-from', part), $('.c-what .c-acts', part), $('.c-pn', root)], speak); appear($(`[data-for=${voice}]`, part), 6); } const b = e.target.closest('.c-choice>button'); if (b) toggle(b, [...$$('.c-choice', part).slice($$('.c-choice', part).indexOf(b.parentNode) + 1), $('.c-pn', root)]); });
  apply(route, ready);
  return { update: apply, stage: () => { const s = $('.c-big', part); return s ? { id: p.id, el: s } : null; },
    settle() { const y = nav.getBoundingClientRect().top + scrollY - (innerWidth < 900 ? 10 : 92); if (scrollY > y) scrollTo(0, Math.max(0, y)); },
    destroy() { live?.destroy(); root.remove(); } };
}
projectPage.ready = r => r.part === 'how' || r.part === 'try' ? tool(r.part, r.id) : null;

// ---- about
let skill = 'agents';
const SKILL = { agents: ['chat', 'green'], rag: ['search', 'amber'], tuning: ['gauge', 'blue'], vision: ['eye', 'pink'], nlp: ['pages', 'coral'], cloud: ['rocket', 'lime'] };
export function aboutPage(main, route) {
  const pics = { [me.company]: 'work', Vislesha: 'work', [me.school]: 'cap' }, used = s => projects.filter(p => p.skills.includes(s)), list = L => L.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const root = el(`<div class="c-page c-about"><header class="c-ph c-who"><div><h1>About me</h1><p class="c-lead">${me.line}</p>${me.bio.map(t => `<p>${esc(t)}</p>`).join('')}<button type="button" class="btn soft a-sum" data-hurry>${icon('clock')}<span>Read the summary</span></button></div>
      <div class="a-reach"><h2>Contact</h2><p class="c-mail">${me.email.replace('@', '<wbr>@')}</p><button type="button" class="btn" data-copy>${icon('copy')}<span>Copy email</span></button><div><a href="${me.linkedin}" target="_blank" rel="noopener">${icon('in')}<span>LinkedIn</span></a><a href="${me.github}" target="_blank" rel="noopener">${icon('git')}<span>GitHub</span></a><a href="${document.documentElement.dataset.resume}" download="Gunratna-Borkar-Resume.pdf">${icon('download')}<span>Resume</span></a></div></div></header>
    <section class="c-sec k-daysec"><h2>One day of my work</h2><div class="k-dayhost"></div></section>
    <section class="c-sec"><h2>Skills</h2><div class="c-skills"><div class="c-skilltabs" role="group" aria-label="Skills">${skills.map(s => `<button type="button" data-s="${s.id}" data-hue="${SKILL[s.id][1]}">${icon(SKILL[s.id][0])}<span>${esc(s.name)}</span></button>`).join('')}</div><div class="c-skill" aria-live="polite"></div></div><p class="c-also">I also write ${list(tools.slice(0, 3))}, and code with ${list(tools.slice(3))}.</p></section>
    <section class="c-sec"><h2>Experience and education</h2><ol class="c-time">${timeline.map(t => `<li><span class="c-tile">${icon(pics[t.where] || 'work')}</span><div><h3>${esc(t.where)}</h3><p class="c-when"><b>${esc(t.what)}</b><span>${esc(t.when)}</span></p><p>${esc(t.say)}</p>${t.projects ? '<a class="btn small soft" href="#/projects"><span>See the six projects</span></a>' : ''}</div></li>`).join('')}</ol></section></div>`);
  main.append(root); const box = $('.c-skill', root);
  const pick = (id, by) => { skill = id; const s = skills.find(x => x.id === id), P = used(id); setRoom(P[0]?.id); $$('[data-s]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.s === id)); box.dataset.hue = SKILL[id][1]; box.innerHTML = `<h3>${esc(s.name)}</h3><p class="c-say">${esc(s.say)}</p><div class="c-two"><div><h4>Tools</h4><ul class="tags">${s.tools.map(t => `<li class="tag">${esc(t)}</li>`).join('')}</ul></div><div><h4>Where I used it</h4><ul class="c-usedin">${P.map(p => `<li><a href="#/projects/${p.id}" data-hue="${p.hue}"><span class="c-tile">${icon(projectIcon[p.id])}</span><b>${esc(p.name)}</b>${icon('next')}</a></li>`).join('')}</ul></div></div>`; if (by) appear(box, 6); };
  pick(skill); root.addEventListener('click', e => { const b = e.target.closest('[data-s]'), c = e.target.closest('[data-copy]'); if (b) pick(b.dataset.s, true); if (c) copyEmail(c); });
  const shown = day($('.k-dayhost', root));
  return { stage: () => null, focus(back) { if (route?.at && !back) $('.k-daysec', root).scrollIntoView({ block: 'start' }); }, destroy() { shown.destroy(); root.remove(); } }; // #/about/day opens at the day
}
