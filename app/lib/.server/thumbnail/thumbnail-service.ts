/**
 * Main Thumbnail Service Orchestrator
 * Coordinates screenshot capture, storage, and queue management
 */

import { v4 as uuidv4 } from 'uuid';
import type { 
  ThumbnailService, 
  ThumbnailJob, 
  ThumbnailUrls, 
  JobStatus,
  ScreenshotEngine,
  StorageService,
  QueueManager
} from './types';
import { ThumbnailStorageManager } from './storage-manager';

export class ProductionThumbnailService implements ThumbnailService {
  private screenshotEngine: ScreenshotEngine;
  private storageService: StorageService;
  private queueManager: QueueManager;
  private storageManager: ThumbnailStorageManager;
  private supabase: any;

  constructor(
    screenshotEngine: ScreenshotEngine,
    storageService: StorageService,
    queueManager: QueueManager,
    supabaseClient: any
  ) {
    this.screenshotEngine = screenshotEngine;
    this.storageService = storageService;
    this.queueManager = queueManager;
    this.supabase = supabaseClient;
    this.storageManager = new ThumbnailStorageManager(storageService, supabaseClient);
  }

  async generateThumbnail(projectId: string, previewUrl: string): Promise<ThumbnailJob> {
    console.log('[ThumbnailService] Generating thumbnail for project:', projectId);
    
    // Check if we should regenerate (avoid unnecessary work)
    const shouldRegenerate = await this.shouldRegenerateThumbnail(projectId);
    if (!shouldRegenerate) {
      console.log('[ThumbnailService] Thumbnail is up to date, skipping generation');
      
      // Return existing job or create a completed one
      const existingJob = await this.getExistingJob(projectId);
      if (existingJob) {
        return existingJob;
      }
    }

    // Create new job
    const job: ThumbnailJob = {
      id: uuidv4(),
      projectId,
      status: 'queued',
      createdAt: new Date()
    };

    try {
      // Update project status
      await this.supabase
        .from('projects')
        .update({
          thumbnail_status: 'processing',
          thumbnail_job_id: job.id
        })
        .eq('id', projectId);

      // Create job record with preview URL
      await this.supabase
        .from('thumbnail_jobs')
        .insert({
          id: job.id,
          project_id: projectId,
          preview_url: previewUrl,
          status: 'queued',
          attempts: 0,
          max_attempts: 3,
          created_at: job.createdAt.toISOString(),
          metadata: { previewUrl }
        });

      // Process immediately for better UX (or queue for background processing)
      this.processJobImmediately(job, previewUrl).catch(error => {
        console.error('[ThumbnailService] Immediate processing failed:', error);
        // Job will be retried by queue manager
      });

      return job;
      
    } catch (error) {
      console.error('[ThumbnailService] Failed to create thumbnail job:', error);
      throw error;
    }
  }

  async getThumbnailStatus(jobId: string): Promise<JobStatus> {
    try {
      const { data: job } = await this.supabase
        .from('thumbnail_jobs')
        .select('status')
        .eq('id', jobId)
        .single();

      return job?.status || 'failed';
    } catch (error) {
      console.error('[ThumbnailService] Failed to get job status:', error);
      return 'failed';
    }
  }

  async getThumbnailUrls(projectId: string): Promise<ThumbnailUrls> {
    try {
      const urls = await this.storageManager.getThumbnailUrls(projectId);
      
      if (!urls) {
        throw new Error('Thumbnails not found');
      }

      return urls;
    } catch (error) {
      console.error('[ThumbnailService] Failed to get thumbnail URLs:', error);
      throw error;
    }
  }

  async deleteThumbnail(projectId: string): Promise<void> {
    try {
      console.log('[ThumbnailService] Deleting thumbnail for project:', projectId);
      
      // Clean up storage
      await this.storageManager.cleanupProjectThumbnails(projectId);
      
      // Clean up any pending jobs
      await this.supabase
        .from('thumbnail_jobs')
        .delete()
        .eq('project_id', projectId);

      // Update project status
      await this.supabase
        .from('projects')
        .update({
          thumbnail_status: 'pending',
          thumbnail_job_id: null,
          thumbnail_generated_at: null
        })
        .eq('id', projectId);

      console.log('[ThumbnailService] Thumbnail deleted successfully');
    } catch (error) {
      console.error('[ThumbnailService] Failed to delete thumbnail:', error);
      throw error;
    }
  }

  async regenerateThumbnail(projectId: string): Promise<ThumbnailJob> {
    console.log('[ThumbnailService] Regenerating thumbnail for project:', projectId);
    
    // Get project preview URL
    const { data: project } = await this.supabase
      .from('projects')
      .select('name')
      .eq('id', projectId)
      .single();

    if (!project) {
      throw new Error('Project not found');
    }

    // For now, construct preview URL (in real implementation, this would come from project data)
    const previewUrl = `https://preview.example.com/${projectId}`;
    
    // Delete existing thumbnail first
    await this.deleteThumbnail(projectId);
    
    // Generate new thumbnail
    return await this.generateThumbnail(projectId, previewUrl);
  }
  /**
   * Process job immediately for better user experience
   */
  private async processJobImmediately(job: ThumbnailJob, previewUrl: string): Promise<void> {
    try {
      console.log('[ThumbnailService] Processing job immediately:', job.id);
      
      // Update job status
      await this.supabase
        .from('thumbnail_jobs')
        .update({
          status: 'processing',
          started_at: new Date().toISOString()
        })
        .eq('id', job.id);

      // Get project details
      const { data: project } = await this.supabase
        .from('projects')
        .select('name, project_type, description, canvas_state')
        .eq('id', job.projectId)
        .single();

      const projectName = project?.name || 'Project';

      // Detect project type
      const { detectProjectType, shouldUseScreenshotCapture, getEcommerceThumbnailUrl } = await import('~/lib/.server/thumbnail/project-type-detector');
      const projectTypeInfo = detectProjectType(project);
      console.log('[ThumbnailService] Project type:', projectTypeInfo);

      let thumbnailUrl: string;

      // Handle cloned ecommerce projects - use pre-made thumbnail
      if (!shouldUseScreenshotCapture(projectTypeInfo)) {
        console.log('[ThumbnailService] Using pre-made thumbnail for ecommerce project');
        thumbnailUrl = getEcommerceThumbnailUrl(projectTypeInfo.templateName);
        
        // For cloned projects, we don't need to capture - just use the URL directly
        await this.supabase
          .from('projects')
          .update({ thumbnail_url: thumbnailUrl })
          .eq('id', job.projectId);
      } else {
        // Handle AI-generated projects - capture screenshot
        console.log('[ThumbnailService] Capturing screenshot for AI-generated project');
        
        // Capture screenshot with fallback
        const screenshotBuffer = await (this.screenshotEngine as any).captureScreenshotWithFallback(
          previewUrl,
          {
            viewport: { width: 1200, height: 675 },
            waitForTimeout: 3000,
            fullPage: false,
            deviceScaleFactor: 1
          },
          projectName
        );

        // Upload to storage
        await this.storageManager.replaceThumbnails(
          job.projectId,
          screenshotBuffer,
          {
            width: 1200,
            height: 675,
            format: 'png',
            size: screenshotBuffer.length
          }
        );
      }

      // Update job as completed
      await this.supabase
        .from('thumbnail_jobs')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString()
        })
        .eq('id', job.id);

      // Update project status
      await this.supabase
        .from('projects')
        .update({
          thumbnail_status: 'completed',
          thumbnail_generated_at: new Date().toISOString()
        })
        .eq('id', job.projectId);

      console.log('[ThumbnailService] Job completed successfully:', job.id);
      
    } catch (error) {
      console.error('[ThumbnailService] Job processing failed:', error);
      
      // Update job as failed
      await this.supabase
        .from('thumbnail_jobs')
        .update({
          status: 'failed',
          error_message: error instanceof Error ? error.message : 'Unknown error',
          completed_at: new Date().toISOString()
        })
        .eq('id', job.id);

      // Update project status
      await this.supabase
        .from('projects')
        .update({
          thumbnail_status: 'failed'
        })
        .eq('id', job.projectId);

      throw error;
    }
  }

  /**
   * Check if thumbnail should be regenerated
   */
  private async shouldRegenerateThumbnail(projectId: string): Promise<boolean> {
    try {
      const { data: project } = await this.supabase
        .from('projects')
        .select('thumbnail_status, thumbnail_generated_at, updated_at')
        .eq('id', projectId)
        .single();

      if (!project) {
        return true; // Project not found, should generate
      }

      // Always regenerate if status is pending or failed
      if (project.thumbnail_status === 'pending' || project.thumbnail_status === 'failed') {
        return true;
      }

      // Don't regenerate if currently processing
      if (project.thumbnail_status === 'processing') {
        return false;
      }

      // Regenerate if project was updated after thumbnail was generated
      if (project.thumbnail_generated_at && project.updated_at) {
        const thumbnailDate = new Date(project.thumbnail_generated_at);
        const projectDate = new Date(project.updated_at);
        return projectDate > thumbnailDate;
      }

      // Default to regenerating if we can't determine
      return true;
      
    } catch (error) {
      console.error('[ThumbnailService] Failed to check regeneration status:', error);
      return true; // Default to regenerating on error
    }
  }

  /**
   * Get existing job for project
   */
  private async getExistingJob(projectId: string): Promise<ThumbnailJob | null> {
    try {
      const { data: job } = await this.supabase
        .from('thumbnail_jobs')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (!job) {
        return null;
      }

      return {
        id: job.id,
        projectId: job.project_id,
        status: job.status,
        createdAt: new Date(job.created_at),
        completedAt: job.completed_at ? new Date(job.completed_at) : undefined,
        error: job.error_message
      };
      
    } catch (error) {
      return null;
    }
  }
}