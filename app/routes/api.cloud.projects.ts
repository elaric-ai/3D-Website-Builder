import { type ActionFunctionArgs, type LoaderFunctionArgs, json } from '@remix-run/cloudflare';
import { v4 as uuidv4 } from 'uuid';
import type { Project, ApiResponse } from '~/types/cloud';

/**
 * Get authenticated user from request (using cookies)
 */
async function getAuthenticatedUser(request: Request, env: any) {
  // Import server-only modules
  const { createPlatformSupabaseClient } = await import('~/lib/.server/supabase.server');
  
  try {
    // Create Supabase client that reads from cookies
    const headers = new Headers();
    const supabase = createPlatformSupabaseClient(request, headers, env);
    
    // Get user from session (cookies)
    const { data: { user }, error } = await supabase.auth.getUser();

    if (error || !user) {
      return { user: null, error: 'Not authenticated' };
    }

    return { user, error: null };
  } catch (error) {
    console.error('[AUTH] Error getting user:', error);
    return { user: null, error: 'Authentication failed' };
  }
}

/**
 * GET /api/cloud/projects - List all projects
 * GET /api/cloud/projects?id=xxx - Get specific project
 */
export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getPlatformSupabase } = await import('~/lib/.server/supabase/client');
  const { createPlatformSupabaseClient } = await import('~/lib/.server/supabase.server');
  
  try {
    // 🔒 AUTHENTICATE USER
    const headers = new Headers();
    const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    
    if (!user) {
      console.warn('[PROJECTS-API] Unauthorized access attempt');
      return json<ApiResponse>({ success: false, error: authError?.message || 'Unauthorized' }, { status: 401 });
    }

    console.log('[PROJECTS-API] ✅ User authenticated:', user.id);

    const url = new URL(request.url);
    const projectId = url.searchParams.get('id');

    if (projectId) {
      // Get specific project - verify ownership
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .eq('user_id', user.id)  // ← Only get if user owns it
        .single();

      if (error) {
        console.error('[PROJECTS-API] Error fetching project:', error);
        return json<ApiResponse>({ success: false, error: 'Project not found or unauthorized' }, { status: 404 });
      }

      return json<ApiResponse<Project>>({
        success: true,
        data: {
          id: data.id,
          name: data.name,
          cloudMode: data.cloud_mode,
          supabaseUrl: data.supabase_url,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        },
      });
    }

    // List all projects - only user's projects
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('user_id', user.id)  // ← Only get user's projects
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[PROJECTS-API] Error listing projects:', error);
      return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
    }

    console.log('[PROJECTS-API] Found', data.length, 'projects for user');

    const projects: Project[] = data.map((p) => ({
      id: p.id,
      name: p.name,
      cloudMode: p.cloud_mode,
      supabaseUrl: p.supabase_url,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }));

    return json<ApiResponse<Project[]>>({ success: true, data: projects });
  } catch (error) {
    console.error('[PROJECTS-API] Unexpected error:', error);
    return json<ApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/cloud/projects - Create new project
 * PUT /api/cloud/projects - Update project
 * DELETE /api/cloud/projects - Delete project
 */
export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { getPlatformSupabase, createProjectSchema, deleteProjectSchema } = await import('~/lib/.server/supabase/client');
  
  const method = request.method;

  try {
    // 🔒 AUTHENTICATE USER
    const { user, error: authError } = await getAuthenticatedUser(request, context.cloudflare.env);
    if (!user) {
      console.warn('[PROJECTS-API] Unauthorized action attempt');
      return json<ApiResponse>({ success: false, error: authError || 'Unauthorized' }, { status: 401 });
    }

    console.log('[PROJECTS-API] ✅ User authenticated for action:', user.id);

    const supabase = getPlatformSupabase(context.cloudflare.env as Env);

    if (method === 'POST') {
      // Create new project
      const body = await request.json();
      const { name } = body;

      if (!name || typeof name !== 'string') {
        return json<ApiResponse>({ success: false, error: 'Project name is required' }, { status: 400 });
      }

      const projectId = uuidv4();

      // Insert project with user_id
      const { data, error } = await supabase
        .from('projects')
        .insert({
          id: projectId,
          user_id: user.id,  // ← Set owner
          name,
          cloud_mode: 'default',
        })
        .select()
        .single();

      if (error) {
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      // Create project schema
      await createProjectSchema(projectId, context.cloudflare.env as Env);

      return json<ApiResponse<Project>>({
        success: true,
        data: {
          id: data.id,
          name: data.name,
          cloudMode: data.cloud_mode,
          createdAt: data.created_at,
        },
        message: 'Project created successfully',
      });
    }

    if (method === 'PUT') {
      // Update project
      const body = await request.json();
      const { id, name } = body;

      if (!id) {
        return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
      }

      const updates: any = {};
      if (name) updates.name = name;

      // Only update if user owns the project
      const { data, error } = await supabase
        .from('projects')
        .update(updates)
        .eq('id', id)
        .eq('user_id', user.id)  // ← Only update if user owns it
        .select()
        .single();

      if (error) {
        return json<ApiResponse>({ success: false, error: 'Project not found or unauthorized' }, { status: 404 });
      }

      return json<ApiResponse<Project>>({
        success: true,
        data: {
          id: data.id,
          name: data.name,
          cloudMode: data.cloud_mode,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        },
        message: 'Project updated successfully',
      });
    }

    if (method === 'DELETE') {
      // Delete project
      const body = await request.json();
      const { id } = body;

      if (!id) {
        return json<ApiResponse>({ success: false, error: 'Project ID is required' }, { status: 400 });
      }

      // Verify ownership before deleting
      const { data: project } = await supabase
        .from('projects')
        .select('user_id')
        .eq('id', id)
        .single();

      if (!project || project.user_id !== user.id) {
        return json<ApiResponse>({ success: false, error: 'Project not found or unauthorized' }, { status: 404 });
      }

      // Delete schema first
      await deleteProjectSchema(id, context.cloudflare.env as Env);

      // Delete project record
      const { error } = await supabase
        .from('projects')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);  // ← Double-check ownership

      if (error) {
        return json<ApiResponse>({ success: false, error: error.message }, { status: 500 });
      }

      return json<ApiResponse>({
        success: true,
        message: 'Project deleted successfully',
      });
    }

    return json<ApiResponse>({ success: false, error: 'Method not allowed' }, { status: 405 });
  } catch (error) {
    return json<ApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
