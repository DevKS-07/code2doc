import { ParsedFile } from '../types';

export interface FileAnalysis {
  filePath: string;
  complexity: number;
  linesOfCode: number;
  exportCount: number;
  importCount: number;
  patterns: string[];
}

export function analyzeFile(parsed: ParsedFile): FileAnalysis {
  const nonEmptyLines = parsed.rawSource
    .split('\n')
    .filter(l => l.trim() !== '' && !l.trim().startsWith('//') && !l.trim().startsWith('*'));

  return {
    filePath: parsed.filePath,
    complexity: parsed.functions.length + parsed.classes.length,
    linesOfCode: nonEmptyLines.length,
    exportCount: parsed.exports.length,
    importCount: parsed.imports.length,
    patterns: [],
  };
}
