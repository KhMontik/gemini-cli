/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { RegexTestTool } from './regex-test.js';
import { ToolErrorType } from './tool-error.js';
import { createMockMessageBus } from '../test-utils/mock-message-bus.js';

describe('RegexTestTool', () => {
  let tool: RegexTestTool;
  const abortSignal = new AbortController().signal;

  beforeEach(() => {
    tool = new RegexTestTool(createMockMessageBus());
  });

  describe('basic matching', () => {
    it('should match a simple pattern', async () => {
      const invocation = tool.build({
        pattern: 'hello',
        test_string: 'hello world',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      expect(parsed.matches).toEqual(['hello']);
      expect(parsed.indices).toEqual([[0, 5]]);
    });

    it('should return no match when pattern does not match', async () => {
      const invocation = tool.build({
        pattern: 'xyz',
        test_string: 'hello world',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(false);
      expect(parsed.matches).toEqual([]);
      expect(parsed.indices).toEqual([]);
    });

    it('should match with special regex characters', async () => {
      const invocation = tool.build({
        pattern: '\\d+',
        test_string: 'abc 123 def',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      expect(parsed.matches).toEqual(['123']);
      expect(parsed.indices).toEqual([[4, 7]]);
    });
  });

  describe('flags', () => {
    it('should support case-insensitive flag (i)', async () => {
      const invocation = tool.build({
        pattern: 'HELLO',
        test_string: 'hello world',
        flags: 'i',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      expect(parsed.matches).toEqual(['hello']);
    });

    it('should support global flag (g) to find all matches', async () => {
      const invocation = tool.build({
        pattern: '\\d+',
        test_string: 'a1b22c333',
        flags: 'g',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      expect(parsed.matches).toEqual(['1', '22', '333']);
      expect(parsed.indices).toEqual([
        [1, 2],
        [3, 5],
        [6, 9],
      ]);
    });

    it('should support multiline flag (m)', async () => {
      const invocation = tool.build({
        pattern: '^line',
        test_string: 'first\nline two\nline three',
        flags: 'gm',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      expect(parsed.matches).toEqual(['line', 'line']);
    });

    it('should support dotAll flag (s)', async () => {
      const invocation = tool.build({
        pattern: 'a.b',
        test_string: 'a\nb',
        flags: 's',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      expect(parsed.matches).toEqual(['a\nb']);
    });

    it('should support combined flags', async () => {
      const invocation = tool.build({
        pattern: 'test',
        test_string: 'Test TEST test',
        flags: 'gi',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      expect(parsed.matches).toEqual(['Test', 'TEST', 'test']);
    });
  });

  describe('capture groups', () => {
    it('should extract named capture groups', async () => {
      const invocation = tool.build({
        pattern: '(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})',
        test_string: 'Date: 2025-01-11',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      expect(parsed.groups).toEqual({
        year: '2025',
        month: '01',
        day: '11',
      });
    });

    it('should return null groups when no named groups exist', async () => {
      const invocation = tool.build({
        pattern: '(\\d+)',
        test_string: 'number: 42',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      expect(parsed.groups).toBeNull();
    });
  });

  describe('edge cases', () => {
    it('should handle empty test string', async () => {
      const invocation = tool.build({
        pattern: 'test',
        test_string: '',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(false);
    });

    it('should handle zero-length matches with global flag', async () => {
      const invocation = tool.build({
        pattern: '(?=a)',
        test_string: 'abaca',
        flags: 'g',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.matched).toBe(true);
      // Lookahead produces zero-length matches at positions where 'a' follows
      expect(parsed.matches.length).toBeGreaterThan(0);
    });

    it('should reject empty pattern', () => {
      expect(() =>
        tool.build({
          pattern: '',
          test_string: 'ab',
          flags: 'g',
        }),
      ).toThrow(/pattern.*required/i);
    });
  });

  describe('error handling', () => {
    it('should handle invalid regex pattern gracefully', async () => {
      const invocation = tool.build({
        pattern: '[invalid',
        test_string: 'test',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeDefined();
      expect(result.error?.type).toBe(ToolErrorType.INVALID_TOOL_PARAMS);
    });

    it('should reject invalid flags', () => {
      expect(() =>
        tool.build({
          pattern: 'test',
          test_string: 'test',
          flags: 'x',
        }),
      ).toThrow(/Invalid regex flag/);
    });

    it('should reject duplicate flags', () => {
      expect(() =>
        tool.build({
          pattern: 'test',
          test_string: 'test',
          flags: 'gg',
        }),
      ).toThrow(/Duplicate regex flag/);
    });

    it('should reject missing pattern', () => {
      expect(() =>
        tool.build({
          pattern: '',
          test_string: 'test',
        }),
      ).toThrow(/pattern.*required/i);
    });
  });

  describe('confirmation', () => {
    it('should not require confirmation', async () => {
      const invocation = tool.build({
        pattern: 'test',
        test_string: 'test',
      });
      const shouldConfirm = await invocation.shouldConfirmExecute(abortSignal);
      expect(shouldConfirm).toBe(false);
    });
  });

  describe('description', () => {
    it('should return a descriptive string', () => {
      const invocation = tool.build({
        pattern: '\\d+',
        test_string: 'test123',
        flags: 'gi',
      });
      const description = invocation.getDescription();
      expect(description).toContain('\\d+');
      expect(description).toContain('gi');
    });
  });
});
