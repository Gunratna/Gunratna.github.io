"""Turns openly licensed guides into small passages, each with its page, its heading path and its licence.
Reads only .md and .rst files that were taken out of the official packages on PyPI. python3 -I chunk.py SRC OUT"""
import re, sys, json, os, hashlib
SRC, OUT = sys.argv[1], sys.argv[2]
SK = 'linear_model naive_bayes mixture clustering calibration preprocessing grid_search impute neighbors learning_curve feature_selection feature_extraction svm decomposition sgd model_evaluation outlier_detection neural_networks_supervised semi_supervised tree ensemble cross_validation permutation_importance classification_threshold lda_qda multiclass'.split()
VL = 'design/prefix_caching features/automatic_prefix_caching features/disagg_prefill features/lora features/structured_outputs features/tool_calling features/reasoning_outputs features/quantization/README features/quantization/formats features/quantization/quantized_kvcache features/context_extension features/watermarking configuration/optimization configuration/conserving_memory serving/parallelism_scaling serving/expert_parallel_deployment serving/context_parallel_deployment'.split()
MC = 'get-started/index servers/tools servers/resources servers/prompts servers/structured-output handlers/elicitation handlers/sampling-and-roots client/index run/authorization'.split()
OA = 'agents handoffs guardrails tracing multi_agent human_in_the_loop tools sessions/index context streaming'.split()
def ragas():
    b = os.path.join(SRC, 'ragas/docs/concepts')
    return [os.path.relpath(os.path.join(d, f), os.path.join(SRC, 'ragas/docs'))[:-3] for d, _, fs in os.walk(b) for f in fs if f.endswith('.md')]
BOOKS = [
 ('scikit-learn', 'scikit-learn guide', 'BSD-3-Clause', [(f'doc/modules/{n}.rst', f'https://scikit-learn.org/stable/modules/{n}.html') for n in SK]),
 ('vllm', 'vLLM docs', 'Apache-2.0', [(f'docs/{n}.md', 'https://docs.vllm.ai/en/latest/' + (n[:-6] if n.endswith('README') else n + '.html')) for n in VL]),
 ('ragas', 'Ragas docs', 'Apache-2.0', [(f'docs/{n}.md', 'https://docs.ragas.io/en/stable/' + re.sub(r'index$', '', n + ('' if n.endswith('index') else '/'))) for n in ragas()]),
 ('mcp', 'MCP Python SDK docs', 'MIT', [(f'docs/{n}.md', 'https://py.sdk.modelcontextprotocol.io/' + re.sub(r'index/$', '', n + '/')) for n in MC]),
 ('openai-agents', 'OpenAI Agents SDK docs', 'MIT', [(f'docs/{n}.md', 'https://openai.github.io/openai-agents-python/' + re.sub(r'index/$', '', n + '/')) for n in OA])]
def plain(t):
    t = re.sub(r':\w+(?::\w+)?:`~?([^`<]+?)(?:\s*<[^`>]*>)?`', lambda m: m.group(1).split('.')[-1] if re.match(r'^[\w.]+$', m.group(1)) and '.' in m.group(1) else m.group(1), t)
    t = re.sub(r'`([^`<]+?)\s*<[^`>]*>`_{1,2}', r'\1', t); t = re.sub(r'!?\[([^\]]*)\]\([^)]*\)(\{[^}]*\})?', r'\1', t); t = re.sub(r'\[([^\]]*)\]\[[^\]]*\]', r'\1', t)
    t = re.sub(r'\[#?[\w-]+\]_?', '', t); t = re.sub(r'`{1,2}([^`]*)`{1,2}_{0,2}', r'\1', t); t = re.sub(r'\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*', lambda m: m.group(1) or m.group(2), t)
    t = re.sub(r'<[^>]+>', '', t); t = re.sub(r'\|(\w+)\|', '', t); t = re.sub(r'\s*\((?:see |e\.g\.,? |i\.e\.,? )?(?:\w*[a-z][A-Z]\w*|\w+_\w+)(?:(?:,| and| or) (?:\w*[a-z][A-Z]\w*|\w+_\w+))*(?: class(?:es)?| functions?| parameters?)?\)', '', t); t = re.sub(r'\\\((.*?)\\\)|\$([^$]+)\$', ' ', t); t = re.sub(r'(,| and|;)? (see|described in|based on|introduced in|following|proposed by|proposed in)( also)?( the (seminal )?(work|paper|article))?( of| by| in)?\s*(?=[.;,])', '', t); return re.sub(r'\s+', ' ', t).replace(' ,', ',').replace(' .', '.').strip()
def rst(text):
    L = text.split('\n'); marks = []; path = []; buf = []; i = 0
    def flush():
        nonlocal buf
        if buf: yield [p for p in path], ' '.join(buf)
        buf = []
    while i < len(L):
        l = L[i]; n = L[i + 1] if i + 1 < len(L) else ''
        if l.strip() and re.match(r'^([=\-~^"\'.*+])\1{2,}\s*$', n) and len(n.strip()) >= len(l.strip()) - 2 and not l.startswith(' '):
            yield from flush(); c = n[0] + ('over' if i and re.match(r'^([=\-~^"\'.*+])\1{2,}\s*$', L[i - 1]) else '')
            if c not in marks: marks.append(c)
            d = marks.index(c); path = path[:d] + [plain(l)]; i += 2; continue
        if re.match(r'^([=\-~^])\1{2,}\s*$', l): i += 1; continue
        if re.match(r'^\s*\.\. ', l) or l.strip() == '..':
            keep = re.match(r'^\s*\.\. (note|tip|warning|topic|dropdown)::\s*(.*)', l); yield from flush(); ind = len(l) - len(l.lstrip()); i += 1
            if keep: continue
            while i < len(L) and (not L[i].strip() or len(L[i]) - len(L[i].lstrip()) > ind): i += 1
            continue
        if l.strip().startswith(('>>>', '...')) or re.match(r'^\s*:[\w ]+:(\s|$)', l) or '::' in l and l.rstrip().endswith('::') and len(l) < 6: yield from flush(); i += 1; continue
        if not l.strip(): yield from flush(); i += 1; continue
        if l.rstrip().endswith('::'):
            buf.append(l.strip()[:-1]); yield from flush(); i += 1
            while i < len(L) and (not L[i].strip() or L[i].startswith(' ')): i += 1
            continue
        if re.match(r'^\s*[*-] ', l): yield from flush(); l = re.sub(r'^\s*[*-] ', '', l)
        buf.append(l.strip()); i += 1
    yield from flush()
def md(text):
    text = re.sub(r'^---\n.*?\n---\n', '', text, flags=re.S); path = []; buf = []; code = False
    for l in text.split('\n') + ['']:
        if re.match(r'^\s*(```|~~~)', l): code = not code; buf and (yield [*path], ' '.join(buf)); buf = []; continue
        if code: continue
        h = re.match(r'^(#{1,4}) (.+)', l)
        if h:
            if buf: yield [*path], ' '.join(buf); buf = []
            path = path[:len(h.group(1)) - 1] + [plain(h.group(2))]; continue
        if not l.strip() or re.match(r'^\s*(\||<|!!!|===|\?\?\?|--8<--|\{%|\$\$|\[\^)', l):
            if buf: yield [*path], ' '.join(buf); buf = []
            continue
        if re.match(r'^\s*([*-]|\d+\.) ', l):
            if buf: yield [*path], ' '.join(buf); buf = []
            l = re.sub(r'^\s*([*-]|\d+\.) ', '', l)
        buf.append(l.strip())
SKIP = re.compile(r'(changelog|references?$|installation|api reference|example usage|usage$|examples?$|parameters)', re.I)
def good(t): return len(t.split()) >= 6 and sum(c.isalpha() or c.isspace() for c in t) / len(t) > .86 and not re.search(r'\\\w+|https?://|\bimport \w+|--\w|[{}]|see also|click here|\bTODO\b', t)
rows, seen = [], set()
for book, name, lic, pages in BOOKS:
    for file, url in pages:
        f = os.path.join(SRC, book, file)
        if not os.path.exists(f): print('missing', f); continue
        text = open(f, encoding='utf8').read(); run = None; here = []
        def shut():
            global run
            if run: run['text'] = re.sub(r'(^|(?<=[.!?]) )[^.!?]*:$', '', run['text']).strip()
            if run and 32 <= len(run['text'].split()): here.append(run)
            run = None
        for path, t in (rst if f.endswith('.rst') else md)(text):
            t = plain(t); path = [re.sub(r'^\d+(\.\d+)*\.?\s*', '', p) for p in path if p]
            if not good(t) or path and SKIP.search(path[-1]) or any(re.match(r'(examples?|how it.s calculated|sample)\b', p, re.I) for p in path): continue
            t = t if t[-1] in '.!?:' else t.rstrip(';,') + '.'
            if run and (run['path'] != path or len(run['text'].split()) + len(t.split()) > 135): shut()
            if len(t.split()) > 170: t = ' '.join(re.split(r'(?<=[.!?]) ', t)[:6])
            if run: run['text'] += ' ' + t
            else: run = {'path': path, 'text': t}
        shut()
        for r in here:
            k = hashlib.sha1(r['text'].encode()).hexdigest()[:10]
            if k in seen: continue
            seen.add(k); rows.append({'id': f'{book[:2]}-{k}', 'title': r['path'][-1] if r['path'] else name, 'path': r['path'], 'text': r['text'], 'url': url, 'source': name, 'licence': lic})
# Passages full of code names help nobody who asks about an idea.
codey = lambda t: sum(bool(re.search(r'_|[a-z][A-Z]|\(\)|\w\.\w|=', w)) for w in t.split()) / len(t.split())
rows = [r for r in rows if codey(r['text']) <= .06 and not re.search(r'[Mm]igrat|Troubleshoot|Prerequis|deprecated', ' '.join(r['path']))]
for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'notes.jsonl')):
    n = json.loads(l); rows.append({'id': 'nt-' + hashlib.sha1(n['text'].encode()).hexdigest()[:10], 'title': n['title'], 'path': [n['topic'], n['title']], 'text': n['text'], 'url': n['url'], 'source': n['source'], 'licence': n['licence'], 'ours': True})
json.dump(rows, open(OUT, 'w'), ensure_ascii=False, indent=0)
import collections; print(len(rows), collections.Counter(r['source'] for r in rows), sum(len(r['text']) for r in rows) // 1000, 'KB')
