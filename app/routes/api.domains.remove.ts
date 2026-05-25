/**
 * API Route: Remove Custom Domain
 * DELETE /api/domains/remove
 * Removes a custom domain from Vercel and database
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { removeDomainFromVercelProject } from '~/lib/.server/vercel/client';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

interface RemoveDomainRequest {
  domainId: string;
}

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // Authenticate user
    const { user } = await requireAuth(request, context.cloudflare.env);
    
    if (!user) {
      return json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const body: RemoveDomainRequest = await request.json();
    const { domainId } = body;

    if (!domainId) {
      return json(
        { success: false, error: 'Missing domain ID' },
        { status: 400 }
      );
    }

    // Get domain from database
    let headers = new Headers();
    let supabase;
    
    try {
      supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    } catch (error) {
      console.error('[API-DOMAINS-REMOVE] Failed to create Supabase client:', error);
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    if (!supabase) {
      console.error('[API-DOMAINS-REMOVE] Supabase client is null');
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    const { data: domain, error: fetchError } = await supabase
      .from('custom_domains')
      .select('*')
      .eq('id', domainId)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !domain) {
      // Check if it's a schema cache issue
      if (fetchError?.code === 'PGRST205' || fetchError?.message?.includes('Could not find the table')) {
        console.error('[API-DOMAINS-REMOVE] Schema cache issue detected.');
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
        { success: false, error: 'Domain not found' },
        { status: 404 }
      );
    }

    // Get Vercel API token
    const vercelToken = context.cloudflare.env.VERCEL_API_TOKEN;
    if (!vercelToken) {
      return json(
        { success: false, error: 'Vercel API token not configured' },
        { status: 500 }
      );
    }

    const vercelTeamId = context.cloudflare.env.VERCEL_TEAM_ID;

    console.log('[API-DOMAINS-REMOVE] Removing domain:', {
      domainId,
      domainName: domain.domain_name,
      vercelProjectId: domain.vercel_project_id,
    });

    // Remove domain from Vercel
    const removeResult = await removeDomainFromVercelProject({
      apiToken: vercelToken,
      projectId: domain.vercel_project_id,
      domainName: domain.domain_name,
      teamId: vercelTeamId,
    });

    if (!removeResult.success) {
      console.warn('[API-DOMAINS-REMOVE] Vercel removal failed:', removeResult.error);
      // Continue with database deletion even if Vercel removal fails
    }

    // Remove from database
    const { error: deleteError } = await supabase
      .from('custom_domains')
      .delete()
      .eq('id', domainId);

    if (deleteError) {
      console.error('[API-DOMAINS-REMOVE] Database deletion error:', deleteError);
      
      // Check if it's a schema cache issue
      if (deleteError.code === 'PGRST205' || deleteError.message?.includes('Could not find the table')) {
        console.error('[API-DOMAINS-REMOVE] Schema cache issue detected.');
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
        { success: false, error: 'Failed to remove domain from database' },
        { status: 500 }
      );
    }

    // Clear custom domain from deployment if it matches
    await supabase
      .from('deployments')
      .update({ custom_domain: null })
      .eq('id', domain.deployment_id)
      .eq('custom_domain', domain.domain_name);

    console.log('[API-DOMAINS-REMOVE] Domain removed successfully');

    return json({
      success: true,
      message: 'Domain removed successfully',
    });
  } catch (error) {
    console.error('[API-DOMAINS-REMOVE] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
