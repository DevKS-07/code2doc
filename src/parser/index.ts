import { ParsedFile } from '../types';
import { parseFile } from './treeSitter';
import { extractFunctions } from './extractors/functions';
import { extractClasses } from './extractors/classes';
import { extractImports } from './extractors/imports';
import { extractExports } from './extractors/exports';
import { logger } from '../utils/logger';

export async function parseSourceFile(filePath: string): Promise<ParsedFile | null> {
  try {
    const { tree, source, language } = parseFile(filePath);
    const ast = tree.rootNode;

    return {
      filePath,
      language,
      functions: extractFunctions(ast, filePath, source),
      classes: extractClasses(ast, filePath, source),
      imports: extractImports(ast, source),
      exports: extractExports(ast, source),
      rawSource: source,
    };
  } catch (err) {
    logger.warn(`Failed to parse ${filePath}: ${(err as Error).message}`);
    return null;
  }
}

export async function parseFiles(filePaths: string[]): Promise<ParsedFile[]> {
  const results: ParsedFile[] = [];
  for (const fp of filePaths) {
    const parsed = await parseSourceFile(fp);
    if (parsed) results.push(parsed);
  }
  return results;
}
