/**
 * POST /api/chat/truncate
 * Deletes all chat messages after a given message_order for a project.
 * Used by the checkpoint/revert feature to trim history after reverting.
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');

  const { user } = await getCurrentUser(request, context.cloudflare.env);
  if (!user) {
    return json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { projectId, keepUpToMessageOrder } = await request.json<{
    projectId: string;
    keepUpToMessageOrder: number; // inclusive — keep messages with order <= this value
  }>();

  if (!projectId || keepUpToMessageOrder === undefined) {
    return json({ success: false, error: 'Missing projectId or keepUpToMessageOrder' }, { status: 400 });
  }

  const supabase = createPlatformAdminClient(context.cloudflare.env);

  // Get the session for this project
  const { data: session } = await supabase
    .from('chat_sessions')
    .select('id')
    .eq('user_id', user.id)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single() as any;

  if (!session) {
    return json({ success: false, error: 'Session not found' }, { status: 404 });
  }

  const { error } = await supabase
    .from('chat_messages')
    .delete()
    .eq('session_id', (session as any).id)
    .eq('user_id', user.id)
    .gt('message_order', keepUpToMessageOrder) as any;

  if (error) {
    console.error('[TRUNCATE-API] Error deleting messages:', error);
    return json({ success: false, error: error.message }, { status: 500 });
  }

  console.log(`[TRUNCATE-API] ✅ Deleted messages after order ${keepUpToMessageOrder} for project ${projectId}`);
  return json({ success: true });
}
