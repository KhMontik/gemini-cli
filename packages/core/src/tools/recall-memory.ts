/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BaseDeclarativeTool,
  BaseToolInvocation,
  Kind,
  type ToolInvocation,
  type ToolResult,
  type ToolCallConfirmationDetails,
} from './tools.js';
import { RECALL_MEMORY_TOOL_NAME } from './tool-names.js';
import type { MessageBus } from '../confirmation-bus/message-bus.js';
import { ToolErrorType } from './tool-error.js';
import {
  MemoryStore,
  type MemoryCategory,
  type MemoryEntry,
  type MemorySearchOptions,
} from '../services/memoryStore.js';

/**
 * Parameters for the RecallMemory tool.
 */
export interface RecallMemoryParams {
  /** Optional keyword to search for in memory content */
  keyword?: string;
  /** Optional category to filter by */
  category?: MemoryCategory;
  /** Optional start date for filtering (ISO string) */
  date_from?: string;
  /** Optional end date for filtering (ISO string) */
  date_to?: string;
  /** Maximum number of results to return (default: 10) */
  limit?: number;
}

/**
 * Format a memory entry for display.
 */
function formatMemoryEntry(entry: MemoryEntry, index: number): string {
  const date = new Date(entry.createdAt).toLocaleDateString();
  const category = entry.category !== 'general' ? ` [${entry.category}]` : '';
  return `${index + 1}. ${entry.content}${category} (${date})`;
}

class RecallMemoryInvocation extends BaseToolInvocation<
  RecallMemoryParams,
  ToolResult
> {
  constructor(
    params: RecallMemoryParams,
    messageBus: MessageBus,
    _toolName?: string,
    _toolDisplayName?: string,
  ) {
    super(params, messageBus, _toolName, _toolDisplayName);
  }

  override async shouldConfirmExecute(
    _abortSignal: AbortSignal,
  ): Promise<ToolCallConfirmationDetails | false> {
    // No confirmation needed for read-only search
    return false;
  }

  getDescription(): string {
    const filters: string[] = [];
    if (this.params.keyword) {
      filters.push(`keyword="${this.params.keyword}"`);
    }
    if (this.params.category) {
      filters.push(`category=${this.params.category}`);
    }
    if (this.params.date_from || this.params.date_to) {
      filters.push('date range');
    }
    return filters.length > 0
      ? `Searching memories with ${filters.join(', ')}`
      : 'Listing recent memories';
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    try {
      const memoryStore = MemoryStore.getInstance();

      const searchOptions: MemorySearchOptions = {
        keyword: this.params.keyword,
        category: this.params.category,
        dateFrom: this.params.date_from,
        dateTo: this.params.date_to,
        limit: this.params.limit ?? 10,
      };

      const memories = await memoryStore.searchMemories(searchOptions);
      const totalCount = await memoryStore.getCount();

      if (memories.length === 0) {
        const noResultsMessage =
          this.params.keyword || this.params.category
            ? 'No memories found matching the search criteria.'
            : 'No memories stored yet.';

        return {
          llmContent: JSON.stringify({
            success: true,
            count: 0,
            total: totalCount,
            memories: [],
            message: noResultsMessage,
          }),
          returnDisplay: noResultsMessage,
        };
      }

      // Format for LLM (detailed JSON)
      const llmResult = {
        success: true,
        count: memories.length,
        total: totalCount,
        memories: memories.map((m) => ({
          id: m.id,
          content: m.content,
          category: m.category,
          createdAt: m.createdAt,
          tags: m.tags,
        })),
      };

      // Format for display (concise list)
      const displayLines = memories.map((m, i) => formatMemoryEntry(m, i));
      const displayOutput = [
        `Found ${memories.length} memor${memories.length === 1 ? 'y' : 'ies'}${totalCount > memories.length ? ` (${totalCount} total)` : ''}:`,
        '',
        ...displayLines,
      ].join('\n');

      return {
        llmContent: JSON.stringify(llmResult, null, 2),
        returnDisplay: displayOutput,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return {
        llmContent: JSON.stringify({
          success: false,
          error: `Failed to recall memories: ${errorMessage}`,
        }),
        returnDisplay: `Error recalling memories: ${errorMessage}`,
        error: {
          message: errorMessage,
          type: ToolErrorType.EXECUTION_FAILED,
        },
      };
    }
  }
}

/**
 * A tool that searches and retrieves stored memories.
 * Allows filtering by keyword, category, and date range.
 */
export class RecallMemoryTool extends BaseDeclarativeTool<
  RecallMemoryParams,
  ToolResult
> {
  static readonly Name = RECALL_MEMORY_TOOL_NAME;

  constructor(messageBus: MessageBus) {
    super(
      RecallMemoryTool.Name,
      'RecallMemory',
      `Searches and retrieves previously saved memories from long-term storage.

Use this tool to find specific memories or browse stored information. You can filter by:
- Keyword: Search for memories containing specific text
- Category: Filter by type (user_preferences, project_facts, workflows, technical_notes, general)
- Date range: Find memories from a specific time period
- Limit: Control how many results to return

Returns a list of matching memories with their content, category, and creation date.

Examples:
- Recall all memories: recall_memory()
- Search by keyword: recall_memory(keyword="python")
- Filter by category: recall_memory(category="user_preferences")
- Combine filters: recall_memory(keyword="API", category="technical_notes", limit=5)`,
      Kind.Read,
      {
        type: 'object',
        properties: {
          keyword: {
            type: 'string',
            description: 'Search for memories containing this text.',
          },
          category: {
            type: 'string',
            enum: [
              'user_preferences',
              'project_facts',
              'workflows',
              'technical_notes',
              'general',
            ],
            description: 'Filter memories by category.',
          },
          date_from: {
            type: 'string',
            description:
              'Filter memories created on or after this date (ISO format, e.g., "2025-01-01").',
          },
          date_to: {
            type: 'string',
            description:
              'Filter memories created on or before this date (ISO format, e.g., "2025-12-31").',
          },
          limit: {
            type: 'number',
            description:
              'Maximum number of memories to return. Defaults to 10.',
          },
        },
      },
      messageBus,
      /* isOutputMarkdown */ false,
      /* canUpdateOutput */ false,
    );
  }

  protected override validateToolParamValues(
    params: RecallMemoryParams,
  ): string | null {
    // Validate category if provided
    if (params.category) {
      const validCategories = [
        'user_preferences',
        'project_facts',
        'workflows',
        'technical_notes',
        'general',
      ];
      if (!validCategories.includes(params.category)) {
        return `Invalid category "${params.category}". Must be one of: ${validCategories.join(', ')}.`;
      }
    }

    // Validate date formats if provided
    if (params.date_from) {
      const date = new Date(params.date_from);
      if (isNaN(date.getTime())) {
        return `Invalid date_from format: "${params.date_from}". Use ISO format (e.g., "2025-01-01").`;
      }
    }

    if (params.date_to) {
      const date = new Date(params.date_to);
      if (isNaN(date.getTime())) {
        return `Invalid date_to format: "${params.date_to}". Use ISO format (e.g., "2025-12-31").`;
      }
    }

    // Validate limit if provided
    if (params.limit !== undefined) {
      if (!Number.isInteger(params.limit) || params.limit < 1) {
        return 'Parameter "limit" must be a positive integer.';
      }
      if (params.limit > 100) {
        return 'Parameter "limit" cannot exceed 100.';
      }
    }

    return null;
  }

  protected createInvocation(
    params: RecallMemoryParams,
    messageBus: MessageBus,
    _toolName?: string,
    _toolDisplayName?: string,
  ): ToolInvocation<RecallMemoryParams, ToolResult> {
    return new RecallMemoryInvocation(
      params,
      messageBus,
      _toolName ?? RecallMemoryTool.Name,
      _toolDisplayName,
    );
  }
}
