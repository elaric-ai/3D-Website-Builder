/**
 * API endpoint for thumbnail generation
 * POST /api/thumbnails/generate
 * 
 * Smart thumbnail handling:
 * - Cloned ecommerce projects: Use pre-made thumbnail from Unsplash
 * - AI-generated projects: Use screenshot microservice
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';
import { detectProjectType, shouldUseScreenshotCapture, getEcommerceThumbnailUrl } from '~/lib/.server/thumbnail/project-type-detector';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    console.log('[API] Thumbnail generation request received');
    
    const { user, headers } = await requireAuth(request, context.cloudflare.env);
    const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    
    const body = await request.json();
    const { projectId, previewUrl } = body;
    
    console.log('[API] Project ID:', projectId);
    console.log('[API] Preview URL:', previewUrl);
    
    if (!projectId || !previewUrl) {
      console.log('[API] Missing required fields');
      return json({ 
        success: false, 
        error: 'Missing required fields: projectId and previewUrl' 
      }, { status: 400 });
    }
    
    // Verify project ownership and get project details
    console.log('[API] Verifying project ownership...');
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, name, description, project_type, canvas_state')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();
    
    if (projectError) {
      console.log('[API] Project query error:', projectError);
      return json({ success: false, error: 'Database error' }, { status: 500 });
    }
    
    if (!project) {
      console.log('[API] Project not found or not owned by user');
      return json({ success: false, error: 'Project not found' }, { status: 404 });
    }
    
    // Detect project type
    const projectTypeInfo = detectProjectType(project);
    console.log('[API] Project type detected:', projectTypeInfo);
    
    let thumbnailUrl: string;
    
    // Handle cloned ecommerce projects
    if (!shouldUseScreenshotCapture(projectTypeInfo)) {
      console.log('[API] Cloned ecommerce project detected - using pre-made thumbnail');
      thumbnailUrl = getEcommerceThumbnailUrl(projectTypeInfo.templateName);
      console.log('[API] Using ecommerce thumbnail:', thumbnailUrl);
    } else {
      // Handle AI-generated custom projects - they use html2canvas on client side
      console.log('[API] AI-generated custom project detected - skipping server-side screenshot');
      console.log('[API] ℹ️  Custom projects use html2canvas (client-side) via /api/projects/thumbnail');
      
      // Return success without doing anything - html2canvas will handle it
      return json({ 
        success: true, 
        message: 'Custom project uses client-side html2canvas thumbnail capture',
        projectType: projectTypeInfo.type,
        source: projectTypeInfo.source,
        usesClientSideCapture: true
      }, { headers });
    }
    
    // Update project with thumbnail URL
    console.log('[API] Updating project with thumbnail URL...');
    const { error: updateError } = await supabase
      .from('projects')
      .update({ thumbnail_url: thumbnailUrl })
      .eq('id', projectId);
    
    if (updateError) {
      console.error('[API] Update error:', updateError);
      return json({ 
        success: false, 
        error: 'Failed to update project' 
      }, { status: 500 });
    }
    
    console.log('[API] Thumbnail generated successfully');
    return json({ 
      success: true, 
      thumbnailUrl,
      projectType: projectTypeInfo.type,
      source: projectTypeInfo.source
    }, { headers });
    
  } catch (error) {
    console.error('[API] Thumbnail generation error:', error);
    return json({ 
      success: false, 
      error: 'Internal server error',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}