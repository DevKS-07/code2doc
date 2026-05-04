import { ParsedFile } from '../types';

export interface DataFlowNode {
  name: string;
  reads: string[];
  writes: string[];
  calls: string[];
}

export function analyzeDataFlow(parsed: ParsedFile): DataFlowNode[] {
  // Shallow analysis from function metadata — deep body traversal is a future enhancement
  return parsed.functions.map(fn => ({
    name: fn.name,
    reads: fn.params.map(p => p.name),
    writes: [],
    calls: [],
  }));
}
