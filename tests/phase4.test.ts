import { extractJsDoc } from '../src/analyzer/jsdocParser';
import { generateFunctionDoc, generateFunctionDocs } from '../src/generator/functionDocs';
import { generateModuleDoc } from '../src/generator/moduleDocs';
import { generateRepoDoc } from '../src/generator/readmeGenerator';
import {
  generateMermaidDependencyDiagram,
  generateMermaidArchitectureDiagram,
  generateD3Html,
} from '../src/generator/diagramGenerator';
import { functionDocPath, architecturePath } from '../src/output/structureBuilder';
import { ParsedFile, FullGraph, FunctionNode } from '../src/types';
import { LLMProvider } from '../src/llm/types';

// ─── Shared fixtures ───────────────────────────────────────────────────────────

const mockLlm: LLMProvider = {
  name: 'mock',
  complete: async () => ({ text: 'Generated description.' }),
};

const mockContext = {
  targetFile: '/root/src/a.ts',
  dependencies: [],
  summaries: {},
  relatedFunctions: [],
};

function makeGraph(nodes: string[], edges: Array<[string, string]> = []): FullGraph {
  return {
    dependency: {
      nodes: nodes.map(id => ({ id, label: id.split('/').pop() ?? id, type: 'file', filePath: id })),
      edges: edges.map(([from, to]) => ({ from, to, type: 'imports' })),
    },
    calls: {},
    createdAt: new Date().toISOString(),
    version: '1',
  };
}

function makeFile(filePath: string, overrides: Partial<ParsedFile> = {}): ParsedFile {
  return {
    filePath,
    language: 'typescript',
    functions: [],
    classes: [],
    imports: [],
    exports: [],
    rawSource: '',
    ...overrides,
  };
}

// ─── JSDoc parser ──────────────────────────────────────────────────────────────

// NOTE: extractJsDoc takes a 0-indexed declaration row (the parser's
// tree-sitter `node.startPosition.row`). In each fixture the declaration is the
// last array element, so its row is `lines.length - 1`.
describe('extractJsDoc', () => {
  test('extracts @param name and description', () => {
    const lines = [
      '/**',
      ' * Does something.',
      ' * @param userId The user identifier.',
      ' * @param role The user role.',
      ' */',
      'export function doSomething(userId: string, role: string) {}',
    ];
    const info = extractJsDoc(lines.join('\n'), lines.length - 1);
    expect(info.params['userId']).toBe('The user identifier.');
    expect(info.params['role']).toBe('The user role.');
  });

  test('extracts @returns description', () => {
    const lines = [
      '/**',
      ' * Computes total.',
      ' * @returns The computed total.',
      ' */',
      'export function computeTotal(): number { return 0; }',
    ];
    const info = extractJsDoc(lines.join('\n'), lines.length - 1);
    expect(info.returns).toBe('The computed total.');
  });

  test('returns all-empty for a function with no JSDoc', () => {
    const src = 'export function plain() {}\n';
    const info = extractJsDoc(src, 0);
    expect(info.description).toBe('');
    expect(info.returns).toBe('');
    expect(Object.keys(info.params)).toHaveLength(0);
  });

  test('extracts multi-line description before first tag', () => {
    const lines = [
      '/**',
      ' * First line of description.',
      ' * Second line.',
      ' * @param x A number.',
      ' */',
      'function foo(x: number) {}',
    ];
    const info = extractJsDoc(lines.join('\n'), lines.length - 1);
    expect(info.description).toContain('First line');
    expect(info.description).toContain('Second line');
  });

  test('handles @param with {type} annotation — type stripped from description', () => {
    const lines = [
      '/**',
      ' * @param {string} name The name value.',
      ' */',
      'function greet(name: string) {}',
    ];
    const info = extractJsDoc(lines.join('\n'), lines.length - 1);
    expect(info.params['name']).toBe('The name value.');
  });

  test('strips trailing */ from a single-line JSDoc block', () => {
    const lines = ['/** Adds two numbers. */', 'export function add(): number { return 0; }'];
    const info = extractJsDoc(lines.join('\n'), lines.length - 1);
    expect(info.description).toBe('Adds two numbers.');
  });

  test('extracts JSDoc across a decorator line', () => {
    const lines = [
      '/**',
      ' * Handles a request.',
      ' */',
      '@Injectable()',
      'export function handle() {}',
    ];
    const info = extractJsDoc(lines.join('\n'), lines.length - 1);
    expect(info.description).toBe('Handles a request.');
  });

  test('does not attach a block separated by more than one blank line', () => {
    const lines = [
      '/** Section banner. */',
      '',
      '',
      'export function unrelated() {}',
    ];
    const info = extractJsDoc(lines.join('\n'), lines.length - 1);
    expect(info.description).toBe('');
  });
});

// ─── Heuristic param/return inference ─────────────────────────────────────────

describe('generateFunctionDoc — heuristic inference', () => {
  const fn: FunctionNode = {
    name: 'getUserById',
    params: [{ name: 'userId', optional: false, type: 'string' }],
    returnType: 'User',
    isAsync: false,
    isExported: true,
    startLine: 1,
    endLine: 1,
    filePath: '/root/src/a.ts',
  };

  test('infers userId param description containing "user ID"', async () => {
    const doc = await generateFunctionDoc(fn, '', mockContext, mockLlm);
    expect(doc.params[0].description.toLowerCase()).toContain('user');
    expect(doc.params[0].description).toContain('ID');
  });

  test('infers return description for get* function', async () => {
    const doc = await generateFunctionDoc(fn, '', mockContext, mockLlm);
    expect(doc.returnDescription.toLowerCase()).toMatch(/the/);
  });

  test('infers "True if" for is* boolean function', async () => {
    const isFn: FunctionNode = { ...fn, name: 'isActive', returnType: 'boolean' };
    const doc = await generateFunctionDoc(isFn, '', mockContext, mockLlm);
    expect(doc.returnDescription).toMatch(/True if/i);
  });

  test('returns empty returnDescription for void function', async () => {
    const voidFn: FunctionNode = { ...fn, name: 'processData', returnType: 'void' };
    const doc = await generateFunctionDoc(voidFn, '', mockContext, mockLlm);
    expect(doc.returnDescription).toBe('');
  });

  test('does not mislabel a singular get*s name as an array', async () => {
    const statusFn: FunctionNode = { ...fn, name: 'getStatus', returnType: 'string' };
    const doc = await generateFunctionDoc(statusFn, '', mockContext, mockLlm);
    expect(doc.returnDescription).toBe('The status.');
    expect(doc.returnDescription.toLowerCase()).not.toContain('array');
  });

  test('labels an array return type as "An array of …"', async () => {
    const usersFn: FunctionNode = { ...fn, name: 'getUsers', returnType: 'User[]' };
    const doc = await generateFunctionDoc(usersFn, '', mockContext, mockLlm);
    expect(doc.returnDescription).toMatch(/an array of/i);
  });

  test('describes a destructured param as an object with its fields', async () => {
    const f: FunctionNode = {
      ...fn,
      params: [{ name: '{ host, port }', optional: false, destructured: true }],
    };
    const doc = await generateFunctionDoc(f, '', mockContext, mockLlm);
    expect(doc.params[0].description).toContain('host');
    expect(doc.params[0].description).toContain('port');
  });

  test('describes a rest param generically', async () => {
    const f: FunctionNode = {
      ...fn,
      params: [{ name: 'items', optional: false, rest: true }],
    };
    const doc = await generateFunctionDoc(f, '', mockContext, mockLlm);
    expect(doc.params[0].description).toBe('Additional arguments.');
  });

  test('leaves single-character params undescribed (no noise)', async () => {
    const f: FunctionNode = { ...fn, params: [{ name: 'a', optional: false, type: 'number' }] };
    const doc = await generateFunctionDoc(f, '', mockContext, mockLlm);
    expect(doc.params[0].description).toBe('');
  });

  test('splits snake_case param names and expands abbreviations', async () => {
    const f: FunctionNode = { ...fn, params: [{ name: 'user_id', optional: false, type: 'string' }] };
    const doc = await generateFunctionDoc(f, '', mockContext, mockLlm);
    expect(doc.params[0].description).toBe('The user ID.');
  });

  // Regression for the parser↔extractor boundary: the parser emits a 0-indexed
  // startLine, so JSDoc must flow through generateFunctionDoc end-to-end.
  test('JSDoc description and @param flow through with a 0-indexed startLine', async () => {
    const lines = [
      '/**',
      ' * Multiplies two numbers.',
      ' * @param factor The multiplication factor.',
      ' */',
      'export function scale(factor: number): number { return factor; }',
    ];
    const scaleFn: FunctionNode = {
      name: 'scale',
      params: [{ name: 'factor', optional: false, type: 'number' }],
      returnType: 'number',
      isAsync: false,
      isExported: true,
      startLine: lines.length - 1, // 0-indexed declaration row, as the parser emits
      endLine: lines.length - 1,
      filePath: '/root/src/a.ts',
    };
    const doc = await generateFunctionDoc(scaleFn, lines.join('\n'), mockContext, mockLlm);
    expect(doc.description).toBe('Multiplies two numbers.');
    expect(doc.params[0].description).toBe('The multiplication factor.');
  });
});

// ─── Module role ──────────────────────────────────────────────────────────────

describe('generateModuleDoc — role field', () => {
  test('populates role as "Utility" for a utils file', async () => {
    const parsed = makeFile('/root/src/utils/helpers.ts');
    const doc = await generateModuleDoc(parsed, mockContext, mockLlm);
    expect(doc.role).toBe('Utility');
  });

  test('populates role as "Module" (not empty) for a generic file', async () => {
    const parsed = makeFile('/root/src/calculator.ts', {
      exports: [{ name: 'calc', isDefault: false, kind: 'function' }],
    });
    const doc = await generateModuleDoc(parsed, mockContext, mockLlm);
    expect(doc.role).toBeTruthy();
    expect(doc.role).not.toBe('');
  });
});

// ─── README generator ─────────────────────────────────────────────────────────

describe('generateRepoDoc', () => {
  const graph = makeGraph(
    ['src/index.ts', 'src/math.ts', 'src/utils.ts'],
    [['src/index.ts', 'src/math.ts'], ['src/index.ts', 'src/utils.ts']],
  );
  const files = [
    makeFile('/root/src/index.ts', { rawSource: 'import "./math";\nimport "./utils";\n' }),
    makeFile('/root/src/math.ts', { rawSource: 'export function add() {}\n' }),
    makeFile('/root/src/utils.ts', { rawSource: 'export function helper() {}\n' }),
  ];
  // Paths are not relative here — generateRepoDoc uses graph IDs for entry/leaf detection
  // so we test with a self-consistent fixture

  test('architecture field is non-empty', async () => {
    const doc = await generateRepoDoc([], 'test-repo', graph, files, '/root', mockLlm);
    expect(doc.architecture).toBeTruthy();
    expect(doc.architecture.length).toBeGreaterThan(10);
  });

  test('architecture contains file count statistics', async () => {
    const doc = await generateRepoDoc([], 'test-repo', graph, files, '/root', mockLlm);
    expect(doc.architecture).toContain('3');
  });

  test('entry points are nodes with no incoming edges', async () => {
    const doc = await generateRepoDoc([], 'test-repo', graph, files, '/root', mockLlm);
    // src/index.ts has no incoming edges — should appear in architecture
    expect(doc.architecture).toContain('index.ts');
  });

  test('file tree contains source file basenames', async () => {
    const doc = await generateRepoDoc([], 'test-repo', graph, files, '/root', mockLlm);
    expect(doc.architecture).toContain('math.ts');
    expect(doc.architecture).toContain('utils.ts');
  });

  test('file tree preserves nested directory structure', async () => {
    const nestedFiles = [
      makeFile('/root/src/graph/callGraph.ts'),
      makeFile('/root/src/core/pipeline.ts'),
    ];
    const nestedGraph = makeGraph(['src/graph/callGraph.ts', 'src/core/pipeline.ts']);
    const doc = await generateRepoDoc([], 'test-repo', nestedGraph, nestedFiles, '/root', mockLlm);
    // Subdirectories render as their own nested entries — not flattened to basenames
    expect(doc.architecture).toMatch(/graph\//);
    expect(doc.architecture).toMatch(/core\//);
    expect(doc.architecture).toContain('callGraph.ts');
    expect(doc.architecture).toContain('pipeline.ts');
  });

  test('generatedAt is an ISO timestamp', async () => {
    const doc = await generateRepoDoc([], 'test-repo', graph, files, '/root', mockLlm);
    expect(() => new Date(doc.generatedAt)).not.toThrow();
    expect(new Date(doc.generatedAt).getFullYear()).toBeGreaterThanOrEqual(2024);
  });
});

// ─── Mermaid diagrams ─────────────────────────────────────────────────────────

describe('generateMermaidDependencyDiagram', () => {
  function makeGraphOfSize(n: number): FullGraph {
    const nodes = Array.from({ length: n }, (_, i) => `src/file${i}.ts`);
    return makeGraph(nodes);
  }

  test('trims to 50 nodes when graph has >50 nodes and fullGraph is false', () => {
    const g = makeGraphOfSize(60);
    const diagram = generateMermaidDependencyDiagram(g);
    // The note should appear when trimmed
    expect(diagram).toContain('50');
    expect(diagram).toContain('full-graph');
  });

  test('includes all nodes when fullGraph is true', () => {
    const g = makeGraphOfSize(60);
    const diagram = generateMermaidDependencyDiagram(g, { fullGraph: true });
    expect(diagram).not.toContain('full-graph');
    // All 60 nodes should appear
    for (let i = 0; i < 60; i++) {
      expect(diagram).toContain(`file${i}`);
    }
  });

  test('output contains subgraph for files in same directory', () => {
    const g = makeGraph(['src/a.ts', 'src/b.ts', 'lib/c.ts']);
    const diagram = generateMermaidDependencyDiagram(g, { fullGraph: true });
    expect(diagram).toContain('subgraph');
    expect(diagram).toContain('src');
  });

  test('architecture diagram has one node per top-level directory', () => {
    const g = makeGraph(['src/a.ts', 'src/b.ts', 'lib/c.ts', 'lib/d.ts']);
    const diagram = generateMermaidArchitectureDiagram(g);
    expect(diagram).toContain('src');
    expect(diagram).toContain('lib');
    // Should NOT contain individual file names (only directory nodes)
    expect(diagram).not.toContain('src/a.ts');
  });

  test('does not collapse node ids that differ only by punctuation', () => {
    // `src/a-b.ts` and `src/a_b.ts` both sanitize to `src_a_b_ts` naively
    const g = makeGraph(['src/a-b.ts', 'src/a_b.ts']);
    const diagram = generateMermaidDependencyDiagram(g, { fullGraph: true });
    const ids = [...diagram.matchAll(/^\s{4}(\w+)\[/gm)].map(m => m[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2); // distinct ids → two separate nodes
  });
});

// ─── D3 HTML ──────────────────────────────────────────────────────────────────

describe('generateD3Html', () => {
  const g = makeGraph(['src/a.ts', 'src/b.ts'], [['src/a.ts', 'src/b.ts']]);

  test('output starts with <!DOCTYPE html>', () => {
    const html = generateD3Html(g);
    expect(html.trimStart()).toMatch(/^<!DOCTYPE html>/i);
  });

  test('output contains D3 CDN reference', () => {
    const html = generateD3Html(g);
    expect(html).toContain('d3js.org');
  });

  test('output contains serialized node IDs as JSON', () => {
    const html = generateD3Html(g);
    expect(html).toContain('"src/a.ts"');
    expect(html).toContain('"src/b.ts"');
  });
});

// ─── Output structure helpers ─────────────────────────────────────────────────

describe('output structure helpers', () => {
  test('functionDocPath mirrors directory structure under docs/functions/', () => {
    const p = functionDocPath('/out', '/root/src/graph/callGraph.ts', '/root');
    expect(p.replace(/\\/g, '/')).toContain('functions/src/graph/callGraph.md');
  });

  test('architecturePath returns path ending in ARCHITECTURE.md', () => {
    const p = architecturePath('/out');
    expect(p.replace(/\\/g, '/')).toMatch(/ARCHITECTURE\.md$/);
  });
});

// ─── Coverage: internal-only modules ──────────────────────────────────────────

describe('generateFunctionDocs — coverage', () => {
  function fn(name: string, isExported: boolean): FunctionNode {
    return {
      name, params: [], returnType: 'void', isAsync: false, isExported,
      startLine: 0, endLine: 0, filePath: '/root/src/a.ts',
    };
  }

  test('documents internal functions when nothing is exported', async () => {
    const docs = await generateFunctionDocs([fn('helperA', false), fn('helperB', false)], '', mockContext, mockLlm);
    expect(docs).toHaveLength(2);
  });

  test('documents only exported functions when a public API exists', async () => {
    const docs = await generateFunctionDocs([fn('publicFn', true), fn('privateFn', false)], '', mockContext, mockLlm);
    expect(docs).toHaveLength(1);
    expect(docs[0].name).toBe('publicFn');
  });
});

// ─── Resilience: LLM provider failure ─────────────────────────────────────────

describe('LLM failure resilience', () => {
  const throwingLlm: LLMProvider = {
    name: 'throwing',
    complete: async () => { throw new Error('rate limited'); },
  };

  test('generateModuleDoc still resolves when the LLM throws', async () => {
    const parsed = makeFile('/root/src/calc.ts', {
      functions: [{
        name: 'getValue',
        params: [{ name: 'key', optional: false, type: 'string' }],
        returnType: 'number', isAsync: false, isExported: true,
        startLine: 0, endLine: 0, filePath: '/root/src/calc.ts',
      }],
      exports: [{ name: 'getValue', isDefault: false, kind: 'function' }],
    });
    const doc = await generateModuleDoc(parsed, mockContext, throwingLlm);
    expect(doc.functions).toHaveLength(1);
    // Heuristic param description still produced despite the LLM failure
    expect(doc.functions[0].params[0].description).toBe('The key.');
  });
});
