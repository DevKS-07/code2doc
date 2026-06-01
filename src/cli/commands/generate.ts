import * as path from 'path';
import { loadConfig } from '../../config/configLoader';
import { createLLMProvider } from '../../llm/client';
import { createContext } from '../../core/context';
import { runGeneratePipeline } from '../../core/pipeline';
import { logger } from '../../utils/logger';

export async function generateCommand(options: {
  dir?: string;
  provider?: string;
  format?: string;
  fullGraph?: boolean;
}): Promise<void> {
  const rootDir = path.resolve(options.dir ?? process.cwd());
  const config = loadConfig(rootDir);

  if (options.provider) config.llm.provider = options.provider as typeof config.llm.provider;
  if (options.format) config.output.format = options.format as typeof config.output.format;
  if (options.fullGraph) config.output.fullGraph = true;

  logger.setLevel(config.logLevel);
  logger.info(`Generating documentation for ${rootDir}`);

  const llm = createLLMProvider(config.llm);
  const ctx = createContext(config, rootDir, llm);

  await runGeneratePipeline(ctx);
}
