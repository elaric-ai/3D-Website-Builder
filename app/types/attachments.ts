/**
 * Multimodal Context Input - Type Definitions
 * Types for image and file attachments in chat messages
 */

// Attachment stored in database
export interface Attachment {
  id: string;
  userId: string;
  chatId: string;
  messageId?: string;
  fileType: 'image' | 'file';
  mimeType: string;
  fileName: string;
  fileSize: number;
  storageUrl: string;
  storageKey: string;
  thumbnailUrl?: string;
  signedUrl?: string;
  signedUrlExpiresAt?: string;
  tokenCount?: number;
  content?: string; // For text files
  createdAt: string;
  expiresAt: string;
}

// Upload request payload
export interface UploadRequest {
  file: File;
  chatId: string;
  userId: string;
}

// Upload response from API
export interface UploadResponse {
  success: boolean;
  attachment?: Attachment;
  error?: string;
}

// Validation result
export interface ValidationResult {
  valid: boolean;
  error?: string;
  warnings?: string[];
}

// Processed attachment for context builder
export interface ProcessedAttachment {
  type: 'text' | 'image_url';
  content?: string;
  url?: string;
  fileName: string;
  tokenCount: number;
  truncated?: boolean;
}

// Message with attachments
export interface MessageWithAttachments {
  role: 'user' | 'assistant';
  content: string;
  attachments?: Attachment[];
}

// Context builder input
export interface ContextBuilderInput {
  userPrompt: string;
  attachments: Attachment[];
  designContext?: string;
  fileModifications?: any[];
  selectedFiles?: string[];
  model: string;
}

// Context builder output
export interface ContextBuilderOutput {
  messages: any[];
  tokenCount: number;
  warnings: string[];
  truncated: boolean;
  processedAttachments?: any[];
  totalTokens?: number;
}

// Model capabilities
export interface ModelCapabilities {
  supportsVision: boolean;
  supportsTools: boolean;
  maxTokens: number;
  maxImageSize: number;
  supportedImageFormats: string[];
}

// Attachment error types
export enum AttachmentErrorType {
  INVALID_FILE_TYPE = 'invalid_file_type',
  FILE_TOO_LARGE = 'file_too_large',
  TOO_MANY_ATTACHMENTS = 'too_many_attachments',
  UPLOAD_FAILED = 'upload_failed',
  COMPRESSION_FAILED = 'compression_failed',
  VALIDATION_FAILED = 'validation_failed',
  STORAGE_FAILED = 'storage_failed',
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  CORRUPTED_FILE = 'corrupted_file',
  MALICIOUS_CONTENT = 'malicious_content',
  NETWORK_ERROR = 'network_error',
  UNKNOWN = 'unknown'
}

// Attachment error
export class AttachmentError extends Error {
  constructor(
    public type: AttachmentErrorType,
    message: string,
    public recoverable: boolean = false
  ) {
    super(message);
    this.name = 'AttachmentError';
  }
}

// Upload progress
export interface UploadProgress {
  fileId: string;
  fileName: string;
  progress: number; // 0-100
  status: 'pending' | 'uploading' | 'processing' | 'complete' | 'error';
  error?: string;
}

// Batch upload result
export interface BatchUploadResult {
  successful: Attachment[];
  failed: Array<{
    file: File;
    error: string;
  }>;
}

// Rate limit info
export interface RateLimitInfo {
  uploadsRemaining: number;
  resetAt: Date;
  storageUsed: number;
  storageLimit: number;
}
