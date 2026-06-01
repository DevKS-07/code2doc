import { Command } from "commander";
import { VERSION } from "../constants";
import { initCommand } from "./commands/init";
import { generateCommand } from "./commands/generate";
import { explainCommand } from "./commands/explain";
import { graphCommand } from "./commands/graph";
import { inspectCommand } from "./commands/inspect";

export function buildCLI(): Command {
  const program = new Command();

  program
    .name("code2doc")
    .description("Code2Doc AI — Semantic Documentation Generator")
    .version(VERSION);

  program
    .command("init")
    .description("Initialize the semantic index for a repository")
    .option("-d, --dir <path>", "Target directory (default: cwd)")
    .action(initCommand);

  program
    .command("generate")
    .description("Generate documentation for the codebase")
    .option("-d, --dir <path>", "Target directory (default: cwd)")
    .option(
      "-p, --provider <name>",
      "LLM provider: openai | anthropic | local | mock",
    )
    .option("-f, --format <fmt>", "Output format: markdown | html | json")
    .option("--full-graph", "Include all nodes in dependency graph diagrams")
    .action(generateCommand);

  program
    .command("explain")
    .description(
      "Explain the codebase purpose, module structure, and data flow",
    )
    .option("-d, --dir <path>", "Target directory (default: cwd)")
    .action(explainCommand);

  program
    .command("graph")
    .description("Print a Mermaid dependency or call graph")
    .option("-d, --dir <path>", "Target directory (default: cwd)")
    .option("-t, --type <type>", "Graph type: dependency | call", "dependency")
    .action(graphCommand);

  program
    .command("inspect")
    .description("Show semantic index status: file counts, graph stats, and changes since last run")
    .option("-d, --dir <path>", "Target directory (default: cwd)")
    .action(inspectCommand);

  return program;
}
