/**
 * API Route: Test Vercel Domain Config
 * GET /api/domains/test-vercel?domainName=xxx
 * Tests what Vercel returns for a domain
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';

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

    // Get Vercel API token
    const vercelToken = context.cloudflare.env.VERCEL_API_TOKEN;
    if (!vercelToken) {
      return json(
        { success: false, error: 'Vercel API token not configured' },
        { status: 500 }
      );
    }

    const vercelTeamId = context.cloudflare.env.VERCEL_TEAM_ID;

    console.log('[TEST-VERCEL] Testing domain config:', { domainName });

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${vercelToken}`,
    };

    let apiUrl = `https://api.vercel.com/v6/domains/${domainName}/config`;
    if (vercelTeamId) {
      apiUrl += `?teamId=${vercelTeamId}`;
    }

    const response = await fetch(apiUrl, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json();
      return json({
        success: false,
        error: `Vercel API error: ${response.status}`,
        vercelError: errorData,
      });
    }

    const data = await response.json();
    
    console.log('[TEST-VERCEL] Full response:', JSON.stringify(data, null, 2));

    return json({
      success: true,
      domainName,
      fullResponse: data,
      fields: {
        aValues: data.aValues,
        aRecords: data.aRecords,
        cnames: data.cnames,
        cnameRecords: data.cnameRecords,
        txtRecords: data.txtRecords,
        txtValues: data.txtValues,
        mxRecords: data.mxRecords,
        nsRecords: data.nsRecords,
        verified: data.verified,
        misconfigured: data.misconfigured,
      },
    });
  } catch (error) {
    console.error('[TEST-VERCEL] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
