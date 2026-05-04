import * as path from 'path';
import { ensureDir } from '../utils/helpers';

export function buildOutputStructure(outputDir: string): void {
  ensureDir(outputDir);
  ensureDir(path.join(outputDir, 'modules'));
  ensureDir(path.join(outputDir, 'functions'));
  ensureDir(path.join(outputDir, 'diagrams'));
}

export function moduleDocPath(outputDir: string, filePath: string, ext = '.md'): string {
  const base = filePath.replace(/[/\\:]/g, '_').replace(/\.(ts|tsx|js|jsx)$/, '');
  return path.join(outputDir, 'modules', `${base}${ext}`);
}

export function diagramPath(outputDir: string, name: string): string {
  return path.join(outputDir, 'diagrams', `${name}.md`);
}
