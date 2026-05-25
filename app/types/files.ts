/**
 * File Persistence Types
 * Used for saving and restoring project files
 */

export interface FileEntry {
  type: 'file' | 'directory';
  content?: string;
  encoding?: 'utf-8' | 'base64';
}

export interface FileMap {
  [path: string]: FileEntry;
}

export interface CanvasState {
  version: string;
  timestamp: string;
  files: FileMap;
}
