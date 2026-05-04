import * as path from 'path';
import { FullGraph } from '../../types';
import { readJsonFile } from '../../utils/helpers';
import { SEMANTIC_FILES } from '../../constants';

export function loadGraph(semanticDir: string): FullGraph | null {
  return readJsonFile<FullGraph>(path.join(semanticDir, SEMANTIC_FILES.GRAPH));
}
