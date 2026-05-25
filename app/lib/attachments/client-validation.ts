/**
 * Client-Side Validation for Attachments
 * Validates files before upload to provide immediate feedback
 */

import type { ValidationResult } from '~/types/attachments';

// Allowed MIME types
const ALLOWED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
];

const ALLOWED_FILE_TYPES = [
  'text/plain',
  'application/json',
  'text/javascript',
  'application/javascript',
  'text/typescript',
  'text/markdown',
  'text/css',
  'text/html',
  'application/x-python',
  'text/x-python',
  'text/x-java',
  'text/x-go',
  'text/x-rust',
];

// File extension to MIME type mapping
const EXTENSION_TO_MIME: Record<string, string[]> = {
  'png': ['image/png'],
  'jpg': ['image/jpeg'],
  'jpeg': ['image/jpeg'],
  'webp': ['image/webp'],
  'gif': ['image/gif'],
  'txt': ['text/plain'],
  'json': ['application/json'],
  'js': ['text/javascript', 'application/javascript'],
  'jsx': ['text/javascript', 'application/javascript'],
  'ts': ['text/typescript', 'application/typescript'],
  'tsx': ['text/typescript', 'application/typescript'],
  'md': ['text/markdown'],
  'css': ['text/css'],
  'html': ['text/html'],
  'py': ['application/x-python', 'text/x-python'],
  'java': ['text/x-java'],
  'go': ['text/x-go'],
  'rs': ['text/x-rust'],
};

// Dangerous executable extensions
const EXECUTABLE_EXTENSIONS = [
  'exe', 'bat', 'cmd', 'sh', 'bash', 'ps1',
  'dll', 'so', 'dylib', 'app', 'deb', 'rpm',
  'msi', 'dmg', 'pkg', 'run', 'bin', 'com',
  'scr', 'vbs', 'jar', 'apk',
];

// Size limits
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_FILE_SIZE = 500 * 1024; // 500KB
const MAX_ATTACHMENTS = 5;

/**
 * Validate a file before upload
 */
export function validateFileClient(file: File): ValidationResult {
  // Check if file is executable
  if (isExecutableFile(file.name)) {
    return {
      valid: false,
      error: 'Executable files are not allowed for security reasons',
    };
  }

  // Get file extension
  const extension = getFileExtension(file.name);
  
  // Check if extension is supported
  if (!extension || !EXTENSION_TO_MIME[extension]) {
    return {
      valid: false,
      error: `File type .${extension || 'unknown'} is not supported`,
    };
  }

  // Determine if it's an image or text file
  const isImage = ALLOWED_IMAGE_TYPES.includes(file.type);
  const isTextFile = ALLOWED_FILE_TYPES.includes(file.type);

  // Check if MIME type is allowed
  if (!isImage && !isTextFile) {
    return {
      valid: false,
      error: `File type ${file.type} is not supported`,
    };
  }

  // Verify extension matches MIME type
  const expectedMimeTypes = EXTENSION_TO_MIME[extension];
  if (!expectedMimeTypes.includes(file.type)) {
    return {
      valid: false,
      error: 'File extension does not match file type',
      warnings: [`Expected ${expectedMimeTypes.join(' or ')}, got ${file.type}`],
    };
  }

  // Check file size
  const maxSize = isImage ? MAX_IMAGE_SIZE : MAX_FILE_SIZE;
  if (file.size > maxSize) {
    const maxSizeMB = maxSize / 1024 / 1024;
    return {
      valid: false,
      error: `File size exceeds ${maxSizeMB}MB limit`,
    };
  }

  // Check if file is empty
  if (file.size === 0) {
    return {
      valid: false,
      error: 'File is empty',
    };
  }

  // Add warnings for large files
  const warnings: string[] = [];
  if (isImage && file.size > 5 * 1024 * 1024) {
    warnings.push('Large image will be compressed before upload');
  }
  if (isTextFile && file.size > 100 * 1024) {
    warnings.push('Large file may be truncated to fit token budget');
  }

  return {
    valid: true,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

/**
 * Check if a file is executable
 */
export function isExecutableFile(fileName: string): boolean {
  const extension = getFileExtension(fileName);
  return extension ? EXECUTABLE_EXTENSIONS.includes(extension) : false;
}

/**
 * Check if an image should be compressed
 */
export function shouldCompress(file: File): boolean {
  // Compress if it's an image and larger than 1MB
  return file.type.startsWith('image/') && file.size > 1024 * 1024;
}

/**
 * Validate attachment count
 */
export function validateAttachmentCount(currentCount: number, newCount: number): ValidationResult {
  const totalCount = currentCount + newCount;
  
  if (totalCount > MAX_ATTACHMENTS) {
    return {
      valid: false,
      error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per message`,
    };
  }

  if (totalCount === MAX_ATTACHMENTS) {
    return {
      valid: true,
      warnings: ['Maximum attachment limit reached'],
    };
  }

  return { valid: true };
}

/**
 * Validate total attachment size
 */
export function validateTotalSize(files: File[]): ValidationResult {
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  const maxTotalSize = 50 * 1024 * 1024; // 50MB total

  if (totalSize > maxTotalSize) {
    return {
      valid: false,
      error: 'Total attachment size exceeds 50MB limit',
    };
  }

  return { valid: true };
}

/**
 * Get file extension from filename
 */
function getFileExtension(fileName: string): string | null {
  const parts = fileName.split('.');
  if (parts.length < 2) return null;
  return parts[parts.length - 1].toLowerCase();
}

/**
 * Check if file type is an image
 */
export function isImageFile(file: File): boolean {
  return ALLOWED_IMAGE_TYPES.includes(file.type);
}

/**
 * Check if file type is a text file
 */
export function isTextFile(file: File): boolean {
  return ALLOWED_FILE_TYPES.includes(file.type);
}

/**
 * Get human-readable file size
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

/**
 * Get supported file types for display
 */
export function getSupportedFileTypes(): {
  images: string[];
  files: string[];
} {
  return {
    images: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
    files: ['.js', '.ts', '.jsx', '.tsx', '.json', '.md', '.txt', '.css', '.html', '.py', '.java', '.go', '.rs'],
  };
}
