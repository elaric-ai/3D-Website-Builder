/**
 * AttachmentDisplay Component
 * Displays attachments in message history
 */

import { useState, useRef, useEffect } from 'react';
import type { Attachment } from '~/types/attachments';

interface AttachmentDisplayProps {
  attachments: Attachment[];
}

export function AttachmentDisplay({ attachments }: AttachmentDisplayProps) {
  const [loadedImages, setLoadedImages] = useState<Set<string>>(new Set());
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  // Lazy load images using IntersectionObserver
  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const img = entry.target as HTMLImageElement;
            const src = img.dataset.src;
            if (src && !loadedImages.has(src)) {
              img.src = src;
              img.crossOrigin = 'anonymous'; // Enable CORS
              setLoadedImages((prev) => new Set(prev).add(src));
              observerRef.current?.unobserve(img);
            }
          }
        });
      },
      { rootMargin: '50px' }
    );

    return () => observerRef.current?.disconnect();
  }, [loadedImages]);

  if (attachments.length === 0) {
    return null;
  }

  return (
    <>
      <div className="attachment-display">
        {attachments.map((attachment) => (
          <div key={attachment.id} className="attachment-item">
            {attachment.fileType === 'image' ? (
              <div
                className="attachment-image-wrapper"
                onClick={() => setFullscreenImage(attachment.storageUrl)}
              >
                <img
                  ref={(el) => {
                    if (el && observerRef.current) {
                      observerRef.current.observe(el);
                    }
                  }}
                  data-src={attachment.thumbnailUrl || attachment.storageUrl}
                  alt={attachment.fileName}
                  className="attachment-image"
                  crossOrigin="anonymous"
                />
                <div className="attachment-overlay">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path
                      d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>
            ) : (
              <a
                href={attachment.storageUrl}
                download={attachment.fileName}
                className="attachment-file"
                target="_blank"
                rel="noopener noreferrer"
              >
                <div className="attachment-file-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path
                      d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <span className="attachment-file-name">{attachment.fileName}</span>
              </a>
            )}
          </div>
        ))}
      </div>

      {/* Fullscreen image viewer */}
      {fullscreenImage && (
        <div className="fullscreen-overlay" onClick={() => setFullscreenImage(null)}>
          <div className="fullscreen-content">
            <img src={fullscreenImage} alt="Full size" className="fullscreen-image" crossOrigin="anonymous" />
            <button className="fullscreen-close" onClick={() => setFullscreenImage(null)}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path d="M18 6L6 18M6 6l12 12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      )}

      <style jsx>{`
        .attachment-display {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 8px;
        }

        .attachment-item {
          flex-shrink: 0;
        }

        .attachment-image-wrapper {
          position: relative;
          cursor: pointer;
          border-radius: 6px;
          overflow: hidden;
          background: #f5f5f5;
          transition: transform 0.2s, box-shadow 0.2s;
          width: 80px;
          height: 80px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .attachment-image-wrapper:hover {
          transform: scale(1.05);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        }

        .attachment-image {
          display: block;
          max-width: 80px;
          max-height: 80px;
          width: auto;
          height: auto;
          object-fit: cover;
        }

        .attachment-overlay {
          position: absolute;
          top: 4px;
          right: 4px;
          width: 24px;
          height: 24px;
          background: rgba(0, 0, 0, 0.6);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.2s;
          color: white;
        }

        .attachment-image-wrapper:hover .attachment-overlay {
          opacity: 1;
        }

        .attachment-file {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 10px;
          background: #f8f9fa;
          border: 1px solid #e0e0e0;
          border-radius: 6px;
          text-decoration: none;
          color: inherit;
          transition: all 0.2s;
          font-size: 12px;
          max-width: 150px;
        }

        .attachment-file:hover {
          background: #e9ecef;
          border-color: #007bff;
        }

        .attachment-file-icon {
          flex-shrink: 0;
          color: #666;
        }

        .attachment-file-name {
          flex: 1;
          min-width: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          font-weight: 500;
        }

        .fullscreen-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.9);
          z-index: 10000;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: zoom-out;
        }

        .fullscreen-content {
          position: relative;
          max-width: 90vw;
          max-height: 90vh;
        }

        .fullscreen-image {
          max-width: 90vw;
          max-height: 90vh;
          object-fit: contain;
        }

        .fullscreen-close {
          position: absolute;
          top: -40px;
          right: 0;
          width: 40px;
          height: 40px;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.3);
          border-radius: 50%;
          color: white;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s;
        }

        .fullscreen-close:hover {
          background: rgba(255, 255, 255, 0.2);
        }
      `}</style>
    </>
  );
}
