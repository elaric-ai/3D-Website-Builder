/**
 * API Route to Save Chat Messages
 * POST /api/chat/save
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';
import type { Message } from 'ai';

export async function action({ request, context }: ActionFunctionArgs) {
  // Import server-only modules
  const { getCurrentUser } = await import('~/lib/.server/auth.server');
  const { saveChatMessages } = await import('~/lib/.server/chat-persistence.server');
  
  try {
    // Get current user
    const { user } = await getCurrentUser(request, context.cloudflare.env);
    
    if (!user) {
      return json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Parse request body
    const { messages, projectId, description, usageMetadata, projectType } = await request.json<{
      messages: Message[];
      projectId?: string;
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
    }>();
    
    if (!messages || messages.length === 0) {
      return json({ error: 'No messages provided' }, { status: 400 });
    }
    
    console.log('[CHAT-SAVE-API] Number of messages:', messages.length);
    console.log('[CHAT-SAVE-API] Message roles:', messages.map(m => m.role).join(', '));
    console.log('[CHAT-SAVE-API] Project ID:', projectId);
    console.log('[CHAT-SAVE-API] Project Type:', projectType);
    console.log('[CHAT-SAVE-API] Saving with usage metadata:', usageMetadata);
    
    // Calculate credits if usage metadata is provided but credits not calculated yet
    let enhancedUsageMetadata = usageMetadata;
    if (usageMetadata && usageMetadata.totalTokens && !usageMetadata.creditsUsed) {
      const { calculateCredits } = await import('~/lib/.server/credits/calculator');
      const creditCalc = calculateCredits(
        usageMetadata.model || 'anthropic/claude-3-haiku',
        {
          promptTokens: usageMetadata.promptTokens || 0,
          completionTokens: usageMetadata.completionTokens || 0,
          totalTokens: usageMetadata.totalTokens,
        },
        context.cloudflare.env
      );
      enhancedUsageMetadata = {
        ...usageMetadata,
        creditsUsed: creditCalc.creditCost,
      };
      console.log('[CHAT-SAVE-API] Calculated credits:', creditCalc.creditCost);
    }
    
    // Save to database
    const result = await saveChatMessages({
      userId: user.id,
      projectId,
      messages,
      description,
      usageMetadata: enhancedUsageMetadata,
      projectType,
      env: context.cloudflare.env,
    });
    
    return json({
      success: true,
      projectId: result.projectId,
      sessionId: result.sessionId,
    });
  } catch (error) {
    console.error('[CHAT-SAVE-API] Error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Failed to save chat' },
      { status: 500 }
    );
  }
}
