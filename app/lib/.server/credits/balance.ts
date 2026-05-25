/**
 * Credit Balance Service
 * 
 * Manages user credit balances and transactions
 */

import { createPlatformAdminClient } from '../supabase.server';

export interface CreditBalance {
  userId: string;
  totalCredits: number;      // Total credits allocated (based on plan)
  usedCredits: number;       // Credits consumed
  remainingCredits: number;  // Credits left
  resetDate: string;         // When credits reset (daily)
  plan: string;              // User's subscription plan
}

export interface CreditTransaction {
  userId: string;
  amount: number;
  type: 'deduction' | 'allocation' | 'refund';
  description: string;
  metadata?: any;
}

/**
 * Get user's credit balance
 */
export async function getCreditBalance(
  userId: string,
  env?: Record<string, string>
): Promise<CreditBalance | null> {
  const supabase = createPlatformAdminClient(env);
  
  try {
    // Get user's subscription tier
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('subscription_tier, subscription_status, stripe_subscription_id')
      .eq('id', userId)
      .single();
    
    if (userError || !user) {
      console.error('[CREDITS] Error fetching user:', userError);
      return null;
    }
    
    // Get credit allocation based on plan
    const rawTier = user.subscription_tier as string | null;
    const rawStatus = user.subscription_status as string | null;
    const hasActiveSubscription = rawStatus === 'active' && !!user.stripe_subscription_id;
    
    // Only treat as a real plan if there's an active Stripe subscription.
    // New users get subscription_tier='cruise' as a DB default but have no
    // stripe_subscription_id, so they should be treated as 'free'.
    const effectiveTier = hasActiveSubscription && rawTier ? rawTier : 'free';
    const totalCredits = getCreditAllocationForPlan(effectiveTier);
    
    // Determine if this is a daily or monthly plan
    const isDailyPlan = false; // All plans now use monthly credits
    
    let usedCredits = 0;
    let resetDate: Date;
    
    if (isDailyPlan) {
      // LEGACY: Daily credits path (no longer used)
      const today = new Date().toISOString().split('T')[0];
      const tomorrow = new Date();
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
      tomorrow.setUTCHours(0, 0, 0, 0);
      
      const { data: usage, error: usageError } = await supabase
        .from('credit_transactions')
        .select('amount')
        .eq('user_id', userId)
        .eq('type', 'deduction')
        .gte('created_at', today)
        .lt('created_at', tomorrow.toISOString().split('T')[0]);
      
      if (usageError) {
        console.error('[CREDITS] Error fetching usage:', usageError);
        return null;
      }
      
      usedCredits = (usage || []).reduce((sum, t) => sum + Math.abs(t.amount), 0);
      resetDate = tomorrow;
    } else {
      // PRO/ENTERPRISE PLANS: Monthly credits (reset on 1st of month)
      const now = new Date();
      const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const firstDayOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
      
      const { data: usage, error: usageError } = await supabase
        .from('credit_transactions')
        .select('amount')
        .eq('user_id', userId)
        .eq('type', 'deduction')
        .gte('created_at', firstDayOfMonth)
        .lt('created_at', firstDayOfNextMonth);
      
      if (usageError) {
        console.error('[CREDITS] Error fetching usage:', usageError);
        return null;
      }
      
      usedCredits = (usage || []).reduce((sum, t) => sum + Math.abs(t.amount), 0);
      
      // Calculate next reset (first day of next month at midnight UTC)
      const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      nextMonth.setUTCHours(0, 0, 0, 0);
      resetDate = nextMonth;
    }
    
    const remainingCredits = Math.max(0, totalCredits - usedCredits);
    
    return {
      userId,
      totalCredits,
      usedCredits,
      remainingCredits,
      resetDate: resetDate.toISOString(),
      plan: effectiveTier,
    };
  } catch (error) {
    console.error('[CREDITS] Error getting balance:', error);
    return null;
  }
}

/**
 * Deduct credits from user's balance
 */
export async function deductCredits(
  transaction: CreditTransaction,
  env?: Record<string, string>
): Promise<{ success: boolean; error?: string; newBalance?: number }> {
  const supabase = createPlatformAdminClient(env);
  
  try {
    // Check if user has enough credits
    const balance = await getCreditBalance(transaction.userId, env);
    
    if (!balance) {
      return { success: false, error: 'Could not fetch credit balance' };
    }
    
    if (balance.remainingCredits < transaction.amount) {
      return { 
        success: false, 
        error: `Insufficient credits. You have ${balance.remainingCredits.toFixed(2)} credits remaining, but need ${transaction.amount.toFixed(2)} credits.` 
      };
    }
    
    // Record the transaction
    const { error: insertError } = await supabase
      .from('credit_transactions')
      .insert({
        user_id: transaction.userId,
        amount: -Math.abs(transaction.amount), // Negative for deduction
        type: transaction.type,
        description: transaction.description,
        metadata: transaction.metadata,
      });
    
    if (insertError) {
      console.error('[CREDITS] Error recording transaction:', insertError);
      return { success: false, error: 'Failed to record credit transaction' };
    }
    
    const newBalance = balance.remainingCredits - transaction.amount;
    
    console.log('[CREDITS] Deducted', transaction.amount.toFixed(6), 'credits from user', transaction.userId);
    console.log('[CREDITS] New balance:', newBalance.toFixed(6), 'credits');
    
    return { success: true, newBalance };
  } catch (error) {
    console.error('[CREDITS] Error deducting credits:', error);
    return { success: false, error: 'Failed to deduct credits' };
  }
}

/**
 * Get credit allocation based on subscription plan
 * Note: Free plan = daily credits, Pro/Enterprise = monthly credits
 */
function getCreditAllocationForPlan(plan: string): number {
  switch (plan) {
    case 'free':
      return 0;     // No plan purchased yet
    case 'cruise':
      return 300;   // Cruise: 300 credits/month
    case 'accelerate':
      return 4000;  // Accelerate: 4,000 credits/month
    case 'takeoff':
      return 20000; // Take Off: 20,000 credits/month
    case 'enterprise_plus':
      return 100000; // Unlimited tier: 100k credits/month
    default:
      return 0; // Unknown plan — no credits
  }
}

/**
 * Get credit transaction history
 */
export async function getCreditHistory(
  userId: string,
  limit: number = 50,
  env?: Record<string, string>
) {
  const supabase = createPlatformAdminClient(env);
  
  const { data, error } = await supabase
    .from('credit_transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  
  if (error) {
    console.error('[CREDITS] Error fetching history:', error);
    return [];
  }
  
  return data || [];
}
