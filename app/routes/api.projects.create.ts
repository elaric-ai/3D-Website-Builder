/**
 * Simple project creation endpoint for voice mode
 * Creates a project entry in the database without authentication
 * This is needed when voice mode creates a project ID before user sends any messages
 */

import { json } from '@remix-run/cloudflare';
import type { ActionFunctionArgs } from '@remix-run/cloudflare';

/**
 * POST /api/projects/create - Create project entry in database
 */
export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { requireAuth } = await import('~/lib/.server/auth.server');
  const { getPlatformSupabase } = await import('~/lib/.server/supabase/client');
  
  try {
    // Check if user is authenticated
    const { user } = await requireAuth(request, context.cloudflare.env);
    
    // Parse request body
    const body = await request.json() as { projectId: string; name?: string };
    const { projectId, name = 'Voice Chat' } = body;
    
    // Validate input
    if (!projectId || typeof projectId !== 'string') {
      return json(
        { success: false, error: 'Project ID is required' },
        { status: 400 }
      );
    }
    
    console.log('[API-PROJECT-CREATE] Creating project:', projectId, 'for user:', user.id);
    
    const supabase = getPlatformSupabase(context.cloudflare.env as Env);
    
    // Check if project already exists
    const { data: existing } = await supabase
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .single();
    
    if (existing) {
      console.log('[API-PROJECT-CREATE] Project already exists:', projectId);
      return json({
        success: true,
        message: 'Project already exists'
      });
    }
    
    // Insert project with user_id
    const { data, error } = await supabase
      .from('projects')
      .insert({
        id: projectId,
        user_id: user.id,
        name,
        cloud_mode: 'default',
      })
      .select()
      .single();
    
    if (error) {
      console.error('[API-PROJECT-CREATE] Error creating project:', error);
      return json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }
    
    console.log('[API-PROJECT-CREATE] ✅ Project created successfully');
    
    return json({
      success: true,
      data: {
        id: data.id,
        name: data.name,
      },
      message: 'Project created successfully'
    });
  } catch (error) {
    console.error('[API-PROJECT-CREATE] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
