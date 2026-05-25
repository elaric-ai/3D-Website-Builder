/**
 * Voice API - ElevenLabs Proxy
 * Secure proxy for ElevenLabs API calls
 */

import { json } from '@remix-run/cloudflare';
import type { ActionFunctionArgs, LoaderFunctionArgs } from '@remix-run/cloudflare';
import type { TTSRequest } from '~/types/voice';

/**
 * GET /api/voice/elevenlabs - Get available voices or check configuration
 */
export async function loader({ request, context }: LoaderFunctionArgs) {
  try {
    // Import server-only modules inside the loader
    const { requireAuth } = await import('~/lib/.server/auth.server');
    const { getAvailableVoices } = await import('~/lib/.server/elevenlabs.server');
    
    // Check if user is authenticated
    await requireAuth(request, context.cloudflare.env);
    
    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    
    // Check if ElevenLabs is configured
    if (action === 'check') {
      const apiKey = context.cloudflare.env.ELEVENLABS_API_KEY;
      console.log('[API-VOICE] Check configuration');
      console.log('[API-VOICE] API Key configured:', !!apiKey);
      
      return json({
        success: true,
        configured: !!apiKey
      });
    }
    
    // Get available voices
    if (action === 'voices') {
      const apiKey = context.cloudflare.env.ELEVENLABS_API_KEY;
      
      if (!apiKey) {
        return json(
          {
            success: false,
            error: 'ElevenLabs not configured. Please add ELEVENLABS_API_KEY to environment variables.'
          },
          { status: 503 }
        );
      }
      
      const voices = await getAvailableVoices(apiKey);
      return json({
        success: true,
        voices: voices.voices
      });
    }
    
    return json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    );
  } catch (error) {
    console.error('[API-VOICE] Error in loader:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/voice/elevenlabs - Convert text to speech
 */
export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // Import server-only modules inside the action
    const { requireAuth } = await import('~/lib/.server/auth.server');
    const { textToSpeech } = await import('~/lib/.server/elevenlabs.server');
    
    // Check if user is authenticated
    const { user } = await requireAuth(request, context.cloudflare.env);
    
    // Check if ElevenLabs is configured
    const apiKey = context.cloudflare.env.ELEVENLABS_API_KEY;
    
    if (!apiKey) {
      return json(
        {
          success: false,
          error: 'ElevenLabs not configured. Please add ELEVENLABS_API_KEY to environment variables.'
        },
        { status: 503 }
      );
    }
    
    // Parse request body
    const body = await request.json();
    const { text, voiceId, speed } = body as TTSRequest;
    
    // Validate input
    if (!text || typeof text !== 'string') {
      return json(
        { success: false, error: 'Text is required' },
        { status: 400 }
      );
    }
    
    if (text.length > 5000) {
      return json(
        { success: false, error: 'Text too long (max 5000 characters)' },
        { status: 400 }
      );
    }
    
    if (speed && (speed < 0.5 || speed > 2.0)) {
      return json(
        { success: false, error: 'Speed must be between 0.5 and 2.0' },
        { status: 400 }
      );
    }
    
    console.log('[API-VOICE] TTS request from user:', user.id);
    console.log('[API-VOICE] Text length:', text.length);
    console.log('[API-VOICE] API Key configured:', !!apiKey);
    
    // Get voice ID from environment if not provided
    const voiceIdFromEnv = context.cloudflare.env.ELEVENLABS_VOICE_ID;
    console.log('[API-VOICE] Voice ID from env:', voiceIdFromEnv);
    console.log('[API-VOICE] Voice ID from request:', voiceId);
    
    // Convert text to speech
    const result = await textToSpeech({ text, voiceId, speed }, apiKey, voiceIdFromEnv);
    
    console.log('[API-VOICE] ✅ TTS successful');
    
    return json({
      success: true,
      audioData: result.audioData,
      duration: result.duration
    });
  } catch (error) {
    console.error('[API-VOICE] Error in action:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
