/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Storage } from '../config/storage.js';
import { debugLogger } from '../utils/debugLogger.js';

/**
 * Categories for organizing memories.
 */
export type MemoryCategory =
  | 'user_preferences'
  | 'project_facts'
  | 'workflows'
  | 'technical_notes'
  | 'general';

/**
 * A single memory entry with metadata.
 */
export interface MemoryEntry {
  /** Unique identifier for the memory */
  id: string;
  /** The actual content/fact being remembered */
  content: string;
  /** Category for organization */
  category: MemoryCategory;
  /** ISO timestamp when the memory was created */
  createdAt: string;
  /** ISO timestamp when the memory was last updated */
  updatedAt: string;
  /** Optional source context (e.g., project path, conversation) */
  source?: string;
  /** Optional tags for additional filtering */
  tags?: string[];
}

/**
 * Structure of the memories.json file.
 */
export interface MemoryStoreData {
  version: number;
  memories: MemoryEntry[];
}

/**
 * Options for filtering memories.
 */
export interface MemorySearchOptions {
  /** Filter by keyword in content */
  keyword?: string;
  /** Filter by category */
  category?: MemoryCategory;
  /** Filter by date range (ISO strings) */
  dateFrom?: string;
  dateTo?: string;
  /** Filter by tags */
  tags?: string[];
  /** Maximum number of results */
  limit?: number;
}

const CURRENT_VERSION = 1;
const DEFAULT_LIMIT = 50;

/**
 * Service for managing structured memory storage.
 * Stores memories in ~/.gemini/memories.json with full metadata.
 */
export class MemoryStore {
  private static instance: MemoryStore | null = null;
  private data: MemoryStoreData | null = null;
  // Tracks if there are unsaved changes (for potential future use with batching)
  private _dirtyFlag: boolean = false;

  private constructor() {}

  /**
   * Check if there are unsaved changes.
   */
  get isDirty(): boolean {
    return this._dirtyFlag;
  }

  /**
   * Get the singleton instance of MemoryStore.
   */
  static getInstance(): MemoryStore {
    if (!MemoryStore.instance) {
      MemoryStore.instance = new MemoryStore();
    }
    return MemoryStore.instance;
  }

  /**
   * Reset the singleton instance (for testing).
   */
  static resetInstance(): void {
    MemoryStore.instance = null;
  }

  /**
   * Get the path to the structured memories file.
   */
  static getMemoriesFilePath(): string {
    return path.join(Storage.getGlobalGeminiDir(), 'memories.json');
  }

  /**
   * Load memories from disk. Creates empty store if file doesn't exist.
   */
  async load(): Promise<void> {
    const filePath = MemoryStore.getMemoriesFilePath();

    try {
      const content = await fs.readFile(filePath, 'utf-8');
      this.data = JSON.parse(content) as MemoryStoreData;

      // Handle version migrations if needed
      if (this.data.version < CURRENT_VERSION) {
        await this.migrate(this.data.version);
      }

      debugLogger.debug(
        `[MemoryStore] Loaded ${this.data.memories.length} memories from ${filePath}`,
      );
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code === 'ENOENT') {
        // File doesn't exist, create empty store
        this.data = {
          version: CURRENT_VERSION,
          memories: [],
        };
        debugLogger.debug('[MemoryStore] Created new empty memory store');
      } else {
        throw error;
      }
    }
  }

  /**
   * Save memories to disk.
   */
  async save(): Promise<void> {
    if (!this.data) {
      throw new Error('MemoryStore not loaded');
    }

    const filePath = MemoryStore.getMemoriesFilePath();
    const dir = path.dirname(filePath);

    await fs.mkdir(dir, { recursive: true });

    // Atomic write: write to temp file, then rename
    const tempPath = `${filePath}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(this.data, null, 2), 'utf-8');
    await fs.rename(tempPath, filePath);

    this._dirtyFlag = false;
    debugLogger.debug(
      `[MemoryStore] Saved ${this.data.memories.length} memories to ${filePath}`,
    );
  }

  /**
   * Ensure the store is loaded.
   */
  private async ensureLoaded(): Promise<void> {
    if (!this.data) {
      await this.load();
    }
  }

  /**
   * Add a new memory entry.
   */
  async addMemory(
    content: string,
    category: MemoryCategory = 'general',
    options?: {
      source?: string;
      tags?: string[];
    },
  ): Promise<MemoryEntry> {
    await this.ensureLoaded();

    const now = new Date().toISOString();
    const entry: MemoryEntry = {
      id: randomUUID(),
      content: content.trim(),
      category,
      createdAt: now,
      updatedAt: now,
      source: options?.source,
      tags: options?.tags,
    };

    this.data!.memories.push(entry);
    this._dirtyFlag = true;
    await this.save();

    debugLogger.debug(`[MemoryStore] Added memory: ${entry.id}`);
    return entry;
  }

  /**
   * Get a memory by ID.
   */
  async getMemory(id: string): Promise<MemoryEntry | null> {
    await this.ensureLoaded();
    return this.data!.memories.find((m) => m.id === id) ?? null;
  }

  /**
   * Update an existing memory.
   */
  async updateMemory(
    id: string,
    updates: Partial<Pick<MemoryEntry, 'content' | 'category' | 'tags'>>,
  ): Promise<MemoryEntry | null> {
    await this.ensureLoaded();

    const index = this.data!.memories.findIndex((m) => m.id === id);
    if (index === -1) {
      return null;
    }

    const entry = this.data!.memories[index];
    const updated: MemoryEntry = {
      ...entry,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    this.data!.memories[index] = updated;
    this._dirtyFlag = true;
    await this.save();

    debugLogger.debug(`[MemoryStore] Updated memory: ${id}`);
    return updated;
  }

  /**
   * Delete a memory by ID.
   */
  async deleteMemory(id: string): Promise<boolean> {
    await this.ensureLoaded();

    const index = this.data!.memories.findIndex((m) => m.id === id);
    if (index === -1) {
      return false;
    }

    this.data!.memories.splice(index, 1);
    this._dirtyFlag = true;
    await this.save();

    debugLogger.debug(`[MemoryStore] Deleted memory: ${id}`);
    return true;
  }

  /**
   * Search memories with filters.
   */
  async searchMemories(
    options: MemorySearchOptions = {},
  ): Promise<MemoryEntry[]> {
    await this.ensureLoaded();

    let results = [...this.data!.memories];

    // Filter by keyword
    if (options.keyword) {
      const keyword = options.keyword.toLowerCase();
      results = results.filter((m) =>
        m.content.toLowerCase().includes(keyword),
      );
    }

    // Filter by category
    if (options.category) {
      results = results.filter((m) => m.category === options.category);
    }

    // Filter by date range
    if (options.dateFrom) {
      const from = new Date(options.dateFrom);
      results = results.filter((m) => new Date(m.createdAt) >= from);
    }
    if (options.dateTo) {
      const to = new Date(options.dateTo);
      results = results.filter((m) => new Date(m.createdAt) <= to);
    }

    // Filter by tags
    if (options.tags && options.tags.length > 0) {
      results = results.filter(
        (m) => m.tags && options.tags!.some((tag) => m.tags!.includes(tag)),
      );
    }

    // Sort by most recent first
    results.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    // Apply limit
    const limit = options.limit ?? DEFAULT_LIMIT;
    return results.slice(0, limit);
  }

  /**
   * Get all memories.
   */
  async getAllMemories(): Promise<MemoryEntry[]> {
    await this.ensureLoaded();
    return [...this.data!.memories];
  }

  /**
   * Get memory count.
   */
  async getCount(): Promise<number> {
    await this.ensureLoaded();
    return this.data!.memories.length;
  }

  /**
   * Get counts by category.
   */
  async getCountsByCategory(): Promise<Record<MemoryCategory, number>> {
    await this.ensureLoaded();

    const counts: Record<MemoryCategory, number> = {
      user_preferences: 0,
      project_facts: 0,
      workflows: 0,
      technical_notes: 0,
      general: 0,
    };

    for (const memory of this.data!.memories) {
      counts[memory.category]++;
    }

    return counts;
  }

  /**
   * Check if a similar memory already exists (deduplication).
   */
  async findSimilar(content: string): Promise<MemoryEntry | null> {
    await this.ensureLoaded();

    const normalized = content.toLowerCase().trim();
    return (
      this.data!.memories.find(
        (m) => m.content.toLowerCase().trim() === normalized,
      ) ?? null
    );
  }

  /**
   * Migrate data from older versions.
   */
  private async migrate(fromVersion: number): Promise<void> {
    debugLogger.debug(
      `[MemoryStore] Migrating from version ${fromVersion} to ${CURRENT_VERSION}`,
    );

    // Add migration logic here as versions evolve
    // For now, just update the version number
    this.data!.version = CURRENT_VERSION;
    this._dirtyFlag = true;
  }

  /**
   * Import memories from GEMINI.md format.
   * Parses the "## Gemini Added Memories" section.
   */
  async importFromGeminiMd(content: string, source?: string): Promise<number> {
    await this.ensureLoaded();

    const MEMORY_SECTION_HEADER = '## Gemini Added Memories';
    const headerIndex = content.indexOf(MEMORY_SECTION_HEADER);

    if (headerIndex === -1) {
      return 0;
    }

    // Extract section content
    const startOfSection = headerIndex + MEMORY_SECTION_HEADER.length;
    let endOfSection = content.indexOf('\n## ', startOfSection);
    if (endOfSection === -1) {
      endOfSection = content.length;
    }

    const sectionContent = content.substring(startOfSection, endOfSection);

    // Parse bullet points (- item)
    const lines = sectionContent.split('\n');
    let importedCount = 0;

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('- ')) {
        const fact = trimmed.substring(2).trim();
        if (fact.length > 0) {
          // Check for duplicates
          const existing = await this.findSimilar(fact);
          if (!existing) {
            await this.addMemory(fact, 'general', { source });
            importedCount++;
          }
        }
      }
    }

    debugLogger.debug(
      `[MemoryStore] Imported ${importedCount} memories from GEMINI.md`,
    );
    return importedCount;
  }
}
