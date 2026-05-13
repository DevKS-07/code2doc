import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { parseSourceFile, parseFiles } from '../src/parser';

// ─── Helpers ──────────────────────────────────────────────────────────────────

let tmpFile: string;

beforeEach(() => {
  tmpFile = path.join(os.tmpdir(), `code2doc-test-${Date.now()}.ts`);
});

afterEach(() => {
  if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
});

function write(source: string): string {
  fs.writeFileSync(tmpFile, source);
  return tmpFile;
}

async function parse(source: string) {
  write(source);
  const result = await parseSourceFile(tmpFile);
  expect(result).not.toBeNull();
  return result!;
}

// ─── Basic infrastructure ─────────────────────────────────────────────────────

describe('infrastructure', () => {
  it('returns null for a non-existent file', async () => {
    expect(await parseSourceFile('/nonexistent/does-not-exist.ts')).toBeNull();
  });

  it('detects TypeScript language', async () => {
    const r = await parse(`export function add(a: number, b: number): number { return a + b; }`);
    expect(r.language).toBe('typescript');
    expect(r.filePath).toBe(tmpFile);
  });

  it('skips failed files in parseFiles', async () => {
    write(`export const x = 1;`);
    const results = await parseFiles([tmpFile, '/nonexistent/file.ts']);
    expect(results).toHaveLength(1);
    expect(results[0].filePath).toBe(tmpFile);
  });
});

// ─── F1.1 – Function extraction ───────────────────────────────────────────────

describe('F1.1 – function extraction', () => {
  it('extracts a named function declaration', async () => {
    const r = await parse(`function greet(name: string): string { return name; }`);
    expect(r.functions).toHaveLength(1);
    expect(r.functions[0].name).toBe('greet');
    expect(r.functions[0].returnType).toBe('string');
    expect(r.functions[0].isAsync).toBe(false);
  });

  it('extracts an async function', async () => {
    const r = await parse(`async function fetchData(url: string): Promise<string> { return ''; }`);
    expect(r.functions[0].isAsync).toBe(true);
    expect(r.functions[0].returnType).toBe('Promise<string>');
  });

  it('extracts an arrow function assigned to a const', async () => {
    const r = await parse(`const add = (a: number, b: number): number => a + b;`);
    expect(r.functions).toHaveLength(1);
    expect(r.functions[0].name).toBe('add');
    expect(r.functions[0].returnType).toBe('number');
  });

  it('extracts an async arrow function', async () => {
    const r = await parse(`const load = async (id: string) => { return id; };`);
    expect(r.functions[0].name).toBe('load');
    expect(r.functions[0].isAsync).toBe(true);
  });

  it('extracts a function expression', async () => {
    const r = await parse(`const fn = function(x: number): number { return x; };`);
    expect(r.functions[0].name).toBe('fn');
    expect(r.functions[0].returnType).toBe('number');
  });

  it('extracts a generator function', async () => {
    const r = await parse(`function* counter(): Generator<number> { yield 1; }`);
    expect(r.functions[0].isGenerator).toBe(true);
    expect(r.functions[0].name).toBe('counter');
  });

  it('captures function body as a string', async () => {
    const r = await parse(`function add(a: number, b: number): number { return a + b; }`);
    expect(r.functions[0].body).toContain('return a + b');
  });

  it('captures TypeScript parameter types', async () => {
    const r = await parse(`function f(x: number, y: string): void {}`);
    expect(r.functions[0].params).toMatchObject([
      { name: 'x', type: 'number', optional: false },
      { name: 'y', type: 'string', optional: false },
    ]);
  });

  it('captures optional parameters', async () => {
    const r = await parse(`function f(a: string, b?: number): void {}`);
    expect(r.functions[0].params[0].optional).toBe(false);
    expect(r.functions[0].params[1].optional).toBe(true);
  });

  it('captures rest parameters', async () => {
    const r = await parse(`function f(...args: string[]): void {}`);
    expect(r.functions[0].params[0]).toMatchObject({ name: 'args', rest: true });
  });

  it('captures destructured parameters', async () => {
    const r = await parse(`function f({ a, b }: { a: number; b: string }): void {}`);
    expect(r.functions[0].params[0].destructured).toBe(true);
  });
});

// ─── F1.1 – isExported wiring ─────────────────────────────────────────────────

describe('F1.1 – isExported wiring', () => {
  it('marks exported function declaration as isExported', async () => {
    const r = await parse(`export function add(a: number, b: number): number { return a + b; }`);
    expect(r.functions[0].isExported).toBe(true);
  });

  it('does not mark non-exported function as isExported', async () => {
    const r = await parse(`function internal(): void {}`);
    expect(r.functions[0].isExported).toBe(false);
  });

  it('marks multiple exports correctly', async () => {
    const r = await parse(`
      export function a(): void {}
      function b(): void {}
      export function c(): void {}
    `);
    const byName = Object.fromEntries(r.functions.map(f => [f.name, f]));
    expect(byName['a'].isExported).toBe(true);
    expect(byName['b'].isExported).toBe(false);
    expect(byName['c'].isExported).toBe(true);
  });
});

// ─── F1.2 – Class extraction ──────────────────────────────────────────────────

describe('F1.2 – class extraction', () => {
  it('extracts a basic class declaration', async () => {
    const r = await parse(`class Animal { speak(): void {} }`);
    expect(r.classes).toHaveLength(1);
    expect(r.classes[0].name).toBe('Animal');
    expect(r.classes[0].methods).toHaveLength(1);
  });

  it('captures superclass', async () => {
    const r = await parse(`class Dog extends Animal { bark(): void {} }`);
    expect(r.classes[0].superClass).toBe('Animal');
  });

  it('captures implements interfaces', async () => {
    const r = await parse(`class Repo implements Serializable, Loggable { save(): void {} }`);
    expect(r.classes[0].interfaces).toEqual(['Serializable', 'Loggable']);
  });

  it('captures class properties', async () => {
    const r = await parse(`
      class User {
        private name: string = '';
        public age: number = 0;
      }
    `);
    const props = r.classes[0].properties;
    expect(props.find(p => p.name === 'name')).toMatchObject({ isStatic: false, visibility: 'private' });
    expect(props.find(p => p.name === 'age')).toMatchObject({ visibility: 'public' });
  });

  it('marks exported class as isExported', async () => {
    const r = await parse(`export class MyService {}`);
    expect(r.classes[0].isExported).toBe(true);
  });

  it('captures abstract class', async () => {
    const r = await parse(`abstract class Shape { abstract area(): number; }`);
    expect(r.classes[0].isAbstract).toBe(true);
  });

  it('captures static methods on class', async () => {
    const r = await parse(`class Factory { static create(): Factory { return new Factory(); } }`);
    expect(r.classes[0].methods[0].isStatic).toBe(true);
  });

  it('captures method visibility modifiers', async () => {
    const r = await parse(`class Service { private connect(): void {} }`);
    expect(r.classes[0].methods[0].visibility).toBe('private');
  });
});

// ─── F1.3 – Import extraction ─────────────────────────────────────────────────

describe('F1.3 – import extraction', () => {
  it('extracts named imports', async () => {
    const r = await parse(`import { a, b } from './module';`);
    expect(r.imports[0]).toMatchObject({ source: './module', specifiers: ['a', 'b'], isDefault: false });
  });

  it('extracts default import', async () => {
    const r = await parse(`import React from 'react';`);
    expect(r.imports[0]).toMatchObject({ source: 'react', isDefault: true, specifiers: ['React'] });
  });

  it('extracts namespace import with alias', async () => {
    const r = await parse(`import * as path from 'path';`);
    expect(r.imports[0]).toMatchObject({ source: 'path', isNamespace: true, alias: 'path' });
  });

  it('extracts side-effect import', async () => {
    const r = await parse(`import 'reflect-metadata';`);
    expect(r.imports[0]).toMatchObject({ source: 'reflect-metadata', specifiers: [], isDefault: false });
  });

  it('extracts type-only import', async () => {
    const r = await parse(`import type { User } from './types';`);
    expect(r.imports[0]).toMatchObject({ source: './types', isTypeOnly: true, specifiers: ['User'] });
  });

  it('extracts dynamic import', async () => {
    const r = await parse(`const mod = await import('./heavy');`);
    const dyn = r.imports.find(i => i.isDynamic);
    expect(dyn).toBeDefined();
    expect(dyn!.source).toBe('./heavy');
  });
});

// ─── F1.4 – Export extraction ─────────────────────────────────────────────────

describe('F1.4 – export extraction', () => {
  it('extracts exported function', async () => {
    const r = await parse(`export function hello(): void {}`);
    expect(r.exports).toContainEqual(expect.objectContaining({ name: 'hello', kind: 'function' }));
  });

  it('extracts exported class', async () => {
    const r = await parse(`export class Foo {}`);
    expect(r.exports).toContainEqual(expect.objectContaining({ name: 'Foo', kind: 'class' }));
  });

  it('extracts exported const', async () => {
    const r = await parse(`export const VERSION = '1.0';`);
    expect(r.exports).toContainEqual(expect.objectContaining({ name: 'VERSION', kind: 'variable' }));
  });

  it('extracts default export', async () => {
    const r = await parse(`export default function main() {}`);
    expect(r.exports).toContainEqual(expect.objectContaining({ isDefault: true }));
  });

  it('extracts named re-export with source', async () => {
    const r = await parse(`export { add, multiply } from './math';`);
    const exp = r.exports.find(e => e.name === 'add');
    expect(exp).toMatchObject({ isReExport: true, source: './math' });
  });

  it('extracts export * from module', async () => {
    const r = await parse(`export * from './utils';`);
    expect(r.exports[0]).toMatchObject({ name: '*', isReExport: true, source: './utils' });
  });

  it('extracts type export', async () => {
    const r = await parse(`export type UserId = string;`);
    expect(r.exports).toContainEqual(expect.objectContaining({ name: 'UserId', kind: 'type' }));
  });

  it('extracts interface export', async () => {
    const r = await parse(`export interface Config { debug: boolean; }`);
    expect(r.exports).toContainEqual(expect.objectContaining({ name: 'Config', kind: 'type' }));
  });
});

// ─── Acceptance criteria: examples/sample-project ────────────────────────────

describe('acceptance criteria – sample-project', () => {
  const sampleDir = path.join(__dirname, '..', 'examples', 'sample-project');

  it('math.ts: 3 exported functions (add, multiply, divide)', async () => {
    const r = await parseSourceFile(path.join(sampleDir, 'math.ts'));
    expect(r).not.toBeNull();
    const exported = r!.functions.filter(f => f.isExported).map(f => f.name);
    expect(exported).toEqual(expect.arrayContaining(['add', 'multiply', 'divide']));
    expect(exported).toHaveLength(3);
  });

  it('math.ts: functions carry return type and parameter types', async () => {
    const r = await parseSourceFile(path.join(sampleDir, 'math.ts'));
    const add = r!.functions.find(f => f.name === 'add')!;
    expect(add.returnType).toBe('number');
    expect(add.params).toMatchObject([
      { name: 'a', type: 'number' },
      { name: 'b', type: 'number' },
    ]);
  });

  it('utils.ts: 2 exported functions (greet, capitalize)', async () => {
    const r = await parseSourceFile(path.join(sampleDir, 'utils.ts'));
    expect(r).not.toBeNull();
    const exported = r!.functions.filter(f => f.isExported).map(f => f.name);
    expect(exported).toEqual(expect.arrayContaining(['greet', 'capitalize']));
    expect(exported).toHaveLength(2);
  });

  it('index.ts: 1 exported function (run) and 2 import statements', async () => {
    const r = await parseSourceFile(path.join(sampleDir, 'index.ts'));
    expect(r).not.toBeNull();
    const exported = r!.functions.filter(f => f.isExported).map(f => f.name);
    expect(exported).toContain('run');
    expect(exported).toHaveLength(1);
    expect(r!.imports.length).toBeGreaterThanOrEqual(2);
  });
});
