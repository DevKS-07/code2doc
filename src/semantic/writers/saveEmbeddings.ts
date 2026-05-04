import * as path from 'path';
import { SemanticEmbeddings } from '../schema';
import { writeJsonFile } from '../../utils/helpers';
import { SEMANTIC_FILES } from '../../constants';

export function saveEmbeddings(semanticDir: string, embeddings: SemanticEmbeddings): void {
  writeJsonFile(path.join(semanticDir, SEMANTIC_FILES.EMBEDDINGS), embeddings);
}
