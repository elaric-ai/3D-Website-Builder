import { type ActionFunctionArgs, json } from '@remix-run/cloudflare';
import { requireAuth } from '~/lib/.server/auth.server';

/**
 * API Route: Promote Deployment to Production
 * POST /api/deployments/promote
 * Promotes a specific Vercel deployment to production
 */
export async function action({ request, context }: ActionFunctionArgs) {
  try {
    const { user } = await requireAuth(request, context.cloudflare.env);
    const { deploymentId, projectName } = await request.json();

    if (!deploymentId || !projectName) {
      return json({ error: 'Missing deploymentId or projectName' }, { status: 400 });
    }

    const apiToken = context.cloudflare.env.VERCEL_API_TOKEN;
    const teamId = context.cloudflare.env.VERCEL_TEAM_ID;

    if (!apiToken) {
      return json({ error: 'Vercel not configured' }, { status: 500 });
    }

    console.log('[PROMOTE-API] Promoting deployment:', { deploymentId, projectName });

    // Import the promotion function
    const { promoteDeploymentToProduction } = await import('~/lib/.server/vercel/client');
    
    const result = await promoteDeploymentToProduction({
      apiToken,
      deploymentId,
      projectName,
      teamId,
    });

    if (!result.success) {
      console.error('[PROMOTE-API] Failed to promote:', result.error);
      return json({ error: result.error }, { status: 500 });
    }

    console.log('[PROMOTE-API] ✅ Deployment promoted successfully');
    return json({ success: true });

  } catch (error) {
    console.error('[PROMOTE-API] Error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
