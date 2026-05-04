import { ParsedFile, ModuleDoc } from '../types';
import { LLMProvider } from '../llm/types';
import { RetrievedContext } from '../retriever/contextBuilder';
import { buildModulePrompt } from '../llm/prompts/modulePrompt';
import { generateFunctionDocs } from './functionDocs';

export async function generateModuleDoc(
  parsed: ParsedFile,
  context: RetrievedContext,
  llm: LLMProvider,
  includePrivate = false
): Promise<ModuleDoc> {
  const prompt = buildModulePrompt(parsed, context);
  const response = await llm.complete({ prompt });
  const fnDocs = await generateFunctionDocs(parsed.functions, context, llm, includePrivate);

  return {
    filePath: parsed.filePath,
    name: parsed.filePath,
    responsibility: response.text,
    dependencies: context.dependencies,
    exports: parsed.exports.map(e => e.name),
    role: '',
    functions: fnDocs,
  };
}
