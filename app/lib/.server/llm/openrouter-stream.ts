/**
 * OpenRouter Streaming with Exact Cost Tracking
 * Uses OpenAI SDK directly to access cost data from OpenRouter
 */

import OpenAI from 'openai';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';

interface StreamChunk {
  type: 'text' | 'usage' | 'tool_call';
  text?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    cost: number;
    upstreamCost?: number;
  };
  toolCall?: any;
}

export async function* streamOpenRouterCompletion(
  apiKey: string,
  messages: ChatCompletionMessageParam[],
  model: string = 'qwen/qwen3-coder-plus',
  tools?: any[]
): AsyncGenerator<StreamChunk> {
  const client = new OpenAI({
    apiKey,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: {
      'HTTP-Referer': 'http://localhost:5173',
      'X-Title': 'Bolt',
    },
  });

  try {
    const stream = await client.chat.completions.create({
      model,
      messages,
      stream: true,
      stream_options: { include_usage: true }, // ← KEY: Get cost data in stream
      tools: tools as any,
      tool_choice: tools && tools.length > 0 ? 'auto' : undefined,
      temperature: 0.7,
      max_tokens: 8000,
    });

    let lastUsage: any = undefined;

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta;

      // Yield text content
      if (delta?.content) {
        yield {
          type: 'text',
          text: delta.content,
        };
      }

      // Yield tool calls
      if (delta?.tool_calls) {
        yield {
          type: 'tool_call',
          toolCall: delta.tool_calls[0],
        };
      }

      // Capture usage data (comes in final chunks)
      if (chunk.usage) {
        lastUsage = chunk.usage;
      }
    }

    // Yield final usage/cost data
    if (lastUsage) {
      const cost = lastUsage.cost || 0;
      const upstreamCost = lastUsage.cost_details?.upstream_inference_cost || 0;
      const totalCost = cost + upstreamCost;

      console.log('[OPENROUTER-STREAM] Exact cost from OpenRouter:', {
        promptTokens: lastUsage.prompt_tokens,
        completionTokens: lastUsage.completion_tokens,
        openrouterMarkup: cost,
        upstreamCost: upstreamCost,
        totalCost: totalCost,
      });

      yield {
        type: 'usage',
        usage: {
          promptTokens: lastUsage.prompt_tokens || 0,
          completionTokens: lastUsage.completion_tokens || 0,
          totalTokens: lastUsage.total_tokens || 0,
          cost: totalCost,
          upstreamCost: upstreamCost,
        },
      };
    }
  } catch (error) {
    console.error('[OPENROUTER-STREAM] Error:', error);
    throw error;
  }
}
