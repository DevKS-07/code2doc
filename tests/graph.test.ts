import { buildFullGraph } from '../src/graph/graphBuilder';
import { buildDependencyGraph } from '../src/graph/dependencyGraph';
import { buildCallGraph } from '../src/graph/callGraph';
import { ParsedFile } from '../src/types';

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

describe('Call Graph', () => {
  it('includes a key for every named function', () => {
    const graph = buildCallGraph([fileB]);
    expect('foo' in graph).toBe(true);
  });
});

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
