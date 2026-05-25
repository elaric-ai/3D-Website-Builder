/**
 * API Route: Add Custom Domain
 * POST /api/domains/add
 * Adds a custom domain to a Vercel deployment
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { addDomainToVercelProject, getDomainConfiguration } from '~/lib/.server/vercel/client';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

interface AddDomainRequest {
  deploymentId: string;
  domainName: string;
  vercelProjectId: string;
}

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // Authenticate user
    const { user } = await requireAuth(request, context.cloudflare.env);
    
    if (!user) {
      return json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const body: AddDomainRequest = await request.json();
    const { deploymentId, domainName, vercelProjectId } = body;

    if (!deploymentId || !domainName || !vercelProjectId) {
      return json(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Validate domain name format
    const domainRegex = /^([a-z0-9]+(-[a-z0-9]+)*\.)+[a-z]{2,}$/i;
    if (!domainRegex.test(domainName)) {
      return json(
        { success: false, error: 'Invalid domain name format' },
        { status: 400 }
      );
    }

    // Get Vercel API token from environment
    const vercelToken = context.cloudflare.env.VERCEL_API_TOKEN;
    if (!vercelToken) {
      return json(
        { success: false, error: 'Vercel API token not configured' },
        { status: 500 }
      );
    }

    // Get Vercel team ID (optional)
    const vercelTeamId = context.cloudflare.env.VERCEL_TEAM_ID;

    console.log('[API-DOMAINS-ADD] Adding domain:', {
      userId: user.id,
      deploymentId,
      domainName,
      vercelProjectId,
    });

    // Add domain to Vercel project
    const addResult = await addDomainToVercelProject({
      apiToken: vercelToken,
      projectId: vercelProjectId,
      domainName,
      teamId: vercelTeamId,
    });

    if (!addResult.success) {
      return json(
        { success: false, error: addResult.error },
        { status: 400 }
      );
    }

    // Wait a moment for Vercel to process the domain
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Get DNS configuration
    const dnsConfig = await getDomainConfiguration({
      apiToken: vercelToken,
      domainName,
      teamId: vercelTeamId,
    });

    console.log('[API-DOMAINS-ADD] DNS config retrieved:', {
      verified: dnsConfig.verified,
      misconfigured: dnsConfig.misconfigured,
      recordsCount: dnsConfig.dnsRecords.length,
      records: dnsConfig.dnsRecords,
    });

    // Store in database
    let headers = new Headers();
    let supabase;
    
    try {
      supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    } catch (error) {
      console.error('[API-DOMAINS-ADD] Failed to create Supabase client:', error);
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    if (!supabase) {
      console.error('[API-DOMAINS-ADD] Supabase client is null');
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    // Always start with 'pending' status regardless of what Vercel returns
    // User must explicitly verify by clicking the Verify button
    // This prevents confusion when Vercel auto-verifies or returns cached status
    const { data: domainData, error: dbError } = await supabase
      .from('custom_domains')
      .insert({
        user_id: user.id,
        deployment_id: deploymentId,
        domain_name: domainName,
        status: 'pending', // Always start as pending
        platform: 'vercel',
        vercel_project_id: vercelProjectId,
        vercel_domain_id: addResult.domainId,
        dns_records: dnsConfig.dnsRecords && dnsConfig.dnsRecords.length > 0 ? dnsConfig.dnsRecords : null,
        verification_record: addResult.verificationRecord || null,
        verified: false, // Always start as not verified
        misconfigured: dnsConfig.misconfigured,
      })
      .select()
      .single();

    if (dbError) {
      console.error('[API-DOMAINS-ADD] Database error:', dbError);
      
      // Check if it's a schema cache issue
      if (dbError.code === 'PGRST205' || dbError.message?.includes('Could not find the table')) {
        console.error('[API-DOMAINS-ADD] Schema cache issue detected. Please reload PostgREST schema cache.');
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
        { success: false, error: 'Failed to save domain to database' },
        { status: 500 }
      );
    }

    console.log('[API-DOMAINS-ADD] Domain saved to database:', {
      id: domainData.id,
      domain_name: domainData.domain_name,
      dns_records_count: domainData.dns_records?.length || 0,
      dns_records: domainData.dns_records,
    });

    // Update deployment with custom domain
    if (addResult.verified) {
      await supabase
        .from('deployments')
        .update({ custom_domain: domainName })
        .eq('id', deploymentId);
    }

    console.log('[API-DOMAINS-ADD] Domain added successfully:', domainData.id);

    return json({
      success: true,
      domain: {
        id: domainData.id,
        domainName,
        verified: addResult.verified,
        dnsRecords: dnsConfig.dnsRecords,
        verificationRecord: addResult.verificationRecord,
      },
    });
  } catch (error) {
    console.error('[API-DOMAINS-ADD] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
