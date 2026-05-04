import { ParsedFile, FullGraph } from '../types';
import { buildDependencyGraph } from './dependencyGraph';
import { buildCallGraph } from './callGraph';
import { INDEX_VERSION } from '../constants';

export function buildFullGraph(parsedFiles: ParsedFile[], rootDir: string): FullGraph {
  return {
    dependency: buildDependencyGraph(parsedFiles, rootDir),
    calls: buildCallGraph(parsedFiles),
    createdAt: new Date().toISOString(),
    version: INDEX_VERSION,
  };
}
