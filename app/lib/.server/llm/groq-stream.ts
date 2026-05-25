/**
 * Groq Streaming Integration
 * Uses OpenAI SDK with Groq base URL
 */

import OpenAI from 'openai';
import type { ChatCompletionTool } from 'openai/resources/chat/completions';

export type GroqMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type StreamChunk = 
  | { type: 'text'; content: string }
  | { type: 'tool_call'; toolCall: any }
  | { type: 'usage'; usage: any };

/**
 * Stream chat completion from Groq
 * Groq uses OpenAI-compatible API, so we can use the OpenAI SDK
 */
export async function* streamGroqChat(
  apiKey: string,
  messages: GroqMessage[],
  modelName: string,
  systemPrompt: string,
  tools?: ChatCompletionTool[],
  maxTokens: number = 8000
): AsyncGenerator<StreamChunk> {
  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: 'https://api.groq.com/openai/v1', // Groq endpoint
  });

  const allMessages = [
    { role: 'system' as const, content: systemPrompt },
    ...messages,
  ];

  const stream = await client.chat.completions.create({
    model: modelName,
    messages: allMessages,
    stream: true,
    tools: tools && tools.length > 0 ? tools : undefined,
    tool_choice: tools && tools.length > 0 ? 'auto' : undefined,
    temperature: 0.7,
    max_tokens: maxTokens,
  });

  // Track tool calls by index
  const toolCallsMap = new Map<number, any>();

  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta;

    // Handle text content
    if (delta?.content) {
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

      // Groq doesn't provide detailed usage in streaming
      // Estimate based on response
      yield {
        type: 'usage',
        usage: {
          promptTokens: 0, // Not available in Groq streaming
          completionTokens: 0,
          totalTokens: 0,
          exactCost: 0, // Groq is free/very cheap
        },
      };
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
    console.error(`[GROQ] No handler found for tool: ${toolName}`);
    return { error: `Unknown tool: ${toolName}` };
  }

  try {
    console.log(`[GROQ] Executing tool: ${toolName}`);
    const result = await handler(args);
    console.log(`[GROQ] Tool result:`, result);
    return result;
  } catch (error) {
    console.error(`[GROQ] Tool execution error:`, error);
    return { error: error instanceof Error ? error.message : 'Unknown error' };
  }
}
