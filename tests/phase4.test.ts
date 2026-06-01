import { extractJsDoc } from '../src/analyzer/jsdocParser';
import { generateFunctionDoc } from '../src/generator/functionDocs';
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

describe('extractJsDoc', () => {
  test('extracts @param name and description', () => {
    const src = [
      '/**',
      ' * Does something.',
      ' * @param userId The user identifier.',
      ' * @param role The user role.',
      ' */',
      'export function doSomething(userId: string, role: string) {}',
    ].join('\n');
    const info = extractJsDoc(src, 6);
    expect(info.params['userId']).toBe('The user identifier.');
    expect(info.params['role']).toBe('The user role.');
  });

  test('extracts @returns description', () => {
    const src = [
      '/**',
      ' * Computes total.',
      ' * @returns The computed total.',
      ' */',
      'export function computeTotal(): number { return 0; }',
    ].join('\n');
    const info = extractJsDoc(src, 5);
    expect(info.returns).toBe('The computed total.');
  });

  test('returns all-empty for a function with no JSDoc', () => {
    const src = 'export function plain() {}\n';
    const info = extractJsDoc(src, 1);
    expect(info.description).toBe('');
    expect(info.returns).toBe('');
    expect(Object.keys(info.params)).toHaveLength(0);
  });

  test('extracts multi-line description before first tag', () => {
    const src = [
      '/**',
      ' * First line of description.',
      ' * Second line.',
      ' * @param x A number.',
      ' */',
      'function foo(x: number) {}',
    ].join('\n');
    const info = extractJsDoc(src, 6);
    expect(info.description).toContain('First line');
    expect(info.description).toContain('Second line');
  });

  test('handles @param with {type} annotation — type stripped from description', () => {
    const src = [
      '/**',
      ' * @param {string} name The name value.',
      ' */',
      'function greet(name: string) {}',
    ].join('\n');
    const info = extractJsDoc(src, 4);
    expect(info.params['name']).toBe('The name value.');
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
