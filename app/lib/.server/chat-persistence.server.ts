/**
 * Chat Persistence Service
 * Saves chat messages and projects to Platform Database
 */

import type { Message } from 'ai';
import { createPlatformAdminClient } from './supabase.server';

export interface SaveChatParams {
  userId: string;
  projectId?: string;
  messages: Message[];
  description?: string;
  projectType?: 'ecommerce' | 'custom' | null;
  usageMetadata?: {
    model?: string;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    cost?: number;
    creditsUsed?: number;  // Add credits field
    responseTimeMs?: number;
  };
  env?: Record<string, string>;
}

export interface CreateProjectParams {
  userId: string;
  name: string;
  description?: string;
  env?: Record<string, string>;
}

/**
 * Create or get a project for the chat
 */
export async function ensureProject(params: CreateProjectParams): Promise<string> {
  const supabase = createPlatformAdminClient(params.env);
  
  // Check if project already exists with this name for this user
  const { data: existing } = await supabase
    .from('projects')
    .select('id')
    .eq('user_id', params.userId)
    .eq('name', params.name)
    .eq('status', 'active')
    .single() as any;
  
  if (existing) {
    return (existing as any).id;
  }
  
  // Create new project with initialized canvas_state
  const initialCanvasState: CanvasState = {
    version: '1.0',
    timestamp: new Date().toISOString(),
    files: {}
  };
  
  const { data, error } = await supabase
    .from('projects')
    .insert({
      user_id: params.userId,
      name: params.name,
      description: params.description,
      status: 'active',
      canvas_state: initialCanvasState,
    } as any)
    .select('id')
    .single() as any;
  
  if (error) {
    console.error('[CHAT-PERSISTENCE] Error creating project:', error);
    throw new Error(`Failed to create project: ${error.message}`);
  }
  
  console.log('[CHAT-PERSISTENCE] Created project:', (data as any).id);
  return (data as any).id;
}

/**
 * Create or get a chat session for the project
 */
export async function ensureChatSession(userId: string, projectId: string, title?: string, env?: Record<string, string>): Promise<string> {
  const supabase = createPlatformAdminClient(env);
  
  // Check if session already exists for this project
  const { data: existing } = await supabase
    .from('chat_sessions')
    .select('id')
    .eq('user_id', userId)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single() as any;
  
  if (existing) {
    return (existing as any).id;
  }
  
  // Create new session
  const { data, error } = await supabase
    .from('chat_sessions')
    .insert({
      user_id: userId,
      project_id: projectId,
      title: title || 'New Chat',
    } as any)
    .select('id')
    .single() as any;
  
  if (error) {
    console.error('[CHAT-PERSISTENCE] Error creating session:', error);
    throw new Error(`Failed to create chat session: ${error.message}`);
  }
  
  console.log('[CHAT-PERSISTENCE] Created chat session:', (data as any).id);
  return (data as any).id;
}

/**
 * Save chat messages to database
 */
export async function saveChatMessages(params: SaveChatParams): Promise<{ projectId: string; sessionId: string }> {
  const supabase = createPlatformAdminClient(params.env);
  
  console.log('[CHAT-PERSISTENCE] saveChatMessages called with:');
  console.log('[CHAT-PERSISTENCE] - userId:', params.userId);
  console.log('[CHAT-PERSISTENCE] - projectId:', params.projectId);
  console.log('[CHAT-PERSISTENCE] - messages count:', params.messages.length);
  console.log('[CHAT-PERSISTENCE] - description:', params.description);
  
  try {
    // 1. Ensure project exists
    let projectId: string;
    
    if (params.projectId) {
      // Use existing project
      projectId = params.projectId;
      console.log('[CHAT-PERSISTENCE] Using existing project ID:', projectId);
    } else {
      // Create NEW project for new chat
      // Use first user message as name, or generate unique name
      const firstUserMsg = params.messages.find(m => m.role === 'user');
      const projectName = firstUserMsg 
        ? firstUserMsg.content.slice(0, 50) 
        : `Chat ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`;
      
      const { data, error } = await supabase
        .from('projects')
        .insert({
          user_id: params.userId,
          name: projectName,
          description: params.description,
          project_type: params.projectType,
          status: 'active',
          canvas_state: {
            version: '1.0',
            timestamp: new Date().toISOString(),
            files: {}
          },
        } as any)
        .select('id')
        .single() as any;
      
      if (error) {
        console.error('[CHAT-PERSISTENCE] Error creating project:', error);
        throw new Error(`Failed to create project: ${error.message}`);
      }
      
      projectId = (data as any).id;
      console.log('[CHAT-PERSISTENCE] Created NEW project:', projectId, 'with name:', projectName, 'and type:', params.projectType);
    }
    
    console.log('[CHAT-PERSISTENCE] Using project ID:', projectId);
    
    // 2. Ensure chat session exists
    const sessionId = await ensureChatSession(params.userId, projectId, params.description, params.env);
    
    // 3. Get existing messages to avoid duplicates
    const { data: existingMessages } = await supabase
      .from('chat_messages')
      .select('id, content, role')
      .eq('session_id', sessionId)
      .eq('user_id', params.userId) as any;
    
    const existingContents = new Set(
      ((existingMessages as any) || []).map((m: any) => `${m.role}:${m.content}`)
    );
    
    // 4. Filter out messages that already exist
    const newMessages = params.messages.filter(msg => 
      !existingContents.has(`${msg.role}:${msg.content}`)
    );
    
    console.log('[CHAT-PERSISTENCE] Total messages received:', params.messages.length);
    console.log('[CHAT-PERSISTENCE] Existing messages:', (existingMessages as any)?.length || 0);
    console.log('[CHAT-PERSISTENCE] New messages to save:', newMessages.length);
    console.log('[CHAT-PERSISTENCE] New message roles:', newMessages.map(m => m.role).join(', '));
    
    if (newMessages.length === 0) {
      console.log('[CHAT-PERSISTENCE] No new messages to save');
      return { projectId, sessionId };
    }
    
    // 5. Save new messages with detailed usage metadata and proper ordering
    const messagesToInsert = newMessages.map((msg, index) => {
      // Check if this is the last assistant message in the batch
      const isLastAssistantMessage = msg.role === 'assistant' && index === newMessages.length - 1;
      
      // Calculate message order (existing count + current index)
      const messageOrder = ((existingMessages as any)?.length || 0) + index;
      
      // Find the corresponding user message (the one right before this assistant message)
      let userPrompt = null;
      if (msg.role === 'assistant') {
        // Look backwards in newMessages for the user message
        for (let i = index - 1; i >= 0; i--) {
          if (newMessages[i].role === 'user') {
            userPrompt = newMessages[i].content;
            break;
          }
        }
        // If not found in newMessages, it might be in the existing messages
        if (!userPrompt && existingMessages && (existingMessages as any).length > 0) {
          const lastUserMsg = ((existingMessages as any).reverse() as any[]).find((m: any) => m.role === 'user');
          if (lastUserMsg) {
            userPrompt = lastUserMsg.content;
          }
        }
      }
      
      return {
        session_id: sessionId,
        user_id: params.userId,
        role: msg.role,
        content: msg.content,
        message_order: messageOrder,  // Add sequence number
        // AI Usage Tracking - only for the last assistant message
        model_used: isLastAssistantMessage && params.usageMetadata ? params.usageMetadata.model : null,
        prompt_tokens: isLastAssistantMessage && params.usageMetadata ? params.usageMetadata.promptTokens : null,
        completion_tokens: isLastAssistantMessage && params.usageMetadata ? params.usageMetadata.completionTokens : null,
        total_tokens: isLastAssistantMessage && params.usageMetadata ? params.usageMetadata.totalTokens : null,
        cost_usd: isLastAssistantMessage && params.usageMetadata ? params.usageMetadata.cost : null,
        credits_used: isLastAssistantMessage && params.usageMetadata ? params.usageMetadata.creditsUsed : null,
        response_time_ms: isLastAssistantMessage && params.usageMetadata ? params.usageMetadata.responseTimeMs : null,
        metadata: {
          attachments: (msg as any).experimental_attachments || null,
          // Store user prompt for assistant messages
          ...(msg.role === 'assistant' && userPrompt ? {
            userPrompt: userPrompt,
          } : {}),
        },
      };
    });
    
    console.log('[CHAT-PERSISTENCE] Inserting messages with usage data:', JSON.stringify(messagesToInsert, null, 2));
    
    const { error: insertError } = await supabase
      .from('chat_messages')
      .insert(messagesToInsert as any);
    
    if (insertError) {
      console.error('[CHAT-PERSISTENCE] Error saving messages:', insertError);
      throw new Error(`Failed to save messages: ${insertError.message}`);
    }
    
    console.log(`[CHAT-PERSISTENCE] Saved ${newMessages.length} new messages`);
    
    // 6. Update session statistics if we have usage data
    if (params.usageMetadata) {
      console.log('[CHAT-PERSISTENCE] Updating session totals with usage:', params.usageMetadata);
      
      const { data: currentSession, error: sessionFetchError } = await supabase
        .from('chat_sessions')
        .select('total_tokens, total_cost')
        .eq('id', sessionId)
        .single() as any;
      
      if (sessionFetchError) {
        console.error('[CHAT-PERSISTENCE] Error fetching session:', sessionFetchError);
      } else if (currentSession) {
        const newTotalTokens = ((currentSession as any).total_tokens || 0) + (params.usageMetadata.totalTokens || 0);
        const newTotalCost = ((currentSession as any).total_cost || 0) + (params.usageMetadata.cost || 0);
        
        console.log('[CHAT-PERSISTENCE] Session before:', currentSession);
        console.log('[CHAT-PERSISTENCE] Session after:', { total_tokens: newTotalTokens, total_cost: newTotalCost });
        
        const sessionUpdateResult: any = await supabase
          .from('chat_sessions')
          // @ts-expect-error - Supabase type inference limitation with dynamic updates
          .update({
            total_tokens: newTotalTokens,
            total_cost: newTotalCost,
          })
          .eq('id', sessionId);
        
        const { error: sessionError } = sessionUpdateResult;
        
        if (sessionError) {
          console.error('[CHAT-PERSISTENCE] ❌ Error updating session:', sessionError);
        } else {
          console.log('[CHAT-PERSISTENCE] ✅ Session totals updated successfully');
        }
      } else {
        console.error('[CHAT-PERSISTENCE] ❌ Session not found:', sessionId);
      }
    } else {
      console.log('[CHAT-PERSISTENCE] ⚠️ No usage metadata provided, skipping session update');
    }
    
    // 7. Update project last_opened_at
    const projectUpdateResult: any = await supabase
      .from('projects')
      // @ts-expect-error - Supabase type inference limitation with dynamic updates
      .update({ last_opened_at: new Date().toISOString() })
      .eq('id', projectId);
    
    console.log('[CHAT-PERSISTENCE] ✅ Project last_opened_at updated');
    
    // 8. Log usage analytics
    if (params.usageMetadata && params.usageMetadata.totalTokens) {
      console.log('[CHAT-PERSISTENCE] Inserting usage analytics:', {
        user_id: params.userId,
        event_type: 'ai_generation',
        project_id: projectId,
        tokens_consumed: params.usageMetadata.totalTokens,
      });
      
      const { error: analyticsError } = await supabase
        .from('usage_analytics')
        .insert({
          user_id: params.userId,
          event_type: 'ai_generation',
          project_id: projectId,
          tokens_consumed: params.usageMetadata.totalTokens,
          metadata: {
            model: params.usageMetadata.model,
            promptTokens: params.usageMetadata.promptTokens,
            completionTokens: params.usageMetadata.completionTokens,
            cost: params.usageMetadata.cost,
          },
        } as any);
      
      if (analyticsError) {
        console.error('[CHAT-PERSISTENCE] Error inserting analytics:', analyticsError);
      } else {
        console.log('[CHAT-PERSISTENCE] ✅ Usage analytics inserted successfully');
      }
    }
    
    return { projectId, sessionId };
  } catch (error) {
    console.error('[CHAT-PERSISTENCE] Error in saveChatMessages:', error);
    throw error;
  }
}

/**
 * Load chat history for a project
 */
export async function loadChatHistory(userId: string, projectId: string, env?: Record<string, string>): Promise<Message[]> {
  const supabase = createPlatformAdminClient(env);
  
  try {
    // Get the latest session for this project
    const { data: session } = await supabase
      .from('chat_sessions')
      .select('id')
      .eq('user_id', userId)
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single() as any;
    
    if (!session) {
      return [];
    }
    
    // Get messages for this session
    const { data: messages, error } = await supabase
      .from('chat_messages')
      .select('role, content, metadata, created_at, message_order')
      .eq('session_id', (session as any).id)
      .eq('user_id', userId)
      .order('message_order', { ascending: true })  // Order by sequence number
      .order('created_at', { ascending: true }) as any;     // Fallback to timestamp
    
    if (error) {
      console.error('[CHAT-PERSISTENCE] Error loading messages:', error);
      return [];
    }
    
    return ((messages as any) || []).map((msg: any) => ({
      id: crypto.randomUUID(),
      role: msg.role as 'user' | 'assistant' | 'system',
      content: msg.content,
      experimental_attachments: msg.metadata?.attachments,
      createdAt: msg.created_at, // Add timestamp to message
    }));
  } catch (error) {
    console.error('[CHAT-PERSISTENCE] Error in loadChatHistory:', error);
    return [];
  }
}

/**
 * Get all projects for a user
 */
export async function getUserProjects(userId: string, env?: Record<string, string>) {
  const supabase = createPlatformAdminClient(env);
  
  const { data, error } = await supabase
    .from('projects')
    .select('id, name, description, last_opened_at, created_at')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('last_opened_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false }) as any;
  
  if (error) {
    console.error('[CHAT-PERSISTENCE] Error loading projects:', error);
    return [];
  }
  
  return (data as any) || [];
}

import type { FileMap, CanvasState } from '~/types/files';

/**
 * Save project files to canvas_state
 * This is a NEW function that doesn't modify existing save logic
 */
export async function saveProjectFiles(
  projectId: string,
  files: FileMap,
  env?: Record<string, string>
): Promise<void> {
  const supabase = createPlatformAdminClient(env);
  
  try {
    // Sanitize files to remove any null bytes or invalid characters
    const sanitizedFiles: FileMap = {};
    for (const [path, content] of Object.entries(files)) {
      const entry = content as any;
      if (typeof entry === 'string') {
        // Remove null bytes and other invalid characters that PostgreSQL can't handle
        sanitizedFiles[path] = {
          type: 'file',
          content: (entry as string)
            .replace(/\u0000/g, '') // Remove null bytes
            .split('')
            .filter((char: string) => {
              const code = char.charCodeAt(0);
              // Keep printable ASCII (32-126), newline (10), tab (9), carriage return (13)
              // and allow UTF-8 characters (>127)
              return code >= 32 || code === 9 || code === 10 || code === 13 || code > 127;
            })
            .join(''),
          encoding: 'utf-8'
        };
      } else if (typeof entry === 'object' && entry !== null) {
        // It's already a FileEntry - sanitize its content
        if (entry.type === 'file' && entry.content && typeof entry.content === 'string') {
          sanitizedFiles[path] = {
            ...entry,
            content: entry.content
              .replace(/\u0000/g, '') // Remove null bytes
              .split('')
              .filter((char: string) => {
                const code = char.charCodeAt(0);
                // Keep printable ASCII (32-126), newline (10), tab (9), carriage return (13)
                // and allow UTF-8 characters (>127)
                return code >= 32 || code === 9 || code === 10 || code === 13 || code > 127;
              })
              .join('')
          };
        } else {
          // Directory or file without content
          sanitizedFiles[path] = entry;
        }
      }
    }
    
    // Fix broken imports in files before saving
    const filesWithFixedImports: FileMap = {};
    let fixedCount = 0;
    
    for (const [filePath, entry] of Object.entries(sanitizedFiles)) {
      if (entry.type === 'file' && entry.content && typeof entry.content === 'string') {
        let content = entry.content;
        let wasFixed = false;
        
        // Fix broken relative imports in component files
        // Pattern: import from "../components/ui/..." should be from "@/components/ui/..."
        if ((filePath.includes('components/') || filePath.includes('app/')) && (filePath.endsWith('.tsx') || filePath.endsWith('.ts'))) {
          const originalContent = content;
          
          // Replace broken relative imports with absolute imports
          content = content.replace(
            /from\s+["']\.\.\/components\/ui\/([^"']+)["']/g,
            'from "@/components/ui/$1"'
          );
          content = content.replace(
            /from\s+["']\.\.\/ui\/([^"']+)["']/g,
            'from "@/components/ui/$1"'
          );
          content = content.replace(
            /from\s+["']\.\.\/components\/([^"']+)["']/g,
            'from "@/components/$1"'
          );
          content = content.replace(
            /from\s+["']\.\.\/\.\.\/components\/([^"']+)["']/g,
            'from "@/components/$1"'
          );
          
          // Fix @/server/auth imports
          content = content.replace(
            /from\s+["']@\/server\/auth["']/g,
            'from "@/lib/auth"'
          );
          
          // Fix other @/server/* imports
          content = content.replace(
            /from\s+["']@\/server\/([^"']+)["']/g,
            'from "@/lib/$1"'
          );
          
          if (content !== originalContent) {
            wasFixed = true;
            fixedCount++;
            console.log('[FILE-PERSISTENCE] 🔧 Fixed imports in:', filePath);
          }
        }
        
        filesWithFixedImports[filePath] = {
          ...entry,
          content
        };
      } else {
        filesWithFixedImports[filePath] = entry;
      }
    }
    
    if (fixedCount > 0) {
      console.log('[FILE-PERSISTENCE] ✅ Fixed imports in', fixedCount, 'files');
    }
    
    const now = new Date().toISOString();
    
    // Load existing canvas_state to preserve workflow3d and other fields
    const { data: existingData, error: fetchError } = await supabase
      .from('projects')
      .select('canvas_state')
      .eq('id', projectId)
      .single();
    
    if (fetchError) {
      console.error('[FILE-PERSISTENCE] ❌ Error fetching existing canvas_state:', fetchError);
      return;
    }
    
    const existingCanvasState = (existingData as any)?.canvas_state ?? {};
    
    // Merge files into existing canvas_state, preserving workflow3d and other fields
    const canvasState: CanvasState = {
      ...existingCanvasState,
      version: '1.0',
      timestamp: now,
      files: filesWithFixedImports
    };
    
    console.log('[FILE-PERSISTENCE] Saving files for project:', projectId);
    console.log('[FILE-PERSISTENCE] File count:', Object.keys(filesWithFixedImports).length);
    console.log('[FILE-PERSISTENCE] Timestamp:', now);
    console.log('[FILE-PERSISTENCE] Preserving canvas_state keys:', Object.keys(existingCanvasState).filter(k => k !== 'files'));
    console.log('[FILE-PERSISTENCE] Workflow3d preserved:', !!canvasState.workflow3d);
    
    // Log first file content preview to verify what we're saving
    const firstFile = Object.entries(filesWithFixedImports).find(([_, entry]) => entry.type === 'file');
    if (firstFile) {
      const [fileName, fileEntry] = firstFile;
      const contentPreview = (fileEntry.content || '').substring(0, 100);
      console.log('[FILE-PERSISTENCE] 📋 First file being saved:', fileName, 'size:', (fileEntry.content || '').length, 'preview:', contentPreview);
    }
    
    const { data, error } = await supabase
      .from('projects')
      // @ts-expect-error - Supabase type inference limitation with dynamic updates
      .update({ canvas_state: canvasState })
      .eq('id', projectId)
      .select();
    
    if (error) {
      console.error('[FILE-PERSISTENCE] ❌ Error saving files:', error);
      console.warn('[FILE-PERSISTENCE] ⚠️ Skipping file persistence due to encoding issues');
      // Don't throw - just log and continue
      return;
    }
    
    if (!data || data.length === 0) {
      console.error('[FILE-PERSISTENCE] ❌ No rows updated - project may not exist');
      return;
    }
    
    console.log('[FILE-PERSISTENCE] ✅ Files saved successfully to project:', projectId);
    console.log('[FILE-PERSISTENCE] ✅ Canvas state timestamp:', now);
  } catch (error) {
    console.error('[FILE-PERSISTENCE] ❌ Exception saving files:', error);
    console.warn('[FILE-PERSISTENCE] ⚠️ Skipping file persistence due to error');
    // Don't throw - just log and continue
    return;
  }
}

/**
 * Load project files from canvas_state
 * This is a NEW function that doesn't modify existing load logic
 */
export async function loadProjectFiles(
  projectId: string,
  env?: Record<string, string>
): Promise<FileMap | null> {
  const supabase = createPlatformAdminClient(env);
  
  console.log('[FILE-PERSISTENCE] Loading files for project:', projectId);
  
  const { data, error } = await supabase
    .from('projects')
    .select('canvas_state, updated_at, created_at')
    .eq('id', projectId)
    .single();
  
  if (error) {
    console.error('[FILE-PERSISTENCE] ❌ Error loading files:', error);
    return null;
  }
  
  if (!(data as any)?.canvas_state) {
    console.log('[FILE-PERSISTENCE] No canvas_state found (new project)');
    return null;
  }
  
  try {
    let rawCanvasState = (data as any).canvas_state;
    const dbUpdatedAt = (data as any).updated_at;
    
    // Handle double-serialized JSON — Supabase sometimes stores JSONB as a string
    if (typeof rawCanvasState === 'string') {
      try {
        rawCanvasState = JSON.parse(rawCanvasState);
        console.log('[FILE-PERSISTENCE] ℹ️ Parsed canvas_state from string');
      } catch (e) {
        console.error('[FILE-PERSISTENCE] ❌ Failed to parse canvas_state string');
        return null;
      }
    }

    const canvasState = rawCanvasState as CanvasState;

    if (!canvasState) {
      console.error('[FILE-PERSISTENCE] ❌ canvas_state is null/undefined');
      return null;
    }

    // New format: { version: '1.0', timestamp: '...', files: {...} }
    if (canvasState.version && canvasState.files) {
      const fileCount = Object.keys(canvasState.files).length;
      console.log('[FILE-PERSISTENCE] ✅ Loaded', fileCount, 'entries from canvas_state');
      console.log('[FILE-PERSISTENCE] 📋 DB updated_at:', dbUpdatedAt);
      
      const firstFile = Object.entries(canvasState.files).find(([_, entry]) => entry.type === 'file');
      if (firstFile) {
        const [fileName, fileEntry] = firstFile;
        console.log('[FILE-PERSISTENCE] 📋 First file:', fileName, 'size:', (fileEntry.content || '').length);
      }
      
      return canvasState.files;
    }

    // Legacy format: canvas_state might be the files object directly
    if (typeof canvasState === 'object' && !Array.isArray(canvasState)) {
      const keys = Object.keys(canvasState);
      const looksLikeFileMap = keys.some(k => k.startsWith('/') || k.endsWith('.html') || k.endsWith('.css') || k.endsWith('.js'));
      
      if (looksLikeFileMap) {
        console.log('[FILE-PERSISTENCE] ✅ Loaded legacy FileMap format with', keys.length, 'entries');
        return canvasState as unknown as FileMap;
      }
    }

    console.error('[FILE-PERSISTENCE] ❌ Invalid canvas_state structure:', JSON.stringify(canvasState).substring(0, 200));
    return null;
  } catch (error) {
    console.error('[FILE-PERSISTENCE] ❌ Error parsing canvas_state:', error);
    return null;
  }
}
