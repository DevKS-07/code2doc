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

    const exports = extractExports(ast, source);
    const exportedNames = new Set(exports.map(e => e.name));

    const functions = extractFunctions(ast, filePath, source);
    const classes = extractClasses(ast, filePath, source);

    for (const fn of functions) fn.isExported = exportedNames.has(fn.name);
    for (const cls of classes) cls.isExported = exportedNames.has(cls.name);

    return {
      filePath,
      language,
      functions,
      classes,
      imports: extractImports(ast, source),
      exports,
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
