/**
 * 3D Workflow State Persistence API
 * GET  /api/workflow3d?projectId=xxx  — load saved workflow state
 * POST /api/workflow3d                — save workflow state to project
 * DELETE /api/workflow3d?projectId=xxx — clear workflow state
 */
import { json, type ActionFunctionArgs, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, context }: LoaderFunctionArgs) {
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { user } = await getCurrentUser(request, context.cloudflare.env);
  if (!user) return json({ error: 'Unauthorized' }, { status: 401 });

  const url = new URL(request.url);
  const projectId = url.searchParams.get('projectId');
  if (!projectId) return json({ error: 'projectId required' }, { status: 400 });

  console.log('[WORKFLOW3D-API] Loading workflow for project:', projectId, 'user:', user.id);

  const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
  const db = createPlatformAdminClient(context.cloudflare.env);

  const { data, error } = await db
    .from('projects')
    .select('canvas_state')
    .eq('id', projectId)
    .eq('user_id', user.id)
    .single();

  if (error) {
    console.log('[WORKFLOW3D-API] Error loading project:', error);
    return json({ workflow3d: null });
  }
  
  if (!data) {
    console.log('[WORKFLOW3D-API] Project not found in database');
    return json({ workflow3d: null });
  }

  const canvasState = (data as any).canvas_state as any;
  const workflow3d = canvasState?.workflow3d ?? null;

  console.log('[WORKFLOW3D-API] Canvas state keys:', Object.keys(canvasState || {}));
  console.log('[WORKFLOW3D-API] Workflow object:', workflow3d);
  console.log('[WORKFLOW3D-API] Workflow found:', workflow3d ? 'yes' : 'no', 'step:', workflow3d?.step || 'undefined');
  
  if (workflow3d) {
    console.log('[WORKFLOW3D-API] Full workflow data:', {
      step: workflow3d.step,
      userPrompt: workflow3d.userPrompt?.slice(0, 50),
      hasImage1: !!workflow3d.image1Url,
      hasImage2: !!workflow3d.image2Url,
      hasVideo: !!workflow3d.videoUrl,
      frameCount: workflow3d.extractedFrameUrls?.length ?? 0,
    });
  } else {
    console.log('[WORKFLOW3D-API] ⚠️ Workflow is null or undefined');
  }

  return json({ workflow3d });
}

export async function action({ request, context }: ActionFunctionArgs) {
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { user } = await getCurrentUser(request, context.cloudflare.env);
  if (!user) return json({ error: 'Unauthorized' }, { status: 401 });

  const { createPlatformAdminClient } = await import('~/lib/.server/supabase.server');
  const db = createPlatformAdminClient(context.cloudflare.env);

  if (request.method === 'DELETE') {
    const url = new URL(request.url);
    const projectId = url.searchParams.get('projectId');
    if (!projectId) return json({ error: 'projectId required' }, { status: 400 });

    // Load current canvas_state, remove workflow3d key
    const { data } = await db
      .from('projects')
      .select('canvas_state')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    const canvasState = (data as any)?.canvas_state ?? {};
    const { workflow3d: _removed, ...rest } = canvasState;

    await (db.from('projects') as any)
      .update({ canvas_state: rest, updated_at: new Date().toISOString() })
      .eq('id', projectId)
      .eq('user_id', user.id);

    return json({ success: true });
  }

  if (request.method === 'POST') {
    const { projectId, workflow3d } = await request.json<{ projectId: string; workflow3d: any }>();
    if (!projectId) return json({ error: 'projectId required' }, { status: 400 });

    console.log('[WORKFLOW3D-API] Saving workflow for project:', projectId, 'step:', workflow3d?.step);
    console.log('[WORKFLOW3D-API] Workflow data received:', {
      hasStep: !!workflow3d?.step,
      hasPrompt: !!workflow3d?.userPrompt,
      step: workflow3d?.step,
      userPrompt: workflow3d?.userPrompt?.slice(0, 50),
    });

    // Load current canvas_state and merge
    const { data, error: fetchError } = await db
      .from('projects')
      .select('canvas_state')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !data) {
      console.log('[WORKFLOW3D-API] Project not found, cannot save workflow. Error:', fetchError);
      // Project doesn't exist - we can't save the workflow
      // The project should be created first via /api/chat/save
      return json({ error: 'Project not found' }, { status: 404 });
    }

    const canvasState = (data as any)?.canvas_state ?? { version: '1.0', files: {} };

    console.log('[WORKFLOW3D-API] Current canvas_state keys:', Object.keys(canvasState));
    console.log('[WORKFLOW3D-API] Merging workflow3d into canvas_state');
    console.log('[WORKFLOW3D-API] Workflow3d to save:', {
      step: workflow3d?.step,
      userPrompt: workflow3d?.userPrompt?.slice(0, 50),
    });

    const updatedCanvasState = { ...canvasState, workflow3d };
    console.log('[WORKFLOW3D-API] Updated canvas_state keys:', Object.keys(updatedCanvasState));
    console.log('[WORKFLOW3D-API] Updated canvas_state.workflow3d:', updatedCanvasState.workflow3d?.step);

    const { error: updateError } = await (db.from('projects') as any)
      .update({
        canvas_state: updatedCanvasState,
        updated_at: new Date().toISOString(),
      })
      .eq('id', projectId)
      .eq('user_id', user.id);

    if (updateError) {
      // Detect Supabase/Cloudflare transient errors (520, 502, etc.) — log briefly, don't crash
      const errMsg = typeof updateError.message === 'string' ? updateError.message : String(updateError);
      const isTransient = errMsg.includes('<!DOCTYPE') || errMsg.includes('520') || errMsg.includes('502') || errMsg.includes('503');
      if (isTransient) {
        console.warn('[WORKFLOW3D-API] ⚠️ Transient DB error saving workflow (Supabase/Cloudflare issue) — will retry on next state change');
      } else {
        console.log('[WORKFLOW3D-API] Failed to save workflow:', updateError);
      }
      return json({ error: 'Failed to save workflow' }, { status: 500 });
    }

    console.log('[WORKFLOW3D-API] ✅ Workflow saved successfully');
    return json({ success: true });
  }

  return json({ error: 'Method not allowed' }, { status: 405 });
}
