/**
 * AssetsView — Upload images & generate with Gemini 2.5 Flash Image
 * Layout matches the reference: full-width grid, toolbar at top, generate prompt at bottom.
 */
import { useEffect, useRef, useState } from 'react';
import { classNames } from '~/utils/classNames';

interface Asset {
  id: string;
  name: string;
  url: string;
  thumbnail_url?: string;
  mime_type: string;
  file_size?: number;
  width?: number;
  height?: number;
  source: 'upload' | 'generated';
  prompt?: string;
  created_at: string;
}

type Tab = 'gallery' | 'generate';

export function AssetsView() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('gallery');
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  useEffect(() => {
    fetchAssets();
  }, []);

  const fetchAssets = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/assets?type=image'); // Only fetch images
      if (res.ok) {
        const data = await res.json() as { assets: Asset[] };
        setAssets(data.assets || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    const totalFiles = files.length;
    let uploadedCount = 0;
    let failedCount = 0;

    try {
      for (const file of Array.from(files)) {
        setUploadStatus(`Uploading ${uploadedCount + 1}/${totalFiles}...`);
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/assets/upload', { method: 'POST', body: fd });
        const data = await res.json() as { success?: boolean; error?: string };
        if (res.ok && data.success) {
          uploadedCount++;
        } else {
          failedCount++;
        }
      }

      // Refresh the assets list from API to ensure sync
      await fetchAssets();

      // Show success message
      if (uploadedCount > 0) {
        setUploadStatus(`✓ ${uploadedCount} image${uploadedCount > 1 ? 's' : ''} uploaded successfully`);
      }
      if (failedCount > 0) {
        setUploadStatus(`⚠ ${failedCount} upload${failedCount > 1 ? 's' : ''} failed`);
      }
    } catch (error) {
      setUploadStatus('✗ Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      // Clear status after 3 seconds
      setTimeout(() => setUploadStatus(null), 3000);
    }
  };

  const handleDelete = async (id: string) => {
    if (deleteConfirm !== id) {
      setDeleteConfirm(id);
      setTimeout(() => setDeleteConfirm(null), 3000);
      return;
    }
    await fetch('/api/assets', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    setAssets((prev) => prev.filter((a) => a.id !== id));
    if (selectedAsset?.id === id) setSelectedAsset(null);
    setDeleteConfirm(null);
  };

  const onGenerated = (asset: Asset) => {
    setAssets((prev) => [asset, ...prev]);
    setTab('gallery');
  };

  const filtered = assets.filter(
    (a) =>
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      (a.prompt?.toLowerCase().includes(search.toLowerCase()) ?? false)
  );

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-bolt-elements-background-depth-1">
      {/* ── Top header ── */}
      <div className="flex items-start justify-between px-5 pt-4 pb-3 flex-shrink-0">
        <div>
          <h2 className="text-base font-semibold text-bolt-elements-textPrimary">Assets</h2>
          <p className="text-xs text-bolt-elements-textTertiary mt-0.5">
            Upload or generate images — available across all your projects
          </p>
        </div>
        {/* Gallery / Generate toggle */}
        <div className="flex items-center gap-1 bg-bolt-elements-background-depth-3 rounded-lg p-1">
          <button
            onClick={() => setTab('gallery')}
            className={classNames(
              'px-3 py-1 rounded-md text-sm font-medium transition-colors',
              tab === 'gallery'
                ? 'bg-bolt-elements-background-depth-1 text-bolt-elements-textPrimary shadow-sm'
                : 'bg-bolt-elements-background-depth-2 text-bolt-elements-textTertiary hover:text-bolt-elements-textSecondary'
            )}
          >
            Gallery
          </button>
          <button
            onClick={() => setTab('generate')}
            className={classNames(
              'px-3 py-1 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5',
              tab === 'generate'
                ? 'bg-bolt-elements-background-depth-1 text-bolt-elements-textPrimary shadow-sm'
                : 'bg-bolt-elements-background-depth-2 text-bolt-elements-textTertiary hover:text-bolt-elements-textSecondary'
            )}
          >
            <div className="i-ph:sparkle text-xs" />
            Generate
          </button>
        </div>
      </div>

      {tab === 'gallery' ? (
        <>
          {/* Search + Upload toolbar */}
          <div className="flex items-center gap-3 px-5 pb-3 flex-shrink-0">
            <div className="relative flex-1">
              <div className="i-ph:magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-bolt-elements-textTertiary text-sm" />
              <input
                type="text"
                placeholder="Search assets..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor rounded-lg text-sm text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary focus:outline-none focus:border-bolt-elements-borderColorActive transition-colors"
              />
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor text-bolt-elements-textPrimary hover:bg-bolt-elements-item-backgroundActive transition-colors disabled:opacity-50 flex-shrink-0"
            >
              {uploading ? (
                <div className="i-ph:spinner-gap animate-spin text-sm" />
              ) : (
                <div className="i-ph:upload-simple text-sm" />
              )}
              Upload
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => handleUpload(e.target.files)}
            />
          </div>

          {/* Upload status toast */}
          {uploadStatus && (
            <div className="px-5 pb-3 flex-shrink-0">
              <div className="px-4 py-2 rounded-lg bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor text-sm text-bolt-elements-textPrimary flex items-center gap-2">
                {uploading && <div className="i-ph:spinner-gap animate-spin text-sm" />}
                {uploadStatus}
              </div>
            </div>
          )}

          {/* ── Image grid ── */}
          <div className="flex-1 overflow-y-auto px-5 pb-5">
            {loading ? (
              <div className="flex items-center justify-center h-full">
                <div className="flex items-center gap-2 text-bolt-elements-textTertiary text-sm">
                  <div className="i-ph:spinner-gap animate-spin text-lg" />
                  Loading...
                </div>
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState onUpload={() => fileInputRef.current?.click()} onGenerate={() => setTab('generate')} />
            ) : (
              <div
                className="grid gap-3"
                style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}
              >
                {filtered.map((asset) => (
                  <AssetCard
                    key={asset.id}
                    asset={asset}
                    selected={selectedAsset?.id === asset.id}
                    deleteConfirm={deleteConfirm === asset.id}
                    onSelect={() => setSelectedAsset(selectedAsset?.id === asset.id ? null : asset)}
                    onDelete={() => handleDelete(asset.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <GenerateTab onGenerated={onGenerated} />
      )}

      {/* ── Asset detail overlay (bottom sheet style) ── */}
      {selectedAsset && tab === 'gallery' && (
        <AssetDetail
          asset={selectedAsset}
          deleteConfirm={deleteConfirm === selectedAsset.id}
          onClose={() => setSelectedAsset(null)}
          onDelete={() => handleDelete(selectedAsset.id)}
        />
      )}
    </div>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────

function EmptyState({ onUpload, onGenerate }: { onUpload: () => void; onGenerate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 py-16">
      <div className="w-16 h-16 rounded-2xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor flex items-center justify-center">
        <div className="i-ph:image text-2xl text-bolt-elements-textTertiary" />
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-bolt-elements-textPrimary">No images yet</p>
        <p className="text-xs text-bolt-elements-textTertiary mt-1">Upload an image or generate one</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={onUpload}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor text-bolt-elements-textPrimary hover:bg-bolt-elements-item-backgroundActive transition-colors"
        >
          <div className="i-ph:upload-simple text-sm" />
          Upload
        </button>
        <button
          onClick={onGenerate}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text hover:bg-bolt-elements-button-primary-backgroundHover transition-colors"
        >
          <div className="i-ph:sparkle text-sm" />
          Generate
        </button>
      </div>
    </div>
  );
}

// ─── Asset Card ──────────────────────────────────────────────────────────────

function AssetCard({
  asset, selected, deleteConfirm, onSelect, onDelete,
}: {
  asset: Asset;
  selected: boolean;
  deleteConfirm: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      onClick={onSelect}
      className={classNames(
        'group relative rounded-xl overflow-hidden border cursor-pointer transition-all bg-bolt-elements-background-depth-2',
        selected
          ? 'border-bolt-elements-borderColorActive ring-1 ring-bolt-elements-borderColorActive'
          : 'border-bolt-elements-borderColor hover:border-bolt-elements-borderColorActive'
      )}
    >
      {/* Image */}
      <div className="aspect-square overflow-hidden bg-bolt-elements-background-depth-3">
        <img
          src={asset.url.startsWith('data:') ? asset.url : `/api/proxy-image?url=${encodeURIComponent(asset.thumbnail_url || asset.url)}`}
          alt={asset.name}
          className="w-full h-full object-cover transition-transform group-hover:scale-105"
          loading="lazy"
        />
      </div>

      {/* Info */}
      <div className="px-3 py-2">
        <p className="text-xs font-medium text-bolt-elements-textPrimary truncate">{asset.name}</p>
        <p className="text-[10px] text-bolt-elements-textTertiary mt-0.5 flex items-center gap-1">
          {asset.source === 'generated' ? (
            <><div className="i-ph:sparkle text-[10px]" /> Generate</>
          ) : (
            <><div className="i-ph:upload-simple text-[10px]" /> Upload</>
          )}
        </p>
      </div>

      {/* Delete button */}
      <button
        onClick={(e) => { e.stopPropagation(); onDelete(); }}
        className={classNames(
          'absolute top-2 right-2 w-6 h-6 rounded-md flex items-center justify-center text-xs transition-all',
          deleteConfirm
            ? 'bg-red-500 text-white opacity-100'
            : 'bg-black/60 text-white opacity-0 group-hover:opacity-100'
        )}
        title={deleteConfirm ? 'Click again to confirm' : 'Delete'}
      >
        <div className={deleteConfirm ? 'i-ph:warning text-[10px]' : 'i-ph:trash text-[10px]'} />
      </button>
    </div>
  );
}

// ─── Asset Detail (bottom bar) ────────────────────────────────────────────────

function AssetDetail({
  asset, deleteConfirm, onClose, onDelete,
}: {
  asset: Asset;
  deleteConfirm: boolean;
  onClose: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex-shrink-0 border-t border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 px-5 py-3 flex items-center gap-4">
      {/* Thumbnail */}
      <div className="w-12 h-12 rounded-lg overflow-hidden border border-bolt-elements-borderColor flex-shrink-0">
        <img 
          src={asset.url.startsWith('data:') ? asset.url : `/api/proxy-image?url=${encodeURIComponent(asset.thumbnail_url || asset.url)}`} 
          alt={asset.name} 
          className="w-full h-full object-cover" 
        />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-bolt-elements-textPrimary truncate">{asset.name}</p>
        <p className="text-xs text-bolt-elements-textTertiary mt-0.5">
          {asset.source === 'generated' ? '✦ AI Generated' : '↑ Uploaded'}
          {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ''}
        </p>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={() => navigator.clipboard.writeText(asset.url)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-bolt-elements-textSecondary border border-bolt-elements-borderColor hover:text-bolt-elements-textPrimary hover:border-bolt-elements-borderColorActive transition-colors"
          style={{ background: 'transparent' }}
        >
          <div className="i-ph:copy text-xs" /> Copy URL
        </button>
        <a
          href={asset.url}
          download={asset.name}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-bolt-elements-textSecondary border border-bolt-elements-borderColor hover:text-bolt-elements-textPrimary hover:border-bolt-elements-borderColorActive transition-colors"
          style={{ background: 'transparent' }}
        >
          <div className="i-ph:download-simple text-xs" /> Download
        </a>
        <button
          onClick={onDelete}
          className={classNames(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors border',
            deleteConfirm
              ? 'bg-red-500/10 text-red-400 border-red-500/30'
              : 'text-bolt-elements-textTertiary border-bolt-elements-borderColor hover:text-red-400 hover:border-red-500/30'
          )}
          style={{ background: deleteConfirm ? undefined : 'transparent' }}
        >
          <div className={deleteConfirm ? 'i-ph:warning text-xs' : 'i-ph:trash text-xs'} />
          {deleteConfirm ? 'Confirm' : 'Delete'}
        </button>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-bolt-elements-textTertiary hover:text-bolt-elements-textPrimary transition-colors"
          style={{ background: 'transparent' }}
        >
          <div className="i-ph:x text-sm" />
        </button>
      </div>
    </div>
  );
}

// ─── Generate Tab ─────────────────────────────────────────────────────────────

function GenerateTab({ onGenerated }: { onGenerated: (asset: Asset) => void }) {
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    setError(null);
    setPreview(null);

    try {
      const res = await fetch('/api/assets/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });

      const data = await res.json() as {
        images?: Array<{ data: string; mediaType: string }>;
        asset?: Asset;
        error?: string;
      };

      if (!res.ok || data.error) {
        setError(data.error || 'Generation failed');
        return;
      }

      if (!data.images?.length) {
        setError('No image generated. Try a more descriptive prompt.');
        return;
      }

      const img = data.images[0];
      setPreview(img.data); // Now this is a Cloudinary URL

      // Asset is already saved by the backend, just add to gallery
      if (data.asset) {
        onGenerated(data.asset);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to generate image');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Preview area */}
      <div className="flex-1 overflow-y-auto flex items-center justify-center p-8">
        {generating ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="w-14 h-14 rounded-full border-2 border-bolt-elements-borderColor border-t-bolt-elements-textPrimary animate-spin" />
            <p className="text-sm text-bolt-elements-textSecondary">Generating with Gemini 2.5 Flash...</p>
            <p className="text-xs text-bolt-elements-textTertiary">This may take 10–30 seconds</p>
          </div>
        ) : preview ? (
          <div className="flex flex-col items-center gap-4 w-full max-w-sm">
            <div className="rounded-xl overflow-hidden border border-bolt-elements-borderColor w-full">
              <img src={preview} alt="Generated" className="w-full object-contain" />
            </div>
            <p className="text-xs text-bolt-elements-textTertiary">✓ Saved to gallery</p>
            <button
              onClick={() => { setPreview(null); setPrompt(''); }}
              className="text-sm text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors"
            >
              Generate another →
            </button>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-3 max-w-xs text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
              <div className="i-ph:warning text-xl text-red-400" />
            </div>
            <p className="text-sm text-red-400">{error}</p>
            <button onClick={() => setError(null)} className="px-3 py-1.5 rounded-lg bg-black/40 hover:bg-black/60 text-xs text-red-400 hover:text-red-300 transition-all border border-red-500/30 hover:border-red-500/50">
              Try again
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 max-w-sm text-center">
            <div className="w-16 h-16 rounded-2xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor flex items-center justify-center">
              <div className="i-ph:sparkle text-2xl text-bolt-elements-textSecondary" />
            </div>
            <div>
              <p className="text-sm font-medium text-bolt-elements-textPrimary">Generate with AI</p>
              <p className="text-xs text-bolt-elements-textTertiary mt-1">Powered by Google Gemini 2.5 Flash Image</p>
            </div>
            <div className="text-xs text-bolt-elements-textTertiary space-y-1">
              <p>"A minimalist hero background with soft gradients"</p>
              <p>"Product mockup on a clean white surface"</p>
            </div>
          </div>
        )}
      </div>

      {/* Prompt bar */}
      <div className="flex-shrink-0 border-t border-bolt-elements-borderColor px-5 py-4 bg-bolt-elements-background-depth-2">
        <div className="flex gap-3">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleGenerate(); }}
            placeholder="Describe the image to generate..."
            className="flex-1 px-4 py-2.5 bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor rounded-lg text-sm text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary focus:outline-none focus:border-bolt-elements-borderColorActive transition-colors"
          />
          <button
            onClick={handleGenerate}
            disabled={!prompt.trim() || generating}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-slate-800 border border-bolt-elements-borderColor text-bolt-elements-textPrimary hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
          >
            {generating ? <div className="i-ph:spinner-gap animate-spin text-sm" /> : <div className="i-ph:sparkle text-sm" />}
            {generating ? 'Generating...' : 'Generate'}
          </button>
        </div>
      </div>
    </div>
  );
}
