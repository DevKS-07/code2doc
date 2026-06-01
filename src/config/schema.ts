// TypeScript interfaces for the application configuration object (AppConfig).
// configLoader.ts merges three sources — defaultConfig, code2doc.config.json,
// and environment variables — into a single AppConfig that is passed through
// the entire pipeline via PipelineContext. Adding a new config option means
// extending one of these interfaces and updating defaultConfig.ts to match.
export interface LLMConfig {
  provider: 'openai' | 'anthropic' | 'local' | 'mock';
  model: string;
  apiKey?: string;
  baseUrl?: string;
  maxTokens?: number;
  temperature?: number;
}

export interface OutputConfig {
  dir: string;
  format: 'markdown' | 'html' | 'json';
  includePrivate: boolean;
  fullGraph: boolean;
}

export interface SemanticConfig {
  dir: string;
  embeddings: boolean;
}

export interface AppConfig {
  llm: LLMConfig;
  output: OutputConfig;
  semantic: SemanticConfig;
  include: string[];
  exclude: string[];
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}
