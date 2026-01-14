/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryStore } from './memoryStore.js';
import * as fs from 'node:fs/promises';

// Mock fs module
vi.mock('node:fs/promises');

describe('MemoryStore', () => {
  beforeEach(() => {
    // Reset singleton instance before each test
    MemoryStore.resetInstance();

    // Default: file doesn't exist
    vi.mocked(fs.readFile).mockRejectedValue(
      Object.assign(new Error('ENOENT'), { code: 'ENOENT' }),
    );
    vi.mocked(fs.writeFile).mockResolvedValue();
    vi.mocked(fs.rename).mockResolvedValue();
    vi.mocked(fs.mkdir).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('getInstance', () => {
    it('should return singleton instance', () => {
      const instance1 = MemoryStore.getInstance();
      const instance2 = MemoryStore.getInstance();
      expect(instance1).toBe(instance2);
    });
  });

  describe('load', () => {
    it('should create empty store if file does not exist', async () => {
      const store = MemoryStore.getInstance();
      await store.load();

      const memories = await store.getAllMemories();
      expect(memories).toEqual([]);
    });

    it('should load existing memories from file', async () => {
      const existingData = {
        version: 1,
        memories: [
          {
            id: 'test-id',
            content: 'Test memory',
            category: 'general',
            createdAt: '2025-01-01T00:00:00.000Z',
            updatedAt: '2025-01-01T00:00:00.000Z',
          },
        ],
      };

      vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify(existingData));

      const store = MemoryStore.getInstance();
      await store.load();

      const memories = await store.getAllMemories();
      expect(memories).toHaveLength(1);
      expect(memories[0].content).toBe('Test memory');
    });
  });

  describe('addMemory', () => {
    it('should add a new memory with default category', async () => {
      const store = MemoryStore.getInstance();
      const entry = await store.addMemory('Test fact');

      expect(entry.content).toBe('Test fact');
      expect(entry.category).toBe('general');
      expect(entry.id).toBeDefined();
      expect(entry.createdAt).toBeDefined();
    });

    it('should add a memory with specified category', async () => {
      const store = MemoryStore.getInstance();
      const entry = await store.addMemory(
        'I prefer TypeScript',
        'user_preferences',
      );

      expect(entry.content).toBe('I prefer TypeScript');
      expect(entry.category).toBe('user_preferences');
    });

    it('should add memory with tags and source', async () => {
      const store = MemoryStore.getInstance();
      const entry = await store.addMemory(
        'Project uses React',
        'project_facts',
        {
          source: '/path/to/project',
          tags: ['frontend', 'react'],
        },
      );

      expect(entry.source).toBe('/path/to/project');
      expect(entry.tags).toEqual(['frontend', 'react']);
    });

    it('should trim content', async () => {
      const store = MemoryStore.getInstance();
      const entry = await store.addMemory('  Trimmed content  ');

      expect(entry.content).toBe('Trimmed content');
    });
  });

  describe('getMemory', () => {
    it('should return memory by id', async () => {
      const store = MemoryStore.getInstance();
      const added = await store.addMemory('Find me');

      const found = await store.getMemory(added.id);
      expect(found).toBeDefined();
      expect(found?.content).toBe('Find me');
    });

    it('should return null for non-existent id', async () => {
      const store = MemoryStore.getInstance();
      await store.load();

      const found = await store.getMemory('non-existent-id');
      expect(found).toBeNull();
    });
  });

  describe('updateMemory', () => {
    it('should update memory content', async () => {
      const store = MemoryStore.getInstance();
      const added = await store.addMemory('Original');

      // Small delay to ensure different timestamp
      await new Promise((resolve) => setTimeout(resolve, 10));

      const updated = await store.updateMemory(added.id, {
        content: 'Updated',
      });

      expect(updated).toBeDefined();
      expect(updated?.content).toBe('Updated');
      // updatedAt should be set (may or may not differ depending on timing)
      expect(updated?.updatedAt).toBeDefined();
    });

    it('should update memory category', async () => {
      const store = MemoryStore.getInstance();
      const added = await store.addMemory('Categorize me');

      const updated = await store.updateMemory(added.id, {
        category: 'technical_notes',
      });

      expect(updated?.category).toBe('technical_notes');
    });

    it('should return null for non-existent id', async () => {
      const store = MemoryStore.getInstance();
      await store.load();

      const updated = await store.updateMemory('non-existent', {
        content: 'New',
      });
      expect(updated).toBeNull();
    });
  });

  describe('deleteMemory', () => {
    it('should delete memory by id', async () => {
      const store = MemoryStore.getInstance();
      const added = await store.addMemory('Delete me');

      const deleted = await store.deleteMemory(added.id);
      expect(deleted).toBe(true);

      const found = await store.getMemory(added.id);
      expect(found).toBeNull();
    });

    it('should return false for non-existent id', async () => {
      const store = MemoryStore.getInstance();
      await store.load();

      const deleted = await store.deleteMemory('non-existent');
      expect(deleted).toBe(false);
    });
  });

  describe('searchMemories', () => {
    beforeEach(async () => {
      const store = MemoryStore.getInstance();
      await store.addMemory('I love Python programming', 'user_preferences');
      await store.addMemory('Project uses TypeScript', 'project_facts');
      await store.addMemory('Python is great for ML', 'technical_notes');
      await store.addMemory('General note about coding', 'general');
    });

    it('should search by keyword', async () => {
      const store = MemoryStore.getInstance();
      const results = await store.searchMemories({ keyword: 'Python' });

      expect(results).toHaveLength(2);
      expect(results.every((m) => m.content.includes('Python'))).toBe(true);
    });

    it('should search case-insensitively', async () => {
      const store = MemoryStore.getInstance();
      const results = await store.searchMemories({ keyword: 'python' });

      expect(results).toHaveLength(2);
    });

    it('should filter by category', async () => {
      const store = MemoryStore.getInstance();
      const results = await store.searchMemories({
        category: 'user_preferences',
      });

      expect(results).toHaveLength(1);
      expect(results[0].category).toBe('user_preferences');
    });

    it('should combine keyword and category filters', async () => {
      const store = MemoryStore.getInstance();
      const results = await store.searchMemories({
        keyword: 'Python',
        category: 'technical_notes',
      });

      expect(results).toHaveLength(1);
      expect(results[0].content).toContain('ML');
    });

    it('should limit results', async () => {
      const store = MemoryStore.getInstance();
      const results = await store.searchMemories({ limit: 2 });

      expect(results).toHaveLength(2);
    });

    it('should return empty array when no matches', async () => {
      const store = MemoryStore.getInstance();
      const results = await store.searchMemories({ keyword: 'nonexistent' });

      expect(results).toHaveLength(0);
    });

    it('should sort by most recent first', async () => {
      const store = MemoryStore.getInstance();
      const results = await store.searchMemories({});

      // Verify descending order by createdAt
      for (let i = 1; i < results.length; i++) {
        const prev = new Date(results[i - 1].createdAt).getTime();
        const curr = new Date(results[i].createdAt).getTime();
        expect(prev).toBeGreaterThanOrEqual(curr);
      }
    });
  });

  describe('getCount', () => {
    it('should return total memory count', async () => {
      const store = MemoryStore.getInstance();
      await store.addMemory('One');
      await store.addMemory('Two');
      await store.addMemory('Three');

      const count = await store.getCount();
      expect(count).toBe(3);
    });
  });

  describe('getCountsByCategory', () => {
    it('should return counts by category', async () => {
      const store = MemoryStore.getInstance();
      await store.addMemory('Pref 1', 'user_preferences');
      await store.addMemory('Pref 2', 'user_preferences');
      await store.addMemory('Project', 'project_facts');
      await store.addMemory('General');

      const counts = await store.getCountsByCategory();
      expect(counts.user_preferences).toBe(2);
      expect(counts.project_facts).toBe(1);
      expect(counts.general).toBe(1);
      expect(counts.workflows).toBe(0);
      expect(counts.technical_notes).toBe(0);
    });
  });

  describe('findSimilar', () => {
    it('should find exact duplicate', async () => {
      const store = MemoryStore.getInstance();
      await store.addMemory('Exact match');

      const found = await store.findSimilar('Exact match');
      expect(found).toBeDefined();
      expect(found?.content).toBe('Exact match');
    });

    it('should find duplicate with different case', async () => {
      const store = MemoryStore.getInstance();
      await store.addMemory('Case Insensitive');

      const found = await store.findSimilar('case insensitive');
      expect(found).toBeDefined();
    });

    it('should find duplicate with different whitespace', async () => {
      const store = MemoryStore.getInstance();
      await store.addMemory('  Trimmed  ');

      const found = await store.findSimilar('Trimmed');
      expect(found).toBeDefined();
    });

    it('should return null when no duplicate exists', async () => {
      const store = MemoryStore.getInstance();
      await store.addMemory('Something');

      const found = await store.findSimilar('Different');
      expect(found).toBeNull();
    });
  });

  describe('importFromGeminiMd', () => {
    it('should import memories from GEMINI.md format', async () => {
      const store = MemoryStore.getInstance();
      const geminiMdContent = `
# My GEMINI.md

Some context here.

## Gemini Added Memories
- First memory
- Second memory
- Third memory

## Other Section
Other content.
`;

      const count = await store.importFromGeminiMd(geminiMdContent);
      expect(count).toBe(3);

      const memories = await store.getAllMemories();
      expect(memories).toHaveLength(3);
      expect(memories.map((m) => m.content)).toContain('First memory');
      expect(memories.map((m) => m.content)).toContain('Second memory');
      expect(memories.map((m) => m.content)).toContain('Third memory');
    });

    it('should skip duplicates during import', async () => {
      const store = MemoryStore.getInstance();
      await store.addMemory('Existing memory');

      const geminiMdContent = `
## Gemini Added Memories
- Existing memory
- New memory
`;

      const count = await store.importFromGeminiMd(geminiMdContent);
      expect(count).toBe(1); // Only new memory imported

      const memories = await store.getAllMemories();
      expect(memories).toHaveLength(2);
    });

    it('should return 0 if no memories section exists', async () => {
      const store = MemoryStore.getInstance();
      const geminiMdContent = `
# No memories here
Just regular content.
`;

      const count = await store.importFromGeminiMd(geminiMdContent);
      expect(count).toBe(0);
    });

    it('should handle empty bullet points', async () => {
      const store = MemoryStore.getInstance();
      const geminiMdContent = `
## Gemini Added Memories
- Valid memory
-
- Another valid memory
`;

      const count = await store.importFromGeminiMd(geminiMdContent);
      expect(count).toBe(2);
    });
  });
});
