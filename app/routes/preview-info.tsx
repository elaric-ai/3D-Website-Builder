import { Link } from '@remix-run/react';

/**
 * Information page about WebContainer preview limitations
 */
export default function PreviewInfo() {
  return (
    <div className="min-h-screen bg-bolt-elements-background-depth-1 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full bg-bolt-elements-background-depth-2 rounded-lg p-8">
        <div className="text-center mb-6">
          <div className="i-ph:info text-5xl mx-auto mb-4 text-blue-500" />
          <h1 className="text-2xl font-bold text-bolt-elements-textPrimary mb-2">
            About WebContainer Previews
          </h1>
        </div>

        <div className="space-y-6 text-bolt-elements-textSecondary">
          <section>
            <h2 className="text-lg font-semibold text-bolt-elements-textPrimary mb-3">
              How WebContainer Works
            </h2>
            <p className="mb-2">
              WebContainer is a browser-based runtime that runs Node.js entirely in your browser's memory. 
              This means your development environment runs locally without needing a remote server.
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>No server-side infrastructure required</li>
              <li>Instant startup and fast performance</li>
              <li>Complete privacy - your code never leaves your browser</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-bolt-elements-textPrimary mb-3">
              Preview Limitations
            </h2>
            <p className="mb-2">
              Because WebContainer runs in your browser, preview URLs have some limitations:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Preview URLs require a connection to the editor tab</li>
              <li>Opening previews in new tabs may not work properly</li>
              <li>Preview URLs are temporary and only work while the editor is open</li>
              <li>Previews cannot be shared with others</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-bolt-elements-textPrimary mb-3">
              Recommended Workflow
            </h2>
            <div className="bg-bolt-elements-background-depth-3 rounded-md p-4 space-y-3">
              <div>
                <h3 className="font-medium text-bolt-elements-textPrimary mb-1">
                  For Development:
                </h3>
                <p className="text-sm">
                  Use the embedded preview iframe in the editor. This provides the best experience 
                  with full functionality and instant updates.
                </p>
              </div>
              <div>
                <h3 className="font-medium text-bolt-elements-textPrimary mb-1">
                  For Sharing:
                </h3>
                <p className="text-sm">
                  Deploy your project to get a permanent, shareable URL. Use the Deploy button 
                  to publish to platforms like Vercel, Netlify, or Cloudflare Pages.
                </p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-bolt-elements-textPrimary mb-3">
              Need a Permanent URL?
            </h2>
            <p className="mb-3">
              Deploy your project to get a permanent URL that works anywhere:
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="px-3 py-1 bg-bolt-elements-background-depth-3 rounded-md text-sm">
                Vercel
              </span>
              <span className="px-3 py-1 bg-bolt-elements-background-depth-3 rounded-md text-sm">
                Netlify
              </span>
              <span className="px-3 py-1 bg-bolt-elements-background-depth-3 rounded-md text-sm">
                Cloudflare Pages
              </span>
              <span className="px-3 py-1 bg-bolt-elements-background-depth-3 rounded-md text-sm">
                Render
              </span>
            </div>
          </section>

          <div className="pt-4 border-t border-bolt-elements-borderColor">
            <Link
              to="/"
              className="block w-full text-center px-4 py-2 bg-bolt-elements-button-primary-background hover:bg-bolt-elements-button-primary-backgroundHover text-bolt-elements-button-primary-text rounded-md transition-colors"
            >
              Back to Editor
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
