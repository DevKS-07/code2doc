import * as path from "path";
import { PipelineContext } from "./context";
import { scanFiles } from "../utils/fileScanner";
import { buildFileHashMap } from "../utils/hash";
import { parseFiles } from "../parser";
import { buildFullGraph } from "../graph/graphBuilder";
import { buildContext as buildRetrieverContext } from "../retriever/contextBuilder";
import { generateModuleDoc } from "../generator/moduleDocs";
import { generateRepoDoc } from "../generator/readmeGenerator";
import {
  generateMermaidDependencyDiagram,
  generateMermaidCallDiagram,
} from "../generator/diagramGenerator";
import { generateExplain } from "../generator/explainGenerator";
import { runTask } from "./taskRunner";
import { logger } from "../utils/logger";
import { ModuleDoc } from "../types";

export async function runGeneratePipeline(ctx: PipelineContext): Promise<void> {
  const { files, total } = await runTask("Scanning files", () =>
    scanFiles(ctx.rootDir, ctx.config.include, ctx.config.exclude),
  );
  logger.info(`Found ${total} source files`);

  const parsedFiles = await runTask("Parsing source files", () =>
    parseFiles(files),
  );
  ctx.parsedFiles = parsedFiles;
  logger.info(`Parsed ${parsedFiles.length} files`);

  const graph = await runTask("Building graph", async () => {
    const g = buildFullGraph(parsedFiles, ctx.rootDir);
    ctx.indexManager.saveGraph(g);

    const hashes = buildFileHashMap(files);
    ctx.indexManager.updateMetadata({
      fileHashes: hashes,
      totalFiles: files.length,
    });

    return g;
  });
  ctx.graph = graph;

  ctx.writer.init();

  const emptySummaries = { functions: {}, modules: {} };
  const moduleDocs: ModuleDoc[] = []; // todo: Collect module docs to generate README later (NEED TO VERIFY THIS CHANGE)

  for (const parsed of parsedFiles) {
    const retrieverCtx = buildRetrieverContext(
      parsed.filePath,
      graph,
      ctx.summaries ?? emptySummaries,
      parsedFiles,
    );
    const doc = await generateModuleDoc(
      parsed,
      retrieverCtx,
      ctx.llm,
      ctx.config.output.includePrivate,
    );
    ctx.writer.writeModuleDoc(doc);
    moduleDocs.push(doc);
  }

  const repoName = path.basename(ctx.rootDir);
  const repoDoc = await runTask("Generating README", () =>
    generateRepoDoc(moduleDocs, repoName, ctx.llm),
  );
  ctx.writer.writeRepoDoc(repoDoc);

  await runTask("Writing diagrams", async () => {
    ctx.writer.writeDiagram(
      "dependency-graph",
      generateMermaidDependencyDiagram(graph),
    );
    ctx.writer.writeDiagram("call-graph", generateMermaidCallDiagram(graph));
  });

  logger.success(`Documentation written to ${ctx.config.output.dir}`);
}

export async function runExplainPipeline(ctx: PipelineContext): Promise<void> {
  const graph = ctx.graph ?? ctx.indexManager.loadGraph();
  const summaries = ctx.summaries ?? ctx.indexManager.loadSummaries();

  if (!graph) {
    logger.error("No semantic index found. Run `ai-doc-gen generate` first.");
    process.exit(1);
  }

  const explain = await generateExplain(
    graph,
    summaries ?? { functions: {}, modules: {} },
    ctx.llm,
  );

  console.log("\n=== System Explanation ===\n");
  console.log(explain.purpose);
  if (explain.entryPoints.length) {
    console.log("\nEntry points:", explain.entryPoints.join(", "));
  }
  console.log();
}
