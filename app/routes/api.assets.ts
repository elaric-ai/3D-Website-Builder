/**
 * Assets API — CRUD for user assets (uploaded + generated images)
 * GET    /api/assets        — list all assets for current user
 * POST   /api/assets        — save an asset record (after upload/generation)
 * DELETE /api/assets        — delete an asset
 */
import { json, type ActionFunctionArgs, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, context }: LoaderFunctionArgs) {
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');

  const { user } = await getCurrentUser(request, context.cloudflare.env);
  if (!user) return json({ error: 'Unauthorized' }, { status: 401 });

  // Get filter from query params: ?type=image or ?type=video or ?type=all (default)
  const url = new URL(request.url);
  const typeFilter = url.searchParams.get('type') || 'all';

  const db = createPlatformAdminClient(context.cloudflare.env);
  let query = db
    .from('user_assets')
    .select('*')
    .eq('user_id', user.id);

  // Apply mime_type filter based on type parameter
  if (typeFilter === 'image') {
    query = query.like('mime_type', 'image/%');
  } else if (typeFilter === 'video') {
    query = query.like('mime_type', 'video/%');
  } else {
    // 'all' or any other value - return both images and videos
    query = query.or('mime_type.like.image/%,mime_type.like.video/%');
  }

  const { data, error } = await query.order('created_at', { ascending: false });

  if (error) return json({ error: error.message }, { status: 500 });
  return json({ assets: data });
}

export async function action({ request, context }: ActionFunctionArgs) {
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');

  const { user } = await getCurrentUser(request, context.cloudflare.env);
  if (!user) return json({ error: 'Unauthorized' }, { status: 401 });

  const db = createPlatformAdminClient(context.cloudflare.env);
  const method = request.method.toUpperCase();

  if (method === 'POST') {
    const body = await request.json<{
      name: string;
      url: string;
      thumbnail_url?: string;
      mime_type?: string;
      file_size?: number;
      width?: number;
      height?: number;
      source: 'upload' | 'generated';
      prompt?: string;
    }>();

    const { data, error } = await db
      .from('user_assets')
      .insert({ ...body, user_id: user.id })
      .select()
      .single();

    if (error) return json({ error: error.message }, { status: 500 });
    return json({ asset: data });
  }

  if (method === 'DELETE') {
    const body = await request.json<{ id: string }>();
    const { error } = await db
      .from('user_assets')
      .delete()
      .eq('id', body.id)
      .eq('user_id', user.id);

    if (error) return json({ error: error.message }, { status: 500 });
    return json({ success: true });
  }

  return json({ error: 'Method not allowed' }, { status: 405 });
}
