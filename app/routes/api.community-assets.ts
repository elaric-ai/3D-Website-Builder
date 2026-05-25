/**
 * API Route: Fetch Community Assets
 * GET /api/community-assets
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

export async function loader({ request, context }: LoaderFunctionArgs) {
  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);

  try {
    // Fetch active community assets from database
    const { data: assets, error } = await supabase
      .from('templates')
      .select('*')
      .eq('is_active', true)
      .eq('is_community_asset', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[COMMUNITY-ASSETS-API] Error fetching assets:', error);
      return json({ error: 'Failed to fetch community assets', assets: [] }, { status: 500, headers });
    }

    console.log('[COMMUNITY-ASSETS-API] Fetched', assets?.length || 0, 'community assets');

    return json({ success: true, assets: assets || [] }, { headers });
  } catch (error) {
    console.error('[COMMUNITY-ASSETS-API] Unexpected error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal server error', assets: [] },
      { status: 500, headers }
    );
  }
}
