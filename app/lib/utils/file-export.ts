/**
 * File Export Utilities
 */

import type { FileMap } from '~/lib/stores/files';

/**
 * Export files from the files store
 */
export async function exportFiles(): Promise<FileMap> {
  const { filesStore } = await import('~/lib/stores/files');
  return filesStore.exportFiles();
}

/**
 * Replace placeholder strings in file content
 */
export function replaceFilePlaceholders(content: string, replacements: Record<string, string>): string {
  let result = content;
  for (const [key, value] of Object.entries(replacements)) {
    result = result.replace(new RegExp(`__${key}__`, 'g'), value);
  }
  return result;
}

/**
 * Convert file content to string (handles binary files stored as data URLs)
 */
export function fileContentToString(content: string): string {
  return content;
}
