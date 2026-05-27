# Code2Doc AI

> Incremental, AI-enhanced documentation generator for JavaScript and TypeScript codebases.

Code2Doc builds a persistent graph of your codebase from day one. On each CI run it compares file hashes against the stored index, re-parses only what changed, and sends only the affected nodes to the LLM — not the whole repo. The result: documentation that stays current without burning tokens on files that haven't moved.

## How it works

```text
First run:   scan → parse all → build graph → call LLM for all files → write docs
Second run:  scan → hash diff → nothing changed → done (< 2s, zero LLM calls)
After a PR:  scan → hash diff → parse 3 changed files → propagate to importers → call LLM for affected files only
```

The `.semantic/` directory is the persistent state — graph topology, file hashes, and cached module docs. It's a repo artifact, committed alongside your source.

## Quick Start

```bash
npm install

# Try it immediately — no API key needed
npm run dev -- init --dir examples/sample-project
npm run dev -- generate --dir examples/sample-project --provider mock
npm run dev -- inspect --dir examples/sample-project
```

## Commands

| Command | Description |
| --- | --- |
| `code2doc init` | Initialise the semantic index for a project |
| `code2doc generate` | Generate or incrementally update documentation |
| `code2doc inspect` | Show index status: file counts, graph stats, changes since last run |
| `code2doc explain` | Explain the codebase purpose and data flow |
| `code2doc graph` | Print a Mermaid dependency or call graph |

### Options

```bash
code2doc generate --dir <path>        # target directory (default: cwd)
                  --provider <name>   # openai | anthropic | local | mock
                  --format <fmt>      # markdown | html | json
```

## Configuration

Copy `.env` and fill in your API key:

```bash
LLM_PROVIDER=openai      # openai | anthropic | local | mock
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
```

Or create `code2doc.config.json` in your project root:

```json
{
  "llm": { "provider": "openai", "model": "gpt-4o" },
  "output": { "dir": "./docs", "format": "markdown" }
}
```

## Architecture

The system is layered. Each layer has a single responsibility.

```text
                         ┌──────────────┐
                         │     CLI      │
                         └──────┬───────┘
                                │
                         ┌──────▼───────┐
                         │   Pipeline   │
                         └──────┬───────┘
           ┌─────────────────────┼──────────────────┐
           │                     │                  │
    ┌──────▼──────┐       ┌──────▼──────┐    ┌──────▼──────┐
    │   Parser    │──────▶│  Diff Engine│───▶│    Graph    │
    │ (tree-sitter│       │ (hash diff, │    │  (dep + call│
    │   AST)      │       │  propagate) │    │   graph)    │
    └─────────────┘       └─────────────┘    └──────┬──────┘
                                                     │
                                             ┌───────▼──────┐
                                             │   .semantic/ │  ← persisted across runs
                                             │  graph.json  │
                                             │ metadata.json│
                                             │summaries.json│
                                             └───────┬──────┘
                                                     │
                                             ┌───────▼──────┐
                                             │   Retriever  │  RAG context builder
                                             └───────┬──────┘
                                                     │
                                             ┌───────▼──────┐
                                             │     LLM      │  optional
                                             └───────┬──────┘
                                                     │
                                             ┌───────▼──────┐
                                             │   Generator  │
                                             └───────┬──────┘
                                                     │
                                             ┌───────▼──────┐
                                             │    Output    │  markdown / html / json
                                             └─────────────-┘
```

**Guiding principles:**

- **Static-first.** Every feature produces useful output without an LLM. The LLM is icing, not the cake.
- **Persistent index.** Recompute only what changed. The `.semantic/` directory is the memory.
- **Token-frugal.** The graph answers "what was affected?" so the LLM never has to scan the whole repo.

## Development

```bash
npm run dev -- --help      # run any command without building
npm test                   # run test suite (77 tests)
npm run typecheck          # type-check without building
npm run build              # compile to dist/
```

## Status

| Phase | Description | Status |
| --- | --- | --- |
| 0 | Foundation — scaffold, config, CLI, mock LLM | ✅ Complete |
| 1 | Real AST parsing — functions, classes, imports, exports | ✅ Complete |
| 2 | Graph construction — dependency + call graph, tsconfig path aliases, cycle detection | ✅ Complete |
| 3 | Semantic index persistence — incremental updates, diff engine | ✅ Complete |
| 4 | Static documentation generation + D3.js interactive graph | 🔄 Planned |
| 5 | LLM integration — OpenAI, Anthropic, Ollama | 🔄 Planned |
| 5.5 | Documentation coherence system — 7-layer global consistency | 🔄 Planned |
| 6 | Retrieval & context building (RAG) | 🔄 Planned |
| 7 | Output, UX, and polish | 🔄 Planned |
| 8 | Embeddings & vector search | 🔄 Planned |
| 9 | Performance, reliability, NFRs | 🔄 Planned |
| 10 | Release v1.0 | 🔄 Planned |

See [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) for the full technical spec.
