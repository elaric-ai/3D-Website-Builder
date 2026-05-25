/**
 * ElevenLabs Conversational AI API Route
 * Creates WebSocket session for real-time voice conversation
 */

import { json, type ActionFunctionArgs } from '@remix-run/cloudflare';

export async function action({ context, request }: ActionFunctionArgs) {
  const { createConversationSession } = await import('~/lib/.server/elevenlabs-conversational.server');
  
  try {
    const apiKey = context.cloudflare.env.ELEVENLABS_API_KEY;
    
    if (!apiKey) {
      return json({ error: 'ElevenLabs API key not configured' }, { status: 500 });
    }
    
    const body = await request.json();
    const { agentId } = body;
    
    console.log('[CONV-API] Creating conversation session');
    console.log('[CONV-API] Agent ID:', agentId || 'default');
    
    const session = await createConversationSession({
      apiKey,
      agentId,
    });
    
    return json({
      success: true,
      signedUrl: session.signedUrl,
    });
  } catch (error: any) {
    console.error('[CONV-API] Error:', error);
    return json(
      { 
        error: error.message || 'Failed to create conversation session',
        details: error.toString(),
      },
      { status: 500 }
    );
  }
}
