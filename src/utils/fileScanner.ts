import fg from 'fast-glob';
import * as path from 'path';
import { SUPPORTED_EXTENSIONS } from '../constants';

export interface ScanResult {
  files: string[];
  total: number;
}

export async function scanFiles(
  rootDir: string,
  include: string[] = ['**/*.ts', '**/*.js'],
  exclude: string[] = ['node_modules/**', 'dist/**']
): Promise<ScanResult> {
  const files = await fg(include, {
    cwd: rootDir,
    absolute: true,
    ignore: exclude,
  });

  const supported = files.filter(f =>
    SUPPORTED_EXTENSIONS.some(ext => f.endsWith(ext))
  );

  return { files: supported, total: supported.length };
}

export function getRelativePath(filePath: string, rootDir: string): string {
  return path.relative(rootDir, filePath);
}
