import * as fs from 'fs';
import * as path from 'path';

export interface TsConfig {
  baseUrl?: string;
  paths?: Record<string, string[]>;
}

const EXTENSION_CANDIDATES = [
  '', '.ts', '.tsx', '.js', '.jsx',
  '/index.ts', '/index.tsx', '/index.js', '/index.jsx',
];

export function loadTsConfig(rootDir: string): TsConfig {
  const tsConfigPath = path.join(rootDir, 'tsconfig.json');
  if (!fs.existsSync(tsConfigPath)) return {};
  try {
    const raw = JSON.parse(fs.readFileSync(tsConfigPath, 'utf-8'));
    const opts = raw?.compilerOptions ?? {};
    return {
      baseUrl: opts.baseUrl,
      paths: opts.paths,
    };
  } catch {
    return {};
  }
}

export function resolveImportSource(
  source: string,
  fromFile: string,
  rootDir: string,
  knownFiles: Set<string>,
  tsConfig: TsConfig,
): string | null {
  // 1. tsconfig paths (e.g., "@/*" → ["src/*"])
  if (tsConfig.paths) {
    const resolved = resolveWithPaths(source, rootDir, knownFiles, tsConfig);
    if (resolved) return resolved;
  }

  // 2. baseUrl-relative (non-relative imports when baseUrl is set)
  if (tsConfig.baseUrl && !source.startsWith('.')) {
    const absoluteBase = path.resolve(rootDir, tsConfig.baseUrl);
    const resolved = tryExtensions(path.join(absoluteBase, source), rootDir, knownFiles);
    if (resolved) return resolved;
  }

  // 3. Relative import
  if (source.startsWith('.')) {
    const base = path.resolve(path.dirname(fromFile), source);
    return tryExtensions(base, rootDir, knownFiles);
  }

  return null;
}

function resolveWithPaths(
  source: string,
  rootDir: string,
  knownFiles: Set<string>,
  tsConfig: TsConfig,
): string | null {
  const { paths = {}, baseUrl } = tsConfig;
  const absoluteBase = baseUrl ? path.resolve(rootDir, baseUrl) : rootDir;

  for (const [pattern, replacements] of Object.entries(paths)) {
    const captured = matchPattern(pattern, source);
    if (captured === null) continue;

    for (const replacement of replacements) {
      const substituted = replacement.replace('*', captured);
      const base = path.resolve(absoluteBase, substituted);
      const resolved = tryExtensions(base, rootDir, knownFiles);
      if (resolved) return resolved;
    }
  }

  return null;
}

// Returns the captured wildcard string if source matches pattern, or null if no match.
// Only supports a single '*' wildcard (TypeScript path pattern convention).
function matchPattern(pattern: string, source: string): string | null {
  const starIdx = pattern.indexOf('*');
  if (starIdx === -1) {
    return pattern === source ? '' : null;
  }
  const prefix = pattern.slice(0, starIdx);
  const suffix = pattern.slice(starIdx + 1);
  if (!source.startsWith(prefix)) return null;
  if (suffix && !source.endsWith(suffix)) return null;
  return source.slice(prefix.length, source.length - suffix.length);
}

function tryExtensions(base: string, rootDir: string, knownFiles: Set<string>): string | null {
  for (const ext of EXTENSION_CANDIDATES) {
    const rel = path.relative(rootDir, base + ext).replace(/\\/g, '/');
    if (knownFiles.has(rel)) return rel;
  }
  return null;
}
