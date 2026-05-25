/**
 * API Route to Load Chat History
 * GET /api/chat/load?projectId=xxx
 * 
 * Also logs project type (ecommerce vs custom) for debugging
 * Detects ecommerce projects by analyzing canvas_state files
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { loadChatHistory } = await import('~/lib/.server/chat-persistence.server');
  const { createPlatformSupabaseClient } = await import('~/lib/.server/supabase.server');
  const { detectProjectType } = await import('~/lib/.server/thumbnail/project-type-detector');
  
  try {
    // Get current user
    const { user, headers } = await getCurrentUser(request, context.cloudflare.env);
    
    if (!user) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Get project ID from query params
    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId');
    
    if (!projectId) {
      return json({ error: 'Project ID required' }, { status: 400 });
    }
    
    console.log('[CHAT-LOAD-API] Loading project:', projectId);
    
    // Fetch project details for type detection (including canvas_state)
    const supabase = createPlatformSupabaseClient(request, headers, context.cloudflare.env);
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, name, project_type, description, canvas_state')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();
    
    if (projectError || !project) {
      console.warn('[CHAT-LOAD-API] Project not found:', projectId);
    } else {
      // Detect and log project type
      const projectTypeInfo = detectProjectType(project);
      
      console.log('[CHAT-LOAD-API] ═══════════════════════════════════════════');
      console.log('[CHAT-LOAD-API] 📦 PROJECT OPENED');
      console.log('[CHAT-LOAD-API] ───────────────────────────────────────────');
      console.log('[CHAT-LOAD-API] Project ID:', projectId);
      console.log('[CHAT-LOAD-API] Project Name:', project.name);
      console.log('[CHAT-LOAD-API] Project Type Column:', project.project_type || 'NULL');
      console.log('[CHAT-LOAD-API] ───────────────────────────────────────────');
      console.log('[CHAT-LOAD-API] Detected Type:', projectTypeInfo.type.toUpperCase());
      console.log('[CHAT-LOAD-API] Is Cloned:', projectTypeInfo.isCloned ? '✅ YES (GitHub Clone)' : '❌ NO (AI-Generated)');
      console.log('[CHAT-LOAD-API] Source:', projectTypeInfo.source);
      console.log('[CHAT-LOAD-API] Detection Method:', projectTypeInfo.detectionMethod);
      if (projectTypeInfo.templateName) {
        console.log('[CHAT-LOAD-API] Template:', projectTypeInfo.templateName);
      }
      console.log('[CHAT-LOAD-API] ───────────────────────────────────────────');
      
      if (projectTypeInfo.isCloned) {
        console.log('[CHAT-LOAD-API] 🛒 ECOMMERCE PROJECT - Using pre-made thumbnail');
      } else {
        console.log('[CHAT-LOAD-API] 🎨 CUSTOM PROJECT - Will use screenshot capture');
      }
      console.log('[CHAT-LOAD-API] ═══════════════════════════════════════════');
    }
    
    // Load chat history
    const messages = await loadChatHistory(user.id, projectId, context.cloudflare.env);
    
    return json({
      success: true,
      messages,
    });
  } catch (error) {
    console.error('[CHAT-LOAD-API] Error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Failed to load chat' },
      { status: 500 }
    );
  }
}
