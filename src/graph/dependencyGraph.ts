import * as path from 'path';
import { DependencyGraph, GraphNode, GraphEdge, ParsedFile } from '../types';

export function buildDependencyGraph(parsedFiles: ParsedFile[], rootDir: string): DependencyGraph {
  const nodes: GraphNode[] = parsedFiles.map(f => ({
    id: path.relative(rootDir, f.filePath),
    label: path.basename(f.filePath),
    type: 'file',
    filePath: f.filePath,
  }));

  const edges: GraphEdge[] = [];
  for (const file of parsedFiles) {
    const fromId = path.relative(rootDir, file.filePath);
    for (const imp of file.imports) {
      const toId = resolveImport(imp.source, file.filePath, rootDir, parsedFiles);
      if (toId) edges.push({ from: fromId, to: toId, type: 'imports' });
    }
  }

  return { nodes, edges };
}

function resolveImport(
  source: string,
  fromFile: string,
  rootDir: string,
  parsedFiles: ParsedFile[]
): string | null {
  if (!source.startsWith('.')) return null;

  const dir = path.dirname(fromFile);
  const resolved = path.resolve(dir, source);
  const candidates = [
    resolved,
    `${resolved}.ts`, `${resolved}.tsx`,
    `${resolved}.js`, `${resolved}.jsx`,
    `${resolved}/index.ts`, `${resolved}/index.js`,
  ];

  for (const candidate of candidates) {
    const rel = path.relative(rootDir, candidate).replace(/\\/g, '/');
    if (parsedFiles.some(f => path.relative(rootDir, f.filePath).replace(/\\/g, '/') === rel)) {
      return rel;
    }
  }

  return null;
}
