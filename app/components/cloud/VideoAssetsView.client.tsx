/**
 * VideoAssetsView — Generate videos with Google Veo 3.1 Lite
 * Uses async job + polling pattern for video generation
 */
import { useEffect, useRef, useState } from 'react';
import { classNames } from '~/utils/classNames';

interface VideoAsset {
  id: string;
  name: string;
  url: string;
  thumbnail_url?: string;
  mime_type: string;
  file_size?: number;
  width?: number;
  height?: number;
  duration?: number;
  source: 'upload' | 'generated';
  prompt?: string;
  created_at: string;
}

type Tab = 'gallery' | 'generate';

export function VideoAssetsView() {
  const [videos, setVideos] = useState<VideoAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('gallery');
  const [search, setSearch] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<VideoAsset | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  useEffect(() => {
    fetchVideos();
  }, []);

  const fetchVideos = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/videos');
      if (res.ok) {
        const data = await res.json() as { videos: VideoAsset[] };
        setVideos(data.videos || []);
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

      // Refresh the videos list from API to ensure sync
      await fetchVideos();

      // Show success message
      if (uploadedCount > 0) {
        setUploadStatus(`✓ ${uploadedCount} video${uploadedCount > 1 ? 's' : ''} uploaded successfully`);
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
    await fetch('/api/videos', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    setVideos((prev) => prev.filter((v) => v.id !== id));
    if (selectedVideo?.id === id) setSelectedVideo(null);
    setDeleteConfirm(null);
  };

  const onGenerated = (video: VideoAsset) => {
    setVideos((prev) => [video, ...prev]);
    setTab('gallery');
  };

  const filtered = videos.filter(
    (v) =>
      v.name.toLowerCase().includes(search.toLowerCase()) ||
      (v.prompt?.toLowerCase().includes(search.toLowerCase()) ?? false)
  );

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-bolt-elements-background-depth-1">
      {/* Top header */}
      <div className="flex items-start justify-between px-5 pt-4 pb-3 flex-shrink-0">
        <div>
          <h2 className="text-base font-semibold text-bolt-elements-textPrimary">Video Assets</h2>
          <p className="text-xs text-bolt-elements-textTertiary mt-0.5">
            Generate AI videos — available across all your projects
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
          {/* Search toolbar */}
          <div className="flex items-center gap-3 px-5 pb-3 flex-shrink-0">
            <div className="relative flex-1">
              <div className="i-ph:magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-bolt-elements-textTertiary text-sm" />
              <input
                type="text"
                placeholder="Search videos..."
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
              accept="video/*"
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

          {/* Video grid */}
          <div className="flex-1 overflow-y-auto px-5 pb-5">
            {loading ? (
              <div className="flex items-center justify-center h-full">
                <div className="flex items-center gap-2 text-bolt-elements-textTertiary text-sm">
                  <div className="i-ph:spinner-gap animate-spin text-lg" />
                  Loading...
                </div>
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState onGenerate={() => setTab('generate')} />
            ) : (
              <div
                className="grid gap-3"
                style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}
              >
                {filtered.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    selected={selectedVideo?.id === video.id}
                    deleteConfirm={deleteConfirm === video.id}
                    onSelect={() => setSelectedVideo(selectedVideo?.id === video.id ? null : video)}
                    onDelete={() => handleDelete(video.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <GenerateTab onGenerated={onGenerated} />
      )}

      {/* Video detail overlay */}
      {selectedVideo && tab === 'gallery' && (
        <VideoDetail
          video={selectedVideo}
          deleteConfirm={deleteConfirm === selectedVideo.id}
          onClose={() => setSelectedVideo(null)}
          onDelete={() => handleDelete(selectedVideo.id)}
        />
      )}
    </div>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────

function EmptyState({ onGenerate }: { onGenerate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 py-16">
      <div className="w-16 h-16 rounded-2xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor flex items-center justify-center">
        <div className="i-ph:video text-2xl text-bolt-elements-textTertiary" />
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-bolt-elements-textPrimary">No videos yet</p>
        <p className="text-xs text-bolt-elements-textTertiary mt-1">Generate your first AI video</p>
      </div>
      <button
        onClick={onGenerate}
        className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text hover:bg-bolt-elements-button-primary-backgroundHover transition-colors"
      >
        <div className="i-ph:sparkle text-sm" />
        Generate Video
      </button>
    </div>
  );
}

// ─── Video Card ──────────────────────────────────────────────────────────────

function VideoCard({
  video, selected, deleteConfirm, onSelect, onDelete,
}: {
  video: VideoAsset;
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
      {/* Video thumbnail */}
      <div className="aspect-video overflow-hidden bg-bolt-elements-background-depth-3 relative">
        <video
          src={video.url}
          className="w-full h-full object-cover"
          preload="metadata"
        />
        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
          <div className="i-ph:play-circle-fill text-4xl text-white" />
        </div>
        {video.duration && (
          <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-white text-xs">
            {video.duration}s
          </div>
        )}
      </div>

      {/* Info */}
      <div className="px-3 py-2">
        <p className="text-xs font-medium text-bolt-elements-textPrimary truncate">{video.name}</p>
        <p className="text-[10px] text-bolt-elements-textTertiary mt-0.5 flex items-center gap-1">
          <div className="i-ph:sparkle text-[10px]" /> AI Generated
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

// ─── Video Detail ────────────────────────────────────────────────────────────

function VideoDetail({
  video, deleteConfirm, onClose, onDelete,
}: {
  video: VideoAsset;
  deleteConfirm: boolean;
  onClose: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex-shrink-0 border-t border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 px-5 py-3 flex items-center gap-4">
      {/* Thumbnail */}
      <div className="w-16 h-12 rounded-lg overflow-hidden border border-bolt-elements-borderColor flex-shrink-0">
        <video src={video.url} className="w-full h-full object-cover" preload="metadata" />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-bolt-elements-textPrimary truncate">{video.name}</p>
        <p className="text-xs text-bolt-elements-textTertiary mt-0.5">
          ✦ AI Generated
          {video.width && video.height ? ` · ${video.width}×${video.height}` : ''}
          {video.duration ? ` · ${video.duration}s` : ''}
        </p>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={() => navigator.clipboard.writeText(video.url)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-bolt-elements-textSecondary border border-bolt-elements-borderColor hover:text-bolt-elements-textPrimary hover:border-bolt-elements-borderColorActive transition-colors"
          style={{ background: 'transparent' }}
        >
          <div className="i-ph:copy text-xs" /> Copy URL
        </button>
        <a
          href={video.url}
          download={video.name}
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

function GenerateTab({ onGenerated }: { onGenerated: (video: VideoAsset) => void }) {
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<string>('');
  const [startFrame, setStartFrame] = useState<File | null>(null);
  const [endFrame, setEndFrame] = useState<File | null>(null);
  const [startFramePreview, setStartFramePreview] = useState<string | null>(null);
  const [endFramePreview, setEndFramePreview] = useState<string | null>(null);
  const [duration, setDuration] = useState<number>(4);
  const [resolution, setResolution] = useState<string>('1280x720');
  const [muteAudio, setMuteAudio] = useState<boolean>(true); // Default to muted for cost savings

  const handleStartFrameUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      setStartFrame(file);
      const reader = new FileReader();
      reader.onload = (e) => setStartFramePreview(e.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleEndFrameUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      setEndFrame(file);
      const reader = new FileReader();
      reader.onload = (e) => setEndFramePreview(e.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || generating) return;
    if (!startFrame || !endFrame) {
      setError('Please upload both start and end frames');
      return;
    }

    setGenerating(true);
    setError(null);
    setPreview(null);
    setProgress('Submitting request...');

    try {
      const formData = new FormData();
      formData.append('prompt', prompt);
      formData.append('startFrame', startFrame);
      formData.append('endFrame', endFrame);
      formData.append('duration', duration.toString());
      formData.append('resolution', resolution);
      formData.append('muteAudio', muteAudio.toString());

      const res = await fetch('/api/videos/generate-frames', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json() as {
        video?: { url: string };
        asset?: VideoAsset;
        error?: string;
      };

      if (!res.ok || data.error) {
        setError(data.error || 'Generation failed');
        return;
      }

      if (!data.video?.url) {
        setError('No video generated. Try a more descriptive prompt.');
        return;
      }

      setPreview(data.video.url);

      // Asset is already saved by the backend
      if (data.asset) {
        onGenerated(data.asset);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to generate video');
    } finally {
      setGenerating(false);
      setProgress('');
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Preview area */}
      <div className="flex-1 overflow-y-auto flex items-center justify-center p-8">
        {generating ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="w-14 h-14 rounded-full border-2 border-bolt-elements-borderColor border-t-bolt-elements-textPrimary animate-spin" />
            <p className="text-sm text-bolt-elements-textSecondary">Generating with Google Veo 3.1 Lite...</p>
            <p className="text-xs text-bolt-elements-textTertiary">{progress || 'This may take 30–90 seconds'}</p>
          </div>
        ) : preview ? (
          <div className="flex flex-col items-center gap-4 w-full max-w-2xl">
            <div className="rounded-xl overflow-hidden border border-bolt-elements-borderColor w-full">
              <video src={preview} controls className="w-full" />
            </div>
            <p className="text-xs text-bolt-elements-textTertiary">✓ Saved to gallery</p>
            <button
              onClick={() => { 
                setPreview(null); 
                setPrompt(''); 
                setStartFrame(null);
                setEndFrame(null);
                setStartFramePreview(null);
                setEndFramePreview(null);
              }}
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
          <div className="flex flex-col items-center gap-6 max-w-2xl w-full">
            {/* Frame Upload Section */}
            <div className="w-full grid grid-cols-2 gap-4">
              {/* Start Frame */}
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-bolt-elements-textPrimary flex items-center gap-2">
                  <div className="i-ph:image text-base" />
                  Start Frame
                </label>
                <label className="relative aspect-video rounded-xl border-2 border-dashed border-bolt-elements-borderColor hover:border-bolt-elements-borderColorActive transition-colors cursor-pointer overflow-hidden bg-bolt-elements-background-depth-3">
                  {startFramePreview ? (
                    <img src={startFramePreview} alt="Start frame" className="w-full h-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                      <div className="i-ph:upload-simple text-2xl text-bolt-elements-textTertiary" />
                      <span className="text-xs text-bolt-elements-textTertiary">Upload start frame</span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleStartFrameUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* End Frame */}
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-bolt-elements-textPrimary flex items-center gap-2">
                  <div className="i-ph:image text-base" />
                  End Frame
                </label>
                <label className="relative aspect-video rounded-xl border-2 border-dashed border-bolt-elements-borderColor hover:border-bolt-elements-borderColorActive transition-colors cursor-pointer overflow-hidden bg-bolt-elements-background-depth-3">
                  {endFramePreview ? (
                    <img src={endFramePreview} alt="End frame" className="w-full h-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                      <div className="i-ph:upload-simple text-2xl text-bolt-elements-textTertiary" />
                      <span className="text-xs text-bolt-elements-textTertiary">Upload end frame</span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleEndFrameUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Settings Section */}
            <div className="w-full flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                {/* Duration Selector */}
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium text-bolt-elements-textPrimary flex items-center gap-2">
                    <div className="i-ph:clock text-base" />
                    Duration
                  </label>
                  <div className="flex gap-2">
                    {[4, 6, 8].map((dur) => (
                      <button
                        key={dur}
                        onClick={() => setDuration(dur)}
                        className={classNames(
                          'flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors border',
                          duration === dur
                            ? 'bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text border-bolt-elements-button-primary-background'
                            : 'bg-bolt-elements-background-depth-2 text-bolt-elements-textSecondary border-bolt-elements-borderColor hover:border-bolt-elements-borderColorActive'
                        )}
                        style={{ background: duration === dur ? undefined : 'transparent' }}
                      >
                        {dur}s
                      </button>
                    ))}
                  </div>
                </div>

                {/* Resolution Selector */}
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium text-bolt-elements-textPrimary flex items-center gap-2">
                    <div className="i-ph:monitor text-base" />
                    Resolution
                  </label>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor text-bolt-elements-textPrimary focus:outline-none focus:border-bolt-elements-borderColorActive transition-colors"
                    style={{ background: 'transparent' }}
                  >
                    <option value="1280x720">720p (1280x720)</option>
                    <option value="1920x1080">1080p (1920x1080)</option>
                    <option value="854x480">480p (854x480)</option>
                  </select>
                </div>
              </div>

              {/* Audio Toggle */}
              <label className="flex items-center gap-3 px-4 py-3 rounded-lg border border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 cursor-pointer hover:border-bolt-elements-borderColorActive transition-colors">
                <input
                  type="checkbox"
                  checked={muteAudio}
                  onChange={(e) => setMuteAudio(e.target.checked)}
                  className="w-4 h-4 rounded border-bolt-elements-borderColor text-bolt-elements-button-primary-background focus:ring-2 focus:ring-bolt-elements-button-primary-background"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <div className="i-ph:speaker-x text-base text-bolt-elements-textPrimary" />
                    <span className="text-sm font-medium text-bolt-elements-textPrimary">Mute audio</span>
                    <span className="text-xs px-1.5 py-0.5 rounded bg-green-500/10 text-green-400 border border-green-500/20">Lower cost</span>
                  </div>
                  <p className="text-xs text-bolt-elements-textTertiary mt-0.5">Generate silent video to reduce generation costs</p>
                </div>
              </label>
            </div>

            {/* Arrow indicator */}
            {startFramePreview && endFramePreview && (
              <div className="flex items-center gap-2 text-bolt-elements-textTertiary">
                <div className="i-ph:arrow-right text-xl" />
                <span className="text-xs">AI will create {duration}s transition at {resolution}</span>
              </div>
            )}

            {/* Instructions */}
            <div className="text-center">
              <p className="text-sm font-medium text-bolt-elements-textPrimary">Keyframe Video Generation</p>
              <p className="text-xs text-bolt-elements-textTertiary mt-1">Upload start and end frames, AI creates the motion between them</p>
            </div>

            <div className="text-xs text-bolt-elements-textTertiary space-y-1 text-center">
              <p>"A flower blooming from bud to full bloom"</p>
              <p>"Day transitioning to night over a city"</p>
              <p>"Object moving from left to right"</p>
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
            placeholder="Describe the transition between frames..."
            className="flex-1 px-4 py-2.5 bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor rounded-lg text-sm text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary focus:outline-none focus:border-bolt-elements-borderColorActive transition-colors"
          />
          <button
            onClick={handleGenerate}
            disabled={!prompt.trim() || !startFrame || !endFrame || generating}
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
