import { ExportNode } from "../../types";

export function extractExports(ast: any, _source: string): ExportNode[] {
  const exports: ExportNode[] = [];

  function walk(node: any): void {
    if (!node) return;

    if (node.type === "export_statement") {
      exports.push(...fromExportStatement(node));
      // Don't recurse into the export — inner nodes are not top-level exports.
      return;
    }

    for (const child of node.children ?? []) {
      walk(child);
    }
  }

  walk(ast);
  return exports;
}

function fromExportStatement(node: any): ExportNode[] {
  const isDefault =
    node.children?.some((c: any) => c.text === "default") ?? false;

  // Re-export source string, present on `export {...} from 'x'` and `export * from 'x'`
  const sourceNode = node.children?.find((c: any) => c.type === "string");
  const source = sourceNode?.text?.replace(/['"]/g, "");

  // ── export { x, y } from 'module'  /  export { x }  ────────────────────────
  const exportClause = node.children?.find(
    (c: any) => c.type === "export_clause",
  );
  if (exportClause) {
    const result: ExportNode[] = [];
    for (const spec of exportClause.children ?? []) {
      if (spec.type !== "export_specifier") continue;
      // export_specifier may have an alias: `x as y` — use the last identifier
      const nameNodes = spec.children?.filter(
        (c: any) => c.type === "identifier",
      );
      const name =
        nameNodes?.[nameNodes.length - 1]?.text ?? "unknown";
      result.push({
        name,
        isDefault: false,
        kind: "variable",
        source,
        isReExport: !!source,
      });
    }
    return result;
  }

  // ── export * from 'module'  /  export * as ns from 'module'  ────────────────
  if (node.children?.some((c: any) => c.text === "*")) {
    const nsExport = node.children?.find(
      (c: any) => c.type === "namespace_export",
    );
    const aliasNode = nsExport?.children?.find(
      (c: any) => c.type === "identifier",
    );
    return [
      {
        name: aliasNode?.text ?? "*",
        isDefault: false,
        kind: "variable",
        source,
        isReExport: true,
      },
    ];
  }

  // ── export type X = ...  /  export interface X {} ───────────────────────────
  const typeDeclNode = node.children?.find((c: any) =>
    ["type_alias_declaration", "interface_declaration"].includes(c.type),
  );
  if (typeDeclNode) {
    const nameNode =
      typeDeclNode.childForFieldName?.("name") ??
      typeDeclNode.children?.find(
        (c: any) => c.type === "type_identifier" || c.type === "identifier",
      );
    return [
      {
        name: nameNode?.text ?? "unknown",
        isDefault,
        kind: "type",
      },
    ];
  }

  // ── export function f() {}  /  export class C {}  /  export const x = ...  ─
  const declNode = node.children?.find((c: any) =>
    [
      "function_declaration",
      "generator_function_declaration",
      "class_declaration",
      "abstract_class_declaration",
      "lexical_declaration",
      "variable_declaration",
    ].includes(c.type),
  );

  if (declNode) {
    const kind: ExportNode["kind"] =
      declNode.type === "function_declaration" ||
      declNode.type === "generator_function_declaration"
        ? "function"
        : declNode.type === "class_declaration" ||
            declNode.type === "abstract_class_declaration"
          ? "class"
          : "variable";

    const nameNode =
      declNode.childForFieldName?.("name") ??
      declNode.children?.find(
        (c: any) => c.type === "identifier" || c.type === "type_identifier",
      );

    // lexical_declaration may have multiple declarators: export const a = 1, b = 2
    if (
      declNode.type === "lexical_declaration" ||
      declNode.type === "variable_declaration"
    ) {
      const declarators = declNode.children?.filter(
        (c: any) => c.type === "variable_declarator",
      );
      if (declarators?.length > 0) {
        return declarators.map((d: any) => {
          const dName =
            d.childForFieldName?.("name") ??
            d.children?.find((c: any) => c.type === "identifier");
          return {
            name: dName?.text ?? "unknown",
            isDefault,
            kind: "variable" as ExportNode["kind"],
          };
        });
      }
    }

    return [{ name: nameNode?.text ?? "unknown", isDefault, kind }];
  }

  // ── export default <expression>  ────────────────────────────────────────────
  if (isDefault) {
    return [{ name: "default", isDefault: true, kind: "variable" }];
  }

  return [];
}
