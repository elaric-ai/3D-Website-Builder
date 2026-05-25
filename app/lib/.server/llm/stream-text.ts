import { streamText as _streamText, tool } from 'ai';
import { getAPIKey } from '~/lib/.server/llm/api-key';
import { getOpenRouterModel } from '~/lib/.server/llm/model';
import { createOpenAI } from '@ai-sdk/openai';
import { MAX_TOKENS } from './constants';
import { getSystemPrompt } from './prompts';
import { WORK_DIR } from '~/utils/constants';
import { fileTools, handleListFiles, handleReadFile } from './tools/file-tools';
import { templateTools, handleListTemplateFiles, handleReadTemplateFile } from './tools/template-tools';
import { cloudTools } from './tools/cloud-tools';
import {
  handleEnableCloud,
  handleEnableCloudWithTable,
  handleCreateTable,
  handleRunSQL,
  handleCreateStorageBucket,
  handleCreateAuthUser,
  handleListTables,
  handleGetTableData,
  handleGetTableSchema,
} from './tools/cloud-handlers';
import { serperTools } from './tools/serper-tools';
import {
  handleSearchNews,
  handleSearchWeb,
} from './tools/serper-handlers';
import {
  getRotatingAPIKey,
  markKeyAsFailed,
  isRateLimitError,
  getRotationStats,
} from './api-key-rotation';
import { getSkillManager } from '../skills/skill-manager';
import { getModelCapabilities } from './model-capabilities';

interface ToolResult<Name extends string, Args, Result> {
  toolCallId: string;
  toolName: Name;
  args: Args;
  result: Result;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  toolInvocations?: ToolResult<string, unknown, unknown>[];
}

export type Messages = Message[];

export type StreamingOptions = Omit<Parameters<typeof _streamText>[0], 'model'>;

/**
 * Direct OpenRouter API call for multimodal messages
 * Bypasses AI SDK's broken multimodal handling
 */
async function streamTextDirect(
  messages: Messages,
  model: string,
  apiKey: string,
  options?: StreamingOptions,
  boltProjectId?: string,
  env?: Env
) {
  console.log('[STREAM-TEXT-DIRECT] Using direct OpenRouter API');
  console.log('[STREAM-TEXT-DIRECT] Model:', model);
  console.log('[STREAM-TEXT-DIRECT] Routing to BYOK provider: google');

  // Get model-specific max tokens
  const modelCapabilities = getModelCapabilities(model);
  const maxTokens = Math.min(modelCapabilities.maxTokens, MAX_TOKENS);
  console.log('[STREAM-TEXT-DIRECT] Model max tokens:', modelCapabilities.maxTokens);
  console.log('[STREAM-TEXT-DIRECT] Using max tokens:', maxTokens);

  // Create abort controller for timeout (5 minutes for streaming responses)
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    console.error('[STREAM-TEXT-DIRECT] ⏱️ Request timeout after 300 seconds');
    controller.abort();
  }, 300000);

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://bolt.new',
        'X-Title': 'Bolt.new',
        // Route to BYOK provider (Google AI Studio) - try simple "google" first
        'X-OpenRouter-Provider': 'google',
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: getSystemPrompt(WORK_DIR),
          },
          ...messages,
        ],
        max_tokens: maxTokens,
        stream: true,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const error = await response.text();
      console.error('[STREAM-TEXT-DIRECT] API error:', error);
      throw new Error(`OpenRouter API error: ${response.status} ${error}`);
    }

  // Store usage data from the final chunk
  let usageData: any = null;

  // Convert OpenRouter stream to AI SDK format
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const reader = response.body?.getReader();
      if (!reader) {
        controller.close();
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              if (data === '[DONE]') {
                // Stream is complete
                continue;
              }

              try {
                const json = JSON.parse(data);

                // Extract usage data from any chunk that has it (usually the last one before [DONE])
                if (json.usage) {
                  usageData = {
                    promptTokens: json.usage.prompt_tokens || 0,
                    completionTokens: json.usage.completion_tokens || 0,
                    totalTokens: (json.usage.prompt_tokens || 0) + (json.usage.completion_tokens || 0),
                  };
                  console.log('[STREAM-TEXT-DIRECT] Captured usage data:', usageData);
                }

                const content = json.choices?.[0]?.delta?.content;
                if (content) {
                  // Send as AI SDK data stream format
                  const chunk = `0:${JSON.stringify(content)}\n`;
                  controller.enqueue(encoder.encode(chunk));
                }
              } catch (e) {
                // Ignore parse errors
              }
            }
          }
        }

        controller.close();
      } catch (error) {
        console.error('[STREAM-TEXT-DIRECT] Stream error:', error);
        controller.error(error);
      }
    },
  });

  return {
    toDataStreamResponse: () => new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
      },
    }),
  };
  } catch (error: any) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      console.error('[STREAM-TEXT-DIRECT] Request aborted due to timeout');
      throw new Error('Request timeout: The model took too long to respond. Try a shorter prompt or different model.');
    }
    throw error;
  }
}

/**
 * Get unified model for Groq or OpenAI
 */
function getUnifiedModel(provider: 'groq' | 'openai', apiKey: string, modelName: string) {
  const config = provider === 'groq'
    ? { baseURL: 'https://api.groq.com/openai/v1' }
    : { baseURL: 'https://api.openai.com/v1' };

  const client = createOpenAI({
    apiKey,
    ...config,
  });

  return client(modelName);
}

export function streamText(
  messages: Messages, 
  env: Env, 
  options?: StreamingOptions, 
  boltProjectId?: string, 
  projectType?: 'ecommerce' | 'custom',
  enableCloudTools?: boolean,
  clientSkillsContext?: string,
  request?: Request
) {
  return streamTextWithRetry(messages, env, options, boltProjectId, 0, projectType, enableCloudTools, clientSkillsContext, request);
}

/**
 * Stream text with automatic API key rotation on rate limit errors
 */
async function streamTextWithRetry(
  messages: Messages,
  env: Env,
  options?: StreamingOptions,
  boltProjectId?: string,
  retryCount: number = 0,
  projectType?: 'ecommerce' | 'custom',
  enableCloudTools?: boolean,
  clientSkillsContext?: string,
  request?: Request
): Promise<any> {
  const MAX_RETRIES = 3;

  // Get provider from env (defaults to openrouter for backward compatibility)
  const envAny = env as any;
  const provider = (envAny.LLM_PROVIDER || 'openrouter') as 'openrouter' | 'groq' | 'openai';

  // Load skills for custom projects only
  let skillsContent = '';

  // 1. Client-provided skills (from @skill: mentions) take priority
  if (clientSkillsContext) {
    skillsContent = clientSkillsContext;
    console.log('[STREAM-TEXT] 🎯 Using client-provided skills context');
  } else if (projectType === 'custom' && messages.length > 0) {
    // 2. Fallback: auto-select skills based on message keywords
    try {
      const skillManager = await getSkillManager();
      const firstUserMessage = messages.find(m => m.role === 'user')?.content || '';
      const selectedSkills = skillManager.selectSkills(firstUserMessage, projectType);

      if (selectedSkills.length > 0) {
        skillsContent = skillManager.formatSkillsForPrompt(selectedSkills);
        console.log(`[STREAM-TEXT] 🎯 Injected ${selectedSkills.length} skills for custom project`);
      }
    } catch (error) {
      console.error('[STREAM-TEXT] Failed to load skills:', error);
    }
  }

  // Get model name and API key based on provider WITH ROTATION SUPPORT
  let modelName: string;
  let apiKey: string;

  try {
    if (provider === 'groq') {
      modelName = envAny.GROQ_MODEL || 'llama-3.1-70b-versatile';
      apiKey = getRotatingAPIKey('groq', envAny);
      console.log('[STREAM-TEXT] Using Groq provider with rotation');
    } else if (provider === 'openai') {
      modelName = envAny.OPENAI_MODEL || 'gpt-4-turbo';
      apiKey = getRotatingAPIKey('openai', envAny);
      console.log('[STREAM-TEXT] Using OpenAI provider with rotation');
    } else {
      modelName = envAny.OPENROUTER_MODEL || 'anthropic/claude-3.5-sonnet';
      apiKey = getRotatingAPIKey('openrouter', envAny);
      console.log('[STREAM-TEXT] Using OpenRouter provider with rotation');
    }

    // Log rotation stats
    const stats = getRotationStats(provider, envAny);
    console.log('[STREAM-TEXT] 🔄 Rotation stats:', stats);

  } catch (error) {
    console.error('[STREAM-TEXT] Failed to get API key:', error);
    throw error;
  }

  console.log('[STREAM-TEXT] ═══════════════════════════════════════════════════');
  console.log('[STREAM-TEXT] 🚀 Starting streamText (attempt', retryCount + 1, 'of', MAX_RETRIES + 1, ')');
  console.log('[STREAM-TEXT] ═══════════════════════════════════════════════════');
  console.log('[STREAM-TEXT] Provider:', provider);
  console.log('[STREAM-TEXT] Model:', modelName);
  console.log('[STREAM-TEXT] Bolt Project ID:', boltProjectId);
  console.log('[STREAM-TEXT] Messages count:', messages.length);
  console.log('[STREAM-TEXT] Tools available:', Object.keys({
    enable_cloud: true,
    enable_cloud_with_table: true,
    create_table: true,
    run_sql: true,
    create_storage_bucket: true,
    create_auth_user: true,
    list_tables: true,
    get_table_data: true,
    get_table_schema: true,
    search_news: true,
    search_web: true,
  }).length);

  try {
    // Get the appropriate model based on provider
    const model = provider === 'groq' || provider === 'openai'
      ? getUnifiedModel(provider, apiKey, modelName)
      : getOpenRouterModel(apiKey, modelName);

    // For OpenRouter, we need to ensure messages are in the exact format they expect
    // OpenRouter uses OpenAI-compatible format but may have issues with some models
    const hasMultimodalMessage = messages.some((msg: any) =>
      Array.isArray(msg.content) && msg.content.some((item: any) => item?.type === 'image_url')
    );

    console.log('[STREAM-TEXT] Has multimodal message:', hasMultimodalMessage);

    // CRITICAL: ALWAYS use direct API for multimodal messages - AI SDK has unfixable bugs with vision
    if (hasMultimodalMessage) {
      console.log('[STREAM-TEXT] 🔄 MULTIMODAL DETECTED - Using direct OpenRouter API (bypassing AI SDK)');
      console.log('[STREAM-TEXT] ⚠️ Tools disabled for multimodal messages (vision-only mode)');
      return await streamTextDirect(messages, modelName, apiKey, options, boltProjectId, env);
    }

    // Use AI SDK only for text-only messages
    console.log('[STREAM-TEXT] Using AI SDK with provider:', provider);
    console.log('[STREAM-TEXT] Skills injected:', skillsContent ? 'Yes' : 'No');

    const processedMessages = messages.map((msg: any) => {
      if (Array.isArray(msg.content)) {
        // Multimodal message - keep the structure but ensure it's valid
        const validContent = msg.content.filter((item: any) => {
          if (!item || typeof item !== 'object') return false;
          if (!item.type) return false;
          if (item.type === 'text' && (!item.text || typeof item.text !== 'string')) return false;
          if (item.type === 'image_url') {
            if (!item.image_url || typeof item.image_url !== 'object') return false;
            if (!item.image_url.url || typeof item.image_url.url !== 'string') return false;
          }
          return true;
        });

        if (validContent.length === 0) {
          return {
            role: msg.role,
            content: 'Invalid message',
          };
        }

        // Return multimodal format as-is for vision models
        return {
          role: msg.role,
          content: validContent,
        };
      }

      // Simple text message
      return {
        role: msg.role,
        content: typeof msg.content === 'string' ? msg.content : String(msg.content),
      };
    });

    console.log('[STREAM-TEXT] Processed messages:', processedMessages.length);

    // Disable file tools for ecommerce projects to prevent tool-calling loops
    const disableFileTools = projectType === 'ecommerce';
    if (disableFileTools) {
      console.log('[STREAM-TEXT] 🚫 File tools DISABLED for ecommerce project');
    }
    
    // Check if project has existing files (for initial generation vs editing)
    // TODO: Implement actual file checking logic
    const hasExistingFiles = false;
    
    // Log cloud tools status
    console.log('[STREAM-TEXT] 🔧 Cloud tools:', enableCloudTools ? 'ENABLED' : 'DISABLED');

    // Build tools object conditionally
    const tools: any = {};
    
    // Only include cloud tools if explicitly enabled
    if (enableCloudTools) {
      tools.enable_cloud = tool({
        description: cloudTools.enable_cloud.description,
        parameters: cloudTools.enable_cloud.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] enable_cloud called with params:', params);
          const result = await handleEnableCloud({ ...params, boltProjectId }, env);
          console.log('[TOOL] enable_cloud result:', result);
          return result;
        },
      });
      tools.enable_cloud_with_table = tool({
        description: cloudTools.enable_cloud_with_table.description,
        parameters: cloudTools.enable_cloud_with_table.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] enable_cloud_with_table called with params:', params);
          const result = await handleEnableCloudWithTable({ ...params, boltProjectId }, env);
          console.log('[TOOL] enable_cloud_with_table result:', result);
          return result;
        },
      });
      tools.create_table = tool({
        description: cloudTools.create_table.description,
        parameters: cloudTools.create_table.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] create_table called with params:', params);
          return handleCreateTable(params, env);
        },
      });
      tools.run_sql = tool({
        description: cloudTools.run_sql.description,
        parameters: cloudTools.run_sql.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] run_sql called with params:', params);
          return handleRunSQL(params, env);
        },
      });
      tools.create_storage_bucket = tool({
        description: cloudTools.create_storage_bucket.description,
        parameters: cloudTools.create_storage_bucket.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] create_storage_bucket called with params:', params);
          return handleCreateStorageBucket(params, env);
        },
      });
      tools.create_auth_user = tool({
        description: cloudTools.create_auth_user.description,
        parameters: cloudTools.create_auth_user.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] create_auth_user called with params:', params);
          return handleCreateAuthUser(params, env);
        },
      });
      tools.list_tables = tool({
        description: cloudTools.list_tables.description,
        parameters: cloudTools.list_tables.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] list_tables called with params:', params);
          return handleListTables(params, env);
        },
      });
      tools.get_table_data = tool({
        description: cloudTools.get_table_data.description,
        parameters: cloudTools.get_table_data.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] get_table_data called with params:', params);
          return handleGetTableData(params, env);
        },
      });
      tools.get_table_schema = tool({
        description: cloudTools.get_table_schema.description,
        parameters: cloudTools.get_table_schema.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] get_table_schema called with params:', params);
          return handleGetTableSchema(params, env);
        },
      });
      tools.generate_image = tool({
        description: cloudTools.generate_image.description,
        parameters: cloudTools.generate_image.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] generate_image called with params:', params);
          if (!request) {
            return { success: false, error: 'Request context not available' };
          }
          return handleGenerateImage(params, env, request);
        },
      });
    }

    // Always include Serper.dev tools for web search - BUT ONLY if explicitly requested or needed
    // Disable for initial code generation to prevent unnecessary tool calls
    if (hasExistingFiles) {
      tools.search_news = tool({
        description: serperTools.search_news.description,
        parameters: serperTools.search_news.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] search_news called with params:', params);
          return handleSearchNews(params);
        },
      });
      tools.search_web = tool({
        description: serperTools.search_web.description,
        parameters: serperTools.search_web.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] search_web called with params:', params);
          return handleSearchWeb(params);
        },
      });
    } else {
      console.log('[STREAM-TEXT] 🚫 Search tools DISABLED - no existing files (initial generation)');
    }

    // Master Template Tools - DISABLED for ecommerce to prevent tool-calling loops
    // Also DISABLED when no project files exist (initial generation) to prevent unnecessary tool calls
    if (!disableFileTools && hasExistingFiles) {
      tools.list_template_files = tool({
        description: templateTools.list_template_files.description,
        parameters: templateTools.list_template_files.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] list_template_files called:', params);
          return handleListTemplateFiles(params);
        },
      });
      tools.read_template_file = tool({
        description: templateTools.read_template_file.description,
        parameters: templateTools.read_template_file.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] read_template_file called:', params);
          return handleReadTemplateFile(params);
        },
      });
    } else if (!hasExistingFiles) {
      console.log('[STREAM-TEXT] 🚫 Template tools DISABLED - no existing files (initial generation)');
    }

    // Workspace File Tools - DISABLED for ecommerce to prevent tool-calling loops
    // Also DISABLED when no project files exist (initial generation) to prevent unnecessary tool calls
    if (!disableFileTools && hasExistingFiles) {
      tools.list_files = tool({
        description: fileTools.list_files.description,
        parameters: fileTools.list_files.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] list_files called:', params);
          return handleListFiles(params, env);
        },
      });
      tools.read_file = tool({
        description: fileTools.read_file.description,
        parameters: fileTools.read_file.parameters,
        execute: async (params: any) => {
          console.log('[TOOL] read_file called:', params);
          return handleReadFile(params, env);
        },
      });
    } else if (!hasExistingFiles) {
      console.log('[STREAM-TEXT] 🚫 Workspace file tools DISABLED - no existing files (initial generation)');
    }

    try {
      console.log('[STREAM-TEXT] 🎯 Calling AI SDK streamText...');
      
      // Get model-specific max tokens
      const modelCapabilities = getModelCapabilities(modelName);
      const maxTokens = Math.min(modelCapabilities.maxTokens, MAX_TOKENS);
      console.log('[STREAM-TEXT] Model capabilities:', {
        modelMaxTokens: modelCapabilities.maxTokens,
        globalMaxTokens: MAX_TOKENS,
        usingMaxTokens: maxTokens,
        supportsVision: modelCapabilities.supportsVision,
        supportsTools: modelCapabilities.supportsTools,
      });
      
      const hasTools = Object.keys(tools).length > 0;
      console.log('[STREAM-TEXT] System prompt length:', getSystemPrompt(WORK_DIR, true, skillsContent, boltProjectId).length);
      console.log('[STREAM-TEXT] Tools count:', Object.keys(tools).length);
      console.log('[STREAM-TEXT] Max steps: 5 (allows multi-step tool execution)');
      
      const result = await _streamText({
        model,
        system: getSystemPrompt(WORK_DIR, true, skillsContent, boltProjectId),
        maxTokens: maxTokens,
        messages: processedMessages as any,
        // Only pass tools when there are actual tools — passing an empty object
        // causes some models (e.g. Kimi K2.6) to enter tool-call mode and
        // return a tool-call response the AI SDK can't handle, silently dropping output.
        ...(hasTools ? { tools } : {}),
        // When no tools are available, explicitly tell the model not to use any.
        // This prevents models that default to tool-calling from stalling.
        toolChoice: hasTools ? 'auto' : undefined,
        
        // Merge with any additional options passed in
        ...options,
        
        // maxSteps MUST come after options to ensure it's not overridden
        // This allows multi-step execution: tool call → tool result → final response
        maxSteps: options?.maxSteps ?? 5,
      } as any);

      console.log('[STREAM-TEXT] ✅ AI SDK streamText returned successfully');
      console.log('[STREAM-TEXT] Result type:', typeof result);
      console.log('[STREAM-TEXT] Has toDataStreamResponse:', typeof result.toDataStreamResponse === 'function');
      
      return result;
    } catch (streamError: any) {
      console.error('[STREAM-TEXT] ═══════════════════════════════════════════════════');
      console.error('[STREAM-TEXT] ❌ ERROR DURING STREAMTEXT CALL');
      console.error('[STREAM-TEXT] ═══════════════════════════════════════════════════');
      console.error('[STREAM-TEXT] Error type:', streamError.constructor?.name);
      console.error('[STREAM-TEXT] Error details:', {
        statusCode: streamError.statusCode || streamError.status,
        message: streamError.message?.substring(0, 200),
        hasResponseBody: !!streamError.responseBody,
      });

      // Check if this is a rate limit error that should trigger rotation
      const isRateLimit = isRateLimitError(streamError);
      console.log('[STREAM-TEXT] Is rate limit error?', isRateLimit);

      if (isRateLimit) {
        console.log('[STREAM-TEXT] ═══════════════════════════════════════════════════');
        console.log('[STREAM-TEXT] 🚨 RATE LIMIT DETECTED - INITIATING KEY ROTATION 🚨');
        console.log('[STREAM-TEXT] ═══════════════════════════════════════════════════');
        markKeyAsFailed(provider, envAny);

        // Retry with next key if we haven't exceeded max retries
        if (retryCount < MAX_RETRIES) {
          console.log('[STREAM-TEXT] ═══════════════════════════════════════════════════');
          console.log(`[STREAM-TEXT] ♻️  RETRYING WITH NEXT API KEY (Attempt ${retryCount + 2}/${MAX_RETRIES + 1})`);
          console.log('[STREAM-TEXT] ═══════════════════════════════════════════════════');
          return streamTextWithRetry(messages, env, options, boltProjectId, retryCount + 1, projectType, enableCloudTools, clientSkillsContext, request);
        } else {
          console.error('[STREAM-TEXT] ═══════════════════════════════════════════════════');
          console.error('[STREAM-TEXT] ❌ MAX RETRIES EXCEEDED - ALL API KEYS EXHAUSTED ❌');
          console.error('[STREAM-TEXT] ═══════════════════════════════════════════════════');
          console.error('[STREAM-TEXT] 💡 Solution: Add more API keys or wait for rate limits to reset');
          throw new Error('All API keys have reached their rate limits. Please try again later or add more API keys.');
        }
      }

      // For other errors, just throw
      console.error('[STREAM-TEXT] ❌ Non-rate-limit error, not rotating keys');
      throw streamError;
    }

  } catch (error: any) {
    console.error('[STREAM-TEXT] ═══════════════════════════════════════════════════');
    console.error('[STREAM-TEXT] ❌ ERROR DURING SETUP');
    console.error('[STREAM-TEXT] ═══════════════════════════════════════════════════');
    console.error('[STREAM-TEXT] Error type:', error.constructor?.name);
    console.error('[STREAM-TEXT] Error message:', error.message?.substring(0, 200));
    throw error;
  }
}

/**
 * Export for backward compatibility - routes that don't pass projectType
 */
export { streamText as streamTextLegacy };