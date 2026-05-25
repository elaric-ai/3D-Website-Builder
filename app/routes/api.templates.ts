import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';

export async function loader({ request, context }: LoaderFunctionArgs) {
  if (request.method !== 'GET') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  const headers = new Headers();
  const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);

  try {
    // Fetch active templates (exclude community assets)
    const { data: templates, error } = await supabase
      .from('templates')
      .select('id, title, category, prompt, thumbnail_url, is_premium')
      .eq('is_active', true)
      .eq('is_community_asset', false)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[API] Failed to fetch templates:', error);
      return json({ templates: [], error: error.message }, { status: 500 });
    }

    return json({ templates: templates || [] }, { headers });
  } catch (error) {
    console.error('[API] Unexpected error fetching templates:', error);
    return json({ templates: [], error: 'Internal server error' }, { status: 500 });
  }
}
