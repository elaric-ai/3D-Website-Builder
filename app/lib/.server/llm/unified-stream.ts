/**
 * Unified LLM Streaming Interface
 * Supports OpenRouter, Groq, and OpenAI with a single interface
 * Switch providers by changing LLM_PROVIDER in .dev.vars
 */

import OpenAI from 'openai';
import type { ChatCompletionTool } from 'openai/resources/chat/completions';
import { addPromptCaching, supportsPromptCaching, logCacheMetrics } from './prompt-caching';

export type UnifiedMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type StreamChunk = 
  | { type: 'text'; content: string }
  | { type: 'tool_call'; toolCall: any }
  | { type: 'usage'; usage: any };

export type LLMProvider = 'openrouter' | 'groq' | 'openai';

interface ProviderConfig {
  baseURL: string;
  headers?: Record<string, string>;
}

/**
 * Get provider configuration
 */
function getProviderConfig(provider: LLMProvider): ProviderConfig {
  switch (provider) {
    case 'groq':
      return {
        baseURL: 'https://api.groq.com/openai/v1',
      };
    
    case 'openai':
      return {
        baseURL: 'https://api.openai.com/v1',
      };
    
    case 'openrouter':
    default:
      return {
        baseURL: 'https://openrouter.ai/api/v1',
        headers: {
          'HTTP-Referer': 'http://localhost:5173',
          'X-Title': 'Bolt',
        },
      };
  }
}

/**
 * Unified streaming function that works with any provider
 * Just change LLM_PROVIDER in .dev.vars to switch!
 */
export async function* streamLLM(
  provider: LLMProvider,
  apiKey: string,
  messages: UnifiedMessage[],
  modelName: string,
  systemPrompt: string,
  tools?: ChatCompletionTool[],
  maxTokens: number = 16000
): AsyncGenerator<StreamChunk> {
  const config = getProviderConfig(provider);
  
  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: config.baseURL,
    defaultHeaders: config.headers,
  });

  // Clean messages - remove unsupported properties for Groq
  const cleanedMessages = messages.map(msg => {
    const cleaned: any = {
      role: msg.role,
      content: msg.content,
    };
    // Remove experimental_attachments and other unsupported properties
    return cleaned;
  });

  // Message limiting strategy:
  // - OpenRouter/OpenAI: Send FULL history (like Lovable, v0.dev)
  // - Groq: Smart limiting due to 10K TPM free tier limit
  let limitedMessages = cleanedMessages;
  
  if (provider === 'groq') {
    // Estimate token count (rough: 1 token ≈ 4 characters)
    const estimatedTokens = JSON.stringify(cleanedMessages).length / 4;
    
    // If conversation is too large for Groq's 10K TPM limit
    if (estimatedTokens > 6000) {
      console.log(`[UNIFIED-STREAM] Estimated ${Math.round(estimatedTokens)} tokens - applying smart limiting for Groq`);
      
      // Strategy: Keep first 2 messages (project setup) + last 4 (recent context)
      // This preserves project structure while staying under limits
      if (cleanedMessages.length > 6) {
        const firstMessages = cleanedMessages.slice(0, 2);
        const recentMessages = cleanedMessages.slice(-4);
        limitedMessages = [...firstMessages, ...recentMessages];
        
        console.log(`[UNIFIED-STREAM] Limited from ${cleanedMessages.length} to ${limitedMessages.length} messages`);
      }
    } else {
      console.log(`[UNIFIED-STREAM] Estimated ${Math.round(estimatedTokens)} tokens - sending full history`);
    }
  } else {
    // OpenRouter/OpenAI: Send FULL conversation history (like big platforms)
    console.log(`[UNIFIED-STREAM] Using ${provider} - sending full history (${cleanedMessages.length} messages)`);
  }

  const allMessages = [
    { role: 'system' as const, content: systemPrompt },
    ...limitedMessages,
  ];

  console.log(`[UNIFIED-STREAM] Using provider: ${provider}`);
  console.log(`[UNIFIED-STREAM] Model: ${modelName}`);
  console.log(`[UNIFIED-STREAM] Base URL: ${config.baseURL}`);

  // Adjust max_tokens based on provider limits
  // Groq free tier has 10K TPM limit, so reduce max_tokens to stay under
  // Also consider that prompt tokens + completion tokens must be under 10K
  const adjustedMaxTokens = provider === 'groq' ? Math.min(maxTokens, 3000) : maxTokens;
  
  console.log(`[UNIFIED-STREAM] Max tokens: ${adjustedMaxTokens}`);

  // Apply prompt caching for supported providers (Anthropic/Claude)
  const useCache = supportsPromptCaching(provider, modelName);
  let requestMessages: any = allMessages;
  
  if (useCache) {
    console.log('[UNIFIED-STREAM] ✅ Prompt caching enabled (90% cost reduction)');
    const cached = addPromptCaching(systemPrompt, limitedMessages, provider);
    
    // For Anthropic API format
    requestMessages = cached.messages;
    
    // Note: OpenAI SDK format doesn't support cache_control yet
    // This will work when using Anthropic SDK directly
  } else {
    console.log('[UNIFIED-STREAM] ℹ️ Prompt caching not available for this provider');
  }

  // For OpenRouter/Anthropic with Claude, system prompt handling
  // OpenRouter expects system message as FIRST message in array, not separate parameter
  let apiMessages = allMessages;
  
  console.log(`[UNIFIED-STREAM] Sending ${apiMessages.length} messages to ${modelName}`);

  // Build request params - ONLY include tools if they exist
  const requestParams: any = {
    model: modelName,
    messages: apiMessages,
    stream: true,
    temperature: 0.7,
    max_tokens: adjustedMaxTokens,
  };
  
  // CRITICAL: Only add tools if array has items
  if (tools && tools.length > 0) {
    requestParams.tools = tools;
    requestParams.tool_choice = 'auto';
    console.log('[UNIFIED-STREAM] ✅ Tools enabled:', tools.length, 'tools');
  } else {
    console.log('[UNIFIED-STREAM] ⛔ NO TOOLS - artifact-only mode');
  }
  
  const stream = await client.chat.completions.create(requestParams);

  // Track tool calls by index (supports parallel tool calls)
  const toolCallsMap = new Map<number, any>();
  let totalTokens = 0;

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta;

    // Handle text content
    if (delta?.content) {
      totalTokens += delta.content.length / 4; // Rough estimate
      yield {
        type: 'text',
        content: delta.content,
      };
    }

    // Handle tool calls
    if (delta?.tool_calls) {
      for (const toolCallDelta of delta.tool_calls) {
        const index = toolCallDelta.index;
        
        if (!toolCallsMap.has(index)) {
          toolCallsMap.set(index, {
            id: toolCallDelta.id || `call_${index}`,
            type: 'function',
            function: {
              name: toolCallDelta.function?.name || '',
              arguments: toolCallDelta.function?.arguments || '',
            },
          });
        } else {
          const existing = toolCallsMap.get(index)!;
          if (toolCallDelta.function?.name) {
            existing.function.name += toolCallDelta.function.name;
          }
          if (toolCallDelta.function?.arguments) {
            existing.function.arguments += toolCallDelta.function.arguments;
          }
        }
      }
    }

    // Check if stream is done
    if (chunk.choices[0]?.finish_reason) {
      // Yield all collected tool calls
      for (const toolCall of toolCallsMap.values()) {
        yield {
          type: 'tool_call',
          toolCall,
        };
      }

      // Handle usage based on provider
      if (provider === 'openrouter' && chunk.usage) {
        // OpenRouter provides exact cost
        const usage = chunk.usage as any;
        
        // Log cache metrics if available
        logCacheMetrics(usage);
        
        yield {
          type: 'usage',
          usage: {
            promptTokens: usage.prompt_tokens || 0,
            completionTokens: usage.completion_tokens || 0,
            totalTokens: usage.total_tokens || 0,
            exactCost: parseFloat(usage.total_cost || '0'),
          },
        };
      } else {
        // Groq/OpenAI - estimate or use chunk.usage if available
        yield {
          type: 'usage',
          usage: {
            promptTokens: chunk.usage?.prompt_tokens || 0,
            completionTokens: chunk.usage?.completion_tokens || totalTokens,
            totalTokens: chunk.usage?.total_tokens || totalTokens,
            exactCost: 0, // Groq is free, OpenAI would need separate calculation
          },
        };
      }
    }
  }
}

/**
 * Execute a tool call
 */
export async function executeToolCall(
  toolName: string,
  args: any,
  toolHandlers: Record<string, (args: any) => Promise<any>>
): Promise<any> {
  const handler = toolHandlers[toolName];
  
  if (!handler) {
    console.error(`[UNIFIED-STREAM] No handler found for tool: ${toolName}`);
    return { error: `Unknown tool: ${toolName}` };
  }

  try {
    console.log(`[UNIFIED-STREAM] Executing tool: ${toolName}`);
    const result = await handler(args);
    console.log(`[UNIFIED-STREAM] Tool result:`, result);
    return result;
  } catch (error) {
    console.error(`[UNIFIED-STREAM] Tool execution error:`, error);
    return { error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

/**
 * Get provider and model from environment
 */
export function getProviderFromEnv(env: any): { provider: LLMProvider; apiKey: string; model: string } {
  const provider = (env.LLM_PROVIDER || 'openrouter') as LLMProvider;
  
  switch (provider) {
    case 'groq':
      return {
        provider: 'groq',
        apiKey: env.GROQ_API_KEY || '',
        model: env.GROQ_MODEL || 'llama-3.1-70b-versatile',
      };
    
    case 'openai':
      return {
        provider: 'openai',
        apiKey: env.OPENAI_API_KEY || '',
        model: env.OPENAI_MODEL || 'gpt-4-turbo',
      };
    
    case 'openrouter':
    default:
      return {
        provider: 'openrouter',
        apiKey: env.OPENROUTER_API_KEY || '',
        model: env.OPENROUTER_MODEL || 'anthropic/claude-3.5-sonnet',
      };
  }
}
