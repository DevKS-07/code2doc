import { jest } from '@jest/globals';
import { buildFullGraph } from '../src/graph/graphBuilder';
import { buildDependencyGraph } from '../src/graph/dependencyGraph';
import { buildCallGraph } from '../src/graph/callGraph';
import { resolveImportSource, loadTsConfig, TsConfig } from '../src/graph/pathResolver';
import { topologicalSort } from '../src/retriever/graphTraversal';
import { ParsedFile, FullGraph } from '../src/types';
import { logger } from '../src/utils/logger';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const fileA: ParsedFile = {
  filePath: '/root/src/a.ts',
  language: 'typescript',
  functions: [],
  classes: [],
  imports: [{ source: './b', specifiers: ['foo'], isDefault: false, isNamespace: false }],
  exports: [],
  rawSource: "import { foo } from './b';",
};

const fileB: ParsedFile = {
  filePath: '/root/src/b.ts',
  language: 'typescript',
  functions: [{
    name: 'foo', params: [], isAsync: false, isExported: true,
    startLine: 1, endLine: 1, filePath: '/root/src/b.ts',
  }],
  classes: [],
  imports: [],
  exports: [{ name: 'foo', isDefault: false, kind: 'function' }],
  rawSource: 'export function foo() {}',
};

function makeGraph(
  nodeIds: string[],
  edges: { from: string; to: string }[] = [],
): FullGraph {
  return {
    dependency: {
      nodes: nodeIds.map(id => ({ id, label: id, type: 'file', filePath: id })),
      edges: edges.map(e => ({ from: e.from, to: e.to, type: 'imports' })),
    },
    calls: {},
    createdAt: new Date().toISOString(),
    version: '1',
  };
}

// ─── Dependency Graph (original tests) ────────────────────────────────────────

describe('Dependency Graph', () => {
  it('creates one node per parsed file', () => {
    const graph = buildDependencyGraph([fileA, fileB], '/root');
    expect(graph.nodes).toHaveLength(2);
  });

  it('creates an import edge between files', () => {
    const graph = buildDependencyGraph([fileA, fileB], '/root');
    expect(graph.edges.some(e => e.type === 'imports')).toBe(true);
  });

  it('does not create edges for external imports', () => {
    const graph = buildDependencyGraph([fileA], '/root');
    expect(graph.edges).toHaveLength(0);
  });
});

// ─── Call Graph (original tests) ──────────────────────────────────────────────

describe('Call Graph', () => {
  it('includes a key for every named function', () => {
    const graph = buildCallGraph([fileB]);
    expect('foo' in graph).toBe(true);
  });
});

// ─── Full Graph (original tests) ──────────────────────────────────────────────

describe('Full Graph', () => {
  it('includes a createdAt timestamp', () => {
    const graph = buildFullGraph([fileA, fileB], '/root');
    expect(graph.createdAt).toBeTruthy();
    expect(new Date(graph.createdAt).getTime()).not.toBeNaN();
  });

  it('includes both dependency and call sub-graphs', () => {
    const graph = buildFullGraph([fileA, fileB], '/root');
    expect(graph.dependency).toBeDefined();
    expect(graph.calls).toBeDefined();
  });
});

// ─── Path Resolver — loadTsConfig ─────────────────────────────────────────────

describe('loadTsConfig', () => {
  it('returns empty object when no tsconfig.json exists', () => {
    const result = loadTsConfig('/nonexistent/path/that/does/not/exist');
    expect(result).toEqual({});
  });
});

// ─── Path Resolver — resolveImportSource ──────────────────────────────────────

describe('resolveImportSource', () => {
  const rootDir = '/root';
  const fromFile = '/root/src/app.ts';
  const knownFiles = new Set([
    'src/utils/helpers.ts',
    'src/components/Button.ts',
    'src/index.ts',
  ]);

  it('resolves a plain relative import', () => {
    const files = new Set(['src/b.ts']);
    const result = resolveImportSource('./b', '/root/src/a.ts', rootDir, files, {});
    expect(result).toBe('src/b.ts');
  });

  it('resolves a relative import without extension', () => {
    const result = resolveImportSource('./utils/helpers', fromFile, rootDir, knownFiles, {});
    expect(result).toBe('src/utils/helpers.ts');
  });

  it('returns null for an external npm package', () => {
    const result = resolveImportSource('react', fromFile, rootDir, knownFiles, {});
    expect(result).toBeNull();
  });

  it('returns null for an external package when no tsconfig baseUrl', () => {
    const result = resolveImportSource('lodash/merge', fromFile, rootDir, knownFiles, {});
    expect(result).toBeNull();
  });

  it('resolves a tsconfig paths alias (single wildcard)', () => {
    const tsConfig: TsConfig = {
      baseUrl: './src',
      paths: { '@utils/*': ['utils/*'] },
    };
    const result = resolveImportSource('@utils/helpers', fromFile, rootDir, knownFiles, tsConfig);
    expect(result).toBe('src/utils/helpers.ts');
  });

  it('resolves a tsconfig paths alias without wildcard (exact match)', () => {
    const tsConfig: TsConfig = {
      baseUrl: './src',
      paths: { '@app': ['index.ts'] },
    };
    const result = resolveImportSource('@app', fromFile, rootDir, knownFiles, tsConfig);
    expect(result).toBe('src/index.ts');
  });

  it('resolves a baseUrl-relative import (no leading dot)', () => {
    const tsConfig: TsConfig = { baseUrl: './src' };
    const result = resolveImportSource('components/Button', fromFile, rootDir, knownFiles, tsConfig);
    expect(result).toBe('src/components/Button.ts');
  });

  it('prefers paths over baseUrl', () => {
    const tsConfig: TsConfig = {
      baseUrl: './src',
      paths: { 'components/*': ['utils/*'] },
    };
    // paths maps components/Button → src/utils/Button (not found), should fall through to baseUrl
    // Since src/utils/Button.ts is not in knownFiles, falls through to baseUrl → src/components/Button.ts
    const result = resolveImportSource('components/Button', fromFile, rootDir, knownFiles, tsConfig);
    expect(result).toBe('src/components/Button.ts');
  });
});

// ─── Circular dependency detection ────────────────────────────────────────────

describe('Circular dependency detection', () => {
  it('emits a warning for a direct cycle (a → b → a)', () => {
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => {});

    const cycleA: ParsedFile = {
      filePath: '/root/a.ts',
      language: 'typescript',
      functions: [],
      classes: [],
      imports: [{ source: './b', specifiers: [], isDefault: false, isNamespace: false }],
      exports: [],
      rawSource: '',
    };
    const cycleB: ParsedFile = {
      filePath: '/root/b.ts',
      language: 'typescript',
      functions: [],
      classes: [],
      imports: [{ source: './a', specifiers: [], isDefault: false, isNamespace: false }],
      exports: [],
      rawSource: '',
    };

    buildDependencyGraph([cycleA, cycleB], '/root');
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Circular dependency'));

    warnSpy.mockRestore();
  });

  it('still returns valid nodes and edges when a cycle exists', () => {
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => {});

    const cycleA: ParsedFile = {
      filePath: '/root/a.ts',
      language: 'typescript',
      functions: [],
      classes: [],
      imports: [{ source: './b', specifiers: [], isDefault: false, isNamespace: false }],
      exports: [],
      rawSource: '',
    };
    const cycleB: ParsedFile = {
      filePath: '/root/b.ts',
      language: 'typescript',
      functions: [],
      classes: [],
      imports: [{ source: './a', specifiers: [], isDefault: false, isNamespace: false }],
      exports: [],
      rawSource: '',
    };

    const graph = buildDependencyGraph([cycleA, cycleB], '/root');
    expect(graph.nodes).toHaveLength(2);
    expect(graph.edges).toHaveLength(2);

    warnSpy.mockRestore();
  });
});

// ─── Call graph — false positive prevention ───────────────────────────────────

describe('Call Graph — false positive prevention', () => {
  it('does not count a function name inside a string literal as a call', () => {
    const file: ParsedFile = {
      filePath: '/root/a.ts',
      language: 'typescript',
      functions: [
        {
          name: 'caller',
          params: [],
          isAsync: false,
          isExported: false,
          startLine: 1,
          endLine: 3,
          filePath: '/root/a.ts',
          body: 'const msg = "helper(world)"; return msg;',
        },
        {
          name: 'helper',
          params: [],
          isAsync: false,
          isExported: false,
          startLine: 5,
          endLine: 6,
          filePath: '/root/a.ts',
          body: 'return 42;',
        },
      ],
      classes: [],
      imports: [],
      exports: [],
      rawSource: '',
    };

    const graph = buildCallGraph([file]);
    expect(graph['caller']).not.toContain('helper');
  });

  it('does not count a function name inside a line comment as a call', () => {
    const file: ParsedFile = {
      filePath: '/root/a.ts',
      language: 'typescript',
      functions: [
        {
          name: 'main',
          params: [],
          isAsync: false,
          isExported: false,
          startLine: 1,
          endLine: 4,
          filePath: '/root/a.ts',
          body: '// helper() is called elsewhere\nreturn 1;',
        },
        {
          name: 'helper',
          params: [],
          isAsync: false,
          isExported: false,
          startLine: 6,
          endLine: 7,
          filePath: '/root/a.ts',
          body: 'return 2;',
        },
      ],
      classes: [],
      imports: [],
      exports: [],
      rawSource: '',
    };

    const graph = buildCallGraph([file]);
    expect(graph['main']).not.toContain('helper');
  });

  it('detects a real function call correctly', () => {
    const file: ParsedFile = {
      filePath: '/root/a.ts',
      language: 'typescript',
      functions: [
        {
          name: 'main',
          params: [],
          isAsync: false,
          isExported: false,
          startLine: 1,
          endLine: 3,
          filePath: '/root/a.ts',
          body: 'return helper();',
        },
        {
          name: 'helper',
          params: [],
          isAsync: false,
          isExported: false,
          startLine: 5,
          endLine: 6,
          filePath: '/root/a.ts',
          body: 'return 42;',
        },
      ],
      classes: [],
      imports: [],
      exports: [],
      rawSource: '',
    };

    const graph = buildCallGraph([file]);
    expect(graph['main']).toContain('helper');
  });
});

// ─── Topological sort ─────────────────────────────────────────────────────────

describe('topologicalSort', () => {
  it('returns all nodes for a simple linear chain', () => {
    // a imports b, b imports c → c has no deps, a is entry point
    const graph = makeGraph(['a', 'b', 'c'], [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }]);
    const sorted = topologicalSort(graph);
    expect(sorted).toHaveLength(3);
    expect(sorted).toContain('a');
    expect(sorted).toContain('b');
    expect(sorted).toContain('c');
  });

  it('places a dependency before its importer', () => {
    // a imports b → b must come before a in the sorted order
    const graph = makeGraph(['a', 'b'], [{ from: 'a', to: 'b' }]);
    const sorted = topologicalSort(graph);
    expect(sorted.indexOf('b')).toBeLessThan(sorted.indexOf('a'));
  });

  it('includes all independent files', () => {
    const graph = makeGraph(['x', 'y']); // no edges
    const sorted = topologicalSort(graph);
    expect(sorted).toHaveLength(2);
    expect(sorted).toContain('x');
    expect(sorted).toContain('y');
  });

  it('does not throw on a cyclic graph and returns all nodes', () => {
    const graph = makeGraph(['a', 'b'], [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }]);
    expect(() => topologicalSort(graph)).not.toThrow();
    const sorted = topologicalSort(graph);
    expect(sorted).toHaveLength(2);
    expect(sorted).toContain('a');
    expect(sorted).toContain('b');
  });

  it('returns empty array for empty graph', () => {
    const graph = makeGraph([]);
    expect(topologicalSort(graph)).toEqual([]);
  });
});
