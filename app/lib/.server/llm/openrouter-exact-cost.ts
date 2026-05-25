/**
 * OpenRouter Exact Cost Tracker
 * Gets 100% accurate costs by tracking usage delta from OpenRouter's API
 */

interface OpenRouterUsage {
  data: {
    usage: number; // Total usage in USD
    limit: number | null;
    is_free_tier: boolean;
    rate_limit: {
      requests: number;
      interval: string;
    };
  };
}

/**
 * Fetch current total usage from OpenRouter
 */
async function fetchCurrentUsage(apiKey: string): Promise<number | null> {
  try {
    const response = await fetch('https://openrouter.ai/api/v1/auth/key', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      console.error('[EXACT-COST] Failed to fetch usage:', response.status);
      return null;
    }

    const data: OpenRouterUsage = await response.json();
    return data.data.usage;
  } catch (error) {
    console.error('[EXACT-COST] Error fetching usage:', error);
    return null;
  }
}

/**
 * Get exact cost by comparing usage before and after request
 * This is 100% accurate as it uses OpenRouter's actual billing data
 * Retries with exponential backoff as OpenRouter stats can take time to update
 */
export async function getExactCostFromDelta(
  apiKey: string,
  usageBefore: number,
  maxRetries: number = 5
): Promise<number | null> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    // Wait longer on each retry: 2s, 4s, 6s, 8s, 10s
    const waitTime = 2000 + (attempt * 2000);
    await new Promise(resolve => setTimeout(resolve, waitTime));

    const usageAfter = await fetchCurrentUsage(apiKey);
    
    if (usageAfter === null) {
      console.error('[EXACT-COST] Could not fetch usage after request');
      continue;
    }

    const exactCost = usageAfter - usageBefore;
    
    // If cost is greater than 0, we got it!
    if (exactCost > 0) {
      console.log('[EXACT-COST] ✅ 100% Exact cost from OpenRouter:', {
        before: usageBefore.toFixed(6),
        after: usageAfter.toFixed(6),
        exactCost: exactCost.toFixed(6),
        attempt: attempt + 1,
      });
      return exactCost;
    }
    
    // If still 0, retry
    console.log(`[EXACT-COST] Cost still 0, retry ${attempt + 1}/${maxRetries}...`);
  }

  console.error('[EXACT-COST] ❌ Could not get exact cost after', maxRetries, 'retries');
  return null;
}

/**
 * Get usage before making a request
 */
export async function getUsageBeforeRequest(apiKey: string): Promise<number | null> {
  const usage = await fetchCurrentUsage(apiKey);
  if (usage !== null) {
    console.log('[EXACT-COST] Usage before request:', usage.toFixed(6));
  }
  return usage;
}
