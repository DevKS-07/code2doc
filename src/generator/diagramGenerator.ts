import { FullGraph } from '../types';
import { topologicalSort } from '../retriever/graphTraversal';
import { generateD3Html as generateD3HtmlTemplate } from '../output/templates/graphHtml';

export function generateMermaidDependencyDiagram(
  graph: FullGraph,
  options?: { fullGraph?: boolean },
): string {
  const allNodes = graph.dependency.nodes;
  const sorted = topologicalSort(graph);

  let nodes = sorted
    .map(id => allNodes.find(n => n.id === id))
    .filter(Boolean) as typeof allNodes;

  const trimmed = !options?.fullGraph && nodes.length > 50;
  if (trimmed) nodes = nodes.slice(0, 50);

  const nodeSet = new Set(nodes.map(n => n.id));
  const edges = graph.dependency.edges.filter(
    e => nodeSet.has(e.from) && nodeSet.has(e.to),
  );

  // Group by top-level directory
  const dirGroups = new Map<string, string[]>();
  for (const node of nodes) {
    const dir = node.id.includes('/') ? node.id.split('/')[0] : '(root)';
    dirGroups.set(dir, [...(dirGroups.get(dir) ?? []), node.id]);
  }

  const lines = ['# Dependency Graph', ''];
  if (trimmed) {
    lines.push(`> Showing 50 of ${allNodes.length} nodes. Use \`--full-graph\` for the complete diagram.`, '');
  }
  lines.push('```mermaid', 'graph TD');

  for (const [dir, ids] of [...dirGroups.entries()].sort()) {
    lines.push(`  subgraph ${mermaidId(dir)}`);
    for (const id of ids) lines.push(`    ${mermaidId(id)}["${id}"]`);
    lines.push('  end');
  }

  for (const edge of edges) {
    lines.push(`  ${mermaidId(edge.from)} --> ${mermaidId(edge.to)}`);
  }

  lines.push('```');
  return lines.join('\n');
}

export function generateMermaidCallDiagram(graph: FullGraph): string {
  const lines = ['# Call Graph', '', '```mermaid', 'graph LR'];
  for (const [caller, callees] of Object.entries(graph.calls)) {
    for (const callee of callees) {
      lines.push(`  ${mermaidId(caller)} --> ${mermaidId(callee)}`);
    }
  }
  lines.push('```');
  return lines.join('\n');
}

export function generateMermaidArchitectureDiagram(graph: FullGraph): string {
  // Aggregate nodes and edges at the directory level
  const nodeDir = new Map<string, string>();
  for (const node of graph.dependency.nodes) {
    const dir = node.id.includes('/') ? node.id.split('/')[0] : '(root)';
    nodeDir.set(node.id, dir);
  }

  const dirFileCounts = new Map<string, number>();
  for (const [, dir] of nodeDir) {
    dirFileCounts.set(dir, (dirFileCounts.get(dir) ?? 0) + 1);
  }

  // Unique directory-level edges (avoid duplicates)
  const dirEdges = new Set<string>();
  for (const edge of graph.dependency.edges) {
    const fromDir = nodeDir.get(edge.from);
    const toDir = nodeDir.get(edge.to);
    if (fromDir && toDir && fromDir !== toDir) {
      dirEdges.add(`${fromDir}→${toDir}`);
    }
  }

  const lines = ['# Architecture Diagram', '', '```mermaid', 'graph TD'];
  for (const [dir, count] of [...dirFileCounts.entries()].sort()) {
    lines.push(`  ${mermaidId(dir)}["${dir} (${count} file${count === 1 ? '' : 's'})"]`);
  }
  for (const edgeKey of dirEdges) {
    const [from, to] = edgeKey.split('→');
    lines.push(`  ${mermaidId(from)} --> ${mermaidId(to)}`);
  }
  lines.push('```');
  return lines.join('\n');
}

export function generateD3Html(
  graph: FullGraph,
  options?: { fullGraph?: boolean },
): string {
  return generateD3HtmlTemplate(graph, options);
}

// Sanitize an arbitrary id (usually a file path) into a valid Mermaid node id.
// Appending a short deterministic hash keeps it injective, so ids that differ
// only by punctuation (e.g. `src/a.ts` vs `src-a.ts`) don't collapse into one
// node. The id isn't displayed — the node label carries the readable path.
function mermaidId(raw: string): string {
  return `${raw.replace(/[^a-zA-Z0-9]/g, '_')}_${djb2(raw).toString(36)}`;
}

function djb2(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) >>> 0; // hash * 33 + c, unsigned
  }
  return hash;
}
