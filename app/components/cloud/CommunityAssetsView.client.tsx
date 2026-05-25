import { useEffect, useState } from 'react';
import type { Template } from '~/types/template';

export function CommunityAssetsView() {
  const [assets, setAssets] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<Template | null>(null);
  const [showCopyToast, setShowCopyToast] = useState(false);

  useEffect(() => {
    fetchCommunityAssets();
  }, []);

  const fetchCommunityAssets = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await fetch('/api/community-assets');
      if (!response.ok) {
        throw new Error('Failed to fetch community assets');
      }
      
      const data = await response.json();
      setAssets(data.assets || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load community assets');
      console.error('[COMMUNITY-ASSETS] Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPrompt = async (asset: Template) => {
    if (asset.prompt) {
      await navigator.clipboard.writeText(asset.prompt);
      setShowCopyToast(true);
      setTimeout(() => setShowCopyToast(false), 3000);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="i-ph:spinner text-4xl text-bolt-elements-textSecondary animate-spin mb-4" />
          <p className="text-bolt-elements-textSecondary">Loading community assets...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <div className="i-ph:warning-circle text-4xl text-red-500 mb-4" />
          <h3 className="text-lg font-semibold text-bolt-elements-textPrimary mb-2">Error</h3>
          <p className="text-bolt-elements-textSecondary mb-4">{error}</p>
          <button
            onClick={fetchCommunityAssets}
            className="px-4 py-2 bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text rounded-md hover:bg-bolt-elements-button-primary-backgroundHover transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (assets.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <div className="i-ph:puzzle-piece text-4xl text-bolt-elements-textTertiary mb-4" />
          <h3 className="text-lg font-semibold text-bolt-elements-textPrimary mb-2">No Community Assets</h3>
          <p className="text-bolt-elements-textSecondary">
            Community assets will appear here once they are created by admins.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto">
      <div className="p-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-bolt-elements-textPrimary mb-2">Community Assets</h2>
          <p className="text-bolt-elements-textSecondary">
            Reusable components and designs created by the community
          </p>
        </div>

        {/* Assets Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="group relative bg-bolt-elements-background-depth-2 rounded-lg overflow-hidden border border-bolt-elements-borderColor hover:border-bolt-elements-button-primary-background transition-all duration-300 hover:shadow-lg cursor-pointer"
              onClick={() => setSelectedAsset(asset)}
            >
              {/* Asset Image */}
              <div className="relative overflow-hidden bg-bolt-elements-background-depth-1 h-40">
                <img
                  src={asset.thumbnail_url}
                  alt={asset.title}
                  className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.style.display = 'none';
                    const parent = target.parentElement;
                    if (parent) {
                      parent.innerHTML = '<div class="w-full h-full flex items-center justify-center text-bolt-elements-textSecondary text-sm">Image not available</div>';
                    }
                  }}
                />
              </div>

              {/* Asset Info */}
              <div className="p-3">
                <h3 className="text-sm font-semibold text-bolt-elements-textPrimary truncate mb-1">
                  {asset.title}
                </h3>
                <p className="text-xs text-bolt-elements-textSecondary truncate mb-3">
                  {asset.category}
                </p>
                {asset.description && (
                  <p className="text-xs text-bolt-elements-textSecondary line-clamp-2 mb-3">
                    {asset.description}
                  </p>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCopyPrompt(asset);
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 bg-bolt-elements-background-depth-3 text-bolt-elements-textSecondary rounded hover:text-bolt-elements-textPrimary hover:bg-bolt-elements-background-depth-1 transition-all text-xs font-medium border border-bolt-elements-borderColor"
                  title="Copy asset prompt"
                >
                  <div className="i-ph:copy text-sm" />
                  Copy
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Asset Preview Modal */}
      {selectedAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setSelectedAsset(null)}
        >
          <div
            className="relative bg-bolt-elements-background-depth-2 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-bolt-elements-borderColor">
              <div>
                <h3 className="text-xl font-bold text-bolt-elements-textPrimary">
                  {selectedAsset.title}
                </h3>
                <p className="text-sm text-bolt-elements-textSecondary">
                  {selectedAsset.category}
                </p>
              </div>
              <button
                onClick={() => setSelectedAsset(null)}
                className="p-2 bg-black/20 rounded-lg text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary hover:bg-black/30 transition-all"
                title="Close"
              >
                <div className="i-ph:x text-2xl" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="overflow-y-auto flex-1">
              <img
                src={selectedAsset.thumbnail_url}
                alt={selectedAsset.title}
                className="w-full h-auto"
                loading="lazy"
              />

              {/* Asset Details */}
              <div className="p-6 space-y-4">
                {selectedAsset.description && (
                  <div>
                    <h4 className="text-sm font-semibold text-bolt-elements-textPrimary mb-2">
                      Description
                    </h4>
                    <p className="text-sm text-bolt-elements-textSecondary">
                      {selectedAsset.description}
                    </p>
                  </div>
                )}

                {selectedAsset.prompt && (
                  <div>
                    <h4 className="text-sm font-semibold text-bolt-elements-textPrimary mb-2 flex items-center gap-2">
                      <div className="i-ph:code text-lg" />
                      Prompt
                    </h4>
                    <div className="bg-bolt-elements-background-depth-1 rounded-lg p-4 max-h-48 overflow-y-auto">
                      <pre className="text-xs text-bolt-elements-textSecondary font-mono whitespace-pre-wrap leading-relaxed">
                        {selectedAsset.prompt}
                      </pre>
                    </div>
                  </div>
                )}

                {/* Action Button */}
                <button
                  onClick={() => {
                    handleCopyPrompt(selectedAsset);
                    setSelectedAsset(null);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text rounded-lg hover:bg-bolt-elements-button-primary-backgroundHover transition-all font-medium"
                >
                  <div className="i-ph:copy text-lg" />
                  Copy Prompt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {showCopyToast && (
        <div className="fixed bottom-8 right-8 z-50 bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-lg shadow-2xl p-4 flex items-center gap-3 animate-in slide-in-from-bottom-5">
          <div className="w-10 h-10 rounded-full bg-green-500/20 flex items-center justify-center">
            <div className="i-ph:check text-green-500 text-xl" />
          </div>
          <div>
            <p className="text-sm font-medium text-bolt-elements-textPrimary">
              Prompt copied!
            </p>
            <p className="text-xs text-bolt-elements-textSecondary">
              Paste it into your AI chat to get started
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
