import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { writeJsonFile, readJsonFile } from '../src/utils/helpers';
import { hashFile, buildRelativeHashMap } from '../src/utils/hash';
import { IndexManager } from '../src/semantic/indexManager';
import { computeDiff } from '../src/semantic/diffEngine';
import { FullGraph } from '../src/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'code2doc-phase3-'));
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function writeFile(relPath: string, content: string): string {
  const abs = path.join(tmpDir, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf-8');
  return abs;
}

function makeGraph(nodeIds: string[] = [], edges: { from: string; to: string }[] = []): FullGraph {
  return {
    dependency: {
      nodes: nodeIds.map(id => ({ id, label: id, type: 'file', filePath: id })),
      edges: edges.map(e => ({ from: e.from, to: e.to, type: 'imports' })),
    },
    calls: {},
    createdAt: new Date().toISOString(),
    version: '1',
  };
}

// ─── F3.1 — Atomic writes ─────────────────────────────────────────────────────

describe('F3.1 – atomic writes', () => {
  it('writes valid JSON and leaves no .tmp file', () => {
    const filePath = path.join(tmpDir, 'data.json');
    writeJsonFile(filePath, { hello: 'world' });

    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.existsSync(filePath + '.tmp')).toBe(false);
    expect(readJsonFile(filePath)).toEqual({ hello: 'world' });
  });

  it('overwrites an existing file atomically', () => {
    const filePath = path.join(tmpDir, 'data.json');
    writeJsonFile(filePath, { v: 1 });
    writeJsonFile(filePath, { v: 2 });
    expect((readJsonFile(filePath) as { v: number }).v).toBe(2);
  });
});

// ─── F3.1 — Schema version guard ─────────────────────────────────────────────

describe('F3.1 – schema version guard', () => {
  it('returns null and warns when index version mismatches', () => {
    const semanticDir = path.join(tmpDir, '.semantic');
    const mgr = new IndexManager(semanticDir);
    mgr.init(tmpDir);

    // Corrupt the version field
    const metaPath = path.join(semanticDir, 'metadata.json');
    const meta = readJsonFile<Record<string, unknown>>(metaPath)!;
    writeJsonFile(metaPath, { ...meta, version: '999' });

    expect(mgr.loadMetadata()).toBeNull();
  });

  it('loads metadata successfully when version matches', () => {
    const semanticDir = path.join(tmpDir, '.semantic');
    const mgr = new IndexManager(semanticDir);
    mgr.init(tmpDir);
    expect(mgr.loadMetadata()).not.toBeNull();
  });
});

// ─── F3.2 — Relative hash map ────────────────────────────────────────────────

describe('F3.2 – buildRelativeHashMap', () => {
  it('uses relative forward-slash paths as keys', () => {
    const a = writeFile('src/a.ts', 'export const a = 1;');
    const b = writeFile('src/b.ts', 'export const b = 2;');
    const map = buildRelativeHashMap([a, b], tmpDir);
    expect(Object.keys(map)).toContain('src/a.ts');
    expect(Object.keys(map)).toContain('src/b.ts');
    expect(Object.keys(map).every(k => !k.includes('\\'))).toBe(true);
  });

  it('produces the same keys regardless of how rootDir is expressed', () => {
    const a = writeFile('src/a.ts', 'const x = 1;');
    const map1 = buildRelativeHashMap([a], tmpDir);
    const map2 = buildRelativeHashMap([a], tmpDir + path.sep);
    expect(Object.keys(map1)[0]).toBe(Object.keys(map2)[0]);
  });

  it('hash changes when file content changes', () => {
    const a = writeFile('a.ts', 'v1');
    const h1 = hashFile(a);
    fs.writeFileSync(a, 'v2');
    const h2 = hashFile(a);
    expect(h1).not.toBe(h2);
  });
});

// ─── F3.2 — getChangedFiles ───────────────────────────────────────────────────

describe('F3.2 – getChangedFiles', () => {
  function setup() {
    const semanticDir = path.join(tmpDir, '.semantic');
    const mgr = new IndexManager(semanticDir);
    mgr.init(tmpDir);
    return mgr;
  }

  it('returns all files as added on first run (no stored hashes)', () => {
    const mgr = setup();
    const current = { 'a.ts': 'hash1', 'b.ts': 'hash2' };
    const diff = mgr.getChangedFiles(current);
    expect(diff.added.sort()).toEqual(['a.ts', 'b.ts']);
    expect(diff.modified).toHaveLength(0);
    expect(diff.deleted).toHaveLength(0);
  });

  it('detects modified files', () => {
    const mgr = setup();
    mgr.updateMetadata({ fileHashes: { 'a.ts': 'oldhash' }, totalFiles: 1 });
    const diff = mgr.getChangedFiles({ 'a.ts': 'newhash' });
    expect(diff.modified).toContain('a.ts');
    expect(diff.added).toHaveLength(0);
    expect(diff.deleted).toHaveLength(0);
  });

  it('detects deleted files', () => {
    const mgr = setup();
    mgr.updateMetadata({ fileHashes: { 'a.ts': 'hash1', 'b.ts': 'hash2' }, totalFiles: 2 });
    const diff = mgr.getChangedFiles({ 'a.ts': 'hash1' }); // b.ts gone
    expect(diff.deleted).toContain('b.ts');
    expect(diff.added).toHaveLength(0);
    expect(diff.modified).toHaveLength(0);
  });

  it('detects added files', () => {
    const mgr = setup();
    mgr.updateMetadata({ fileHashes: { 'a.ts': 'hash1' }, totalFiles: 1 });
    const diff = mgr.getChangedFiles({ 'a.ts': 'hash1', 'b.ts': 'hash2' }); // b.ts new
    expect(diff.added).toContain('b.ts');
    expect(diff.modified).toHaveLength(0);
    expect(diff.deleted).toHaveLength(0);
  });

  it('unchanged files appear in none of the buckets', () => {
    const mgr = setup();
    mgr.updateMetadata({ fileHashes: { 'a.ts': 'hash1' }, totalFiles: 1 });
    const diff = mgr.getChangedFiles({ 'a.ts': 'hash1' });
    expect(diff.added).toHaveLength(0);
    expect(diff.modified).toHaveLength(0);
    expect(diff.deleted).toHaveLength(0);
  });
});

// ─── F3.3 — computeDiff ──────────────────────────────────────────────────────

describe('F3.3 – computeDiff', () => {
  const noChanged = { added: [], modified: [], deleted: [] };

  it('first run (no existing graph): all files go to redocument, unchanged is empty', () => {
    const result = computeDiff(null, { added: ['a.ts', 'b.ts'], modified: [], deleted: [] }, [], tmpDir);
    expect(result.unchanged).toHaveLength(0);
    expect(result.redocument).toEqual(expect.arrayContaining(['a.ts', 'b.ts']));
    expect(result.updatedGraph).toBeDefined();
  });

  it('no changes: reparse and redocument are empty, all nodes go to unchanged', () => {
    const existing = makeGraph(['a.ts', 'b.ts']);
    const result = computeDiff(existing, noChanged, [], tmpDir);
    expect(result.reparse).toHaveLength(0);
    expect(result.redocument).toHaveLength(0);
    expect(result.unchanged).toEqual(expect.arrayContaining(['a.ts', 'b.ts']));
  });

  it('changed file goes to reparse and redocument', () => {
    const existing = makeGraph(['a.ts', 'b.ts']);
    const result = computeDiff(existing, { added: [], modified: ['a.ts'], deleted: [] }, [], tmpDir);
    expect(result.reparse).toContain('a.ts');
    expect(result.redocument).toContain('a.ts');
  });

  it('deleted file is removed from graph nodes', () => {
    const existing = makeGraph(['a.ts', 'b.ts']);
    const result = computeDiff(existing, { added: [], modified: [], deleted: ['b.ts'] }, [], tmpDir);
    const ids = result.updatedGraph.dependency.nodes.map(n => n.id);
    expect(ids).not.toContain('b.ts');
  });

  it('dirty propagation: importer of changed file goes to redocument', () => {
    // index.ts imports math.ts; math.ts changes → index.ts must be re-documented
    const existing = makeGraph(
      ['math.ts', 'index.ts'],
      [{ from: 'index.ts', to: 'math.ts' }],
    );
    const result = computeDiff(existing, { added: [], modified: ['math.ts'], deleted: [] }, [], tmpDir);
    expect(result.redocument).toContain('index.ts');
    expect(result.unchanged).not.toContain('index.ts');
  });

  it('transitive dirty propagation: two hops up the import chain', () => {
    // a.ts ← b.ts ← c.ts; a.ts changes → both b.ts and c.ts are re-documented
    const existing = makeGraph(
      ['a.ts', 'b.ts', 'c.ts'],
      [{ from: 'b.ts', to: 'a.ts' }, { from: 'c.ts', to: 'b.ts' }],
    );
    const result = computeDiff(existing, { added: [], modified: ['a.ts'], deleted: [] }, [], tmpDir);
    expect(result.redocument).toContain('b.ts');
    expect(result.redocument).toContain('c.ts');
  });

  it('unrelated file stays unchanged when another file changes', () => {
    // math.ts and utils.ts are independent; math.ts changes → utils.ts is unchanged
    const existing = makeGraph(['math.ts', 'utils.ts']);
    const result = computeDiff(existing, { added: [], modified: ['math.ts'], deleted: [] }, [], tmpDir);
    expect(result.unchanged).toContain('utils.ts');
    expect(result.redocument).not.toContain('utils.ts');
  });
});
