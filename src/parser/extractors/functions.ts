import { FunctionNode, ParamNode } from "../../types";

export function extractFunctions(
  ast: any,
  filePath: string,
  _source: string,
): FunctionNode[] {
  const functions: FunctionNode[] = [];

  function walk(node: any): void {
    if (!node) return;

    const isFunctionDecl = node.type === "function_declaration";
    const isMethodDef = node.type === "method_definition";
    const isArrowWithName =
      node.type === "lexical_declaration" &&
      node.children?.some(
        (c: any) =>
          c.type === "variable_declarator" &&
          c.children?.some((cc: any) => cc.type === "arrow_function"),
      );

    if (isFunctionDecl || isMethodDef) {
      const nameNode =
        node.childForFieldName?.("name") ??
        node.children?.find((c: any) => c.type === "identifier");
      const paramsNode =
        node.childForFieldName?.("parameters") ??
        node.children?.find((c: any) => c.type === "formal_parameters");

      functions.push({
        name: nameNode?.text ?? "anonymous",
        params: paramsNode ? extractParams(paramsNode) : [],
        isAsync: node.children?.some((c: any) => c.type === "async") ?? false,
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
  return functions;
}

function extractParams(paramsNode: any): ParamNode[] {
  const params: ParamNode[] = [];
  for (const child of paramsNode.children ?? []) {
    if (child.type === "identifier") {
      params.push({ name: child.text, optional: false });
    } else if (
      child.type === "required_parameter" ||
      child.type === "optional_parameter"
    ) {
      const nameNode = child.children?.find(
        (c: any) => c.type === "identifier",
      );
      const typeNode = child.children?.find(
        (c: any) => c.type === "type_annotation",
      );
      params.push({
        name: nameNode?.text ?? "param",
        type: typeNode?.children?.find((c: any) => c.type !== ":")?.text,
        optional: child.type === "optional_parameter",
      });
    }
  }
  return params;
}
