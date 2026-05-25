/**
 * API Route to Delete a Project
 * POST /api/chat/delete
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { requireAuth } = await import('~/lib/.server/auth.server');
  const { createPlatformSupabaseClient } = await import('~/lib/.server/supabase.server');
  
  try {
    // Get current user with proper auth
    const { user, headers } = await requireAuth(request, context.cloudflare.env);
    
    if (!user) {
      console.error('[CHAT-DELETE-API] No user found');
      return json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    
    console.log('[CHAT-DELETE-API] User:', user.id);
    
    // Parse request body
    const { projectId } = await request.json<{ projectId: string }>();
    
    if (!projectId) {
      console.error('[CHAT-DELETE-API] No projectId provided');
      return json({ success: false, error: 'Project ID required' }, { status: 400 });
    }
    
    console.log('[CHAT-DELETE-API] Deleting project:', projectId);
    
    const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    
    // Verify ownership and soft delete (set status to 'deleted')
    const { data, error } = await supabase
      .from('projects')
      .update({ status: 'deleted' })
      .eq('id', projectId)
      .eq('user_id', user.id)
      .select();
    
    if (error) {
      console.error('[CHAT-DELETE-API] Supabase error:', error);
      return json({ success: false, error: error.message }, { status: 500 });
    }
    
    console.log('[CHAT-DELETE-API] Delete result:', data);
    
    if (!data || data.length === 0) {
      console.error('[CHAT-DELETE-API] Project not found or not owned by user');
      return json({ success: false, error: 'Project not found or not owned by user' }, { status: 404 });
    }
    
    console.log('[CHAT-DELETE-API] Project deleted successfully');
    return json({ success: true });
  } catch (error) {
    console.error('[CHAT-DELETE-API] Error:', error);
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to delete project' },
      { status: 500 }
    );
  }
}
