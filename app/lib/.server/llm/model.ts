import { createOpenAI } from '@ai-sdk/openai';

/**
 * Get OpenRouter model configured to use Claude 3.5 Sonnet
 * This uses the OpenAI SDK but points to OpenRouter's API
 * Includes BYOK (Bring Your Own Key) support for routing to Google AI Studio
 */
export function getOpenRouterModel(apiKey: string, modelName?: string) {
  const openrouter = createOpenAI({
    apiKey,
    baseURL: 'https://openrouter.ai/api/v1',
    headers: {
      'HTTP-Referer': 'http://localhost:5173',
      'X-Title': 'Bolt',
      // Route to BYOK provider (Google AI Studio) for Gemini models
      'X-OpenRouter-Provider': 'google',
    },
  });

  // Default to Claude 3.5 Sonnet via OpenRouter
  return openrouter(modelName || 'anthropic/claude-3.5-sonnet');
}
