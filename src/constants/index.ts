// App-wide constants shared across every layer. Centralising them here means
// file names, supported extensions, and version strings have a single source
// of truth — changing SEMANTIC_FILES.GRAPH here updates both the writer that
// saves it and the loader that reads it, without touching either file directly.
export const SEMANTIC_DIR = '.semantic';

export const SEMANTIC_FILES = {
  GRAPH: 'graph.json',
  EMBEDDINGS: 'embeddings.json',
  SUMMARIES: 'summaries.json',
  METADATA: 'metadata.json',
} as const;

export const SUPPORTED_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx'] as const;

export const DEFAULT_OUTPUT_DIR = './docs';
export const VERSION = '0.1.0';
export const INDEX_VERSION = '1';

export const LOG_LEVELS = {
  DEBUG: 'debug',
  INFO: 'info',
  WARN: 'warn',
  ERROR: 'error',
} as const;
