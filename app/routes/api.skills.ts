/**
 * Skills API - CRUD for user skills
 * GET    /api/skills        - list all skills for current user
 * POST   /api/skills        - create a skill
 * PUT    /api/skills        - update a skill
 * DELETE /api/skills        - delete a skill
 */
import { json, type ActionFunctionArgs, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, context }: LoaderFunctionArgs) {
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');

  const { user } = await getCurrentUser(request, context.cloudflare.env);
  if (!user) return json({ error: 'Unauthorized' }, { status: 401 });

  const db = createPlatformAdminClient(context.cloudflare.env);
  const { data, error } = await db
    .from('user_skills')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('[SKILLS-API] List error:', error);
    return json({ error: error.message }, { status: 500 });
  }

  return json({ skills: data });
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
      slug: string;
      description?: string;
      content: string;
      category?: string;
    }>();

    const { data, error } = await db
      .from('user_skills')
      .insert({ ...body, user_id: user.id })
      .select()
      .single();

    if (error) {
      console.error('[SKILLS-API] Create error:', error);
      return json({ error: error.message }, { status: 500 });
    }
    return json({ skill: data });
  }

  if (method === 'PUT') {
    const body = await request.json<{
      id: string;
      name?: string;
      slug?: string;
      description?: string;
      content?: string;
      category?: string;
    }>();

    const { id, ...updates } = body;
    const { data, error } = await db
      .from('user_skills')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error) {
      console.error('[SKILLS-API] Update error:', error);
      return json({ error: error.message }, { status: 500 });
    }
    return json({ skill: data });
  }

  if (method === 'DELETE') {
    const body = await request.json<{ id: string }>();
    const { error } = await db
      .from('user_skills')
      .delete()
      .eq('id', body.id)
      .eq('user_id', user.id);

    if (error) {
      console.error('[SKILLS-API] Delete error:', error);
      return json({ error: error.message }, { status: 500 });
    }
    return json({ success: true });
  }

  return json({ error: 'Method not allowed' }, { status: 405 });
}
