import { ParsedFile } from '../types';

export type CodePattern =
  | 'singleton'
  | 'factory'
  | 'observer'
  | 'middleware'
  | 'repository'
  | 'service';

export function detectPatterns(parsed: ParsedFile): CodePattern[] {
  const patterns: CodePattern[] = [];
  const src = parsed.rawSource.toLowerCase();

  if (src.includes('instance') && src.includes('static')) patterns.push('singleton');
  if (parsed.functions.some(f => f.name.toLowerCase().startsWith('create'))) patterns.push('factory');
  if (src.includes('subscribe') || src.includes('emit') || src.includes('on(')) patterns.push('observer');
  if (src.includes('next(') && parsed.functions.some(f => f.params.length === 3)) patterns.push('middleware');
  if (parsed.functions.some(f => ['findById', 'findAll', 'save', 'delete'].includes(f.name))) patterns.push('repository');
  if (parsed.classes.some(c => c.name.toLowerCase().endsWith('service'))) patterns.push('service');

  return patterns;
}
