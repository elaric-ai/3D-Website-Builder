/**
 * Asset Upload API
 * Uploads files to Cloudinary and returns the CDN URL
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { user } = await getCurrentUser(request, context.cloudflare.env);

  if (!user) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const env = context.cloudflare.env as any;
    const cloudName = env.CLOUDINARY_CLOUD_NAME;
    const apiKey = env.CLOUDINARY_API_KEY;
    const apiSecret = env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return json({ error: 'Cloudinary not configured' }, { status: 500 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return json({ error: 'No file provided' }, { status: 400 });
    }

    // Build Cloudinary upload URL
    const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;

    // Create timestamp and signature for authenticated upload
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = `elaric-assets/${user.id}`;

    // Build signature string
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}`;

    // Generate SHA-1 signature using Web Crypto API (Cloudflare Workers compatible)
    const encoder = new TextEncoder();
    const data = encoder.encode(paramsToSign + apiSecret);
    const hashBuffer = await crypto.subtle.digest('SHA-1', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const signature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    // Build upload form data
    const uploadFormData = new FormData();
    uploadFormData.append('file', file);
    uploadFormData.append('api_key', apiKey);
    uploadFormData.append('timestamp', timestamp);
    uploadFormData.append('signature', signature);
    uploadFormData.append('folder', folder);

    const response = await fetch(uploadUrl, {
      method: 'POST',
      body: uploadFormData,
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('[CLOUDINARY] Upload failed:', error);
      return json({ error: 'Upload failed' }, { status: 500 });
    }

    const result = await response.json() as any;

    console.log('[CLOUDINARY] ✅ Uploaded:', result.secure_url);

    // Also save to user_assets table so it appears in Cloud → Assets
    try {
      const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
      const db = createPlatformAdminClient(env);
      
      const assetName = (result.original_filename || file.name)
        .replace(/\.[^/.]+$/, '') // strip extension
        + '.' + (result.format || 'jpg');

      await db.from('user_assets').insert({
        user_id: user.id,
        name: assetName,
        url: result.secure_url,
        thumbnail_url: result.secure_url,
        mime_type: file.type || `image/${result.format}`,
        file_size: result.bytes,
        width: result.width,
        height: result.height,
        source: 'upload',
      });
      
      console.log('[CLOUDINARY] ✅ Saved to user_assets');
    } catch (dbErr) {
      // Non-fatal — asset is still uploaded to Cloudinary
      console.warn('[CLOUDINARY] Failed to save to user_assets:', dbErr);
    }

    return json({
      success: true,
      url: result.secure_url,
      publicId: result.public_id,
      format: result.format,
      resourceType: result.resource_type,
      width: result.width,
      height: result.height,
      bytes: result.bytes,
      originalFilename: result.original_filename,
    });
  } catch (error) {
    console.error('[CLOUDINARY] Error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Upload failed' },
      { status: 500 }
    );
  }
}
