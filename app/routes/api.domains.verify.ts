/**
 * API Route: Verify Custom Domain
 * POST /api/domains/verify
 * Verifies a custom domain's DNS configuration
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { verifyDomainOnVercel, getDomainConfiguration } from '~/lib/.server/vercel/client';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

interface VerifyDomainRequest {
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
    const body: VerifyDomainRequest = await request.json();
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
      console.error('[API-DOMAINS-VERIFY] Failed to create Supabase client:', error);
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    if (!supabase) {
      console.error('[API-DOMAINS-VERIFY] Supabase client is null');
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
        console.error('[API-DOMAINS-VERIFY] Schema cache issue detected.');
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

    console.log('[API-DOMAINS-VERIFY] Verifying domain:', {
      domainId,
      domainName: domain.domain_name,
      vercelProjectId: domain.vercel_project_id,
    });

    // Verify domain on Vercel
    const verifyResult = await verifyDomainOnVercel({
      apiToken: vercelToken,
      projectId: domain.vercel_project_id,
      domainName: domain.domain_name,
      teamId: vercelTeamId,
    });

    // Get updated DNS configuration
    const dnsConfig = await getDomainConfiguration({
      apiToken: vercelToken,
      domainName: domain.domain_name,
      teamId: vercelTeamId,
    });

    // Update database
    const updateData: any = {
      verified: verifyResult.verified,
      misconfigured: dnsConfig.misconfigured,
      dns_records: dnsConfig.dnsRecords,
      updated_at: new Date().toISOString(),
    };

    if (verifyResult.verified) {
      updateData.status = 'verified';
      updateData.verified_at = new Date().toISOString();
    } else if (!verifyResult.success) {
      updateData.status = 'failed';
      updateData.error_message = verifyResult.error;
    }

    const { data: updatedDomain, error: updateError } = await supabase
      .from('custom_domains')
      .update(updateData)
      .eq('id', domainId)
      .select()
      .single();

    if (updateError) {
      console.error('[API-DOMAINS-VERIFY] Database update error:', updateError);
    }

    // Update deployment if verified
    if (verifyResult.verified) {
      await supabase
        .from('deployments')
        .update({ custom_domain: domain.domain_name })
        .eq('id', domain.deployment_id);
    }

    console.log('[API-DOMAINS-VERIFY] Verification complete:', {
      verified: verifyResult.verified,
      misconfigured: dnsConfig.misconfigured,
    });

    return json({
      success: true,
      domain: {
        id: domainId,
        domainName: domain.domain_name,
        verified: verifyResult.verified,
        misconfigured: dnsConfig.misconfigured,
        dnsRecords: dnsConfig.dnsRecords,
        status: updateData.status,
      },
    });
  } catch (error) {
    console.error('[API-DOMAINS-VERIFY] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
