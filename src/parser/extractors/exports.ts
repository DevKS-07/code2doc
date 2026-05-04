import { ExportNode } from '../../types';

export function extractExports(ast: any, _source: string): ExportNode[] {
  const exports: ExportNode[] = [];

  function walk(node: any): void {
    if (!node) return;

    if (node.type === 'export_statement') {
      const isDefault = node.children?.some((c: any) => c.text === 'default') ?? false;

      const declNode = node.children?.find((c: any) =>
        ['function_declaration', 'class_declaration', 'lexical_declaration', 'variable_declaration'].includes(c.type)
      );

      if (declNode) {
        const nameNode = declNode.childForFieldName?.('name') ??
          declNode.children?.find((c: any) => c.type === 'identifier' || c.type === 'type_identifier');

        const kind = declNode.type === 'function_declaration' ? 'function'
          : declNode.type === 'class_declaration' ? 'class'
          : 'variable';

        exports.push({
          name: nameNode?.text ?? 'default',
          isDefault,
          kind: kind as ExportNode['kind'],
        });
      }
    }

    for (const child of node.children ?? []) {
      walk(child);
    }
  }

  walk(ast);
  return exports;
}
