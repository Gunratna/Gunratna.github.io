// Learn: six ideas behind AI, each one something to play with. The words are here, the playing is in learn/<idea>.js.
import { ON } from './assist.js';
import { byId } from '../core/js/content.js';
import { projectIcon } from '../core/js/icons.js';
import { $, $$, el, esc, calm, icon, setRoom } from './bits.js';

// real: what is real on the stage and what is not. used: the project that needs this idea.
export const IDEAS = [
  { id: 'tokens', name: 'Tokens', hue: 'coral', ask: 'How does AI read text?', line: 'It cuts the text into pieces called tokens, and every piece has a number.', real: 'This is the real GPT-2 tokenizer, running in your browser.',
    used: ['forms', 'The handwriting reader writes its answer one token at a time.'], deep: ['Byte pair encoding: the pairs of letters seen most often are merged, again and again. Common words stay whole and rare ones break up.', 'Price, speed and memory limits are all counted in tokens.', 'GPT-2 knows 50,257 pieces. Newer models work the same way with a longer list.'], load: () => import('./learn/tokens.js') },
  { id: 'embeddings', name: 'Embeddings', hue: 'pink', ask: 'How does AI know what a word means?', line: 'Each word becomes a list of numbers. Words that mean similar things get similar numbers.', real: 'These are real word vectors. Every percentage is worked out in your browser, from a list of about 2,000 words.',
    used: ['search', 'The trading ban search finds pages by meaning this way, not only by matching words.'], deep: ['Every word here is 100 numbers. How close two words are is the cosine of the angle between them.', 'The picture squeezes 100 numbers into 3, so it is a shadow of the real thing. The percentages use all 100.', 'FAISS does this same search quickly over thousands of pages.'], load: () => import('./learn/embeddings.js') },
  { id: 'attention', name: 'Attention', hue: 'green', ask: 'How does AI follow a sentence?', line: 'Every word looks at the others. Tap one to hide it, and see where the model looks.', real: 'This is a real Transformer, running in your browser. It learned from made-up sentences.',
    used: ['forms', 'Florence-2 and TrOCR, the models I trained to read forms, are Transformers.'], deep: ['2 layers, 4 heads, 64 numbers for each word, 73,569 numbers in all.', 'A head scores how well one word\u2019s query fits every other word\u2019s key. Softmax turns the scores into the weights drawn here.', 'The answer comes from the hidden word\u2019s own numbers after both layers.'], load: () => import('./reader.js') },
  { id: 'rag', name: 'RAG', hue: 'amber', ask: 'How does AI answer from your documents?', line: 'It finds the right pages first, then answers only from them, and shows which page.', real: 'The search is real and runs in your browser. Every answer is copied word for word from a page. The guesses were written in advance.',
    used: ['search', 'The trading ban search answers from SEBI orders and names the page.'], deep: ['This search joins word matching (BM25), a short list of synonyms and closeness between word vectors.', 'In a full system only the winning pages go into the prompt, so the model has less room to make things up.', 'Good chunks and good search matter more than a bigger model.'], load: () => import('./learn/rag.js') },
  { id: 'fine-tuning', name: 'Fine-tuning', hue: 'blue', ask: 'How do you teach AI a new job?', line: 'Show it examples. This model knew only printed letters, and is learning to read handwriting.', real: 'Real readings, stored. A small model was trained for this page on 88 handwriting fonts and tested on 6 it had never seen.',
    used: ['forms', 'My form reader went from 15% to 92% of details found this way.'], deep: ['Starting from what a model already knows saves examples. After 4,000 of them this one read 51 letters of 100. The same network with no head start read 39.', 'LoRA and QLoRA train a small add-on and leave the big model as it is, so it fits on one GPU.', 'The score that counts is on examples it has never seen. Here that is 9,072 letters.'], load: () => import('./learn/fine-tuning.js') },
  { id: 'agents', name: 'AI agents', hue: 'lime', ask: 'How does AI get a whole job done?', line: 'It works in a loop: think, use a tool, look, go again. Pull out a tool and see what changes.', real: 'This one is acted out. No model runs here.',
    used: ['agents', 'My coding agents planned, wrote and checked code this way, and a person approved it.'], deep: ['The model picks a tool and fills in its inputs as structured data. Code runs the tool and hands back the result.', 'Limits matter: a set list of tools, a step limit, and a person for anything that cannot be undone.', 'I used LangGraph and PydanticAI for this.'], load: () => import('./learn/agents.js') },
];
const at = id => Math.max(0, IDEAS.findIndex(x => x.id === id)), ROOM = { coral: 'email', pink: 'ids', green: 'agents', amber: 'search', blue: 'forms', lime: 'bills' };
let voice = 'plain';

// what the assistant can be asked at the end of each idea, once it is here
const MORE = { tokens: ['What is a context window?', 'What do LLMs cost to run?'], embeddings: ['What is a vector database?', 'What is semantic search?'], attention: ['What is a Transformer?', 'What is an LLM?'], rag: ['How does hybrid search work?', 'What is the difference between RAG and fine-tuning?'], 'fine-tuning': ['What is LoRA?', 'What is overfitting?'], agents: ['What is tool calling?', 'What are guardrails?'] };

export function learnPage(main, route, { ask } = {}) {
  let live = null, turn = 0;
  const root = el(`<div class="c-page l-page"><header class="c-ph"><h1>Learn how AI works</h1></header>
    <nav class="c-chips l-ideas" aria-label="Ideas">${IDEAS.map(x => `<a href="#/learn/${x.id}" data-idea="${x.id}" data-hue="${x.hue}">${esc(x.name)}</a>`).join('')}</nav><article class="l-idea"></article></div>`);
  main.append(root); const box = $('.l-idea', root), row = $('.l-ideas', root);
  const speak = () => { $$('[data-voice]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.voice === voice)); $$('[data-for]', box).forEach(n => { n.hidden = n.dataset.for !== voice; }); };
  const centre = () => { const a = $('[aria-current]', row); if (a && row.isConnected) row.scrollLeft += a.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - a.offsetWidth) / 2; }; // the open idea stays in view
  const draw = r => {
    const x = IDEAS[at(r.id)], next = IDEAS[(at(r.id) + 1) % IDEAS.length], p = byId[x.used[0]], mine = ++turn; live?.destroy?.(); live = null; setRoom(ROOM[x.hue]); box.dataset.hue = x.hue;
    $$('a', row).forEach(a => { const on = a.dataset.idea === x.id; on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }); requestAnimationFrame(centre); setTimeout(centre, 420);
    box.innerHTML = `<header class="l-head"><h2 tabindex="-1">${esc(x.ask)}</h2><p>${esc(x.line)}</p></header><div class="l-play" data-hue="${x.hue}"></div><p class="l-real">${icon(x.id === 'agents' ? 'info' : 'check')}<span>${esc(x.real)}</span></p>
      <section class="l-more"><div class="c-voice" role="group" aria-label="More about it">${[['plain', 'Where I use it'], ['deep', 'For engineers']].map(([k, n]) => `<button type="button" data-voice="${k}">${n}</button>`).join('')}</div>
        <a class="l-used" data-for="plain" data-hue="${p.hue}" href="#/projects/${p.id}"><span class="c-tile">${icon(projectIcon[p.id])}</span><span><small>Project ${p.no}: ${esc(p.name)}</small>${esc(x.used[1])}</span>${icon('next')}</a>
        <ul class="c-deep" data-for="deep">${x.deep.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>
      ${ON ? `<div class="l-ask" data-ask-idea="${x.id}"><h3>Ask the assistant</h3><div>${MORE[x.id].map(q => `<button type="button" data-say="${esc(q)}">${icon('chat')}<span>${esc(q)}</span></button>`).join('')}</div></div>` : ''}
      <a class="c-go next l-next" href="#/learn/${next.id}" data-hue="${next.hue}"><span><small>Next: ${esc(next.name)}</small><b>${esc(next.ask)}</b></span>${icon('right')}</a>`;
    speak(); const host = $('.l-play', box);
    x.load().then(m => new Promise(done => requestAnimationFrame(() => done(m)))).then(m => { if (mine !== turn) return; live = m[x.id === 'attention' ? 'reader' : 'play'](host); }).catch(() => { if (mine === turn) host.innerHTML = '<p class="c-sorry">This part did not load. Check your connection, then open it again.</p>'; });
    if (!calm) box.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  box.addEventListener('click', e => { const v = e.target.closest('[data-voice]'); if (v) { voice = v.dataset.voice; speak(); } const q = e.target.closest('[data-say]'); if (q) ask?.(q.dataset.say); });
  draw(route);
  return { update: draw, stage: () => null, settle() { scrollTo(0, 0); }, destroy() { turn++; live?.destroy?.(); root.remove(); } };
}
