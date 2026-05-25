/**
 * ElevenLabs Conversational AI Integration
 * Provides end-to-end voice conversation with built-in noise cancellation
 * Uses WebSocket for real-time bidirectional communication
 */

export interface ConversationalConfig {
  agentId?: string;
  apiKey: string;
  voiceId?: string;
  firstMessage?: string;
  language?: string;
}

export interface ConversationSession {
  conversationId: string;
  agentId: string;
}

/**
 * Create a new conversational AI session
 * This returns a signed URL for WebSocket connection
 */
export async function createConversationSession(
  config: ConversationalConfig
): Promise<{ signedUrl: string }> {
  const { apiKey, agentId } = config;
  
  if (!apiKey) {
    throw new Error('ElevenLabs API key is required');
  }
  
  try {
    console.log('[ELEVENLABS-CONV] Creating conversation session');
    
    const response = await fetch('https://api.elevenlabs.io/v1/convai/conversation', {
      method: 'GET',
      headers: {
        'xi-api-key': apiKey,
      },
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to create session: ${response.status} ${errorText}`);
    }
    
    const data = await response.json();
    console.log('[ELEVENLABS-CONV] ✅ Session created');
    
    return {
      signedUrl: data.signed_url,
    };
  } catch (error) {
    console.error('[ELEVENLABS-CONV] Error creating session:', error);
    throw error;
  }
}

/**
 * Get available conversational AI agents
 */
export async function getConversationalAgents(apiKey: string) {
  try {
    const response = await fetch('https://api.elevenlabs.io/v1/convai/agents', {
      method: 'GET',
      headers: {
        'xi-api-key': apiKey,
      },
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to get agents: ${response.status} ${errorText}`);
    }
    
    const data = await response.json();
    return data.agents || [];
  } catch (error) {
    console.error('[ELEVENLABS-CONV] Error getting agents:', error);
    throw error;
  }
}

/**
 * Create a custom conversational agent
 */
export async function createConversationalAgent(
  apiKey: string,
  config: {
    name: string;
    voiceId: string;
    systemPrompt: string;
    firstMessage?: string;
    language?: string;
  }
) {
  try {
    console.log('[ELEVENLABS-CONV] Creating agent:', config.name);
    
    const response = await fetch('https://api.elevenlabs.io/v1/convai/agents/create', {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        conversation_config: {
          agent: {
            prompt: {
              prompt: config.systemPrompt,
              llm: 'gpt-4',
            },
            first_message: config.firstMessage || 'Hello! How can I help you today?',
            language: config.language || 'en',
          },
          tts: {
            voice_id: config.voiceId,
            model_id: 'eleven_turbo_v2_5',
            optimize_streaming_latency: 1,
          },
        },
        platform_settings: {
          widget_config: {
            name: config.name,
          },
        },
      }),
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to create agent: ${response.status} ${errorText}`);
    }
    
    const data = await response.json();
    console.log('[ELEVENLABS-CONV] ✅ Agent created:', data.agent_id);
    
    return {
      agentId: data.agent_id,
    };
  } catch (error) {
    console.error('[ELEVENLABS-CONV] Error creating agent:', error);
    throw error;
  }
}