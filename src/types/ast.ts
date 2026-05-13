// AST node types produced by the parser layer (src/parser/).
// These are the raw structural facts extracted from source code — functions,
// classes, imports, and exports — before any analysis or documentation is
// generated. Every downstream layer (analyzer, graph, generator) operates on
// ParsedFile objects built from these interfaces.
export interface ParamNode {
  name: string;
  type?: string;
  optional: boolean;
  defaultValue?: string;
  rest?: boolean;
  destructured?: boolean;
}

export interface PropertyNode {
  name: string;
  type?: string;
  isStatic: boolean;
  visibility: 'public' | 'private' | 'protected';
}

export interface FunctionNode {
  name: string;
  params: ParamNode[];
  returnType?: string;
  body?: string;
  isAsync: boolean;
  isGenerator?: boolean;
  isExported: boolean;
  isStatic?: boolean;
  visibility?: 'public' | 'private' | 'protected';
  decorators?: string[];
  startLine: number;
  endLine: number;
  filePath: string;
}

export interface ClassNode {
  name: string;
  methods: FunctionNode[];
  properties: PropertyNode[];
  superClass?: string;
  interfaces?: string[];
  isAbstract?: boolean;
  isExported: boolean;
  startLine: number;
  endLine: number;
  filePath: string;
}

export interface ImportNode {
  source: string;
  specifiers: string[];
  isDefault: boolean;
  isNamespace: boolean;
  alias?: string;
  isTypeOnly?: boolean;
  isDynamic?: boolean;
}

export interface ExportNode {
  name: string;
  isDefault: boolean;
  kind: 'function' | 'class' | 'variable' | 'type';
  source?: string;
  isReExport?: boolean;
}

export interface ParsedFile {
  filePath: string;
  language: 'javascript' | 'typescript';
  functions: FunctionNode[];
  classes: ClassNode[];
  imports: ImportNode[];
  exports: ExportNode[];
  rawSource: string;
}
