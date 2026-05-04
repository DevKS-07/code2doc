export { GraphNode, GraphEdge, DependencyGraph, CallGraph, FullGraph } from '../types/graph';

export interface GraphBuildContext {
  rootDir: string;
  resolvedModules: Map<string, string>;
}
