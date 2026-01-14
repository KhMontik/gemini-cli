# Testing New Features Locally

## Quick Start

```bash
# Install dependencies
npm ci

# Run the CLI in development mode
npm run start
```

## Running Tests

```bash
# Run all tests (slow)
npm run test

# Run tests for specific files (recommended)
cd packages/core && npm test -- --run <pattern>

# Examples:
npm test -- --run memoryStore          # Test MemoryStore service
npm test -- --run recall-memory        # Test RecallMemoryTool
npm test -- --run regex-test           # Test RegexTestTool
```

## Manual Testing

After `npm run start`, you can test new tools interactively:

```
> /tools                           # List available tools
> Test the regex_test tool         # Ask Gemini to use your tool
> Remember that I like coffee      # Test save_memory with categories
> What do you remember?            # Test recall_memory
```

### Testing `regex_test` Tool

```
> Can you test if the pattern \d{3}-\d{4} matches "555-1234"?

Gemini will call:
  regex_test(pattern="\\d{3}-\\d{4}", test_string="555-1234")

Expected output:
  ✓ Pattern matched 1 time(s)
  {
    "matched": true,
    "matches": ["555-1234"],
    "indices": [[0, 8]],
    ...
  }

> Test the regex [A-Z]+ against "Hello WORLD test" with global and case-insensitive flags

Gemini will call:
  regex_test(pattern="[A-Z]+", test_string="Hello WORLD test", flags="gi")

Expected output:
  ✓ Pattern matched 3 time(s)
  {
    "matched": true,
    "matches": ["Hello", "WORLD", "test"],
    ...
  }
```

### Testing `save_memory` Tool (with categories)

```
> Remember that I prefer dark mode for all my editors

Gemini will call:
  save_memory(fact="User prefers dark mode for all editors", category="user_preferences")

Expected output:
  ✓ Okay, I've remembered that [user_preferences]: "User prefers dark mode for all editors"

> Remember that this project uses PostgreSQL 15

Gemini will call:
  save_memory(fact="Project uses PostgreSQL 15", category="project_facts")

Expected output:
  ✓ Okay, I've remembered that [project_facts]: "Project uses PostgreSQL 15"
```

### Testing `recall_memory` Tool

```
> What do you remember about my preferences?

Gemini will call:
  recall_memory(category="user_preferences")

Expected output:
  Found 2 memories (5 total):
  1. User prefers dark mode for all editors [user_preferences] (1/11/2026)
  2. User prefers TypeScript over JavaScript [user_preferences] (1/10/2026)

> Search your memory for anything about databases

Gemini will call:
  recall_memory(keyword="database")

Expected output:
  Found 1 memory (5 total):
  1. Project uses PostgreSQL 15 [project_facts] (1/11/2026)

> Show me all your memories

Gemini will call:
  recall_memory(limit=20)

Expected output:
  Found 5 memories:
  1. User prefers dark mode for all editors [user_preferences] (1/11/2026)
  2. Project uses PostgreSQL 15 [project_facts] (1/11/2026)
  3. Always run tests before committing [workflows] (1/10/2026)
  ...
```

### Verifying Storage Files

After saving memories, verify the files were created:

```bash
# Check GEMINI.md (human-readable format)
cat ~/.gemini/GEMINI.md

# Check memories.json (structured format)
cat ~/.gemini/memories.json | jq .
```

## Useful Patterns

- **Targeted tests**: Use `--run <pattern>` to avoid running the full suite
- **Watch mode**: `npm test -- --watch` for continuous testing during
  development
- **Debug mode**: `npm run debug` to run with Node inspector
