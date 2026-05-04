import { FullGraph } from '../types';

export function generateMermaidDependencyDiagram(graph: FullGraph): string {
  const lines = ['# Dependency Graph', '', '```mermaid', 'graph TD'];
  for (const edge of graph.dependency.edges) {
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

function mermaidId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '_');
}
