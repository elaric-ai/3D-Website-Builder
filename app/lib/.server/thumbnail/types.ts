/**
 * Core TypeScript interfaces for the Screenshot-Based Thumbnail Capture System
 */

export type ThumbnailSize = 'small' | 'medium' | 'large' | 'original';

export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface ThumbnailJob {
  id: string;
  projectId: string;
  status: JobStatus;
  createdAt: Date;
  completedAt?: Date;
  error?: string;
}

export interface ThumbnailUrls {
  small: string;    // 200x150
  medium: string;   // 400x300
  large: string;    // 800x600
  original: string; // Full size
}

export interface ThumbnailService {
  generateThumbnail(projectId: string, previewUrl: string): Promise<ThumbnailJob>;
  getThumbnailStatus(jobId: string): Promise<JobStatus>;
  getThumbnailUrls(projectId: string): Promise<ThumbnailUrls>;
  deleteThumbnail(projectId: string): Promise<void>;
  regenerateThumbnail(projectId: string): Promise<ThumbnailJob>;
}

export interface CaptureOptions {
  viewport: { width: number; height: number };
  waitForSelector?: string;
  waitForTimeout?: number;
  fullPage?: boolean;
  deviceScaleFactor?: number;
}

export interface PageMetadata {
  title: string;
  description?: string;
  loadTime: number;
  hasErrors: boolean;
}

export interface ScreenshotEngine {
  captureScreenshot(url: string, options: CaptureOptions): Promise<Buffer>;
  getPageMetadata(url: string): Promise<PageMetadata>;
  warmupBrowser(): Promise<void>;
  cleanup(): Promise<void>;
}

export interface QueueStatus {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
}

export interface QueueManager {
  enqueue(job: ThumbnailJob): Promise<void>;
  process(): Promise<void>;
  getQueueStatus(): Promise<QueueStatus>;
  retryFailedJobs(): Promise<void>;
}

export interface ImageMetadata {
  width: number;
  height: number;
  format: string;
  size: number;
}

export interface StorageResult {
  urls: ThumbnailUrls;
  sizes: { [key in ThumbnailSize]: number };
  uploadedAt: Date;
}

export interface OptimizationOptions {
  format: 'webp' | 'jpeg' | 'png';
  quality: number;
  width?: number;
  height?: number;
}

export interface StorageService {
  uploadThumbnail(projectId: string, imageBuffer: Buffer, metadata: ImageMetadata): Promise<StorageResult>;
  getThumbnailUrl(projectId: string, size: ThumbnailSize): Promise<string>;
  deleteThumbnail(projectId: string): Promise<void>;
  optimizeImage(buffer: Buffer, options: OptimizationOptions): Promise<Buffer>;
}

// Database Models
export interface ThumbnailJobRecord {
  id: string;
  projectId: string;
  previewUrl: string;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  errorMessage?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  metadata?: Record<string, any>;
}

export interface ThumbnailStorageRecord {
  projectId: string;
  storageKey: string;
  smallUrl: string;
  mediumUrl: string;
  largeUrl: string;
  originalUrl: string;
  fileSizes: Record<ThumbnailSize, number>;
  createdAt: Date;
  updatedAt: Date;
}

// Error Response Interface
export interface ErrorResponse {
  error: string;
  code: string;
  message: string;
  details?: Record<string, any>;
  retryAfter?: number;
}

// Common error codes
export const ERROR_CODES = {
  CAPTURE_FAILED: 'CAPTURE_FAILED',
  STORAGE_ERROR: 'STORAGE_ERROR',
  QUEUE_FULL: 'QUEUE_FULL',
  INVALID_URL: 'INVALID_URL',
  TIMEOUT: 'TIMEOUT',
  RATE_LIMITED: 'RATE_LIMITED'
} as const;

export type ErrorCode = typeof ERROR_CODES[keyof typeof ERROR_CODES];