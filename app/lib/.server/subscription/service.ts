/**
 * Subscription Service
 * Handles subscription management logic
 */

import { createPlatformAdminClient } from '../supabase.server';

export type SubscriptionTier = 'cruise' | 'accelerate' | 'takeoff';

export interface SubscriptionInfo {
  tier: SubscriptionTier;
  displayName: string;
  price: number;
  credits: number;
  resetPeriod: 'daily' | 'monthly';
}

/**
 * Plan configuration
 */
export const PLANS: Record<SubscriptionTier, SubscriptionInfo> = {
  cruise: {
    tier: 'cruise',
    displayName: 'Cruise',
    price: 9,
    credits: 300,
    resetPeriod: 'monthly',
  },
  accelerate: {
    tier: 'accelerate',
    displayName: 'Accelerate',
    price: 40,
    credits: 4000,
    resetPeriod: 'monthly',
  },
  takeoff: {
    tier: 'takeoff',
    displayName: 'Take Off',
    price: 200,
    credits: 20000,
    resetPeriod: 'monthly',
  },
};

/**
 * Get plan hierarchy level (for upgrade/downgrade logic)
 */
export function getPlanLevel(tier: SubscriptionTier): number {
  const levels = { cruise: 0, accelerate: 1, takeoff: 2 };
  return levels[tier];
}

/**
 * Check if plan change is an upgrade
 */
export function isUpgrade(fromPlan: SubscriptionTier, toPlan: SubscriptionTier): boolean {
  return getPlanLevel(toPlan) > getPlanLevel(fromPlan);
}

/**
 * Check if plan change is a downgrade
 */
export function isDowngrade(fromPlan: SubscriptionTier, toPlan: SubscriptionTier): boolean {
  return getPlanLevel(toPlan) < getPlanLevel(fromPlan);
}

/**
 * Get user's current subscription
 */
export async function getUserSubscription(
  userId: string,
  env: Record<string, string>
): Promise<{ tier: SubscriptionTier; info: SubscriptionInfo } | null> {
  try {
    const supabase = createPlatformAdminClient(env);
    
    const { data, error } = await supabase
      .from('users')
      .select('subscription_tier')
      .eq('id', userId)
      .single();

    if (error || !data) {
      console.error('[SUBSCRIPTION] Error fetching subscription:', error);
      return null;
    }

    const tier = (data.subscription_tier || 'cruise') as SubscriptionTier;
    return {
      tier,
      info: PLANS[tier],
    };
  } catch (error) {
    console.error('[SUBSCRIPTION] Error in getUserSubscription:', error);
    return null;
  }
}

/**
 * Update user's subscription tier
 */
export async function updateSubscriptionTier(
  userId: string,
  newTier: SubscriptionTier,
  env: Record<string, string>
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = createPlatformAdminClient(env);
    
    const { error } = await supabase
      .from('users')
      .update({ 
        subscription_tier: newTier,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      console.error('[SUBSCRIPTION] Error updating tier:', error);
      return { success: false, error: 'Failed to update subscription' };
    }

    return { success: true };
  } catch (error) {
    console.error('[SUBSCRIPTION] Error in updateSubscriptionTier:', error);
    return { success: false, error: 'An unexpected error occurred' };
  }
}

/**
 * Get subscription change history
 */
export async function getSubscriptionHistory(
  userId: string,
  env: Record<string, string>,
  limit: number = 10
) {
  try {
    const supabase = createPlatformAdminClient(env);
    
    const { data, error } = await supabase
      .from('subscription_changes')
      .select('*')
      .eq('user_id', userId)
      .order('changed_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[SUBSCRIPTION] Error fetching history:', error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('[SUBSCRIPTION] Error in getSubscriptionHistory:', error);
    return [];
  }
}

/**
 * Validate plan change
 */
export function validatePlanChange(
  fromPlan: SubscriptionTier,
  toPlan: SubscriptionTier
): { valid: boolean; error?: string } {
  // Can't change to same plan
  if (fromPlan === toPlan) {
    return { 
      valid: false, 
      error: `You are already on the ${PLANS[toPlan].displayName} plan` 
    };
  }

  // Can't downgrade from takeoff to cruise (must go through accelerate)
  if (fromPlan === 'takeoff' && toPlan === 'cruise') {
    return {
      valid: false,
      error: 'Cannot downgrade directly from Take Off to Cruise. Please downgrade to Accelerate first.',
    };
  }

  return { valid: true };
}
