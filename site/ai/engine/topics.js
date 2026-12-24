// What a question can be about, and what it can be asking. Plain word patterns: they agree with the small model most of the time,
// and where they are sure ("invoice", "SEBI") they are worth listening to.
export const NAME = {
  agents: 'the coding agents',
  search: 'the trading ban search',
  forms: 'the form reader',
  email: 'the email sorter',
  ids: 'the ID masking tool',
  bills: 'the bill reader',
  me: 'Gunratna',
  skills: 'the skills',
};
export const LABEL = {
  agents: 'Coding agents',
  search: 'Trading ban search',
  forms: 'Form reader',
  email: 'Email sorter',
  ids: 'ID masking',
  bills: 'Bill reader',
  me: 'About me',
  skills: 'Skills',
};
export const HUE = {
  agents: 'green',
  search: 'amber',
  forms: 'blue',
  email: 'coral',
  ids: 'pink',
  bills: 'lime',
  me: 'blue',
  skills: 'blue',
};
export const ASKING = {
  what: 'what it is',
  how: 'how it works',
  why: 'why it was done that way',
  result: 'what came out',
  stack: 'what it is built with',
  safe: 'how mistakes are kept out',
  status: 'where it stands',
};
export const PROJECTS = ['agents', 'search', 'forms', 'email', 'ids', 'bills'];
export const ABOUT = {
  agents:
    /\b(gitlab|duo|planner|merge requests?|code team|coding (agents?|project|system)|agents? (that|who) (wrote|write|code)|agent (project|team|one)|team of agents|ai team)\b/,
  search:
    /\b(sebi|debar\w*|trading ban|banned|ban (search|project|tool|one)|regulator\w*|order search|orders?|faiss)\b/,
  forms: /\b(forms?|handwrit\w*|form reader|florence|trocr|nemotron)\b/,
  email: /\b(emails?|mails?|inbox|spam|junk|qwen|qlora)\b(?! ?(id|address))/,
  ids: /\b(id (masking|numbers?|project)|mask\w*|aadhaa?r|adhaa?r|yolo|redact\w*)\b/,
  bills: /\b(bills?|gst|invoices?|receipts?|onnx)\b/,
};
// The order matters: the first pattern that fits names the asking.
const SIDE = [
  ['why', /\b(why|reason|instead of|rather than|how come|choose|chose|choice)\b/],
  [
    'stack',
    /\b(stack|built with|build with|made with|written in|tools?|technolog\w*|frameworks?|which (ai )?models?|what models?|database|librar(y|ies)|cloud|gpus?)\b/,
  ],
  [
    'safe',
    /\b(safe\w*|secur\w*|guardrails?|mistakes?|errors?|wrong|hallucinat\w*|trust|reliab\w*|privacy|protect\w*|go(es)? wrong|fail\w*|check(s|ed)? (it|the))\b/,
  ],
  ['status', /\b(still (running|live|used|in use|working)|in production|replaced|shut down|retired|live now)\b/],
  [
    'result',
    /\b(results?|outcomes?|impact|achiev\w*|numbers?|how (well|good|accurate|fast|quick|many|much)|speed|latency|fast|accura\w*|improve\w*|perform\w*|success\w*|benefits?|metrics?|scores?|recall|sav(e|ed|ing)s?|difference)\b/,
  ],
  ['how', /\b(how|architecture|steps?|pipeline|design\w*|diagram|flow|works?|under the hood|inside|process)\b/],
  ['what', /\b(what (is|does|did|was)|about|explain|describe|tell me|overview|summary)\b/],
];
export const subjects = text => {
  const t = ' ' + text.toLowerCase() + ' ';
  return PROJECTS.filter(k => ABOUT[k].test(t));
};
export const askings = text => {
  const t = ' ' + text.toLowerCase() + ' ',
    rest = t.replace(/\bhow (well|good|accurate|fast|quick|many|much|long|big|often)\b/g, ' ');
  return SIDE.filter(([k, r]) => r.test(k === 'how' ? rest : t)).map(([k]) => k);
}; // "how accurate" asks for a result, not for how it works
