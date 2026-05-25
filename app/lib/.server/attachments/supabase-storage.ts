/**
 * Supabase Storage Service
 * Handles code file uploads to Supabase Storage (1GB free tier)
 * Used for text files, code files, JSON, markdown, etc.
 */

import { createClient } from '@supabase/supabase-js';

// Get Supabase client
function getSupabaseClient() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Supabase configuration missing. Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  }

  return createClient(supabaseUrl, supabaseKey);
}

const BUCKET_NAME = 'attachments';

/**
 * Initialize storage bucket (call once during setup)
 */
export async function initializeStorageBucket(): Promise<void> {
  const supabase = getSupabaseClient();

  try {
    // Check if bucket exists
    const { data: buckets } = await supabase.storage.listBuckets();
    const bucketExists = buckets?.some((b) => b.name === BUCKET_NAME);

    if (!bucketExists) {
      // Create bucket
      const { error } = await supabase.storage.createBucket(BUCKET_NAME, {
        public: false, // Private bucket
        fileSizeLimit: 524288000, // 500MB max file size
      });

      if (error) {
        console.error('[Supabase Storage] Failed to create bucket:', error);
        throw error;
      }

      console.log(`[Supabase Storage] Created bucket: ${BUCKET_NAME}`);
    }
  } catch (error) {
    console.error('[Supabase Storage] Initialization failed:', error);
    throw new Error(`Failed to initialize storage bucket: ${error}`);
  }
}

/**
 * Upload file to Supabase Storage
 */
export async function uploadFileToSupabase(
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string,
  userId: string,
  chatId: string
): Promise<{
  path: string;
  fullPath: string;
  signedUrl: string;
  expiresAt: Date;
}> {
  const supabase = getSupabaseClient();

  // Generate unique file path
  const timestamp = Date.now();
  const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
  const filePath = `${userId}/${chatId}/${timestamp}-${sanitizedFileName}`;

  try {
    // Upload file
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, fileBuffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (error) {
      console.error('[Supabase Storage] Upload failed:', error);
      throw new Error(`Upload failed: ${error.message}`);
    }

    if (!data) {
      throw new Error('Upload failed: No data returned');
    }

    // Generate signed URL (valid for 24 hours)
    const expiresIn = 24 * 60 * 60; // 24 hours in seconds
    const { data: signedUrlData, error: signedUrlError } = await supabase.storage
      .from(BUCKET_NAME)
      .createSignedUrl(filePath, expiresIn);

    if (signedUrlError || !signedUrlData) {
      console.error('[Supabase Storage] Failed to generate signed URL:', signedUrlError);
      throw new Error('Failed to generate signed URL');
    }

    const expiresAt = new Date(Date.now() + expiresIn * 1000);

    return {
      path: data.path,
      fullPath: data.fullPath || data.path,
      signedUrl: signedUrlData.signedUrl,
      expiresAt,
    };
  } catch (error) {
    console.error('[Supabase Storage] Upload error:', error);
    throw error;
  }
}

/**
 * Delete file from Supabase Storage
 */
export async function deleteFileFromSupabase(filePath: string): Promise<void> {
  const supabase = getSupabaseClient();

  try {
    const { error } = await supabase.storage
      .from(BUCKET_NAME)
      .remove([filePath]);

    if (error) {
      console.error('[Supabase Storage] Delete failed:', error);
      throw new Error(`Delete failed: ${error.message}`);
    }

    console.log(`[Supabase Storage] Deleted file: ${filePath}`);
  } catch (error) {
    console.error('[Supabase Storage] Delete error:', error);
    throw error;
  }
}

/**
 * Generate new signed URL for existing file
 */
export async function generateSignedUrl(
  filePath: string,
  expiresIn: number = 24 * 60 * 60 // 24 hours
): Promise<{
  signedUrl: string;
  expiresAt: Date;
}> {
  const supabase = getSupabaseClient();

  try {
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .createSignedUrl(filePath, expiresIn);

    if (error || !data) {
      console.error('[Supabase Storage] Failed to generate signed URL:', error);
      throw new Error('Failed to generate signed URL');
    }

    const expiresAt = new Date(Date.now() + expiresIn * 1000);

    return {
      signedUrl: data.signedUrl,
      expiresAt,
    };
  } catch (error) {
    console.error('[Supabase Storage] Signed URL error:', error);
    throw error;
  }
}

/**
 * Download file from Supabase Storage
 */
export async function downloadFileFromSupabase(filePath: string): Promise<Buffer> {
  const supabase = getSupabaseClient();

  try {
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .download(filePath);

    if (error || !data) {
      console.error('[Supabase Storage] Download failed:', error);
      throw new Error('Download failed');
    }

    // Convert Blob to Buffer
    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Supabase Storage] Download error:', error);
    throw error;
  }
}

/**
 * List files in a folder
 */
export async function listFilesInFolder(
  userId: string,
  chatId: string
): Promise<Array<{
  name: string;
  id: string;
  createdAt: string;
  size: number;
}>> {
  const supabase = getSupabaseClient();

  try {
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .list(`${userId}/${chatId}`);

    if (error) {
      console.error('[Supabase Storage] List failed:', error);
      throw new Error(`List failed: ${error.message}`);
    }

    return data || [];
  } catch (error) {
    console.error('[Supabase Storage] List error:', error);
    throw error;
  }
}

/**
 * Get file metadata
 */
export async function getFileMetadata(filePath: string): Promise<{
  size: number;
  mimeType: string;
  lastModified: Date;
}> {
  const supabase = getSupabaseClient();

  try {
    // Download file to get metadata
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .download(filePath);

    if (error || !data) {
      throw new Error('Failed to get file metadata');
    }

    return {
      size: data.size,
      mimeType: data.type,
      lastModified: new Date(data.lastModified || Date.now()),
    };
  } catch (error) {
    console.error('[Supabase Storage] Metadata error:', error);
    throw error;
  }
}

/**
 * Check if Supabase Storage is configured
 */
export function isSupabaseStorageConfigured(): boolean {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Cleanup old files (for maintenance)
 */
export async function cleanupOldFiles(daysOld: number = 30): Promise<number> {
  const supabase = getSupabaseClient();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);

  try {
    // List all files
    const { data: files, error } = await supabase.storage
      .from(BUCKET_NAME)
      .list();

    if (error || !files) {
      throw new Error('Failed to list files for cleanup');
    }

    let deletedCount = 0;
    const filesToDelete: string[] = [];

    for (const file of files) {
      const createdAt = new Date(file.created_at);
      
      if (createdAt < cutoffDate) {
        filesToDelete.push(file.name);
      }
    }

    if (filesToDelete.length > 0) {
      const { error: deleteError } = await supabase.storage
        .from(BUCKET_NAME)
        .remove(filesToDelete);

      if (deleteError) {
        console.error('[Supabase Storage] Cleanup delete failed:', deleteError);
      } else {
        deletedCount = filesToDelete.length;
      }
    }

    console.log(`[Supabase Storage] Cleaned up ${deletedCount} old files`);
    return deletedCount;
  } catch (error) {
    console.error('[Supabase Storage] Cleanup failed:', error);
    throw error;
  }
}
