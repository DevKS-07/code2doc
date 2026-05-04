import { FullGraph } from '../types';

export function getDirectDependencies(graph: FullGraph, fileId: string): string[] {
  return graph.dependency.edges
    .filter(e => e.from === fileId && e.type === 'imports')
    .map(e => e.to);
}

export function getCallees(graph: FullGraph, functionName: string): string[] {
  return graph.calls[functionName] ?? [];
}

export function getCallers(graph: FullGraph, functionName: string): string[] {
  return Object.entries(graph.calls)
    .filter(([, callees]) => callees.includes(functionName))
    .map(([caller]) => caller);
}

export function bfsNeighbors(graph: FullGraph, startId: string, depth = 2): string[] {
  const visited = new Set<string>([startId]);
  let frontier = [startId];

  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const node of frontier) {
      for (const neighbor of getDirectDependencies(graph, node)) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          next.push(neighbor);
        }
      }
    }
    frontier = next;
  }

  visited.delete(startId);
  return [...visited];
}
