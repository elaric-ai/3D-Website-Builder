/**
 * API Route: Delete Template (Admin Only)
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    const { getCurrentUser } = await import('~/lib/.server/auth.server');
    const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
    const { deleteFromCloudinary } = await import('~/lib/.server/cloudinary.server');

    const { user } = await getCurrentUser(request, context.cloudflare.env);

    if (!user) {
      return json({ error: 'Unauthorized. Please sign in.' }, { status: 401 });
    }

    console.log('[ADMIN DELETE] User authenticated:', user.id, user.email);

    const supabase = createPlatformAdminClient(context.cloudflare.env);

    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('is_admin')
      .eq('id', user.id)
      .single() as any;

    if (userError || !userData?.is_admin) {
      return json({ error: 'Unauthorized. Admin access required.' }, { status: 403 });
    }

    const { templateId } = await request.json();

    if (!templateId) {
      return json({ error: 'Template ID is required' }, { status: 400 });
    }

    console.log('[ADMIN DELETE] Template ID:', templateId);

    // Get template thumbnail URL before deleting
    const { data: template, error: fetchError } = await supabase
      .from('templates')
      .select('thumbnail_url')
      .eq('id', templateId)
      .single() as any;

    if (fetchError || !template) {
      return json({ error: 'Template not found' }, { status: 404 });
    }

    // Delete from database
    const { error: deleteError } = await supabase
      .from('templates')
      .delete()
      .eq('id', templateId) as any;

    if (deleteError) {
      console.error('[ADMIN DELETE] Template deletion error:', deleteError);
      return json({ error: 'Failed to delete template: ' + deleteError.message }, { status: 500 });
    }

    // Delete thumbnail from Cloudinary (best-effort)
    if ((template as any)?.thumbnail_url) {
      try {
        const publicId = extractPublicIdFromUrl((template as any).thumbnail_url);
        if (publicId) await deleteFromCloudinary(publicId);
      } catch (e) {
        console.warn('[ADMIN DELETE] Failed to delete thumbnail from Cloudinary:', e);
      }
    }

    console.log('[ADMIN DELETE] Template deleted successfully');
    return json({ success: true });
  } catch (error) {
    console.error('[ADMIN DELETE] Unexpected error:', error);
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
