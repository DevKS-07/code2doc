import Parser from 'tree-sitter';

// eslint-disable-next-line @typescript-eslint/no-var-requires
let JS: any;
try { JS = require('tree-sitter-javascript'); } catch { JS = null; }

export function getJavaScriptParser(): Parser {
  const parser = new Parser();
  if (JS) parser.setLanguage(JS);
  return parser;
}
