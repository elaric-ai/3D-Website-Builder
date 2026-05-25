import { useEffect, useRef, useState } from 'react';
import { useParams } from '@remix-run/react';

/**
 * Preview Proxy Route
 * Opens WebContainer preview in a new tab without CORS/COEP restrictions
 * Uses server-side proxy to bypass WebContainer limitations
 */
export default function PreviewProxy() {
  const { port } = useParams();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [proxiedUrl, setProxiedUrl] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    // Try to get URL from localStorage first (fallback)
    const storedUrl = localStorage.getItem(`preview-url-${port}`);
    if (storedUrl) {
      console.log('[Preview Proxy] Using stored URL:', storedUrl);
      setPreviewUrl(storedUrl);
      // Use the WebContainer URL directly - no proxy needed
      setProxiedUrl(storedUrl);
      setIsLoading(false);
      return;
    }

    // Get the WebContainer preview URL from the opener window
    if (window.opener && !window.opener.closed) {
      try {
        // Request preview URL from parent window
        window.opener.postMessage({
          type: 'REQUEST_PREVIEW_URL',
          port: port
        }, '*');

        // Listen for response
        const handleMessage = (event: MessageEvent) => {
          if (event.data?.type === 'PREVIEW_URL_RESPONSE' && event.data.port === port) {
            const url = event.data.url;
            console.log('[Preview Proxy] Received URL:', url);
            setPreviewUrl(url);
            // Store for future use
            localStorage.setItem(`preview-url-${port}`, url);
            // Use the WebContainer URL directly
            setProxiedUrl(url);
            setIsLoading(false);
          }
        };

        window.addEventListener('message', handleMessage);

        // Timeout after 5 seconds
        const timeout = setTimeout(() => {
          if (!previewUrl) {
            setError('Failed to connect to editor. Please ensure the editor tab is still open.');
            setIsLoading(false);
          }
        }, 5000);

        return () => {
          window.removeEventListener('message', handleMessage);
          clearTimeout(timeout);
        };
      } catch (err) {
        console.error('[Preview Proxy] Error:', err);
        setError('Failed to establish connection with editor.');
        setIsLoading(false);
      }
    } else {
      setError('Editor window not found. Please open this from the editor.');
      setIsLoading(false);
    }
  }, [port, previewUrl]);

  // Handle iframe load
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const handleLoad = () => {
      console.log('[Preview Proxy] Iframe loaded successfully');
      console.log('[Preview Proxy] Running with relaxed sandbox permissions!');
    };

    const handleError = () => {
      console.error('[Preview Proxy] Iframe failed to load');
      setError('Failed to load preview. The server may have stopped.');
    };

    iframe.addEventListener('load', handleLoad);
    iframe.addEventListener('error', handleError);

    return () => {
      iframe.removeEventListener('load', handleLoad);
      iframe.removeEventListener('error', handleError);
    };
  }, [proxiedUrl]);

  return (
    <div className="w-full h-screen flex flex-col bg-bolt-elements-background-depth-1">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 bg-bolt-elements-background-depth-2 border-b border-bolt-elements-borderColor">
        <div className="flex items-center gap-3">
          <div className="i-ph:monitor text-xl text-bolt-elements-textPrimary" />
          <span className="text-sm font-medium text-bolt-elements-textPrimary">
            Preview - Port {port}
          </span>
          <span className="px-2 py-0.5 text-xs bg-blue-500/20 text-blue-400 rounded">
            Relaxed Sandbox
          </span>
        </div>
        <div className="flex items-center gap-2">
          {previewUrl && (
            <>
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1 text-xs bg-bolt-elements-button-secondary-background hover:bg-bolt-elements-button-secondary-backgroundHover text-bolt-elements-button-secondary-text rounded transition-colors"
                title="Open WebContainer URL (with restrictions)"
              >
                Direct Link
              </a>
              <button
                onClick={() => {
                  const iframe = iframeRef.current;
                  if (iframe) {
                    iframe.src = iframe.src;
                  }
                }}
                className="p-1 hover:bg-bolt-elements-background-depth-3 rounded transition-colors"
                title="Reload"
              >
                <div className="i-ph:arrow-clockwise text-lg text-bolt-elements-textSecondary" />
              </button>
            </>
          )}
          <button
            onClick={() => window.close()}
            className="p-1 hover:bg-bolt-elements-background-depth-3 rounded transition-colors"
            title="Close"
          >
            <div className="i-ph:x text-lg text-bolt-elements-textSecondary" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 relative">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-bolt-elements-background-depth-1">
            <div className="text-center">
              <div className="i-svg-spinners:90-ring-with-bg text-4xl mx-auto mb-4 text-bolt-elements-textPrimary" />
              <p className="text-bolt-elements-textSecondary">
                Connecting to preview...
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-bolt-elements-background-depth-1">
            <div className="max-w-md text-center p-6">
              <div className="i-ph:warning-circle text-4xl mx-auto mb-4 text-red-500" />
              <h2 className="text-lg font-semibold text-bolt-elements-textPrimary mb-2">
                Connection Error
              </h2>
              <p className="text-bolt-elements-textSecondary mb-4">
                {error}
              </p>
              <button
                onClick={() => window.close()}
                className="px-4 py-2 bg-bolt-elements-button-primary-background hover:bg-bolt-elements-button-primary-backgroundHover text-bolt-elements-button-primary-text rounded transition-colors"
              >
                Close Window
              </button>
            </div>
          </div>
        )}

        {proxiedUrl && !error && (
          <iframe
            ref={iframeRef}
            src={previewUrl}
            className="w-full h-full border-none"
            sandbox="allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-presentation allow-same-origin allow-scripts allow-downloads allow-top-navigation allow-top-navigation-by-user-activation"
            allow="accelerometer; camera; encrypted-media; geolocation; gyroscope; microphone; midi; payment; usb; xr-spatial-tracking; clipboard-read; clipboard-write; cross-origin-isolated"
          />
        )}
      </div>
    </div>
  );
}
