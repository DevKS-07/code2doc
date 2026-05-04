import * as fs from 'fs';
import { getJavaScriptParser } from './languageHandlers/javascript';
import { getTypeScriptParser } from './languageHandlers/typescript';

export type SupportedLanguage = 'javascript' | 'typescript';

export function detectLanguage(filePath: string): SupportedLanguage {
  if (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) return 'typescript';
  return 'javascript';
}

export function parseSource(source: string, language: SupportedLanguage) {
  const parser = language === 'typescript' ? getTypeScriptParser() : getJavaScriptParser();
  return parser.parse(source);
}

export function parseFile(filePath: string) {
  const source = fs.readFileSync(filePath, 'utf-8');
  const language = detectLanguage(filePath);
  const tree = parseSource(source, language);
  return { tree, source, language };
}
