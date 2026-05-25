/**
 * React Hook for ElevenLabs Conversational AI
 * Provides WebSocket-based real-time voice conversation with noise cancellation
 */

import { useState, useEffect, useRef, useCallback } from 'react';

interface UseElevenLabsConversationOptions {
  agentId?: string;
  onTranscript?: (text: string, isFinal: boolean) => void;
  onResponse?: (text: string) => void;
  onError?: (error: Error) => void;
}

export function useElevenLabsConversation(options: UseElevenLabsConversationOptions = {}) {
  const [isConnected, setIsConnected] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  
  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  
  /**
   * Initialize conversation session
   */
  const connect = useCallback(async () => {
    try {
      console.log('[ELEVENLABS-CONV] Requesting session...');
      
      // Get signed WebSocket URL from server
      const response = await fetch('/api/elevenlabs/conversation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: options.agentId }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to create conversation session');
      }
      
      const { signedUrl } = await response.json();
      console.log('[ELEVENLABS-CONV] Got signed URL');
      
      // Create WebSocket connection
      const ws = new WebSocket(signedUrl);
      wsRef.current = ws;
      
      ws.onopen = () => {
        console.log('[ELEVENLABS-CONV] ✅ Connected');
        setIsConnected(true);
        setError(null);
      };
      
      ws.onmessage = async (event) => {
        try {
          const message = JSON.parse(event.data);
          
          switch (message.type) {
            case 'user_transcript':
              // User's speech transcribed (with noise cancellation)
              console.log('[ELEVENLABS-CONV] User transcript:', message.transcript);
              options.onTranscript?.(message.transcript, message.is_final);
              break;
              
            case 'agent_response':
              // AI response text
              console.log('[ELEVENLABS-CONV] Agent response:', message.text);
              options.onResponse?.(message.text);
              break;
              
            case 'audio':
              // AI speech audio (base64)
              console.log('[ELEVENLABS-CONV] Received audio chunk');
              setIsSpeaking(true);
              await playAudio(message.audio);
              break;
              
            case 'agent_response_complete':
              console.log('[ELEVENLABS-CONV] Agent finished speaking');
              setIsSpeaking(false);
              break;
              
            case 'interruption':
              console.log('[ELEVENLABS-CONV] User interrupted');
              setIsSpeaking(false);
              break;
              
            default:
              console.log('[ELEVENLABS-CONV] Unknown message type:', message.type);
          }
        } catch (err) {
          console.error('[ELEVENLABS-CONV] Error processing message:', err);
        }
      };
      
      ws.onerror = (event) => {
        console.error('[ELEVENLABS-CONV] WebSocket error:', event);
        const err = new Error('WebSocket connection error');
        setError(err);
        options.onError?.(err);
      };
      
      ws.onclose = () => {
        console.log('[ELEVENLABS-CONV] Disconnected');
        setIsConnected(false);
        setIsListening(false);
        setIsSpeaking(false);
      };
      
    } catch (err: any) {
      console.error('[ELEVENLABS-CONV] Connection error:', err);
      setError(err);
      options.onError?.(err);
    }
  }, [options.agentId]);
  
  /**
   * Start listening (capture microphone)
   */
  const startListening = useCallback(async () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      throw new Error('Not connected to conversation service');
    }
    
    try {
      console.log('[ELEVENLABS-CONV] Starting microphone...');
      
      // Get microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        } 
      });
      mediaStreamRef.current = stream;
      
      // Create audio context
      const audioContext = new AudioContext({ sampleRate: 16000 });
      audioContextRef.current = audioContext;
      
      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      
      processor.onaudioprocess = (e) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          const inputData = e.inputBuffer.getChannelData(0);
          
          // Convert Float32Array to Int16Array (PCM)
          const pcmData = new Int16Array(inputData.length);
          for (let i = 0; i < inputData.length; i++) {
            pcmData[i] = Math.max(-32768, Math.min(32767, inputData[i] * 32768));
          }
          
          // Send audio to ElevenLabs
          wsRef.current.send(JSON.stringify({
            type: 'audio',
            audio: arrayBufferToBase64(pcmData.buffer),
          }));
        }
      };
      
      source.connect(processor);
      processor.connect(audioContext.destination);
      
      setIsListening(true);
      console.log('[ELEVENLABS-CONV] ✅ Listening');
      
    } catch (err: any) {
      console.error('[ELEVENLABS-CONV] Microphone error:', err);
      setError(err);
      options.onError?.(err);
    }
  }, []);
  
  /**
   * Stop listening
   */
  const stopListening = useCallback(() => {
    console.log('[ELEVENLABS-CONV] Stopping microphone...');
    
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    
    setIsListening(false);
  }, []);
  
  /**
   * Disconnect from conversation
   */
  const disconnect = useCallback(() => {
    console.log('[ELEVENLABS-CONV] Disconnecting...');
    
    stopListening();
    
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    
    setIsConnected(false);
  }, [stopListening]);
  
  /**
   * Play audio response
   */
  const playAudio = async (base64Audio: string) => {
    try {
      const audioData = base64ToArrayBuffer(base64Audio);
      const audioContext = new AudioContext();
      const audioBuffer = await audioContext.decodeAudioData(audioData);
      
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      source.start();
      
      return new Promise<void>((resolve) => {
        source.onended = () => resolve();
      });
    } catch (err) {
      console.error('[ELEVENLABS-CONV] Audio playback error:', err);
    }
  };
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);
  
  return {
    isConnected,
    isListening,
    isSpeaking,
    error,
    connect,
    disconnect,
    startListening,
    stopListening,
  };
}

// Helper functions
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}
