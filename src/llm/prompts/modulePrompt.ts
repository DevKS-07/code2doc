import { ParsedFile } from '../../types';
import { RetrievedContext } from '../../retriever/contextBuilder';

export function buildModulePrompt(parsed: ParsedFile, context: RetrievedContext): string {
  const fnNames = parsed.functions.map(f => f.name).join(', ') || 'none';
  const classNames = parsed.classes.map(c => c.name).join(', ') || 'none';
  const deps = context.dependencies.join(', ') || 'none';

  return `You are a technical documentation writer. Write a concise module-level summary for this file.

File: ${parsed.filePath}
Language: ${parsed.language}
Exported functions: ${fnNames}
Exported classes: ${classNames}
Imports from: ${deps}

Respond with two short paragraphs:
1. What this module is responsible for
2. Its role in the overall system and key exports

Be factual and concise. Do not invent behavior.`;
}
