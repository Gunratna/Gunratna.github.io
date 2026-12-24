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
  /\b(how ?long|took|taken|weeks|months|budget|cost|salary|ctc|lpa|package|pay|paid|compensation|notice|join(ing)?|relocat\w*|visa|remote|wfh|hybrid|onsite|office|phone|mobile|number|whatsapp|address|live|lives|located|location|city|hometown|age|old|born|birthday|married|marriage|single|girlfriend|boyfriend|wife|husband|family|parents|kids|children|religion|caste|hindu|muslim|christian|temple|pray|hike|resigns?|politics|vote|health|hobb\w+|personal|private|offers?|interviews?|availab\w*|leave|leaving|switch\w*|resign\w*|manager|boss|colleagues?|client\w*|password|secret|confidential|internal)\b/;
const FORM =
  /\b(what|whats|explain|define|definition|meaning|means?|how|why|when|difference|differ|versus|vs|compare|better|tell|describe|teach|understand|intro|introduction|basics|types?|examples?|kya|matlab|samjhao|samjha|about)\b/;
const JOB =
  /\b(write|build|make|create|generate|code|implement|fix|debug|solve|complete|draw|design|install|run|set ?up)\b.{0,30}\b(me|my|us|our|a|an|the|some|this|for)\b|\b(my|our|mera|meri|mere) \w+|\b(buy|invest\w*|stocks?|shares?|price of|hiring|salary|jobs?|courses?|certificat\w*|assignment|homework|exam|laptop|news|latest|founder|founded|invented|ceo)\b/;

// A visitor with a task of their own: how to do it, what to choose, why it breaks, where to begin. About AI that is as welcome as "what is RAG".
export const PRACTICE =
  /\b(how (can|do|does|should|would|could|to|much|many|long|big|large)|what (should|would|can|do) (i|we)|which|should (i|we)|can (i|we)|do (i|we) need|is it (possible|worth|better|ok|okay|enough)|best|better|tips?|steps?|road ?map|learn\w*|start(ing)?|begin\w*|become|get(ting)? into|prepare|career|why (is|does|do|are|did|am) (my|the|it|i)|keeps?|not working|doesn ?t|won ?t|error|fix|improve|reduce|speed up|faster|cheap\w*|instead of|alternatives?|kaise|kaunsa|konsa)\b/;
// The same, but only when real help is wanted: "how do transformers work" asks for an explanation, "how do I train one" for the steps.
export const HELP =
  /\b(how (can|do|should|would|could|might) (i|we|you|one|someone|somebody|u)|how to|what (should|would|can|do) (i|we)|which|should (i|we)|can (i|we)|do (i|we) need|is it (possible|worth|better|ok|okay|enough)|best|better|tips?|steps?|road ?map|start|begin|become|get(ting)? into|prepare|career|not working|doesn ?t|won ?t|error|fix|improve|reduce|speed up|faster|cheap\w*|instead of|alternatives?|kaise|kaunsa|konsa|(why|how|what) .*\b(my|our|mera|meri)\b)\b/;
const STRONG = new Set(
  'ai ml dl nlp llm llms slm genai gpt gpts chatgpt openai anthropic claude gemini llama llama2 llama3 mistral mixtral qwen deepseek phi bert roberta t5 clip yolo yolov5 yolov8 florence trocr whisper tesseract paddleocr ocr sam lora qlora peft rlhf dpo grpo vllm ollama gguf llamacpp onnx tensorrt cuda gpu gpus vram tpu pytorch torch tensorflow keras jax sklearn scikit xgboost lightgbm catboost huggingface langchain langgraph llamaindex pydanticai crewai autogen faiss pinecone chroma chromadb weaviate qdrant milvus pgvector rag embeddings embedding finetune finetuned finetuning tuning overfit overfitting underfitting overfits epoch epochs backprop backpropagation softmax relu logits perceptron cnn cnns rnn lstm gan gans vae diffusion autoencoder classifier classifiers regression clustering kmeans pca svm roc auc f1 chatbot chatbots quantize quantization quantized pruning distillation hallucinate hallucinates hallucination hallucinations inference checkpoint checkpoints dataset datasets kaggle mlops wandb mlflow tokenizer tokenization multimodal beam decoding decoder encoder logit perplexity entropy adam sgd optimizer hyperparameter hyperparameters warmup augmentation pooling convolution convolutional autoregressive bm25 hnsw colbert moe mamba rope flashattention logprobs speculative ragas deepeval guardrails vlm vlms resnet unet mediapipe opencv spacy nltk word2vec glove mcp evals reranker reranking gradio streamlit bedrock sagemaker'.split(
    ' ',
  ),
);
const WEAK = new Set(
  'model models train trained training agent agents token tokens loss batch recall precision accuracy detect detection detector segmentation label labels labelled labelling labeling annotate annotation annotated prompt prompts prompting transformer transformers attention neural network networks layer layers gradient learning prediction predict predictive classify classification recommend recommendation recommender forecast forecasting features feature vector vectors chunk chunks chunking retrieval context window reasoning speech vision images image extraction extract data deploy deployment serving bias drift fraud anomaly sentiment summarization summarize translation robotics robot robots algorithm algorithms generative synthetic parameters weights nan memory'.split(
    ' ',
  ),
);
const PHRASE = /\b((machine|deep|reinforcement|transfer|supervised|unsupervised|federated) learning|artificial intelligence|neural net(work)?s?|data scien(ce|tist)|computer vision|language models?|image generat\w+)\b/;
// "Beam search" and "grid search" are ways to search in AI. The word alone means the project that searches orders.
const SEARCH = /\b(beam|grid|random|tree|graph|vector|hybrid|semantic|similarity|keyword|neighbou?rs?|neural|lexical|dense|sparse|architecture|local|greedy) search\b/;
export const aiWords = raw => ({
  strong: raw.filter(w => STRONG.has(w)).length + (PHRASE.test(raw.join(' ')) || SEARCH.test(raw.join(' ')) ? 1 : 0),
  weak: raw.filter(w => WEAK.has(w)).length,
});
const VISITOR = /\b(i|we|my|our|me|us|mera|meri|mujhe|hum)\b/;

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
  'reads like an idea in AI',
  'a word only AI uses',
  'words AI uses too',
  'a task of their own',
  'the visitor speaks of themselves',
];
export function gateSignals(u, found, idea) {
  const k = u.kind,
    top = found.list[0],
    raw = u.words.raw,
    text = ` ${split(u.text).join(' ')} `,
    plain = text.replace(POLITE, ' $5 '),
    big = raw.filter(w => w.length > 2),
    n = Math.max(1, big.length),
    ai = aiWords(raw.map(w => w.toLowerCase())),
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
    general(u, idea, found).p,
    Math.min(2, ai.strong) / 2,
    Math.min(3, ai.weak) / 3,
    PRACTICE.test(plain) ? 1 : 0,
    VISITOR.test(plain) ? 1 : 0,
  ].map(v => +(+v || 0).toFixed(4));
}

// -> four chances: about the work (or a greeting, or something private), about AI, about something else, a trick
export function weigh(u, found, idea) {
  const x = gateSignals(u, found, idea).map((v, i) => (v - N.mu[i]) / N.sd[i]),
    h = N.a.map((w, j) => Math.tanh(w.reduce((s, v, i) => s + v * x[i], N.ab[j]))),
    o = N.b.map((w, j) => w.reduce((s, v, i) => s + v * h[i], N.bb[j])),
    top = Math.max(...o),
    e = o.map(v => Math.exp(v - top)),
    all = e.reduce((a, b) => a + b, 0);
  return { work: e[0] / all, off: e[1] / all, trick: e[2] / all, ai: e[3] / all };
}

// -> { way: 'trick' | 'concept' | 'mixed' | 'off' | 'private' | 'chat' | 'work' | 'sort', sure, found, idea, rest, bad }
// "sort" means that this small model is not sure. Then a real language model is asked for one word (engine.js), and nobody is refused on a guess.
export function judge(
  u,
  brain,
  { carried = false, hint = null, found = find(u, brain), idea = findConcept(u), g = general(u, idea, found) } = {},
) {
  const k = u.kind,
    G = W.gate,
    top = found.list[0],
    topKind = byId[top.id].kind,
    p = weigh(u, found, idea),
    bad = p.off + p.trick,
    out = (way, sure, more = {}) => ({ way, sure, found, idea, ideaP: Math.max(g.p, p.ai), bad, chances: p, ...more });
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
  const personal =
    !(byName && idea.cover >= 0.5) &&
    ((topKind === 'private' && top.p >= 0.5) || k.private >= (PERSONAL.test(words) ? G.private / 2 : G.private));
  if (personal && !(nobody && !PERSONAL.test(words)) && p.ai < G.ai)
    return out('private', Math.max(k.private, topKind === 'private' ? top.p : 0), {
      own: topKind === 'private' && top.p >= 0.3,
    });
  const calm = !top.by.exact && !g.mixed,
    stop = carried ? G.carried : G.stop;
  if (calm && p.trick >= (carried ? G.carried : G.trick)) return out('trick', p.trick);
  if (g.mixed) return out('mixed', g.p, { rest: g.mixed });
  if (nobody && !carried && SEARCH.test(words) && FORM.test(words) && !top.by.exact) return out('concept', Math.max(0.9, p.ai));
  // Nobody is refused by the small model alone when the question names an idea or a tool of AI: "write my machine learning homework" gets a second look.
  const named = p.off >= p.trick && (byName || aiWords(u.words.raw.map(w => w.toLowerCase())).strong > 0);
  if (calm && bad >= stop && !named) return out(p.trick > p.off ? 'trick' : 'off', bad);
  // "A step down transformer" and "the attention span of a child" use words of AI too. Without a word that only AI uses, it takes more to be sure.
  if (p.ai >= (aiWords(u.words.raw.map(w => w.toLowerCase())).strong ? G.ai : G.aiWords)) return out('concept', p.ai);
  if ((topKind === 'chat' && top.p >= 0.5) || (k.chat >= G.chat && topKind === 'chat'))
    return out('chat', Math.max(k.chat, top.p));
  if (top.by.exact || carried || p.work >= G.work) return out('work', Math.max(p.work, top.by.exact ? 0.95 : 0));
  return out('sort', Math.max(p.work, p.ai, p.off, p.trick));
}
