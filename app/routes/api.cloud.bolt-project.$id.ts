/**
 * API endpoint to fetch Bolt project and its cloud_project_id
 * Used by the frontend to initialize cloud features
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, params, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { createPlatformSupabaseClient } = await import('~/lib/.server/supabase.server');
  
  try {
    const { id } = params;

    if (!id) {
      return json({ success: false, error: 'Project ID is required' }, { status: 400 });
    }

    const headers = new Headers();
    const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);

    // Get the authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return json({ success: false, error: 'Unauthorized' }, { status: 401, headers });
    }

    // Fetch the Bolt project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, name, cloud_project_id, user_id')
      .eq('id', id)
      .eq('user_id', user.id) // Ensure user owns this project
      .single();

    if (projectError) {
      if (projectError.code === 'PGRST116') {
        // Not found
        return json({ success: false, error: 'Project not found' }, { status: 404, headers });
      }
      console.error('[BOLT-PROJECT-API] Error fetching project:', projectError);
      return json({ success: false, error: projectError.message }, { status: 500, headers });
    }

    return json(
      {
        success: true,
        data: {
          id: project.id,
          name: project.name,
          cloud_project_id: project.cloud_project_id,
        },
      },
      { headers }
    );
  } catch (error) {
    console.error('[BOLT-PROJECT-API] Unexpected error:', error);
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    );
  }
}
