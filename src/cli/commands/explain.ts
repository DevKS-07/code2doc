import * as path from 'path';
import { loadConfig } from '../../config/configLoader';
import { createLLMProvider } from '../../llm/client';
import { createContext } from '../../core/context';
import { runExplainPipeline } from '../../core/pipeline';
import { logger } from '../../utils/logger';

export async function explainCommand(options: { dir?: string }): Promise<void> {
  const rootDir = path.resolve(options.dir ?? process.cwd());
  const config = loadConfig(rootDir);

  logger.setLevel(config.logLevel);

  const llm = createLLMProvider(config.llm);
  const ctx = createContext(config, rootDir, llm);

  await runExplainPipeline(ctx);
}
