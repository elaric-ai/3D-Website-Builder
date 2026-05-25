/**
 * Subscription Info API
 * Returns current subscription details and available plans
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';
import { getCurrentUser } from '~/lib/.server/auth.server';
import { getUserSubscription, PLANS } from '~/lib/.server/subscription/service';
import { getCreditBalance } from '~/lib/.server/credits/balance';

export async function loader({ request, context }: LoaderFunctionArgs) {
  try {
    // Get authenticated user
    const { user } = await getCurrentUser(request, context.cloudflare.env);
    
    if (!user) {
      return json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    // Get subscription info
    const subscription = await getUserSubscription(user.id, context.cloudflare.env);
    
    if (!subscription) {
      return json({ 
        success: false, 
        error: 'Failed to fetch subscription' 
      }, { status: 500 });
    }

    // Get credit balance
    const credits = await getCreditBalance(user.id, context.cloudflare.env);

    return json({
      success: true,
      subscription: {
        current: subscription.tier,
        displayName: subscription.info.displayName,
        price: subscription.info.price,
        credits: subscription.info.credits,
        resetPeriod: subscription.info.resetPeriod,
      },
      credits: credits ? {
        total: credits.totalCredits,
        used: credits.usedCredits,
        remaining: credits.remainingCredits,
        resetDate: credits.resetDate,
      } : null,
      availablePlans: Object.values(PLANS).map(plan => ({
        tier: plan.tier,
        displayName: plan.displayName,
        price: plan.price,
        credits: plan.credits,
        resetPeriod: plan.resetPeriod,
      })),
    });

  } catch (error) {
    console.error('[SUBSCRIPTION-INFO] Error:', error);
    return json({ 
      success: false, 
      error: 'An unexpected error occurred' 
    }, { status: 500 });
  }
}
