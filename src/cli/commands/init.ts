import * as path from 'path';
import { loadConfig } from '../../config/configLoader';
import { IndexManager } from '../../semantic/indexManager';
import { logger } from '../../utils/logger';

export async function initCommand(options: { dir?: string }): Promise<void> {
  const rootDir = path.resolve(options.dir ?? process.cwd());
  const config = loadConfig(rootDir);

  logger.setLevel(config.logLevel);
  logger.info(`Initializing CodeScribe AI for ${rootDir}`);

  const indexManager = new IndexManager(config.semantic.dir);

  if (indexManager.exists()) {
    logger.warn('Semantic index already exists — re-initializing.');
  }

  indexManager.init(rootDir);
  logger.info(`LLM provider : ${config.llm.provider} / ${config.llm.model}`);
  logger.info(`Output dir   : ${config.output.dir}`);
  logger.info(`Semantic dir : ${config.semantic.dir}`);
  logger.success('Run `ai-doc-gen generate` to generate documentation.');
}
