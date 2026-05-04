import { FunctionNode } from '../../types';
import { RetrievedContext } from '../../retriever/contextBuilder';

export function buildFunctionPrompt(fn: FunctionNode, context: RetrievedContext): string {
  const params = fn.params.map(p => `  - ${p.name}${p.type ? ': ' + p.type : ''}${p.optional ? ' (optional)' : ''}`).join('\n') || '  none';

  return `You are a technical documentation writer. Generate concise, accurate JSDoc-style documentation for this function.

Function: ${fn.name}
File: ${fn.filePath}
Async: ${fn.isAsync}
Parameters:
${params}
${fn.returnType ? `Returns: ${fn.returnType}` : ''}
${context.dependencies.length ? `Related modules: ${context.dependencies.join(', ')}` : ''}

Respond with:
1. A one-sentence summary
2. A brief description of what the function does
3. Each parameter's purpose
4. The return value

Be factual and concise. Do not invent behavior.`;
}
