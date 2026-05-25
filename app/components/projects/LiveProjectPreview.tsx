/**
 * Live Project Preview Component
 * Renders a live iframe preview of the project's HTML
 * Uses Intersection Observer for lazy loading to reduce database load
 */

import { useEffect, useRef, useState } from 'react';

interface LiveProjectPreviewProps {
  projectId: string;
  className?: string;
}

export function LiveProjectPreview({ projectId, className = '' }: LiveProjectPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(false);

  // Intersection Observer for lazy loading
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !isVisible) {
            console.log('[LivePreview] Thumbnail visible, loading project:', projectId);
            setIsVisible(true);
          }
        });
      },
      {
        rootMargin: '50px', // Start loading 50px before visible
        threshold: 0.1,
      }
    );

    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, [projectId, isVisible]);

  // Load project files when visible
  useEffect(() => {
    if (!isVisible) return;

    let mounted = true;

    async function loadAndRenderProject() {
      try {
        setIsLoading(true);
        setError(false);

        // Fetch project files
        const response = await fetch(`/api/project/files?projectId=${projectId}`);
        if (!response.ok) {
          throw new Error('Failed to load project files');
        }

        const data = await response.json() as { files?: any };
        const { files } = data;
        if (!files || !mounted) return;

        // Find index.html
        const indexHtml =
          files['/index.html'] ||
          files['index.html'] ||
          files['./index.html'] ||
          Object.entries(files).find(([p, f]: [string, any]) => 
            f?.type === 'file' && p.endsWith('.html')
          )?.[1];

        if (!indexHtml || indexHtml.type !== 'file' || !indexHtml.content) {
          setError(true);
          return;
        }

        let html = indexHtml.content;

        // Inject CSS to hide scrollbars
        const hideScrollbarCSS = `<style>
          html, body {
            overflow: hidden !important;
            margin: 0;
            padding: 0;
          }
          * {
            scrollbar-width: none !important; /* Firefox */
            -ms-overflow-style: none !important; /* IE/Edge */
          }
          *::-webkit-scrollbar {
            display: none !important; /* Chrome/Safari */
          }
        </style>`;
        
        html = html.includes('</head>')
          ? html.replace('</head>', `${hideScrollbarCSS}\n</head>`)
          : hideScrollbarCSS + '\n' + html;

        // Inject CSS files
        for (const [path, file] of Object.entries(files)) {
          const f = file as any;
          if (f.type !== 'file' || !f.content) continue;
          if (path.endsWith('.css') && !path.includes('node_modules')) {
            const tag = `<style>\n${f.content}\n</style>`;
            html = html.includes('</head>')
              ? html.replace('</head>', `${tag}\n</head>`)
              : tag + '\n' + html;
          }
        }

        // Inject JS files
        for (const [path, file] of Object.entries(files)) {
          const f = file as any;
          if (f.type !== 'file' || !f.content) continue;
          if (path.endsWith('.js') && !path.includes('node_modules')) {
            const tag = `<script>\n${f.content}\n</script>`;
            html = html.includes('</body>')
              ? html.replace('</body>', `${tag}\n</body>`)
              : html + '\n' + tag;
          }
        }

        if (!mounted) return;

        // Revoke previous blob URL
        if (blobUrlRef.current) {
          URL.revokeObjectURL(blobUrlRef.current);
        }

        // Create blob URL
        const blob = new Blob([html], { type: 'text/html' });
        const blobUrl = URL.createObjectURL(blob);
        blobUrlRef.current = blobUrl;

        if (iframeRef.current && mounted) {
          iframeRef.current.src = blobUrl;
        }

        setIsLoading(false);
      } catch (err) {
        console.error('[LiveProjectPreview] Error:', err);
        if (mounted) {
          setError(true);
          setIsLoading(false);
        }
      }
    }

    loadAndRenderProject();

    return () => {
      mounted = false;
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [projectId, isVisible]);

  if (error) {
    return (
      <div ref={containerRef} className={`flex items-center justify-center bg-bolt-elements-background-depth-3 ${className}`}>
        <div className="text-bolt-elements-textTertiary">
          <div className="i-ph:image text-4xl" />
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {(!isVisible || isLoading) && (
        <div className="absolute inset-0 flex items-center justify-center bg-bolt-elements-background-depth-3">
          <div className="text-bolt-elements-textTertiary">
            {isLoading ? (
              <div className="i-ph:spinner animate-spin text-2xl" />
            ) : (
              <div className="i-ph:image text-4xl" />
            )}
          </div>
        </div>
      )}
      {isVisible && (
        <iframe
          ref={iframeRef}
          className="w-full h-full border-0"
          title={`Project ${projectId} preview`}
          sandbox="allow-scripts allow-same-origin"
          style={{ 
            pointerEvents: 'none', // Disable interaction in thumbnail
            overflow: 'hidden' // Hide scrollbars
          }}
        />
      )}
    </div>
  );
}