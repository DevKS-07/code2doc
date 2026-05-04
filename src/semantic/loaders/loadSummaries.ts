import * as path from 'path';
import { SemanticSummaries } from '../schema';
import { readJsonFile } from '../../utils/helpers';
import { SEMANTIC_FILES } from '../../constants';

export function loadSummaries(semanticDir: string): SemanticSummaries | null {
  return readJsonFile<SemanticSummaries>(path.join(semanticDir, SEMANTIC_FILES.SUMMARIES));
}
