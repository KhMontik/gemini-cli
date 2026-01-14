# Copilot Instructions for Gemini CLI

## Project Overview

Gemini CLI is a terminal-first AI agent providing direct access to Google's
Gemini API with built-in tools. It's a **monorepo** (npm workspaces) comprising:

- `packages/cli`: Terminal UI (React via Ink), user interaction, display
  rendering
- `packages/core`: Backend orchestration, Gemini API communication, tool
  management
- `packages/a2a-server`: Agent-to-agent server for external integrations
- `packages/vscode-ide-companion`: VS Code extension integration

## Critical Architecture Patterns

### CLI ↔ Core Separation

- **CLI (`packages/cli`)** handles: user input, history, terminal rendering,
  settings UI
- **Core (`packages/core`)** handles: Gemini API calls, prompt construction,
  tool orchestration, session state
- Communication is **unidirectional request/response** (CLI → Core → CLI)
- Never mix API logic into CLI or UI rendering into Core

### Tool System (packages/core/src/tools/)

Tools extend the Gemini model's capabilities. Each tool:

- Extends `BaseTool` with `name`, `displayName`, `description`,
  `parameterSchema`, `execute()`
- Returns `ToolResult` with `llmContent` (for model context) and `returnDisplay`
  (user-facing, often Markdown)
- Implements `shouldConfirmExecute()` for destructive operations (file writes,
  shell commands)
- Read-only tools (file read, grep) typically skip confirmation; write
  operations require it
- Built-in tools: `ReadFileTool`, `WriteFileTool`, `EditTool`, `ShellTool`,
  `WebFetchTool`, `WebSearchTool`, `GrepTool`, `GlobTool`, `LSTool`
- Custom tools via `tools.discoveryCommand` (JSON command output) or MCP servers
  (`mcp.serverCommand`)

### Tool Execution Flow

1. Model returns `FunctionCall` with tool name + args
2. Core's `ToolRegistry` looks up tool
3. Tool validates parameters via `validateToolParams()`
4. If `shouldConfirmExecute()` returns true, user confirms via CLI
5. `execute()` runs; `llmContent` goes back to model, `returnDisplay` to user

### Memory/Context System (GEMINI.md files)

- Hierarchical `GEMINI.md` discovery: current dir → project root → home dir
- Files provide model context without modifying prompts directly
- Searched via memory discovery service; accessed via `/memory` command

## Build & Test Workflows

### Monorepo Commands (run from root)

```bash
npm run build              # Full build (all packages)
npm run build:packages     # TypeScript compilation only
npm run build:sandbox      # Docker sandbox image
npm run build:vscode       # VS Code extension
npm run bundle             # Full bundle + assets
npm run start              # Dev mode (NODE_ENV=development)
npm run preflight          # Pre-submission: clean → install → format → build → lint → typecheck → test
```

### Testing

- **Unit/integration**: `npm run test` (vitest in each package)
- **Integration**: `npm run test:integration:sandbox:none` (no Docker)
- **With Docker**: `npm run test:integration:sandbox:docker`
- **E2E**: `npm run test:e2e` (verbose output, keeps temp files)
- **Flaky test handling**: `npm run deflake -- --command="<test-command>"`
  retries tests

### Scripts & Special Tasks

- `npm run test:scripts`: Tests in `scripts/tests/` (vitest)
- `npm run lint:fix`: ESLint + Prettier auto-fix
- `npm run typecheck`: TypeScript checks across workspaces
- `npm run generate`: Git commit info (run before bundle)
- Environment: Node.js ≥20.0.0 (dev: ~20.19.0 recommended)

## Code Conventions

### File Organization

- **TypeScript only** (`.ts` for Node, `.tsx` for React/CLI)
- **No default exports** in CLI package (`import/no-default-export` rule)
- **Path resolution**: Monorepo uses workspace aliases
  (`@google/gemini-cli-core` in Core)
- **Directory structure**: Functional grouping (`/src/tools`, `/src/services`,
  `/src/commands`)

### Naming & Commits

- **Tool names**: Snake_case for Gemini API registration (e.g., `read_file`,
  `run_shell_command`)
- **File names**: Kebab-case (e.g., `read-file.ts`)
- **Commits**: Follow
  [Conventional Commits](https://www.conventionalcommits.org/) standard
  - `feat(cli): Add --json flag` or `fix(core): Tool registry memory leak`
  - Scope: `cli`, `core`, `tools`, `docs`, etc.

### PR Guidelines

- Small, focused PRs (one issue/feature per PR)
- Link all PRs to issues (required for approval)
- Run `npm run preflight` before submission
- Update `/docs` for user-facing changes
- Draft PRs for early feedback

## Key File References

- **Architecture**: [docs/architecture.md](docs/architecture.md) (tool system,
  flow, design principles)
- **Tools API**: [docs/core/tools-api.md](docs/core/tools-api.md) (tool
  registration, schemas, execution)
- **Configuration**:
  [docs/get-started/configuration.md](docs/get-started/configuration.md)
- **Core index**: [packages/core/src/index.ts](packages/core/src/index.ts)
  (public API)
- **Tool registry**:
  [packages/core/src/tools/tool-registry.ts](packages/core/src/tools/tool-registry.ts)

## Development Tips

### Debugging

- Enable dev tracing: `GEMINI_DEV_TRACING=true gemini` (view via Genkit or
  Jaeger)
- Debug mode: `npm run debug` (Node inspector on port 9229)
- Check logs: Integration test responses in `integration-tests/*.responses`

### Local Testing

- VSCode integration: Workspace `packages/vscode-ide-companion` has separate
  build (`npm run build:vscode`)
- Sandbox testing: Set `GEMINI_SANDBOX=docker|podman|false` to test tool
  execution environments
- Preset responses: Integration tests use `.responses` files for mocking Gemini
  API

### Common Issues

- **Node version**: Ensure ~20.19.0 for dev (use nvm if needed)
- **Lint errors**: Run `npm run lint:fix` before committing
- **Test failures**: Use `npm run deflake` to identify flaky tests; check
  isolation
- **Type errors**: Run `npm run typecheck` to catch missing types across
  packages

## Release Process

- **Nightly**: Daily at UTC 0000 from main branch (use tag `@nightly`)
- **Preview**: Weekly Tuesdays 23:59 UTC (testing-focused, use tag `@preview`)
- **Stable**: Weekly Tuesdays 20:00 UTC (full validation, use tag `@latest`)
- See [docs/releases.md](docs/releases.md) for details

---

**When in doubt**, consult [CONTRIBUTING.md](CONTRIBUTING.md) for contributor
guidelines or [docs/](docs/) for architecture & feature documentation. Keep
changes focused and tested before submitting PRs.
