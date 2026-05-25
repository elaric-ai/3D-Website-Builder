/**
 * API Route: Get User Credit Balance
 * GET /api/credits/balance
 */

import { json, type LoaderFunctionArgs } from '@remix-run/cloudflare';

export async function loader({ request, context }: LoaderFunctionArgs) {
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { getCreditBalance } = await import('~/lib/.server/credits/balance');
  
  try {
    // Get current user
    const { user } = await getCurrentUser(request, context.cloudflare.env);
    
    if (!user) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Get credit balance - pass environment variables
    const balance = await getCreditBalance(user.id, context.cloudflare.env);
    
    if (!balance) {
      return json({ error: 'Failed to fetch credit balance' }, { status: 500 });
    }
    
    return json({ balance });
  } catch (error) {
    console.error('[CREDITS-API] Error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Failed to fetch balance' },
      { status: 500 }
    );
  }
}
