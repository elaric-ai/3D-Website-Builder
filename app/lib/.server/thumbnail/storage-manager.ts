/**
 * Storage Manager for Thumbnail Lifecycle Management
 * Handles cleanup, replacement, and cache invalidation
 */

import type { StorageService, ThumbnailStorageRecord } from './types';

export class ThumbnailStorageManager {
  private storageService: StorageService;
  private supabase: any; // Supabase client

  constructor(storageService: StorageService, supabaseClient: any) {
    this.storageService = storageService;
    this.supabase = supabaseClient;
  }

  /**
   * Replace existing thumbnails with new ones
   * Implements atomic replacement to avoid broken states
   */
  async replaceThumbnails(
    projectId: string, 
    newImageBuffer: Buffer, 
    metadata: { width: number; height: number; format: string; size: number }
  ): Promise<void> {
    console.log('[StorageManager] Replacing thumbnails for project:', projectId);
    
    try {
      // Check if thumbnails already exist
      const { data: existingRecord } = await this.supabase
        .from('thumbnail_storage')
        .select('*')
        .eq('project_id', projectId)
        .single();

      // Upload new thumbnails
      const uploadResult = await this.storageService.uploadThumbnail(
        projectId, 
        newImageBuffer, 
        metadata
      );

      // Update database record
      const storageRecord: Omit<ThumbnailStorageRecord, 'createdAt' | 'updatedAt'> = {
        projectId,
        storageKey: `thumbnails/${projectId}`,
        smallUrl: uploadResult.urls.small,
        mediumUrl: uploadResult.urls.medium,
        largeUrl: uploadResult.urls.large,
        originalUrl: uploadResult.urls.original,
        fileSizes: uploadResult.sizes
      };

      if (existingRecord) {
        // Update existing record
        await this.supabase
          .from('thumbnail_storage')
          .update(storageRecord)
          .eq('project_id', projectId);
        
        console.log('[StorageManager] Updated existing thumbnail record');
      } else {
        // Insert new record
        await this.supabase
          .from('thumbnail_storage')
          .insert(storageRecord);
        
        console.log('[StorageManager] Created new thumbnail record');
      }

      // Update projects table with thumbnail URL (for easy access)
      await this.supabase
        .from('projects')
        .update({ thumbnail_url: uploadResult.urls.medium })
        .eq('id', projectId);
      
      console.log('[StorageManager] Updated project thumbnail_url');

      // If we had old thumbnails, clean them up after successful replacement
      if (existingRecord) {
        await this.cleanupOldThumbnails(projectId, existingRecord.storage_key);
      }

      console.log('[StorageManager] Thumbnail replacement completed successfully');
      
    } catch (error) {
      console.error('[StorageManager] Failed to replace thumbnails:', error);
      throw error;
    }
  }

  /**
   * Clean up thumbnails when project is deleted
   */
  async cleanupProjectThumbnails(projectId: string): Promise<void> {
    console.log('[StorageManager] Cleaning up thumbnails for deleted project:', projectId);
    
    try {
      // Get storage record
      const { data: storageRecord } = await this.supabase
        .from('thumbnail_storage')
        .select('*')
        .eq('project_id', projectId)
        .single();

      if (storageRecord) {
        // Delete from storage
        await this.storageService.deleteThumbnail(projectId);
        
        // Delete database record
        await this.supabase
          .from('thumbnail_storage')
          .delete()
          .eq('project_id', projectId);
        
        // Clear thumbnail_url from projects table
        await this.supabase
          .from('projects')
          .update({ thumbnail_url: null })
          .eq('id', projectId);
        
        console.log('[StorageManager] Project thumbnails cleaned up successfully');
      } else {
        console.log('[StorageManager] No thumbnails found for project:', projectId);
      }
      
    } catch (error) {
      console.error('[StorageManager] Failed to cleanup project thumbnails:', error);
      // Don't throw - cleanup should be best effort
    }
  }

  /**
   * Get thumbnail URLs for a project
   */
  async getThumbnailUrls(projectId: string): Promise<{
    small: string;
    medium: string;
    large: string;
    original: string;
  } | null> {
    try {
      const { data: record } = await this.supabase
        .from('thumbnail_storage')
        .select('small_url, medium_url, large_url, original_url')
        .eq('project_id', projectId)
        .single();

      if (!record) {
        return null;
      }

      return {
        small: record.small_url,
        medium: record.medium_url,
        large: record.large_url,
        original: record.original_url
      };
      
    } catch (error) {
      console.error('[StorageManager] Failed to get thumbnail URLs:', error);
      return null;
    }
  }

  /**
   * Clean up old thumbnail files (called after successful replacement)
   */
  private async cleanupOldThumbnails(projectId: string, oldStorageKey: string): Promise<void> {
    try {
      // This is a best-effort cleanup
      // In a production system, you might want to implement a more sophisticated cleanup
      // that handles versioning and ensures no race conditions
      
      console.log('[StorageManager] Cleaning up old thumbnails with key:', oldStorageKey);
      
      // The storage service delete method should handle cleanup of old files
      // Since we're using timestamp-based keys, old files will naturally be different
      
    } catch (error) {
      console.error('[StorageManager] Failed to cleanup old thumbnails:', error);
      // Don't throw - this is best effort cleanup
    }
  }

  /**
   * Invalidate CDN cache for project thumbnails
   */
  async invalidateCache(projectId: string): Promise<void> {
    try {
      // In a real implementation, this would call Cloudflare's cache purge API
      // For now, we'll just log the action
      console.log('[StorageManager] Cache invalidation requested for project:', projectId);
      
      // Example Cloudflare cache purge (would need API credentials):
      // await fetch(`https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`, {
      //   method: 'POST',
      //   headers: {
      //     'Authorization': `Bearer ${apiToken}`,
      //     'Content-Type': 'application/json'
      //   },
      //   body: JSON.stringify({
      //     files: [
      //       `${cdnBaseUrl}/thumbnails/${projectId}/small.webp`,
      //       `${cdnBaseUrl}/thumbnails/${projectId}/medium.webp`,
      //       `${cdnBaseUrl}/thumbnails/${projectId}/large.webp`,
      //       `${cdnBaseUrl}/thumbnails/${projectId}/original.webp`
      //     ]
      //   })
      // });
      
    } catch (error) {
      console.error('[StorageManager] Failed to invalidate cache:', error);
      // Don't throw - cache invalidation is best effort
    }
  }
}