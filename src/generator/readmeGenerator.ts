import * as path from 'path';
import { ModuleDoc, RepoDoc, ParsedFile, FullGraph } from '../types';
import { LLMProvider } from '../llm/types';
import { safeComplete } from '../llm/safeComplete';
import { buildRepoPrompt } from '../llm/prompts/repoPrompt';

export async function generateRepoDoc(
  moduleDocs: ModuleDoc[],
  repoName: string,
  graph: FullGraph,
  parsedFiles: ParsedFile[],
  rootDir: string,
  llm: LLMProvider,
): Promise<RepoDoc> {
  const summaries: Record<string, string> = {};
  for (const mod of moduleDocs) summaries[mod.name] = mod.responsibility;

  const prompt = buildRepoPrompt(moduleDocs.map(m => m.name), summaries);
  const response = await safeComplete(llm, { prompt });

  const fileTree = buildFileTree(parsedFiles, rootDir);
  const stats = computeStats(parsedFiles);
  const entryPoints = findEntryPoints(graph);
  const leaves = findLeafModules(graph);
  const architecture = buildArchitectureNarrative(parsedFiles, rootDir, graph);

  // A fully cyclic import graph has neither acyclic entry points nor leaves;
  // say so explicitly rather than rendering a bare "None detected" for both.
  const cyclic =
    entryPoints.length === 0 && leaves.length === 0 && graph.dependency.nodes.length > 0;

  return {
    name: repoName,
    overview: response.text,
    architecture: [
      architecture,
      '',
      '## Project Tree',
      '',
      '```',
      fileTree,
      '```',
      '',
      '## Statistics',
      '',
      `- **Files:** ${stats.fileCount}`,
      `- **Functions:** ${stats.functionCount}`,
      `- **Classes:** ${stats.classCount}`,
      `- **Lines of code:** ${stats.linesOfCode}`,
      '',
      '## Entry Points',
      '',
      entryPoints.length
        ? entryPoints.map(e => `- \`${e}\``).join('\n')
        : cyclic
          ? '- None — all modules participate in import cycles.'
          : '- None detected',
      '',
      '## Leaf Modules',
      '',
      leaves.length
        ? leaves.map(l => `- \`${l}\``).join('\n')
        : cyclic
          ? '- None — all modules participate in import cycles.'
          : '- None detected',
    ].join('\n'),
    keyModules: moduleDocs.slice(0, 10),
    generatedAt: new Date().toISOString(),
  };
}

interface TreeNode {
  dirs: Map<string, TreeNode>;
  files: string[];
}

// Build a full-depth ASCII directory tree that mirrors the real source layout
// (the same structure moduleDocPath preserves). Directories are listed before
// files at each level, both sorted alphabetically.
function buildFileTree(parsedFiles: ParsedFile[], rootDir: string): string {
  const root: TreeNode = { dirs: new Map(), files: [] };

  for (const f of parsedFiles) {
    const rel = path.relative(rootDir, f.filePath).replace(/\\/g, '/');
    const parts = rel.split('/');
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const dir = parts[i];
      if (!node.dirs.has(dir)) node.dirs.set(dir, { dirs: new Map(), files: [] });
      node = node.dirs.get(dir)!;
    }
    node.files.push(parts[parts.length - 1]);
  }

  const lines: string[] = [];
  renderTree(root, '', lines);
  return lines.join('\n');
}

function renderTree(node: TreeNode, prefix: string, lines: string[]): void {
  const entries: Array<{ name: string; child?: TreeNode }> = [
    ...[...node.dirs.keys()].sort().map(name => ({ name: `${name}/`, child: node.dirs.get(name)! })),
    ...[...node.files].sort().map(name => ({ name })),
  ];

  entries.forEach((entry, i) => {
    const isLast = i === entries.length - 1;
    lines.push(`${prefix}${isLast ? '└── ' : '├── '}${entry.name}`);
    if (entry.child) {
      renderTree(entry.child, `${prefix}${isLast ? '    ' : '│   '}`, lines);
    }
  });
}

function computeStats(parsedFiles: ParsedFile[]) {
  return {
    fileCount: parsedFiles.length,
    functionCount: parsedFiles.reduce((s, f) => s + f.functions.length, 0),
    classCount: parsedFiles.reduce((s, f) => s + f.classes.length, 0),
    linesOfCode: parsedFiles.reduce((s, f) => s + f.rawSource.split('\n').length, 0),
  };
}

function findEntryPoints(graph: FullGraph): string[] {
  const incoming = new Set(graph.dependency.edges.map(e => e.to));
  return graph.dependency.nodes
    .filter(n => !incoming.has(n.id))
    .map(n => n.id);
}

function findLeafModules(graph: FullGraph): string[] {
  const outgoing = new Set(graph.dependency.edges.map(e => e.from));
  return graph.dependency.nodes
    .filter(n => !outgoing.has(n.id))
    .map(n => n.id);
}

function buildArchitectureNarrative(parsedFiles: ParsedFile[], rootDir: string, graph: FullGraph): string {
  const dirCounts = new Map<string, number>();
  for (const f of parsedFiles) {
    const rel = path.relative(rootDir, f.filePath).replace(/\\/g, '/');
    const top = rel.includes('/') ? rel.split('/')[0] : '(root)';
    dirCounts.set(top, (dirCounts.get(top) ?? 0) + 1);
  }

  const lines: string[] = [];
  lines.push(`This codebase contains **${parsedFiles.length} files** organised across **${dirCounts.size} top-level ${dirCounts.size === 1 ? 'directory' : 'directories'}**.`);
  lines.push('');

  for (const [dir, count] of [...dirCounts.entries()].sort()) {
    lines.push(`- **\`${dir}/\`** — ${count} file${count === 1 ? '' : 's'}`);
  }

  const edgeCount = graph.dependency.edges.length;
  if (edgeCount > 0) {
    lines.push('');
    lines.push(`The dependency graph has **${graph.dependency.nodes.length} nodes** and **${edgeCount} edges**.`);
  }

  return lines.join('\n');
}
