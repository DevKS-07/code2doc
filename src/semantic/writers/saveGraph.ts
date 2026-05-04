import * as path from 'path';
import { FullGraph } from '../../types';
import { writeJsonFile } from '../../utils/helpers';
import { SEMANTIC_FILES } from '../../constants';

export function saveGraph(semanticDir: string, graph: FullGraph): void {
  writeJsonFile(path.join(semanticDir, SEMANTIC_FILES.GRAPH), graph);
}
