// The same knowledge for other people's AI assistants. MCP is the common plug between assistants and tools: point Claude or any other client
// at /mcp and it can read the projects, search the guides and ask a question here. These tools only read, and none of them spends a model.
import { PASSAGES } from '../../engine/facts.js';
import { PROJECTS, LABEL } from '../../engine/topics.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const text = value => ({
  content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 1) }],
});
const about = project => PASSAGES.filter(p => p.about === project && p.kind === 'ask');

export const TOOLS = [
  {
    name: 'list_projects',
    description: "Gunratna Borkar's six work projects, with one sentence on each.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'read_project',
    description:
      'Everything the portfolio says about one project: what it does, how it works, the result and what it is built with.',
    inputSchema: { type: 'object', properties: { project: { type: 'string', enum: PROJECTS } }, required: ['project'] },
  },
  {
    name: 'ask',
    description:
      "Ask a question about Gunratna Borkar's work, or about an idea in AI. Answers come from the resume and from checked notes, never from a guess.",
    inputSchema: {
      type: 'object',
      properties: { question: { type: 'string', maxLength: 400 } },
      required: ['question'],
    },
  },
  {
    name: 'search_ai_guides',
    description: 'Search 1,227 short passages on AI from open guides. Every result has its page and its licence.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', maxLength: 200 }, count: { type: 'integer', minimum: 1, maximum: 8 } },
      required: ['query'],
    },
  },
].map(tool => ({ ...tool, annotations: { readOnlyHint: true, openWorldHint: false } }));

async function call(name, input, { answer, library }) {
  if (name === 'list_projects')
    return text(PROJECTS.map(id => ({ id, name: LABEL[id], what: about(id).find(p => p.ask === 'what')?.text })));
  if (name === 'read_project') {
    if (!PROJECTS.includes(input.project)) throw new Error(`Unknown project. Choose one of: ${PROJECTS.join(', ')}`);
    return text(
      about(input.project)
        .map(p => `${p.title}\n${p.text}`)
        .join('\n\n'),
    );
  }
  if (name === 'ask') {
    const a = await answer(String(input.question || '').slice(0, 400));
    return text(
      [a.title, a.text, ...(a.sources || []).map(s => `${s.source}: ${s.label}, ${s.url} (${s.licence})`)]
        .filter(Boolean)
        .join('\n\n'),
    );
  }
  if (name === 'search_ai_guides')
    return text(
      (await library())
        .search(String(input.query || '').slice(0, 200), Math.min(8, Math.max(1, input.count || 4)))
        .map(x => ({ title: x.title, text: x.text, page: x.page.url, source: x.page.source, licence: x.page.licence })),
    );
  throw new Error(`No tool called ${name}`);
}

// Streamable HTTP, the simple half of it: one JSON question in, one JSON answer out, nothing remembered between them.
export async function mcp(request, tools) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  let message;
  try {
    message = await request.json();
  } catch {
    return Response.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'That is not JSON' } },
      { status: 400 },
    );
  }
  const { id, method, params = {} } = message,
    ok = result => Response.json({ jsonrpc: '2.0', id, result }),
    no = (code, text) => Response.json({ jsonrpc: '2.0', id: id ?? null, error: { code, message: text } });
  if (id === undefined) return new Response(null, { status: 202 }); // a notification wants no answer
  if (method === 'initialize')
    return ok({
      protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
      capabilities: { tools: {} },
      serverInfo: { name: 'gunratna-portfolio', version: '1.0.0' },
      instructions:
        'Facts about the work of Gunratna Borkar, an AI engineer, and short sourced passages on ideas in AI.',
    });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: TOOLS });
  if (method === 'tools/call') {
    try {
      return ok(await call(params.name, params.arguments || {}, tools));
    } catch (e) {
      return ok({ ...text(e.message), isError: true });
    }
  }
  return no(-32601, `This server does not know ${method}`);
}
