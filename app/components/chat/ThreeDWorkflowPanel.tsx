/**
 * 3D Website Workflow Panel
 * Sequential pipeline: prompt → image → video → frames (grid) → build site
 * Frame URLs are extracted client-side and sent verbatim to the AI.
 */
import React, { useCallback, useRef } from 'react';
import { useStore } from '@nanostores/react';
import { workflow3dStore, updateWorkflow3D, resetWorkflow3D, clearWorkflow3DFromDB } from '~/lib/stores/workflow3d';
import type { Workflow3DState } from '~/lib/stores/workflow3d';
import { classNames } from '~/utils/classNames';
import { currentProjectId } from '~/lib/persistence';

interface ThreeDWorkflowPanelProps {
  onSendMessage: (message: string) => void;
  onCancel: () => void;
}

/**
 * Extract valid keywords from user prompt for Unsplash URLs
 * Removes special characters, numbers, and common stop words
 * Returns first 1-3 meaningful words
 */
function extractUnsplashKeywords(prompt: string): string {
  // Remove special characters and numbers, keep only letters and spaces
  const cleaned = prompt
    .replace(/[^a-zA-Z\s]/g, '')
    .trim()
    .toLowerCase();
  
  // Split into words and filter out common stop words
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from',
    'is', 'are', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
    'will', 'would', 'could', 'should', 'may', 'might', 'must', 'can',
    'me', 'my', 'you', 'your', 'we', 'our', 'it', 'its', 'this', 'that', 'these', 'those',
    'i', 'he', 'she', 'they', 'build', 'make', 'create', 'generate', 'website', 'site', 'page'
  ]);
  
  const words = cleaned
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word))
    .slice(0, 3); // Take first 3 meaningful words
  
  // If no meaningful words found, use first 2 words from original
  if (words.length === 0) {
    const fallback = cleaned.split(/\s+/).slice(0, 2).join(' ');
    return fallback || 'modern design';
  }
  
  return words.join(' ');
}

// ─── Step indicator ───────────────────────────────────────────────────────────

const STEPS = [
  { id: 1, label: 'Prompt Input',      sub: 'Website description' },
  { id: 2, label: 'Image Generation',  sub: 'Background image' },
  { id: 3, label: 'Video Animation',   sub: 'Animate / transition' },
  { id: 4, label: 'Frame Extraction',  sub: 'Scroll-driven sequence' },
  { id: 5, label: 'Your Images',       sub: 'Personal photos (optional)' },
  { id: 6, label: 'Website Ready',     sub: 'Preview in editor' },
];

function stepIndex(step: Workflow3DState['step']): number {
  switch (step) {
    case 'idle':
    case 'prompt':
    case 'asset-choice':
    case 'image-options':
    case 'uploading-image':  return 1;
    case 'generating-image': return 2;
    case 'video-options':
    case 'uploading-video':
    case 'generating-video': return 3;
    case 'frame-options':
    case 'extracting-frames':
    case 'frames-ready':     return 4;
    case 'personal-images':
    case 'building-site':    return 5;
    case 'done':             return 6;
    default:                 return 1;
  }
}

function StepIndicator({
  current,
  expandedStep,
  onStepClick,
}: {
  current: Workflow3DState['step'];
  expandedStep: number | null;
  onStepClick: (id: number) => void;
}) {
  const active = stepIndex(current);
  return (
    <div className="flex flex-col gap-0 mb-4">
      {STEPS.map((s, i) => {
        const done = s.id < active;
        const isActive = s.id === active;
        const isExpanded = expandedStep === s.id;
        return (
          <React.Fragment key={s.id}>
            <div
              onClick={() => done && onStepClick(s.id)}
              className={classNames('flex items-center gap-3 py-2 px-3 rounded-lg transition-colors', {
                'bg-green-500/10': isActive,
                'opacity-40': !done && !isActive,
                'cursor-pointer hover:bg-green-500/10 group': done,
                'bg-green-500/5 ring-1 ring-green-500/30': done && isExpanded,
              })}
            >
              <div className={classNames(
                'w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold flex-shrink-0',
                {
                  'bg-green-500 text-white': done,
                  'bg-green-500/20 border border-green-500 text-green-400': isActive,
                  'bg-bolt-elements-background-depth-3 text-bolt-elements-textSecondary border border-bolt-elements-borderColor': !done && !isActive,
                }
              )}>
                {done ? <span className="i-ph:check-bold text-sm" /> : s.id}
              </div>
              <div className="flex-1 min-w-0">
                <div className={classNames('text-sm font-semibold', {
                  'text-green-400': done || isActive,
                  'text-bolt-elements-textSecondary': !done && !isActive,
                })}>
                  {s.label}
                  {done && <span className="ml-2 text-xs font-normal text-green-500">Done</span>}
                  {isActive && <span className="ml-2 text-xs font-normal text-green-400 animate-pulse">●</span>}
                </div>
                <div className="text-xs text-bolt-elements-textSecondary truncate">{s.sub}</div>
              </div>
              {/* Expand/collapse chevron for done steps */}
              {done && (
                <span className={classNames(
                  'text-green-500/60 group-hover:text-green-400 transition-all flex-shrink-0 text-xs',
                  isExpanded ? 'i-ph:caret-up-bold' : 'i-ph:caret-down-bold',
                )} />
              )}
            </div>
            {i < STEPS.length - 1 && (
              <div
                className={classNames('w-0.5 h-4', {
                  'bg-green-500': done,
                  'bg-green-500/40': isActive,
                  'bg-bolt-elements-borderColor': !done && !isActive,
                })}
                style={{ marginLeft: '1.75rem' }}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ─── Step detail drawers (shown when a completed step is clicked) ─────────────

/** Small clickable image thumbnail used inside drawers */
function ClickableImage({ src, label }: { src: string; label?: string }) {
  const [lightbox, setLightbox] = React.useState(false);
  return (
    <>
      <div className="space-y-1">
        {label && <div className="text-[10px] text-bolt-elements-textTertiary">{label}</div>}
        <div className="relative group cursor-zoom-in" onClick={() => setLightbox(true)}>
          <img
            src={src}
            alt={label || 'Generated image'}
            className="w-full rounded-lg object-cover border border-bolt-elements-borderColor transition-opacity group-hover:opacity-80"
            style={{ maxHeight: '160px' }}
          />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="bg-black/60 rounded-full p-1.5 text-white">
              <span className="i-ph:arrows-out-bold text-sm" />
            </span>
          </div>
        </div>
      </div>
      {lightbox && <MediaLightbox type="image" src={src} onClose={() => setLightbox(false)} />}
    </>
  );
}

/** Small clickable video thumbnail used inside drawers */
function ClickableVideo({ src }: { src: string }) {
  const [lightbox, setLightbox] = React.useState(false);
  return (
    <>
      <div className="relative group cursor-pointer" onClick={() => setLightbox(true)}>
        <video
          src={src}
          muted
          playsInline
          className="w-full rounded-lg border border-bolt-elements-borderColor transition-opacity group-hover:opacity-80"
          style={{ maxHeight: '180px' }}
        />
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="bg-black/60 rounded-full p-2.5 text-white">
            <span className="i-ph:play-fill text-xl" />
          </span>
        </div>
      </div>
      {lightbox && <MediaLightbox type="video" src={src} onClose={() => setLightbox(false)} />}
    </>
  );
}

function StepDetailDrawer({ stepId, state }: { stepId: number; state: Workflow3DState }) {
  if (stepId === 1) {
    return (
      <div className="mb-4 mx-1 p-3 rounded-xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor space-y-1.5">
        <div className="text-xs font-semibold text-bolt-elements-textSecondary uppercase tracking-wide">Prompt</div>
        <p className="text-sm text-bolt-elements-textPrimary leading-relaxed">{state.userPrompt}</p>
      </div>
    );
  }

  if (stepId === 2) {
    const hasImages = state.image1Url || state.image2Url;
    if (!hasImages) return null;
    return (
      <div className="mb-4 mx-1 p-3 rounded-xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor space-y-3">
        <div className="text-xs font-semibold text-bolt-elements-textSecondary uppercase tracking-wide">
          Generated Image{state.image2Url ? 's' : ''}
          <span className="ml-2 normal-case font-normal text-bolt-elements-textTertiary">
            {state.imageMode === '2-frames' ? 'First + Last frame' : 'Single hero'}
          </span>
        </div>
        <div className={classNames('gap-2', state.image2Url ? 'grid grid-cols-2' : 'flex')}>
          {state.image1Url && (
            <ClickableImage src={state.image1Url} label={state.image2Url ? 'First frame' : undefined} />
          )}
          {state.image2Url && (
            <ClickableImage src={state.image2Url} label="Last frame" />
          )}
        </div>
        {state.enhancedImagePrompt1 && (
          <details className="group">
            <summary className="text-[10px] text-bolt-elements-textTertiary cursor-pointer hover:text-bolt-elements-textSecondary select-none">
              View prompt used
            </summary>
            <p className="mt-1 text-[10px] text-bolt-elements-textTertiary leading-relaxed italic">
              {state.enhancedImagePrompt1}
            </p>
          </details>
        )}
      </div>
    );
  }

  if (stepId === 3) {
    if (!state.videoUrl) return null;
    return (
      <div className="mb-4 mx-1 p-3 rounded-xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor space-y-3">
        <div className="text-xs font-semibold text-bolt-elements-textSecondary uppercase tracking-wide">
          Generated Video
          <span className="ml-2 normal-case font-normal text-bolt-elements-textTertiary">
            {state.videoMode === 'transition' ? 'Transition' : 'Animated'}{state.videoDuration ? ` · ${state.videoDuration}s` : ''}
          </span>
        </div>
        <ClickableVideo src={state.videoUrl} />
        {state.enhancedVideoPrompt && (
          <details className="group">
            <summary className="text-[10px] text-bolt-elements-textTertiary cursor-pointer hover:text-bolt-elements-textSecondary select-none">
              View prompt used
            </summary>
            <p className="mt-1 text-[10px] text-bolt-elements-textTertiary leading-relaxed italic">
              {state.enhancedVideoPrompt}
            </p>
          </details>
        )}
      </div>
    );
  }

  if (stepId === 4) {
    const frames = state.extractedFrameUrls;
    if (!frames || frames.length === 0) return null;
    return (
      <div className="mb-4 mx-1 p-3 rounded-xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor space-y-2">
        <div className="text-xs font-semibold text-bolt-elements-textSecondary uppercase tracking-wide">
          Extracted Frames
          <span className="ml-2 normal-case font-normal text-bolt-elements-textTertiary">{frames.length} frames</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5 max-h-40 overflow-y-auto pr-1">
          {frames.map((url, i) => (
            <div key={i} className="relative aspect-video rounded-md overflow-hidden border border-bolt-elements-borderColor bg-bolt-elements-background-depth-2 group">
              <img
                src={url}
                alt={`Frame ${i + 1}`}
                className="w-full h-full object-cover"
                loading="lazy"
              />
              <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[9px] text-center py-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                {i + 1}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}

// ─── Prompt enhancement ───────────────────────────────────────────────────────

function enhancePromptForImage(userPrompt: string, variant: 'first' | 'last' | 'single'): string {
  const hint =
    variant === 'first'  ? 'opening hero scene, wide establishing shot, cinematic depth of field' :
    variant === 'last'   ? 'dramatic closing scene, golden hour lighting, cinematic reveal' :
                           'hero background, cinematic, ultra-detailed, dramatic lighting';
  return `${userPrompt}, ${hint}, photorealistic, high resolution, professional photography, 16:9 aspect ratio, vibrant colors, sharp focus`;
}

function enhancePromptForVideo(userPrompt: string, mode: 'animate' | 'transition'): string {
  return mode === 'animate'
    ? `Cinematic slow parallax zoom over: ${userPrompt}. Subtle atmospheric motion, floating particles, god rays, smooth camera drift, 8 seconds, seamless loop, 16:9 landscape`
    : `Smooth cinematic morph transition between two keyframes of: ${userPrompt}. Seamless blend, atmospheric depth, flowing motion, 8 seconds, 16:9 landscape`;
}

// ─── API helpers ──────────────────────────────────────────────────────────────

async function generateImage(prompt: string): Promise<{ url: string; cost?: number }> {
  const res = await fetch('/api/assets/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  });
  if (!res.ok) throw new Error(((await res.json()) as any).error || 'Image generation failed');
  const data = await res.json() as any;
  const url = data.images?.[0]?.data || data.asset?.url;
  const cost = data.cost;
  
  if (cost) {
    console.log('[WORKFLOW] Image generation cost:', cost, 'credits');
  }
  
  return { url, cost };
}

async function generateAnimateVideo(prompt: string, imageUrl?: string, duration?: number): Promise<{ url: string; cost?: number }> {
  const res = await fetch('/api/videos/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, muteAudio: true, imageUrl, duration: duration || 4 }),
  });
  if (!res.ok) throw new Error(((await res.json()) as any).error || 'Video generation failed');
  const data = await res.json() as any;
  const url = data.video?.url || data.asset?.url;
  const cost = data.cost;
  
  if (cost) {
    console.log('[WORKFLOW] Video generation cost:', cost, 'credits');
  }
  
  return { url, cost };
}

async function generateTransitionVideo(prompt: string, img1: string, img2: string): Promise<{ url: string; cost?: number }> {
  const [b1, b2] = await Promise.all([fetch(img1).then(r => r.blob()), fetch(img2).then(r => r.blob())]);
  const fd = new FormData();
  fd.append('prompt', prompt);
  fd.append('startFrame', new File([b1], 'frame1.jpg', { type: b1.type || 'image/jpeg' }));
  fd.append('endFrame',   new File([b2], 'frame2.jpg', { type: b2.type || 'image/jpeg' }));
  fd.append('duration', '8');
  fd.append('resolution', '1280x720');
  fd.append('muteAudio', 'true');
  const res = await fetch('/api/videos/generate-frames', { method: 'POST', body: fd });
  if (!res.ok) throw new Error(((await res.json()) as any).error || 'Transition video failed');
  const data = await res.json() as any;
  const url = data.video?.url || data.asset?.url;
  const cost = data.cost;
  
  if (cost) {
    console.log('[WORKFLOW] Transition video generation cost:', cost, 'credits');
  }
  
  return { url, cost };
}

async function extractFrames(videoUrl: string, frameCount = 15): Promise<string[]> {
  const res = await fetch('/api/videos/extract-frames', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ videoUrl, frameCount }),
  });
  if (!res.ok) throw new Error(((await res.json()) as any).error || 'Frame extraction failed');
  const data = await res.json() as any;
  return data.frames as string[];
}

// ─── Media lightbox ───────────────────────────────────────────────────────────

function MediaLightbox({ type, src, onClose }: { type: 'image' | 'video'; src: string; onClose: () => void }) {
  // Close on Escape key
  React.useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full mx-4"
        onClick={e => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute -top-10 right-0 text-white/70 hover:text-white transition-colors flex items-center gap-1.5 text-sm"
        >
          <span className="i-ph:x-bold" /> Close
        </button>

        {type === 'image' ? (
          <img
            src={src}
            alt="Full view"
            className="w-full rounded-2xl border border-white/10 shadow-2xl object-contain"
            style={{ maxHeight: '80vh' }}
          />
        ) : (
          <video
            src={src}
            controls
            autoPlay
            loop
            muted
            playsInline
            className="w-full rounded-2xl border border-white/10 shadow-2xl"
            style={{ maxHeight: '80vh' }}
          />
        )}
      </div>
    </div>
  );
}

// ─── Shared sub-components ────────────────────────────────────────────────────

function GeneratingPanel({ label, sub }: { label: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="i-svg-spinners:90-ring-with-bg text-violet-400 text-2xl flex-shrink-0" />
      <div>
        <div className="text-sm font-semibold text-bolt-elements-textPrimary">{label}</div>
        {sub && <div className="text-xs text-bolt-elements-textSecondary">{sub}</div>}
      </div>
    </div>
  );
}

function ImagePreview({ url, label }: { url: string; label: string }) {
  const [lightbox, setLightbox] = React.useState(false);
  return (
    <>
      <div className="space-y-1">
        <div className="text-xs text-bolt-elements-textSecondary font-medium">{label}</div>
        <div className="relative group cursor-zoom-in" onClick={() => setLightbox(true)}>
          <img src={url} alt={label} className="w-full rounded-xl object-cover max-h-44 border border-bolt-elements-borderColor transition-opacity group-hover:opacity-90" />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="bg-black/60 rounded-full p-2 text-white">
              <span className="i-ph:arrows-out-bold text-lg" />
            </span>
          </div>
        </div>
      </div>
      {lightbox && <MediaLightbox type="image" src={url} onClose={() => setLightbox(false)} />}
    </>
  );
}

function VideoPreview({ url }: { url: string }) {
  const [lightbox, setLightbox] = React.useState(false);
  return (
    <>
      <div className="space-y-1">
        <div className="text-xs text-bolt-elements-textSecondary font-medium">Generated Video</div>
        <div className="relative group cursor-pointer" onClick={() => setLightbox(true)}>
          <video src={url} autoPlay loop muted playsInline
            className="w-full rounded-xl object-cover max-h-44 border border-bolt-elements-borderColor transition-opacity group-hover:opacity-80" />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <span className="bg-black/60 rounded-full p-3 text-white">
              <span className="i-ph:play-fill text-2xl" />
            </span>
          </div>
        </div>
      </div>
      {lightbox && <MediaLightbox type="video" src={url} onClose={() => setLightbox(false)} />}
    </>
  );
}

// ─── Asset choice gate (shown right after prompt) ────────────────────────────

function AssetChoicePanel({ onChoice }: {
  onChoice: (choice: 'upload-image' | 'upload-video' | 'generate') => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-bolt-elements-textSecondary">
        How do you want to start?
      </p>
      <div className="grid grid-cols-3 gap-2">
        {/* Upload Image */}
        <button
          onClick={() => onChoice('upload-image')}
          className="flex flex-col items-center gap-2.5 p-4 rounded-xl border-2 border-dashed border-bolt-elements-borderColor bg-black/30 hover:border-violet-500 hover:bg-violet-500/20 transition-all group"
        >
          <span className="i-ph:image-square-bold text-3xl text-bolt-elements-textSecondary group-hover:text-violet-400 transition-colors" />
          <div className="text-center">
            <div className="text-xs font-semibold text-bolt-elements-textPrimary">Upload Image</div>
            <div className="text-[10px] text-bolt-elements-textSecondary mt-0.5 leading-tight">Use your own image → generate video → frames</div>
          </div>
        </button>

        {/* Upload Video */}
        <button
          onClick={() => onChoice('upload-video')}
          className="flex flex-col items-center gap-2.5 p-4 rounded-xl border-2 border-dashed border-bolt-elements-borderColor bg-black/30 hover:border-violet-500 hover:bg-violet-500/20 transition-all group"
        >
          <span className="i-ph:video-bold text-3xl text-bolt-elements-textSecondary group-hover:text-violet-400 transition-colors" />
          <div className="text-center">
            <div className="text-xs font-semibold text-bolt-elements-textPrimary">Upload Video</div>
            <div className="text-[10px] text-bolt-elements-textSecondary mt-0.5 leading-tight">Skip generation → go straight to frames</div>
          </div>
        </button>

        {/* Generate */}
        <button
          onClick={() => onChoice('generate')}
          className="flex flex-col items-center gap-2.5 p-4 rounded-xl border-2 border-bolt-elements-borderColor bg-black/30 hover:border-violet-500 hover:bg-violet-500/20 transition-all group"
        >
          <span className="i-ph:sparkle-bold text-3xl text-bolt-elements-textSecondary group-hover:text-violet-400 transition-colors" />
          <div className="text-center">
            <div className="text-xs font-semibold text-bolt-elements-textPrimary">Generate Now</div>
            <div className="text-[10px] text-bolt-elements-textSecondary mt-0.5 leading-tight">AI creates image → video → frames</div>
          </div>
        </button>
      </div>
    </div>
  );
}

// ─── Step panels ──────────────────────────────────────────────────────────────

function ImageOptionsPanel({ onChoose, defaultPrompt }: {
  onChoose: (m: '1-image' | '2-frames', customPrompt?: string) => void;
  defaultPrompt?: string;
}) {
  const [customPrompt, setCustomPrompt] = React.useState(defaultPrompt || '');
  React.useEffect(() => { if (defaultPrompt) setCustomPrompt(defaultPrompt); }, [defaultPrompt]);

  return (
    <div className="space-y-3">
      <p className="text-sm text-bolt-elements-textSecondary">How should the background be structured?</p>
      <div className="space-y-1.5">
        <label className="text-xs text-bolt-elements-textSecondary font-medium">
          Image prompt <span className="opacity-60">(optional — leave blank to auto-generate)</span>
        </label>
        <textarea
          value={customPrompt}
          onChange={e => setCustomPrompt(e.target.value)}
          placeholder="e.g. misty mountain valley at sunrise, dramatic fog, cinematic…"
          rows={2}
          className="w-full px-3 py-2 rounded-xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor focus:border-violet-500 focus:outline-none text-sm text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary resize-none transition-colors"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => onChoose('1-image', customPrompt.trim() || undefined)}
          className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-bolt-elements-borderColor hover:border-violet-500 hover:bg-violet-500/10 transition-all group">
          <span className="i-ph:image-bold text-2xl text-bolt-elements-textSecondary group-hover:text-violet-400" />
          <span className="text-sm font-semibold text-bolt-elements-textPrimary">Single Image</span>
          <span className="text-xs text-bolt-elements-textSecondary text-center">One hero background, animated into video</span>
        </button>
        <button onClick={() => onChoose('2-frames', customPrompt.trim() || undefined)}
          className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-bolt-elements-borderColor hover:border-violet-500 hover:bg-violet-500/10 transition-all group">
          <span className="i-ph:film-strip-bold text-2xl text-bolt-elements-textSecondary group-hover:text-violet-400" />
          <span className="text-sm font-semibold text-bolt-elements-textPrimary">First + Last Frame</span>
          <span className="text-xs text-bolt-elements-textSecondary text-center">Two keyframes, smooth transition video</span>
        </button>
      </div>
    </div>
  );
}

function UploadImagePanel({ onImageUploaded, onBack }: {
  onImageUploaded: (url: string, isSecondFrame?: boolean) => void;
  onBack: () => void;
}) {
  const [uploading, setUploading] = React.useState(false);
  const [preview1, setPreview1] = React.useState<string | null>(null);
  const [preview2, setPreview2] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<'single' | 'two'>('single');
  const [error, setError] = React.useState<string | null>(null);
  const fileRef1 = React.useRef<HTMLInputElement>(null);
  const fileRef2 = React.useRef<HTMLInputElement>(null);

  const uploadToCloudinary = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('source', 'upload');
    const res = await fetch('/api/assets/upload', { method: 'POST', body: formData });
    if (!res.ok) throw new Error(((await res.json()) as any).error || 'Upload failed');
    const data = await res.json() as any;
    return data.url || data.asset?.url;
  };

  const handleFile = async (file: File, slot: 1 | 2) => {
    if (!file.type.startsWith('image/')) { setError('Please select an image file'); return; }
    setError(null);
    const localUrl = URL.createObjectURL(file);
    if (slot === 1) setPreview1(localUrl);
    else setPreview2(localUrl);
  };

  const handleConfirm = async () => {
    const file1 = fileRef1.current?.files?.[0];
    const file2 = fileRef2.current?.files?.[0];
    if (!file1) { setError('Please select at least one image'); return; }
    if (mode === 'two' && !file2) { setError('Please select both images for two-frame mode'); return; }

    setUploading(true);
    setError(null);
    try {
      const url1 = await uploadToCloudinary(file1);
      if (mode === 'two' && file2) {
        const url2 = await uploadToCloudinary(file2);
        onImageUploaded(url1);
        // Signal second frame via a small delay so state updates sequentially
        setTimeout(() => onImageUploaded(url2, true), 50);
      } else {
        onImageUploaded(url1);
      }
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button onClick={onBack} className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors">
          <span className="i-ph:arrow-left-bold text-sm" />
        </button>
        <p className="text-sm text-bolt-elements-textSecondary">Upload your own image(s)</p>
      </div>

      {/* Mode toggle */}
      <div className="flex gap-2">
        {(['single', 'two'] as const).map(m => (
          <button key={m} onClick={() => setMode(m)}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              mode === m ? 'bg-violet-600 border-violet-500 text-white' : 'bg-transparent border-bolt-elements-borderColor text-bolt-elements-textSecondary hover:border-violet-500'
            }`}>
            {m === 'single' ? 'Single Image' : 'First + Last Frame'}
          </button>
        ))}
      </div>

      {/* Upload slots */}
      <div className={`grid gap-3 ${mode === 'two' ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {/* Slot 1 */}
        <div
          onClick={() => fileRef1.current?.click()}
          className="relative cursor-pointer rounded-xl border-2 border-dashed border-bolt-elements-borderColor hover:border-violet-500 hover:bg-violet-500/5 transition-all overflow-hidden"
          style={{ minHeight: '120px' }}
        >
          {preview1 ? (
            <img src={preview1} alt="Upload 1" className="w-full h-full object-cover" style={{ maxHeight: '140px' }} />
          ) : (
            <div className="flex flex-col items-center justify-center h-full gap-2 p-4">
              <span className="i-ph:image-square-bold text-3xl text-bolt-elements-textTertiary" />
              <span className="text-xs text-bolt-elements-textSecondary text-center">
                {mode === 'two' ? 'First frame' : 'Click to upload'}
              </span>
            </div>
          )}
          <input ref={fileRef1} type="file" accept="image/*" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f, 1); }} />
        </div>

        {/* Slot 2 (two-frame mode only) */}
        {mode === 'two' && (
          <div
            onClick={() => fileRef2.current?.click()}
            className="relative cursor-pointer rounded-xl border-2 border-dashed border-bolt-elements-borderColor hover:border-violet-500 hover:bg-violet-500/5 transition-all overflow-hidden"
            style={{ minHeight: '120px' }}
          >
            {preview2 ? (
              <img src={preview2} alt="Upload 2" className="w-full h-full object-cover" style={{ maxHeight: '140px' }} />
            ) : (
              <div className="flex flex-col items-center justify-center h-full gap-2 p-4">
                <span className="i-ph:image-square-bold text-3xl text-bolt-elements-textTertiary" />
                <span className="text-xs text-bolt-elements-textSecondary text-center">Last frame</span>
              </div>
            )}
            <input ref={fileRef2} type="file" accept="image/*" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f, 2); }} />
          </div>
        )}
      </div>

      {error && (
        <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400">{error}</div>
      )}

      <button
        onClick={handleConfirm}
        disabled={uploading || !preview1 || (mode === 'two' && !preview2)}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
      >
        {uploading ? (
          <><span className="i-svg-spinners:90-ring-with-bg text-base" /> Uploading…</>
        ) : (
          <><span className="i-ph:check-bold" /> Use {mode === 'two' ? 'These Images' : 'This Image'}</>
        )}
      </button>
    </div>
  );
}

function VideoOptionsPanel({ state, onChoose, defaultPrompt }: {
  state: Workflow3DState;
  onChoose: (m: 'animate' | 'transition', customPrompt?: string, duration?: number) => void;
  defaultPrompt?: string;
}) {
  const [customPrompt, setCustomPrompt] = React.useState(defaultPrompt || '');
  const [duration, setDuration] = React.useState<4 | 8>(4);
  React.useEffect(() => { if (defaultPrompt) setCustomPrompt(defaultPrompt); }, [defaultPrompt]);

  return (
    <div className="space-y-3">
      {state.image1Url && <ImagePreview url={state.image1Url} label="Background Image" />}
      {state.image2Url && <ImagePreview url={state.image2Url} label="Last Frame" />}

      {/* Image-to-video confirmation badge */}
      {state.image1Url && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-500/10 border border-green-500/20 text-xs text-green-400">
          <span className="i-ph:check-circle-bold flex-shrink-0" />
          Image will be used as the first frame for animation
        </div>
      )}

      <p className="text-sm text-bolt-elements-textSecondary">How should the video be created?</p>

      {/* Duration selector */}
      <div className="space-y-1.5">
        <label className="text-xs text-bolt-elements-textSecondary font-medium">Video duration</label>
        <div className="flex gap-2">
          {([4, 8] as const).map(d => (
            <button
              key={d}
              onClick={() => setDuration(d)}
              className={classNames(
                'flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-all',
                duration === d
                  ? 'bg-violet-600 border-violet-500 text-white'
                  : 'bg-transparent border-bolt-elements-borderColor text-bolt-elements-textSecondary hover:border-violet-500 hover:text-violet-400',
              )}
            >
              {d}s
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs text-bolt-elements-textSecondary font-medium">
          Video prompt <span className="opacity-60">(optional — leave blank to auto-generate)</span>
        </label>
        <textarea
          value={customPrompt}
          onChange={e => setCustomPrompt(e.target.value)}
          placeholder="e.g. slow zoom into the mountains with golden light rays…"
          rows={2}
          className="w-full px-3 py-2 rounded-xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor focus:border-violet-500 focus:outline-none text-sm text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary resize-none transition-colors"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => onChoose('animate', customPrompt.trim() || undefined, duration)}
          className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-bolt-elements-borderColor bg-black/30 hover:border-violet-500 hover:bg-violet-500/20 transition-all group">
          <span className="i-ph:sparkle-bold text-2xl text-bolt-elements-textSecondary group-hover:text-violet-400" />
          <span className="text-sm font-semibold text-bolt-elements-textPrimary">Animate Image</span>
          <span className="text-xs text-bolt-elements-textSecondary text-center">Cinematic motion on single image</span>
        </button>
        <button onClick={() => onChoose('transition', customPrompt.trim() || undefined, duration)} disabled={state.imageMode !== '2-frames'}
          className={classNames('flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all group',
            state.imageMode === '2-frames'
              ? 'border-bolt-elements-borderColor bg-black/30 hover:border-violet-500 hover:bg-violet-500/20'
              : 'border-bolt-elements-borderColor bg-black/20 opacity-40 cursor-not-allowed')}>
          <span className="i-ph:arrows-left-right-bold text-2xl text-bolt-elements-textSecondary group-hover:text-violet-400" />
          <span className="text-sm font-semibold text-bolt-elements-textPrimary">Transition</span>
          <span className="text-xs text-bolt-elements-textSecondary text-center">Morph between first &amp; last frame</span>
        </button>
      </div>
    </div>
  );
}

function UploadVideoPanel({ onVideoUploaded, onBack }: {
  onVideoUploaded: (url: string) => void;
  onBack: () => void;
}) {
  const [tab, setTab] = React.useState<'upload' | 'library'>('upload');
  const [uploading, setUploading] = React.useState(false);
  const [preview, setPreview] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  // Library state
  const [libraryAssets, setLibraryAssets] = React.useState<any[]>([]);
  const [libraryLoading, setLibraryLoading] = React.useState(false);
  const [selectedAsset, setSelectedAsset] = React.useState<any | null>(null);

  // Load library when tab switches to library
  React.useEffect(() => {
    if (tab !== 'library') return;
    setLibraryLoading(true);
    fetch('/api/assets?type=video')
      .then(r => r.json())
      .then((data: any) => setLibraryAssets(data.assets || []))
      .catch(() => setLibraryAssets([]))
      .finally(() => setLibraryLoading(false));
  }, [tab]);

  const handleFile = (file: File) => {
    if (!file.type.startsWith('video/')) { setError('Please select a video file (MP4, MOV, WebM)'); return; }
    if (file.size > 100 * 1024 * 1024) { setError('Video must be under 100MB'); return; }
    setError(null);
    setFileName(file.name);
    setPreview(URL.createObjectURL(file));
  };

  const handleConfirmUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) { setError('Please select a video file'); return; }
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('source', 'upload');
      const res = await fetch('/api/assets/upload', { method: 'POST', body: formData });
      if (!res.ok) throw new Error(((await res.json()) as any).error || 'Upload failed');
      const data = await res.json() as any;
      onVideoUploaded(data.url || data.asset?.url);
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button onClick={onBack} className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary transition-colors">
          <span className="i-ph:arrow-left-bold text-sm" />
        </button>
        <p className="text-sm text-bolt-elements-textSecondary">Upload your own video</p>
      </div>

      {/* Tab switcher */}
      <div className="flex gap-1 p-1 rounded-xl bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor">
        {(['upload', 'library'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={classNames(
              'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all',
              tab === t
                ? 'bg-violet-600 text-white'
                : 'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary',
            )}
          >
            <span className={t === 'upload' ? 'i-ph:upload-simple-bold' : 'i-ph:folder-open-bold'} />
            {t === 'upload' ? 'Upload New' : 'From Library'}
          </button>
        ))}
      </div>

      {/* ── Upload tab ── */}
      {tab === 'upload' && (
        <>
          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
            className="relative cursor-pointer rounded-xl border-2 border-dashed border-bolt-elements-borderColor hover:border-violet-500 hover:bg-violet-500/5 transition-all overflow-hidden"
            style={{ minHeight: '140px' }}
          >
            {preview ? (
              <video src={preview} muted playsInline loop autoPlay className="w-full object-cover" style={{ maxHeight: '160px' }} />
            ) : (
              <div className="flex flex-col items-center justify-center h-full gap-2 p-6">
                <span className="i-ph:video-bold text-4xl text-bolt-elements-textTertiary" />
                <span className="text-sm text-bolt-elements-textSecondary text-center">Click or drag & drop a video</span>
                <span className="text-xs text-bolt-elements-textTertiary">MP4, MOV, WebM · max 100MB</span>
              </div>
            )}
            <input ref={fileRef} type="file" accept="video/*" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
          </div>

          {fileName && !error && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-500/10 border border-green-500/20 text-xs text-green-400">
              <span className="i-ph:check-circle-bold flex-shrink-0" />
              {fileName}
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400">{error}</div>
          )}

          <button
            onClick={handleConfirmUpload}
            disabled={uploading || !preview}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
          >
            {uploading ? (
              <><span className="i-svg-spinners:90-ring-with-bg text-base" /> Uploading…</>
            ) : (
              <><span className="i-ph:check-bold" /> Use This Video</>
            )}
          </button>
        </>
      )}

      {/* ── Library tab ── */}
      {tab === 'library' && (
        <>
          {libraryLoading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-bolt-elements-textSecondary text-sm">
              <span className="i-svg-spinners:90-ring-with-bg text-lg" />
              Loading your videos…
            </div>
          ) : libraryAssets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2 text-bolt-elements-textSecondary text-sm">
              <span className="i-ph:video-camera-slash-bold text-3xl opacity-40" />
              <span>No videos in your library yet</span>
              <button onClick={() => setTab('upload')} className="text-xs text-violet-400 hover:text-violet-300 underline transition-colors">
                Upload one now
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {libraryAssets.map((asset: any) => (
                  <button
                    key={asset.id}
                    onClick={() => setSelectedAsset(selectedAsset?.id === asset.id ? null : asset)}
                    className={classNames(
                      'relative rounded-xl overflow-hidden border-2 transition-all text-left',
                      selectedAsset?.id === asset.id
                        ? 'border-violet-500 ring-2 ring-violet-500/30'
                        : 'border-bolt-elements-borderColor hover:border-violet-500/50',
                    )}
                  >
                    {/* Thumbnail or video preview */}
                    {(() => {
                      // Generate a Cloudinary thumbnail from the video URL if no thumbnail_url
                      const thumbUrl = asset.thumbnail_url && !asset.thumbnail_url.endsWith('.mp4')
                        ? asset.thumbnail_url
                        : asset.url?.includes('/upload/')
                          ? asset.url.replace('/upload/', '/upload/so_0.0,f_jpg,w_300,h_200,c_fill/').replace(/\.(mp4|mov|avi|webm|mkv)$/i, '.jpg')
                          : null;
                      return thumbUrl ? (
                        <img src={thumbUrl} alt={asset.name} className="w-full aspect-video object-cover" />
                      ) : (
                        <div className="w-full aspect-video bg-bolt-elements-background-depth-3 flex items-center justify-center">
                          <span className="i-ph:video-bold text-2xl text-bolt-elements-textTertiary" />
                        </div>
                      );
                    })()}
                    {/* Name overlay */}
                    <div className="absolute bottom-0 left-0 right-0 bg-black/70 px-2 py-1">
                      <div className="text-[10px] text-white truncate">{asset.name}</div>
                    </div>
                    {/* Selected checkmark */}
                    {selectedAsset?.id === asset.id && (
                      <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-violet-600 flex items-center justify-center">
                        <span className="i-ph:check-bold text-white text-[10px]" />
                      </div>
                    )}
                  </button>
                ))}
              </div>

              <button
                onClick={() => selectedAsset && onVideoUploaded(selectedAsset.url)}
                disabled={!selectedAsset}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
              >
                <span className="i-ph:check-bold" />
                {selectedAsset ? `Use "${selectedAsset.name}"` : 'Select a video'}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}

function FrameOptionsPanel({ state, onChoose }: { state: Workflow3DState; onChoose: (m: 'frames' | 'video', frameCount?: number) => void }) {
  const [frameCount, setFrameCount] = React.useState(20);

  const PRESETS = [
    { count: 10, label: '10', sub: 'Fast · basic' },
    { count: 20, label: '20', sub: 'Balanced' },
    { count: 30, label: '30', sub: 'Smooth' },
    { count: 50, label: '50', sub: 'Very smooth' },
    { count: 80, label: '80', sub: 'Cinematic' },
  ];

  return (
    <div className="space-y-3">
      {state.videoUrl && <VideoPreview url={state.videoUrl} />}
      <p className="text-sm text-bolt-elements-textSecondary">How should the website use this video?</p>
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => onChoose('video')}
          className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-bolt-elements-borderColor bg-black/30 hover:border-violet-500 hover:bg-violet-500/20 transition-all group">
          <span className="i-ph:video-bold text-2xl text-bolt-elements-textSecondary group-hover:text-violet-400" />
          <span className="text-sm font-semibold text-bolt-elements-textPrimary">Use Video</span>
          <span className="text-xs text-bolt-elements-textSecondary text-center">Embed video as scroll background</span>
        </button>
        <button onClick={() => onChoose('frames', frameCount)}
          className="flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-violet-500 bg-black/30 hover:bg-violet-500/20 transition-all group">
          <span className="i-ph:stack-bold text-2xl text-violet-400" />
          <span className="text-sm font-semibold text-bolt-elements-textPrimary">Extract Frames</span>
          <span className="text-xs text-violet-400 text-center font-medium">{frameCount} frames selected</span>
        </button>
      </div>

      {/* Frame count selector — only relevant for Extract Frames */}
      <div className="rounded-xl border border-bolt-elements-borderColor bg-bolt-elements-background-depth-3 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-bolt-elements-textSecondary">Frame count</span>
          <span className="text-xs text-violet-400 font-bold">{frameCount} frames</span>
        </div>

        {/* Preset buttons */}
        <div className="flex gap-1.5">
          {PRESETS.map(p => (
            <button
              key={p.count}
              onClick={() => setFrameCount(p.count)}
              className={classNames(
                'flex-1 flex flex-col items-center py-2 rounded-lg border text-center transition-all',
                frameCount === p.count
                  ? 'bg-violet-600 border-violet-500 text-white'
                  : 'bg-transparent border-bolt-elements-borderColor text-bolt-elements-textSecondary hover:border-violet-500 hover:text-violet-400',
              )}
            >
              <span className="text-xs font-bold leading-none">{p.label}</span>
              <span className="text-[9px] leading-tight mt-0.5 opacity-70">{p.sub}</span>
            </button>
          ))}
        </div>

        {/* Slider for fine control */}
        <div className="space-y-1">
          <input
            type="range"
            min={5}
            max={120}
            step={5}
            value={frameCount}
            onChange={e => setFrameCount(Number(e.target.value))}
            className="w-full accent-violet-500 cursor-pointer"
          />
          <div className="flex justify-between text-[9px] text-bolt-elements-textTertiary">
            <span>5 · fast</span>
            <span>60 · smooth</span>
            <span>120 · max</span>
          </div>
        </div>

        {/* Smoothness hint */}
        <div className={classNames(
          'flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px]',
          frameCount >= 60
            ? 'bg-green-500/10 border border-green-500/20 text-green-400'
            : frameCount >= 30
            ? 'bg-violet-500/10 border border-violet-500/20 text-violet-400'
            : 'bg-amber-500/10 border border-amber-500/20 text-amber-400',
        )}>
          <span className={classNames(
            frameCount >= 60 ? 'i-ph:check-circle-bold' :
            frameCount >= 30 ? 'i-ph:info-bold' : 'i-ph:warning-bold',
          )} />
          {frameCount >= 60
            ? `${frameCount} frames — cinematic quality, may take longer to load`
            : frameCount >= 30
            ? `${frameCount} frames — smooth scroll animation`
            : `${frameCount} frames — basic animation, increase for smoother effect`}
        </div>
      </div>
    </div>
  );
}

/** Personal images step — user uploads their own photos with tags, or skips */
function PersonalImagesPanel({ onConfirm }: { onConfirm: (images: { url: string; tag: string }[]) => void }) {
  const [images, setImages] = React.useState<{ url: string; tag: string; uploading?: boolean; preview?: string }[]>([]);
  const [dragOver, setDragOver] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const uploadFile = async (file: File): Promise<string> => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('source', 'upload');
    const res = await fetch('/api/assets/upload', { method: 'POST', body: fd });
    if (!res.ok) throw new Error(((await res.json()) as any).error || 'Upload failed');
    const data = await res.json() as any;
    return data.url;
  };

  const handleFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (!fileArr.length) return;

    // Add placeholders immediately with preview
    const placeholders = fileArr.map(f => ({
      url: '',
      tag: f.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
      uploading: true,
      preview: URL.createObjectURL(f),
    }));
    setImages(prev => [...prev, ...placeholders]);

    // Upload each file
    const startIdx = images.length;
    await Promise.all(fileArr.map(async (file, i) => {
      try {
        const url = await uploadFile(file);
        setImages(prev => {
          const next = [...prev];
          next[startIdx + i] = { ...next[startIdx + i], url, uploading: false };
          return next;
        });
      } catch (err: any) {
        setImages(prev => {
          const next = [...prev];
          next[startIdx + i] = { ...next[startIdx + i], uploading: false, url: 'error' };
          return next;
        });
      }
    }));
  };

  const updateTag = (idx: number, tag: string) => {
    setImages(prev => prev.map((img, i) => i === idx ? { ...img, tag } : img));
  };

  const removeImage = (idx: number) => {
    setImages(prev => prev.filter((_, i) => i !== idx));
  };

  const isUploading = images.some(img => img.uploading);
  const validImages = images.filter(img => img.url && img.url !== 'error');

  return (
    <div className="space-y-4">
      <div>
        <div className="text-sm font-semibold text-bolt-elements-textPrimary mb-0.5">Add Your Personal Images</div>
        <div className="text-xs text-bolt-elements-textSecondary">
          Upload photos you want in the website. Add a tag so the AI knows where to use each one.
        </div>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => fileInputRef.current?.click()}
        className={classNames(
          'flex flex-col items-center justify-center gap-2 py-6 rounded-xl border-2 border-dashed cursor-pointer transition-all',
          dragOver
            ? 'border-violet-400 bg-violet-500/10'
            : 'border-bolt-elements-borderColor bg-black/20 hover:border-violet-500/50 hover:bg-violet-500/5',
        )}
      >
        <span className="i-ph:images-bold text-2xl text-bolt-elements-textSecondary" />
        <div className="text-center">
          <div className="text-xs font-medium text-bolt-elements-textPrimary">Drop images here or click to browse</div>
          <div className="text-[10px] text-bolt-elements-textSecondary mt-0.5">PNG, JPG, WebP — multiple files OK</div>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
        />
      </div>

      {/* Uploaded images list */}
      {images.length > 0 && (
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {images.map((img, idx) => (
            <div key={idx} className="flex items-center gap-2 p-2 rounded-lg bg-bolt-elements-background-depth-3 border border-bolt-elements-borderColor">
              {/* Thumbnail */}
              <div className="w-12 h-10 rounded-md overflow-hidden flex-shrink-0 bg-black/30 flex items-center justify-center">
                {img.uploading ? (
                  <span className="i-svg-spinners:90-ring-with-bg text-violet-400 text-lg" />
                ) : img.url === 'error' ? (
                  <span className="i-ph:warning-bold text-red-400 text-lg" />
                ) : (
                  <img src={img.preview || img.url} alt="" className="w-full h-full object-cover" />
                )}
              </div>

              {/* Tag input */}
              <input
                type="text"
                value={img.tag}
                onChange={(e) => updateTag(idx, e.target.value)}
                placeholder="e.g. hero background, team photo, product shot"
                className="flex-1 px-2 py-1.5 text-xs rounded-md focus:outline-none bg-bolt-elements-background-depth-2 border border-bolt-elements-borderColor text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary"
                disabled={img.uploading}
              />

              {/* Remove */}
              <button
                onClick={() => removeImage(idx)}
                className="p-1 rounded text-bolt-elements-textSecondary hover:text-red-400 transition-colors flex-shrink-0"
                title="Remove"
              >
                <span className="i-ph:x-bold text-sm" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={() => onConfirm([])}
          disabled={isUploading}
          className="flex-1 py-2.5 rounded-xl border border-bolt-elements-borderColor bg-black/20 hover:bg-bolt-elements-background-depth-3 text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary text-xs font-semibold transition-all disabled:opacity-50"
        >
          Skip — Build Without My Images
        </button>
        <button
          onClick={() => onConfirm(validImages)}
          disabled={isUploading || validImages.length === 0}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isUploading ? (
            <><span className="i-svg-spinners:90-ring-with-bg" /> Uploading…</>
          ) : (
            <><span className="i-ph:code-bold" /> Build with {validImages.length} Image{validImages.length !== 1 ? 's' : ''}</>
          )}
        </button>
      </div>
    </div>
  );
}

/** Frame grid shown after extraction — user sees real thumbnails, then clicks Continue */
function FramesReadyPanel({ state, onBuild }: { state: Workflow3DState; onBuild: () => void }) {
  const frames = state.extractedFrameUrls || [];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-bolt-elements-textPrimary">
          {frames.length} frames extracted
        </div>
        <span className="text-xs text-green-400 flex items-center gap-1">
          <span className="i-ph:check-circle-bold" /> Ready
        </span>
      </div>

      {/* Frame thumbnail grid */}
      <div className="grid grid-cols-5 gap-1.5 max-h-52 overflow-y-auto pr-1">
        {frames.map((url, i) => (
          <div key={i} className="relative aspect-video rounded-lg overflow-hidden border border-bolt-elements-borderColor bg-bolt-elements-background-depth-3 group">
            <img
              src={url}
              alt={`Frame ${i + 1}`}
              className="w-full h-full object-cover"
              loading="lazy"
            />
            <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[9px] text-center py-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
              {i + 1}
            </div>
          </div>
        ))}
      </div>

      <button
        onClick={onBuild}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm transition-colors"
      >
        <span className="i-ph:arrow-right-bold" />
        Continue → Add Your Images
      </button>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function ThreeDWorkflowPanel({ onSendMessage, onCancel }: ThreeDWorkflowPanelProps) {
  const state = useStore(workflow3dStore);
  const abortRef = useRef(false);
  const [expandedStep, setExpandedStep] = React.useState<number | null>(null);

  const handleStepClick = React.useCallback((id: number) => {
    setExpandedStep(prev => prev === id ? null : id);
  }, []);

  // ── Asset choice gate (right after prompt) ────────────────────────────────
  const handleAssetChoice = useCallback((choice: 'upload-image' | 'upload-video' | 'generate') => {
    if (choice === 'upload-image') {
      updateWorkflow3D({ step: 'uploading-image', error: null });
    } else if (choice === 'upload-video') {
      updateWorkflow3D({ step: 'uploading-video', error: null });
    } else {
      // Normal generate flow
      updateWorkflow3D({ step: 'image-options', error: null });
    }
  }, []);

  // ── Image upload ───────────────────────────────────────────────────────────
  const handleUploadImageStart = useCallback(() => {
    updateWorkflow3D({ step: 'uploading-image', error: null });
  }, []);

  const handleImageUploaded = useCallback((url: string, isSecondFrame?: boolean) => {
    if (isSecondFrame) {
      updateWorkflow3D({ image2Url: url, imageMode: '2-frames', step: 'video-options' });
    } else {
      updateWorkflow3D({ image1Url: url, imageMode: '1-image', step: 'video-options' });
    }
  }, []);

  // ── Video upload ───────────────────────────────────────────────────────────
  const handleUploadVideoStart = useCallback(() => {
    updateWorkflow3D({ step: 'uploading-video', error: null });
  }, []);

  const handleVideoUploaded = useCallback((url: string) => {
    updateWorkflow3D({ videoUrl: url, videoMode: 'animate', step: 'frame-options' });
  }, []);

  // ── Image mode ─────────────────────────────────────────────────────────────
  const handleImageModeChosen = useCallback(async (mode: '1-image' | '2-frames', customPrompt?: string) => {
    abortRef.current = false;
    updateWorkflow3D({ imageMode: mode, step: 'generating-image', error: null });
    try {
      if (mode === '1-image') {
        const p = customPrompt || enhancePromptForImage(state.userPrompt, 'single');
        updateWorkflow3D({ enhancedImagePrompt1: p, lastImagePrompt: p });
        const result = await generateImage(p);
        if (abortRef.current) return;
        if (result.cost) {
          console.log('[WORKFLOW-UI] Image generation cost:', result.cost, 'credits');
        }
        updateWorkflow3D({ image1Url: result.url, step: 'video-options' });
      } else {
        const p1 = customPrompt ? `${customPrompt}, opening scene` : enhancePromptForImage(state.userPrompt, 'first');
        const p2 = customPrompt ? `${customPrompt}, closing scene` : enhancePromptForImage(state.userPrompt, 'last');
        updateWorkflow3D({ enhancedImagePrompt1: p1, enhancedImagePrompt2: p2, lastImagePrompt: customPrompt || '' });
        const [r1, r2] = await Promise.all([generateImage(p1), generateImage(p2)]);
        if (abortRef.current) return;
        if (r1.cost || r2.cost) {
          const totalCost = (r1.cost || 0) + (r2.cost || 0);
          console.log('[WORKFLOW-UI] Image generation cost (2 images):', totalCost, 'credits');
        }
        updateWorkflow3D({ image1Url: r1.url, image2Url: r2.url, step: 'video-options' });
      }
    } catch (err: any) {
      const errorMsg = err.message || 'Image generation failed';
      const isUpgradeRequired = errorMsg.includes('only available on paid plans');
      
      if (isUpgradeRequired) {
        updateWorkflow3D({ 
          error: errorMsg + ' Click "Upgrade" to access this feature.',
          step: 'image-options' 
        });
      } else {
        updateWorkflow3D({ error: errorMsg, step: 'image-options' });
      }
    }
  }, [state.userPrompt]);

  // ── Video mode ─────────────────────────────────────────────────────────────
  const handleVideoModeChosen = useCallback(async (mode: 'animate' | 'transition', customPrompt?: string, duration?: number) => {
    abortRef.current = false;
    const videoDuration = duration || 4;
    updateWorkflow3D({ videoMode: mode, videoDuration, step: 'generating-video', error: null });
    try {
      const vp = customPrompt || enhancePromptForVideo(state.userPrompt, mode);
      updateWorkflow3D({ enhancedVideoPrompt: vp, lastVideoPrompt: customPrompt || '' });
      const result = (mode === 'animate' || !state.image2Url)
        ? await generateAnimateVideo(vp, state.image1Url || undefined, videoDuration)
        : await generateTransitionVideo(vp, state.image1Url!, state.image2Url!);
      if (abortRef.current) return;
      if (result.cost) {
        console.log('[WORKFLOW-UI] Video generation cost:', result.cost, 'credits');
      }
      updateWorkflow3D({ videoUrl: result.url, step: 'frame-options' });
    } catch (err: any) {
      const errorMsg = err.message || 'Video generation failed';
      const isUpgradeRequired = errorMsg.includes('only available on paid plans');
      
      if (isUpgradeRequired) {
        updateWorkflow3D({ 
          error: errorMsg + ' Click "Upgrade" to access this feature.',
          step: 'video-options' 
        });
      } else {
        updateWorkflow3D({ error: errorMsg, step: 'video-options' });
      }
    }
  }, [state.userPrompt, state.image1Url, state.image2Url]);

  // ── Frame mode: extract → show grid, OR use video directly ────────────────
  const handleFrameModeChosen = useCallback(async (mode: 'frames' | 'video', frameCount?: number) => {
    updateWorkflow3D({ frameMode: mode, error: null });

    if (mode === 'video') {
      // Go to personal images step before building (same as frame path)
      updateWorkflow3D({ step: 'personal-images' });
      return;
    }

    // Extract frames → show grid
    updateWorkflow3D({ step: 'extracting-frames' });
    try {
      const count = frameCount ?? 20;
      const frames = await extractFrames(state.videoUrl!, count);
      if (abortRef.current) return;
      updateWorkflow3D({ extractedFrameUrls: frames, step: 'frames-ready' });
    } catch (err: any) {
      updateWorkflow3D({ error: err.message || 'Frame extraction failed', step: 'frame-options' });
    }
  }, [state.videoUrl]);

  // ── Frames confirmed → go to personal images step ─────────────────────────
  const handleFramesConfirmed = useCallback(() => {
    updateWorkflow3D({ step: 'personal-images', error: null });
  }, []);

  // ── Personal images confirmed (or skipped) → build site ───────────────────
  const handlePersonalImagesConfirmed = useCallback((images: { url: string; tag: string }[]) => {
    updateWorkflow3D({ personalImages: images.length > 0 ? images : null });
    // Use extracted frames if available, otherwise empty array (video-as-is mode)
    handleBuildSite(state.extractedFrameUrls || [], images);
  }, [state.extractedFrameUrls]);

  // ── Build site: send real URLs directly in the message ────────────────────
  const handleBuildSite = useCallback(async (frameUrls: string[], personalImages?: { url: string; tag: string }[]) => {
    // Read state fresh from store to avoid stale closure issues
    const currentState = workflow3dStore.get();
    updateWorkflow3D({ step: 'building-site' });

    const useFrames = frameUrls.length > 0;

    // Personal images block — placed FIRST so AI sees it before the frame/video data
    const personalImagesBlock = personalImages && personalImages.length > 0
      ? `🚨 USER-PROVIDED IMAGES — YOU MUST USE THESE EXACTLY AS SPECIFIED:\n${personalImages.map((img, i) => `${i + 1}. Tag: "${img.tag}" → URL: ${img.url}`).join('\n')}\nHardcode these exact URLs in the HTML. Place each image in the section matching its tag. Do NOT replace them with Unsplash or placeholder images.\n\n`
      : '';

    const sitePrompt = useFrames
      ? `${personalImagesBlock}Build a 3D scroll website for: "${currentState.userPrompt}". Use these ${frameUrls.length} frames: ${frameUrls.map(u => `"${u}"`).join(',')}. IMPORTANT: Make the website fully responsive and mobile-friendly with proper viewport settings and touch-optimized interactions.`
      : `${personalImagesBlock}Build a website with a fullscreen video hero for: "${currentState.userPrompt}". Video: ${currentState.videoUrl}. IMPORTANT: Use this exact video URL as a fullscreen autoplay muted loop background video in the hero section. Make the website fully responsive and mobile-friendly.`;

    onSendMessage(sitePrompt);
    updateWorkflow3D({ step: 'done' });
  }, [onSendMessage]);

  // ── Retry helpers (kept for frame extraction only) ────────────────────────
  const retryFrames = useCallback(() => { if (state.videoUrl) handleFrameModeChosen('frames'); }, [state.videoUrl, handleFrameModeChosen]);

  const handleCancel = useCallback(() => {
    abortRef.current = true;
    // Panel is always visible — X button just aborts any in-progress generation
  }, []);

  if (state.step === 'idle') return null;

  return (
    <div className="w-full rounded-2xl border border-violet-500/30 bg-bolt-elements-background-depth-2 overflow-y-auto mb-3">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-bolt-elements-borderColor bg-violet-500/5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="i-ph:cube-bold text-violet-400 text-lg flex-shrink-0" />
          <span className="text-sm font-bold text-bolt-elements-textPrimary flex-shrink-0">3D Website Builder</span>
          <span className="text-xs text-bolt-elements-textSecondary truncate">— {state.userPrompt}</span>
        </div>
        <button onClick={handleCancel} className="text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary p-1 rounded transition-colors flex-shrink-0" title="Cancel">
          <span className="i-ph:x-bold text-sm" />
        </button>
      </div>

      <div className="p-4 space-y-4">
        <StepIndicator current={state.step} expandedStep={expandedStep} onStepClick={handleStepClick} />

        {/* Step detail drawer — shown when a completed step is clicked */}
        {expandedStep !== null && (
          <StepDetailDrawer stepId={expandedStep} state={state} />
        )}

        {/* Error — shown above the step panel so user can edit prompt and retry */}
        {state.error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-400">
            <span className="i-ph:warning-bold flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="font-medium">Something went wrong</div>
              <div className="text-xs mt-0.5 opacity-80">{state.error}</div>
              <div className="text-xs mt-1 text-red-300">Edit your prompt below and try again.</div>
            </div>
          </div>
        )}

        {/* Step content — always shown (even on error) so user can edit prompt and retry */}
        {state.step === 'asset-choice' && (
          <AssetChoicePanel onChoice={handleAssetChoice} />
        )}
        {state.step === 'image-options' && (
          <ImageOptionsPanel
            onChoose={handleImageModeChosen}
            defaultPrompt={state.lastImagePrompt || undefined}
          />
        )}
        {state.step === 'uploading-image' && (
          <UploadImagePanel
            onImageUploaded={handleImageUploaded}
            onBack={() => updateWorkflow3D({ step: 'asset-choice', error: null })}
          />
        )}
        {state.step === 'generating-image' && (
          <GeneratingPanel
            label="Generating background image…"
            sub={state.imageMode === '2-frames' ? 'Creating first & last frame in parallel' : 'Creating hero background · Gemini 2.5 Flash Image'}
          />
        )}
        {state.step === 'video-options' && (
          <VideoOptionsPanel
            state={state}
            onChoose={handleVideoModeChosen}
            defaultPrompt={state.lastVideoPrompt || undefined}
          />
        )}
        {state.step === 'uploading-video' && (
          <UploadVideoPanel
            onVideoUploaded={handleVideoUploaded}
            onBack={() => updateWorkflow3D({ step: 'asset-choice', error: null })}
          />
        )}
        {state.step === 'generating-video' && (
          <GeneratingPanel label="Animating into video…" sub={`Veo 3.1 Lite · ${state.videoDuration || 4}s · 16:9 landscape · image-to-video`} />
        )}
        {state.step === 'frame-options' && (
          <FrameOptionsPanel state={state} onChoose={handleFrameModeChosen} />
        )}
        {state.step === 'extracting-frames' && (
          <GeneratingPanel label="Extracting video frames…" sub={`Generating ${state.extractedFrameUrls?.length ?? '…'} scroll-driven frames from Cloudinary`} />
        )}
        {state.step === 'frames-ready' && (
          <FramesReadyPanel
            state={state}
            onBuild={handleFramesConfirmed}
          />
        )}
        {state.step === 'personal-images' && (
          <PersonalImagesPanel
            onConfirm={handlePersonalImagesConfirmed}
          />
        )}
        {state.step === 'building-site' && (
          <GeneratingPanel label="Building your 3D website…" sub="AI generating scroll-driven code with your exact frame URLs" />
        )}
        {state.step === 'done' && (
          <div className="space-y-3">
            <div className="flex items-center gap-3 py-2">
              <span className="i-ph:check-circle-bold text-green-400 text-2xl flex-shrink-0" />
              <div>
                <div className="text-sm font-semibold text-green-400">Website Ready</div>
                <div className="text-xs text-bolt-elements-textSecondary">Check the Preview tab to see your 3D site</div>
              </div>
            </div>
            {/* Summary of what was built */}
            <div className="space-y-1.5 text-xs text-bolt-elements-textSecondary bg-bolt-elements-background-depth-3 rounded-xl p-3">
              {state.image1Url && (
                <div className="flex items-center gap-2">
                  <span className="i-ph:image-bold text-violet-400 flex-shrink-0" />
                  <span className="truncate">Background image generated</span>
                </div>
              )}
              {state.videoUrl && (
                <div className="flex items-center gap-2">
                  <span className="i-ph:video-bold text-violet-400 flex-shrink-0" />
                  <span className="truncate">Video animated</span>
                </div>
              )}
              {state.extractedFrameUrls && (
                <div className="flex items-center gap-2">
                  <span className="i-ph:stack-bold text-violet-400 flex-shrink-0" />
                  <span>{state.extractedFrameUrls.length} scroll frames extracted</span>
                </div>
              )}
              {state.personalImages && state.personalImages.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="i-ph:images-bold text-violet-400 flex-shrink-0" />
                  <span>{state.personalImages.length} personal image{state.personalImages.length !== 1 ? 's' : ''} included</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <span className="i-ph:code-bold text-violet-400 flex-shrink-0" />
                <span>index.html generated in file tree</span>
              </div>
            </div>
            {/* Start new workflow */}
            <button
              onClick={() => {
                const pid = currentProjectId.get();
                if (pid) clearWorkflow3DFromDB(pid);
                resetWorkflow3D();
                updateWorkflow3D({ panelVisible: false });
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-bolt-elements-borderColor bg-black/30 hover:border-violet-500 hover:bg-violet-500/20 text-bolt-elements-textSecondary hover:text-violet-400 text-xs font-semibold transition-all"
            >
              <span className="i-ph:arrow-counter-clockwise-bold" />
              Start New 3D Website
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
