/**
 * Browser Speech-to-Text Hook
 * Uses browser's Web Speech API (FREE, real-time)
 */

import { useState, useRef, useCallback } from 'react';

interface UseBrowserSTTOptions {
  continuous?: boolean;
  interimResults?: boolean;
  language?: string;
  onTranscript: (transcript: string, isFinal: boolean) => void;
  onError?: (error: string) => void;
}

export function useBrowserSTT(options: UseBrowserSTTOptions) {
  const {
    continuous = true,
    interimResults = true,
    language = 'en-US',
    onTranscript,
    onError
  } = options;

  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isSupported] = useState(() => {
    return !!(window.SpeechRecognition || (window as any).webkitSpeechRecognition);
  });

  const recognitionRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startListening = useCallback(async () => {
    if (!isSupported) {
      onError?.('Speech recognition not supported in this browser');
      return false;
    }

    try {
      // Request microphone with noise suppression
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: true,
          sampleRate: 48000,
          channelCount: 1,
        },
      });

      streamRef.current = stream;
      console.log('[BROWSER-STT] Microphone stream started with noise suppression');

      const SpeechRecognition = window.SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.continuous = continuous;
      recognition.interimResults = interimResults;
      recognition.lang = language;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        console.log('[BROWSER-STT] Speech recognition started');
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let finalTranscript = '';
        let interimText = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcriptPart = event.results[i][0].transcript;
          
          if (event.results[i].isFinal) {
            finalTranscript += transcriptPart;
          } else {
            interimText += transcriptPart;
          }
        }
        
        // Update state for display
        if (interimText) {
          setInterimTranscript(interimText.trim());
        }
        
        if (finalTranscript) {
          const finalText = finalTranscript.trim();
          setTranscript(finalText);
          setInterimTranscript(''); // Clear interim when we have final
          onTranscript(finalText, true);
        } else if (interimText) {
          onTranscript(interimText.trim(), false);
        }
      };

      recognition.onerror = (event: any) => {
        // Ignore expected errors that are part of normal operation
        if (event.error === 'no-speech' || event.error === 'aborted') {
          // Silently continue - these are expected behaviors
          // 'no-speech': User paused speaking
          // 'aborted': We manually stopped recognition (e.g., during TTS playback)
          return;
        }
        
        // Log and handle real errors
        console.error('[BROWSER-STT] Error:', event.error);
        onError?.(event.error);
        stopListening();
      };

      recognition.onend = () => {
        console.log('[BROWSER-STT] Recognition ended');
        
        // Auto-restart if still supposed to be listening (continuous mode)
        if (isListening && recognitionRef.current) {
          console.log('[BROWSER-STT] Auto-restarting recognition');
          try {
            recognition.start();
          } catch (error) {
            console.error('[BROWSER-STT] Failed to restart:', error);
            setIsListening(false);
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      
      return true;
    } catch (error) {
      console.error('[BROWSER-STT] Failed to start:', error);
      onError?.(error instanceof Error ? error.message : 'Failed to start speech recognition');
      return false;
    }
  }, [isSupported, continuous, interimResults, language, onTranscript, onError, isListening]);

  const stopListening = useCallback(() => {
    console.log('[BROWSER-STT] Stopping');
    
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (error) {
        console.error('[BROWSER-STT] Error stopping:', error);
      }
      recognitionRef.current = null;
    }
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    setIsListening(false);
  }, []);

  const resetTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
  }, []);

  return {
    isListening,
    isSupported,
    isDetectingSpeech: false, // Browser STT doesn't have this
    audioLevel: 0, // Browser STT doesn't expose this
    transcript,
    interimTranscript,
    startListening,
    stopListening,
    resetTranscript,
  };
}
