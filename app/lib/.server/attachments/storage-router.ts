/**
 * Storage Router
 * Smart router that directs attachments to the appropriate storage service:
 * - Images (PNG, JPG, WEBP, GIF) → Cloudinary (25GB free, auto-optimize, CDN)
 * - Code files (JS, TS, JSON, MD, TXT) → Supabase Storage (1GB free)
 */

import {
  uploadImageToCloudinary,
  deleteImageFromCloudinary,
  isCloudinaryConfigured,
} from './cloudinary-storage';
import {
  uploadFileToSupabase,
  deleteFileFromSupabase,
  generateSignedUrl,
  isSupabaseStorageConfigured,
} from './supabase-storage';

// Image MIME types (go to Cloudinary)
const IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
];

// Text/code file MIME types (go to Supabase)
const TEXT_FILE_MIME_TYPES = [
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

export interface UploadResult {
  storageUrl: string;
  storageKey: string;
  signedUrl?: string;
  signedUrlExpiresAt?: Date;
  thumbnailUrl?: string;
  storageProvider: 'cloudinary' | 'supabase';
  metadata?: {
    width?: number;
    height?: number;
    format?: string;
    bytes?: number;
  };
}

/**
 * Determine which storage service to use based on file type
 */
export function getStorageProvider(mimeType: string): 'cloudinary' | 'supabase' {
  if (IMAGE_MIME_TYPES.includes(mimeType)) {
    return 'cloudinary';
  }
  
  if (TEXT_FILE_MIME_TYPES.includes(mimeType)) {
    return 'supabase';
  }

  // Default to Supabase for unknown types
  return 'supabase';
}

/**
 * Check if file type is an image
 */
export function isImageType(mimeType: string): boolean {
  return IMAGE_MIME_TYPES.includes(mimeType);
}

/**
 * Upload file to appropriate storage service
 */
export async function uploadFile(
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string,
  userId: string,
  chatId: string,
  env?: any
): Promise<UploadResult> {
  const provider = getStorageProvider(mimeType);

  // Validate configuration
  if (provider === 'cloudinary' && !isCloudinaryConfigured(env)) {
    throw new Error('Cloudinary is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET');
  }

  if (provider === 'supabase' && !isSupabaseStorageConfigured()) {
    throw new Error('Supabase Storage is not configured. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  }

  try {
    if (provider === 'cloudinary') {
      // Upload image to Cloudinary
      const result = await uploadImageToCloudinary(fileBuffer, fileName, userId, chatId, env);

      return {
        storageUrl: result.secureUrl,
        storageKey: result.publicId,
        thumbnailUrl: result.thumbnailUrl,
        storageProvider: 'cloudinary',
        metadata: {
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
        },
      };
    } else {
      // Upload file to Supabase
      const result = await uploadFileToSupabase(fileBuffer, fileName, mimeType, userId, chatId);

      return {
        storageUrl: result.fullPath,
        storageKey: result.path,
        signedUrl: result.signedUrl,
        signedUrlExpiresAt: result.expiresAt,
        storageProvider: 'supabase',
      };
    }
  } catch (error) {
    console.error(`[Storage Router] Upload failed (${provider}):`, error);
    throw new Error(`Failed to upload file to ${provider}: ${error}`);
  }
}

/**
 * Delete file from appropriate storage service
 */
export async function deleteFile(
  storageKey: string,
  storageProvider: 'cloudinary' | 'supabase'
): Promise<void> {
  try {
    if (storageProvider === 'cloudinary') {
      await deleteImageFromCloudinary(storageKey);
    } else {
      await deleteFileFromSupabase(storageKey);
    }
  } catch (error) {
    console.error(`[Storage Router] Delete failed (${storageProvider}):`, error);
    throw new Error(`Failed to delete file from ${storageProvider}: ${error}`);
  }
}

/**
 * Refresh signed URL for Supabase files
 * (Cloudinary URLs don't expire, so no refresh needed)
 */
export async function refreshSignedUrl(
  storageKey: string,
  storageProvider: 'cloudinary' | 'supabase'
): Promise<{
  signedUrl: string;
  expiresAt: Date;
} | null> {
  if (storageProvider === 'cloudinary') {
    // Cloudinary URLs don't expire
    return null;
  }

  try {
    const result = await generateSignedUrl(storageKey);
    return result;
  } catch (error) {
    console.error('[Storage Router] Refresh signed URL failed:', error);
    throw new Error(`Failed to refresh signed URL: ${error}`);
  }
}

/**
 * Get storage provider display name
 */
export function getStorageProviderName(provider: 'cloudinary' | 'supabase'): string {
  return provider === 'cloudinary' ? 'Cloudinary' : 'Supabase Storage';
}

/**
 * Check if storage is configured
 */
export function isStorageConfigured(): {
  cloudinary: boolean;
  supabase: boolean;
  anyConfigured: boolean;
} {
  const cloudinary = isCloudinaryConfigured();
  const supabase = isSupabaseStorageConfigured();

  return {
    cloudinary,
    supabase,
    anyConfigured: cloudinary || supabase,
  };
}

/**
 * Get storage statistics
 */
export async function getStorageStats(): Promise<{
  cloudinary: {
    configured: boolean;
    provider: string;
    freeStorage: string;
  };
  supabase: {
    configured: boolean;
    provider: string;
    freeStorage: string;
  };
}> {
  return {
    cloudinary: {
      configured: isCloudinaryConfigured(),
      provider: 'Cloudinary',
      freeStorage: '25GB',
    },
    supabase: {
      configured: isSupabaseStorageConfigured(),
      provider: 'Supabase Storage',
      freeStorage: '1GB',
    },
  };
}

/**
 * Validate storage configuration on startup
 */
export function validateStorageConfiguration(): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  const cloudinaryConfigured = isCloudinaryConfigured();
  const supabaseConfigured = isSupabaseStorageConfigured();

  if (!cloudinaryConfigured && !supabaseConfigured) {
    errors.push('No storage service is configured. Please configure either Cloudinary or Supabase Storage.');
  }

  if (!cloudinaryConfigured) {
    warnings.push('Cloudinary is not configured. Image uploads will not work. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.');
  }

  if (!supabaseConfigured) {
    warnings.push('Supabase Storage is not configured. Code file uploads will not work. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
