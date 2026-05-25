/**
 * Stripe Webhook Handler
 * POST /api/stripe/webhook
 * 
 * Handles Stripe events:
 * - checkout.session.completed
 * - customer.subscription.updated
 * - customer.subscription.deleted
 * - invoice.payment_succeeded
 * - invoice.payment_failed
 */

import type { ActionFunctionArgs } from '@remix-run/cloudflare';
import { getStripeClient, getStripeWebhookSecret } from '~/lib/.server/stripe/client';
import {
  handleSubscriptionSuccess,
  handleSubscriptionCancellation,
  handleSubscriptionUpdate,
  type SubscriptionTier,
} from '~/lib/.server/stripe/subscription';
import type Stripe from 'stripe';

export async function action({ request, context }: ActionFunctionArgs) {
  console.log('[STRIPE-WEBHOOK] 🎯 Webhook endpoint hit!');
  console.log('[STRIPE-WEBHOOK] Request URL:', request.url);
  console.log('[STRIPE-WEBHOOK] Request method:', request.method);
  
  // Log environment context
  console.log('[STRIPE-WEBHOOK] Environment type:', context.cloudflare?.env ? 'Cloudflare' : 'Node');
  
  const stripe = getStripeClient(context.cloudflare.env);
  const webhookSecret = getStripeWebhookSecret(context.cloudflare.env);

  console.log('[STRIPE-WEBHOOK] Webhook secret configured:', webhookSecret ? 'YES' : 'NO');
  console.log('[STRIPE-WEBHOOK] Webhook secret (first 10 chars):', webhookSecret?.substring(0, 10));

  // Get raw body for signature verification
  const body = await request.text();
  const signature = request.headers.get('stripe-signature');

  console.log('[STRIPE-WEBHOOK] Request body length:', body.length);
  console.log('[STRIPE-WEBHOOK] Signature present:', signature ? 'YES' : 'NO');
  console.log('[STRIPE-WEBHOOK] Signature (first 20 chars):', signature?.substring(0, 20));

  if (!signature) {
    console.error('[STRIPE-WEBHOOK] ❌ Missing signature');
    return new Response('Missing signature', { status: 400 });
  }

  let event: Stripe.Event;

  try {
    // Verify webhook signature (using async method for Cloudflare compatibility)
    event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
    console.log('[STRIPE-WEBHOOK] ✅ Signature verified successfully');
    console.log('[STRIPE-WEBHOOK] Event received:', event.type, event.id);
  } catch (error) {
    console.error('[STRIPE-WEBHOOK] ❌ Signature verification failed:', error);
    console.error('[STRIPE-WEBHOOK] Error details:', error instanceof Error ? error.message : String(error));
    return new Response('Invalid signature', { status: 400 });
  }

  try {
    // Handle different event types
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        console.log('[STRIPE-WEBHOOK] 💳 Checkout completed:', session.id);
        console.log('[STRIPE-WEBHOOK] Session mode:', session.mode);
        console.log('[STRIPE-WEBHOOK] Session subscription:', session.subscription);
        console.log('[STRIPE-WEBHOOK] Session metadata:', JSON.stringify(session.metadata));

        if (session.mode === 'subscription' && session.subscription) {
          const userId = session.metadata?.userId;
          const plan = session.metadata?.plan as SubscriptionTier;

          console.log('[STRIPE-WEBHOOK] Extracted userId:', userId);
          console.log('[STRIPE-WEBHOOK] Extracted plan:', plan);

          if (!userId || !plan) {
            console.error('[STRIPE-WEBHOOK] ❌ Missing metadata in session');
            console.error('[STRIPE-WEBHOOK] Available metadata:', session.metadata);
            break;
          }

          console.log('[STRIPE-WEBHOOK] 🚀 Calling handleSubscriptionSuccess...');
          
          try {
            await handleSubscriptionSuccess({
              subscriptionId: session.subscription as string,
              customerId: session.customer as string,
              userId,
              plan,
              env: context.cloudflare.env,
            });

            console.log('[STRIPE-WEBHOOK] ✅ Subscription activated for user:', userId);
          } catch (error) {
            console.error('[STRIPE-WEBHOOK] ❌ Error in handleSubscriptionSuccess:', error);
            throw error;
          }
        } else {
          console.log('[STRIPE-WEBHOOK] ⚠️ Not a subscription checkout or missing subscription ID');
        }
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        console.log('[STRIPE-WEBHOOK] Subscription updated:', subscription.id);

        const userId = subscription.metadata?.userId;
        const plan = subscription.metadata?.plan as SubscriptionTier;

        if (!userId || !plan) {
          console.error('[STRIPE-WEBHOOK] Missing metadata in subscription');
          break;
        }

        await handleSubscriptionUpdate({
          subscriptionId: subscription.id,
          userId,
          newPlan: plan,
          env: context.cloudflare.env,
        });

        console.log('[STRIPE-WEBHOOK] ✅ Subscription updated for user:', userId);
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        console.log('[STRIPE-WEBHOOK] Subscription deleted:', subscription.id);

        const userId = subscription.metadata?.userId;

        if (!userId) {
          console.error('[STRIPE-WEBHOOK] Missing userId in subscription metadata');
          break;
        }

        await handleSubscriptionCancellation({
          subscriptionId: subscription.id,
          userId,
          env: context.cloudflare.env,
        });

        console.log('[STRIPE-WEBHOOK] ✅ Subscription cancelled for user:', userId);
        break;
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice;
        console.log('[STRIPE-WEBHOOK] Payment succeeded:', invoice.id);
        // Credits are already allocated based on subscription tier
        // No additional action needed
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        console.log('[STRIPE-WEBHOOK] Payment failed:', invoice.id);
        // TODO: Send email notification to user
        // TODO: Update subscription status to 'past_due'
        break;
      }

      default:
        console.log('[STRIPE-WEBHOOK] Unhandled event type:', event.type);
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[STRIPE-WEBHOOK] Error processing event:', error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Webhook processing failed',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}
