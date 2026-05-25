/**
 * Server-Side Validation for Attachments
 * Validates files on the server for security and integrity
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

// File signatures (magic bytes) for verification
const FILE_SIGNATURES: Record<string, number[][]> = {
  'image/png': [[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]],
  'image/jpeg': [[0xFF, 0xD8, 0xFF]],
  'image/gif': [[0x47, 0x49, 0x46, 0x38]],
  'image/webp': [[0x52, 0x49, 0x46, 0x46]], // RIFF
};

// Size limits
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_FILE_SIZE = 500 * 1024; // 500KB

/**
 * Validate file on server side
 */
export async function validateFileServer(
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<ValidationResult> {
  // 1. Check if MIME type is allowed
  const isImage = ALLOWED_IMAGE_TYPES.includes(mimeType);
  const isTextFile = ALLOWED_FILE_TYPES.includes(mimeType);

  if (!isImage && !isTextFile) {
    return {
      valid: false,
      error: `File type ${mimeType} is not supported`,
    };
  }

  // 2. Check file size
  const maxSize = isImage ? MAX_IMAGE_SIZE : MAX_FILE_SIZE;
  if (fileBuffer.length > maxSize) {
    const maxSizeMB = maxSize / 1024 / 1024;
    return {
      valid: false,
      error: `File size exceeds ${maxSizeMB}MB limit`,
    };
  }

  // 3. Verify file signature (magic bytes) for images
  if (isImage) {
    const signatureValid = verifyFileSignature(fileBuffer, mimeType);
    if (!signatureValid) {
      return {
        valid: false,
        error: 'File signature does not match declared type. File may be corrupted or malicious.',
      };
    }
  }

  // 4. Scan text files for malicious content
  if (isTextFile) {
    const content = fileBuffer.toString('utf-8');
    const scanResult = scanTextContent(content);
    if (!scanResult.valid) {
      return scanResult;
    }
  }

  // 5. Check for executable content in images (steganography)
  if (isImage) {
    if (containsExecutableCode(fileBuffer)) {
      return {
        valid: false,
        error: 'Image contains suspicious executable content',
      };
    }
  }

  return { valid: true };
}

/**
 * Verify file signature (magic bytes)
 */
function verifyFileSignature(fileBuffer: Buffer, mimeType: string): boolean {
  const signatures = FILE_SIGNATURES[mimeType];
  
  if (!signatures) {
    // No signature check for this type
    return true;
  }

  // Check if any signature matches
  return signatures.some((signature) => {
    return signature.every((byte, index) => {
      return fileBuffer[index] === byte;
    });
  });
}

/**
 * Scan text content for malicious patterns
 */
function scanTextContent(content: string): ValidationResult {
  const dangerousPatterns = [
    { pattern: /<script[^>]*>[\s\S]*?<\/script>/gi, name: 'Script tags' },
    { pattern: /eval\s*\(/gi, name: 'eval() calls' },
    { pattern: /Function\s*\(/gi, name: 'Function() constructor' },
    { pattern: /setTimeout\s*\(/gi, name: 'setTimeout() calls' },
    { pattern: /setInterval\s*\(/gi, name: 'setInterval() calls' },
    { pattern: /document\.write/gi, name: 'document.write' },
    { pattern: /innerHTML\s*=/gi, name: 'innerHTML assignment' },
    { pattern: /on\w+\s*=/gi, name: 'Event handlers' },
    { pattern: /javascript:/gi, name: 'javascript: protocol' },
    { pattern: /<iframe/gi, name: 'iframe tags' },
    { pattern: /<embed/gi, name: 'embed tags' },
    { pattern: /<object/gi, name: 'object tags' },
  ];

  const warnings: string[] = [];

  for (const { pattern, name } of dangerousPatterns) {
    if (pattern.test(content)) {
      warnings.push(`Detected ${name}`);
    }
  }

  if (warnings.length > 0) {
    return {
      valid: false,
      error: 'File contains potentially malicious content',
      warnings,
    };
  }

  return { valid: true };
}

/**
 * Check for executable code in images (steganography detection)
 * Note: This is a basic check and may have false positives
 */
function containsExecutableCode(fileBuffer: Buffer): boolean {
  // Only check the first 1KB of the file for executable signatures
  // This reduces false positives from legitimate image data
  const headerSize = Math.min(1024, fileBuffer.length);
  const header = fileBuffer.slice(0, headerSize);
  
  // Check for common executable signatures in the header
  const executableSignatures = [
    Buffer.from('MZ'), // Windows PE (must be at start)
    Buffer.from('\x7FELF'), // Linux ELF (must be at start)
  ];

  // Check if file starts with executable signature
  for (const signature of executableSignatures) {
    if (header.slice(0, signature.length).equals(signature)) {
      return true;
    }
  }
  
  // Check for shell script shebangs at the start
  const headerStr = header.toString('utf-8', 0, Math.min(20, header.length));
  if (headerStr.startsWith('#!/bin/') || headerStr.startsWith('#!/usr/bin/')) {
    return true;
  }

  return false;
}

/**
 * Sanitize filename
 */
export function sanitizeFileName(fileName: string): string {
  // Remove path traversal attempts
  let sanitized = fileName.replace(/\.\./g, '');
  
  // Remove special characters except dots, dashes, underscores
  sanitized = sanitized.replace(/[^a-zA-Z0-9._-]/g, '_');
  
  // Limit length
  if (sanitized.length > 255) {
    const parts = sanitized.split('.');
    const ext = parts.pop();
    const name = parts.join('.');
    sanitized = name.substring(0, 250 - (ext?.length || 0)) + '.' + ext;
  }

  return sanitized;
}

/**
 * Sanitize text content
 */
export function sanitizeTextContent(content: string): string {
  // Remove null bytes
  let sanitized = content.replace(/\0/g, '');
  
  // Normalize line endings
  sanitized = sanitized.replace(/\r\n/g, '\n');
  
  // Remove control characters (except newline, tab, carriage return)
  sanitized = sanitized.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');
  
  return sanitized;
}

/**
 * Estimate token count for text content
 */
export function estimateTokenCount(content: string): number {
  // Simple estimation: ~4 characters per token
  // This is a rough estimate; use tiktoken for accurate counting
  return Math.ceil(content.length / 4);
}

/**
 * Calculate file hash for deduplication
 */
export async function calculateFileHash(fileBuffer: Buffer): Promise<string> {
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(fileBuffer).digest('hex');
}

/**
 * Validate file extension matches MIME type
 */
export function validateExtensionMatchesMimeType(
  fileName: string,
  mimeType: string
): ValidationResult {
  const extension = fileName.split('.').pop()?.toLowerCase();
  
  if (!extension) {
    return {
      valid: false,
      error: 'File has no extension',
    };
  }

  const expectedMimeTypes: Record<string, string[]> = {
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

  const expected = expectedMimeTypes[extension];
  
  if (!expected) {
    return {
      valid: false,
      error: `File extension .${extension} is not supported`,
    };
  }

  if (!expected.includes(mimeType)) {
    return {
      valid: false,
      error: `File extension .${extension} does not match MIME type ${mimeType}`,
      warnings: [`Expected ${expected.join(' or ')}`],
    };
  }

  return { valid: true };
}
