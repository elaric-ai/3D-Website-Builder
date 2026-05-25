/**
 * Project Creation API
 * Creates a new project for cloned repositories
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ request, context }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, { status: 405 });
  }

  // Import server-only modules
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { ensureProject } = await import('~/lib/.server/chat-persistence.server');
  
  const { user } = await getCurrentUser(request, context.cloudflare.env);
  
  if (!user) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }
  
  try {
    const { name, description } = await request.json();
    
    if (!name) {
      return json({ success: false, error: 'Missing project name' }, { status: 400 });
    }
    
    const projectId = await ensureProject({
      userId: user.id,
      name,
      description,
      env: context.cloudflare.env
    });
    
    console.log('[API] Created project:', projectId);
    return json({ success: true, projectId });
  } catch (error) {
    console.error('[API] Error creating project:', error);
    return json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
