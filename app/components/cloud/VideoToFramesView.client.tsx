/**
 * VideoToFramesView — Extract frames from videos using FFmpeg.wasm
 * Runs entirely in the browser, no server processing needed
 */
import { useRef, useState } from 'react';
import { classNames } from '~/utils/classNames';
import { LandingPageGenerator } from './LandingPageGenerator.client';

interface ExtractedFrame {
  name: string;
  dataUrl: string;
  size: number;
}

export function VideoToFramesView() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [progress, setProgress] = useState<string>('');
  const [frames, setFrames] = useState<ExtractedFrame[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'first-last' | 'interval'>('first-last');
  const [intervalSeconds, setIntervalSeconds] = useState<number>(1);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size (max 50MB for browser processing)
    if (file.size > 50 * 1024 * 1024) {
      setError('Video file too large. Maximum size is 50MB.');
      return;
    }

    setVideoFile(file);
    setError(null);
    setFrames([]);

    // Create preview
    const url = URL.createObjectURL(file);
    setVideoPreview(url);
  };

  const extractFrames = async () => {
    if (!videoFile) return;

    setExtracting(true);
    setError(null);
    setProgress('Loading FFmpeg...');
    setFrames([]);

    try {
      // Dynamically import FFmpeg.wasm
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const { fetchFile } = await import('@ffmpeg/util');

      const ffmpeg = new FFmpeg();

      // Load FFmpeg with proper ESM build
      setProgress('Loading FFmpeg...');
      
      try {
        await ffmpeg.load({
          coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.js',
          wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.wasm',
        });
      } catch (loadError) {
        console.error('[VIDEO-TO-FRAMES] FFmpeg load error:', loadError);
        throw new Error('Failed to load FFmpeg. Please check your internet connection and try again.');
      }

      setProgress('Processing video...');

      // Write video file to FFmpeg virtual filesystem
      await ffmpeg.writeFile('input.mp4', await fetchFile(videoFile));

      let extractedFrames: ExtractedFrame[] = [];

      if (mode === 'first-last') {
        setProgress('Extracting first and last frames...');

        // Extract first frame
        await ffmpeg.exec(['-i', 'input.mp4', '-vf', 'select=eq(n\\,0)', '-q:v', '3', 'first.png']);

        // Extract last frame
        await ffmpeg.exec(['-sseof', '-1', '-i', 'input.mp4', '-update', '1', 'last.png']);

        // Read extracted frames
        const firstData = await ffmpeg.readFile('first.png');
        const lastData = await ffmpeg.readFile('last.png');

        const firstBlob = new Blob([firstData], { type: 'image/png' });
        const lastBlob = new Blob([lastData], { type: 'image/png' });

        extractedFrames = [
          {
            name: 'first_frame.png',
            dataUrl: URL.createObjectURL(firstBlob),
            size: firstBlob.size,
          },
          {
            name: 'last_frame.png',
            dataUrl: URL.createObjectURL(lastBlob),
            size: lastBlob.size,
          },
        ];
      } else {
        // Interval mode
        const fps = 1 / intervalSeconds;
        setProgress(`Extracting frames (1 every ${intervalSeconds}s)...`);

        await ffmpeg.exec([
          '-i',
          'input.mp4',
          '-vf',
          `fps=${fps}`,
          '-q:v',
          '3',
          'frame_%04d.png',
        ]);

        // Read all extracted frames
        const files = await ffmpeg.listDir('/');
        const frameFiles = files.filter((f: any) => f.name.startsWith('frame_') && f.name.endsWith('.png'));

        for (const file of frameFiles) {
          const data = await ffmpeg.readFile(file.name);
          const blob = new Blob([data], { type: 'image/png' });
          extractedFrames.push({
            name: file.name,
            dataUrl: URL.createObjectURL(blob),
            size: blob.size,
          });
        }
      }

      setFrames(extractedFrames);
      setProgress(`✓ Extracted ${extractedFrames.length} frame${extractedFrames.length > 1 ? 's' : ''}`);

      // Auto-clear success message after 3 seconds
      setTimeout(() => setProgress(''), 3000);
    } catch (err: any) {
      console.error('[VIDEO-TO-FRAMES] Error:', err);
      setError(err.message || 'Failed to extract frames');
    } finally {
      setExtracting(false);
    }
  };

  const downloadFrame = (frame: ExtractedFrame) => {
    const a = document.createElement('a');
    a.href = frame.dataUrl;
    a.download = frame.name;
    a.click();
  };

  const downloadAllFrames = async () => {
    if (frames.length === 0) return;

    setProgress('Creating zip file...');

    try {
      // Dynamically import JSZip
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();

      // Add all frames to zip
      for (let i = 0; i < frames.length; i++) {
        const frame = frames[i];
        setProgress(`Adding frame ${i + 1}/${frames.length} to zip...`);

        // Fetch the blob data from the data URL
        const response = await fetch(frame.dataUrl);
        const blob = await response.blob();

        // Add to zip with original filename
        zip.file(frame.name, blob);
      }

      setProgress('Generating zip file...');

      // Generate zip file
      const zipBlob = await zip.generateAsync({ type: 'blob' });

      // Download zip file
      const a = document.createElement('a');
      const url = URL.createObjectURL(zipBlob);
      a.href = url;
      a.download = `frames_${Date.now()}.zip`;
      a.click();
      URL.revokeObjectURL(url);

      setProgress('✓ Zip file downloaded');
      setTimeout(() => setProgress(''), 3000);
    } catch (error) {
      console.error('[VIDEO-TO-FRAMES] Zip error:', error);
      setError('Failed to create zip file');
    }
  };

  const clearAll = () => {
    setVideoFile(null);
    setVideoPreview(null);
    setFrames([]);
    setError(null);
    setProgress('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-bolt-elements-background-depth-1">
      {/* Header */}
      <div className="flex items-start justify-between px-5 pt-4 pb-3 flex-shrink-0">
        <div>
          <h2 className="text-base font-semibold text-bolt-elements-textPrimary">Video to Frames</h2>
          <p className="text-xs text-bolt-elements-textTertiary mt-0.5">
            Extract frames from videos using FFmpeg.wasm (runs in browser)
          </p>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-5 pb-5">
        {!videoFile ? (
          /* Upload Section */
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="w-16 h-16 rounded-2xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor flex items-center justify-center">
              <div className="i-ph:film-strip text-2xl text-bolt-elements-textTertiary" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-bolt-elements-textPrimary">Upload a video</p>
              <p className="text-xs text-bolt-elements-textTertiary mt-1">Max 50MB • MP4, MOV, AVI, WebM</p>
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text hover:bg-bolt-elements-button-primary-backgroundHover transition-colors"
            >
              <div className="i-ph:upload-simple text-sm" />
              Choose Video
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={handleVideoUpload}
            />
          </div>
        ) : (
          /* Video Preview & Extraction */
          <div className="flex flex-col gap-4">
            {/* Video Preview */}
            <div className="rounded-xl overflow-hidden border border-bolt-elements-borderColor bg-bolt-elements-background-depth-2">
              <video
                src={videoPreview || ''}
                controls
                className="w-full max-h-96 object-contain"
              />
              <div className="px-4 py-3 border-t border-bolt-elements-borderColor">
                <p className="text-sm font-medium text-bolt-elements-textPrimary">{videoFile.name}</p>
                <p className="text-xs text-bolt-elements-textTertiary mt-0.5">
                  {(videoFile.size / (1024 * 1024)).toFixed(2)} MB
                </p>
              </div>
            </div>

            {/* Extraction Settings */}
            <div className="rounded-xl border border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 p-4">
              <h3 className="text-sm font-semibold text-bolt-elements-textPrimary mb-3">Extraction Mode</h3>

              {/* Mode Selector */}
              <div className="flex gap-2 mb-4">
                <button
                  onClick={() => setMode('first-last')}
                  className={classNames(
                    'flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors border',
                    mode === 'first-last'
                      ? 'bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text border-bolt-elements-button-primary-background'
                      : 'bg-transparent text-bolt-elements-textSecondary border-bolt-elements-borderColor hover:border-bolt-elements-borderColorActive'
                  )}
                >
                  First & Last
                </button>
                <button
                  onClick={() => setMode('interval')}
                  className={classNames(
                    'flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors border',
                    mode === 'interval'
                      ? 'bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text border-bolt-elements-button-primary-background'
                      : 'bg-transparent text-bolt-elements-textSecondary border-bolt-elements-borderColor hover:border-bolt-elements-borderColorActive'
                  )}
                >
                  Interval
                </button>
              </div>

              {/* Interval Settings */}
              {mode === 'interval' && (
                <div className="mb-4">
                  <label className="text-xs font-medium text-bolt-elements-textSecondary block mb-2">
                    Extract 1 frame every:
                  </label>
                  <div className="flex gap-2">
                    {[1, 2, 5, 10].map((sec) => (
                      <button
                        key={sec}
                        onClick={() => setIntervalSeconds(sec)}
                        className={classNames(
                          'flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors border',
                          intervalSeconds === sec
                            ? 'bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text border-bolt-elements-button-primary-background'
                            : 'bg-transparent text-bolt-elements-textSecondary border-bolt-elements-borderColor hover:border-bolt-elements-borderColorActive'
                        )}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Extract Button */}
              <button
                onClick={extractFrames}
                disabled={extracting}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-bolt-elements-button-primary-background text-bolt-elements-button-primary-text hover:bg-bolt-elements-button-primary-backgroundHover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {extracting ? (
                  <>
                    <div className="i-ph:spinner-gap animate-spin text-sm" />
                    Extracting...
                  </>
                ) : (
                  <>
                    <div className="i-ph:scissors text-sm" />
                    Extract Frames
                  </>
                )}
              </button>

              {/* Progress/Error Messages */}
              {(progress || error) && (
                <div className="mt-3">
                  {error && (
                    <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-sm text-red-400">
                      {error}
                    </div>
                  )}
                  {progress && !error && (
                    <div className="px-3 py-2 rounded-lg bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor text-sm text-bolt-elements-textPrimary flex items-center gap-2">
                      {extracting && <div className="i-ph:spinner-gap animate-spin text-sm" />}
                      {progress}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Extracted Frames */}
            {frames.length > 0 && (
              <>
                <div className="rounded-xl border border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-bolt-elements-textPrimary">
                      Extracted Frames ({frames.length})
                    </h3>
                    <button
                      onClick={downloadAllFrames}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-bolt-elements-background-depth-1 border border-bolt-elements-borderColor text-bolt-elements-textPrimary hover:bg-bolt-elements-item-backgroundActive transition-colors"
                    >
                      <div className="i-ph:download-simple text-xs" />
                      Download All
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                    {frames.map((frame, index) => (
                      <div
                        key={index}
                        className="group relative rounded-lg overflow-hidden border border-bolt-elements-borderColor bg-bolt-elements-background-depth-3 hover:border-bolt-elements-borderColorActive transition-colors"
                      >
                        <img
                          src={frame.dataUrl}
                          alt={frame.name}
                          className="w-full aspect-video object-cover"
                        />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <button
                            onClick={() => downloadFrame(frame)}
                            className="p-2 rounded-lg bg-white/20 hover:bg-white/30 transition-colors"
                            title="Download"
                          >
                            <div className="i-ph:download-simple text-white text-lg" />
                          </button>
                        </div>
                        <div className="px-2 py-1.5 border-t border-bolt-elements-borderColor">
                          <p className="text-[10px] text-bolt-elements-textTertiary truncate">{frame.name}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Landing Page Generator */}
                <div className="rounded-xl border border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 overflow-hidden">
                  <LandingPageGenerator 
                    frameCount={frames.length}
                    framePath="/assets"
                  />
                </div>
              </>
            )}

            {/* Clear Button */}
            <button
              onClick={clearAll}
              className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary hover:border-bolt-elements-borderColorActive transition-colors"
            >
              <div className="i-ph:x text-sm" />
              Clear & Upload New Video
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
