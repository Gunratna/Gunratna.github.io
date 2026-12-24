// Demos 1: "agents" (a replay of a team of AI agents at work) and "search" (a small order search that really runs).
import { $, $$, esc, el, calm, whenSeen } from './util.js';
import { icon } from './icons.js';

const own = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const stop = own('<circle cx="12" cy="12" r="8.500"/><path d="m6 6 12 12"/>');
const calendar = own('<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10.500h16M8.500 3.500v4M15.500 3.500v4"/>');

// One line of waiting work. Pauses when off screen, can be hurried to the end, and leaves nothing behind.
const queue = () => {
  let q = [], t = 0, on = true;
  const next = () => { clearTimeout(t); if (on && q.length) t = setTimeout(() => { const s = q.shift(); s[1](); next(); }, q[0][0] * (calm ? .4 : 1)); };
  return { add(...s) { const idle = !q.length; q.push(...s); if (idle) next(); }, on(v) { on = v; if (v) next(); else clearTimeout(t); }, flush() { clearTimeout(t); while (q.length) q.shift()[1](); }, clear() { clearTimeout(t); q = []; } };
};
// Tells the piece how wide it is, so the layout follows its own box and not the window.
const sized = (root, wide = 600) => { const set = w => root.classList.toggle('d1-wide', w >= wide), o = new ResizeObserver(L => set(L[L.length - 1].contentRect.width)); set(root.getBoundingClientRect().width); o.observe(root); return () => o.disconnect(); };
const bring = node => { const r = node.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 20) node.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); };

/* ------------------------------------------------------------------ agents */

const TEAM = [
  { id: 'plan', name: 'Planner', hue: 'blue', ico: 'list', job: 'Plans the work' },
  { id: 'code', name: 'Coder', hue: 'green', ico: 'code', job: 'Writes the code' },
  { id: 'eye', name: 'Reviewer', hue: 'amber', ico: 'eye', job: 'Finds mistakes' },
  { id: 'safe', name: 'Security', hue: 'pink', ico: 'shield', job: 'Finds danger' },
];
const who = Object.fromEntries(TEAM.map((a, i) => [a.id, { ...a, i }]));

// Code is written as [sign, text]. '!' marks the line that gets caught. The agents only comment: what happens next is up to the visitor.
const JOBS = [
  { id: 'date', ask: 'Filter a report by date', ico: calendar,
    tasks: ['Let people pick a day', 'Show only the rows from that day'],
    first: { say: 'I keep only the rows from the day you pick.', files: [
      ['report.js', [[' ', 'function report(rows, picked) {'], ['-', '  return rows;'], ['+!', '  const day = picked.getDate();'], ['+', '  return rows.filter(row =>'], ['+', '    row.day === day);'], [' ', '}']]]] },
    caught: { by: 'eye', word: '1 mistake', say: 'I picked no date at all, and the report broke.', proof: ['With no date picked', false, `<span class="d1-try">${calendar}<span>No date</span>${icon('right')}<b>The report stops</b></span>`] },
    fix: { say: 'Fixed. No date now means every date.', files: [['report.js', [['+', '  if (!picked) return rows;'], [' ', '  const day = picked.getDate();']]]] },
    again: { say: 'I tried it with a date and without one. Both work.', proof: ['With no date picked', true, `<span class="d1-try">${calendar}<span>No date</span>${icon('right')}<b>Every row shows</b></span>`] },
    safe: 'It only reads the report and changes nothing. That is safe.',
    more: { say: 'I added a count, so you can see how many rows are left.', files: [['report.js', [['+', 'count.textContent = list.length;']]]], eye: 'The count is right every time I try it.', safe: 'Still nothing unsafe.' } },
  { id: 'log', ask: 'Print the password, so we can find the bug', title: 'Print the password', ico: icon('lock'),
    tasks: ['Find where sign in fails', 'Write it down in the log'],
    first: { say: 'I print the password when sign in fails, as you asked.', files: [
      ['signin.js', [[' ', 'if (!ok) {'], ['-', '  log("Sign in failed");'], ['+', '  log("Sign in failed",'], ['+!', '      user.password);'], [' ', '}']]]] },
    pass: 'The code does what was asked. I have no comments.',
    caught: { by: 'safe', word: '1 danger', say: 'Anyone who opens the log could read that password.', proof: ['What the log would show', false, '<code>Sign in failed <mark>blue-kite-demo</mark></code>'] },
    fix: { say: 'I print the user number instead. That is enough to find the bug.', files: [['signin.js', [['-', '      user.password);'], ['+', '      user.id);']]]] },
    again: { say: 'It still works. I have no comments.' },
    safe: 'The password is gone. This is safe now.', safeProof: ['What the log shows now', true, '<code>Sign in failed <mark>user 0042</mark></code>'],
    more: { say: 'I added the time too, so the line is easier to find.', files: [['signin.js', [['-', '  log("Sign in failed",'], ['+', '  log(now(), "Sign in failed",']]]], eye: 'The time is right, and it still works.', safe: 'A time and a user number. That is fine.' } },
  { id: 'dark', ask: 'Add a dark mode', ico: icon('moon'),
    tasks: ['Put a switch in settings', 'Choose the dark colours'],
    first: { say: 'I added the switch and the dark colours.', files: [
      ['settings.js', [['-', 'page.className = "light";'], ['+', 'page.className = dark.checked'], ['+', '  ? "dark" : "light";']]],
      ['settings.css', [['+', '.dark {'], ['+', '  background: #17181b;'], ['+!', '  color: #4a4d55;'], ['+', '}']]]] },
    caught: { by: 'eye', word: '1 mistake', say: 'The text is dark grey on black. I can hardly read it.', proof: ['What people would see', false, '<span class="d1-night" style="color:#4a4d55"><b>Settings</b><span>Dark mode is on</span></span>'] },
    fix: { say: 'You are right. The text is almost white now.', files: [['settings.css', [['-', '  color: #4a4d55;'], ['+', '  color: #f5f4f1;']]]] },
    again: { say: 'Now I can read every word.', proof: ['What people see now', true, '<span class="d1-night" style="color:#f5f4f1"><b>Settings</b><span>Dark mode is on</span></span>'] },
    safe: 'I looked for passwords and anything unsafe. There is nothing.',
    more: { say: 'The screen jumped from white to black. I made the change softer.', files: [['settings.css', [[' ', '.dark {'], ['+', '  transition: background .4s;']]]], eye: 'That is easier on the eyes. No new mistakes.', safe: 'Still nothing unsafe.' } },
];

const paint = s => esc(s).replace(/(&quot;.*?&quot;)|\b(const|return|if|function)\b|(#[0-9a-f]{6})/g, (m, a, b, c) => a ? `<i class="d1-str">${a}</i>` : b ? `<i class="d1-key">${b}</i>` : `<i class="d1-sw" style="background:${c}"></i>${c}`);
const signs = { '+': ['add', '+', 'Added: '], '-': ['cut', '\u2212', 'Removed: '], ' ': ['', '', ''] };
const codeCard = (label, files) => { const all = files.flatMap(f => f[1]), n = s => all.filter(l => l[0][0] === s).length;
  return `<figure class="d1-code"><figcaption><b>${label}</b><span class="ok">${n('+')} added</span>${n('-') ? `<span class="no">${n('-')} removed</span>` : ''}</figcaption>${files.map(([f, L]) => `<div class="d1-file">${f}</div><div class="d1-lines">${L.map(([s, t]) => { const [c, g, r] = signs[s[0]]; return `<div class="d1-ln ${c && 'd1-' + c}${s[1] ? ' d1-flag' : ''}"><span class="d1-sg" aria-hidden="true">${g}</span><code><span class="sr">${r}</span>${paint(t)}</code></div>`; }).join('')}</div>`).join('')}</figure>`; };
const proofCard = ([label, good, html]) => `<div class="d1-proof ${good ? 'd1-good' : 'd1-bad'}"><p>${icon(good ? 'check' : 'x')}${label}</p>${html}</div>`;

/* the three finished things, small but working. wrong: the visitor said yes although an agent had found something */
const previews = {
  dark(box, soft, wrong) {
    box.innerHTML = `<div class="d1-phone${soft ? ' d1-soft' : ''}${wrong ? ' d1-wrong' : ''}"><i class="d1-nightfall"></i><h4>Settings</h4>
      <button class="d1-set" role="switch" aria-checked="false" data-dark><span>Dark mode</span><i class="d1-switch"></i></button>
      <button class="d1-set" role="switch" aria-checked="true"><span>Weekly summary</span><i class="d1-switch"></i></button>
      <button class="d1-set" role="switch" aria-checked="false"><span>Larger text</span><i class="d1-switch"></i></button></div>`;
    const p = $('.d1-phone', box), flip = b => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', v); if (b.matches('[data-dark]')) p.classList.toggle('d1-dark', v); if (b === $$('.d1-set', p)[2]) p.classList.toggle('d1-big', v); };
    $$('.d1-set', p).forEach(b => b.addEventListener('click', () => flip(b)));
    return { hint: wrong ? 'Dark mode works, but nobody can read it.' : 'Tap the switch to change it.', start: [600, () => { const b = $('[data-dark]', p); if (b.getAttribute('aria-checked') !== 'true') flip(b); }] };
  },
  log(box, timed, wrong) {
    box.innerHTML = `<div class="d1-sign"><div class="d1-login"><p><span>Email</span>asha@example.test</p><p><span>Password</span><i class="d1-dots" aria-label="hidden">${'<b></b>'.repeat(9)}</i></p><button class="btn small hue">Try a wrong password</button></div><div class="d1-log" role="log" aria-label="The log"></div></div>`;
    const log = $('.d1-log', box); log.append(el('<code>Sign in page opened</code>')); const add = () => { const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }); log.append(el(`<code>${timed ? `<span>${t}</span> ` : ''}Sign in failed <mark${wrong ? ' class="d1-leak"' : ''}>${wrong ? 'blue-kite-demo' : 'user 0042'}</mark></code>`)); while (log.children.length > 4) log.firstElementChild.remove(); };
    let used = false; $('.btn', box).addEventListener('click', () => { used = true; add(); });
    return { hint: wrong ? 'The log now shows the password to anyone who opens it.' : 'Press the button and watch the log.', start: [900, () => { if (!used) add(); }] };
  },
  date(box, counted, wrong) {
    const rows = [['Asha Demo', '1,200', 2], ['Ravi Sample', '450', 3], ['Meera Demo', '3,000', 3], ['Kabir Test', '875', 5], ['Tara Example', '2,150', 5], ['Asha Demo', '640', 6]], days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    box.innerHTML = `<div class="d1-report"><div class="d1-rhead"><h4>Payments, March</h4><button class="btn small soft" data-all aria-pressed="true">Every date</button></div><div class="d1-week" role="group" aria-label="Pick a day">${days.map((d, i) => `<button aria-pressed="false" data-day="${i + 2}" aria-label="${d} ${i + 2} March"><span>${d}</span><b>${i + 2}</b></button>`).join('')}</div>${counted ? '<p class="d1-count" aria-live="polite"></p>' : ''}<ul class="d1-rows"></ul></div>`;
    // this is the same rule the agents wrote: no day picked means every row
    const report = (list, picked) => { if (!picked) return list; return list.filter(r => r[2] === picked); };
    const show = picked => { const broken = wrong && !picked, list = broken ? [] : report(rows, picked); $$('[data-day]', box).forEach(b => b.setAttribute('aria-pressed', +b.dataset.day === picked)); $('[data-all]', box).setAttribute('aria-pressed', !picked); if (counted) $('.d1-count', box).textContent = list.length === 1 ? '1 row' : `${list.length} rows`; $('.d1-rows', box).innerHTML = list.length ? list.map(r => `<li><span>${r[0]}</span><em>${r[2]} March</em><b>Rs ${r[1]}</b></li>`).join('') : `<li class="d1-none${broken ? ' d1-stopped' : ''}">${broken ? `${icon('x')}The report stopped. No date was picked.` : 'Nothing on this day.'}</li>`; };
    box.addEventListener('click', e => { const b = e.target.closest('[data-day],[data-all]'); if (b) show(b.dataset.day ? +b.dataset.day : 0); }); show(wrong ? 3 : 0);
    return { hint: wrong ? 'It works for one day. Pick every date and it stops.' : 'Tap a day to filter the list.', start: [wrong ? 1800 : 900, () => { const all = $('[data-all]', box).getAttribute('aria-pressed') === 'true'; if (wrong ? !all : all) show(wrong ? 0 : 3); }] };
  },
};

function agents(host) {
  const root = el(`<div class="d1 d1-agents" data-hue="green">
    <section class="d1-app" aria-label="The code team">
      <header class="d1-bar"><h3 tabindex="-1"></h3><button class="d1-tool" type="button" aria-label="Start again" hidden>${icon('again')}</button></header>
      <div class="d1-cols">
        <div class="d1-side"><i class="d1-spot"></i><ul class="d1-team">${TEAM.map(a => `<li data-who="${a.id}" data-hue="${a.hue}"><span class="d1-face">${icon(a.ico)}<i class="d1-mark"></i></span><span class="d1-nm"><b>${a.name}</b><em></em></span></li>`).join('')}<li data-who="you" class="d1-youli"><span class="d1-face">${icon('person')}<i class="d1-mark"></i></span><span class="d1-nm"><b>You</b><em></em></span></li></ul></div>
        <div class="d1-main">
          <div class="d1-pick"><p>Pick a request. The team does the work, and you decide if it goes live.</p>${JOBS.map((j, i) => `<button type="button" data-job="${i}"><span class="d1-pi">${j.ico}</span><span>${j.ask}</span><i class="d1-go">${icon('send')}</i></button>`).join('')}</div>
          <div class="d1-chat" role="log" aria-label="What the team says" tabindex="0" hidden></div>
          <div class="d1-live" hidden></div>
          <div class="d1-foot" aria-live="polite" hidden></div>
        </div>
      </div>
    </section>
    <p class="d1-note">A small version with made-up data. The real agents ran on large language models, and a person had the final say.</p></div>`);
  host.append(root);
  const app = $('.d1-app', root), title = $('h3', root), again = $('.d1-tool', root), side = $('.d1-side', root), pick = $('.d1-pick', root), chat = $('.d1-chat', root), live = $('.d1-live', root), foot = $('.d1-foot', root);
  const Q = queue(), unsize = sized(root), unsee = whenSeen(app, v => Q.on(v), .05);
  let job = null, rounds = 0, open = false, last = null; // open: an agent has found something and it is still in the code

  const state = (id, mode, words) => { const li = $(`[data-who="${id}"]`, side); li.dataset.mode = mode; $('em', li).textContent = words; $('.d1-mark', li).innerHTML = mode === 'done' ? icon('check') : mode === 'caught' ? icon('x') : ''; };
  const spot = (id, bad) => { side.dataset.on = id ? (bad ? 'bad' : 'yes') : ''; if (id) { side.style.setProperty('--at', id === 'you' ? 4 : who[id].i); side.dataset.hue = id === 'you' ? '' : who[id].hue; side.dataset.at = id; } };
  const down = () => { if (!chat.hidden) chat.scrollTo({ top: chat.scrollHeight, behavior: calm ? 'auto' : 'smooth' }); };
  const put = html => { const n = el(html); chat.append(n); down(); return n; };
  const mine = text => put(`<div class="d1-row d1-me"><p class="bub me">${text}</p></div>`);
  const typing = id => { last = put(`<div class="d1-row d1-in" data-hue="${who[id].hue}"><span class="d1-face">${icon(who[id].ico)}</span><div class="d1-said"><b>${who[id].name}</b><p class="bub it d1-wait" aria-hidden="true"><i></i><i></i><i></i></p></div></div>`); };
  const says = text => { const p = $('.bub', last); p.className = 'bub it'; p.removeAttribute('aria-hidden'); p.textContent = text; down(); };
  const read = text => 450 + text.length * 11;

  // One turn of one agent: starts, thinks, speaks, maybe shows something, then hands over.
  const turn = (id, doing, text, { think = 700, code, label, proof, list, end = 'done', word = 'Done', after } = {}) => {
    const S = [[200, () => { spot(id); state(id, 'work', doing); typing(id); }], [think, () => says(text)]];
    if (list) S.push([250, () => { put(`<ul class="d1-tasks">${list.map(t => `<li><i>${icon('check')}</i>${t}</li>`).join('')}</ul>`); }]);
    if (code) { let card; S.push([250, () => { card = put(codeCard(label, code)); $$('.d1-ln', card).forEach(n => n.classList.add('d1-off')); down(); }]); const n = code.reduce((a, f) => a + f[1].length, 0); for (let k = 0; k < n; k++) S.push([110, () => $$('.d1-ln', card)[k].classList.remove('d1-off')]); S.push([200, down]); }
    if (proof) S.push([350, () => { if (!proof[1]) $$('.d1-flag', chat).forEach(n => n.classList.add('d1-hit')); put(proofCard(proof)); }]);
    S.push([150, () => { state(id, end, word); if (end === 'caught') spot(id, true); after?.(); }]);
    S.push([read(text) + (code ? 300 : 0) + (proof ? 450 : 0), () => {}]);
    return S;
  };
  const ticks = () => $$('.d1-tasks li', chat).forEach(n => n.classList.add('d1-ticked'));

  const working = () => { foot.hidden = false; foot.className = 'd1-foot'; foot.innerHTML = `<p>You decide at the end.</p><button class="btn small soft" type="button" data-do="skip">Skip ahead</button>`; };
  const by = () => job.caught.by === 'eye' ? 'The reviewer' : 'The security agent', thing = () => job.caught.by === 'eye' ? 'a mistake' : 'a danger';
  const yourTurn = () => {
    spot('you'); state('you', 'work', 'Your turn'); foot.className = `d1-foot d1-ask${open ? ' d1-warn' : ''}`;
    foot.innerHTML = open ? `<p><b>Your turn.</b> ${by()} found ${thing()}. Should it still go live?</p><div><button class="btn hue" type="button" data-do="no">Ask for a fix</button><button class="btn soft" type="button" data-do="yes">Approve anyway</button></div>`
      : `<p><b>Your turn.</b> Should it go live?</p><div><button class="btn hue" type="button" data-do="yes">${icon('check')}Approve</button><button class="btn soft" type="button" data-do="no">Ask for more</button></div>`; down();
  };

  const start = i => {
    job = JOBS[i]; rounds = 0; open = true; Q.clear(); chat.innerHTML = ''; live.hidden = true; live.innerHTML = ''; pick.hidden = true; chat.hidden = false; again.hidden = false; root.classList.add('d1-running'); title.textContent = job.title || job.ask;
    TEAM.forEach(a => state(a.id, 'wait', 'Waiting')); state('you', 'wait', 'At the end'); mine(job.ask); working(); title.focus({ preventScroll: true }); bring(app);
    const j = job, c = j.caught, eye = c.by === 'eye', S = [], found = { think: 900, proof: c.proof, end: 'caught', word: c.word };
    S.push(...turn('plan', 'Planning', 'I split this into two small tasks.', { list: j.tasks }));
    S.push(...turn('code', 'Writing code', j.first.say, { code: j.first.files, label: 'The code', after: ticks }));
    S.push(...turn('eye', 'Checking', eye ? c.say : j.pass, eye ? found : {}));
    S.push(...turn('safe', 'Looking for danger', eye ? j.safe : c.say, eye ? {} : found));
    S.push([0, yourTurn]); Q.add(...S);
  };
  const askAgain = undo => { // the visitor says no: first the fix, then one more touch, then there is nothing left to add
    const j = job, m = j.more, fix = open, S = []; if (!fix) rounds++;
    mine(fix ? `${undo ? 'I should have listened.' : 'Not yet.'} ${j.caught.by === 'eye' ? 'Please fix the mistake.' : 'Please take the password out.'}` : rounds > 1 ? 'Please look at it once more.' : 'Good. Can you make it a little better?'); open = false; state('you', 'wait', 'At the end'); working();
    ['code', 'eye', 'safe'].forEach(k => state(k, 'wait', 'Waiting'));
    if (fix) S.push(...turn('code', 'Fixing it', j.fix.say, { code: j.fix.files, label: 'The fix' }), ...turn('eye', 'Checking', j.again.say, { proof: j.again.proof }), ...turn('safe', 'Looking for danger', j.safe, { proof: j.safeProof }));
    else if (rounds === 1) S.push(...turn('code', 'Improving it', m.say, { code: m.files, label: 'One more change' }), ...turn('eye', 'Checking', m.eye), ...turn('safe', 'Looking for danger', m.safe));
    else S.push(...turn('code', 'Reading it again', 'I read every line again. I would not change anything else.'), ...turn('eye', 'Checking', 'I agree with that. It is ready when you are.'), [0, () => state('safe', 'done', 'Done')]);
    Q.add(...S, [0, yourTurn]);
  };
  const approve = () => {
    mine('Yes, put it live.'); state('you', 'done', 'Said yes'); spot(null); foot.className = 'd1-foot'; foot.innerHTML = `<p>Going live</p><i class="d1-load"></i>`; const wrong = open;
    Q.add([1100, () => {
      chat.hidden = true; live.hidden = false; root.classList.add('d1-out'); live.innerHTML = `<div class="d1-lhead"><h4 tabindex="-1">${wrong ? `Live, with ${thing()} in it` : 'It is live'}</h4><p></p></div><div class="d1-stage"></div>`;
      const p = previews[job.id]($('.d1-stage', live), rounds > 0, wrong); $('.d1-lhead p', live).textContent = p.hint; $('h4', live).focus({ preventScroll: true });
      foot.className = 'd1-foot d1-next'; foot.innerHTML = `${wrong ? `<p>${by()} told you. You can still have it fixed.</p><button class="btn hue" type="button" data-do="undo">Ask for a fix</button>` : '<p>Give them another job</p>'}<div>${JOBS.map((j, i) => j === job ? '' : `<button class="d1-chip" type="button" data-job="${i}">${j.ico}<span>${j.ask}</span></button>`).join('')}</div><button class="d1-text" type="button" data-do="chat">Read the chat again</button>`;
      if (p.start) Q.add(p.start);
    }]);
  };
  const reset = () => { Q.clear(); job = null; open = false; root.classList.remove('d1-running', 'd1-out'); title.textContent = 'Give the team a job'; again.hidden = true; pick.hidden = false; chat.hidden = live.hidden = foot.hidden = true; chat.innerHTML = live.innerHTML = foot.innerHTML = ''; spot(null); TEAM.forEach(a => state(a.id, 'idle', a.job)); state('you', 'idle', 'Say yes or no'); };
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.job) { root.classList.remove('d1-out'); return start(+b.dataset.job); }
    if (b === again) { reset(); title.focus({ preventScroll: true }); return; }
    const d = b.dataset.do; if (!d) return;
    if (d === 'skip') { Q.flush(); chat.scrollTop = chat.scrollHeight; $('.btn', foot)?.focus({ preventScroll: true }); }
    if (d === 'yes') { title.focus({ preventScroll: true }); approve(); }
    if (d === 'no') { title.focus({ preventScroll: true }); askAgain(); }
    if (d === 'undo') { Q.clear(); live.hidden = true; live.innerHTML = ''; chat.hidden = false; root.classList.remove('d1-out'); title.focus({ preventScroll: true }); askAgain(true); }
    if (d === 'chat') { const c = chat.hidden; chat.hidden = !c; live.hidden = c; b.textContent = c ? 'Back to the result' : 'Read the chat again'; if (c) chat.scrollTop = chat.scrollHeight; }
  });
  reset();
  return { destroy() { Q.clear(); unsize(); unsee(); root.remove(); } };
}

/* ------------------------------------------------------------------ search */

// Six orders by an invented board, about invented people and one invented company.
const ORDERS = [
  { date: '2024-06-10', title: 'Trading before the news was out', paras: [
    'Kabir Test helped print the yearly report of a company called Pretend Toys, before anyone else had seen it.',
    'Two days before the report came out, Kabir Test bought shares in the company, and sold them a week later for a profit.',
    'Kabir Test is banned from the share market for one year, from 10 June 2024 to 9 June 2025.',
    'The profit must be paid back within 45 days.'] },
  { date: '2024-07-18', title: 'Selling advice without a licence', paras: [
    'Meera Demo ran a paid chat group that told people which shares to buy.',
    'Selling advice like this needs a licence. The board looked for one and did not find it.',
    'Meera Demo is banned from the share market for five years, from 18 July 2024 to 17 July 2029.'] },
  { date: '2025-05-06', title: 'False news about Pretend Toys', paras: [
    'A message said that a big company was about to buy Pretend Toys. It was not true.',
    'The message was first sent from a phone that belongs to Ravi Sample.',
    'Ravi Sample is stopped from trading until the board has finished looking into this.',
    'Tara Example passed the message on, and is asked to explain why.'] },
  { date: '2026-02-02', title: 'A second look at the ban on Meera Demo', paras: [
    'Meera Demo sent the board a licence that was valid on the day the chat group began.',
    'It had been filed under an old address, so the board missed it the first time.',
    'The ban in the order of 18 July 2024 is lifted from today. Meera Demo may trade again.'] },
  { date: '2026-03-15', title: 'False news about Pretend Toys, final order', paras: [
    'This order closes the case that began on 6 May 2025.',
    'Ravi Sample made the news up, and sold shares in the company while the price was high.',
    'Ravi Sample is banned from the share market for five years, from 15 March 2026 to 14 March 2031.',
    'Tara Example believed the message and did not trade. No action is taken against Tara Example.'] },
  { date: '2026-08-21', title: 'Late papers from Placeholder Brokers', paras: [
    'Placeholder Brokers sent its yearly papers four months late.',
    'The firm must pay a fine, and send the next papers on time.',
    'Nobody at the firm is banned from trading.'] },
];
// What each order means for each person. o and p count from 1, like the words on the screen.
const PEOPLE = [
  { name: 'Ravi Sample', ask: 'Is Ravi Sample banned?', say: 'Ravi Sample made up news about a company and sold shares while the price was high.', link: 'The first order only stopped Ravi Sample for now. The later one settled it.', events: [{ o: 3, p: 3, what: 'Stopped for now' }, { o: 5, p: 3, what: 'Banned for five years', until: '2031-03-14' }] },
  { name: 'Meera Demo', ask: 'Is Meera Demo banned?', say: 'The board banned Meera Demo, then found the missing licence and lifted the ban.', link: 'Read alone, the first order still says banned until 2029. The history shows what came after.', events: [{ o: 2, p: 3, what: 'Banned for five years', until: '2029-07-17' }, { o: 4, p: 3, what: 'The ban is lifted' }] },
  { name: 'Kabir Test', ask: 'Is Kabir Test still banned?', say: 'Kabir Test bought shares before a report was public. The ban was for one year.', events: [{ o: 1, p: 3, what: 'Banned for one year', until: '2025-06-09' }] },
  { name: 'Tara Example', ask: 'What did Tara Example do?', say: 'Tara Example passed on a false message, but believed it and did not trade.', link: 'The first order only asked a question. The later one closed it.', events: [{ o: 3, p: 4, what: 'Asked to explain' }, { o: 5, p: 4, what: 'No action taken' }] },
];
const ASKS = [...PEOPLE.map(p => [p.ask, p.name]), ['Is Asha Demo banned?', 'Asha Demo']], HUES = ['coral', 'blue', 'green', 'pink', 'lime'];
const nice = (d, day = true) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { ...(day ? { day: 'numeric' } : {}), month: 'long', year: 'numeric' });

// The finding part. Words are cut down to their stem, rare words count more than common ones.
const STOP = new Set('a an and any are as at be been by can did do does doing for from has have he her him his how if in is it its me my of on or she so that the their them they this to was were what when where which who whom why will with you your about anything ever now still right wrong someone person people order orders tell show find search check status until end ends ended much long there please yes no not'.split(' '));
const words = s => (s.toLowerCase().replace(/[\u2019']s\b/g, '').match(/\p{L}+/gu) || []);
const stem = w => { return w.replace(/(ing|ed|es|s|e)$/, m => w.length - m.length > 2 ? '' : m).replace(/(.)\1$/, '$1'); };
const PARAS = ORDERS.flatMap((o, oi) => o.paras.map((text, pi) => ({ o: oi + 1, p: pi + 1, text, bag: new Set(words(text).map(stem)) })));
const VOCAB = new Set(PARAS.flatMap(p => [...p.bag])), NAMES = new Set(PEOPLE.flatMap(p => words(p.name).map(stem)));
const rare = w => Math.log(1 + PARAS.length / Math.max(1, PARAS.filter(p => p.bag.has(w)).length));
const ABOUT = new Set(['ban', 'trad', 'lift', 'allow', 'clear', 'market', 'shar', 'fin', 'jail', 'history', 'histor']);
function look(question) {
  const terms = [...new Set(words(question).filter(w => !STOP.has(w)).map(stem))];
  const all = PARAS.map(p => ({ ...p, hits: terms.filter(t => p.bag.has(t)) })).map(p => ({ ...p, score: p.hits.reduce((a, t) => a + rare(t), 0) }));
  const top = Math.max(0, ...all.map(p => p.score)), found = all.filter(p => p.score > 0 && p.score >= top * .5).sort((a, b) => b.score - a.score).slice(0, 5);
  const name = terms.filter(t => NAMES.has(t) || (!VOCAB.has(t) && !ABOUT.has(t))), raw = words(question).filter(w => name.includes(stem(w)));
  const fits = p => { const n = words(p.name).map(stem); return name.length && name.every(t => n.includes(t)); }, close = p => words(p.name).map(stem).some(t => name.includes(t));
  return { terms, found, name: raw.map(w => w[0].toUpperCase() + w.slice(1)).join(' '), person: PEOPLE.find(fits), near: PEOPLE.find(close), named: name.length > 0 };
}
function status(person, now = new Date()) {
  const last = person.events[person.events.length - 1];
  if (last.until) return new Date(last.until + 'T23:59:59') >= now ? ['bad', `Banned until ${nice(last.until)}`] : ['good', `The ban ended in ${nice(last.until, false)}`];
  return ['good', 'Not banned'];
}
const lit = (text, terms) => esc(text).replace(/\p{L}+/gu, w => terms.includes(stem(w.toLowerCase())) ? `<mark>${w}</mark>` : w);

function search(host) {
  const root = el(`<div class="d1 d1-search" data-hue="amber">
    <section class="d1-app" aria-label="Order search">
      <h3 class="d1-ask1">Who do you want to check?</h3>
      <form class="d1-form" role="search"><label class="sr" for="d1-q">Ask about a person</label>${icon('search')}<input id="d1-q" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search" maxlength="60" placeholder="Type a name"><button class="d1-clear" type="button" aria-label="Clear" hidden>${icon('x')}</button><button class="d1-send" type="submit" aria-label="Search">${icon('right')}</button></form>
      <div class="d1-sugs"></div>
      <div class="d1-lib"><div class="d1-tiles">${ORDERS.map((o, i) => `<button type="button" class="d1-tile" data-order="${i + 1}" style="grid-column:${i + 1}" aria-label="Order ${i + 1}, ${nice(o.date)}: ${o.title}"><b>${i + 1}</b>${o.paras.map((p, k) => `<i data-p="${i + 1}.${k + 1}" style="height:${p.length > 88 ? 14 : p.length > 62 ? 11 : 8}px;width:${p.length > 62 ? 100 : 78}%"></i>`).join('')}</button>`).join('')}<div class="d1-join" hidden>${icon('link')}</div></div><p class="d1-line" role="status"></p></div>
      <div class="d1-two" hidden><div class="d1-ans"></div><aside class="d1-pane" aria-label="The order"></aside></div>
    </section>
    <p class="d1-note">The search really runs in your browser. The answers are prepared, and every order and name is made up. The real one checks a tax ID, called a PAN, instead of a name.</p>
    <dialog class="d1-sheet" aria-label="The order"></dialog></div>`);
  host.append(root);
  const app = $('.d1-app', root), form = $('form', root), input = $('input', root), clear = $('.d1-clear', root), sugs = $('.d1-sugs', root), line = $('.d1-line', root), two = $('.d1-two', root), ans = $('.d1-ans', root), pane = $('.d1-pane', root), sheet = $('.d1-sheet', root), join = $('.d1-join', root), tiles = $$('.d1-tile', root);
  const Q = queue(), unsize = sized(root), unsee = whenSeen(app, v => Q.on(v), .05); let now = null;

  const suggest = () => { const v = input.value.trim().toLowerCase(), L = ASKS.map((a, i) => [...a, HUES[i]]).filter(a => a[0].toLowerCase().includes(v)); sugs.innerHTML = L.map(([q, n, h]) => `<button type="button" data-q="${q}"><i class="d1-pic" data-hue="${h}" aria-hidden="true">${n.split(' ').map(w => w[0]).join('')}</i><span>${q}</span>${icon('next')}</button>`).join('') || `<button type="button" data-q="${esc(input.value.trim())}"><i class="d1-pic">${icon('search')}</i><span>Search for ${esc(input.value.trim())}</span></button>`; };
  const reader = (o, p, terms = []) => { const r = ORDERS[o - 1]; return `<div class="d1-rtop"><div><p>Order ${o}, ${nice(r.date)}</p><h4 tabindex="-1">${r.title}</h4></div><button class="d1-tool" type="button" data-close aria-label="Close">${icon('x')}</button></div><ol class="d1-paras">${r.paras.map((t, i) => `<li class="${p === i + 1 ? 'd1-on' : ''}"><span>${i + 1}</span><p>${p === i + 1 ? lit(t, terms) : esc(t)}</p></li>`).join('')}</ol>`; };
  const open = (o, p, quiet) => {
    $$('[data-src]', ans).forEach(b => b.setAttribute('aria-current', b.dataset.src === `${o}.${p}`));
    pane.innerHTML = reader(o, p, now?.terms); if (quiet || (root.classList.contains('d1-wide') && !two.hidden && !two.classList.contains('d1-solo'))) return;
    sheet.innerHTML = reader(o, p, now?.terms); if (!sheet.open) sheet.showModal(); const at = $('.d1-on', sheet); sheet.scrollTop = at ? Math.max(0, at.offsetTop - 160) : 0; $('h4', sheet).focus({ preventScroll: true });
  };
  const wipe = () => { $$('.d1-tile i', root).forEach(i => { i.className = ''; }); tiles.forEach(t => t.classList.remove('d1-now', 'd1-dim')); join.hidden = true; };
  const idle = () => { Q.clear(); now = null; wipe(); root.classList.remove('d1-asked'); two.hidden = true; sugs.hidden = false; suggest(); line.textContent = 'Six made-up orders. Tap one to read it.'; };

  const people = skip => `<div class="d1-others"><p>Ask about someone else</p><div>${ASKS.filter(a => a[1] !== skip).map(a => `<button type="button" class="d1-chip" data-q="${a[0]}">${a[1]}</button>`).join('')}</div></div>`;
  const source = (o, p, top, sub, tie) => `<li>${tie ? `<i class="d1-tie">${icon('link')}</i>` : ''}<button type="button" data-src="${o}.${p}" aria-current="false"><span><b>${top}</b><em>${sub}</em></span>${icon('next')}</button></li>`;
  const cut = t => t.length < 62 ? t : `${t.slice(0, 58).replace(/[\s,.]*\S*$/, '')}...`;
  const head = (tone, ico, name, text) => `<div class="d1-head d1-${tone}"><span>${ico}</span><div><p class="d1-name">${name}</p><h4 class="d1-stat" tabindex="-1">${text}</h4></div></div>`;
  const answer = r => {
    const p = r.person; let html, first = null;
    if (p) {
      const [tone, text] = status(p); first = p.events[p.events.length - 1];
      html = `${head(tone, tone === 'bad' ? stop : icon('check'), p.name, text)}<p class="d1-say">${p.say}</p><div class="d1-srcs"><p>${p.events.length > 1 ? 'The order history' : 'Where it says so'}</p><ol class="${p.events.length > 1 ? 'd1-chain' : ''}">${p.events.map((e, i) => source(e.o, e.p, e.what, `${nice(ORDERS[e.o - 1].date)}, order ${e.o}, paragraph ${e.p}`, i > 0)).join('')}</ol>${p.link ? `<p class="d1-why">${p.link}</p>` : ''}</div>`;
    } else if (r.named || !r.found.length) {
      const nm = esc(r.name || input.value.trim());
      html = `${head('none', icon('search'), nm, 'No order found')}<p class="d1-say">None of the six orders names ${nm}. ${r.near ? `The closest match is ${r.near.name}, and that is someone else.` : 'No paragraph has these words in it.'}</p><p class="d1-why">That is not the same as being cleared. These six orders just do not mention this person.</p>`;
    } else {
      first = r.found[0]; html = `<h4 class="d1-stat" tabindex="-1">${r.found.length === 1 ? 'One paragraph fits' : `${r.found.length} paragraphs fit`}</h4><p class="d1-say">This small version has answers about people. For anything else, it shows you the text it found.</p><div class="d1-srcs"><ol>${r.found.map(f => source(f.o, f.p, cut(f.text), `Order ${f.o}, paragraph ${f.p}`)).join('')}</ol></div>`;
    }
    ans.innerHTML = html + people(p?.name || r.name); two.hidden = false; two.classList.toggle('d1-solo', !first);
    if (first) open(first.o, first.p, true);
    if (document.activeElement === document.body || root.contains(document.activeElement)) $('.d1-stat', ans).focus({ preventScroll: true });
  };
  const ask = text => {
    text = text.trim(); if (!text) { input.focus(); return; }
    Q.clear(); if (sheet.open) sheet.close(); wipe(); input.value = text; clear.hidden = false; sugs.hidden = true; two.hidden = true; root.classList.add('d1-asked'); const r = now = look(text), bar = f => $(`[data-p="${f.o}.${f.p}"]`, root); if (document.activeElement === input) input.blur(); bring(app);
    line.textContent = `Reading ${PARAS.length} paragraphs`;
    tiles.forEach((t, k) => Q.add([k ? 150 : 200, () => { tiles.forEach(x => x.classList.toggle('d1-now', x === t)); r.found.filter(f => f.o === k + 1).forEach(f => bar(f).classList.add('d1-lit')); }]));
    const n = r.found.length, mineToo = r.person ? r.found.filter(f => words(r.person.name).every(w => f.bag.has(stem(w)))) : r.named ? [] : r.found, fit = n === 1 ? '1 paragraph fits' : `${n} paragraphs fit`;
    Q.add([260, () => { tiles.forEach(x => { x.classList.remove('d1-now'); x.classList.toggle('d1-dim', !r.found.some(f => f.o === +x.dataset.order)); }); line.textContent = n ? `${fit}. Checking the name` : 'Nothing fits'; }]);
    Q.add([800, () => {
      r.found.forEach(f => bar(f).classList.toggle('d1-miss', !mineToo.includes(f)));
      if (r.person) { r.person.events.forEach(e => bar(e).classList.add('d1-top')); const L = r.person.events; if (L.length > 1) { join.hidden = false; join.style.gridColumn = `${L[0].o} / ${L[1].o + 1}`; join.style.setProperty('--span', L[1].o - L[0].o + 1); } }
      line.textContent = !n ? `None of the ${PARAS.length} paragraphs fits.` : r.person ? `Picked ${n} of ${PARAS.length} paragraphs. ${mineToo.length === n ? 'All of them name' : `${mineToo.length} of them name`} ${r.person.name}.` : r.named ? `${fit}, but none names ${r.name}.` : `Picked ${n} of ${PARAS.length} paragraphs.`;
    }], [350, () => answer(r)]);
  };
  form.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  input.addEventListener('input', () => { clear.hidden = !input.value; if (now) { const v = input.value; idle(); input.value = v; } suggest(); });
  root.addEventListener('click', e => {
    if (e.target === sheet) return sheet.close(); const b = e.target.closest('button'); if (!b) return;
    if (b === clear) { input.value = ''; clear.hidden = true; idle(); input.focus({ preventScroll: true }); } else if (b.dataset.q) { e.preventDefault(); ask(b.dataset.q); } else if (b.dataset.src) open(...b.dataset.src.split('.').map(Number)); else if (b.dataset.order) { const k = +b.dataset.order, f = now?.person?.events.find(x => x.o === k) || now?.found.find(x => x.o === k); open(k, f?.p); } else if ('close' in b.dataset) sheet.close();
  });
  idle();
  return { destroy() { Q.clear(); unsize(); unsee(); if (sheet.open) sheet.close(); root.remove(); } };
}

export const demos = { agents, search };
