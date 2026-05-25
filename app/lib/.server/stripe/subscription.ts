/**
 * Stripe Subscription Management
 * 
 * Handles subscription creation, updates, and cancellations
 */

import type Stripe from 'stripe';
import { getStripeClient, getStripePriceIds } from './client';
import { createPlatformAdminClient } from '../supabase.server';

export type SubscriptionTier = 'cruise' | 'accelerate' | 'takeoff';

/**
 * Create or retrieve Stripe customer for user
 */
export async function getOrCreateStripeCustomer(
  userId: string,
  email: string,
  name: string | null,
  env?: Record<string, string>
): Promise<string> {
  const stripe = getStripeClient(env);
  const supabase = createPlatformAdminClient(env);

  // Check if user already has a Stripe customer ID
  const { data: user } = await supabase
    .from('users')
    .select('stripe_customer_id')
    .eq('id', userId)
    .single();

  if (user?.stripe_customer_id) {
    console.log('[STRIPE] Using existing customer:', user.stripe_customer_id);
    return user.stripe_customer_id;
  }

  // Create new Stripe customer
  const customer = await stripe.customers.create({
    email,
    name: name || undefined,
    metadata: {
      userId,
    },
  });

  console.log('[STRIPE] Created new customer:', customer.id);

  // Save customer ID to database
  await supabase
    .from('users')
    .update({ stripe_customer_id: customer.id })
    .eq('id', userId);

  return customer.id;
}

/**
 * Create Stripe Checkout Session for subscription
 */
export async function createCheckoutSession({
  userId,
  email,
  name,
  plan,
  successUrl,
  cancelUrl,
  env,
}: {
  userId: string;
  email: string;
  name: string | null;
  plan: SubscriptionTier;
  successUrl: string;
  cancelUrl: string;
  env?: Record<string, string>;
}): Promise<Stripe.Checkout.Session> {
  const stripe = getStripeClient(env);
  const priceIds = getStripePriceIds(env);

  // Get or create Stripe customer
  const customerId = await getOrCreateStripeCustomer(userId, email, name, env);

  // Get price ID for plan
  const priceId = priceIds[plan];
  if (!priceId) {
    throw new Error(`No Stripe price ID configured for plan: ${plan}`);
  }

  console.log('[STRIPE] Creating checkout session:', {
    customerId,
    plan,
    priceId,
  });

  // Create checkout session
  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [
      {
        price: priceId,
        quantity: 1,
      },
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
    metadata: {
      userId,
      plan,
    },
    subscription_data: {
      metadata: {
        userId,
        plan,
      },
    },
  });

  console.log('[STRIPE] Checkout session created:', session.id);
  return session;
}

/**
 * Create Stripe Portal Session for managing subscription
 */
export async function createPortalSession({
  userId,
  returnUrl,
  env,
}: {
  userId: string;
  returnUrl: string;
  env?: Record<string, string>;
}): Promise<Stripe.BillingPortal.Session> {
  const stripe = getStripeClient(env);
  const supabase = createPlatformAdminClient(env);

  // Get user's Stripe customer ID
  const { data: user } = await supabase
    .from('users')
    .select('stripe_customer_id')
    .eq('id', userId)
    .single();

  if (!user?.stripe_customer_id) {
    throw new Error('User does not have a Stripe customer ID');
  }

  console.log('[STRIPE] Creating portal session for customer:', user.stripe_customer_id);

  // Create portal session
  const session = await stripe.billingPortal.sessions.create({
    customer: user.stripe_customer_id,
    return_url: returnUrl,
  });

  console.log('[STRIPE] Portal session created:', session.id);
  return session;
}

/**
 * Handle successful subscription payment
 */
export async function handleSubscriptionSuccess({
  subscriptionId,
  customerId,
  userId,
  plan,
  env,
}: {
  subscriptionId: string;
  customerId: string;
  userId: string;
  plan: SubscriptionTier;
  env?: Record<string, string>;
}): Promise<void> {
  console.log('[STRIPE-SUB] 🎯 handleSubscriptionSuccess called');
  console.log('[STRIPE-SUB] Parameters:', {
    subscriptionId,
    customerId,
    userId,
    plan,
  });

  const supabase = createPlatformAdminClient(env);
  const stripe = getStripeClient(env);

  console.log('[STRIPE-SUB] Supabase client created');
  console.log('[STRIPE-SUB] Stripe client created');

  console.log('[STRIPE-SUB] Fetching subscription details from Stripe...');
  
  // Get subscription details
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  
  console.log('[STRIPE-SUB] Subscription retrieved:', {
    id: subscription.id,
    status: subscription.status,
    current_period_start: subscription.current_period_start,
    current_period_end: subscription.current_period_end,
  });

  const updateData = {
    subscription_tier: plan,
    subscription_status: 'active',
    stripe_customer_id: customerId,
    stripe_subscription_id: subscriptionId,
    subscription_starts_at: new Date(subscription.current_period_start * 1000).toISOString(),
    subscription_ends_at: new Date(subscription.current_period_end * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  };

  console.log('[STRIPE-SUB] Updating user in database with:', updateData);

  // Update user in database
  const { data: updatedUser, error: updateError } = await supabase
    .from('users')
    .update(updateData)
    .eq('id', userId)
    .select();

  if (updateError) {
    console.error('[STRIPE-SUB] ❌ Database update error:', updateError);
    throw updateError;
  }

  console.log('[STRIPE-SUB] ✅ User updated successfully:', updatedUser);

  console.log('[STRIPE-SUB] Logging subscription change...');

  // Log subscription change
  const { data: changeLog, error: logError } = await supabase
    .from('subscription_changes')
    .insert({
      user_id: userId,
      from_plan: 'cruise', // Assuming upgrade from free
      to_plan: plan,
      change_type: 'upgrade',
      changed_at: new Date().toISOString(),
      metadata: {
        source: 'stripe',
        payment_verified: true,
        subscription_id: subscriptionId,
      },
    })
    .select();

  if (logError) {
    console.error('[STRIPE-SUB] ⚠️ Failed to log subscription change:', logError);
    // Don't throw - this is not critical
  } else {
    console.log('[STRIPE-SUB] ✅ Subscription change logged:', changeLog);
  }

  console.log('[STRIPE-SUB] 🎉 handleSubscriptionSuccess completed successfully');
}

/**
 * Handle subscription cancellation
 */
export async function handleSubscriptionCancellation({
  subscriptionId,
  userId,
  env,
}: {
  subscriptionId: string;
  userId: string;
  env?: Record<string, string>;
}): Promise<void> {
  const supabase = createPlatformAdminClient(env);

  console.log('[STRIPE] Handling subscription cancellation:', {
    subscriptionId,
    userId,
  });

  // Get current plan before downgrade
  const { data: user } = await supabase
    .from('users')
    .select('subscription_tier')
    .eq('id', userId)
    .single();

  const currentPlan = user?.subscription_tier || 'cruise';

  // Downgrade to free plan
  await supabase
    .from('users')
    .update({
      subscription_tier: 'cruise',
      subscription_status: 'cancelled',
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  console.log('[STRIPE] ✅ User downgraded to free plan');

  // Log subscription change
  await supabase
    .from('subscription_changes')
    .insert({
      user_id: userId,
      from_plan: currentPlan,
      to_plan: 'cruise',
      change_type: 'downgrade',
      changed_at: new Date().toISOString(),
      metadata: {
        source: 'stripe',
        reason: 'cancellation',
        subscription_id: subscriptionId,
      },
    });

  console.log('[STRIPE] ✅ Cancellation logged');
}

/**
 * Handle subscription update (plan change)
 */
export async function handleSubscriptionUpdate({
  subscriptionId,
  userId,
  newPlan,
  env,
}: {
  subscriptionId: string;
  userId: string;
  newPlan: SubscriptionTier;
  env?: Record<string, string>;
}): Promise<void> {
  const supabase = createPlatformAdminClient(env);
  const stripe = getStripeClient(env);

  console.log('[STRIPE] Handling subscription update:', {
    subscriptionId,
    userId,
    newPlan,
  });

  // Get current plan
  const { data: user } = await supabase
    .from('users')
    .select('subscription_tier')
    .eq('id', userId)
    .single();

  const currentPlan = user?.subscription_tier || 'cruise';

  // Get subscription details
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);

  // Update user in database
  await supabase
    .from('users')
    .update({
      subscription_tier: newPlan,
      subscription_status: 'active',
      subscription_ends_at: new Date(subscription.current_period_end * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  console.log('[STRIPE] ✅ User subscription updated');

  // Determine if upgrade or downgrade
  const planHierarchy = { cruise: 0, accelerate: 1, takeoff: 2 };
  const isUpgrade = planHierarchy[newPlan] > planHierarchy[currentPlan as SubscriptionTier];

  // Log subscription change
  await supabase
    .from('subscription_changes')
    .insert({
      user_id: userId,
      from_plan: currentPlan,
      to_plan: newPlan,
      change_type: isUpgrade ? 'upgrade' : 'downgrade',
      changed_at: new Date().toISOString(),
      metadata: {
        source: 'stripe',
        payment_verified: true,
        subscription_id: subscriptionId,
      },
    });

  console.log('[STRIPE] ✅ Subscription change logged');
}
