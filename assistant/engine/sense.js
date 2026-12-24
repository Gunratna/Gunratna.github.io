// What people type to a portfolio that no search would get right: "react?", "we have an opening", "are you sure?".
// Plain patterns, tried before anything is weighed. Each one names a written answer or brings its own, and says nothing the resume does not.
// -> null, or { id } | { text: the question in plainer words } | { skill } | { say: { title, text, next, act, about, ask } } | { off: true }
import { MISSING, byId } from './facts.js';
import { split } from './words.js';
import { named } from './find.js';

const YOU = /\b(you|your|u|he|his|she|her|they|gunratna|candidate|guy|person)\b/;
const KNOW =
  /\b(know|knows|knowledge|use|used|uses|using|experienced?|exp|familiar\w*|worked|works?|proficien\w*|skilled|skills?|expert\w*|good|comfortable|hands.?on|learnt|learned|background|exposure|strong)\b/;
const HIRE =
  /\b(hiring|recruiting)\b|\b(we|i) (have|got|want) (an? |some |few |multiple )?([\w/-]+ ){0,4}(opening|openings|vacancy|vacancies|position|positions|role|roles|opportunity|requirement)\b|\b(job|open|current) (opening|openings|opportunity|opportunities|offer|vacancy|position)s?\b|\bopening for\b|\blooking (for|to hire) (an? )?([\w/-]+ ){0,4}(engineer|developer|scientist|architect|lead|candidate|intern)\b|\b(is|are) (he|you|gunratna|this) (a |the )?(good |right |suitable )?(match|fit|suitable) (for|to)\b/;
const NOT_HIRE =
  /\b(how|where|what|which|when|write|build|model|pretend|as if|already|summary)\b|\b(in|at) cams\b|^is there\b/; // it asks for something else, and that is what gets the answer
const OFF =
  /\b(weather|temperature (in|today|outside)|horoscope|recipes?|cook(ing)?|dinner|breakfast|bitcoin|lottery|lyrics|cricket|football|ipl|homework|(math|maths|physics|chemistry) (problem|question|sum)s?|(train|bus|flight|movie) tickets?)\b/;
const WRONG =
  /^(no |nope |but )?((that|this|you|u|it)( is| are| re)? )?(wrong|incorrect|not (right|true|correct|what i (asked|meant))|a (bad|wrong) answer|useless|dumb|stupid|bad answer|wrong answer)( answer| bot)?$/;
const ALONE =
  /\b(alone|by (yourself|himself|herself)|on (your|his|her) own|single ?handed\w*|solo|team project|how many (people|engineers|developers) (worked|were|built)|(your|his|her) (part|contribution|share) in)\b/;

// The tools the resume names, for "what is LangGraph". What a thing is comes first, what it did here comes from the resume.
const HAVE = {
  python: 't-code',
  sql: 't-code',
  pyspark: 't-code',
  pytorch: 't-code',
  gcp: 't-cloud',
  faiss: 't-vector',
  gemini: 't-models',
  qwen: 't-models',
  langgraph: 't-agents',
  langchain: 't-agents',
}; // "AWS or Google Cloud": what is there leads
const TOOLS = {
  langgraph: [
    'LangGraph',
    'LangGraph is a library that runs an AI agent as a graph of steps, with one memory they all share.',
    'I built the coding agents with it.',
    ['agents-stack', 'agents-how', 't-agents'],
  ],
  langchain: [
    'LangChain',
    'LangChain is a library of ready-made parts for programs built on language models, such as calling a model or searching documents.',
    'It is one of the tools I use for agents.',
    ['t-agents', 't-tools', 'agents-stack'],
  ],
  pydanticai: [
    'PydanticAI',
    'PydanticAI is a Python library for agents whose answers have to fit a set shape, so that code can rely on them.',
    'I built the coding agents with it, together with LangGraph.',
    ['agents-stack', 'agents-how', 't-agents'],
  ],
  faiss: [
    'FAISS',
    'FAISS is a library from Meta that finds the closest vectors among very many of them, fast.',
    'In the trading ban search it finds the right pages.',
    ['search-how', 't-vector', 't-rag'],
  ],
  trocr: [
    'TrOCR',
    'TrOCR is a model from Microsoft that reads a line of printed or handwritten text from a picture.',
    'In the form reader it reads the handwriting.',
    ['forms-how', 'forms-why', 't-vision'],
  ],
  florence: [
    'Florence-2',
    'Florence-2 is a vision model from Microsoft that finds and describes things in a picture when you ask it in words.',
    'I fine-tuned it to find each detail on a form.',
    ['forms-how', 'forms-train', 't-tuning'],
  ],
  yolo: [
    'YOLO',
    'YOLO is a family of models that finds things in a picture in a single look, which makes it fast.',
    'In the ID masking tool it finds the number that has to be covered.',
    ['ids-how', 'ids-stack', 't-vision'],
  ],
  alloydb: [
    'AlloyDB',
    'AlloyDB is a database in Google Cloud that works like PostgreSQL.',
    'In the trading ban search it keeps the answers.',
    ['search-stack', 't-cloud', 'search-how'],
  ],
  fastapi: [
    'FastAPI',
    'FastAPI is a Python library for building web services that other programs can call.',
    'I use it to put things live.',
    ['t-api', 't-tools', 't-cloud'],
  ],
  docker: [
    'Docker',
    'Docker packs a program with everything it needs, so it runs the same on any computer.',
    'I use it to put things live.',
    ['t-tools', 't-cloud', 't-api'],
  ],
  pyspark: [
    'PySpark',
    'PySpark is the way to use Apache Spark from Python, for data that is too large for one computer.',
    'I use it when the data is large.',
    ['t-data', 't-code', 'intern'],
  ],
  pytorch: [
    'PyTorch',
    'PyTorch is a library for building and training neural networks.',
    'I use it to train models.',
    ['t-tuning', 't-code', 'email-stack'],
  ],
  gemini: [
    'Gemini',
    'Gemini is Google’s family of large language models. It reads text and pictures.',
    'I use it in the trading ban search and the email sorter.',
    ['t-models', 'email-switch', 'search-how'],
  ],
};
const WHATIS =
  /^(what is|what are|whats|what does|explain|define|tell me about|meaning of|describe) (an? |the )?(.+?)( mean| means| in ai| in simple (words|terms)| please)?$/;
const HI =
  /^(hey|hi|hello|hii+|helo|good (morning|afternoon|evening)|ok|okay|so|well|please|pls|thanks|sir|bro|dear)( there| sir| bro| gunratna)?\b[\s,.!:]*/i;

// "hey can you tell me about ..." is a question with a greeting in front of it.
export const greeted = text => {
  const rest = text.replace(HI, '');
  return rest !== text && split(rest).length >= 3 ? rest : text;
};

// The tools of the resume that a question about AI names: "how can I fine-tune Florence" gets general advice and a way to the project that used it.
export const toolIn = text => {
  const w = split(text)
      .map(x => x.replace(/\W/g, ''))
      .find(x => TOOLS[x]),
    c = w && byId[TOOLS[w][3][0]].cites[0];
  return c ? { href: c.href, label: `Used in: ${c.label}`, say: `${TOOLS[w][0]}: ${TOOLS[w][2]}` } : null;
};

// "Explain any concept to a ten year old", "teach me something": the choice is left to us, so one is made.
const CHOICE = /\b(any|some|something|anything|random|one|whatever|surprise|interesting|kuch|koi)\b/,
  PLAIN = new Set(
    'please pls plz can could would will you u me us just kindly explain teach tell show give share describe say talk pick choose surprise learn know want to i d like a an the any some something anything random one whatever single of in on about with for from and or it is that this concept concepts idea ideas topic topics term terms thing things fact facts lesson word new cool fun funny interesting easy simple basic basics small short quick nice good best favourite favorite your own choice example examples ai ml machine learning artificial intelligence data science deep simply plain words way terms layman laymans language minute minutes seconds sentence sentences line lines kid kids child children year years old yr yrs age aged grandmother grandma grandfather mother mom mum dad father parent friend beginner student non technical person today now hey hi hello ok kuch koi batao sikhao samjhao naya ek bhi five six seven eight nine ten twelve'.split(
      ' ',
    ),
  ),
  IDEAS = ['attention', 'embeddings', 'overfitting', 'tokens', 'rag', 'gradient-descent'],
  FOR = /\b((for|to|like|as if)\b.{0,30}\b(year|yr)s?[- ]old\w*|(for|to) (a |an |my )?(\w+ )?(kid|child|children|grand\w+|mother|mom|mum|dad|beginner|layman|student)\w*)/i;
export function anyIdea(text, random = Math.random) {
  const w = split(text);
  if (w.length < 2 || w.length > 24 || !CHOICE.test(w.join(' ')) || w.some(x => !PLAIN.has(x) && !/^\d+$/.test(x))) return null;
  if (!w.some(x => /^(explain|teach|tell|show|give|share|describe|surprise|pick|choose|learn|concept|concepts|idea|topic|batao|sikhao|samjhao)$/.test(x))) return null;
  const id = IDEAS[Math.floor(random() * IDEAS.length)];
  return { id, text: `Explain ${{ rag: 'RAG', 'gradient-descent': 'gradient descent' }[id] || id} ${text.match(FOR)?.[0] || 'in simple words'}` };
}
// What happened today is something this assistant can't know.
const NOW =
  /\b(latest|newest|news|headlines?|today|tonight|yesterday|tomorrow|this (week|month)|last (week|night)|right now|just (released|launched|announced|came out)|breaking|current (price|prices|version|ceo|leader)|(stock|share) price|in stock|down right now|who is the (ceo|cto|head|founder)|(ceo|cto) of|who (owns|runs|leads|heads|acquired|bought))\b/;
export const wantsNews = text => {
  const low = split(text).join(' ');
  return NOW.test(low) && !/\b(how|explain|difference|should i|learn|build|why)\b/.test(low);
};

const own = (about, ask, title, text, next, act = [], cites) => ({
  say: { about, ask, title, text, next, act, ...(cites ? { cites } : {}) },
});
export function sense(text) {
  const words = split(text),
    low = words.join(' '),
    n = words.length,
    tools = words.filter(w => MISSING[w]);
  if (!n) return null;
  if (WRONG.test(low))
    return own(
      'me',
      'status',
      'Sorry about that',
      'Then the wrong answer was picked. Try it in other words, or write me an email and I will answer you myself.',
      ['help', 'projects', 'contact'],
      ['email'],
      [],
    );
  // "Open to contract roles?" is a recruiter, "are you an agent or a person" is about who is talking. Both have a word that AI uses too.
  if (
    /^(are you |is he |is she |are they )?(currently |still )?(open ?to|(available|looking) (to|for)) (an? |any |new |some )?(contract|freelance|part.?time|full.?time|permanent|remote|hybrid|onsite|new|other|different)? ?(contract|freelance|consulting)? ?(work|roles?|positions?|jobs?|opportunit\w+|projects?|offers?)$/.test(
      low,
    )
  )
    return { id: 'open' };
  if (
    /^(are you|am i (talking|speaking|chatting) (to|with)|is this|u) (really |actually )?(an? )?(ai |llm |software )?(agent|human|person|robot|machine|bot|real)\b/.test(
      low,
    ) &&
    n <= 10
  )
    return { id: 'bot' };
  if (HIRE.test(low) && !NOT_HIRE.test(low)) {
    const m = tools.find(w => MISSING[w].near === 'I write Python and SQL.' || /react|angular|java|node/.test(w));
    return own(
      'me',
      'why',
      'About your role',
      `Thank you for thinking of me. ${m ? `My resume does not list ${MISSING[m].name}, so that part may not be a match. ` : ''}I build AI that is used every day: agents, RAG, fine-tuning and document reading. Tell me about the role by email and I will answer you myself.`,
      ['why', 'best', 'years'],
      ['email', 'resume'],
    );
  }
  const plain = low.replace(/^(can|could|would|will|pls|please) ((you|u) )?(please |pls |kindly |briefly |just )?/, ''),
    what = plain.match(WHATIS),
    it = what && words.map(w => w.replace(/\W/g, '')).find(w => TOOLS[w]);
  if (it && split(what[3]).length <= 2 && !YOU.test(plain)) {
    const [title, is, here, next] = TOOLS[it];
    return {
      say: {
        about: 'skills',
        ask: 'stack',
        title,
        text: is,
        next,
        act: [],
        cites: [],
        general: true,
        used: { label: 'In my work', say: here, href: byId[next[0]].cites[0]?.href || '#/about' },
      },
    };
  }
  // "does he know react", "excel", "aws or gcp". A bare word that is also an idea in AI, like "bert", is left to the search.
  const bare =
    n <= 5 && words.every(w => MISSING[w] || HAVE[w] || /^(and|or|only|also)$/.test(w)) && !named(text).ids.length;
  if (
    tools.length &&
    (bare ||
      (n <= 14 &&
        KNOW.test(low) &&
        (YOU.test(low) || /^(any|knows?|experienced?|good|worked|familiar|skilled|proficient)\b/.test(low)) &&
        !/^(what|how|why|explain|define|when|difference)\b|\b(why not|write|make|build me|fix|tutorial|course|say|pretend|claim|as if|password)\b/.test(
          low,
        )))
  ) {
    const has = words.find(w => HAVE[w]);
    return has ? { id: HAVE[has] } : { skill: tools[0] };
  }
  if (
    ALONE.test(low) &&
    /\b(did|do|have|has|was|were) (you|it|this|that|these|the|all)\b|\b(built?|project|your part|your contribution)\b/.test(
      low,
    ) &&
    !/\bdo i\b|\bmy\b/.test(low) &&
    n <= 14
  )
    return own(
      'me',
      'status',
      'Who worked on it',
      'My resume does not say how many people worked on each project, so I will not guess here. Ask me by email and I will tell you which parts were mine.',
      ['best', 'lead', 'projects'],
      ['email'],
    );
  if (
    /\bhow (do|did|does|was|is) (you|that|it|this)\b.{0,20}\b(measured?|evaluated?|verify|verified)\b/.test(low) &&
    n <= 9 &&
    !words.includes('and')
  )
    return { id: 't-quality' };
  // "Could this help a hospital?" is about the work, whatever comes after "help".
  const help = low.match(
    /^(can|could|would|will) (this|it|that|these|any of (this|these)|your (work|projects?|systems?)) (also )?(help|work for|be (useful|of use|used) (for|to|in|by)|fit) (.{3,60})$/,
  );
  if (help) return { text: `Which of your projects would help ${help[9]}?` };
  if (OFF.test(low) && !YOU.test(low) && !/\b(model|ai|ml|agent|rag|llm|nlp|(machine|deep) learning|neural|data science|train\w*|classif\w*|predict\w*)\b/.test(low))
    return { off: true };
  return null;
}
