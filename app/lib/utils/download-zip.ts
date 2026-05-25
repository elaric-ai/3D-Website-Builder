/**
 * Download Project as ZIP
 */

import JSZip from 'jszip';
import type { FileMap } from '~/lib/stores/files';

export async function downloadProjectAsZip(
  files: FileMap,
  projectName: string
): Promise<{ fileCount: number; size: number }> {
  const zip = new JSZip();
  let fileCount = 0;

  // Add all files to zip
  for (const [path, entry] of Object.entries(files)) {
    if (!entry) continue;

    if (entry.type === 'file' && entry.content) {
      // Remove leading slash if present
      const cleanPath = path.startsWith('/') ? path.slice(1) : path;
      zip.file(cleanPath, entry.content);
      fileCount++;
    }
  }

  // Generate zip
  const blob = await zip.generateAsync({ type: 'blob' });
  const size = blob.size;

  // Trigger download
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { fileCount, size };
}
