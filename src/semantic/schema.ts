import { ModuleDoc } from '../types';

export interface SemanticMetadata {
  version: string;
  createdAt: string;
  updatedAt: string;
  rootDir: string;
  fileHashes: Record<string, string>;
  totalFiles: number;
}

export interface SemanticSummaries {
  functions: Record<string, string>;
  modules: Record<string, string>;
  repo?: string;
  moduleDocs?: Record<string, ModuleDoc>;
}

export interface SemanticEmbeddings {
  vectors: Record<string, number[]>;
  model: string;
}
