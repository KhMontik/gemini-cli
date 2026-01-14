/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { RecallMemoryTool } from './recall-memory.js';
import { MemoryStore } from '../services/memoryStore.js';
import { createMockMessageBus } from '../test-utils/mock-message-bus.js';
import * as fs from 'node:fs/promises';

// Mock fs module
vi.mock('node:fs/promises');

describe('RecallMemoryTool', () => {
  let tool: RecallMemoryTool;
  const abortSignal = new AbortController().signal;

  beforeEach(async () => {
    // Reset MemoryStore singleton
    MemoryStore.resetInstance();

    // Mock fs for MemoryStore
    vi.mocked(fs.readFile).mockRejectedValue(
      Object.assign(new Error('ENOENT'), { code: 'ENOENT' }),
    );
    vi.mocked(fs.writeFile).mockResolvedValue();
    vi.mocked(fs.rename).mockResolvedValue();
    vi.mocked(fs.mkdir).mockResolvedValue(undefined);

    tool = new RecallMemoryTool(createMockMessageBus());

    // Pre-populate some memories for testing
    const store = MemoryStore.getInstance();
    await store.addMemory('I prefer dark mode', 'user_preferences');
    await store.addMemory('Project uses React and TypeScript', 'project_facts');
    await store.addMemory('Always run tests before committing', 'workflows');
    await store.addMemory('API rate limit is 100 req/min', 'technical_notes');
    await store.addMemory('General note about the project', 'general');
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('basic retrieval', () => {
    it('should return all memories when no filters specified', async () => {
      const invocation = tool.build({});
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.success).toBe(true);
      expect(parsed.count).toBe(5);
      expect(parsed.memories).toHaveLength(5);
    });

    it('should return empty results message when no memories exist', async () => {
      // Reset and don't add any memories
      MemoryStore.resetInstance();

      const invocation = tool.build({});
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.success).toBe(true);
      expect(parsed.count).toBe(0);
      expect(parsed.message).toContain('No memories stored yet');
    });
  });

  describe('keyword search', () => {
    it('should filter by keyword', async () => {
      const invocation = tool.build({ keyword: 'React' });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.count).toBe(1);
      expect(parsed.memories[0].content).toContain('React');
    });

    it('should search case-insensitively', async () => {
      const invocation = tool.build({ keyword: 'react' });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.count).toBe(1);
    });

    it('should return no results message when keyword not found', async () => {
      const invocation = tool.build({ keyword: 'nonexistent' });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.count).toBe(0);
      expect(parsed.message).toContain('No memories found matching');
    });
  });

  describe('category filter', () => {
    it('should filter by category', async () => {
      const invocation = tool.build({ category: 'user_preferences' });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.count).toBe(1);
      expect(parsed.memories[0].category).toBe('user_preferences');
    });

    it('should return empty when category has no memories', async () => {
      // Reset and add only one category
      MemoryStore.resetInstance();
      const store = MemoryStore.getInstance();
      await store.addMemory('Only preference', 'user_preferences');

      const invocation = tool.build({ category: 'workflows' });
      const result = await invocation.execute(abortSignal);

      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.count).toBe(0);
    });
  });

  describe('combined filters', () => {
    it('should combine keyword and category', async () => {
      const invocation = tool.build({
        keyword: 'project',
        category: 'project_facts',
      });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.count).toBe(1);
    });
  });

  describe('limit', () => {
    it('should respect limit parameter', async () => {
      const invocation = tool.build({ limit: 2 });
      const result = await invocation.execute(abortSignal);

      expect(result.error).toBeUndefined();
      const parsed = JSON.parse(result.llmContent as string);
      expect(parsed.count).toBe(2);
      expect(parsed.total).toBe(5);
    });
  });

  describe('validation', () => {
    it('should reject invalid date_from format', () => {
      expect(() => tool.build({ date_from: 'not-a-date' })).toThrow(
        /Invalid date_from format/,
      );
    });

    it('should reject invalid date_to format', () => {
      expect(() => tool.build({ date_to: 'not-a-date' })).toThrow(
        /Invalid date_to format/,
      );
    });

    it('should reject non-positive limit', () => {
      expect(() => tool.build({ limit: 0 })).toThrow(
        /must be a positive integer/,
      );
    });

    it('should reject limit over 100', () => {
      expect(() => tool.build({ limit: 101 })).toThrow(/cannot exceed 100/);
    });

    it('should accept valid date formats', () => {
      expect(() =>
        tool.build({
          date_from: '2025-01-01',
          date_to: '2025-12-31',
        }),
      ).not.toThrow();
    });
  });

  describe('confirmation', () => {
    it('should not require confirmation (read-only)', async () => {
      const invocation = tool.build({});
      const shouldConfirm = await invocation.shouldConfirmExecute(abortSignal);
      expect(shouldConfirm).toBe(false);
    });
  });

  describe('description', () => {
    it('should describe search with filters', () => {
      const invocation = tool.build({
        keyword: 'test',
        category: 'workflows',
      });
      const description = invocation.getDescription();
      expect(description).toContain('keyword="test"');
      expect(description).toContain('category=workflows');
    });

    it('should describe listing recent memories when no filters', () => {
      const invocation = tool.build({});
      const description = invocation.getDescription();
      expect(description).toContain('Listing recent memories');
    });
  });

  describe('display output', () => {
    it('should format display output nicely', async () => {
      const invocation = tool.build({ limit: 2 });
      const result = await invocation.execute(abortSignal);

      expect(result.returnDisplay).toContain('Found 2 memories');
      expect(result.returnDisplay).toContain('(5 total)');
    });

    it('should use singular form for one memory', async () => {
      const invocation = tool.build({ keyword: 'dark mode' });
      const result = await invocation.execute(abortSignal);

      expect(result.returnDisplay).toContain('Found 1 memory');
    });
  });
});
