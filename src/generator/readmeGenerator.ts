import { ModuleDoc, RepoDoc } from '../types';
import { LLMProvider } from '../llm/types';
import { buildRepoPrompt } from '../llm/prompts/repoPrompt';

export async function generateRepoDoc(
  moduleDocs: ModuleDoc[],
  repoName: string,
  llm: LLMProvider
): Promise<RepoDoc> {
  const summaries: Record<string, string> = {};
  for (const mod of moduleDocs) summaries[mod.name] = mod.responsibility;

  const prompt = buildRepoPrompt(moduleDocs.map(m => m.name), summaries);
  const response = await llm.complete({ prompt });

  return {
    name: repoName,
    overview: response.text,
    architecture: '',
    keyModules: moduleDocs.slice(0, 10),
    generatedAt: new Date().toISOString(),
  };
}
