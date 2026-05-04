// Resolves the final AppConfig by merging three layers in priority order:
//   1. defaultConfig (lowest) — safe fallbacks, no API keys required
//   2. ai-doc-gen.config.json in the target directory — project-level settings
//   3. Environment variables (highest) — CI/CD overrides and secrets
// Every CLI command calls loadConfig() at startup and passes the result into
// createContext(), which distributes it to every layer of the pipeline.
import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';
import { AppConfig } from './schema';
import { defaultConfig } from './defaultConfig';

dotenv.config();

const CONFIG_FILE = 'ai-doc-gen.config.json';

export function loadConfig(cwd: string = process.cwd()): AppConfig {
  const configPath = path.join(cwd, CONFIG_FILE);
  let fileConfig: Partial<AppConfig> = {};

  if (fs.existsSync(configPath)) {
    const raw = fs.readFileSync(configPath, 'utf-8');
    fileConfig = JSON.parse(raw) as Partial<AppConfig>;
  }

  const llmOverride: Partial<AppConfig['llm']> = {};

  if (process.env.LLM_PROVIDER) {
    llmOverride.provider = process.env.LLM_PROVIDER as AppConfig['llm']['provider'];
  }
  if (process.env.LLM_MODEL) {
    llmOverride.model = process.env.LLM_MODEL;
  }
  if (process.env.OPENAI_API_KEY) {
    llmOverride.apiKey = process.env.OPENAI_API_KEY;
  }
  if (process.env.ANTHROPIC_API_KEY) {
    llmOverride.apiKey = process.env.ANTHROPIC_API_KEY;
  }
  if (process.env.LOCAL_LLM_BASE_URL) {
    llmOverride.baseUrl = process.env.LOCAL_LLM_BASE_URL;
  }

  return {
    ...defaultConfig,
    ...fileConfig,
    llm: { ...defaultConfig.llm, ...fileConfig.llm, ...llmOverride },
    output: { ...defaultConfig.output, ...fileConfig.output },
    semantic: { ...defaultConfig.semantic, ...fileConfig.semantic },
    logLevel: (process.env.LOG_LEVEL as AppConfig['logLevel']) ?? fileConfig.logLevel ?? defaultConfig.logLevel,
  };
}
