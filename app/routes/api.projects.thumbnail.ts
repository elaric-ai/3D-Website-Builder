/**
 * API endpoint to save project thumbnails
 * Smart thumbnail handling:
 * - Cloned ecommerce projects: Use pre-made thumbnail from Unsplash (ignore uploaded screenshot)
 * - AI-generated projects: Use uploaded screenshot
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';
import { createPlatformSupabaseClient } from '~/lib/.server/supabase.server';
import { detectProjectType, shouldUseScreenshotCapture, getEcommerceThumbnailUrl } from '~/lib/.server/thumbnail/project-type-detector';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    console.log('[API] Thumbnail upload request received');
    
    const { user, headers } = await requireAuth(request, context.cloudflare.env);
    const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    
    // Parse JSON body instead of FormData
    const body = await request.json();
    const projectId = body.projectId as string;
    const thumbnailData = body.thumbnail as string; // base64 data URL
    
    console.log('[API] Project ID:', projectId);
    console.log('[API] Thumbnail data size:', thumbnailData?.length || 0);
    
    if (!projectId || !thumbnailData) {
      console.log('[API] Missing required fields');
      return json({ success: false, error: 'Missing required fields' }, { status: 400 });
    }
    
    // Check thumbnail size (limit to 1MB)
    if (thumbnailData.length > 1000000) {
      console.log('[API] Thumbnail too large:', thumbnailData.length);
      return json({ success: false, error: 'Thumbnail too large' }, { status: 413 });
    }
    
    // Verify project ownership and get project details for type detection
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
    console.log('[API] ═══════════════════════════════════════════');
    console.log('[API] 🔍 SMART THUMBNAIL DETECTION');
    console.log('[API] ───────────────────────────────────────────');
    console.log('[API] Project Type:', projectTypeInfo.type.toUpperCase());
    console.log('[API] Is Cloned:', projectTypeInfo.isCloned ? '✅ YES' : '❌ NO');
    console.log('[API] Detection Method:', projectTypeInfo.detectionMethod);
    
    // Decide which thumbnail to use
    let finalThumbnailUrl: string;
    
    if (!shouldUseScreenshotCapture(projectTypeInfo)) {
      // Cloned ecommerce project - use pre-made thumbnail from Unsplash
      finalThumbnailUrl = getEcommerceThumbnailUrl(projectTypeInfo.templateName);
      console.log('[API] 🛒 ECOMMERCE PROJECT - Using pre-made Unsplash thumbnail');
      console.log('[API] Thumbnail URL:', finalThumbnailUrl);
      console.log('[API] ⚠️  Ignoring uploaded screenshot (ecommerce uses Unsplash)');
    } else {
      // AI-generated custom project - use html2canvas screenshot from client
      finalThumbnailUrl = thumbnailData;
      console.log('[API] 🎨 CUSTOM PROJECT - Using html2canvas screenshot from client');
      console.log('[API] Screenshot size:', thumbnailData.length, 'bytes');
    }
    console.log('[API] ═══════════════════════════════════════════');
    
    // Save thumbnail
    console.log('[API] Saving thumbnail to database...');
    const { error } = await supabase
      .from('projects')
      .update({ thumbnail_url: finalThumbnailUrl })
      .eq('id', projectId);
    
    if (error) {
      console.error('[API] Error saving thumbnail:', error);
      return json({ success: false, error: 'Failed to save thumbnail' }, { status: 500 });
    }
    
    console.log('[API] Thumbnail saved successfully');
    return json({ 
      success: true,
      projectType: projectTypeInfo.type,
      usedPreMadeThumbnail: !shouldUseScreenshotCapture(projectTypeInfo)
    }, { headers });
  } catch (error) {
    console.error('[API] Thumbnail save error:', error);
    return json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
