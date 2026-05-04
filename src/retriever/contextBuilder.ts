import { FullGraph, ParsedFile } from '../types';
import { SemanticSummaries } from '../semantic/schema';
import { getDirectDependencies, getCallees } from './graphTraversal';

export interface RetrievedContext {
  targetFile: string;
  dependencies: string[];
  summaries: Record<string, string>;
  relatedFunctions: string[];
}

export function buildContext(
  filePath: string,
  graph: FullGraph,
  summaries: SemanticSummaries,
  parsedFiles: ParsedFile[]
): RetrievedContext {
  const deps = getDirectDependencies(graph, filePath);
  const parsed = parsedFiles.find(f => f.filePath === filePath);

  const relatedFunctions: string[] = [];
  if (parsed) {
    for (const fn of parsed.functions) {
      relatedFunctions.push(...getCallees(graph, fn.name));
    }
  }

  const relevantSummaries: Record<string, string> = {};
  for (const dep of deps) {
    if (summaries.modules[dep]) relevantSummaries[dep] = summaries.modules[dep];
  }

  return {
    targetFile: filePath,
    dependencies: deps,
    summaries: relevantSummaries,
    relatedFunctions,
  };
}
