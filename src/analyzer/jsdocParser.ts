export interface JsDocInfo {
  description: string;
  params: Record<string, string>;
  returns: string;
  example: string;
}

const EMPTY: JsDocInfo = { description: '', params: {}, returns: '', example: '' };

// `startLine` is the parser's 0-indexed row of the declaration (tree-sitter's
// `node.startPosition.row`). The line directly above it is `startLine - 1`.
export function extractJsDoc(rawSource: string, startLine: number): JsDocInfo {
  const lines = rawSource.split('\n');
  let idx = startLine - 1; // 0-indexed line just above the declaration

  if (idx < 0) return { ...EMPTY };

  // Walk backward to the end of an attached JSDoc block. Tolerate decorator
  // lines between the comment and the declaration, and allow at most one blank
  // line of separation — more than that means no block is attached (avoids
  // misattributing a distant section-banner comment to this function).
  let blanks = 0;
  while (idx >= 0) {
    const t = lines[idx].trim();
    if (t === '') {
      if (++blanks > 1) return { ...EMPTY };
      idx--;
      continue;
    }
    if (t.startsWith('@')) {
      idx--; // decorator line, e.g. @Injectable()
      continue;
    }
    break;
  }

  if (idx < 0 || !lines[idx].trim().endsWith('*/')) return { ...EMPTY };
  const end = idx;

  // Walk backward to find the opening /**
  let start = end;
  while (start >= 0 && !lines[start].trim().startsWith('/**')) start--;

  if (start < 0) return { ...EMPTY };

  // Strip delimiters and leading " * " from each line
  const commentLines = lines.slice(start, end + 1).map(l => {
    const trimmed = l.trim();
    if (trimmed === '/**' || trimmed === '*/') return '';
    // Single-line block: /** Adds two numbers. */
    if (trimmed.startsWith('/**') && trimmed.endsWith('*/')) return trimmed.slice(3, -2).trim();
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
