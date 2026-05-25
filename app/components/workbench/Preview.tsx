import { useStore } from '@nanostores/react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { workbenchStore } from '~/lib/stores/workbench-factory';
import { MatrixLoader } from './MatrixLoader';

export const Preview = memo(() => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [activePreviewIndex, setActivePreviewIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const hasSelectedPreview = useRef(false);
  const previews = useStore(workbenchStore.previews);
  const activePreview = previews[activePreviewIndex];
  const currentView = useStore(workbenchStore.currentView);

  const [url, setUrl] = useState('');
  const [iframeUrl, setIframeUrl] = useState<string | undefined>();

  useEffect(() => {
    if (!activePreview) {
      setUrl('');
      setIframeUrl(undefined);
      setIsLoading(false);

      return;
    }

    const { baseUrl } = activePreview;

    setUrl(baseUrl);
    setIframeUrl(baseUrl);
    setIsLoading(true); // Show loader when URL changes
  }, [activePreview, iframeUrl]);

  // Capture thumbnail by sending message to iframe to capture itself
  const captureThumbnail = useCallback(async () => {
    const iframe = iframeRef.current;
    if (!iframe || !iframe.contentWindow) return;

    try {
      console.log('[Preview] Starting thumbnail capture via iframe messaging...');
      
      // Get project ID from URL
      const pathParts = window.location.pathname.split('/');
      const chatIndex = pathParts.indexOf('chat');
      const projectId = chatIndex !== -1 && pathParts[chatIndex + 1] ? pathParts[chatIndex + 1] : null;
      
      if (!projectId) {
        console.log('[Preview] No project ID found in URL:', window.location.pathname);
        return;
      }

      console.log('[Preview] Capturing thumbnail for project:', projectId);

      // Wait for content to render
      await new Promise(resolve => setTimeout(resolve, 3000));

      // Request iframe to capture itself
      return new Promise<void>((resolve) => {
        let timeoutId: NodeJS.Timeout;
        
        const handleMessage = async (event: MessageEvent) => {
          if (event.data?.type === 'THUMBNAIL_CAPTURED') {
            clearTimeout(timeoutId);
            window.removeEventListener('message', handleMessage);
            
            const thumbnailData = event.data.thumbnail;
            console.log('[Preview] Received thumbnail from iframe, size:', thumbnailData?.length || 0);

            if (!thumbnailData) {
              console.error('[Preview] No thumbnail data received');
              resolve();
              return;
            }

            // Send to API
            try {
              const response = await fetch('/api/projects/thumbnail', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  projectId,
                  thumbnail: thumbnailData
                }),
              });

              if (response.ok) {
                console.log('[Preview] Thumbnail saved successfully');
              } else {
                const errorText = await response.text();
                console.error('[Preview] Thumbnail API error:', response.status, errorText);
              }
            } catch (error) {
              console.error('[Preview] Failed to save thumbnail:', error);
            }
            
            resolve();
          }
        };

        // Set up message listener
        window.addEventListener('message', handleMessage);

        // Send capture request to iframe
        try {
          iframe.contentWindow!.postMessage({
            type: 'CAPTURE_THUMBNAIL',
            width: 1200,
            height: 675
          }, '*');
          console.log('[Preview] Sent capture request to iframe');
        } catch (error) {
          console.error('[Preview] Failed to send capture request:', error);
          window.removeEventListener('message', handleMessage);
          resolve();
          return;
        }

        // Timeout after 10 seconds
        timeoutId = setTimeout(() => {
          console.log('[Preview] Thumbnail capture timed out');
          window.removeEventListener('message', handleMessage);
          resolve();
        }, 10000);
      });

    } catch (error) {
      console.error('[Preview] Failed to capture thumbnail:', error);
    }
  }, []);
  
  // Hide loader when iframe loads
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const handleLoad = () => {
      console.log('[Preview] Iframe loaded, starting thumbnail capture...');
      // Small delay to ensure content is rendered
      setTimeout(() => {
        setIsLoading(false);
        // Capture thumbnail after content loads
        captureThumbnail();
      }, 1000); // Increased delay for better content loading
    };

    iframe.addEventListener('load', handleLoad);

    return () => {
      iframe.removeEventListener('load', handleLoad);
    };
  }, [iframeUrl, captureThumbnail]);

  // Listen for navigation messages from iframe
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      // Handle image proxy requests from iframe
      if (event.data?.type === 'PROXY_IMAGE_REQUEST') {
        const { requestId, url } = event.data;
        try {
          const response = await fetch(`/api/proxy-image?url=${encodeURIComponent(url)}`);
          if (response.ok) {
            const blob = await response.blob();
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = reader.result as string;
              const iframe = iframeRef.current;
              if (iframe && iframe.contentWindow) {
                iframe.contentWindow.postMessage({
                  type: 'PROXY_IMAGE_RESPONSE',
                  requestId,
                  dataUrl
                }, '*');
              }
            };
            reader.readAsDataURL(blob);
          }
        } catch (error) {
          console.error('[Preview] Image proxy error:', error);
        }
        return;
      }

      if (event.data?.type === 'BOLT_NAVIGATE_TO_SOURCE') {
        const { file, line } = event.data.payload;
        
        if (!file || !line) {
          return;
        }

        console.log('[Preview] Navigate to source:', { file, line });

        // The file path from React's _debugSource is already the full WebContainer path
        // like "/home/project/src/App.jsx", which matches what's in the files store
        const normalizedPath = file;

        console.log('[Preview] Opening file:', normalizedPath, 'at line:', line);

        // Check if file exists in the workbench
        const files = workbenchStore.files.get();
        const fileExists = normalizedPath in files;
        
        console.log('[Preview] File exists in workbench:', fileExists);

        if (!fileExists) {
          console.warn('[Preview] File not found in workbench:', normalizedPath);
          console.log('[Preview] Available files:', Object.keys(files));
          return;
        }

        // Open the file in the editor
        workbenchStore.setSelectedFile(normalizedPath);
        
        // Switch to code view so user can see the file
        workbenchStore.currentView.set('code');
        
        console.log('[Preview] File opened successfully:', normalizedPath);
        
        // TODO: Scroll to the specific line
        // This would require extending the editor store to support line navigation
      }
      
      // Handle element selection in design mode
      if (event.data?.type === 'BOLT_ELEMENT_SELECTED') {
        const elementData = event.data.payload;
        console.log('[Preview] Element selected:', elementData);
        
        // Pass to workbench store
        workbenchStore.setSelectedElement(elementData);
        workbenchStore.setShowDesignPanel(true);
      }
    };

    window.addEventListener('message', handleMessage);
    
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [iframeRef]);

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex-1 relative overflow-hidden rounded-3xl">
        {activePreview ? (
          <>
            <iframe ref={iframeRef} className="border-none w-full h-full bg-white rounded-3xl pointer-events-auto" src={iframeUrl} />
            <MatrixLoader isLoading={isLoading} />
          </>
        ) : (
          <div className="relative w-full h-full bg-black rounded-3xl">
            <MatrixLoader isLoading={true} />
          </div>
        )}
      </div>
    </div>
  );
});
