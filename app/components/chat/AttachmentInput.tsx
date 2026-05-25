/**
 * AttachmentInput Component
 * Handles file selection, drag-and-drop, and clipboard paste
 * Uploads files immediately in background for instant UX
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { validateFileClient, isImageFile } from '~/lib/attachments/client-validation';
import { compressImage, shouldCompressImage } from '~/lib/attachments/image-compression';
import type { UploadProgress, Attachment } from '~/types/attachments';

interface AttachmentInputProps {
  attachments: Attachment[]; // Current attachments from parent
  onAttachmentsChange: (attachments: Attachment[]) => void;
  onUploadProgressChange?: (progress: Record<string, UploadProgress>) => void;
  userId: string;
  chatId: string;
  disabled?: boolean;
  maxFiles?: number;
}

export function AttachmentInput({
  attachments,
  onAttachmentsChange,
  onUploadProgressChange,
  userId,
  chatId,
  disabled = false,
  maxFiles = 5,
}: AttachmentInputProps) {
  // Remove internal attachments state - use parent's state instead
  const [uploadProgress, setUploadProgress] = useState<Record<string, UploadProgress>>({});
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const creatingProjectRef = useRef(false); // Prevent duplicate project creation
  const projectIdRef = useRef<{ userId: string; chatId: string } | null>(null); // Store created project ID
  
  // Notify parent of upload progress changes
  useEffect(() => {
    onUploadProgressChange?.(uploadProgress);
  }, [uploadProgress, onUploadProgressChange]);

  // Handle file selection
  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      // Ensure we have userId and chatId - create project if needed
      let actualUserId = userId;
      let actualChatId = chatId;
      
      // Use cached project ID if available
      if (projectIdRef.current) {
        actualUserId = projectIdRef.current.userId;
        actualChatId = projectIdRef.current.chatId;
        console.log('[AttachmentInput] Using cached project ID:', actualUserId);
      } else if (!userId || !chatId) {
        // Prevent duplicate project creation
        if (creatingProjectRef.current) {
          console.log('[AttachmentInput] Project creation already in progress, waiting...');
          await new Promise(resolve => setTimeout(resolve, 500));
          if (projectIdRef.current) {
            actualUserId = projectIdRef.current.userId;
            actualChatId = projectIdRef.current.chatId;
          } else {
            alert('Failed to create project');
            return;
          }
        } else {
          console.log('[AttachmentInput] No project ID, creating new project...');
          creatingProjectRef.current = true;
          const newProjectId = crypto.randomUUID();
          
          try {
            // Create project in database
            const response = await fetch('/api/projects/create', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ 
                projectId: newProjectId, 
                name: 'New Chat' 
              })
            });
            
            if (!response.ok) {
              throw new Error('Failed to create project');
            }
            
            console.log('[AttachmentInput] ✅ Project created');
            
            // Import the stores to update them
            const { currentProjectId, chatId: chatIdStore } = await import('~/lib/persistence');
            currentProjectId.set(newProjectId);
            chatIdStore.set(newProjectId);
            
            // Update URL
            window.history.pushState({}, '', `/chat/${newProjectId}`);
            
            actualUserId = newProjectId;
            actualChatId = newProjectId;
            
            // Cache the project ID
            projectIdRef.current = { userId: actualUserId, chatId: actualChatId };
          } catch (error) {
            console.error('[AttachmentInput] Failed to create project:', error);
            alert('Failed to create chat session');
            return;
          } finally {
            creatingProjectRef.current = false;
          }
        }
      }
      
      console.log('[AttachmentInput] Processing files with IDs:', { actualUserId, actualChatId });
      const fileArray = Array.from(files);
      console.log('[AttachmentInput] File count:', fileArray.length);

      // Check attachment limit using parent's attachments
      if (attachments.length + fileArray.length > maxFiles) {
        console.log('[AttachmentInput] Max files exceeded');
        alert(`Maximum ${maxFiles} attachments allowed`);
        return;
      }

      for (const file of fileArray) {
        console.log('[AttachmentInput] Processing file:', file.name);
        
        // Validate file
        const validation = validateFileClient(file);
        console.log('[AttachmentInput] Validation result:', validation);
        if (!validation.valid) {
          alert(`${file.name}: ${validation.error}`);
          continue;
        }

        // Show warnings
        if (validation.warnings) {
          console.warn(`${file.name}:`, validation.warnings);
        }

        // Generate temp ID
        const tempId = `temp-${Date.now()}-${Math.random()}`;
        console.log('[AttachmentInput] Generated temp ID:', tempId);

        // Create preview URL
        const previewUrl = URL.createObjectURL(file);

        // Add to progress tracking
        console.log('[AttachmentInput] Adding to progress tracking');
        setUploadProgress((prev) => ({
          ...prev,
          [tempId]: {
            fileId: tempId,
            fileName: file.name,
            progress: 0,
            status: 'uploading',
          },
        }));

        console.log('[AttachmentInput] About to call uploadFile');
        // Upload in background with actual IDs
        console.log('[AttachmentInput] Uploading file with IDs:', { actualUserId, actualChatId });
        uploadFile(file, tempId, previewUrl, actualUserId, actualChatId);
        console.log('[AttachmentInput] uploadFile called');
      }
    },
    [attachments, maxFiles, userId, chatId]
  );

  // Upload file to server
  const uploadFile = async (file: File, tempId: string, previewUrl: string, actualUserId: string, actualChatId: string) => {
    console.log('[AttachmentInput] uploadFile called with:', { fileName: file.name, actualUserId, actualChatId });
    try {
      // Compress image if needed
      let fileToUpload = file;
      if (shouldCompressImage(file)) {
        console.log('[AttachmentInput] Compressing image...');
        setUploadProgress((prev) => ({
          ...prev,
          [tempId]: { ...prev[tempId], status: 'processing' },
        }));

        const result = await compressImage(file);
        fileToUpload = result.compressedFile;
        console.log('[AttachmentInput] Image compressed');
      }

      // Upload to server
      console.log('[AttachmentInput] Starting upload to server...');
      setUploadProgress((prev) => ({
        ...prev,
        [tempId]: { ...prev[tempId], status: 'uploading', progress: 50 },
      }));

      const formData = new FormData();
      formData.append('file', fileToUpload);
      formData.append('userId', actualUserId);
      formData.append('chatId', actualChatId);

      console.log('[AttachmentInput] Sending request to /api/attachments/upload');
      const response = await fetch('/api/attachments/upload', {
        method: 'POST',
        body: formData,
      });

      console.log('[AttachmentInput] Response status:', response.status);
      
      if (!response.ok) {
        const error = await response.json();
        console.error('[AttachmentInput] Upload failed:', error);
        throw new Error(error.error || 'Upload failed');
      }

      const { attachment } = await response.json();
      console.log('[AttachmentInput] Upload successful:', attachment);

      // Update progress to complete
      setUploadProgress((prev) => ({
        ...prev,
        [tempId]: { ...prev[tempId], status: 'complete', progress: 100 },
      }));

      // Add to attachments list via parent callback
      const newAttachment: Attachment = {
        ...attachment,
        previewUrl: isImageFile(file) ? previewUrl : undefined,
      };

      // Append to existing attachments
      onAttachmentsChange([...attachments, newAttachment]);

      // Clean up progress after delay
      setTimeout(() => {
        setUploadProgress((prev) => {
          const { [tempId]: _, ...rest } = prev;
          return rest;
        });
      }, 1000);
    } catch (error) {
      console.error('Upload failed:', error);
      setUploadProgress((prev) => ({
        ...prev,
        [tempId]: {
          ...prev[tempId],
          status: 'error',
          error: error instanceof Error ? error.message : 'Upload failed',
        },
      }));
    }
  };

  // Handle file input change
  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      // Copy files to array before resetting input (FileList is a live reference)
      const filesArray = Array.from(e.target.files);
      e.target.value = ''; // Reset input
      handleFiles(filesArray);
    }
  };

  // Handle drag and drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (disabled) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  // Handle clipboard paste
  const handlePaste = useCallback(
    (e: ClipboardEvent) => {
      if (disabled) return;

      const items = e.clipboardData?.items;
      if (!items) return;

      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) {
            files.push(file);
          }
        }
      }

      if (files.length > 0) {
        e.preventDefault();
        handleFiles(files);
      }
    },
    [disabled, handleFiles]
  );

  // Set up paste listener
  useEffect(() => {
    window.addEventListener('paste', handlePaste as any);
    return () => window.removeEventListener('paste', handlePaste as any);
  }, [handlePaste]);

  return (
    <div className="attachment-input">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,.js,.ts,.jsx,.tsx,.json,.md,.txt,.css,.html,.py,.java,.go,.rs"
        onChange={handleFileInputChange}
        style={{ display: 'none' }}
        disabled={disabled}
      />

      {/* Upload button */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={disabled || attachments.length >= maxFiles}
        className="attachment-button"
        title="Attach files (images or code files)"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      </button>

      {/* Drag and drop overlay */}
      {isDragging && (
        <div
          className="fixed inset-0 bg-black/50 z-[9999] flex items-center justify-center"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="bg-bolt-elements-background-depth-1 p-10 rounded-xl text-center shadow-2xl border-2 border-bolt-elements-borderColor">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="mx-auto mb-4 text-bolt-elements-textPrimary">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <p className="m-0 text-lg font-medium text-bolt-elements-textPrimary">Drop files here</p>
          </div>
        </div>
      )}

      <style jsx>{`
        .attachment-input {
          position: relative;
        }

        .attachment-button {
          padding: 8px;
          background: transparent;
          border: none;
          cursor: pointer;
          border-radius: 4px;
          transition: all 0.2s;
          color: var(--bolt-elements-textSecondary);
        }

        .attachment-button:hover:not(:disabled) {
          background: var(--bolt-elements-background-depth-2);
          color: var(--bolt-elements-textPrimary);
        }

        .attachment-button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}
