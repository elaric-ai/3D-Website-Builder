import { useEffect, useState, useRef } from 'react';
import { IconButton } from '~/components/ui/IconButton';
import { classNames } from '~/utils/classNames';

interface VoiceInputProps {
  onTranscript: (text: string) => void;
  disabled?: boolean;
}

export function VoiceInput({ onTranscript, disabled }: VoiceInputProps) {
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const recognitionRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const silenceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    // Check if browser supports speech recognition
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    setIsSupported(!!SpeechRecognition);
  }, []);

  useEffect(() => {
    // Cleanup on unmount
    return () => {
      stopListening();
    };
  }, []);

  const toggleListening = () => {
    if (!isSupported) {
      return;
    }

    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const startListening = async () => {
    try {
      // Request microphone with enhanced audio processing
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
      console.log('[VOICE] Microphone stream started with noise suppression');

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.maxAlternatives = 1;

      let lastTranscriptTime = Date.now();
      let accumulatedTranscript = '';

      recognition.onstart = () => {
        console.log('[VOICE] Speech recognition started');
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        lastTranscriptTime = Date.now();
        
        // Clear silence timer since we got results
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }

        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript + ' ';
          } else {
            interimTranscript += transcript;
          }
        }

        if (finalTranscript) {
          accumulatedTranscript += finalTranscript;
          console.log('[VOICE] Final transcript:', finalTranscript.trim());
          
          // Set timer to send accumulated transcript after silence
          silenceTimerRef.current = window.setTimeout(() => {
            if (accumulatedTranscript.trim()) {
              console.log('[VOICE] Sending accumulated transcript:', accumulatedTranscript.trim());
              onTranscript(accumulatedTranscript.trim());
              accumulatedTranscript = '';
            }
          }, 1500); // Wait 1.5s of silence before sending
        }
      };

      recognition.onerror = (event) => {
        console.error('[VOICE] Speech recognition error:', event.error);
        
        // Don't stop on "no-speech" error, just continue
        if (event.error === 'no-speech') {
          console.log('[VOICE] No speech detected, continuing...');
          return;
        }
        
        // For other errors, stop and cleanup
        stopListening();
      };

      recognition.onend = () => {
        console.log('[VOICE] Speech recognition ended');
        
        // Send any accumulated transcript
        if (accumulatedTranscript.trim()) {
          onTranscript(accumulatedTranscript.trim());
          accumulatedTranscript = '';
        }
        
        // If we're still supposed to be listening, restart
        if (isListening && recognitionRef.current) {
          try {
            recognition.start();
          } catch (error) {
            console.error('[VOICE] Failed to restart recognition:', error);
            stopListening();
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (error) {
      console.error('[VOICE] Failed to start listening:', error);
      setIsListening(false);
      
      // Show user-friendly error
      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          alert('Microphone access denied. Please allow microphone access and try again.');
        } else if (error.name === 'NotFoundError') {
          alert('No microphone found. Please connect a microphone and try again.');
        } else {
          alert('Failed to start voice input: ' + error.message);
        }
      }
    }
  };

  const stopListening = () => {
    console.log('[VOICE] Stopping voice input');
    
    // Clear silence timer
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    
    // Stop recognition
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (error) {
        console.error('[VOICE] Error stopping recognition:', error);
      }
      recognitionRef.current = null;
    }
    
    // Stop microphone stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    setIsListening(false);
  };

  if (!isSupported) {
    return null;
  }

  return (
    <IconButton
      title={isListening ? 'Stop voice input' : 'Start voice input'}
      disabled={disabled}
      className={classNames('transition-colors', {
        'text-red-500 animate-pulse': isListening,
        'text-bolt-elements-textSecondary hover:text-bolt-elements-textPrimary': !isListening,
      })}
      onClick={toggleListening}
    >
      <div className={classNames('text-xl', isListening ? 'i-ph:microphone-fill' : 'i-ph:microphone')} />
    </IconButton>
  );
}
