/**
 * API Route: Debug Domain Records
 * GET /api/domains/debug?domainName=xxx
 * Shows what's stored in the database for a domain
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

    // Get domain name from query params
    const url = new URL(request.url);
    const domainName = url.searchParams.get('domainName');

    if (!domainName) {
      return json(
        { success: false, error: 'Missing domain name' },
        { status: 400 }
      );
    }

    // Get domain from database
    let headers = new Headers();
    let supabase;
    
    try {
      supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    } catch (error) {
      console.error('[API-DOMAINS-DEBUG] Failed to create Supabase client:', error);
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    if (!supabase) {
      console.error('[API-DOMAINS-DEBUG] Supabase client is null');
      return json(
        { success: false, error: 'Database connection failed' },
        { status: 500 }
      );
    }
    
    const { data: domain, error } = await supabase
      .from('custom_domains')
      .select('*')
      .eq('domain_name', domainName)
      .eq('user_id', user.id)
      .single();

    if (error) {
      console.error('[API-DOMAINS-DEBUG] Database error:', error);
      return json(
        { success: false, error: 'Failed to fetch domain', dbError: error },
        { status: 500 }
      );
    }

    if (!domain) {
      return json(
        { success: false, error: 'Domain not found' },
        { status: 404 }
      );
    }

    return json({
      success: true,
      domain: {
        id: domain.id,
        domain_name: domain.domain_name,
        status: domain.status,
        verified: domain.verified,
        misconfigured: domain.misconfigured,
        dns_records: domain.dns_records,
        verification_record: domain.verification_record,
        created_at: domain.created_at,
        updated_at: domain.updated_at,
      },
    });
  } catch (error) {
    console.error('[API-DOMAINS-DEBUG] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
