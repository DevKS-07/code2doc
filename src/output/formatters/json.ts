import { ModuleDoc, RepoDoc } from '../../types';

export function formatModuleDocJson(doc: ModuleDoc): string {
  return JSON.stringify(doc, null, 2);
}

export function formatRepoDocJson(doc: RepoDoc): string {
  return JSON.stringify(doc, null, 2);
}
