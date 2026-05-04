// Output types produced by the generator layer (src/generator/) after the LLM
// has processed each code unit. These flow directly into the output layer
// (src/output/) which serialises them to Markdown, HTML, or JSON.
// FunctionDoc < ModuleDoc < RepoDoc forms the documentation hierarchy that
// mirrors the code hierarchy: function → file → repository.
export interface ParamDoc {
  name: string;
  type: string;
  description: string;
  optional: boolean;
}

export interface FunctionDoc {
  name: string;
  filePath: string;
  description: string;
  params: ParamDoc[];
  returnType: string;
  returnDescription: string;
  dependencies: string[];
  isAsync: boolean;
  example?: string;
}

export interface ModuleDoc {
  filePath: string;
  name: string;
  responsibility: string;
  dependencies: string[];
  exports: string[];
  role: string;
  functions: FunctionDoc[];
}

export interface RepoDoc {
  name: string;
  overview: string;
  architecture: string;
  keyModules: ModuleDoc[];
  generatedAt: string;
}

export interface ExplainOutput {
  purpose: string;
  moduleInteractions: string;
  dataFlow: string;
  entryPoints: string[];
}

export type OutputFormat = 'markdown' | 'html' | 'json';
