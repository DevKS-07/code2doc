import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { parseSourceFile, parseFiles } from '../src/parser';

describe('Parser', () => {
  let tmpFile: string;

  beforeEach(() => {
    tmpFile = path.join(os.tmpdir(), `codescribe-test-${Date.now()}.ts`);
  });

  afterEach(() => {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  });

  it('returns null for a non-existent file', async () => {
    const result = await parseSourceFile('/nonexistent/does-not-exist.ts');
    expect(result).toBeNull();
  });

  it('parses a TypeScript file and detects language', async () => {
    fs.writeFileSync(tmpFile, `export function add(a: number, b: number): number { return a + b; }`);
    const result = await parseSourceFile(tmpFile);
    expect(result).not.toBeNull();
    expect(result?.language).toBe('typescript');
    expect(result?.filePath).toBe(tmpFile);
  });

  it('parses multiple files and skips failures', async () => {
    fs.writeFileSync(tmpFile, `export const x = 1;`);
    const results = await parseFiles([tmpFile, '/nonexistent/file.ts']);
    expect(results).toHaveLength(1);
    expect(results[0].filePath).toBe(tmpFile);
  });

  it('detects exports in a TypeScript file', async () => {
    fs.writeFileSync(tmpFile, `export function hello() {}\nexport class World {}`);
    const result = await parseSourceFile(tmpFile);
    expect(result).not.toBeNull();
    expect(result?.rawSource).toContain('export function hello');
  });
});
