import * as path from 'path';
import { SemanticEmbeddings } from '../schema';
import { readJsonFile } from '../../utils/helpers';
import { SEMANTIC_FILES } from '../../constants';

export function loadEmbeddings(semanticDir: string): SemanticEmbeddings | null {
  return readJsonFile<SemanticEmbeddings>(path.join(semanticDir, SEMANTIC_FILES.EMBEDDINGS));
}
