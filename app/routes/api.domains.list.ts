/**
 * API Route: List Custom Domains
 * GET /api/domains/list?deploymentId=xxx
 * Lists all custom domains for a deployment
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

export async function loader({ request, context }: LoaderFunctionArgs) {
  try {
    // Authenticate user
    const { user } = await requireAuth(request, context.cloudflare.env);
    
    if (!user) {
      return json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    // Get deployment ID or project name from query params
    const url = new URL(request.url);
    const deploymentId = url.searchParams.get('deploymentId');
    const projectName = url.searchParams.get('projectName');

    if (!deploymentId && !projectName) {
      return json(
        { success: false, error: 'Missing deployment ID or project name' },
        { status: 400 }
      );
    }

    // Get domains from database
    let headers = new Headers();
    let supabase;
    
    try {
      supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    } catch (error) {
      console.error('[API-DOMAINS-LIST] Failed to create Supabase client:', error);
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    if (!supabase) {
      console.error('[API-DOMAINS-LIST] Supabase client is null');
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    // If projectName is provided, fetch all domains for all deployments of that project
    // Otherwise, fetch domains for a specific deployment
    let query = supabase
      .from('custom_domains')
      .select('*')
      .eq('user_id', user.id);

    if (projectName) {
      // Fetch all deployments for this project first
      const { data: deployments, error: deploymentError } = await supabase
        .from('deployments')
        .select('id')
        .eq('user_id', user.id)
        .eq('project_name', projectName);

      if (deploymentError) {
        console.error('[API-DOMAINS-LIST] Failed to fetch deployments:', deploymentError);
        return json(
          { success: false, error: 'Failed to fetch project deployments' },
          { status: 500 }
        );
      }

      const deploymentIds = deployments?.map(d => d.id) || [];
      
      if (deploymentIds.length === 0) {
        console.log('[API-DOMAINS-LIST] No deployments found for project:', projectName);
        return json({
          success: true,
          domains: [],
        });
      }

      // Fetch domains for all deployments of this project
      query = query.in('deployment_id', deploymentIds);
    } else if (deploymentId) {
      // Fetch domains for specific deployment
      query = query.eq('deployment_id', deploymentId);
    }

    const { data: domains, error } = await query.order('created_at', { ascending: false });

    if (error) {
      console.error('[API-DOMAINS-LIST] Database error:', error);
      
      // Check if it's a schema cache issue
      if (error.code === 'PGRST205' || error.message?.includes('Could not find the table')) {
        console.error('[API-DOMAINS-LIST] Schema cache issue detected. Please reload PostgREST schema cache.');
        return json(
          { 
            success: false, 
            error: 'Database schema not ready. Please try again in a moment.',
            hint: 'Run: NOTIFY pgrst, \'reload schema\'; in Supabase SQL Editor'
          },
          { status: 503 }
        );
      }
      
      return json(
        { success: false, error: 'Failed to fetch domains' },
        { status: 500 }
      );
    }

    return json({
      success: true,
      domains: domains || [],
    });
  } catch (error) {
    console.error('[API-DOMAINS-LIST] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
