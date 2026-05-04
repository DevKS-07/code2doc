// Graph data structures used by src/graph/ to represent relationships between
// code units, and persisted to .semantic/graph.json by the IndexManager.
// DependencyGraph captures file-to-file import edges; CallGraph maps each
// function name to the list of functions it calls. The retriever layer reads
// FullGraph to build context windows before invoking the LLM.
export interface GraphNode {
  id: string;
  label: string;
  type: 'file' | 'function' | 'class' | 'module';
  filePath: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  type: 'imports' | 'calls' | 'extends' | 'uses';
}

export interface DependencyGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export type CallGraph = Record<string, string[]>;

export interface FullGraph {
  dependency: DependencyGraph;
  calls: CallGraph;
  createdAt: string;
  version: string;
}
