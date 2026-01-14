# Enhanced Persistent Memory

Gemini CLI now features an improved persistent memory system that allows for
better organization, search, and retrieval of saved information across sessions.

## Problem

The existing `save_memory` tool stores all facts as flat bullet points in
`~/.gemini/GEMINI.md`. This approach has limitations: no organization or
categorization, no way to search or filter memories, and the entire file is
loaded into context every session—wasting tokens on irrelevant information.

## Solution

We introduced **categorized memory storage** and a new **`recall_memory` tool**.
The `save_memory` tool now accepts an optional `category` parameter
(`user_preferences`, `project_facts`, `workflows`, `technical_notes`,
`general`). Memories are stored in both the original GEMINI.md (for backward
compatibility) and a new structured `memories.json` file with metadata (ID,
timestamp, category). The `recall_memory` tool lets users search and filter
memories by keyword, category, or date range—returning only relevant results
instead of loading everything.

## Overview

The enhanced memory system introduces:

- **Categorized memories** - Organize facts by type (preferences, project info,
  workflows, etc.)
- **Structured storage** - Memories are stored with metadata (timestamps, IDs,
  categories)
- **Memory retrieval** - Search and filter memories without loading everything
  into context
- **Backward compatibility** - Existing GEMINI.md files continue to work

## Memory Categories

When saving a memory, you can optionally specify a category:

| Category           | Use For                                     |
| ------------------ | ------------------------------------------- |
| `user_preferences` | Personal preferences and settings           |
| `project_facts`    | Project-specific information                |
| `workflows`        | Processes, procedures, and workflows        |
| `technical_notes`  | Technical details, API info, configurations |
| `general`          | Everything else (default)                   |

## Tools

### `save_memory` - Save a fact to long-term memory

Saves information that persists across sessions.

**Parameters:**

- `fact` (string, required): The information to remember
- `category` (string, optional): Category for organization (default: "general")

**Examples:**

```
# Save a user preference
save_memory(fact="I prefer dark mode in all applications", category="user_preferences")

# Save project information
save_memory(fact="This project uses React 18 with TypeScript", category="project_facts")

# Save a workflow
save_memory(fact="Always run npm test before committing", category="workflows")

# Save technical notes
save_memory(fact="API rate limit is 100 requests per minute", category="technical_notes")

# Save without category (defaults to general)
save_memory(fact="Meeting notes go in the /docs/meetings folder")
```

### `recall_memory` - Search and retrieve memories

Search through saved memories with optional filters.

**Parameters:**

- `keyword` (string, optional): Search for memories containing this text
- `category` (string, optional): Filter by category
- `date_from` (string, optional): Filter by start date (ISO format)
- `date_to` (string, optional): Filter by end date (ISO format)
- `limit` (number, optional): Maximum results to return (default: 10, max: 100)

**Examples:**

```
# List recent memories
recall_memory()

# Search by keyword
recall_memory(keyword="React")

# Filter by category
recall_memory(category="user_preferences")

# Combine filters
recall_memory(keyword="API", category="technical_notes", limit=5)

# Search within date range
recall_memory(date_from="2025-01-01", date_to="2025-01-31")

# Find all workflow-related memories
recall_memory(category="workflows", limit=20)
```

**Response format:**

```json
{
  "success": true,
  "count": 3,
  "total": 15,
  "memories": [
    {
      "id": "uuid-1234",
      "content": "API rate limit is 100 requests per minute",
      "category": "technical_notes",
      "createdAt": "2025-01-11T10:30:00.000Z"
    }
  ]
}
```

## Storage

Memories are stored in two locations for compatibility and functionality:

### GEMINI.md (Human-readable)

Located at `~/.gemini/GEMINI.md`, this file contains memories in a readable
markdown format:

```markdown
## Gemini Added Memories

- I prefer dark mode in all applications
- This project uses React 18 with TypeScript
- Always run npm test before committing
```

### memories.json (Structured)

Located at `~/.gemini/memories.json`, this file contains full metadata:

```json
{
  "version": 1,
  "memories": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "content": "I prefer dark mode in all applications",
      "category": "user_preferences",
      "createdAt": "2025-01-11T10:30:00.000Z",
      "updatedAt": "2025-01-11T10:30:00.000Z"
    }
  ]
}
```

## Use Cases

### 1. Personal Preferences

```
User: Remember that I always want verbose git commit messages

Gemini: save_memory(
  fact="User prefers verbose git commit messages with detailed explanations",
  category="user_preferences"
)
```

### 2. Project Context

```
User: This project uses PostgreSQL 15 and Redis for caching

Gemini: save_memory(
  fact="Project uses PostgreSQL 15 for database and Redis for caching",
  category="project_facts"
)
```

### 3. Retrieving Context

```
User: What do you remember about my database setup?

Gemini: recall_memory(keyword="database")

Result: Found 1 memory:
1. Project uses PostgreSQL 15 for database and Redis for caching [project_facts]
```

### 4. Workflow Documentation

```
User: Remember our deployment process: run tests, build, then deploy to staging first

Gemini: save_memory(
  fact="Deployment process: 1) Run tests, 2) Build, 3) Deploy to staging, 4) Verify, 5) Deploy to production",
  category="workflows"
)
```

## Best Practices

1. **Be specific**: Save clear, self-contained facts rather than vague notes
2. **Use categories**: Categorize memories for easier retrieval later
3. **Keep it concise**: Short, focused memories are more useful than long
   paragraphs
4. **Use recall**: Search memories instead of relying on automatic context
   loading
5. **Review periodically**: Check your memories with `recall_memory()` to remove
   outdated information

## Migration from Previous Versions

If you have an existing `~/.gemini/GEMINI.md` with memories, the structured
storage will be populated automatically as you save new memories. Existing
memories in the `## Gemini Added Memories` section continue to be loaded into
context as before.

To import existing memories into the structured format, you can ask Gemini to
help migrate them by reading your GEMINI.md file and re-saving important facts
with appropriate categories.

## Future Enhancements

The following features are planned for future releases:

- **Memory management tools**: Update and delete specific memories
- **Smart memory loading**: Automatically load only relevant memories based on
  conversation context
- **Memory organization**: Consolidate and deduplicate memories
- **Semantic search**: Find memories by meaning, not just keywords
