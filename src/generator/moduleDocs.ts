import * as path from 'path';
import { ParsedFile, ModuleDoc } from '../types';
import { LLMProvider } from '../llm/types';
import { safeComplete } from '../llm/safeComplete';
import { RetrievedContext } from '../retriever/contextBuilder';
import { buildModulePrompt } from '../llm/prompts/modulePrompt';
import { generateFunctionDocs } from './functionDocs';
import { analyzeModule } from '../analyzer/moduleAnalyzer';
import { analyzeFile } from '../analyzer/fileAnalyzer';

export async function generateModuleDoc(
  parsed: ParsedFile,
  context: RetrievedContext,
  llm: LLMProvider,
  includePrivate = false,
): Promise<ModuleDoc> {
  const prompt = buildModulePrompt(parsed, context);
  const response = await safeComplete(llm, { prompt });

  const fileAnalysis = analyzeFile(parsed);
  const moduleAnalysis = analyzeModule(parsed, fileAnalysis);

  const fnDocs = await generateFunctionDocs(
    parsed.functions,
    parsed.rawSource,
    context,
    llm,
    includePrivate,
  );

  return {
    filePath: parsed.filePath,
    name: path.basename(parsed.filePath),
    responsibility: response.text,
    dependencies: context.dependencies,
    exports: parsed.exports.map(e => e.name),
    role: moduleAnalysis.role,
    functions: fnDocs,
  };
}
