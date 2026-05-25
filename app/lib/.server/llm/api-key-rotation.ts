/**
 * API Key Rotation System
 * 
 * Automatically switches between multiple API keys when one hits rate limits or quota.
 * Supports multiple OpenRouter accounts for high availability.
 * 
 * Environment Variables:
 * - OPENROUTER_API_KEY_1, OPENROUTER_API_KEY_2, ..., OPENROUTER_API_KEY_N
 * - GROQ_API_KEY_1, GROQ_API_KEY_2, ..., GROQ_API_KEY_N
 * - OPENAI_API_KEY_1, OPENAI_API_KEY_2, ..., OPENAI_API_KEY_N
 */

interface KeyRotationState {
  currentIndex: number;
  failedKeys: Set<string>;
  lastRotation: number;
}

// In-memory state for key rotation (resets on server restart)
const rotationState: Record<string, KeyRotationState> = {};

/**
 * Get all API keys for a provider from environment
 */
export function getAllAPIKeys(provider: 'openrouter' | 'groq' | 'openai', env: Record<string, string>): string[] {
  const keys: string[] = [];
  const prefix = provider === 'openrouter' ? 'OPENROUTER_API_KEY' : 
                 provider === 'groq' ? 'GROQ_API_KEY' : 
                 'OPENAI_API_KEY';
  
  // Check for numbered keys (KEY_1, KEY_2, etc.)
  for (let i = 1; i <= 10; i++) {
    const key = env[`${prefix}_${i}`];
    if (key && key.trim()) {
      keys.push(key.trim());
    }
  }
  
  // If no numbered keys found, fall back to single key
  if (keys.length === 0) {
    const singleKey = env[prefix];
    if (singleKey && singleKey.trim()) {
      keys.push(singleKey.trim());
    }
  }
  
  console.log(`[API-ROTATION] 🔍 Scanning for ${provider} API keys...`);
  console.log(`[API-ROTATION] ✅ Found ${keys.length} API key(s) for ${provider}`);
  if (keys.length > 1) {
    console.log(`[API-ROTATION] 🎯 Rotation enabled with ${keys.length} keys`);
  } else if (keys.length === 1) {
    console.log(`[API-ROTATION] ⚠️ Only 1 key found - rotation disabled`);
  }
  
  return keys;
}

/**
 * Get current API key with rotation support
 */
export function getRotatingAPIKey(provider: 'openrouter' | 'groq' | 'openai', env: Record<string, string>): string {
  const keys = getAllAPIKeys(provider, env);
  
  if (keys.length === 0) {
    throw new Error(`No API keys configured for ${provider}`);
  }
  
  if (keys.length === 1) {
    console.log(`[API-ROTATION] 🔑 Single key mode for ${provider} - no rotation available`);
    console.log(`[API-ROTATION] 💡 Tip: Add OPENROUTER_API_KEY_1, OPENROUTER_API_KEY_2, etc. for automatic failover`);
    return keys[0];
  }
  
  // Initialize rotation state if needed
  if (!rotationState[provider]) {
    rotationState[provider] = {
      currentIndex: 0,
      failedKeys: new Set(),
      lastRotation: Date.now(),
    };
  }
  
  const state = rotationState[provider];
  
  // Reset failed keys after 5 minutes (keys might have recovered)
  if (Date.now() - state.lastRotation > 5 * 60 * 1000) {
    console.log(`[API-ROTATION] 🔄 Resetting failed keys for ${provider} (5 min cooldown)`);
    state.failedKeys.clear();
    state.lastRotation = Date.now();
  }
  
  // Find next available key
  let attempts = 0;
  while (attempts < keys.length) {
    const currentKey = keys[state.currentIndex];
    
    if (!state.failedKeys.has(currentKey)) {
      console.log(`[API-ROTATION] 🔑 Using ${provider} API key #${state.currentIndex + 1} of ${keys.length}`);
      console.log(`[API-ROTATION] 📊 Status: ${state.failedKeys.size} failed, ${keys.length - state.failedKeys.size} available`);
      return currentKey;
    }
    
    // Move to next key
    state.currentIndex = (state.currentIndex + 1) % keys.length;
    attempts++;
  }
  
  // All keys failed, reset and try again
  console.warn(`[API-ROTATION] ⚠️ All ${provider} keys failed, resetting...`);
  state.failedKeys.clear();
  state.currentIndex = 0;
  return keys[0];
}

/**
 * Mark current key as failed and rotate to next
 */
export function markKeyAsFailed(provider: 'openrouter' | 'groq' | 'openai', env: Record<string, string>): void {
  const keys = getAllAPIKeys(provider, env);
  
  if (keys.length <= 1) {
    console.log(`[API-ROTATION] ❌ Single key mode, cannot rotate to another key`);
    console.log(`[API-ROTATION] 💡 Add more API keys (OPENROUTER_API_KEY_1, _2, _3, etc.) to enable automatic failover`);
    return;
  }
  
  if (!rotationState[provider]) {
    rotationState[provider] = {
      currentIndex: 0,
      failedKeys: new Set(),
      lastRotation: Date.now(),
    };
  }
  
  const state = rotationState[provider];
  const failedKey = keys[state.currentIndex];
  
  state.failedKeys.add(failedKey);
  state.lastRotation = Date.now();
  
  // Move to next key
  const oldIndex = state.currentIndex;
  state.currentIndex = (state.currentIndex + 1) % keys.length;
  
  console.log(`[API-ROTATION] ⚠️ ⚠️ ⚠️ KEY #${oldIndex + 1} HIT RATE LIMIT ⚠️ ⚠️ ⚠️`);
  console.log(`[API-ROTATION] 🔄 Rotating from key #${oldIndex + 1} → key #${state.currentIndex + 1}`);
  console.log(`[API-ROTATION] 📊 Failed keys: ${state.failedKeys.size}/${keys.length}`);
  console.log(`[API-ROTATION] ♻️ Retrying request with new key...`);
}

/**
 * Check if error is a rate limit or quota error that should trigger rotation
 */
export function isRateLimitError(error: any): boolean {
  if (!error) return false;
  
  // Try multiple ways to get status code from different error structures
  let statusCode = error.statusCode || error.status;
  
  // For AI SDK errors, check nested data structure
  if (!statusCode && error.data?.error?.code) {
    statusCode = error.data.error.code;
  }
  
  // Get message from various possible locations
  const message = error.message || error.responseBody || error.data?.error?.message || JSON.stringify(error);
  
  console.log(`[API-ROTATION] � Checking error - Status: ${statusCode}, Message: ${String(message).substring(0, 100)}`);
  
  // Check for common rate limit status codes
  // 402: Payment required / insufficient credits
  // 403: Forbidden / key limit exceeded
  // 429: Too many requests
  // 503: Service unavailable
  if (statusCode === 402 || statusCode === 403 || statusCode === 429 || statusCode === 503) {
    console.log(`[API-ROTATION] 🚨 🚨 🚨 RATE LIMIT ERROR DETECTED! Status code: ${statusCode} 🚨 🚨 🚨`);
    console.log(`[API-ROTATION] 📝 Error message: ${String(message).substring(0, 200)}`);
    return true;
  }
  
  // Check for rate limit keywords in error message
  const rateLimitKeywords = [
    'rate limit',
    'quota',
    'too many requests',
    'insufficient credits',
    'requires more credits',
    'can only afford',
    'upgrade to a paid account',
    'key limit exceeded',
  ];
  
  const messageStr = String(message).toLowerCase();
  const hasKeyword = rateLimitKeywords.some(keyword => 
    messageStr.includes(keyword.toLowerCase())
  );
  
  if (hasKeyword) {
    console.log(`[API-ROTATION] 🚨 🚨 🚨 RATE LIMIT ERROR DETECTED! Keyword match 🚨 🚨 🚨`);
    console.log(`[API-ROTATION] 📝 Error message: ${String(message).substring(0, 200)}`);
    return true;
  }
  
  return false;
}

/**
 * Get rotation statistics for monitoring
 */
export function getRotationStats(provider: 'openrouter' | 'groq' | 'openai', env: Record<string, string>) {
  const keys = getAllAPIKeys(provider, env);
  const state = rotationState[provider];
  
  return {
    totalKeys: keys.length,
    currentIndex: state?.currentIndex ?? 0,
    failedKeys: state?.failedKeys.size ?? 0,
    lastRotation: state?.lastRotation ?? null,
    rotationEnabled: keys.length > 1,
  };
}
