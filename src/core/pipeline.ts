import * as path from 'path';
import { PipelineContext } from './context';
import { scanFiles } from '../utils/fileScanner';
import { buildRelativeHashMap } from '../utils/hash';
import { parseFiles } from '../parser';
import { buildFullGraph } from '../graph/graphBuilder';
import { buildContext as buildRetrieverContext } from '../retriever/contextBuilder';
import { topologicalSort } from '../retriever/graphTraversal';
import { generateModuleDoc } from '../generator/moduleDocs';
import { generateRepoDoc } from '../generator/readmeGenerator';
import {
  generateMermaidDependencyDiagram,
  generateMermaidCallDiagram,
  generateMermaidArchitectureDiagram,
  generateD3Html,
} from '../generator/diagramGenerator';
import { generateExplain } from '../generator/explainGenerator';
import { runTask } from './taskRunner';
import { logger } from '../utils/logger';
import { ModuleDoc, ParsedFile } from '../types';
import { computeDiff } from '../semantic/diffEngine';

export async function runGeneratePipeline(ctx: PipelineContext): Promise<void> {
  const { files, total } = await runTask('Scanning files', () =>
    scanFiles(ctx.rootDir, ctx.config.include, ctx.config.exclude),
  );
  logger.info(`Found ${total} source files`);

  // ── Incremental change detection ──────────────────────────────────────────
  const currentHashes = buildRelativeHashMap(files, ctx.rootDir);
  const isFirstRun = !ctx.indexManager.exists();
  const changed = ctx.indexManager.getChangedFiles(currentHashes);
  const hasChanges =
    changed.added.length + changed.modified.length + changed.deleted.length > 0;

  if (!isFirstRun && !hasChanges) {
    logger.success('Nothing changed — docs are up to date.');
    return;
  }

  // ── Parse only what changed (full parse on first run) ────────────────────
  const filesToParse = isFirstRun
    ? files
    : files.filter(fp => {
        const rel = path.relative(ctx.rootDir, fp).replace(/\\/g, '/');
        return changed.added.includes(rel) || changed.modified.includes(rel);
      });

  const parsedFiles = await runTask('Parsing source files', () =>
    parseFiles(filesToParse),
  );
  ctx.parsedFiles = parsedFiles;
  logger.info(`Parsed ${parsedFiles.length} file(s)`);
  const skipped = filesToParse.length - parsedFiles.length;
  if (skipped > 0) logger.warn(`Skipped ${skipped} unparseable file(s)`);

  // ── Build / merge graph ───────────────────────────────────────────────────
  const existingGraph = ctx.indexManager.loadGraph();
  const diffResult = computeDiff(existingGraph, changed, parsedFiles, ctx.rootDir);
  ctx.graph = diffResult.updatedGraph;
  ctx.indexManager.saveGraph(diffResult.updatedGraph);
  ctx.indexManager.updateMetadata({ fileHashes: currentHashes, totalFiles: total });

  // ── Documentation generation ──────────────────────────────────────────────
  ctx.writer.init();

  const cachedSummaries = ctx.indexManager.loadSummaries();
  const cachedModuleDocs: Record<string, ModuleDoc> = cachedSummaries?.moduleDocs ?? {};
  const redocumentSet = new Set(diffResult.redocument);
  const emptySummaries = { functions: {}, modules: {} };

  // Sort parsedFiles in topological order so dependencies are documented first
  const sortedIds = topologicalSort(diffResult.updatedGraph);
  const idToParsed = new Map<string, ParsedFile>(
    parsedFiles.map(f => [path.relative(ctx.rootDir, f.filePath).replace(/\\/g, '/'), f]),
  );
  const sortedParsed: ParsedFile[] = [];
  for (const id of sortedIds) {
    const f = idToParsed.get(id);
    if (f) sortedParsed.push(f);
  }
  // Append any files not in the graph (edge case: parse but no graph node)
  for (const f of parsedFiles) {
    if (!sortedParsed.includes(f)) sortedParsed.push(f);
  }

  const freshModuleDocs: ModuleDoc[] = [];

  for (const parsed of sortedParsed) {
    const relPath = path.relative(ctx.rootDir, parsed.filePath).replace(/\\/g, '/');

    if (!redocumentSet.has(relPath) && cachedModuleDocs[relPath]) {
      freshModuleDocs.push(cachedModuleDocs[relPath]);
      ctx.writer.writeModuleDoc(cachedModuleDocs[relPath]);
      ctx.writer.writeFunctionAggregation(cachedModuleDocs[relPath]);
      continue;
    }

    const retrieverCtx = buildRetrieverContext(
      parsed.filePath,
      diffResult.updatedGraph,
      cachedSummaries ?? emptySummaries,
      parsedFiles,
    );
    const doc = await generateModuleDoc(
      parsed,
      retrieverCtx,
      ctx.llm,
      ctx.config.output.includePrivate,
    );
    ctx.writer.writeModuleDoc(doc);
    ctx.writer.writeFunctionAggregation(doc);
    freshModuleDocs.push(doc);
    cachedModuleDocs[relPath] = doc;
  }

  // Include cached docs for files not re-parsed (truly unchanged, not deleted)
  const deletedSet = new Set(changed.deleted);
  for (const [relPath, doc] of Object.entries(cachedModuleDocs)) {
    const alreadyIncluded = freshModuleDocs.some(
      d => path.relative(ctx.rootDir, d.filePath).replace(/\\/g, '/') === relPath,
    );
    if (!alreadyIncluded && !deletedSet.has(relPath)) {
      freshModuleDocs.push(doc);
    }
  }

  // Remove generated pages + cache entries for deleted source files
  for (const rel of changed.deleted) {
    ctx.writer.removeDocsForSource(rel);
    delete cachedModuleDocs[rel];
  }

  // Persist updated module doc cache
  ctx.indexManager.saveSummaries({
    ...(cachedSummaries ?? emptySummaries),
    moduleDocs: cachedModuleDocs,
  });

  // ── README + ARCHITECTURE + diagrams ─────────────────────────────────────
  const repoName = path.basename(ctx.rootDir);
  const repoDoc = await runTask('Generating README', () =>
    generateRepoDoc(freshModuleDocs, repoName, diffResult.updatedGraph, parsedFiles, ctx.rootDir, ctx.llm),
  );
  ctx.writer.writeRepoDoc(repoDoc);
  ctx.writer.writeArchitectureDoc(repoDoc.architecture);

  await runTask('Writing diagrams', async () => {
    const graphOptions = { fullGraph: ctx.config.output.fullGraph };
    ctx.writer.writeDiagram(
      'dependency-graph',
      generateMermaidDependencyDiagram(diffResult.updatedGraph, graphOptions),
    );
    ctx.writer.writeDiagram('call-graph', generateMermaidCallDiagram(diffResult.updatedGraph));
    ctx.writer.writeDiagram(
      'architecture',
      generateMermaidArchitectureDiagram(diffResult.updatedGraph),
    );
    ctx.writer.writeInteractiveGraph(
      'dependency-graph',
      generateD3Html(diffResult.updatedGraph, graphOptions),
    );
  });

  logger.success(`Documentation written to ${ctx.config.output.dir}`);
}

export async function runExplainPipeline(ctx: PipelineContext): Promise<void> {
  const graph = ctx.graph ?? ctx.indexManager.loadGraph();
  const summaries = ctx.summaries ?? ctx.indexManager.loadSummaries();

  if (!graph) {
    logger.error('No semantic index found. Run `code2doc generate` first.');
    process.exit(1);
  }

  const explain = await generateExplain(
    graph,
    summaries ?? { functions: {}, modules: {} },
    ctx.llm,
  );

  console.log('\n=== System Explanation ===\n');
  console.log(explain.purpose);
  if (explain.entryPoints.length) {
    console.log('\nEntry points:', explain.entryPoints.join(', '));
  }
  console.log();
}
