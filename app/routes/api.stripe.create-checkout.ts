/**
 * Create Stripe Checkout Session API
 * POST /api/stripe/create-checkout
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { getCurrentUser } from '~/lib/.server/auth.server';
import { createCheckoutSession, type SubscriptionTier } from '~/lib/.server/stripe/subscription';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // Get authenticated user
    const { user } = await getCurrentUser(request, context.cloudflare.env);

    if (!user) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const { plan } = await request.json<{ plan: SubscriptionTier }>();

    if (!plan || !['cruise', 'accelerate', 'takeoff'].includes(plan)) {
      return json({ error: 'Invalid plan' }, { status: 400 });
    }

    // All plans now go through Stripe Checkout

    console.log('[STRIPE-CHECKOUT] Creating session for:', {
      userId: user.id,
      email: user.email,
      plan,
    });

    // Get base URL for redirect
    const url = new URL(request.url);
    const baseUrl = `${url.protocol}//${url.host}`;

    // Create checkout session
    const session = await createCheckoutSession({
      userId: user.id,
      email: user.email,
      name: user.full_name,
      plan,
      successUrl: `${baseUrl}/plans?success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${baseUrl}/plans?canceled=true`,
      env: context.cloudflare.env,
    });

    console.log('[STRIPE-CHECKOUT] ✅ Session created:', session.id);

    return json({
      success: true,
      sessionId: session.id,
      url: session.url,
    });
  } catch (error) {
    console.error('[STRIPE-CHECKOUT] Error:', error);
    return json(
      {
        error: error instanceof Error ? error.message : 'Failed to create checkout session',
      },
      { status: 500 }
    );
  }
}
