# Code2Doc AI

> AI-Enhanced Semantic Documentation Generator for JavaScript & TypeScript codebases.

## Quick Start

```bash
npm install
npm run build

# Initialize the semantic index for a project
code2doc init --dir /path/to/your/project

# Generate documentation
code2doc generate --dir /path/to/your/project

# Explain the codebase
code2doc explain --dir /path/to/your/project

# Output a dependency graph
code2doc graph --dir /path/to/your/project --type dependency
```

## Configuration

Copy `.env` and fill in your API keys:

```bash
LLM_PROVIDER=openai      # openai | anthropic | local | mock
OPENAI_API_KEY=sk-...
```

Or create `code2doc.config.json` in your project root:

```json
{
  "llm": { "provider": "openai", "model": "gpt-4o" },
  "output": { "dir": "./docs", "format": "markdown" }
}
```

## Architecture

```
CLI → Core Pipeline → Parser → Analyzer → Graph Builder
                                     ↓
                            Semantic Index (.semantic/)
                                     ↓
                         Retriever → LLM → Generator → Output
```

## Development

```bash
npm run dev      # Run via ts-node (no build step)
npm test         # Run tests
npm run typecheck  # Type-check without building
npm run build    # Compile to dist/
```
