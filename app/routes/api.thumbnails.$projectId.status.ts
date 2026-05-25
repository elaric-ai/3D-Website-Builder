/**
 * API endpoint for thumbnail status
 * GET /api/thumbnails/:projectId/status
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

export async function loader({ request, params, context }: LoaderFunctionArgs) {
  try {
    console.log('[API] Thumbnail status request received');
    
    const { user, headers } = await requireAuth(request, context.cloudflare.env);
    const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    
    const { projectId } = params;
    
    if (!projectId) {
      return json({ success: false, error: 'Project ID required' }, { status: 400 });
    }
    
    // Verify project ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, thumbnail_status, thumbnail_job_id, thumbnail_generated_at')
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
    
    // Get latest job details if available
    let jobDetails = null;
    if (project.thumbnail_job_id) {
      const { data: job } = await supabase
        .from('thumbnail_jobs')
        .select('id, status, created_at, completed_at, error_message')
        .eq('id', project.thumbnail_job_id)
        .single();
      
      if (job) {
        jobDetails = {
          id: job.id,
          status: job.status,
          createdAt: job.created_at,
          completedAt: job.completed_at,
          error: job.error_message
        };
      }
    }
    
    return json({
      success: true,
      projectId,
      status: project.thumbnail_status,
      generatedAt: project.thumbnail_generated_at,
      job: jobDetails
    }, { headers });
    
  } catch (error) {
    console.error('[API] Thumbnail status error:', error);
    return json({ 
      success: false, 
      error: 'Internal server error' 
    }, { status: 500 });
  }
}