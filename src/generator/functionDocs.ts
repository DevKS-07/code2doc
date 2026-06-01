import { FunctionNode, FunctionDoc, ParamNode } from '../types';
import { LLMProvider } from '../llm/types';
import { safeComplete } from '../llm/safeComplete';
import { RetrievedContext } from '../retriever/contextBuilder';
import { buildFunctionPrompt } from '../llm/prompts/functionPrompt';
import { extractJsDoc } from '../analyzer/jsdocParser';

const ABBREV: Record<string, string> = {
  id: 'ID', url: 'URL', uri: 'URI', dir: 'directory', fn: 'function',
  cb: 'callback', ctx: 'context', cfg: 'config', opts: 'options',
  idx: 'index', len: 'length', str: 'string', num: 'number',
  obj: 'object', arr: 'array', el: 'element', ref: 'reference',
  msg: 'message', err: 'error', res: 'result', req: 'request',
  val: 'value', buf: 'buffer', src: 'source', dst: 'destination',
};

function inferParamDescription(param: ParamNode): string {
  if (param.destructured) {
    const fields = parseDestructuredFields(param.name);
    return fields.length
      ? `An object with ${fields.map(f => `\`${f}\``).join(', ')}.`
      : 'A destructured parameter.';
  }
  if (param.rest) return 'Additional arguments.';

  // Strip leading underscores (ignored/placeholder params); skip single-char
  // names like `a`, `x`, `e` — "The a." is noise, so leave them undescribed.
  const base = param.name.replace(/^_+/, '');
  if (base.length <= 1) return '';

  const words = base
    .replace(/([A-Z])/g, ' $1') // camelCase → spaced
    .replace(/_/g, ' ') // snake_case → spaced
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const expanded = words.map(w => ABBREV[w] ?? w);
  return `The ${expanded.join(' ')}.`;
}

// Extract field identifiers from a destructured param's source text,
// e.g. "{ a, b: x, c = 1 }" → ["a", "b", "c"].
function parseDestructuredFields(name: string): string[] {
  const inner = name.replace(/^[{[]/, '').replace(/[}\]]$/, '');
  return inner
    .split(',')
    .map(s => s.trim().split(/[:=]/)[0].trim().replace(/^\.\.\./, ''))
    .filter(s => /^[A-Za-z_$][\w$]*$/.test(s));
}

function inferReturnDescription(fnName: string, returnType?: string): string {
  if (!returnType || returnType === 'void' || returnType === 'Promise<void>') return '';
  const lower = fnName.toLowerCase();
  const suffix = fnName.replace(/^(get|fetch|load|list|find|create|build|make|compute|calculate)/i, '');
  const readable = suffix
    .replace(/([A-Z])/g, ' $1')
    .trim()
    .toLowerCase();

  // Drive array detection off the return TYPE, not a trailing "s" in the name
  // (which mislabels singular nouns like getStatus/getAddress as arrays).
  const isArray = /\[\]\s*$|^(readonly\s+)?(Array|ReadonlyArray)\s*</.test(returnType);
  if (isArray) {
    return `An array of ${readable || 'items'}.`;
  }
  if (/^(is|has|can|should|will)/.test(lower)) {
    return `True if the ${readable || fnName}, false otherwise.`;
  }
  if (/^(get|fetch|load|read|create|build|make|compute|calculate)/.test(lower)) {
    return `The ${readable || 'result'}.`;
  }
  return '';
}

export async function generateFunctionDoc(
  fn: FunctionNode,
  rawSource: string,
  context: RetrievedContext,
  llm: LLMProvider,
): Promise<FunctionDoc> {
  const prompt = buildFunctionPrompt(fn, context);
  const response = await safeComplete(llm, { prompt });
  const jsDoc = extractJsDoc(rawSource, fn.startLine);

  return {
    name: fn.name,
    filePath: fn.filePath,
    description: jsDoc.description || response.text,
    params: fn.params.map(p => ({
      name: p.name,
      type: p.type ?? 'unknown',
      description: jsDoc.params[p.name] || inferParamDescription(p),
      optional: p.optional,
    })),
    returnType: fn.returnType ?? 'void',
    returnDescription: jsDoc.returns || inferReturnDescription(fn.name, fn.returnType),
    dependencies: context.dependencies,
    isAsync: fn.isAsync,
    example: jsDoc.example || undefined,
  };
}

export async function generateFunctionDocs(
  functions: FunctionNode[],
  rawSource: string,
  context: RetrievedContext,
  llm: LLMProvider,
  includePrivate = false,
): Promise<FunctionDoc[]> {
  let targets = includePrivate ? functions : functions.filter(f => f.isExported);
  // Script-style files with no public API (e.g. CLI entry points): document the
  // internal functions rather than emitting an empty Functions section.
  if (targets.length === 0 && functions.length > 0) targets = functions;
  const docs: FunctionDoc[] = [];
  for (const fn of targets) {
    docs.push(await generateFunctionDoc(fn, rawSource, context, llm));
  }
  return docs;
}
