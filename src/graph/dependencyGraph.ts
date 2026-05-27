import * as path from 'path';
import { DependencyGraph, GraphNode, GraphEdge, ParsedFile } from '../types';
import { loadTsConfig, resolveImportSource } from './pathResolver';
import { logger } from '../utils/logger';

export function buildDependencyGraph(parsedFiles: ParsedFile[], rootDir: string): DependencyGraph {
  const tsConfig = loadTsConfig(rootDir);

  const knownFiles = new Set(
    parsedFiles.map(f => path.relative(rootDir, f.filePath).replace(/\\/g, '/')),
  );

  const nodes: GraphNode[] = parsedFiles.map(f => ({
    id: path.relative(rootDir, f.filePath).replace(/\\/g, '/'),
    label: path.basename(f.filePath),
    type: 'file',
    filePath: f.filePath,
  }));

  const edges: GraphEdge[] = [];
  for (const file of parsedFiles) {
    const fromId = path.relative(rootDir, file.filePath).replace(/\\/g, '/');
    for (const imp of file.imports) {
      const toId = resolveImportSource(imp.source, file.filePath, rootDir, knownFiles, tsConfig);
      if (toId) edges.push({ from: fromId, to: toId, type: 'imports' });
    }
  }

  const cycles = detectCycles(nodes, edges);
  for (const cycle of cycles) {
    logger.warn(`Circular dependency detected: ${cycle.join(' → ')}`);
  }

  return { nodes, edges };
}

// ─── Cycle detection ──────────────────────────────────────────────────────────
// DFS with three-color marking. Returns each cycle as an ordered list of node IDs.

function detectCycles(nodes: GraphNode[], edges: GraphEdge[]): string[][] {
  const adj = new Map<string, string[]>();
  for (const node of nodes) adj.set(node.id, []);
  for (const edge of edges) {
    if (edge.type === 'imports') adj.get(edge.from)?.push(edge.to);
  }

  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<string, number>(nodes.map(n => [n.id, WHITE]));
  const parent = new Map<string, string | null>();
  const cycles: string[][] = [];

  function dfs(node: string): void {
    color.set(node, GRAY);
    for (const neighbor of adj.get(node) ?? []) {
      if (color.get(neighbor) === GRAY) {
        // Reconstruct cycle path
        const cycle: string[] = [neighbor];
        let cur: string | null = node;
        while (cur && cur !== neighbor) {
          cycle.unshift(cur);
          cur = parent.get(cur) ?? null;
        }
        cycle.unshift(neighbor);
        cycles.push(cycle);
      } else if (color.get(neighbor) === WHITE) {
        parent.set(neighbor, node);
        dfs(neighbor);
      }
    }
    color.set(node, BLACK);
  }

  for (const node of nodes) {
    if (color.get(node.id) === WHITE) dfs(node.id);
  }

  return cycles;
}
