/**
 * Project Files API
 * Handles saving and loading project file state
 * NEW API - doesn't modify existing routes
 */

import { json, type ActionFunctionArgs, type LoaderFunctionArgs } from '@remix-run/cloudflare';

/**
 * POST /api/project/files - Save project files
 */
export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { saveProjectFiles } = await import('~/lib/.server/chat-persistence.server');
  
  const { user } = await getCurrentUser(request, context.cloudflare.env);
  
  if (!user) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }
  
  try {
    const { projectId, files } = await request.json();
    
    console.log('[API-FILES] Received save request for project:', projectId);
    console.log('[API-FILES] File count:', Object.keys(files || {}).length);
    
    if (!projectId || !files) {
      console.error('[API-FILES] Missing projectId or files');
      return json({ success: false, error: 'Missing projectId or files' }, { status: 400 });
    }
    
    // Save files to database
    console.log('[API-FILES] Calling saveProjectFiles...');
    await saveProjectFiles(projectId, files, context.cloudflare.env);
    console.log('[API-FILES] ✅ saveProjectFiles completed');
    
    return json({ success: true });
  } catch (error) {
    console.error('[API-FILES] ❌ Error in project files endpoint:', error);
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/project/files?projectId=xxx - Load project files
 */
export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { loadProjectFiles } = await import('~/lib/.server/chat-persistence.server');
  
  const { user } = await getCurrentUser(request, context.cloudflare.env);
  
  if (!user) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }
  
  try {
    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId');
    
    if (!projectId) {
      return json({ success: false, error: 'Missing projectId' }, { status: 400 });
    }
    
    const files = await loadProjectFiles(projectId, context.cloudflare.env);
    
    // Add cache-busting headers to ensure fresh data
    return json(
      { success: true, files },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
          'Pragma': 'no-cache',
          'Expires': '0',
        },
      }
    );
  } catch (error) {
    console.error('[API] Error loading project files:', error);
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
