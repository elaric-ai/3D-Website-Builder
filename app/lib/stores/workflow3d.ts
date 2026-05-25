/**
 * 3D Website Workflow Store
 * Manages the sequential pipeline state:
 * idle → prompt → image-options → generating-image → video-options → generating-video → frame-options → building-site → done
 * 
 * State is persisted to localStorage so users can resume after page reload or errors.
 */
import { atom } from 'nanostores';

export type Workflow3DStep =
  | 'idle'
  | 'prompt'           // User typed prompt
  | 'asset-choice'     // NEW: Ask — upload image / upload video / generate now
  | 'image-options'    // Show: 1 image vs first+last frame (generate path)
  | 'generating-image' // Calling /api/assets.generate
  | 'uploading-image'  // User is uploading an existing image
  | 'video-options'    // Show: animate single / transition between frames / upload video
  | 'generating-video' // Calling /api/videos.generate or generate-frames
  | 'uploading-video'  // User is uploading an existing video
  | 'frame-options'    // Show: convert to frames / use video as-is
  | 'extracting-frames'// Calling /api/videos/extract-frames
  | 'frames-ready'     // Show frame grid, user confirms → personal images step
  | 'personal-images'  // User uploads personal images with tags (or skips)
  | 'building-site'    // Calling /api/chat to generate HTML
  | 'done';

export interface Workflow3DState {
  step: Workflow3DStep;
  panelVisible: boolean;        // Whether the panel UI is shown (X hides, button reopens)
  userPrompt: string;           // Original user prompt
  imageMode: '1-image' | '2-frames' | null;
  lastImagePrompt: string | null;  // Last attempted image prompt (for retry editing)
  lastVideoPrompt: string | null;  // Last attempted video prompt (for retry editing)
  image1Url: string | null;     // First (or only) generated image
  image2Url: string | null;     // Second image (last frame)
  videoMode: 'animate' | 'transition' | null;
  videoDuration: number | null; // Duration in seconds chosen by user
  videoUrl: string | null;
  frameMode: 'frames' | 'video' | null;
  extractedFrameUrls: string[] | null; // Real Cloudinary frame URLs after extraction
  personalImages: { url: string; tag: string }[] | null; // User-uploaded personal images with tags
  error: string | null;
  // Enhanced prompts (AI-generated, not shown to user)
  enhancedImagePrompt1: string | null;
  enhancedImagePrompt2: string | null;
  enhancedVideoPrompt: string | null;
}

const defaultState: Workflow3DState = {
  step: 'idle',
  panelVisible: false,
  userPrompt: '',
  imageMode: null,
  lastImagePrompt: null,
  lastVideoPrompt: null,
  image1Url: null,
  image2Url: null,
  videoMode: null,
  videoDuration: null,
  videoUrl: null,
  frameMode: null,
  extractedFrameUrls: null,
  personalImages: null,
  error: null,
  enhancedImagePrompt1: null,
  enhancedImagePrompt2: null,
  enhancedVideoPrompt: null,
};

export const workflow3dStore = atom<Workflow3DState>({ ...defaultState });

// ─── localStorage persistence ─────────────────────────────────────────────────

const STORAGE_KEY_PREFIX = 'workflow3d_';

/** Returns the localStorage key for a given project/session ID */
function storageKey(id: string): string {
  return `${STORAGE_KEY_PREFIX}${id}`;
}

/** Save current workflow state to localStorage under the given project ID */
export function persistWorkflow3D(projectId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const state = workflow3dStore.get();
    if (state.step === 'idle') return; // Nothing worth saving
    // Don't persist transient "generating" steps — save the last stable step instead
    const stableState: Workflow3DState = {
      ...state,
      // If we were mid-generation when saved, roll back to the options step so user can retry
      step: state.step === 'generating-image' ? 'image-options'
        : state.step === 'generating-video' ? 'video-options'
        : state.step === 'uploading-image'  ? 'asset-choice'
        : state.step === 'uploading-video'  ? 'asset-choice'
        : state.step === 'extracting-frames' ? 'frame-options'
        : state.step === 'building-site'     ? 'personal-images'
        : state.step,
      error: null, // Don't persist error state
      panelVisible: true, // Always reopen panel on restore
    };
    localStorage.setItem(storageKey(projectId), JSON.stringify(stableState));
  } catch {
    // localStorage may be unavailable (private browsing, quota exceeded)
  }
}

/** Load workflow state from localStorage for a given project ID */
export function loadPersistedWorkflow3D(projectId: string): Workflow3DState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(storageKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Workflow3DState;
    // Validate it has the minimum required fields
    if (!parsed.step || !parsed.userPrompt) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Remove persisted workflow state for a project (call when workflow is done/reset) */
export function clearPersistedWorkflow3D(projectId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(storageKey(projectId));
  } catch {}
}

// ─── DB-backed persistence (survives across browsers/devices) ─────────────────

/** Stable state to persist — rolls back transient generating steps */
function toStableState(state: Workflow3DState): Workflow3DState {
  return {
    ...state,
    step: state.step === 'generating-image' ? 'image-options'
        : state.step === 'generating-video' ? 'video-options'
        : state.step === 'uploading-image'  ? 'asset-choice'
        : state.step === 'uploading-video'  ? 'asset-choice'
        : state.step === 'extracting-frames' ? 'frame-options'
        : state.step === 'building-site'     ? 'personal-images'
        : state.step,
    error: null,
    panelVisible: true,
  };
}

/** Save workflow state to DB (fire-and-forget) */
export function saveWorkflow3DToDB(projectId: string): void {
  const state = workflow3dStore.get();
  console.log('[WORKFLOW3D-STORE] Save triggered for project:', projectId, 'current step:', state.step);
  
  if (state.step === 'idle') {
    console.log('[WORKFLOW3D-STORE] Skipping save — workflow is idle');
    return;
  }
  
  // Validate that we have required fields before saving
  if (!state.step || !state.userPrompt) {
    console.warn('[WORKFLOW3D-STORE] Cannot save workflow — missing required fields:', {
      hasStep: !!state.step,
      hasPrompt: !!state.userPrompt,
      step: state.step,
      userPrompt: state.userPrompt?.slice(0, 50),
    });
    return;
  }
  
  const stable = toStableState(state);
  console.log('[WORKFLOW3D-STORE] Saving workflow to DB:', {
    projectId,
    step: stable.step,
    userPrompt: stable.userPrompt?.slice(0, 50),
    hasImage1: !!stable.image1Url,
    hasImage2: !!stable.image2Url,
    hasVideo: !!stable.videoUrl,
    frameCount: stable.extractedFrameUrls?.length ?? 0,
  });
  fetch('/api/workflow3d', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, workflow3d: stable }),
  }).then(res => {
    if (!res.ok) {
      console.error('[WORKFLOW3D-STORE] Save failed with status:', res.status);
    } else {
      console.log('[WORKFLOW3D-STORE] ✅ Workflow saved successfully');
    }
  }).catch((err) => {
    console.error('[WORKFLOW3D-STORE] Failed to save workflow:', err);
  });
}

/** Load workflow state from DB for a project */
export async function loadWorkflow3DFromDB(projectId: string): Promise<Workflow3DState | null> {
  try {
    console.log('[WORKFLOW3D-STORE] Loading workflow from DB for project:', projectId);
    const res = await fetch(`/api/workflow3d?projectId=${projectId}`);
    if (!res.ok) {
      console.log('[WORKFLOW3D-STORE] API returned non-ok status:', res.status);
      return null;
    }
    const data = await res.json() as any;
    const w = data.workflow3d;
    
    console.log('[WORKFLOW3D-STORE] API response:', {
      hasWorkflow: !!w,
      workflowKeys: w ? Object.keys(w) : [],
      step: w?.step,
      userPrompt: w?.userPrompt?.slice(0, 50),
    });
    
    if (!w) {
      console.log('[WORKFLOW3D-STORE] No workflow in response');
      return null;
    }
    
    if (!w.step || !w.userPrompt || w.step === 'idle') {
      console.log('[WORKFLOW3D-STORE] Workflow validation failed:', {
        hasStep: !!w.step,
        hasPrompt: !!w.userPrompt,
        isIdle: w.step === 'idle',
      });
      return null;
    }
    
    console.log('[WORKFLOW3D-STORE] ✅ Workflow loaded successfully:', {
      step: w.step,
      userPrompt: w.userPrompt?.slice(0, 50),
      hasImage1: !!w.image1Url,
      hasImage2: !!w.image2Url,
      hasVideo: !!w.videoUrl,
      frameCount: w.extractedFrameUrls?.length ?? 0,
    });
    
    return w as Workflow3DState;
  } catch (err) {
    console.error('[WORKFLOW3D-STORE] Error loading workflow:', err);
    return null;
  }
}

/** Clear workflow state from DB */
export function clearWorkflow3DFromDB(projectId: string): void {
  fetch(`/api/workflow3d?projectId=${projectId}`, { method: 'DELETE' }).catch(() => {});
}

export function resetWorkflow3D(projectId?: string) {
  if (projectId) clearPersistedWorkflow3D(projectId);
  workflow3dStore.set({ ...defaultState });
}

export function updateWorkflow3D(patch: Partial<Workflow3DState>) {
  workflow3dStore.set({ ...workflow3dStore.get(), ...patch });
}
