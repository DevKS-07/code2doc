import { FunctionNode, ParamNode } from "../../types";

export function extractFunctions(
  ast: any,
  filePath: string,
  source: string,
): FunctionNode[] {
  const functions: FunctionNode[] = [];

  function walk(node: any): void {
    if (!node) return;

    if (
      node.type === "function_declaration" ||
      node.type === "generator_function_declaration"
    ) {
      functions.push(fromFunctionDecl(node, filePath, source));
    } else if (
      node.type === "method_definition" ||
      node.type === "abstract_method_signature"
    ) {
      functions.push(fromMethodDef(node, filePath, source));
    } else if (
      node.type === "lexical_declaration" ||
      node.type === "variable_declaration"
    ) {
      for (const child of node.children ?? []) {
        if (child.type === "variable_declarator") {
          const fn = fromVariableDeclarator(child, filePath, source);
          if (fn) functions.push(fn);
        }
      }
    }

    for (const child of node.children ?? []) {
      walk(child);
    }
  }

  walk(ast);
  return functions;
}

// ─── Named function / generator declarations ────────────────────────────────

function fromFunctionDecl(
  node: any,
  filePath: string,
  source: string,
): FunctionNode {
  const nameNode =
    node.childForFieldName?.("name") ??
    node.children?.find((c: any) => c.type === "identifier");
  const paramsNode =
    node.childForFieldName?.("parameters") ??
    node.children?.find((c: any) => c.type === "formal_parameters");
  const returnTypeNode = node.childForFieldName?.("return_type");
  const bodyNode =
    node.childForFieldName?.("body") ??
    node.children?.find((c: any) => c.type === "statement_block");

  return {
    name: nameNode?.text ?? "anonymous",
    params: paramsNode ? extractParams(paramsNode) : [],
    returnType: extractTypeAnnotation(returnTypeNode),
    body: bodyNode
      ? source.slice(bodyNode.startIndex, bodyNode.endIndex)
      : undefined,
    isAsync: hasChildOfType(node, "async"),
    isGenerator: node.type === "generator_function_declaration",
    isExported: false,
    isStatic: false,
    decorators: extractDecorators(node),
    startLine: node.startPosition?.row ?? 0,
    endLine: node.endPosition?.row ?? 0,
    filePath,
  };
}

// ─── Method definitions inside class bodies ──────────────────────────────────

function fromMethodDef(
  node: any,
  filePath: string,
  source: string,
): FunctionNode {
  const nameNode =
    node.childForFieldName?.("name") ??
    node.children?.find(
      (c: any) =>
        c.type === "property_identifier" || c.type === "identifier",
    );
  const paramsNode =
    node.childForFieldName?.("parameters") ??
    node.children?.find((c: any) => c.type === "formal_parameters");
  const returnTypeNode = node.childForFieldName?.("return_type");
  const bodyNode =
    node.childForFieldName?.("body") ??
    node.children?.find((c: any) => c.type === "statement_block");
  const accessMod = node.children?.find(
    (c: any) => c.type === "accessibility_modifier",
  );

  return {
    name: nameNode?.text ?? "anonymous",
    params: paramsNode ? extractParams(paramsNode) : [],
    returnType: extractTypeAnnotation(returnTypeNode),
    body: bodyNode
      ? source.slice(bodyNode.startIndex, bodyNode.endIndex)
      : undefined,
    isAsync: hasChildOfType(node, "async"),
    isGenerator: false,
    isExported: false,
    isStatic: hasChildOfType(node, "static"),
    visibility: accessMod?.text as "public" | "private" | "protected" | undefined,
    decorators: extractDecorators(node),
    startLine: node.startPosition?.row ?? 0,
    endLine: node.endPosition?.row ?? 0,
    filePath,
  };
}

// ─── Arrow functions and function expressions assigned to variables ───────────
// Handles:  const f = () => {}
//           const f = function() {}
//           const f = function* gen() {}

function fromVariableDeclarator(
  node: any,
  filePath: string,
  source: string,
): FunctionNode | null {
  const nameNode =
    node.childForFieldName?.("name") ??
    node.children?.find((c: any) => c.type === "identifier");

  const valueNode =
    node.childForFieldName?.("value") ??
    node.children?.find((c: any) =>
      ["arrow_function", "function_expression", "function", "generator_function"].includes(c.type),
    );

  if (
    !valueNode ||
    !["arrow_function", "function_expression", "function", "generator_function"].includes(
      valueNode.type,
    )
  ) {
    return null;
  }

  // Arrow functions may have a single bare identifier as their parameter
  // (e.g. `x => x`) — the grammar uses a 'parameter' field, not 'parameters'.
  const paramsNode = valueNode.childForFieldName?.("parameters");
  const singleParam = !paramsNode
    ? valueNode.childForFieldName?.("parameter")
    : null;

  const returnTypeNode = valueNode.childForFieldName?.("return_type");
  const bodyNode = valueNode.childForFieldName?.("body");

  let params: ParamNode[];
  if (paramsNode) {
    params = extractParams(paramsNode);
  } else if (singleParam) {
    params = [{ name: singleParam.text, optional: false }];
  } else {
    params = [];
  }

  return {
    name: nameNode?.text ?? "anonymous",
    params,
    returnType: extractTypeAnnotation(returnTypeNode),
    body: bodyNode
      ? source.slice(bodyNode.startIndex, bodyNode.endIndex)
      : undefined,
    isAsync: hasChildOfType(valueNode, "async"),
    isGenerator: valueNode.type === "generator_function",
    isExported: false,
    isStatic: false,
    decorators: [],
    startLine: node.startPosition?.row ?? 0,
    endLine: node.endPosition?.row ?? 0,
    filePath,
  };
}

// ─── Parameter extraction ────────────────────────────────────────────────────

function extractParams(paramsNode: any): ParamNode[] {
  const params: ParamNode[] = [];
  for (const child of paramsNode.children ?? []) {
    switch (child.type) {
      case "identifier":
        // Plain JS param: function(a, b)
        params.push({ name: child.text, optional: false });
        break;

      case "required_parameter":
        params.push(fromTsParam(child, false));
        break;

      case "optional_parameter":
        params.push(fromTsParam(child, true));
        break;

      case "rest_parameter": {
        // ...args: string[]
        const restName = child.children?.find(
          (c: any) => c.type === "identifier",
        );
        const restType = child.childForFieldName?.("type") ??
          child.children?.find((c: any) => c.type === "type_annotation");
        params.push({
          name: restName?.text ?? "args",
          type: extractTypeAnnotation(restType),
          optional: false,
          rest: true,
        });
        break;
      }

      case "assignment_pattern": {
        // Default-value param in plain JS: function(a = 1)
        const assignName = child.children?.find(
          (c: any) => c.type === "identifier",
        );
        const assignDefault =
          child.childForFieldName?.("right") ??
          child.children?.find((_: any, i: number) => i > 0);
        params.push({
          name: assignName?.text ?? "param",
          optional: true,
          defaultValue: assignDefault?.text,
        });
        break;
      }

      case "object_pattern":
      case "array_pattern":
        // Bare destructured param (JS): function({ a, b })
        params.push({ name: child.text, optional: false, destructured: true });
        break;

      // commas, parens — skip
    }
  }
  return params;
}

// Extracts a single TypeScript required_parameter or optional_parameter node.
function fromTsParam(node: any, optional: boolean): ParamNode {
  const firstChild = node.children?.[0];

  // Rest parameter emitted as required_parameter with a rest_pattern child:
  // `...args: string[]` → required_parameter { rest_pattern { "..." identifier } type_annotation }
  if (firstChild?.type === "rest_pattern") {
    const nameNode = firstChild.children?.find(
      (c: any) => c.type === "identifier",
    );
    const typeNode =
      node.childForFieldName?.("type") ??
      node.children?.find((c: any) => c.type === "type_annotation");
    return {
      name: nameNode?.text ?? "args",
      type: extractTypeAnnotation(typeNode),
      optional: false,
      rest: true,
    };
  }

  // Destructured parameter: ({ a, b }: Type) or ([a, b]: Type)
  if (
    firstChild?.type === "object_pattern" ||
    firstChild?.type === "array_pattern"
  ) {
    const typeNode =
      node.childForFieldName?.("type") ??
      node.children?.find((c: any) => c.type === "type_annotation");
    return {
      name: firstChild.text,
      type: extractTypeAnnotation(typeNode),
      optional,
      destructured: true,
    };
  }

  const nameNode = node.children?.find((c: any) => c.type === "identifier");
  const typeNode =
    node.childForFieldName?.("type") ??
    node.children?.find((c: any) => c.type === "type_annotation");
  const defaultNode = node.childForFieldName?.("value");

  return {
    name: nameNode?.text ?? "param",
    type: extractTypeAnnotation(typeNode),
    optional,
    defaultValue: defaultNode?.text,
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Strip the leading ':' that tree-sitter includes in type_annotation text.
function extractTypeAnnotation(node: any): string | undefined {
  if (!node) return undefined;
  const text = node.text?.replace(/^:\s*/, "").trim();
  return text || undefined;
}

function hasChildOfType(node: any, type: string): boolean {
  return node.children?.some((c: any) => c.type === type) ?? false;
}

function extractDecorators(node: any): string[] {
  return (
    node.children
      ?.filter((c: any) => c.type === "decorator")
      .map((c: any) => c.text) ?? []
  );
}
