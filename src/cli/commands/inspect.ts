import * as path from 'path';
import { IndexManager } from '../../semantic/indexManager';
import { buildRelativeHashMap } from '../../utils/hash';
import { scanFiles } from '../../utils/fileScanner';
import { loadConfig } from '../../config/configLoader';
import { logger } from '../../utils/logger';

export async function inspectCommand(options: { dir?: string }): Promise<void> {
  const rootDir = path.resolve(options.dir ?? process.cwd());
  const config = loadConfig(rootDir);
  const indexManager = new IndexManager(config.semantic.dir);

  if (!indexManager.exists()) {
    logger.error('No semantic index found. Run "code2doc init" to create one.');
    return;
  }

  const meta = indexManager.loadMetadata();
  if (!meta) {
    logger.error(
      'Semantic index is corrupted or version mismatch. Run "code2doc init" to rebuild.',
    );
    return;
  }

  const graph = indexManager.loadGraph();
  const { files } = await scanFiles(rootDir, config.include, config.exclude);
  const currentHashes = buildRelativeHashMap(files, rootDir);
  const changed = indexManager.getChangedFiles(currentHashes);
  const totalChanged = changed.added.length + changed.modified.length + changed.deleted.length;

  console.log(`\nSemantic Index — ${config.semantic.dir}`);
  console.log(`  Version:        ${meta.version}`);
  console.log(`  Root:           ${meta.rootDir}`);
  console.log(`  Last updated:   ${new Date(meta.updatedAt).toLocaleString()}`);
  console.log(`  Indexed files:  ${meta.totalFiles}`);
  if (graph) {
    console.log(`  Graph nodes:    ${graph.dependency.nodes.length}`);
    console.log(`  Graph edges:    ${graph.dependency.edges.length}`);
  }

  if (totalChanged === 0) {
    console.log('\n  No changes since last run.\n');
  } else {
    console.log('\n  Changed since last run:');
    if (changed.modified.length) {
      console.log(`    Modified (${changed.modified.length}):`);
      for (const f of changed.modified) console.log(`      ${f}`);
    }
    if (changed.added.length) {
      console.log(`    Added    (${changed.added.length}):`);
      for (const f of changed.added) console.log(`      ${f}`);
    }
    if (changed.deleted.length) {
      console.log(`    Deleted  (${changed.deleted.length}):`);
      for (const f of changed.deleted) console.log(`      ${f}`);
    }
    console.log('\n  Run "code2doc generate" to update docs.\n');
  }
}
