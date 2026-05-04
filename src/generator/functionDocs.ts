import { FunctionNode, FunctionDoc } from '../types';
import { LLMProvider } from '../llm/types';
import { RetrievedContext } from '../retriever/contextBuilder';
import { buildFunctionPrompt } from '../llm/prompts/functionPrompt';

export async function generateFunctionDoc(
  fn: FunctionNode,
  context: RetrievedContext,
  llm: LLMProvider
): Promise<FunctionDoc> {
  const prompt = buildFunctionPrompt(fn, context);
  const response = await llm.complete({ prompt });

  return {
    name: fn.name,
    filePath: fn.filePath,
    description: response.text,
    params: fn.params.map(p => ({
      name: p.name,
      type: p.type ?? 'unknown',
      description: '',
      optional: p.optional,
    })),
    returnType: fn.returnType ?? 'void',
    returnDescription: '',
    dependencies: context.dependencies,
    isAsync: fn.isAsync,
  };
}

export async function generateFunctionDocs(
  functions: FunctionNode[],
  context: RetrievedContext,
  llm: LLMProvider,
  includePrivate = false
): Promise<FunctionDoc[]> {
  const targets = includePrivate ? functions : functions.filter(f => f.isExported);
  const docs: FunctionDoc[] = [];
  for (const fn of targets) {
    docs.push(await generateFunctionDoc(fn, context, llm));
  }
  return docs;
}
