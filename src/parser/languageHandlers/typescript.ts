import Parser from 'tree-sitter';

// eslint-disable-next-line @typescript-eslint/no-var-requires
let TS: any;
try {
  const pkg = require('tree-sitter-typescript');
  TS = pkg.typescript ?? pkg;
} catch { TS = null; }

export function getTypeScriptParser(): Parser {
  const parser = new Parser();
  if (TS) parser.setLanguage(TS);
  return parser;
}
