import * as path from 'path';
import { SemanticSummaries } from '../schema';
import { writeJsonFile } from '../../utils/helpers';
import { SEMANTIC_FILES } from '../../constants';

export function saveSummaries(semanticDir: string, summaries: SemanticSummaries): void {
  writeJsonFile(path.join(semanticDir, SEMANTIC_FILES.SUMMARIES), summaries);
}
