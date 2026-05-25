/**
 * POST /api/admin/extract-frames
 * Upload a video to Cloudinary and return frame URLs using Cloudinary's
 * time-offset transformation (so_X.X,f_jpg). No server-side ffmpeg needed.
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');

    const { user } = await getCurrentUser(request, context.cloudflare.env);
    if (!user) return json({ error: 'Unauthorized' }, { status: 401 });

    const supabase = createPlatformAdminClient(context.cloudflare.env);
    const { data: userData } = await supabase
      .from('users').select('is_admin').eq('id', user.id).single() as any;
    if (!userData?.is_admin) return json({ error: 'Admin access required' }, { status: 403 });

    const formData = await request.formData();
    const videoFile = formData.get('video') as File | null;
    const frameCount = parseInt(formData.get('frameCount') as string || '50', 10);

    if (!videoFile || videoFile.size === 0) {
      return json({ error: 'Video file is required' }, { status: 400 });
    }
    if (frameCount < 1 || frameCount > 200) {
      return json({ error: 'Frame count must be between 1 and 200' }, { status: 400 });
    }

    const env = context.cloudflare.env as any;
    const cloudName = env.CLOUDINARY_CLOUD_NAME;
    const apiKey = env.CLOUDINARY_API_KEY;
    const apiSecret = env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return json({ error: 'Cloudinary not configured' }, { status: 500 });
    }

    // ── 1. Upload video to Cloudinary ──────────────────────────────────────
    const folder = `elaric-assets/${user.id}`;
    const timestamp = Math.floor(Date.now() / 1000);

    // Signature: folder + timestamp + secret
    const sigString = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const sigBuffer = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(sigString));
    const signature = Array.from(new Uint8Array(sigBuffer))
      .map(b => b.toString(16).padStart(2, '0')).join('');

    const uploadForm = new FormData();
    uploadForm.append('file', videoFile);
    uploadForm.append('api_key', apiKey);
    uploadForm.append('folder', folder);
    uploadForm.append('timestamp', timestamp.toString());
    uploadForm.append('signature', signature);
    uploadForm.append('resource_type', 'video');

    const uploadRes = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
      { method: 'POST', body: uploadForm }
    );

    if (!uploadRes.ok) {
      const err = await uploadRes.text();
      console.error('[ADMIN-FRAMES] Cloudinary upload failed:', err);
      return json({ error: `Cloudinary upload failed: ${err}` }, { status: 500 });
    }

    const uploadData = await uploadRes.json() as any;
    const videoUrl: string = uploadData.secure_url;
    const durationSec: number = uploadData.duration || 10;

    console.log('[ADMIN-FRAMES] Video uploaded:', videoUrl, 'duration:', durationSec, 's');

    // ── 2. Generate frame URLs using Cloudinary time-offset transformation ──
    // Format: .../upload/so_X.X,f_jpg/v.../path.jpg
    const urlParts = videoUrl.split('/upload/');
    if (urlParts.length !== 2) {
      return json({ error: 'Unexpected Cloudinary URL format' }, { status: 500 });
    }

    const baseUrl = urlParts[0];
    // Replace video extension with .jpg for the frame URL
    const videoPath = urlParts[1].replace(/\.(mp4|mov|avi|webm|mkv)$/i, '.jpg');

    const frameUrls: string[] = [];
    const interval = durationSec / (frameCount - 1 || 1);

    for (let i = 0; i < frameCount; i++) {
      const t = Math.min(i * interval, durationSec);
      frameUrls.push(`${baseUrl}/upload/so_${t.toFixed(1)},f_jpg/${videoPath}`);
    }

    console.log('[ADMIN-FRAMES] Generated', frameUrls.length, 'frame URLs');

    return json({ success: true, videoUrl, frameUrls, durationSec, frameCount: frameUrls.length });
  } catch (error: any) {
    console.error('[ADMIN-FRAMES] Error:', error);
    return json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
