import { ClassNode } from '../../types';
import { extractFunctions } from './functions';

export function extractClasses(ast: any, filePath: string, source: string): ClassNode[] {
  const classes: ClassNode[] = [];

  function walk(node: any): void {
    if (!node) return;

    if (node.type === 'class_declaration') {
      const nameNode = node.childForFieldName?.('name') ?? node.children?.find((c: any) => c.type === 'type_identifier' || c.type === 'identifier');
      const bodyNode = node.childForFieldName?.('body') ?? node.children?.find((c: any) => c.type === 'class_body');
      const superNode = node.childForFieldName?.('superclass');

      classes.push({
        name: nameNode?.text ?? 'AnonymousClass',
        methods: bodyNode ? extractFunctions(bodyNode, filePath, source) : [],
        properties: [],
        superClass: superNode?.text,
        isExported: false,
        startLine: node.startPosition?.row ?? 0,
        endLine: node.endPosition?.row ?? 0,
        filePath,
      });
    }

    for (const child of node.children ?? []) {
      walk(child);
    }
  }

  walk(ast);
  return classes;
}
