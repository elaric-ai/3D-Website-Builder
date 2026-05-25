/**
 * Credit Pricing Configuration (Environment-Variable Driven)
 * 
 * Formula: Credit Cost = (Provider Cost per Million Tokens × Profit Margin)
 * 
 * Configuration via .env:
 * - MODEL_PRICING_JSON: JSON string with model pricing
 * - DEFAULT_INPUT_COST: Default input cost per 1M tokens (fallback)
 * - DEFAULT_OUTPUT_COST: Default output cost per 1M tokens (fallback)
 * - PROFIT_MARGIN: Profit margin multiplier (default: 1.5 = 50% profit)
 */

export interface ModelPricing {
  inputCostPerMillion: number;  // USD per 1M input tokens
  outputCostPerMillion: number; // USD per 1M output tokens
}

/**
 * Hardcoded fallback pricing (used if env vars not set)
 */
const FALLBACK_MODEL_PRICING: Record<string, ModelPricing> = {
  'anthropic/claude-3-haiku': { inputCostPerMillion: 0.25, outputCostPerMillion: 1.25 },
  'anthropic/claude-3.5-haiku': { inputCostPerMillion: 0.80, outputCostPerMillion: 4.00 },
  'anthropic/claude-3-sonnet': { inputCostPerMillion: 3.00, outputCostPerMillion: 15.00 },
  'anthropic/claude-3.5-sonnet': { inputCostPerMillion: 3.00, outputCostPerMillion: 15.00 },
  'anthropic/claude-3-opus': { inputCostPerMillion: 15.00, outputCostPerMillion: 75.00 },
  'openai/gpt-4o': { inputCostPerMillion: 2.50, outputCostPerMillion: 10.00 },
  'openai/gpt-4o-mini': { inputCostPerMillion: 0.15, outputCostPerMillion: 0.60 },
  'openai/gpt-4-turbo': { inputCostPerMillion: 10.00, outputCostPerMillion: 30.00 },
  'openai/gpt-3.5-turbo': { inputCostPerMillion: 0.50, outputCostPerMillion: 1.50 },
  'google/gemini-pro': { inputCostPerMillion: 0.50, outputCostPerMillion: 1.50 },
  'google/gemini-pro-1.5': { inputCostPerMillion: 1.25, outputCostPerMillion: 5.00 },
  'google/gemini-3.1-flash-lite-preview': { inputCostPerMillion: 0.25, outputCostPerMillion: 1.50 },
  'meta-llama/llama-3.1-70b-instruct': { inputCostPerMillion: 0.52, outputCostPerMillion: 0.75 },
  'meta-llama/llama-3.1-405b-instruct': { inputCostPerMillion: 2.70, outputCostPerMillion: 2.70 },
  'moonshotai/kimi-k2.5': { inputCostPerMillion: 0.45, outputCostPerMillion: 2.25 },
};

/**
 * Load model pricing from environment variables
 */
function loadModelPricingFromEnv(env?: Record<string, string>): Record<string, ModelPricing> {
  const pricingJson = env?.MODEL_PRICING_JSON || process.env.MODEL_PRICING_JSON;
  
  console.log('[CREDITS] 🔍 Loading pricing configuration...');
  console.log('[CREDITS]    - env?.MODEL_PRICING_JSON:', env?.MODEL_PRICING_JSON ? 'SET' : 'NOT SET');
  console.log('[CREDITS]    - process.env.MODEL_PRICING_JSON:', process.env.MODEL_PRICING_JSON ? 'SET' : 'NOT SET');
  
  if (!pricingJson) {
    console.log('[CREDITS] ⚠️  No MODEL_PRICING_JSON found, using fallback pricing');
    return FALLBACK_MODEL_PRICING;
  }
  
  try {
    const parsed = JSON.parse(pricingJson);
    console.log('[CREDITS] ✅ Loaded pricing from environment for', Object.keys(parsed).length, 'models');
    console.log('[CREDITS]    Models:', Object.keys(parsed).join(', '));
    return parsed;
  } catch (error) {
    console.error('[CREDITS] ❌ Failed to parse MODEL_PRICING_JSON:', error);
    console.log('[CREDITS] ⚠️  Using fallback pricing');
    return FALLBACK_MODEL_PRICING;
  }
}

/**
 * Get default pricing from environment or fallback
 */
function getDefaultPricing(env?: Record<string, string>): ModelPricing {
  const inputCost = parseFloat(env?.DEFAULT_INPUT_COST || process.env.DEFAULT_INPUT_COST || '1.00');
  const outputCost = parseFloat(env?.DEFAULT_OUTPUT_COST || process.env.DEFAULT_OUTPUT_COST || '3.00');
  
  return {
    inputCostPerMillion: inputCost,
    outputCostPerMillion: outputCost,
  };
}

/**
 * Get profit margin from environment or use default
 */
export function getProfitMargin(env?: Record<string, string>): number {
  const margin = parseFloat(env?.PROFIT_MARGIN || process.env.PROFIT_MARGIN || '1.5');
  console.log('[CREDITS] 💰 Profit margin:', margin, `(${((margin - 1) * 100).toFixed(0)}% profit)`);
  return margin;
}

/**
 * Get pricing for a specific model
 */
export function getModelPricing(modelId: string, env?: Record<string, string>): ModelPricing {
  const modelPricing = loadModelPricingFromEnv(env);
  
  // Try exact match first
  if (modelPricing[modelId]) {
    return modelPricing[modelId];
  }
  
  // Try partial match (e.g., "claude-3.5-haiku" matches "anthropic/claude-3.5-haiku")
  const partialMatch = Object.keys(modelPricing).find(key => 
    key.includes(modelId) || modelId.includes(key.split('/')[1] || '')
  );
  
  if (partialMatch) {
    return modelPricing[partialMatch];
  }
  
  console.warn(`[CREDITS] Unknown model: ${modelId}, using default pricing`);
  return getDefaultPricing(env);
}
