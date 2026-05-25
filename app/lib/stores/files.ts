/**
 * Files Store
 * Manages files in memory for preview
 * Replaces WebContainer filesystem
 */

import { map, type MapStore } from 'nanostores';
import { createScopedLogger } from '~/utils/logger';
import { computeFileModifications } from '~/utils/diff';

const logger = createScopedLogger('FilesStore');

export interface File {
  type: 'file';
  content: string;
  isBinary: boolean;
}

export interface Folder {
  type: 'folder';
}

type Dirent = File | Folder;

export type FileMap = Record<string, Dirent | undefined>;

export class FilesStore {
  /**
   * Tracks the number of files without folders.
   */
  #size = 0;

  /**
   * @note Keeps track all modified files with their original content since the last user message.
   * Needs to be reset when the user sends another message and all changes have to be submitted
   * for the model to be aware of the changes.
   */
  #modifiedFiles: Map<string, string> = import.meta.hot?.data.modifiedFiles ?? new Map();

  /**
   * Map of files stored in memory
   */
  files: MapStore<FileMap> = import.meta.hot?.data.files ?? map({});

  get filesCount() {
    return this.#size;
  }

  constructor() {
    if (import.meta.hot) {
      import.meta.hot.data.files = this.files;
      import.meta.hot.data.modifiedFiles = this.#modifiedFiles;
    }
  }

  getFile(filePath: string) {
    const dirent = this.files.get()[filePath];

    if (dirent?.type !== 'file') {
      return undefined;
    }

    return dirent;
  }

  getFileModifications() {
    return computeFileModifications(this.files.get(), this.#modifiedFiles);
  }

  resetFileModifications() {
    this.#modifiedFiles.clear();
  }

  /**
   * Save a file to the in-memory store
   */
  async saveFile(filePath: string, content: string) {
    console.log('🔥 FilesStore.saveFile called:', filePath, 'content length:', content.length);
    
    try {
      const oldContent = this.getFile(filePath)?.content;

      if (!oldContent) {
        // New file
        this.#size++;
        console.log('🔥 New file created, total files:', this.#size);
      }

      if (oldContent && !this.#modifiedFiles.has(filePath)) {
        this.#modifiedFiles.set(filePath, oldContent);
      }

      // Update file in store
      this.files.setKey(filePath, { type: 'file', content, isBinary: false });

      console.log('🔥 File saved to store:', filePath);
      logger.info('File updated:', filePath);
    } catch (error) {
      console.error('🔥 Failed to save file:', error);
      logger.error('Failed to update file content\n\n', error);
      throw error;
    }
  }

  /**
   * Create a directory (just track it in the store)
   */
  async createDirectory(dirPath: string) {
    this.files.setKey(dirPath, { type: 'folder' });
    logger.debug('Directory created:', dirPath);
  }

  /**
   * Delete a file
   */
  async deleteFile(filePath: string) {
    const file = this.getFile(filePath);
    
    if (file) {
      this.#size--;
      this.files.setKey(filePath, undefined);
      this.#modifiedFiles.delete(filePath);
      logger.info('File deleted:', filePath);
    }
  }

  /**
   * Delete a directory and all its contents
   */
  async deleteDirectory(dirPath: string) {
    this.files.setKey(dirPath, undefined);

    // Delete all files in the directory
    for (const [path] of Object.entries(this.files.get())) {
      if (path.startsWith(dirPath + '/')) {
        const file = this.files.get()[path];
        if (file?.type === 'file') {
          this.#size--;
        }
        this.files.setKey(path, undefined);
        this.#modifiedFiles.delete(path);
      }
    }

    logger.info('Directory deleted:', dirPath);
  }

  /**
   * Import multiple files at once
   */
  async importFiles(files: FileMap) {
    logger.info('Importing files:', Object.keys(files).length);

    for (const [path, entry] of Object.entries(files)) {
      if (!entry) continue;

      if (entry.type === 'folder') {
        this.files.setKey(path, { type: 'folder' });
      } else if (entry.type === 'file') {
        if (!this.getFile(path)) {
          this.#size++;
        }
        this.files.setKey(path, entry);
      }
    }

    logger.info('Import complete');
  }

  /**
   * Export all files
   */
  exportFiles(): FileMap {
    return { ...this.files.get() };
  }

  /**
   * Clear all files
   */
  clear() {
    this.files.set({});
    this.#modifiedFiles.clear();
    this.#size = 0;
    logger.info('All files cleared');
  }
}

// Create singleton instance
export const filesStore = new FilesStore();
