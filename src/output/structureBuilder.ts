import * as path from 'path';
import { ensureDir } from '../utils/helpers';

export function buildOutputStructure(outputDir: string): void {
  ensureDir(outputDir);
  ensureDir(path.join(outputDir, 'modules'));
  ensureDir(path.join(outputDir, 'functions'));
  ensureDir(path.join(outputDir, 'diagrams'));
}

export function moduleDocPath(outputDir: string, filePath: string, rootDir: string, ext = '.md'): string {
  const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
  const withoutExt = rel.replace(/\.(ts|tsx|js|jsx)$/, '');
  return path.join(outputDir, 'modules', `${withoutExt}${ext}`);
}

export function functionDocPath(outputDir: string, filePath: string, rootDir: string, ext = '.md'): string {
  const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
  const withoutExt = rel.replace(/\.(ts|tsx|js|jsx)$/, '');
  return path.join(outputDir, 'functions', `${withoutExt}${ext}`);
}

export function architecturePath(outputDir: string, ext = '.md'): string {
  return path.join(outputDir, `ARCHITECTURE${ext}`);
}

export function diagramPath(outputDir: string, name: string): string {
  return path.join(outputDir, 'diagrams', `${name}.md`);
}
