/**
 * Video Assets API
 * Fetch and delete video assets
 */
import { json, type ActionFunctionArgs, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, context }: LoaderFunctionArgs) {
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { user } = await getCurrentUser(request, context.cloudflare.env);
  
  if (!user) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
    const db = createPlatformAdminClient(context.cloudflare.env);

    const { data: videos, error } = await db
      .from('user_assets')
      .select('*')
      .eq('user_id', user.id)
      .like('mime_type', 'video/%')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[VIDEOS-API] Fetch error:', error);
      return json({ error: 'Failed to fetch videos' }, { status: 500 });
    }

    return json({ videos: videos || [] });
  } catch (error: any) {
    console.error('[VIDEOS-API] Error:', error);
    return json({ error: error.message || 'Failed to fetch videos' }, { status: 500 });
  }
}

export async function action({ request, context }: ActionFunctionArgs) {
  if (request.method !== 'DELETE') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { user } = await getCurrentUser(request, context.cloudflare.env);
  
  if (!user) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await request.json<{ id: string }>();
    
    if (!id) {
      return json({ error: 'Video ID is required' }, { status: 400 });
    }

    const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
    const db = createPlatformAdminClient(context.cloudflare.env);

    // Delete from database
    const { error } = await db
      .from('user_assets')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      console.error('[VIDEOS-API] Delete error:', error);
      return json({ error: 'Failed to delete video' }, { status: 500 });
    }

    return json({ success: true });
  } catch (error: any) {
    console.error('[VIDEOS-API] Error:', error);
    return json({ error: error.message || 'Failed to delete video' }, { status: 500 });
  }
}
