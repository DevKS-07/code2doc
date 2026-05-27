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

// Kahn's algorithm on the reversed graph: returns file IDs sorted from
// most-depended-upon (pure leaf dependencies) to entry points. If A imports B,
// B appears before A. Cycles are appended at the end without throwing.
export function topologicalSort(graph: FullGraph): string[] {
  const nodeIds = graph.dependency.nodes.map(n => n.id);

  // In the reversed graph (dep → importer), in-degree of a node =
  // number of files it imports (its own dependency count).
  const inDegree = new Map<string, number>(nodeIds.map(id => [id, 0]));
  const reverseAdj = new Map<string, string[]>(nodeIds.map(id => [id, []]));

  for (const edge of graph.dependency.edges) {
    if (edge.type !== 'imports') continue;
    // edge.from imports edge.to → reversed: edge.to → edge.from
    inDegree.set(edge.from, (inDegree.get(edge.from) ?? 0) + 1);
    reverseAdj.get(edge.to)?.push(edge.from);
  }

  // Nodes with no dependencies (in-degree 0 in reversed graph) come first.
  const queue = nodeIds.filter(id => (inDegree.get(id) ?? 0) === 0);
  const result: string[] = [];

  while (queue.length > 0) {
    const node = queue.shift()!;
    result.push(node);
    for (const importer of reverseAdj.get(node) ?? []) {
      const newDeg = (inDegree.get(importer) ?? 1) - 1;
      inDegree.set(importer, newDeg);
      if (newDeg === 0) queue.push(importer);
    }
  }

  // Append any nodes still stuck in cycles (graceful degradation).
  const resultSet = new Set(result);
  for (const id of nodeIds) {
    if (!resultSet.has(id)) result.push(id);
  }

  return result;
}
