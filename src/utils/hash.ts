import * as crypto from 'crypto';
import * as fs from 'fs';

export function hashString(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function hashFile(filePath: string): string {
  const content = fs.readFileSync(filePath, 'utf-8');
  return hashString(content);
}

export function buildFileHashMap(filePaths: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const fp of filePaths) {
    try {
      map[fp] = hashFile(fp);
    } catch {
      // skip unreadable files
    }
  }
  return map;
}
