// Beside the question box on Home: three real questions with the real answers from the Ask panel, one after the other. A press asks the one on show.
import { answerTo, attention } from '../core/js/answers.js';
import { $, el, esc, calm, icon } from './bits.js';
import { ON, assistCss } from './assist.js';

const ASKED = ['How did you get from 15% to 92%?', 'Have you built AI agents?', 'How do you stop AI from making things up?'], HOLD = 6800;
const lit = (q, r) => { const words = attention(q, r)?.words || []; let h = esc(q); words.forEach(w => { const at = h.toLowerCase().indexOf(esc(w.say).toLowerCase()); if (at >= 0 && w.say) h = `${h.slice(0, at)}<mark>${h.slice(at, at + w.say.length)}</mark>${h.slice(at + w.say.length)}`; }); return h; };

export function show(host, onAsk) {
  if (ON) { // the picture is fetched on its own, so Home opens without waiting for it
    const which = document.documentElement.dataset.pic, name = { doors: 'doors', deep: 'deep' }[which]; if (!name) return watch(host, onAsk);
    let live = null, gone = false; Promise.all([import('./trip.js'), import(`./${name}.js`)]).then(([m, p]) => { if (!gone) live = m.trip(host, onAsk, p[name]); });
    return { destroy() { gone = true; live?.destroy(); } };
  }
  const box = el(`<div class="as-box"><button type="button" class="as-card"><span class="sr"></span><span class="as-in" aria-hidden="true"></span></button><div class="as-dots" aria-hidden="true">${ASKED.map(() => '<i></i>').join('')}</div></div>`), inside = $('.as-in', box), card = $('.as-card', box); host.append(box);
  let n = 0, timer = 0, on = false;
  const put = () => {
    const q = ASKED[n], r = answerTo(q), c = r.cites[0]; box.dataset.hue = c?.hue || r.hue; $('.sr', box).textContent = `Ask: ${q}`;
    inside.innerHTML = `<span class="as-q">${lit(q, r)}</span><span class="as-a">${r.big ? `<b>${esc(r.big[0])}</b>` : ''}<span>${esc(r.text)}</span>${c ? `<small>${icon(c.icon)}${esc(c.label.split(':')[0].replace('? How it works', '?'))}</small>` : ''}</span>`;
    [...$('.as-dots', box).children].forEach((d, i) => d.classList.toggle('on', i === n));
  };
  const turn = () => { clearTimeout(timer); if (on && !calm && !document.hidden) timer = setTimeout(() => { if (!box.matches(':hover,:focus-within')) { n = (n + 1) % ASKED.length; put(); } turn(); }, HOLD); };
  card.addEventListener('click', () => onAsk(ASKED[n]));
  const io = new IntersectionObserver(L => { on = L[L.length - 1].isIntersecting; turn(); }, { threshold: .4 }); io.observe(box); document.addEventListener('visibilitychange', turn); put();
  return { destroy() { clearTimeout(timer); io.disconnect(); document.removeEventListener('visibilitychange', turn); box.remove(); } };
}

// With the assistant here, the card shows its small model reading each question, drawn from what it really saw, and then the start of the answer.
function watch(host, onAsk) {
  const box = el('<div class="as-box as-watch je"><button type="button" class="as-card"><span class="sr"></span><span class="as-in" aria-hidden="true"><span class="as-read"></span><span class="as-a"></span></span></button><div class="as-dots" aria-hidden="true"><i></i><i></i><i></i></div></div>'), a = $('.as-a', box); host.append(box);
  let R = null, Q = [], n = -1, timer = 0, on = false, gone = false;
  const first = t => t.split(/(?<=[.!?]) /).reduce((s, x) => s.length < 60 ? `${s} ${x}`.trim() : s, '');
  const put = async () => {
    clearTimeout(timer); n = (n + 1) % Q.length; const x = Q[n], mine = n; box.dataset.hue = x.hue; $('.sr', box).textContent = `Ask: ${x.q}`; [...$('.as-dots', box).children].forEach((d, i) => d.classList.toggle('on', i === n));
    a.classList.remove('on'); R.hue(x.hue); R.put(x.q); a.innerHTML = `<b>${esc(x.title)}</b><span>${esc(first(x.text))}</span><small>${icon(x.from[0] === 'G' ? 'bulb' : 'file')}${x.from}</small>`; await R.look(x.look); if (mine !== n || gone) return; a.classList.add('on'); wait();
  };
  const wait = () => { clearTimeout(timer); if (on && !calm && !document.hidden) timer = setTimeout(() => box.matches(':hover,:focus-within') ? wait() : put(), 5200); };
  $('.as-card', box).addEventListener('click', () => Q[n] && onAsk(Q[n].q));
  const io = new IntersectionObserver(async L => { on = L[L.length - 1].isIntersecting; if (on && !R && !gone) { const [m, l] = await Promise.all([import(new URL('../ai/page/js/reading.js', import.meta.url).href), import('./looks.js'), assistCss()]); if (gone || R) return; Q = l.LOOKS; R = m.reading($('.as-read', box)); await new Promise(r => setTimeout(r, 80)); put(); } else if (on && R) wait(); else clearTimeout(timer); }, { threshold: .3 }); io.observe(box);
  const wake = () => R && wait(); document.addEventListener('visibilitychange', wake);
  return { destroy() { gone = true; clearTimeout(timer); io.disconnect(); document.removeEventListener('visibilitychange', wake); R?.destroy(); box.remove(); } };
}
