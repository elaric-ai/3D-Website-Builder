/**
 * AttachmentPreview Component
 * Displays thumbnails and file info for attachments before sending
 */

import type { Attachment } from '~/types/attachments';
import type { UploadProgress } from '~/types/attachments';

interface AttachmentPreviewProps {
  attachments: Attachment[];
  uploadProgress?: Record<string, UploadProgress>;
  onRemove: (id: string) => void;
  maxFiles?: number;
}

export function AttachmentPreview({ attachments, uploadProgress = {}, onRemove, maxFiles = 5 }: AttachmentPreviewProps) {
  if (attachments.length === 0 && Object.keys(uploadProgress).length === 0) {
    return null;
  }

  const totalSize = attachments.reduce((sum, a) => sum + a.fileSize, 0);
  const totalSizeMB = (totalSize / (1024 * 1024)).toFixed(2);
  const uploadingItems = Object.values(uploadProgress);

  return (
    <>
      <style>{`
        @keyframes shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        .animate-shimmer {
          animation: shimmer 1.5s infinite;
        }
      `}</style>
      <div className="p-2 px-3 bg-bolt-elements-background-depth-2 rounded-md mb-2">
      <div className="flex justify-between items-center mb-2 text-xs text-bolt-elements-textSecondary">
        <span className="font-semibold">
          {attachments.length + uploadingItems.length} / {maxFiles} files
        </span>
        <span className="text-bolt-elements-textTertiary">{totalSizeMB} MB</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {/* Uploading items with skeleton */}
        {uploadingItems.map((progress) => (
          <div key={progress.fileId} className="relative bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor rounded p-1 transition-all w-[60px] h-[60px] flex-shrink-0 pointer-events-none">
            <div className="w-full h-full flex items-center justify-center bg-bolt-elements-background-depth-2 rounded-sm overflow-hidden">
              <div className="w-full h-full bg-gradient-to-r from-bolt-elements-background-depth-2 via-bolt-elements-background-depth-3 to-bolt-elements-background-depth-2 bg-[length:200%_100%] animate-shimmer rounded-sm"></div>
            </div>
          </div>
        ))}
        
        {/* Uploaded attachments */}
        {attachments.map((attachment) => (
          <div key={attachment.id} className="relative bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor rounded p-1 transition-all w-[60px] h-[60px] flex-shrink-0 hover:border-blue-500 hover:shadow-md group">
            {attachment.fileType === 'image' ? (
              <div className="w-full h-full flex items-center justify-center bg-bolt-elements-background-depth-2 rounded-sm overflow-hidden">
                <img
                  src={attachment.previewUrl || attachment.thumbnailUrl || attachment.storageUrl}
                  alt={attachment.fileName}
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-bolt-elements-background-depth-2 rounded-sm text-bolt-elements-textSecondary">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path
                    d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            )}

            <button
              type="button"
              onClick={() => onRemove(attachment.id)}
              className="absolute -top-1.5 -right-1.5 w-5 h-5 p-0 bg-red-500 border-2 border-bolt-elements-background-depth-1 rounded-full cursor-pointer flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all text-white shadow-md hover:bg-red-600 hover:scale-110"
              title="Remove attachment"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path d="M18 6L6 18M6 6l12 12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </div>
    </>
  );
}
