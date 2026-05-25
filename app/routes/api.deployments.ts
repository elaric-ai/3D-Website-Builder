/**
 * Deployments API Route
 * Fetch deployment history for a project
 */

import { type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { createPlatformAdminClient } from '~/lib/.server/supabase.server';

export async function loader({ request, context }: LoaderFunctionArgs) {
  try {
    // Require authentication
    const { user } = await requireAuth(request, context.cloudflare.env);
    
    // Get project ID from query params
    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId');
    
    console.log('[DEPLOYMENTS-API] Fetching deployments:', {
      userId: user.id,
      projectId,
    });
    
    if (!projectId) {
      return Response.json(
        { error: 'Missing projectId parameter' },
        { status: 400 }
      );
    }
    
    // Get Supabase admin client (bypasses RLS)
    const supabase = createPlatformAdminClient(context.cloudflare.env);
    
    // Fetch deployments for this project
    // Note: For Bolt projects, project_id is NULL and projectId is stored in project_name
    // For cloud projects, project_id contains the UUID
    const { data: deployments, error } = await supabase
      .from('deployments')
      .select('*')
      .or(`project_id.eq.${projectId},project_name.eq.${projectId}`)
      .eq('user_id', user.id)
      .order('deployed_at', { ascending: false })
      .limit(50);
    
    if (error) {
      console.error('[DEPLOYMENTS-API] Failed to fetch deployments:', error);
      return Response.json(
        { error: 'Failed to fetch deployments' },
        { status: 500 }
      );
    }
    
    console.log('[DEPLOYMENTS-API] Found deployments:', {
      count: deployments?.length || 0,
      platforms: deployments?.map((d: any) => d.platform) || [],
      projectNames: deployments?.map((d: any) => d.project_name) || [],
      urls: deployments?.map((d: any) => d.url) || [],
      statuses: deployments?.map((d: any) => d.status) || [],
    });
    
    // Log first deployment details if exists
    if (deployments && deployments.length > 0) {
      console.log('[DEPLOYMENTS-API] Latest deployment details:', {
        id: deployments[0].id,
        url: deployments[0].url,
        status: deployments[0].status,
        platform: deployments[0].platform,
        deployed_at: deployments[0].deployed_at,
        project_name: deployments[0].project_name,
      });
    }
    
    return Response.json({
      success: true,
      deployments: deployments || [],
    });
  } catch (error) {
    console.error('[DEPLOYMENTS-API] Unexpected error:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}
