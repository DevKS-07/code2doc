import * as path from 'path';
import { ModuleDoc, RepoDoc, ParsedFile, FullGraph } from '../types';
import { LLMProvider } from '../llm/types';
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
  const response = await llm.complete({ prompt });

  const fileTree = buildFileTree(parsedFiles, rootDir);
  const stats = computeStats(parsedFiles);
  const entryPoints = findEntryPoints(graph);
  const leaves = findLeafModules(graph);
  const architecture = buildArchitectureNarrative(parsedFiles, rootDir, graph);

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
        : '- None detected',
      '',
      '## Leaf Modules',
      '',
      leaves.length
        ? leaves.map(l => `- \`${l}\``).join('\n')
        : '- None detected',
    ].join('\n'),
    keyModules: moduleDocs.slice(0, 10),
    generatedAt: new Date().toISOString(),
  };
}

function buildFileTree(parsedFiles: ParsedFile[], rootDir: string): string {
  const roots = new Map<string, string[]>();

  for (const f of parsedFiles) {
    const rel = path.relative(rootDir, f.filePath).replace(/\\/g, '/');
    const parts = rel.split('/');
    if (parts.length === 1) {
      roots.set('', [...(roots.get('') ?? []), rel]);
    } else {
      const top = parts[0];
      roots.set(top, [...(roots.get(top) ?? []), rel]);
    }
  }

  const lines: string[] = [];
  const sortedTops = [...roots.keys()].sort();

  for (let ti = 0; ti < sortedTops.length; ti++) {
    const top = sortedTops[ti];
    const isLastTop = ti === sortedTops.length - 1;
    const files = roots.get(top)!.sort();

    if (top !== '') {
      lines.push(`${isLastTop ? '└──' : '├──'} ${top}/`);
    }

    for (let fi = 0; fi < files.length; fi++) {
      const isLastFile = fi === files.length - 1;
      const name = path.basename(files[fi]);
      const prefix = top === '' ? '' : isLastTop ? '    ' : '│   ';
      lines.push(`${prefix}${isLastFile ? '└──' : '├──'} ${name}`);
    }
  }

  return lines.join('\n');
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
