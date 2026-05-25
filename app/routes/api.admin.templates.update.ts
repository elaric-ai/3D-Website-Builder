/**
 * API Route: Update Template (Admin Only)
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
    const { uploadToCloudinary, deleteFromCloudinary } = await import('~/lib/.server/cloudinary.server');

    const { user } = await getCurrentUser(request, context.cloudflare.env);

    if (!user) {
      return json({ error: 'Unauthorized. Please sign in.' }, { status: 401 });
    }

    console.log('[ADMIN UPDATE] User authenticated:', user.id, user.email);

    const supabase = createPlatformAdminClient(context.cloudflare.env);

    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('is_admin')
      .eq('id', user.id)
      .single() as any;

    if (userError || !userData?.is_admin) {
      return json({ error: 'Unauthorized. Admin access required.' }, { status: 403 });
    }

    // Parse form data
    const formData = await request.formData();
    const templateId = formData.get('id') as string;
    const title = formData.get('title') as string | null;
    const category = formData.get('category') as string | null;
    const description = formData.get('description') as string | null;
    const prompt = formData.get('prompt') as string | null;
    const isPremium = formData.get('is_premium') as string | null;
    const isCommunityAsset = formData.get('is_community_asset') as string | null;
    const isActive = formData.get('is_active') as string | null;
    const thumbnailFile = formData.get('thumbnail') as File | null;

    console.log('[ADMIN UPDATE] Template ID:', templateId);

    if (!templateId) {
      return json({ error: 'Template ID is required' }, { status: 400 });
    }

    // Build update object
    const updates: any = { updated_at: new Date().toISOString() };
    if (title?.trim()) updates.title = title.trim();
    if (category?.trim()) updates.category = category.trim();
    if (description !== null) updates.description = description?.trim() || null;
    if (prompt?.trim()) updates.prompt = prompt.trim();

    // Checkboxes only send a value when checked — use sentinel hidden fields to detect presence
    if (formData.get('_is_community_asset_field') === '1') {
      updates.is_community_asset = isCommunityAsset === 'true';
    }
    if (formData.get('_is_premium_field') === '1') {
      updates.is_premium = isPremium === 'true';
    }
    if (formData.get('_is_active_field') === '1') {
      updates.is_active = isActive === 'true';
    }

    // Handle thumbnail update
    if (thumbnailFile && thumbnailFile.size > 0) {
      console.log('[ADMIN UPDATE] Uploading new thumbnail...');

      // Get old thumbnail URL to delete it
      const { data: oldTemplate } = await supabase
        .from('templates')
        .select('thumbnail_url')
        .eq('id', templateId)
        .single() as any;

      const uploadResult = await uploadToCloudinary(
        thumbnailFile,
        'templates',
        context.cloudflare.env as Record<string, string>,
      );
      updates.thumbnail_url = uploadResult.secure_url;
      console.log('[ADMIN UPDATE] New thumbnail uploaded:', uploadResult.secure_url);

      // Delete old thumbnail from Cloudinary
      if ((oldTemplate as any)?.thumbnail_url) {
        try {
          const publicId = extractPublicIdFromUrl((oldTemplate as any).thumbnail_url);
          if (publicId) await deleteFromCloudinary(publicId);
        } catch (e) {
          console.warn('[ADMIN UPDATE] Failed to delete old thumbnail:', e);
        }
      }
    }

    const { data: template, error: updateError } = await supabase
      .from('templates')
      .update(updates)
      .eq('id', templateId)
      .select()
      .single() as any;

    if (updateError) {
      console.error('[ADMIN UPDATE] Template update error:', updateError);
      return json({ error: 'Failed to update template: ' + updateError.message }, { status: 500 });
    }

    console.log('[ADMIN UPDATE] Template updated successfully');
    return json({ success: true, template });
  } catch (error) {
    console.error('[ADMIN UPDATE] Unexpected error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 },
    );
  }
}

function extractPublicIdFromUrl(url: string): string | null {
  try {
    const match = url.match(/\/v\d+\/(.+)\.\w+$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}
