/**
 * OpenRouter Direct Integration with 100% Accurate Cost Tracking
 * Uses OpenAI SDK directly to access OpenRouter's exact cost data
 */

import OpenAI from 'openai';
import type { ChatCompletionMessageParam, ChatCompletionTool } from 'openai/resources/chat/completions';

export interface OpenRouterMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  tool_invocations?: any[];
}

export interface OpenRouterUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  exactCost: number; // 100% accurate from OpenRouter
  upstreamCost?: number;
  openrouterMarkup?: number;
}

export interface StreamChunk {
  type: 'text' | 'tool_call' | 'usage';
  content?: string;
  toolCall?: {
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  };
  usage?: OpenRouterUsage;
}

/**
 * Convert our message format to OpenAI format
 */
function convertMessages(messages: OpenRouterMessage[]): ChatCompletionMessageParam[] {
  return messages.map(msg => ({
    role: msg.role,
    content: msg.content,
  }));
}

/**
 * Stream chat completion from OpenRouter with exact cost tracking
 */
export async function* streamOpenRouterChat(
  apiKey: string,
  messages: OpenRouterMessage[],
  model: string,
  systemPrompt: string,
  tools?: ChatCompletionTool[],
  maxTokens: number = 16000  // Increased from 8000 to allow complete file generation
): AsyncGenerator<StreamChunk> {
  const client = new OpenAI({
    apiKey,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: {
      'HTTP-Referer': 'http://localhost:5173',
      'X-Title': 'Bolt',
    },
  });

  // Prepare messages with system prompt
  const openaiMessages: ChatCompletionMessageParam[] = [
    { role: 'system', content: systemPrompt },
    ...convertMessages(messages),
  ];

  try {
    const stream = await client.chat.completions.create({
      model,
      messages: openaiMessages,
      stream: true,
      stream_options: { include_usage: true }, // ← KEY: Get exact cost from OpenRouter
      tools: tools && tools.length > 0 ? tools : undefined,
      tool_choice: tools && tools.length > 0 ? 'auto' : undefined,
      temperature: 0.7,
      max_tokens: maxTokens,
    });

    let lastUsage: any = undefined;
    const toolCalls: Map<number, any> = new Map(); // Support multiple parallel tool calls

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta;

      // Handle text content
      if (delta?.content) {
        yield {
          type: 'text',
          content: delta.content,
        };
      }

      // Handle tool calls (can be multiple in parallel)
      if (delta?.tool_calls && delta.tool_calls.length > 0) {
        for (const toolCall of delta.tool_calls) {
          const index = toolCall.index;
          
          if (toolCall.function) {
            if (!toolCalls.has(index)) {
              // Initialize new tool call
              toolCalls.set(index, {
                id: toolCall.id || '',
                type: 'function',
                function: {
                  name: toolCall.function.name || '',
                  arguments: toolCall.function.arguments || '',
                },
              });
            } else {
              // Accumulate arguments for existing tool call
              const existing = toolCalls.get(index);
              if (toolCall.function.name) {
                existing.function.name = toolCall.function.name;
              }
              if (toolCall.function.arguments) {
                existing.function.arguments += toolCall.function.arguments;
              }
            }
          }
        }
      }

      // Capture usage data (comes in final chunks from OpenRouter)
      if (chunk.usage) {
        lastUsage = chunk.usage;
      }
    }

    // Yield all complete tool calls
    for (const [index, toolCall] of toolCalls.entries()) {
      if (toolCall.function.name) {
        yield {
          type: 'tool_call',
          toolCall: toolCall,
        };
      }
    }

    // Yield final usage with 100% exact cost from OpenRouter
    if (lastUsage) {
      const openrouterMarkup = lastUsage.cost || 0;
      const upstreamCost = lastUsage.cost_details?.upstream_inference_cost || 0;
      const exactCost = openrouterMarkup + upstreamCost;

      console.log('[OPENROUTER-DIRECT] ✅ 100% Exact cost from OpenRouter:', {
        promptTokens: lastUsage.prompt_tokens,
        completionTokens: lastUsage.completion_tokens,
        openrouterMarkup: openrouterMarkup.toFixed(6),
        upstreamCost: upstreamCost.toFixed(6),
        exactCost: exactCost.toFixed(6),
      });

      yield {
        type: 'usage',
        usage: {
          promptTokens: lastUsage.prompt_tokens || 0,
          completionTokens: lastUsage.completion_tokens || 0,
          totalTokens: lastUsage.total_tokens || 0,
          exactCost: exactCost,
          upstreamCost: upstreamCost,
          openrouterMarkup: openrouterMarkup,
        },
      };
    }
  } catch (error) {
    console.error('[OPENROUTER-DIRECT] Error:', error);
    throw error;
  }
}

/**
 * Execute a tool call
 */
export async function executeToolCall(
  toolName: string,
  toolArgs: any,
  toolHandlers: Record<string, (args: any) => Promise<any>>
): Promise<any> {
  const handler = toolHandlers[toolName];
  
  if (!handler) {
    throw new Error(`Tool ${toolName} not found`);
  }

  console.log(`[TOOL] Executing ${toolName} with args:`, toolArgs);
  const result = await handler(toolArgs);
  console.log(`[TOOL] ${toolName} result:`, result);
  
  return result;
}
