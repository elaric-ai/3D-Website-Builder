/**
 * Queue Manager for Background Thumbnail Processing
 * Handles job queuing, processing, and retry logic
 */

import type { QueueManager, QueueStatus, ThumbnailJob, ThumbnailJobRecord } from './types';

export class InMemoryQueueManager implements QueueManager {
  private queue: ThumbnailJobRecord[] = [];
  private processing = new Set<string>();
  private completed = new Map<string, ThumbnailJobRecord>();
  private failed = new Map<string, ThumbnailJobRecord>();
  private isProcessing = false;
  private processingInterval: NodeJS.Timeout | null = null;

  constructor(private supabase: any) {}

  async enqueue(job: ThumbnailJob): Promise<void> {
    console.log('[QueueManager] Enqueueing job:', job.id);
    
    const jobRecord: ThumbnailJobRecord = {
      id: job.id,
      projectId: job.projectId,
      previewUrl: '', // Will be set by caller
      status: 'queued',
      attempts: 0,
      maxAttempts: 3,
      createdAt: job.createdAt,
      metadata: {}
    };

    // Add to in-memory queue
    this.queue.push(jobRecord);
    
    // Save to database
    await this.supabase
      .from('thumbnail_jobs')
      .insert({
        id: jobRecord.id,
        project_id: jobRecord.projectId,
        preview_url: jobRecord.previewUrl,
        status: jobRecord.status,
        attempts: jobRecord.attempts,
        max_attempts: jobRecord.maxAttempts,
        created_at: jobRecord.createdAt.toISOString(),
        metadata: jobRecord.metadata
      });

    console.log('[QueueManager] Job enqueued successfully');
    
    // Start processing if not already running
    if (!this.isProcessing) {
      this.startProcessing();
    }
  }

  async process(): Promise<void> {
    if (this.queue.length === 0) {
      return;
    }

    const job = this.queue.shift();
    if (!job) return;

    console.log('[QueueManager] Processing job:', job.id);
    
    try {
      this.processing.add(job.id);
      
      // Update job status to processing
      job.status = 'processing';
      job.startedAt = new Date();
      job.attempts += 1;

      await this.updateJobInDatabase(job);

      // Here we would call the actual thumbnail generation logic
      // For now, we'll simulate processing
      await this.simulateProcessing(job);
      
      // Mark as completed
      job.status = 'completed';
      job.completedAt = new Date();
      
      this.completed.set(job.id, job);
      this.processing.delete(job.id);
      
      await this.updateJobInDatabase(job);
      
      console.log('[QueueManager] Job completed:', job.id);
      
    } catch (error) {
      console.error('[QueueManager] Job failed:', job.id, error);
      
      job.errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      if (job.attempts >= job.maxAttempts) {
        // Max attempts reached, mark as failed
        job.status = 'failed';
        this.failed.set(job.id, job);
        this.processing.delete(job.id);
      } else {
        // Retry - put back in queue with exponential backoff
        job.status = 'queued';
        const delay = Math.pow(2, job.attempts) * 1000; // Exponential backoff
        
        setTimeout(() => {
          this.queue.push(job);
        }, delay);
      }
      
      await this.updateJobInDatabase(job);
    }
  }

  async getQueueStatus(): Promise<QueueStatus> {
    return {
      pending: this.queue.length,
      processing: this.processing.size,
      completed: this.completed.size,
      failed: this.failed.size
    };
  }

  async retryFailedJobs(): Promise<void> {
    console.log('[QueueManager] Retrying failed jobs...');
    
    for (const [jobId, job] of this.failed.entries()) {
      if (job.attempts < job.maxAttempts) {
        job.status = 'queued';
        job.attempts = 0; // Reset attempts for retry
        job.errorMessage = undefined;
        
        this.queue.push(job);
        this.failed.delete(jobId);
        
        await this.updateJobInDatabase(job);
      }
    }
  }

  private startProcessing(): void {
    if (this.isProcessing) return;
    
    this.isProcessing = true;
    console.log('[QueueManager] Starting background processing...');
    
    this.processingInterval = setInterval(async () => {
      try {
        await this.process();
        
        // Stop processing if queue is empty
        if (this.queue.length === 0 && this.processing.size === 0) {
          this.stopProcessing();
        }
      } catch (error) {
        console.error('[QueueManager] Processing error:', error);
      }
    }, 1000); // Process every second
  }

  private stopProcessing(): void {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }
    this.isProcessing = false;
    console.log('[QueueManager] Stopped background processing');
  }

  private async updateJobInDatabase(job: ThumbnailJobRecord): Promise<void> {
    await this.supabase
      .from('thumbnail_jobs')
      .update({
        status: job.status,
        attempts: job.attempts,
        error_message: job.errorMessage,
        started_at: job.startedAt?.toISOString(),
        completed_at: job.completedAt?.toISOString(),
        metadata: job.metadata
      })
      .eq('id', job.id);
  }

  private async simulateProcessing(job: ThumbnailJobRecord): Promise<void> {
    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Simulate occasional failures for testing
    if (Math.random() < 0.1) { // 10% failure rate
      throw new Error('Simulated processing failure');
    }
  }

  // Cleanup method
  async cleanup(): Promise<void> {
    this.stopProcessing();
    this.queue = [];
    this.processing.clear();
    this.completed.clear();
    this.failed.clear();
  }
}