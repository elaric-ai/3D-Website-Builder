/**
 * API Route to Get User's Projects
 * GET /api/chat/projects
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, context }: LoaderFunctionArgs) {
  // Import server-only modules
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { getUserProjects } = await import('~/lib/.server/chat-persistence.server');
  
  try {
    // Get current user
    const { user } = await getCurrentUser(request, context.cloudflare.env);
    
    if (!user) {
      return json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    
    // Get user's projects
    const projects = await getUserProjects(user.id, context.cloudflare.env);
    
    return json({
      success: true,
      projects,
    });
  } catch (error) {
    console.error('[CHAT-PROJECTS-API] Error:', error);
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to load projects' },
      { status: 500 }
    );
  }
}
