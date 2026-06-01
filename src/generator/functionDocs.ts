import { FunctionNode, FunctionDoc } from '../types';
import { LLMProvider } from '../llm/types';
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

function inferParamDescription(name: string): string {
  // Split camelCase into words
  const words = name
    .replace(/([A-Z])/g, ' $1')
    .trim()
    .toLowerCase()
    .split(/\s+/);
  const expanded = words.map(w => ABBREV[w] ?? w);
  return `The ${expanded.join(' ')}.`;
}

function inferReturnDescription(fnName: string, returnType?: string): string {
  if (!returnType || returnType === 'void' || returnType === 'Promise<void>') return '';
  const lower = fnName.toLowerCase();
  const suffix = fnName.replace(/^(get|fetch|load|list|find|create|build|make|compute|calculate)/i, '');
  const readable = suffix
    .replace(/([A-Z])/g, ' $1')
    .trim()
    .toLowerCase();

  if (/^(is|has|can|should|will)/.test(lower)) {
    return `True if the ${readable || fnName}, false otherwise.`;
  }
  if (/^(list|find|get.*s$|fetch.*s$)/.test(lower) || (returnType ?? '').includes('[]')) {
    return `An array of ${readable || 'results'}.`;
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
  const response = await llm.complete({ prompt });
  const jsDoc = extractJsDoc(rawSource, fn.startLine);

  return {
    name: fn.name,
    filePath: fn.filePath,
    description: jsDoc.description || response.text,
    params: fn.params.map(p => ({
      name: p.name,
      type: p.type ?? 'unknown',
      description: jsDoc.params[p.name] || inferParamDescription(p.name),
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
  const targets = includePrivate ? functions : functions.filter(f => f.isExported);
  const docs: FunctionDoc[] = [];
  for (const fn of targets) {
    docs.push(await generateFunctionDoc(fn, rawSource, context, llm));
  }
  return docs;
}
