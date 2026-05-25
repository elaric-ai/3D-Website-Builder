/**
 * File Operations
 */

import { filesStore } from '~/lib/stores/files';
import type { FileMap } from '~/lib/stores/files';

/**
 * Export files from the files store
 */
export async function exportFiles(): Promise<FileMap> {
  return filesStore.exportFiles();
}

/**
 * Import files into the files store
 */
export async function importFiles(files: FileMap): Promise<void> {
  await filesStore.importFiles(files);
}
