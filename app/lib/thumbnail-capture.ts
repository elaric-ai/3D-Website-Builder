/**
 * Lightweight Thumbnail Capture System
 * Uses html2canvas loaded from CDN for reliable iframe capture
 */

export interface ThumbnailOptions {
  width?: number;
  height?: number;
  quality?: number;
}

// Load html2canvas from CDN
let html2canvasLoaded = false;
let html2canvasPromise: Promise<any> | null = null;

async function loadHtml2Canvas(): Promise<any> {
  if (html2canvasLoaded && (window as any).html2canvas) {
    return (window as any).html2canvas;
  }

  if (html2canvasPromise) {
    return html2canvasPromise;
  }

  html2canvasPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
    script.onload = () => {
      html2canvasLoaded = true;
      console.log('[THUMBNAIL] html2canvas loaded successfully');
      resolve((window as any).html2canvas);
    };
    script.onerror = () => {
      console.error('[THUMBNAIL] Failed to load html2canvas from CDN');
      reject(new Error('Failed to load html2canvas'));
    };
    document.head.appendChild(script);
  });

  return html2canvasPromise;
}

/**
 * Capture thumbnail from iframe preview
 * Uses a combination of techniques to capture blob URL iframes
 */
export async function captureIframeThumbnail(
  iframe: HTMLIFrameElement,
  options: ThumbnailOptions = {}
): Promise<string | null> {
  const { width = 1280, height = 720, quality = 0.85 } = options;

  try {
    console.log('[THUMBNAIL] Starting capture...');
    console.log('[THUMBNAIL] Target size:', width, 'x', height);
    
    // Get iframe document
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc || !iframeDoc.body) {
      console.error('[THUMBNAIL] Cannot access iframe document');
      return createPlaceholderThumbnail(width, height, quality);
    }

    console.log('[THUMBNAIL] Iframe document accessible');
    console.log('[THUMBNAIL] Iframe body size:', iframeDoc.body.scrollWidth, 'x', iframeDoc.body.scrollHeight);

    // Load html2canvas
    console.log('[THUMBNAIL] Loading html2canvas from CDN...');
    const html2canvas = await loadHtml2Canvas();
    console.log('[THUMBNAIL] html2canvas ready');
    
    // Wait for rendering
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Scroll to top
    if (iframeDoc.defaultView) {
      iframeDoc.defaultView.scrollTo(0, 0);
    }
    
    console.log('[THUMBNAIL] Capturing iframe content...');
    
    // Use the iframe's window for context
    const iframeWindow = iframe.contentWindow;
    if (!iframeWindow) {
      console.error('[THUMBNAIL] Cannot access iframe window');
      return createPlaceholderThumbnail(width, height, quality);
    }
    
    // Capture with minimal options to avoid issues
    const canvas = await html2canvas(iframeDoc.documentElement, {
      windowWidth: iframeWindow.innerWidth,
      windowHeight: iframeWindow.innerHeight,
      width: iframeWindow.innerWidth,
      height: iframeWindow.innerHeight,
      backgroundColor: null, // Preserve original background
      scale: 1,
      useCORS: false,
      allowTaint: false,
      logging: true, // Enable to see what's happening
      onclone: (clonedDoc: Document) => {
        console.log('[THUMBNAIL] Document cloned for capture');
        // Remove any problematic elements from the clone
        const scripts = clonedDoc.querySelectorAll('script, noscript');
        scripts.forEach(el => el.remove());
      },
    });

    console.log('[THUMBNAIL] Canvas captured, size:', canvas.width, 'x', canvas.height);
    
    if (!canvas || canvas.width === 0 || canvas.height === 0) {
      console.error('[THUMBNAIL] Invalid canvas captured');
      return createPlaceholderThumbnail(width, height, quality);
    }

    // Resize to target dimensions
    const resizedCanvas = document.createElement('canvas');
    resizedCanvas.width = width;
    resizedCanvas.height = height;
    const ctx = resizedCanvas.getContext('2d');
    
    if (!ctx) {
      console.error('[THUMBNAIL] Cannot get canvas context');
      return createPlaceholderThumbnail(width, height, quality);
    }

    // Fill white background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // Calculate scale to COVER
    const scaleX = width / canvas.width;
    const scaleY = height / canvas.height;
    const scale = Math.max(scaleX, scaleY);
    
    const scaledWidth = canvas.width * scale;
    const scaledHeight = canvas.height * scale;
    
    const x = (width - scaledWidth) / 2;
    const y = (height - scaledHeight) / 2;

    console.log('[THUMBNAIL] Scaling:', scale.toFixed(2), 'Final size:', Math.round(scaledWidth), 'x', Math.round(scaledHeight));

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, x, y, scaledWidth, scaledHeight);

    const dataUrl = resizedCanvas.toDataURL('image/jpeg', quality);
    console.log('[THUMBNAIL] ✅ Capture successful! Size:', dataUrl.length, 'bytes');
    
    if (dataUrl.length < 5000) {
      console.warn('[THUMBNAIL] ⚠️ Captured image is very small, using placeholder');
      return createPlaceholderThumbnail(width, height, quality);
    }
    
    return dataUrl;
  } catch (error) {
    console.error('[THUMBNAIL] ❌ Capture error:', error);
    return createPlaceholderThumbnail(width, height, quality);
  }
}

/**
 * Create a styled placeholder thumbnail
 */
function createPlaceholderThumbnail(
  width: number,
  height: number,
  quality: number
): string {
  console.log('[THUMBNAIL] Creating placeholder thumbnail');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Gradient background
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#667eea');
  gradient.addColorStop(1, '#764ba2');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  
  // Add text
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Preview', width / 2, height / 2 - 30);
  
  // Add subtitle
  ctx.font = '24px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillText('Click to view project', width / 2, height / 2 + 30);
  
  const result = canvas.toDataURL('image/jpeg', quality);
  console.log('[THUMBNAIL] Placeholder created, size:', result.length, 'bytes');
  return result;
}

/**
 * Save thumbnail to server
 */
export async function saveThumbnail(
  projectId: string,
  thumbnailData: string
): Promise<boolean> {
  try {
    console.log('[THUMBNAIL] Saving to server...');
    console.log('[THUMBNAIL] Data size:', thumbnailData.length, 'bytes');
    
    const response = await fetch('/api/projects/thumbnail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId,
        thumbnail: thumbnailData,
      }),
    });

    if (!response.ok) {
      console.error('[THUMBNAIL] ❌ HTTP error:', response.status, response.statusText);
      return false;
    }

    const result = await response.json() as { success?: boolean; error?: string };
    
    if (result.success) {
      console.log('[THUMBNAIL] ✅ Saved successfully to database');
      return true;
    } else {
      console.error('[THUMBNAIL] ❌ Save failed:', result.error);
      return false;
    }
  } catch (error) {
    console.error('[THUMBNAIL] ❌ Save error:', error);
    return false;
  }
}