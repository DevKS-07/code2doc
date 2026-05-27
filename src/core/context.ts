import { AppConfig } from '../config/schema';
import { ParsedFile, FullGraph } from '../types';
import { SemanticSummaries } from '../semantic/schema';
import { IndexManager } from '../semantic/indexManager';
import { LLMProvider } from '../llm/types';
import { OutputWriter } from '../output/writer';

export interface PipelineContext {
  config: AppConfig;
  rootDir: string;
  parsedFiles: ParsedFile[];
  graph: FullGraph | null;
  summaries: SemanticSummaries | null;
  indexManager: IndexManager;
  llm: LLMProvider;
  writer: OutputWriter;
}

export function createContext(
  config: AppConfig,
  rootDir: string,
  llm: LLMProvider
): PipelineContext {
  return {
    config,
    rootDir,
    parsedFiles: [],
    graph: null,
    summaries: null,
    indexManager: new IndexManager(config.semantic.dir),
    llm,
    writer: new OutputWriter(config.output.dir, config.output.format, rootDir),
  };
}
