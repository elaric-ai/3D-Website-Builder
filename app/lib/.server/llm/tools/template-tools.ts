import * as fs from 'node:fs/promises';
import * as path from 'node:path';

import { z } from 'zod';

const TEMPLATE_DIR = path.join(process.cwd(), 'template-repo');

export const templateTools = {
  list_template_files: {
    description: 'List all files in the master ecommerce template repository',
    parameters: z.object({
      path: z.string().optional().describe('Optional subdirectory to list'),
    }),
  },
  read_template_file: {
    description: 'Read the contents of a file from the master ecommerce template repository',
    parameters: z.object({
      filePath: z.string().describe('The path to the file relative to the template root'),
    }),
  },
};

/**
 * Handle list_template_files tool
 */
export async function handleListTemplateFiles(params: { path?: string }) {
  try {
    const targetDir = params.path ? path.join(TEMPLATE_DIR, params.path) : TEMPLATE_DIR;
    
    // Ensure we don't escape TEMPLATE_DIR
    if (!targetDir.startsWith(TEMPLATE_DIR)) {
      throw new Error('Access denied: Path must be within template directory');
    }

    const entries = await fs.readdir(targetDir, { withFileTypes: true });
    
    return {
      success: true,
      files: entries.filter(e => e.isFile()).map(e => e.name),
      directories: entries.filter(e => e.isDirectory()).map(e => e.name),
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Handle read_template_file tool
 */
export async function handleReadTemplateFile(params: { filePath: string }) {
  try {
    const filePath = path.join(TEMPLATE_DIR, params.filePath);

    // Ensure we don't escape TEMPLATE_DIR
    if (!filePath.startsWith(TEMPLATE_DIR)) {
      throw new Error('Access denied: Path must be within template directory');
    }

    const content = await fs.readFile(filePath, 'utf-8');

    return {
      success: true,
      content,
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
