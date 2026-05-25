/**
 * Image Compression Module
 * Compresses images client-side before upload to reduce bandwidth and storage
 */

import imageCompression from 'browser-image-compression';

// Compression settings
const MAX_WIDTH = 1600;
const MAX_HEIGHT = 1600;
const QUALITY = 0.8; // 80% quality
const MIN_SIZE_FOR_COMPRESSION = 1024 * 1024; // 1MB

export interface CompressionOptions {
  maxWidthOrHeight?: number;
  quality?: number;
  fileType?: string;
}

export interface CompressionResult {
  compressedFile: File;
  originalSize: number;
  compressedSize: number;
  compressionRatio: number;
}

/**
 * Compress an image file
 */
export async function compressImage(
  file: File,
  options?: CompressionOptions
): Promise<CompressionResult> {
  const originalSize = file.size;

  try {
    const compressedFile = await imageCompression(file, {
      maxWidthOrHeight: options?.maxWidthOrHeight || MAX_WIDTH,
      useWebWorker: true,
      maxSizeMB: 10, // Max 10MB after compression
      initialQuality: options?.quality || QUALITY,
      fileType: options?.fileType,
    });

    const compressedSize = compressedFile.size;
    const compressionRatio = originalSize / compressedSize;

    return {
      compressedFile,
      originalSize,
      compressedSize,
      compressionRatio,
    };
  } catch (error) {
    console.error('[Image Compression] Failed:', error);
    // If compression fails, return original file
    return {
      compressedFile: file,
      originalSize,
      compressedSize: originalSize,
      compressionRatio: 1,
    };
  }
}

/**
 * Check if an image should be compressed
 */
export function shouldCompressImage(file: File): boolean {
  // Only compress images
  if (!file.type.startsWith('image/')) {
    return false;
  }

  // Don't compress GIFs (might lose animation)
  if (file.type === 'image/gif') {
    return false;
  }

  // Only compress if larger than 1MB
  return file.size > MIN_SIZE_FOR_COMPRESSION;
}

/**
 * Get image dimensions
 */
export async function getImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        width: img.width,
        height: img.height,
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };

    img.src = url;
  });
}

/**
 * Check if image needs resizing based on dimensions
 */
export async function needsResizing(file: File): Promise<boolean> {
  try {
    const { width, height } = await getImageDimensions(file);
    return width > MAX_WIDTH || height > MAX_HEIGHT;
  } catch {
    return false;
  }
}

/**
 * Compress multiple images in parallel
 */
export async function compressImages(
  files: File[],
  onProgress?: (index: number, total: number) => void
): Promise<CompressionResult[]> {
  const results: CompressionResult[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    
    if (shouldCompressImage(file)) {
      const result = await compressImage(file);
      results.push(result);
    } else {
      // No compression needed
      results.push({
        compressedFile: file,
        originalSize: file.size,
        compressedSize: file.size,
        compressionRatio: 1,
      });
    }

    if (onProgress) {
      onProgress(i + 1, files.length);
    }
  }

  return results;
}

/**
 * Format compression stats for display
 */
export function formatCompressionStats(result: CompressionResult): string {
  const savedBytes = result.originalSize - result.compressedSize;
  const savedPercent = ((savedBytes / result.originalSize) * 100).toFixed(1);
  
  if (savedBytes > 0) {
    return `Compressed ${savedPercent}% (saved ${formatBytes(savedBytes)})`;
  }
  
  return 'No compression applied';
}

/**
 * Format bytes to human-readable string
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  
  const k = 1024;
  const sizes = ['B', 'KB', 'MB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}
