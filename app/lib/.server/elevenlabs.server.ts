/**
 * ElevenLabs API Integration - Fetch-based (Cloudflare Workers Compatible)
 * Server-side wrapper for ElevenLabs text-to-speech API
 * Uses direct fetch API instead of Node.js SDK
 */

import type { TTSRequest, TTSResponse, VoicesResponse } from '~/types/voice';

/**
 * Check if ElevenLabs is configured
 */
export function isElevenLabsConfigured(apiKey?: string): boolean {
  return !!apiKey && apiKey !== 'your_elevenlabs_api_key_here';
}

/**
 * Get available voices from ElevenLabs using fetch API
 */
export async function getAvailableVoices(apiKey: string): Promise<VoicesResponse> {
  if (!isElevenLabsConfigured(apiKey)) {
    throw new Error('ElevenLabs API key not configured');
  }
  
  try {
    console.log('[ELEVENLABS] Fetching available voices');
    
    const response = await fetch('https://api.elevenlabs.io/v1/voices', {
      method: 'GET',
      headers: {
        'xi-api-key': apiKey,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`ElevenLabs API error: ${response.status} ${errorText}`);
    }

    const data = await response.json();
    
    const voices = data.voices.map((voice: any) => ({
      voice_id: voice.voice_id,
      name: voice.name,
      category: voice.category || 'general',
      description: voice.description
    }));
    
    console.log('[ELEVENLABS] ✅ Fetched', voices.length, 'voices');
    
    return { voices };
  } catch (error) {
    console.error('[ELEVENLABS] Error in getAvailableVoices:', error);
    throw error;
  }
}

/**
 * Convert text to speech using ElevenLabs fetch API
 */
export async function textToSpeech(request: TTSRequest, apiKey: string, voiceIdFromEnv?: string): Promise<TTSResponse> {
  if (!isElevenLabsConfigured(apiKey)) {
    throw new Error('ElevenLabs API key not configured');
  }
  
  const {
    text,
    voiceId = voiceIdFromEnv || 'NtS6nEHDYMQC9QczMQuq',
    speed = 1.0
  } = request;
  
  if (!text || text.trim().length === 0) {
    throw new Error('Text is required for TTS');
  }
  
  if (text.length > 5000) {
    throw new Error('Text too long (max 5000 characters)');
  }
  
  try {
    console.log('[ELEVENLABS] Converting text to speech');
    console.log('[ELEVENLABS] API Key configured:', !!apiKey);
    console.log('[ELEVENLABS] Voice ID from request:', request.voiceId);
    console.log('[ELEVENLABS] Voice ID from env:', voiceIdFromEnv);
    console.log('[ELEVENLABS] Final Voice ID:', voiceId);
    console.log('[ELEVENLABS] Text length:', text.length);
    console.log('[ELEVENLABS] Speed:', speed);
    
    // Make request to ElevenLabs API
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'Accept': 'audio/mpeg',
        'Content-Type': 'application/json',
        'xi-api-key': apiKey,
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_turbo_v2_5',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[ELEVENLABS] API error:', response.status, errorText);
      throw new Error(`ElevenLabs API error: ${response.status} ${errorText}`);
    }

    // Get audio data as array buffer
    const audioBuffer = await response.arrayBuffer();
    
    // Convert to base64
    const audioBase64 = Buffer.from(audioBuffer).toString('base64');
    
    // Estimate duration (rough estimate: ~150 words per minute)
    const wordCount = text.split(/\s+/).length;
    const duration = (wordCount / 150) * 60 / speed; // Adjust for speed
    
    console.log('[ELEVENLABS] ✅ TTS successful');
    console.log('[ELEVENLABS] Audio size:', audioBuffer.byteLength, 'bytes');
    console.log('[ELEVENLABS] Estimated duration:', duration.toFixed(2), 'seconds');
    
    return {
      audioData: audioBase64,
      duration
    };
  } catch (error) {
    console.error('[ELEVENLABS] Error in textToSpeech:', error);
    throw error;
  }
}

/**
 * Validate voice ID exists using fetch API
 */
export async function validateVoiceId(voiceId: string, apiKey: string): Promise<boolean> {
  try {
    const { voices } = await getAvailableVoices(apiKey);
    return voices.some(v => v.voice_id === voiceId);
  } catch (error) {
    console.error('[ELEVENLABS] Error validating voice ID:', error);
    return false;
  }
}
