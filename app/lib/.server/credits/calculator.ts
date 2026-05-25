/**
 * Credit Calculation Service
 * 
 * Converts token usage to credit cost based on:
 * Credit Cost = (Provider Cost × Profit Margin)
 * 
 * Profit margin is configurable via PROFIT_MARGIN env var (default: 1.5 = 50% profit)
 */

import { getModelPricing, getProfitMargin } from './pricing-config';

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface CreditCalculation {
  providerCostUSD: number;    // What we pay the provider
  creditCost: number;          // What we charge (provider cost + 50%)
  inputCostUSD: number;        // Cost for input tokens
  outputCostUSD: number;       // Cost for output tokens
  tokensUsed: TokenUsage;
  modelId: string;
}

/**
 * Calculate credit cost from token usage
 * 
 * @param modelId - The AI model used (e.g., "anthropic/claude-3.5-haiku")
 * @param usage - Token usage data
 * @param env - Environment variables (optional, for custom pricing)
 * @returns Credit calculation breakdown
 */
export function calculateCredits(
  modelId: string,
  usage: TokenUsage,
  env?: Record<string, string>
): CreditCalculation {
  const pricing = getModelPricing(modelId, env);
  const profitMargin = getProfitMargin(env);
  
  // Calculate provider costs (what we pay)
  const inputCostUSD = (usage.promptTokens / 1_000_000) * pricing.inputCostPerMillion;
  const outputCostUSD = (usage.completionTokens / 1_000_000) * pricing.outputCostPerMillion;
  const providerCostUSD = inputCostUSD + outputCostUSD;
  
  // Calculate credit cost (provider cost × profit margin)
  const creditCost = providerCostUSD * profitMargin;
  
  console.log('[CREDITS] Calculation:', {
    model: modelId,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    inputCost: inputCostUSD.toFixed(6),
    outputCost: outputCostUSD.toFixed(6),
    providerCost: providerCostUSD.toFixed(6),
    profitMargin: profitMargin,
    creditCost: creditCost.toFixed(6),
  });
  
  return {
    providerCostUSD,
    creditCost,
    inputCostUSD,
    outputCostUSD,
    tokensUsed: usage,
    modelId,
  };
}

/**
 * Calculate credits from USD cost (if exact cost is known)
 * 
 * @param providerCostUSD - The exact cost from provider
 * @param env - Environment variables (optional, for custom profit margin)
 * @returns Credit cost with profit margin
 */
export function calculateCreditsFromCost(providerCostUSD: number, env?: Record<string, string>): number {
  const profitMargin = getProfitMargin(env);
  return providerCostUSD * profitMargin;
}

/**
 * Format credit cost for display
 */
export function formatCredits(credits: number): string {
  if (credits < 0.01) {
    return credits.toFixed(6);
  } else if (credits < 1) {
    return credits.toFixed(4);
  } else {
    return credits.toFixed(2);
  }
}

/**
 * Convert credits to USD (reverse calculation)
 * 
 * @param credits - Credit amount
 * @param env - Environment variables (optional, for custom profit margin)
 * @returns USD amount
 */
export function creditsToUSD(credits: number, env?: Record<string, string>): number {
  const profitMargin = getProfitMargin(env);
  return credits / profitMargin;
}
