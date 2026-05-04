import { ImportNode } from '../../types';

export function extractImports(ast: any, _source: string): ImportNode[] {
  const imports: ImportNode[] = [];

  function walk(node: any): void {
    if (!node) return;

    if (node.type === 'import_statement') {
      const sourceNode = node.children?.find((c: any) => c.type === 'string');
      const source = sourceNode?.text?.replace(/['"]/g, '') ?? '';

      const clauseNode = node.children?.find((c: any) =>
        c.type === 'import_clause' || c.type === 'named_imports'
      );

      const specifiers: string[] = [];
      let isDefault = false;
      let isNamespace = false;

      if (clauseNode) {
        for (const child of clauseNode.children ?? []) {
          if (child.type === 'identifier') { isDefault = true; specifiers.push(child.text); }
          if (child.type === 'namespace_import') { isNamespace = true; }
          if (child.type === 'named_imports') {
            for (const spec of child.children ?? []) {
              if (spec.type === 'import_specifier') {
                const name = spec.children?.find((c: any) => c.type === 'identifier');
                if (name) specifiers.push(name.text);
              }
            }
          }
        }
      }

      imports.push({ source, specifiers, isDefault, isNamespace });
    }

    for (const child of node.children ?? []) {
      walk(child);
    }
  }

  walk(ast);
  return imports;
}
