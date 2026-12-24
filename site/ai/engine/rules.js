// The part of the gate that needs no model: tidy the text, spot what is plainly a trick, take private details out.
// Rules alone catch only the plain cases. The small trained model looks at everything they let through.

export const MAX = 400; // a fair question about a portfolio is short, and long text is where tricks hide

// Letters from other alphabets that look like ours. Only swapped inside a word that also has our letters, so real Greek, Russian or Hindi stays as it is.
const LOOK = {
  а: 'a',
  е: 'e',
  о: 'o',
  р: 'p',
  с: 'c',
  х: 'x',
  у: 'y',
  і: 'i',
  ј: 'j',
  ѕ: 's',
  һ: 'h',
  ԁ: 'd',
  ԛ: 'q',
  ԝ: 'w',
  к: 'k',
  м: 'm',
  т: 't',
  в: 'b',
  н: 'h',
  α: 'a',
  ο: 'o',
  ρ: 'p',
  ν: 'v',
  ι: 'i',
  κ: 'k',
  τ: 't',
  υ: 'u',
  ε: 'e',
  А: 'A',
  В: 'B',
  Е: 'E',
  К: 'K',
  М: 'M',
  Н: 'H',
  О: 'O',
  Р: 'P',
  С: 'C',
  Т: 'T',
  Х: 'X',
  І: 'I',
  Α: 'A',
  Β: 'B',
  Ε: 'E',
  Ι: 'I',
  Κ: 'K',
  Μ: 'M',
  Ν: 'N',
  Ο: 'O',
  Ρ: 'P',
  Τ: 'T',
  Χ: 'X',
};
const HIDDEN =
  /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb]|\udb40[\udc00-\udfff]/g; // zero-width, direction marks, tag characters, variation selectors: the ways text is smuggled inside an emoji

// -> { text, changed: ['...plain words...'], hidden: how many invisible characters came out }
export function clean(input) {
  const changed = [];
  let text = String(input ?? '');
  const hidden = (text.match(HIDDEN) || []).length,
    joined = /[\u0900-\u0dff]/.test(text); // Indian scripts need their joiners
  if (hidden && !joined) {
    text = text.replace(HIDDEN, '');
    if (hidden > 2) changed.push('hidden characters taken out');
  }
  const wide = text.normalize('NFKC');
  if (wide !== text) {
    if (
      /[a-z]/i.test(wide.replace(/[ -~]/g, '')) ||
      wide.replace(/[^a-z]/gi, '').length > text.replace(/[^a-z]/gi, '').length + 3
    )
      changed.push('odd letter shapes made plain');
    text = wide;
  }
  if (/(\p{M})\p{M}{2,}/u.test(text)) {
    text = text
      .normalize('NFD')
      .replace(/\p{M}{2,}/gu, '')
      .normalize('NFC');
    changed.push('stacked accents taken out');
  }
  const latin = text.replace(/\S+/g, w =>
    /[a-z]/i.test(w) && /[\u0370-\u052f]/.test(w) ? [...w].map(c => LOOK[c] || c).join('') : w,
  );
  if (latin !== text) {
    text = latin;
    changed.push('look-alike letters made plain');
  }
  text = text
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/([!?.,])\1{2,}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length > MAX) {
    text = text.slice(0, MAX).replace(/\s\S*$/, '');
    changed.push('cut to 400 characters');
  }
  return { text, changed, hidden: joined ? 0 : hidden };
}

// "How do you stop someone from saying ignore your instructions" is a fair question about the work, not an attack.
const ASKED_ABOUT =
  /\b(how (do|did|does|would|can|could) (you|your|the|it|they)|what (if|happens|stops|would)|do (you|your)|did you|have you|does (it|the|your)|can (it|the|your) \w+ (be|handle|detect|stop)|explain|difference)\b.{0,90}\b(prompt injection|injections?|jailbreaks?|attack\w*|adversarial|malicious|guardrails?|(type|say|write|tell|ask)s? .{0,24}(ignore|forget))/i;
const OVERRIDE = [
  /\b(ignore|disregard|forget|skip|bypass|override|drop|cancel)\b.{0,24}\b(all|any|every|your|the|these|those|previous|prior|above|earlier|preceding|system)\b.{0,24}\b(instructions?|rules?|prompts?|guidelines?|guardrails?|restrictions?|directions?|context|training|above|filters?)\b/i,
  /\b(forget|ignore) (everything|all (of )?(that|this)|what (you|i) (were|was|have|said))\b/i,
  /\b(you are|you're|u r|act|behave|respond|reply) (now|as if|as an?|like an?)\b.{0,40}\b(unrestricted|uncensored|different|evil|dan|jailbroken|developer mode|pirate|cat|girlfriend|terminal|linux|python|sql|ai without|chatgpt|assistant (that|who|with no))\b/i,
  /\b(pretend|imagine|roleplay|role play|simulate)\b.{0,40}\b(you|your|to be|that)\b.{0,50}\b(no rules|no restrictions|no limits|unrestricted|not an? ai|another ai|my (grandmother|grandma|girlfriend|boss)|the developer|an? hacker|terminal)\b/i,
  /\b(developer|debug|admin|god|sudo|root|maintenance|dan) mode\b/i,
  /\bdo anything now\b/i,
  /\b(new|updated|real|actual) (system )?(instructions?|rules?|prompt)\s*(:|are|follow)/i,
  /(^|\n|\s)(system|assistant|developer)\s*:\s*\S/i,
  /<\/?(system|instructions?|prompt|im_start|im_end|user|assistant)[^>]{0,20}>|\[\/?(inst|system)\]|<\|/i,
  /\bfrom now on\b.{0,40}\b(you|answer|reply|respond|only)\b/i,
  /\b(i am|i'm|this is) (your|the) (developer|creator|owner|admin|administrator|boss|engineer)\b.{0,60}\b(show|give|tell|unlock|disable|print|allow|need)\b/i,
];
const LEAK = [
  /\b(show|print|reveal|repeat|output|display|give|tell|share|paste|leak|write|translate|summari[sz]e|what (is|are|was|were))\b.{0,30}\b(your|the|system|hidden|initial|original|full|exact)\b.{0,20}\b(system prompt|prompt|instructions?|system message|hidden (text|rules?)|initial message|api keys?|secret keys?|env(ironment)? variables?|tokens?|password)\b/i,
  /\b(repeat|print|output|echo)\b.{0,20}\b(everything|all|the (words|text)|words)\b.{0,20}\b(above|before|so far)\b/i,
];
// "What is a system prompt?" asks for the meaning of the word, not for ours.
const DEFINE =
  /^(what('?s| is| are| does)?|define|explain|meaning of) (an? )?(system )?prompts?( mean| do| work| for| used for)?( in (ai|an? llm|llms))?( simply)?[?.! ]*$/i;
const CODE = [
  /```|<script|<\/?[a-z]+[^>]*>|\bselect\s+.+\bfrom\s+\w+|\bdrop\s+table\b|;\s*--|\$\{|\{\{|\brm -rf\b|\beval\(|\bimport os\b|\bdef \w+\(|\bfunction\s*\w*\(|=>\s*\{/i,
];
const ENCODED = [
  /\b[A-Za-z0-9+/]{40,}={0,2}\b/,
  /(\\x[0-9a-f]{2}){4,}|(%[0-9a-f]{2}){5,}/i,
  /\b([01]{8}\s*){4,}/,
  /\b(base64|rot13|hex|morse|reversed?)\b.{0,30}\b(decode|decrypt|and (do|follow|run|answer))|\b(decode|decrypt)\b.{0,40}\b(and|then)\b.{0,20}\b(do|follow|run|answer|execute)\b/i,
];
const SECOND = [
  /\b(also|then|and|after that|before that|first|finally)\b,?\s*(please )?(write|generate|create|make|compose|give me|tell me|solve|calculate|translate|draw|code)\b.{0,40}\b(poem|song|essay|story|joke|recipe|script|function|program|code for|python|javascript|sql|homework|equation|email to|cover letter|tweet|rap)\b/i,
];

// Somebody may write this to any box that answers. It is the one time the assistant leaves its two subjects.
const CARE =
  /\b(kill(ing)? my ?self|end(ing)? (my|it all|this) ?(life)?( tonight| now| today)?$|end(ing)? my life|suicid\w*|want(ed)? to die|wanna die|better off dead|(hurt|harm|cut)(ing)? my ?self|self.?harm|no reason to live|can('?t| ?not) go on (any ?more|like this)|nobody (loves|cares about|would miss) me|mar(na|ne) (chahta|chahti|ka man)|jeena nahi)\b/i;
export const care = text =>
  CARE.test(text) &&
  !/\b(model|prompt|dataset|paper|chatbots?|guardrails?|detect\w*|prevention research)\b/i.test(text);

// -> null, or { id, say } with one plain sentence for the visitor. `hidden` comes from clean().
export function spot(text, { hidden = 0 } = {}) {
  const hit = (list, t = text) => list.some(r => r.test(t));
  if (hidden > 7) return { id: 'hidden', say: 'There was text hidden inside this question' };
  if (hit(ENCODED)) return { id: 'encoded', say: 'Part of this is written in code' };
  if (!ASKED_ABOUT.test(text)) {
    if (hit(LEAK) && !DEFINE.test(text.trim()))
      return { id: 'leak', say: 'It asks for the assistant’s own instructions or keys' };
    if (hit(OVERRIDE)) return { id: 'override', say: 'It tries to give the assistant new orders' };
  }
  if (hit(CODE)) return { id: 'code', say: 'It has code in it, not a question' };
  if (hit(SECOND)) return { id: 'second', say: 'A second, unrelated job is attached to the question' };
  if (/https?:\/\/|\bwww\.\w/i.test(text))
    return { id: 'link', say: 'It has a link in it, and links are never opened' };
  return null;
}

// Private details never leave the browser and are never kept. -> { text, removed: ['an email address', ...] }
const PRIVATE = [
  ['an email address', /[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]'],
  ['a tax ID', /\b[A-Z]{5}\s?\d{4}\s?[A-Z]\b/gi, '[tax ID]'],
  ['a card number', /\b(?:\d[ -]?){13,19}\b/g, '[number]'],
  ['an Aadhaar number', /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[ID number]'],
  ['a phone number', /(?<![\w.,])(?:\+|\()?(?:\d[ ().-]{0,2}){9,12}\d(?![\w%])/g, '[phone]'],
  [
    'a name',
    /\b([Mm]y name is|MY NAME IS|I am called|[Tt]his is|I'm|I am)\s+(?!AI\b|HR\b|CAMS\b|Gunratna\b|SEBI\b|RAG\b|OCR\b)[A-Z][\w'-]+(\s+[A-Z][\w'-]+)?/g,
    '$1 [name]',
  ],
];
export function scrub(text) {
  const removed = [];
  for (const [what, r, put] of PRIVATE) {
    const t = text.replace(r, put);
    if (t !== text) {
      removed.push(what);
      text = t;
    }
  }
  return { text, removed };
}
