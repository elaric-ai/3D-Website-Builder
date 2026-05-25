/**
 * Chat API with 100% Accurate Cost Tracking from OpenRouter
 * Uses direct OpenAI SDK integration (like Kilocode)
 */

import { type ActionFunctionArgs } from '@remix-run/cloudflare';
import { WORK_DIR } from '~/utils/constants';
import type { UnifiedMessage } from '~/lib/.server/llm/unified-stream';

export async function action(args: ActionFunctionArgs) {
  return chatDirectAction(args);
}

// In-memory storage for usage data
const usageDataStore = new Map<string, any>();

// In-memory storage for conversation state (tracks tool results per session)
// Key format: "userId:sessionHash" for better tracking
const conversationStateStore = new Map<string, {
  lastProjectId?: string;
  lastToolCall?: string;
  lastToolResult?: any;
  timestamp: number;
  sessionId?: string;
}>();

if (typeof global !== 'undefined') {
  (global as any).usageDataStore = usageDataStore;
  (global as any).conversationStateStore = conversationStateStore;
}

// Clean up old conversation states (older than 30 minutes)
// Called on-demand instead of using setInterval (Cloudflare Workers compatible)
function cleanupOldConversationStates() {
  const now = Date.now();
  const thirtyMinutes = 30 * 60 * 1000;
  
  for (const [key, state] of conversationStateStore.entries()) {
    if (now - state.timestamp > thirtyMinutes) {
      conversationStateStore.delete(key);
      console.log('[CHAT-DIRECT] Cleaned up old conversation state:', key);
    }
  }
}

async function chatDirectAction({ context, request }: ActionFunctionArgs) {
  // Run cleanup on each request (lightweight operation)
  cleanupOldConversationStates();
  // Import server-only modules
  const { getSystemPrompt } = await import('~/lib/.server/llm/prompts');
  const { streamLLM, executeToolCall, getProviderFromEnv } = await import('~/lib/.server/llm/unified-stream');
  const { runAgenticLoop } = await import('~/lib/.server/llm/agentic-loop');
  const { convertToolsToOpenAIFormat } = await import('~/lib/.server/llm/tools-converter');
  const { getPlatformSupabase } = await import('~/lib/.server/supabase/client');
  const {
    handleEnableCloud,
    handleEnableCloudWithTable,
    handleCreateTable,
    handleRunSQL,
    handleCreateStorageBucket,
    handleCreateAuthUser,
    handleListTables,
    handleGetTableData,
    handleGetTableSchema,
    handleGetCurrentProject,
  } = await import('~/lib/.server/llm/tools/cloud-handlers');
  
  const { messages, sessionId: providedSessionId, boltProjectId } = await request.json<{ 
    messages: UnifiedMessage[]; 
    sessionId?: string;
    boltProjectId?: string;  // Bolt project ID for mapping
  }>();

  console.log('[CHAT-DIRECT] Received messages:', messages.length);
  console.log('[CHAT-DIRECT] Last message:', messages[messages.length - 1]);
  console.log('[CHAT-DIRECT] Bolt Project ID:', boltProjectId);

  // Generate or use provided sessionId
  // If not provided, create a deterministic ID based on first user message
  const sessionId = providedSessionId || (() => {
    // Try to extract from message metadata
    for (const msg of messages) {
      if ((msg as any).metadata?.sessionId) {
        return (msg as any).metadata.sessionId;
      }
    }
    
    // Fallback: Create hash from first user message (consistent across requests)
    const firstUserMsg = messages.find(m => m.role === 'user');
    if (firstUserMsg) {
      // Simple hash function
      let hash = 0;
      const str = firstUserMsg.content.substring(0, 100);
      for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
      }
      return `session-${Math.abs(hash).toString(36)}`;
    }
    
    // Last resort: generate new UUID
    return crypto.randomUUID();
  })();
  
  console.log('[CHAT-DIRECT] Session ID:', sessionId);

  const startTime = Date.now();
  
  // Get provider configuration from environment
  const { provider, apiKey, model } = getProviderFromEnv(context.cloudflare.env);
  console.log('[CHAT-DIRECT] Using provider:', provider);
  console.log('[CHAT-DIRECT] Using model:', model);
  
  const requestId = crypto.randomUUID();
  console.log('[CHAT-DIRECT] Request ID:', requestId);

  // Track usage data
  let usageData = {
    model: model,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    cost: 0,
    responseTimeMs: 0,
  };

  // Retrieve conversation state if session exists
  const stateKey = sessionId;
  let conversationState = conversationStateStore.get(stateKey);
  
  if (conversationState) {
    console.log('[CHAT-DIRECT] Found conversation state for key:', stateKey);
    console.log('[CHAT-DIRECT] Last projectId:', conversationState.lastProjectId);
  } else {
    console.log('[CHAT-DIRECT] No conversation state found for key:', stateKey);
    
    // Try to find state by checking if boltProjectId has a cloud mapping
    if (boltProjectId) {
      const platform = getPlatformSupabase(context.cloudflare.env);
      const { data: existingProject } = await platform
        .from('projects')
        .select('cloud_project_id')
        .eq('id', boltProjectId)
        .single();
      
      if (existingProject?.cloud_project_id) {
        console.log('[CHAT-DIRECT] Found cloud project from Bolt project:', existingProject.cloud_project_id);
        conversationState = {
          lastProjectId: existingProject.cloud_project_id,
          timestamp: Date.now(),
          sessionId: sessionId,
        };
        conversationStateStore.set(stateKey, conversationState);
      }
    }
  }
  
  // Inject project context if provided
  let contextAddition = '';
  
  // DON'T inject currentProjectId as cloud project - it's the Bolt project ID!
  // The boltProjectId is already being passed to tools separately
  
  // Inject conversation state (most important for remembering projectId)
  if (conversationState) {
    console.log('[CHAT-DIRECT] Found conversation state:', conversationState);
    
    if (conversationState.lastProjectId) {
      // Make it EXTREMELY clear that a database already exists
      contextAddition += `\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚨 CRITICAL DATABASE STATE - READ THIS FIRST 🚨
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

YOU ALREADY HAVE A DATABASE!
Current Supabase Project ID: "${conversationState.lastProjectId}"

🚫 DO NOT CALL enable_cloud OR enable_cloud_with_table - Database already exists!

✅ FOR DATA OPERATIONS (seed, insert, add data):
   Step 1: Call get_table_schema(projectId: "${conversationState.lastProjectId}", tableName: "table_name")
   Step 2: Call run_sql(projectId: "${conversationState.lastProjectId}", sql: "INSERT INTO ...")

✅ FOR QUERIES (select, show data):
   Call run_sql(projectId: "${conversationState.lastProjectId}", sql: "SELECT * FROM ...")

✅ FOR NEW TABLES:
   Call create_table(projectId: "${conversationState.lastProjectId}", tableName: "...", columns: [...])

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`;
    }
    
    if (conversationState.lastToolCall && conversationState.lastToolResult) {
      const result = conversationState.lastToolResult;
      if (result.success && conversationState.lastToolCall.includes('table')) {
        contextAddition += `\n\nLast operation: Successfully created/accessed database tables. Tables exist and are ready for data.`;
      }
    }
  } else {
    // No conversation state - user hasn't created a cloud database yet
    contextAddition += `\n\n[NO DATABASE YET: When user asks to "add database" or "create database", call enable_cloud_with_table to create one.]`;
  }
  
  if (contextAddition) {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        messages[i].content += contextAddition;
        break;
      }
    }
  }

  // Tool handlers
  const toolHandlers: Record<string, (args: any) => Promise<any>> = {
    enable_cloud: (args) => handleEnableCloud({ ...args, boltProjectId }, context.cloudflare.env),
    enable_cloud_with_table: async (args) => {
      // STRONG VALIDATION: Prevent duplicate database creation
      if (sessionId && conversationState?.lastProjectId) {
        console.warn('[CHAT-DIRECT] 🚫 BLOCKED: enable_cloud_with_table called when database already exists!');
        console.warn('[CHAT-DIRECT] Existing projectId:', conversationState.lastProjectId);
        console.warn('[CHAT-DIRECT] This is likely a mistake. Returning existing project instead.');
        
        // Check if table already exists
        const existingTables = await handleListTables(
          { projectId: conversationState.lastProjectId },
          context.cloudflare.env
        );
        
        const tableExists = existingTables.tables?.includes(args.tableName);
        
        if (tableExists) {
          // Table already exists - just return success with existing projectId
          return {
            success: true,
            projectId: conversationState.lastProjectId,
            message: `Database already exists with table "${args.tableName}". Use get_table_schema to see columns, then run_sql to add data.`,
            warning: 'Table already exists. Use run_sql to insert data, not enable_cloud_with_table.',
          };
        } else {
          // Table doesn't exist - create it in existing project
          const tableResult = await handleCreateTable(
            {
              projectId: conversationState.lastProjectId,
              tableName: args.tableName,
              columns: args.columns,
            },
            context.cloudflare.env
          );
          
          return {
            success: tableResult.success,
            projectId: conversationState.lastProjectId,
            message: tableResult.success 
              ? `Table "${args.tableName}" created in existing database.`
              : `Failed to create table: ${tableResult.error}`,
            error: tableResult.error,
          };
        }
      }
      
      // No existing project - proceed with creation
      return handleEnableCloudWithTable({ ...args, boltProjectId }, context.cloudflare.env);
    },
    create_table: (args) => handleCreateTable(args, context.cloudflare.env),
    run_sql: (args) => handleRunSQL(args, context.cloudflare.env),
    create_storage_bucket: (args) => handleCreateStorageBucket(args, context.cloudflare.env),
    create_auth_user: (args) => handleCreateAuthUser(args, context.cloudflare.env),
    list_tables: (args) => handleListTables(args, context.cloudflare.env),
    get_table_data: (args) => handleGetTableData(args, context.cloudflare.env),
    get_table_schema: (args) => handleGetTableSchema(args, context.cloudflare.env),
    get_current_project: () => handleGetCurrentProject({}, conversationState),
  };

  // Agentic loop handler
  async function handleAgenticLoop(options: {
    context: any;
    provider: 'openrouter' | 'groq' | 'openai';
    messages: UnifiedMessage[];
    model: string;
    apiKey: string;
    tools: any[];
    toolHandlers: Record<string, (args: any) => Promise<any>>;
    sessionId: string;
    requestId: string;
    startTime: number;
    usageData: any;
    conversationStateStore: Map<string, any>;
    includeCloudFeatures: boolean;
  }) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const result = await runAgenticLoop({
            provider: options.provider,
            apiKey: options.apiKey,
            messages: options.messages,
            model: options.model,
            systemPrompt: getSystemPrompt(WORK_DIR, options.includeCloudFeatures),
            tools: options.tools,
            toolHandlers: options.toolHandlers,
            maxIterations: 10,
            onText: (text: string) => {
              // Stream text to client
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: text })}\n\n`));
            },
            onToolCall: (toolName: string, args: any) => {
              // Stream tool call to client
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'tool_call',
                toolCallId: crypto.randomUUID(),
                toolName,
                args,
              })}\n\n`));
            },
            onToolResult: (toolName: string, toolResult: any) => {
              // Update conversation state if this was a cloud operation
              if (options.sessionId && toolResult && toolResult.projectId) {
                const stateKey = options.sessionId;
                let state = options.conversationStateStore.get(stateKey);
                if (!state) {
                  state = { 
                    timestamp: Date.now(),
                    sessionId: options.sessionId,
                  };
                }
                state.lastProjectId = toolResult.projectId;
                state.lastToolCall = toolName;
                state.lastToolResult = toolResult;
                state.timestamp = Date.now();
                options.conversationStateStore.set(stateKey, state);
                
                console.log('[AGENTIC-LOOP] Updated conversation state, projectId:', toolResult.projectId);
              }

              // Stream tool result to client
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                type: 'tool_result',
                toolCallId: crypto.randomUUID(),
                result: toolResult,
              })}\n\n`));
            },
            onUsage: (usage: any) => {
              // Update usage data
              options.usageData.promptTokens = usage.promptTokens;
              options.usageData.completionTokens = usage.completionTokens;
              options.usageData.totalTokens = usage.totalTokens;
              options.usageData.cost = usage.cost;
              options.usageData.responseTimeMs = Date.now() - options.startTime;
            },
          });

          console.log('[AGENTIC-LOOP] Complete! Iterations:', result.iterations, 'Tool calls:', result.toolCallsMade.length);
          console.log('[AGENTIC-LOOP] Total cost:', result.totalUsage.cost);

          // Store usage data
          usageDataStore.set(options.requestId, options.usageData);

          // Send completion
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'done',
            usage: options.usageData,
            agenticLoopStats: {
              iterations: result.iterations,
              toolCallsMade: result.toolCallsMade.length,
            },
          })}\n\n`));
          
          controller.close();
        } catch (error) {
          console.error('[AGENTIC-LOOP] Error:', error);
          
          // Send user-friendly error message as chat text
          const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred';
          
          // Format error as a visible chat message with helpful information
          let errorText = `## ⚠️ Error\n\n${errorMessage}\n\n`;
          
          // Add specific help based on error type
          if (errorMessage.includes('Key limit exceeded')) {
            errorText += `### What to do:\n`;
            errorText += `1. Check your OpenRouter usage at [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys)\n`;
            errorText += `2. Add more credits to your account\n`;
            errorText += `3. Or switch to a cheaper model in \`.dev.vars\`\n\n`;
            errorText += `**Tip**: You can use \`qwen/qwen3-coder-plus\` for lower costs.`;
          } else if (errorMessage.includes('Invalid') || errorMessage.includes('Unauthorized')) {
            errorText += `### What to do:\n`;
            errorText += `1. Check your \`OPENROUTER_API_KEY\` in \`.dev.vars\`\n`;
            errorText += `2. Get a valid key from [openrouter.ai/keys](https://openrouter.ai/keys)\n`;
            errorText += `3. Restart your dev server after updating the key`;
          } else if (errorMessage.includes('rate limit')) {
            errorText += `### What to do:\n`;
            errorText += `1. Wait a moment (usually 1-2 minutes)\n`;
            errorText += `2. Try your request again\n`;
            errorText += `3. Consider upgrading your OpenRouter plan for higher limits`;
          } else {
            errorText += `### What to do:\n`;
            errorText += `1. Check the error message above\n`;
            errorText += `2. Review your OpenRouter settings\n`;
            errorText += `3. Check the console logs for more details`;
          }
          
          // Send error as text (appears in chat)
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'text',
            content: errorText,
          })}\n\n`));
          
          // Also send error event for programmatic handling
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'error',
            error: errorMessage,
          })}\n\n`));
          
          // Send done event
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'done',
            usage: options.usageData,
          })}\n\n`));
          
          controller.close();
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Request-Id': options.requestId,
        'X-Agentic-Loop': 'true',
        'Access-Control-Expose-Headers': 'X-Request-Id,X-Agentic-Loop',
      },
    });
  }

  try {
    // Detect if cloud features are needed based on user messages
    const needsCloudFeatures = messages.some(m => {
      const content = m.content.toLowerCase();
      // Only enable cloud features if explicitly asking for database/storage/auth
      // Note: Also check for common typos like "dataabse", "databse", "datbase"
      return (
        (content.includes('database') && !content.includes('without database')) ||
        content.includes('dataabse') || // Common typo
        content.includes('databse') ||  // Common typo
        content.includes('datbase') ||  // Common typo
        content.includes('add database') ||
        content.includes('enable database') ||
        content.includes('create database') ||
        content.includes('setup database') ||
        content.includes('set up database') ||
        content.includes('with database') ||
        content.includes('store data') ||
        content.includes('persist') ||
        content.includes('save to database') ||
        content.includes('storage') ||
        content.includes('auth') ||
        content.includes('supabase') ||
        content.includes('sql') ||
        content.includes('postgres') ||
        content.includes('postgresql') ||
        (content.includes('table') && (content.includes('create') || content.includes('add')))
      );
    });
    
    console.log('[CHAT-DIRECT] Cloud features needed:', needsCloudFeatures);
    
    // Convert tools to OpenAI format - ONLY if cloud features are needed
    const tools = needsCloudFeatures ? convertToolsToOpenAIFormat() : [];
    
    if (tools.length > 0) {
      console.log('[CHAT-DIRECT] Cloud tools enabled:', tools.length, 'tools');
    } else {
      console.log('[CHAT-DIRECT] Cloud tools DISABLED - artifact-only mode');
    }
    
    // Smart mode selection:
    // - Use agentic loop ONLY for database operations (multi-step tool calls)
    // - Use single-shot for file generation (artifacts)
    const useAgenticLoop = (context.cloudflare.env as any).USE_AGENTIC_LOOP !== 'false';
    const isToolOnlyRequest = needsCloudFeatures && messages.some(m => {
      const content = m.content.toLowerCase();
      // These keywords indicate tool-only operations (no file generation)
      return (content.includes('seed') || 
              content.includes('insert') || 
              content.includes('query') || 
              content.includes('select') ||
              content.includes('show data') ||
              content.includes('get data')) &&
             !content.includes('create') &&
             !content.includes('build') &&
             !content.includes('make');
    });

    if (useAgenticLoop && isToolOnlyRequest) {
      console.log('[CHAT-DIRECT] Using agentic loop mode for database operations');
      return await handleAgenticLoop({
        context,
        provider,
        messages,
        model,
        apiKey,
        tools: tools.length > 0 ? tools : [],
        toolHandlers,
        sessionId,
        requestId,
        startTime,
        usageData,
        conversationStateStore,
        includeCloudFeatures: needsCloudFeatures,
      });
    }

    // Original single-iteration mode (fallback)
    console.log('[CHAT-DIRECT] Using single-iteration mode');

    // Create SSE streaming response
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          let fullResponse = '';
          let toolCallsToExecute: any[] = [];

          // Stream from LLM (unified interface - works with any provider)
          for await (const chunk of streamLLM(
            provider,
            apiKey,
            messages,
            model,
            getSystemPrompt(WORK_DIR, needsCloudFeatures),
            tools,
            16000
          )) {
            if (chunk.type === 'text' && chunk.content) {
              // Stream text to client as SSE
              fullResponse += chunk.content;
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: chunk.content })}\n\n`));
            } else if (chunk.type === 'tool_call' && chunk.toolCall) {
              // Collect tool calls
              toolCallsToExecute.push(chunk.toolCall);
            } else if (chunk.type === 'usage' && chunk.usage) {
              // Capture 100% exact cost
              usageData.promptTokens = chunk.usage.promptTokens;
              usageData.completionTokens = chunk.usage.completionTokens;
              usageData.totalTokens = chunk.usage.totalTokens;
              usageData.cost = chunk.usage.exactCost; // ← 100% accurate!
              usageData.responseTimeMs = Date.now() - startTime;

              console.log('[CHAT-DIRECT] ✅ 100% Exact cost captured:', usageData.cost);
            }
          }

          // Execute tool calls if any
          if (toolCallsToExecute.length > 0) {
            console.log('[CHAT-DIRECT] Executing', toolCallsToExecute.length, 'tool calls');
            
            for (const toolCall of toolCallsToExecute) {
              try {
                const args = JSON.parse(toolCall.function.arguments);
                
                // Fix columns if it's a string (parse it to array)
                if (args.columns && typeof args.columns === 'string') {
                  args.columns = JSON.parse(args.columns);
                }
                
                // Send tool call to client
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  type: 'tool_call',
                  toolCallId: toolCall.id,
                  toolName: toolCall.function.name,
                  args: args,
                })}\n\n`));
                
                // Execute the tool
                const result = await executeToolCall(
                  toolCall.function.name,
                  args,
                  toolHandlers
                );

                // Update conversation state if this was a cloud operation that returned a projectId
                if (sessionId && result && result.projectId) {
                  const stateKey = sessionId;
                  let state = conversationStateStore.get(stateKey);
                  if (!state) {
                    state = { 
                      timestamp: Date.now(),
                      sessionId: sessionId,
                    };
                  }
                  state.lastProjectId = result.projectId;
                  state.lastToolCall = toolCall.function.name;
                  state.lastToolResult = result;
                  state.timestamp = Date.now();
                  conversationStateStore.set(stateKey, state);
                  
                  console.log('[CHAT-DIRECT] Updated conversation state for key:', stateKey);
                  console.log('[CHAT-DIRECT] Stored projectId:', result.projectId);
                  console.log('[CHAT-DIRECT] Total states in store:', conversationStateStore.size);
                }

                // Send tool result to client
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  type: 'tool_result',
                  toolCallId: toolCall.id,
                  result: result,
                })}\n\n`));
              } catch (error) {
                console.error('[CHAT-DIRECT] Tool execution error:', error);
              }
            }
          }

          // Store usage data
          usageDataStore.set(requestId, usageData);
          console.log('[CHAT-DIRECT] Usage data stored with requestId:', requestId);
          console.log('[CHAT-DIRECT] Store now has', usageDataStore.size, 'entries');

          // Send completion with usage
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            type: 'done',
            usage: usageData,
          })}\n\n`));
          
          controller.close();
        } catch (error) {
          console.error('[CHAT-DIRECT] Stream error:', error);
          controller.error(error);
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Request-Id': requestId,
        'Access-Control-Expose-Headers': 'X-Request-Id',
      },
    });
  } catch (error) {
    console.error('[CHAT-DIRECT] Error:', error);
    throw new Response(null, {
      status: 500,
      statusText: 'Internal Server Error',
    });
  }
}
