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
import { REGEX_TEST_TOOL_NAME } from './tool-names.js';
import type { MessageBus } from '../confirmation-bus/message-bus.js';
import { ToolErrorType } from './tool-error.js';

/**
 * Parameters for the RegexTest tool.
 */
export interface RegexTestParams {
  /**
   * The regular expression pattern to test.
   */
  pattern: string;

  /**
   * The string to test the pattern against.
   */
  test_string: string;

  /**
   * Optional regex flags (e.g., 'i' for case-insensitive, 'g' for global, 'm' for multiline).
   * Supported flags: i, g, m, s, u, y
   */
  flags?: string;
}

/**
 * Result structure for regex test execution.
 */
interface RegexTestResult {
  matched: boolean;
  matches: string[];
  groups: Record<string, string> | null;
  indices: Array<[number, number]>;
  input: string;
  pattern: string;
  flags: string;
}

class RegexTestInvocation extends BaseToolInvocation<
  RegexTestParams,
  ToolResult
> {
  constructor(
    params: RegexTestParams,
    messageBus: MessageBus,
    _toolName?: string,
    _toolDisplayName?: string,
  ) {
    super(params, messageBus, _toolName, _toolDisplayName);
  }

  override async shouldConfirmExecute(
    _abortSignal: AbortSignal,
  ): Promise<ToolCallConfirmationDetails | false> {
    return false;
  }

  getDescription(): string {
    const flags = this.params.flags ? ` with flags '${this.params.flags}'` : '';
    return `Testing regex pattern /${this.params.pattern}/${flags}`;
  }

  async execute(_signal: AbortSignal): Promise<ToolResult> {
    const { pattern, test_string, flags = '' } = this.params;

    try {
      const regex = new RegExp(pattern, flags);
      const matches: string[] = [];
      const indices: Array<[number, number]> = [];
      let groups: Record<string, string> | null = null;

      if (flags.includes('g')) {
        // Global flag: find all matches
        let match: RegExpExecArray | null;
        while ((match = regex.exec(test_string)) !== null) {
          matches.push(match[0]);
          indices.push([match.index, match.index + match[0].length]);

          // Capture named groups from first match only (they should be consistent)
          if (groups === null && match.groups) {
            groups = { ...match.groups };
          }

          // Prevent infinite loop for zero-length matches
          if (match[0].length === 0) {
            regex.lastIndex++;
          }
        }
      } else {
        // Non-global: find first match only
        const match = regex.exec(test_string);
        if (match) {
          matches.push(match[0]);
          indices.push([match.index, match.index + match[0].length]);
          if (match.groups) {
            groups = { ...match.groups };
          }
        }
      }

      const result: RegexTestResult = {
        matched: matches.length > 0,
        matches,
        groups,
        indices,
        input: test_string,
        pattern,
        flags,
      };

      const resultJson = JSON.stringify(result, null, 2);

      // Create a human-readable display
      let displayOutput: string;
      if (result.matched) {
        displayOutput = `✓ Pattern matched ${matches.length} time(s)`;
        if (groups && Object.keys(groups).length > 0) {
          displayOutput += ` with named groups: ${Object.keys(groups).join(', ')}`;
        }
      } else {
        displayOutput = '✗ No matches found';
      }

      return {
        llmContent: resultJson,
        returnDisplay: displayOutput,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return {
        llmContent: JSON.stringify({
          error: `Invalid regex pattern: ${errorMessage}`,
          pattern,
          flags,
        }),
        returnDisplay: `Invalid regex: ${errorMessage}`,
        error: {
          message: errorMessage,
          type: ToolErrorType.INVALID_TOOL_PARAMS,
        },
      };
    }
  }
}

/**
 * A tool that tests regular expression patterns against strings.
 * Returns match results including all matches, capture groups, and positions.
 */
export class RegexTestTool extends BaseDeclarativeTool<
  RegexTestParams,
  ToolResult
> {
  static readonly Name = REGEX_TEST_TOOL_NAME;

  constructor(messageBus: MessageBus) {
    super(
      RegexTestTool.Name,
      'RegexTest',
      `Tests a regular expression pattern against a string and returns detailed match results.

Returns a JSON object with:
- matched: boolean indicating if the pattern matched
- matches: array of all matched strings
- groups: object containing named capture groups (if any)
- indices: array of [start, end] positions for each match
- input: the original test string
- pattern: the regex pattern used
- flags: the flags used

Supported flags:
- i: case-insensitive matching
- g: global matching (find all matches)
- m: multiline mode (^ and $ match line boundaries)
- s: dotAll mode (. matches newlines)
- u: unicode mode
- y: sticky mode`,
      Kind.Read,
      {
        type: 'object',
        properties: {
          pattern: {
            description: 'The regular expression pattern to test.',
            type: 'string',
          },
          test_string: {
            description: 'The string to test the pattern against.',
            type: 'string',
          },
          flags: {
            description:
              "Optional regex flags: 'i' (case-insensitive), 'g' (global), 'm' (multiline), 's' (dotAll), 'u' (unicode), 'y' (sticky).",
            type: 'string',
          },
        },
        required: ['pattern', 'test_string'],
      },
      messageBus,
      /* isOutputMarkdown */ false,
      /* canUpdateOutput */ false,
    );
  }

  protected override validateToolParamValues(
    params: RegexTestParams,
  ): string | null {
    if (!params.pattern) {
      return 'Parameter "pattern" is required and must be a non-empty string.';
    }

    if (params.test_string === undefined || params.test_string === null) {
      return 'Parameter "test_string" is required.';
    }

    // Validate flags if provided
    if (params.flags) {
      const validFlags = new Set(['i', 'g', 'm', 's', 'u', 'y']);
      const seenFlags = new Set<string>();

      for (const flag of params.flags) {
        if (!validFlags.has(flag)) {
          return `Invalid regex flag '${flag}'. Supported flags are: i, g, m, s, u, y.`;
        }
        if (seenFlags.has(flag)) {
          return `Duplicate regex flag '${flag}'.`;
        }
        seenFlags.add(flag);
      }
    }

    return null;
  }

  protected createInvocation(
    params: RegexTestParams,
    messageBus: MessageBus,
    _toolName?: string,
    _toolDisplayName?: string,
  ): ToolInvocation<RegexTestParams, ToolResult> {
    return new RegexTestInvocation(
      params,
      messageBus,
      _toolName ?? RegexTestTool.Name,
      _toolDisplayName,
    );
  }
}
