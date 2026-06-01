import * as fs from 'fs';
import * as path from 'path';
import { ModuleDoc, RepoDoc, OutputFormat } from '../types';
import {
  formatModuleDoc,
  formatRepoDoc,
  formatFunctionAggregation,
  formatArchitectureDoc,
} from './formatters/markdown';
import { formatModuleDocHtml, formatRepoDocHtml } from './formatters/html';
import { formatModuleDocJson, formatRepoDocJson } from './formatters/json';
import { buildOutputStructure, moduleDocPath, functionDocPath, architecturePath, diagramPath } from './structureBuilder';
import { ensureDir } from '../utils/helpers';
import { logger } from '../utils/logger';

export class OutputWriter {
  constructor(
    private readonly outputDir: string,
    private readonly format: OutputFormat = 'markdown',
    private readonly rootDir: string = process.cwd(),
  ) {}

  init(): void {
    buildOutputStructure(this.outputDir);
  }

  writeModuleDoc(doc: ModuleDoc): void {
    const ext = this.format === 'html' ? '.html' : this.format === 'json' ? '.json' : '.md';
    const filePath = moduleDocPath(this.outputDir, doc.filePath, this.rootDir, ext);
    ensureDir(path.dirname(filePath));

    const content =
      this.format === 'html' ? formatModuleDocHtml(doc) :
      this.format === 'json' ? formatModuleDocJson(doc) :
      formatModuleDoc(doc);

    fs.writeFileSync(filePath, content, 'utf-8');
    logger.debug(`Wrote ${path.relative(process.cwd(), filePath)}`);
  }

  writeRepoDoc(doc: RepoDoc): void {
    const ext = this.format === 'html' ? '.html' : this.format === 'json' ? '.json' : '.md';
    const content =
      this.format === 'html' ? formatRepoDocHtml(doc) :
      this.format === 'json' ? formatRepoDocJson(doc) :
      formatRepoDoc(doc);

    const filePath = path.join(this.outputDir, `README${ext}`);
    fs.writeFileSync(filePath, content, 'utf-8');
    logger.success(`README written to ${path.relative(process.cwd(), filePath)}`);
  }

  writeFunctionAggregation(doc: ModuleDoc): void {
    const ext = this.format === 'html' ? '.html' : this.format === 'json' ? '.json' : '.md';
    const filePath = functionDocPath(this.outputDir, doc.filePath, this.rootDir, ext);
    ensureDir(path.dirname(filePath));
    fs.writeFileSync(filePath, formatFunctionAggregation(doc.filePath, this.rootDir, doc.functions), 'utf-8');
    logger.debug(`Wrote ${path.relative(process.cwd(), filePath)}`);
  }

  writeArchitectureDoc(architecture: string): void {
    const filePath = architecturePath(this.outputDir);
    fs.writeFileSync(filePath, formatArchitectureDoc(architecture), 'utf-8');
    logger.debug(`Architecture written to ${path.relative(process.cwd(), filePath)}`);
  }

  // Remove the generated module + function pages for a deleted source file
  // (relPath is rootDir-relative, e.g. "src/old.ts"), keeping docs/ in sync.
  removeDocsForSource(relPath: string): void {
    const ext = this.format === 'html' ? '.html' : this.format === 'json' ? '.json' : '.md';
    const absSource = path.join(this.rootDir, relPath);
    const targets = [
      moduleDocPath(this.outputDir, absSource, this.rootDir, ext),
      functionDocPath(this.outputDir, absSource, this.rootDir, ext),
    ];
    for (const p of targets) {
      if (fs.existsSync(p)) {
        fs.unlinkSync(p);
        logger.debug(`Removed ${path.relative(process.cwd(), p)}`);
      }
    }
  }

  writeInteractiveGraph(name: string, html: string): void {
    const filePath = path.join(this.outputDir, 'diagrams', `${name}.html`);
    fs.writeFileSync(filePath, html, 'utf-8');
    logger.debug(`Interactive graph written to ${path.relative(process.cwd(), filePath)}`);
  }

  writeDiagram(name: string, content: string): void {
    const filePath = diagramPath(this.outputDir, name);
    fs.writeFileSync(filePath, content, 'utf-8');
    logger.debug(`Diagram written to ${path.relative(process.cwd(), filePath)}`);
  }
}
