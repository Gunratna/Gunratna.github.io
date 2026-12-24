// The rules behind the agent. Nothing here is a model: it is a small table of cases, worked out from the tools that are plugged in and the steps allowed.
// plan(tools, limit) gives the laps, and how it ends. Where the agent has to ask first, there is one ending for each answer.
export const TRAINS = [{ name: 'Kestrel', at: '6:15 am', fare: 520 }, { name: 'Heron', at: '7:10 am', fare: 385 }, { name: 'Swift', at: '9:40 am', fare: 460 }];
export const TOOLS = [['search', 'Search'], ['sum', 'Calculator'], ['day', 'Calendar'], ['mail', 'Email']], LIMITS = [2, 4, 8], PEOPLE = 4;
export const BEST = TRAINS.reduce((a, b) => b.fare < a.fare ? b : a), RIGHT = BEST.fare * PEOPLE, SLIP = RIGHT - 100; // the slip is a carry that got lost
export const rs = n => 'Rs\u00a0' + n.toLocaleString('en-IN');
export const JOB = 'Find the cheapest train to Pune on Friday for four, put it in my calendar and tell Asha.';
const TODO = ['Find a train', 'Add up the fare', 'Put it in the calendar', 'Tell Asha'].map(t => ['todo', t]);
export const letter = total => `Friday, ${BEST.at} train to Pune.\n${rs(total)} for the four of us.`;

export function plan(tools, limit) {
  const has = Object.fromEntries(TOOLS.map(([id]) => [id, tools.includes(id)])), laps = [], lines = TODO.map(l => [...l]);
  const lap = (job, o) => { laps.push({ job, tool: null, chip: '', show: null, ...o, n: laps.length + 1 }); if (o.line) lines[job] = o.line; };
  const end = (tone, title, say, L = lines) => ({ tone, title, say, lines: L.map(l => [...l]), used: laps.length });

  // 1. Without Search there is nothing to go on, whatever else is plugged in.
  if (!has.search) {
    lap(0, { miss: 'search', say: 'First it needs trains, but <b>Search</b> is not plugged in.', chip: 'No answer', line: ['cant', 'No trains found'] });
    return { limit, laps, total: 0, ends: { none: end('part', '\u201cI don\u2019t know\u201d', tools.length ? 'Without <b>Search</b> it can\u2019t know Friday\u2019s trains. It says so instead of <b>making one up</b>.' : 'With <b>no tools</b> it can only think. It can\u2019t know Friday\u2019s trains, and it <b>says so</b>.') } };
  }
  lap(0, { tool: 'search', say: 'First it needs trains, so it uses <b>Search</b>.', chip: `${TRAINS.length} trains`, show: 'trains', line: ['ok', `${BEST.name} train, ${BEST.at}`] });

  // 2. The sum. In its head it slips. It checks again only when a step is left over after everything still to do.
  let total = RIGHT, fixed = false; const fare = n => `${rs(n)} for four`;
  if (has.sum) lap(1, { tool: 'sum', say: 'Four people are going, so it uses the <b>Calculator</b>.', chip: rs(RIGHT), show: 'sum', line: ['ok', fare(RIGHT)] });
  else {
    lap(1, { miss: 'sum', say: 'It has no Calculator, so it does the sum <b>in its head</b>.', chip: rs(SLIP), show: 'head', line: ['ok', fare(SLIP)] }); total = SLIP;
    if (limit - laps.length > has.day + has.mail) { fixed = true; total = RIGHT; lap(1, { again: true, say: 'It has a step to spare, so it <b>checks the sum</b> again.', chip: rs(RIGHT), show: 'fix', line: ['ok', fare(RIGHT)] }); }
  }
  const wrong = total !== RIGHT, marked = L => wrong ? L.map((l, i) => i === 1 ? ['bad', l[1]] : l) : L;

  // 3. The calendar, then 4. the message. A tool that is out leaves its part to the visitor. So does running out of steps.
  const room = () => laps.length < limit;
  if (has.day && room()) lap(2, { tool: 'day', say: 'It knows the train now, so it uses the <b>Calendar</b>.', chip: 'Added', line: ['ok', 'In your calendar'] }); else lines[2] = ['you', 'Calendar, left to you'];
  if (!(has.mail && room())) {
    lines[3] = ['you', 'Message, left to you'];
    const cut = !room() && (has.mail || (has.day && lines[2][0] === 'you')); // the limit stopped it, not a missing tool
    if (wrong) return { limit, laps, total, ends: { none: end('bad', 'Out of steps', `The total should be <b>${rs(RIGHT)}</b>. No Calculator, and no step left to check.`, marked(lines)) } };
    if (cut) return { limit, laps, total, ends: { none: end('part', 'Out of steps', '<b>Two steps</b> were not enough. It stops and hands you the train and the total.') } };
    const say = has.day ? (fixed ? 'No <b>Email</b>, so telling Asha is yours. It got the sum wrong first, then <b>fixed it</b>.' : 'With no <b>Email</b>, telling Asha is up to you. Everything else is done.')
      : fixed ? 'With only <b>Search</b> it finds the train, and gets the sum right on the <b>second try</b>.' : 'No <b>Calendar</b>, no <b>Email</b>. It finds the train and the total, and the rest is yours.';
    return { limit, laps, total, ends: { none: end('part', has.day ? 'One thing left' : 'Two things left', say) } };
  }
  lap(3, { tool: 'mail', ask: letter(total), say: 'An email reaches a person. So it <b>stops, asks, and waits for you</b>.', chip: 'Sent', no: 'Not sent' });
  const sent = lines.map((l, i) => i === 3 ? ['ok', 'Asha knows'] : l), kept = lines.map((l, i) => i === 3 ? ['you', 'Message kept'] : l);
  if (wrong) return { limit, laps, total, ends: {
    yes: end('bad', 'Wrong total', `Asha was told <b>${rs(SLIP)}</b>. It is ${rs(RIGHT)}. No Calculator, and no step left to check.`, marked(sent)),
    no: end('bad', 'Not sent', `Good that you stopped it. With no Calculator it wrote ${rs(SLIP)}, but it is <b>${rs(RIGHT)}</b>.`, marked(kept)) } };
  if (!has.day) return { limit, laps, total, ends: {
    yes: end('part', 'One thing left', fixed ? 'No <b>Calendar</b>, so that part is yours. It got the sum wrong first, then <b>fixed it</b>.' : 'With no <b>Calendar</b>, that part is up to you. Everything else is done.', sent),
    no: end('part', 'Not sent', '<b>Nothing was sent</b>, and it had no Calendar. You still get the train and the total.', kept) } };
  return { limit, laps, total, ends: {
    yes: end('win', 'All done', fixed ? 'With no <b>Calculator</b> it got the sum wrong. It had a step to spare, so it <b>fixed it</b>.' : '<b>Done in four steps</b>, one tool each time. Now pull out a tool and run it again.', sent),
    no: end('kept', 'Not sent', fixed ? '<b>Nothing was sent.</b> The rest is done, and it fixed its own sum on the way.' : '<b>Nothing was sent.</b> The rest is done, and the message is yours to send.', kept) } };
}
