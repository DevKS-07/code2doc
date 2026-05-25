import * as path from 'path';
import { FullGraph, ParsedFile } from '../types';
import { buildFullGraph } from '../graph/graphBuilder';

export interface FileDiff {
  added: string[];
  modified: string[];
  deleted: string[];
}

export interface DiffResult {
  reparse: string[];     // relative paths — files that were re-parsed (added + modified)
  redocument: string[];  // relative paths — need LLM call (reparse + dirty importers)
  unchanged: string[];   // relative paths — skip both parse and LLM
  updatedGraph: FullGraph;
}

export function computeDiff(
  existingGraph: FullGraph | null,
  changed: FileDiff,
  freshlyParsed: ParsedFile[],
  rootDir: string,
): DiffResult {
  const changedSet = new Set([...changed.added, ...changed.modified]);
  const deletedSet = new Set(changed.deleted);
  const allChangedSet = new Set([...changedSet, ...deletedSet]);

  const reparse = [...changedSet];

  // First run — no existing graph
  if (!existingGraph) {
    const updatedGraph = buildFullGraph(freshlyParsed, rootDir);
    return { reparse, redocument: reparse, unchanged: [], updatedGraph };
  }

  const updatedGraph = mergeGraph(existingGraph, freshlyParsed, allChangedSet, rootDir);

  const dirtyImporters = propagateDirty(updatedGraph, allChangedSet);
  const redocumentSet = new Set([...reparse, ...dirtyImporters]);

  const unchanged = existingGraph.dependency.nodes
    .map(n => n.id)
    .filter(id => !allChangedSet.has(id) && !redocumentSet.has(id));

  return {
    reparse,
    redocument: [...redocumentSet],
    unchanged,
    updatedGraph,
  };
}

// ─── Graph merge ──────────────────────────────────────────────────────────────

function mergeGraph(
  existing: FullGraph,
  freshlyParsed: ParsedFile[],
  allChangedRelPaths: Set<string>,
  rootDir: string,
): FullGraph {
  const fresh = buildFullGraph(freshlyParsed, rootDir);

  const keptNodes = existing.dependency.nodes.filter(
    n => !allChangedRelPaths.has(n.id),
  );
  const keptEdges = existing.dependency.edges.filter(
    e => !allChangedRelPaths.has(e.from),
  );
  const keptCalls = Object.fromEntries(
    Object.entries(existing.calls).filter(([k]) => !allChangedRelPaths.has(k)),
  );

  return {
    dependency: {
      nodes: [...keptNodes, ...fresh.dependency.nodes],
      edges: [...keptEdges, ...fresh.dependency.edges],
    },
    calls: { ...keptCalls, ...fresh.calls },
    createdAt: existing.createdAt,
    version: existing.version,
  };
}

// ─── Dirty-bit propagation ────────────────────────────────────────────────────
// BFS upward through import edges: any file that imports a changed file
// gets its summary marked as stale (needs re-documentation).

function propagateDirty(graph: FullGraph, seedRelPaths: Set<string>): string[] {
  const reverseAdj = new Map<string, string[]>();
  for (const edge of graph.dependency.edges) {
    if (edge.type === 'imports') {
      if (!reverseAdj.has(edge.to)) reverseAdj.set(edge.to, []);
      reverseAdj.get(edge.to)!.push(edge.from);
    }
  }

  const dirty = new Set<string>();
  const queue = [...seedRelPaths];
  while (queue.length) {
    const current = queue.shift()!;
    for (const importer of reverseAdj.get(current) ?? []) {
      if (!dirty.has(importer) && !seedRelPaths.has(importer)) {
        dirty.add(importer);
        queue.push(importer);
      }
    }
  }
  return [...dirty];
}
