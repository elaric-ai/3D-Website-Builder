/**
 * API Route: Create Template (Admin Only)
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // Use getCurrentUser which reads the session from cookie without extra network calls
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
    const { uploadToCloudinary } = await import('~/lib/.server/cloudinary.server');

    const { user } = await getCurrentUser(request, context.cloudflare.env);

    if (!user) {
      return json({ error: 'Unauthorized. Please sign in.' }, { status: 401 });
    }

    console.log('[ADMIN CREATE] User authenticated:', user.id, user.email);

    // Use admin client (service role) to check is_admin — avoids extra auth network calls
    const supabase = createPlatformAdminClient(context.cloudflare.env);

    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('is_admin')
      .eq('id', user.id)
      .single() as any;

    console.log('[ADMIN CREATE] User data:', userData, 'error:', userError);

    if (userError || !userData?.is_admin) {
      return json({ error: 'Unauthorized. Admin access required.' }, { status: 403 });
    }

    console.log('[ADMIN CREATE] Admin verified, processing form data');

    // Parse form data
    const formData = await request.formData();
    const title = formData.get('title') as string;
    const category = formData.get('category') as string;
    const description = formData.get('description') as string;
    const prompt = formData.get('prompt') as string;
    const isPremium = formData.get('is_premium') === 'true';
    const isCommunityAsset = formData.get('is_community_asset') === 'true';
    const thumbnailFile = formData.get('thumbnail') as File | null;

    console.log('[ADMIN CREATE] Form data:', {
      title,
      category,
      promptLength: prompt?.length,
      hasThumbnail: !!thumbnailFile,
      thumbnailSize: thumbnailFile?.size,
    });

    // Validate required fields
    if (!title?.trim()) {
      return json({ error: 'Title is required.' }, { status: 400 });
    }
    if (!category?.trim()) {
      return json({ error: 'Category is required.' }, { status: 400 });
    }
    if (!prompt?.trim()) {
      return json({ error: 'Prompt is required.' }, { status: 400 });
    }
    if (!thumbnailFile || thumbnailFile.size === 0) {
      return json({ error: 'Thumbnail image is required.' }, { status: 400 });
    }

    console.log('[ADMIN CREATE] Uploading thumbnail to Cloudinary...');

    // Upload thumbnail to Cloudinary
    const uploadResult = await uploadToCloudinary(
      thumbnailFile,
      'templates',
      context.cloudflare.env as Record<string, string>,
    );

    console.log('[ADMIN CREATE] Thumbnail uploaded:', uploadResult.secure_url);

    // Insert template into database
    const { data: template, error: insertError } = await supabase
      .from('templates')
      .insert({
        title: title.trim(),
        category: category.trim(),
        description: description?.trim() || null,
        prompt: prompt.trim(),
        thumbnail_url: uploadResult.secure_url,
        is_premium: isPremium,
        is_community_asset: isCommunityAsset,
        created_by: user.id,
      })
      .select()
      .single() as any;

    if (insertError) {
      console.error('[ADMIN CREATE] Template creation error:', insertError);
      return json({ error: 'Failed to create template: ' + insertError.message }, { status: 500 });
    }

    console.log('[ADMIN CREATE] Template created successfully:', (template as any).id);

    return json({ success: true, template });
  } catch (error) {
    console.error('[ADMIN CREATE] Unexpected error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 },
    );
  }
}
