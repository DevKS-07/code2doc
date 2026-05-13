import { ImportNode } from "../../types";

export function extractImports(ast: any, _source: string): ImportNode[] {
  const imports: ImportNode[] = [];

  function walk(node: any): void {
    if (!node) return;

    if (node.type === "import_statement") {
      imports.push(...fromImportStatement(node));
    } else if (node.type === "call_expression") {
      const dynamic = fromDynamicImport(node);
      if (dynamic) imports.push(dynamic);
    }

    for (const child of node.children ?? []) {
      walk(child);
    }
  }

  walk(ast);
  return imports;
}

// ─── Static import_statement ─────────────────────────────────────────────────

function fromImportStatement(node: any): ImportNode[] {
  const sourceNode = node.children?.find((c: any) => c.type === "string");
  const source = sourceNode?.text?.replace(/['"]/g, "") ?? "";

  // `import type { X } from 'y'` — the 'type' keyword sits as a direct child
  // between 'import' and the import_clause.
  const isTypeOnly =
    node.children?.some(
      (c: any, i: number) =>
        c.text === "type" && i > 0 && node.children[i - 1]?.text === "import",
    ) ?? false;

  const clauseNode = node.children?.find(
    (c: any) => c.type === "import_clause" || c.type === "named_imports",
  );

  // Side-effect import: `import 'module'` — no clause at all.
  if (!clauseNode) {
    return [{ source, specifiers: [], isDefault: false, isNamespace: false, isTypeOnly }];
  }

  const specifiers: string[] = [];
  let isDefault = false;
  let isNamespace = false;
  let alias: string | undefined;

  for (const child of clauseNode.children ?? []) {
    if (child.type === "identifier") {
      // Default import: `import Foo from 'x'`
      isDefault = true;
      specifiers.push(child.text);
    } else if (child.type === "namespace_import") {
      // Namespace import: `import * as ns from 'x'`
      isNamespace = true;
      const aliasNode = child.children?.find(
        (c: any) => c.type === "identifier",
      );
      alias = aliasNode?.text;
    } else if (child.type === "named_imports") {
      for (const spec of child.children ?? []) {
        if (spec.type === "import_specifier") {
          // Use the local alias if present (`import { foo as bar }` → 'bar'),
          // otherwise the original name.
          const nameNodes = spec.children?.filter(
            (c: any) => c.type === "identifier",
          );
          if (nameNodes?.length > 0) {
            specifiers.push(nameNodes[nameNodes.length - 1].text);
          }
        }
      }
    }
  }

  return [{ source, specifiers, isDefault, isNamespace, alias, isTypeOnly }];
}

// ─── Dynamic import call: import('./x') ──────────────────────────────────────

function fromDynamicImport(node: any): ImportNode | null {
  const funcNode =
    node.childForFieldName?.("function") ?? node.children?.[0];
  // The import keyword in a call expression has type 'import'
  if (funcNode?.type !== "import" && funcNode?.text !== "import") return null;

  const argsNode =
    node.childForFieldName?.("arguments") ??
    node.children?.find((c: any) => c.type === "arguments");
  const pathNode = argsNode?.children?.find((c: any) => c.type === "string");
  if (!pathNode) return null;

  return {
    source: pathNode.text.replace(/['"]/g, ""),
    specifiers: [],
    isDefault: false,
    isNamespace: false,
    isDynamic: true,
  };
}
