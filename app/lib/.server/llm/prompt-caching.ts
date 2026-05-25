/**
 * Prompt Caching for Anthropic Claude
 * Reduces costs by 90% and speeds up responses
 * 
 * How it works:
 * 1. Mark system prompt and conversation history for caching
 * 2. Anthropic caches these tokens for 5 minutes
 * 3. Subsequent requests reuse cache (10x cheaper, faster)
 * 
 * Pricing:
 * - Regular input: $3 per 1M tokens
 * - Cached input: $0.30 per 1M tokens (90% savings!)
 * - Cache writes: $3.75 per 1M tokens (one-time)
 */

export interface CachedMessage {
  role: 'user' | 'assistant' | 'system';
  content: string | Array<{
    type: 'text';
    text: string;
    cache_control?: { type: 'ephemeral' };
  }>;
}

/**
 * Add cache control to messages for Anthropic prompt caching
 * 
 * Strategy:
 * 1. Cache system prompt (always the same)
 * 2. Cache conversation history up to last message
 * 3. Don't cache the current user message (it's new)
 * 
 * This maximizes cache hits while minimizing cache writes
 */
export function addPromptCaching(
  systemPrompt: string,
  messages: Array<{ role: string; content: string }>,
  provider: string
): {
  system: Array<{ type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }>;
  messages: Array<{ role: string; content: string | Array<any> }>;
} {
  // Only apply caching for Anthropic/OpenRouter with Claude models
  const supportsCache = provider === 'openrouter' || provider === 'anthropic';
  
  if (!supportsCache || messages.length === 0) {
    return {
      system: [{ type: 'text', text: systemPrompt }],
      messages: messages,
    };
  }

  // Cache system prompt (always the same, high cache hit rate)
  const cachedSystem = [
    {
      type: 'text' as const,
      text: systemPrompt,
      cache_control: { type: 'ephemeral' as const },
    },
  ];

  // Cache conversation history, but not the last user message
  // This way we cache everything that won't change
  const cachedMessages = messages.map((msg, index) => {
    const isLastMessage = index === messages.length - 1;
    const isSecondToLast = index === messages.length - 2;
    
    // Cache the second-to-last message (conversation history)
    // Don't cache the last message (it's the new user input)
    if (isSecondToLast && messages.length > 2) {
      return {
        role: msg.role,
        content: [
          {
            type: 'text' as const,
            text: msg.content,
            cache_control: { type: 'ephemeral' as const },
          },
        ],
      };
    }
    
    // All other messages: regular format
    return {
      role: msg.role,
      content: msg.content,
    };
  });

  return {
    system: cachedSystem,
    messages: cachedMessages,
  };
}

/**
 * Calculate cost savings from prompt caching
 */
export function calculateCacheSavings(
  totalTokens: number,
  cachedTokens: number,
  cacheCreationTokens: number
): {
  regularCost: number;
  cachedCost: number;
  savings: number;
  savingsPercent: number;
} {
  // Anthropic Claude 3.5 Sonnet pricing
  const REGULAR_INPUT_COST = 3.0 / 1_000_000; // $3 per 1M tokens
  const CACHED_INPUT_COST = 0.3 / 1_000_000; // $0.30 per 1M tokens
  const CACHE_WRITE_COST = 3.75 / 1_000_000; // $3.75 per 1M tokens

  const uncachedTokens = totalTokens - cachedTokens;
  
  // Cost without caching
  const regularCost = totalTokens * REGULAR_INPUT_COST;
  
  // Cost with caching
  const cachedCost = 
    (uncachedTokens * REGULAR_INPUT_COST) +
    (cachedTokens * CACHED_INPUT_COST) +
    (cacheCreationTokens * CACHE_WRITE_COST);
  
  const savings = regularCost - cachedCost;
  const savingsPercent = (savings / regularCost) * 100;

  return {
    regularCost,
    cachedCost,
    savings,
    savingsPercent,
  };
}

/**
 * Example usage metrics from Anthropic docs:
 * 
 * Conversation with 10 messages:
 * - Total tokens: 10,000
 * - Cached tokens: 9,000 (90%)
 * - Cache creation: 9,000 (one-time)
 * 
 * First request:
 * - Regular cost: $0.030
 * - With cache: $0.034 (slightly more due to cache write)
 * 
 * Subsequent requests (within 5 min):
 * - Regular cost: $0.030
 * - With cache: $0.006 (80% savings!)
 * 
 * After 2 requests: Break even
 * After 3+ requests: Significant savings
 */

/**
 * Check if a model supports prompt caching
 */
export function supportsPromptCaching(provider: string, model: string): boolean {
  // Anthropic Claude models support caching
  if (provider === 'anthropic') {
    return model.includes('claude-3') || model.includes('claude-2');
  }
  
  // OpenRouter with Claude models
  if (provider === 'openrouter') {
    return model.includes('claude');
  }
  
  // Groq and OpenAI don't support prompt caching yet
  return false;
}

/**
 * Log cache performance metrics
 */
export function logCacheMetrics(usage: any) {
  if (usage.cache_creation_input_tokens || usage.cache_read_input_tokens) {
    console.log('[CACHE] Performance metrics:');
    console.log(`  - Cache creation: ${usage.cache_creation_input_tokens || 0} tokens`);
    console.log(`  - Cache hits: ${usage.cache_read_input_tokens || 0} tokens`);
    console.log(`  - Regular input: ${usage.input_tokens || 0} tokens`);
    
    const cacheHitRate = usage.cache_read_input_tokens 
      ? (usage.cache_read_input_tokens / (usage.input_tokens + usage.cache_read_input_tokens)) * 100
      : 0;
    
    console.log(`  - Cache hit rate: ${cacheHitRate.toFixed(1)}%`);
    
    if (usage.cache_read_input_tokens > 0) {
      const savings = calculateCacheSavings(
        usage.input_tokens + usage.cache_read_input_tokens,
        usage.cache_read_input_tokens,
        usage.cache_creation_input_tokens || 0
      );
      
      console.log(`  - Cost savings: $${savings.savings.toFixed(4)} (${savings.savingsPercent.toFixed(1)}%)`);
    }
  }
}
