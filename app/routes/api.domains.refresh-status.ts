/**
 * API Route: Refresh Domain Status
 * POST /api/domains/refresh-status
 * Fetches the latest domain status from Vercel and updates the database
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { getDomainConfiguration } from '~/lib/.server/vercel/client';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

interface RefreshStatusRequest {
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
    const body: RefreshStatusRequest = await request.json();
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
      console.error('[API-DOMAINS-REFRESH] Failed to create Supabase client:', error);
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    if (!supabase) {
      console.error('[API-DOMAINS-REFRESH] Supabase client is null');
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
      if (fetchError?.code === 'PGRST205' || fetchError?.message?.includes('Could not find the table')) {
        console.error('[API-DOMAINS-REFRESH] Schema cache issue detected.');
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

    console.log('[API-DOMAINS-REFRESH] Refreshing domain status:', {
      domainId,
      domainName: domain.domain_name,
    });

    // Get latest configuration from Vercel
    const dnsConfig = await getDomainConfiguration({
      apiToken: vercelToken,
      domainName: domain.domain_name,
      teamId: vercelTeamId,
    });

    console.log('[API-DOMAINS-REFRESH] Got latest config from Vercel:', {
      verified: dnsConfig.verified,
      misconfigured: dnsConfig.misconfigured,
    });

    // Update database with latest status
    const { data: updatedDomain, error: updateError } = await supabase
      .from('custom_domains')
      .update({
        verified: dnsConfig.verified,
        misconfigured: dnsConfig.misconfigured,
        dns_records: dnsConfig.dnsRecords,
        status: dnsConfig.verified ? 'verified' : 'pending',
      })
      .eq('id', domainId)
      .select()
      .single();

    if (updateError) {
      console.error('[API-DOMAINS-REFRESH] Database update error:', updateError);
      
      if (updateError.code === 'PGRST205' || updateError.message?.includes('Could not find the table')) {
        console.error('[API-DOMAINS-REFRESH] Schema cache issue detected.');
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
        { success: false, error: 'Failed to update domain status' },
        { status: 500 }
      );
    }

    console.log('[API-DOMAINS-REFRESH] Domain status refreshed:', {
      verified: updatedDomain.verified,
      misconfigured: updatedDomain.misconfigured,
    });

    return json({
      success: true,
      domain: {
        id: updatedDomain.id,
        domainName: updatedDomain.domain_name,
        verified: updatedDomain.verified,
        misconfigured: updatedDomain.misconfigured,
        dnsRecords: updatedDomain.dns_records,
      },
    });
  } catch (error) {
    console.error('[API-DOMAINS-REFRESH] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
