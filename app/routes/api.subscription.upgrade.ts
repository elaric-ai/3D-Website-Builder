/**
 * Subscription Upgrade API
 * Handles plan upgrades and downgrades
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import { getCurrentUser } from '~/lib/.server/auth.server';
import { createPlatformAdminClient } from '~/lib/.server/supabase.server';

export type SubscriptionTier = 'cruise' | 'accelerate' | 'takeoff';

interface UpgradeRequest {
  newPlan: SubscriptionTier;
}

export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // Get authenticated user
    const { user } = await getCurrentUser(request, context.cloudflare.env);
    
    if (!user) {
      return json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const body = await request.json() as UpgradeRequest;
    const { newPlan } = body;

    // Validate plan
    const validPlans: SubscriptionTier[] = ['cruise', 'accelerate', 'takeoff'];
    if (!validPlans.includes(newPlan)) {
      return json({ 
        success: false, 
        error: 'Invalid plan. Must be one of: cruise, accelerate, takeoff' 
      }, { status: 400 });
    }

    console.log('[SUBSCRIPTION] Upgrade request:', {
      userId: user.id,
      currentPlan: user.subscription_tier,
      newPlan,
    });

    // Get current plan
    const supabase = createPlatformAdminClient(context.cloudflare.env);
    const { data: currentUser, error: fetchError } = await supabase
      .from('users')
      .select('subscription_tier')
      .eq('id', user.id)
      .single();

    if (fetchError || !currentUser) {
      console.error('[SUBSCRIPTION] Error fetching user:', fetchError);
      return json({ success: false, error: 'Failed to fetch user data' }, { status: 500 });
    }

    const currentPlan = currentUser.subscription_tier as SubscriptionTier;

    // Check if already on this plan
    if (currentPlan === newPlan) {
      return json({ 
        success: false, 
        error: `You are already on the ${newPlan} plan` 
      }, { status: 400 });
    }

    // Validate upgrade/downgrade logic
    const planHierarchy = { cruise: 0, accelerate: 1, takeoff: 2 };
    const isUpgrade = planHierarchy[newPlan] > planHierarchy[currentPlan];
    const isDowngrade = planHierarchy[newPlan] < planHierarchy[currentPlan];

    console.log('[SUBSCRIPTION] Plan change:', {
      from: currentPlan,
      to: newPlan,
      isUpgrade,
      isDowngrade,
    });

    // TODO: Add Stripe payment validation here
    // For now, we'll allow direct upgrades for testing
    // In production, this should verify payment before upgrading

    // Update subscription tier
    const { error: updateError } = await supabase
      .from('users')
      .update({ 
        subscription_tier: newPlan,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    if (updateError) {
      console.error('[SUBSCRIPTION] Error updating subscription:', updateError);
      return json({ 
        success: false, 
        error: 'Failed to update subscription' 
      }, { status: 500 });
    }

    // Log subscription change
    await logSubscriptionChange({
      userId: user.id,
      fromPlan: currentPlan,
      toPlan: newPlan,
      isUpgrade,
      env: context.cloudflare.env,
    });

    console.log('[SUBSCRIPTION] ✅ Successfully updated plan:', {
      userId: user.id,
      newPlan,
    });

    // Get new credit allocation
    const { getCreditBalance } = await import('~/lib/.server/credits/balance');
    const newBalance = await getCreditBalance(user.id, context.cloudflare.env);

    return json({ 
      success: true, 
      message: `Successfully ${isUpgrade ? 'upgraded' : 'downgraded'} to ${newPlan} plan`,
      newPlan,
      credits: newBalance,
    });

  } catch (error) {
    console.error('[SUBSCRIPTION] Unexpected error:', error);
    return json({ 
      success: false, 
      error: 'An unexpected error occurred' 
    }, { status: 500 });
  }
}

/**
 * Log subscription change to database
 */
async function logSubscriptionChange({
  userId,
  fromPlan,
  toPlan,
  isUpgrade,
  env,
}: {
  userId: string;
  fromPlan: SubscriptionTier;
  toPlan: SubscriptionTier;
  isUpgrade: boolean;
  env: Record<string, string>;
}) {
  try {
    const supabase = createPlatformAdminClient(env);
    
    // Insert subscription change log
    const { error } = await supabase
      .from('subscription_changes')
      .insert({
        user_id: userId,
        from_plan: fromPlan,
        to_plan: toPlan,
        change_type: isUpgrade ? 'upgrade' : 'downgrade',
        changed_at: new Date().toISOString(),
        metadata: {
          source: 'manual',
          payment_verified: false, // Will be true when Stripe is integrated
        },
      });

    if (error) {
      console.error('[SUBSCRIPTION] Error logging change:', error);
      // Don't fail the upgrade if logging fails
    }
  } catch (error) {
    console.error('[SUBSCRIPTION] Error in logSubscriptionChange:', error);
  }
}
