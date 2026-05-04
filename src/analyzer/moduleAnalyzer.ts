import { ParsedFile } from '../types';
import { FileAnalysis } from './fileAnalyzer';

export interface ModuleAnalysis {
  filePath: string;
  role: string;
  isEntry: boolean;
  isUtility: boolean;
  isConfig: boolean;
}

export function analyzeModule(parsed: ParsedFile, fileAnalysis: FileAnalysis): ModuleAnalysis {
  const name = parsed.filePath.toLowerCase();
  return {
    filePath: parsed.filePath,
    role: inferRole(name, fileAnalysis),
    isEntry: name.includes('index') || name.includes('main') || name.includes('app'),
    isUtility: name.includes('util') || name.includes('helper') || name.includes('shared'),
    isConfig: name.includes('config') || name.includes('setting') || name.includes('constant'),
  };
}

function inferRole(name: string, analysis: FileAnalysis): string {
  if (name.includes('controller')) return 'Controller';
  if (name.includes('service')) return 'Service';
  if (name.includes('model') || name.includes('schema')) return 'Data Model';
  if (name.includes('router') || name.includes('route')) return 'Router';
  if (name.includes('middleware')) return 'Middleware';
  if (name.includes('util') || name.includes('helper')) return 'Utility';
  if (name.includes('type') || name.includes('interface')) return 'Type Definitions';
  if (analysis.exportCount === 0) return 'Internal Module';
  return 'Module';
}
