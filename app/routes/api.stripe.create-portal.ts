/**
 * Create Stripe Customer Portal Session API
 * POST /api/stripe/create-portal
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { getCurrentUser } from '~/lib/.server/auth.server';
import { createPortalSession } from '~/lib/.server/stripe/subscription';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // Get authenticated user
    const { user } = await getCurrentUser(request, context.cloudflare.env);

    if (!user) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('[STRIPE-PORTAL] Creating portal session for user:', user.id);

    // Get base URL for redirect
    const url = new URL(request.url);
    const baseUrl = `${url.protocol}//${url.host}`;

    // Create portal session
    const session = await createPortalSession({
      userId: user.id,
      returnUrl: `${baseUrl}/plans`,
      env: context.cloudflare.env,
    });

    console.log('[STRIPE-PORTAL] ✅ Portal session created:', session.id);

    return json({
      success: true,
      url: session.url,
    });
  } catch (error) {
    console.error('[STRIPE-PORTAL] Error:', error);
    return json(
      {
        error: error instanceof Error ? error.message : 'Failed to create portal session',
      },
      { status: 500 }
    );
  }
}
