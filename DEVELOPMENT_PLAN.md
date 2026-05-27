# Code2Doc AI — Development Plan

**Document version:** 1.1
**Status:** Active
**Owner:** Lead Developer
**Last updated:** 2026-05-04

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture Overview](#2-architecture-overview)
3. [Getting Started for Contributors](#3-getting-started-for-contributors)
4. [Phase 0 — Foundation (COMPLETE)](#4-phase-0--foundation-complete)
5. [Phase 1 — Real AST Parsing (COMPLETE)](#5-phase-1--real-ast-parsing-complete)
6. [Phase 2 — Graph Construction](#6-phase-2--graph-construction)
7. [Phase 3 — Semantic Index Persistence](#7-phase-3--semantic-index-persistence)
8. [Phase 4 — Static Documentation Generation](#8-phase-4--static-documentation-generation)
9. [Phase 5 — LLM Integration](#9-phase-5--llm-integration)
9.5. [Phase 5.5 — Documentation Coherence System](#95-phase-55--documentation-coherence-system)
10. [Phase 6 — Retrieval & Context Building (RAG)](#10-phase-6--retrieval--context-building-rag)
11. [Phase 7 — Output, UX, and Polish](#11-phase-7--output-ux-and-polish)
12. [Phase 8 — Embeddings & Vector Search](#12-phase-8--embeddings--vector-search-optional-but-recommended)
13. [Phase 9 — Performance, Reliability, and NFRs](#13-phase-9--performance-reliability-and-nfrs)
14. [Phase 10 — Release v1.0](#14-phase-10--release-v10)
15. [Cross-Cutting Concerns](#15-cross-cutting-concerns)
16. [Risk Register](#16-risk-register-top-10)
17. [Definition of Done](#17-definition-of-done-project-level)
18. [Post-1.0 Roadmap](#18-post-10-roadmap-informational)
19. [Glossary](#19-glossary)
20. [Approvals](#20-approvals)

---

## 1. Executive Summary

Code2Doc AI is an AI-enhanced semantic documentation generator for JavaScript and TypeScript codebases. The system combines static AST analysis, graph-based reasoning, and optional LLM enhancement to produce function-, module-, and repository-level documentation with minimal manual effort.

This plan covers the full development lifecycle from the current scaffolded state (Phase 0, complete) through the v1.0 release on npm. Work is organised into **10 phases** across **11 architectural layers**. Each phase is independently shippable as an internal alpha — at no point do we sit on broken infrastructure for more than a sprint.

**Total estimated effort:** ~50 dev-days (11-12 calendar weeks) for one full-time engineer to v1.0. The calendar gap accounts for code review, integration debugging, and the typical 60-80% productive-coding ratio.

### 1.1 Guiding principles

1. **Static-first, AI-second.** Every feature produces useful output without an LLM. The LLM is icing, not the cake.
2. **Persistent index.** We recompute only what changed. The `.semantic/` directory is sacred.
3. **Pluggable everything.** Languages, LLM providers, output formats — all behind interfaces.
4. **Fail soft.** A single broken file must never crash the whole pipeline.
5. **Token-frugal.** Retrieval-based prompting; never send a whole repo to an LLM.

### 1.2 Deliverable cadence

| Milestone | Phases | Cumulative dev-days | Calendar week | Outcome |
| --- | --- | --- | --- | --- |
| **Alpha 1** | 1-3 | 11 | end of week 3 | Static parser + graph + persistent index. No docs yet. |
| **Alpha 2** | 4-5 | 21 | end of week 5 | Documentation generated, mock LLM only. Interactive D3 graph included. |
| **Beta** | 5.5, 6-7 | 39 | end of week 9 | Coherence system + RAG + full Markdown output. |
| **RC** | 8-9 | 47 | end of week 11 | Embeddings, performance gates met. |
| **v1.0** | 10 | 50 | mid week 12 | Published on npm with docs site. |

---

## 2. Architecture Overview

The system is layered. Each layer has a single responsibility and a well-defined contract with the layers above and below it. Phases below are organised so each phase touches a vertical slice of layers — never a horizontal one alone.

```text
                             ┌──────────────────┐
                             │       CLI        │   user-facing
                             └────────┬─────────┘
                                      │
                             ┌────────▼─────────┐
                             │  Core Pipeline   │   orchestration
                             └────────┬─────────┘
            ┌─────────────────────────┼─────────────────────────┐
            │                         │                         │
    ┌───────▼───────┐         ┌───────▼───────┐         ┌───────▼───────┐
    │    Parser     │────────▶│   Analyzer    │───────▶│     Graph     │
    └───────────────┘         └───────────────┘         └───────────────┘
                                                                │
                                                       ┌────────▼────────┐
                                                       │ Semantic Index  │  persistence
                                                       └────────┬────────┘
                                                                │
                                                       ┌────────▼────────┐
                                                       │    Retriever    │  RAG
                                                       └────────┬────────┘
                                                                │
                                                       ┌────────▼────────┐
                                                       │       LLM       │  optional
                                                       └────────┬────────┘
                                                                │
                                                       ┌────────▼────────┐
                                                       │   Generator     │
                                                       └────────┬────────┘
                                                                │
                                                       ┌────────▼────────┐
                                                       │     Output      │
                                                       └─────────────────┘
```

**Cross-cutting layers:** `config`, `utils`, `types`, `constants`. Not in the dataflow but consumed by everyone.

### 2.1 Layer contracts (one-line summaries)

| Layer | Input | Output | Owns |
| --- | --- | --- | --- |
| `parser` | source files (paths) | `ParsedFile[]` | Tree-sitter integration, AST traversal |
| `analyzer` | `ParsedFile` | `FileAnalysis`, `ModuleAnalysis` | Heuristics, role inference, pattern detection |
| `graph` | `ParsedFile[]` | `FullGraph` | Dependency edges (file→file), call edges (function→function) |
| `semantic` | `FullGraph`, summaries, embeddings | persisted `.semantic/` files | Atomic writes, schema versioning, change detection |
| `retriever` | target file + index | `RetrievedContext` | Graph traversal, vector search, context budgeting |
| `llm` | `LLMRequest` | `LLMResponse` | Provider abstraction, retry, token tracking |
| `generator` | `ParsedFile` + context + LLM | `FunctionDoc`, `ModuleDoc`, `RepoDoc` | Combines static analysis + LLM output |
| `output` | doc objects | files on disk | Markdown / HTML / JSON formatters |
| `core` | CLI args | side effects | Pipeline orchestration, task running |
| `cli` | argv | `core` invocations | Argument parsing, command routing |

---

## 3. Getting Started for Contributors

This section is for any developer — junior or senior — picking up work on Code2Doc AI for the first time.

### 3.1 Prerequisites

**Required knowledge:**

- TypeScript (intermediate): generics, interfaces, discriminated unions, `unknown` vs `any`
- Node.js fundamentals: streams, fs, child processes
- Git workflow: feature branches, rebasing, pull requests

**Helpful but learnable on the job:**

- Tree-sitter and AST traversal (Phase 1)
- Graph algorithms — BFS/DFS, topological sort (Phase 2)
- Prompt engineering, retrieval-augmented generation (Phases 5-6)
- Vector search, cosine similarity, HNSW indexes (Phase 8)

If a concept in this document is unfamiliar, check the [Glossary](#19-glossary) first.

### 3.2 Local setup

```bash
git clone <repo-url>
cd code2doc
npm install
npm run typecheck    # should pass
npm test             # should pass (some tests are stubs)
npm run dev -- --help
```

If `npm install` fails on Windows due to Tree-sitter native compilation, install the [windows-build-tools](https://www.npmjs.com/package/windows-build-tools) or ensure Visual Studio Build Tools 2022 with the "Desktop development with C++" workload is installed.

### 3.3 How to pick up a phase

Each phase is broken into **features** (e.g. `F1.1`, `F1.2`). A feature is a unit of work sized for one engineer to complete in 0.5-2 days. Pick features, not phases.

**Recommended pickup order for a new contributor:**

1. **Read** the [REQUIREMENTS_DOC.md](REQUIREMENTS_DOC.md) end-to-end — understand the product.
2. **Read** `src/types/index.ts` and the headers of `src/config/`, `src/constants/` — understand the data shapes.
3. **Run** the mock pipeline: `npm run dev -- generate --dir examples/sample-project --provider mock`. Read the output. This is what you're improving.
4. **Pick a feature** marked **Junior-friendly** below. The feature description tells you which files to touch and what acceptance criteria mean "done".
5. **Pair** with a Senior on first PR. Phase boundaries are good handoff points.

### 3.4 Skills matrix per phase

For each phase: who can lead it, who can contribute under guidance.

| Phase | Lead skill profile | Junior contribution areas |
| --- | --- | --- |
| 1 — AST Parsing | Mid+ comfortable with AST/CST traversal | Adding test fixtures, `import` extractor (F1.3) |
| 2 — Graph Construction | Mid+, graph algorithms | Path resolution helpers (F2.1), graph traversal utils (F2.4) |
| 3 — Semantic Index | Mid, file-system & atomicity | Hashing (F3.2), inspect CLI (F3.4) |
| 4 — Static Doc Gen | Junior+ with strong writing instinct | Markdown formatters, README template (F4.3) |
| 5 — LLM Integration | Senior — provider quirks, retry, cost | Mock provider improvements, pricing tables (F5.4) |
| 5.5 — Coherence System | Senior — hierarchical summary tree, reconciliation; Mid for static foundation & trajectory | Glossary fixtures, validation rules (F5.5.5), sample drift scenarios |
| 6 — Retrieval (RAG) | Senior — info retrieval background | Edge-case fixtures, evaluation harness |
| 7 — Output & UX | Mid — frontend / CLI design | HTML templates (F7.1), progress bar (F7.3) |
| 8 — Embeddings | Senior — vector math, performance | Cosine similarity (F8.2 inner loop), batching helpers |
| 9 — Performance/NFR | Senior — profiling, concurrency | Benchmark fixtures (F9.5), error log writer (F9.4) |
| 10 — Release | Mid — DevOps, GitHub Actions | Docs site content (F10.3), issue templates (F10.4) |

**Rule of thumb:** a feature labelled "0.5 days" is a good first PR. "1.5+ days" features should be paired-on if it's your first contribution.

### 3.5 Definition of "done" at PR level

Before requesting review, every PR must satisfy:

- [ ] `npm run typecheck` passes
- [ ] `npm test` passes (and includes new tests for new behaviour)
- [ ] No new `any` introduced (use `unknown` if the type is genuinely opaque)
- [ ] Public functions have JSDoc explaining *why*, not *what*
- [ ] Acceptance criteria from the relevant feature in this plan are met
- [ ] The feature is testable end-to-end via the CLI on `examples/sample-project/` (where applicable)

---

## 4. Phase 0 — Foundation (COMPLETE)

**Status:** Done.
**Effort spent:** ~1 day.
**Skills used:** TypeScript scaffolding, npm packaging.

### 4.1 Deliverables

- Full project structure scaffolded across all 11 layers (~80 files)
- TypeScript build pipeline (`tsc`, `ts-node`, `jest`)
- Configuration system (defaults + JSON file + env vars)
- CLI command surface (`init`, `generate`, `explain`, `graph`) wired up via Commander
- Pluggable LLM provider interface with mock provider working
- Output writers for Markdown, HTML, JSON
- Sample project under `examples/sample-project/` for end-to-end testing
- Test stubs for parser, graph, generator, LLM layers
- README, `.env`, `.gitignore`, base file documentation comments

### 4.2 Exit criteria — all met

- [x] `npm install` succeeds with no peer-dependency conflicts
- [x] `npm run typecheck` passes
- [x] `npm test` runs (tests for unimplemented features are deliberately minimal)
- [x] `npm run dev -- --help` prints CLI usage
- [x] All 11 architectural layers have at least skeleton files

---

## 5. Phase 1 — Real AST Parsing (COMPLETE)

**Status:** Done.
**Effort spent:** ~1 day.
**Skills used:** Tree-sitter AST traversal, recursive tree walking, TypeScript grammar internals.

### 5.1 Features

#### F1.1 — Function extraction ✅

- Detects `function_declaration`, `generator_function_declaration`, `function_expression`, `arrow_function`, `method_definition`, `abstract_method_signature`
- Captures parameter list with TS types, defaults, optionality, rest params (`rest_pattern` inside `required_parameter`), destructuring
- Captures return type annotation (strips leading `:` from `type_annotation` text)
- Captures `async`, `isGenerator`, `isStatic`, visibility modifiers (`accessibility_modifier`), decorator names
- Preserves function body as a character-slice string for downstream call-graph analysis
- `isExported` wired via post-extraction reconciliation in `parseSourceFile` (see F1.4)

**Files:** `src/parser/extractors/functions.ts`, `src/types/ast.ts`

#### F1.2 — Class extraction ✅

- Detects `class_declaration`, `abstract_class_declaration`, named `class_expression`
- Captures superclass via `class_heritage → extends_clause` traversal (no named field on class node)
- Captures implemented interfaces via `class_heritage → implements_clause`
- Captures properties from `public_field_definition` nodes (tree-sitter-typescript v0.23.x uses this type for all field visibility levels)
- Recursively extracts methods via F1.1
- Captures `isAbstract` flag

**Files:** `src/parser/extractors/classes.ts`

#### F1.3 — Import resolution ✅

- Named imports: `import { a, b as c } from 'x'` (uses last identifier as local name)
- Default imports: `import x from 'y'`
- Namespace imports: `import * as ns from 'y'` — alias captured in `alias` field
- Side-effect imports: `import 'z'`
- Type-only imports: `import type { X } from 'y'` — `isTypeOnly` flag
- Dynamic imports: `import('./x')` — detected as `call_expression` with `import` function node, `isDynamic` flag

**Files:** `src/parser/extractors/imports.ts`

#### F1.4 — Export extraction + `isExported` wiring ✅

- Named exports: `export function x() {}`, `export const x`, `export class X`, multi-declarator `export const a = 1, b = 2`
- Default exports: `export default ...`
- Re-exports: `export { x } from 'y'`, `export * from 'y'`, `export * as ns from 'y'` — `isReExport` and `source` fields
- Type exports: `export type X`, `export interface X` — `kind: 'type'`
- After all extractors run, `parseSourceFile` reconciles `isExported` on `FunctionNode` and `ClassNode` using a `Set` of export names

**Files:** `src/parser/extractors/exports.ts`, `src/parser/index.ts`

### 5.2 Acceptance criteria — all met ✅

- [x] `math.ts` → 3 exported functions (`add`, `multiply`, `divide`), all `isExported: true`, return types and param types populated
- [x] `utils.ts` → 2 exported functions (`greet`, `capitalize`), all `isExported: true`
- [x] `index.ts` → 1 exported function (`run`), 2+ imports detected
- [x] Parser handles non-existent and syntactically broken files by logging and returning `null`
- [x] 43 tests in `tests/parser.test.ts`, all passing

### 5.3 Implementation notes for future contributors

**tree-sitter-typescript v0.23.x node type quirks discovered during implementation:**

| Expected | Actual | Impact |
| --- | --- | --- |
| Function expression type `"function"` | `"function_expression"` | `fromVariableDeclarator` must check for both |
| Rest params as `rest_parameter` in `formal_parameters` | `required_parameter` with a `rest_pattern` child | Detected by checking `firstChild.type === 'rest_pattern'` in param extractor |
| `superclass` named field on class node | No such field; path is `class_heritage → extends_clause → identifier` | `extractSuperClass()` helper traverses this path |
| Class properties as `field_definition` | `public_field_definition` for all visibility levels | `extractProperties` checks both types |

When in doubt, use the AST dump pattern to inspect actual node types before writing an extractor:

```js
node -e "const P=require('tree-sitter'); const {typescript}=require('tree-sitter-typescript'); const p=new P(); p.setLanguage(typescript); function dump(n,i){console.log(' '.repeat(i)+n.type+' «'+n.text.slice(0,20)+'»'); n.children.forEach(c=>dump(c,i+2));} dump(p.parse('YOUR CODE HERE').rootNode,0);"
```

---

## 6. Phase 2 — Graph Construction

**Goal:** Build the persistent graph artifact that is the foundation of token-efficient CI runs. Rather than feeding a whole codebase to an LLM on every run, subsequent runs read this graph to know *what changed* and *what depends on it* — then send only those nodes to the LLM. Path resolution must handle TypeScript path mappings, `index.ts` barrel files, and relative imports correctly.

**Layers touched:** `graph/`, `parser/` (minor)
**Effort:** 4 dev-days
**Dependencies:** Phase 1
**Skills required:** Comfort with graph algorithms (BFS/DFS, topological sort), Node.js path resolution semantics. F2.4 (traversal utils) is a good Junior pickup once F2.1-F2.3 are done.

### 6.1 Features

#### F2.1 — Dependency graph builder (1.5 days, Mid+)

- Resolve relative imports against the file system: try `.ts`, `.tsx`, `.js`, `.jsx`, `index.*`
- Honour `tsconfig.json` `paths` and `baseUrl` mappings
- Distinguish internal edges (file-to-file) from external (npm package) imports — external imports become labelled nodes but not full graph nodes
- Detect and report circular dependencies as warnings (not errors)

**Files:** `src/graph/dependencyGraph.ts`, new `src/graph/pathResolver.ts`
**Reference reading:** [TypeScript Module Resolution](https://www.typescriptlang.org/docs/handbook/module-resolution.html)

#### F2.2 — Call graph builder (1.5 days, Mid+)

- For each function, parse its body AST (not just regex) to identify CallExpression nodes
- Resolve callee identifiers: local functions, imported functions, method calls
- Cross-file calls: walk the import graph to find the actual definition
- Heuristic for unresolved calls: store as `<unknown>:funcName`

**Files:** `src/graph/callGraph.ts`

#### F2.3 — Graph builder orchestration (0.5 days, Mid)

- Combine F2.1 and F2.2 into a single `FullGraph`
- Serialize `FullGraph` to `.semantic/graph.json` — this is the repo artifact that Phase 3 will diff against on the next CI run. Without this file, every run is a full rebuild.
- Add timing instrumentation for Phase 9 NFR validation
- Stable node IDs (relative paths normalised to forward slashes on all OSes) — required for reliable diffs across machines

**Files:** `src/graph/graphBuilder.ts`

#### F2.4 — Graph traversal utilities (0.5 days, Junior-friendly)

- BFS/DFS with cycle detection
- Topological sort (used by Phase 4 to generate docs in dep order)
- Strongly-connected component detection (for surfacing circular deps; Tarjan's or Kosaraju's algorithm)

**Files:** `src/retriever/graphTraversal.ts`

### 6.2 Acceptance criteria

- Dependency graph for `examples/sample-project/`: 3 nodes, 3 edges (`index→math`, `index→utils`)
- Dependency graph for this codebase: ~80 nodes, ≥ 100 edges, zero unresolved internal imports
- Call graph contains an edge `runGeneratePipeline → buildFullGraph`
- Graph build completes in under 2 seconds for the sample project
- `FullGraph` serializes to `.semantic/graph.json` and round-trips (deserialize → re-serialize produces identical output) — required for stable CI diffs
- Test coverage ≥ 75% on `src/graph/`

### 6.3 Risks & mitigations

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Path-mapped imports (`@/*`) not resolved | High | Implement tsconfig path resolution explicitly in F2.1; reference TypeScript's own resolver behaviour |
| Method call resolution requires type info | High | Accept "best-effort" call graph for v1.0; document limitation; revisit in v2.0 with Compiler API |
| Circular deps cause infinite traversal | Low | All traversal helpers track visited set |

---

## 7. Phase 3 — Semantic Index Persistence

**Goal:** Make the `.semantic/` directory a real persistent store with content-addressed change detection so subsequent runs are 10× faster than the first.

**Layers touched:** `semantic/`, `utils/`
**Effort:** 3 dev-days
**Dependencies:** Phase 2
**Skills required:** File-system semantics (atomic rename behaviour differs on Windows vs POSIX), hashing, schema migration thinking. F3.2 and F3.4 are Junior-friendly.

### 7.1 Features

#### F3.1 — Atomic writes & schema versioning (0.5 days, Mid)

- Write to `*.tmp` then rename — never leave half-written JSON. On Windows, rename across same volume is atomic; verify behaviour with a test
- Refuse to load an index whose `version` field doesn't match `INDEX_VERSION`
- Auto-migrate old indices when feasible; force re-init when not

**Files:** `src/utils/helpers.ts`, `src/semantic/indexManager.ts`

#### F3.2 — Content-addressed file hashing (0.5 days, Junior-friendly)

- SHA-256 hash of each file's contents (already partially implemented in `src/utils/hash.ts`)
- Stored in `metadata.json` keyed by relative path
- `getChangedFiles()` returns the diff against the last run

**Files:** `src/utils/hash.ts`, `src/semantic/indexManager.ts`

#### F3.3 — Incremental graph updates (1.5 days, Mid+)

- When N files change, recompute their parsing + their direct edges only
- Preserve untouched nodes/edges from the existing graph
- Recompute downstream effects: any file that imports a changed file gets its module summary invalidated
- Stretch goal: dirty-bit propagation through the graph (mark dirty, propagate to importers, recompute in topo order)

**Files:** `src/semantic/indexManager.ts`, new `src/semantic/diffEngine.ts`

#### F3.4 — Index inspection CLI (0.5 days, Junior-friendly)

- New CLI subcommand: `code2doc inspect` — prints index metadata, file count, last-update time, list of stale entries
- Helps debugging during development

**Files:** new `src/cli/commands/inspect.ts`, `src/cli/index.ts`

### 7.2 Acceptance criteria

- After first `generate`, second `generate` with no source changes produces no LLM calls and completes in under 2 seconds (NFR 6.1 stretch)
- Modifying one file in `examples/sample-project/` triggers reparse of exactly one file
- Corrupting `graph.json` produces a clean error and offers to reinitialise
- `code2doc inspect` shows accurate file counts and timestamps

### 7.3 Risks & mitigations

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Stale graph state after a refactor | Medium | Always invalidate transitively via dependency graph |
| Concurrent runs corrupt the index | Low | Use a `.semantic/.lock` file (added in Phase 9 F9.3) |

---

## 8. Phase 4 — Static Documentation Generation

**Goal:** Generate useful documentation **without any LLM**. The mock provider should produce output that, while not narratively rich, is structurally complete and accurate. This is the "always works" baseline.

**Layers touched:** `generator/`, `analyzer/`, `output/`
**Effort:** 5 dev-days
**Dependencies:** Phase 3
**Skills required:** Markdown / Mermaid syntax; comfort with template-driven code generation. **Junior-friendly phase overall** — most features can be picked up by a Junior with strong writing instinct.

### 8.1 Features

#### F4.1 — Static function documentation (1 day, Mid)

- Synthesise descriptions from JSDoc/TSDoc comments when present
- Infer parameter descriptions from variable names (`userId: string` → "the user id")
- Infer return descriptions from return type and function name patterns
- Capture function dependencies from call graph

**Files:** `src/generator/functionDocs.ts`, new `src/analyzer/jsdocParser.ts`
**Reference reading:** [TSDoc spec](https://tsdoc.org/)

#### F4.2 — Static module documentation (1 day, Junior-friendly)

- Module responsibility inferred from filename + role detection (Phase 0 stub already in place)
- Module summary template: name, role, dependencies, exports, function count
- Cross-reference links to dependent modules

**Files:** `src/generator/moduleDocs.ts`, `src/analyzer/moduleAnalyzer.ts`

#### F4.3 — Static repository README (1 day, Junior-friendly)

- Auto-generate project tree
- List entry points (nodes with no incoming edges)
- List leaf modules (nodes with no outgoing internal edges)
- Statistics block: file count, function count, class count, total LOC
- Architecture summary derived from directory structure

**Files:** `src/generator/readmeGenerator.ts`

#### F4.4 — Mermaid diagram polish (0.5 days, Junior-friendly)

- Cluster nodes by directory (Mermaid `subgraph`)
- Trim graphs > 50 nodes by default; offer `--full-graph` flag
- Generate both dependency and call graphs
- Add a third "high-level architecture" diagram (one node per directory)

**Files:** `src/generator/diagramGenerator.ts`
**Reference reading:** [Mermaid flowchart syntax](https://mermaid.js.org/syntax/flowchart.html)

#### F4.6 — Interactive dependency graph (D3.js) (1 day, Mid)

- Generate a self-contained `docs/diagrams/dependency-graph.html` using D3.js (loaded from CDN — no build step, no new npm dependencies)
- Force-directed layout: nodes repel each other, import edges act as springs — produces an Obsidian-style interactive map of the codebase
- Features: draggable nodes, zoom/pan, hover tooltips showing file name and export count, nodes colour-coded by top-level directory
- Trim isolated nodes and external package nodes from the view by default; `--full-graph` flag shows everything
- Coexists with the existing Mermaid diagrams — Mermaid stays for GitHub/markdown rendering, D3 is for interactive exploration in a browser

**Files:** new `src/output/templates/graphHtml.ts`, `src/generator/diagramGenerator.ts` (add `generateD3Html`)

#### F4.5 — Output structure builder (0.5 days, Junior-friendly)

- Final docs/ tree (see below)
- Stable cross-links between pages

```text
docs/
├── README.md
├── ARCHITECTURE.md
├── modules/<file>.md
├── functions/<file>.md   (per-file aggregation, links to module page)
└── diagrams/
    ├── dependency-graph.md
    ├── call-graph.md
    └── architecture.md
```

**Files:** `src/output/structureBuilder.ts`, `src/output/writer.ts`

### 8.2 Acceptance criteria

- `code2doc generate --provider mock` on `examples/sample-project/` produces:
  - `docs/README.md` with project overview, file tree, stats
  - `docs/modules/math.md`, `utils.md`, `index.md` with full function listings
  - `docs/diagrams/dependency-graph.md` rendering correctly in GitHub markdown viewer
  - `docs/diagrams/dependency-graph.html` opening in a browser as an interactive D3.js force-directed graph with draggable nodes and zoom/pan
- Generated `README.md` for this codebase is accurate and human-readable
- Documentation coverage report: ≥ 95% of exported symbols documented

---

## 9. Phase 5 — LLM Integration

**Goal:** Wire up real LLM providers (OpenAI, Anthropic, local Ollama) with proper error handling, rate limiting, and cost controls. Token spend must be observable and capped.

**Layers touched:** `llm/`, `core/`, `cli/`
**Effort:** 5 dev-days
**Dependencies:** Phase 4
**Skills required:** Senior-led phase. Provider quirks, retry logic, prompt caching, and cost observability all benefit from previous LLM-app experience. Junior contributions: pricing tables (F5.4 data), few-shot examples (F5.5).

### 9.1 Features

#### F5.1 — OpenAI provider hardening (1 day, Senior)

- Update for OpenAI SDK v6 API surface (`responses.create` for new flows; `chat.completions.create` still supported)
- Retry logic with exponential backoff on 429/500/502/503/504 (use `p-retry` or roll our own)
- Token usage tracking via the `usage` field on responses
- Model selection: `gpt-4o`, `gpt-4o-mini`, `gpt-4.1` (or current latest at implementation time)
- Structured output mode (`response_format: { type: 'json_schema', ... }`) for JSON-typed prompts

**Files:** `src/llm/providers/openai.ts`

#### F5.2 — Anthropic provider hardening (1 day, Senior)

- Match feature parity with OpenAI provider
- Use Claude Sonnet 4.6 (`claude-sonnet-4-6`) as default model; Opus 4.7 (`claude-opus-4-7`) for higher-quality runs
- **Prompt caching:** mark the codebase context block with `cache_control: { type: 'ephemeral' }` so subsequent prompts in the same run hit the cache (5-minute TTL) — major token cost reduction for module-by-module generation
- Streaming support for `explain` command (UX win — first token in <1s)

**Files:** `src/llm/providers/anthropic.ts`
**Reference reading:** [Anthropic prompt caching](https://docs.claude.com/en/docs/build-with-claude/prompt-caching)

#### F5.3 — Local LLM provider (Ollama) (1 day, Mid)

- Verify Ollama HTTP API integration end-to-end
- Recommended models: `llama3.1:8b`, `qwen2.5-coder:7b`, `qwen2.5-coder:32b` (if hardware allows)
- Document the latency vs cost vs privacy tradeoff in README

**Files:** `src/llm/providers/local.ts`

#### F5.4 — Token budget & cost tracking (1 day, Mid)

- Per-run token counter aggregated across all calls
- Hard cap via `--max-tokens` CLI flag and `llm.budget` config
- Warn at 75%, abort at 100%
- Cost report at end of run (uses provider-specific pricing tables — Junior can own keeping these tables current)

**Files:** new `src/llm/budget.ts`, `src/core/pipeline.ts`

#### F5.5 — Prompt template hardening (1 day, Mid)

- Move all prompts to `src/llm/prompts/` with a shared base template
- Inject system context: project name, language, conventions detected
- Few-shot examples per prompt to anchor output style (Junior can curate these)
- Output format validation using Zod (catch hallucinated structure before writing to disk)

**Files:** `src/llm/prompts/*.ts`

### 9.2 Acceptance criteria

- All four providers pass a contract test suite (same prompt, all return non-empty text)
- Token usage reported within ±5% of provider invoice
- Hitting `--max-tokens` aborts cleanly with partial-results saved
- OpenAI provider survives 100 prompts with 1% injected 429s (retry logic works)
- Anthropic provider with prompt caching enabled shows ≥ 70% cache hit rate after the first prompt in a run (verifiable via `cache_read_input_tokens` field in the response)
- Switching providers via CLI flag does not require restart

### 9.3 Risks & mitigations

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Provider API breakage between SDK versions | High | Version-pin SDKs; integration tests per provider; flag as breaking change in CHANGELOG |
| Hallucinated parameter descriptions | High | Validate generated content against parsed AST before writing — never accept a parameter the AST doesn't have |
| Runaway token cost on a 10k-LOC repo | Medium | Hard budget cap + dry-run mode (`--dry-run` prints what would be sent without sending) |

---

## 9.5. Phase 5.5 — Documentation Coherence System

**Goal:** Ensure incrementally-generated docs remain *globally coherent* across the whole codebase. Local docs (per-file) can be accurate while the corpus drifts in terminology, architectural narrative, naming conventions, and cross-references. This phase builds a 7-layer coherence system that injects compressed, hierarchically-organised system context into every LLM call — and validates the output for consistency before writing.

**Layers touched:** `analyzer/`, `semantic/`, `generator/`, `llm/prompts/`, `cli/`
**Effort:** 10 dev-days
**Dependencies:** Phase 5
**Skills required:** Senior-led for F5.5.2, F5.5.3 (hierarchical summary tree), F5.5.6 (reconciliation). Mid for F5.5.1, F5.5.4, F5.5.5. Junior contributions: glossary fixtures, validation rule expansion, sample drift scenarios.

### 9.5.1 Concept

The local-vs-global problem: an LLM documenting a single file after an incremental update sees only a subgraph. It cannot detect that:

- Terminology drifts (`User` vs `Account` vs `Customer` for the same concept)
- Architectural narrative diverges (README says X, modules imply Y)
- Patterns are described inconsistently (some modules use "repository", others "DAO")
- Cross-references become stale (linked symbols renamed or removed)
- Module responsibilities silently shift over time

This phase solves it with seven cooperating layers, each addressing a specific kind of coherence:

| Layer | Addresses | Mechanism |
| --- | --- | --- |
| 1. Static Coherence | Reference accuracy, naming conventions | Symbol table, convention extractor, pattern detector — pure AST analysis, no LLM |
| 2. Semantic Glossary | Terminology consistency | LLM-proposed glossary; filtered injection into prompts |
| 3. Architectural Narrative | High-level "story" coherence | Auto-maintained root summary, rebuilt on structural changes |
| 4. Trajectory | Temporal coherence, in-flight refactors | Active migrations + rolling change-direction log |
| 5. Hierarchical Summaries | Progressive compression at every grain | Tree of `_index.md` files mirroring the source directory structure |
| 6. Coherence Validation | Catches drift before it ships | `code2doc verify` runs four automated consistency checks |
| 7. Periodic Reconciliation | Caps drift window | `code2doc reconcile` rebuilds top summaries and resets divergent ones |

### 9.5.2 Features

#### F5.5.1 — Static Coherence Foundation (1.5 days, Mid)

Layer 1. Pure-AST derivations that can never drift — recomputed from current source on every run.

- **Symbol table** (`src/analyzer/symbolTable.ts`): every public export → `{ filePath, kind, signature }`. Built from `ParsedFile[]`.
- **Convention extractor** (`src/analyzer/conventionExtractor.ts`): detects file-naming patterns (`*Service.ts`, `use*.ts`), identifier conventions (camelCase / PascalCase / snake_case), structural conventions (one class per file, default-export pattern).
- **Pattern detector** (`src/analyzer/patternDetector.ts`): scans graph + AST for known patterns — factory functions, singleton modules, repository pattern, controller/service/repository chains.
- **Layer detector** (`src/analyzer/layerDetector.ts`): infers architectural layers from directory structure and dependency direction.

**Persisted to:** `.semantic/static-facts.json`

**Acceptance:** symbol table covers 100% of exports; convention extractor identifies dominant naming style; pattern detector recognises the four MVP patterns above.

#### F5.5.2 — Semantic Glossary (1.5 days, Senior)

Layer 2. Machine-maintained vocabulary that defines what each significant concept means.

- **Storage**: `.semantic/glossary.json`. Each entry: `{ term, definition, definedIn, introducedAt, aliases?, status }`.
- **Update**: when generating a module/function doc, a separate prompt asks the LLM to propose glossary entries for any new public types/concepts. New entries are validated against the symbol table before persisting.
- **Alias tracking**: when the trajectory layer detects a rename, both old and new term are kept with status `deprecating` / `current`.
- **Injection**: filter glossary to entries the target file imports/references plus its direct neighbours. Typical injection: 5-10 entries, ~200 tokens.

**Files:** `src/semantic/glossaryManager.ts`, `src/llm/prompts/glossaryPrompt.ts`

**Acceptance:** glossary auto-populates with all public types from `examples/sample-project/` on first run; a rename detected by the trajectory layer correctly updates the glossary with alias entries.

#### F5.5.3 — Hierarchical Summary Tree (3 days, Senior)

Layers 3 + 5 combined. The architectural narrative is the root of a tree of summaries mirroring the directory structure.

**Storage layout:**

```text
.semantic/summaries/
├── _root.md                          # ~500 tokens: whole-system narrative
├── src/_index.md                     # ~250 tokens: src/ layer
├── src/parser/_index.md              # ~200 tokens: parser subsystem
├── src/parser/extractors/_index.md   # ~150 tokens: extractor module
└── (per-file summaries persist in .semantic/summaries.json from Phase 3)
```

**Build (first run):** bottom-up traversal of the directory tree. Each `_index.md` is generated by the LLM given: the per-file summaries of files in that directory plus the `_index.md` of every immediate subdirectory. Root summary takes top-level `_index.md` files as input.

**Update (incremental):** file doc changes propagate a dirty bit up the directory chain. A directory `_index.md` regenerates only when `≥ 20%` of its descendant summaries changed (significance threshold; configurable). Root regenerates only when `≥ 2` top-level subsystem summaries changed.

**Injection:** when documenting `src/parser/extractors/functions.ts`, inject every ancestor `_index.md` in order: root → src → parser → extractors → target file. Prompt-cache the ancestor chain (stable across all files in the same directory).

**Files:** `src/semantic/hierarchicalSummary.ts`, `src/llm/prompts/summaryPrompt.ts`, `src/retriever/contextBuilder.ts` (modify)

**Acceptance:**

- Tree built end-to-end on `examples/sample-project/`: `_root.md` + `src/_index.md` + per-file summaries
- Changing one leaf file in this codebase regenerates only the immediate `_index.md`, not the root
- Prompt-caching achieves ≥ 80% cache-hit rate within a single run (verifiable via Anthropic's `cache_read_input_tokens`)

#### F5.5.4 — Change Trajectory (1.5 days, Mid)

Layer 4. Two distinct artifacts: active migrations and recent direction.

- **Active migrations** (`.semantic/trajectory/active.json`): explicit list of ongoing renames/refactors with progress tracking. Detected automatically when a glossary term enters `deprecating` status. Fields: `from`, `to`, `started`, `progress` (computed from glossary usage), `owner` (optional). When progress reaches 100%, entry moves to history.
- **Recent direction** (`.semantic/trajectory/log.json`): rolling window of last N significant changes (N = 10 by default). Each run: LLM given the diff + changed file summaries → proposes a one-line direction entry. Entries timestamped; older entries decay in injection weight.
- **CLI**: `code2doc trajectory edit` opens trajectory entries for manual correction — engineers can fix misinferred intent before it compounds.

**Files:** `src/semantic/trajectoryManager.ts`, `src/cli/commands/trajectory.ts`

**Acceptance:**

- Deliberate rename across 3 sample files → active migration entry created with correct `from`/`to` and accurate progress
- After 5 sequential changes, log contains 5 entries; after 12 changes, oldest is pruned

#### F5.5.5 — Coherence Validation (1.5 days, Mid)

Layer 6. The feedback loop that catches errors before they compound. New CLI subcommand: `code2doc verify`.

| Check | What it does | False-positive mitigation |
| --- | --- | --- |
| **Terminology** | Scans new docs for terms not in glossary; flags inconsistent term usage | Synonyms allowed via glossary aliases |
| **Reference** | Every `[link]`, `function::call`, `Class.method` reference must resolve in the symbol table | Skips external references (npm packages) |
| **Pattern** | If a doc claims "follows repository pattern", verify the code actually has the expected method shape | Pattern definitions versioned in code |
| **Drift** | Compares new doc against previous version; if responsibility description changes substantially without proportional code change, flag for review | Threshold configurable; suppressible via `// code2doc: confirmed-rewrite` marker |

Output: warnings to stdout, structured report at `.semantic/coherence-report.json`. Non-zero exit code on unsuppressed errors → wires into CI gate.

**Files:** `src/analyzer/coherenceValidator.ts`, `src/cli/commands/verify.ts`

**Acceptance:**

- Injected terminology inconsistency in a sample doc → terminology check catches it
- Broken reference in a doc → reference check catches it
- Zero false positives on clean generated docs for `examples/sample-project/`

#### F5.5.6 — Periodic Reconciliation (1 day, Mid+)

Layer 7. Caps the drift window by rebuilding top summaries periodically. New CLI subcommand: `code2doc reconcile` (also runnable via `--reconcile` flag on `generate`).

**Logic:**

1. Pick the root summary and all top-level subsystem `_index.md` files.
2. Rebuild each from scratch — LLM given a curated representative sample of files in each subsystem (not the whole subsystem; too expensive — but enough to ground-truth).
3. Compare against the incrementally-maintained versions using simple text similarity (cosine over token bag, or Levenshtein-normalised distance).
4. If similarity < 0.7 (configurable): replace incremental with rebuilt; log the divergence to `.semantic/reconciliation-log.json` for analysis.
5. Cascade: leaf summaries aren't reconciled directly — they reset themselves via their own incremental updates on the next `generate`.

Recommended cadence: on every merge to `main`, or weekly via a scheduled CI job. **Not** on every PR (too expensive).

**Files:** `src/semantic/reconciler.ts`, `src/cli/commands/reconcile.ts`

**Acceptance:**

- Deliberately drift a sample summary (replace with manually wrong content) → `reconcile` detects divergence and resets it
- Reconcile run on a no-drift codebase → zero replacements, exit code 0

### 9.5.3 Acceptance criteria — full phase

- All four coherence artifacts present in `.semantic/`: `static-facts.json`, `glossary.json`, `summaries/_root.md`, `trajectory/*.json`
- `code2doc verify` returns clean on freshly generated docs for `examples/sample-project/`
- `code2doc reconcile` is idempotent on a no-drift codebase
- Adding ~1500 tokens of coherence context to every prompt adds < 15% to total token cost with prompt caching enabled (verifiable via Anthropic cache stats)
- Hand-graded coherence improvement: 10 sample files documented before/after — at least 7 of 10 show measurable improvement (consistent terminology, working cross-references, accurate pattern claims)

### 9.5.4 Risks & mitigations

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Hierarchical summary updates cascade expensively on tiny changes | Medium | Significance threshold (20%) prevents trivial propagation; configurable per directory |
| Trajectory LLM misinterprets developer intent | High | `code2doc trajectory edit` allows manual correction; decay weight on older entries; bounded log size |
| Validation false positives annoy users | Medium | Suppression markers; calibrate thresholds via dogfooding on this codebase |
| Reconciliation rebuilds drift from incremental due to LLM non-determinism | Medium | Temperature 0 for reconciliation; only replace when similarity < 0.7 (high bar) |
| Glossary grows unboundedly | Low | Periodic prune of entries whose terms aren't found in any current doc |
| Coherence context bloats the prompt | Medium | Hard cap per layer (~500 root, ~250 subsystem, ~200 module); cache-aware design — expensive once, cheap thereafter |

### 9.5.5 Architectural impact on later phases

- **Phase 6 (RAG)**: `contextBuilder` now consumes the hierarchical summary tree as a primary context source. F6.4 (cross-link summaries) becomes the bridge between Phase 3's flat per-file summary cache and Phase 5.5's hierarchical tree.
- **Phase 9 (Performance)**: reconciliation runs become part of the benchmarked CI surface (F9.5).

---

## 10. Phase 6 — Retrieval & Context Building (RAG)

**Goal:** Make the retriever smart enough that the LLM rarely sees irrelevant context. Drives both quality and token economy.

**Layers touched:** `retriever/`, `semantic/`
**Effort:** 4 dev-days
**Dependencies:** Phase 5.5
**Skills required:** Senior-led. Information retrieval intuition; comfort with ranking and evaluation. Junior contributions: building the evaluation harness with hand-labelled relevance pairs.

### 10.1 Features

#### F6.1 — Smart context budget (1 day, Mid+)

- Given a target file, return at most N tokens of context
- Priority order: target file source > direct dependencies > docs of dependencies > sibling files
- Truncate intelligently (keep signatures, drop bodies) when budget tightens

**Files:** `src/retriever/contextBuilder.ts`, new `src/retriever/budget.ts`

#### F6.2 — Graph-based ranking (1 day, Senior)

- Rank candidate files by graph distance + edge weight
- Co-citation boost: files that import the same modules as the target are more relevant (intuition: shared dependency = shared concern)
- Damp by file size (a 5k-line god module shouldn't dominate)

**Files:** `src/retriever/graphTraversal.ts`

#### F6.3 — Type-aware context (1 day, Mid+)

- When documenting a function, automatically pull the type definitions of its parameters and return type
- Resolve types across file boundaries via the dependency graph

**Files:** `src/retriever/contextBuilder.ts`, new `src/retriever/typeResolver.ts`

#### F6.4 — Cross-link summaries (1 day, Mid)

- Once a module summary is generated, cache it for use as compressed context for sibling files
- "Reading order": entry points first, leaves last — leaves get richer context (their dependencies are already summarised)

**Files:** `src/core/pipeline.ts`, `src/retriever/contextBuilder.ts`

### 10.2 Acceptance criteria

- Average prompt size for module docs ≤ 4k tokens (down from naive ~12k)
- Hand-graded quality on 10 sample functions: ≥ 8/10 docs rated "accurate" by reviewer
- Context never includes more than 20% irrelevant files (measured against ground truth annotations)

---

## 11. Phase 7 — Output, UX, and Polish

**Goal:** Make the output and CLI experience presentation-quality. This is the phase where we go from "works" to "ships."

**Layers touched:** `output/`, `cli/`, `core/`
**Effort:** 4 dev-days
**Dependencies:** Phase 6
**Skills required:** Mid-level frontend / CLI design sensibility. F7.3 (progress bar) and F7.5 (CLI polish) are Junior-friendly.

### 11.1 Features

#### F7.1 — HTML output with search & navigation (1.5 days, Mid)

- Static site output: navigable sidebar, search bar (Lunr.js — small, no build step)
- Syntax-highlighted code snippets (Prism.js or Shiki)
- Linked dependency graph (Mermaid renders to SVG; clickable nodes via overlay)
- Mobile-responsive

**Files:** `src/output/formatters/html.ts`, new `src/output/templates/`

#### F7.2 — JSON output for tooling (0.5 days, Junior-friendly)

- Single-file `docs.json` with the entire model
- Stable schema versioned independently of the doc-gen tool itself
- Use case: feeding into other tools (IDE plugins, dashboards)

**Files:** `src/output/formatters/json.ts`

#### F7.3 — Progress reporting (0.5 days, Junior-friendly)

- Spinner + progress bar (e.g. via `cli-progress`) for long generate runs
- Per-phase timing breakdown printed at end of run

**Files:** `src/utils/logger.ts`, `src/core/pipeline.ts`, `src/core/taskRunner.ts`

#### F7.4 — Watch mode (1 day, Mid)

- `code2doc generate --watch`
- File-system watcher (`chokidar`) re-runs incrementally on save
- Debounce 500ms to avoid mid-save partial writes
- Useful for live-editing docs

**Files:** new `src/cli/commands/watch.ts`, `src/cli/index.ts`

#### F7.5 — CLI UX polish (0.5 days, Junior-friendly)

- `--help` examples for each command
- Helpful errors with suggested next steps (e.g. "No semantic index found. Run `code2doc init` first.")
- Coloured diff view for incremental updates

**Files:** `src/cli/**`, `src/utils/logger.ts`

### 11.2 Acceptance criteria

- HTML output passes basic Lighthouse accessibility audit (≥ 90 score)
- Watch mode reacts to file saves within 2 seconds
- All error messages include a "next step" or doc link
- CLI demoable to a non-developer without explanation

---

## 12. Phase 8 — Embeddings & Vector Search (Optional but Recommended)

**Goal:** Add semantic vector search for cross-file context retrieval. Big quality win for large codebases (>5k LOC).

**Layers touched:** `retriever/`, `semantic/`, `llm/`
**Effort:** 4 dev-days
**Dependencies:** Phase 7
**Skills required:** Senior-led. Vector math; performance considerations for in-memory indexes; understanding of approximate-nearest-neighbour algorithms (HNSW). Junior: cosine similarity inner-loop tests, embedding cache invalidation.

### 12.1 Features

#### F8.1 — Embedding generation (1.5 days, Senior)

- Per-function embedding using OpenAI `text-embedding-3-small` (default; cheapest acceptable quality) or local model via Ollama
- Batch embed in chunks of 100 to amortise API overhead
- Persist to `.semantic/embeddings.json` (consider binary format with int8 quantisation if size becomes a problem)
- Re-embed only changed files (Phase 3 hashing pays off here)

**Files:** new `src/llm/providers/embeddings.ts`, `src/semantic/writers/saveEmbeddings.ts`

#### F8.2 — Vector search index (1 day, Mid+)

- In-memory cosine similarity over the embeddings map (already stubbed in `src/retriever/vectorSearch.ts`)
- Stretch goal: HNSW index for repos > 10k functions (use `hnswlib-node`)
- Top-K retrieval API: `searchSimilar(query, k)`

**Files:** `src/retriever/vectorSearch.ts`

#### F8.3 — Hybrid retrieval (1.5 days, Senior)

- Combine graph-based ranking (Phase 6) with vector similarity
- Reciprocal-rank fusion (RRF): for each candidate, score = Σ 1/(k + rank_i) across rankers
- Tunable weights via config

**Files:** `src/retriever/contextBuilder.ts`, `src/retriever/vectorSearch.ts`
**Reference reading:** [Reciprocal Rank Fusion paper (Cormack et al., 2009)](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf)

### 12.2 Acceptance criteria

- Embeddings generated for this codebase in under 60 seconds (cached afterwards)
- Search query "function that builds dependency graph" returns `buildDependencyGraph` in top 3 results
- Hybrid retrieval beats graph-only on a small held-out evaluation set (≥ 10 hand-labelled relevance pairs)

---

## 13. Phase 9 — Performance, Reliability, and NFRs

**Goal:** Meet the non-functional requirements from the SRD. Lock down the project for shipping.

**Layers touched:** Cross-cutting (mostly `core/`, `parser/`, `semantic/`)
**Effort:** 4 dev-days
**Dependencies:** Phase 8
**Skills required:** Senior-led. Profiling, Node.js worker threads, concurrency primitives, OS-level lock semantics. Junior: benchmark fixtures (F9.5), error log writer (F9.4 helper).

### 13.1 Features

#### F9.1 — Parallel parsing (1 day, Senior)

- Worker thread pool for parsing (CPU-bound). Tree-sitter releases GIL-equivalent so genuine parallelism is possible
- Tunable via `--parallel N` (default = `os.cpus().length`)
- Aim: 2-4× speedup on multi-core machines

**Files:** `src/parser/index.ts`, new `src/parser/workerPool.ts`

#### F9.2 — Parallel LLM calls (0.5 days, Mid)

- Configurable concurrency for module-doc generation (default: 5)
- Respect provider rate limits (use `p-limit` with provider-specific concurrency caps)

**Files:** `src/core/pipeline.ts`

#### F9.3 — Lock file for concurrent runs (0.5 days, Mid)

- `.semantic/.lock` file with PID and timestamp
- Stale-lock detection (clear if PID dead via `process.kill(pid, 0)` check, or > 1 hour old)

**Files:** `src/semantic/indexManager.ts`

#### F9.4 — Comprehensive error handling (1 day, Mid)

- Top-level error boundary with structured error reports
- Errors written to `.semantic/errors.log`
- `code2doc doctor` subcommand to diagnose installation problems (Tree-sitter native bindings, API key presence, Node version)

**Files:** `src/core/pipeline.ts`, new `src/cli/commands/doctor.ts`

#### F9.5 — Benchmark suite (1 day, Junior-friendly)

- Harness: parse + graph + generate on a fixture repo of 10k LOC (e.g. a snapshot of `lodash`)
- CI gate: must complete in ≤ 60 seconds (NFR 6.1)
- Subsequent runs ≤ 5 seconds (NFR 6.1)
- Track regressions across commits — fail PR if either bound is exceeded by >20%

**Files:** new `tests/benchmark/` directory

### 13.2 Acceptance criteria — match SRD section 6

| NFR | Target | Validation |
| --- | --- | --- |
| 6.1 Initial indexing | ≤ 60s on small repo (1k files) | Benchmark suite |
| 6.1 Subsequent runs | ≤ 5s | Benchmark suite |
| 6.2 Scalability | 10k+ LOC repos | Run on `vscode/` repo subset |
| 6.3 Reliability | Survives parsing failures | Inject 5% broken files; pipeline still completes |
| 6.4 Cost efficiency | Token usage ≤ 50% vs naive | Compare against no-retrieval baseline |
| 6.5 Extensibility | Plugin docs published | Section in README |

---

## 14. Phase 10 — Release v1.0

**Goal:** Publish to npm, write public docs, set up CI/CD for ongoing maintenance.

**Layers touched:** Cross-cutting + new tooling
**Effort:** 3 dev-days
**Dependencies:** Phase 9
**Skills required:** Mid-level DevOps; familiarity with GitHub Actions, npm publishing, semver. Junior: docs site content (F10.3), issue templates (F10.4).

### 14.1 Features

#### F10.1 — npm publishing (0.5 days, Mid)

- Pre-publish hook: typecheck + tests + benchmark
- `files` field in `package.json` to publish only `dist/`, `bin/`, `README.md`, `LICENSE`
- Smoke test the published package: `npx code2doc --version` from a fresh tmp directory

**Files:** `package.json`, new `scripts/prepublish.ts`

#### F10.2 — GitHub Actions CI (1 day, Mid)

- On PR: typecheck, test, lint
- On merge to main: benchmark, build artifacts
- On tag (`v*.*.*`): publish to npm
- Cross-platform matrix: `ubuntu-latest`, `macos-latest`, `windows-latest`

**Files:** `.github/workflows/ci.yml`, `.github/workflows/release.yml`

#### F10.3 — Public documentation site (1 day, Junior-friendly)

- Use Vitepress (lighter than Docusaurus, faster build)
- Pages: Getting Started, Configuration, Providers, Plugin Guide, FAQ
- Self-host on GitHub Pages
- Dogfood: site is generated using Code2Doc AI itself for the API reference

**Files:** new `website/` directory

#### F10.4 — Issue templates & contributing guide (0.5 days, Junior-friendly)

- Bug report, feature request, security report templates
- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`
- Branch protection rules on main

**Files:** `.github/ISSUE_TEMPLATE/`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`

### 14.2 Acceptance criteria

- `npm install -g code2doc` works on a clean machine (Linux, macOS, Windows)
- `code2doc --help` runs in under 200ms (cold start)
- Public docs site live and deployed on every push to main
- Demo video / screencast posted to README

---

## 15. Cross-Cutting Concerns

### 15.1 Testing strategy

| Layer | Test type | Target coverage |
| --- | --- | --- |
| `parser` | Unit + golden-file (snapshot) | 85% |
| `analyzer` | Unit | 75% |
| `graph` | Unit + integration | 80% |
| `semantic` | Integration (real fs) | 70% |
| `retriever` | Unit | 70% |
| `llm` | Contract tests (per provider) + mock unit | 85% |
| `generator` | Snapshot tests on fixture outputs | 75% |
| `output` | Snapshot tests | 80% |
| `core` | Integration (full pipeline on sample-project) | 70% |
| `cli` | E2E (spawn process, check stdout/files) | 60% |

**Test pyramid target:** 70% unit, 25% integration, 5% E2E.

### 15.2 Type safety

- `strict: true` already set in tsconfig
- Aim for zero `any` in `src/` by Phase 7 (`unknown` is fine where the type is genuinely opaque)
- Public API types frozen at v1.0; breaking changes require major version bump (semver)

### 15.3 Documentation (dogfooding)

- Once Phase 4 ships, every PR runs Code2Doc AI on itself
- Generated docs published to GitHub Pages on every merge to main
- Discrepancies between hand-written README and generated docs are a code smell

### 15.4 Logging & observability

- Structured logger added in Phase 9 (replace ad-hoc chalk calls)
- Every phase emits a span with timing info
- `--verbose` flag shows phase-level debug output
- `--debug` flag dumps every LLM prompt/response to `.semantic/trace/`

### 15.5 Security

- Never log API keys (already covered by `.env` in `.gitignore`)
- LLM responses are written to disk — sanitise to strip prompt-injection markers
- Path traversal protection: never write outside `outputDir` even if filename mangling produces `..`
- Dependency audit in CI (`npm audit --production`) — fail build on high/critical

---

## 16. Risk Register (Top 10)

| # | Risk | Likelihood | Impact | Mitigation | Owner |
| --- | --- | --- | --- | --- | --- |
| 1 | Tree-sitter native build fails on user's OS | Medium | High | Document compilation prereqs; investigate `web-tree-sitter` WASM fallback; document `typescript` Compiler API as last-resort fallback | Lead Dev |
| 2 | LLM provider deprecates current model mid-development | High | Medium | Pluggable provider interface; pin supported models; keep model list configurable | Lead Dev |
| 3 | Token costs exceed budget on a real project | Medium | Medium | Hard cap (Phase 5 F5.4); dry-run mode; prompt caching (F5.2) | Lead Dev |
| 4 | Incremental updates produce stale docs after refactor | Medium | High | Transitive dirty-bit propagation (Phase 3 F3.3); conservative invalidation; "force regenerate" CLI flag | Lead Dev |
| 5 | Generated documentation hallucinates behaviour | High | High | AST-based validation of generated content (Phase 5 F5.5); never invent type info; flag low-confidence outputs | Lead Dev |
| 6 | TypeScript path aliases not resolved | High | Medium | Explicit tsconfig parser (Phase 2 F2.1) | Lead Dev |
| 7 | Performance falls below NFR on large repos | Medium | High | Benchmark gate in CI (Phase 9 F9.5); parallelisation (F9.1) | Lead Dev |
| 8 | Tree-sitter grammar version skew (current pain) | Resolved | Low | Pinned to compatible 0.21.x set; revisit when typescript grammar catches up to 0.25.x | Lead Dev |
| 9 | Output format proliferation slows down releases | Low | Medium | Lock output formats at v1.0; add new ones only via plugins post-1.0 | Lead Dev |
| 10 | Embeddings storage explodes on large repos | Low | Medium | Quantise to int8; compress with `pako` if needed | Lead Dev |

---

## 17. Definition of Done (project-level)

For v1.0 to ship, all of the following must be true:

- [ ] All 10 phases complete (Phases 1-10)
- [ ] Test coverage ≥ 75% across `src/`
- [ ] Benchmark suite passes the SRD NFRs
- [ ] Published on npm under MIT licence
- [ ] Public documentation site live
- [ ] Generated docs for this project itself look professional and accurate
- [ ] At least 3 external developers have run it on their own projects without filing P0/P1 bugs
- [ ] CI/CD green on Linux, macOS, Windows
- [ ] Security audit clean (`npm audit --production` reports no high/critical)
- [ ] CHANGELOG.md captures every phase's deliverables

---

## 18. Post-1.0 Roadmap (informational)

Out of scope for this plan but already on the radar:

- **v1.1** — VS Code extension (in-IDE doc preview, hover tooltips)
- **v1.2** — Python language support (extend `parser/languageHandlers/`)
- **v1.3** — CI/CD integration: PR comment bot that posts doc diffs
- **v1.4** — Security analysis hooks (annotate findings into doc)
- **v2.0** — Refactoring suggestions (LLM proposes structural improvements based on graph analysis); type-aware call graph using TypeScript Compiler API

---

## 19. Glossary

Definitions for jargon used throughout this document. If a term is unfamiliar, look here first.

| Term | Definition |
| --- | --- |
| **Alpha / Beta / RC** | Release-readiness stages. Alpha = internal, feature-incomplete. Beta = feature-complete, external testing. RC (Release Candidate) = considered ready for release pending final validation. |
| **AST** | Abstract Syntax Tree. The structured representation of source code produced by a parser. Each node = a syntactic construct (function, expression, etc.). |
| **Atomic write** | A file write that either fully succeeds or has no effect. Implemented by writing to a temp file then renaming — `rename()` is atomic on the same volume. |
| **BFS / DFS** | Breadth-First Search / Depth-First Search. Standard graph traversal algorithms. BFS explores level-by-level; DFS goes deep first. |
| **Co-citation boost** | In information retrieval: two documents become "more related" when they're both cited (imported) by a third. Used in F6.2 to rank candidate context files. |
| **Content-addressed** | Storage / lookup keyed by a hash of the content rather than a name or path. Detects changes without comparing content directly. |
| **Contract test** | A test that verifies an implementation conforms to an interface, run identically against multiple implementations. We use this for LLM providers in F5. |
| **Dirty bit** | A flag indicating a piece of data needs recomputing. "Propagation" = marking dependents dirty so they recompute too. |
| **Dogfooding** | Using your own product on itself. We dogfood by running Code2Doc AI on its own source code. |
| **HNSW** | Hierarchical Navigable Small World. An approximate-nearest-neighbour algorithm for fast vector search at scale (>10k vectors). |
| **JSDoc / TSDoc** | Comment formats for documenting JavaScript / TypeScript APIs (e.g. `@param`, `@returns`). TSDoc is a stricter, TS-flavoured spec. |
| **LOC** | Lines of Code. A rough size metric. |
| **Mermaid** | Markdown-embeddable syntax for diagrams (flowcharts, sequence diagrams, etc.). Renders natively on GitHub. |
| **MVP** | Minimum Viable Product. The smallest version that delivers value. |
| **NFR** | Non-Functional Requirement. Requirements about *how well* the system performs (speed, reliability) rather than *what* it does. |
| **P0 / P1** | Severity levels for bugs. P0 = critical, blocking. P1 = major, must fix before release. |
| **Prompt caching** | Provider-side caching of long prompt prefixes so repeated calls within a short window pay reduced token cost. Anthropic supports this via `cache_control` blocks. |
| **RAG** | Retrieval-Augmented Generation. The pattern where you retrieve relevant context first, then feed it to an LLM. We use it in Phase 6 to keep prompts small and accurate. |
| **RRF** | Reciprocal Rank Fusion. A method to combine rankings from multiple rankers without needing to normalise their scores. Used in F8.3. |
| **SCC** | Strongly-Connected Component. In a directed graph, a maximal set of nodes where every node can reach every other. Surfaces circular dependencies in F2.4. |
| **Semver** | Semantic Versioning. `MAJOR.MINOR.PATCH` — major bumps signal breaking changes. |
| **SRD** | Software Requirements Document. The product spec at [REQUIREMENTS_DOC.md](REQUIREMENTS_DOC.md). |
| **Topological sort** | An ordering of nodes in a DAG such that every edge goes from earlier to later. Used in F2.4 / F6.4 to process modules in dependency order. |
| **Tree-sitter** | An incremental parser generator. Produces a concrete syntax tree fast enough for editors. We use it in `src/parser/`. |
| **WASM** | WebAssembly. Portable bytecode. `web-tree-sitter` is a WASM build of Tree-sitter usable when native bindings won't compile. |

---

## 20. Approvals

| Role | Name | Status |
| --- | --- | --- |
| Lead Developer | — | Drafted |
| Engineering Manager | — | Pending review |
| Tech Lead | — | Pending review |
| Product | — | Pending review |

---

*This is a living document. Update it as phases complete or scope changes. When updating, bump the document version at the top and note the change in a `CHANGELOG` section if substantive.*
