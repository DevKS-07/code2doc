export interface JsDocInfo {
  description: string;
  params: Record<string, string>;
  returns: string;
  example: string;
}

const EMPTY: JsDocInfo = { description: '', params: {}, returns: '', example: '' };

export function extractJsDoc(rawSource: string, startLine: number): JsDocInfo {
  const lines = rawSource.split('\n');
  const idx = startLine - 2; // 0-indexed line just before the declaration

  if (idx < 0) return { ...EMPTY };

  // Walk backward past blank lines to find end of a comment block
  let end = idx;
  while (end >= 0 && lines[end].trim() === '') end--;

  if (end < 0 || !lines[end].trim().endsWith('*/')) return { ...EMPTY };

  // Walk backward to find the opening /**
  let start = end;
  while (start >= 0 && !lines[start].trim().startsWith('/**')) start--;

  if (start < 0) return { ...EMPTY };

  // Strip delimiters and leading " * " from each line
  const commentLines = lines.slice(start, end + 1).map(l => {
    const trimmed = l.trim();
    if (trimmed === '/**' || trimmed === '*/') return '';
    if (trimmed.startsWith('* ')) return trimmed.slice(2);
    if (trimmed === '*') return '';
    if (trimmed.startsWith('/**')) return trimmed.slice(3).trim();
    return trimmed;
  });

  const raw = commentLines.join('\n').trim();
  return parseTaggedComment(raw);
}

function parseTaggedComment(raw: string): JsDocInfo {
  const result: JsDocInfo = { description: '', params: {}, returns: '', example: '' };

  // Split into blocks at @ tags
  const tagSplit = raw.split(/\n(?=@)/);

  // First element is description only if it doesn't start with a tag itself
  let tagStart = 0;
  if (!tagSplit[0].trimStart().startsWith('@')) {
    result.description = tagSplit[0].trim();
    tagStart = 1;
  }

  for (let i = tagStart; i < tagSplit.length; i++) {
    const block = tagSplit[i].trim();

    if (block.startsWith('@param')) {
      // @param {type} name description  OR  @param name description
      const withoutTag = block.slice(6).trim();
      const withoutType = withoutTag.startsWith('{')
        ? withoutTag.slice(withoutTag.indexOf('}') + 1).trim()
        : withoutTag;
      const spaceIdx = withoutType.search(/\s/);
      if (spaceIdx !== -1) {
        const name = withoutType.slice(0, spaceIdx).replace(/^\[|\]$/g, ''); // strip [] for optional
        const desc = withoutType.slice(spaceIdx + 1).trim();
        result.params[name] = desc;
      }
    } else if (block.startsWith('@returns') || block.startsWith('@return')) {
      const withoutTag = block.startsWith('@returns')
        ? block.slice(8).trim()
        : block.slice(7).trim();
      result.returns = withoutTag.startsWith('{')
        ? withoutTag.slice(withoutTag.indexOf('}') + 1).trim()
        : withoutTag;
    } else if (block.startsWith('@example')) {
      result.example = block.slice(8).trim();
    }
  }

  return result;
}
