/**
 * Simple iframe preview like CodePen
 * Uses Blob URL to render HTML with full external resource access
 */

import { useEffect, useRef, useState } from 'react';
import { useStore } from '@nanostores/react';
import { filesStore } from '~/lib/stores/files';
import { ElementInspector } from './ElementInspector';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { isMobile } from '~/utils/mobile';
import { MatrixLoader } from './MatrixLoader';

interface PreviewProps {
  files: Record<string, { type: 'file' | 'folder'; content?: string; isBinary?: boolean }>;
  onPreviewReady?: () => void;
  enableInspector?: boolean;
}

export function IframePreview({ files, onPreviewReady, enableInspector = false }: PreviewProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleElementSelected = (elementData: any) => {
    console.log('[IframePreview] Element selected:', elementData);
    workbenchStore.setSelectedElement(elementData);
  };

  useEffect(() => {
    try {
      // Find index.html — check both /index.html and index.html
      const indexHtml =
        files['/index.html'] ||
        files['index.html'] ||
        files['./index.html'] ||
        // fallback: find any .html file
        Object.entries(files).find(([p, f]) => f?.type === 'file' && p.endsWith('.html'))?.[1];

      if (!indexHtml || indexHtml.type !== 'file' || !indexHtml.content) {
        setError('No index.html found');
        return;
      }

      let html = indexHtml.content;

      // Inject separate CSS files as <style> tags before </head>
      for (const [path, file] of Object.entries(files)) {
        if (file.type !== 'file' || !file.content) continue;
        if (path.endsWith('.css') && !path.includes('node_modules')) {
          const tag = `<style>\n${file.content}\n</style>`;
          html = html.includes('</head>')
            ? html.replace('</head>', `${tag}\n</head>`)
            : tag + '\n' + html;
        }
      }

      // Inject separate JS files as <script> tags before </body>
      for (const [path, file] of Object.entries(files)) {
        if (file.type !== 'file' || !file.content) continue;
        if (path.endsWith('.js') && !path.includes('node_modules')) {
          const tag = `<script>\n${file.content}\n</script>`;
          html = html.includes('</body>')
            ? html.replace('</body>', `${tag}\n</body>`)
            : html + '\n' + tag;
        }
      }

      // Revoke previous blob URL
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }

      // Create a Blob URL — this gives the iframe a real origin
      // so external resources (video, images, fonts) load without CORS issues
      const blob = new Blob([html], { type: 'text/html' });
      const blobUrl = URL.createObjectURL(blob);
      blobUrlRef.current = blobUrl;

      if (iframeRef.current) {
        iframeRef.current.src = blobUrl;
      }

      setError(null);
      setIsReady(true);
      
      // Auto-switch to preview tab when HTML blob is detected and ready
      workbenchStore.currentView.set('preview');
      
      // On mobile, switch to workbench tab to show the preview
      if (isMobile()) {
        workbenchStore.mobileActiveTab.set('workbench');
      }
      
      setTimeout(() => onPreviewReady?.(), 200);

      console.log('[PREVIEW] Blob URL created, html length:', html.length, '- Auto-switched to preview tab');
    } catch (err) {
      console.error('[PREVIEW] Error:', err);
      setError(err instanceof Error ? err.message : 'Failed to prepare preview');
    }

    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [files]);

  if (error) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-bolt-elements-background-depth-1">
        <div className="text-center text-bolt-elements-textSecondary">
          <div className="text-lg mb-2 text-red-500">Preview Error</div>
          <div className="text-sm">{error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full relative">
      <MatrixLoader isLoading={!isReady} />
      <iframe
        ref={iframeRef}
        className="h-full w-full border-0"
        // NO sandbox at all — blob: URL is already isolated
        // NO allow-same-origin — avoids CSP conflicts with parent
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        title="Preview"
      />
      {isReady && null}
      {enableInspector && isReady && (
        <ElementInspector
          iframeRef={iframeRef}
          enabled={enableInspector}
          onElementSelected={handleElementSelected}
        />
      )}
    </div>
  );
}

/**
 * Wrapper that connects to the files store
 */
export function PreviewContainer() {
  const files = useStore(filesStore.files);
  const designMode = useStore(workbenchStore.designMode);
  const fileCount = Object.keys(files).filter((k) => files[k]?.type === 'file').length;

  if (fileCount === 0) {
    return (
      <div className="h-full w-full">
        <MatrixLoader isLoading={true} />
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      <IframePreview
        files={files}
        onPreviewReady={() => console.log('[PREVIEW] Ready with', fileCount, 'files')}
        enableInspector={designMode}
      />
    </div>
  );
}
