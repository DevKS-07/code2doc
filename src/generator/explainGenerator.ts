import { FullGraph, ExplainOutput } from '../types';
import { SemanticSummaries } from '../semantic/schema';
import { LLMProvider } from '../llm/types';
import { safeComplete } from '../llm/safeComplete';

export async function generateExplain(
  graph: FullGraph,
  summaries: SemanticSummaries,
  llm: LLMProvider
): Promise<ExplainOutput> {
  const moduleList = Object.keys(summaries.modules).slice(0, 15).join(', ');
  const summarySnippets = Object.entries(summaries.modules)
    .slice(0, 10)
    .map(([mod, s]) => `- ${mod}: ${s.split('\n')[0]}`)
    .join('\n');

  const prompt = `Given the following modules and their summaries, explain this codebase.

Modules: ${moduleList || 'none indexed yet'}
${summarySnippets}

Respond with:
1. System purpose (1-2 sentences)
2. How key modules interact
3. The main data flow through the system`;

  const response = await safeComplete(llm, { prompt });

  // Nodes with no incoming edges are likely entry points
  const incomingTargets = new Set(graph.dependency.edges.map(e => e.to));
  const entryPoints = graph.dependency.nodes
    .filter(n => !incomingTargets.has(n.id))
    .map(n => n.id)
    .slice(0, 5);

  return {
    purpose: response.text,
    moduleInteractions: '',
    dataFlow: '',
    entryPoints,
  };
}
