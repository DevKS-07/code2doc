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
    const meta = readJsonFile<SemanticMetadata>(this.metaPath);
    if (!meta) return null;
    if (meta.version !== INDEX_VERSION) {
      logger.warn(
        `Semantic index version mismatch (found v${meta.version}, expected v${INDEX_VERSION}). Run 'code2doc init' to rebuild.`,
      );
      return null;
    }
    return meta;
  }

  updateMetadata(updates: Partial<SemanticMetadata>): void {
    // Use raw read (no version check) so we don't double-warn and always
    // write a valid version field even when migrating a stale index.
    const existing = readJsonFile<SemanticMetadata>(this.metaPath) ?? ({} as SemanticMetadata);
    writeJsonFile(this.metaPath, {
      ...existing,
      ...updates,
      version: INDEX_VERSION,
      updatedAt: new Date().toISOString(),
    });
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

  getChangedFiles(currentHashes: Record<string, string>): {
    added: string[];
    modified: string[];
    deleted: string[];
  } {
    const meta = this.loadMetadata();
    if (!meta) {
      return { added: Object.keys(currentHashes), modified: [], deleted: [] };
    }
    const stored = meta.fileHashes;
    const added = Object.keys(currentHashes).filter(fp => !(fp in stored));
    const modified = Object.keys(currentHashes).filter(
      fp => fp in stored && stored[fp] !== currentHashes[fp],
    );
    const deleted = Object.keys(stored).filter(fp => !(fp in currentHashes));
    return { added, modified, deleted };
  }
}
