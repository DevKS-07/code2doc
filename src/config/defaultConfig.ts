// Baseline configuration values used when no config file or env var is present.
// The mock LLM provider is the default so the tool works out-of-the-box without
// any API key. configLoader.ts spreads this object first, then applies file
// config, then env var overrides, so every field here acts as a documented
// fallback rather than a hidden assumption buried in business logic.
import { AppConfig } from './schema';

export const defaultConfig: AppConfig = {
  llm: {
    provider: 'mock',
    model: 'mock',
    maxTokens: 2048,
    temperature: 0.2,
  },
  output: {
    dir: './docs',
    format: 'markdown',
    includePrivate: false,
    fullGraph: false,
  },
  semantic: {
    dir: './.semantic',
    embeddings: false,
  },
  include: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
  exclude: ['node_modules/**', 'dist/**', '**/*.test.*', '**/*.spec.*'],
  logLevel: 'info',
};
