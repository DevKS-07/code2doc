import * as path from 'path';
import { loadConfig } from '../../config/configLoader';
import { IndexManager } from '../../semantic/indexManager';
import { generateMermaidDependencyDiagram, generateMermaidCallDiagram } from '../../generator/diagramGenerator';
import { OutputWriter } from '../../output/writer';
import { logger } from '../../utils/logger';

export async function graphCommand(options: { dir?: string; type?: string }): Promise<void> {
  const rootDir = path.resolve(options.dir ?? process.cwd());
  const config = loadConfig(rootDir);
  logger.setLevel(config.logLevel);

  const indexManager = new IndexManager(config.semantic.dir);
  const graph = indexManager.loadGraph();

  if (!graph) {
    logger.error('No semantic index found. Run `code2doc generate` first.');
    process.exit(1);
  }

  const type = options.type ?? 'dependency';
  const diagram = type === 'call'
    ? generateMermaidCallDiagram(graph)
    : generateMermaidDependencyDiagram(graph);

  console.log(diagram);

  const writer = new OutputWriter(config.output.dir, 'markdown', rootDir);
  writer.init();
  writer.writeDiagram(`${type}-graph`, diagram);
}
