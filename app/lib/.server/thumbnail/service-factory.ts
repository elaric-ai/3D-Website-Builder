/**
 * Service Factory for Thumbnail System
 * Creates and configures all thumbnail services
 */

import { EnhancedScreenshotEngine } from './screenshot-engine';
import { InMemoryStorageService } from './storage-service';
import { InMemoryQueueManager } from './queue-manager';
import { ProductionThumbnailService } from './thumbnail-service';

export class ThumbnailServiceFactory {
  
  static async createThumbnailService(supabaseClient: any): Promise<ProductionThumbnailService> {
    console.log('[ServiceFactory] Creating thumbnail service...');
    
    // Create screenshot engine
    const screenshotEngine = new EnhancedScreenshotEngine();
    await screenshotEngine.warmupBrowser();
    
    // Create storage service (using in-memory for now, can be switched to R2)
    const storageService = new InMemoryStorageService();
    
    // Create queue manager
    const queueManager = new InMemoryQueueManager(supabaseClient);
    
    // Create main service
    const thumbnailService = new ProductionThumbnailService(
      screenshotEngine,
      storageService,
      queueManager,
      supabaseClient
    );
    
    console.log('[ServiceFactory] Thumbnail service created successfully');
    return thumbnailService;
  }
  
  static async createForTesting(supabaseClient: any): Promise<ProductionThumbnailService> {
    // Create lightweight services for testing
    const screenshotEngine = new EnhancedScreenshotEngine();
    const storageService = new InMemoryStorageService();
    const queueManager = new InMemoryQueueManager(supabaseClient);
    
    return new ProductionThumbnailService(
      screenshotEngine,
      storageService,
      queueManager,
      supabaseClient
    );
  }
}