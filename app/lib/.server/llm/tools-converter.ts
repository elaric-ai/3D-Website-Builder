/**
 * Convert Zod schemas to OpenAI tool format
 */

import type { ChatCompletionTool } from 'openai/resources/chat/completions';
import { cloudTools } from './tools/cloud-tools';
import { zodToJsonSchema } from 'zod-to-json-schema';

/**
 * Convert our tool definitions to OpenAI format
 */
export function convertToolsToOpenAIFormat(): ChatCompletionTool[] {
  const tools: ChatCompletionTool[] = [];

  // Convert each cloud tool
  Object.entries(cloudTools).forEach(([name, tool]) => {
    const jsonSchema = zodToJsonSchema(tool.parameters, name);
    
    tools.push({
      type: 'function',
      function: {
        name: name,
        description: tool.description,
        parameters: jsonSchema as any,
      },
    });
  });

  return tools;
}
