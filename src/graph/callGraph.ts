import { CallGraph, ParsedFile } from '../types';

export function buildCallGraph(parsedFiles: ParsedFile[]): CallGraph {
  const allNames = new Set(parsedFiles.flatMap(f => f.functions.map(fn => fn.name)));
  const graph: CallGraph = {};

  for (const file of parsedFiles) {
    for (const fn of file.functions) {
      if (!fn.name) continue;
      // Heuristic: scan raw source of the function body for known function names
      const body = fn.body ?? '';
      const callees = [...allNames].filter(name => name !== fn.name && body.includes(`${name}(`));
      graph[fn.name] = callees;
    }
  }

  return graph;
}
