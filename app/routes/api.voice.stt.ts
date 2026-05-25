/**
 * Speech-to-Text API - ElevenLabs Scribe
 * Converts audio to text using ElevenLabs Scribe API
 */

import { json } from '@remix-run/cloudflare';
import type { ActionFunctionArgs } from '@remix-run/cloudflare';

/**
 * POST /api/voice/stt - Convert speech to text
 */
export async function action({ request, context }: ActionFunctionArgs) {
  try {
    // Import server-only modules inside the action
    const { requireAuth } = await import('~/lib/.server/auth.server');
    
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
    
    // Parse multipart form data
    const formData = await request.formData();
    const audioFile = formData.get('audio') as File | null;
    const language = (formData.get('language') as string) || 'en';
    
    // Validate input
    if (!audioFile) {
      return json(
        { success: false, error: 'Audio file is required' },
        { status: 400 }
      );
    }
    
    console.log('[API-STT] STT request from user:', user.id);
    console.log('[API-STT] Audio file:', {
      name: audioFile.name,
      type: audioFile.type,
      size: audioFile.size
    });
    console.log('[API-STT] Language:', language);
    
    // Create form data for ElevenLabs API
    const elevenLabsFormData = new FormData();
    elevenLabsFormData.append('file', audioFile);
    elevenLabsFormData.append('model_id', 'scribe_v2');
    
    console.log('[API-STT] Sending to ElevenLabs:', {
      audioSize: audioFile.size,
      mimeType: audioFile.type,
      model: 'scribe_v2'
    });
    
    // Call ElevenLabs Scribe API - correct endpoint is /v1/speech-to-text
    const response = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey
        // Don't set Content-Type - let FormData set it with boundary for multipart/form-data
      },
      body: elevenLabsFormData
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('[API-STT] ElevenLabs API error:', response.status, errorText);
      
      // Log detailed error for debugging
      console.error('[API-STT] Request details:', {
        url: 'https://api.elevenlabs.io/v1/speech-to-text',
        audioSize: audioFile.size,
        audioType: audioFile.type,
        hasApiKey: !!apiKey,
        apiKeyPrefix: apiKey.substring(0, 10) + '...'
      });
      
      throw new Error(`ElevenLabs API error: ${response.status} ${response.statusText} - ${errorText}`);
    }
    
    const result = await response.json() as { text?: string; language_code?: string };
    
    console.log('[API-STT] ✅ STT successful');
    console.log('[API-STT] Transcript:', result.text);
    console.log('[API-STT] Language detected:', result.language_code);
    
    return json({
      success: true,
      transcript: result.text || ''
    });
  } catch (error) {
    console.error('[API-STT] Error:', error);
    return json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
