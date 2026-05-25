import { type ActionFunctionArgs, json } from '@remix-run/cloudflare';
import type { SetProjectTypeRequest, SetProjectTypeResponse } from '~/types/project';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // 1. Parse request body
    const { projectId, projectType } = await request.json<SetProjectTypeRequest>();
    
    // 2. Validate input
    if (!projectId || !projectType) {
      return json<SetProjectTypeResponse>(
        { success: false, error: 'Missing required fields' }, 
        { status: 400 }
      );
    }
    
    if (projectType !== 'ecommerce' && projectType !== 'custom') {
      return json<SetProjectTypeResponse>(
        { success: false, error: 'Invalid project type' }, 
        { status: 400 }
      );
    }
    
    // 3. Get authenticated user
    const { createSupabaseServerClient } = await import('~/lib/.server/supabase.server');
    const supabase = createSupabaseServerClient(request, context);
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !user) {
      console.error('[SET-PROJECT-TYPE] Authentication failed:', authError);
      return json<SetProjectTypeResponse>(
        { success: false, error: 'Unauthorized' }, 
        { status: 401 }
      );
    }
    
    // 4. Verify project ownership and check current project_type
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, user_id, project_type')
      .eq('id', projectId)
      .single();
    
    if (projectError || !project) {
      console.error('[SET-PROJECT-TYPE] Project not found:', projectError);
      return json<SetProjectTypeResponse>(
        { success: false, error: 'Project not found' }, 
        { status: 404 }
      );
    }
    
    if (project.user_id !== user.id) {
      console.warn('[SET-PROJECT-TYPE] Authorization failed: User', user.id, 'attempted to modify project', projectId, 'owned by', project.user_id);
      return json<SetProjectTypeResponse>(
        { success: false, error: 'Forbidden' }, 
        { status: 403 }
      );
    }
    
    // 5. Check if project_type is already set (immutability)
    if (project.project_type !== null) {
      console.warn('[SET-PROJECT-TYPE] Immutability violation: User', user.id, 'attempted to change project_type from', project.project_type, 'to', projectType, 'for project', projectId);
      return json<SetProjectTypeResponse>(
        { 
          success: false, 
          error: 'Project type already set and cannot be changed' 
        }, 
        { status: 400 }
      );
    }
    
    // 6. Update project_type
    const { error: updateError } = await supabase
      .from('projects')
      .update({ project_type: projectType })
      .eq('id', projectId);
    
    if (updateError) {
      console.error('[SET-PROJECT-TYPE] Database update failed:', updateError);
      return json<SetProjectTypeResponse>(
        { success: false, error: 'Database error' }, 
        { status: 500 }
      );
    }
    
    console.log('[SET-PROJECT-TYPE] ✅ Successfully set project_type to', projectType, 'for project', projectId);
    
    // 7. Return success
    return json<SetProjectTypeResponse>({ success: true });
    
  } catch (error) {
    console.error('[SET-PROJECT-TYPE] Unexpected error:', error);
    return json<SetProjectTypeResponse>(
      { success: false, error: 'Internal server error' }, 
      { status: 500 }
    );
  }
}
