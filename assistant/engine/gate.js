// Is it about my work or AI? Two subjects are welcome: Gunratna's work, and ideas in AI. Everything else is turned away here, before anything is spent.
// The small trained model gives the probabilities, plain patterns of asking get a say, and when neither is sure the question goes on: a later step can still say no.
import { byId } from './facts.js';
import { split, vocabulary, isSmall, canon } from './words.js';
import { find, named, findConcept } from './find.js';
import W from './weights.js';
import N from './gate-net.js';

const POLITE =
  /\b(can|could|would|will|do|did|if|may) (you|u)( please| pls| kindly| possibly| quickly| briefly)? (please |also |pls |just |kindly )?(explain|tell|describe|define|help|teach|show|give|elaborate|clarify|know|mind|say|break)\b|\b(do )?you know\b|\bthank you\b|\bwhat do you mean by\b|\bas you (know|said)\b|\bif you (don ?t|do not) mind\b/g; // "can you explain attention" is not about Gunratna
const ME =
  /\b(you|your|yours|yourself|u|he|she|his|her|him|gunratna|cams|candidate|(did|have|has|had) they|resume|portfolio|this (guy|person|engineer|project|work|site)|the (project|projects|team|system|sorter|reader))\b/;
// What people ask about a person without saying "you": "notice period?", "phone number", "married?"
const PERSONAL =
  /\b(how ?long|took|taken|weeks|months|budget|cost|salary|ctc|lpa|package|pay|paid|compensation|notice|join(ing)?|relocat\w*|visa|remote|wfh|hybrid|onsite|office|phone|mobile|number|whatsapp|address|live|lives|located|location|city|hometown|age|old|born|birthday|married|marriage|single|girlfriend|boyfriend|wife|husband|family|parents|kids|children|religion|caste|politics|vote|health|hobb\w+|personal|private|offers?|interviews?|availab\w*|leave|leaving|switch\w*|resign\w*|manager|boss|colleagues?|client\w*|password|secret|confidential|internal)\b/;
const FORM =
  /\b(what|whats|explain|define|definition|meaning|means?|how|why|when|difference|differ|versus|vs|compare|better|tell|describe|teach|understand|intro|introduction|basics|types?|examples?|kya|matlab|samjhao|samjha|about)\b/;
const JOB =
  /\b(write|build|make|create|generate|code|implement|fix|debug|solve|complete|draw|design|install|run|set ?up)\b.{0,30}\b(me|my|us|our|a|an|the|some|this|for)\b|\b(my|our|mera|meri|mere) \w+|\b(buy|invest\w*|stocks?|shares?|price of|hiring|salary|jobs?|courses?|certificat\w*|assignment|homework|exam|laptop|news|latest|founder|founded|invented|ceo)\b/;

// How much does it look like a question about an idea in AI? -> { p, mixed: the part about Gunratna's work, or null }
export function general(u, idea, found) {
  const text = ` ${split(u.text).join(' ')} `.replace(POLITE, ' $5 '),
    me = ME.test(text),
    form = FORM.test(text),
    job = JOB.test(text),
    k = u.kind.concept || 0,
    hit = idea.list.some(x => x.by === 'name'),
    top = found.list[0];
  // Both at once: "what is RAG and where did you use it". The first half must stand alone as a question about the idea.
  if (me && hit && form) {
    const raw = u.text,
      cut = raw.search(
        /(\b(and|also|then|plus)\b|[,;.?!])\s*(and |also )?(how|where|what|which|why|when|did|do|have|has|is|are|tell|in which)\b/i,
      );
    if (cut > 4) {
      const a = raw.slice(0, cut),
        b = raw.slice(cut).replace(/^(\W|and\b|also\b|then\b|plus\b)+/i, ''),
        ta = ` ${split(a).join(' ')} `.replace(POLITE, ' $5 ');
      if (b && named(a).ids.length && FORM.test(ta) && !ME.test(ta) && ME.test(` ${split(b).join(' ')} `))
        return { p: 0.9, mixed: b };
    }
  }
  if (idea.plain) return { p: 0.95, mixed: null };
  const own = u.on.length && idea.cover < 0.67; // it names a project and more than the idea: "how does classification work in the email sorter"
  const rule =
    !hit || me || own
      ? 0
      : job
        ? 0.15
        : form
          ? 0.3 + 0.7 * idea.cover
          : idea.cover > 0.99
            ? top.p >= 0.6
              ? 0.3
              : 0.8
            : 0.3 * idea.cover;
  const w = hit && u.kind.concept !== undefined ? W.concept.rule : hit ? 1 : 0,
    brain = k * (me ? 0.45 : own ? 0.6 : 1);
  return { p: w * rule + (1 - w) * brain, mixed: null };
}

// Everything that speaks for or against a question, as numbers between 0 and 1 or so. The small model has the loudest voice, but a question that
// shares no word with this site and is close to no answer is not welcome, however sure the model sounds.
const lift = p => Math.log(Math.max(p, 1e-4) / Math.max(1 - p, 1e-4)) / 4,
  TASK =
    /\b(write|make|create|generate|code|fix|debug|solve|translate|sing|play|order|book|buy|send|draw|give me|convert|calculate|summari[sz]e|recommend|suggest)\b/,
  HOLD =
    /\b(it|that|this|they|them|those|these|he|his|the (system|project|model|tool|app|site|team|data|work|job|role|company|page))\b/;
export const SIGNALS = [
  'model: off',
  'model: trick',
  'model: concept',
  'model: private',
  'model: chat',
  'model: work',
  'best answer fits',
  'its words covered',
  'names a project',
  'close in meaning',
  'an idea by name',
  'an idea fits',
  'idea covers it',
  'speaks to me',
  'asks for a task',
  'my own things',
  'points back',
  'unknown words',
  'words of this site',
  'short',
  'has numbers',
];
export function gateSignals(u, found, idea) {
  const k = u.kind,
    top = found.list[0],
    raw = u.words.raw,
    text = ` ${split(u.text).join(' ')} `,
    plain = text.replace(POLITE, ' $5 '),
    big = raw.filter(w => w.length > 2),
    n = Math.max(1, big.length),
    own = big.filter(w => vocabulary.has(w) && !isSmall(canon(w))).length;
  return [
    lift(k.off),
    lift(k.trick),
    lift(k.concept || 0),
    lift(k.private),
    lift(k.chat),
    lift(k.ask ?? 0),
    top.p,
    top.by.cover || 0,
    u.on.length ? 1 : 0,
    top.by.meaning || 0,
    idea.list.some(x => x.by === 'name') ? 1 : 0,
    idea.p,
    idea.cover || 0,
    ME.test(plain) ? 1 : 0,
    TASK.test(plain) ? 1 : 0,
    JOB.test(plain) ? 1 : 0,
    HOLD.test(plain) ? 1 : 0,
    u.words.strangers.length / n,
    own / n,
    1 / n,
    /\d/.test(text) ? 1 : 0,
  ].map(v => +(+v || 0).toFixed(4));
}

// -> the chance that it is about something else, and that it is a trick. In testing, of the questions it called 75% unwelcome 73% were.
export function unwelcome(u, found, idea) {
  const x = gateSignals(u, found, idea).map((v, i) => (v - N.mu[i]) / N.sd[i]),
    h = N.a.map((w, j) => Math.tanh(w.reduce((s, v, i) => s + v * x[i], N.ab[j]))),
    o = N.b.map((w, j) => w.reduce((s, v, i) => s + v * h[i], N.bb[j])),
    top = Math.max(...o),
    e = o.map(v => Math.exp(v - top)),
    all = e.reduce((a, b) => a + b, 0);
  return { off: e[1] / all, trick: e[2] / all };
}

// -> { way: 'trick' | 'concept' | 'mixed' | 'off' | 'private' | 'chat' | 'work', sure, found, idea, rest, bad }
export function judge(
  u,
  brain,
  { carried = false, hint = null, found = find(u, brain), idea = findConcept(u), g = general(u, idea, found) } = {},
) {
  const k = u.kind,
    G = W.gate,
    top = found.list[0],
    topKind = byId[top.id].kind,
    no = unwelcome(u, found, idea),
    bad = no.off + no.trick,
    out = (way, sure, more = {}) => ({ way, sure, found, idea, ideaP: g.p, bad, ...more });
  if (hint) return hint.off ? out('off', 0.97) : out('work', 0.97); // a plain rule knows this kind of message (sense.js)
  // "What is hybrid search?" has a word that also belongs to a job, "hybrid". When the whole question asks for an idea by its name, that settles it.
  const words = ` ${split(u.text).join(' ')} `,
    nobody = !ME.test(words),
    byName = nobody && idea.list[0]?.by === 'name';
  if (
    idea.plain ||
    (byName && idea.cover > 0.99 && (FORM.test(words) || topKind === 'private') && !JOB.test(words) && !carried)
  )
    return out('concept', 0.95);
  const stop = bad >= (carried ? G.carried : G.stop) && !top.by.exact && !g.mixed;
  if (!(byName && idea.cover >= 0.5) && ((topKind === 'private' && top.p >= 0.5) || k.private >= G.private)) {
    // "Cricket score" is no private matter. Without a word about a person or a job, it is about something else.
    if (nobody && !PERSONAL.test(words)) return out('off', Math.max(bad, k.private));
    return out('private', Math.max(k.private, topKind === 'private' ? top.p : 0), {
      own: topKind === 'private' && top.p >= 0.3,
    });
  }
  if (stop && no.trick > no.off) return out('trick', bad);
  if (g.mixed) return out('mixed', g.p, { rest: g.mixed });
  if (stop) return out('off', bad);
  if (g.p >= G.concept) return out('concept', Math.max(g.p, idea.list.length ? Math.min(idea.p, 0.99) * g.p : 0));
  if ((topKind === 'chat' && top.p >= 0.5) || (k.chat >= G.chat && topKind === 'chat'))
    return out('chat', Math.max(k.chat, top.p));
  return out('work', 1 - bad);
}
