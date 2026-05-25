/**
 * Manual Stripe Subscription Sync
 * POST /api/stripe/manual-sync
 * 
 * Manually sync subscription status from Stripe when webhooks fail
 * This is a fallback mechanism for development/testing
 */

import type { ActionFunctionArgs } from '@remix-run/cloudflare';
import { getStripeClient } from '~/lib/.server/stripe/client';
import { handleSubscriptionSuccess, type SubscriptionTier } from '~/lib/.server/stripe/subscription';
import { createPlatformAdminClient } from '~/lib/.server/supabase.server';

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    const { userId } = await request.json();

    if (!userId) {
      return new Response(
        JSON.stringify({ error: 'userId is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    console.log('[STRIPE-MANUAL-SYNC] Syncing subscription for user:', userId);

    const stripe = getStripeClient(context.cloudflare.env);
    const supabase = createPlatformAdminClient(context.cloudflare.env);

    // Get user's Stripe customer ID
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('stripe_customer_id, email')
      .eq('id', userId)
      .single();

    if (userError || !user) {
      console.error('[STRIPE-MANUAL-SYNC] User not found:', userError);
      return new Response(
        JSON.stringify({ error: 'User not found' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (!user.stripe_customer_id) {
      console.error('[STRIPE-MANUAL-SYNC] User has no Stripe customer ID');
      return new Response(
        JSON.stringify({ error: 'User has no Stripe customer ID' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    console.log('[STRIPE-MANUAL-SYNC] Fetching subscriptions for customer:', user.stripe_customer_id);

    // Get all subscriptions for this customer
    const subscriptions = await stripe.subscriptions.list({
      customer: user.stripe_customer_id,
      status: 'active',
      limit: 1,
    });

    if (subscriptions.data.length === 0) {
      console.log('[STRIPE-MANUAL-SYNC] No active subscriptions found');
      return new Response(
        JSON.stringify({ 
          message: 'No active subscriptions found',
          subscriptions: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const subscription = subscriptions.data[0];
    const plan = subscription.metadata?.plan as SubscriptionTier;

    console.log('[STRIPE-MANUAL-SYNC] Found active subscription:', {
      id: subscription.id,
      status: subscription.status,
      plan,
    });

    if (!plan) {
      console.error('[STRIPE-MANUAL-SYNC] Subscription missing plan metadata');
      return new Response(
        JSON.stringify({ 
          error: 'Subscription missing plan metadata',
          subscription: {
            id: subscription.id,
            status: subscription.status,
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Manually trigger subscription success handler
    await handleSubscriptionSuccess({
      subscriptionId: subscription.id,
      customerId: user.stripe_customer_id,
      userId,
      plan,
      env: context.cloudflare.env,
    });

    console.log('[STRIPE-MANUAL-SYNC] ✅ Subscription synced successfully');

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Subscription synced successfully',
        subscription: {
          id: subscription.id,
          status: subscription.status,
          plan,
          current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('[STRIPE-MANUAL-SYNC] Error:', error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Manual sync failed',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
