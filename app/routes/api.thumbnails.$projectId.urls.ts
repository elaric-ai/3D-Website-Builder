/**
 * API endpoint for thumbnail URLs
 * GET /api/thumbnails/:projectId/urls
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

export async function loader({ request, params, context }: LoaderFunctionArgs) {
  try {
    console.log('[API] Thumbnail URLs request received');
    
    const { user, headers } = await requireAuth(request, context.cloudflare.env);
    const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    
    const { projectId } = params;
    
    if (!projectId) {
      return json({ success: false, error: 'Project ID required' }, { status: 400 });
    }
    
    // Verify project ownership and get thumbnail URL
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, thumbnail_url')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();
    
    if (projectError) {
      console.log('[API] Project query error:', projectError);
      return json({ success: false, error: 'Database error' }, { status: 500 });
    }
    
    if (!project) {
      return json({ success: false, error: 'Project not found' }, { status: 404 });
    }
    
    if (!project.thumbnail_url) {
      return json({
        success: false,
        error: 'Thumbnail not available',
        status: 'pending'
      }, { status: 404 });
    }
    
    return json({
      success: true,
      projectId,
      thumbnailUrl: project.thumbnail_url
    }, { headers });
    
  } catch (error) {
    console.error('[API] Thumbnail URLs error:', error);
    return json({ 
      success: false, 
      error: 'Internal server error' 
    }, { status: 500 });
  }
}