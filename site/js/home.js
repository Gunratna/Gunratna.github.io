// Home: Gunratna first, with a stack of projects beside the name, then ask, the skills, learn, and contact.
import { me, projects, byId, skills } from '../core/js/content.js';
import { copyEmail } from '../core/js/extras.js';
import { $, $$, el, esc, calm, icon, scene, seenScene, setRoom } from './bits.js';
import { elasticName } from './name.js';
import { IDEAS } from './learn.js';
import { art } from './art.js';
import { show } from './show.js';
import { ON } from './assist.js';

const IDS = projects.map(p => p.id), N = IDS.length, HOLD = { agents: 10600 }, KNOW = { agents: 'agents', tuning: 'forms', rag: 'search', vision: 'ids' }; // each skill, and the product that shows it at work
let front = 0, moved = false; // which product lies on top, and whether the visitor has taken over

const card = (id, i) => { const p = byId[id]; return `<article class="a-card" data-hue="${p.hue}" data-i="${i}"><a class="c-card" href="#/projects/${id}" draggable="false" aria-label="Project ${p.no} of ${N}, ${esc(p.name)}"><div class="a-cap"><span><small>Project ${p.no} of ${N}</small><b>${esc(p.name)}</b></span>${icon('next')}</div><div class="c-scene"></div></a></article>`; };
const DID = { agents: 'Handled 300+ written requests for code.', tuning: 'Took form reading from 15% to 92% of details found.', rag: 'Finds the pages that matter. Tested on 6,000+ orders.', vision: 'Reads forms, bills and photos, and hides ID numbers.' }; // each from the resume
const know = id => { const p = byId[KNOW[id]]; return `<li data-hue="${p.hue}"><a href="#/projects/with/${id}"><span class="a-live" aria-hidden="true" data-live="${p.id}"></span><b>${esc(skills.find(x => x.id === id).name.replace(' and search', ''))}${icon('next')}</b><span class="a-did">${DID[id]}</span><span class="a-in">${projects.filter(q => q.skills.includes(id)).map(q => esc(q.short)).join(', ')}</span></a></li>`; };

export function home(main, route, { first, ask }) {
  const root = el(`<div class="a-home${first && !calm ? ' a-first' : ''}">
    <section class="a-hero">
      <div class="a-who"><p class="a-hi">Hi, I'm</p><h1 class="a-name"></h1><p class="a-role">${me.role} at ${me.company}<small>${me.degree}, ${me.school}</small></p>
        <p class="a-line">${me.line}</p></div>
      <div class="a-bench" role="group" aria-label="My projects"><p class="a-what"><b>Six AI projects I built.</b> Open one and try it.</p><div class="a-deck">${IDS.map(card).join('')}</div><div class="a-dots" aria-hidden="true">${IDS.map(id => `<i data-hue="${byId[id].hue}"></i>`).join('')}</div></div>
      <div class="a-do"><div class="a-acts"><a class="btn" href="#/projects"><span>See my projects</span>${icon('right')}</a><a class="btn soft" href="${document.documentElement.dataset.resume}" download="Gunratna-Borkar-Resume.pdf">${icon('download')}<span>Resume</span></a></div></div>
    </section>
    <section class="a-post" data-hue="green"><div class="a-box" data-assistant><div class="a-say">${ON ? '<h2>Ask about my work, or about AI</h2><p>It uses only as much AI as your question needs.</p>' : '<h2>Ask about my work</h2><p>Type a question. The answer comes from my resume.</p>'}<form class="x-field"><label class="sr" for="a-q">Your question</label><input id="a-q" type="text" placeholder="Type a question" autocomplete="off" enterkeyhint="send" maxlength="160"><button type="submit" class="x-send" aria-label="Ask">${icon('send')}</button></form></div><div class="a-show"></div></div></section>
    <section class="a-know"><header><div><h2>My skills</h2><p>${me.about}</p><a class="a-more" href="#/about/day">See one day of it${icon('right')}</a></div></header><ul>${Object.keys(KNOW).map(know).join('')}</ul></section>
    <section class="a-learn"><header><h2>Learn how AI works</h2><p>Six ideas to play with. Real models run right here in your browser.</p></header><ul>${IDEAS.map(x => `<li data-hue="${x.hue}"><a href="#/learn/${x.id}"><small>${esc(x.name)}</small><b>${esc(x.ask)}</b><i>${icon('right')}${art(x.id)}</i></a></li>`).join('')}</ul></section>
    <section class="a-end"><div><h2>Contact</h2><p class="c-mail">${me.email.replace('@', '<wbr>@')}</p></div><div class="c-acts"><button type="button" class="btn" data-copy>${icon('copy')}<span>Copy email</span></button><a class="btn soft" href="${me.linkedin}" target="_blank" rel="noopener">${icon('in')}<span>LinkedIn</span></a><a class="btn soft" href="${me.github}" target="_blank" rel="noopener">${icon('git')}<span>GitHub</span></a></div></section></div>`);
  main.append(root);
  const bench = $('.a-bench', root), cards = $$('.a-card', root), dots = $$('.a-dots i', root), plays = [], name = elasticName($('.a-name', root), me.name); let auto = 0, seen = false, turns = 0; // the stack goes round once by itself, then waits for the visitor

  // ---- the stack: one product on top, two behind it, out of focus
  const mount = i => plays[i] ??= scene($('.c-scene', cards[i]), IDS[i]);
  const peek = i => { if (plays[i]) return; const s = mount(i); if (calm) return; s.play(); setTimeout(() => { if (i !== front) plays[i]?.pause(); }, 3300); }; // the ones behind move for a moment, then wait their turn
  const place = () => {
    cards.forEach((c, i) => { const d = (i - front + N) % N; c.dataset.at = d === 0 ? 'top' : d === 1 ? 'right' : d === N - 1 ? 'left' : 'off'; $('a', c).inert = d !== 0; d === 0 ? mount(i) : (d === 1 || d === N - 1) && peek(i); });
    const p = byId[IDS[front]]; dots.forEach((d, i) => d.classList.toggle('on', i === front)); root.dataset.hue = p.hue; setRoom(p.id); run();
  };
  const run = () => { plays.forEach((s, i) => { if (s && i === front) seen && !document.hidden ? s.play() : s.pause(); }); clearTimeout(auto); if (seen && !moved && turns < N && !calm && !document.hidden) auto = setTimeout(() => { if ($('.x-on') || x0 !== null || $('.a-hero', root).contains(document.activeElement)) return run(); turns++; go(front + 1); }, HOLD[IDS[front]] || 9000); };
  const go = i => { const f = (i + N) % N; if (f !== front) { const held = cards[front].contains(document.activeElement); plays[front]?.pause(); front = f; place(); if (held) $('a', cards[f]).focus({ preventScroll: true }); } };
  // tap a card behind to bring it up, tap the top one to open it, flick to send it to the back
  let x0 = null, y0 = 0, flicked = false;
  bench.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; }); bench.addEventListener('pointercancel', () => { x0 = null; });
  const drop = e => { if (x0 === null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null; if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.3) { moved = flicked = true; setTimeout(() => { flicked = false; }, 60); go(front + (dx < 0 ? 1 : -1)); } }; addEventListener('pointerup', drop);
  bench.addEventListener('dragstart', e => e.preventDefault());
  bench.addEventListener('click', e => { if (flicked) { e.preventDefault(); e.stopPropagation(); return; } const c = e.target.closest('.a-card'); if (!c || +c.dataset.i === front) return; e.preventDefault(); e.stopPropagation(); moved = true; go(+c.dataset.i); }, true);
  const keys = e => { if (!seen || $('.x-on') || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); moved = true; go(front + d); } }; addEventListener('keydown', keys);
  const io = new IntersectionObserver(L => { seen = L[L.length - 1].isIntersecting; run(); }, { threshold: .3 }); io.observe(bench);
  const wake = () => run(); document.addEventListener('visibilitychange', wake);
  // on a laptop the stack leans a little toward the pointer
  if (!calm && matchMedia('(hover:hover)').matches) { const lean = (x, y) => { bench.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`); bench.style.setProperty('--ry', `${(x * 8).toFixed(2)}deg`); }; bench.addEventListener('pointermove', e => { const r = bench.getBoundingClientRect(); lean((e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5); }); bench.addEventListener('pointerleave', () => lean(0, 0)); }

  // the skills: each one is a product at work, drawn when it comes near and playing only while it is on screen
  const lives = [], near = new IntersectionObserver(L => L.forEach(x => { if (!x.isIntersecting) return; near.unobserve(x.target); lives.push(seenScene(x.target, x.target.dataset.live)); }), { rootMargin: '300px 600px' }); $$('.a-live', root).forEach(n => near.observe(n));
  const tiles = new IntersectionObserver(L => L.forEach(x => { if (x.isIntersecting) { x.target.classList.add('on'); tiles.unobserve(x.target); } }), { threshold: .6 }); $$('.a-learn li', root).forEach(n => tiles.observe(n));
  root.addEventListener('submit', e => { e.preventDefault(); const q = $('#a-q', root); if (q.value.trim()) { ask(q.value); q.value = ''; } else q.focus(); });
  root.addEventListener('click', e => { const c = e.target.closest('[data-copy]'); if (c) copyEmail(c); });
  const shown = show($('.a-show', root), ask);
  place(); if (first) setTimeout(name.wave, 350);
  return { stage: () => { const c = $('.c-card', cards[front]), r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? { id: IDS[front], el: c } : null; }, update() {}, settle() {}, focus() {},
    destroy() { clearTimeout(auto); io.disconnect(); removeEventListener('pointerup', drop); removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', wake); near.disconnect(); tiles.disconnect(); shown.destroy(); lives.forEach(s => s.destroy()); plays.forEach(s => s?.destroy()); name.destroy(); root.remove(); } };
}
home.ready = () => null;
