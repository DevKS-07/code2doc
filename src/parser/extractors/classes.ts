import { ClassNode, PropertyNode } from "../../types";
import { extractFunctions } from "./functions";

export function extractClasses(
  ast: any,
  filePath: string,
  source: string,
): ClassNode[] {
  const classes: ClassNode[] = [];

  function walk(node: any): void {
    if (!node) return;

    if (
      node.type === "class_declaration" ||
      node.type === "abstract_class_declaration"
    ) {
      classes.push(fromClassNode(node, filePath, source));
    } else if (node.type === "class_expression") {
      // Only extract if the expression has its own name (e.g. `class Foo {}`
      // assigned to a variable). Anonymous class expressions are skipped.
      const nameNode =
        node.childForFieldName?.("name") ??
        node.children?.find(
          (c: any) =>
            c.type === "type_identifier" || c.type === "identifier",
        );
      if (nameNode) {
        classes.push(fromClassNode(node, filePath, source));
      }
    }

    for (const child of node.children ?? []) {
      walk(child);
    }
  }

  walk(ast);
  return classes;
}

function fromClassNode(
  node: any,
  filePath: string,
  source: string,
): ClassNode {
  const nameNode =
    node.childForFieldName?.("name") ??
    node.children?.find(
      (c: any) => c.type === "type_identifier" || c.type === "identifier",
    );
  const bodyNode =
    node.childForFieldName?.("body") ??
    node.children?.find((c: any) => c.type === "class_body");
  const superNode = extractSuperClass(node);

  return {
    name: nameNode?.text ?? "AnonymousClass",
    methods: bodyNode ? extractFunctions(bodyNode, filePath, source) : [],
    properties: bodyNode ? extractProperties(bodyNode) : [],
    superClass: superNode,
    interfaces: extractInterfaces(node),
    isAbstract: node.type === "abstract_class_declaration",
    isExported: false,
    startLine: node.startPosition?.row ?? 0,
    endLine: node.endPosition?.row ?? 0,
    filePath,
  };
}

// ─── Superclass ───────────────────────────────────────────────────────────────
// tree-sitter-typescript nests the superclass inside class_heritage > extends_clause.
// There is no 'superclass' named field on the class node itself.

function extractSuperClass(classNode: any): string | undefined {
  for (const child of classNode.children ?? []) {
    if (child.type !== "class_heritage") continue;
    for (const hChild of child.children ?? []) {
      if (hChild.type !== "extends_clause") continue;
      // extends_clause children: "extends" keyword + the type expression
      const superNode = hChild.children?.find(
        (c: any) => c.text !== "extends",
      );
      return superNode?.text;
    }
  }
  return undefined;
}

// ─── Properties ──────────────────────────────────────────────────────────────
// tree-sitter-typescript uses 'public_field_definition' for all class fields
// regardless of visibility modifier.

function extractProperties(bodyNode: any): PropertyNode[] {
  const properties: PropertyNode[] = [];
  for (const child of bodyNode.children ?? []) {
    if (child.type !== "field_definition" && child.type !== "public_field_definition") continue;

    const nameNode =
      child.childForFieldName?.("name") ??
      child.children?.find(
        (c: any) =>
          c.type === "property_identifier" ||
          c.type === "private_property_identifier",
      );
    const typeNode =
      child.childForFieldName?.("type") ??
      child.children?.find((c: any) => c.type === "type_annotation");
    const accessMod = child.children?.find(
      (c: any) => c.type === "accessibility_modifier",
    );
    const isStatic =
      child.children?.some((c: any) => c.type === "static") ?? false;

    properties.push({
      name: nameNode?.text ?? "unknown",
      type: typeNode?.text?.replace(/^:\s*/, "").trim() || undefined,
      isStatic,
      visibility: (accessMod?.text as "public" | "private" | "protected") ??
        "public",
    });
  }
  return properties;
}

// ─── Implements clause ────────────────────────────────────────────────────────

function extractInterfaces(classNode: any): string[] | undefined {
  const interfaces: string[] = [];

  function scanForImplements(node: any): void {
    if (!node) return;
    if (node.type === "implements_clause") {
      for (const child of node.children ?? []) {
        // Skip the 'implements' keyword and commas
        if (child.text === "implements" || child.text === ",") continue;
        interfaces.push(child.text);
      }
      return;
    }
    for (const child of node.children ?? []) {
      scanForImplements(child);
    }
  }

  // implements is nested inside class_heritage
  for (const child of classNode.children ?? []) {
    if (child.type === "class_heritage") {
      scanForImplements(child);
    }
  }

  return interfaces.length > 0 ? interfaces : undefined;
}
