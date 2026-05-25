/**
 * Storage Service for Thumbnail Management
 * Handles image optimization and Cloudflare R2 storage
 */

import sharp from 'sharp';
import type { 
  StorageService, 
  StorageResult, 
  ThumbnailUrls, 
  ThumbnailSize, 
  ImageMetadata, 
  OptimizationOptions 
} from './types';

export class CloudflareR2StorageService implements StorageService {
  private r2: R2Bucket;
  private cdnBaseUrl: string;

  constructor(r2Bucket: R2Bucket, cdnBaseUrl: string) {
    this.r2 = r2Bucket;
    this.cdnBaseUrl = cdnBaseUrl;
  }

  async uploadThumbnail(
    projectId: string, 
    imageBuffer: Buffer, 
    metadata: ImageMetadata
  ): Promise<StorageResult> {
    console.log('[StorageService] Starting thumbnail upload for project:', projectId);
    
    const baseKey = `thumbnails/${projectId}`;
    const timestamp = Date.now();
    
    // Generate all thumbnail sizes
    const sizes: { [key in ThumbnailSize]: { width: number; height: number } } = {
      small: { width: 200, height: 150 },
      medium: { width: 400, height: 300 },
      large: { width: 800, height: 600 },
      original: { width: metadata.width, height: metadata.height }
    };

    const urls: Partial<ThumbnailUrls> = {};
    const fileSizes: Partial<{ [key in ThumbnailSize]: number }> = {};

    // Process each size
    for (const [sizeKey, dimensions] of Object.entries(sizes)) {
      const size = sizeKey as ThumbnailSize;
      
      try {
        console.log(`[StorageService] Processing ${size} thumbnail...`);
        
        // Optimize image for this size
        const optimizedBuffer = await this.optimizeImage(imageBuffer, {
          format: 'webp',
          quality: this.getQualityForSize(size),
          width: dimensions.width,
          height: dimensions.height
        });

        // Upload to R2
        const key = `${baseKey}/${size}-${timestamp}.webp`;
        await this.r2.put(key, optimizedBuffer, {
          httpMetadata: {
            contentType: 'image/webp',
            cacheControl: 'public, max-age=31536000' // 1 year cache
          }
        });

        // Generate CDN URL
        urls[size] = `${this.cdnBaseUrl}/${key}`;
        fileSizes[size] = optimizedBuffer.length;
        
        console.log(`[StorageService] ${size} thumbnail uploaded:`, urls[size]);
        
      } catch (error) {
        console.error(`[StorageService] Failed to process ${size} thumbnail:`, error);
        throw error;
      }
    }

    return {
      urls: urls as ThumbnailUrls,
      sizes: fileSizes as { [key in ThumbnailSize]: number },
      uploadedAt: new Date()
    };
  }

  async getThumbnailUrl(projectId: string, size: ThumbnailSize): Promise<string> {
    // In a real implementation, this would query the database for the stored URL
    // For now, we'll construct the expected URL pattern
    const baseKey = `thumbnails/${projectId}`;
    return `${this.cdnBaseUrl}/${baseKey}/${size}.webp`;
  }
  async deleteThumbnail(projectId: string): Promise<void> {
    console.log('[StorageService] Deleting thumbnails for project:', projectId);
    
    const baseKey = `thumbnails/${projectId}`;
    
    try {
      // List all objects with the project prefix
      const objects = await this.r2.list({ prefix: baseKey });
      
      // Delete all found objects
      for (const object of objects.objects) {
        await this.r2.delete(object.key);
        console.log('[StorageService] Deleted:', object.key);
      }
      
      console.log('[StorageService] All thumbnails deleted for project:', projectId);
    } catch (error) {
      console.error('[StorageService] Failed to delete thumbnails:', error);
      throw error;
    }
  }

  async optimizeImage(buffer: Buffer, options: OptimizationOptions): Promise<Buffer> {
    console.log('[StorageService] Optimizing image:', options);
    
    let sharpInstance = sharp(buffer);
    
    // Resize if dimensions specified
    if (options.width || options.height) {
      sharpInstance = sharpInstance.resize(options.width, options.height, {
        fit: 'cover',
        position: 'center'
      });
    }
    
    // Convert to specified format with quality
    switch (options.format) {
      case 'webp':
        return await sharpInstance
          .webp({ quality: options.quality })
          .toBuffer();
          
      case 'jpeg':
        return await sharpInstance
          .jpeg({ quality: options.quality })
          .toBuffer();
          
      case 'png':
        return await sharpInstance
          .png({ quality: options.quality })
          .toBuffer();
          
      default:
        throw new Error(`Unsupported format: ${options.format}`);
    }
  }

  private getQualityForSize(size: ThumbnailSize): number {
    // Higher quality for larger images
    switch (size) {
      case 'small': return 70;
      case 'medium': return 80;
      case 'large': return 85;
      case 'original': return 90;
      default: return 80;
    }
  }
}

/**
 * Simple in-memory storage service for development/testing
 */
export class InMemoryStorageService implements StorageService {
  private storage = new Map<string, Buffer>();
  private metadata = new Map<string, any>();

  async uploadThumbnail(
    projectId: string, 
    imageBuffer: Buffer, 
    metadata: ImageMetadata
  ): Promise<StorageResult> {
    console.log('[InMemoryStorage] Storing thumbnail for project:', projectId);
    
    const sizes: { [key in ThumbnailSize]: { width: number; height: number } } = {
      small: { width: 200, height: 150 },
      medium: { width: 400, height: 300 },
      large: { width: 800, height: 600 },
      original: { width: metadata.width, height: metadata.height }
    };

    const urls: Partial<ThumbnailUrls> = {};
    const fileSizes: Partial<{ [key in ThumbnailSize]: number }> = {};

    for (const [sizeKey, dimensions] of Object.entries(sizes)) {
      const size = sizeKey as ThumbnailSize;
      
      const optimizedBuffer = await this.optimizeImage(imageBuffer, {
        format: 'webp',
        quality: 80,
        width: dimensions.width,
        height: dimensions.height
      });

      const key = `${projectId}-${size}`;
      this.storage.set(key, optimizedBuffer);
      
      urls[size] = `data:image/webp;base64,${optimizedBuffer.toString('base64')}`;
      fileSizes[size] = optimizedBuffer.length;
    }

    return {
      urls: urls as ThumbnailUrls,
      sizes: fileSizes as { [key in ThumbnailSize]: number },
      uploadedAt: new Date()
    };
  }

  async getThumbnailUrl(projectId: string, size: ThumbnailSize): Promise<string> {
    const key = `${projectId}-${size}`;
    const buffer = this.storage.get(key);
    
    if (!buffer) {
      throw new Error(`Thumbnail not found: ${key}`);
    }
    
    return `data:image/webp;base64,${buffer.toString('base64')}`;
  }

  async deleteThumbnail(projectId: string): Promise<void> {
    const sizes: ThumbnailSize[] = ['small', 'medium', 'large', 'original'];
    
    for (const size of sizes) {
      const key = `${projectId}-${size}`;
      this.storage.delete(key);
    }
    
    console.log('[InMemoryStorage] Deleted thumbnails for project:', projectId);
  }

  async optimizeImage(buffer: Buffer, options: OptimizationOptions): Promise<Buffer> {
    let sharpInstance = sharp(buffer);
    
    if (options.width || options.height) {
      sharpInstance = sharpInstance.resize(options.width, options.height, {
        fit: 'cover',
        position: 'center'
      });
    }
    
    return await sharpInstance
      .webp({ quality: options.quality })
      .toBuffer();
  }
}