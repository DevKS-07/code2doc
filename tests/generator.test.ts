import { generateFunctionDoc, generateFunctionDocs } from '../src/generator/functionDocs';
import { generateMermaidDependencyDiagram } from '../src/generator/diagramGenerator';
import { FunctionNode, FullGraph } from '../src/types';
import { RetrievedContext } from '../src/retriever/contextBuilder';
import { MockProvider } from '../src/llm/providers/mock';

const mockFn: FunctionNode = {
  name: 'calculateTotal',
  params: [
    { name: 'items', type: 'Item[]', optional: false },
    { name: 'tax', type: 'number', optional: true },
  ],
  returnType: 'number',
  isAsync: false,
  isExported: true,
  startLine: 1,
  endLine: 5,
  filePath: '/src/utils.ts',
};

const mockCtx: RetrievedContext = {
  targetFile: '/src/utils.ts',
  dependencies: ['./types'],
  summaries: {},
  relatedFunctions: [],
};

const mockGraph: FullGraph = {
  dependency: {
    nodes: [
      { id: 'src/a.ts', label: 'a.ts', type: 'file', filePath: '/src/a.ts' },
      { id: 'src/b.ts', label: 'b.ts', type: 'file', filePath: '/src/b.ts' },
    ],
    edges: [{ from: 'src/a.ts', to: 'src/b.ts', type: 'imports' }],
  },
  calls: {},
  createdAt: new Date().toISOString(),
  version: '1',
};

describe('Function Doc Generator', () => {
  it('generates a doc with correct metadata', async () => {
    const provider = new MockProvider();
    const doc = await generateFunctionDoc(mockFn, '', mockCtx, provider);
    expect(doc.name).toBe('calculateTotal');
    expect(doc.isAsync).toBe(false);
    expect(doc.params).toHaveLength(2);
    expect(doc.returnType).toBe('number');
  });

  it('doc description comes from the LLM response', async () => {
    const provider = new MockProvider();
    const doc = await generateFunctionDoc(mockFn, '', mockCtx, provider);
    expect(doc.description).toContain('[mock]');
  });

  it('skips non-exported functions when a public API exists', async () => {
    const provider = new MockProvider();
    const privateFn: FunctionNode = { ...mockFn, name: 'privateHelper', isExported: false };
    const docs = await generateFunctionDocs([mockFn, privateFn], '', mockCtx, provider);
    expect(docs).toHaveLength(1);
    expect(docs[0].name).toBe('calculateTotal');
  });

  it('documents internal functions when none are exported', async () => {
    const provider = new MockProvider();
    const privateFn: FunctionNode = { ...mockFn, name: 'privateHelper', isExported: false };
    const docs = await generateFunctionDocs([privateFn], '', mockCtx, provider);
    expect(docs).toHaveLength(1);
  });
});

describe('Diagram Generator', () => {
  it('generates a mermaid code block', () => {
    const diagram = generateMermaidDependencyDiagram(mockGraph);
    expect(diagram).toContain('```mermaid');
    expect(diagram).toContain('graph TD');
    expect(diagram).toContain('-->');
  });
});
