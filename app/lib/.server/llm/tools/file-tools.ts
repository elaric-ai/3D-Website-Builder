import * as path from 'node:path';
const TEMPLATE_DIR = path.join(process.cwd(), 'template-repo');

import { z } from 'zod';
import { loadProjectFiles } from '~/lib/.server/chat-persistence.server';

export const fileTools = {
  list_files: {
    description: 'List all files currently in the project workspace (synced to DB)',
    parameters: z.object({
      projectId: z.string().describe('The project ID'),
      path: z.string().optional().describe('Optional subdirectory path'),
    }),
  },
  read_file: {
    description: 'Read the contents of a specific file from the project workspace',
    parameters: z.object({
      projectId: z.string().describe('The project ID'),
      filePath: z.string().describe('The relative path to the file'),
    }),
  },
};

/**
 * Handle list_files tool
 */
export async function handleListFiles(params: { projectId: string; path?: string }, env: any) {
  try {
    const files = await loadProjectFiles(params.projectId, env);
    if (!files) return { success: false, error: 'Project files not found or not synced yet' };

    const prefix = params.path ? (params.path.endsWith('/') ? params.path : params.path + '/') : '';
    const filteredFiles = Object.keys(files).filter(k => k.startsWith(prefix));

    return {
      success: true,
      files: filteredFiles.filter(k => files[k].type === 'file'),
      directories: [...new Set(filteredFiles.map(k => {
        const sub = k.slice(prefix.length).split('/')[0];
        return files[k].type === 'directory' || k.includes('/') ? sub : null;
      }).filter(Boolean))],
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Handle read_file tool
 */
export async function handleReadFile(params: { projectId: string; filePath: string }, env: any) {
  try {
    const files = await loadProjectFiles(params.projectId, env);
    if (!files) return { success: false, error: 'Project files not found or not synced yet' };

    const file = files[params.filePath];
    if (!file || file.type !== 'file') return { success: false, error: 'File not found' };

    return {
      success: true,
      content: file.content,
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
