import * as path from 'path';
import * as fs from 'fs';
import { FullGraph } from '../types';
import { SemanticMetadata, SemanticSummaries } from './schema';
import { loadGraph } from './loaders/loadGraph';
import { loadSummaries } from './loaders/loadSummaries';
import { saveGraph } from './writers/saveGraph';
import { saveSummaries } from './writers/saveSummaries';
import { readJsonFile, writeJsonFile, ensureDir } from '../utils/helpers';
import { SEMANTIC_FILES, INDEX_VERSION } from '../constants';
import { logger } from '../utils/logger';

export class IndexManager {
  private readonly metaPath: string;

  constructor(private readonly semanticDir: string) {
    this.metaPath = path.join(semanticDir, SEMANTIC_FILES.METADATA);
  }

  exists(): boolean {
    return fs.existsSync(this.metaPath);
  }

  init(rootDir: string): void {
    ensureDir(this.semanticDir);
    const meta: SemanticMetadata = {
      version: INDEX_VERSION,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      rootDir,
      fileHashes: {},
      totalFiles: 0,
    };
    writeJsonFile(this.metaPath, meta);
    logger.success(`Semantic index initialized at ${this.semanticDir}`);
  }

  loadMetadata(): SemanticMetadata | null {
    return readJsonFile<SemanticMetadata>(this.metaPath);
  }

  updateMetadata(updates: Partial<SemanticMetadata>): void {
    const existing = this.loadMetadata() ?? ({} as SemanticMetadata);
    writeJsonFile(this.metaPath, { ...existing, ...updates, updatedAt: new Date().toISOString() });
  }

  saveGraph(graph: FullGraph): void {
    saveGraph(this.semanticDir, graph);
  }

  loadGraph(): FullGraph | null {
    return loadGraph(this.semanticDir);
  }

  saveSummaries(summaries: SemanticSummaries): void {
    saveSummaries(this.semanticDir, summaries);
  }

  loadSummaries(): SemanticSummaries | null {
    return loadSummaries(this.semanticDir);
  }

  getChangedFiles(currentHashes: Record<string, string>): string[] {
    const meta = this.loadMetadata();
    if (!meta) return Object.keys(currentHashes);
    return Object.entries(currentHashes)
      .filter(([fp, hash]) => meta.fileHashes[fp] !== hash)
      .map(([fp]) => fp);
  }
}
