import { useParams, useSearchParams } from '@remix-run/react';
import { useEffect, useState } from 'react';

/**
 * WebContainer Connect Route
 * This route handles WebContainer preview connections when opened in a new tab
 * It establishes a connection with the parent editor window
 */
export default function WebContainerConnect() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    // Get the preview URL from query params
    const previewUrl = searchParams.get('url');
    
    if (!previewUrl) {
      setStatus('error');
      setErrorMessage('No preview URL provided');
      return;
    }

    console.log('[WebContainer Connect] Connecting to:', previewUrl);
    console.log('[WebContainer Connect] Session ID:', id);

    // Try to establish connection with the editor window
    // This is a simplified version - WebContainer's actual connection is more complex
    const connectToEditor = async () => {
      try {
        // Check if we can access the preview URL
        const response = await fetch(previewUrl, { 
          method: 'HEAD',
          mode: 'no-cors' // WebContainer URLs may have CORS restrictions
        });
        
        // If we get here, redirect to the preview
        window.location.href = previewUrl;
      } catch (error) {
        console.error('[WebContainer Connect] Connection failed:', error);
        setStatus('error');
        setErrorMessage('Failed to connect to preview. The preview may have been closed or the session expired.');
      }
    };

    connectToEditor();
  }, [id, searchParams]);

  return (
    <div className="min-h-screen bg-bolt-elements-background-depth-1 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-bolt-elements-background-depth-2 rounded-lg p-8 text-center">
        {status === 'connecting' && (
          <>
            <div className="i-svg-spinners:90-ring-with-bg text-4xl mx-auto mb-4 text-bolt-elements-textPrimary" />
            <h1 className="text-xl font-semibold text-bolt-elements-textPrimary mb-2">
              Connecting to Preview
            </h1>
            <p className="text-bolt-elements-textSecondary">
              Establishing connection with your project...
            </p>
          </>
        )}
        
        {status === 'connected' && (
          <>
            <div className="i-ph:check-circle text-4xl mx-auto mb-4 text-green-500" />
            <h1 className="text-xl font-semibold text-bolt-elements-textPrimary mb-2">
              Connected!
            </h1>
            <p className="text-bolt-elements-textSecondary">
              Redirecting to preview...
            </p>
          </>
        )}
        
        {status === 'error' && (
          <>
            <div className="i-ph:warning-circle text-4xl mx-auto mb-4 text-red-500" />
            <h1 className="text-xl font-semibold text-bolt-elements-textPrimary mb-2">
              Preview Not Available in New Tab
            </h1>
            <p className="text-bolt-elements-textSecondary mb-4">
              {errorMessage || 'WebContainer previews require a connection to the editor window.'}
            </p>
            <div className="space-y-3">
              <div className="bg-bolt-elements-background-depth-3 rounded-md p-4 text-left">
                <p className="text-sm text-bolt-elements-textSecondary mb-2">
                  <strong className="text-bolt-elements-textPrimary">Why this happens:</strong>
                </p>
                <ul className="text-sm text-bolt-elements-textSecondary space-y-1 list-disc list-inside">
                  <li>WebContainer runs in your browser's memory</li>
                  <li>Preview URLs need a connection to the editor tab</li>
                  <li>Opening in a new tab breaks this connection</li>
                </ul>
              </div>
              <div className="bg-bolt-elements-background-depth-3 rounded-md p-4 text-left">
                <p className="text-sm text-bolt-elements-textSecondary mb-2">
                  <strong className="text-bolt-elements-textPrimary">To view your preview:</strong>
                </p>
                <ul className="text-sm text-bolt-elements-textSecondary space-y-1 list-disc list-inside">
                  <li>Return to the editor tab</li>
                  <li>View the preview in the embedded iframe</li>
                  <li>Or deploy your project to get a permanent URL</li>
                </ul>
              </div>
              <button
                onClick={() => window.close()}
                className="w-full px-4 py-2 bg-bolt-elements-button-primary-background hover:bg-bolt-elements-button-primary-backgroundHover text-bolt-elements-button-primary-text rounded-md transition-colors"
              >
                Close This Tab
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
