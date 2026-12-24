// Gunratna's own project: the assistant that answers on this site. It is not work at CAMS, so it stands apart from the six,
// and it is shown only while the assistant itself is here (<html data-ai>). Every number is from its own test questions.
import { projects, byId } from '../core/js/content.js';
import { projectIcon, stepIcon } from '../core/js/icons.js';
import { el, calm } from '../core/js/util.js';

export const OWN = {
  id: 'assistant', no: 7, own: true, name: 'The AI that thinks before it spends', type: 'AI routing', job: 'Answers questions with only as much AI as each one needs', short: 'Portfolio assistant', hue: 'green',
  line: 'Free AI models stop after a fixed amount each day. So this assistant asks itself six questions first, and most of the time it never needs a big model.',
  before: 'Every question goes to one big model, and the free amount is gone by the morning.', nowName: 'With six checks', now: 'About six in ten questions are settled before any big model is asked.',
  tags: ['Agentic routing', 'RAG', 'Guardrails', 'Evals'], skills: ['agents', 'rag'],
  status: 'Live since December 2026. The results come from 1,707 test questions, with pretend models in place of the real ones.',
  big: ['63%', 'of questions need no big model', 'Counted on 1,194 test questions. A small model of its own reads each one in the browser and finds an answer that is already written.'],
  more: [['176 of 190', 'new practical questions about AI are let in. The first version managed 79'], ['1,196 of 1,229', 'planted mistakes were caught before anyone would see them'], ['41 of 138', 'questions that only sound related still get in. That is its weakest spot']],
  proof: 'One dot for each of 100 questions. The bright ones needed no big model.',
  flow: { traveller: 'How did you train the form reader?', steps: [
    { id: 'gate', name: 'Gate', kind: 'ai', say: 'Is it about my work or AI? Anything else stops here.', item: 'Yes, the form reader', term: 'Guardrails', def: 'Checks that stop an AI from doing something it should not.' },
    { id: 'memory', name: 'Memory', kind: 'data', say: 'Has somebody asked the same thing before?', item: 'No, it is new', term: 'Semantic cache', def: 'A memory of past answers that looks at what a question means, not only at its words.' },
    { id: 'written', name: 'Written answers', kind: 'ai', say: 'Is the answer already written down? Most questions end here.', item: 'Yes, and it fits', term: 'Hybrid search', def: 'Two searches at once, one by words and one by meaning.' },
    { id: 'budget', name: 'Budget', kind: 'rule', say: 'If not: is it worth a share of what is left today?', item: 'Not needed', term: 'Budget pacing', def: 'The price of asking a model rises when the day is running out.' },
    { id: 'router', name: 'Router', kind: 'rule', say: 'Picks the free model that does best on this kind of question.', item: 'Not needed', term: 'Model routing', def: 'Choosing one of several AI models for each question, by quality, price and health.' },
    { id: 'facts', name: 'Fact check', kind: 'rule', say: 'Compares every number and name with the facts, and drops what does not match.', item: 'Not needed', term: 'Grounding check', def: 'Every sentence has to rest on a fact that is really there.' },
  ] },
  deep: ['A quantized classifier in the browser (2 million parameters, 4 bits) reads each question in about a millisecond. A second small network weighs 26 signals for the gate, and a light language model sorts what is still unclear.', 'Answers about AI use RAG on 1,227 openly licensed passages, with word and meaning search joined by reciprocal rank fusion: 55 of 60 test questions have a right passage in the top three.', 'The rest is meant for one of five free models, chosen by Thompson sampling under a daily budget. A grounding check in plain code reads every answer. An MCP server can open the same knowledge to other assistants.'],
  choices: [['The cheapest check first', 'Each question stops at the first check that can settle it. A bigger model has to be worth it.'], ['A strict memory', 'It would rather miss a repeated question than give somebody the answer to a different one.'], ['Plain code checks the AI', 'A second AI could make the same mistake. Comparing a number with the facts can’t.']],
};
const HERE = document.documentElement.hasAttribute('data-ai');
export const ALL = HERE ? [...projects, OWN] : projects;
if (HERE) { byId.assistant = OWN; projectIcon.assistant = 'chat'; Object.assign(stepIcon, { gate: 'shield', memory: 'clock', written: 'search', budget: 'gauge', router: 'link', facts: 'check' }); }

// Its picture: a question goes through the doors of the six checks and comes out as an answer. Drawn at 400 by 300 and scaled to the place it is in.
export function scene(host) {
  const box = el('<div class="o-scene" role="img" aria-label="A question goes through a door for each check and comes out as an answer"><div class="o-in tp" aria-hidden="true"></div></div>'), inside = box.firstChild; host.append(box);
  let P = null, X = [], n = 0, x = null, cv, g, t = 99, raf = 0, last = 0, on = false, gone = false, wait = 0, K = 0;
  const small = () => K < .45, draw = () => { if (!x || !K) return; const D = Math.min(3, (devicePixelRatio || 1) * K), w = Math.round(400 * D), h = Math.round(300 * D); if (cv.width !== w) { cv.width = w; cv.height = h; } g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, 400, 300); P.draw(g, 400, 300, t, x, { bare: small() }); P.dom(inside, t, x, 400, 300); };
  const put = i => { n = i; x = X[i]; inside.innerHTML = P.html(x); cv = inside.querySelector('canvas'); g = cv.getContext('2d'); };
  const step = now => { raf = 0; if (!on || gone) return; t += Math.min(.05, last ? (now - last) / 1000 : 0); last = now; draw(); if (t < P.time(x).end) raf = requestAnimationFrame(step); else wait = setTimeout(() => { if (!on || gone) return; put((n + 1) % X.length); t = 0; go(); }, 3600); };
  const go = () => { if (on && x && !raf && !calm) { last = 0; raf = requestAnimationFrame(step); } };
  const fit = w => { if (!w) return; K = w / 400; box.classList.toggle('small', small()); inside.style.transform = `scale(${K.toFixed(4)})`; draw(); }, ro = new ResizeObserver(L => fit(L[L.length - 1].contentRect.width)); ro.observe(box); fit(box.clientWidth);
  Promise.all([import('./doors.js'), import('./trips.js'), document.fonts?.ready]).then(([d, { TRIPS }]) => { if (gone) return; P = d.doors; X = [TRIPS[1], TRIPS[0]]; put(0); fit(box.clientWidth); if (on) { t = 0; go(); } }); // the one that opens most doors first
  return { play() { if (on) return; on = true; if (x && !calm) { if (t >= P.time(x).end) t = 0; go(); } }, pause() { on = false; cancelAnimationFrame(raf); raf = 0; clearTimeout(wait); if (small()) { t = 99; draw(); } }, destroy() { gone = true; on = false; cancelAnimationFrame(raf); clearTimeout(wait); ro.disconnect(); box.remove(); } };
}

// Its demo is the assistant itself, with the board of its parts below. The bright line on the board is the way the last question really took.
export async function demo() {
  const { warmAssist, assistFile } = await import('./assist.js'), [{ page, engine }, { mountMap }] = await Promise.all([warmAssist(), import(assistFile('page/js/map.js')), assistFile.css('ai/page/css/map.css')]);
  return host => {
    const root = el('<div class="o-demo"><section class="o-chat"></section><section class="o-map"></section></div>'); host.append(root);
    const board = mountMap(root.lastChild, { live: () => !!engine.shared?.() }), chat = page.mountAssistant(root.firstChild, { engine, site: '', onAnswer: (a, steps) => board.follow(steps, a) });
    return { destroy() { chat.destroy(); root.remove(); } };
  };
}
