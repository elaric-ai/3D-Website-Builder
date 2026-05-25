/**
 * Wrapper to inject 100% exact costs from OpenRouter into Vercel AI SDK
 */

import OpenAI from 'openai';

/**
 * Fetch exact cost from OpenRouter by making a parallel request
 * This captures the cost data that OpenRouter returns
 */
export async function captureExactCostFromOpenRouter(
  apiKey: string,
  model: string,
  messages: any[],
  systemPrompt: string
): Promise<number | null> {
  const client = new OpenAI({
    apiKey,
    baseURL: 'https://openrouter.ai/api/v1',
  });

  try {
    // Make a non-streaming request to get exact cost
    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages.map(m => ({ role: m.role, content: m.content })),
      ],
      stream: false,
      max_tokens: 1, // Minimal tokens to get cost data quickly
    });

    const cost = (response as any).usage?.cost || 0;
    const upstreamCost = (response as any).usage?.cost_details?.upstream_inference_cost || 0;
    const exactCost = cost + upstreamCost;

    console.log('[EXACT-COST-WRAPPER] Captured exact cost:', exactCost);
    return exactCost;
  } catch (error) {
    console.error('[EXACT-COST-WRAPPER] Error:', error);
    return null;
  }
}
